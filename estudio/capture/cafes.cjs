// One card per café for the "your café's card" video: the real app creates each café from
// the JSON file and we photograph its card. Names only live in temporary/ignored folders.
const fs = require('node:fs');
const path = require('node:path');
const {
  STUDIO, DPR, appModule, startApp, launch, newContext, adminLogin, createCafe, camera, publishFolder, tempData,
} = require('./lib.cjs');

const file = path.resolve(process.env.STUDIO_CAFES_FILE || process.argv[2] || path.join(STUDIO, 'cafes.exemplo.json'));
const slugify = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'cafe';

// Any picture becomes the small square PNG the app accepts as a logo.
async function logoFrom(browser, picture) {
  const page = await browser.newPage({ viewport: { width: 256, height: 256 } });
  const type = path.extname(picture).slice(1).toLowerCase().replace('jpg', 'jpeg').replace('svg', 'svg+xml');
  const data = fs.readFileSync(picture).toString('base64');
  await page.setContent(`<style>body{margin:0}img{width:256px;height:256px;object-fit:contain}</style><img src="data:image/${type};base64,${data}">`);
  await page.waitForFunction(() => document.querySelector('img').complete);
  const png = await page.screenshot({ omitBackground: true });
  await page.close();
  return `data:image/png;base64,${png.toString('base64')}`;
}

async function main() {
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(list) || !list.length) throw new Error(`${file} precisa ser uma lista de cafés (veja cafes.exemplo.json).`);
  const cafes = [];
  const out = publishFolder(path.join(STUDIO, 'public', 'cafes'), { file: 'cafes.json', data: cafes });
  const images = {};
  const { face } = camera(out.temp, images);
  const { themeVars } = await appModule('public/shared.js');
  const data = tempData();
  const server = await startApp(data);
  const browser = await launch();
  try {
    const admin = await adminLogin(browser);
    const { openDb } = await appModule('src/db.js');
    const db = openDb(path.join(data, 'loyalty.db'));
    const used = new Set();
    for (const [index, entry] of list.entries()) {
      const where = `Café ${index + 1} ("${entry.nome ?? '?'}")`;
      for (const key of ['nome', 'premio', 'corFundo', 'corDestaque']) {
        if (!entry[key]) throw new Error(`${where}: falta "${key}".`);
      }
      const needed = Number(entry.carimbos ?? 8);
      let slug = slugify(entry.nome);
      while (used.has(slug)) slug += '-2';
      used.add(slug);
      const logo = entry.logo ? await logoFrom(browser, path.resolve(path.dirname(file), entry.logo)) : undefined;
      const appSlug = await createCafe(admin, {
        name: entry.nome, reward: entry.premio, stampsNeeded: needed, bgColor: entry.corFundo,
        accentColor: entry.corDestaque, logo, bonus: [],
      });
      const cafe = db.cafeBySlug(appSlug);
      let card = db.createCard(cafe.id);
      const context = await newContext(browser);
      const page = await context.newPage();
      const picture = (name) => {
        const image = images[name];
        return { file: `${name}.png`, w: image.w, h: image.h, slots: image.boxes.slots, name: image.boxes.name[0] };
      };

      // The name being typed on a blank white card.
      const letters = Array.from(entry.nome);
      const typing = [];
      await page.goto(`/card/${card.token}`);
      await page.addStyleTag({
        content: '.ticket .card{--card-bg:#ffffff!important;--card-ink:#17110d!important;--accent:#d8d0c9!important;--accent-ink:#ffffff!important}'
          + '.ticket .badge,.ticket .card-tagline{visibility:hidden}',
      });
      for (let k = 0; k <= letters.length; k += 1) {
        await page.locator('.ticket .card-name').evaluate((el, text) => {
          el.innerHTML = '';
          const span = document.createElement('span');
          span.textContent = text || '\u200b';
          el.append(span);
        }, letters.slice(0, k).join(''));
        await face(page, `${slug}-type-${k}`);
        images[`${slug}-type-${k}`].boxes.name = [await page.locator('.ticket .card-name span').evaluate((el, dpr) => {
          const rects = el.getClientRects();
          const last = rects[rects.length - 1];
          const card = el.closest('.card').getBoundingClientRect();
          return { x: (last.left - card.left) * dpr, y: (last.top - card.top) * dpr, w: last.width * dpr, h: last.height * dpr };
        }, DPR)];
        typing.push(picture(`${slug}-type-${k}`));
      }

      // The finished card, stamp by stamp.
      const faces = [];
      for (let n = 0; n <= needed; n += 1) {
        if (n) card = db.addStamps(card, 1, Date.now() - (needed - n + 1) * 86400000).card;
        await page.goto(`/card/${card.token}`);
        await face(page, `${slug}-face-${n}`);
        faces.push(picture(`${slug}-face-${n}`));
      }
      await context.close();

      const vars = Object.fromEntries(themeVars(entry.corFundo, entry.corDestaque, needed).split(';').map((v) => v.split(':')));
      cafes.push({
        slug, name: entry.nome, reward: entry.premio, needed,
        colours: { bg: entry.corFundo, accent: entry.corDestaque, ink: vars['--card-ink'], accentInk: vars['--accent-ink'] },
        typing, faces,
      });
      console.log(`  cartão pronto: ${entry.nome}`);
    }
    db.close();
  } finally {
    await browser.close();
    server.kill();
    fs.rmSync(data, { recursive: true, force: true });
  }
  out.done();
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
