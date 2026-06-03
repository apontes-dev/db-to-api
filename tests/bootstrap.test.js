import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clearDatasets, getDataset, listDatasets, registerDataset } from '../src/registry.js';
import {
  seedSampleDatabaseIfEmpty,
  SAMPLE_DB_PATH,
  SAMPLE_SLUG,
} from '../src/bootstrap/sampleDatabase.js';
import { DATASETS_PATH } from '../src/storage/paths.js';

const envSkip = process.env.DB_API_SKIP_SAMPLE_DB;

function resetSampleFiles() {
  clearDatasets();
  if (fs.existsSync(SAMPLE_DB_PATH)) fs.unlinkSync(SAMPLE_DB_PATH);
  if (fs.existsSync(DATASETS_PATH)) fs.unlinkSync(DATASETS_PATH);
  delete process.env.DB_API_SKIP_SAMPLE_DB;
}

before(resetSampleFiles);

beforeEach(resetSampleFiles);

after(() => {
  resetSampleFiles();
  if (envSkip !== undefined) {
    process.env.DB_API_SKIP_SAMPLE_DB = envSkip;
  }
});

test('creates sample SQLite when no datasets exist', async () => {
  assert.equal(listDatasets().length, 0);
  const created = await seedSampleDatabaseIfEmpty();
  assert.equal(created, true);
  assert.ok(fs.existsSync(SAMPLE_DB_PATH));
  assert.equal(listDatasets().length, 1);
  assert.ok(getDataset(SAMPLE_SLUG));
});

test('does not seed when datasets already registered', async () => {
  registerDataset('existing', { name: ':memory:', type: 'sqlite' });
  const created = await seedSampleDatabaseIfEmpty();
  assert.equal(created, false);
  assert.equal(listDatasets().length, 1);
  assert.equal(listDatasets()[0], 'existing');
});

test('skips seed when DB_API_SKIP_SAMPLE_DB=1', async () => {
  process.env.DB_API_SKIP_SAMPLE_DB = '1';
  const created = await seedSampleDatabaseIfEmpty();
  assert.equal(created, false);
  assert.equal(listDatasets().length, 0);
});
