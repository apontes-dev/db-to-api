const SENSITIVE_HEADER_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'x-auth-token',
  'proxy-authorization',
]);

const SENSITIVE_BODY_KEYS =
  /password|secret|token|api[_-]?key|authorization|credential/i;

const MAX_STRING = 16_384;

export function sanitizeHeaders(headers = {}) {
  const out = {};
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (SENSITIVE_HEADER_KEYS.has(lower)) {
      out[key] = redactValue(value);
    } else {
      out[key] = truncate(value);
    }
  }
  return out;
}

export function sanitizeBody(body) {
  if (body == null) {
    return null;
  }
  if (Buffer.isBuffer(body)) {
    return truncate(body.toString('utf8'));
  }
  if (typeof body === 'string') {
    return truncate(body);
  }
  if (typeof body === 'object') {
    return sanitizeObject(body);
  }
  return body;
}

function sanitizeObject(obj, depth = 0) {
  if (depth > 8) {
    return '[max depth]';
  }
  if (Array.isArray(obj)) {
    return obj.slice(0, 100).map((item) => sanitizeObject(item, depth + 1));
  }
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_BODY_KEYS.test(key)) {
      out[key] = '[redacted]';
    } else if (value && typeof value === 'object') {
      out[key] = sanitizeObject(value, depth + 1);
    } else {
      out[key] = truncate(value);
    }
  }
  return out;
}

function redactValue(value) {
  const str = String(value ?? '');
  if (str.length <= 8) {
    return '[redacted]';
  }
  return `${str.slice(0, 4)}…[redacted]`;
}

function truncate(value) {
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  if (str.length <= MAX_STRING) {
    return value;
  }
  return `${str.slice(0, MAX_STRING)}…[truncated]`;
}
