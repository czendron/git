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

// Links that carry their own data, signed so that nobody can make one up.
export function createSigner(secret, purpose) {
  // 128 bits of the signature is plenty, and keeps the link short enough for a text message.
  const sign = (data) => createHmac('sha256', secret).update(`${purpose}.${data}`).digest('base64url').slice(0, 22);
  return {
    seal(value) {
      const data = Buffer.from(JSON.stringify(value)).toString('base64url');
      return `${data}.${sign(data)}`;
    },
    open(token) {
      const [data, signature] = String(token).split('.');
      if (!signature || !safeEqual(signature, sign(data))) return null;
      return JSON.parse(Buffer.from(data, 'base64url'));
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
  // Old entries are dropped as time passes, so visitors' addresses aren't kept around.
  setInterval(() => [...hits.keys()].forEach(recent), windowMs).unref();
  return {
    blocked: (key) => recent(key).length >= limit,
    hit: (key) => hits.set(key, [...recent(key), Date.now()]),
    reset: (key) => hits.delete(key),
  };
}
