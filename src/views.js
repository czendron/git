import { statusText, tagline, themeVars } from '../public/shared.js';
import { html, raw } from './html.js';

function page({ title, body, scripts = [], wide = false }) {
  return String(html`<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${title}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles.css">
${scripts.map((src) => (src.endsWith('jsQR.js')
    ? html`<script src="${src}" defer></script>`
    : html`<script src="${src}" type="module"></script>`))}
</head>
<body>
<main class="${wide ? 'wide' : ''}">${body}</main>
</body>
</html>`);
}

function loyaltyCard(cafe, stamps, { forStaff = false } = {}) {
  const logo = cafe.has_logo ? `/logo/${cafe.slug}?v=${cafe.updated_at}` : '';
  return html`<section class="loyalty-card" style="${themeVars(cafe.bg_color, cafe.accent_color, cafe.stamps_needed)}">
  <header>
    ${logo ? html`<img class="logo" alt="" src="${logo}">` : html`<img class="logo" alt="" hidden>`}
    <div>
      <h2 class="card-name">${cafe.name || 'Your café'}</h2>
      <p class="card-tagline">${tagline(cafe.stamps_needed, cafe.reward)}</p>
    </div>
  </header>
  <ol class="stamps">${Array.from({ length: cafe.stamps_needed }, (_, i) => html`<li class="${i < stamps ? 'on' : ''}"></li>`)}</ol>
  <p class="card-status" role="status">${statusText(cafe.stamps_needed, cafe.reward, stamps, { forStaff })}</p>
</section>`;
}

export const home = () => page({
  title: 'Digital stamp cards for local cafés',
  body: html`
<h1 class="hero">Stamp cards that live on your phone</h1>
<p>Digital loyalty cards for local cafés. No app to download, no paper card to lose.</p>
<ol class="panel steps">
  <li>Your customer scans the sign on the counter.</li>
  <li>Their stamp card opens on their phone, in your colours.</li>
  <li>Your team scans it to add a stamp.</li>
</ol>`,
});

export const message = (title, text) => page({
  title,
  body: html`<section class="panel"><h1>${title}</h1><p>${text}</p></section>`,
});

export const cafeLanding = (cafe) => page({
  title: `${cafe.name} stamp card`,
  body: html`
${loyaltyCard(cafe, 0)}
<form method="post" action="/c/${cafe.slug}/cards">
  <button class="btn block">Get my stamp card</button>
</form>
<p class="muted center">No app and no sign-up. We don't ask for your name, email or phone.
A cookie remembers your card on this phone.</p>`,
});

export const cardPage = (cafe, card, qrSvg) => page({
  title: `${cafe.name} stamp card`,
  scripts: ['/card.js'],
  body: html`
<div id="live-card" data-token="${card.token}" data-stamps="${card.stamps}">${loyaltyCard(cafe, card.stamps)}</div>
<section class="panel qr">
  ${raw(qrSvg)}
  <p class="code">${card.code}</p>
  <p class="muted">Show this to staff to collect stamps</p>
</section>
<p class="muted center">To come back, scan the sign on the counter again with this phone.</p>`,
});

export const staffLogin = (cafe, error) => page({
  title: `${cafe.name}: staff login`,
  body: html`
<form class="panel stack" method="post" action="/s/${cafe.slug}/login">
  <h1>${cafe.name}</h1>
  <label>Staff PIN
    <input name="pin" type="password" inputmode="numeric" autocomplete="off" required>
  </label>
  ${error && html`<p class="error" role="alert">${error}</p>`}
  <button class="btn block">Log in</button>
</form>`,
});

const statList = (stats) => html`<ul class="stats">
  <li><b data-stat="today">${stats.today}</b>stamps today</li>
  <li><b data-stat="cards">${stats.cards}</b>cards</li>
  <li><b data-stat="rewards">${stats.rewards}</b>rewards given</li>
  <li><b data-stat="returning">${stats.returning}</b>came back another day</li>
</ul>`;

export const staffPage = (cafe, stats) => page({
  title: `${cafe.name}: stamping`,
  scripts: ['/vendor/jsQR.js', '/staff.js'],
  body: html`
<div id="staff" data-slug="${cafe.slug}" data-needed="${cafe.stamps_needed}">
  <header class="bar">
    <h1>${cafe.name}</h1>
    <form method="post" action="/s/${cafe.slug}/logout"><button class="link">Log out</button></form>
  </header>
  ${statList(stats)}
  <p id="message" class="notice" role="status" hidden></p>
  <section id="scan" class="panel stack">
    <video id="video" playsinline muted hidden></video>
    <button class="btn block" id="start" type="button">Scan a card</button>
    <form id="manual" class="stack">
      <label for="code">Or type the card code</label>
      <div class="row">
        <input id="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false">
        <button class="btn secondary">Find</button>
      </div>
    </form>
  </section>
  <section id="result" class="stack" hidden>
    <p class="muted">Card <b id="card-code"></b></p>
    ${loyaltyCard(cafe, 0, { forStaff: true })}
    <div class="row">
      <button class="btn grow" type="button" data-add="1">+1 stamp</button>
      <button class="btn" type="button" data-add="2">+2</button>
      <button class="btn" type="button" data-add="3">+3</button>
    </div>
    <button class="btn block reward" id="redeem" type="button" hidden>Redeem reward</button>
    <button class="btn secondary block" id="undo" type="button" hidden>Undo last action</button>
    <button class="btn secondary block" id="next" type="button">Next customer</button>
  </section>
</div>`,
});

export const adminLogin = (error) => page({
  title: 'Admin login',
  body: html`
<form class="panel stack" method="post" action="/admin/login">
  <h1>Admin</h1>
  <label>Password <input name="password" type="password" autocomplete="current-password" required></label>
  ${error && html`<p class="error" role="alert">${error}</p>`}
  <button class="btn block">Log in</button>
</form>`,
});

export const adminList = (cafes) => page({
  title: 'Your cafés',
  wide: true,
  body: html`
<header class="bar">
  <h1>Your cafés</h1>
  <form method="post" action="/admin/logout"><button class="link">Log out</button></form>
</header>
<p><a class="btn" href="/admin/new">Add a café</a></p>
${cafes.length === 0 && html`<p class="muted">No cafés yet.</p>`}
${cafes.map(({ cafe, stats }) => html`
<a class="panel cafe-row" href="/admin/cafes/${cafe.slug}">
  <strong>${cafe.name}</strong>
  <span class="muted">${stats.cards} cards · ${stats.stamps} stamps · ${stats.rewards} rewards</span>
</a>`)}`,
});

function cafeForm(cafe, newPin) {
  const values = cafe ?? {
    name: '', reward: 'a free coffee', stamps_needed: 8, bg_color: '#2f4a3c', accent_color: '#f2c14e',
  };
  return html`<div class="columns">
<form id="cafe-form" class="panel stack" data-action="${cafe ? `/admin/cafes/${cafe.slug}` : '/admin/cafes'}">
  <label>Café name <input name="name" required maxlength="50" value="${values.name}"></label>
  <label>Reward <input name="reward" required maxlength="60" value="${values.reward}"></label>
  <label>Stamps needed <input name="stampsNeeded" type="number" min="3" max="12" required value="${values.stamps_needed}"></label>
  <div class="row">
    <label class="grow">Card colour <input name="bgColor" type="color" value="${values.bg_color}"></label>
    <label class="grow">Stamp colour <input name="accentColor" type="color" value="${values.accent_color}"></label>
  </div>
  <label>Logo (PNG or JPG) <input name="logo" type="file" accept="image/png,image/jpeg,image/webp"></label>
  <label>Staff PIN (4 to 8 digits)
    <input name="pin" inputmode="numeric" autocomplete="off" pattern="[0-9]{4,8}"
      value="${newPin}" placeholder="${cafe ? 'Leave blank to keep the current one' : ''}" ${raw(cafe ? '' : 'required')}>
  </label>
  <p id="form-error" class="error" role="alert" hidden></p>
  <button class="btn block">${cafe ? 'Save changes' : 'Create café'}</button>
</form>
<div id="preview">
  <p class="muted">Preview</p>
  ${loyaltyCard(values, 3)}
</div>
</div>`;
}

export const adminNew = (newPin) => page({
  title: 'Add a café',
  wide: true,
  scripts: ['/admin.js'],
  body: html`
<p><a href="/admin">← All cafés</a></p>
<h1>Add a café</h1>
${cafeForm(null, newPin)}`,
});

export const adminCafe = ({ cafe, stats, customerUrl, staffUrl, qrSvg }) => page({
  title: cafe.name,
  wide: true,
  scripts: ['/admin.js'],
  body: html`
<p><a href="/admin">← All cafés</a></p>
<h1>${cafe.name}</h1>
<p id="pin-note" class="notice" data-slug="${cafe.slug}" hidden></p>
${statList(stats)}
<div class="columns">
  <section class="panel stack">
    <h2>For customers</h2>
    <div class="qr">${raw(qrSvg)}</div>
    <a href="${customerUrl}">${customerUrl}</a>
    <a class="btn block" href="/admin/cafes/${cafe.slug}/poster">Counter sign to print</a>
  </section>
  <section class="panel stack">
    <h2>For staff</h2>
    <p>Open this on the shop's phone or tablet and log in with the staff PIN.</p>
    <a href="${staffUrl}">${staffUrl}</a>
  </section>
</div>
<h2>Edit card</h2>
${cafeForm(cafe, '')}`,
});

export const poster = (cafe, qrSvg, { localOnly }) => page({
  title: `Counter sign: ${cafe.name}`,
  scripts: ['/admin.js'],
  body: html`
${localOnly && html`<p class="notice error no-print" role="alert">Don't print yet: this QR code points to your own computer
and won't work on a customer's phone. Set BASE_URL first.</p>`}
<section class="poster loyalty-card" style="${themeVars(cafe.bg_color, cafe.accent_color, cafe.stamps_needed)}">
  ${cafe.has_logo && html`<img class="logo" alt="" src="/logo/${cafe.slug}?v=${cafe.updated_at}">`}
  <h1>${cafe.name}</h1>
  <p class="poster-lead">Scan for your stamp card</p>
  <div class="poster-qr">${raw(qrSvg)}</div>
  <p class="poster-offer">${tagline(cafe.stamps_needed, cafe.reward)}</p>
  <p>No app needed. Just your phone camera.</p>
</section>
<button class="btn block no-print" type="button" data-print>Print</button>
<p class="center no-print"><a href="/admin/cafes/${cafe.slug}">← Back</a></p>`,
});
