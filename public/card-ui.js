// Updates a stamp card that is already on the page.
export function setStamps(card, count, { animate = false } = {}) {
  const needed = Number(card.dataset.needed);
  card.querySelectorAll('.slot:not(.reward)').forEach((slot, i) => {
    const on = i < count;
    slot.classList.toggle('fresh', animate && on && !slot.classList.contains('on'));
    slot.classList.toggle('on', on);
  });
  card.querySelector('.slot.reward').classList.toggle('ready', count >= needed);
  card.querySelector('.stamps').setAttribute('aria-label', `${Math.min(count, needed)} of ${needed} stamps`);
  card.dataset.stamps = count;
  const cup = card.querySelector('.cup');
  if (cup) {
    cup.style.setProperty('--level', Math.min(count / needed, 1));
    cup.classList.toggle('full', count >= needed);
  }
  card.dispatchEvent(new CustomEvent('stamps', { detail: { count, animate } }));
}

// Updates the bigger rewards under the stamps: progress, and anything waiting to be claimed.
export function setBonus(card, total, readyLines) {
  for (const row of card.querySelectorAll('.levels li')) {
    const every = Number(row.dataset.every);
    row.style.setProperty('--done', (total % every) / every);
    row.querySelector('.count').textContent = `${total % every} of ${every}`;
  }
  const list = card.querySelector('.prizes-ready');
  list.replaceChildren(...readyLines.map((line) => {
    const item = document.createElement('li');
    item.textContent = line;
    return item;
  }));
  list.hidden = readyLines.length === 0;
}
