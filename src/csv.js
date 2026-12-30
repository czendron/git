// Just enough CSV for moving the café list in and out of a spreadsheet.

export function parseCsv(input) {
  const text = input.replace(/^\uFEFF/, '');
  const firstLine = text.slice(0, text.indexOf('\n') + 1 || text.length);
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  if (cell !== '' || row.length) rows.push([...row, cell]);

  const [header = [], ...body] = rows.filter((cells) => cells.some((value) => value.trim()));
  const names = header.map((name) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase());
  return body.map((cells) => Object.fromEntries(names.map((name, i) => [name, (cells[i] ?? '').trim()])));
}

// A cell starting with = + - or @ would run as a formula in a spreadsheet, so it gets a quote mark.
const safe = (value) => {
  const text = String(value ?? '');
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",;\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};

export function toCsv(columns, rows) {
  const lines = [columns.map(([, title]) => safe(title)).join(',')];
  for (const row of rows) lines.push(columns.map(([key]) => safe(row[key])).join(','));
  // The mark at the start makes Excel read accents correctly.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

// Accepts the Portuguese headers of the research spreadsheet, or English ones.
const ALIASES = {
  name: ['nome', 'name', 'cafe'],
  area: ['area', 'bairro', 'suburb'],
  address: ['endereco', 'address'],
  contact: ['contato', 'contact'],
  phone: ['telefone', 'phone'],
  email: ['email', 'e-mail'],
  priority: ['prioridade', 'priority'],
  current_program: ['fidelidade_atual', 'current_program'],
  next_step: ['proximo_passo', 'next_step'],
  next_date: ['proxima_data', 'next_date'],
  can_message: ['pode_mandar_mensagem', 'can_message'],
  notes: ['observacao', 'o_que_disse', 'notas', 'notes', 'horario_listado_a_conferir', 'fonte'],
};
const NOTE_LABELS = { horario_listado_a_conferir: 'Horário listado (conferir): ', fonte: 'Fonte: ' };
const UNKNOWN = /^(não confirmado|nao confirmado|unknown)?$/i;

export function leadRows(input) {
  return parseCsv(input).map((row) => {
    const pick = (field) => ALIASES[field].map((key) => row[key]).find((value) => value && !UNKNOWN.test(value)) ?? '';
    const lead = {};
    for (const field of Object.keys(ALIASES)) if (field !== 'notes') lead[field] = pick(field);
    lead.priority = ['A', 'B', 'C'].includes(lead.priority.toUpperCase()) ? lead.priority.toUpperCase() : 'B';
    lead.can_message = /^(sim|yes|1|true)$/i.test(lead.can_message) ? 1 : 0;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lead.next_date)) delete lead.next_date;
    // A café marked "don't visit" stays out of the queue.
    if (/^n[ãa]o visitar/i.test(lead.next_step)) lead.status = 'not_now';
    lead.notes = ALIASES.notes.filter((key) => row[key] && !UNKNOWN.test(row[key]))
      .map((key) => `${NOTE_LABELS[key] ?? ''}${row[key]}`);
    return lead;
  }).filter((lead) => lead.name);
}
