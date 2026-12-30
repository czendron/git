// Renders everything into out/. `npm run render` for all, or pass parts of names:
//   npm run render -- reel            only the reels
//   npm run render -- carousel cafe   carousels and the per-café videos
import { bundle } from '@remotion/bundler';
import { getCompositions, getVideoMetadata, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeSounds } from './sfx.mjs';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// Use a Chrome that is already on the machine if there is one; otherwise Remotion fetches its own.
export function browserExecutable() {
  if (process.env.REMOTION_BROWSER) return process.env.REMOTION_BROWSER;
  const base = '/opt/pw-browsers';
  if (!fs.existsSync(base)) return undefined;
  return fs.readdirSync(base)
    .filter((name) => name.startsWith('chromium_headless_shell'))
    .map((name) => path.join(base, name, 'chrome-headless-shell-linux64', 'chrome-headless-shell'))
    .find((file) => fs.existsSync(file));
}

export function capture(script = 'capture/capture.cjs', env = {}) {
  const run = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, script)], {
    stdio: 'inherit', env: { ...process.env, ...env },
  });
  if (run.status !== 0) throw new Error('A captura das telas falhou (veja a mensagem acima).');
}

export async function makeBundle() {
  return bundle({ entryPoint: path.join(ROOT, 'src', 'index.jsx'), publicDir: path.join(ROOT, 'public') });
}

const progress = (label) => {
  let last = -1;
  return ({ progress: p }) => {
    const step = Math.floor(p * 4);
    if (step !== last) { last = step; process.stdout.write(`  ${label} ${Math.round(p * 100)}%\n`); }
  };
};

// Phones are noisy places: bring every video to the usual social loudness (-16 LUFS).
// Uses the ffmpeg that ships with Remotion, so nothing extra to install.
const REMOTION_CLI = path.join(ROOT, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
const ffmpeg = (args) => spawnSync(process.execPath, [REMOTION_CLI, 'ffmpeg', '-hide_banner', '-nostats', ...args], { encoding: 'utf8' });

export function normaliseAudio(file) {
  const target = 'loudnorm=I=-16:TP=-1.5:LRA=11';
  const measured = ffmpeg(['-i', file, '-vn', '-af', `${target}:print_format=json`, '-f', 'null', '-']);
  const json = /\{[^{}]*"input_i"[^{}]*\}/.exec(measured.stderr ?? '');
  const m = json && JSON.parse(json[0]);
  if (!m || !Number.isFinite(Number(m.input_i))) return; // silent or unreadable: leave it as it is
  const temp = file.replace(/\.mp4$/, '.loud.mp4');
  const run = ffmpeg(['-y', '-i', file, '-af', `${target}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`,
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', temp]);
  if (run.status === 0 && fs.existsSync(temp)) fs.renameSync(temp, file);
  else {
    fs.rmSync(temp, { force: true });
    console.log(`  (não consegui ajustar o volume de ${path.basename(file)}; o vídeo está pronto mesmo assim)`);
  }
}

export async function renderVideo(serveUrl, id, file, inputProps = {}) {
  const composition = await selectComposition({ serveUrl, id, inputProps, browserExecutable: browserExecutable() });
  await renderMedia({
    composition, serveUrl, inputProps, outputLocation: file, codec: 'h264', crf: 18, jpegQuality: 92,
    enforceAudioTrack: true, browserExecutable: browserExecutable(), onProgress: progress(path.basename(file)),
  });
  normaliseAudio(file);
}

export async function renderImage(serveUrl, id, file, { frame = 0, inputProps = {} } = {}) {
  const composition = await selectComposition({ serveUrl, id, inputProps, browserExecutable: browserExecutable() });
  const jpeg = file.endsWith('.jpg');
  await renderStill({
    composition, serveUrl, inputProps, frame, output: file, browserExecutable: browserExecutable(),
    imageFormat: jpeg ? 'jpeg' : 'png', ...(jpeg ? { jpegQuality: 92 } : {}),
  });
}

const fill = (text, brand) => text.replaceAll('{brand}', brand.name);
// The caption ready to paste, and the alt text for the same post.
export function captionFiles(prefix, post, brand) {
  if (!post) return;
  fs.writeFileSync(`${prefix}legenda.txt`, `${fill(post.caption, brand)}\n\n${post.hashtags.join(' ')}\n`);
  if (post.alt) fs.writeFileSync(`${prefix}alt.txt`, `${fill(post.alt, brand)}\n`);
}

// Files are numbered like the pieces in the posting calendar; anything outside it is "extra".
const outputName = (key, post) => `${post?.piece ? String(post.piece).padStart(2, '0') : 'extra'}-${key.replace(/^(reel|carousel)-/, '')}`;

// Your own phone videos: footage/<name>.json next to the video it points to.
function footageJobs() {
  const dir = path.join(ROOT, 'footage');
  const jobs = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'exemplo.json')) {
    const spec = read(path.join(dir, file));
    const video = spec.video && path.join(dir, spec.video);
    if (!video || !fs.existsSync(video)) {
      console.log(`footage/${file}: não achei o vídeo "${spec.video}", pulei.`);
      continue;
    }
    fs.mkdirSync(path.join(ROOT, 'public', 'footage'), { recursive: true });
    fs.copyFileSync(video, path.join(ROOT, 'public', 'footage', path.basename(video)));
    jobs.push({ name: file.replace(/\.json$/, ''), video, spec });
  }
  return jobs;
}

async function main() {
  const filters = process.argv.slice(2);
  const wanted = (id) => !filters.length || filters.some((f) => id.includes(f));
  const brand = read(path.join(ROOT, 'brand.json'));
  const posts = read(path.join(ROOT, 'posts.json'));

  if (!fs.existsSync(path.join(ROOT, 'public', 'screens', 'screens.json'))) capture();
  if (!fs.existsSync(path.join(ROOT, 'public', 'sfx', 'bed.wav'))) writeSounds();
  const footage = wanted('footage') ? footageJobs() : [];
  // Café cards are photographed before bundling, so the bundle includes them.
  const cafes = wanted('cafe') ? await import('./cafes.mjs') : null;
  cafes?.prepareCafes();

  console.log('Preparando o Remotion…');
  const serveUrl = await makeBundle();
  const compositions = await getCompositions(serveUrl, { browserExecutable: browserExecutable() });
  const done = [];

  for (const { id } of compositions.filter((c) => c.id.startsWith('reel-') && wanted(c.id))) {
    const dir = path.join(OUT, 'reels');
    fs.mkdirSync(dir, { recursive: true });
    const name = outputName(id, posts[id]);
    console.log(`Vídeo ${name}`);
    await renderVideo(serveUrl, id, path.join(dir, `${name}.mp4`));
    await renderImage(serveUrl, id, path.join(dir, `${name}.capa.jpg`), { frame: posts[id]?.cover ?? 30 });
    captionFiles(path.join(dir, `${name}.`), posts[id], brand);
    done.push(`reels/${name}.mp4`);
  }

  const started = new Set();
  for (const { id } of compositions.filter((c) => c.id.startsWith('carousel-') && wanted(c.id))) {
    const [, key, n] = /^carousel-(.+)-(\d+)$/.exec(id);
    const post = posts[`carousel-${key}`];
    const name = outputName(`carousel-${key}`, post);
    const dir = path.join(OUT, 'carousels', name);
    if (!started.has(name)) {
      started.add(name);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      captionFiles(path.join(dir, path.sep), post, brand);
      console.log(`Carrossel ${name}`);
    }
    await renderImage(serveUrl, id, path.join(dir, `${n.padStart(2, '0')}.png`));
    done.push(`carousels/${name}/${n.padStart(2, '0')}.png`);
  }

  for (const job of footage) {
    const dir = path.join(OUT, 'footage');
    fs.mkdirSync(dir, { recursive: true });
    const { durationInSeconds } = await getVideoMetadata(job.video);
    const inputProps = {
      video: `footage/${path.basename(job.video)}`, durationInSeconds,
      captions: job.spec.captions ?? [], endCard: job.spec.endCard !== false, title: job.spec.title ?? '',
    };
    console.log(`Vídeo seu: ${job.name}`);
    await renderVideo(serveUrl, 'footage', path.join(dir, `${job.name}.mp4`), inputProps);
    done.push(`footage/${job.name}.mp4`);
  }

  if (cafes) done.push(...await cafes.renderCafes({ serveUrl }));

  console.log(`\nPronto: ${done.length} arquivos em ${OUT}${os.EOL}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
