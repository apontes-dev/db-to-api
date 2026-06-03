import { listDatasetsFull } from '../registry.js';
import { createDriver } from '../drivers/driverFactory.js';

export async function buildRestGraph() {
  const nodes = [];
  const edges = [];
  const datasets = listDatasetsFull();

  nodes.push({
    id: 'root',
    label: 'Database to API',
    group: 'root',
    shape: 'box',
  });

  for (const dataset of datasets) {
    const dsId = `dataset:${dataset.slug}`;
    nodes.push({
      id: dsId,
      label: dataset.slug,
      group: 'dataset',
      title: `${dataset.type} — ${dataset.name}`,
    });
    edges.push({ from: 'root', to: dsId });

    let resources = [];
    try {
      const driver = createDriver(dataset);
      resources =
        dataset.engine === 'nosql'
          ? await driver.listCollections()
          : await driver.listTables();
    } catch {
      resources = [];
    }

    const blacklist =
      dataset.engine === 'nosql'
        ? dataset.collectionBlacklist
        : dataset.tableBlacklist;

    for (const resource of resources.slice(0, 30)) {
      if (blacklist.includes(resource)) {
        continue;
      }

      const tableId = `table:${dataset.slug}:${resource}`;
      nodes.push({
        id: tableId,
        label: resource,
        group: 'table',
      });
      edges.push({ from: dsId, to: tableId });

      const endpoints = [
        `GET /${dataset.slug}/${resource}.json`,
        `GET /${dataset.slug}/${resource}/:id.json`,
        `GET /${dataset.slug}/${resource}/:field/:value.json`,
      ];

      for (const ep of endpoints) {
        const epId = `ep:${dataset.slug}:${resource}:${ep}`;
        nodes.push({
          id: epId,
          label: ep.replace(`GET /${dataset.slug}/`, ''),
          group: 'endpoint',
          font: { size: 11 },
        });
        edges.push({ from: tableId, to: epId, dashes: true });
      }
    }
  }

  return { nodes, edges };
}
