import { MongoClient } from 'mongodb';
import { BaseDriver } from '../baseDriver.js';
import { ApiError } from '../../errors.js';

const IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

const clients = new Map();

export class MongoDriver extends BaseDriver {
  clientKey() {
    const { server, port, username, name } = this.dataset;
    return `mongo:${server}:${port}:${username}:${name}`;
  }

  buildUri() {
    const { server, port, username, password, name, options } = this.dataset;
    if (options.uri) {
      return options.uri;
    }

    const auth =
      username && password
        ? `${encodeURIComponent(username)}:${encodeURIComponent(password)}@`
        : username
          ? `${encodeURIComponent(username)}@`
          : '';

    return `mongodb://${auth}${server}:${port}/${name}`;
  }

  async getClient() {
    const key = this.clientKey();
    if (!clients.has(key)) {
      const client = new MongoClient(this.buildUri(), {
        maxPoolSize: 10,
        ...this.dataset.options.client,
      });
      await client.connect();
      clients.set(key, client);
    }
    return clients.get(key);
  }

  async getDb() {
    const client = await this.getClient();
    return client.db(this.dataset.name);
  }

  assertFieldName(field) {
    if (!IDENTIFIER.test(field)) {
      throw new ApiError('Invalid field name', 400);
    }
  }

  async listCollections() {
    const key = `${this.dataset.name}_collections`;
    const cached = this.getCached(key);
    if (cached) {
      return cached;
    }

    const db = await this.getDb();
    const collections = (await db.listCollections().toArray()).map((c) => c.name);
    this.setCached(key, collections);
    return collections;
  }

  async listFields(collection) {
    const key = `${this.dataset.name}.${collection}_fields`;
    const cached = this.getCached(key);
    if (cached) {
      return cached;
    }

    const db = await this.getDb();
    const sample = await db.collection(collection).findOne({});
    const fields = sample ? Object.keys(sample) : ['_id'];
    this.setCached(key, fields);
    return fields;
  }

  async verifyCollection(collection) {
    const collections = await this.listCollections();
    return collections.includes(collection);
  }

  async verifyField(field, collection) {
    const fields = await this.listFields(collection);
    return fields.includes(field);
  }

  normalizeDocument(doc) {
    const row = { ...doc };
    if (row._id != null) {
      row._id = String(row._id);
    }
    return row;
  }

  async executeQuery(params) {
    const { table: collection, column: field, value, orderBy, direction, limit, offset } =
      params;

    this.assertResourceAllowed(collection);

    if (!IDENTIFIER.test(collection)) {
      throw new ApiError('Invalid collection', 400);
    }

    if (!(await this.verifyCollection(collection))) {
      throw new ApiError('Invalid Table', 404);
    }

    let filterField = field;
    if (filterField) {
      this.assertFieldName(filterField);
      if (!(await this.verifyField(filterField, collection))) {
        filterField = null;
      }
    }

    if (value != null && value !== '' && !filterField) {
      const fields = await this.listFields(collection);
      filterField = fields.find((f) => f !== '_id') ?? fields[0];
    }

    const filter = {};
    if (value != null && value !== '' && filterField) {
      filter[filterField] = value;
    }

    const db = await this.getDb();
    let cursor = db.collection(collection).find(filter);

    if (orderBy) {
      this.assertFieldName(orderBy);
      if (!(await this.verifyField(orderBy, collection))) {
        throw new ApiError('Invalid order_by field', 400);
      }
      const sortDir = direction === 'DESC' ? -1 : 1;
      cursor = cursor.sort({ [orderBy]: sortDir });
    }

    if (offset != null) {
      cursor = cursor.skip(Number(offset));
    }

    if (limit != null) {
      cursor = cursor.limit(Number(limit));
    }

    try {
      const docs = await cursor.toArray();
      return docs.map((doc) => this.normalizeDocument(doc));
    } catch (err) {
      throw new ApiError(err.message, 500);
    }
  }
}
