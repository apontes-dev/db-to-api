import { MysqlDriver } from './relational/mysqlDriver.js';
import { PostgresDriver } from './relational/postgresDriver.js';
import { SqliteDriver } from './relational/sqliteDriver.js';
import { MongoDriver } from './nosql/mongoDriver.js';
import { ApiError } from '../errors.js';

const driverCache = new Map();

export function createDriver(dataset) {
  const cacheKey = dataset.slug;
  if (driverCache.has(cacheKey)) {
    return driverCache.get(cacheKey);
  }

  let driver;
  switch (dataset.type) {
    case 'mysql':
    case 'mariadb':
      driver = new MysqlDriver(dataset);
      break;
    case 'pgsql':
    case 'postgresql':
      driver = new PostgresDriver(dataset);
      break;
    case 'sqlite':
      driver = new SqliteDriver(dataset);
      break;
    case 'mongodb':
      driver = new MongoDriver(dataset);
      break;
    default:
      throw new ApiError(`Unsupported database type: ${dataset.type}`, 500);
  }

  driverCache.set(cacheKey, driver);
  return driver;
}

export function removeDriver(slug) {
  driverCache.delete(slug);
}

export function clearDriverCache() {
  driverCache.clear();
}
