// "O cartão do seu café": one 10 s video per café, to show at the visit (not to publish).
//   npm run cafes                     uses empresa/privado/cartoes-dos-cafes.json if it exists,
//                                     otherwise the examples in cafes.exemplo.json
//   npm run cafes -- caminho.json     any other list
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { capture, makeBundle, renderImage, renderVideo, ROOT } from './render.mjs';
import { writeSounds } from './sfx.mjs';

const PRIVATE = path.join(ROOT, '..', 'empresa', 'privado', 'cartoes-dos-cafes.json');
const PICTURES = path.join(ROOT, 'public', 'cafes');

export function prepareCafes(file) {
  let list = file ? path.resolve(file) : PRIVATE;
  if (!file && !fs.existsSync(PRIVATE)) {
    list = path.join(ROOT, 'cafes.exemplo.json');
    console.log('Sem empresa/privado/cartoes-dos-cafes.json: usando os cafés de exemplo.');
  }
  capture('capture/cafes.cjs', { STUDIO_CAFES_FILE: list });
}

export async function renderCafes({ serveUrl }) {
  const cafes = JSON.parse(fs.readFileSync(path.join(PICTURES, 'cafes.json'), 'utf8'));
  const dir = path.join(ROOT, 'out', 'cafes');
  fs.mkdirSync(dir, { recursive: true });
  const done = [];
  for (const cafe of cafes) {
    console.log(`Vídeo do café ${cafe.name}`);
    await renderVideo(serveUrl, 'cafe-card', path.join(dir, `${cafe.slug}.mp4`), { cafe });
    await renderImage(serveUrl, 'cafe-card', path.join(dir, `${cafe.slug}.capa.jpg`), { frame: 290, inputProps: { cafe } });
    done.push(`cafes/${cafe.slug}.mp4`);
  }
  // The pictures carry real café names; keep them only as long as needed.
  fs.rmSync(PICTURES, { recursive: true, force: true });
  return done;
}

async function main() {
  prepareCafes(process.argv[2]);
  if (!fs.existsSync(path.join(ROOT, 'public', 'sfx', 'bed.wav'))) writeSounds();
  const done = await renderCafes({ serveUrl: await makeBundle() });
  console.log(`\nPronto: ${done.join(', ')} em ${path.join(ROOT, 'out')}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
