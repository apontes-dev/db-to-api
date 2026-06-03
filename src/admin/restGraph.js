import { listDatasetsFull, getDataset } from '../registry.js';
import { createDriver } from '../drivers/driverFactory.js';

const FORMATS = ['json', 'xml', 'html'];

/**
 * @param {{ slug?: string }} options - optional dataset slug to scope graph
 */
export async function buildRestGraph(options = {}) {
  const { slug } = options;
  let datasets = listDatasetsFull();

  if (slug) {
    const one = getDataset(slug);
    if (!one) {
      return { nodes: [], edges: [], endpoints: [], error: 'Connection not found' };
    }
    datasets = [one];
  }

  const nodes = [];
  const edges = [];
  const endpoints = [];

  const rootId = slug ? `root:${slug}` : 'root';
  nodes.push({
    id: rootId,
    label: slug ? `API — ${slug}` : 'Database to API',
    group: 'root',
    shape: 'box',
  });

  for (const dataset of datasets) {
    const dsId = `dataset:${dataset.slug}`;
    nodes.push({
      id: dsId,
      label: dataset.slug,
      group: 'dataset',
      title: buildDatasetTooltip(dataset),
    });
    edges.push({ from: rootId, to: dsId });

    let resources = [];
    try {
      const driver = createDriver(dataset);
      resources =
        dataset.engine === 'nosql'
          ? await driver.listCollections()
          : await driver.listTables();
    } catch (err) {
      nodes.push({
        id: `error:${dataset.slug}`,
        label: `Error: ${err.message}`,
        group: 'error',
      });
      edges.push({ from: dsId, to: `error:${dataset.slug}` });
      continue;
    }

    const blacklist =
      dataset.engine === 'nosql'
        ? dataset.collectionBlacklist
        : dataset.tableBlacklist;

    for (const resource of resources.slice(0, 50)) {
      if (blacklist.includes(resource)) {
        continue;
      }

      const tableId = `table:${dataset.slug}:${resource}`;
      nodes.push({
        id: tableId,
        label: resource,
        group: 'table',
        title: dataset.engine === 'nosql' ? 'Collection' : 'Table',
      });
      edges.push({ from: dsId, to: tableId });

      const specs = buildEndpointSpecs(dataset, resource);
      for (const spec of specs) {
        const epId = `ep:${dataset.slug}:${resource}:${spec.operationId}`;
        nodes.push({
          id: epId,
          label: spec.shortLabel,
          group: 'endpoint',
          font: { size: 10 },
          title: spec.summary,
        });
        edges.push({ from: tableId, to: epId, dashes: true });
        endpoints.push(spec);
      }
    }
  }

  return { nodes, edges, endpoints, dataset: slug ?? null };
}

function buildDatasetTooltip(dataset) {
  return [
    `Type: ${dataset.type}`,
    `Engine: ${dataset.engine}`,
    `Database: ${dataset.name}`,
    `Host: ${dataset.server}:${dataset.port}`,
    `Auth (DB): ${dataset.username || '—'}`,
    `Public API auth: none (read-only)`,
  ].join('\n');
}

function buildEndpointSpecs(dataset, resource) {
  const base = `/${dataset.slug}/${resource}`;
  const specs = [];

  for (const format of FORMATS) {
    specs.push({
      operationId: `list_${resource}_${format}`,
      dataset: dataset.slug,
      resource,
      method: 'GET',
      path: `${base}.${format}`,
      shortLabel: `GET .${format}`,
      summary: `List all rows (${format})`,
      authorization: publicAuth(),
      queryParams: ['order_by', 'direction', 'limit', 'offset', 'callback'],
      pathParams: ['format'],
      responses: { '200': `${format} document`, '404': 'Error JSON' },
    });
  }

  for (const format of FORMATS) {
    specs.push({
      operationId: `by_id_${resource}_${format}`,
      dataset: dataset.slug,
      resource,
      method: 'GET',
      path: `${base}/{id}.${format}`,
      shortLabel: `GET /:id.${format}`,
      summary: `Row by primary key (${format})`,
      authorization: publicAuth(),
      pathParams: ['id', 'format'],
      responses: { '200': `${format} document`, '404': 'Error JSON' },
    });
  }

  for (const format of FORMATS) {
    specs.push({
      operationId: `filter_${resource}_${format}`,
      dataset: dataset.slug,
      resource,
      method: 'GET',
      path: `${base}/{column}/{value}.${format}`,
      shortLabel: `GET /:col/:val.${format}`,
      summary: `Filter by field (${format})`,
      authorization: publicAuth(),
      queryParams: ['order_by', 'direction', 'limit', 'offset'],
      pathParams: ['column', 'value', 'format'],
      responses: { '200': `${format} document`, '404': 'Error JSON' },
    });
  }

  specs.push({
    operationId: `admin_list_${resource}`,
    dataset: dataset.slug,
    resource,
    method: 'GET',
    path: `/admin/api/data/${dataset.slug}/tables/${resource}/rows`,
    shortLabel: 'ADMIN list',
    summary: 'List rows (admin, paginated)',
    authorization: adminAuth(),
    queryParams: ['page', 'limit', 'search'],
    responses: { '200': 'JSON rows + total', '401': 'Unauthorized' },
  });

  specs.push({
    operationId: `admin_create_${resource}`,
    dataset: dataset.slug,
    resource,
    method: 'POST',
    path: `/admin/api/data/${dataset.slug}/tables/${resource}/rows`,
    shortLabel: 'ADMIN create',
    summary: 'Create row (admin)',
    authorization: adminAuth(),
    requestBody: 'application/json object',
    responses: { '201': 'Created row', '401': 'Unauthorized' },
  });

  specs.push({
    operationId: `admin_update_${resource}`,
    dataset: dataset.slug,
    resource,
    method: 'PUT',
    path: `/admin/api/data/${dataset.slug}/tables/${resource}/rows/{id}`,
    shortLabel: 'ADMIN update',
    summary: 'Update row (admin)',
    authorization: adminAuth(),
    requestBody: 'application/json object',
    pathParams: ['id'],
    responses: { '200': 'Updated row', '401': 'Unauthorized' },
  });

  specs.push({
    operationId: `admin_delete_${resource}`,
    dataset: dataset.slug,
    resource,
    method: 'DELETE',
    path: `/admin/api/data/${dataset.slug}/tables/${resource}/rows/{id}`,
    shortLabel: 'ADMIN delete',
    summary: 'Delete row (admin)',
    authorization: adminAuth(),
    pathParams: ['id'],
    responses: { '200': 'OK', '401': 'Unauthorized' },
  });

  return specs;
}

function publicAuth() {
  return {
    type: 'none',
    description: 'No authentication. Use read-only DB credentials in config.',
  };
}

function adminAuth() {
  return {
    type: 'cookie',
    name: 'db_api_admin',
    description: 'Signed session from POST /admin/api/auth/login',
  };
}
