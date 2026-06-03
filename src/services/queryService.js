import { getDataset } from '../registry.js';
import { createDriver } from '../drivers/driverFactory.js';
import { ApiError } from '../errors.js';

const FORMATS = new Set(['json', 'xml', 'html']);

export function parseRequest(datasetSlug, table, pathParts = {}, query = {}) {
  if (!datasetSlug) {
    throw new ApiError('Must select a database', 400);
  }
  if (!table) {
    throw new ApiError('Must select a table', 400);
  }

  const dataset = getDataset(datasetSlug);
  if (!dataset) {
    throw new ApiError('Invalid Database', 404);
  }

  const blacklist =
    dataset.engine === 'nosql' ? dataset.collectionBlacklist : dataset.tableBlacklist;

  if (blacklist.includes(table)) {
    throw new ApiError('Invalid table', 404);
  }

  let column = pathParts.column ?? query.column ?? null;
  let value = pathParts.value ?? query.value ?? null;

  if (pathParts.value != null && pathParts.column == null && column == null) {
    value = pathParts.value;
    column = null;
  }

  let direction = String(query.direction ?? query.order ?? 'ASC').toUpperCase();
  if (!['ASC', 'DESC'].includes(direction)) {
    direction = null;
  }

  let format = String(pathParts.format ?? query.format ?? 'json').toLowerCase();
  if (!FORMATS.has(format)) {
    format = 'json';
  }

  const limit = query.limit != null ? Number(query.limit) : null;
  const offset = query.offset != null ? Number(query.offset) : null;

  return {
    dataset: datasetSlug,
    table,
    column,
    value,
    orderBy: query.order_by ?? query.orderBy ?? null,
    direction: query.order_by || query.orderBy ? direction : null,
    limit: Number.isFinite(limit) ? limit : null,
    offset: Number.isFinite(offset) ? offset : null,
    format,
    callback: query.callback ?? null,
  };
}

export async function runQuery(request) {
  const dataset = getDataset(request.dataset);
  const driver = createDriver(dataset);
  return driver.query({
    table: request.table,
    column: request.column,
    value: request.value,
    orderBy: request.orderBy,
    direction: request.direction,
    limit: request.limit,
    offset: request.offset,
  });
}
