import { statusText, tagline, themeVars } from './shared.js';

document.querySelector('[data-print]')?.addEventListener('click', () => window.print());

// The PIN is stored hashed, so it can only be shown right after it is set.
const pinNote = document.getElementById('pin-note');
if (pinNote) {
  const key = `pin:${pinNote.dataset.slug}`;
  const pin = sessionStorage.getItem(key);
  if (pin) {
    pinNote.textContent = `Saved. Staff PIN: ${pin}. Write it down, it won't be shown again.`;
    pinNote.hidden = false;
    sessionStorage.removeItem(key);
  }
}

const form = document.getElementById('cafe-form');
if (form) {
  const field = (name) => form.elements.namedItem(name);
  const preview = document.querySelector('#preview .loyalty-card');
  const logoImage = preview.querySelector('.logo');
  const error = document.getElementById('form-error');
  let logo = '';

  const showError = (text) => {
    error.textContent = text;
    error.hidden = !text;
  };

  function updatePreview() {
    const needed = Math.min(12, Math.max(3, Math.round(Number(field('stampsNeeded').value)) || 8));
    preview.style.cssText = themeVars(field('bgColor').value, field('accentColor').value, needed);
    preview.querySelector('.card-name').textContent = field('name').value || 'Your café';
    preview.querySelector('.card-tagline').textContent = tagline(needed, field('reward').value);
    preview.querySelector('.card-status').textContent = statusText(needed, field('reward').value, 3);
    preview.querySelector('.stamps').replaceChildren(
      ...Array.from({ length: needed }, (_, i) => {
        const stamp = document.createElement('li');
        if (i < 3) stamp.className = 'on';
        return stamp;
      }),
    );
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
      logoImage.src = logo;
      logoImage.hidden = false;
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showError('');
    const button = form.querySelector('button');
    button.disabled = true;
    const pin = field('pin').value.trim();
    const body = { pin, logo };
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
      window.location.assign(`/admin/cafes/${data.slug}`);
    } catch (failure) {
      showError(failure.message);
      button.disabled = false;
    }
  });
}
