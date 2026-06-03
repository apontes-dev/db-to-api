import crypto from 'node:crypto';

const SESSION_SECRET =
  process.env.SESSION_SECRET ?? 'change-me-in-production-use-long-random-string';
const SESSION_TTL_MS = Number(process.env.SESSION_TTL_MS ?? 8 * 60 * 60 * 1000);

const sessions = new Map();

export function createSession(username) {
  const id = crypto.randomUUID();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  sessions.set(id, { username, expiresAt });
  return { id, expiresAt };
}

export function destroySession(sessionId) {
  sessions.delete(sessionId);
}

export function getSession(sessionId) {
  if (!sessionId) {
    return null;
  }
  const session = sessions.get(sessionId);
  if (!session) {
    return null;
  }
  if (session.expiresAt < Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return session;
}

export function signSessionCookie(sessionId) {
  const payload = Buffer.from(sessionId, 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function parseSessionCookie(cookieValue) {
  if (!cookieValue || typeof cookieValue !== 'string') {
    return null;
  }
  const [payload, sig] = cookieValue.split('.');
  if (!payload || !sig) {
    return null;
  }
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  return Buffer.from(payload, 'base64url').toString('utf8');
}

export const SESSION_COOKIE = 'db_api_admin';
