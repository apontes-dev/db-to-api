import {
  SESSION_COOKIE,
  getSession,
  parseSessionCookie,
} from '../admin/auth.js';

export function requireAdmin(req, res, next) {
  const sessionId = parseSessionCookie(req.cookies?.[SESSION_COOKIE]);
  const session = getSession(sessionId);

  if (!session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  req.adminUser = session.username;
  next();
}
