import { ObjectId } from 'mongodb';
import { getDataset } from '../registry.js';
import { createDriver } from '../drivers/driverFactory.js';
import { clearCache } from '../cache.js';
import { ApiError } from '../errors.js';

const IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function getDriver(slug) {
  const dataset = getDataset(slug);
  if (!dataset) {
    throw new ApiError('Connection not found', 404);
  }
  return { dataset, driver: createDriver(dataset) };
}

function assertTableName(table) {
  if (!IDENTIFIER.test(table)) {
    throw new ApiError('Invalid table name', 400);
  }
}

function getFieldBlacklist(dataset) {
  return dataset.engine === 'nosql'
    ? dataset.fieldBlacklist
    : dataset.columnBlacklist;
}

function sanitizePayload(dataset, table, payload, columns) {
  const blacklist = new Set(getFieldBlacklist(dataset));
  const allowed = new Set(columns.filter((c) => !blacklist.has(c)));
  const out = {};
  for (const [key, value] of Object.entries(payload ?? {})) {
    if (!IDENTIFIER.test(key) || !allowed.has(key)) {
      continue;
    }
    if (key === '_id' && dataset.engine === 'nosql') {
      continue;
    }
    out[key] = value;
  }
  if (!Object.keys(out).length) {
    throw new ApiError('No valid fields to save', 400);
  }
  return out;
}

function invalidateDatasetCache(slug) {
  clearCache(slug);
}

export async function listEditableTables(slug) {
  const { dataset, driver } = getDriver(slug);
  const blacklist =
    dataset.engine === 'nosql' ? dataset.collectionBlacklist : dataset.tableBlacklist;

  const resources =
    dataset.engine === 'nosql'
      ? await driver.listCollections()
      : await driver.listTables();

  return resources.filter((name) => !blacklist.includes(name));
}

export async function getTableSchema(slug, table) {
  assertTableName(table);
  const { dataset, driver } = getDriver(slug);
  driver.assertResourceAllowed(table);

  const exists =
    dataset.engine === 'nosql'
      ? await driver.verifyCollection(table)
      : await driver.verifyTable(table);

  if (!exists) {
    throw new ApiError('Table not found', 404);
  }

  const columns =
    dataset.engine === 'nosql'
      ? await driver.listFields(table)
      : await driver.listColumns(table);

  const blacklist = getFieldBlacklist(dataset);
  const pk = await resolvePrimaryKey(dataset, driver, table, columns);

  return {
    table,
    primaryKey: pk,
    columns: columns
      .filter((c) => !blacklist.includes(c))
      .map((name) => ({ name, editable: true })),
  };
}

async function resolvePrimaryKey(dataset, driver, table, columns) {
  if (dataset.engine === 'nosql') {
    return '_id';
  }
  if (dataset.type === 'sqlite') {
    const db = driver.getWritableDb();
    const quoted = driver.quoteIdentifier(table);
    const info = db.prepare(`PRAGMA table_info(${quoted})`).all();
    const pkCol = info.find((c) => c.pk > 0);
    return pkCol?.name ?? columns[0] ?? 'id';
  }
  if (dataset.type === 'mysql' || dataset.type === 'mariadb') {
    const pool = await driver.getPool();
    const [rows] = await pool.query(
      `SELECT COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = 'PRIMARY'
       LIMIT 1`,
      [dataset.name, table],
    );
    return rows[0]?.COLUMN_NAME ?? columns[0] ?? 'id';
  }
  if (dataset.type === 'pgsql' || dataset.type === 'postgresql') {
    const pool = await driver.getPool();
    const result = await pool.query(
      `SELECT a.attname AS column_name
       FROM pg_index i
       JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
       JOIN pg_class c ON c.oid = i.indrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE i.indisprimary AND c.relname = $1 AND n.nspname = 'public'
       LIMIT 1`,
      [table],
    );
    return result.rows[0]?.column_name ?? columns[0] ?? 'id';
  }
  return columns[0] ?? 'id';
}

export async function listRows(slug, table, { page = 1, limit = 50, search } = {}) {
  assertTableName(table);
  const { dataset, driver } = getDriver(slug);
  driver.assertResourceAllowed(table);

  const schema = await getTableSchema(slug, table);
  const offset = (Math.max(1, page) - 1) * Math.min(limit, 200);
  const take = Math.min(Math.max(1, limit), 200);

  if (dataset.engine === 'nosql') {
    const db = await driver.getDb();
    const filter = buildMongoSearch(search, schema.columns.map((c) => c.name));
    const collection = db.collection(table);
    const [rows, total] = await Promise.all([
      collection
        .find(filter)
        .skip(offset)
        .limit(take)
        .toArray(),
      collection.countDocuments(filter),
    ]);
    return {
      rows: rows.map((d) => driver.normalizeDocument(d)),
      total,
      page: Math.max(1, page),
      limit: take,
      primaryKey: schema.primaryKey,
    };
  }

  const quotedTable = driver.quoteIdentifier(table);
  const { whereClause, bindings: whereBindings } = buildSqlSearch(
    driver,
    schema.columns,
    search,
  );

  let sql = `SELECT * FROM ${quotedTable}${whereClause}`;
  const bindings = [...whereBindings];
  sql += ` ORDER BY ${driver.quoteIdentifier(schema.primaryKey)} ASC`;
  sql += driver.dialect.limitClause(take, offset);

  const countSql = `SELECT COUNT(*) AS c FROM ${quotedTable}${whereClause}`;
  const rows = await driver.runQuery(sql, bindings);
  const countResult = await driver.runQuery(countSql, whereBindings);
  const total = Number(countResult[0]?.c ?? countResult[0]?.count ?? 0);

  return {
    rows: rows.map((r) => driver.normalizeRow(r)),
    total,
    page: Math.max(1, page),
    limit: take,
    primaryKey: schema.primaryKey,
  };
}

function buildSqlSearch(driver, columns, search) {
  if (!search || !columns.length) {
    return { whereClause: '', bindings: [] };
  }
  const bindings = [];
  const pattern = `%${search}%`;
  const clauses = columns.map((col) => {
    bindings.push(pattern);
    const quoted = driver.quoteIdentifier(col.name);
    return `CAST(${quoted} AS TEXT) LIKE ${driver.dialect.placeholder(bindings.length - 1)}`;
  });
  return { whereClause: ` WHERE (${clauses.join(' OR ')})`, bindings };
}

function buildMongoSearch(search, fields) {
  if (!search) {
    return {};
  }
  const regex = { $regex: search, $options: 'i' };
  return {
    $or: fields.map((f) => ({ [f]: regex })),
  };
}

export async function getRow(slug, table, id) {
  assertTableName(table);
  const { dataset, driver } = getDriver(slug);
  const schema = await getTableSchema(slug, table);

  if (dataset.engine === 'nosql') {
    const db = await driver.getDb();
    const filter = { _id: parseMongoId(id) };
    const doc = await db.collection(table).findOne(filter);
    if (!doc) {
      throw new ApiError('Row not found', 404);
    }
    return driver.normalizeDocument(doc);
  }

  const quotedTable = driver.quoteIdentifier(table);
  const quotedPk = driver.quoteIdentifier(schema.primaryKey);
  const sql = `SELECT * FROM ${quotedTable} WHERE ${quotedPk} = ${driver.dialect.placeholder(0)} LIMIT 1`;
  const rows = await driver.runQuery(sql, [id]);
  if (!rows.length) {
    throw new ApiError('Row not found', 404);
  }
  return driver.normalizeRow(rows[0]);
}

export async function createRow(slug, table, payload) {
  assertTableName(table);
  const { dataset, driver } = getDriver(slug);
  const schema = await getTableSchema(slug, table);
  const data = sanitizePayload(
    dataset,
    table,
    payload,
    schema.columns.map((c) => c.name),
  );

  let row;
  if (dataset.engine === 'nosql') {
    const db = await driver.getDb();
    const result = await db.collection(table).insertOne(data);
    row = await db.collection(table).findOne({ _id: result.insertedId });
    row = driver.normalizeDocument(row);
  } else {
    const cols = Object.keys(data);
    const quotedTable = driver.quoteIdentifier(table);
    const colList = cols.map((c) => driver.quoteIdentifier(c)).join(', ');
    const placeholders = cols.map((_, i) => driver.dialect.placeholder(i)).join(', ');
    const sql = `INSERT INTO ${quotedTable} (${colList}) VALUES (${placeholders})`;
    await driver.runMutation(sql, Object.values(data));

    if (dataset.type === 'sqlite') {
      const db = driver.getWritableDb();
      const lastId = db.prepare('SELECT last_insert_rowid() AS id').get().id;
      row = await getRow(slug, table, String(lastId));
    } else {
      const pk = schema.primaryKey;
      if (data[pk] != null) {
        row = await getRow(slug, table, String(data[pk]));
      } else {
        row = data;
      }
    }
  }

  invalidateDatasetCache(slug);
  return row;
}

export async function updateRow(slug, table, id, payload) {
  assertTableName(table);
  const { dataset, driver } = getDriver(slug);
  const schema = await getTableSchema(slug, table);
  const data = sanitizePayload(
    dataset,
    table,
    payload,
    schema.columns.map((c) => c.name),
  );
  delete data[schema.primaryKey];

  if (dataset.engine === 'nosql') {
    const db = await driver.getDb();
    const filter = { _id: parseMongoId(id) };
    await db.collection(table).updateOne(filter, { $set: data });
    const doc = await db.collection(table).findOne(filter);
    if (!doc) {
      throw new ApiError('Row not found', 404);
    }
    invalidateDatasetCache(slug);
    return driver.normalizeDocument(doc);
  }

  const sets = Object.keys(data)
    .map((col, i) => `${driver.quoteIdentifier(col)} = ${driver.dialect.placeholder(i)}`)
    .join(', ');
  const quotedTable = driver.quoteIdentifier(table);
  const quotedPk = driver.quoteIdentifier(schema.primaryKey);
  const bindings = [...Object.values(data), id];
  const sql = `UPDATE ${quotedTable} SET ${sets} WHERE ${quotedPk} = ${driver.dialect.placeholder(Object.keys(data).length)}`;
  const result = await driver.runMutation(sql, bindings);

  if (result?.changes === 0 || result?.rowCount === 0) {
    const existing = await getRow(slug, table, id).catch(() => null);
    if (!existing) {
      throw new ApiError('Row not found', 404);
    }
  }

  invalidateDatasetCache(slug);
  return getRow(slug, table, id);
}

export async function deleteRow(slug, table, id) {
  assertTableName(table);
  const { dataset, driver } = getDriver(slug);
  const schema = await getTableSchema(slug, table);

  if (dataset.engine === 'nosql') {
    const db = await driver.getDb();
    const filter = { _id: parseMongoId(id) };
    const result = await db.collection(table).deleteOne(filter);
    if (result.deletedCount === 0) {
      throw new ApiError('Row not found', 404);
    }
    invalidateDatasetCache(slug);
    return { ok: true };
  }

  const quotedTable = driver.quoteIdentifier(table);
  const quotedPk = driver.quoteIdentifier(schema.primaryKey);
  const sql = `DELETE FROM ${quotedTable} WHERE ${quotedPk} = ${driver.dialect.placeholder(0)}`;
  const result = await driver.runMutation(sql, [id]);

  const changes = result?.changes ?? result?.rowCount ?? 0;
  if (changes === 0) {
    throw new ApiError('Row not found', 404);
  }

  invalidateDatasetCache(slug);
  return { ok: true };
}

function parseMongoId(id) {
  if (ObjectId.isValid(id)) {
    return new ObjectId(id);
  }
  return id;
}
