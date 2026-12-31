import jwt from 'jsonwebtoken';

/**
 * Lifetime of a signed media segment URL.
 *
 * A segment token only has to outlive the round trip from "client fetched this
 * manifest" to "client requested the segments listed in it", plus some retry
 * slack. That is a few seconds for a live playlist.
 *
 * This was previously 10 minutes, which is far longer than the live window any
 * source actually retains (a typical sliding window holds ~90s of segments). The
 * mismatch meant a paused client resumed holding a still-valid token that
 * pointed at segments the origin had already deleted, so instead of a clean
 * "your URL expired" it got an opaque upstream 404, sometimes as an HTML error
 * page proxied straight through.
 */
export const SEGMENT_TOKEN_TTL_SECONDS = 120;

/**
 * Lifetime of a signed nested playlist URL.
 *
 * Unlike a segment, a variant or media playlist URL is a long lived handle: a
 * player resolves it once from the master playlist and then reloads that same
 * URL for the entire life of a live stream. Signing it with a segment length
 * token makes playback fail with `403 Invalid or expired signed URL` as soon as
 * the token lapses. The token must outlive a viewing session, not one request.
 *
 * This does not reintroduce the stale segment problem above: the playlist body
 * is fetched fresh on every reload and every segment URL inside it is signed
 * with the short segment lifetime.
 */
export const PLAYLIST_TOKEN_TTL_SECONDS = 12 * 60 * 60;

const PLAYLIST_EXTENSIONS = new Set(['m3u8', 'm3u']);

export function isPlaylistType(type: string): boolean {
    return PLAYLIST_EXTENSIONS.has(type.toLowerCase());
}

/**
 * Sign a proxied resource URL, returning the lifetime granted alongside it so
 * the caller can keep the resource resolvable for at least as long as the token.
 */
export function generateSignedUrl(
    secret: string,
    path: string,
    hash: string,
    type: string,
    auth: string = ''
): { url: string; expires: number } {
    const expires = isPlaylistType(type)
        ? PLAYLIST_TOKEN_TTL_SECONDS
        : SEGMENT_TOKEN_TTL_SECONDS;

    const token = jwt.sign({
        path,
        hash,
        type,
        auth
    }, secret, { expiresIn: expires });

    return {
        url: `/stream/${path}/segment.${type}?token=${token}`,
        expires
    };
}

export function verifySignedUrl(
    secret: string,
    path: string,
    token: string
): { path: string; hash: string; type: string; auth?: string } | false {
    try {
        const decoded = jwt.verify(token, secret) as { path: string; hash: string; type: string; auth?: string };
        if (decoded.path !== path || typeof decoded.hash !== 'string' || typeof decoded.type !== 'string') return false;
        return decoded;
    } catch (err) {
        console.error(err);
        return false;
    }
}
