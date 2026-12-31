import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { MockAgent, getGlobalDispatcher, setGlobalDispatcher } from 'undici';
import { listCloudTAKPaths, syncPaths } from '../lib/persist.js';

test('listCloudTAKPaths', async (t) => {
    const queries: URLSearchParams[] = [];

    const server = http.createServer((req, res) => {
        queries.push(new URL(req.url as string, 'http://localhost').searchParams);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ total: 0, items: [] }));
    });

    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    const previous = process.env.API_URL;
    process.env.API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    t.after(() => {
        if (previous === undefined) delete process.env.API_URL;
        else process.env.API_URL = previous;
        server.close();
    });

    await t.test('includes ephemeral leases so their paths are not removed by the sync', async () => {
        await listCloudTAKPaths({ SigningSecret: 'secret' } as never);

        assert.equal(queries.length, 1);
        assert.equal(queries[0].get('ephemeral'), 'all');
        assert.equal(queries[0].get('expired'), 'false');
    });
});

const lease = (id: number, path: string, proxy: string | null) => ({ id, path, proxy, recording: false });

test('syncPaths', async (t) => {
    const added: string[] = [];
    const deleted: string[] = [];


    const previousDispatcher = getGlobalDispatcher();
    const previousUrl = process.env.API_URL;
    const agent = new MockAgent();
    agent.disableNetConnect();
    setGlobalDispatcher(agent);
    process.env.API_URL = 'http://cloudtak.test';
    const errors = t.mock.method(console, 'error', () => {});

    t.after(async () => {
        setGlobalDispatcher(previousDispatcher);
        if (previousUrl === undefined) delete process.env.API_URL;
        else process.env.API_URL = previousUrl;
        await agent.close();
    });

    agent.get('http://cloudtak.test').intercept({ path: /^\/api\/video\/lease\?/ }).reply(200, {
        total: 2,
        items: [lease(1, 'refused', 'rtsp://cam.example.com/live'), lease(2, 'accepted', null)]
    });

    const mediamtx = agent.get('http://localhost:4000');
    mediamtx.intercept({ path: /^\/v3\/config\/paths\/list/ }).reply(200, {
        pageCount: 1, itemCount: 1, items: [{ name: 'stale', record: false }]
    });
    mediamtx.intercept({ path: '/v3/config/paths/add/refused', method: 'POST' }).reply(400, { error: 'refused' });
    mediamtx.intercept({ path: '/v3/config/paths/add/accepted', method: 'POST' }).reply(() => {
        added.push('accepted');
        return { statusCode: 200 };
    });
    mediamtx.intercept({ path: '/v3/config/paths/delete/stale', method: 'DELETE' }).reply(() => {
        deleted.push('stale');
        return { statusCode: 200 };
    });

    await t.test('carries on past a path the Media Server refuses', async () => {
        await syncPaths({ SigningSecret: 'secret' } as never);

        assert.deepEqual(added, ['accepted']);
        assert.deepEqual(deleted, ['stale']);
        assert.match(String(errors.mock.calls[0].arguments[0]), /refused/);
    });
});
