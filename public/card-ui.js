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
}
