// Keeps the customer's card up to date while staff add stamps.
const live = document.getElementById('live-card');
const stamps = [...live.querySelectorAll('.stamps li')];
const status = live.querySelector('.card-status');
let shown = Number(live.dataset.stamps);

async function refresh() {
  if (document.hidden) return;
  const response = await fetch(`/api/cards/${live.dataset.token}`).catch(() => null);
  if (!response?.ok) return;
  const card = await response.json();
  if (card.stamps === shown) return;
  stamps.forEach((stamp, i) => stamp.classList.toggle('on', i < card.stamps));
  status.textContent = card.status;
  shown = card.stamps;
}

setInterval(refresh, 3000);
document.addEventListener('visibilitychange', refresh);
