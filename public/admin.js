import { setBonus, setStamps } from './card-ui.js';
import {
  MAX_BONUS_LEVELS, MAX_STAMPS, MIN_STAMPS, statusText, tagline, themeVars,
} from './shared.js';

document.querySelector('[data-print]')?.addEventListener('click', () => window.print());

for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Copy it by hand';
    }
  });
}

// The PIN is stored hashed, so it can only be shown right after it is set.
const pinNote = document.getElementById('pin-note');
if (pinNote) {
  const saved = [['Staff PIN', `pin:${pinNote.dataset.slug}`], ['Owner PIN', `owner-pin:${pinNote.dataset.slug}`]]
    .flatMap(([label, key]) => {
      const pin = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      return pin ? [`${label}: ${pin}.`] : [];
    });
  if (saved.length) {
    pinNote.textContent = `Saved. ${saved.join(' ')} Write it down, it won't be shown again.`;
    pinNote.hidden = false;
  }
}

const form = document.getElementById('cafe-form');
if (form) {
  const field = (name) => form.elements.namedItem(name);
  const card = document.querySelector('#preview .card');
  const badge = card.querySelector('.badge');
  const error = document.getElementById('form-error');
  const swatches = [...form.querySelectorAll('.swatch')];
  let logo = '';

  const showError = (text) => {
    error.textContent = text;
    error.hidden = !text;
  };

  const bonusRows = () => Array.from({ length: MAX_BONUS_LEVELS }, (_, i) =>
    ({ stamps: field(`bonusStamps${i}`).value.trim(), reward: field(`bonusReward${i}`).value.trim() }));

  // Draws the bigger rewards under the preview card as they are typed.
  function previewBonus() {
    const list = card.querySelector('.levels');
    const levels = bonusRows().filter(({ stamps, reward }) => Number(stamps) > 0 && reward)
      .sort((a, b) => a.stamps - b.stamps);
    list.replaceChildren(...levels.map(({ stamps, reward }) => {
      const row = document.createElement('li');
      row.dataset.every = stamps;
      for (const [name, text] of [['prize', reward], ['count', ''], ['bar', '']]) {
        const part = document.createElement('span');
        part.className = name;
        part.textContent = text;
        row.append(part);
      }
      return row;
    }));
    list.hidden = levels.length === 0;
    setBonus(card, 3, []);
  }

  function updatePreview() {
    const needed = Math.min(MAX_STAMPS, Math.max(MIN_STAMPS, Math.round(Number(field('stampsNeeded').value)) || 8));
    const name = field('name').value.trim();
    const reward = field('reward').value;
    const bg = field('bgColor').value;
    const accent = field('accentColor').value;

    card.style.cssText = themeVars(bg, accent, needed);
    card.dataset.needed = needed;
    card.querySelector('.card-name').textContent = name || 'Your café';
    card.querySelector('.card-tagline').textContent = tagline(needed, reward);
    card.querySelector('.card-status').textContent = statusText(needed, reward, 3);
    badge.querySelector('.initial').textContent = (Array.from(name)[0] || 'C').toUpperCase();
    card.querySelectorAll('.slot:not(.reward)').forEach((slot, i) => {
      slot.hidden = i >= needed;
    });
    setStamps(card, 3);
    previewBonus();
    const sharing = field('customerDetails').checked;
    document.getElementById('owner-pin').hidden = !sharing;
    field('ownerPin').disabled = !sharing;
    for (const swatch of swatches) {
      swatch.setAttribute('aria-pressed', swatch.dataset.bg === bg && swatch.dataset.accent === accent);
    }
  }

  // Shrinks the chosen image and converts it to PNG before upload.
  async function toPng(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  }

  form.addEventListener('input', updatePreview);

  form.addEventListener('click', (event) => {
    const button = event.target.closest('button[type="button"]');
    if (!button) return;
    if (button.dataset.step) {
      const input = field('stampsNeeded');
      input.value = Math.min(MAX_STAMPS, Math.max(MIN_STAMPS, (Number(input.value) || 8) + Number(button.dataset.step)));
    } else if (button.dataset.reward) {
      field('reward').value = button.dataset.reward;
    } else if (button.dataset.bg) {
      field('bgColor').value = button.dataset.bg;
      field('accentColor').value = button.dataset.accent;
    }
    updatePreview();
  });

  field('logo').addEventListener('change', async () => {
    const [file] = field('logo').files;
    showError('');
    try {
      logo = file ? await toPng(file) : '';
    } catch {
      logo = '';
      showError('That image could not be read. Use a PNG or JPG.');
    }
    if (logo) {
      const image = badge.querySelector('.logo');
      image.src = logo;
      image.hidden = false;
      badge.querySelector('.initial').hidden = true;
      badge.classList.remove('monogram');
      document.getElementById('logo-name').textContent = file.name;
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showError('');
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    const pin = field('pin').value.trim();
    const customerDetails = field('customerDetails').checked;
    const ownerPin = customerDetails ? field('ownerPin').value.trim() : '';
    const body = { pin, logo, customerDetails, ownerPin, bonus: bonusRows() };
    for (const name of ['name', 'reward', 'stampsNeeded', 'bgColor', 'accentColor']) body[name] = field(name).value;
    try {
      const response = await fetch(form.dataset.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
      if (pin) sessionStorage.setItem(`pin:${data.slug}`, pin);
      if (ownerPin) sessionStorage.setItem(`owner-pin:${data.slug}`, ownerPin);
      window.location.assign(`/admin/cafes/${data.slug}`);
    } catch (failure) {
      showError(failure.message);
      button.disabled = false;
    }
  });
}
