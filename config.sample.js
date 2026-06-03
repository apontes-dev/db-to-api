import { registerDataset } from './src/registry.js';

/**
 * Relational dataset (MySQL)
 */
registerDataset('facility-inspections', {
  name: 'inspections',
  username: 'website',
  password: 'changeme',
  server: 'localhost',
  port: 3306,
  type: 'mysql',
  table_blacklist: ['cache', 'passwords'],
  column_blacklist: ['password_hint'],
  ttl: 3600,
});

/**
 * Relational dataset (PostgreSQL)
 */
registerDataset('public-records', {
  name: 'records',
  username: 'readonly',
  password: 'changeme',
  server: 'localhost',
  port: 5432,
  type: 'pgsql',
  table_blacklist: [],
  column_blacklist: [],
});

/**
 * Relational dataset (SQLite) — set name to the database file path
 */
registerDataset('local-cache', {
  name: './data/cache.db',
  type: 'sqlite',
  table_blacklist: [],
  column_blacklist: [],
});

/**
 * Document database (MongoDB) — "table" in URLs maps to collection name
 */
registerDataset('events-api', {
  name: 'events',
  username: '',
  password: '',
  server: 'localhost',
  port: 27017,
  type: 'mongodb',
  table_blacklist: ['system.profile'],
  column_blacklist: ['internal_token'],
  // Or use a full URI:
  // options: { uri: 'mongodb://user:pass@localhost:27017/events' },
});
