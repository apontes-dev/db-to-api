import { cacheGet, cacheSet } from '../cache.js';
import { ApiError } from '../errors.js';

export class BaseDriver {
  constructor(dataset) {
    this.dataset = dataset;
  }

  cacheNamespace() {
    return this.dataset.slug;
  }

  getCached(key) {
    return cacheGet(key, this.dataset.ttl, this.cacheNamespace());
  }

  setCached(key, value) {
    cacheSet(key, value, this.dataset.ttl, this.cacheNamespace());
  }

  assertResourceAllowed(resource) {
    const blacklist =
      this.dataset.engine === 'nosql'
        ? this.dataset.collectionBlacklist
        : this.dataset.tableBlacklist;

    if (blacklist.includes(resource)) {
      throw new ApiError('Invalid table', 404);
    }
  }

  stripBlacklistedFields(rows) {
    const blacklist =
      this.dataset.engine === 'nosql'
        ? this.dataset.fieldBlacklist
        : this.dataset.columnBlacklist;

    if (!blacklist.length) {
      return rows;
    }

    return rows.map((row) => {
      const copy = { ...row };
      for (const field of blacklist) {
        delete copy[field];
      }
      return copy;
    });
  }

  async query(params) {
    const cacheKey = JSON.stringify({ dataset: this.dataset.slug, ...params });
    const cached = this.getCached(cacheKey);
    if (cached) {
      return cached;
    }

    const results = await this.executeQuery(params);
    const sanitized = this.stripBlacklistedFields(results);
    this.setCached(cacheKey, sanitized);
    return sanitized;
  }

  async executeQuery() {
    throw new Error('executeQuery must be implemented by driver');
  }
}
