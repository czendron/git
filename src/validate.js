import { MAX_BONUS_LEVELS, MAX_BONUS_STAMPS, MAX_STAMPS, MIN_STAMPS } from '../public/shared.js';
import { verifyPin } from './auth.js';

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_LOGO_BYTES = 1_000_000;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

// Rows of "every N stamps, a bigger reward". Empty rows are ignored.
function parseBonus(input, stampsNeeded, errors) {
  const levels = (Array.isArray(input) ? input : [])
    .map((level) => ({ stamps: Number(level?.stamps), reward: text(level?.reward), filled: Boolean(level?.stamps) }))
    .filter((level) => level.filled || level.reward);
  if (levels.length > MAX_BONUS_LEVELS) errors.push(`Add up to ${MAX_BONUS_LEVELS} bigger rewards.`);
  if (levels.some(({ stamps }) => !Number.isInteger(stamps) || stamps <= stampsNeeded || stamps > MAX_BONUS_STAMPS)) {
    errors.push(`Each bigger reward needs a number above the card size, up to ${MAX_BONUS_STAMPS}.`);
  }
  if (levels.some(({ reward }) => !reward || reward.length > 60)) {
    errors.push('Name the prize for each bigger reward (up to 60 characters).');
  }
  if (new Set(levels.map(({ stamps }) => stamps)).size !== levels.length) {
    errors.push('Each bigger reward needs a different number.');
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

  if (!name || name.length > 50) errors.push('Enter a café name (up to 50 characters).');
  if (!reward || reward.length > 60) errors.push('Enter a reward (up to 60 characters).');
  if (!Number.isInteger(stampsNeeded) || stampsNeeded < MIN_STAMPS || stampsNeeded > MAX_STAMPS) {
    errors.push(`Stamps needed must be between ${MIN_STAMPS} and ${MAX_STAMPS}.`);
  }
  if (!HEX_COLOUR.test(bgColor) || !HEX_COLOUR.test(accentColor)) errors.push('Choose both colours.');
  if ((isNew || pin) && !/^[0-9]{4,8}$/.test(pin)) errors.push('The staff PIN must be 4 to 8 digits.');

  const bonus = parseBonus(body.bonus, stampsNeeded, errors);
  const customerDetails = body.customerDetails === true;
  const ownerPin = customerDetails ? text(body.ownerPin) : '';
  if (ownerPin && !/^[0-9]{6,10}$/.test(ownerPin)) errors.push('The owner PIN must be 6 to 10 digits.');
  if (customerDetails && !ownerPin && !current?.owner_pin_hash) errors.push('Set an owner PIN for the customer list.');
  // The staff PIN must never open the owner's page.
  let samePin = Boolean(ownerPin) && ownerPin === pin;
  if (ownerPin && !pin && current) samePin = verifyPin(ownerPin, current.pin_hash);
  if (!ownerPin && pin && current?.owner_pin_hash) samePin = verifyPin(pin, current.owner_pin_hash);
  if (samePin) errors.push('The owner PIN and the staff PIN must be different.');

  let logo;
  if (body.logo) {
    const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(text(body.logo));
    const bytes = match && Buffer.from(match[1], 'base64');
    if (!bytes || bytes.length > MAX_LOGO_BYTES || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
      errors.push('The logo could not be read. Try a smaller PNG or JPG.');
    } else {
      logo = bytes;
    }
  }

  const value = { name, reward, stampsNeeded, bgColor, accentColor, pin, logo, bonus, customerDetails, ownerPin };
  return { errors, value };
}
