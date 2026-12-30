// Keeps the customer's card up to date while staff add stamps.
import { setStamps } from './card-ui.js';

const live = document.getElementById('live-card');
const card = live.querySelector('.card');
const status = card.querySelector('.card-status');
let shown = Number(live.dataset.stamps);

async function refresh() {
  if (document.hidden) return;
  const response = await fetch(`/api/cards/${live.dataset.token}`).catch(() => null);
  if (!response?.ok) return;
  const latest = await response.json();
  if (latest.stamps === shown) return;
  const gained = latest.stamps > shown;
  setStamps(card, latest.stamps, { animate: gained });
  status.textContent = latest.status;
  shown = latest.stamps;
  if (gained) navigator.vibrate?.(60);
}

setInterval(refresh, 3000);
document.addEventListener('visibilitychange', refresh);
