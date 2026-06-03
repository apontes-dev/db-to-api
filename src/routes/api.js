import { Router } from 'express';
import { parseRequest, runQuery } from '../services/queryService.js';
import { renderResponse } from '../renderers/index.js';
import { listDatasets } from '../registry.js';
import { ApiError } from '../errors.js';

export const apiRouter = Router();

function handleApi(req, res, next) {
  (async () => {
    const request = parseRequest(
      req.params.db,
      req.params.table,
      {
        column: req.params.column,
        value: req.params.value,
        format: req.params.format,
      },
      req.query,
    );

    const results = await runQuery(request);
    renderResponse(res, request.format, results, request);
  })().catch(next);
}

apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    datasets: listDatasets(),
  });
});

apiRouter.get('/:db/:table/:column/:value.:format', handleApi);
apiRouter.get('/:db/:table/:value.:format', handleApi);
apiRouter.get('/:db/:table.:format', handleApi);

apiRouter.use((err, _req, res, _next) => {
  const status = err instanceof ApiError ? err.statusCode : 500;
  const message = err.message || 'Internal Server Error';

  if (res.headersSent) {
    return;
  }

  const accepts = _req.accepts(['json', 'html', 'xml']);
  if (accepts === 'html' && status === 404) {
    res.status(status).type('text/html').send(`<h1>${message}</h1>`);
    return;
  }

  res.status(status).json({ error: message });
});
