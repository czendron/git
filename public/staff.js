import { setBonus, setStamps } from './card-ui.js';
import { readyText } from './shared.js';

const staff = document.getElementById('staff');
const { slug } = staff.dataset;
const $ = (id) => document.getElementById(id);
const video = $('video');
const result = $('result');
const cardElement = result.querySelector('.card');
const codeInput = $('code');
const canvas = document.createElement('canvas');
const context = canvas.getContext('2d', { willReadFrequently: true });

let stream = null;
let cameraRequest = 0;
let card = null;
let lastEventId = null;
let busy = false;

function say(text, { error = false, warn = false, undo = false } = {}) {
  const message = $('message');
  $('message-text').textContent = text;
  $('undo').hidden = !undo;
  message.classList.toggle('error', error);
  message.classList.toggle('warn', warn);
  message.hidden = !text;
}

async function api(action, body) {
  let response;
  try {
    response = await fetch(`/api/s/${slug}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout?.(10000),
    });
  } catch {
    // The request may or may not have arrived, so never suggest just tapping again.
    throw new Error('No connection. Check the Wi-Fi, then find the card again and look at the count before adding.');
  }
  if (response.status === 401) window.location.reload();
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
}

function show(data) {
  const sameCard = card?.token === data.card.token;
  card = data.card;
  lastEventId = data.eventId ?? null;
  $('card-code').textContent = card.code;
  setStamps(cardElement, card.stamps, { animate: sameCard });
  cardElement.querySelector('.card-status').textContent = card.status;
  $('redeem').hidden = !card.rewardReady;
  setBonus(cardElement, card.total, card.ready.map(({ reward }) => readyText(reward, { forStaff: true })));
  $('bonus-actions').replaceChildren(...card.ready.map(({ id, reward }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-reward btn-big block';
    button.dataset.bonus = id;
    button.textContent = `Redeem: ${reward}`;
    return button;
  }));
  $('bonus-actions').hidden = card.ready.length === 0;
  for (const [name, value] of Object.entries(data.stats)) {
    const target = staff.querySelector(`[data-stat="${name}"]`);
    if (target) target.textContent = value;
  }
  $('scan').hidden = true;
  result.hidden = false;
  if (Number.isInteger(card.stampedAgo)) {
    const when = card.stampedAgo ? `${card.stampedAgo} min ago` : 'less than a minute ago';
    say(`Heads up: stamped ${when}.`, { warn: true });
  }
}

// Runs one request at a time, so a double tap can't add two stamps.
async function act(action, body, done) {
  if (busy) return;
  busy = true;
  say('');
  try {
    show(await api(action, body));
    if (done) say(done, { undo: lastEventId !== null });
    window.scrollTo(0, 0);
  } catch (error) {
    say(error.message, { error: true });
  } finally {
    busy = false;
  }
}

function setCamera(on) {
  $('camera').hidden = !on;
  $('cancel').hidden = !on;
  $('start').hidden = on;
}

function stopCamera() {
  cameraRequest += 1;
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  setCamera(false);
}

function scanFrame() {
  if (!stream) return;
  if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth) {
    const scale = Math.min(1, 640 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const found = window.jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
    if (found?.data) {
      stopCamera();
      navigator.vibrate?.(60);
      act('lookup', { card: found.data });
      return;
    }
  }
  requestAnimationFrame(scanFrame);
}

async function startCamera() {
  say('');
  cameraRequest += 1;
  const request = cameraRequest;
  try {
    const opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    // A code may have been typed, or Cancel tapped, while the phone was still opening the camera.
    if (request !== cameraRequest) {
      opened.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = opened;
    video.srcObject = stream;
    setCamera(true);
    await video.play();
    requestAnimationFrame(scanFrame);
  } catch {
    if (request !== cameraRequest) return;
    stopCamera();
    say("Can't use the camera. Allow camera access, or type the card code.", { error: true });
  }
}

$('start').addEventListener('click', startCamera);
$('cancel').addEventListener('click', stopCamera);

function findByCode() {
  const code = codeInput.value.trim();
  if (!code) return;
  stopCamera();
  act('lookup', { card: code });
}

$('manual').addEventListener('submit', (event) => {
  event.preventDefault();
  findByCode();
});

// A full code searches by itself, so there's one tap less.
codeInput.addEventListener('input', () => {
  if (codeInput.value.trim().length === 6) findByCode();
});

for (const button of result.querySelectorAll('[data-add]')) {
  button.addEventListener('click', () => {
    const amount = Number(button.dataset.add);
    act('stamp', { card: card.token, amount }, amount === 1 ? '1 stamp added' : `${amount} stamps added`);
  });
}

$('redeem').addEventListener('click', () => act('redeem', { card: card.token }, 'Reward redeemed'));

$('bonus-actions').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button) act('redeem', { card: card.token, bonusId: Number(button.dataset.bonus) }, 'Reward redeemed');
});

$('undo').addEventListener('click', async () => {
  await act('undo', { eventId: lastEventId });
  if (lastEventId === null) say('Undone');
});

// One tap to the next customer: the camera opens again by itself.
$('next').addEventListener('click', () => {
  card = null;
  lastEventId = null;
  say('');
  codeInput.value = '';
  result.hidden = true;
  $('scan').hidden = false;
  window.scrollTo(0, 0);
  if (navigator.mediaDevices?.getUserMedia) startCamera();
});

const offline = $('offline');
const showConnection = () => {
  offline.hidden = navigator.onLine;
};
window.addEventListener('online', showConnection);
window.addEventListener('offline', showConnection);
showConnection();
