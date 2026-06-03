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
let baseUrl;

before(() => {
  dbPath = path.join(os.tmpdir(), `db-to-api-${Date.now()}.db`);
  const db = new Database(dbPath);
  db.exec(`
    CREATE TABLE items (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      secret TEXT
    );
  `);
  db.exec(`INSERT INTO items (name, secret) VALUES ('alpha', 'hidden-a'), ('beta', 'hidden-b');`);
  db.close();

  clearDatasets();
  clearDriverCache();
  clearCache();

  registerDataset('test-data', {
    name: dbPath,
    type: 'sqlite',
    column_blacklist: ['secret'],
  });

  const app = createApp();
  server = app.listen(0);
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(() => {
  server?.close();
  if (dbPath && fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
  }
  clearDatasets();
  clearDriverCache();
  clearCache();
});

test('health endpoint lists datasets', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.ok(body.datasets.includes('test-data'));
});

test('returns all rows as JSON', async () => {
  const res = await fetch(`${baseUrl}/test-data/items.json`);
  assert.equal(res.status, 200);
  const rows = await res.json();
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'alpha');
  assert.equal(rows[0].secret, undefined);
});

test('filters by column and value', async () => {
  const res = await fetch(`${baseUrl}/test-data/items/name/beta.json`);
  assert.equal(res.status, 200);
  const rows = await res.json();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'beta');
});

test('row lookup by id uses first column', async () => {
  const res = await fetch(`${baseUrl}/test-data/items/1.json`);
  assert.equal(res.status, 200);
  const rows = await res.json();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 1);
});

test('supports order_by and limit query params', async () => {
  const res = await fetch(
    `${baseUrl}/test-data/items.json?order_by=name&direction=DESC&limit=1`,
  );
  assert.equal(res.status, 200);
  const rows = await res.json();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'beta');
});

test('returns XML', async () => {
  const res = await fetch(`${baseUrl}/test-data/items.json?limit=1`);
  const jsonRes = await res.json();
  const xmlRes = await fetch(`${baseUrl}/test-data/items.xml?limit=1`);
  assert.equal(xmlRes.status, 200);
  const xml = await xmlRes.text();
  assert.match(xml, /<results>/);
  assert.match(xml, new RegExp(jsonRes[0].name));
});

test('invalid dataset returns 404', async () => {
  const res = await fetch(`${baseUrl}/missing/items.json`);
  assert.equal(res.status, 404);
});
