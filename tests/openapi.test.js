import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import path from 'node:path';
import os from 'node:os';
import { createApp } from '../src/app.js';
import { registerDataset, clearDatasets } from '../src/registry.js';
import { clearDriverCache } from '../src/drivers/driverFactory.js';
import { clearCache } from '../src/cache.js';

let server;
let baseUrl;

before(() => {
  const dbPath = path.join(os.tmpdir(), `openapi-${Date.now()}.db`);
  const db = new Database(dbPath);
  db.exec('CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT);');
  db.close();
  clearDatasets();
  clearDriverCache();
  clearCache();
  registerDataset('items-db', { name: dbPath, type: 'sqlite' });
  const app = createApp();
  server = app.listen(0);
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server?.close();
  clearDatasets();
  clearDriverCache();
  clearCache();
});

test('openapi.json includes dataset paths', async () => {
  const res = await fetch(`${baseUrl}/openapi.json`);
  assert.equal(res.status, 200);
  const spec = await res.json();
  assert.equal(spec.openapi, '3.0.3');
  assert.ok(spec.paths['/items-db/items.{format}']);
});

test('rest-graph filtered by slug', async () => {
  const login = await fetch(`${baseUrl}/admin/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  });
  const cookie = login.headers.get('set-cookie');
  const res = await fetch(`${baseUrl}/admin/api/rest-graph?slug=items-db`, {
    headers: { cookie },
  });
  const graph = await res.json();
  assert.ok(graph.endpoints.length > 0);
  assert.ok(graph.endpoints.every((e) => e.dataset === 'items-db'));
});
