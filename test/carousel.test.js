import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_SLIDES, parseSlides, slidesFromScript, unfinished } from '../public/carousel-text.js';

const SCRIPT = `Ideia: o passo a passo.
1. A stamp card with no app. Here's the whole thing.
2. Step 1: customers scan the sign on your counter. (placa)
3. Espresso.
4. Step 2: card full? reward ready. (cartão cheio)
5. Café owner? DM [NOME].
Você: nada. Estúdio: tudo.`;

test('a numbered script becomes one block per slide, without the notes to self', () => {
  const slides = parseSlides(slidesFromScript(SCRIPT));
  assert.deepEqual(slides.map((slide) => [slide.head, slide.body, slide.card]), [
    ['A stamp card with no app.', "Here's the whole thing.", ''],
    ['Step 1', 'Customers scan the sign on your counter.', ''],
    ['Espresso.', '', 'Espresso'],
    ['Step 2', 'Card full? reward ready.', 'full'],
    ['Café owner?', 'DM [NOME].', ''],
  ]);
  assert.equal(unfinished(slides), true);
  assert.equal(unfinished(parseSlides(slidesFromScript(SCRIPT, 'Stamp Town'))), false);
  assert.equal(slidesFromScript('Just ideas, no numbered lines.'), '');
});

test('typed slides are split by blank lines and capped', () => {
  const [first, second] = parseSlides('Free coffee\r\nOn your ninth.\r\nCard: reef\r\n\r\n\r\ncartão: cheio');
  assert.deepEqual(first, { head: 'Free coffee', body: 'On your ninth.', card: 'Reef' });
  assert.deepEqual(second, { head: '', body: '', card: 'full' });
  assert.equal(parseSlides('a\n\n'.repeat(14)).length, MAX_SLIDES);
  assert.deepEqual(parseSlides('\n \n'), []);
});
