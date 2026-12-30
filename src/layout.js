// The page shell and the stamp card, shared by the public pages and the admin.
import { MAX_STAMPS, readyText, statusText, tagline, themeVars } from '../public/shared.js';
import { html, raw } from './html.js';
import * as icons from './icons.js';

const TILTS = [-9, 7, -4, 11, -6, 3, -11, 8, -2, 9, -7, 5];

export const icon = (name) => raw(icons[name]);
export const hiddenIf = (condition) => (condition ? raw(' hidden') : '');

export function stampGrid(needed, stamps, { allSlots = false } = {}) {
  // The admin preview renders every slot, so it only has to show or hide them.
  const slots = Array.from({ length: allSlots ? MAX_STAMPS : needed }, (_, i) => html`
    <li class="slot${i < stamps ? ' on' : ''}" style="--tilt:${TILTS[i % TILTS.length]}deg"${hiddenIf(i >= needed)}><span class="n">${i + 1}</span>${raw(icons.stamp(i))}</li>`);
  return html`<ol class="stamps" aria-label="${Math.min(stamps, needed)} of ${needed} stamps">
    ${slots}
    <li class="slot reward${stamps >= needed ? ' ready' : ''}">${icon('gift')}</li>
  </ol>`;
}

export function badge(cafe, { placeholder = false } = {}) {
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

export function loyaltyCard(cafe, stamps, {
  heading = 'h2', forStaff = false, allSlots = false, placeholderLogo = false, total = stamps, ready = [],
} = {}) {
  const tag = raw(heading);
  return html`<section class="card" style="${themeVars(cafe.bg_color, cafe.accent_color, cafe.stamps_needed)}"
    data-needed="${cafe.stamps_needed}" data-reward="${cafe.reward}">
  <header class="card-head">
    ${badge(cafe, { placeholder: placeholderLogo })}
    <div>
      <${tag} class="card-name">${cafe.name || 'Your café'}</${tag}>
      <p class="card-tagline">${tagline(cafe.stamps_needed, cafe.reward)}</p>
    </div>
  </header>
  ${stampGrid(cafe.stamps_needed, stamps, { allSlots })}
  <p class="card-status" role="status">${statusText(cafe.stamps_needed, cafe.reward, stamps, { forStaff })}</p>
  <ul class="prizes-ready"${hiddenIf(!ready.length)}>${ready.map((reward) => html`<li>${readyText(reward, { forStaff })}</li>`)}</ul>
  ${levelRows(cafe.bonus ?? [], total)}
</section>`;
}

export function page({
  title, body, kind, scripts = [], themeColor, description, lang = 'en-AU', index = false, head = '',
}) {
  return String(html`<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${index ? '' : html`<meta name="robots" content="noindex">`}
${description && html`<meta name="description" content="${description}">`}
${themeColor && html`<meta name="theme-color" content="${themeColor}">`}
<title>${title}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="preload" href="/fonts/schibsted-grotesk-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
${head}
${scripts.map((src) => (src.startsWith('/vendor/')
    ? html`<script src="${src}" defer></script>`
    : html`<script src="${src}" type="module"></script>`))}
</head>
<body class="${kind}">
${body}
</body>
</html>`);
}

export const brandLink = (brandName, href) =>
  html`<a class="brand" href="${href}">${raw(icons.stamp(0))}<span>${brandName}</span></a>`;

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// Simple bars, Monday to Sunday.
export function weekdayBars(totals, names) {
  const most = Math.max(1, ...totals);
  return html`<ol class="week-bars">${totals.map((count, i) => html`
    <li style="--share:${count / most}"><b>${count}</b><span class="bar"></span><small>${names[i]}</small></li>`)}
  </ol>`;
}
