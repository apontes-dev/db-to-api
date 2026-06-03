import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiRouter } from './routes/api.js';
import { adminRouter } from './routes/admin.js';
import { docsRouter } from './routes/docs.js';
import { requestLogger } from './middleware/requestLogger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '..', 'public');

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', true);

  app.use(cookieParser());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.use(requestLogger);

  app.use('/admin', express.static(path.join(publicDir, 'admin')));
  app.get('/admin', (_req, res) => {
    res.redirect('/admin/');
  });

  app.use('/admin', adminRouter);
  app.use(docsRouter);
  app.use(apiRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: 'Not found',
      hint: 'Try /:dataset/:table.json, /docs/, or /admin/',
    });
  });

  return app;
}
