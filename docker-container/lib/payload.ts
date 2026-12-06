import type { Static } from '@sinclair/typebox';
import { CloudTAKRemotePath, Path } from './types.js';
import { srtPassphrase } from './srt-passphrase.js';
export function isHLSPath(source: string | null | undefined): boolean {
    if (!source) return false;
    return source.startsWith('http');
}
/**
 * MediaMTX path configuration of a CloudTAK lease. SRT reads and publishes need the
 * lease's passphrase, and a client that sends none is rejected
 */
export function createPayload(path: Static<typeof CloudTAKRemotePath>, secret: string): Static<typeof Path> {
    const srtPass = srtPassphrase(secret, path.path);
    if (path.proxy) {
        return {
            name: path.path,
            record: path.recording,
            source: path.proxy,
            sourceOnDemand: true,
            srtReadPassphrase: srtPass,
            srtPublishPassphrase: srtPass,
        };
    } else {
        return {
            name: path.path,
            record: path.recording,
            srtReadPassphrase: srtPass,
            srtPublishPassphrase: srtPass,
        };
    }
}
/**
 * Whether the path MediaMTX holds differs from the one CloudTAK wants.
 *
 * Replacing a path closes and recreates it, which disconnects its publisher, so this
 * must not say "yes" when nothing changed. Only the settings the payload sets are
 * compared: MediaMTX fills in a default for everything else
 */
export function pathNeedsUpdate(existing: Static<typeof Path>, payload: Static<typeof Path>): boolean {
    const keys = Object.keys(payload) as Array<keyof Static<typeof Path>>;
    return keys.some((key) => {
        const wanted = payload[key];
        if (wanted === undefined) return false;
        return existing[key] !== wanted;
    });
}
