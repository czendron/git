// Starts the real app with throw-away demo data and saves phone screenshots
// (plus where things are on them) into public/screens/. Nothing real is touched:
// the database lives in a temporary folder and every café is called "Your Café".
const fs = require('node:fs');
const path = require('node:path');
const {
  APP, STUDIO, PIN, DPR, brand, sleep, appModule, startApp, launch, newContext: context,
  adminLogin, createCafe, camera, publishFolder, tempData,
} = require('./lib.cjs');

const DATA = process.env.STUDIO_DATA || tempData();
const meta = { dpr: DPR, images: {} };

// A small original logo for the demo café: a sun rising over two waves.
const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64">
  <path d="M18 36a14 14 0 0 1 28 0z" fill="#ff5a1f"/>
  <g stroke="#1c3d31" stroke-width="4" fill="none" stroke-linecap="round">
    <path d="M32 10v6M15.5 17l4.2 4.2M48.5 17l-4.2 4.2"/>
    <path d="M9 42c5.8 0 5.8 4 11.5 4S26.3 42 32 42s5.8 4 11.5 4S49.2 42 55 42"/>
    <path d="M15 52c5.7 0 5.7 4 11.3 4S32 52 37.7 52 43.3 56 49 56"/>
  </g>
</svg>`;

const CAFES = [
  { key: 'main', reward: 'a free coffee', stampsNeeded: 8, bg: '#1c3d31', accent: '#ff5a1f', logo: true,
    bonus: [{ stamps: 20, reward: 'a free brekkie' }], shown: 6 },
  { key: 'espresso', reward: 'a free pastry', stampsNeeded: 10, bg: '#3d261c', accent: '#f2b766', shown: 7 },
  { key: 'reef', reward: 'a free drink', stampsNeeded: 6, bg: '#0b5d66', accent: '#ffe0a3', logo: true, shown: 4 },
  { key: 'pink', reward: 'a free coffee', stampsNeeded: 5, bg: '#ffd9d4', accent: '#c4275c', shown: 3 },
  { key: 'ink', reward: 'a free toastie', stampsNeeded: 12, bg: '#1f2a7c', accent: '#ffd447', shown: 9 },
];

// The same pseudo-random numbers every run, so renders are repeatable.
let seed = 42;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

async function main() {
  const out = publishFolder(path.join(STUDIO, 'public', 'screens'), { file: 'screens.json', data: meta });
  const { shot, element, area, face } = camera(out.temp, meta.images);
  fs.mkdirSync(path.join(STUDIO, 'public', 'fonts'), { recursive: true });
  for (const file of fs.readdirSync(path.join(APP, 'public', 'fonts'))) {
    fs.copyFileSync(path.join(APP, 'public', 'fonts', file), path.join(STUDIO, 'public', 'fonts', file));
  }
  const icons = await appModule('src/icons.js');
  const { themeVars } = await appModule('public/shared.js');
  meta.icons = {
    stamps: [icons.stamp(0), icons.stamp(1), icons.stamp(2)],
    bigStamp: icons.bigStamp, gift: icons.gift, check: icons.check, scan: icons.scan,
  };
  meta.cafes = Object.fromEntries(CAFES.map((cafe) => {
    const vars = Object.fromEntries(themeVars(cafe.bg, cafe.accent, cafe.stampsNeeded).split(';').map((v) => v.split(':')));
    return [cafe.key, { bg: cafe.bg, accent: cafe.accent, ink: vars['--card-ink'], accentInk: vars['--accent-ink'] }];
  }));

  const server = await startApp(DATA);
  const browser = await launch();
  try {
    const newContext = (viewport) => context(browser, viewport);

    // The demo logo, drawn here so no artwork has to be downloaded.
    const art = await browser.newPage({ viewport: { width: 256, height: 256 } });
    await art.setContent(`<style>body{margin:0}</style>${LOGO_SVG}`);
    const logo = `data:image/png;base64,${(await art.screenshot({ omitBackground: true })).toString('base64')}`;
    await art.close();

    // ---- Owner of the system creates the demo cafés ----
    const admin = await adminLogin(browser);
    const slugs = {};
    for (const cafe of CAFES) {
      slugs[cafe.key] = await createCafe(admin, {
        name: 'Your Café', reward: cafe.reward, stampsNeeded: cafe.stampsNeeded, bgColor: cafe.bg,
        accentColor: cafe.accent, bonus: cafe.bonus ?? [], logo: cafe.logo ? logo : undefined,
      });
    }

    // ---- Demo activity, spread over past weeks (straight into the temporary database) ----
    const { openDb } = await appModule('src/db.js');
    const db = openDb(path.join(DATA, 'loyalty.db'));
    const main = db.cafeBySlug(slugs.main);
    const DAY = 24 * 60 * 60 * 1000;
    const now = Date.now();
    for (let i = 0; i < 38; i += 1) {
      const firstDay = Math.floor(random() * 26) + 1;
      let card = db.createCard(main.id, now - firstDay * DAY);
      const visits = 1 + Math.floor(random() * (i % 3 === 0 ? 1 : 9));
      for (let v = 0; v < visits; v += 1) {
        const day = Math.max(1, firstDay - v * 3);
        card = db.addStamps(card, 1, now - day * DAY - 60 * 60 * 1000 * random()).card;
        if (card.stamps >= main.stamps_needed) card = db.redeem(card, main.stamps_needed, now - day * DAY).card;
      }
    }
    for (let i = 0; i < 11; i += 1) {
      db.addStamps(db.createCard(main.id, now - 1000), 1, now - 1000 * (i + 1));
    }
    // Stamps on the cards we film happened on earlier days, so today's count stays believable.
    const before = (days) => now - days * DAY;

    // ---- The counter sign ----
    const signPage = await (await newContext({ width: 460, height: 900 })).newPage();
    await signPage.context().addCookies(await admin.context().cookies());
    await signPage.goto(`/admin/cafes/${slugs.main}/poster`);
    // The filmed sign must not send anyone to an address that isn't ours: its code holds
    // the real site (brand.json "url") or, while there is none, just the tagline as text.
    const QRCode = require(require.resolve('qrcode', { paths: [APP] }));
    const code = await QRCode.toString(brand.url || brand.tagline, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    await signPage.locator('.qr-box').evaluate((box, svg) => { box.innerHTML = svg; }, code);
    await element(signPage, '.sheet', 'poster', { qr: '.qr-box' });

    // ---- The customer ----
    const customer = await (await newContext()).newPage();
    await customer.goto(`/c/${slugs.main}`);
    await shot(customer, 'landing', { button: 'form.get button', card: '.card' });
    await customer.click('form.get button');
    await customer.waitForURL('**/card/**');
    const token = customer.url().split('/card/')[1];
    let card = db.cardByToken(token);
    const cardSelectors = { slots: '.ticket .slot', reward: '.ticket .slot.reward', ticket: '.ticket', qr: '.stub svg', levels: '.levels', keep: '#keep' };
    meta.code = card.code;
    await shot(customer, 'card-0', cardSelectors);
    await face(customer, 'face-0');
    for (let n = 1; n <= 8; n += 1) {
      card = db.addStamps(card, 1, before(10 - n)).card;
      await customer.reload();
      await shot(customer, `card-${n}`, cardSelectors);
      if (n === 7) await area(customer, '#keep, #keep-note', 'keep-link');
      await face(customer, `face-${n}`);
    }
    await element(customer, '.ticket', 'ticket-main-full');

    // ---- A twin card for close-ups: same history as the one staff stamp below ----
    let twin = db.createCard(main.id, before(20));
    twin = db.addStamps(twin, 8, before(12)).card;
    twin = db.redeem(twin, main.stamps_needed, before(12)).card;
    twin = db.addStamps(twin, 5, before(5)).card;
    const close = await (await newContext()).newPage();
    await close.goto(`/card/${twin.token}`);
    for (const n of [6, 7, 8]) {
      twin = db.addStamps(twin, 1, before(9 - n)).card;
      await close.reload();
      await face(close, `face-s${n}`);
    }
    await close.context().close();

    // ---- The team, with the shop phone ----
    card = db.redeem(card, main.stamps_needed, before(2)).card;
    card = db.addStamps(card, 5, before(1)).card;
    await customer.reload();
    await shot(customer, 'card-again-5', cardSelectors);
    const staff = await (await newContext()).newPage();
    await staff.goto(`/s/${slugs.main}`);
    await shot(staff, 'staff-login', { pin: 'input[name="pin"]', button: 'main button' });
    await staff.fill('input[name="pin"]', PIN);
    await staff.click('main button:has-text("Log in")');
    await staff.waitForSelector('#start');
    await shot(staff, 'staff-scan', { start: '#start', code: '#code', find: '#manual button', today: '.today' });
    await staff.locator('#code').evaluate((input, code) => { input.value = code; input.focus(); }, card.code);
    await shot(staff, 'staff-code', { code: '#code' });
    await staff.locator('#code').evaluate((input) => { input.value = ''; input.blur(); });
    await staff.click('#start');
    await staff.waitForSelector('#camera:not([hidden])');
    await sleep(600);
    await shot(staff, 'staff-camera', { camera: '#camera', cancel: '#cancel' });
    await staff.click('#cancel');
    const staffSelectors = {
      toast: '#message', undo: '#undo', add1: '[data-add="1"]', add2: '[data-add="2"]', redeem: '#redeem',
      next: '#next', slots: '#result .slot', card: '#result .card',
    };
    await staff.fill('#code', card.code);
    await staff.waitForSelector('#result:not([hidden])');
    await shot(staff, 'staff-5', staffSelectors);
    await staff.click('[data-add="1"]');
    await staff.waitForSelector('#message:not([hidden])');
    await shot(staff, 'staff-6', staffSelectors);
    await staff.click('[data-add="2"]');
    await staff.waitForFunction(() => document.querySelector('#message-text').textContent.startsWith('2'));
    await shot(staff, 'staff-8', staffSelectors);
    await staff.click('#redeem');
    await staff.waitForFunction(() => document.querySelector('#message-text').textContent.startsWith('Reward'));
    await shot(staff, 'staff-redeemed', staffSelectors);
    await element(staff, '.today .stats', 'stats', { tiles: '.today .stats > div' });

    // ---- The same card in other cafés' colours ----
    for (const cafe of CAFES) {
      const row = db.cafeBySlug(slugs[cafe.key]);
      let demo = db.createCard(row.id, before(8));
      demo = db.addStamps(demo, cafe.shown, before(3)).card;
      const page = await (await newContext()).newPage();
      await page.goto(`/card/${demo.token}`);
      await element(page, '.ticket', `ticket-${cafe.key}`, { slots: '.ticket .slot' });
      await face(page, `variant-${cafe.key}`);
      await page.context().close();
    }

    // ---- "Change the reward once and every card updates" (last, it changes the demo café) ----
    const others = [2, 4, 6].map((stamps) => {
      const card = db.createCard(main.id, before(6));
      return { stamps, card: db.addStamps(card, stamps, before(3)).card };
    });
    const changed = await admin.evaluate(async ({ slug, data }) => (await fetch(`/admin/cafes/${slug}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    })).status, {
      slug: slugs.main,
      data: {
        name: 'Your Café', reward: 'a free pastry', stampsNeeded: CAFES[0].stampsNeeded, bgColor: CAFES[0].bg,
        accentColor: CAFES[0].accent, bonus: CAFES[0].bonus, customerDetails: false,
      },
    });
    if (changed !== 200) throw new Error(`Could not change the reward (${changed})`);
    for (const { stamps, card } of others) {
      const page = await (await newContext()).newPage();
      await page.goto(`/card/${card.token}`);
      await face(page, `face-new-${stamps}`);
      await page.context().close();
    }
    db.close();
  } finally {
    await browser.close();
    server.kill();
  }
  out.done();
  console.log(`Telas salvas em public/screens (${Object.keys(meta.images).length} imagens).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
