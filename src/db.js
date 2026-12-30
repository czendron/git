import { randomBytes, randomInt } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { addDays, addMonths, dayKeys } from './dates.js';
import { CONTENT_SCHEMA, contentStore } from './content.js';
import { SALES_SCHEMA, salesStore } from './sales.js';

const SCHEMA = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS cafes (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    reward TEXT NOT NULL,
    stamps_needed INTEGER NOT NULL,
    bg_color TEXT NOT NULL,
    accent_color TEXT NOT NULL,
    logo BLOB,
    pin_hash TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cards (
    id INTEGER PRIMARY KEY,
    cafe_id INTEGER NOT NULL REFERENCES cafes(id),
    token TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL,
    stamps INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    UNIQUE (cafe_id, code)
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    cafe_id INTEGER NOT NULL REFERENCES cafes(id),
    card_id INTEGER NOT NULL REFERENCES cards(id),
    type TEXT NOT NULL CHECK (type IN ('stamp', 'redeem')),
    amount INTEGER NOT NULL,
    undone INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS events_by_cafe ON events (cafe_id);
  CREATE INDEX IF NOT EXISTS events_by_card ON events (card_id);
  CREATE TABLE IF NOT EXISTS bonus_rewards (
    id INTEGER PRIMARY KEY,
    card_id INTEGER NOT NULL REFERENCES cards(id),
    reward TEXT NOT NULL,
    earned_event_id INTEGER NOT NULL REFERENCES events(id),
    redeemed_event_id INTEGER REFERENCES events(id)
  );
  CREATE INDEX IF NOT EXISTS bonus_by_card ON bonus_rewards (card_id);
  -- Addresses of deleted cafés. A new café never takes one, so an old printed sign can't open it.
  CREATE TABLE IF NOT EXISTS retired_slugs (slug TEXT PRIMARY KEY);
`;

// Columns added after the first version. Older database files get them on start-up.
const ADDED_COLUMNS = {
  cafes: {
    bonus_levels: "TEXT NOT NULL DEFAULT '[]'",
    customer_details: 'INTEGER NOT NULL DEFAULT 0',
    owner_pin_hash: 'TEXT',
    welcome_stamps: 'INTEGER NOT NULL DEFAULT 0',
    card_note: "TEXT NOT NULL DEFAULT ''",
    gift_repeats: 'INTEGER NOT NULL DEFAULT 0',
    review_url: "TEXT NOT NULL DEFAULT ''",
  },
  events: {
    // Welcome stamps handed out when a reward started the next card.
    gift: 'INTEGER NOT NULL DEFAULT 0',
  },
  cards: {
    total: 'INTEGER NOT NULL DEFAULT 0',
    customer_name: 'TEXT',
    customer_email: 'TEXT',
    consent_at: 'INTEGER',
  },
};
// Lifetime stamps of an existing card: what is on it now plus what was already redeemed.
const BACKFILL_TOTAL = `UPDATE cards SET total = stamps + COALESCE((SELECT SUM(amount) FROM events
  WHERE events.card_id = cards.id AND type = 'redeem' AND undone = 0), 0)`;

function addMissingColumns(db) {
  for (const [table, columns] of Object.entries(ADDED_COLUMNS)) {
    const existing = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name));
    for (const [name, type] of Object.entries(columns)) {
      if (existing.has(name)) continue;
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
      if (name === 'total') db.exec(BACKFILL_TOTAL);
    }
  }
}

const CAFE_COLUMNS = `id, slug, name, reward, stamps_needed, bg_color, accent_color,
  pin_hash, updated_at, logo IS NOT NULL AS has_logo, bonus_levels, customer_details, owner_pin_hash, welcome_stamps,
  gift_repeats, card_note, review_url`;

const toCafe = (row) => row && { ...row, bonus: JSON.parse(row.bonus_levels) };

// Welcome stamps for a card starting with "rest" stamps on it. They never fill it by themselves,
// and they don't count towards the bigger rewards, which are for coffees bought.
const giftFor = (cafe, rest = 0) => Math.max(0, Math.min(cafe.welcome_stamps, cafe.stamps_needed - 1 - rest));
// Some cafés give the head start again each time the card starts over after a reward.
const nextGift = (cafe, rest) => (cafe.gift_repeats ? giftFor(cafe, rest) : 0);

// No 0/O or 1/I/L, so staff can read a code out loud without mistakes.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const UNDO_WINDOW_MS = 10 * 60 * 1000;
// Everything in a backup, parents before children.
const BACKUP_TABLES = ['cafes', 'cards', 'events', 'bonus_rewards', 'leads', 'lead_notes', 'payments', 'retired_slugs',
  'posts', 'post_media'];

export function slugify(name) {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '');
  return slug || 'cafe';
}

export function openDb(filename) {
  const db = new DatabaseSync(filename);
  db.exec(SCHEMA);
  db.exec(SALES_SCHEMA);
  db.exec(CONTENT_SCHEMA);
  addMissingColumns(db);

  const get = (sql, ...params) => db.prepare(sql).get(...params);
  const all = (sql, ...params) => db.prepare(sql).all(...params);
  const run = (sql, ...params) => db.prepare(sql).run(...params);
  const transaction = (work) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };

  const cafeBySlug = (slug) => toCafe(get(`SELECT ${CAFE_COLUMNS} FROM cafes WHERE slug = ?`, slug));
  const cafeById = (id) => toCafe(get(`SELECT ${CAFE_COLUMNS} FROM cafes WHERE id = ?`, id));
  const cardById = (id) => get('SELECT * FROM cards WHERE id = ?', id);

  function addEvent(card, type, amount, now) {
    const { lastInsertRowid } = run(
      'INSERT INTO events (cafe_id, card_id, type, amount, created_at) VALUES (?, ?, ?, ?, ?)',
      card.cafe_id, card.id, type, amount, now,
    );
    return Number(lastInsertRowid);
  }

  // A full card keeps the reward it earned, even when the café then changes the rules.
  function keepEarned(cafe, now) {
    const needed = cafe.stamps_needed;
    for (const card of all('SELECT * FROM cards WHERE cafe_id = ? AND stamps >= ?', cafe.id, needed)) {
      // Recorded as an already-undone line, so it never shows up in any report.
      const eventId = Number(run(
        "INSERT INTO events (cafe_id, card_id, type, amount, undone, created_at) VALUES (?, ?, 'redeem', ?, 1, ?)",
        cafe.id, card.id, needed, now,
      ).lastInsertRowid);
      for (let left = card.stamps; left >= needed; left -= needed) {
        run('INSERT INTO bonus_rewards (card_id, reward, earned_event_id) VALUES (?, ?, ?)', card.id, cafe.reward, eventId);
      }
      const rest = card.stamps % needed;
      run('UPDATE cards SET stamps = ? WHERE id = ?', rest + nextGift(cafe, rest), card.id);
    }
  }

  const slugTaken = (slug) => Boolean(cafeBySlug(slug) || get('SELECT 1 FROM retired_slugs WHERE slug = ?', slug));

  const columnsOf = (schema, table) => all(`PRAGMA ${schema}.table_info(${table})`).map((column) => column.name);

  return {
    ...salesStore({ get, all, run, transaction }),
    ...contentStore({ get, all, run, transaction }),
    close: () => db.close(),
    ping: () => get('SELECT 1 AS ok'),
    // A consistent copy of the whole database, safe to take while the server runs.
    snapshot: (file) => run('VACUUM INTO ?', file),

    // Replaces everything with a backup copy, all or nothing.
    restore(file) {
      run('ATTACH DATABASE ? AS backup', file);
      try {
        const check = get('PRAGMA backup.integrity_check');
        const isBackup = ['cafes', 'cards', 'events'].every((table) => columnsOf('backup', table).length);
        if (check.integrity_check !== 'ok' || !isBackup) throw new Error('Not a backup of this system.');
        transaction(() => {
          run('PRAGMA defer_foreign_keys = ON');
          for (const table of [...BACKUP_TABLES].reverse()) run(`DELETE FROM main.${table}`);
          for (const table of BACKUP_TABLES) {
            const saved = columnsOf('backup', table);
            const shared = columnsOf('main', table).filter((name) => saved.includes(name)).join(', ');
            if (shared) run(`INSERT INTO main.${table} (${shared}) SELECT ${shared} FROM backup.${table}`);
          }
        });
      } finally {
        run('DETACH DATABASE backup');
      }
    },
    cafeBySlug,
    cafeById,
    listCafes: () => all(`SELECT ${CAFE_COLUMNS} FROM cafes ORDER BY name COLLATE NOCASE`).map(toCafe),
    logo: (slug) => get('SELECT logo FROM cafes WHERE slug = ?', slug)?.logo,

    createCafe(cafe, now = Date.now()) {
      const base = slugify(cafe.name);
      let slug = base;
      for (let n = 2; slugTaken(slug); n += 1) slug = `${base}-${n}`;
      run(
        `INSERT INTO cafes (slug, name, reward, stamps_needed, bg_color, accent_color, logo, pin_hash, updated_at,
           bonus_levels, customer_details, owner_pin_hash, welcome_stamps, gift_repeats, card_note, review_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        slug, cafe.name, cafe.reward, cafe.stampsNeeded, cafe.bgColor, cafe.accentColor,
        cafe.logo ?? null, cafe.pinHash, now,
        JSON.stringify(cafe.bonus ?? []), cafe.customerDetails ? 1 : 0, cafe.ownerPinHash ?? null,
        cafe.welcomeStamps ?? 0, cafe.giftRepeats ? 1 : 0, cafe.cardNote ?? '', cafe.reviewUrl ?? '',
      );
      return cafeBySlug(slug);
    },

    // The slug never changes: it is printed on the counter sign.
    updateCafe(id, cafe, now = Date.now()) {
      transaction(() => {
        const before = cafeById(id);
        if (before && (cafe.reward !== before.reward || cafe.stampsNeeded > before.stamps_needed)) {
          keepEarned(before, now);
        }
        run(
          `UPDATE cafes SET name = ?, reward = ?, stamps_needed = ?, bg_color = ?, accent_color = ?,
           logo = COALESCE(?, logo), pin_hash = COALESCE(?, pin_hash), updated_at = ?,
           bonus_levels = ?, customer_details = ?, owner_pin_hash = COALESCE(?, owner_pin_hash),
           welcome_stamps = ?, gift_repeats = ?, card_note = ?, review_url = ? WHERE id = ?`,
          cafe.name, cafe.reward, cafe.stampsNeeded, cafe.bgColor, cafe.accentColor,
          cafe.logo ?? null, cafe.pinHash ?? null, now,
          JSON.stringify(cafe.bonus ?? []), cafe.customerDetails ? 1 : 0, cafe.ownerPinHash ?? null,
          cafe.welcomeStamps ?? 0, cafe.giftRepeats ? 1 : 0, cafe.cardNote ?? '', cafe.reviewUrl ?? '', id,
        );
      });
    },

    createCard(cafeId, now = Date.now()) {
      let code;
      do {
        code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      } while (get('SELECT 1 FROM cards WHERE cafe_id = ? AND code = ?', cafeId, code));
      const token = randomBytes(16).toString('base64url');
      // Some cafés give new cards a head start.
      const cafe = cafeById(cafeId);
      run('INSERT INTO cards (cafe_id, token, code, stamps, total, created_at) VALUES (?, ?, ?, ?, 0, ?)',
        cafeId, token, code, cafe ? giftFor(cafe) : 0, now);
      return get('SELECT * FROM cards WHERE token = ?', token);
    },

    // Removes the café with its cards and history. Its printed sign stops working.
    deleteCafe(id) {
      transaction(() => {
        run('DELETE FROM bonus_rewards WHERE card_id IN (SELECT id FROM cards WHERE cafe_id = ?)', id);
        run('DELETE FROM events WHERE cafe_id = ?', id);
        run('DELETE FROM cards WHERE cafe_id = ?', id);
        run('INSERT OR IGNORE INTO retired_slugs (slug) SELECT slug FROM cafes WHERE id = ?', id);
        run('DELETE FROM cafes WHERE id = ?', id);
      });
    },

    // Removes one customer's card, stamps and any name or email they shared.
    deleteCard(id) {
      transaction(() => {
        run('DELETE FROM bonus_rewards WHERE card_id = ?', id);
        run('DELETE FROM events WHERE card_id = ?', id);
        run('DELETE FROM cards WHERE id = ?', id);
      });
    },

    cardByToken: (token) => get('SELECT * FROM cards WHERE token = ?', token),
    cardByCode: (cafeId, code) =>
      get('SELECT * FROM cards WHERE cafe_id = ? AND code = ?', cafeId, code.toUpperCase()),

    addStamps(card, amount, now = Date.now()) {
      return transaction(() => {
        const { total } = cardById(card.id);
        run('UPDATE cards SET stamps = stamps + ?, total = total + ? WHERE id = ?', amount, amount, card.id);
        const eventId = addEvent(card, 'stamp', amount, now);
        // A bigger reward is earned each time the lifetime count passes a multiple of its number.
        for (const level of cafeById(card.cafe_id).bonus) {
          const earned = Math.floor((total + amount) / level.stamps) - Math.floor(total / level.stamps);
          for (let i = 0; i < earned; i += 1) {
            run('INSERT INTO bonus_rewards (card_id, reward, earned_event_id) VALUES (?, ?, ?)',
              card.id, level.reward, eventId);
          }
        }
        return { eventId, card: cardById(card.id) };
      });
    },

    readyBonus: (cardId) =>
      all('SELECT id, reward FROM bonus_rewards WHERE card_id = ? AND redeemed_event_id IS NULL ORDER BY id', cardId),

    // A bigger reward uses up no stamps. Returns null if it isn't this card's to claim.
    redeemBonus(card, bonusId, now = Date.now()) {
      return transaction(() => {
        const bonus = get(
          'SELECT id FROM bonus_rewards WHERE id = ? AND card_id = ? AND redeemed_event_id IS NULL',
          bonusId, card.id,
        );
        if (!bonus) return null;
        const eventId = addEvent(card, 'redeem', 0, now);
        run('UPDATE bonus_rewards SET redeemed_event_id = ? WHERE id = ?', eventId, bonus.id);
        return { eventId, card: cardById(card.id) };
      });
    },

    // Returns null when the card is not full yet. Extra stamps carry over.
    redeem(card, needed, now = Date.now()) {
      return transaction(() => {
        const { stamps } = cardById(card.id);
        if (stamps < needed) return null;
        const gift = nextGift(cafeById(card.cafe_id), stamps - needed);
        run('UPDATE cards SET stamps = stamps - ? + ? WHERE id = ?', needed, gift, card.id);
        const eventId = addEvent(card, 'redeem', needed, now);
        run('UPDATE events SET gift = ? WHERE id = ?', gift, eventId);
        return { eventId, gift, card: cardById(card.id) };
      });
    },

    lastStampAt: (cardId) =>
      get("SELECT MAX(created_at) AS at FROM events WHERE card_id = ? AND undone = 0 AND type = 'stamp'", cardId).at,

    // Only the latest action on a card can be undone, and only for a short while.
    undo(cafeId, eventId, now = Date.now()) {
      return transaction(() => {
        const event = get('SELECT * FROM events WHERE id = ? AND cafe_id = ? AND undone = 0', eventId, cafeId);
        if (!event || now - event.created_at > UNDO_WINDOW_MS) return null;
        if (get('SELECT 1 FROM events WHERE card_id = ? AND undone = 0 AND id > ?', event.card_id, event.id)) {
          return null;
        }
        const stamped = event.type === 'stamp';
        // These stamps have since become a saved reward, so there is nothing left to take back.
        if (stamped && (cardById(event.card_id).stamps < event.amount
          || get('SELECT 1 FROM bonus_rewards WHERE card_id = ? AND earned_event_id > ?', event.card_id, event.id))) {
          return null;
        }
        run('UPDATE cards SET stamps = stamps + ?, total = total - ? WHERE id = ?',
          stamped ? -event.amount : event.amount - event.gift, stamped ? event.amount : 0, event.card_id);
        if (stamped) run('DELETE FROM bonus_rewards WHERE earned_event_id = ?', event.id);
        else run('UPDATE bonus_rewards SET redeemed_event_id = NULL WHERE redeemed_event_id = ?', event.id);
        run('UPDATE events SET undone = 1 WHERE id = ?', event.id);
        return cardById(event.card_id);
      });
    },

    stats(cafeId, timeZone, now = Date.now()) {
      const format = new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' });
      const todayKey = format.format(now);
      const visitDays = new Map();
      const stats = {
        cards: get('SELECT COUNT(*) AS n FROM cards WHERE cafe_id = ?', cafeId).n,
        stamps: 0,
        today: 0,
        rewards: 0,
        returning: 0,
      };
      for (const event of all('SELECT * FROM events WHERE cafe_id = ? AND undone = 0', cafeId)) {
        if (event.type === 'redeem') {
          stats.rewards += 1;
          continue;
        }
        const day = format.format(event.created_at);
        stats.stamps += event.amount;
        if (day === todayKey) stats.today += event.amount;
        if (!visitDays.has(event.card_id)) visitDays.set(event.card_id, new Set());
        visitDays.get(event.card_id).add(day);
      }
      stats.returning = [...visitDays.values()].filter((days) => days.size > 1).length;
      return stats;
    },

    // ---- Customer details: an optional service, shared only if the customer chooses to ----

    saveDetails(cardId, { name, email }, now = Date.now()) {
      run('UPDATE cards SET customer_name = ?, customer_email = ?, consent_at = ? WHERE id = ?',
        name, email || null, now, cardId);
    },

    removeDetails(cardId) {
      run('UPDATE cards SET customer_name = NULL, customer_email = NULL, consent_at = NULL WHERE id = ?', cardId);
    },

    // The last few calendar months, newest first. "returning" means two or more days in that month.
    monthlyReport(cafeId, timeZone, count = 6, now = Date.now()) {
      const dayOf = dayKeys(timeZone);
      const thisMonth = `${dayOf(now).slice(0, 7)}-01`;
      const months = new Map(Array.from({ length: count }, (_, i) => {
        const month = addMonths(thisMonth, -i).slice(0, 7);
        return [month, { month, newCards: 0, stamps: 0, rewards: 0, visitDays: new Map() }];
      }));
      for (const card of all('SELECT created_at FROM cards WHERE cafe_id = ?', cafeId)) {
        const entry = months.get(dayOf(card.created_at).slice(0, 7));
        if (entry) entry.newCards += 1;
      }
      for (const event of all('SELECT * FROM events WHERE cafe_id = ? AND undone = 0', cafeId)) {
        const day = dayOf(event.created_at);
        const entry = months.get(day.slice(0, 7));
        if (!entry) continue;
        if (event.type === 'redeem') {
          entry.rewards += 1;
          continue;
        }
        entry.stamps += event.amount;
        if (!entry.visitDays.has(event.card_id)) entry.visitDays.set(event.card_id, new Set());
        entry.visitDays.get(event.card_id).add(day);
      }
      return [...months.values()].map(({ visitDays, ...entry }) => ({
        ...entry,
        visitors: visitDays.size,
        returning: [...visitDays.values()].filter((days) => days.size > 1).length,
      }));
    },

    // Stamps by day of the week (Monday first) over the last 90 days.
    weekdayTotals(cafeId, timeZone, now = Date.now()) {
      const dayOf = dayKeys(timeZone);
      const from = addDays(dayOf(now), -89);
      const totals = Array(7).fill(0);
      for (const event of all("SELECT * FROM events WHERE cafe_id = ? AND undone = 0 AND type = 'stamp'", cafeId)) {
        const day = dayOf(event.created_at);
        if (day >= from) totals[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7] += event.amount;
      }
      return totals;
    },

    // Everything, or one café, over the last seven days, today included.
    weekUsage(timeZone, { cafeId, now = Date.now() } = {}) {
      const dayOf = dayKeys(timeZone);
      const from = addDays(dayOf(now), -6);
      const recent = (row) => dayOf(row.created_at) >= from && (!cafeId || row.cafe_id === cafeId);
      const events = all('SELECT * FROM events WHERE undone = 0 AND created_at > ?', now - 9 * 24 * 60 * 60 * 1000)
        .filter(recent);
      const stamps = events.filter((event) => event.type === 'stamp');
      return {
        stamps: stamps.reduce((sum, event) => sum + event.amount, 0),
        rewards: events.length - stamps.length,
        newCards: all('SELECT cafe_id, created_at FROM cards WHERE created_at > ?', now - 9 * 24 * 60 * 60 * 1000)
          .filter(recent).length,
        activeCafes: new Set(stamps.map((event) => event.cafe_id)).size,
      };
    },

    // One year in the café's time zone: who used their card, who didn't, and who they are.
    yearReport(cafeId, timeZone, year) {
      const format = new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' });
      const activity = new Map();
      const years = new Set([year]);
      for (const event of all('SELECT * FROM events WHERE cafe_id = ? AND undone = 0', cafeId)) {
        const day = format.format(event.created_at);
        years.add(Number(day.slice(0, 4)));
        if (Number(day.slice(0, 4)) !== year) continue;
        if (!activity.has(event.card_id)) {
          activity.set(event.card_id, { days: new Set(), stamps: 0, rewards: 0, last: 0 });
        }
        const entry = activity.get(event.card_id);
        entry.days.add(day);
        entry.last = Math.max(entry.last, event.created_at);
        if (event.type === 'redeem') entry.rewards += 1;
        else entry.stamps += event.amount;
      }

      const cards = all('SELECT id, customer_name, customer_email, created_at FROM cards WHERE cafe_id = ?', cafeId)
        .filter((card) => Number(format.format(card.created_at).slice(0, 4)) <= year || activity.has(card.id));
      const people = cards.filter((card) => card.customer_name).map((card) => {
        const entry = activity.get(card.id);
        return {
          name: card.customer_name,
          email: card.customer_email,
          visits: entry?.days.size ?? 0,
          stamps: entry?.stamps ?? 0,
          rewards: entry?.rewards ?? 0,
          last: entry?.last ?? null,
        };
      }).sort((a, b) => b.visits - a.visits || b.stamps - a.stamps || a.name.localeCompare(b.name));
      const entries = [...activity.values()];

      return {
        year,
        years: [...years].sort((a, b) => b - a),
        used: activity.size,
        unused: cards.length - activity.size,
        rewards: entries.reduce((sum, entry) => sum + entry.rewards, 0),
        returning: entries.filter((entry) => entry.days.size > 1).length,
        anonymous: activity.size - people.filter((person) => person.visits).length,
        people,
      };
    },
  };
}
