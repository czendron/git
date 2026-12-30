// Starts the app on a free port with an empty database, and drives it like a browser would.
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';

export async function startApp(overrides = {}) {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'loyalty-test-'));
  const db = openDb(path.join(dataDir, 'loyalty.db'));
  const config = {
    adminPassword: 'admin-secret', sessionSecret: 'test-signing-secret', baseUrl: '', brandName: 'Test Brand',
    timeZone: 'Australia/Brisbane', trustProxy: false, enquiries: true, dataDir, ...overrides,
  };
  const server = createApp({ config, db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  // Keeps cookies and does not follow redirects.
  function browser() {
    const jar = new Map();
    return async (address, { method = 'GET', json, form, body, headers = {} } = {}) => {
      const init = { method, redirect: 'manual', headers: { ...headers } };
      if (json || form || body) {
        init.method = method === 'GET' ? 'POST' : method;
        if (json) init.headers['content-type'] = 'application/json';
        if (form) init.headers['content-type'] = 'application/x-www-form-urlencoded';
        init.body = json ? JSON.stringify(json) : form ? new URLSearchParams(form).toString() : body;
      }
      if (jar.size) init.headers.cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
      const response = await fetch(base + address, init);
      for (const cookie of response.headers.getSetCookie()) {
        const [pair] = cookie.split(';');
        const at = pair.indexOf('=');
        const value = pair.slice(at + 1);
        if (value) jar.set(pair.slice(0, at), value);
        else jar.delete(pair.slice(0, at));
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      const text = bytes.toString();
      return {
        status: response.status, headers: response.headers, bytes, body: text,
        location: response.headers.get('location'), json: () => JSON.parse(text),
      };
    };
  }

  async function admin() {
    const session = browser();
    const response = await session('/admin/login', { form: { password: config.adminPassword } });
    if (response.status !== 303) throw new Error(`Admin login failed: ${response.status}`);
    return session;
  }

  return {
    db, config, base, browser, admin, dataDir,
    close() {
      server.close();
      db.close();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}
