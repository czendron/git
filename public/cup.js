// A short "Unlocked!" badge over the cup.
function cheer(stage) {
  stage.querySelector('.cup-cheer')?.remove();
  const badge = document.createElement('span');
  badge.className = 'cup-cheer';
  badge.textContent = 'Reward unlocked!';
  badge.addEventListener('animationend', () => badge.remove());
  stage.append(badge);
}

// Swaps the drawn cup on a card for the 3D one, on phones that can show it.
export async function mountCup(card) {
  const stage = card?.querySelector('.cup[data-module]');
  if (!stage) return;
  try {
    const { createCup } = await import(stage.dataset.module);
    const styles = getComputedStyle(card);
    const logo = card.querySelector('.badge img.logo');
    const placeholder = card.querySelector('.badge.placeholder');
    const canvas = stage.querySelector('canvas');
    card.append(canvas); // over the whole card, so confetti isn't cut off
    const controller = createCup(canvas, {
      stage,
      onCelebrate: () => cheer(stage),
      needed: Number(card.dataset.needed),
      stamps: Number(card.dataset.stamps),
      accent: styles.getPropertyValue('--accent').trim(),
      light: styles.getPropertyValue('--card-ink').trim() !== '#ffffff',
      image: logo?.getAttribute('src') ? logo : null,
      initial: (placeholder ?? card.querySelector('.badge .initial'))?.textContent.trim() ?? '',
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
    stage.classList.add('has-3d');
    // A phone can take the 3D away, say after a long time in the background.
    canvas.addEventListener('webglcontextlost', () => stage.classList.remove('has-3d'));
    canvas.addEventListener('webglcontextrestored', () => {
      stage.classList.add('has-3d');
      controller.redraw();
    });
    card.addEventListener('stamps', (event) => controller.set(event.detail.count, { animate: event.detail.animate }));
    card.addEventListener('celebrate', () => controller.celebrate());
  } catch {
    // No 3D on this phone: the drawn cup stays.
  }
}
