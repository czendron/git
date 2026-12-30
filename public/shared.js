// Shared by the server (page rendering) and the browser (card updates and admin preview).

export const COLOUR_PRESETS = [
  { name: 'Ink', bg: '#1f2a7c', accent: '#ffd447' },
  { name: 'Espresso', bg: '#3d261c', accent: '#f2b766' },
  { name: 'Matcha', bg: '#2f4a2c', accent: '#cde36d' },
  { name: 'Reef', bg: '#0b5d66', accent: '#ffe0a3' },
  { name: 'Pink', bg: '#ffd9d4', accent: '#c4275c' },
  { name: 'Charcoal', bg: '#222222', accent: '#ff7a45' },
];

// Picks dark or white text, whichever contrasts more with the background.
export function inkFor(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (luminance + 0.05) / 0.05 > 1.05 / (luminance + 0.05) ? '#141726' : '#ffffff';
}

export function themeVars(background, accent, needed) {
  // One extra slot on the card shows the reward.
  const slots = needed + 1;
  const columns = slots <= 5 ? slots : Math.ceil(slots / 2);
  return `--card-bg:${background};--card-ink:${inkFor(background)};--accent:${accent};` +
    `--accent-ink:${inkFor(accent)};--columns:${columns}`;
}

export const tagline = (needed, reward) => `Collect ${needed} stamps, get ${reward}`;

export function statusText(needed, reward, stamps, { forStaff = false } = {}) {
  const left = needed - stamps;
  if (left > 1) return `${left} more stamps to go`;
  if (left === 1) return 'Just 1 more stamp to go';
  const instruction = forStaff ? '' : ' Show this to staff.';
  const extra = left < 0 ? ` Plus ${-left} towards the next one.` : '';
  return `Reward ready: ${reward}.${instruction}${extra}`;
}
