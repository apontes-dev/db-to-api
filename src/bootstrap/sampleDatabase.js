import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { listDatasets, registerDataset } from '../registry.js';
import { savePersistedDatasets } from '../storage/datasetStore.js';
import { DATA_DIR } from '../storage/paths.js';

const SAMPLE_DB_PATH = path.join(DATA_DIR, 'sample.db');
const SAMPLE_SLUG = 'sample-data';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'viewer',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price REAL NOT NULL,
  in_stock INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending',
  ordered_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (product_id) REFERENCES products(id)
);
`;

const SEED_SQL = `
INSERT INTO users (name, email, role, created_at) VALUES
  ('Alice Chen', 'alice@example.com', 'admin', '2025-01-10 09:00:00'),
  ('Bob Martinez', 'bob@example.com', 'editor', '2025-01-12 14:30:00'),
  ('Carol Wright', 'carol@example.com', 'viewer', '2025-02-01 11:15:00'),
  ('Dan Kim', 'dan@example.com', 'viewer', '2025-02-18 16:45:00');

INSERT INTO products (name, category, price, in_stock) VALUES
  ('Wireless Mouse', 'electronics', 29.99, 1),
  ('Desk Lamp', 'furniture', 45.50, 1),
  ('Notebook Pack', 'stationery', 12.00, 1),
  ('USB-C Hub', 'electronics', 59.00, 0),
  ('Ergonomic Chair', 'furniture', 349.00, 1);

INSERT INTO orders (user_id, product_id, quantity, status, ordered_at) VALUES
  (1, 1, 2, 'shipped', '2025-03-01 10:00:00'),
  (2, 3, 5, 'delivered', '2025-03-02 08:20:00'),
  (3, 2, 1, 'pending', '2025-03-05 13:10:00'),
  (1, 4, 1, 'cancelled', '2025-03-06 09:30:00'),
  (4, 5, 1, 'processing', '2025-03-08 17:00:00');
`;

/**
 * Creates a local SQLite database with demo schema and rows when no datasets
 * are registered. Skipped when DB_API_SKIP_SAMPLE_DB=1 or datasets already exist.
 */
export async function seedSampleDatabaseIfEmpty() {
  if (process.env.DB_API_SKIP_SAMPLE_DB === '1') {
    return false;
  }

  if (listDatasets().length > 0) {
    return false;
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });

  if (fs.existsSync(SAMPLE_DB_PATH)) {
    fs.unlinkSync(SAMPLE_DB_PATH);
  }

  const db = new Database(SAMPLE_DB_PATH);
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec(SCHEMA_SQL);
    db.exec(SEED_SQL);
  } finally {
    db.close();
  }

  registerDataset(SAMPLE_SLUG, {
    name: SAMPLE_DB_PATH,
    type: 'sqlite',
    table_blacklist: [],
    column_blacklist: [],
    ttl: 3600,
  });

  await savePersistedDatasets();

  console.log(
    `[db-to-api] No connections found — created sample SQLite at ${SAMPLE_DB_PATH}`,
  );
  console.log(
    `[db-to-api] Try: GET /${SAMPLE_SLUG}/users.json  |  /${SAMPLE_SLUG}/products.json  |  /${SAMPLE_SLUG}/orders.json`,
  );

  return true;
}

export { SAMPLE_DB_PATH, SAMPLE_SLUG };
