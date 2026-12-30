// Keeps the customer's card up to date while staff add stamps.
import { setBonus, setStamps } from './card-ui.js';
import { mountCup } from './cup.js';
import { readyText } from './shared.js';

const live = document.getElementById('live-card');
const card = live.querySelector('.card');
const status = card.querySelector('.card-status');
let shown = live.dataset.state;
let total = Number(live.dataset.total);
let ready = Number(shown.split(':')[2]);

mountCup(card);

async function refresh() {
  if (document.hidden) return;
  const response = await fetch(`/api/cards/${live.dataset.token}`).catch(() => null);
  if (!response?.ok) return;
  const latest = await response.json();
  const state = `${latest.stamps}:${latest.total}:${latest.ready.length}`;
  if (state === shown) return;
  const gained = latest.total > total;
  setStamps(card, latest.stamps, { animate: gained });
  // The bigger rewards sit below the QR code, outside the card itself.
  setBonus(document, latest.total, latest.ready.map((reward) => readyText(reward)));
  status.textContent = latest.status;
  if (latest.ready.length > ready) card.dispatchEvent(new CustomEvent('celebrate'));
  shown = state;
  total = latest.total;
  ready = latest.ready.length;
  if (gained) navigator.vibrate?.(60);
}

setInterval(refresh, 3000);
document.addEventListener('visibilitychange', refresh);
