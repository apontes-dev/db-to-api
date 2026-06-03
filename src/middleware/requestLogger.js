import crypto from 'node:crypto';
import { logRequest } from '../admin/logger.js';
import { recordRequest } from '../admin/stats.js';
import { sanitizeHeaders, sanitizeBody } from '../admin/logSanitizer.js';

const SKIP_PREFIXES = [
  '/admin/app.js',
  '/admin/data-editor.js',
  '/admin/styles.css',
  '/admin/index.html',
  '/docs/swagger-ui',
];

function shouldSkip(path) {
  if (path === '/favicon.ico') {
    return true;
  }
  return SKIP_PREFIXES.some((p) => path.startsWith(p));
}

function captureResponseBody(res, maxLen = 8192) {
  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);
  const originalEnd = res.end.bind(res);

  const store = (chunk) => {
    if (res.locals._responseBody != null) {
      return;
    }
    try {
      const str =
        typeof chunk === 'string'
          ? chunk
          : Buffer.isBuffer(chunk)
            ? chunk.toString('utf8')
            : JSON.stringify(chunk);
      res.locals._responseBody =
        str.length > maxLen ? `${str.slice(0, maxLen)}…[truncated]` : str;
    } catch {
      res.locals._responseBody = '[unserializable]';
    }
  };

  res.json = function json(body) {
    store(body);
    return originalJson(body);
  };

  res.send = function send(body) {
    store(body);
    return originalSend(body);
  };

  res.end = function end(chunk, ...args) {
    if (chunk) {
      store(chunk);
    }
    return originalEnd(chunk, ...args);
  };
}

export function requestLogger(req, res, next) {
  if (shouldSkip(req.path)) {
    return next();
  }

  captureResponseBody(res);
  const started = Date.now();
  const requestId = crypto.randomUUID();

  res.on('finish', () => {
    const durationMs = Date.now() - started;
    const dataset = req.params?.db ?? req.params?.slug ?? null;
    const isAdmin = req.path.startsWith('/admin');

    if (!isAdmin) {
      recordRequest({
        dataset,
        durationMs,
        statusCode: res.statusCode,
        path: req.originalUrl,
      });
    }

    let responseBody = res.locals._responseBody;
    if (responseBody && typeof responseBody === 'string') {
      try {
        responseBody = JSON.parse(responseBody);
      } catch {
        /* keep string */
      }
    }

    logRequest({
      level: res.statusCode >= 400 ? 'error' : 'info',
      requestId,
      type: isAdmin ? 'admin' : 'api',
      method: req.method,
      path: req.path,
      url: req.originalUrl,
      statusCode: res.statusCode,
      statusMessage: res.statusMessage,
      durationMs,
      dataset,
      ip: req.ip,
      ips: req.ips,
      protocol: req.protocol,
      httpVersion: req.httpVersion,
      hostname: req.hostname,
      secure: req.secure,
      userAgent: req.get('user-agent'),
      referer: req.get('referer'),
      contentType: req.get('content-type'),
      contentLength: req.get('content-length'),
      accept: req.get('accept'),
      query: sanitizeBody(req.query),
      params: sanitizeBody(req.params),
      headers: sanitizeHeaders(req.headers),
      body: sanitizeBody(req.body),
      responseHeaders: sanitizeHeaders(
        typeof res.getHeaders === 'function' ? res.getHeaders() : {},
      ),
      responseBody: sanitizeBody(responseBody),
      responseContentType: res.getHeader?.('content-type'),
      responseContentLength: res.getHeader?.('content-length'),
    });
  });

  next();
}
