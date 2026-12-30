import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function safeEqual(a, b) {
  const digest = (value) => createHash('sha256').update(String(value)).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function hashPin(pin) {
  const salt = randomBytes(16);
  return `${salt.toString('base64url')}.${scryptSync(pin, salt, 32).toString('base64url')}`;
}

export function verifyPin(pin, stored) {
  const [salt, hash] = stored.split('.');
  const actual = scryptSync(pin, Buffer.from(salt, 'base64url'), 32);
  return timingSafeEqual(actual, Buffer.from(hash, 'base64url'));
}

// Stateless signed cookies: "<expiry>.<signature of subject and expiry>".
export function createSessions(secret) {
  const sign = (data) => createHmac('sha256', secret).update(data).digest('base64url');
  return {
    issue(subject, ttlMs) {
      const expires = Date.now() + ttlMs;
      return `${expires}.${sign(`${subject}.${expires}`)}`;
    },
    check(subject, value) {
      const [expires, signature] = (value || '').split('.');
      if (!signature || !(Number(expires) > Date.now())) return false;
      return safeEqual(signature, sign(`${subject}.${expires}`));
    },
  };
}

export function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const at = part.indexOf('=');
    if (at > -1 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return undefined;
}

// In-memory sliding window. Enough for a single server process.
export function createLimiter({ limit, windowMs }) {
  const hits = new Map();
  const recent = (key) => {
    const cutoff = Date.now() - windowMs;
    const list = (hits.get(key) || []).filter((time) => time > cutoff);
    if (list.length) hits.set(key, list);
    else hits.delete(key);
    return list;
  };
  return {
    blocked: (key) => recent(key).length >= limit,
    hit: (key) => hits.set(key, [...recent(key), Date.now()]),
    reset: (key) => hits.delete(key),
  };
}
