import type { Static } from '@sinclair/typebox';
import { CloudTAKRemotePath, Path } from './types.js';
import { srtPassphrase } from './srt-passphrase.js';
export function isHLSPath(source: string | null | undefined): boolean {
    if (!source) return false;
    return source.startsWith('http');
}
/**
 * SRT settings of a lease's path. Reading needs the lease's passphrase, and so does publishing,
 * and a client that sends none is rejected.
 *
 * MediaMTX refuses a whole path that pulls from a source and has a publish passphrase. Such a
 * path gets an empty one, which also clears it from a path that used to take a publisher
 */
export function srtSettings(name: string, source: string | null | undefined, secret: string) {
    const srtPass = srtPassphrase(secret, name);

    return {
        srtReadPassphrase: srtPass,
        srtPublishPassphrase: source ? '' : srtPass
    };
}

/**
 * Source settings of a change to an existing path. An empty source returns the path to taking a
 * publisher, and no source at all leaves the source and its publish passphrase as they are
 */
export function patchSettings(name: string, source: string | undefined, secret: string): Partial<Static<typeof Path>> {
    if (source === undefined) {
        return { srtReadPassphrase: srtPassphrase(secret, name) };
    }

    return {
        source: source || 'publisher',
        sourceOnDemand: Boolean(source),
        ...srtSettings(name, source, secret)
    };
}

/**
 * MediaMTX path configuration of a CloudTAK lease
 */
export function createPayload(path: Static<typeof CloudTAKRemotePath>, secret: string): Static<typeof Path> {
    return {
        name: path.path,
        record: path.recording,
        ...(path.proxy ? { source: path.proxy, sourceOnDemand: true } : {}),
        ...srtSettings(path.path, path.proxy, secret)
    };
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
