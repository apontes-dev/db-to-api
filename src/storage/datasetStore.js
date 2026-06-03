import { importDatasets, exportDatasets } from '../registry.js';
import { readJson, writeJson } from './fileStore.js';
import { DATASETS_PATH } from './paths.js';

export async function loadPersistedDatasets() {
  const stored = await readJson(DATASETS_PATH, {});
  if (stored && typeof stored === 'object') {
    importDatasets(stored);
  }
}

export async function savePersistedDatasets() {
  const map = {};
  for (const [slug, dataset] of Object.entries(exportDatasets())) {
    map[slug] = {
      name: dataset.name,
      type: dataset.type,
      username: dataset.username,
      password: dataset.password,
      server: dataset.server,
      port: dataset.port,
      table_blacklist: dataset.tableBlacklist,
      column_blacklist: dataset.columnBlacklist,
      ttl: dataset.ttl,
      options: dataset.options,
    };
  }
  await writeJson(DATASETS_PATH, map);
}
