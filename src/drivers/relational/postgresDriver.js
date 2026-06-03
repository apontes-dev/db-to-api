import pg from 'pg';
import { SqlDriver } from './sqlDriver.js';
import { ApiError } from '../../errors.js';

const pools = new Map();

export class PostgresDriver extends SqlDriver {
  constructor(dataset) {
    super(dataset);
    this.dialect = {
      quote: (name) => `"${name}"`,
      placeholder: (index) => `$${index + 1}`,
      limitClause: (limit, offset) => {
        let clause = ` LIMIT ${Number(limit)}`;
        if (offset != null) {
          clause += ` OFFSET ${Number(offset)}`;
        }
        return clause;
      },
    };
  }

  poolKey() {
    const { server, port, name, username } = this.dataset;
    return `pgsql:${server}:${port}:${name}:${username}`;
  }

  async getPool() {
    const key = this.poolKey();
    if (!pools.has(key)) {
      pools.set(
        key,
        new pg.Pool({
          host: this.dataset.server,
          port: this.dataset.port,
          database: this.dataset.name,
          user: this.dataset.username,
          password: this.dataset.password,
          max: 10,
          idleTimeoutMillis: 60_000,
        }),
      );
    }
    return pools.get(key);
  }

  async fetchTables() {
    const pool = await this.getPool();
    const result = await pool.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name`,
    );
    return result.rows.map((row) => row.table_name);
  }

  async fetchColumns(table) {
    const pool = await this.getPool();
    const result = await pool.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = $1
       ORDER BY ordinal_position`,
      [table],
    );
    return result.rows.map((row) => row.column_name);
  }

  async runQuery(sql, bindings) {
    try {
      const pool = await this.getPool();
      const result = await pool.query(sql, bindings);
      return result.rows;
    } catch (err) {
      throw new ApiError(err.message, 500);
    }
  }

  async runMutation(sql, bindings) {
    try {
      const pool = await this.getPool();
      const result = await pool.query(sql, bindings);
      return { changes: result.rowCount, rowCount: result.rowCount };
    } catch (err) {
      throw new ApiError(err.message, 500);
    }
  }
}
