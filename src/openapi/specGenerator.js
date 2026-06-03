import { listDatasetsFull, getDataset } from '../registry.js';
import { createDriver } from '../drivers/driverFactory.js';

const FORMATS = ['json', 'xml', 'html'];
const QUERY_PARAMS = [
  { name: 'order_by', in: 'query', schema: { type: 'string' }, description: 'Column/field to sort by' },
  { name: 'direction', in: 'query', schema: { type: 'string', enum: ['ASC', 'DESC'] }, description: 'Sort direction' },
  { name: 'limit', in: 'query', schema: { type: 'integer' }, description: 'Max rows to return' },
  { name: 'offset', in: 'query', schema: { type: 'integer' }, description: 'Rows to skip' },
  { name: 'callback', in: 'query', schema: { type: 'string' }, description: 'JSONP callback (JSON only)' },
];

export async function generateOpenApiSpec({ baseUrl, datasetSlug } = {}) {
  const serverUrl = baseUrl ?? 'http://localhost:3000';
  let datasets = listDatasetsFull();

  if (datasetSlug) {
    const one = getDataset(datasetSlug);
    if (!one) {
      return null;
    }
    datasets = [one];
  }

  const paths = {};
  const tags = new Set(['Public API']);

  for (const dataset of datasets) {
    tags.add(dataset.slug);
    const resources = await listResources(dataset);
    const blacklist =
      dataset.engine === 'nosql'
        ? dataset.collectionBlacklist
        : dataset.tableBlacklist;

    for (const resource of resources) {
      if (blacklist.includes(resource)) {
        continue;
      }
      addResourcePaths(paths, dataset, resource);
    }
  }

  addAdminPaths(paths, tags);
  addDocsPaths(paths);

  return {
    openapi: '3.0.3',
    info: {
      title: 'Database to API',
      description:
        'Dynamically generated read API over configured databases. Admin routes require session cookie (`db_api_admin`).',
      version: '2.0.0',
    },
    servers: [{ url: serverUrl, description: 'Current server' }],
    tags: [...tags].map((name) => ({
      name,
      description:
        name === 'Public API'
          ? 'Read-only dataset endpoints (no auth)'
          : name === 'Admin'
            ? 'Management API (session cookie required)'
            : `Dataset: ${name}`,
    })),
    paths,
    components: {
      securitySchemes: {
        AdminSession: {
          type: 'apiKey',
          in: 'cookie',
          name: 'db_api_admin',
          description: 'Signed session cookie from POST /admin/api/auth/login',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: { error: { type: 'string' } },
        },
      },
    },
  };
}

async function listResources(dataset) {
  try {
    const driver = createDriver(dataset);
    return dataset.engine === 'nosql'
      ? await driver.listCollections()
      : await driver.listTables();
  } catch {
    return [];
  }
}

function addResourcePaths(paths, dataset, resource) {
  for (const format of FORMATS) {
    const listPath = `/${dataset.slug}/${resource}.{format}`;
    paths[listPath] = paths[listPath] ?? {};
    paths[listPath].get = {
      tags: [dataset.slug, 'Public API'],
      summary: `List all rows in ${resource}`,
      operationId: `list_${dataset.slug}_${resource}`,
      security: [],
      parameters: [
        { name: 'format', in: 'path', required: true, schema: { type: 'string', enum: FORMATS } },
        ...QUERY_PARAMS,
      ],
      responses: responseByFormat(format, 'array'),
    };

    const byIdPath = `/${dataset.slug}/${resource}/{id}.{format}`;
    paths[byIdPath] = paths[byIdPath] ?? {};
    paths[byIdPath].get = {
      tags: [dataset.slug, 'Public API'],
      summary: `Get row by primary key in ${resource}`,
      operationId: `get_${dataset.slug}_${resource}_by_id`,
      security: [],
      parameters: [
        { name: 'format', in: 'path', required: true, schema: { type: 'string', enum: FORMATS } },
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
      ],
      responses: responseByFormat(format, 'array'),
    };

    const filterPath = `/${dataset.slug}/${resource}/{column}/{value}.{format}`;
    paths[filterPath] = paths[filterPath] ?? {};
    paths[filterPath].get = {
      tags: [dataset.slug, 'Public API'],
      summary: `Filter ${resource} by column/field`,
      operationId: `filter_${dataset.slug}_${resource}`,
      security: [],
      parameters: [
        { name: 'format', in: 'path', required: true, schema: { type: 'string', enum: FORMATS } },
        { name: 'column', in: 'path', required: true, schema: { type: 'string' } },
        { name: 'value', in: 'path', required: true, schema: { type: 'string' } },
        ...QUERY_PARAMS,
      ],
      responses: responseByFormat(format, 'array'),
    };
  }
}

function responseByFormat(format, shape) {
  const content =
    format === 'json'
      ? { 'application/json': { schema: { type: shape, items: { type: 'object' } } } }
      : format === 'xml'
        ? { 'application/xml': { schema: { type: 'string' } } }
        : { 'text/html': { schema: { type: 'string' } } };
  return {
    '200': { description: 'Success', content },
    '404': { description: 'Not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
  };
}

function addAdminPaths(paths, tags) {
  tags.add('Admin');

  const admin = (path, method, spec) => {
    paths[path] = paths[path] ?? {};
    paths[path][method] = {
      tags: ['Admin'],
      security: [{ AdminSession: [] }],
      ...spec,
    };
  };

  admin('/admin/api/auth/login', 'post', {
    summary: 'Admin login',
    security: [],
    requestBody: {
      content: {
        'application/json': {
          schema: {
            type: 'object',
            required: ['username', 'password'],
            properties: { username: { type: 'string' }, password: { type: 'string' } },
          },
        },
      },
    },
    responses: { '200': { description: 'Session cookie set' } },
  });

  admin('/admin/api/connections', 'get', { summary: 'List connections' });
  admin('/admin/api/data/{slug}/tables/{table}/rows', 'get', { summary: 'List rows (admin)' });
  admin('/admin/api/data/{slug}/tables/{table}/rows', 'post', { summary: 'Create row (admin)' });
  admin('/admin/api/data/{slug}/tables/{table}/rows/{id}', 'put', { summary: 'Update row (admin)' });
  admin('/admin/api/data/{slug}/tables/{table}/rows/{id}', 'delete', { summary: 'Delete row (admin)' });
}

function addDocsPaths(paths) {
  paths['/health'] = {
    get: {
      tags: ['Public API'],
      summary: 'Health check',
      security: [],
      responses: { '200': { description: 'OK' } },
    },
  };
  paths['/openapi.json'] = {
    get: {
      tags: ['Public API'],
      summary: 'OpenAPI specification (all datasets)',
      security: [],
      responses: { '200': { description: 'OpenAPI 3 JSON' } },
    },
  };
}
