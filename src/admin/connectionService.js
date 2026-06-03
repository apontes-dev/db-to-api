import {
  registerDataset,
  updateDataset,
  removeDataset,
  getDataset,
  listDatasetsFull,
} from '../registry.js';
import { savePersistedDatasets } from '../storage/datasetStore.js';
import { removeDriver, clearDriverCache } from '../drivers/driverFactory.js';
import { clearCache } from '../cache.js';
import { createDriver } from '../drivers/driverFactory.js';

export function maskDataset(dataset) {
  if (!dataset) {
    return null;
  }
  return {
    slug: dataset.slug,
    engine: dataset.engine,
    type: dataset.type,
    name: dataset.name,
    username: dataset.username,
    password: dataset.password ? '********' : '',
    server: dataset.server,
    port: dataset.port,
    tableBlacklist: dataset.tableBlacklist,
    columnBlacklist: dataset.columnBlacklist,
    ttl: dataset.ttl,
    options: dataset.options?.uri ? { uri: '********' } : dataset.options,
  };
}

export function listConnections() {
  return listDatasetsFull().map(maskDataset);
}

export function getConnection(slug) {
  return maskDataset(getDataset(slug));
}

export async function createConnection(name, config) {
  const slug = registerDataset(name, config);
  await savePersistedDatasets();
  return maskDataset(getDataset(slug));
}

export async function patchConnection(slug, config) {
  const updated = updateDataset(slug, config);
  if (!updated) {
    return null;
  }
  removeDriver(slug);
  clearCache(slug);
  await savePersistedDatasets();
  return maskDataset(getDataset(slug));
}

export async function deleteConnection(slug) {
  const existed = removeDataset(slug);
  if (!existed) {
    return false;
  }
  removeDriver(slug);
  clearCache(slug);
  await savePersistedDatasets();
  return true;
}

export async function testConnection(slug) {
  const dataset = getDataset(slug);
  if (!dataset) {
    return { ok: false, message: 'Connection not found' };
  }
  const started = Date.now();
  try {
    const driver = createDriver(dataset);
    if (dataset.engine === 'nosql') {
      await driver.getDb();
    } else if (dataset.type === 'sqlite') {
      driver.getDb();
    } else {
      await driver.getPool();
    }
    return { ok: true, latencyMs: Date.now() - started };
  } catch (err) {
    return { ok: false, message: err.message, latencyMs: Date.now() - started };
  }
}
