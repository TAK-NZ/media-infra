import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { listCloudTAKPaths } from '../lib/persist.js';

test('listCloudTAKPaths', async (t) => {
    const queries: URLSearchParams[] = [];

    const server = http.createServer((req, res) => {
        queries.push(new URL(req.url as string, 'http://localhost').searchParams);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ total: 0, items: [] }));
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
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
