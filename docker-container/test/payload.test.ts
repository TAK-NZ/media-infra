import test from 'node:test';
import assert from 'node:assert/strict';
import { createPayload, isHLSPath, patchSettings, pathNeedsUpdate } from '../lib/payload.js';
import { srtPassphrase } from '../lib/srt-passphrase.js';
const PATH = '754fe202-f273-44b5-b29c-d90ff75d569f';
test('srtPassphrase', async (t) => {
    await t.test('matches the value CloudTAK derives (pinned in both repositories)', () => {
        assert.equal(srtPassphrase('secret', PATH), '6901852a5da486b4ae9dca9ce8c0d30b');
    });
    await t.test('is 32 characters of hex, inside the 10 to 79 characters SRT allows', () => {
        assert.match(srtPassphrase('secret', PATH), /^[0-9a-f]{32}$/);
    });
    await t.test('differs per lease and per secret', () => {
        assert.notEqual(srtPassphrase('secret', PATH), srtPassphrase('secret', 'other-lease'));
        assert.notEqual(srtPassphrase('secret', PATH), srtPassphrase('other-secret', PATH));
    });
});
test('isHLSPath', async (t) => {
    await t.test('true for an http(s) source', () => {
        assert.equal(isHLSPath('https://example.org/stream.m3u8'), true);
        assert.equal(isHLSPath('HTTP://example.org/stream.m3u8'), true);
        assert.equal(isHLSPath('Https://example.org/stream.m3u8'), true);
    });

    await t.test('false for a non-http source', () => {
        assert.equal(isHLSPath('rtsp://example.org/stream'), false);
        assert.equal(isHLSPath('RTSP://example.org/stream'), false);
    });

    await t.test('false for a missing source', () => {
        assert.equal(isHLSPath(null), false);
        assert.equal(isHLSPath(undefined), false);
    });
});

test('createPayload', async (t) => {
    await t.test('sets the SRT passphrase for reading and publishing', () => {
        const payload = createPayload({ id: 1, path: PATH, recording: false, proxy: null }, 'secret');
        assert.equal(payload.name, PATH);
        assert.equal(payload.srtReadPassphrase, '6901852a5da486b4ae9dca9ce8c0d30b');
        assert.equal(payload.srtPublishPassphrase, '6901852a5da486b4ae9dca9ce8c0d30b');
    });
    await t.test('leaves a path that pulls from a source without a publish passphrase, which MediaMTX refuses', () => {
        const payload = createPayload({ id: 1, path: PATH, recording: false, proxy: 'rtsps://cam.example.com/live' }, 'secret');

        assert.equal(payload.srtPublishPassphrase, '');
    });

    await t.test('keeps the source of a proxied lease', () => {
        const payload = createPayload({ id: 1, path: PATH, recording: true, proxy: 'rtsp://cam.example.com/live' }, 'secret');
        assert.equal(payload.source, 'rtsp://cam.example.com/live');
        assert.equal(payload.sourceOnDemand, true);
        assert.equal(payload.record, true);
        assert.equal(payload.srtReadPassphrase, '6901852a5da486b4ae9dca9ce8c0d30b');
    });
});
test('patchSettings', async (t) => {
    const passphrase = '6901852a5da486b4ae9dca9ce8c0d30b';

    await t.test('clears the publish passphrase when the path starts pulling from a source', () => {
        assert.deepEqual(patchSettings(PATH, 'rtsp://cam.example.com/live', 'secret'), {
            source: 'rtsp://cam.example.com/live',
            sourceOnDemand: true,
            srtReadPassphrase: passphrase,
            srtPublishPassphrase: ''
        });
    });

    await t.test('returns the path to taking a publisher when the source is empty', () => {
        assert.deepEqual(patchSettings(PATH, '', 'secret'), {
            source: 'publisher',
            sourceOnDemand: false,
            srtReadPassphrase: passphrase,
            srtPublishPassphrase: passphrase
        });
    });

    await t.test('leaves the source and publish passphrase alone when no source is given', () => {
        assert.deepEqual(patchSettings(PATH, undefined, 'secret'), { srtReadPassphrase: passphrase });
    });
});

test('pathNeedsUpdate', async (t) => {
    const wanted = createPayload({ id: 1, path: PATH, recording: false, proxy: null }, 'secret');
    // What MediaMTX reports back: the settings sent, plus defaults for everything else
    const held = { ...wanted, runOnInit: '', source: 'publisher', sourceOnDemand: false };
    await t.test('is false for a path that already matches, whatever else MediaMTX defaults', () => {
        assert.equal(pathNeedsUpdate(held, wanted), false);
    });
    await t.test('is true for a path without the passphrase', () => {
        assert.equal(pathNeedsUpdate({ ...held, srtReadPassphrase: '', srtPublishPassphrase: '' }, wanted), true);
        assert.equal(pathNeedsUpdate({ ...held, srtPublishPassphrase: undefined }, wanted), true);
    });
    await t.test('is true when the recording flag changed', () => {
        assert.equal(pathNeedsUpdate({ ...held, record: true }, wanted), true);
    });
    await t.test('is true when the source of a proxied lease changed', () => {
        const proxied = createPayload({ id: 1, path: PATH, recording: false, proxy: 'rtsp://new.example.com/live' }, 'secret');
        assert.equal(pathNeedsUpdate({ ...proxied, source: 'rtsp://old.example.com/live' }, proxied), true);
        assert.equal(pathNeedsUpdate(proxied, proxied), false);
    });
});
