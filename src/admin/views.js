// The admin area, used only by the founder, so it is in Brazilian Portuguese.
// Anything a café or customer reads (card preview, sign, flyer, messages) stays in English.
import {
  COLOUR_PRESETS, MAX_BONUS_LEVELS, MAX_BONUS_STAMPS, MAX_STAMPS, MIN_STAMPS, tagline, themeVars,
} from '../../public/shared.js';
import { html, raw } from '../html.js';
import {
  badge, brandLink, hiddenIf, icon, loyaltyCard, page, plural, stampGrid, weekdayBars,
} from '../layout.js';
import { LEAD_STATUSES, PRIORITIES } from '../sales.js';
import { PAYMENT_METHODS } from '../validate.js';

export const STATUS_LABELS = {
  to_visit: 'A visitar', visited: 'Visitado', interested: 'Interessado',
  trial: 'Em teste', customer: 'Cliente', not_now: 'Agora não',
};
const METHOD_LABELS = { transfer: 'Transferência', card: 'Cartão', cash: 'Dinheiro', other: 'Outro' };
const METHOD_ENGLISH = { transfer: 'bank transfer', card: 'card', cash: 'cash', other: 'other' };
const REWARD_IDEAS = ['a free coffee', 'a free pastry', 'a free drink'];
const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const asDate = (day) => new Date(`${day}T00:00:00Z`);
const dateFormat = (locale, options) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options });
const shortDay = dateFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const longDayEnglish = dateFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthName = (month) => `${MONTHS[Number(month.slice(5, 7)) - 1]}/${month.slice(2, 4)}`;
const monthEnglish = dateFormat('en-AU', { month: 'long' });

export const money = (cents) =>
  `A$ ${(cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const moneyEnglish = (cents) => `A$${(cents / 100).toFixed(2)}`;
const priceInput = (cents) => (cents === null || cents === undefined ? '' : (cents / 100).toFixed(2).replace(/\.00$/, ''));
export const receiptNumber = (id) => String(id).padStart(4, '0');

const day = (value) => (value ? shortDay.format(asDate(value)) : '');

// Australian mobile "04.. ..." becomes the international form WhatsApp needs.
const intlPhone = (phone) => phone.replace(/[^0-9+]/g, '').replace(/^\+/, '').replace(/^0/, '61');
// "Kim, dona" → Kim; "Dr Lee" → Dr Lee; a role with no name → "there".
const ROLE = /^(dono|dona|gerente|barista|atendente|owner|manager|staff)$/i;
const TITLE = /^(mr|mrs|ms|miss|dr)\.?$/i;
export function firstName(contact) {
  const [first = '', second = ''] = contact.split(/[\s,;:()/]+/).filter(Boolean);
  if (!first || ROLE.test(first)) return 'there';
  return TITLE.test(first) && second ? `${first} ${second}` : first;
}
const mapsLink = (lead) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lead.name} ${lead.address || lead.area} Noosa QLD`)}`;

export function createAdminViews(config) {
  const {
    brandName = 'Stamp Card', baseUrl = '', senderName = '', businessName = '', abn = '',
    paymentDetails = '', priceLine = '', privacyEmail = '', timeZone = 'Australia/Brisbane',
  } = config;
  // Notes are moments in time, so they show the date it was where the founder is.
  const noteDay = new Intl.DateTimeFormat('pt-BR', { timeZone, day: '2-digit', month: '2-digit' });
  const noteTime = new Intl.DateTimeFormat('pt-BR', { timeZone, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const copyName = (copy) => (copy.day ? day(copy.day) : `antes de restaurar, ${noteTime.format(new Date(copy.made))}`);
  const me = senderName || '[your name]';
  const site = baseUrl || '[site]';

  const TABS = [
    ['home', '/admin', 'Início'], ['sales', '/admin/sales', 'Vendas'], ['cafes', '/admin/cafes', 'Cafés'],
    ['posts', '/admin/posts', 'Posts'], ['system', '/admin/system', 'Sistema'],
  ];

  const adminPage = ({ title, tab, body, wide = false, scripts = ['/admin.js'] }) => page({
    kind: `tool admin${wide ? ' wide' : ''}`,
    lang: 'pt-BR',
    title: `${title} · ${brandName}`,
    scripts,
    body: html`<main>
<header class="top">
  ${brandLink(brandName, '/admin')}
  <form method="post" action="/admin/logout"><button class="link">Sair</button></form>
</header>
<nav class="tabs" aria-label="Áreas">${TABS.map(([key, href, label]) => html`
  <a href="${href}"${key === tab ? raw(' aria-current="page"') : ''}>${label}</a>`)}</nav>
${body}
</main>`,
  });

  const backTo = (href, label) => html`<a class="back" href="${href}">${icon('back')}${label}</a>`;
  const pill = (status) => html`<span class="pill pill-${status}">${STATUS_LABELS[status]}</span>`;
  const copyButton = (value, label = 'Copiar') => html`<button type="button" class="btn btn-line btn-small" data-copy="${value}">${label}</button>`;
  const copyRow = (url) => html`<div class="copy-row"><a href="${url}">${url}</a>${copyButton(url, 'Copiar link')}</div>`;

  // A ready message with buttons that open the founder's own SMS, WhatsApp or email.
  const draft = (title, text, lead, { subject = `${brandName} at ${lead?.name ?? ''}` } = {}) => {
    const encoded = encodeURIComponent(text);
    const allowed = lead && lead.can_message;
    return html`<li class="draft">
  <p class="draft-title">${title}</p>
  <p class="draft-text" lang="en-AU">${text}</p>
  <div class="row wrap-row">
    ${copyButton(text)}
    ${allowed && lead.phone ? html`<a class="btn btn-line btn-small" href="sms:${lead.phone.replace(/\s+/g, '')}?&body=${encoded}">SMS</a>
    <a class="btn btn-line btn-small" href="https://wa.me/${intlPhone(lead.phone)}?text=${encoded}" rel="noopener">WhatsApp</a>` : ''}
    ${allowed && lead.email ? html`<a class="btn btn-line btn-small" href="mailto:${lead.email}?subject=${encodeURIComponent(subject)}&body=${encoded}">E-mail</a>` : ''}
  </div>
</li>`;
  };

  const salesDrafts = (lead, lookUrl) => {
    const hi = `Hi ${lead.contact ? firstName(lead.contact) : 'there'}`;
    const out = 'Reply "no thanks" if you\'d rather not hear from me.';
    return [
      ['Depois da visita', `${hi}, it's ${me} from ${brandName}. Great to chat at ${lead.name}. Here's how your card could look: ${lookUrl}\n\n${out} Cheers, ${me}`],
      ['Voltar a falar', `${hi}, ${me} from ${brandName} here. Is there a quiet time this week when I could pop into ${lead.name} for 5 minutes? ${out}`],
      ['Começar o teste', `${hi}, the card for ${lead.name} is ready. I'll drop off the counter sign and show the team how to stamp. What time suits? ${out} Cheers, ${me}`],
      ['Fim do teste', `${hi}, your free trial of ${brandName} at ${lead.name} ends soon. Happy to go through the numbers together. Would you like to keep it going? ${out} Cheers, ${me}`],
    ];
  };

  const select = (name, options, current, labels) => html`<select name="${name}">${options.map((value) => html`
    <option value="${value}"${String(value) === String(current) ? raw(' selected') : ''}>${labels?.[value] ?? value}</option>`)}</select>`;

  const leadFields = (lead) => html`
  <label>Nome do café <input name="name" required maxlength="80" value="${lead.name}"></label>
  <div class="row">
    <label class="grow">Bairro <input name="area" maxlength="40" value="${lead.area}"></label>
    <label class="prio">Prioridade ${select('priority', PRIORITIES, lead.priority ?? 'B')}</label>
  </div>
  <label>Endereço <input name="address" maxlength="160" value="${lead.address}"></label>
  <label><span>Pessoa e função <span class="hint">ex.: Kim, dona</span></span><input name="contact" maxlength="80" value="${lead.contact}"></label>
  <div class="row">
    <label class="grow">Telefone <input name="phone" type="tel" maxlength="30" value="${lead.phone}"></label>
    <label class="grow">E-mail <input name="email" type="email" maxlength="120" value="${lead.email}"></label>
  </div>
  <label class="check"><input type="checkbox" name="can_message"${lead.can_message ? raw(' checked') : ''}>
    <span>Autorizou receber mensagens (a lei contra spam exige)</span></label>
  <label><span>Cartão que usam hoje <span class="hint">papel, app, nada</span></span><input name="current_program" maxlength="80" value="${lead.current_program}"></label>
  <div class="row">
    <label class="grow">Preço por mês (A$) <input name="price" inputmode="decimal" maxlength="10" value="${priceInput(lead.price_cents)}"></label>
    <label class="grow">Teste grátis até <input name="trial_ends" type="date" value="${lead.trial_ends}"></label>
  </div>
  <label>Situação ${select('status', LEAD_STATUSES, lead.status ?? 'to_visit', STATUS_LABELS)}</label>
  <label>Próximo passo <input name="next_step" maxlength="200" value="${lead.next_step}"></label>
  <label>Quando <input name="next_date" type="date" value="${lead.next_date}"></label>`;

  function cafeForm(cafe, newPin, leadId) {
    const values = cafe ?? {
      name: '', reward: REWARD_IDEAS[0], stamps_needed: 8, has_logo: false,
      bg_color: COLOUR_PRESETS[0].bg, accent_color: COLOUR_PRESETS[0].accent,
      bonus: [], customer_details: 0, owner_pin_hash: null, welcome_stamps: 0,
      gift_repeats: 0, card_note: '', review_url: '',
    };
    return html`<div class="builder">
<div class="preview" id="preview">
  <p class="hint">Prévia (o cliente vê em inglês)</p>
  <div lang="en-AU">${loyaltyCard(values, 3, { allSlots: true })}</div>
</div>
<form id="cafe-form" class="panel stack" data-action="${cafe?.slug ? `/admin/cafes/${cafe.slug}` : '/admin/cafes'}"${leadId ? raw(` data-lead="${Number(leadId)}"`) : ''}>
  <label>Nome do café <input name="name" required maxlength="50" autocomplete="off" value="${values.name}"></label>
  <fieldset>
    <legend>Prêmio <span class="hint">em inglês</span></legend>
    <input name="reward" aria-label="Prêmio" required maxlength="60" value="${values.reward}">
    <div class="chips">${REWARD_IDEAS.map((idea) => html`<button type="button" class="chip" data-reward="${idea}">${idea}</button>`)}</div>
  </fieldset>
  <fieldset>
    <legend>Carimbos para o prêmio</legend>
    <div class="stepper">
      <button type="button" class="btn btn-line" data-step="-1" aria-label="Um carimbo a menos">−</button>
      <input name="stampsNeeded" aria-label="Carimbos para o prêmio" type="number" inputmode="numeric" min="${MIN_STAMPS}" max="${MAX_STAMPS}" required value="${values.stamps_needed}">
      <button type="button" class="btn btn-line" data-step="1" aria-label="Um carimbo a mais">+</button>
    </div>
    <label>Carimbos de boas-vindas <span class="hint">o cartão novo já começa com eles</span>
      ${select('welcomeStamps', [0, 1, 2, 3], values.welcome_stamps ?? 0, { 0: 'Nenhum', 1: '1 carimbo', 2: '2 carimbos', 3: '3 carimbos' })}
    </label>
    <label class="check"><input type="checkbox" name="giftRepeats"${values.gift_repeats ? raw(' checked') : ''}>
      <span>Depois de cada prêmio, o cartão recomeça com esses carimbos.</span></label>
    ${cafe?.slug ? html`<p class="hint">Se aumentar os carimbos ou trocar o prêmio, quem já está com o cartão cheio continua com o prêmio antigo guardado. Avise os clientes antes de mudar.</p>` : ''}
  </fieldset>
  <fieldset>
    <legend>Prêmios maiores <span class="hint">opcional</span></legend>
    <p class="hint">Contam todos os carimbos que o cliente já teve, então se repetem. Ex.: a cada 50, um café da manhã (escreva em inglês).</p>
    ${Array.from({ length: MAX_BONUS_LEVELS }, (_, i) => html`<div class="row level-row">
      <label>A cada <input name="bonusStamps${i}" type="number" inputmode="numeric" min="${MIN_STAMPS + 1}" max="${MAX_BONUS_STAMPS}" value="${values.bonus[i]?.stamps}"></label>
      <label class="grow">Prêmio <input name="bonusReward${i}" maxlength="60" value="${values.bonus[i]?.reward}"></label>
    </div>`)}
  </fieldset>
  <fieldset>
    <legend>Cores</legend>
    <div class="swatches">${COLOUR_PRESETS.map((preset) => html`
      <button type="button" class="swatch" data-bg="${preset.bg}" data-accent="${preset.accent}"
        aria-pressed="${String(preset.bg === values.bg_color && preset.accent === values.accent_color)}"
        style="--card-bg:${preset.bg};--accent:${preset.accent}"><span></span>${preset.name}</button>`)}
    </div>
    <details class="custom-colours">
      <summary>Usar as cores do café</summary>
      <div class="row">
        <label class="grow">Cartão <input name="bgColor" type="color" value="${values.bg_color}"></label>
        <label class="grow">Carimbos <input name="accentColor" type="color" value="${values.accent_color}"></label>
      </div>
    </details>
  </fieldset>
  <fieldset>
    <legend>Logo <span class="hint">opcional</span></legend>
    <label class="upload">${icon('upload')}<span id="logo-name">${values.has_logo ? 'Trocar o logo' : 'Enviar PNG ou JPG'}</span>
      <input name="logo" type="file" accept="image/png,image/jpeg,image/webp"></label>
  </fieldset>
  <fieldset>
    <legend>Recado e avaliação <span class="hint">opcional</span></legend>
    <label>Recado no cartão <span class="hint">em inglês, até 90 letras. Ex.: Double stamps from 2 to 4 pm</span>
      <input name="cardNote" maxlength="90" autocomplete="off" value="${values.card_note}"></label>
    <label>Link de avaliação no Google <span class="hint">mostra o botão "Leave a Google review". Sem prêmio em troca: é regra do Google.</span>
      <input name="reviewUrl" type="url" maxlength="300" autocomplete="off" placeholder="https://g.page/r/..." value="${values.review_url}"></label>
  </fieldset>
  <label>PIN da equipe
    <input name="pin" inputmode="numeric" autocomplete="off" pattern="[0-9]{6,8}" value="${newPin}"
      placeholder="${cafe?.slug ? 'Em branco mantém o atual' : ''}"${cafe?.slug ? '' : raw(' required')}>
    <span class="hint">6 a 8 números. A equipe digita uma vez no celular da loja.</span>
  </label>
  <fieldset>
    <legend>Dados dos clientes <span class="hint">serviço opcional</span></legend>
    <label class="check"><input type="checkbox" name="customerDetails"${values.customer_details ? raw(' checked') : ''}>
      <span>Os clientes podem informar o nome, e o dono do café ganha uma lista privada.</span></label>
    ${privacyEmail ? '' : html`<p class="hint">Antes de ligar, preencha o e-mail de privacidade (aba Sistema).</p>`}
    <label id="owner-pin"${hiddenIf(!values.customer_details)}>PIN do dono
      <input name="ownerPin" inputmode="numeric" autocomplete="off" pattern="[0-9]{6,10}"
        placeholder="${values.owner_pin_hash ? 'Em branco mantém o atual' : ''}"${values.customer_details ? '' : raw(' disabled')}>
      <span class="hint">6 a 10 números, só para o dono, diferente do PIN da equipe.</span>
    </label>
  </fieldset>
  <p id="form-error" class="toast error" role="alert" hidden></p>
  <button type="submit" class="btn btn-primary btn-big block">${cafe?.slug ? 'Salvar mudanças' : 'Criar café'}</button>
</form>
</div>`;
  }

  const monthTable = (months) => html`<div class="table-scroll"><table class="data">
  <thead><tr><th scope="col">Mês</th><th scope="col">Novos</th><th scope="col">Carimbos</th>
    <th scope="col">Prêmios</th><th scope="col">Voltaram</th></tr></thead>
  <tbody>${months.map((row) => html`
    <tr><th scope="row">${monthName(row.month)}</th><td>${row.newCards}</td><td>${row.stamps}</td>
      <td>${row.rewards}</td><td>${row.returning}</td></tr>`)}
  </tbody>
</table></div>`;

  const missing = () => adminPage({
    title: 'Não encontrado',
    tab: 'home',
    body: html`<p class="panel">Não achei essa ficha. <a href="/admin">Voltar ao início</a></p>`,
  });

  return {
    // Shared by the other admin screens.
    kit: { adminPage, backTo, select, copyButton, missing, mapsLink },
    missing,

    login: (error) => page({
      kind: 'tool admin',
      lang: 'pt-BR',
      title: `Entrar · ${brandName}`,
      body: html`<main>
<header class="top">${brandLink(brandName, '/')}</header>
<form class="panel stack" method="post" action="/admin/login">
  <h1>Área do dono</h1>
  <label>Senha <input name="password" type="password" autocomplete="current-password" required></label>
  ${error && html`<p class="toast error" role="alert">${error}</p>`}
  <button class="btn btn-primary btn-big block">Entrar</button>
</form>
</main>`,
    }),

    dashboard: ({ today, followUps, requests, trialsEnding, overdue, stale, stopped, posts, numbers, counts, checks }) => adminPage({
      title: 'Início',
      tab: 'home',
      body: html`<h1>Início</h1>
${[followUps, requests, trialsEnding, overdue, stale, stopped, posts].some((list) => list.length) ? html`<section class="panel stack todo-today">
  <h2>Para fazer</h2>
  <ul class="plain">
    ${followUps.map((lead) => html`<li><a href="/admin/sales/${lead.id}"><b>${lead.name}</b>: ${lead.next_step || 'acompanhar'}</a>
      <span class="muted">${lead.next_date < today ? `atrasado desde ${day(lead.next_date)}` : 'hoje'}${lead.asked ? ' · pediu contato pelo site' : ''}</span></li>`)}
    ${requests.map((lead) => html`<li><a href="/admin/sales/${lead.id}"><b>${lead.name}</b>: pediu contato pelo site</a></li>`)}
    ${trialsEnding.map((lead) => html`<li><a href="/admin/sales/${lead.id}"><b>${lead.name}</b>: ${lead.trial_ends ? `teste acaba ${day(lead.trial_ends)}` : 'em teste, falta a data do fim'}</a></li>`)}
    ${overdue.map((lead) => html`<li><a href="/admin/sales/${lead.id}"><b>${lead.name}</b>: ${lead.paid_until ? 'pagamento vencido' : 'cliente sem pagamento registrado'}</a>
      ${lead.paid_until ? html`<span class="muted">pago até ${day(lead.paid_until)}</span>` : ''}</li>`)}
    ${stopped.map((cafe) => html`<li><a href="/admin/cafes/${cafe.slug}"><b>${cafe.name}</b>: parou? Apague o café e os cartões em até 30 dias</a>
      <span class="muted">promessa da página de privacidade</span></li>`)}
    ${stale.map((lead) => html`<li><a href="/admin/sales/${lead.id}"><b>${lead.name}</b>: 12 meses sem contato, apague a ficha</a>
      <span class="muted">promessa da página de privacidade</span></li>`)}
    ${posts.map(({ post, task }) => html`<li><a href="/admin/posts/${post.id}"><b>Post</b>: ${post.title}</a>
      <span class="muted">${task}</span></li>`)}
  </ul>
</section>` : html`<p class="panel">Nada atrasado para hoje.</p>`}
<dl class="stats">
  <div><dt>Clientes pagantes</dt><dd data-kpi="customers">${numbers.customers}</dd></div>
  <div><dt>Em teste</dt><dd data-kpi="trials">${numbers.trials}</dd></div>
  <div><dt>Receita por mês</dt><dd class="money" data-kpi="mrr">${money(numbers.mrr)}</dd></div>
  <div><dt>Recebido neste mês</dt><dd class="money" data-kpi="received">${money(numbers.received)}</dd></div>
  <div><dt>Carimbos em 7 dias</dt><dd data-kpi="stamps">${numbers.usage.stamps}</dd></div>
  <div><dt>Cartões novos em 7 dias</dt><dd data-kpi="newCards">${numbers.usage.newCards}</dd></div>
  <div><dt>Cafés que carimbaram</dt><dd data-kpi="activeCafes">${numbers.usage.activeCafes}</dd></div>
  <div><dt>Prêmios em 7 dias</dt><dd data-kpi="rewards">${numbers.usage.rewards}</dd></div>
</dl>
${counts.to_visit ? html`<a class="btn btn-ink block" href="/admin/visits">Modo visita: a rota de hoje</a>` : ''}
<h2>Funil de vendas</h2>
<nav class="chips" aria-label="Funil">${LEAD_STATUSES.map((status) => html`
  <a class="chip" href="/admin/sales?status=${status}">${STATUS_LABELS[status]} <b>${counts[status] ?? 0}</b></a>`)}</nav>
${checks.some((check) => !check.ok) ? html`<section class="panel stack">
  <h2>Falta configurar</h2>
  <ul class="checks">${checks.filter((check) => !check.ok).map((check) => html`<li class="todo-item">${check.label}</li>`)}</ul>
  <a class="btn btn-line btn-small" href="/admin/system">Ver como fazer</a>
</section>` : ''}`,
    }),

    salesList: ({ leads, filter, counts, total, today, imported }) => adminPage({
      title: 'Vendas',
      tab: 'sales',
      body: html`<div class="page-head">
  <h1>Vendas</h1>
  <a class="btn btn-primary btn-small" href="/admin/sales/new">Novo café</a>
</div>
<a class="btn btn-ink block" href="/admin/visits">Modo visita: a rota de hoje</a>
${imported !== undefined ? html`<p class="toast" role="status">${imported} ${imported === 1 ? 'café novo importado' : 'cafés novos importados'}.</p>` : ''}
<nav class="chips" aria-label="Filtro">
  <a class="chip" href="/admin/sales"${filter ? '' : raw(' aria-current="page"')}>Todos <b>${total}</b></a>
  ${LEAD_STATUSES.map((status) => html`<a class="chip" href="/admin/sales?status=${status}"${filter === status ? raw(' aria-current="page"') : ''}>${STATUS_LABELS[status]} <b>${counts[status] ?? 0}</b></a>`)}
</nav>
${leads.length === 0 ? html`<p class="panel">${total === 0 ? 'Nenhum café ainda. Importe a lista pesquisada ou adicione o primeiro.' : 'Nenhum café nesta situação.'}</p>` : ''}
<ul class="leads">${leads.map((lead) => html`
  <li><a class="lead-row" href="/admin/sales/${lead.id}">
    <span class="prio-badge prio-${lead.priority}">${lead.priority}</span>
    <span class="lead-main">
      <strong>${lead.name}</strong>
      <span class="muted">${lead.area}${lead.contact ? ` · ${lead.contact}` : ''}</span>
      ${lead.next_date || lead.next_step ? html`<span class="next${lead.next_date && lead.next_date <= today ? ' due' : ''}">${day(lead.next_date)} ${lead.next_step}</span>` : ''}
    </span>
    ${pill(lead.status)}
  </a></li>`)}
</ul>
<details class="panel stack import" id="import">
  <summary>Importar uma lista (planilha CSV)</summary>
  <p class="hint">Colunas aceitas: nome, area, endereco, telefone, contato, email, prioridade, proximo_passo, observacao. Cafés que já estão na lista não são repetidos.</p>
  <label class="upload">${icon('upload')}<span id="csv-name">Escolher o arquivo .csv</span><input type="file" id="csv-file" accept=".csv,text/csv"></label>
  <form method="post" action="/admin/sales/import" id="import-form" class="stack">
    <label>Ou cole o conteúdo aqui <textarea name="csv" rows="4" maxlength="200000"></textarea></label>
    <button class="btn btn-ink block">Importar</button>
  </form>
</details>
<a class="btn btn-line block" href="/admin/sales.csv">Exportar tudo (planilha)</a>`,
    }),

    leadNew: (lead = {}, error = '') => adminPage({
      title: 'Novo café',
      tab: 'sales',
      body: html`${backTo('/admin/sales', 'Vendas')}
<h1>Novo café</h1>
${error && html`<p class="toast error" role="alert">${error}</p>`}
<form class="panel stack" method="post" action="/admin/sales/new">
  ${leadFields(lead)}
  <button class="btn btn-primary btn-big block">Adicionar</button>
</form>`,
    }),

    leadPage: ({ lead, notes, payments, cafe, today, saved, error, lookUrl }) => adminPage({
      title: lead.name,
      tab: 'sales',
      body: html`${backTo('/admin/sales', 'Vendas')}
<div class="lead-head">
  <h1>${lead.name}</h1>
  <p class="muted">${[lead.area, lead.address].filter(Boolean).join(' · ')}</p>
  <p>${pill(lead.status)} <span class="muted">Prioridade ${lead.priority}${lead.current_program ? ` · hoje usa: ${lead.current_program}` : ''}</span></p>
</div>
${saved ? html`<p class="toast" role="status">Salvo.</p>` : ''}
${error ? html`<p class="toast error" role="alert">${error}</p>` : ''}
<div class="row wrap-row actions">
  <a class="btn btn-ink btn-small" href="/admin/sales/${lead.id}/preview">Mostrar o cartão deles</a>
  <a class="btn btn-line btn-small" href="${mapsLink(lead)}" rel="noopener">Mapa</a>
  ${lead.phone ? html`<a class="btn btn-line btn-small" href="tel:${lead.phone.replace(/\s+/g, '')}">Ligar</a>` : ''}
  ${cafe ? html`<a class="btn btn-line btn-small" href="/admin/cafes/${cafe.slug}">Abrir o cartão do café</a>`
    : html`<a class="btn btn-primary btn-small" href="/admin/new?lead=${lead.id}">Criar o cartão de verdade</a>`}
</div>
<form class="panel stack" method="post" action="/admin/sales/${lead.id}/note">
  <h2>Anotar</h2>
  <label><span>O que aconteceu <span class="hint">com as palavras deles</span></span><textarea name="note" rows="3" maxlength="2000"></textarea></label>
  <label>Situação ${select('status', LEAD_STATUSES, lead.status, STATUS_LABELS)}</label>
  <label>Próximo passo <input name="next_step" maxlength="200" value="${lead.next_step}"></label>
  <label>Quando <input name="next_date" type="date" value="${lead.next_date}"></label>
  <button class="btn btn-primary btn-big block">Salvar</button>
</form>
<section class="panel stack">
  <h2>Mensagens prontas</h2>
  ${lead.can_message ? html`<p class="hint">Os botões abrem o seu SMS, WhatsApp ou e-mail; nada é enviado sozinho.</p>`
    : html`<p class="toast error">Sem autorização para mensagens. Só copie depois que disserem "sim" (marque em "Editar dados").</p>`}
  <ul class="drafts">${salesDrafts(lead, lookUrl).map(([title, text]) => draft(title, text, lead))}</ul>
</section>
<section class="panel stack">
  <h2>Dinheiro</h2>
  <p>${lead.price_cents !== null ? html`Preço: <b>${money(lead.price_cents)}</b> por mês.` : 'Preço ainda não combinado.'}
  ${lead.paid_until ? html` Pago até <b>${day(lead.paid_until)}</b>.` : ''}
  ${lead.trial_ends ? html` Teste grátis até <b>${day(lead.trial_ends)}</b>.` : ''}</p>
  <details${lead.status === 'customer' || lead.status === 'trial' ? raw(' open') : ''}>
    <summary>Registrar um pagamento</summary>
    <form class="stack" method="post" action="/admin/sales/${lead.id}/payment">
      <div class="row">
        <label class="grow">Valor (A$) <input name="amount" inputmode="decimal" required value="${priceInput(lead.price_cents)}"></label>
        <label class="grow">Meses <input name="months" type="number" inputmode="numeric" min="1" max="12" value="1" required></label>
      </div>
      <label>Como ${select('method', PAYMENT_METHODS, 'transfer', METHOD_LABELS)}</label>
      <label>Data <input name="paid_on" type="date" value="${today}"></label>
      <button class="btn btn-ink block">Registrar pagamento</button>
    </form>
  </details>
  <a class="btn btn-line btn-small" href="/admin/sales/${lead.id}/invoice">Gerar cobrança (para enviar)</a>
  ${payments.length ? html`<ul class="plain payments">${payments.map((payment, i) => html`
    <li><span><b>${money(payment.amount_cents)}</b> · ${day(payment.period_start)} a ${day(payment.period_end)}</span>
      <span class="row">
        <a class="btn btn-line btn-small" href="/admin/sales/${lead.id}/receipt/${payment.id}">Recibo</a>
        ${i === 0 ? html`<form method="post" action="/admin/sales/${lead.id}/payment/${payment.id}/remove" data-confirm="Apagar este pagamento?">
          <button class="link">Apagar</button></form>` : ''}
      </span></li>`)}</ul>` : ''}
</section>
<section class="panel stack">
  <h2>Histórico</h2>
  ${notes.length === 0 ? html`<p class="muted">Nenhuma anotação ainda.</p>` : html`<ul class="plain notes">${notes.map((note) => html`
    <li><span class="muted">${noteDay.format(new Date(note.created_at))}</span> <span>${note.note}</span></li>`)}</ul>`}
</section>
<details class="panel">
  <summary>Editar dados</summary>
  <form class="stack" method="post" action="/admin/sales/${lead.id}">
    ${leadFields(lead)}
    <button class="btn btn-ink block">Salvar dados</button>
  </form>
</details>
<details class="panel">
  <summary>Apagar este café da lista</summary>
  ${payments.length ? html`<p class="hint">Este café já pagou: a ficha fica guardada por causa dos impostos. Marque como "Agora não".</p>`
    : html`<form class="stack" method="post" action="/admin/sales/${lead.id}/delete" data-confirm="Apagar este café e as anotações dele?">
    <p class="hint">Some a ficha e as anotações. O cartão do café, se existir, continua em "Cafés".</p>
    <button class="btn btn-danger block">Apagar da lista</button>
  </form>`}
</details>`,
    }),

    // Shown to the owner on the founder's phone, so everything here is in English.
    preview: ({ lead, colour, reward, stamps, lookUrl, lookQr }) => page({
      kind: 'customer',
      scripts: ['/admin.js'],
      title: `${lead.name} stamp card`,
      themeColor: colour.bg,
      body: html`<main>
${loyaltyCard({ name: lead.name, reward, stamps_needed: stamps, bg_color: colour.bg, accent_color: colour.accent, has_logo: false }, 3, { heading: 'h1' })}
<p class="fine">Here's how your card could look, with your colours and reward. Your logo can replace the letter in the circle.</p>
<nav class="chips centre" aria-label="Colours">${COLOUR_PRESETS.map((preset) => html`
  <a class="chip" href="?c=${preset.name}&r=${encodeURIComponent(reward)}&n=${stamps}"${preset.name === colour.name ? raw(' aria-current="page"') : ''}>${preset.name}</a>`)}</nav>
<nav class="chips centre" aria-label="Stamps">${[6, 8, 10].map((n) => html`
  <a class="chip" href="?c=${colour.name}&r=${encodeURIComponent(reward)}&n=${n}"${n === stamps ? raw(' aria-current="page"') : ''}>${n} stamps</a>`)}</nav>
<section class="panel stack centre">
  <p><b>Try it on your phone</b></p>
  <div class="qr-small">${raw(lookQr)}</div>
  <div lang="pt-BR">${copyButton(lookUrl, 'Copiar o link desta prévia')}</div>
</section>
<p class="fine"><a href="/admin/sales/${lead.id}" lang="pt-BR">‹ voltar para a ficha</a></p>
</main>`,
    }),

    receipt: ({ lead, payment }) => page({
      kind: 'poster tool',
      title: `Receipt ${receiptNumber(payment.id)}`,
      scripts: ['/admin.js'],
      body: html`<main>
${businessName && abn ? '' : html`<p class="toast error no-print" lang="pt-BR">Preencha o nome da empresa e o ABN (aba Sistema) antes de entregar.</p>`}
<section class="paper">
  <header><p class="paper-brand">${brandName}</p><p>${businessName}${abn ? html`<br>ABN ${abn}` : ''}</p></header>
  <h1>Receipt ${receiptNumber(payment.id)}</h1>
  <dl>
    <div><dt>Date paid</dt><dd>${longDayEnglish.format(asDate(payment.paid_on))}</dd></div>
    <div><dt>Received from</dt><dd>${lead.name}${lead.address ? html`<br>${lead.address}` : ''}</dd></div>
    <div><dt>For</dt><dd>Digital stamp card service, ${longDayEnglish.format(asDate(payment.period_start))} to ${longDayEnglish.format(asDate(payment.period_end))}</dd></div>
    <div><dt>Paid by</dt><dd>${METHOD_ENGLISH[payment.method]}</dd></div>
    <div class="total"><dt>Amount</dt><dd>${moneyEnglish(payment.amount_cents)}</dd></div>
  </dl>
  <p class="paper-small">No GST has been charged. Thank you.</p>
</section>
<button class="btn btn-primary btn-big block no-print" type="button" data-print>Imprimir ou salvar em PDF</button>
<a class="back no-print" href="/admin/sales/${lead.id}">${icon('back')}Voltar</a>
</main>`,
    }),

    invoice: ({ lead, today, due, periodStart, periodEnd }) => page({
      kind: 'poster tool',
      title: `Invoice: ${lead.name}`,
      scripts: ['/admin.js'],
      body: html`<main>
${businessName && abn && paymentDetails ? '' : html`<p class="toast error no-print" lang="pt-BR">Preencha empresa, ABN e dados de pagamento (aba Sistema) antes de enviar.</p>`}
${lead.price_cents === null ? html`<p class="toast error no-print" lang="pt-BR">Combine o preço deste café antes (em "Editar dados").</p>` : ''}
<section class="paper">
  <header><p class="paper-brand">${brandName}</p><p>${businessName}${abn ? html`<br>ABN ${abn}` : ''}</p></header>
  <h1>Invoice</h1>
  <dl>
    <div><dt>Date</dt><dd>${longDayEnglish.format(asDate(today))}</dd></div>
    <div><dt>Due</dt><dd>${longDayEnglish.format(asDate(due))}</dd></div>
    <div><dt>To</dt><dd>${lead.name}${lead.address ? html`<br>${lead.address}` : ''}</dd></div>
    <div><dt>For</dt><dd>Digital stamp card service, ${longDayEnglish.format(asDate(periodStart))} to ${longDayEnglish.format(asDate(periodEnd))}</dd></div>
    <div class="total"><dt>Amount due</dt><dd>${lead.price_cents === null ? '—' : moneyEnglish(lead.price_cents)}</dd></div>
  </dl>
  ${paymentDetails ? html`<p class="paper-pay"><b>How to pay</b><br>${paymentDetails}<br>Please use your café name as the reference.</p>` : ''}
  <p class="paper-small">No GST is charged. No lock-in: you can cancel any time.</p>
</section>
<button class="btn btn-primary btn-big block no-print" type="button" data-print>Imprimir ou salvar em PDF</button>
<a class="back no-print" href="/admin/sales/${lead.id}">${icon('back')}Voltar</a>
</main>`,
    }),

    cafes: (cafes) => adminPage({
      title: 'Cafés',
      tab: 'cafes',
      body: html`<div class="page-head">
  <h1>Cafés com cartão</h1>
  <a class="btn btn-primary btn-small" href="/admin/new">Adicionar café</a>
</div>
${cafes.length === 0 ? html`<p class="panel">Nenhum ainda. Crie o primeiro e imprima a placa do balcão.</p>` : ''}
<ul class="cafes">${cafes.map(({ cafe, stats }) => html`
  <li><a class="cafe-row" href="/admin/cafes/${cafe.slug}">
    <span class="thumb" style="${themeVars(cafe.bg_color, cafe.accent_color, cafe.stamps_needed)}">${badge(cafe)}</span>
    <span><strong>${cafe.name}</strong><span class="muted">${stats.cards} cartões · ${stats.stamps} carimbos · ${stats.rewards} prêmios</span></span>
    ${icon('chevron')}
  </a></li>`)}
</ul>`,
    }),

    cafeNew: (newPin, prefill, leadId) => adminPage({
      title: 'Adicionar café',
      tab: 'cafes',
      wide: true,
      body: html`${backTo(leadId ? `/admin/sales/${leadId}` : '/admin/cafes', leadId ? 'Voltar à ficha' : 'Cafés')}
<h1>Adicionar café</h1>
<p class="hint">Confira o nome antes de criar: o endereço da placa vem dele e não muda.</p>
${cafeForm(prefill, newPin, leadId)}`,
    }),

    cafe: ({ cafe, stats, customerUrl, staffUrl, ownerUrl, qrSvg, months, weekdays, week, lead, notice }) => {
      const lastFull = months[1];
      const useLast = lastFull && (lastFull.stamps || lastFull.newCards);
      const summary = useLast ? lastFull : months[0];
      const monthEn = monthEnglish.format(asDate(`${summary.month}-01`));
      const hello = `Hi ${lead?.contact ? firstName(lead.contact) : 'there'}`;
      const summaryText = `${hello}, here's how your stamp cards went at ${cafe.name} in ${monthEn}${useLast ? '' : ' so far'}: ${plural(summary.stamps, 'stamp')}, ${plural(summary.newCards, 'new card')}, ${plural(summary.rewards, 'reward')} given, and ${plural(summary.returning, 'card')} used on more than one day. Anything you'd like to change? Cheers, ${me}`;
      const weekText = `${hello}, the last 7 days at ${cafe.name}: ${plural(week.stamps, 'stamp')}, ${plural(week.newCards, 'new card')} and ${plural(week.rewards, 'reward')} given. Anything getting in the way at the counter? Cheers, ${me}`;
      return adminPage({
        title: cafe.name,
        tab: 'cafes',
        wide: true,
        body: html`${backTo('/admin/cafes', 'Cafés')}
<h1>${cafe.name}</h1>
<p id="pin-note" class="toast" data-slug="${cafe.slug}" hidden></p>
${notice ? html`<p class="toast" role="status">${notice}</p>` : ''}
${lead ? html`<p><a href="/admin/sales/${lead.id}">Ficha de vendas deste café</a></p>` : ''}
<dl class="stats">
  <div><dt>Carimbos hoje</dt><dd data-stat="today">${stats.today}</dd></div>
  <div><dt>Cartões</dt><dd data-stat="cards">${stats.cards}</dd></div>
  <div><dt>Prêmios dados</dt><dd data-stat="rewards">${stats.rewards}</dd></div>
  <div><dt>Voltaram outro dia</dt><dd data-stat="returning">${stats.returning}</dd></div>
</dl>
<ol class="todo">
  <li class="panel stack">
    <h2><b class="step-num">1</b>Placa no balcão</h2>
    <p>Os clientes escaneiam para ganhar o cartão. Também podem escanear da sua tela.</p>
    <div class="qr-small">${raw(qrSvg)}</div>
    <a class="btn btn-primary" href="/admin/cafes/${cafe.slug}/poster">Abrir a placa</a>
    ${copyRow(customerUrl)}
  </li>
  <li class="panel stack">
    <h2><b class="step-num">2</b>Celular da loja</h2>
    <p>Abra este link nele, entre com o PIN da equipe e salve na tela inicial.</p>
    ${copyRow(staffUrl)}
  </li>
  ${cafe.customer_details ? html`<li class="panel stack">
    <h2><b class="step-num">3</b>Página do dono</h2>
    <p>Quem usou o cartão em cada ano e quem informou o nome. Abre com o PIN do dono.</p>
    ${copyRow(ownerUrl)}
  </li>` : ''}
</ol>
<section class="panel stack">
  <h2>Mês a mês</h2>
  ${monthTable(months)}
  <h2>Dias mais movimentados <span class="hint">carimbos nos últimos 90 dias</span></h2>
  ${weekdayBars(weekdays, WEEKDAYS)}
</section>
<section class="panel stack">
  <h2>Resumo para o dono</h2>
  <ul class="drafts">
    ${draft('Mensagem da semana (em inglês)', weekText, lead ?? null, { subject: `${cafe.name}: your ${brandName} week` })}
    ${draft('Mensagem do mês (em inglês)', summaryText, lead ?? null, { subject: `${cafe.name}: your ${brandName} month` })}
  </ul>
</section>
<details class="edit">
  <summary>Editar o cartão</summary>
  ${cafeForm(cafe, '')}
</details>
<details class="panel">
  <summary>Apagar um cartão de cliente</summary>
  <form class="stack" method="post" action="/admin/cafes/${cafe.slug}/cards/delete" data-confirm="Apagar este cartão de cliente para sempre?">
    <label>Código do cartão (6 letras e números) <input name="code" class="code-input" required maxlength="6" minlength="6" autocomplete="off"></label>
    <button class="btn btn-danger block">Apagar cartão</button>
  </form>
</details>
<details class="panel">
  <summary>Apagar este café</summary>
  <form class="stack" method="post" action="/admin/cafes/${cafe.slug}/delete">
    <p>Apaga o café, todos os cartões e o histórico. A placa impressa para de funcionar. Não dá para desfazer.
    Baixe uma cópia antes (aba Sistema).</p>
    <label>Para confirmar, escreva o nome do café <input name="confirm" required autocomplete="off"></label>
    <button class="btn btn-danger block">Apagar o café</button>
  </form>
</details>`,
      });
    },

    poster: (cafe, qrSvg, { localOnly }) => page({
      kind: 'poster tool',
      title: `Counter sign: ${cafe.name}`,
      scripts: ['/admin.js'],
      body: html`<main>
${localOnly ? html`<p class="toast error no-print" role="alert" lang="pt-BR">Não imprima ainda: este QR aponta para o seu
próprio computador e não funciona no celular do cliente. Falta o endereço público (BASE_URL).</p>` : ''}
<section class="sheet" style="${themeVars(cafe.bg_color, cafe.accent_color, cafe.stamps_needed)}">
  ${badge(cafe)}
  <h1>${cafe.name}</h1>
  <p class="sheet-lead">Scan for your stamp card</p>
  <div class="qr-box">${raw(qrSvg)}</div>
  ${cafe.bonus.length ? '' : stampGrid(cafe.stamps_needed, 0)}
  <p class="sheet-offer">${tagline(cafe.stamps_needed, cafe.reward)}</p>
  ${cafe.bonus.map((level) => html`<p class="sheet-extra">Every ${level.stamps} stamps: ${level.reward}</p>`)}
  ${cafe.welcome_stamps ? html`<p class="sheet-extra">Start with ${plural(cafe.welcome_stamps, 'stamp')} on us.</p>` : ''}
  <p class="sheet-small">Point your phone camera at the code. No app needed.</p>
</section>
<button class="btn btn-primary btn-big block no-print" type="button" data-print>Imprimir</button>
<a class="back no-print" href="/admin/cafes/${cafe.slug}">${icon('back')}Voltar para ${cafe.name}</a>
</main>`,
    }),

    material: ({ cafes, siteUrl }) => adminPage({
      title: 'Material',
      tab: 'posts',
      body: html`${backTo('/admin/posts', 'Posts')}
<h1>Material impresso</h1>
<section class="panel stack">
  <h2>Folheto para deixar no café</h2>
  <p>Uma página A5 em inglês, com um QR para o dono testar o cartão no próprio celular.</p>
  <a class="btn btn-primary" href="/admin/material/flyer">Abrir o folheto</a>
</section>
<section class="panel stack">
  <h2>Endereços para compartilhar</h2>
  <p class="hint">Site</p>${copyRow(siteUrl)}
  <p class="hint">Formulário "quero para o meu café"</p>${copyRow(`${siteUrl}/join`)}
</section>
<section class="panel stack">
  <h2>Placas de balcão</h2>
  ${cafes.length === 0 ? html`<p class="muted">Nenhum café criado ainda.</p>` : html`<ul class="plain">${cafes.map((cafe) => html`
    <li><a href="/admin/cafes/${cafe.slug}/poster">${cafe.name}</a></li>`)}</ul>`}
</section>`,
    }),

    flyer: ({ qrSvg, siteUrl, contactLine, localOnly }) => page({
      kind: 'poster tool',
      title: `${brandName} flyer`,
      scripts: ['/admin.js'],
      body: html`<main>
${localOnly ? html`<p class="toast error no-print" role="alert" lang="pt-BR">Não imprima ainda: falta o endereço público (BASE_URL).</p>` : ''}
<section class="flyer">
  <p class="paper-brand">${brandName}</p>
  <h1>Turn coffees into regulars.</h1>
  <p class="flyer-lead">A digital stamp card for your café. No app. No paper cards.</p>
  <ol>
    <li><b>Customers scan the sign</b> on your counter and get their card.</li>
    <li><b>Your team scans their phone</b> and taps to stamp.</li>
    <li><b>You see</b> stamps, rewards and how many come back.</li>
  </ol>
  <p>Your logo, your colours, your reward. We set it up at your counter and show your team.</p>
  ${priceLine ? html`<p class="flyer-price">${priceLine}</p>` : ''}
  <div class="flyer-try">
    <div class="qr-box">${raw(qrSvg)}</div>
    <p><b>Try the card on your phone</b><br>${siteUrl.replace(/^https?:\/\//, '')}</p>
  </div>
  <p class="paper-small">${contactLine} · Noosa, Queensland</p>
</section>
<button class="btn btn-primary btn-big block no-print" type="button" data-print>Imprimir ou salvar em PDF</button>
<a class="back no-print" href="/admin/material">${icon('back')}Voltar</a>
</main>`,
    }),

    system: ({ checks, backups, copies, siteUrl, restored, failed, visitorIp }) => adminPage({
      title: 'Sistema',
      tab: 'system',
      body: html`<h1>Sistema</h1>
${restored ? html`<p class="toast" role="status">Cópia restaurada.</p>` : ''}
${failed ? html`<p class="toast error" role="alert">Nada mudou. Escolha a cópia e escreva RESTAURAR.</p>` : ''}
<section class="panel stack">
  <h2>Cópia de segurança</h2>
  <p>Baixe uma cópia e guarde fora da hospedagem. Ela tem os dados dos clientes: guarde em lugar seguro.</p>
  <a class="btn btn-primary" href="/admin/system/backup">Baixar cópia agora</a>
  <p class="hint">Cópias automáticas no servidor: ${backups.length === 0 ? 'nenhuma ainda' : `${backups.length}, a mais nova de ${day(backups[0])}`}.</p>
  ${copies.length ? html`<details>
    <summary>Cópias no servidor: baixar ou voltar a uma delas</summary>
    <ul class="plain">${copies.map((copy) => html`
      <li><a href="/admin/system/backups/${copy.id}">Baixar: ${copyName(copy)}</a></li>`)}</ul>
    <form class="stack" method="post" action="/admin/system/restore-copy" data-confirm="Voltar o sistema para essa cópia? Antes, guardo uma cópia de como está agora.">
      <label>Voltar para ${select('copy', copies.map((copy) => copy.id), backups[0] ?? copies[0].id,
        Object.fromEntries(copies.map((copy) => [copy.id, copyName(copy)])))}</label>
      <label>Para confirmar, escreva RESTAURAR <input name="confirm" autocomplete="off" required></label>
      <button class="btn btn-danger block">Voltar para essa cópia</button>
    </form>
  </details>` : ''}
  <details>
    <summary>Restaurar de um arquivo</summary>
    <form id="restore-form" class="stack">
      <p class="hint">Troca tudo o que está no sistema pelo conteúdo do arquivo. Antes, o sistema guarda uma cópia de como está agora.</p>
      <label>Arquivo da cópia (.db) <input type="file" id="restore-file" accept=".db" required></label>
      <label>Para confirmar, escreva RESTAURAR <input id="restore-word" autocomplete="off" required></label>
      <p id="restore-error" class="toast error" role="alert" hidden></p>
      <button class="btn btn-danger block">Restaurar</button>
    </form>
  </details>
</section>
<section class="panel stack">
  <h2>Configuração</h2>
  <ul class="checks">${checks.map((check) => html`<li class="${check.ok ? 'done-item' : 'todo-item'}">${check.label}
    ${check.ok ? '' : html`<span class="hint">${check.how}</span>`}</li>`)}</ul>
  <p class="hint">Os valores são ajustados na hospedagem (Environment), e o sistema reinicia sozinho.</p>
  <p class="hint">O sistema vê o seu acesso vindo de <b>${visitorIp}</b>. Depois de publicar, compare com "what is my IP" no Google: se for diferente, me avise.</p>
</section>
<section class="panel stack">
  <h2>Páginas do site</h2>
  <p><a href="/">Página inicial</a> · <a href="/privacy">Privacidade</a> · <a href="/join">Formulário para cafés</a></p>
  <p class="hint">${siteUrl}</p>
</section>`,
    }),
  };
}
