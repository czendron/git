// The try-it card on the home page. Nothing is saved.
import { setStamps } from './card-ui.js';
import { mountCup } from './cup.js';
import { statusText } from './shared.js';

const demo = document.getElementById('demo');
const card = demo.querySelector('.card');
const button = document.getElementById('demo-stamp');
const note = document.getElementById('demo-note');
const needed = Number(card.dataset.needed);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
let stamps = Number(card.dataset.stamps);

mountCup(card);

button.addEventListener('click', () => {
  stamps = stamps >= needed ? 0 : stamps + 1;
  setStamps(card, stamps, { animate: stamps > 0 });
  card.querySelector('.card-status').textContent = statusText(needed, card.dataset.reward, stamps);
  button.textContent = stamps >= needed ? 'Start again' : 'Add a stamp';
  note.textContent = stamps >= needed ? 'Reward unlocked' : 'Stamp added';
  // The 3D cup announces a full card itself.
  note.hidden = stamps === 0 || (stamps >= needed && Boolean(card.querySelector('.cup.has-3d')) && !calm.matches);
  // Restarts the little pop each time.
  note.classList.remove('pop');
  void note.offsetWidth;
  note.classList.add('pop');
});
