import { getDataset } from '../registry.js';
import { createDriver } from '../drivers/driverFactory.js';

const MAX_TABLES = 25;

export async function fetchDatabaseStats(slug) {
  const dataset = getDataset(slug);
  if (!dataset) {
    return null;
  }

  const driver = createDriver(dataset);
  const started = Date.now();

  try {
    const resources =
      dataset.engine === 'nosql'
        ? await driver.listCollections()
        : await driver.listTables();

    const tables = resources
      .filter((name) => {
        const blacklist =
          dataset.engine === 'nosql'
            ? dataset.collectionBlacklist
            : dataset.tableBlacklist;
        return !blacklist.includes(name);
      })
      .slice(0, MAX_TABLES);

    const tableStats = [];
    for (const table of tables) {
      const rowCount = await estimateRowCount(driver, dataset, table);
      tableStats.push({ name: table, rowCount });
    }

    return {
      slug,
      engine: dataset.engine,
      type: dataset.type,
      resourceCount: resources.length,
      sampledTables: tableStats.length,
      tables: tableStats,
      latencyMs: Date.now() - started,
      status: 'ok',
    };
  } catch (err) {
    return {
      slug,
      engine: dataset.engine,
      type: dataset.type,
      status: 'error',
      message: err.message,
      latencyMs: Date.now() - started,
    };
  }
}

async function estimateRowCount(driver, dataset, table) {
  if (dataset.engine === 'nosql') {
    const db = await driver.getDb();
    return db.collection(table).estimatedDocumentCount();
  }

  if (dataset.type === 'sqlite') {
    const db = driver.getDb();
    const quoted = driver.quoteIdentifier(table);
    const row = db.prepare(`SELECT COUNT(*) AS c FROM ${quoted}`).get();
    return row.c;
  }

  if (dataset.type === 'mysql' || dataset.type === 'mariadb') {
    const pool = await driver.getPool();
    const [rows] = await pool.query(
      `SELECT TABLE_ROWS AS c FROM information_schema.tables
       WHERE table_schema = ? AND table_name = ?`,
      [dataset.name, table],
    );
    return rows[0]?.c ?? 0;
  }

  if (dataset.type === 'pgsql' || dataset.type === 'postgresql') {
    const pool = await driver.getPool();
    const quoted = driver.quoteIdentifier(table);
    const result = await pool.query(`SELECT COUNT(*)::int AS c FROM ${quoted}`);
    return result.rows[0]?.c ?? 0;
  }

  return 0;
}

export async function fetchAllDatabaseStats() {
  const { listDatasets } = await import('../registry.js');
  const slugs = listDatasets();
  const results = await Promise.all(slugs.map((slug) => fetchDatabaseStats(slug)));
  return results.filter(Boolean);
}
