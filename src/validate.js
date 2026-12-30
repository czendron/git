const HEX_COLOUR = /^#[0-9a-f]{6}$/i;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_LOGO_BYTES = 1_000_000;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

export function parseCafeInput(body = {}, { isNew }) {
  const errors = [];
  const name = text(body.name);
  const reward = text(body.reward);
  const stampsNeeded = Number(body.stampsNeeded);
  const bgColor = text(body.bgColor);
  const accentColor = text(body.accentColor);
  const pin = text(body.pin);

  if (!name || name.length > 50) errors.push('Enter a café name (up to 50 characters).');
  if (!reward || reward.length > 60) errors.push('Enter a reward (up to 60 characters).');
  if (!Number.isInteger(stampsNeeded) || stampsNeeded < 3 || stampsNeeded > 12) {
    errors.push('Stamps needed must be between 3 and 12.');
  }
  if (!HEX_COLOUR.test(bgColor) || !HEX_COLOUR.test(accentColor)) errors.push('Choose both colours.');
  if ((isNew || pin) && !/^[0-9]{4,8}$/.test(pin)) errors.push('The staff PIN must be 4 to 8 digits.');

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

  return { errors, value: { name, reward, stampsNeeded, bgColor, accentColor, pin, logo } };
}
