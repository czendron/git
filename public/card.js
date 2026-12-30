// Keeps the customer's card up to date while staff add stamps.
import { setBonus, setStamps } from './card-ui.js';
import { readyText } from './shared.js';

const live = document.getElementById('live-card');
const card = live.querySelector('.card');
const status = card.querySelector('.card-status');
let shown = live.dataset.state;
let total = Number(live.dataset.total);

async function refresh() {
  if (document.hidden) return;
  const response = await fetch(`/api/cards/${live.dataset.token}`).catch(() => null);
  if (!response?.ok) return;
  const latest = await response.json();
  const state = `${latest.stamps}:${latest.total}:${latest.ready.length}`;
  if (state === shown) return;
  const gained = latest.total > total;
  setStamps(card, latest.stamps, { animate: gained });
  setBonus(card, latest.total, latest.ready.map((reward) => readyText(reward)));
  status.textContent = latest.status;
  shown = state;
  total = latest.total;
  if (gained) navigator.vibrate?.(60);
}

setInterval(refresh, 3000);
document.addEventListener('visibilitychange', refresh);

// "Save my card link" uses the phone's share sheet, or copies the address.
const keep = document.getElementById('keep');
keep?.addEventListener('click', async () => {
  const url = window.location.href.split(/[?#]/)[0];
  const note = document.getElementById('keep-note');
  try {
    if (navigator.share) {
      await navigator.share({ title: keep.dataset.title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    note.textContent = 'Link copied. Paste it into a message to yourself.';
  } catch (error) {
    if (error.name !== 'AbortError') note.textContent = `Copy this address and keep it: ${url}`;
  }
});
