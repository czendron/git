// Walking door to door: the cafés left to visit, in street order, and what happened at each.
import express from 'express';
import { addDays, dayKeys } from '../dates.js';
import { html, raw } from '../html.js';

// Every visit leaves a note that starts like this, which is how today's visits are counted.
const PREFIX = 'Visita: ';
const RESULTS = {
  interested: { label: 'Gostou', kind: 'btn-primary', status: 'interested', next: 'Combinar o teste', days: 1 },
  maybe: { label: 'Depois', kind: 'btn-ink', status: 'visited', next: 'Voltar a falar', days: 7 },
  closed: { label: 'Sem contato', kind: 'btn-line', status: null, next: 'Voltar: não consegui falar', days: 1 },
  no: { label: 'Não quer', kind: 'btn-line', status: 'not_now', next: '', days: null },
};
// Google Maps on a phone takes a destination and up to three stops on the way.
const STOPS = 4;

const SHORTER = { street: 'st', road: 'rd', drive: 'dr', avenue: 'ave' };

// Street and number, so that neighbours come one after the other.
export function walkingKey(address) {
  for (const part of address.replace(/\(.*?\)/g, '').split(',')) {
    const found = part.trim().match(/^(?:shop\s+)?(?:[\w-]+\/)?(\d+)[a-z]?(?:\s*-\s*\d+[a-z]?)?\s+(\D.*)$/i);
    if (found) {
      const street = found[2].trim().toLowerCase().replace(/\b(street|road|drive|avenue)\b/g, (word) => SHORTER[word]);
      return [street, Number(found[1])];
    }
  }
  return [address.toLowerCase(), 0];
}

const walkingOrder = (a, b) => {
  const [streetA, numberA] = walkingKey(a.address);
  const [streetB, numberB] = walkingKey(b.address);
  return streetA.localeCompare(streetB) || numberA - numberB || a.name.localeCompare(b.name);
};

// Without the research remarks in brackets, which would confuse the map.
const place = (lead) => `${lead.name}, ${lead.address.replace(/\s*\(.*?\)/g, '') || `${lead.area}, Noosa QLD`}`;

export function routeLink(leads) {
  const stops = leads.map(place);
  const destination = stops.pop();
  const query = new URLSearchParams({ api: '1', travelmode: 'walking', destination });
  if (stops.length) query.set('waypoints', stops.join('|'));
  return `https://www.google.com/maps/dir/?${query}`;
}

export function visitRoutes(app, { config, db, kit, today }) {
  const { adminPage, backTo, mapsLink } = kit;
  const form = express.urlencoded({ extended: false, limit: '10kb' });
  const dayOf = dayKeys(config.timeZone);

  // The last visit note of each café visited today.
  const visitedToday = () => {
    const now = today();
    const visits = new Map();
    for (const note of db.notesSince(Date.now() - 2 * 24 * 60 * 60 * 1000)) {
      if (note.note.startsWith(PREFIX) && dayOf(note.created_at) === now) visits.set(note.lead_id, note.note);
    }
    return visits;
  };

  const address = (query) => {
    const params = new URLSearchParams();
    for (const key of ['area', 'priority']) if (query[key]) params.set(key, String(query[key]));
    return `/admin/visits${params.size ? `?${params}` : ''}`;
  };

  const card = (lead, filters) => {
    const hours = db.notes(lead.id).find((note) => note.note.startsWith('Horário listado'))?.note;
    return html`<li class="visit panel stack" id="lead-${lead.id}">
  <div class="visit-head">
    <span class="prio-badge prio-${lead.priority}">${lead.priority}</span>
    <span><strong>${lead.name}</strong>
    <span class="muted">${lead.address || lead.area}</span>
    ${lead.contact ? html`<span class="muted">${lead.contact}</span>` : ''}
    ${lead.current_program ? html`<span class="muted">Hoje usa: ${lead.current_program}</span>` : ''}
    ${lead.status !== 'to_visit' && lead.next_step ? html`<span class="next due">${lead.next_step}</span>` : ''}
    ${hours ? html`<span class="hint">${hours}</span>` : ''}</span>
  </div>
  <div class="row wrap-row">
    <a class="btn btn-line btn-small" href="/admin/sales/${lead.id}/preview">Mostrar o cartão</a>
    <a class="btn btn-line btn-small" href="${mapsLink(lead)}" rel="noopener">Mapa</a>
    <a class="btn btn-line btn-small" href="/admin/sales/${lead.id}">Ficha</a>
  </div>
  <details>
    <summary>Anotar a visita</summary>
    <form class="stack" method="post" action="/admin/visits/${lead.id}">
      <label><span>O que disseram <span class="hint">com as palavras deles</span></span><textarea name="note" rows="2" maxlength="1000"></textarea></label>
      <div class="row">
        <label class="grow">Quem atendeu <input name="contact" maxlength="80" value="${lead.contact}"></label>
        <label class="grow">Telefone <input name="phone" type="tel" maxlength="30" value="${lead.phone}"></label>
      </div>
      <label class="check"><input type="checkbox" name="can_message"${lead.can_message ? raw(' checked') : ''}>
        <span>Disse que posso mandar mensagem</span></label>
      <input type="hidden" name="area" value="${filters.area}">
      <input type="hidden" name="priority" value="${filters.priority}">
      <div class="grid-2">${Object.entries(RESULTS).map(([value, result]) => html`
        <button class="btn ${result.kind}" name="result" value="${value}">${result.label}</button>`)}</div>
    </form>
  </details>
</li>`;
  };

  app.get('/admin/visits', (req, res) => {
    const now = today();
    const leads = db.listLeads();
    const visits = visitedToday();
    const due = leads.filter((lead) => !visits.has(lead.id) && (lead.status === 'to_visit'
      || (['visited', 'interested'].includes(lead.status) && lead.next_date && lead.next_date <= now)));
    const areas = [...new Set(due.map((lead) => lead.area))]
      .map((area) => ({ area, count: due.filter((lead) => lead.area === area).length }))
      .sort((a, b) => b.count - a.count || a.area.localeCompare(b.area));
    const filters = {
      area: areas.some(({ area }) => area === req.query.area) ? req.query.area : '',
      priority: req.query.priority === 'A' ? 'A' : '',
    };
    const shown = due.filter((lead) => (!filters.area || lead.area === filters.area)
      && (!filters.priority || lead.priority === filters.priority));
    const groups = areas.map(({ area }) => ({ area, leads: shown.filter((lead) => lead.area === area).sort(walkingOrder) }))
      .filter((group) => group.leads.length);
    const done = leads.filter((lead) => visits.has(lead.id));
    const talked = done.filter((lead) => !visits.get(lead.id).startsWith(`${PREFIX}${RESULTS.closed.label.toLowerCase()}`));
    const interested = done.filter((lead) => visits.get(lead.id).startsWith(`${PREFIX}${RESULTS.interested.label.toLowerCase()}`));
    const saved = /^\d+$/.test(req.query.saved) && done.find((lead) => lead.id === Number(req.query.saved));
    const chip = (label, query, active) => html`<a class="chip" href="${address(query)}"${active ? raw(' aria-current="page"') : ''}>${label}</a>`;

    res.send(adminPage({
      title: 'Modo visita',
      tab: 'sales',
      body: html`${backTo('/admin/sales', 'Vendas')}
<h1>Modo visita</h1>
${saved ? html`<p class="toast" role="status">Anotado: ${saved.name}.</p>` : ''}
<dl class="stats">
  <div><dt>Conversas hoje</dt><dd data-kpi="talked">${talked.length}</dd></div>
  <div><dt>Gostaram</dt><dd data-kpi="interested">${interested.length}</dd></div>
</dl>
<nav class="chips scroll" aria-label="Regiões">
  ${chip('Todas', { priority: filters.priority }, !filters.area)}
  ${areas.map(({ area, count }) => chip(`${area || 'Sem região'} ${count}`, { area, priority: filters.priority }, filters.area === area))}
  ${chip('Só prioridade A', { area: filters.area, priority: filters.priority ? '' : 'A' }, Boolean(filters.priority))}
</nav>
${groups.length === 0 ? html`<p class="panel">Nada para visitar neste filtro. Importe a lista em Vendas ou troque a região.</p>` : ''}
${groups.map(({ area, leads: list }) => html`
<h2>${area || 'Sem região'}</h2>
<div class="row wrap-row">${Array.from({ length: Math.ceil(list.length / STOPS) }, (_, i) => {
    const stops = list.slice(i * STOPS, (i + 1) * STOPS);
    return html`<a class="btn btn-line btn-small" href="${routeLink(stops)}" rel="noopener">Rota a pé ${i + 1} (${stops.length} ${stops.length === 1 ? 'parada' : 'paradas'})</a>`;
  })}</div>
<ul class="visit-list">${list.map((lead) => card(lead, filters))}</ul>`)}
${done.length ? html`<h2>Feitas hoje</h2>
<ul class="plain panel">${done.map((lead) => html`<li><a href="/admin/sales/${lead.id}">${lead.name}</a>
  <span class="muted">${visits.get(lead.id).slice(PREFIX.length)}</span></li>`)}</ul>` : ''}`,
    }));
  });

  app.post('/admin/visits/:lead', form, (req, res) => {
    const lead = req.lead;
    const result = RESULTS[req.body?.result];
    if (!result) return res.redirect(303, address(req.body ?? {}));
    const now = today();
    const change = {
      next_step: result.next,
      next_date: result.days === null ? '' : addDays(now, result.days),
    };
    // Not getting to talk doesn't change where the café stands.
    if (result.status) change.status = result.status;
    const contact = String(req.body.contact ?? '').trim().slice(0, 80);
    const phone = String(req.body.phone ?? '').trim().slice(0, 30);
    if (contact) change.contact = contact;
    if (phone) change.phone = phone;
    if (req.body.can_message) change.can_message = 1;
    db.updateLead(lead.id, change);
    const words = String(req.body.note ?? '').trim().slice(0, 1000);
    db.addNote(lead.id, `${PREFIX}${result.label.toLowerCase()}.${words ? ` ${words}` : ''}`);
    const next = new URL(address(req.body), 'http://local');
    next.searchParams.set('saved', String(lead.id));
    return res.redirect(303, `${next.pathname}${next.search}`);
  });
}
