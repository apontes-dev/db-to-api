# Database to API

Dynamically generate RESTful APIs from relational and document databases. Exposes table or collection data as JSON, XML, or HTML without writing custom CRUD code for each dataset.

**Version 2** is a Node.js rewrite with a driver architecture, connection pooling, TTL caching, first-class MongoDB support, and a **web management console**.

## What problem this solves

Building read APIs over existing database tables is repetitive. Teams often export CSV files as a workaround. This project sits between your database and HTTP clients: column (or field) names become JSON keys, and URL patterns stay predictable across engines.

## Supported databases

### Relational (SQL)

| Type | `type` value | Node driver |
|------|--------------|-------------|
| MySQL / MariaDB | `mysql`, `mariadb` | mysql2 |
| PostgreSQL | `pgsql`, `postgres`, `postgresql` | pg |
| SQLite | `sqlite` | better-sqlite3 |

### Document (NoSQL)

| Type | `type` value | Node driver |
|------|--------------|-------------|
| MongoDB | `mongodb`, `mongo` | mongodb |

In URLs, **table** means SQL table or MongoDB **collection**.

## Requirements

- Node.js 20+
- A supported database (or MongoDB instance)
- Read-only credentials recommended for production

## Quick start

```bash
cp config.sample.js config.js
# Edit config.js with your datasets (optional — connections can be managed in the GUI)
npm install
npm start
```

- **API**: `http://localhost:3000`
- **Admin GUI**: `http://localhost:3000/admin/`

Default login: `admin` / `admin` (override with `ADMIN_USERNAME` and `ADMIN_PASSWORD` env vars). Set `SESSION_SECRET` in production.

### First-run sample database

If no connections exist at startup (no `data/datasets.json` entries and no `config.js` datasets), the app automatically creates **`data/sample.db`** (SQLite) with demo tables and rows:

| Table | Sample endpoints |
|-------|------------------|
| `users` | `/sample-data/users.json` |
| `products` | `/sample-data/products.json` |
| `orders` | `/sample-data/orders.json` |

Disable with `DB_API_SKIP_SAMPLE_DB=1`.

## Management GUI

The admin console (`/admin/`) provides:

| Section | Features |
|---------|----------|
| **Dashboard** | Request totals, error rate, response-time chart, recent logs |
| **Connections** | Add, edit, delete, and test database connections (persisted to `data/datasets.json`) |
| **Logs** | Searchable request log (method, path, status, latency, dataset) |
| **REST graph** | Interactive map of datasets → tables/collections → generated endpoints |
| **DB stats** | Per-connection table counts and probe latency |

Connections created in the GUI are saved automatically. `config.js` is still loaded on startup for bootstrap datasets.

## API structure

| Pattern | Description |
|---------|-------------|
| `GET /:dataset/:table.:format` | All rows |
| `GET /:dataset/:table/:id.:format` | Row where first column equals `id` |
| `GET /:dataset/:table/:column/:value.:format` | Rows matching column/field filter |

Formats: `json`, `xml`, `html`

### Query parameters

| Parameter | Description |
|-----------|-------------|
| `order_by` | Column/field to sort by |
| `direction` | `ASC` or `DESC` (default `ASC`) |
| `limit` | Maximum rows to return |
| `offset` | Skip rows (pagination) |
| `callback` | JSONP callback name (JSON only, validated) |

Example:

```
/facility-inspections/history/status/open.json?order_by=created_at&direction=DESC&limit=10
```

Health check: `GET /health`

## Register a dataset (config file)

```javascript
import { registerDataset } from './src/registry.js';

registerDataset('facility-inspections', {
  name: 'inspections',
  username: 'website',
  password: 'changeme',
  server: 'localhost',
  port: 3306,
  type: 'mysql',
  table_blacklist: ['cache', 'passwords'],
  column_blacklist: ['password_hint'],
});
```

Use the **dataset slug** in URLs (`facility-inspections`), not the underlying database name.

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP port |
| `ADMIN_USERNAME` | `admin` | Initial admin username |
| `ADMIN_PASSWORD` | `admin` | Initial admin password |
| `SESSION_SECRET` | (dev default) | HMAC secret for session cookies |
| `DB_API_CONFIG` | `./config.js` | Optional bootstrap config path |
| `DB_API_SKIP_SAMPLE_DB` | — | Set to `1` to skip auto-creating the sample SQLite database |

## Development

```bash
npm run dev
npm test
```

## License

GPLv3 or later.
