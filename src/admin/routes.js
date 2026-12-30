// Everything behind the founder's password: sales pipeline, cafés, money, material and backups.
import { randomInt, randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { COLOUR_PRESETS } from '../../public/shared.js';
import { createLimiter, hashPin, readCookie, safeEqual } from '../auth.js';
import { listBackups, listCopies, saveCopy } from '../backup.js';
import { leadRows, toCsv } from '../csv.js';
import { addDays, addMonths, isDay } from '../dates.js';
import { LEAD_STATUSES, nextPeriodStart, SITE_NEXT_STEP, SITE_REQUEST } from '../sales.js';
import { parseCafeInput, parseLead, parsePayment } from '../validate.js';
import { postTask } from './post-views.js';
import { postRoutes } from './posts.js';
import { createAdminViews, STATUS_LABELS } from './views.js';
import { visitRoutes } from './visits.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const EXPORT_COLUMNS = [
  ['name', 'nome'], ['area', 'area'], ['address', 'endereco'], ['contact', 'contato'], ['phone', 'telefone'],
  ['email', 'email'], ['status', 'situacao'], ['priority', 'prioridade'], ['current_program', 'fidelidade_atual'],
  ['next_step', 'proximo_passo'], ['next_date', 'proxima_data'], ['can_message', 'pode_mandar_mensagem'],
  ['price', 'preco'], ['trial_ends', 'teste_ate'], ['paid_until', 'pago_ate'], ['notes', 'observacao'],
];

const hostnameIsLocal = (url) => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);

// How a café would reach us, written out for paper.
function contactLine(config, siteUrl) {
  const contact = config.contactUrl;
  if (/^(mailto:|tel:|sms:)/i.test(contact)) return contact.replace(/^\w+:/, '').split('?')[0];
  return (contact || `${siteUrl}/join`).replace(/^https?:\/\//, '');
}

export function adminRoutes(app, { config, db, sessions, looks, cookieOptions, baseUrl, qr, stats, today, form, json }) {
  const views = createAdminViews(config);
  const failures = createLimiter({ limit: 10, windowMs: HOUR / 4 });
  const subject = `admin:${config.adminPassword}`;
  const isAdmin = (req) => sessions.check(subject, readCookie(req, 'admin'));
  const backupDir = config.dataDir ? path.join(config.dataDir, 'backups') : null;

  // What still has to be filled in on the hosting settings.
  const setupChecks = () => [
    { ok: Boolean(config.baseUrl?.startsWith('https://')), label: 'Endereço público (BASE_URL)', how: 'Sem ele o QR não funciona no celular do cliente.' },
    { ok: Boolean(config.brandName && config.brandName !== 'Stamp Card'), label: 'Nome da marca (BRAND_NAME)', how: 'Preencha quando decidir o nome.' },
    { ok: Boolean(config.businessName && config.abn), label: 'Nome legal e ABN (BUSINESS_NAME e ABN)', how: 'Aparecem em cobranças, recibos e na página de privacidade.' },
    { ok: Boolean(config.privacyEmail), label: 'E-mail de privacidade (PRIVACY_EMAIL)', how: 'É para onde o cliente escreve sobre os dados dele.' },
    { ok: Boolean(config.senderName), label: 'Seu primeiro nome nas mensagens (SENDER_NAME)', how: 'As mensagens prontas assinam com ele.' },
    { ok: Boolean(config.paymentDetails), label: 'Como receber (PAYMENT_DETAILS)', how: 'BSB e conta, ou PayID. Sai na cobrança.' },
  ];

  app.get('/admin', (req, res) => {
    if (!isAdmin(req)) return res.send(views.login());
    const leads = db.listLeads();
    const now = today();
    const counts = Object.fromEntries(LEAD_STATUSES.map((status) => [status, 0]));
    for (const lead of leads) counts[lead.status] += 1;
    const customers = leads.filter((lead) => lead.status === 'customer');
    const paying = customers.filter((lead) => lead.paid_until);
    // A request from the site only adds a note to a known café, so it shows here until something is done.
    const requests = new Map(db.notesSince(0)
      .filter((note) => note.note.startsWith(SITE_REQUEST))
      .map((note) => [note.lead_id, note.created_at]));
    const asked = (lead) => requests.get(lead.id) >= lead.updated_at;
    const followUps = leads.filter((lead) => lead.status !== 'not_now' && lead.next_date && lead.next_date <= now)
      .map((lead) => ({ ...lead, asked: asked(lead) && lead.next_step !== SITE_NEXT_STEP }));
    const listed = new Set(followUps.map((lead) => lead.id));
    return res.send(views.dashboard({
      today: now,
      followUps,
      requests: leads.filter((lead) => !listed.has(lead.id) && asked(lead)),
      // A trial with no end date would otherwise never come up.
      trialsEnding: leads.filter((lead) => lead.status === 'trial' && (!lead.trial_ends || lead.trial_ends <= addDays(now, 7))),
      overdue: customers.filter((lead) => (lead.paid_until ? lead.paid_until < now : !(lead.trial_ends >= now))),
      // What the privacy page promises to delete.
      stale: leads.filter((lead) => !['customer', 'trial'].includes(lead.status)
        && lead.updated_at < Date.now() - 365 * DAY && !db.payments(lead.id).length),
      stopped: leads.filter((lead) => lead.status === 'not_now' && lead.cafe_id)
        .map((lead) => db.cafeById(lead.cafe_id)).filter(Boolean),
      posts: db.listPosts().map((post) => ({ post, task: postTask(post, now) })).filter(({ task }) => task),
      numbers: {
        customers: paying.length,
        trials: counts.trial,
        mrr: paying.reduce((sum, lead) => sum + (lead.price_cents ?? 0), 0),
        received: db.moneyReceived(`${now.slice(0, 7)}-01`, now),
        usage: db.weekUsage(config.timeZone),
      },
      counts,
      checks: setupChecks(),
    }));
  });

  app.post('/admin/login', form, (req, res) => {
    if (failures.blocked(req.ip)) {
      return res.status(429).send(views.login('Muitas tentativas. Espere 15 minutos.'));
    }
    if (!safeEqual(req.body?.password ?? '', config.adminPassword)) {
      failures.hit(req.ip);
      return res.status(401).send(views.login('Senha errada.'));
    }
    failures.reset(req.ip);
    res.cookie('admin', sessions.issue(subject, 12 * HOUR), cookieOptions(req, 12 * HOUR));
    return res.redirect(303, '/admin');
  });

  app.post('/admin/logout', (req, res) => {
    res.clearCookie('admin', { path: '/' });
    res.redirect(303, '/admin');
  });

  // Nothing below this line is reachable without the password.
  app.use('/admin', (req, res, next) => {
    if (isAdmin(req)) return next();
    if (req.method === 'GET') return res.redirect('/admin');
    return res.status(401).json({ error: 'Entre de novo.' });
  });

  // ---- Sales ----

  app.param('lead', (req, res, next, id) => {
    req.lead = /^\d{1,9}$/.test(id) ? db.lead(Number(id)) : undefined;
    if (!req.lead) return res.status(404).send(views.missing());
    return next();
  });

  app.get('/admin/sales', (req, res) => {
    const leads = db.listLeads();
    const filter = LEAD_STATUSES.includes(req.query.status) ? req.query.status : '';
    const counts = {};
    for (const lead of leads) counts[lead.status] = (counts[lead.status] ?? 0) + 1;
    const imported = /^\d+$/.test(req.query.imported) ? Number(req.query.imported) : undefined;
    res.send(views.salesList({
      leads: filter ? leads.filter((lead) => lead.status === filter) : leads,
      filter, counts, total: leads.length, today: today(), imported,
    }));
  });

  app.get('/admin/sales.csv', (req, res) => {
    const rows = db.listLeads().map((lead) => ({
      ...lead,
      status: STATUS_LABELS[lead.status],
      can_message: lead.can_message ? 'sim' : 'não',
      price: lead.price_cents === null ? '' : (lead.price_cents / 100).toFixed(2),
      notes: db.notes(lead.id).map((note) => note.note).reverse().join(' | '),
    }));
    res.attachment(`cafes-${today()}.csv`).type('text/csv; charset=utf-8').send(toCsv(EXPORT_COLUMNS, rows));
  });

  app.get('/admin/sales/new', (req, res) => res.send(views.leadNew()));
  app.post('/admin/sales/new', form, (req, res) => {
    const { errors, value } = parseLead(req.body);
    if (errors.length) return res.status(400).send(views.leadNew(value, errors.join(' ')));
    return res.redirect(303, `/admin/sales/${db.createLead(value).id}`);
  });

  const upload = express.urlencoded({ extended: false, limit: '1mb' });
  app.post('/admin/sales/import', upload, (req, res) => {
    const added = db.importLeads(leadRows(String(req.body?.csv ?? '')));
    res.redirect(303, `/admin/sales?imported=${added}`);
  });

  // The personalised preview a café can open on its own phone.
  const lookLink = (req, lead, colourName = COLOUR_PRESETS[0].name, reward = 'a free coffee', stamps = 8) =>
    `${baseUrl(req)}/look/${looks.seal([lead.name.slice(0, 50), colourName, reward, stamps])}`;

  const leadPage = (req, res, { saved = false, error = '' } = {}) => res.status(error ? 400 : 200).send(views.leadPage({
    lead: req.lead,
    lookUrl: lookLink(req, req.lead),
    notes: db.notes(req.lead.id),
    payments: db.payments(req.lead.id),
    cafe: req.lead.cafe_id ? db.cafeById(req.lead.cafe_id) : null,
    today: today(),
    saved,
    error,
  }));

  app.get('/admin/sales/:lead', (req, res) => leadPage(req, res, { saved: req.query.saved === '1' }));
  const saved = (res, lead) => res.redirect(303, `/admin/sales/${lead.id}?saved=1`);

  app.post('/admin/sales/:lead', form, (req, res) => {
    const { errors, value } = parseLead(req.body);
    if (errors.length) return leadPage(req, res, { error: errors.join(' ') });
    db.updateLead(req.lead.id, value);
    return saved(res, req.lead);
  });

  app.post('/admin/sales/:lead/note', express.urlencoded({ extended: false, limit: '30kb' }), (req, res) => {
    const note = String(req.body?.note ?? '').trim().slice(0, 2000);
    // Only what this form sends is checked: something odd elsewhere on the record mustn't lose the note.
    const status = LEAD_STATUSES.includes(req.body?.status) ? req.body.status : req.lead.status;
    const next_step = String(req.body?.next_step ?? req.lead.next_step).trim().slice(0, 200);
    const next_date = String(req.body?.next_date ?? req.lead.next_date).trim();
    if (next_date && !isDay(next_date)) return leadPage(req, res, { error: 'Uma das datas está errada.' });
    db.updateLead(req.lead.id, { status, next_step, next_date });
    if (note) db.addNote(req.lead.id, note);
    return saved(res, req.lead);
  });

  app.post('/admin/sales/:lead/payment', form, (req, res) => {
    const { errors, value } = parsePayment(req.body, today());
    if (errors.length) return leadPage(req, res, { error: errors.join(' ') });
    db.addPayment(req.lead.id, value);
    return saved(res, req.lead);
  });

  app.post('/admin/sales/:lead/payment/:payment/remove', (req, res) => {
    if (!db.removePayment(req.lead.id, Number(req.params.payment))) {
      return leadPage(req, res, { error: 'Só dá para apagar o pagamento mais recente: os meses seguem uma sequência.' });
    }
    return saved(res, req.lead);
  });

  app.post('/admin/sales/:lead/delete', (req, res) => {
    // Money records have to be kept for tax, so a café that paid stays on the list.
    if (db.payments(req.lead.id).length) {
      return leadPage(req, res, { error: 'Este café tem pagamentos registrados. Marque como "Agora não" em vez de apagar.' });
    }
    db.deleteLead(req.lead.id);
    res.redirect(303, '/admin/sales');
  });

  app.get('/admin/sales/:lead/receipt/:payment', (req, res) => {
    const payment = db.payment(Number(req.params.payment));
    if (!payment || payment.lead_id !== req.lead.id) return res.status(404).send(views.missing());
    return res.send(views.receipt({ lead: req.lead, payment }));
  });

  app.get('/admin/sales/:lead/invoice', (req, res) => {
    const now = today();
    const periodStart = nextPeriodStart(req.lead, now);
    // Paid in advance: due in a week, or when the free or paid time runs out if that is later.
    const due = [addDays(now, 7), periodStart].sort().at(-1);
    res.send(views.invoice({
      lead: req.lead, today: now, due, periodStart, periodEnd: addDays(addMonths(periodStart, 1), -1),
    }));
  });

  app.get('/admin/sales/:lead/preview', async (req, res) => {
    const colour = COLOUR_PRESETS.find((preset) => preset.name === req.query.c) ?? COLOUR_PRESETS[0];
    const reward = String(req.query.r ?? '').trim().slice(0, 60) || 'a free coffee';
    const stamps = [6, 8, 10].includes(Number(req.query.n)) ? Number(req.query.n) : 8;
    const lookUrl = lookLink(req, req.lead, colour.name, reward, stamps);
    res.send(views.preview({ lead: req.lead, colour, reward, stamps, lookUrl, lookQr: await qr(lookUrl) }));
  });

  // ---- Cafés with a real card ----

  app.get('/admin/cafes', (req, res) => res.send(views.cafes(db.listCafes().map((cafe) => ({ cafe, stats: stats(cafe) })))));

  app.get('/admin/new', (req, res) => {
    const lead = /^\d{1,9}$/.test(req.query.lead) ? db.lead(Number(req.query.lead)) : undefined;
    const prefill = lead && {
      name: lead.name.slice(0, 50), reward: 'a free coffee', stamps_needed: 8, has_logo: false, welcome_stamps: 0,
      bg_color: COLOUR_PRESETS[0].bg, accent_color: COLOUR_PRESETS[0].accent, bonus: [], customer_details: 0,
    };
    res.send(views.cafeNew(String(randomInt(100000, 1000000)), prefill, lead?.id));
  });

  const saveCafe = (existing) => (req, res) => {
    const { errors, value } = parseCafeInput(req.body, { current: existing ? req.cafe : null });
    if (errors.length) return res.status(400).json({ error: errors.join(' ') });
    const data = {
      ...value,
      pinHash: value.pin ? hashPin(value.pin) : undefined,
      ownerPinHash: value.ownerPin ? hashPin(value.ownerPin) : undefined,
    };
    if (existing) {
      db.updateCafe(req.cafe.id, data);
      return res.json({ slug: req.cafe.slug });
    }
    const cafe = db.createCafe(data);
    // Made from a sales record: link the two and move it to the trial stage.
    const lead = Number.isInteger(req.body.lead) && db.lead(req.body.lead);
    if (lead && !lead.cafe_id) {
      db.linkCafe(lead.id, cafe.id);
      let note = 'Cartão do café criado no sistema.';
      if (['to_visit', 'visited', 'interested'].includes(lead.status)) {
        // A trial needs an end date to be followed up, so 30 days is assumed until it is changed.
        const ends = lead.trial_ends || addDays(today(), 30);
        db.updateLead(lead.id, { status: 'trial', trial_ends: ends });
        if (!lead.trial_ends) note += ` Teste grátis marcado até ${ends.split('-').reverse().join('/')}: ajuste na ficha se precisar.`;
      }
      db.addNote(lead.id, note);
    }
    return res.status(201).json({ slug: cafe.slug });
  };

  app.post('/admin/cafes', json, saveCafe(false));
  app.post('/admin/cafes/:slug', json, saveCafe(true));

  const NOTICES = {
    card: 'Cartão do cliente apagado.',
    nocard: 'Não achei um cartão com esse código neste café.',
    name: 'O nome não confere. Nada foi apagado.',
  };

  app.get('/admin/cafes/:slug', async (req, res) => {
    const site = baseUrl(req);
    const customerUrl = `${site}/c/${req.cafe.slug}`;
    res.send(views.cafe({
      cafe: req.cafe,
      stats: stats(req.cafe),
      customerUrl,
      staffUrl: `${site}/s/${req.cafe.slug}`,
      ownerUrl: `${site}/o/${req.cafe.slug}`,
      qrSvg: await qr(customerUrl),
      months: db.monthlyReport(req.cafe.id, config.timeZone),
      weekdays: db.weekdayTotals(req.cafe.id, config.timeZone),
      week: db.weekUsage(config.timeZone, { cafeId: req.cafe.id }),
      lead: db.leadByCafe(req.cafe.id),
      notice: Object.hasOwn(NOTICES, req.query.done) ? NOTICES[req.query.done] : '',
    }));
  });

  app.post('/admin/cafes/:slug/cards/delete', form, (req, res) => {
    const card = db.cardByCode(req.cafe.id, String(req.body?.code ?? '').trim());
    if (card) db.deleteCard(card.id);
    res.redirect(303, `/admin/cafes/${req.cafe.slug}?done=${card ? 'card' : 'nocard'}`);
  });

  app.post('/admin/cafes/:slug/delete', form, (req, res) => {
    if (String(req.body?.confirm ?? '').trim().toLowerCase() !== req.cafe.name.toLowerCase()) {
      return res.redirect(303, `/admin/cafes/${req.cafe.slug}?done=name`);
    }
    db.deleteCafe(req.cafe.id);
    return res.redirect(303, '/admin/cafes');
  });

  app.get('/admin/cafes/:slug/poster', async (req, res) => {
    const url = `${baseUrl(req)}/c/${req.cafe.slug}`;
    res.send(views.poster(req.cafe, await qr(url), { localOnly: hostnameIsLocal(url) }));
  });

  postRoutes(app, { config, db, kit: views.kit, form, today });
  visitRoutes(app, { config, db, kit: views.kit, today });

  // ---- Material to hand out ----

  app.get('/admin/material', (req, res) => res.send(views.material({ cafes: db.listCafes(), siteUrl: baseUrl(req) })));

  app.get('/admin/material/flyer', async (req, res) => {
    const siteUrl = baseUrl(req);
    res.send(views.flyer({
      qrSvg: await qr(`${siteUrl}/#demo`),
      siteUrl,
      contactLine: contactLine(config, siteUrl),
      localOnly: hostnameIsLocal(siteUrl),
    }));
  });

  // ---- System ----

  app.get('/admin/system', (req, res) => res.send(views.system({
    checks: setupChecks(),
    backups: backupDir ? listBackups(backupDir) : [],
    copies: backupDir ? listCopies(backupDir) : [],
    siteUrl: baseUrl(req),
    restored: req.query.restored === '1',
    failed: req.query.restore === 'failed',
    visitorIp: req.ip,
  })));

  // Only names from the list are ever turned into a path.
  const copyFor = (id) => (backupDir ? listCopies(backupDir).find((copy) => copy.id === id) : undefined);

  app.get('/admin/system/backups/:id', (req, res, next) => {
    const found = copyFor(req.params.id);
    if (!found) return res.status(404).send(views.missing());
    return res.download(path.join(backupDir, found.file), `loyalty-backup-${found.id}.db`, { dotfiles: 'allow' },
      (error) => {
        if (error && !res.headersSent) next(error);
      });
  });

  app.post('/admin/system/restore-copy', form, (req, res) => {
    const found = copyFor(String(req.body?.copy ?? ''));
    const failed = () => res.redirect(303, '/admin/system?restore=failed');
    if (String(req.body?.confirm ?? '').trim() !== 'RESTAURAR' || !found) return failed();
    try {
      saveCopy(db, backupDir, `before-restore-${Date.now()}.db`);
      db.restore(path.join(backupDir, found.file));
    } catch (error) {
      console.error('Restore failed:', error.message);
      return failed();
    }
    return res.redirect(303, '/admin/system?restored=1');
  });

  app.get('/admin/system/backup', (req, res, next) => {
    const name = `loyalty-backup-${today()}.db`;
    const file = saveCopy(db, tmpdir(), `${randomUUID()}.db`);
    res.download(file, name, (error) => {
      rm(file, { force: true }).catch(() => {});
      if (error) next(error);
    });
  });

  const copy = express.raw({ type: 'application/octet-stream', limit: '100mb' });
  app.post('/admin/system/restore', copy, async (req, res) => {
    if (req.get('x-confirm') !== 'RESTAURAR' || !Buffer.isBuffer(req.body)) {
      return res.status(400).json({ error: 'Escreva RESTAURAR para confirmar.' });
    }
    const file = path.join(tmpdir(), `${randomUUID()}.db`);
    try {
      await writeFile(file, req.body);
      // Keeps what is there now, in case the wrong file was chosen.
      if (backupDir) saveCopy(db, backupDir, `before-restore-${Date.now()}.db`);
      db.restore(file);
      return res.json({ ok: true });
    } catch (error) {
      console.error('Restore failed:', error.message);
      return res.status(400).json({ error: 'Esse arquivo não é uma cópia deste sistema. Nada mudou.' });
    } finally {
      await rm(file, { force: true });
    }
  });
}
