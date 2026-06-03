# Database to API

Dynamically generate RESTful APIs from relational and document databases. Exposes table or collection data as JSON, XML, or HTML without writing custom CRUD code for each dataset.

**Version 2** is a Node.js rewrite with a driver architecture, connection pooling, TTL caching, and first-class MongoDB support alongside MySQL, PostgreSQL, and SQLite.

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
# Edit config.js with your datasets
npm install
npm start
```

Server listens on `PORT` (default `3000`). Override config path with `DB_API_CONFIG`.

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

Health check:

```
GET /health
```

## Register a dataset

Copy `config.sample.js` to `config.js` and register each dataset:

```javascript
import { registerDataset } from './src/registry.js';

// MySQL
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

// MongoDB
registerDataset('events-api', {
  name: 'events',
  server: 'localhost',
  port: 27017,
  type: 'mongodb',
  table_blacklist: ['system.profile'],
  column_blacklist: ['internal_token'],
});
```

Use the **dataset slug** in URLs (`facility-inspections`), not the underlying database name (`inspections`).

Snake_case options from the legacy PHP version (`table_blacklist`, `column_blacklist`) remain supported.

### MongoDB connection URI

```javascript
registerDataset('events-api', {
  type: 'mongodb',
  name: 'events',
  options: {
    uri: 'mongodb://user:pass@localhost:27017/events',
  },
});
```

## Development

```bash
npm run dev    # watch mode
npm test       # unit + integration tests
```

## Reverse proxy

Behind Apache or nginx, forward all non-file requests to the Node process. Example nginx:

```nginx
location / {
  proxy_pass http://127.0.0.1:3000;
  proxy_http_version 1.1;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
}
```

## Migration from PHP (v1)

| PHP (v1) | Node.js (v2) |
|----------|----------------|
| `config.php` | `config.js` |
| `register_db_api()` | `registerDataset()` |
| Apache + `.htaccess` | Node server or reverse proxy |
| APC cache | In-memory LRU cache with TTL |

Legacy PHP files are removed in v2. Pin v1 from git history if you still need PHP.

## License

GPLv3 or later.
