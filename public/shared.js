// Shared by the server (page rendering) and the browser (admin live preview).

// Picks dark or white text, whichever contrasts more with the background.
export function inkFor(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (luminance + 0.05) / 0.05 > 1.05 / (luminance + 0.05) ? '#1d1b18' : '#ffffff';
}

export function themeVars(background, accent, needed) {
  const columns = needed <= 5 ? needed : Math.ceil(needed / 2);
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
