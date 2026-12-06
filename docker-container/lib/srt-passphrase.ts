import { createHmac } from 'node:crypto';
/**
 * The SRT passphrase of a lease.
 *
 * SRT only encrypts when both ends use a passphrase, and MediaMTX takes it from the
 * path configuration. One value per lease is derived from the signing secret CloudTAK
 * and this service already share, so nothing has to be stored or exchanged, and CloudTAK
 * computes the same value when it builds the SRT URL it hands out.
 *
 * Hex keeps it to characters that survive a URL query (and ATAK's URL parser) unchanged;
 * 32 characters sit inside SRT's 10 to 79 character limit. The derivation has to stay
 * identical to api/stateless/lib/srt-passphrase.ts in CloudTAK: both test suites pin the
 * same value.
 */
export function srtPassphrase(secret: string, path: string): string {
    return createHmac('sha256', secret)
        .update(`srt-passphrase:${path}`)
        .digest('hex')
        .slice(0, 32);
}
