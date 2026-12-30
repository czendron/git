import { randomBytes, randomInt } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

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
`;

// Columns added after the first version. Older database files get them on start-up.
const ADDED_COLUMNS = {
  cafes: {
    bonus_levels: "TEXT NOT NULL DEFAULT '[]'",
    customer_details: 'INTEGER NOT NULL DEFAULT 0',
    owner_pin_hash: 'TEXT',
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
  pin_hash, updated_at, logo IS NOT NULL AS has_logo, bonus_levels, customer_details, owner_pin_hash`;

const toCafe = (row) => row && { ...row, bonus: JSON.parse(row.bonus_levels) };

// No 0/O or 1/I/L, so staff can read a code out loud without mistakes.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const UNDO_WINDOW_MS = 10 * 60 * 1000;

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

  return {
    close: () => db.close(),
    cafeBySlug,
    cafeById,
    listCafes: () => all(`SELECT ${CAFE_COLUMNS} FROM cafes ORDER BY name COLLATE NOCASE`).map(toCafe),
    logo: (slug) => get('SELECT logo FROM cafes WHERE slug = ?', slug)?.logo,

    createCafe(cafe, now = Date.now()) {
      const base = slugify(cafe.name);
      let slug = base;
      for (let n = 2; cafeBySlug(slug); n += 1) slug = `${base}-${n}`;
      run(
        `INSERT INTO cafes (slug, name, reward, stamps_needed, bg_color, accent_color, logo, pin_hash, updated_at,
           bonus_levels, customer_details, owner_pin_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        slug, cafe.name, cafe.reward, cafe.stampsNeeded, cafe.bgColor, cafe.accentColor,
        cafe.logo ?? null, cafe.pinHash, now,
        JSON.stringify(cafe.bonus ?? []), cafe.customerDetails ? 1 : 0, cafe.ownerPinHash ?? null,
      );
      return cafeBySlug(slug);
    },

    // The slug never changes: it is printed on the counter sign.
    updateCafe(id, cafe, now = Date.now()) {
      run(
        `UPDATE cafes SET name = ?, reward = ?, stamps_needed = ?, bg_color = ?, accent_color = ?,
         logo = COALESCE(?, logo), pin_hash = COALESCE(?, pin_hash), updated_at = ?,
         bonus_levels = ?, customer_details = ?, owner_pin_hash = COALESCE(?, owner_pin_hash) WHERE id = ?`,
        cafe.name, cafe.reward, cafe.stampsNeeded, cafe.bgColor, cafe.accentColor,
        cafe.logo ?? null, cafe.pinHash ?? null, now,
        JSON.stringify(cafe.bonus ?? []), cafe.customerDetails ? 1 : 0, cafe.ownerPinHash ?? null, id,
      );
    },

    createCard(cafeId, now = Date.now()) {
      let code;
      do {
        code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      } while (get('SELECT 1 FROM cards WHERE cafe_id = ? AND code = ?', cafeId, code));
      const token = randomBytes(16).toString('base64url');
      run('INSERT INTO cards (cafe_id, token, code, created_at) VALUES (?, ?, ?, ?)', cafeId, token, code, now);
      return get('SELECT * FROM cards WHERE token = ?', token);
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
        if (cardById(card.id).stamps < needed) return null;
        run('UPDATE cards SET stamps = stamps - ? WHERE id = ?', needed, card.id);
        const eventId = addEvent(card, 'redeem', needed, now);
        return { eventId, card: cardById(card.id) };
      });
    },

    // Only the latest action on a card can be undone, and only for a short while.
    undo(cafeId, eventId, now = Date.now()) {
      return transaction(() => {
        const event = get('SELECT * FROM events WHERE id = ? AND cafe_id = ? AND undone = 0', eventId, cafeId);
        if (!event || now - event.created_at > UNDO_WINDOW_MS) return null;
        if (get('SELECT 1 FROM events WHERE card_id = ? AND undone = 0 AND id > ?', event.card_id, event.id)) {
          return null;
        }
        const stamped = event.type === 'stamp';
        run('UPDATE cards SET stamps = stamps + ?, total = total - ? WHERE id = ?',
          stamped ? -event.amount : event.amount, stamped ? event.amount : 0, event.card_id);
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
