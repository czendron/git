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
  assert.deepEqual([card.stamps, card.total], [2, 0], 'gifts do not count towards bigger rewards');
  assert.equal(app.db.stats(app.db.cafeBySlug(slug).id, 'Australia/Brisbane').stamps, 0, 'gifts are not sales');
});

test('a café can repeat the head start, warn about double stamps, add a note and a review link', async () => {
  const admin = await app.admin();
  const bad = await admin('/admin/cafes', { json: { ...CAFE, name: 'Bad Link', reviewUrl: 'https://evil.example/review' } });
  assert.equal(bad.status, 400);
  const slug = await createCafe(admin, {
    name: 'Round Again', stampsNeeded: 5, welcomeStamps: 2, giftRepeats: true,
    cardNote: 'Double stamps <today>', reviewUrl: 'https://g.page/r/abc123/review',
  });
  const landing = (await app.browser()(`/c/${slug}`)).body;
  assert.match(landing, /and so does the next one/);
  const call = await staffFor(slug);
  const { customer, token } = await newCard(slug);
  const page = (await customer(`/card/${token}`)).body;
  assert.match(page, /Double stamps &lt;today&gt;/);
  assert.match(page, /href="https:\/\/g\.page\/r\/abc123\/review"/);

  assert.equal((await call('lookup', { card: token })).json().card.stampedAgo, undefined);
  const full = (await call('stamp', { card: token, amount: 3 })).json();
  assert.equal(full.card.rewardReady, true);
  assert.equal((await call('lookup', { card: token })).json().card.stampedAgo, 0);

  const redeemed = (await call('redeem', { card: token })).json();
  assert.deepEqual([redeemed.card.stamps, redeemed.card.total], [2, 3]);
  const undone = (await call('undo', { eventId: redeemed.eventId })).json();
  assert.deepEqual([undone.card.stamps, undone.card.total], [5, 3]);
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

test('the free trial is never billed', async () => {
  const admin = await app.admin();
  const trialEnd = addDays(TODAY, 20);
  const id = await addLead(admin, { name: 'Trial Place', status: 'trial', trial_ends: trialEnd, price: '37' });
  const invoice = (await admin(`/admin/sales/${id}/invoice`)).body;
  const english = (day) => new Intl.DateTimeFormat('en-AU', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(`${day}T00:00:00Z`));
  assert.ok(invoice.includes(`${english(addDays(trialEnd, 1))} to`), 'period starts after the trial');
  await admin(`/admin/sales/${id}/payment`, { form: { amount: '37', months: '1' } });
  assert.equal(app.db.payments(id)[0].period_start, addDays(trialEnd, 1));
  // A café with money on record is kept, for the tax records.
  assert.equal((await admin(`/admin/sales/${id}/delete`, { method: 'POST' })).status, 400);
  assert.ok(app.db.lead(id));
});

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(40, 2)]);
const HEIC = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(40, 3)]);
const upload = (session, post, bytes, name) => session(`/admin/posts/${post}/media`, {
  body: bytes, headers: { 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(name) },
});

test('posts go from the calendar to a ready file and caption', async () => {
  const admin = await app.admin();
  const calendar = [
    'numero,data,formato,titulo,legenda,hashtags,roteiro,situacao',
    `1,${TODAY},Reel,Cartão sem cartão,"Digital cards for [NOME].\nSay hi.",#noosa #cafes,"Gancho: carimbo",aprovado`,
    '2,13/01/2027,Carrossel,Três passos,Three steps,#a #b #c #d #e #f,,',
  ].join('\n');
  const imported = await admin('/admin/posts/import', { form: { csv: calendar } });
  assert.equal(imported.location, '/admin/posts?imported=2&skipped=0');
  const again = await admin('/admin/posts/import', { form: { csv: calendar } });
  assert.equal(again.location, '/admin/posts?imported=0&skipped=2');
  const [first, second] = app.db.listPosts();
  assert.equal(second.day, '2027-01-13');

  // The dashboard says what to post today, and the brand name fills the caption.
  assert.match((await admin('/admin')).body, /Postar hoje/);
  let page = (await admin(`/admin/posts/${first.id}`)).body;
  assert.match(page, /Digital cards for Test Brand/);
  assert.match(page, /Falta o vídeo do Reel/);
  assert.match((await admin(`/admin/posts/${second.id}`)).body, /São 6 hashtags/);

  // Only real images and videos are kept, whatever their name says.
  assert.equal((await upload(admin, first.id, Buffer.from('<script>alert(1)</script>'), 'x.mp4')).status, 400);
  assert.equal((await upload(admin, first.id, HEIC, 'foto.heic')).status, 400);
  assert.equal((await upload(admin, first.id, MP4, 'clip final.mp4')).status, 201);
  const [video] = app.db.postMedia(first.id);
  const file = await admin(`/admin/posts/${first.id}/media/${video.id}?download=1`);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'video/mp4');
  assert.equal(file.headers.get('content-disposition'), 'attachment; filename="post-1.mp4"');
  assert.match(file.headers.get('cache-control'), /no-store/);
  assert.deepEqual(file.bytes, MP4);
  page = (await admin(`/admin/posts/${first.id}`)).body;
  assert.doesNotMatch(page, /Falta o vídeo/);
  assert.match(page, /Preparar para postar/);

  // Carousel slides follow their file names.
  for (const name of ['slide-10.png', 'slide-2.png']) assert.equal((await upload(admin, second.id, PNG, name)).status, 201);
  assert.deepEqual(app.db.postMedia(second.id).map((item) => item.original), ['slide-2.png', 'slide-10.png']);
  // A file can't be read through another post.
  assert.equal((await admin(`/admin/posts/${second.id}/media/${video.id}`)).status, 404);

  // Nobody without the password gets near them.
  const visitor = app.browser();
  assert.equal((await visitor(`/admin/posts/${first.id}/media/${video.id}`)).status, 302);
  assert.equal((await upload(visitor, first.id, PNG, 'a.png')).status, 401);

  const status = (value, more) => admin(`/admin/posts/${first.id}/status`, { form: { status: value, ...more } });
  assert.equal((await status('posted', { link: 'javascript:alert(1)' })).status, 400);
  assert.equal((await status('posted', { link: 'https://www.instagram.com/p/abc/' })).status, 303);
  await admin(`/admin/posts/${first.id}/results`, { form: { views: '120', talks: '2' } });
  assert.equal(app.db.post(first.id).talks, 2);
  assert.doesNotMatch((await admin('/admin')).body, /Postar hoje/);

  // Deleting the post removes its files from disk too.
  const folder = path.join(app.dataDir, 'media');
  assert.equal(readdirSync(folder).length, 3);
  await admin(`/admin/posts/${second.id}/delete`, { method: 'POST' });
  assert.equal(readdirSync(folder).length, 1);
  assert.equal(app.db.postMedia(second.id).length, 0);
});

test('visit mode lists cafés in street order and records each visit', async () => {
  const other = await startApp();
  try {
    const admin = await other.admin();
    const add = async (fields) => Number((await admin('/admin/sales/new', { form: { area: 'Noosaville', ...fields } }))
      .location.split('/').pop());
    const far = await add({ name: 'Far Cup', address: '248 Gympie Terrace, Noosaville QLD 4566' });
    const near = await add({ name: 'Near Cup', address: 'Shop 4-6, 23/187 Gympie Terrace, Noosaville QLD 4566', priority: 'A' });
    let page = (await admin('/admin/visits')).body;
    assert.ok(page.indexOf('Near Cup') < page.indexOf('Far Cup'), 'walking order by street number');
    assert.match(page, /google\.com\/maps\/dir\/\?api=1&amp;travelmode=walking/);

    const visit = await admin(`/admin/visits/${near}`, {
      form: { result: 'interested', note: 'Likes it', contact: 'Kim, dona', phone: '0400 000 000', can_message: 'on', area: 'Noosaville' },
    });
    assert.equal(visit.location, `/admin/visits?area=Noosaville&saved=${near}`);
    const lead = other.db.lead(near);
    assert.equal(lead.status, 'interested');
    assert.equal(lead.can_message, 1);
    assert.equal(lead.next_date, addDays(TODAY, 1));
    // The greeting uses the name, not the role typed after it.
    assert.match((await admin(`/admin/sales/${near}`)).body, /Hi Kim,(?!,)/);

    // Not finding anyone keeps the café on the list for later, but off today's.
    await admin(`/admin/visits/${far}`, { form: { result: 'closed' } });
    assert.equal(other.db.lead(far).status, 'to_visit');
    page = (await admin('/admin/visits')).body;
    assert.match(page, /data-kpi="talked">1</);
    assert.match(page, /data-kpi="interested">1</);
    assert.match(page, /Nada para visitar/);
    assert.equal((await other.browser()(`/admin/visits/${near}`, { form: { result: 'no' } })).status, 401);
  } finally {
    other.close();
  }
});

// ---- Problems found by the security review ----

test('an odd post number cannot break the download, and a new month still imports', async () => {
  const admin = await app.admin();
  const csv = (number, day, title) => `numero,data,titulo\n${number},${day},${title}`;
  const sheet = async (text) => (await admin('/admin/posts/import', { form: { csv: text } })).location;
  assert.match(await sheet(csv('№7', '2031-01-05', 'Odd number')), /imported=1/);
  assert.equal(app.db.listPosts().find((post) => post.title === 'Odd number').number, '7');
  // Even a number saved before this rule can't reach the download header.
  const post = app.db.createPost({ title: 'Old row', format: 'photo', number: '1–2º', day: '2031-01-06' });
  assert.equal((await upload(admin, post.id, PNG, 'a.png')).status, 201);
  const [media] = app.db.postMedia(post.id);
  const file = await admin(`/admin/posts/${post.id}/media/${media.id}?download=1`);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-disposition'), 'attachment; filename="post-1-2.png"');

  // February's sheet numbered from 1 again comes in once January's post is out.
  assert.match(await sheet(csv('1', '2031-02-02', 'Olá')), /imported=1/);
  assert.match(await sheet(csv('1', '2031-02-09', 'Olá')), /imported=0&skipped=1/);
  app.db.updatePost(app.db.listPosts().find((row) => row.title === 'Olá').id, { status: 'posted' });
  assert.match(await sheet(csv('1', '2031-03-02', 'Olá')), /imported=1/);
});

test('the public form cannot change a café that is already on the list', async () => {
  const admin = await app.admin();
  const id = await addLead(admin, { name: 'Quiet Place', status: 'not_now', next_step: 'Não voltar' });
  const other = await startApp();
  try {
    const lead = other.db.createLead({ name: 'Quiet Place', status: 'not_now', next_step: 'Não voltar' });
    await other.browser()('/join', { form: { cafe: 'quiet place', person: 'Zed', phone: '0400 999 999' } });
    const after = other.db.lead(lead.id);
    assert.deepEqual([after.status, after.next_step, after.next_date], ['not_now', 'Não voltar', '']);
    assert.match(other.db.notes(lead.id)[0].note, /Zed/);
    // It still shows up on the home screen, until something is done with it.
    const founder = await other.admin();
    assert.match((await founder('/admin')).body, /Quiet Place<\/b>: pediu contato pelo site/);
    await founder(`/admin/sales/${lead.id}/note`, { form: { note: 'Liguei', status: 'not_now' } });
    other.db.updateLead(lead.id, {}, Date.now() + 1000);
  } finally {
    other.close();
  }
  assert.ok(app.db.lead(id));
});

test('a note is kept even if the record holds an odd e-mail', async () => {
  const admin = await app.admin();
  const lead = app.db.createLead({ name: 'Odd Mail', email: 'n/a' });
  const saved = await admin(`/admin/sales/${lead.id}/note`, { form: { note: 'Passei lá', status: 'visited' } });
  assert.equal(saved.status, 303);
  assert.equal(app.db.notes(lead.id)[0].note, 'Passei lá');
  const [row] = leadRows('nome,email\nX,a@x.au / b@x.au');
  assert.equal(row.email, '');
  assert.deepEqual(row.notes, ['E-mail na planilha: a@x.au / b@x.au']);
});

test('only the newest payment can be removed, and a trial always has an end date', async () => {
  const admin = await app.admin();
  const id = await addLead(admin, { name: 'Month By Month', price: '37' });
  await admin(`/admin/sales/${id}/payment`, { form: { amount: '37', months: '1' } });
  await admin(`/admin/sales/${id}/payment`, { form: { amount: '37', months: '1' } });
  const [newest, oldest] = app.db.payments(id);
  const remove = (payment) => admin(`/admin/sales/${id}/payment/${payment.id}/remove`, { method: 'POST' });
  assert.equal((await remove(oldest)).status, 400);
  assert.equal(app.db.payments(id).length, 2);
  assert.equal((await remove(newest)).status, 303);
  assert.equal((await remove(oldest)).status, 303);
  assert.equal(app.db.lead(id).paid_until, '');
  assert.match((await admin('/admin')).body, /Month By Month<\/b>: cliente sem pagamento registrado/);

  const trial = await addLead(admin, { name: 'New Trial' });
  await createCafe(admin, { name: 'New Trial', lead: trial });
  assert.equal(app.db.lead(trial).trial_ends, addDays(TODAY, 30));
});

test('the home screen reminds of the deletions the privacy page promises', async () => {
  const admin = await app.admin();
  const old = app.db.createLead({ name: 'Long Ago' }, Date.now() - 400 * 24 * 60 * 60 * 1000);
  const gone = await addLead(admin, { name: 'Stopped Cafe' });
  await createCafe(admin, { name: 'Stopped Cafe', lead: gone });
  app.db.updateLead(gone, { status: 'not_now' });
  const home = (await admin('/admin')).body;
  assert.match(home, /Long Ago<\/b>: 12 meses sem contato/);
  assert.match(home, /Stopped Cafe<\/b>: parou\?/);
  assert.ok(app.db.lead(old.id));
});

test('a phone that has logged in before is not locked out by strangers', async () => {
  const admin = await app.admin();
  const slug = await createCafe(admin, { name: 'Busy Counter' });
  const login = (session, pin) => session(`/s/${slug}/login`, { form: { pin } });
  const shop = app.browser();
  assert.equal((await login(shop, CAFE.pin)).status, 303);
  const stranger = app.browser();
  for (let i = 0; i < 10; i += 1) assert.equal((await login(stranger, '000000')).status, 401);
  assert.equal((await login(app.browser(), CAFE.pin)).status, 429);
  assert.equal((await login(shop, CAFE.pin)).status, 303);
  // Short PINs are too easy to guess.
  const weak = await admin('/admin/cafes', { json: { ...CAFE, name: 'Short', pin: '2468' } });
  assert.equal(weak.status, 400);
});

test("opening someone else's card link does not replace the card on this phone", async () => {
  const admin = await app.admin();
  const slug = await createCafe(admin, { name: 'Two Cards' });
  const mine = await newCard(slug);
  const theirs = await newCard(slug);
  const page = await mine.customer(`/card/${theirs.token}`);
  assert.match(page.body, /already has a different card/);
  assert.equal((await mine.customer(`/c/${slug}`)).location, `/card/${mine.token}`);
  await mine.customer(`/card/${theirs.token}/use`, { method: 'POST' });
  assert.equal((await mine.customer(`/c/${slug}`)).location, `/card/${theirs.token}`);
});

test('images can be made on every post except videos', async () => {
  const admin = await app.admin();
  const reel = app.db.createPost({ title: 'Film', format: 'reel', day: '2031-05-01' });
  const slides = app.db.createPost({ title: 'Slides', format: 'carousel', day: '2031-05-02', notes: '1. Hello. World.' });
  assert.doesNotMatch((await admin(`/admin/posts/${reel.id}`)).body, /id="maker"/);
  const page = (await admin(`/admin/posts/${slides.id}`)).body;
  assert.match(page, /id="maker"[^>]*data-format="carousel"/);
  assert.match(page, /data-script="1. Hello. World."/);
  for (const file of ['/carousel.js', '/carousel-text.js', '/shared.js']) {
    assert.equal((await admin(file)).status, 200, file);
  }
});

test('daily copies can be downloaded and brought back from the Sistema tab', async () => {
  const admin = await app.admin();
  const folder = path.join(app.dataDir, 'backups');
  const slug = await createCafe(admin, { name: 'Yesterday' });
  dailyBackup(app.db, folder, { timeZone: 'Australia/Brisbane' });
  const [day] = listBackups(folder);
  assert.match((await admin('/admin/system')).body, /Voltar para essa cópia/);
  const copy = await admin(`/admin/system/backups/${day}`);
  assert.equal(copy.bytes.subarray(0, 15).toString(), 'SQLite format 3');
  assert.equal((await admin('/admin/system/backups/2001-01-01')).status, 404);
  app.db.deleteCafe(app.db.cafeBySlug(slug).id);
  const restore = (copy, confirm) => admin('/admin/system/restore-copy', { form: { copy, confirm } });
  assert.equal((await restore(day, 'sim')).location, '/admin/system?restore=failed');
  assert.equal((await restore('../server', 'RESTAURAR')).location, '/admin/system?restore=failed');
  assert.equal((await restore(day, 'RESTAURAR')).location, '/admin/system?restored=1');
  assert.ok(app.db.cafeBySlug(slug));

  // Going back to the wrong day can be undone: what there was just before is kept and listed.
  const added = await createCafe(admin, { name: 'Added Today' });
  await restore(day, 'RESTAURAR');
  assert.equal(app.db.cafeBySlug(added), undefined);
  const [, id] = /backups\/(antes-\d+)">/.exec((await admin('/admin/system')).body);
  assert.equal((await admin(`/admin/system/backups/${id}`)).status, 200);
  assert.equal((await restore(id, 'RESTAURAR')).location, '/admin/system?restored=1');
  assert.ok(app.db.cafeBySlug(added));
});

test('a request from the site stays on the home screen until the record is touched', async () => {
  const admin = await app.admin();
  const month = 30 * 24 * 60 * 60 * 1000;
  const quiet = app.db.createLead({ name: 'Asked Long Ago' }, Date.now() - 2 * month);
  app.db.addNote(quiet.id, 'Pediu contato pelo site. Nome: Lou.', Date.now() - month);
  const late = app.db.createLead({ name: 'Overdue And Asking', next_step: 'Levar folheto', next_date: '2020-01-01' });
  app.db.addNote(late.id, 'Pediu contato pelo site. Nome: Kit.');
  let home = (await admin('/admin')).body;
  assert.match(home, /Asked Long Ago<\/b>: pediu contato pelo site/);
  assert.match(home, /Levar folheto<\/a>\s*<span class="muted">atrasado desde [^<]* · pediu contato pelo site/);
  await admin(`/admin/sales/${quiet.id}/note`, { form: { note: 'Liguei', status: 'visited' } });
  home = (await admin('/admin')).body;
  assert.doesNotMatch(home, /Asked Long Ago<\/b>: pediu contato/);
});

test('changing the PIN ends the trust in phones that used the old one', async () => {
  const admin = await app.admin();
  const slug = await createCafe(admin, { name: 'New Pin' });
  const login = (session, pin) => session(`/s/${slug}/login`, { form: { pin } });
  const shop = app.browser();
  assert.equal((await login(shop, CAFE.pin)).status, 303);
  await admin(`/admin/cafes/${slug}`, { json: { ...CAFE, name: 'New Pin', pin: '909090' } });
  const stranger = app.browser();
  for (let i = 0; i < 10; i += 1) await login(stranger, '000000');
  assert.equal((await login(shop, '909090')).status, 429);
});

test('two posts on one day are both kept, and an undated sheet can use the numbers again', async () => {
  const admin = await app.admin();
  const sheet = async (text) => (await admin('/admin/posts/import', { form: { csv: `numero,data,formato,titulo\n${text}` } })).location;
  assert.match(await sheet('41,2032-03-01,Reel,Same name\n42,2032-03-01,Story,Same name'), /imported=2/);
  assert.match(await sheet('41,2032-03-01,Reel,Renamed in the sheet'), /imported=0&skipped=1/);
  assert.match(await sheet('1,,Reel,Undated idea'), /imported=1/);
  assert.match(await sheet('1,,Reel,Another idea'), /imported=1/);
  assert.match(await sheet('1,,Reel,Another idea'), /imported=0&skipped=1/);
});

test('a stamp that became a saved reward cannot be undone, with welcome stamps too', async () => {
  const admin = await app.admin();
  const change = { name: 'Head Start', stampsNeeded: 5, welcomeStamps: 2, giftRepeats: true };
  const slug = await createCafe(admin, change);
  const call = await staffFor(slug);
  const { token } = await newCard(slug);
  await call('stamp', { card: token, amount: 2 });
  const last = (await call('stamp', { card: token, amount: 1 })).json();
  await admin(`/admin/cafes/${slug}`, { json: { ...CAFE, ...change, pin: '', stampsNeeded: 10 } });
  assert.equal((await call('undo', { eventId: last.eventId })).status, 409);
});
