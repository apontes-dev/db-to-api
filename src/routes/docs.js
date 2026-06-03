import { Router } from 'express';
import { generateOpenApiSpec } from '../openapi/specGenerator.js';

export const docsRouter = Router();

docsRouter.get('/openapi.json', async (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const dataset = req.query.dataset ?? req.query.slug ?? undefined;
  const spec = await generateOpenApiSpec({ baseUrl, datasetSlug: dataset });
  if (!spec) {
    res.status(404).json({ error: 'Dataset not found' });
    return;
  }
  res.json(spec);
});

docsRouter.get('/docs', (_req, res) => {
  res.redirect('/docs/');
});

docsRouter.get('/docs/', (req, res) => {
  const dataset = req.query.dataset ?? '';
  res.type('text/html').send(getSwaggerHtml(dataset));
});

function getSwaggerHtml(dataset = '') {
  const specUrl = dataset
    ? `/openapi.json?dataset=${encodeURIComponent(dataset)}`
    : '/openapi.json';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Database to API — Swagger</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.21.0/swagger-ui.css">
  <style>body { margin: 0; } .top-bar { padding: 0.75rem 1rem; background: #1a2332; color: #e7ecf3; font-family: system-ui,sans-serif; font-size: 0.9rem; }</style>
</head>
<body>
  <div class="top-bar">OpenAPI spec: <code>${specUrl}</code> — filter with <code>?dataset=slug</code> on this page URL</div>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.21.0/swagger-ui-bundle.js"></script>
  <script>
    SwaggerUIBundle({
      url: '${specUrl}',
      dom_id: '#swagger-ui',
      deepLinking: true,
      presets: [SwaggerUIBundle.presets.apis, SwaggerUIBundle.SwaggerUIStandalonePreset],
      layout: 'StandaloneLayout',
    });
  </script>
</body>
</html>`;
}
