import test from 'node:test';
import assert from 'node:assert/strict';
import { getManifestRequestHeaders, getProxyRequestHeaders, getUpstreamErrorDetail } from '../routes/hls.js';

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

test('getProxyRequestHeaders', async (t) => {
    const local = 'http://localhost:8888/stream/index.m3u8';
    const outside = 'https://camera.example.com/live/index.m3u8';

    await t.test('forwards authorization and range to the local MediaMTX output', () => {
        assert.deepEqual(getProxyRequestHeaders({
            authorization: 'Basic cmVhZDpwYXNz',
            range: 'bytes=0-1023',
            cookie: 'ignored=true'
        }, local), {
            authorization: 'Basic cmVhZDpwYXNz',
            range: 'bytes=0-1023'
        });
    });

    await t.test('does not forward authorization to an outside source', () => {
        assert.deepEqual(getProxyRequestHeaders({
            authorization: 'Basic cmVhZDpwYXNz',
            range: 'bytes=0-1023'
        }, outside), {
            range: 'bytes=0-1023'
        });
    });

    await t.test('manifest requests drop authorization for an outside source and validators everywhere', () => {
        const headers = {
            authorization: 'Bearer token',
            'if-none-match': 'W/"playlist-etag"',
            accept: 'application/vnd.apple.mpegurl'
        };

        assert.deepEqual(getManifestRequestHeaders(headers, outside), {
            accept: 'application/vnd.apple.mpegurl'
        });
        assert.deepEqual(getManifestRequestHeaders(headers, local), {
            authorization: 'Bearer token',
            accept: 'application/vnd.apple.mpegurl'
        });
    });
});
