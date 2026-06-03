import { logRequest } from '../admin/logger.js';
import { recordRequest } from '../admin/stats.js';

export function requestLogger(req, res, next) {
  if (req.path.startsWith('/admin')) {
    return next();
  }

  const started = Date.now();

  res.on('finish', () => {
    const durationMs = Date.now() - started;
    const dataset = req.params?.db ?? null;

    recordRequest({
      dataset,
      durationMs,
      statusCode: res.statusCode,
      path: req.originalUrl,
    });

    logRequest({
      level: res.statusCode >= 400 ? 'error' : 'info',
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs,
      dataset,
      ip: req.ip,
    });
  });

  next();
}
