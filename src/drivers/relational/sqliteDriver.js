import Database from 'better-sqlite3';
import { SqlDriver } from './sqlDriver.js';
import { ApiError } from '../../errors.js';

const connections = new Map();

export class SqliteDriver extends SqlDriver {
  constructor(dataset) {
    super(dataset);
    this.dialect = {
      quote: (name) => `"${name}"`,
      placeholder: () => '?',
      limitClause: (limit, offset) => {
        let clause = ` LIMIT ${Number(limit)}`;
        if (offset != null) {
          clause += ` OFFSET ${Number(offset)}`;
        }
        return clause;
      },
    };
  }

  getDb() {
    const path = this.dataset.name;
    if (!connections.has(path)) {
      connections.set(path, new Database(path, { readonly: true }));
    }
    return connections.get(path);
  }

  async fetchTables() {
    const db = this.getDb();
    const rows = db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
      )
      .all();
    return rows.map((row) => row.name);
  }

  async fetchColumns(table) {
    const db = this.getDb();
    const quoted = this.quoteIdentifier(table);
    const rows = db.prepare(`PRAGMA table_info(${quoted})`).all();
    return rows.map((row) => row.name);
  }

  async runQuery(sql, bindings) {
    try {
      const db = this.getDb();
      return db.prepare(sql).all(...bindings);
    } catch (err) {
      throw new ApiError(err.message, 500);
    }
  }
}
