import { setBonus, setStamps } from './card-ui.js';
import {
  MAX_BONUS_LEVELS, MAX_STAMPS, MIN_STAMPS, statusText, tagline, themeVars,
} from './shared.js';

document.querySelector('[data-print]')?.addEventListener('click', () => window.print());

for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = 'Copiado';
    } catch {
      button.textContent = 'Copie à mão';
    }
  });
}

// Anything that deletes asks first.
for (const form of document.querySelectorAll('form[data-confirm]')) {
  form.addEventListener('submit', (event) => {
    if (!window.confirm(form.dataset.confirm)) event.preventDefault();
  });
}

// Choosing a spreadsheet file puts its text in the box and imports it.
document.getElementById('csv-file')?.addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const importForm = document.getElementById('import-form');
  importForm.elements.namedItem('csv').value = await file.text();
  document.getElementById('csv-name').textContent = `Importando ${file.name}…`;
  importForm.requestSubmit();
});

document.getElementById('restore-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const restoreForm = event.target;
  const error = document.getElementById('restore-error');
  const [file] = document.getElementById('restore-file').files;
  const button = restoreForm.querySelector('button');
  error.hidden = true;
  button.disabled = true;
  try {
    const response = await fetch('/admin/system/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Confirm': document.getElementById('restore-word').value.trim() },
      body: file,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Algo deu errado. Tente de novo.');
    window.location.assign('/admin/system?restored=1');
  } catch (failure) {
    error.textContent = failure.message;
    error.hidden = false;
    button.disabled = false;
  }
});

// The PIN is stored hashed, so it can only be shown right after it is set.
const pinNote = document.getElementById('pin-note');
if (pinNote) {
  const saved = [['PIN da equipe', `pin:${pinNote.dataset.slug}`], ['PIN do dono', `owner-pin:${pinNote.dataset.slug}`]]
    .flatMap(([label, key]) => {
      const pin = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      return pin ? [`${label}: ${pin}.`] : [];
    });
  if (saved.length) {
    pinNote.textContent = `Salvo. ${saved.join(' ')} Anote agora: não aparece de novo.`;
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
    // The preview shows a card partway through, never fewer stamps than a new card starts with.
    const shown = Math.max(3, Number(field('welcomeStamps').value));
    card.querySelector('.card-status').textContent = statusText(needed, reward, shown);
    badge.querySelector('.initial').textContent = (Array.from(name)[0] || 'C').toUpperCase();
    card.querySelectorAll('.slot:not(.reward)').forEach((slot, i) => {
      slot.hidden = i >= needed;
    });
    setStamps(card, shown);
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
      showError('Não consegui ler essa imagem. Use PNG ou JPG.');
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
    for (const name of ['name', 'reward', 'stampsNeeded', 'bgColor', 'accentColor', 'welcomeStamps']) body[name] = field(name).value;
    if (form.dataset.lead) body.lead = Number(form.dataset.lead);
    try {
      const response = await fetch(form.dataset.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Algo deu errado. Tente de novo.');
      if (pin) sessionStorage.setItem(`pin:${data.slug}`, pin);
      if (ownerPin) sessionStorage.setItem(`owner-pin:${data.slug}`, ownerPin);
      window.location.assign(`/admin/cafes/${data.slug}`);
    } catch (failure) {
      showError(failure.message);
      button.disabled = false;
    }
  });
}
