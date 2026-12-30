import { MAX_BONUS_LEVELS, MAX_BONUS_STAMPS, MAX_STAMPS, MIN_STAMPS } from '../public/shared.js';
import { verifyPin } from './auth.js';
import { POST_FORMATS, safeNumber } from './content.js';
import { isDay } from './dates.js';
import { LEAD_STATUSES, PRIORITIES } from './sales.js';

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_LOGO_BYTES = 1_000_000;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

const GOOGLE_HOST = /^(?:(?:www\.|search\.|maps\.)?google\.com(?:\.au)?|g\.page|g\.co|maps\.app\.goo\.gl)$/;
function isGoogleLink(value) {
  if (value.length > 300 || !URL.canParse(value)) return false;
  const { protocol, hostname, username, password } = new URL(value);
  return protocol === 'https:' && GOOGLE_HOST.test(hostname) && !username && !password;
}

// Rows of "every N stamps, a bigger reward". Empty rows are ignored.
function parseBonus(input, stampsNeeded, errors) {
  const levels = (Array.isArray(input) ? input : [])
    .map((level) => ({ stamps: Number(level?.stamps), reward: text(level?.reward), filled: Boolean(level?.stamps) }))
    .filter((level) => level.filled || level.reward);
  if (levels.length > MAX_BONUS_LEVELS) errors.push(`São no máximo ${MAX_BONUS_LEVELS} prêmios maiores.`);
  if (levels.some(({ stamps }) => !Number.isInteger(stamps) || stamps <= stampsNeeded || stamps > MAX_BONUS_STAMPS)) {
    errors.push(`Cada prêmio maior precisa de um número acima do tamanho do cartão, até ${MAX_BONUS_STAMPS}.`);
  }
  if (levels.some(({ reward }) => !reward || reward.length > 60)) {
    errors.push('Escreva o prêmio de cada prêmio maior (até 60 letras).');
  }
  if (new Set(levels.map(({ stamps }) => stamps)).size !== levels.length) {
    errors.push('Cada prêmio maior precisa de um número diferente.');
  }
  return levels.map(({ stamps, reward }) => ({ stamps, reward })).sort((a, b) => a.stamps - b.stamps);
}

export function parseDetails(body = {}) {
  const name = text(body.name);
  const email = text(body.email);
  let error = '';
  if (!name || name.length > 60) error = 'Enter your name (up to 60 characters).';
  else if (email && (email.length > 120 || !EMAIL.test(email))) error = 'That email address does not look right.';
  else if (body.consent !== 'yes') error = 'Tick the box if you are happy to share your details.';
  return { error, value: { name, email } };
}

// "current" is the café being edited, or null for a new one.
export function parseCafeInput(body = {}, { current }) {
  const isNew = !current;
  const errors = [];
  const name = text(body.name);
  const reward = text(body.reward);
  const stampsNeeded = Number(body.stampsNeeded);
  const bgColor = text(body.bgColor);
  const accentColor = text(body.accentColor);
  const pin = text(body.pin);

  if (!name || name.length > 50) errors.push('Escreva o nome do café (até 50 letras).');
  if (!reward || reward.length > 60) errors.push('Escreva o prêmio (até 60 letras).');
  if (!Number.isInteger(stampsNeeded) || stampsNeeded < MIN_STAMPS || stampsNeeded > MAX_STAMPS) {
    errors.push(`O cartão precisa ter de ${MIN_STAMPS} a ${MAX_STAMPS} carimbos.`);
  }
  if (!HEX_COLOUR.test(bgColor) || !HEX_COLOUR.test(accentColor)) errors.push('Escolha as duas cores.');
  if ((isNew || pin) && !/^[0-9]{6,8}$/.test(pin)) errors.push('O PIN da equipe precisa ter de 6 a 8 números.');

  const bonus = parseBonus(body.bonus, stampsNeeded, errors);
  const customerDetails = body.customerDetails === true;
  const ownerPin = customerDetails ? text(body.ownerPin) : '';
  if (ownerPin && !/^[0-9]{6,10}$/.test(ownerPin)) errors.push('O PIN do dono precisa ter de 6 a 10 números.');
  if (customerDetails && !ownerPin && !current?.owner_pin_hash) errors.push('Crie um PIN do dono para a lista de clientes.');
  // The staff PIN must never open the owner's page.
  let samePin = Boolean(ownerPin) && ownerPin === pin;
  if (ownerPin && !pin && current) samePin = verifyPin(ownerPin, current.pin_hash);
  if (!ownerPin && pin && current?.owner_pin_hash) samePin = verifyPin(pin, current.owner_pin_hash);
  if (samePin) errors.push('O PIN do dono e o da equipe precisam ser diferentes.');

  const welcomeStamps = Number(body.welcomeStamps ?? 0);
  if (!Number.isInteger(welcomeStamps) || welcomeStamps < 0 || welcomeStamps > 3) {
    errors.push('Os carimbos de boas-vindas vão de 0 a 3.');
  } else if (welcomeStamps >= stampsNeeded) {
    errors.push('Os carimbos de boas-vindas precisam ser menos que o total do cartão.');
  }

  const giftRepeats = welcomeStamps > 0 && body.giftRepeats === true;
  const cardNote = text(body.cardNote);
  if (cardNote.length > 90) errors.push('O recado do cartão tem no máximo 90 letras.');
  const reviewUrl = text(body.reviewUrl);
  if (reviewUrl && !isGoogleLink(reviewUrl)) {
    errors.push('O link de avaliação precisa ser um endereço do Google começando com https:// (ex.: https://g.page/r/...).');
  }

  let logo;
  if (body.logo) {
    const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(text(body.logo));
    const bytes = match && Buffer.from(match[1], 'base64');
    if (!bytes || bytes.length > MAX_LOGO_BYTES || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
      errors.push('Não consegui ler o logo. Tente um PNG ou JPG menor.');
    } else {
      logo = bytes;
    }
  }

  const value = {
    name, reward, stampsNeeded, bgColor, accentColor, pin, logo, bonus, customerDetails, ownerPin, welcomeStamps,
    giftRepeats, cardNote, reviewUrl,
  };
  return { errors, value };
}

// ---- Sales ----

const oneOf = (value, list, fallback) => (list.includes(value) ? value : fallback);

// "15", "15.5" or "A$15.00" to cents. Empty stays empty; anything else is not a price.
export function toCents(value) {
  const cleaned = text(value).replace(/^(A\$|\$)\s*/i, '').replace(',', '.');
  if (!cleaned) return null;
  return /^\d{1,5}(\.\d{1,2})?$/.test(cleaned) ? Math.round(Number(cleaned) * 100) : NaN;
}

const LEAD_TEXT = {
  name: 80, area: 40, address: 160, contact: 80, phone: 30, email: 120, current_program: 80, next_step: 200,
};

export function parseLead(body = {}) {
  const errors = [];
  const value = {};
  for (const [field, max] of Object.entries(LEAD_TEXT)) {
    value[field] = text(body[field]).slice(0, max);
  }
  if (!value.name) errors.push('Escreva o nome do café.');
  if (value.email && !EMAIL.test(value.email)) errors.push('Esse e-mail parece errado.');
  value.status = oneOf(body.status, LEAD_STATUSES, 'to_visit');
  value.priority = oneOf(body.priority, PRIORITIES, 'B');
  value.can_message = body.can_message ? 1 : 0;
  for (const field of ['next_date', 'trial_ends']) {
    value[field] = text(body[field]);
    if (value[field] && !isDay(value[field])) errors.push('Uma das datas está errada.');
  }
  value.price_cents = toCents(body.price);
  if (Number.isNaN(value.price_cents)) errors.push('Escreva o preço só com números, como 15 ou 15,50.');
  return { errors, value };
}

// Browsers send text boxes with Windows line breaks.
const lines = (value) => text(value).replace(/\r\n?/g, '\n');

const POST_TEXT = { number: 10, title: 120, caption: 3000, hashtags: 300, notes: 5000 };

export function parsePost(body = {}) {
  const errors = [];
  const value = {};
  for (const [field, max] of Object.entries(POST_TEXT)) value[field] = lines(body[field]).slice(0, max);
  value.number = safeNumber(value.number);
  value.format = oneOf(body.format, POST_FORMATS, 'reel');
  value.day = text(body.day);
  if (!value.title) errors.push('Dê um título ao post.');
  if (value.day && !isDay(value.day)) errors.push('A data está errada.');
  return { errors, value };
}

export const PAYMENT_METHODS = ['transfer', 'card', 'cash', 'other'];

export function parsePayment(body = {}, today) {
  const errors = [];
  const amountCents = toCents(body.amount);
  const months = Number(body.months);
  const paidOn = text(body.paid_on) || today;
  if (!(amountCents > 0)) errors.push('Escreva quanto foi pago.');
  if (!Number.isInteger(months) || months < 1 || months > 12) errors.push('Escolha de 1 a 12 meses.');
  if (!isDay(paidOn)) errors.push('A data do pagamento está errada.');
  const method = oneOf(body.method, PAYMENT_METHODS, 'transfer');
  return { errors, value: { amountCents, months, method, paidOn } };
}

// The "get it for your café" form on the public site. "website" is a trap for bots.
export function parseEnquiry(body = {}) {
  const value = {
    name: text(body.cafe).slice(0, 80),
    contact: text(body.person).slice(0, 80),
    email: text(body.email).slice(0, 120),
    phone: text(body.phone).slice(0, 30),
    area: text(body.area).slice(0, 40),
    message: text(body.message).slice(0, 1000),
  };
  let error = '';
  if (!value.name) error = 'Tell us the name of your café.';
  else if (!value.contact) error = 'Tell us your name.';
  else if (!value.email && !value.phone) error = 'Leave an email or a phone number so we can reply.';
  else if (value.email && !EMAIL.test(value.email)) error = 'That email address does not look right.';
  else if (value.phone && !/^[0-9+() -]{6,}$/.test(value.phone)) error = 'That phone number does not look right.';
  return { error, value, bot: Boolean(text(body.website)) };
}
