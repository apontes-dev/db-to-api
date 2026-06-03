import { normalizeDatasetConfig } from './utils/normalizeConfig.js';
import { slugify } from './utils/slugify.js';

const datasets = new Map();

export function registerDataset(name, config = {}, options = {}) {
  const { slug: fixedSlug } = options;
  const slug = fixedSlug ?? slugify(name, new Set(datasets.keys()));
  const normalized = normalizeDatasetConfig(slug, { ...config, slug });
  datasets.set(slug, normalized);
  return slug;
}

export function updateDataset(slug, config = {}) {
  if (!datasets.has(slug)) {
    return null;
  }
  const existing = datasets.get(slug);
  const merged = {
    ...existing,
    ...config,
    slug,
    tableBlacklist:
      config.tableBlacklist ??
      config.table_blacklist ??
      existing.tableBlacklist,
    columnBlacklist:
      config.columnBlacklist ??
      config.column_blacklist ??
      existing.columnBlacklist,
  };
  if (!config.password || config.password === '********') {
    merged.password = existing.password;
  }
  const normalized = normalizeDatasetConfig(slug, merged);
  datasets.set(slug, normalized);
  return normalized;
}

export function removeDataset(slug) {
  return datasets.delete(slug);
}

export function getDataset(slug) {
  return datasets.get(slug) ?? null;
}

export function listDatasets() {
  return [...datasets.keys()];
}

export function listDatasetsFull() {
  return [...datasets.values()];
}

export function exportDatasets() {
  return Object.fromEntries(datasets);
}

export function importDatasets(map = {}) {
  clearDatasets();
  for (const [slug, config] of Object.entries(map)) {
    registerDataset(slug, config, { slug });
  }
}

export function clearDatasets() {
  datasets.clear();
}
