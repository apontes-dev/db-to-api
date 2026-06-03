import { BaseDriver } from '../baseDriver.js';
import { ApiError } from '../../errors.js';

const IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export class SqlDriver extends BaseDriver {
  quoteIdentifier(name) {
    if (!IDENTIFIER.test(name)) {
      throw new ApiError('Invalid identifier', 400);
    }
    return this.dialect.quote(name);
  }

  async listTables() {
    const key = `${this.dataset.name}_tables`;
    const cached = this.getCached(key);
    if (cached) {
      return cached;
    }

    const tables = await this.fetchTables();
    this.setCached(key, tables);
    return tables;
  }

  async listColumns(table) {
    const key = `${this.dataset.name}.${table}_columns`;
    const cached = this.getCached(key);
    if (cached) {
      return cached;
    }

    const columns = await this.fetchColumns(table);
    this.setCached(key, columns);
    return columns;
  }

  async verifyTable(table) {
    const tables = await this.listTables();
    return tables.includes(table);
  }

  async verifyColumn(column, table) {
    const columns = await this.listColumns(table);
    return columns.includes(column);
  }

  async executeQuery(params) {
    const { table, column, value, orderBy, direction, limit, offset } = params;

    this.assertResourceAllowed(table);

    if (!(await this.verifyTable(table))) {
      throw new ApiError('Invalid Table', 404);
    }

    let filterColumn = column;
    if (filterColumn && !(await this.verifyColumn(filterColumn, table))) {
      filterColumn = null;
    }

    if (value != null && value !== '' && !filterColumn) {
      const columns = await this.listColumns(table);
      filterColumn = columns[0];
      if (!filterColumn) {
        throw new ApiError('Invalid Table', 404);
      }
    }

    if (orderBy && !(await this.verifyColumn(orderBy, table))) {
      throw new ApiError('Invalid order_by column', 400);
    }

    const quotedTable = this.quoteIdentifier(table);
    let sql = `SELECT * FROM ${quotedTable}`;
    const bindings = [];

    if (value != null && value !== '' && filterColumn) {
      const quotedColumn = this.quoteIdentifier(filterColumn);
      sql += ` WHERE ${quotedColumn} = ${this.dialect.placeholder(bindings.length)}`;
      bindings.push(value);
    }

    if (orderBy && direction) {
      const quotedOrder = this.quoteIdentifier(orderBy);
      sql += ` ORDER BY ${quotedOrder} ${direction}`;
    }

    if (limit != null) {
      sql += this.dialect.limitClause(limit, offset, bindings);
    }

    const rows = await this.runQuery(sql, bindings);
    return rows.map((row) => this.normalizeRow(row));
  }

  normalizeRow(row) {
    return row;
  }
}
