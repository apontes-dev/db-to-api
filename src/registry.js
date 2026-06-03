import { normalizeDatasetConfig } from './utils/normalizeConfig.js';
import { slugify } from './utils/slugify.js';

const datasets = new Map();

export function registerDataset(name, config = {}) {
  const slug = slugify(name, new Set(datasets.keys()));
  const normalized = normalizeDatasetConfig(slug, config);
  datasets.set(slug, normalized);
  return slug;
}

export function getDataset(slug) {
  return datasets.get(slug) ?? null;
}

export function listDatasets() {
  return [...datasets.keys()];
}

export function clearDatasets() {
  datasets.clear();
}
