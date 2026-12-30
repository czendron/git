// The sales side of the business: cafés being approached, their notes and payments.
// Only the admin sees any of it.

import { addDays, addMonths } from './dates.js';

export const LEAD_STATUSES = ['to_visit', 'visited', 'interested', 'trial', 'customer', 'not_now'];
export const PRIORITIES = ['A', 'B', 'C'];
// How a note from the public form starts, so the home screen can pick it up.
export const SITE_REQUEST = 'Pediu contato pelo site.';
export const SITE_NEXT_STEP = 'Responder o pedido feito pelo site';

export const SALES_SCHEMA = `
  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    area TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    contact TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'to_visit',
    priority TEXT NOT NULL DEFAULT 'B',
    source TEXT NOT NULL DEFAULT 'manual',
    current_program TEXT NOT NULL DEFAULT '',
    next_step TEXT NOT NULL DEFAULT '',
    next_date TEXT NOT NULL DEFAULT '',
    can_message INTEGER NOT NULL DEFAULT 0,
    price_cents INTEGER,
    trial_ends TEXT NOT NULL DEFAULT '',
    paid_until TEXT NOT NULL DEFAULT '',
    cafe_id INTEGER REFERENCES cafes(id) ON DELETE SET NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS lead_notes (
    id INTEGER PRIMARY KEY,
    lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    note TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS notes_by_lead ON lead_notes (lead_id);
  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY,
    lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    amount_cents INTEGER NOT NULL,
    method TEXT NOT NULL,
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    paid_on TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS payments_by_lead ON payments (lead_id);
`;

const FIELDS = ['name', 'area', 'address', 'contact', 'phone', 'email', 'status', 'priority', 'source',
  'current_program', 'next_step', 'next_date', 'can_message', 'price_cents', 'trial_ends'];

const DEFAULTS = {
  area: '', address: '', contact: '', phone: '', email: '', status: 'to_visit', priority: 'B', source: 'manual',
  current_program: '', next_step: '', next_date: '', can_message: 0, price_cents: null, trial_ends: '',
};

// The first day not already covered by a payment or by the free trial.
export function nextPeriodStart(lead, from) {
  const covered = [lead.paid_until, lead.trial_ends].filter((day) => day && day >= from).sort().at(-1);
  return covered ? addDays(covered, 1) : from;
}

export function salesStore({ get, all, run, transaction }) {
  const lead = (id) => get('SELECT * FROM leads WHERE id = ?', id);

  function createLead(data, now = Date.now()) {
    const values = { ...DEFAULTS, ...data };
    const { lastInsertRowid } = run(
      `INSERT INTO leads (${FIELDS.join(', ')}, created_at, updated_at)
       VALUES (${FIELDS.map(() => '?').join(', ')}, ?, ?)`,
      ...FIELDS.map((field) => values[field]), now, now,
    );
    return lead(Number(lastInsertRowid));
  }

  // Only the fields given are changed.
  function updateLead(id, data, now = Date.now()) {
    const changed = FIELDS.filter((field) => data[field] !== undefined);
    if (changed.length) {
      run(`UPDATE leads SET ${changed.map((field) => `${field} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
        ...changed.map((field) => data[field]), now, id);
    }
    return lead(id);
  }

  function addNote(leadId, note, now = Date.now()) {
    run('INSERT INTO lead_notes (lead_id, note, created_at) VALUES (?, ?, ?)', leadId, note, now);
    run('UPDATE leads SET updated_at = ? WHERE id = ?', now, leadId);
  }

  return {
    lead,
    createLead,
    updateLead,
    addNote,

    // Follow-ups first (soonest date), then by priority and name.
    listLeads: () => all(`SELECT * FROM leads ORDER BY
      CASE WHEN next_date = '' THEN 1 ELSE 0 END, next_date, priority, name COLLATE NOCASE`),

    leadByCafe: (cafeId) => get('SELECT * FROM leads WHERE cafe_id = ?', cafeId),
    leadByName: (name) => get('SELECT * FROM leads WHERE lower(name) = lower(?)', name),
    linkCafe: (leadId, cafeId) => run('UPDATE leads SET cafe_id = ? WHERE id = ?', cafeId, leadId),
    notes: (leadId) => all('SELECT * FROM lead_notes WHERE lead_id = ? ORDER BY created_at DESC, id DESC', leadId),
    notesSince: (time) => all('SELECT * FROM lead_notes WHERE created_at >= ? ORDER BY created_at, id', time),
    deleteLead: (id) => run('DELETE FROM leads WHERE id = ?', id),

    // Adds the rows that aren't there yet (same name and area) and returns how many were new.
    importLeads(rows, now = Date.now()) {
      return transaction(() => {
        let added = 0;
        for (const { notes = [], ...row } of rows) {
          const exists = get('SELECT 1 FROM leads WHERE lower(name) = lower(?) AND lower(area) = lower(?)',
            row.name, row.area ?? '');
          if (exists) continue;
          const created = createLead({ ...row, source: 'import' }, now);
          for (const note of notes) addNote(created.id, note, now);
          added += 1;
        }
        return added;
      });
    },

    // Each payment covers the months after the free trial and whatever is already paid.
    addPayment(leadId, { amountCents, months, method, paidOn }) {
      return transaction(() => {
        const after = nextPeriodStart(lead(leadId), paidOn);
        const end = addDays(addMonths(after, months), -1);
        const { lastInsertRowid } = run(
          `INSERT INTO payments (lead_id, amount_cents, method, period_start, period_end, paid_on, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          leadId, amountCents, method, after, end, paidOn, Date.now(),
        );
        run(`UPDATE leads SET paid_until = ?, status = 'customer', updated_at = ? WHERE id = ?`,
          end, Date.now(), leadId);
        return Number(lastInsertRowid);
      });
    },

    // Removes a payment typed by mistake. Months follow one another, so only the newest can go.
    removePayment(leadId, paymentId) {
      return transaction(() => {
        const newest = get('SELECT id FROM payments WHERE lead_id = ? ORDER BY period_start DESC, id DESC LIMIT 1', leadId);
        if (newest?.id !== paymentId) return false;
        run('DELETE FROM payments WHERE id = ?', paymentId);
        const last = get('SELECT MAX(period_end) AS end FROM payments WHERE lead_id = ?', leadId);
        run('UPDATE leads SET paid_until = ?, updated_at = ? WHERE id = ?', last.end ?? '', Date.now(), leadId);
        return true;
      });
    },

    payments: (leadId) => all('SELECT * FROM payments WHERE lead_id = ? ORDER BY period_start DESC, id DESC', leadId),
    payment: (id) => get('SELECT * FROM payments WHERE id = ?', id),
    moneyReceived: (from, to) => get(
      'SELECT COALESCE(SUM(amount_cents), 0) AS total FROM payments WHERE paid_on BETWEEN ? AND ?', from, to,
    ).total,
  };
}
