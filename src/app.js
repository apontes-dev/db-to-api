import express from 'express';
import { apiRouter } from './routes/api.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', true);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.use(apiRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: 'Not found',
      hint: 'Try /:dataset/:table.json — see README for API structure',
    });
  });

  return app;
}
