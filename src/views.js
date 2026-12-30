import {
  COLOUR_PRESETS, MAX_BONUS_LEVELS, MAX_BONUS_STAMPS, MAX_STAMPS, MIN_STAMPS,
  readyText, statusText, tagline, themeVars,
} from '../public/shared.js';
import { html, raw } from './html.js';
import * as icons from './icons.js';

const TILTS = [-9, 7, -4, 11, -6, 3, -11, 8, -2, 9, -7, 5];
const REWARD_IDEAS = ['a free coffee', 'a free pastry', 'a free drink'];

const DEMO_CAFE = {
  name: 'Your Café', reward: 'a free coffee', stamps_needed: 8,
  bg_color: '#1c3d31', accent_color: '#ff5a1f', has_logo: false,
};

// Drawn cup, shown at once. Phones that can draw 3D swap it for the real thing.
const CUP_SHAPE = 'M29 24h58l-6.5 85a8 8 0 0 1-8 7H43.500a8 8 0 0 1-8-7z';
const CUP_DRAWING = raw(`<svg class="cup-flat" viewBox="0 0 120 130" aria-hidden="true" focusable="false">
  <ellipse class="saucer" cx="58" cy="119" rx="46" ry="8"/>
  <path class="handle" d="M85 47c24-3 25 37-3 41"/>
  <clipPath id="cup-inside"><path d="${CUP_SHAPE}"/></clipPath>
  <g clip-path="url(#cup-inside)"><g class="pour">
    <rect class="coffee" x="20" y="34" width="80" height="90"/><rect class="foam" x="20" y="27" width="80" height="11"/>
  </g></g>
  <path class="glass" d="${CUP_SHAPE}"/>
</svg>`);

const cupStage = (needed, stamps, module) => html`<div class="cup${stamps >= needed ? ' full' : ''}"
    style="--level:${Math.min(stamps / needed, 1)}"${module ? html` data-module="${module}"` : ''}>
  ${module ? html`<canvas class="cup-3d" aria-hidden="true"></canvas>` : ''}${CUP_DRAWING}
</div>`;

const icon = (name) => raw(icons[name]);
const hiddenIf = (condition) => (condition ? raw(' hidden') : '');

function stampGrid(needed, stamps, { allSlots = false } = {}) {
  // The admin preview renders every slot, so it only has to show or hide them.
  const slots = Array.from({ length: allSlots ? MAX_STAMPS : needed }, (_, i) => html`
    <li class="slot${i < stamps ? ' on' : ''}" style="--tilt:${TILTS[i % TILTS.length]}deg"${hiddenIf(i >= needed)}><span class="n">${i + 1}</span>${raw(icons.stamp(i))}</li>`);
  return html`<ol class="stamps" aria-label="${Math.min(stamps, needed)} of ${needed} stamps">
    ${slots}
    <li class="slot reward${stamps >= needed ? ' ready' : ''}">${icon('gift')}</li>
  </ol>`;
}

function badge(cafe, { placeholder = false } = {}) {
  if (placeholder) return html`<span class="badge placeholder">Your logo</span>`;
  const src = cafe.has_logo ? `/logo/${cafe.slug}?v=${cafe.updated_at}` : '';
  const initial = Array.from(cafe.name.trim() || 'C')[0].toUpperCase();
  return html`<span class="badge${src ? '' : ' monogram'}">
    ${src ? html`<img class="logo" alt="" src="${src}">` : html`<img class="logo" alt="" hidden>`}
    <span class="initial" aria-hidden="true"${hiddenIf(src)}>${initial}</span>
  </span>`;
}

// Bigger rewards, with progress that counts every stamp the card has ever had.
const levelRows = (levels, total) => html`<ul class="levels"${hiddenIf(!levels.length)}>${levels.map((level) => html`
  <li data-every="${level.stamps}" style="--done:${(total % level.stamps) / level.stamps}">
    <span class="prize">${level.reward}</span><span class="count">${total % level.stamps} of ${level.stamps}</span><span class="bar"></span>
  </li>`)}</ul>`;

// "cup" adds the coffee cup: 'drawn', or the address of the 3D module.
function loyaltyCard(cafe, stamps, {
  heading = 'h2', forStaff = false, allSlots = false, placeholderLogo = false, total = stamps, ready = [], cup = null,
  levels = true,
} = {}) {
  const tag = raw(heading);
  const grid = stampGrid(cafe.stamps_needed, stamps, { allSlots });
  const status = html`<p class="card-status" role="status">${statusText(cafe.stamps_needed, cafe.reward, stamps, { forStaff })}</p>`;
  return html`<section class="card${cup ? ' with-cup' : ''}" style="${themeVars(cafe.bg_color, cafe.accent_color, cafe.stamps_needed)}"
    data-needed="${cafe.stamps_needed}" data-reward="${cafe.reward}" data-stamps="${stamps}">
  <header class="card-head">
    ${badge(cafe, { placeholder: placeholderLogo })}
    <div>
      <${tag} class="card-name">${cafe.name || 'Your café'}</${tag}>
      <p class="card-tagline">${tagline(cafe.stamps_needed, cafe.reward)}</p>
    </div>
  </header>
  ${cup ? [cupStage(cafe.stamps_needed, stamps, cup === 'drawn' ? null : cup), status, grid] : [grid, status]}
  <ul class="prizes-ready"${hiddenIf(!ready.length)}>${ready.map((reward) => html`<li>${readyText(reward, { forStaff })}</li>`)}</ul>
  ${levels ? levelRows(cafe.bonus ?? [], total) : ''}
</section>`;
}

const statList = (stats) => html`<dl class="stats">
  <div><dt>Stamps today</dt><dd data-stat="today">${stats.today}</dd></div>
  <div><dt>Cards</dt><dd data-stat="cards">${stats.cards}</dd></div>
  <div><dt>Rewards given</dt><dd data-stat="rewards">${stats.rewards}</dd></div>
  <div><dt>Came back another day</dt><dd data-stat="returning">${stats.returning}</dd></div>
</dl>`;

const copyRow = (url) => html`<div class="copy-row">
  <a href="${url}">${url}</a>
  <button type="button" class="btn btn-line btn-small" data-copy="${url}">Copy link</button>
</div>`;

const shareForm = (cafe, card) => html`<details class="panel share">
  <summary>Add your name <span class="hint">optional</span></summary>
  <form class="stack" method="post" action="/card/${card.token}/details">
    <label>Name <input name="name" required maxlength="60" autocomplete="name"></label>
    <label><span>Email <span class="hint">optional</span></span>
      <input name="email" type="email" maxlength="120" autocomplete="email"></label>
    <label class="check"><input type="checkbox" name="consent" value="yes" required>
      <span>${cafe.name} can see my name and email with my visits and rewards. I can remove them here any time.</span></label>
    <button class="btn btn-ink btn-big block">Save</button>
  </form>
</details>`;

const pinForm = (cafe, { action, who, error }) => html`<main>
<form class="panel stack" method="post" action="${action}">
  <div><h1>${cafe.name}</h1><p class="muted">${who} login</p></div>
  <label>${who} PIN
    <input class="code-input" name="pin" type="password" inputmode="numeric" autocomplete="off" required>
  </label>
  ${error && html`<p class="toast error" role="alert">${error}</p>`}
  <button class="btn btn-primary btn-big block">Log in</button>
</form>
</main>`;

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

function cafeForm(cafe, newPin) {
  const values = cafe ?? {
    name: '', reward: REWARD_IDEAS[0], stamps_needed: 8, has_logo: false,
    bg_color: COLOUR_PRESETS[0].bg, accent_color: COLOUR_PRESETS[0].accent,
    bonus: [], customer_details: 0, owner_pin_hash: null,
  };
  return html`<div class="builder">
<div class="preview" id="preview">
  <p class="hint">Preview</p>
  ${loyaltyCard(values, 3, { allSlots: true, cup: 'drawn' })}
</div>
<form id="cafe-form" class="panel stack" data-action="${cafe ? `/admin/cafes/${cafe.slug}` : '/admin/cafes'}">
  <label>Café name <input name="name" required maxlength="50" autocomplete="off" value="${values.name}"></label>
  <fieldset>
    <legend>Reward</legend>
    <input name="reward" aria-label="Reward" required maxlength="60" value="${values.reward}">
    <div class="chips">${REWARD_IDEAS.map((idea) => html`<button type="button" class="chip" data-reward="${idea}">${idea}</button>`)}</div>
  </fieldset>
  <fieldset>
    <legend>Stamps needed</legend>
    <div class="stepper">
      <button type="button" class="btn btn-line" data-step="-1" aria-label="One stamp fewer">−</button>
      <input name="stampsNeeded" aria-label="Stamps needed" type="number" inputmode="numeric" min="${MIN_STAMPS}" max="${MAX_STAMPS}" required value="${values.stamps_needed}">
      <button type="button" class="btn btn-line" data-step="1" aria-label="One stamp more">+</button>
    </div>
  </fieldset>
  <fieldset>
    <legend>Bigger rewards <span class="hint">optional</span></legend>
    <p class="hint">These count every stamp the customer has ever had, so they repeat. For example: every 50, a free breakfast.</p>
    ${Array.from({ length: MAX_BONUS_LEVELS }, (_, i) => html`<div class="row level-row">
      <label>Every <input name="bonusStamps${i}" type="number" inputmode="numeric" min="${MIN_STAMPS + 1}" max="${MAX_BONUS_STAMPS}" value="${values.bonus[i]?.stamps}"></label>
      <label class="grow">Prize <input name="bonusReward${i}" maxlength="60" value="${values.bonus[i]?.reward}"></label>
    </div>`)}
  </fieldset>
  <fieldset>
    <legend>Colours</legend>
    <div class="swatches">${COLOUR_PRESETS.map((preset) => html`
      <button type="button" class="swatch" data-bg="${preset.bg}" data-accent="${preset.accent}"
        aria-pressed="${String(preset.bg === values.bg_color && preset.accent === values.accent_color)}"
        style="--card-bg:${preset.bg};--accent:${preset.accent}"><span></span>${preset.name}</button>`)}
    </div>
    <details class="custom-colours">
      <summary>Match the café's own colours</summary>
      <div class="row">
        <label class="grow">Card <input name="bgColor" type="color" value="${values.bg_color}"></label>
        <label class="grow">Stamps <input name="accentColor" type="color" value="${values.accent_color}"></label>
      </div>
    </details>
  </fieldset>
  <fieldset>
    <legend>Logo <span class="hint">optional</span></legend>
    <label class="upload">${icon('upload')}<span id="logo-name">${values.has_logo ? 'Change logo' : 'Upload a PNG or JPG'}</span>
      <input name="logo" type="file" accept="image/png,image/jpeg,image/webp"></label>
  </fieldset>
  <label>Staff PIN
    <input name="pin" inputmode="numeric" autocomplete="off" pattern="[0-9]{4,8}" value="${newPin}"
      placeholder="${cafe ? 'Leave blank to keep it' : ''}"${cafe ? '' : raw(' required')}>
    <span class="hint">4 to 8 digits. Staff type it once on the shop phone.</span>
  </label>
  <fieldset>
    <legend>Customer details <span class="hint">optional service</span></legend>
    <label class="check"><input type="checkbox" name="customerDetails"${values.customer_details ? raw(' checked') : ''}>
      <span>Customers can share their name, and the owner gets a private list.</span></label>
    <label id="owner-pin"${hiddenIf(!values.customer_details)}>Owner PIN
      <input name="ownerPin" inputmode="numeric" autocomplete="off" pattern="[0-9]{6,10}"
        placeholder="${values.owner_pin_hash ? 'Leave blank to keep it' : ''}"${values.customer_details ? '' : raw(' disabled')}>
      <span class="hint">6 to 10 digits. For the owner only, different from the staff PIN.</span>
    </label>
  </fieldset>
  <p id="form-error" class="toast error" role="alert" hidden></p>
  <button type="submit" class="btn btn-primary btn-big block">${cafe ? 'Save changes' : 'Create café'}</button>
</form>
</div>`;
}

export function createViews({
  brandName = 'Stamp Card', contactUrl = '', timeZone = 'Australia/Brisbane', cupModule = 'drawn',
} = {}) {
  const shortDate = new Intl.DateTimeFormat('en-AU', { timeZone, day: 'numeric', month: 'short' });

  function page({ title, body, kind, scripts = [], themeColor, description }) {
    return String(html`<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
${description && html`<meta name="description" content="${description}">`}
${themeColor && html`<meta name="theme-color" content="${themeColor}">`}
<title>${title}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/schibsted-grotesk-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
${scripts.map((src) => (src.startsWith('/vendor/')
    ? html`<script src="${src}" defer></script>`
    : html`<script src="${src}" type="module"></script>`))}
</head>
<body class="${kind}">
${body}
</body>
</html>`);
  }

  const brand = (href) => html`<a class="brand" href="${href}">${raw(icons.stamp(0))}<span>${brandName}</span></a>`;
  const contact = (className) => contactUrl && html`<a class="${className}" href="${contactUrl}">Get it for your café</a>`;
  const adminTop = () => html`<header class="top">
    ${brand('/admin')}
    <form method="post" action="/admin/logout"><button class="link">Log out</button></form>
  </header>`;

  return {
    home: () => page({
      kind: 'home',
      title: `${brandName}: digital stamp cards for Noosa cafés`,
      description: 'Digital stamp cards for cafés in Noosa. Customers scan a sign on the counter. No app to download.',
      scripts: ['/home.js'],
      body: html`
<header class="wrap top site-nav">
  ${brand('/')}
  <nav aria-label="Page"><a href="#how">How it works</a><a href="#questions">Questions</a></nav>
  ${contact('btn btn-ink btn-small')}
</header>
<main>
<section class="wrap hero">
  <div>
    <h1>Turn coffees into regulars.</h1>
    <p class="lede">${brandName} puts your stamp card on your customers’ phones. They scan once, your team taps to stamp, and you see how many come back.</p>
    <div class="hero-actions">
      ${contact('btn btn-primary btn-big')}
      <a class="textlink" href="#how">See how it works</a>
    </div>
    <p class="hero-fine">No app to download. No new hardware.</p>
  </div>
  <div class="visual" id="demo">
    ${icon('bigStamp')}
    <div class="phone">
      <span class="island" aria-hidden="true"></span>
      <div class="screen">
        ${loyaltyCard(DEMO_CAFE, 5, { placeholderLogo: true, cup: cupModule })}
        <div class="stub" aria-hidden="true">${icon('miniQr')}<div><p class="code">K7P2QD</p><p class="muted">Show this at the counter</p></div></div>
      </div>
    </div>
    <p class="demo-note" id="demo-note" role="status" hidden></p>
    <button class="btn btn-ink btn-big" id="demo-stamp" type="button">Add a stamp</button>
    <p class="demo-hint">Have a go. You can spin the cup too.</p>
  </div>
</section>
<section class="wrap how" id="how">
  <h2>How it works</h2>
  <div class="features">
    <article class="feature feature-brand">
      <h3>Customers scan once</h3>
      <p>A sign on your counter opens their card in the phone’s browser.</p>
      <div class="shot" aria-hidden="true"><div class="mock-sign">
        <span class="mock-badge">YC</span><b>Your Café</b><p>Scan for your stamp card</p>${icon('miniQr')}
      </div></div>
    </article>
    <article class="feature feature-ink">
      <h3>Your team taps +1</h3>
      <p>Scan the customer’s phone and tap. Undo if you slip.</p>
      <div class="shot" aria-hidden="true"><div class="mock-app">
        <p class="mock-ok">Stamp added<u>Undo</u></p>
        <div class="card" style="${themeVars(DEMO_CAFE.bg_color, DEMO_CAFE.accent_color, 8)}">${stampGrid(8, 6)}</div>
        <p class="mock-key">+1 stamp</p>
        <p class="mock-keys"><span>+2 stamps</span><span>+3 stamps</span></p>
      </div></div>
    </article>
    <article class="feature feature-soft">
      <h3>You see how many come back</h3>
      <p>Stamps, rewards and return visits in one place.</p>
      <div class="shot" aria-hidden="true"><div class="mock-dash">
        <p class="mock-head"><span class="mock-badge">YC</span>Your Café<small>Example</small></p>
        <p class="mock-tile"><span>Stamps today</span><b>24</b></p>
        <p class="mock-tile"><span>Cards</span><b>80</b></p>
        <p class="mock-tile"><span>Rewards given</span><b>6</b></p>
        <p class="mock-tile"><span>Came back another day</span><b>31</b></p>
      </div></div>
    </article>
  </div>
</section>
<section class="wrap section">
  <h2>What changes from paper</h2>
  <table class="compare">
    <thead><tr><th scope="col">Paper card</th><th scope="col">${brandName}</th></tr></thead>
    <tbody>
      <tr><td>Gets left at home</td><td>Sits on the phone they already carry</td></tr>
      <tr><td>You can't tell who comes back</td><td>You see cards, stamps, rewards and repeat visits</td></tr>
      <tr><td>A new offer means new cards</td><td>Change the reward once and every card updates</td></tr>
      <tr><td>Anyone with a pen can add a tick</td><td>Only your team can stamp, using a PIN</td></tr>
    </tbody>
  </table>
</section>
<section class="wrap section">
  <div class="promo">
    ${icon('bigStamp')}
    <h2>We set it up at your counter.</h2>
    <p>Your logo, your colours and a sign with your QR code. We bring it to your café and show your team.</p>
    ${contact('btn btn-primary btn-big')}
  </div>
</section>
<section class="wrap section faq" id="questions">
  <h2>Common questions</h2>
  <details><summary>Do customers need to download an app?</summary>
    <p>No. The card opens in the browser on their phone.</p></details>
  <details><summary>What does my team need?</summary>
    <p>A phone or tablet with a camera and internet. If the camera won't read a card, they type its six-character code.</p></details>
  <details><summary>What if a customer changes phones?</summary>
    <p>They start a new card on the new phone, and your team can add the stamps they had.</p></details>
  <details><summary>What do you keep about my customers?</summary>
    <p>A random code, the number of stamps and the dates. If your café adds the optional customer list, customers can also choose to share their name and email.</p></details>
</section>
</main>
<footer class="wrap site-foot">${brand('/')}<span>Noosa, Queensland</span><span>No name or email needed to get a card.</span></footer>`,
    }),

    message: (title, text, back) => page({
      kind: 'tool',
      title,
      body: html`<main><section class="panel stack"><h1>${title}</h1><p>${text}</p>
${back && html`<a class="back" href="${back}">${icon('back')}Back</a>`}</section></main>`,
    }),

    cafeLanding: (cafe) => page({
      kind: 'customer',
      title: `${cafe.name} stamp card`,
      themeColor: cafe.bg_color,
      scripts: ['/landing.js'],
      body: html`<main>
${loyaltyCard(cafe, 0, { heading: 'h1', cup: cupModule })}
<form class="get" method="post" action="/c/${cafe.slug}/cards">
  <button class="btn btn-ink btn-big block">Get my stamp card</button>
</form>
<p class="fine">${cafe.customer_details
    ? 'No app and no sign-up. Adding your name later is up to you.'
    : "No app and no sign-up. We don't ask for your name, email or phone."}
A cookie remembers your card on this phone.</p>
</main>`,
    }),

    cardPage: (cafe, card, qrSvg, ready = []) => page({
      kind: 'customer',
      title: `${cafe.name} stamp card`,
      themeColor: cafe.bg_color,
      scripts: ['/card.js'],
      body: html`<main>
<div class="ticket" id="live-card" data-token="${card.token}" data-total="${card.total}"
  data-state="${card.stamps}:${card.total}:${ready.length}">
  ${loyaltyCard(cafe, card.stamps, {
    heading: 'h1', ready: ready.map((bonus) => bonus.reward), cup: cupModule, levels: false,
  })}
  <section class="stub">
    ${raw(qrSvg)}
    <p class="code">${card.code}</p>
    <p class="muted">Show this to staff to get a stamp</p>
  </section>
</div>
${cafe.bonus.length ? html`<section class="card rewards" style="${themeVars(cafe.bg_color, cafe.accent_color, cafe.stamps_needed)}">
  <h2>Bigger rewards</h2>
  ${levelRows(cafe.bonus, card.total)}
</section>` : ''}
<p class="fine">To find your card again, scan the sign on the counter with this phone.</p>
${card.customer_name
    ? html`<form class="fine" method="post" action="/card/${card.token}/details/remove">Your details are saved with ${cafe.name}.
  <button class="link">Remove them</button></form>`
    : cafe.customer_details ? shareForm(cafe, card) : ''}
</main>`,
    }),

    staffLogin: (cafe, error) => page({
      kind: 'tool',
      title: `${cafe.name}: staff login`,
      body: pinForm(cafe, { action: `/s/${cafe.slug}/login`, who: 'Staff', error }),
    }),

    ownerLogin: (cafe, error) => page({
      kind: 'tool',
      title: `${cafe.name}: owner login`,
      body: pinForm(cafe, { action: `/o/${cafe.slug}/login`, who: 'Owner', error }),
    }),

    ownerPage: (cafe, report, thisYear) => page({
      kind: 'tool',
      title: `${cafe.name}: your customers`,
      body: html`<main>
<header class="top">
  <h1 class="shop-name">${cafe.name}</h1>
  <form method="post" action="/o/${cafe.slug}/logout"><button class="link">Log out</button></form>
</header>
<nav class="chips" aria-label="Year">${[...new Set([thisYear, ...report.years])].sort((a, b) => b - a).map((year) => html`
  <a class="chip" href="/o/${cafe.slug}?year=${year}"${year === report.year ? raw(' aria-current="page"') : ''}>${year}</a>`)}</nav>
<dl class="stats">
  <div><dt>Cards used</dt><dd data-report="used">${report.used}</dd></div>
  <div><dt>Cards not used</dt><dd data-report="unused">${report.unused}</dd></div>
  <div><dt>Rewards given</dt><dd data-report="rewards">${report.rewards}</dd></div>
  <div><dt>Came back another day</dt><dd data-report="returning">${report.returning}</dd></div>
</dl>
<h2>Customers who shared their name</h2>
${report.people.length === 0 ? html`<p class="panel">Nobody yet. Customers find the option under their card.</p>` : ''}
<ul class="people">${report.people.map((person) => html`
  <li class="panel">
    <strong>${person.name}</strong>
    ${person.email && html`<span>${person.email}</span>`}
    <span class="muted">${person.visits
      ? `${plural(person.visits, 'visit')} · ${plural(person.stamps, 'stamp')} · ${plural(person.rewards, 'reward')} · last ${shortDate.format(person.last)}`
      : `No visits in ${report.year}`}</span>
  </li>`)}
</ul>
${report.anonymous > 0 ? html`<p class="fine">Cards used in ${report.year} without a name: ${report.anonymous}</p>` : ''}
</main>`,
    }),

    staffPage: (cafe, stats) => page({
      kind: 'tool',
      title: `${cafe.name}: stamping`,
      scripts: ['/vendor/jsQR.js', '/staff.js'],
      body: html`<main id="staff" data-slug="${cafe.slug}">
  <header class="top">
    <h1 class="shop-name">${cafe.name}</h1>
    <form method="post" action="/s/${cafe.slug}/logout"><button class="link">Log out</button></form>
  </header>
  <div id="message" class="toast" role="status" hidden>
    <span id="message-text"></span>
    <button id="undo" type="button" hidden>Undo</button>
  </div>
  <section id="scan" class="stack">
    <div class="camera" id="camera" hidden><video id="video" playsinline muted></video><span class="frame"></span></div>
    <button class="btn btn-primary btn-scan block" id="start" type="button">${icon('scan')}Scan a card</button>
    <button class="btn btn-line block" id="cancel" type="button" hidden>Stop camera</button>
    <form id="manual" class="stack">
      <label for="code">Or type the card code</label>
      <div class="row">
        <input id="code" class="code-input" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false">
        <button class="btn btn-line">Find</button>
      </div>
    </form>
  </section>
  <section id="result" class="stack" hidden>
    <p class="muted">Card <b id="card-code"></b></p>
    ${loyaltyCard(cafe, 0, { forStaff: true })}
    <button class="btn btn-reward btn-big block" id="redeem" type="button" hidden>Redeem reward</button>
    <div id="bonus-actions" class="stack" hidden></div>
    <button class="btn btn-primary btn-big block" type="button" data-add="1">+1 stamp</button>
    <div class="row">
      <button class="btn btn-line grow" type="button" data-add="2">+2 stamps</button>
      <button class="btn btn-line grow" type="button" data-add="3">+3 stamps</button>
    </div>
    <button class="btn btn-ink block" id="next" type="button">Scan next card</button>
  </section>
  <section class="today">${statList(stats)}</section>
</main>`,
    }),

    adminLogin: (error) => page({
      kind: 'tool',
      title: 'Admin login',
      body: html`<main>
<header class="top">${brand('/')}</header>
<form class="panel stack" method="post" action="/admin/login">
  <h1>Admin</h1>
  <label>Password <input name="password" type="password" autocomplete="current-password" required></label>
  ${error && html`<p class="toast error" role="alert">${error}</p>`}
  <button class="btn btn-primary btn-big block">Log in</button>
</form>
</main>`,
    }),

    adminList: (cafes) => page({
      kind: 'tool',
      title: 'Your cafés',
      body: html`<main>
${adminTop()}
<div class="page-head">
  <h1>Your cafés</h1>
  <a class="btn btn-primary" href="/admin/new">Add a café</a>
</div>
${cafes.length === 0 && html`<p class="panel">No cafés yet. Add the first one, then print its counter sign.</p>`}
<ul class="cafes">${cafes.map(({ cafe, stats }) => html`
  <li><a class="cafe-row" href="/admin/cafes/${cafe.slug}">
    <span class="thumb" style="${themeVars(cafe.bg_color, cafe.accent_color, cafe.stamps_needed)}">${badge(cafe)}</span>
    <span><strong>${cafe.name}</strong><span class="muted">${stats.cards} cards · ${stats.stamps} stamps · ${stats.rewards} rewards</span></span>
    ${icon('chevron')}
  </a></li>`)}
</ul>
</main>`,
    }),

    adminNew: (newPin) => page({
      kind: 'tool wide',
      title: 'Add a café',
      scripts: ['/admin.js'],
      body: html`<main>
${adminTop()}
<a class="back" href="/admin">${icon('back')}All cafés</a>
<h1>Add a café</h1>
${cafeForm(null, newPin)}
</main>`,
    }),

    adminCafe: ({ cafe, stats, customerUrl, staffUrl, ownerUrl, qrSvg }) => page({
      kind: 'tool wide',
      title: cafe.name,
      scripts: ['/admin.js'],
      body: html`<main>
${adminTop()}
<a class="back" href="/admin">${icon('back')}All cafés</a>
<h1>${cafe.name}</h1>
<p id="pin-note" class="toast" data-slug="${cafe.slug}" hidden></p>
${statList(stats)}
<ol class="todo">
  <li class="panel stack">
    <h2><b class="step-num">1</b>Put the sign on the counter</h2>
    <p>Customers scan it to get their card. They can also scan this one from your screen.</p>
    <div class="qr-small">${raw(qrSvg)}</div>
    <a class="btn btn-primary" href="/admin/cafes/${cafe.slug}/poster">Open the counter sign</a>
    ${copyRow(customerUrl)}
  </li>
  <li class="panel stack">
    <h2><b class="step-num">2</b>Set up the shop phone</h2>
    <p>Open this link on it and log in with the staff PIN. Then save it to the home screen.</p>
    ${copyRow(staffUrl)}
  </li>
  ${cafe.customer_details ? html`<li class="panel stack">
    <h2><b class="step-num">3</b>Give the owner their page</h2>
    <p>Who used their card each year, and the customers who shared their name. It opens with the owner PIN.</p>
    ${copyRow(ownerUrl)}
  </li>` : ''}
</ol>
<details class="edit">
  <summary>Edit the card</summary>
  ${cafeForm(cafe, '')}
</details>
</main>`,
    }),

    poster: (cafe, qrSvg, { localOnly }) => page({
      kind: 'poster tool',
      title: `Counter sign: ${cafe.name}`,
      scripts: ['/admin.js'],
      body: html`<main>
${localOnly && html`<p class="toast error no-print" role="alert">Don't print yet: this QR code points to your own computer
and won't work on a customer's phone. Set BASE_URL first.</p>`}
<section class="sheet" style="${themeVars(cafe.bg_color, cafe.accent_color, cafe.stamps_needed)}">
  ${badge(cafe)}
  <h1>${cafe.name}</h1>
  <p class="sheet-lead">Scan for your stamp card</p>
  <div class="qr-box">${raw(qrSvg)}</div>
  ${cafe.bonus.length ? '' : stampGrid(cafe.stamps_needed, 0)}
  <p class="sheet-offer">${tagline(cafe.stamps_needed, cafe.reward)}</p>
  ${cafe.bonus.map((level) => html`<p class="sheet-extra">Every ${level.stamps} stamps: ${level.reward}</p>`)}
  <p class="sheet-small">Point your phone camera at the code. No app needed.</p>
</section>
<button class="btn btn-primary btn-big block no-print" type="button" data-print>Print</button>
<a class="back no-print" href="/admin/cafes/${cafe.slug}">${icon('back')}Back to ${cafe.name}</a>
</main>`,
    }),
  };
}
