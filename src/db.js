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
`;

const CAFE_COLUMNS = `id, slug, name, reward, stamps_needed, bg_color, accent_color,
  pin_hash, updated_at, logo IS NOT NULL AS has_logo`;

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

  const cafeBySlug = (slug) => get(`SELECT ${CAFE_COLUMNS} FROM cafes WHERE slug = ?`, slug);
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
    cafeById: (id) => get(`SELECT ${CAFE_COLUMNS} FROM cafes WHERE id = ?`, id),
    listCafes: () => all(`SELECT ${CAFE_COLUMNS} FROM cafes ORDER BY name COLLATE NOCASE`),
    logo: (slug) => get('SELECT logo FROM cafes WHERE slug = ?', slug)?.logo,

    createCafe(cafe, now = Date.now()) {
      const base = slugify(cafe.name);
      let slug = base;
      for (let n = 2; cafeBySlug(slug); n += 1) slug = `${base}-${n}`;
      run(
        `INSERT INTO cafes (slug, name, reward, stamps_needed, bg_color, accent_color, logo, pin_hash, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        slug, cafe.name, cafe.reward, cafe.stampsNeeded, cafe.bgColor, cafe.accentColor,
        cafe.logo ?? null, cafe.pinHash, now,
      );
      return cafeBySlug(slug);
    },

    // The slug never changes: it is printed on the counter sign.
    updateCafe(id, cafe, now = Date.now()) {
      run(
        `UPDATE cafes SET name = ?, reward = ?, stamps_needed = ?, bg_color = ?, accent_color = ?,
         logo = COALESCE(?, logo), pin_hash = COALESCE(?, pin_hash), updated_at = ? WHERE id = ?`,
        cafe.name, cafe.reward, cafe.stampsNeeded, cafe.bgColor, cafe.accentColor,
        cafe.logo ?? null, cafe.pinHash ?? null, now, id,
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
        run('UPDATE cards SET stamps = stamps + ? WHERE id = ?', amount, card.id);
        const eventId = addEvent(card, 'stamp', amount, now);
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
        const delta = event.type === 'stamp' ? -event.amount : event.amount;
        run('UPDATE cards SET stamps = stamps + ? WHERE id = ?', delta, event.card_id);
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
  };
}
