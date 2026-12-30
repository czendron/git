import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createViews } from '../src/views.js';
import { openDb } from '../src/db.js';

const PNG_1X1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const CAFE = {
  name: 'Demo Café', reward: 'a free coffee', stampsNeeded: 3,
  bgColor: '#2f4a3c', accentColor: '#f2c14e', pin: '482913', logo: PNG_1X1,
};

let db;
let server;
let base;

before(async () => {
  db = openDb(':memory:');
  const config = {
    adminPassword: 'admin-secret', sessionSecret: 'test-signing-secret', baseUrl: '',
    timeZone: 'Australia/Brisbane', trustProxy: false,
  };
  server = createApp({ config, db }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  db.close();
});

// A tiny browser: keeps cookies, does not follow redirects.
function browser() {
  const jar = new Map();
  return async (path, { method = 'GET', json, form, headers = {} } = {}) => {
    const init = { method, redirect: 'manual', headers: { ...headers } };
    if (json || form) {
      init.method = method === 'GET' ? 'POST' : method;
      init.headers['content-type'] = json ? 'application/json' : 'application/x-www-form-urlencoded';
      init.body = json ? JSON.stringify(json) : new URLSearchParams(form).toString();
    }
    if (jar.size) init.headers.cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
    const response = await fetch(base + path, init);
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const at = pair.indexOf('=');
      const value = pair.slice(at + 1);
      if (value) jar.set(pair.slice(0, at), value);
      else jar.delete(pair.slice(0, at));
    }
    const body = await response.text();
    return { status: response.status, headers: response.headers, body, json: () => JSON.parse(body) };
  };
}

async function adminBrowser() {
  const admin = browser();
  assert.equal((await admin('/admin/login', { form: { password: 'admin-secret' } })).status, 303);
  return admin;
}

async function createCafe(overrides = {}) {
  const admin = await adminBrowser();
  const response = await admin('/admin/cafes', { json: { ...CAFE, ...overrides } });
  assert.equal(response.status, 201, response.body);
  return response.json().slug;
}

async function newCard(slug) {
  const customer = browser();
  const response = await customer(`/c/${slug}/cards`, { method: 'POST' });
  assert.equal(response.status, 303);
  return { customer, token: response.headers.get('location').split('/').pop() };
}

async function staffBrowser(slug, pin = CAFE.pin) {
  const staff = browser();
  assert.equal((await staff(`/s/${slug}/login`, { form: { pin } })).status, 303);
  return staff;
}

test('the admin area needs the password', async () => {
  const visitor = browser();
  assert.equal((await visitor('/admin/new')).status, 302);
  assert.equal((await visitor('/admin/cafes', { json: CAFE })).status, 401);
  assert.equal((await visitor('/admin/login', { form: { password: 'nope' } })).status, 401);
  assert.equal((await visitor('/admin/cafes', { json: CAFE })).status, 401);
});

test('café details are validated', async () => {
  const admin = await adminBrowser();
  const bad = [
    { name: '' }, { stampsNeeded: 40 }, { bgColor: 'red;--x:1' }, { pin: '12' },
    { logo: 'data:image/png;base64,bm90IGEgcG5n' },
  ];
  for (const change of bad) {
    const response = await admin('/admin/cafes', { json: { ...CAFE, ...change } });
    assert.equal(response.status, 400, JSON.stringify(change));
  }
});

test('cafés with the same name get different addresses', async () => {
  const first = await createCafe({ name: "Bob's Beans & Co" });
  const second = await createCafe({ name: "Bob's Beans & Co" });
  assert.equal(first, 'bobs-beans-and-co');
  assert.equal(second, 'bobs-beans-and-co-2');
});

test('a returning customer gets the same card back', async () => {
  const slug = await createCafe();
  const { customer, token } = await newCard(slug);

  const revisit = await customer(`/c/${slug}`);
  assert.equal(revisit.status, 302);
  assert.equal(revisit.headers.get('location'), `/card/${token}`);

  const again = await customer(`/c/${slug}/cards`, { method: 'POST' });
  assert.equal(again.headers.get('location'), `/card/${token}`);

  const page = await customer(`/card/${token}`);
  assert.equal(page.status, 200);
  assert.match(page.body, /<svg/);
  assert.equal((await customer('/card/not-a-card')).status, 404);
});

test('staff can stamp, undo and redeem', async () => {
  const slug = await createCafe();
  const { token } = await newCard(slug);
  const staff = await staffBrowser(slug);
  const call = (action, json) => staff(`/api/s/${slug}/${action}`, { json });

  const found = (await call('lookup', { card: token })).json();
  assert.equal(found.card.stamps, 0);
  const byCode = (await call('lookup', { card: ` ${found.card.code.toLowerCase()} ` })).json();
  assert.equal(byCode.card.token, token);

  assert.equal((await call('redeem', { card: token })).status, 409);
  assert.equal((await call('stamp', { card: token, amount: 99 })).status, 400);

  const two = (await call('stamp', { card: token, amount: 2 })).json();
  const more = (await call('stamp', { card: token, amount: 2 })).json();
  assert.equal(more.card.stamps, 4);
  assert.equal(more.card.rewardReady, true);
  assert.match(more.card.status, /Reward ready/);

  // Only the latest action can be undone, and only once.
  assert.equal((await call('undo', { eventId: two.eventId })).status, 409);
  assert.equal((await call('undo', { eventId: more.eventId })).json().card.stamps, 2);
  assert.equal((await call('undo', { eventId: more.eventId })).status, 409);

  await call('stamp', { card: token, amount: 2 });
  const redeemed = (await call('redeem', { card: token })).json();
  assert.equal(redeemed.card.stamps, 1, 'the extra stamp carries over');
  assert.deepEqual(redeemed.stats, { cards: 1, stamps: 4, today: 4, rewards: 1, returning: 0 });

  const live = await browser()(`/api/cards/${token}`);
  assert.equal(live.json().stamps, 1);
});

test('staff only reach cards of their own café', async () => {
  const mine = await createCafe();
  const other = await createCafe({ name: 'Other Place', pin: '555666' });
  const { token } = await newCard(other);

  const outsider = browser();
  assert.equal((await outsider(`/api/s/${mine}/lookup`, { json: { card: token } })).status, 401);

  const staff = await staffBrowser(mine);
  assert.equal((await staff(`/api/s/${mine}/lookup`, { json: { card: token } })).status, 404);
  assert.equal((await staff(`/api/s/${mine}/stamp`, { json: { card: token, amount: 1 } })).status, 404);
  assert.equal((await staff(`/api/s/${other}/stamp`, { json: { card: token, amount: 1 } })).status, 401);
});

test('changing the PIN logs staff out', async () => {
  const slug = await createCafe({ name: 'Pin Change' });
  const staff = await staffBrowser(slug);
  const admin = await adminBrowser();
  const saved = await admin(`/admin/cafes/${slug}`, {
    json: { ...CAFE, name: 'Pin Change', pin: '999000', logo: '' },
  });
  assert.equal(saved.status, 200, saved.body);
  assert.equal((await staff(`/api/s/${slug}/lookup`, { json: { card: 'ABCDEF' } })).status, 401);
  assert.equal((await browser()(`/logo/${slug}`)).status, 200, 'the old logo is kept');
});

test('guessing the PIN is blocked after ten tries', async () => {
  const slug = await createCafe({ name: 'Guess Me' });
  const guesser = browser();
  for (let i = 0; i < 10; i += 1) {
    assert.equal((await guesser(`/s/${slug}/login`, { form: { pin: '000000' } })).status, 401);
  }
  assert.equal((await guesser(`/s/${slug}/login`, { form: { pin: CAFE.pin } })).status, 429);
});

test('names are escaped and other sites cannot post', async () => {
  const slug = await createCafe({ name: '<script>alert(1)</script>' });
  const page = await browser()(`/c/${slug}`);
  assert.doesNotMatch(page.body, /<script>alert/);
  assert.match(page.body, /&lt;script&gt;/);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);

  const forged = await browser()(`/c/${slug}/cards`, {
    method: 'POST', headers: { origin: 'https://elsewhere.example' },
  });
  assert.equal(forged.status, 403);
});

test('"returning" counts visits on different days in Queensland time', () => {
  const store = openDb(':memory:');
  const cafe = store.createCafe({ ...CAFE, logo: undefined, pinHash: 'unused' });
  const sameDay = store.createCard(cafe.id);
  const twoDays = store.createCard(cafe.id);

  // 13:30 UTC is 11:30 pm in Noosa; 14:30 UTC is already the next day there.
  store.addStamps(sameDay, 1, Date.parse('2027-01-01T01:00:00Z'));
  store.addStamps(sameDay, 1, Date.parse('2027-01-01T13:30:00Z'));
  store.addStamps(twoDays, 1, Date.parse('2027-01-01T13:30:00Z'));
  store.addStamps(twoDays, 1, Date.parse('2027-01-01T14:30:00Z'));

  const stats = store.stats(cafe.id, 'Australia/Brisbane', Date.parse('2027-01-01T14:45:00Z'));
  assert.equal(stats.returning, 1);
  assert.equal(stats.today, 1);
  assert.equal(stats.stamps, 4);
  store.close();
});

test('the contact button only appears with a safe link', () => {
  assert.equal(loadConfig({ CONTACT_URL: 'javascript:alert(1)' }).contactUrl, '');
  assert.equal(loadConfig({ CONTACT_URL: 'tel:+61400000000' }).contactUrl, 'tel:+61400000000');
  assert.doesNotMatch(createViews({}).home(), /Get it for your café/);
  const page = createViews({ brandName: 'Test Brand', contactUrl: 'mailto:hello@example.com' }).home();
  assert.match(page, /href="mailto:hello@example.com">Get it for your café/);
  assert.match(page, /Test Brand/);
});
