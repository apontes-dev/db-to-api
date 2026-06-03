import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import path from 'node:path';
import os from 'node:os';
import { createApp } from '../src/app.js';
import { getLogs, getLogById } from '../src/admin/logger.js';
import { clearDatasets, registerDataset } from '../src/registry.js';
import { clearDriverCache } from '../src/drivers/driverFactory.js';
import { clearCache } from '../src/cache.js';

let server;
let baseUrl;

before(() => {
  const dbPath = path.join(os.tmpdir(), `log-${Date.now()}.db`);
  const db = new Database(dbPath);
  db.exec(`CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT);
INSERT INTO t (v) VALUES ('x');`);
  db.close();
  clearDatasets();
  clearDriverCache();
  clearCache();
  registerDataset('logdb', { name: dbPath, type: 'sqlite' });
  server = createApp().listen(0);
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server?.close();
  clearDatasets();
});

test('logs capture headers and query', async () => {
  await fetch(`${baseUrl}/logdb/t.json?limit=1`, {
    headers: { 'X-Test-Header': 'hello', Accept: 'application/json' },
  });
  const logs = getLogs({ search: '/logdb/t.json', limit: 5 });
  assert.ok(logs.length >= 1);
  const log = logs[0];
  assert.equal(log.method, 'GET');
  assert.ok(log.headers);
  assert.ok(log.query);
  assert.ok(getLogById(log.id));
});
