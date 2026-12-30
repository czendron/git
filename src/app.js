import { randomInt } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import { createLimiter, createSessions, hashPin, readCookie, safeEqual, verifyPin } from './auth.js';
import { statusText } from '../public/shared.js';
import { parseCafeInput, parseDetails } from './validate.js';
import { cupBundle } from './vendor.js';
import { createViews } from './views.js';

const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url));
const JSQR_FILE = createRequire(import.meta.url).resolve('jsqr/dist/jsQR.js');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const QUARTER_HOUR = HOUR / 4;

const qr = (content) => QRCode.toString(content, { type: 'svg', margin: 1 });

export function createApp({ config, db }) {
  const app = express();
  const cup = cupBundle();
  const views = createViews({ ...config, cupModule: cup.path });
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  const sessions = createSessions(config.sessionSecret);
  const cardLimit = createLimiter({ limit: 100, windowMs: HOUR });
  const adminFailures = createLimiter({ limit: 10, windowMs: QUARTER_HOUR });

  const form = express.urlencoded({ extended: false, limit: '10kb' });
  const json = express.json({ limit: '2mb' });

  const baseUrl = (req) => config.baseUrl || `${req.protocol}://${req.get('host')}`;
  const cookieOptions = (req, maxAge) => ({
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || config.baseUrl.startsWith('https://'),
    path: '/',
    maxAge,
  });

  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; style-src-attr 'unsafe-inline'; " +
        "media-src 'self' blob:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff',
      // "no-referrer" would make browsers send "Origin: null" on our own forms.
      'Referrer-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(self)',
    });
    next();
  });

  app.use(express.static(PUBLIC_DIR, { maxAge: '5m' }));
  app.get('/vendor/jsQR.js', (req, res) => res.sendFile(JSQR_FILE, { dotfiles: 'allow' }));
  app.get(cup.path, (req, res) => {
    res.set({ 'Cache-Control': 'public, max-age=31536000, immutable', Vary: 'Accept-Encoding' });
    const gzip = req.acceptsEncodings('gzip') === 'gzip';
    if (gzip) res.set('Content-Encoding', 'gzip');
    res.type('text/javascript').send(gzip ? cup.gzipped : cup.code);
  });

  // Pages hold private data, so nothing below is cached unless it says so.
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // Reject form posts coming from other websites.
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (req.method !== 'POST' || !origin) return next();
    const allowed = [req.get('host'), config.baseUrl && new URL(config.baseUrl).host];
    if (URL.canParse(origin) && allowed.includes(new URL(origin).host)) return next();
    return res.status(403).send('Forbidden');
  });

  const notFound = (res) =>
    res.status(404).send(views.message('Page not found', 'Check the address, or scan the counter sign again.'));

  app.param('slug', (req, res, next, slug) => {
    req.cafe = db.cafeBySlug(slug);
    if (!req.cafe) return notFound(res);
    return next();
  });

  app.get('/', (req, res) => res.send(views.home()));

  app.get('/logo/:slug', (req, res) => {
    const logo = db.logo(req.cafe.slug);
    if (!logo) return notFound(res);
    res.set('Cache-Control', 'public, max-age=86400');
    return res.type('image/png').send(Buffer.from(logo));
  });

  // ---- Customers ----

  const cardCookie = (cafe) => `card_${cafe.id}`;
  const rememberedCard = (req) => {
    const token = readCookie(req, cardCookie(req.cafe));
    const card = token && db.cardByToken(token);
    return card && card.cafe_id === req.cafe.id ? card : null;
  };

  app.get('/c/:slug', (req, res) => {
    const card = rememberedCard(req);
    if (card) return res.redirect(`/card/${card.token}`);
    return res.send(views.cafeLanding(req.cafe));
  });

  app.post('/c/:slug/cards', (req, res) => {
    let card = rememberedCard(req);
    if (!card) {
      if (cardLimit.blocked(req.ip)) {
        return res.status(429).send(views.message('Too many new cards', 'Please try again a bit later.'));
      }
      cardLimit.hit(req.ip);
      card = db.createCard(req.cafe.id);
    }
    res.cookie(cardCookie(req.cafe), card.token, cookieOptions(req, 400 * DAY));
    return res.redirect(303, `/card/${card.token}`);
  });

  const cardAndCafe = (token) => {
    const card = db.cardByToken(token);
    if (!card) return {};
    return { card, cafe: db.cafeById(card.cafe_id) };
  };

  app.get('/card/:token', async (req, res) => {
    const { card, cafe } = cardAndCafe(req.params.token);
    if (!card) return notFound(res);
    res.cookie(cardCookie(cafe), card.token, cookieOptions(req, 400 * DAY));
    return res.send(views.cardPage(cafe, card, await qr(card.token), db.readyBonus(card.id)));
  });

  app.get('/api/cards/:token', (req, res) => {
    const { card, cafe } = cardAndCafe(req.params.token);
    if (!card) return res.status(404).json({ error: 'Card not found.' });
    return res.json({
      stamps: card.stamps,
      total: card.total,
      ready: db.readyBonus(card.id).map((bonus) => bonus.reward),
      status: statusText(cafe.stamps_needed, cafe.reward, card.stamps),
    });
  });

  // Sharing a name is the customer's choice, and they can take it back.
  app.post('/card/:token/details', form, (req, res) => {
    const { card, cafe } = cardAndCafe(req.params.token);
    if (!card || !cafe.customer_details) return notFound(res);
    const { error, value } = parseDetails(req.body);
    if (error) return res.status(400).send(views.message('Check your details', error, `/card/${card.token}`));
    db.saveDetails(card.id, value);
    return res.redirect(303, `/card/${card.token}`);
  });

  app.post('/card/:token/details/remove', (req, res) => {
    const { card } = cardAndCafe(req.params.token);
    if (!card) return notFound(res);
    db.removeDetails(card.id);
    return res.redirect(303, `/card/${card.token}`);
  });

  // ---- PIN logins for staff and owners ----

  // Adds login and logout for one kind of user and returns the "is logged in" check.
  function pinLogin({ path, role, hashOf, loginPage, ttl }) {
    const perVisitor = createLimiter({ limit: 10, windowMs: QUARTER_HOUR });
    const perCafe = createLimiter({ limit: 30, windowMs: QUARTER_HOUR });
    const cookie = (cafe) => `${role}_${cafe.id}`;
    // The PIN hash is part of the subject, so changing the PIN logs everyone out.
    const subject = (cafe) => `${role}:${cafe.id}:${hashOf(cafe)}`;

    app.post(`${path}/:slug/login`, form, (req, res) => {
      if (!hashOf(req.cafe)) return notFound(res);
      const key = `${req.ip}:${req.cafe.id}`;
      if (perVisitor.blocked(key) || perCafe.blocked(req.cafe.id)) {
        return res.status(429).send(loginPage(req.cafe, 'Too many tries. Wait 15 minutes.'));
      }
      if (!verifyPin(String(req.body?.pin ?? ''), hashOf(req.cafe))) {
        perVisitor.hit(key);
        perCafe.hit(req.cafe.id);
        return res.status(401).send(loginPage(req.cafe, 'Wrong PIN.'));
      }
      perVisitor.reset(key);
      res.cookie(cookie(req.cafe), sessions.issue(subject(req.cafe), ttl), cookieOptions(req, ttl));
      return res.redirect(303, `${path}/${req.cafe.slug}`);
    });

    app.post(`${path}/:slug/logout`, (req, res) => {
      res.clearCookie(cookie(req.cafe), { path: '/' });
      res.redirect(303, `${path}/${req.cafe.slug}`);
    });

    return (req) => Boolean(hashOf(req.cafe)) && sessions.check(subject(req.cafe), readCookie(req, cookie(req.cafe)));
  }

  // ---- Staff ----

  const isStaff = pinLogin({
    path: '/s', role: 'staff', hashOf: (cafe) => cafe.pin_hash, loginPage: views.staffLogin, ttl: 30 * DAY,
  });
  const stats = (cafe) => db.stats(cafe.id, config.timeZone);

  app.get('/s/:slug', (req, res) => {
    if (!isStaff(req)) return res.send(views.staffLogin(req.cafe));
    return res.send(views.staffPage(req.cafe, stats(req.cafe)));
  });

  const requireStaff = (req, res, next) =>
    (isStaff(req) ? next() : res.status(401).json({ error: 'Please log in again.' }));

  const findCard = (cafe, value) => {
    if (typeof value !== 'string') return null;
    const input = value.trim();
    const card = input.length === 6 ? db.cardByCode(cafe.id, input) : db.cardByToken(input);
    return card && card.cafe_id === cafe.id ? card : null;
  };

  const staffReply = (res, cafe, card, eventId) =>
    res.json({
      card: {
        token: card.token,
        code: card.code,
        stamps: card.stamps,
        total: card.total,
        rewardReady: card.stamps >= cafe.stamps_needed,
        ready: db.readyBonus(card.id),
        status: statusText(cafe.stamps_needed, cafe.reward, card.stamps, { forStaff: true }),
      },
      stats: stats(cafe),
      eventId,
    });

  const withCard = (handler) => (req, res) => {
    const card = findCard(req.cafe, req.body?.card);
    if (!card) return res.status(404).json({ error: 'No card with that code at this café.' });
    return handler(req, res, card);
  };

  const staffApi = [requireStaff, json];

  app.post('/api/s/:slug/lookup', staffApi, withCard((req, res, card) => staffReply(res, req.cafe, card)));

  app.post('/api/s/:slug/stamp', staffApi, withCard((req, res, card) => {
    const amount = req.body.amount;
    if (!Number.isInteger(amount) || amount < 1 || amount > 5) {
      return res.status(400).json({ error: 'Add between 1 and 5 stamps at a time.' });
    }
    const result = db.addStamps(card, amount);
    return staffReply(res, req.cafe, result.card, result.eventId);
  }));

  app.post('/api/s/:slug/redeem', staffApi, withCard((req, res, card) => {
    const { bonusId } = req.body;
    if (bonusId !== undefined) {
      const bonus = Number.isInteger(bonusId) && db.redeemBonus(card, bonusId);
      if (!bonus) return res.status(409).json({ error: 'That reward has already been given.' });
      return staffReply(res, req.cafe, bonus.card, bonus.eventId);
    }
    const result = db.redeem(card, req.cafe.stamps_needed);
    if (!result) return res.status(409).json({ error: 'This card is not full yet.' });
    return staffReply(res, req.cafe, result.card, result.eventId);
  }));

  app.post('/api/s/:slug/undo', staffApi, (req, res) => {
    const eventId = req.body?.eventId;
    const card = Number.isInteger(eventId) && db.undo(req.cafe.id, eventId);
    if (!card) return res.status(409).json({ error: 'That action can no longer be undone.' });
    return staffReply(res, req.cafe, card);
  });

  // ---- Owner: the customer list, only for cafés with the optional service ----

  const isOwner = pinLogin({
    path: '/o', role: 'owner', loginPage: views.ownerLogin, ttl: 12 * HOUR,
    // Switching the service off also closes the owner's login.
    hashOf: (cafe) => (cafe.customer_details ? cafe.owner_pin_hash : null),
  });
  const yearNow = () =>
    Number(new Intl.DateTimeFormat('en-CA', { timeZone: config.timeZone, year: 'numeric' }).format());

  app.get('/o/:slug', (req, res) => {
    if (!req.cafe.customer_details) return notFound(res);
    if (!isOwner(req)) return res.send(views.ownerLogin(req.cafe));
    const year = /^20\d\d$/.test(req.query.year) ? Number(req.query.year) : yearNow();
    return res.send(views.ownerPage(req.cafe, db.yearReport(req.cafe.id, config.timeZone, year), yearNow()));
  });

  // ---- Admin ----

  const adminSubject = `admin:${config.adminPassword}`;
  const isAdmin = (req) => sessions.check(adminSubject, readCookie(req, 'admin'));

  app.get('/admin', (req, res) => {
    if (!isAdmin(req)) return res.send(views.adminLogin());
    return res.send(views.adminList(db.listCafes().map((cafe) => ({ cafe, stats: stats(cafe) }))));
  });

  app.post('/admin/login', form, (req, res) => {
    if (adminFailures.blocked(req.ip)) {
      return res.status(429).send(views.adminLogin('Too many tries. Wait 15 minutes.'));
    }
    if (!safeEqual(req.body?.password ?? '', config.adminPassword)) {
      adminFailures.hit(req.ip);
      return res.status(401).send(views.adminLogin('Wrong password.'));
    }
    adminFailures.reset(req.ip);
    res.cookie('admin', sessions.issue(adminSubject, 12 * HOUR), cookieOptions(req, 12 * HOUR));
    return res.redirect(303, '/admin');
  });

  app.post('/admin/logout', (req, res) => {
    res.clearCookie('admin', { path: '/' });
    res.redirect(303, '/admin');
  });

  app.use('/admin', (req, res, next) => {
    if (isAdmin(req)) return next();
    if (req.method === 'GET') return res.redirect('/admin');
    return res.status(401).json({ error: 'Please log in again.' });
  });

  app.get('/admin/new', (req, res) => res.send(views.adminNew(String(randomInt(100000, 1000000)))));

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
    return res.status(201).json({ slug: db.createCafe(data).slug });
  };

  app.post('/admin/cafes', json, saveCafe(false));
  app.post('/admin/cafes/:slug', json, saveCafe(true));

  app.get('/admin/cafes/:slug', async (req, res) => {
    const customerUrl = `${baseUrl(req)}/c/${req.cafe.slug}`;
    res.send(views.adminCafe({
      cafe: req.cafe,
      stats: stats(req.cafe),
      customerUrl,
      staffUrl: `${baseUrl(req)}/s/${req.cafe.slug}`,
      ownerUrl: `${baseUrl(req)}/o/${req.cafe.slug}`,
      qrSvg: await qr(customerUrl),
    }));
  });

  app.get('/admin/cafes/:slug/poster', async (req, res) => {
    const url = `${baseUrl(req)}/c/${req.cafe.slug}`;
    const localOnly = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
    res.send(views.poster(req.cafe, await qr(url), { localOnly }));
  });

  app.use((req, res) => notFound(res));

  app.use((error, req, res, next) => {
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    if (res.headersSent) return next(error);
    const text = status === 413 ? 'That file is too large.' : 'Something went wrong. Please try again.';
    if (req.is('application/json')) return res.status(status).json({ error: text });
    return res.status(status).send(views.message('Sorry', text));
  });

  return app;
}
