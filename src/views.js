// Pages for café customers, staff, owners and visitors. All in Australian English.
import { themeVars } from '../public/shared.js';
import { html, raw } from './html.js';
import { brandLink, icon, loyaltyCard, page, plural, stampGrid, weekdayBars } from './layout.js';

const DEMO_CAFE = {
  name: 'Your Café', reward: 'a free coffee', stamps_needed: 8,
  bg_color: '#1c3d31', accent_color: '#ff5a1f', has_logo: false,
};

const PRIVACY_UPDATED = 'January 2027';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const shareForm = (cafe, card) => html`<details class="panel share">
  <summary>Add your name <span class="hint">optional</span></summary>
  <form class="stack" method="post" action="/card/${card.token}/details">
    <label>Name <input name="name" required maxlength="60" autocomplete="name"></label>
    <label><span>Email <span class="hint">optional</span></span>
      <input name="email" type="email" maxlength="120" autocomplete="email"></label>
    <label class="check"><input type="checkbox" name="consent" value="yes" required>
      <span>${cafe.name} can see my name and email with my visits and rewards. I can remove them here any time.
      <a href="/privacy">Privacy</a></span></label>
    <button class="btn btn-ink btn-big block">Add my name</button>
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

export function createViews({
  brandName = 'Stamp Card', contactUrl = '', enquiries = true, timeZone = 'Australia/Brisbane',
  baseUrl = '', indexable = false, businessName = '', abn = '', privacyEmail = '', dataLocation = '',
  backupKeep = 14,
} = {}) {
  const shortDate = new Intl.DateTimeFormat('en-AU', { timeZone, day: 'numeric', month: 'short' });
  const monthName = new Intl.DateTimeFormat('en-AU', { timeZone: 'UTC', month: 'short', year: 'numeric' });
  const brand = (href) => brandLink(brandName, href);

  // A mail or phone link if there is one, otherwise the form on the site.
  const contactHref = contactUrl || (enquiries ? '/join' : '');
  const contact = (className) => contactHref && html`<a class="${className}" href="${contactHref}">Get it for your café</a>`;
  const manifestLink = (href) => html`<link rel="manifest" href="${href}">`;

  const socialTags = () => baseUrl && html`
<meta property="og:title" content="${brandName}: turn coffees into regulars">
<meta property="og:description" content="Digital stamp cards for cafés. No app to download.">
<meta property="og:image" content="${baseUrl}/og.png">
<meta property="og:url" content="${baseUrl}/">
<meta property="og:type" content="website">`;

  const monthTable = (months) => html`<div class="table-scroll"><table class="data">
  <thead><tr><th scope="col">Month</th><th scope="col">New cards</th><th scope="col">Stamps</th>
    <th scope="col">Rewards</th><th scope="col">Came back</th></tr></thead>
  <tbody>${months.map((row) => html`
    <tr><th scope="row">${monthName.format(Date.parse(`${row.month}-01T00:00:00Z`))}</th>
      <td data-month="${row.month}:newCards">${row.newCards}</td><td data-month="${row.month}:stamps">${row.stamps}</td>
      <td data-month="${row.month}:rewards">${row.rewards}</td><td data-month="${row.month}:returning">${row.returning}</td></tr>`)}
  </tbody>
</table></div>`;

  const doc = (title, body) => page({
    kind: 'doc',
    title: `${title}: ${brandName}`,
    body: html`<header class="wrap top">${brand('/')}</header>
<main class="wrap prose">${body}</main>
<footer class="wrap site-foot">${brand('/')}<a href="/">Home</a></footer>`,
  });

  return {
    home: () => page({
      kind: 'home',
      title: `${brandName}: digital stamp cards for Noosa cafés`,
      description: 'Digital stamp cards for cafés in Noosa. Customers scan a sign on the counter. No app to download.',
      scripts: ['/home.js'],
      index: indexable,
      head: socialTags() || '',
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
    <p class="lede">${brandName} puts your stamp card on your customers’ phones. They scan your sign, your team taps to stamp, and you see how many come back.</p>
    <div class="hero-actions">
      ${contact('btn btn-primary btn-big')}
      <a class="textlink" href="#how">See how it works</a>
    </div>
    <p class="hero-fine">No app to download. No special hardware.</p>
  </div>
  <div class="visual" id="demo">
    ${icon('bigStamp')}
    <div class="phone">
      <span class="island" aria-hidden="true"></span>
      <div class="screen">
        ${loyaltyCard(DEMO_CAFE, 5, { placeholderLogo: true })}
        <div class="stub" aria-hidden="true">${icon('miniQr')}<div><p class="code">K7P2QD</p><p class="muted">Show this at the counter</p></div></div>
      </div>
    </div>
    <p class="demo-note" id="demo-note" role="status" hidden></p>
    <button class="btn btn-ink btn-big" id="demo-stamp" type="button">Add a stamp</button>
  </div>
</section>
<section class="wrap how" id="how">
  <h2>How it works</h2>
  <div class="features">
    <article class="feature feature-brand">
      <h3>Customers scan your sign</h3>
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
  <h2>How it's different from paper</h2>
  <table class="compare">
    <thead><tr><th scope="col">Paper card</th><th scope="col">${brandName}</th></tr></thead>
    <tbody>
      <tr><td>Gets left at home</td><td>Sits on the phone they already carry</td></tr>
      <tr><td>You can't tell how many come back</td><td>You see cards, stamps, rewards and repeat visits</td></tr>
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
    <p>If they saved their card link, opening it on the new phone brings the card back. If not, they start a new card and your team can add the stamps they had.</p></details>
  <details><summary>What do you keep about my customers?</summary>
    <p>A random code, the number of stamps and the dates. If your café adds the optional customer list, customers can also choose to share their name and email. <a href="/privacy">Read our privacy page</a>.</p></details>
</section>
</main>
<footer class="wrap site-foot">${brand('/')}<span>Noosa, Queensland</span><span>No name or email needed to get a card.</span><a href="/privacy">Privacy</a></footer>`,
    }),

    // A preview made for one café before they sign up. Nothing here is saved.
    look: ({ name, reward, stamps, colour }) => page({
      kind: 'customer look',
      title: `${name}: your stamp card`,
      themeColor: colour.bg,
      scripts: ['/home.js'],
      body: html`<main id="demo">
<p class="fine">A preview for ${name}</p>
${loyaltyCard({
    name, reward, stamps_needed: stamps, bg_color: colour.bg, accent_color: colour.accent, has_logo: false,
  }, 3, { heading: 'h1' })}
<p class="demo-note" id="demo-note" role="status" hidden></p>
<button class="btn btn-ink btn-big block" id="demo-stamp" type="button">Add a stamp</button>
<p class="fine">This is how your card could look, with your colours and reward. Your logo can replace the letter in the circle.</p>
${contact('btn btn-primary btn-big block')}
<p class="fine small-links"><a href="/">What is ${brandName}?</a></p>
</main>`,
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
${loyaltyCard(cafe, cafe.welcome_stamps ?? 0, { heading: 'h1' })}
${cafe.welcome_stamps ? html`<p class="gift-line">Your card starts with ${plural(cafe.welcome_stamps, 'stamp')} on us${cafe.gift_repeats ? ', and so does the next one after each reward' : ''}.</p>` : ''}
${cafe.card_note ? html`<p class="card-note">${cafe.card_note}</p>` : ''}
<form class="get" method="post" action="/c/${cafe.slug}/cards">
  <button class="btn btn-ink btn-big block">Get my stamp card</button>
</form>
<p class="fine">${cafe.customer_details
    ? 'No app and no sign-up. Adding your name later is up to you.'
    : "No app and no sign-up. We don't ask for your name, email or phone number."}
A cookie remembers your card on this phone. <a href="/privacy">Privacy</a></p>
</main>`,
    }),

    cardPage: (cafe, card, qrSvg, ready = [], { other = false } = {}) => page({
      kind: 'customer',
      title: `${cafe.name} stamp card`,
      themeColor: cafe.bg_color,
      scripts: ['/card.js'],
      head: manifestLink(`/card/${card.token}/manifest.webmanifest`),
      body: html`<main>
<div class="ticket" id="live-card" data-token="${card.token}" data-total="${card.total}"
  data-state="${card.stamps}:${card.total}:${ready.length}">
  ${loyaltyCard(cafe, card.stamps, {
    heading: 'h1', total: card.total, ready: ready.map((bonus) => bonus.reward),
  })}
  <section class="stub">
    ${raw(qrSvg)}
    <p class="code">${card.code}</p>
    <p class="muted">Show this to staff to get a stamp</p>
  </section>
</div>
${other ? html`<form class="panel stack" method="post" action="/card/${card.token}/use">
  <p>This phone already has a different card for ${cafe.name}. <a href="/c/${cafe.slug}">Go to my card</a></p>
  <button class="btn btn-line block">Use this card instead</button>
</form>` : ''}
${cafe.card_note ? html`<p class="card-note">${cafe.card_note}</p>` : ''}
<p class="fine">To find your card again, scan the sign on the counter with this phone.</p>
<div class="keep">
  <button type="button" class="btn btn-line block" id="keep" data-title="${cafe.name} stamp card">Save my card link</button>
  <p class="fine" id="keep-note">Send it to yourself. Opening it on a new phone brings this card back.</p>
</div>
${cafe.review_url ? html`<a class="btn btn-line block" href="${cafe.review_url}" target="_blank" rel="noopener noreferrer">Leave a Google review</a>` : ''}
${card.customer_name
    ? html`<form class="fine" method="post" action="/card/${card.token}/details/remove">Your details are saved with ${cafe.name}.
  <button class="link">Remove them</button></form>`
    : cafe.customer_details ? shareForm(cafe, card) : ''}
<p class="fine small-links"><a href="/card/${card.token}/delete">Delete this card</a> · <a href="/privacy">Privacy</a></p>
</main>`,
    }),

    confirmDelete: (cafe, card) => page({
      kind: 'customer',
      title: `Delete card: ${cafe.name}`,
      themeColor: cafe.bg_color,
      body: html`<main>
<section class="panel stack">
  <h1>Delete this card?</h1>
  <p>Card <b>${card.code}</b> at ${cafe.name}: ${plural(card.stamps, 'stamp')}${card.customer_name ? ', and your details' : ''}.
  All of it will be removed for good. This can't be undone.</p>
  <form method="post" action="/card/${card.token}/delete"><button class="btn btn-danger btn-big block">Delete my card</button></form>
  <a class="btn btn-line block" href="/card/${card.token}">Keep my card</a>
</section>
</main>`,
    }),

    privacy: () => doc('Privacy', html`
<h1>Privacy</h1>
<p class="muted">Last updated: ${PRIVACY_UPDATED}</p>
<p>${brandName} is run by ${businessName || 'its founder in Noosa, Queensland'}${abn ? `, ABN ${abn}` : ''} (“we”).
We provide digital stamp cards to cafés. ${privacyEmail
    ? html`Contact us about your information at <a href="mailto:${privacyEmail}">${privacyEmail}</a>.`
    : 'To ask about your information, ask at the café where you use your card and they will pass your request to us.'}</p>

<h2>What we keep</h2>
<ul>
  <li><b>Your stamp card:</b> a random card code and link, your stamp counts, when the card was made, the date and time of each stamp and reward, and the rewards you have earned.</li>
  <li><b>Your name and email, only if you choose:</b> some cafés let you add your name, and your email if you like. We record when you agreed. Your card works without them. We don't ask for your phone number.</li>
  <li><b>Cookies:</b> one per café remembers your card, for up to 400 days after you last opened it. Staff and café owners get a login cookie. We use no advertising or analytics cookies.</li>
  <li><b>Technical data:</b> our server briefly uses your IP address to stop abuse. Our hosting provider may keep technical logs.</li>
  <li><b>Camera:</b> café staff use a camera to read card codes. The video stays on their device, is not recorded and is not sent to us.</li>
  <li><b>Cafés and their contacts:</b> cafés we visit or plan to visit, cafés that contact us through our site, and cafés that use our service. We keep the café's name, suburb and address, a contact person's name, phone and email; the loyalty card the café uses now; whether that person is happy for us to message them; notes of our conversations; and, for cafés that pay us, payment records. Some business details come from public sources. Only we can see these.</li>
</ul>

<h2>Why</h2>
<p>To run your card, give rewards, prevent misuse and fix problems. If you share your name, to help the café know its regulars. For cafés, to reply to you and run our business.</p>

<h2>Who can see it</h2>
<ul>
  <li>Café staff: your card code, stamps and rewards. Not your name or email.</li>
  <li>The café owner, only if you share your details: your name, email, visits, stamps, rewards and last visit.</li>
  <li>Us, to run and support the service.</li>
  <li>Our hosting provider, which stores the data for us${dataLocation ? ` in ${dataLocation}` : ''}.</li>
</ul>
<p>We don't sell your information. Sharing your email does not sign you up for marketing.</p>

<h2>Security</h2>
<p>We use secure (HTTPS) connections and store PINs in scrambled form. No system is perfectly secure. Your card link works like a key, so keep it to yourself. If a data breach is likely to cause serious harm, we will tell the café and the affected people we can contact.</p>

<h2>How long we keep it</h2>
<p>Card records are kept while the café uses our service and deleted within 30 days after it stops. Our server keeps daily backup copies for up to ${backupKeep} days. We may keep other backup copies, which we delete within 30 days. If we ever restore a backup, information removed after that copy was made could return until we remove it again.</p>
<p>Details of cafés that are not customers are kept for up to 12 months after our last contact, or until they ask us to delete them. Payment records are kept for at least 5 years, as tax law requires.</p>

<h2>Your choices</h2>
<ul>
  <li>“Remove them” on your card page removes your name and email.</li>
  <li>“Delete this card” removes your card and its history.</li>
  <li>Ask us for a copy or a correction. We reply within 30 days and may check the card is yours.</li>
  <li>Clearing cookies or changing phones does not delete your card.</li>
  <li>If you are under 15, please don't add your name or email.</li>
</ul>

<h2>Complaints</h2>
<p>Contact us first. If you are not satisfied, you may be able to contact the Office of the Australian Information Commissioner (<a href="https://www.oaic.gov.au">oaic.gov.au</a>).</p>`),

    join: (values = {}, error = '') => doc('Get it for your café', html`
<h1>Get it for your café</h1>
<p>Leave your details and we'll come by to show you, at a quiet time.</p>
${error && html`<p class="toast error" role="alert">${error}</p>`}
<form class="panel stack" method="post" action="/join">
  <label>Café name <input name="cafe" required maxlength="80" autocomplete="organization" value="${values.name}"></label>
  <label>Your name <input name="person" required maxlength="80" autocomplete="name" value="${values.contact}"></label>
  <label><span>Suburb <span class="hint">optional</span></span><input name="area" maxlength="40" value="${values.area}"></label>
  <label>Email <input name="email" type="email" maxlength="120" autocomplete="email" value="${values.email}"></label>
  <label>Phone <input name="phone" type="tel" maxlength="30" autocomplete="tel" value="${values.phone}"></label>
  <p class="hint">An email or a phone number, whichever you prefer.</p>
  <label><span>Anything we should know? <span class="hint">optional</span></span>
    <textarea name="message" maxlength="1000" rows="3">${values.message}</textarea></label>
  <label class="trap" aria-hidden="true">Website <input name="website" tabindex="-1" autocomplete="off"></label>
  <p class="hint">We use these details to reply to you about ${brandName} and, if you join, to run your account. <a href="/privacy">Privacy</a></p>
  <button class="btn btn-primary btn-big block">Send</button>
</form>`),

    joinDone: () => doc('Thank you', html`
<h1>Thanks, we've got it.</h1>
<p>We'll be in touch soon. In the meantime, you can <a href="/#how">see how it works</a>.</p>`),

    staffLogin: (cafe, error) => page({
      kind: 'tool',
      title: `${cafe.name}: staff login`,
      head: manifestLink(`/s/${cafe.slug}/manifest.webmanifest`),
      body: pinForm(cafe, { action: `/s/${cafe.slug}/login`, who: 'Staff', error }),
    }),

    ownerLogin: (cafe, error) => page({
      kind: 'tool',
      title: `${cafe.name}: owner login`,
      body: pinForm(cafe, { action: `/o/${cafe.slug}/login`, who: 'Owner', error }),
    }),

    ownerPage: (cafe, report, thisYear, { months = [], weekdays = [] } = {}) => page({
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
<h2>Month by month</h2>
${monthTable(months)}
<h2>Busiest days <span class="hint">stamps, last 90 days</span></h2>
${weekdayBars(weekdays, WEEKDAYS)}
<h2>Customers who shared their name</h2>
${report.people.length === 0 ? html`<p class="panel">Nobody yet. Customers find the option under their card.</p>` : ''}
<ul class="people">${report.people.map((person) => html`
  <li class="panel">
    <strong>${person.name}</strong>
    ${person.email && html`<span>${person.email}</span>`}
    <span class="muted">${person.visits
      ? `${plural(person.visits, 'visit')} · ${plural(person.stamps, 'stamp')} · ${plural(person.rewards, 'reward')} · last visit ${shortDate.format(person.last)}`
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
      head: manifestLink(`/s/${cafe.slug}/manifest.webmanifest`),
      body: html`<main id="staff" data-slug="${cafe.slug}">
  <header class="top">
    <h1 class="shop-name">${cafe.name}</h1>
    <form method="post" action="/s/${cafe.slug}/logout"><button class="link">Log out</button></form>
  </header>
  <p class="toast error" id="offline" role="status" hidden>No internet. Check the Wi-Fi before stamping.</p>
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
  <section class="today">
    <dl class="stats">
      <div><dt>Stamps today</dt><dd data-stat="today">${stats.today}</dd></div>
      <div><dt>Cards</dt><dd data-stat="cards">${stats.cards}</dd></div>
      <div><dt>Rewards given</dt><dd data-stat="rewards">${stats.rewards}</dd></div>
      <div><dt>Came back another day</dt><dd data-stat="returning">${stats.returning}</dd></div>
    </dl>
  </section>
</main>`,
    }),
  };
}
