import mysql from 'mysql2/promise';
import { SqlDriver } from './sqlDriver.js';
import { ApiError } from '../../errors.js';

const pools = new Map();

export class MysqlDriver extends SqlDriver {
  constructor(dataset) {
    super(dataset);
    this.dialect = {
      quote: (name) => `\`${name}\``,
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

  poolKey() {
    const { server, port, name, username } = this.dataset;
    return `mysql:${server}:${port}:${name}:${username}`;
  }

  async getPool() {
    const key = this.poolKey();
    if (!pools.has(key)) {
      pools.set(
        key,
        mysql.createPool({
          host: this.dataset.server,
          port: this.dataset.port,
          database: this.dataset.name,
          user: this.dataset.username,
          password: this.dataset.password,
          waitForConnections: true,
          connectionLimit: 10,
          maxIdle: 5,
          idleTimeout: 60_000,
        }),
      );
    }
    return pools.get(key);
  }

  async fetchTables() {
    const pool = await this.getPool();
    const [rows] = await pool.query('SHOW TABLES');
    return rows.map((row) => Object.values(row)[0]);
  }

  async fetchColumns(table) {
    const pool = await this.getPool();
    const quoted = this.quoteIdentifier(table);
    const [rows] = await pool.query(`DESCRIBE ${quoted}`);
    return rows.map((row) => row.Field);
  }

  async runQuery(sql, bindings) {
    try {
      const pool = await this.getPool();
      const [rows] = await pool.execute(sql, bindings);
      return rows;
    } catch (err) {
      throw new ApiError(err.message, 500);
    }
  }

  async runMutation(sql, bindings) {
    try {
      const pool = await this.getPool();
      const [result] = await pool.execute(sql, bindings);
      return { changes: result.affectedRows, rowCount: result.affectedRows };
    } catch (err) {
      throw new ApiError(err.message, 500);
    }
  }
}
