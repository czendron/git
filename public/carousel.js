// Draws carousel slides on the phone and saves them into the post. Nothing is sent anywhere else.
import { COLOUR_PRESETS, inkFor, STAMP_ART, statusText, tagline } from './shared.js';
import { parseSlides, slidesFromScript, unfinished } from './carousel-text.js';

const WIDTH = 1080;
const MARGIN = 96;
const INNER = WIDTH - 2 * MARGIN;
const FONT = '"Schibsted Grotesk", system-ui, sans-serif';
const TILT = [-9, 7, -4, 11, -6, 3, -11, 8, -2, 9];

const THEMES = {
  orange: { bg: '#ff5a1f', ink: '#17110d', soft: '#2e1509', disc: '#17110d', cup: '#ff5a1f' },
  cream: { bg: '#fbf5ef', ink: '#17110d', soft: '#5b514b', disc: '#ff5a1f', cup: '#17110d' },
  ink: { bg: '#17110d', ink: '#fdf6f0', soft: '#d6ccc5', disc: '#ff5a1f', cup: '#17110d' },
};

// "Mixed" is an orange cover, a dark last slide and light ones between.
const themeFor = (choice, i, total) => THEMES[choice] ?? THEMES[i === 0 ? 'orange' : i === total - 1 ? 'ink' : 'cream'];

// A word too long for a line (a web address, say) is cut where it reaches the edge.
function pieces(ctx, word, width) {
  const parts = [];
  let part = '';
  for (const letter of word) {
    if (part && ctx.measureText(part + letter).width > width) {
      parts.push(part);
      part = '';
    }
    part += letter;
  }
  return [...parts, part];
}

function wrap(ctx, text, width) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean).flatMap((long) => pieces(ctx, long, width))) {
      const longer = line ? `${line} ${word}` : word;
      if (!line || ctx.measureText(longer).width <= width) {
        line = longer;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

// The largest size at which the words fit the space.
function fit(ctx, text, { weight, max, min, height, leading }) {
  for (let size = max; ; size -= 4) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const lines = wrap(ctx, text, INNER);
    // Smaller letters are better than a word cut in two.
    const cut = text.split(/\s+/).some((word) => ctx.measureText(word).width > INNER);
    if (size <= min || (!cut && lines.length * size * leading <= height)) {
      return { lines, size, weight, leading, height: lines.length * size * leading };
    }
  }
}

function write(ctx, block, y, colour) {
  ctx.fillStyle = colour;
  ctx.font = `${block.weight} ${block.size}px ${FONT}`;
  block.lines.forEach((line, i) => ctx.fillText(line, MARGIN, y + block.size * 0.82 + i * block.size * block.leading));
}

function circle(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
}

// The same hand-pressed stamp as on the card.
function pressed(ctx, x, y, size, index, disc, cup) {
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate((TILT[index % TILT.length] * Math.PI) / 180);
  ctx.scale(size / 44, size / 44);
  ctx.translate(-24, -24);
  ctx.fillStyle = disc;
  ctx.fill(new Path2D(STAMP_ART.discs[index % STAMP_ART.discs.length]));
  ctx.strokeStyle = cup;
  ctx.fillStyle = cup;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([1.6, 3]);
  circle(ctx, 24, 24, 17.5);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  ctx.fill(new Path2D(STAMP_ART.cup));
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D(STAMP_ART.handle));
  ctx.stroke(new Path2D(STAMP_ART.steam));
  ctx.restore();
}

function waiting(ctx, x, y, size, label, colour) {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = Math.max(3, size / 28);
  ctx.setLineDash([size / 8, size / 11]);
  circle(ctx, x + size / 2, y + size / 2, size / 2 - ctx.lineWidth);
  ctx.stroke();
  ctx.globalAlpha = 0.65;
  ctx.font = `700 ${Math.round(size * 0.34)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + size / 2, y + size / 2 + size * 0.03);
  ctx.restore();
}

function reward(ctx, x, y, size, ready, ink, disc, cup) {
  ctx.save();
  circle(ctx, x + size / 2, y + size / 2, size / 2 - size / 24);
  if (ready) {
    ctx.fillStyle = disc;
    ctx.fill();
  } else {
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = Math.max(3, size / 28);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.translate(x + size * 0.17, y + size * 0.17);
  ctx.scale((size * 0.66) / 48, (size * 0.66) / 48);
  ctx.strokeStyle = ready ? cup : ink;
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(STAMP_ART.gift));
  ctx.restore();
}

const CARD = { width: 888, height: 544 };

// A café's card in one of the preset colours, as it looks on a customer's phone.
function card(ctx, which, x, y, width) {
  const colour = COLOUR_PRESETS.find((preset) => preset.name === which) ?? COLOUR_PRESETS[0];
  const full = which === 'full';
  const stamps = full ? 8 : 3;
  const ink = inkFor(colour.bg);
  const cup = inkFor(colour.accent);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width / CARD.width, width / CARD.width);
  ctx.fillStyle = colour.bg;
  ctx.beginPath();
  ctx.roundRect(0, 0, CARD.width, CARD.height, 48);
  ctx.fill();

  ctx.fillStyle = colour.accent;
  circle(ctx, 108, 104, 52);
  ctx.fill();
  ctx.fillStyle = cup;
  ctx.textAlign = 'center';
  ctx.font = `900 56px ${FONT}`;
  ctx.fillText('Y', 108, 124);
  ctx.textAlign = 'left';
  ctx.fillStyle = ink;
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText('Your café', 188, 98);
  ctx.globalAlpha = 0.85;
  ctx.font = `500 31px ${FONT}`;
  ctx.fillText(tagline(8, 'a free coffee'), 188, 142);
  ctx.globalAlpha = 1;

  const size = 112;
  const gap = (CARD.width - 2 * 60 - 5 * size) / 4;
  for (let i = 0; i < 9; i += 1) {
    const cx = 60 + (i % 5) * (size + gap);
    const cy = 196 + Math.floor(i / 5) * (size + 30);
    if (i === 8) reward(ctx, cx, cy, size, full, ink, colour.accent, cup);
    else if (i < stamps) pressed(ctx, cx, cy, size, i, colour.accent, cup);
    else waiting(ctx, cx, cy, size, String(i + 1), ink);
  }
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = `800 36px ${FONT}`;
  ctx.fillText(full ? 'Reward ready!' : statusText(8, 'a free coffee', stamps), CARD.width / 2, 508);
  ctx.restore();
}

export function drawSlide(canvas, slide, { index, total, theme, brand, height }) {
  canvas.width = WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, WIDTH, height);

  // Stories have the profile name on top and the reply box below, so those strips stay empty.
  const tall = height > 1400;
  const edge = tall ? 250 : MARGIN;
  ctx.fillStyle = theme.ink;
  ctx.font = `800 38px ${FONT}`;
  if (brand) ctx.fillText(brand, MARGIN, edge + 30);
  if (total > 1) {
    ctx.fillStyle = theme.soft;
    ctx.font = `700 32px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${index + 1}/${total}`, WIDTH - MARGIN, edge + 30);
    ctx.textAlign = 'left';
  }

  // Swiping fills a stamp card along the bottom, with the reward on the last slide.
  const dot = total > 1 ? Math.min(78, (INNER - (total - 1) * 16) / total) : 0;
  const top = edge + 84;
  const bottom = height - edge - (dot ? dot + 56 : 0);
  const head = slide.head && fit(ctx, slide.head, {
    weight: 800, max: index === 0 ? 128 : 108, min: 52, leading: 1.05, height: slide.card ? 300 : 560,
  });
  const body = slide.body && fit(ctx, slide.body, {
    weight: 500, max: 50, min: 32, leading: 1.34, height: slide.card ? 180 : tall ? 620 : 380,
  });
  const words = (head ? head.height : 0) + (body ? body.height + 40 : 0);
  const room = bottom - top;
  const cardWidth = slide.card ? Math.min(INNER, ((room - words - 56) * CARD.width) / CARD.height) : 0;
  const cardHeight = cardWidth >= 360 ? (cardWidth * CARD.height) / CARD.width : 0;
  const used = words + (cardHeight ? cardHeight + 56 : 0);
  // A little above the middle reads better than dead centre.
  let y = top + Math.max(0, (room - used) * 0.42);
  if (head) {
    write(ctx, head, y, theme.ink);
    y += head.height;
  }
  if (body) {
    y += 40;
    write(ctx, body, y, theme.soft);
    y += body.height;
  }
  if (cardHeight) card(ctx, slide.card, MARGIN + (INNER - cardWidth) / 2, y + 56, cardWidth);

  if (!dot) return;
  for (let i = 0; i < total; i += 1) {
    const x = MARGIN + i * (dot + 16);
    const dy = height - edge - dot;
    if (i === total - 1) reward(ctx, x, dy, dot, index === i, theme.ink, theme.disc, theme.cup);
    else if (i <= index) pressed(ctx, x, dy, dot, i, theme.disc, theme.cup);
    else waiting(ctx, x, dy, dot, String(i + 1), theme.ink);
  }
}

const maker = document.getElementById('maker');
if (maker) {
  const textarea = document.getElementById('maker-text');
  const colours = document.getElementById('maker-theme');
  const list = document.getElementById('maker-slides');
  const status = document.getElementById('maker-status');
  const save = document.getElementById('maker-save');
  const { post, url, brand, format, script } = maker.dataset;
  const key = `maker-${post}`;
  // What was typed stays on this phone until it is saved as images.
  const remember = {
    get: () => {
      try { return window.localStorage.getItem(key); } catch { return null; }
    },
    set: (value) => {
      try { window.localStorage.setItem(key, value); } catch { /* private browsing */ }
    },
  };
  textarea.value = remember.get() ?? slidesFromScript(script, brand);
  let shown = false;

  async function preview() {
    await Promise.all([500, 700, 800, 900].map((weight) => document.fonts.load(`${weight} 64px "Schibsted Grotesk"`)));
    const slides = parseSlides(textarea.value);
    const height = format === 'story' ? 1920 : 1350;
    list.replaceChildren(...slides.map((slide, index) => {
      const canvas = document.createElement('canvas');
      drawSlide(canvas, slide, {
        index, total: slides.length, theme: themeFor(colours.value, index, slides.length), brand, height,
      });
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Tela ${index + 1}: ${slide.head}`);
      return canvas;
    }));
    shown = true;
    save.hidden = slides.length === 0;
    if (!slides.length) status.textContent = 'Escreva o texto de pelo menos uma tela.';
    else if (unfinished(slides)) status.textContent = 'Ainda há um campo entre [colchetes], como [NOME]. Troque antes de salvar.';
    else status.textContent = `${slides.length} ${slides.length === 1 ? 'tela' : 'telas'}. Confira e salve no post.`;
  }

  let pending;
  textarea.addEventListener('input', () => {
    remember.set(textarea.value);
    clearTimeout(pending);
    if (shown) pending = setTimeout(preview, 500);
  });
  colours.addEventListener('change', () => shown && preview());
  document.getElementById('maker-preview').addEventListener('click', preview);

  save.addEventListener('click', async () => {
    await preview();
    if (unfinished(parseSlides(textarea.value))) return;
    save.disabled = true;
    try {
      const canvases = [...list.querySelectorAll('canvas')];
      for (const [i, canvas] of canvases.entries()) {
        status.textContent = `Salvando ${i + 1} de ${canvases.length}…`;
        const image = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': `tela-${String(i + 1).padStart(2, '0')}.png` },
          body: image,
        });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Não deu certo.');
      }
      // The new images are in, so the ones made before can go.
      for (const id of JSON.parse(maker.dataset.old)) {
        await fetch(`${url}/${id}/delete`, { method: 'POST', redirect: 'manual' });
      }
      window.location.assign(`/admin/posts/${post}?saved=1`);
    } catch (failure) {
      status.textContent = failure.message;
      save.disabled = false;
    }
  });
}
