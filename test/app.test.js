import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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

const OWNER_PIN = '70417041';
const DETAILS = { name: 'Sam Rivers', email: 'sam@example.com', consent: 'yes' };
const PRIVATE = /Sam Rivers|sam@example\.com/;

test('bigger rewards count every stamp and are claimed one by one', async () => {
  const slug = await createCafe({ name: 'Levels', bonus: [{ stamps: 5, reward: 'a free breakfast' }] });
  const { token } = await newCard(slug);
  const staff = await staffBrowser(slug);
  const call = (action, json) => staff(`/api/s/${slug}/${action}`, { json });

  assert.deepEqual((await call('stamp', { card: token, amount: 3 })).json().card.ready, []);
  const fifth = (await call('stamp', { card: token, amount: 2 })).json().card;
  assert.deepEqual(fifth.ready.map((bonus) => bonus.reward), ['a free breakfast']);
  const bonusId = fifth.ready[0].id;

  // The card's own reward works as before and leaves the bigger one waiting.
  const emptied = (await call('redeem', { card: token })).json().card;
  assert.deepEqual([emptied.stamps, emptied.total, emptied.ready.length], [2, 5, 1]);
  const live = (await browser()(`/api/cards/${token}`)).json();
  assert.deepEqual(live.ready, ['a free breakfast']);
  assert.match((await browser()(`/card/${token}`)).body, /Ready: a free breakfast\. Show this to staff\./);

  const given = (await call('redeem', { card: token, bonusId })).json();
  assert.equal(given.card.stamps, 2, 'a bigger reward uses up no stamps');
  assert.deepEqual(given.card.ready, []);
  assert.equal(given.stats.rewards, 2);
  assert.equal((await call('redeem', { card: token, bonusId })).status, 409);
  assert.equal((await call('undo', { eventId: given.eventId })).json().card.ready.length, 1);

  // Another customer's card can't claim it, and undoing the stamps that earned one removes it.
  const other = await newCard(slug);
  assert.equal((await call('redeem', { card: other.token, bonusId })).status, 409);
  const five = (await call('stamp', { card: other.token, amount: 5 })).json();
  assert.equal(five.card.ready.length, 1);
  const undone = (await call('undo', { eventId: five.eventId })).json().card;
  assert.deepEqual([undone.stamps, undone.total, undone.ready], [0, 0, []]);
});

test('a bigger reward added later is not handed out for past stamps', () => {
  const store = openDb(':memory:');
  const cafe = store.createCafe({ ...CAFE, logo: undefined, pinHash: 'unused' });
  const card = store.createCard(cafe.id);
  store.addStamps(card, 5);
  store.addStamps(card, 1);
  store.updateCafe(cafe.id, { ...CAFE, logo: undefined, bonus: [{ stamps: 5, reward: 'a free breakfast' }] });
  store.addStamps(card, 1);
  assert.deepEqual(store.readyBonus(card.id), []);
  store.addStamps(card, 3);
  assert.equal(store.readyBonus(card.id).length, 1);
  store.close();
});

test('card sizes and bigger rewards are validated', async () => {
  const admin = await adminBrowser();
  const bad = [
    { stampsNeeded: 21 },
    { bonus: [{ stamps: 3, reward: 'not bigger than the card' }] },
    { bonus: [{ stamps: 10, reward: '' }] },
    { bonus: [{ stamps: '', reward: 'no number' }] },
    { bonus: [{ stamps: 10, reward: 'one' }, { stamps: 10, reward: 'two' }] },
    { bonus: [5, 10, 15, 20].map((stamps) => ({ stamps, reward: 'too many' })) },
  ];
  for (const change of bad) {
    const response = await admin('/admin/cafes', { json: { ...CAFE, ...change } });
    assert.equal(response.status, 400, JSON.stringify(change));
  }
  await createCafe({ name: 'Big Card', stampsNeeded: 20, bonus: [{ stamps: '', reward: '' }] });
});

test('without the optional service nobody is asked for a name', async () => {
  const slug = await createCafe({ name: 'Plain' });
  const { customer, token } = await newCard(slug);
  assert.doesNotMatch((await customer(`/card/${token}`)).body, /Add your name/);
  assert.equal((await customer(`/card/${token}/details`, { form: DETAILS })).status, 404);
  assert.equal((await customer(`/o/${slug}`)).status, 404);
  assert.equal((await customer(`/o/${slug}/login`, { form: { pin: CAFE.pin } })).status, 404);
});

test('only the owner sees the customers who chose to share', async () => {
  const slug = await createCafe({ name: 'Sharing', customerDetails: true, ownerPin: OWNER_PIN });
  const { customer, token } = await newCard(slug);
  await newCard(slug); // stays anonymous and unused
  const staff = await staffBrowser(slug);
  const share = (details) => customer(`/card/${token}/details`, { form: details });

  assert.match((await customer(`/card/${token}`)).body, /Add your name/);
  assert.equal((await share({ ...DETAILS, consent: '' })).status, 400);
  assert.equal((await share({ ...DETAILS, email: 'nope' })).status, 400);
  assert.equal((await share(DETAILS)).status, 303);

  // The card's QR code gets shown around, so details are never put on the card or sent to staff.
  assert.doesNotMatch((await customer(`/card/${token}`)).body, PRIVATE);
  const stamped = await staff(`/api/s/${slug}/stamp`, { json: { card: token, amount: 2 } });
  assert.doesNotMatch(stamped.body, PRIVATE);
  assert.doesNotMatch((await staff(`/o/${slug}`)).body, PRIVATE);

  const owner = browser();
  assert.equal((await owner(`/o/${slug}/login`, { form: { pin: CAFE.pin } })).status, 401);
  assert.equal((await owner(`/o/${slug}/login`, { form: { pin: OWNER_PIN } })).status, 303);
  let page = (await owner(`/o/${slug}`)).body;
  assert.match(page, /Sam Rivers/);
  assert.match(page, /sam@example\.com/);
  assert.match(page, /1 visit · 2 stamps · 0 rewards/);
  assert.match(page, /data-report="used">1</);
  assert.match(page, /data-report="unused">1</);

  assert.equal((await customer(`/card/${token}/details/remove`, { method: 'POST' })).status, 303);
  page = (await owner(`/o/${slug}`)).body;
  assert.doesNotMatch(page, PRIVATE);
  assert.match(page, /data-report="used">1</);
});

test('the owner PIN is required and never matches the staff PIN', async () => {
  const admin = await adminBrowser();
  for (const change of [{}, { ownerPin: '123' }, { ownerPin: CAFE.pin }]) {
    const response = await admin('/admin/cafes', { json: { ...CAFE, customerDetails: true, ...change } });
    assert.equal(response.status, 400, JSON.stringify(change));
  }
  const slug = await createCafe({ name: 'Two Pins', customerDetails: true, ownerPin: OWNER_PIN });
  const save = async (change) => (await admin(`/admin/cafes/${slug}`, {
    json: { ...CAFE, name: 'Two Pins', logo: '', pin: '', customerDetails: true, ...change },
  })).status;
  assert.equal(await save({ ownerPin: CAFE.pin }), 400);
  assert.equal(await save({ pin: OWNER_PIN }), 400);
  assert.equal(await save({}), 200, 'blank fields keep both PINs');

  const login = () => browser()(`/o/${slug}/login`, { form: { pin: OWNER_PIN } });
  assert.equal((await login()).status, 303);
  assert.equal(await save({ customerDetails: false }), 200);
  assert.equal((await login()).status, 404, 'switching the service off closes the owner page');
});

test('the yearly report splits cards used and not used, in Queensland time', () => {
  const store = openDb(':memory:');
  const cafe = store.createCafe({ ...CAFE, logo: undefined, pinHash: 'unused' });
  const regular = store.createCard(cafe.id, Date.parse('2027-02-01T00:00:00Z'));
  const quiet = store.createCard(cafe.id, Date.parse('2027-02-01T00:00:00Z'));
  store.createCard(cafe.id, Date.parse('2028-03-01T00:00:00Z'));
  store.saveDetails(quiet.id, { name: 'Alex', email: '' });
  store.addStamps(regular, 1, Date.parse('2027-02-02T00:00:00Z'));
  // 14:30 UTC on 31 December is already the new year in Noosa.
  store.addStamps(regular, 1, Date.parse('2027-12-31T14:30:00Z'));

  const report = store.yearReport(cafe.id, 'Australia/Brisbane', 2027);
  assert.deepEqual([report.used, report.unused, report.anonymous], [1, 1, 1]);
  assert.deepEqual(report.people, [{ name: 'Alex', email: null, visits: 0, stamps: 0, rewards: 0, last: null }]);
  assert.deepEqual(report.years, [2028, 2027]);
  assert.equal(store.yearReport(cafe.id, 'Australia/Brisbane', 2028).used, 1);
  store.close();
});

test('cards point to the 3D cup, which is sent compressed and kept by the phone', async () => {
  const slug = await createCafe({ name: 'Cup Café' });
  const { customer, token } = await newCard(slug);
  const address = /data-module="(\/vendor\/cup3d-[0-9a-f]{12}\.js)"/;
  const [, module] = address.exec((await customer(`/card/${token}`)).body);
  assert.equal(address.exec((await browser()(`/c/${slug}`)).body)[1], module);
  const response = await customer(module, { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /javascript/);
  assert.equal(response.headers.get('content-encoding'), 'gzip');
  assert.match(response.headers.get('cache-control'), /immutable/);
  assert.match(response.body, /createCup/);
});

test('a database from the first version is upgraded without losing stamps', () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'loyalty-'));
  const file = path.join(folder, 'old.db');
  const old = new DatabaseSync(file);
  old.exec(`
    CREATE TABLE cafes (id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, reward TEXT NOT NULL,
      stamps_needed INTEGER NOT NULL, bg_color TEXT NOT NULL, accent_color TEXT NOT NULL, logo BLOB,
      pin_hash TEXT NOT NULL, updated_at INTEGER NOT NULL);
    CREATE TABLE cards (id INTEGER PRIMARY KEY, cafe_id INTEGER NOT NULL, token TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL, stamps INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE TABLE events (id INTEGER PRIMARY KEY, cafe_id INTEGER NOT NULL, card_id INTEGER NOT NULL,
      type TEXT NOT NULL, amount INTEGER NOT NULL, undone INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    INSERT INTO cafes VALUES (1, 'old', 'Old', 'a free coffee', 8, '#000000', '#ffffff', NULL, 'x', 1);
    INSERT INTO cards VALUES (1, 1, 'kept', 'ABCDEF', 2, 1);
    INSERT INTO events VALUES (1, 1, 1, 'redeem', 8, 0, 1);
  `);
  old.close();

  const store = openDb(file);
  const card = store.cardByToken('kept');
  assert.deepEqual([card.stamps, card.total], [2, 10]);
  assert.deepEqual(store.cafeBySlug('old').bonus, []);
  store.close();
  openDb(file).close(); // opening it again changes nothing
  rmSync(folder, { recursive: true });
});
