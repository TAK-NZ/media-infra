import test from 'node:test';
import assert from 'node:assert/strict';
import { getUpstreamErrorDetail } from '../routes/hls.js';

test('getUpstreamErrorDetail', async (t) => {
    await t.test('returns the reason from a MediaMTX error body', () => {
        const body = JSON.stringify({
            status: 'error',
            error: 'the MPEG-TS variant of HLS supports H264 video only'
        });

        assert.equal(
            getUpstreamErrorDetail(body),
            'the MPEG-TS variant of HLS supports H264 video only'
        );
    });

    await t.test('returns null for an empty body', () => {
        assert.equal(getUpstreamErrorDetail(''), null);
        assert.equal(getUpstreamErrorDetail('  \n'), null);
    });

    await t.test('returns null for JSON without a usable reason', () => {
        assert.equal(getUpstreamErrorDetail('{"status":"error"}'), null);
        assert.equal(getUpstreamErrorDetail('{"error":"   "}'), null);
        assert.equal(getUpstreamErrorDetail('{"error":42}'), null);
        assert.equal(getUpstreamErrorDetail('null'), null);
    });

    await t.test('returns null for an HTML error page', () => {
        assert.equal(getUpstreamErrorDetail('<html><body>502 Bad Gateway</body></html>'), null);
    });

    await t.test('passes plain text through', () => {
        assert.equal(getUpstreamErrorDetail(' no stream is available on path x\n'), 'no stream is available on path x');
    });

    await t.test('limits the length of the reason', () => {
        assert.equal(getUpstreamErrorDetail('x'.repeat(2000))?.length, 512);
        assert.equal(getUpstreamErrorDetail(JSON.stringify({ error: 'y'.repeat(2000) }))?.length, 512);
    });
});
