import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerDataset, getDataset, clearDatasets } from '../src/registry.js';
import { normalizeDatasetConfig } from '../src/utils/normalizeConfig.js';

afterEach(() => {
  clearDatasets();
});

test('registerDataset slugifies names', () => {
  const slug = registerDataset('My Dataset!', { type: 'sqlite', name: ':memory:' });
  assert.equal(slug, 'my-dataset');
});

test('normalizeDatasetConfig supports snake_case blacklists', () => {
  const config = normalizeDatasetConfig('demo', {
    type: 'mongodb',
    name: 'events',
    table_blacklist: ['users'],
    column_blacklist: ['token'],
  });
  assert.equal(config.engine, 'nosql');
  assert.deepEqual(config.collectionBlacklist, ['users']);
  assert.deepEqual(config.fieldBlacklist, ['token']);
});

test('getDataset returns registered config', () => {
  registerDataset('api', { type: 'mysql', name: 'db' });
  const dataset = getDataset('api');
  assert.equal(dataset.type, 'mysql');
  assert.equal(dataset.engine, 'relational');
});
