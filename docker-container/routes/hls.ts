import Schema from '@openaddresses/batch-schema';
// Aliased: the bare name `Response` in this file refers to the global fetch
// Response (see shouldSendProxyBody), and importing Express's type unaliased
// would shadow it.
import type { Response as ExpressResponse } from 'express';
import { Type } from '@sinclair/typebox';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import type { Config } from '../lib/config.js';
import { verifySignedUrl } from '../lib/signing.js';
import NodeCache from 'node-cache';
import { getCloudTAKPath } from '../lib/persist.js';
import { Manifest } from '../lib/manifest.js';
import Err from '@openaddresses/batch-error';
import { isHLSPath } from '../lib/payload.js';
import { upstreamFetch, isLocalUpstream, LOCAL_HLS_ORIGIN } from '../lib/upstream.js';
import { assertLeaseReadable } from '../lib/lease-auth.js';

const REQUEST_HEADER_ALLOWLIST = ['authorization', 'user-agent', 'accept', 'accept-language', 'accept-encoding', 'range', 'if-range', 'if-none-match', 'if-modified-since'];

const HOP_BY_HOP_RESPONSE_HEADERS = new Set([
    'connection',
    'keep-alive',
    'proxy-authenticate',
    'proxy-authorization',
    'te',
    'trailer',
    'transfer-encoding',
    'upgrade',
    'set-cookie'
]);

/**
 * Maps a resource hash back to its real upstream URL.
 *
 * Every entry is written with an explicit TTL by Manifest.rewriteSignedUrl, which
 * keeps it alive slightly longer than the token signed for it so the token is
 * always what expires first. A cache entry that disappeared while its token was
 * still valid would give the client a misleading 404 "resource not found" rather
 * than a 403 that correctly reports an expired URL.
 *
 * The default TTL only applies to entries written without one.
 */
const cache = new NodeCache({ stdTTL: 600 });

/**
 * Send an HLS playlist with caching disabled.
 *
 * A live media playlist must never be cached: its whole purpose is to change on
 * every request. Previously these responses carried no Cache-Control at all
 * while Express stamped a weak ETag onto the body, which is the worst pairing.
 * Nothing told the client the playlist was volatile, and the validator actively
 * invited revalidation. Tolerant players (hls.js) survive that by polling again
 * when the media sequence has not advanced, but native players stall at the live
 * edge after a few seconds and then need a hard reload.
 *
 * res.end is used rather than res.send because res.send is what attaches the
 * ETag; there is no per-response way to suppress it.
 */
function sendManifest(res: ExpressResponse, body: string): void {
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.removeHeader('ETag');
    res.setHeader('Content-Length', String(Buffer.byteLength(body)));
    res.end(body);
}

/**
 * Header-only variant of sendManifest for HEAD requests.
 */
function sendManifestHead(res: ExpressResponse): void {
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.removeHeader('ETag');
    res.end();
}

export function getUpstreamRequestMethod(method: string): 'GET' | 'HEAD' {
    return method === 'HEAD' ? 'HEAD' : 'GET';
}

export function getPlaylistUpstreamUrl(stream: string, proxy: string | null | undefined): URL {
    if (proxy && isHLSPath(proxy)) {
        const url = new URL(proxy);

        if (isLocalUpstream(url)) {
            throw new Err(400, null, 'Proxy address is not permitted');
        }

        return url;
    }

    return new URL(`${LOCAL_HLS_ORIGIN}/${stream}/index.m3u8`);
}

type AbortAwareEmitter = {
    aborted?: boolean;
    destroyed?: boolean;
    once(event: 'aborted' | 'close', listener: () => void): void;
    off(event: 'aborted' | 'close', listener: () => void): void;
};

/**
 * Conditional-request headers, which must not be forwarded when fetching a
 * playlist we are about to rewrite.
 *
 * The body we return is not the body upstream validated: we rewrite every URI
 * into a signed URL, so upstream's ETag and Last-Modified do not describe our
 * response. Forwarding a client validator can also make upstream answer 304,
 * which is not `ok`, so it would surface to the client as a 500 on what is
 * really a successful cache revalidation.
 *
 * Segment requests are different and keep these headers, since byte-range and
 * revalidation semantics do apply to bytes we pass through untouched.
 */
const CONDITIONAL_REQUEST_HEADERS = ['if-none-match', 'if-modified-since', 'if-range'];

export function getManifestRequestHeaders(
    headers: Record<string, string | string[] | undefined>,
    url: string | URL
): Record<string, string> {
    const forwarded = getProxyRequestHeaders(headers, url);
    for (const header of CONDITIONAL_REQUEST_HEADERS) {
        delete forwarded[header];
    }
    return forwarded;
}

export function getProxyRequestHeaders(
    headers: Record<string, string | string[] | undefined>,
    url: string | URL
): Record<string, string> {
    const forwardedHeaders: Record<string, string> = {};
    const local = isLocalUpstream(url);
    for (const header of REQUEST_HEADER_ALLOWLIST) {
        // The viewer's credentials are for this service, not for an outside source
        if (header === 'authorization' && !local) continue;

        const value = headers[header];
        if (typeof value === 'string') {
            forwardedHeaders[header] = value;
        } else if (Array.isArray(value) && value.length) {
            forwardedHeaders[header] = value.join(', ');
        }
    }

    return forwardedHeaders;
}

export function getProxyResponseHeaders(headers: Headers): Array<[string, string]> {
    const forwardedHeaders: Array<[string, string]> = [];

    for (const [header, value] of headers.entries()) {
        if (HOP_BY_HOP_RESPONSE_HEADERS.has(header.toLowerCase())) continue;
        forwardedHeaders.push([header, value]);
    }

    return forwardedHeaders;
}

export function bindClientDisconnectAbort(req: AbortAwareEmitter, res: AbortAwareEmitter): { signal: AbortSignal; cleanup: () => void } {
    const controller = new AbortController();

    const abortUpstream = () => {
        if (!controller.signal.aborted) controller.abort();
    };

    const cleanup = () => {
        req.off('aborted', abortUpstream);
        req.off('close', abortUpstream);
        res.off('close', abortUpstream);
    };

    req.once('aborted', abortUpstream);
    req.once('close', abortUpstream);
    res.once('close', abortUpstream);
    controller.signal.addEventListener('abort', cleanup, { once: true });

    if (req.aborted || req.destroyed || res.destroyed) {
        abortUpstream();
    }

    return {
        signal: controller.signal,
        cleanup
    };
}

function shouldSendUpstreamBody(status: number, body: Response['body'] | null): body is Response['body'] {
    return body !== null && ![204, 205, 304].includes(status);
}

export function shouldSendProxyBody(
    method: string,
    status: number,
    body: Response['body'] | null
): body is Response['body'] {
    return method !== 'HEAD' && shouldSendUpstreamBody(status, body);
}

/**
 * Extract a human readable reason from an upstream error response body.
 *
 * MediaMTX reports failures as `{ "status": "error", "error": "<reason>" }`, for
 * example `the MPEG-TS variant of HLS supports H264 video only`. Returns null
 * when the body carries no usable reason, such as an HTML error page from an
 * intermediate proxy, so callers can fall back to the HTTP status text.
 */
export function getUpstreamErrorDetail(body: string): string | null {
    const text = body.trim();
    if (!text) return null;

    try {
        const parsed = JSON.parse(text);

        if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
            return parsed.error.trim().slice(0, 512);
        }

        // Parseable JSON without a usable error message - the raw blob is noise
        return null;
    } catch {
        // Not JSON - fall through to plain text handling
    }

    // An HTML error page is noise, not a cause
    if (text.startsWith('<')) return null;

    return text.slice(0, 512);
}

async function throwPlaylistError(resPlaylist: Response): Promise<never> {
    let detail: string | null = null;
    try {
        detail = getUpstreamErrorDetail(await resPlaylist.text());
    } catch {
        // Body unreadable - fall back to status text
    }

    const status = `${resPlaylist.status}: ${resPlaylist.statusText}`;

    if (resPlaylist.status === 404) {
        throw new Err(404, null, detail
            ? `Stream not found: ${detail}`
            : `Stream not found: ${status}`);
    } else {
        throw new Err(500, null, detail
            ? `Stream cannot play: ${detail}`
            : `Failed to fetch playlist: ${status}`);
    }
}

export default async function router(schema: Schema, config: Config) {
    await schema.get('/stream/:stream/:type.m3u8', {
        name: 'HLS Manifest',
        group: 'Stream',
        description: 'Returns Proxied HLS Manifest',
        query: Type.Object({
            token: Type.Optional(Type.String())
        }),
        params: Type.Object({
            type: Type.Union([Type.Literal('index'), Type.Literal('segment')]),
            stream: Type.String()
        }),
    }, async (req, res) => {
        try {
            if (req.query.token) {
                const decoded = verifySignedUrl(config.SigningSecret, req.params.stream, req.query.token);

                if (!decoded || typeof decoded === 'boolean') {
                    throw new Err(403, null, 'Invalid or expired signed URL');
                }

                const realUrl = cache.get<string>(`${req.params.stream}-${decoded.hash}`);
                if (!realUrl) {
                    return res.status(404).json({ error: 'Resource not found or expired' });
                }

                const headers = getManifestRequestHeaders(req.headers, realUrl);
                const method = getUpstreamRequestMethod(req.method);

                const resPlaylist = await upstreamFetch(realUrl, {
                    method,
                    headers
                });

                if (!resPlaylist.ok) {
                    await throwPlaylistError(resPlaylist);
                }

                res.status(resPlaylist.status);

                if (req.method === 'HEAD') {
                    sendManifestHead(res);
                    return;
                }

                const m3u8Content = await resPlaylist.text();
                const newM3U8 = Manifest.rewrite(m3u8Content, realUrl, req.params.stream, config, cache);

                sendManifest(res, newM3U8);
            } else {
                const cloudtakPath = await getCloudTAKPath(config, req.params.stream);
                assertLeaseReadable(cloudtakPath, req.headers.authorization);
                const url = getPlaylistUpstreamUrl(req.params.stream, cloudtakPath.proxy);

                const headers = getManifestRequestHeaders(req.headers, url);
                const method = getUpstreamRequestMethod(req.method);

                const resPlaylist = await upstreamFetch(url, {
                    method,
                    headers
                });

                if (!resPlaylist.ok) {
                    await throwPlaylistError(resPlaylist);
                }

                res.status(resPlaylist.status);

                if (req.method === 'HEAD') {
                    sendManifestHead(res);
                    return;
                }

                const m3u8Content = await resPlaylist.text();
                const newM3U8 = Manifest.rewrite(m3u8Content, url.href, req.params.stream, config, cache);

                sendManifest(res, newM3U8);
            }
        } catch (err) {
            Err.respond(err, res);
        }
    });

    await schema.get('/stream/:stream/segment.:format', {
        name: 'HLS Segment',
        group: 'Stream',
        description: 'Returns Proxied HLS Media',
        query: Type.Object({
            token: Type.String()
        }),
        params: Type.Object({
            stream: Type.String(),
            format: Type.String()
        }),
    }, async (req, res) => {
        const { signal, cleanup } = bindClientDisconnectAbort(req, res);

        try {
            const decoded = verifySignedUrl(config.SigningSecret, req.params.stream, req.query.token);

            if (!decoded || typeof decoded === 'boolean') {
                throw new Err(403, null, 'Invalid or expired signed URL');
            }

            const realUrl = cache.get<string>(`${req.params.stream}-${decoded.hash}`);
            if (!realUrl) {
                return res.status(404).json({ error: 'Resource not found or expired' });
            }

            const headers = getProxyRequestHeaders(req.headers, realUrl);
            const method = getUpstreamRequestMethod(req.method);

            const segmentResp = await upstreamFetch(realUrl, { method, headers, signal });

            res.status(segmentResp.status);

            for (const [header, value] of getProxyResponseHeaders(segmentResp.headers)) {
                res.setHeader(header, value);
            }

            if (!segmentResp.headers.has('content-type')) {
                res.setHeader('Content-Type', 'application/octet-stream');
            }

            if (!shouldSendProxyBody(req.method, segmentResp.status, segmentResp.body)) {
                res.end();
                return;
            }

            await pipeline(
                Readable.fromWeb(segmentResp.body as ReadableStream),
                res
            );
        } catch (err) {
            if (signal.aborted) return;

            if (res.headersSent) {
                res.destroy(err instanceof Error ? err : new Error('Failed to stream media segment'));
            } else {
                Err.respond(err, res);
            }
        } finally {
            cleanup();
        }
    });
}
