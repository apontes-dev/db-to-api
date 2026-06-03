const RELATIONAL_TYPES = new Set([
  'mysql',
  'mariadb',
  'pgsql',
  'postgres',
  'postgresql',
  'sqlite',
  'mssql',
  'sqlserver',
]);

const NOSQL_TYPES = new Set(['mongodb', 'mongo']);

export function normalizeDatasetConfig(name, raw = {}) {
  const type = String(raw.type ?? 'mysql').toLowerCase();
  const engine = NOSQL_TYPES.has(type)
    ? 'nosql'
    : RELATIONAL_TYPES.has(type)
      ? 'relational'
      : null;

  if (!engine) {
    throw new Error(`Unsupported database type: ${type}`);
  }

  return {
    slug: name,
    engine,
    type: type === 'postgres' ? 'pgsql' : type === 'mongo' ? 'mongodb' : type,
    name: raw.name ?? name,
    username: raw.username ?? 'root',
    password: raw.password ?? '',
    server: raw.server ?? 'localhost',
    port: raw.port ?? defaultPort(type),
    tableBlacklist: raw.tableBlacklist ?? raw.table_blacklist ?? [],
    columnBlacklist: raw.columnBlacklist ?? raw.column_blacklist ?? [],
    collectionBlacklist:
      raw.collectionBlacklist ??
      raw.collection_blacklist ??
      raw.tableBlacklist ??
      raw.table_blacklist ??
      [],
    fieldBlacklist:
      raw.fieldBlacklist ??
      raw.field_blacklist ??
      raw.columnBlacklist ??
      raw.column_blacklist ??
      [],
    ttl: Number(raw.ttl ?? 3600),
    options: raw.options ?? {},
  };
}

function defaultPort(type) {
  switch (type) {
    case 'mongodb':
    case 'mongo':
      return 27017;
    case 'pgsql':
    case 'postgres':
    case 'postgresql':
      return 5432;
    case 'mssql':
    case 'sqlserver':
      return 1433;
    case 'sqlite':
      return null;
    default:
      return 3306;
  }
}
