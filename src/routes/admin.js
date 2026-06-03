import { Router } from 'express';
import {
  createSession,
  destroySession,
  signSessionCookie,
  SESSION_COOKIE,
  parseSessionCookie,
  getSession,
} from '../admin/auth.js';
import { verifyAdminCredentials, ensureAdminUser } from '../storage/adminStore.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import {
  listConnections,
  getConnection,
  createConnection,
  patchConnection,
  deleteConnection,
  testConnection,
} from '../admin/connectionService.js';
import { getLogs } from '../admin/logger.js';
import { getMetricsSummary } from '../admin/stats.js';
import { buildRestGraph } from '../admin/restGraph.js';
import { generateOpenApiSpec } from '../openapi/specGenerator.js';
import { getLogById } from '../admin/logger.js';
import { fetchAllDatabaseStats, fetchDatabaseStats } from '../admin/dbStats.js';
import * as dataService from '../admin/dataService.js';

export const adminRouter = Router();

adminRouter.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password) {
    res.status(400).json({ error: 'Username and password required' });
    return;
  }

  const result = await verifyAdminCredentials(username, password);
  if (!result.ok) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const session = createSession(username);
  res.cookie(SESSION_COOKIE, signSessionCookie(session.id), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: session.expiresAt - Date.now(),
  });

  const admin = await ensureAdminUser();
  res.json({
    username,
    mustChangePassword: admin.mustChangePassword ?? false,
  });
});

adminRouter.post('/api/auth/logout', (req, res) => {
  const sessionId = parseSessionCookie(req.cookies?.[SESSION_COOKIE]);
  destroySession(sessionId);
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true });
});

adminRouter.get('/api/auth/me', (req, res) => {
  const sessionId = parseSessionCookie(req.cookies?.[SESSION_COOKIE]);
  const session = getSession(sessionId);
  if (!session) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }
  res.json({ username: session.username });
});

adminRouter.use('/api', requireAdmin);

adminRouter.get('/api/dashboard', async (_req, res) => {
  const metrics = getMetricsSummary();
  const connections = listConnections();
  res.json({
    connections: connections.length,
    metrics,
    logs: getLogs({ limit: 10 }),
  });
});

adminRouter.get('/api/connections', (_req, res) => {
  res.json(listConnections());
});

adminRouter.get('/api/connections/:slug', (req, res) => {
  const conn = getConnection(req.params.slug);
  if (!conn) {
    res.status(404).json({ error: 'Connection not found' });
    return;
  }
  res.json(conn);
});

adminRouter.post('/api/connections', async (req, res) => {
  try {
    const { connectionName, name: _legacyName, ...config } = req.body ?? {};
    const label = connectionName ?? _legacyName;
    if (!label) {
      res.status(400).json({ error: 'Connection name is required' });
      return;
    }
    const created = await createConnection(label, config);
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

adminRouter.put('/api/connections/:slug', async (req, res) => {
  try {
    const updated = await patchConnection(req.params.slug, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

adminRouter.delete('/api/connections/:slug', async (req, res) => {
  const deleted = await deleteConnection(req.params.slug);
  if (!deleted) {
    res.status(404).json({ error: 'Connection not found' });
    return;
  }
  res.json({ ok: true });
});

adminRouter.post('/api/connections/:slug/test', async (req, res) => {
  const result = await testConnection(req.params.slug);
  res.json(result);
});

adminRouter.get('/api/logs', (req, res) => {
  const limit = Number(req.query.limit ?? 100);
  res.json(
    getLogs({
      limit,
      level: req.query.level,
      dataset: req.query.dataset,
      type: req.query.type,
      search: req.query.search,
    }),
  );
});

adminRouter.get('/api/logs/:id', (req, res) => {
  const log = getLogById(req.params.id);
  if (!log) {
    res.status(404).json({ error: 'Log not found' });
    return;
  }
  res.json(log);
});

adminRouter.get('/api/stats', (_req, res) => {
  res.json(getMetricsSummary());
});

adminRouter.get('/api/stats/databases', async (_req, res) => {
  const stats = await fetchAllDatabaseStats();
  res.json(stats);
});

adminRouter.get('/api/stats/databases/:slug', async (req, res) => {
  const stats = await fetchDatabaseStats(req.params.slug);
  if (!stats) {
    res.status(404).json({ error: 'Connection not found' });
    return;
  }
  res.json(stats);
});

adminRouter.get('/api/rest-graph', async (req, res) => {
  try {
    const slug = req.query.slug ?? req.query.dataset ?? undefined;
    const graph = await buildRestGraph({ slug });
    res.json(graph);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

adminRouter.get('/api/openapi', async (req, res) => {
  try {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const slug = req.query.slug ?? req.query.dataset ?? undefined;
    const spec = await generateOpenApiSpec({ baseUrl, datasetSlug: slug });
    if (!spec) {
      res.status(404).json({ error: 'Connection not found' });
      return;
    }
    res.json(spec);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


function handleDataError(err, res) {
  const status = err.statusCode ?? 500;
  res.status(status).json({ error: err.message || 'Internal Server Error' });
}

adminRouter.get('/api/data/:slug/tables', async (req, res) => {
  try {
    res.json(await dataService.listEditableTables(req.params.slug));
  } catch (err) {
    handleDataError(err, res);
  }
});

adminRouter.get('/api/data/:slug/tables/:table/schema', async (req, res) => {
  try {
    res.json(await dataService.getTableSchema(req.params.slug, req.params.table));
  } catch (err) {
    handleDataError(err, res);
  }
});

adminRouter.get('/api/data/:slug/tables/:table/rows', async (req, res) => {
  try {
    res.json(
      await dataService.listRows(req.params.slug, req.params.table, {
        page: Number(req.query.page ?? 1),
        limit: Number(req.query.limit ?? 50),
        search: req.query.search ?? '',
      }),
    );
  } catch (err) {
    handleDataError(err, res);
  }
});

adminRouter.get('/api/data/:slug/tables/:table/rows/:id', async (req, res) => {
  try {
    res.json(await dataService.getRow(req.params.slug, req.params.table, req.params.id));
  } catch (err) {
    handleDataError(err, res);
  }
});

adminRouter.post('/api/data/:slug/tables/:table/rows', async (req, res) => {
  try {
    const row = await dataService.createRow(req.params.slug, req.params.table, req.body);
    res.status(201).json(row);
  } catch (err) {
    handleDataError(err, res);
  }
});

adminRouter.put('/api/data/:slug/tables/:table/rows/:id', async (req, res) => {
  try {
    res.json(
      await dataService.updateRow(
        req.params.slug,
        req.params.table,
        req.params.id,
        req.body,
      ),
    );
  } catch (err) {
    handleDataError(err, res);
  }
});

adminRouter.delete('/api/data/:slug/tables/:table/rows/:id', async (req, res) => {
  try {
    res.json(
      await dataService.deleteRow(req.params.slug, req.params.table, req.params.id),
    );
  } catch (err) {
    handleDataError(err, res);
  }
});
