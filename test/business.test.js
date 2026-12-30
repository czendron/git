import assert from 'node:assert/strict';
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { dailyBackup, listBackups } from '../src/backup.js';
import { loadConfig } from '../src/config.js';
import { leadRows, parseCsv, toCsv } from '../src/csv.js';
import { addDays, addMonths, dayKeys } from '../src/dates.js';
import { openDb } from '../src/db.js';
import { startApp } from './support.js';

const CAFE = {
  name: 'Demo Café', reward: 'a free coffee', stampsNeeded: 8,
  bgColor: '#2f4a3c', accentColor: '#f2c14e', pin: '482913',
};
const TODAY = dayKeys('Australia/Brisbane')();

let app;
before(async () => { app = await startApp(); });
after(() => app.close());

const createCafe = async (admin, change = {}) => {
  const response = await admin('/admin/cafes', { json: { ...CAFE, ...change } });
  assert.equal(response.status, 201, response.body);
  return response.json().slug;
};

const newCard = async (slug) => {
  const customer = app.browser();
  const response = await customer(`/c/${slug}/cards`, { method: 'POST' });
  return { customer, token: response.location.split('/').pop() };
};

const staffFor = async (slug) => {
  const staff = app.browser();
  assert.equal((await staff(`/s/${slug}/login`, { form: { pin: CAFE.pin } })).status, 303);
  return (action, json) => staff(`/api/s/${slug}/${action}`, { json });
};

const addLead = async (admin, fields) => {
  const response = await admin('/admin/sales/new', { form: fields });
  assert.equal(response.status, 303, response.body);
  return Number(response.location.split('/').pop());
};

test('the sales pages are only for the founder', async () => {
  const visitor = app.browser();
  for (const address of ['/admin/sales', '/admin/sales.csv', '/admin/cafes', '/admin/system/backup', '/admin/material']) {
    assert.equal((await visitor(address)).status, 302, address);
  }
  for (const address of ['/admin/sales/new', '/admin/sales/import', '/admin/sales/1/payment', '/admin/system/restore']) {
    assert.equal((await visitor(address, { method: 'POST' })).status, 401, address);
  }
});

test('a café goes from visit to paying customer', async () => {
  const admin = await app.admin();
  const id = await addLead(admin, { name: 'Harbour Beans', area: 'Noosaville', priority: 'A' });
  assert.equal((await admin('/admin/sales/999999')).status, 404);

  const note = await admin(`/admin/sales/${id}/note`, {
    form: { note: 'Owner likes it', status: 'interested', next_step: 'Come back Tuesday', next_date: TODAY },
  });
  assert.equal(note.status, 303);
  let page = (await admin(`/admin/sales/${id}`)).body;
  assert.match(page, /Owner likes it/);
  assert.match(page, /Sem autorização para mensagens/);
  assert.match((await admin('/admin')).body, /Come back Tuesday/);

  const save = await admin(`/admin/sales/${id}`, {
    form: {
      name: 'Harbour Beans', area: 'Noosaville', priority: 'A', status: 'interested', contact: 'Kim Lee',
      phone: '0400 111 222', email: 'kim@example.com', can_message: 'on', price: '37',
    },
  });
  assert.equal(save.status, 303);
  page = (await admin(`/admin/sales/${id}`)).body;
  assert.match(page, /sms:0400111222/);
  assert.match(page, /wa\.me\/61400111222/);
  assert.match(page, /Hi Kim/);

  const bad = await admin(`/admin/sales/${id}/payment`, { form: { amount: 'lots', months: '1' } });
  assert.equal(bad.status, 400);
  assert.equal((await admin(`/admin/sales/${id}/payment`, { form: { amount: '37', months: '1' } })).status, 303);
  assert.equal((await admin(`/admin/sales/${id}/payment`, { form: { amount: '37', months: '1' } })).status, 303);
  const lead = app.db.lead(id);
  assert.equal(lead.status, 'customer');
  // Two months paid: the second starts the day after the first ends.
  const firstEnd = addDays(addMonths(TODAY, 1), -1);
  assert.equal(lead.paid_until, addDays(addMonths(addDays(firstEnd, 1), 1), -1));

  const home = (await admin('/admin')).body;
  assert.match(home, /data-kpi="customers">1</);
  assert.match(home, /data-kpi="mrr">A\$ 37,00</);
  assert.match(home, /data-kpi="received">A\$ 74,00</);

  const [latest] = app.db.payments(id);
  const receipt = await admin(`/admin/sales/${id}/receipt/${latest.id}`);
  assert.match(receipt.body, /A\$37\.00/);
  assert.match(receipt.body, /No GST has been charged/);
  assert.match((await admin(`/admin/sales/${id}/invoice`)).body, /Amount due/);

  await admin(`/admin/sales/${id}/payment/${latest.id}/remove`, { method: 'POST' });
  assert.equal(app.db.lead(id).paid_until, firstEnd);

  const csv = (await admin('/admin/sales.csv')).body;
  assert.match(csv, /Harbour Beans,Noosaville/);
  assert.match(csv, /Cliente/);
  assert.match(csv, /Owner likes it/);
});

test('a spreadsheet of cafés is imported once, with its notes', async () => {
  const admin = await app.admin();
  const file = '\uFEFFnome,area,endereco,prioridade,fidelidade_atual,observacao,fonte\r\n'
    + 'Corner Cup,Tewantin,"1 Main St, Tewantin",A,papel,"Abre cedo, ""só"" manhã",https://example.com\r\n'
    + 'Sea Roast,Sunrise Beach,2 Beach Rd,x,não confirmado,,\r\n';
  assert.equal((await admin('/admin/sales/import', { form: { csv: file } })).location, '/admin/sales?imported=2');
  assert.equal((await admin('/admin/sales/import', { form: { csv: file } })).location, '/admin/sales?imported=0');
  const corner = app.db.leadByName('corner cup');
  assert.deepEqual([corner.priority, corner.current_program, corner.address], ['A', 'papel', '1 Main St, Tewantin']);
  assert.equal(app.db.leadByName('Sea Roast').current_program, '');
  assert.deepEqual(app.db.notes(corner.id).map((note) => note.note).sort(),
    ['Abre cedo, "só" manhã', 'Fonte: https://example.com']);
});

test('a café marked "não visitar" is imported out of the queue', () => {
  const [row] = leadRows('nome,proximo_passo\nQuiet Place,não visitar: já recusou');
  assert.equal(row.status, 'not_now');
  assert.equal(leadRows('nome,proximo_passo\nOpen Place,voltar').at(0).status, undefined);
});

test('spreadsheet cells can never run as formulas', () => {
  const out = toCsv([['a', 'name']], [{ a: '=HYPERLINK("x")' }, { a: '+61400' }, { a: 'a;b' }]);
  assert.match(out, /'=HYPERLINK/);
  assert.match(out, /'\+61400/);
  assert.match(out, /"a;b"/);
  assert.deepEqual(parseCsv('nome;área\nUm;Noosa'), [{ nome: 'Um', area: 'Noosa' }]);
  assert.deepEqual(leadRows('name\n\n  \n'), []);
});

test('a request from the site lands in the pipeline', async () => {
  const visitor = app.browser();
  assert.match((await visitor('/join')).body, /Café name/);
  assert.equal((await visitor('/join', { form: { cafe: 'Dune Coffee', person: 'Ana' } })).status, 400);
  // The hidden field is only filled by bots: they get a thank-you and nothing is saved.
  await visitor('/join', { form: { cafe: 'Spam Ltd', person: 'x', phone: '123456', website: 'http://spam' } });
  assert.equal(app.db.leadByName('Spam Ltd'), undefined);

  const sent = await visitor('/join', {
    form: { cafe: 'Dune Coffee', person: 'Ana', phone: '0400 000 000', message: 'Call after 2pm' },
  });
  assert.equal(sent.location, '/join/thanks');
  const lead = app.db.leadByName('Dune Coffee');
  assert.deepEqual([lead.status, lead.source, lead.can_message, lead.next_date], ['interested', 'site', 1, TODAY]);
  assert.match(app.db.notes(lead.id)[0].note, /Call after 2pm/);

  // Asking again adds to the same record instead of making a second one.
  await visitor('/join', { form: { cafe: 'dune coffee', person: 'Bo', email: 'bo@example.com' } });
  assert.equal(app.db.listLeads().filter((row) => row.name.toLowerCase() === 'dune coffee').length, 1);
  assert.equal(app.db.lead(lead.id).phone, '0400 000 000');
  assert.equal(app.db.notes(lead.id).length, 2);

  for (let i = 0; i < 3; i += 1) {
    await visitor('/join', { form: { cafe: `Flood ${i}`, person: 'x', phone: '123456' } });
  }
  assert.equal((await visitor('/join', { form: { cafe: 'One more', person: 'x', phone: '123456' } })).status, 429);
});

test('a card preview link works only as the founder made it', async () => {
  const admin = await app.admin();
  const id = await addLead(admin, { name: 'Preview <Café>' });
  const page = (await admin(`/admin/sales/${id}/preview?c=&r=a+free+muffin&n=10`)).body;
  const link = /data-copy="([^"]+\/look\/[^"]+)"/.exec(page)[1];
  const address = new URL(link).pathname;
  const look = await app.browser()(address);
  assert.equal(look.status, 200);
  assert.match(look.body, /Preview &lt;Café&gt;/);
  assert.match(look.body, /a free muffin/);
  assert.equal((await app.browser()(`${address.slice(0, -4)}AAAA`)).status, 404);
  assert.equal((await app.browser()('/look/rubbish')).status, 404);
});

test('a card made from a sales record links the two', async () => {
  const admin = await app.admin();
  const id = await addLead(admin, { name: 'Linked Place', status: 'visited' });
  assert.match((await admin(`/admin/new?lead=${id}`)).body, /value="Linked Place"/);
  const slug = await createCafe(admin, { name: 'Linked Place', lead: id });
  const lead = app.db.lead(id);
  assert.equal(lead.status, 'trial');
  assert.equal(lead.cafe_id, app.db.cafeBySlug(slug).id);
  assert.match((await admin(`/admin/cafes/${slug}`)).body, /Ficha de vendas/);
});

test('new cards can start with welcome stamps', async () => {
  const admin = await app.admin();
  assert.equal((await admin('/admin/cafes', { json: { ...CAFE, welcomeStamps: 4 } })).status, 400);
  assert.equal((await admin('/admin/cafes', { json: { ...CAFE, stampsNeeded: 3, welcomeStamps: 3 } })).status, 400);
  const slug = await createCafe(admin, { name: 'Head Start', welcomeStamps: 2 });
  assert.match((await app.browser()(`/c/${slug}`)).body, /starts with 2 stamps/);
  const { token } = await newCard(slug);
  const card = app.db.cardByToken(token);
  assert.deepEqual([card.stamps, card.total], [2, 2]);
  assert.equal(app.db.stats(app.db.cafeBySlug(slug).id, 'Australia/Brisbane').stamps, 0, 'gifts are not sales');
});

test('a full card keeps its reward when the café changes the rules', async () => {
  const admin = await app.admin();
  const slug = await createCafe(admin, { name: 'New Rules', stampsNeeded: 5 });
  const call = await staffFor(slug);
  const full = await newCard(slug);
  const half = await newCard(slug);
  await call('stamp', { card: full.token, amount: 4 });
  const last = (await call('stamp', { card: full.token, amount: 2 })).json();
  await call('stamp', { card: half.token, amount: 3 });

  const changed = await admin(`/admin/cafes/${slug}`, {
    json: { ...CAFE, name: 'New Rules', pin: '', stampsNeeded: 10, reward: 'a free muffin' },
  });
  assert.equal(changed.status, 200, changed.body);

  const after = (await call('lookup', { card: full.token })).json();
  assert.deepEqual([after.card.stamps, after.card.total, after.card.rewardReady], [1, 6, false]);
  assert.deepEqual(after.card.ready.map((bonus) => bonus.reward), ['a free coffee'], 'the old reward is kept');
  assert.equal((await call('lookup', { card: half.token })).json().card.stamps, 3);
  assert.equal(after.stats.rewards, 0);
  // Taking back the last stamps would now leave the card below zero.
  assert.equal((await call('undo', { eventId: last.eventId })).status, 409);
  assert.equal((await call('redeem', { card: full.token, bonusId: after.card.ready[0].id })).json().stats.rewards, 1);
});

test('customers, and the founder, can delete a card', async () => {
  const admin = await app.admin();
  const slug = await createCafe(admin, { name: 'Delete Cards' });
  const call = await staffFor(slug);
  const mine = await newCard(slug);
  await call('stamp', { card: mine.token, amount: 2 });

  assert.match((await mine.customer(`/card/${mine.token}/delete`)).body, /can't be undone|can&#39;t be undone/);
  assert.equal((await mine.customer(`/card/${mine.token}/delete`, { method: 'POST' })).status, 200);
  assert.equal((await mine.customer(`/card/${mine.token}`)).status, 404);
  assert.equal((await mine.customer(`/c/${slug}`)).status, 200, 'the phone no longer remembers it');

  const other = await newCard(slug);
  const code = app.db.cardByToken(other.token).code;
  const gone = await admin(`/admin/cafes/${slug}/cards/delete`, { form: { code: code.toLowerCase() } });
  assert.equal(gone.location, `/admin/cafes/${slug}?done=card`);
  assert.equal(app.db.cardByToken(other.token), undefined);
  assert.match((await admin(`/admin/cafes/${slug}/cards/delete`, { form: { code: 'ZZZZZZ' } })).location, /nocard/);
});

test('deleting a café needs its name, and its address is never reused', async () => {
  const admin = await app.admin();
  const slug = await createCafe(admin, { name: 'Closing Down', customerDetails: false });
  const { token } = await newCard(slug);
  const wrong = await admin(`/admin/cafes/${slug}/delete`, { form: { confirm: 'closing' } });
  assert.match(wrong.location, /done=name/);
  const done = await admin(`/admin/cafes/${slug}/delete`, { form: { confirm: ' closing down ' } });
  assert.equal(done.location, '/admin/cafes');
  assert.equal((await app.browser()(`/c/${slug}`)).status, 404);
  assert.equal((await app.browser()(`/card/${token}`)).status, 404);
  assert.equal(await createCafe(admin, { name: 'Closing Down' }), `${slug}-2`);
});

test('a backup can be downloaded and put back', async () => {
  const admin = await app.admin();
  const slug = await createCafe(admin, { name: 'Safe Copy' });
  const { token } = await newCard(slug);
  const copy = await admin('/admin/system/backup');
  assert.equal(copy.status, 200);
  assert.equal(copy.bytes.subarray(0, 15).toString(), 'SQLite format 3');
  assert.match(copy.headers.get('content-disposition'), /loyalty-backup-/);

  app.db.deleteCard(app.db.cardByToken(token).id);
  const send = (body, word = 'RESTAURAR') => admin('/admin/system/restore', {
    body, headers: { 'content-type': 'application/octet-stream', 'x-confirm': word },
  });
  assert.equal((await send(copy.bytes, 'sim')).status, 400);
  assert.equal((await send(Buffer.from('not a database at all'))).status, 400);
  assert.equal(app.db.cardByToken(token), undefined);
  assert.equal((await send(copy.bytes)).status, 200);
  assert.ok(app.db.cardByToken(token), 'the deleted card is back');
  assert.ok(app.db.cafeBySlug(slug));
  assert.ok(app.db.leadByName('Harbour Beans'), 'sales records come back too');
  assert.ok(readdirSync(path.join(app.dataDir, 'backups')).some((name) => name.startsWith('before-restore-')));
});

test('one copy a day is kept, and only the newest ones', () => {
  const db = openDb(':memory:');
  const folder = path.join(app.dataDir, 'daily');
  const at = (day) => Date.parse(`${day}T02:00:00Z`);
  for (const day of ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']) {
    assert.ok(dailyBackup(db, folder, { timeZone: 'Australia/Brisbane', keep: 3, now: at(day) }));
    assert.equal(dailyBackup(db, folder, { timeZone: 'Australia/Brisbane', keep: 3, now: at(day) }), null);
  }
  writeFileSync(path.join(folder, 'notes.txt'), 'left alone');
  assert.deepEqual(listBackups(folder), ['2027-01-04', '2027-01-03', '2027-01-02']);
  db.close();
});

test('public pages the host and search engines ask for', async () => {
  const visitor = app.browser();
  assert.equal((await visitor('/healthz')).body, 'ok');
  assert.match((await visitor('/robots.txt')).body, /Disallow: \//);
  assert.match((await visitor('/privacy')).body, /What we keep/);
  assert.equal((await visitor('/icons/icon-192.png')).status, 200);
  const admin = await app.admin();
  const slug = await createCafe(admin, { name: 'Home Screen' });
  const { token } = await newCard(slug);
  const manifest = (await visitor(`/card/${token}/manifest.webmanifest`)).json();
  assert.equal(manifest.start_url, `/card/${token}`);
  assert.equal((await visitor(`/s/${slug}/manifest.webmanifest`)).json().start_url, `/s/${slug}`);
  for (const page of ['/admin', '/admin/material', '/admin/material/flyer', '/admin/system', `/admin/cafes/${slug}/poster`]) {
    assert.equal((await admin(page)).status, 200, page);
  }
});

test('production refuses weak settings and accepts the host address', () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /ADMIN_PASSWORD.*SESSION_SECRET.*BASE_URL/);
  assert.throws(() => loadConfig({
    NODE_ENV: 'production', ADMIN_PASSWORD: 'short', SESSION_SECRET: 'x'.repeat(32), BASE_URL: 'https://a.example',
  }), /ADMIN_PASSWORD/);
  const config = loadConfig({
    NODE_ENV: 'production', ADMIN_PASSWORD: 'long-enough-password', SESSION_SECRET: 'x'.repeat(32),
    RENDER_EXTERNAL_URL: 'https://stamp.onrender.com/', PRIVACY_EMAIL: 'not an email',
  });
  assert.equal(config.baseUrl, 'https://stamp.onrender.com');
  assert.equal(config.privacyEmail, '');
});

test('month arithmetic stays on real dates', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonths('2027-11-15', 3), '2028-02-15');
  assert.equal(addDays('2027-12-31', 1), '2028-01-01');
});
