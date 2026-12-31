import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import NodeCache from 'node-cache';
import { Manifest } from '../lib/manifest.js';
import {
    PLAYLIST_TOKEN_TTL_SECONDS,
    SEGMENT_TOKEN_TTL_SECONDS,
    generateSignedUrl,
    verifySignedUrl
} from '../lib/signing.js';

function tokenLifetime(url: string): number {
    const token = new URL(url, 'http://localhost').searchParams.get('token');
    assert.ok(token, 'url carries a token');
    const decoded = jwt.decode(token) as { iat: number; exp: number };
    return decoded.exp - decoded.iat;
}

test('generateSignedUrl', async (t) => {
    await t.test('signs nested playlists for the length of a viewing session', () => {
        for (const type of ['m3u8', 'M3U8', 'm3u']) {
            const { url, expires } = generateSignedUrl('secret', 'stream', 'hash', type);
            assert.equal(expires, PLAYLIST_TOKEN_TTL_SECONDS);
            assert.equal(tokenLifetime(url), PLAYLIST_TOKEN_TTL_SECONDS);
        }
    });

    await t.test('keeps media segments on the short lifetime', () => {
        for (const type of ['mp4', 'm4s', 'ts']) {
            const { url, expires } = generateSignedUrl('secret', 'stream', 'hash', type);
            assert.equal(expires, SEGMENT_TOKEN_TTL_SECONDS);
            assert.equal(tokenLifetime(url), SEGMENT_TOKEN_TTL_SECONDS);
        }
    });

    await t.test('playlist tokens outlive segment tokens', () => {
        assert.ok(PLAYLIST_TOKEN_TTL_SECONDS > SEGMENT_TOKEN_TTL_SECONDS);
    });

    await t.test('issued tokens verify for the signed path only', () => {
        const { url } = generateSignedUrl('secret', 'stream', 'hash', 'm3u8');
        const token = new URL(url, 'http://localhost').searchParams.get('token') as string;

        const decoded = verifySignedUrl('secret', 'stream', token);
        assert.ok(decoded !== false, 'token verifies');
        assert.equal(decoded.path, 'stream');
        assert.equal(decoded.hash, 'hash');
        assert.equal(decoded.type, 'm3u8');
        assert.equal(verifySignedUrl('secret', 'other', token), false);
        assert.equal(verifySignedUrl('wrong', 'stream', token), false);
    });
});

function ttlSeconds(cache: NodeCache, key: string): number {
    const ttl = cache.getTtl(key);
    assert.ok(ttl !== undefined && ttl > 0, `${key} is cached with an expiry`);
    return Math.round((ttl - Date.now()) / 1000);
}

test('Manifest.rewrite resource cache lifetime', async (t) => {
    const config = { SigningSecret: 'secret' } as never;
    const baseUrl = 'http://127.0.0.1:8888/stream/index.m3u8';
    const manifest = [
        '#EXTM3U',
        '#EXT-X-STREAM-INF:BANDWIDTH=1000',
        'video/index.m3u8',
        ''
    ].join('\n');
    const media = [
        '#EXTM3U',
        '#EXT-X-MAP:URI="init.mp4"',
        '#EXTINF:1.0,',
        'seg0.mp4',
        ''
    ].join('\n');

    await t.test('keeps a nested playlist resolvable for as long as its token', () => {
        const cache = new NodeCache();
        Manifest.rewrite(manifest, baseUrl, 'stream', config, cache);

        const hash = Manifest.resourceHash('http://127.0.0.1:8888/stream/video/index.m3u8');
        const ttl = ttlSeconds(cache, `stream-${hash}`);

        assert.ok(ttl >= PLAYLIST_TOKEN_TTL_SECONDS, `cache ttl ${ttl}s covers the playlist token`);
    });

    await t.test('keeps segments on the short cache lifetime', () => {
        const cache = new NodeCache();
        Manifest.rewrite(media, 'http://127.0.0.1:8888/stream/video/index.m3u8', 'stream', config, cache);

        const hash = Manifest.resourceHash('http://127.0.0.1:8888/stream/video/seg0.mp4');
        const ttl = ttlSeconds(cache, `stream-${hash}`);

        assert.ok(ttl >= SEGMENT_TOKEN_TTL_SECONDS, `cache ttl ${ttl}s covers the segment token`);
        assert.ok(ttl < PLAYLIST_TOKEN_TTL_SECONDS, 'segment entries do not linger for the playlist lifetime');
    });
});
