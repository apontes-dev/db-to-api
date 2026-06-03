import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { registerDataset, clearDatasets } from '../src/registry.js';
import { clearDriverCache } from '../src/drivers/driverFactory.js';
import { clearCache } from '../src/cache.js';

let dbPath;
let server;
let adminBase;
let cookie;

before(async () => {
  dbPath = path.join(os.tmpdir(), `db-to-api-data-${Date.now()}.db`);
  const db = new Database(dbPath);
  db.exec(`
    CREATE TABLE widgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      qty INTEGER DEFAULT 0
    );
  `);
  db.exec(`INSERT INTO widgets (label, qty) VALUES ('alpha', 10), ('beta', 20);`);
  db.close();

  clearDatasets();
  clearDriverCache();
  clearCache();
  registerDataset('widgets-db', { name: dbPath, type: 'sqlite' });

  const app = createApp();
  server = app.listen(0);
  const { port } = server.address();
  adminBase = `http://127.0.0.1:${port}/admin/api`;

  const loginRes = await fetch(`${adminBase}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  });
  cookie = loginRes.headers.get('set-cookie');
});

after(() => {
  server?.close();
  if (dbPath && fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  clearDatasets();
  clearDriverCache();
  clearCache();
});

async function adminFetch(path, options = {}) {
  return fetch(`${adminBase}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      cookie,
      ...options.headers,
    },
  });
}

test('lists tables for connection', async () => {
  const res = await adminFetch('/data/widgets-db/tables');
  assert.equal(res.status, 200);
  const tables = await res.json();
  assert.ok(tables.includes('widgets'));
});

test('CRUD rows via admin data API', async () => {
  const createRes = await adminFetch('/data/widgets-db/tables/widgets/rows', {
    method: 'POST',
    body: JSON.stringify({ label: 'gamma', qty: 5 }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  const id = String(created.id);

  const listRes = await adminFetch('/data/widgets-db/tables/widgets/rows?limit=10');
  const list = await listRes.json();
  assert.ok(list.rows.some((r) => r.label === 'gamma'));

  const updateRes = await adminFetch(
    `/data/widgets-db/tables/widgets/rows/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify({ label: 'gamma-updated', qty: 99 }),
    },
  );
  assert.equal(updateRes.status, 200);
  const updated = await updateRes.json();
  assert.equal(updated.label, 'gamma-updated');

  const delRes = await adminFetch(
    `/data/widgets-db/tables/widgets/rows/${id}`,
    { method: 'DELETE' },
  );
  assert.equal(delRes.status, 200);
});
