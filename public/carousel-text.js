// Turns a post script into slide text, and slide text into slides. No page code here, so it can be tested.
import { COLOUR_PRESETS } from './shared.js';

export const MAX_SLIDES = 10;

// "cheio" or "full" shows a finished card; a colour name shows that card.
function cardName(value) {
  const wanted = value.trim().toLowerCase();
  if (wanted === 'cheio' || wanted === 'full') return 'full';
  return COLOUR_PRESETS.find((preset) => preset.name.toLowerCase() === wanted)?.name ?? '';
}

// Numbered lines ("1. Headline. More words. (note to self)") become one block per slide.
export function slidesFromScript(script = '', brand = '') {
  const blocks = [];
  for (const line of script.split('\n')) {
    const item = /^\s*\d{1,2}[.)]\s+(.+)$/.exec(line);
    if (!item) continue;
    const full = /\([^)]*cheio[^)]*\)/i.test(item[1]);
    let words = item[1].replace(/\s*\([^)]*\)/g, '').trim();
    if (brand) words = words.replaceAll('[NOME]', brand);
    if (!words) continue;
    let head = words;
    let body = '';
    const step = /^(Step \d+):\s*(.+)$/i.exec(words);
    const sentence = /^(.+?[.?!])\s+(.+)$/.exec(words);
    if (step) [, head, body] = step;
    else if (sentence) [, head, body] = sentence;
    if (body) body = body[0].toUpperCase() + body.slice(1);
    const card = full ? 'cheio' : cardName(head.replace(/[.?!]+$/, ''));
    blocks.push([head, body, card && `cartão: ${card}`].filter(Boolean).join('\n'));
    if (blocks.length === MAX_SLIDES) break;
  }
  return blocks.join('\n\n');
}

// One block per slide, split by blank lines. The first line of a block is its headline.
export function parseSlides(text = '') {
  return text.replace(/\r/g, '').split(/\n\s*\n/).map((block) => {
    let card = '';
    const lines = block.split('\n').map((line) => line.trim()).filter((line) => {
      const directive = /^(?:cart[aã]o|card)\s*:\s*(.+)$/i.exec(line);
      if (directive) card = cardName(directive[1]) || card;
      return line && !directive;
    });
    return { head: lines[0] ?? '', body: lines.slice(1).join('\n'), card };
  }).filter((slide) => slide.head || slide.card).slice(0, MAX_SLIDES);
}

// Something like [NOME] still to be filled in.
export const unfinished = (slides) => slides.some(({ head, body }) => /\[[^\]]*\]/.test(`${head}\n${body}`));
