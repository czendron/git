import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import { COLOUR_PRESETS, statusText } from '../public/shared.js';
import { adminRoutes } from './admin/routes.js';
import { createLimiter, createSessions, createSigner, readCookie, verifyPin } from './auth.js';
import { dayKeys } from './dates.js';
import { SITE_NEXT_STEP, SITE_REQUEST } from './sales.js';
import { parseDetails, parseEnquiry } from './validate.js';
import { createViews } from './views.js';

const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url));
const JSQR_FILE = createRequire(import.meta.url).resolve('jsqr/dist/jsQR.js');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const QUARTER_HOUR = HOUR / 4;

const qr = (content) => QRCode.toString(content, { type: 'svg', margin: 1 });

export function createApp({ config, db }) {
  const app = express();
  const views = createViews(config);
  app.disable('x-powered-by');
  // How many proxies sit in front, so that the visitor's own address is the one rate limited.
  if (config.trustProxy) app.set('trust proxy', Number(config.trustProxy));

  const sessions = createSessions(config.sessionSecret);
  const looks = createSigner(config.sessionSecret, 'look');
  const cardLimit = createLimiter({ limit: 100, windowMs: HOUR });
  const enquiryLimit = createLimiter({ limit: 5, windowMs: HOUR });
  const enquiryDaily = createLimiter({ limit: 100, windowMs: DAY });
  const today = () => dayKeys(config.timeZone)();

  const form = express.urlencoded({ extended: false, limit: '10kb' });
  const json = express.json({ limit: '2mb' });

  const baseUrl = (req) => config.baseUrl || `${req.protocol}://${req.get('host')}`;
  const cookieOptions = (req, maxAge) => ({
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || Boolean(config.baseUrl?.startsWith('https://')),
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
    // Once served over HTTPS, browsers should keep using it.
    if (config.baseUrl?.startsWith('https://')) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  app.use(express.static(PUBLIC_DIR, { maxAge: '5m' }));
  app.get('/vendor/jsQR.js', (req, res) => res.sendFile(JSQR_FILE, { dotfiles: 'allow' }));

  // Used by the host to check that the server and its database are alive.
  app.get('/healthz', (req, res) => {
    db.ping();
    res.type('text').send('ok');
  });
  app.get('/robots.txt', (req, res) => res.type('text').send(config.indexable
    ? 'User-agent: *\nDisallow: /admin\nDisallow: /c/\nDisallow: /card/\nDisallow: /s/\nDisallow: /o/\nDisallow: /look/\n'
    : 'User-agent: *\nDisallow: /\n'));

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
  app.get('/privacy', (req, res) => res.send(views.privacy()));

  app.get('/logo/:slug', (req, res) => {
    const logo = db.logo(req.cafe.slug);
    if (!logo) return notFound(res);
    res.set('Cache-Control', 'public, max-age=86400');
    return res.type('image/png').send(Buffer.from(logo));
  });

  // ---- Cafés asking about the service ----

  app.get('/join', (req, res) => (config.enquiries === false ? notFound(res) : res.send(views.join())));
  app.get('/join/thanks', (req, res) => res.send(views.joinDone()));

  app.post('/join', form, (req, res) => {
    if (config.enquiries === false) return notFound(res);
    const { error, value, bot } = parseEnquiry(req.body);
    if (bot) return res.redirect(303, '/join/thanks');
    if (error) return res.status(400).send(views.join(value, error));
    if (enquiryLimit.blocked(req.ip) || enquiryDaily.blocked('all')) {
      return res.status(429).send(views.message('Please try again later', 'We have received several requests just now.'));
    }
    enquiryLimit.hit(req.ip);
    enquiryDaily.hit('all');

    const details = [
      `${SITE_REQUEST} Nome: ${value.contact}.`,
      value.email && `E-mail: ${value.email}.`,
      value.phone && `Telefone: ${value.phone}.`,
      value.message && `Mensagem: ${value.message}`,
    ].filter(Boolean).join(' ');
    // Anyone can send this form with any café's name, so a café already on the list is never changed:
    // the request is only noted on it, and shown on the home screen.
    const lead = db.leadByName(value.name) ?? db.createLead({
      name: value.name, contact: value.contact, email: value.email, phone: value.phone, area: value.area,
      priority: 'A', source: 'site', can_message: 1, status: 'interested',
      next_step: SITE_NEXT_STEP, next_date: today(),
    });
    db.addNote(lead.id, details);
    return res.redirect(303, '/join/thanks');
  });

  // A card preview made in the admin and sent to one café. The signed link carries everything.
  app.get('/look/:look', (req, res) => {
    const look = looks.open(req.params.look);
    if (!look) return notFound(res);
    const [name, colourName, reward, stamps] = look;
    const colour = COLOUR_PRESETS.find((preset) => preset.name === colourName) ?? COLOUR_PRESETS[0];
    return res.send(views.look({ name, reward, stamps, colour }));
  });

  // ---- Customers ----

  const cardCookie = (cafe) => `card_${cafe.id}`;
  const rememberedCard = (req, cafe = req.cafe) => {
    const token = readCookie(req, cardCookie(cafe));
    const card = token && db.cardByToken(token);
    return card && card.cafe_id === cafe.id ? card : null;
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

  // Lets the card or the stamping screen be added to a phone's home screen.
  const manifest = (res, { name, shortName, start, colour }) => res.type('application/manifest+json').send(JSON.stringify({
    name, short_name: shortName, start_url: start, scope: '/', display: 'standalone',
    background_color: '#ffffff', theme_color: colour,
    icons: [192, 512].map((size) => ({ src: `/icons/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
  }));

  app.get('/card/:token/manifest.webmanifest', (req, res) => {
    const { card, cafe } = cardAndCafe(req.params.token);
    if (!card) return notFound(res);
    return manifest(res, {
      name: `${cafe.name} stamp card`, shortName: cafe.name, start: `/card/${card.token}`, colour: cafe.bg_color,
    });
  });

  app.get('/card/:token', async (req, res) => {
    const { card, cafe } = cardAndCafe(req.params.token);
    if (!card) return notFound(res);
    // Opening someone else's link must not quietly replace the card this phone already has.
    const own = rememberedCard(req, cafe);
    const other = Boolean(own && own.id !== card.id);
    if (!other) res.cookie(cardCookie(cafe), card.token, cookieOptions(req, 400 * DAY));
    return res.send(views.cardPage(cafe, card, await qr(card.token), db.readyBonus(card.id), { other }));
  });

  app.post('/card/:token/use', (req, res) => {
    const { card, cafe } = cardAndCafe(req.params.token);
    if (!card) return notFound(res);
    res.cookie(cardCookie(cafe), card.token, cookieOptions(req, 400 * DAY));
    return res.redirect(303, `/card/${card.token}`);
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

  app.get('/card/:token/delete', (req, res) => {
    const { card, cafe } = cardAndCafe(req.params.token);
    if (!card) return notFound(res);
    return res.send(views.confirmDelete(cafe, card));
  });

  app.post('/card/:token/delete', (req, res) => {
    const { card, cafe } = cardAndCafe(req.params.token);
    if (!card) return notFound(res);
    db.deleteCard(card.id);
    if (readCookie(req, cardCookie(cafe)) === card.token) res.clearCookie(cardCookie(cafe), { path: '/' });
    return res.send(views.message('Card deleted',
      'Your card and its history are gone. You can get a new one any time at the counter.'));
  });

  // ---- PIN logins for staff and owners ----

  // Adds login and logout for one kind of user and returns the "is logged in" check.
  function pinLogin({ path, role, hashOf, loginPage, ttl }) {
    const perVisitor = createLimiter({ limit: 10, windowMs: QUARTER_HOUR });
    const perCafe = createLimiter({ limit: 30, windowMs: QUARTER_HOUR });
    const cookie = (cafe) => `${role}_${cafe.id}`;
    // The PIN hash is part of the subject, so changing the PIN logs everyone out.
    const subject = (cafe) => `${role}:${cafe.id}:${hashOf(cafe)}`;
    // A phone that once logged in gets its own count of tries, so strangers can't lock it out.
    const deviceCookie = (cafe) => `${role}_phone_${cafe.id}`;
    const knownDevice = (req) => {
      const [id, proof] = (readCookie(req, deviceCookie(req.cafe)) || '').split('~');
      return id && sessions.check(`${role}-phone:${subject(req.cafe)}:${id}`, proof) ? id : '';
    };

    app.post(`${path}/:slug/login`, form, (req, res) => {
      if (!hashOf(req.cafe)) return notFound(res);
      const known = knownDevice(req);
      const key = known ? `phone:${known}` : `${req.ip}:${req.cafe.id}`;
      if (perVisitor.blocked(key) || (!known && perCafe.blocked(req.cafe.id))) {
        return res.status(429).send(loginPage(req.cafe, 'Too many tries. Wait 15 minutes.'));
      }
      if (!verifyPin(String(req.body?.pin ?? ''), hashOf(req.cafe))) {
        perVisitor.hit(key);
        if (!known) perCafe.hit(req.cafe.id);
        return res.status(401).send(loginPage(req.cafe, 'Wrong PIN.'));
      }
      perVisitor.reset(key);
      const device = known || randomBytes(9).toString('base64url');
      res.cookie(deviceCookie(req.cafe), `${device}~${sessions.issue(`${role}-phone:${subject(req.cafe)}:${device}`, 400 * DAY)}`,
        cookieOptions(req, 400 * DAY));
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

  app.get('/s/:slug/manifest.webmanifest', (req, res) => manifest(res, {
    name: `${req.cafe.name} stamping`, shortName: 'Stamping', start: `/s/${req.cafe.slug}`, colour: req.cafe.bg_color,
  }));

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

  const staffReply = (res, cafe, card, eventId, extra) =>
    res.json({
      card: {
        ...extra,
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

  // A heads-up so the same coffee isn't stamped twice by two people.
  app.post('/api/s/:slug/lookup', staffApi, withCard((req, res, card) => {
    const last = db.lastStampAt(card.id);
    const minutes = last ? Math.max(0, Math.floor((Date.now() - last) / 60_000)) : null;
    return staffReply(res, req.cafe, card, undefined, minutes !== null && minutes < 10 ? { stampedAgo: minutes } : {});
  }));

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
  const yearNow = () => Number(today().slice(0, 4));

  app.get('/o/:slug', (req, res) => {
    if (!req.cafe.customer_details) return notFound(res);
    if (!isOwner(req)) return res.send(views.ownerLogin(req.cafe));
    const year = /^20\d\d$/.test(req.query.year) ? Number(req.query.year) : yearNow();
    return res.send(views.ownerPage(req.cafe, db.yearReport(req.cafe.id, config.timeZone, year), yearNow(), {
      months: db.monthlyReport(req.cafe.id, config.timeZone),
      weekdays: db.weekdayTotals(req.cafe.id, config.timeZone),
    }));
  });

  // ---- Admin ----

  adminRoutes(app, { config, db, sessions, looks, cookieOptions, baseUrl, qr, stats, today, form, json });

  app.use((req, res) => notFound(res));

  app.use((error, req, res, next) => {
    const status = error.status || 500;
    if (status >= 500) console.error(error);
    if (res.headersSent) return next(error);
    let text = status === 413 ? 'That file is too large.' : 'Something went wrong. Please try again.';
    if (req.path.startsWith('/admin')) text = status === 413 ? 'Arquivo grande demais.' : 'Algo deu errado. Tente de novo.';
    if (req.is('application/json') || req.is('application/octet-stream')) return res.status(status).json({ error: text });
    return res.status(status).send(views.message('Sorry', text));
  });

  return app;
}
