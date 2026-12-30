// Shared by the server (page rendering) and the browser (card updates and admin preview).

export const COLOUR_PRESETS = [
  { name: 'Ink', bg: '#1f2a7c', accent: '#ffd447' },
  { name: 'Espresso', bg: '#3d261c', accent: '#f2b766' },
  { name: 'Matcha', bg: '#2f4a2c', accent: '#cde36d' },
  { name: 'Reef', bg: '#0b5d66', accent: '#ffe0a3' },
  { name: 'Pink', bg: '#ffd9d4', accent: '#c4275c' },
  { name: 'Charcoal', bg: '#222222', accent: '#ff7a45' },
];

// The stamp itself: slightly uneven discs, so stamps look pressed by hand, and a coffee cup.
export const STAMP_ART = {
  discs: [
    'M45.7 24C45.6 28.1 44.8 32.7 42.7 36C40.6 39.4 36.8 42.3 33.1 44C29.5 45.7 24.8 46.7 20.8 46.2C16.8 45.7 12.2 43.6 9.3 40.9C6.4 38.3 4.4 33.9 3.4 30C2.5 26.2 2.6 21.9 3.5 18C4.5 14.1 6.2 9.4 9.1 6.8C12 4.2 16.9 2.9 20.9 2.5C24.9 2 29.3 2.7 33 4.2C36.8 5.8 41.3 8.2 43.4 11.5C45.5 14.8 45.8 19.9 45.7 24Z',
    'M46.1 24C46.2 27.9 44.9 32.6 42.8 36.1C40.7 39.5 37.2 43.2 33.5 44.9C29.9 46.5 24.9 46.6 20.8 45.9C16.8 45.2 12.5 43.4 9.5 40.8C6.4 38.2 3.6 34.1 2.5 30.3C1.5 26.5 2.1 21.8 3.2 17.9C4.4 14.1 6.5 9.9 9.4 7.2C12.4 4.5 16.8 2.4 20.8 1.8C24.8 1.1 29.9 1.6 33.4 3.3C37 5.1 39.9 8.9 42.1 12.4C44.2 15.8 46 20.1 46.1 24Z',
    'M46.3 24C46.3 27.9 44.6 32.4 42.4 35.9C40.3 39.3 37.1 43.1 33.5 44.8C29.9 46.4 24.9 46.3 20.9 45.6C16.9 44.9 12.4 43.4 9.4 40.8C6.5 38.2 4.1 34 3 30.2C1.9 26.3 1.9 21.7 2.8 17.8C3.8 13.9 5.9 9.1 8.9 6.6C11.9 4.1 16.9 3.2 20.9 2.7C25 2.3 29.6 2.3 33.2 3.9C36.7 5.5 40.1 8.9 42.3 12.3C44.4 15.6 46.3 20.1 46.3 24Z',
  ],
  cup: 'M15.5 21.5h14V28a7 7 0 0 1-14 0z',
  handle: 'M29.5 23h1.6a3.3 3.3 0 0 1 0 6.6h-2',
  steam: 'M19.5 18c-1.5-1.7 1.5-3 0-4.7M25.5 18c-1.5-1.7 1.5-3 0-4.7',
  gift: 'M10 18h28v7H10zM13 25h22v13H13zM24 18v20M24 18c-2-6-10-8-10-3.5 0 2.5 5 3.5 10 3.5zm0 0c2-6 10-8 10-3.5 0 2.5-5 3.5-10 3.5z',
};

// Picks dark or white text, whichever contrasts more with the background.
export function inkFor(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (luminance + 0.05) / 0.05 > 1.05 / (luminance + 0.05) ? '#141726' : '#ffffff';
}

// Stamps on the card itself. Bigger rewards sit underneath and count every stamp ever.
export const MIN_STAMPS = 3;
export const MAX_STAMPS = 20;
export const MAX_BONUS_LEVELS = 3;
export const MAX_BONUS_STAMPS = 200;

export function themeVars(background, accent, needed) {
  // One extra slot on the card shows the reward. Big cards use three rows.
  const slots = needed + 1;
  const columns = slots <= 5 ? slots : Math.ceil(slots / (slots <= 14 ? 2 : 3));
  return `--card-bg:${background};--card-ink:${inkFor(background)};--accent:${accent};` +
    `--accent-ink:${inkFor(accent)};--columns:${columns}`;
}

export const tagline = (needed, reward) => `Collect ${needed} stamps, get ${reward}`;

export const readyText = (reward, { forStaff = false } = {}) =>
  `Ready: ${reward}.${forStaff ? '' : ' Show this to staff.'}`;

export function statusText(needed, reward, stamps, { forStaff = false } = {}) {
  const left = needed - stamps;
  if (left > 1) return `${left} more stamps to go`;
  if (left === 1) return 'Just 1 more stamp to go';
  const instruction = forStaff ? '' : ' Show this to staff.';
  const extra = left < 0 ? ` Plus ${-left} towards the next one.` : '';
  return `Reward ready: ${reward}.${instruction}${extra}`;
}
