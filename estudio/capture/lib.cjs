// Shared by the capture scripts: runs the real app on throw-away data and photographs it.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright não encontrado. Instale com: npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}

const STUDIO = path.resolve(__dirname, '..');
// STUDIO_APP can point at a frozen copy of the project, if it is being edited right now.
const APP = process.env.STUDIO_APP || path.resolve(STUDIO, '..');
const brand = JSON.parse(fs.readFileSync(path.join(STUDIO, 'brand.json'), 'utf8'));
const PORT = Number(process.env.STUDIO_PORT || 4137);
const ORIGIN = `http://localhost:${PORT}`;
const ADMIN = 'studio-demo-password';
const PIN = '246810';
const DPR = 3;
const PHONE = { width: 390, height: 780 };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const appModule = (file) => import(pathToFileURL(path.join(APP, file)).href);

async function startApp(dataDir) {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server.js'], {
    cwd: APP,
    env: {
      PATH: process.env.PATH,
      PORT: String(PORT),
      DATA_DIR: dataDir,
      ADMIN_PASSWORD: ADMIN,
      SESSION_SECRET: 'studio-only-session-secret',
      BASE_URL: brand.url || 'https://stampcard.example',
      BRAND_NAME: brand.name,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (chunk) => { log += chunk; });
  child.stderr.on('data', (chunk) => { log += chunk; });
  for (let i = 0; i < 100; i += 1) {
    if (child.exitCode !== null) break;
    const status = await fetch(`${ORIGIN}/admin`).then((r) => r.status).catch(() => 0);
    if (status === 200) return child;
    if (status >= 500) break;
    await sleep(100);
  }
  child.kill();
  throw new Error(`O app não está funcionando (rode "npm install" e "npm test" na raiz do projeto).\n${log}`);
}

const launch = () => chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});

const newContext = (browser, viewport = PHONE) => browser.newContext({
  viewport, deviceScaleFactor: DPR, isMobile: true, hasTouch: true, bypassCSP: true, locale: 'en-AU',
  timezoneId: 'Australia/Brisbane', permissions: ['camera'], baseURL: ORIGIN,
});

async function adminLogin(browser) {
  const admin = await (await newContext(browser)).newPage();
  await admin.goto('/admin');
  await admin.fill('input[name="password"]', ADMIN);
  await admin.click('form[action="/admin/login"] button');
  await admin.waitForSelector('input[name="password"]', { state: 'detached' });
  await admin.waitForLoadState('load');
  return admin;
}

async function createCafe(admin, body) {
  const result = await admin.evaluate(async (data) => {
    const response = await fetch('/admin/cafes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    return { status: response.status, ...(await response.json()) };
  }, { pin: PIN, customerDetails: false, ...body });
  if (result.status !== 201) throw new Error(`Não consegui criar "${body.name}": ${result.error}`);
  return result.slug;
}

const scale = (box) => box && {
  x: Math.round(box.x * DPR), y: Math.round(box.y * DPR),
  w: Math.round(box.width * DPR), h: Math.round(box.height * DPR),
};

async function boxes(page, selectors) {
  const out = {};
  for (const [name, selector] of Object.entries(selectors)) {
    const found = [];
    for (const item of await page.locator(selector).all()) {
      if (await item.isVisible()) found.push(scale(await item.boundingBox()));
    }
    out[name] = found;
  }
  return out;
}

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: '*{animation:none!important;transition:none!important;caret-color:transparent!important}' });
  await sleep(120);
}

// Photographs pages into a folder and remembers where things are on each picture.
function camera(dir, images) {
  const api = {
    async shot(page, name, selectors = {}) {
      await settle(page);
      const found = await boxes(page, selectors);
      await page.screenshot({ path: path.join(dir, `${name}.png`) });
      images[name] = { w: page.viewportSize().width * DPR, h: page.viewportSize().height * DPR, boxes: found };
    },
    // One element on a transparent background, for floating cards and signs.
    async element(page, selector, name, selectors = {}) {
      await settle(page);
      await page.addStyleTag({
        content: 'html,body{background:transparent!important}.ticket,.card{filter:none!important;box-shadow:none!important}',
      });
      const locator = page.locator(selector).first();
      const origin = await locator.boundingBox();
      const found = {};
      for (const [key, child] of Object.entries(selectors)) {
        found[key] = [];
        for (const item of await page.locator(child).all()) {
          if (!(await item.isVisible())) continue;
          const box = await item.boundingBox();
          found[key].push(scale({ x: box.x - origin.x, y: box.y - origin.y, width: box.width, height: box.height }));
        }
      }
      await locator.screenshot({ path: path.join(dir, `${name}.png`), omitBackground: true });
      images[name] = { w: Math.round(origin.width * DPR), h: Math.round(origin.height * DPR), boxes: found };
    },
    // The area around a few elements, e.g. a button and its help text.
    async area(page, selector, name, pad = 14) {
      await page.addStyleTag({ content: 'html,body{background:#fff!important}' });
      await settle(page);
      const found = [];
      for (const item of await page.locator(selector).all()) found.push(await item.boundingBox());
      const x = Math.min(...found.map((b) => b.x)) - pad;
      const y = Math.min(...found.map((b) => b.y)) - pad;
      const width = Math.max(...found.map((b) => b.x + b.width)) + pad - x;
      const height = Math.max(...found.map((b) => b.y + b.height)) + pad - y;
      await page.screenshot({ path: path.join(dir, `${name}.png`), clip: { x, y, width, height }, fullPage: true });
      images[name] = { w: Math.round(width * DPR), h: Math.round(height * DPR), boxes: {} };
    },
    // The card on its own, without the ticket notches.
    async face(page, name) {
      await page.addStyleTag({
        content: '.ticket .card{-webkit-mask:none!important;mask:none!important;border-radius:26px!important}.stub{visibility:hidden}',
      });
      await api.element(page, '.ticket .card', name, { slots: '.ticket .slot', levels: '.ticket .levels', name: '.ticket .card-name' });
    },
  };
  return api;
}

// Screens are written aside first, so a failed run never wipes good ones.
function publishFolder(final, json) {
  const temp = `${final}.new`;
  fs.rmSync(temp, { recursive: true, force: true });
  fs.mkdirSync(temp, { recursive: true });
  return {
    temp,
    done() {
      fs.writeFileSync(path.join(temp, json.file), JSON.stringify(json.data, null, 1));
      fs.rmSync(final, { recursive: true, force: true });
      fs.renameSync(temp, final);
    },
  };
}

const tempData = () => fs.mkdtempSync(path.join(os.tmpdir(), 'estudio-'));

module.exports = {
  APP, STUDIO, ADMIN, PIN, DPR, PHONE, brand, sleep, appModule, startApp, launch, newContext,
  adminLogin, createCafe, camera, publishFolder, tempData,
};
