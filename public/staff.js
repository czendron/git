const staff = document.getElementById('staff');
const { slug } = staff.dataset;
const $ = (id) => document.getElementById(id);
const video = $('video');
const result = $('result');
const canvas = document.createElement('canvas');
const context = canvas.getContext('2d', { willReadFrequently: true });

let stream = null;
let card = null;
let lastEventId = null;
let busy = false;

function say(text, isError = false) {
  const message = $('message');
  message.textContent = text;
  message.classList.toggle('error', isError);
  message.hidden = !text;
}

async function api(action, body) {
  const response = await fetch(`/api/s/${slug}/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.status === 401) window.location.reload();
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
}

function show(data) {
  card = data.card;
  lastEventId = data.eventId ?? null;
  $('card-code').textContent = card.code;
  result.querySelectorAll('.stamps li').forEach((stamp, i) => stamp.classList.toggle('on', i < card.stamps));
  result.querySelector('.card-status').textContent = card.status;
  $('redeem').hidden = !card.rewardReady;
  $('undo').hidden = lastEventId === null;
  for (const [name, value] of Object.entries(data.stats)) {
    const target = staff.querySelector(`[data-stat="${name}"]`);
    if (target) target.textContent = value;
  }
  $('scan').hidden = true;
  result.hidden = false;
}

// Runs one request at a time, so a double tap can't add two stamps.
async function act(action, body, done) {
  if (busy) return;
  busy = true;
  say('');
  try {
    show(await api(action, body));
    if (done) say(done);
  } catch (error) {
    say(error.message, true);
  } finally {
    busy = false;
  }
}

function stopCamera() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  video.hidden = true;
  $('start').hidden = false;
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
      act('lookup', { card: found.data });
      return;
    }
  }
  requestAnimationFrame(scanFrame);
}

$('start').addEventListener('click', async () => {
  say('');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = stream;
    video.hidden = false;
    $('start').hidden = true;
    await video.play();
    requestAnimationFrame(scanFrame);
  } catch {
    stopCamera();
    say("Can't use the camera. Allow camera access, or type the card code.", true);
  }
});

$('manual').addEventListener('submit', (event) => {
  event.preventDefault();
  stopCamera();
  act('lookup', { card: $('code').value });
});

for (const button of result.querySelectorAll('[data-add]')) {
  button.addEventListener('click', () => {
    const amount = Number(button.dataset.add);
    act('stamp', { card: card.token, amount }, amount === 1 ? '1 stamp added' : `${amount} stamps added`);
  });
}

$('redeem').addEventListener('click', () => act('redeem', { card: card.token }, 'Reward redeemed'));
$('undo').addEventListener('click', () => act('undo', { eventId: lastEventId }, 'Undone'));

$('next').addEventListener('click', () => {
  card = null;
  lastEventId = null;
  say('');
  $('code').value = '';
  result.hidden = true;
  $('scan').hidden = false;
});
