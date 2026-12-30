// The try-it card on the home page. Nothing is saved.
import { setStamps } from './card-ui.js';
import { statusText } from './shared.js';

const demo = document.getElementById('demo');
const card = demo.querySelector('.card');
const button = document.getElementById('demo-stamp');
const note = document.getElementById('demo-note');
const needed = Number(card.dataset.needed);
let stamps = card.querySelectorAll('.slot.on').length;

button.addEventListener('click', () => {
  stamps = stamps >= needed ? 0 : stamps + 1;
  setStamps(card, stamps, { animate: true });
  card.querySelector('.card-status').textContent = statusText(needed, card.dataset.reward, stamps);
  button.textContent = stamps >= needed ? 'Start again' : 'Add a stamp';
  note.textContent = stamps >= needed ? 'Reward unlocked' : 'Stamp added';
  note.hidden = stamps === 0;
  // Restarts the little pop each time.
  note.classList.remove('pop');
  void note.offsetWidth;
  note.classList.add('pop');
});
