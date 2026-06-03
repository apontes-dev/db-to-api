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
import { DATA_DIR, ADMIN_PATH, DATASETS_PATH } from '../src/storage/paths.js';

let dbPath;
let server;
let baseUrl;
let adminBase;

function backupDataFiles() {
  const backups = {};
  for (const p of [ADMIN_PATH, DATASETS_PATH]) {
    if (fs.existsSync(p)) {
      backups[p] = fs.readFileSync(p, 'utf8');
    }
  }
  return backups;
}

function restoreDataFiles(backups) {
  for (const p of [ADMIN_PATH, DATASETS_PATH]) {
    if (backups[p]) {
      fs.writeFileSync(p, backups[p]);
    } else if (fs.existsSync(p)) {
      fs.unlinkSync(p);
    }
  }
}

before(async () => {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  dbPath = path.join(os.tmpdir(), `db-to-api-admin-${Date.now()}.db`);
  const db = new Database(dbPath);
  db.exec(`CREATE TABLE items (id INTEGER PRIMARY KEY, label TEXT);`);
  db.exec(`INSERT INTO items (label) VALUES ('one');`);
  db.close();

  clearDatasets();
  clearDriverCache();
  clearCache();
  registerDataset('demo', { name: dbPath, type: 'sqlite' });

  const app = createApp();
  server = app.listen(0);
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
  adminBase = `${baseUrl}/admin/api`;
});

after(() => {
  server?.close();
  if (dbPath && fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  clearDatasets();
  clearDriverCache();
  clearCache();
});

test('admin login and dashboard', async () => {
  const backups = backupDataFiles();
  if (fs.existsSync(ADMIN_PATH)) fs.unlinkSync(ADMIN_PATH);

  const loginRes = await fetch(`${adminBase}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  });
  assert.equal(loginRes.status, 200);
  const cookie = loginRes.headers.get('set-cookie');
  assert.ok(cookie);

  const dashRes = await fetch(`${adminBase}/dashboard`, {
    headers: { cookie },
  });
  assert.equal(dashRes.status, 200);
  const dash = await dashRes.json();
  assert.ok(dash.connections >= 1);

  restoreDataFiles(backups);
});

test('admin connections CRUD', async () => {
  const loginRes = await fetch(`${adminBase}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  });
  const cookie = loginRes.headers.get('set-cookie');

  const createRes = await fetch(`${adminBase}/connections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify({
      connectionName: 'temp-sqlite',
      type: 'sqlite',
      name: dbPath,
    }),
  });
  assert.equal(createRes.status, 201);

  const listRes = await fetch(`${adminBase}/connections`, { headers: { cookie } });
  const list = await listRes.json();
  assert.ok(list.some((c) => c.slug === 'temp-sqlite' || c.slug.includes('temp')));

  const logoutRes = await fetch(`${adminBase}/auth/logout`, {
    method: 'POST',
    headers: { cookie },
  });
  assert.equal(logoutRes.status, 200);

  const blocked = await fetch(`${adminBase}/connections`);
  assert.equal(blocked.status, 401);
});

test('API request is logged', async () => {
  await fetch(`${baseUrl}/demo/items.json`);
  const loginRes = await fetch(`${adminBase}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  });
  const cookie = loginRes.headers.get('set-cookie');
  const logsRes = await fetch(`${adminBase}/logs?limit=5`, { headers: { cookie } });
  const logs = await logsRes.json();
  assert.ok(logs.some((l) => l.path?.includes('/demo/items.json')));
});
