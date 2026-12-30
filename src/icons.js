// Small inline drawings. Colours and sizes come from CSS.
import { STAMP_ART } from '../public/shared.js';

const svg = (className, viewBox, body) =>
  `<svg class="${className}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;

const line = (path) => svg('icon', '0 0 24 24', `<path d="${path}"/>`);

export const stamp = (index) => svg('mark', '0 0 48 48',
  `<path class="disc" d="${STAMP_ART.discs[index % STAMP_ART.discs.length]}"/>` +
  `<circle class="ring" cx="24" cy="24" r="17.5"/><path class="fill" d="${STAMP_ART.cup}"/>` +
  `<path class="line" d="${STAMP_ART.handle}"/><path class="line" d="${STAMP_ART.steam}"/>`);

// The big stamp behind the home page demo.
export const bigStamp = svg('big-stamp', '0 0 48 48',
  `<path class="disc" d="${STAMP_ART.discs[1]}"/><circle class="ring" cx="24" cy="24" r="19.5"/>`);

export const gift = svg('gift', '0 0 48 48', `<path d="${STAMP_ART.gift}"/>`);

export const scan = line('M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16');
export const chevron = line('M9 6l6 6-6 6');
export const back = line('M19 12H5M11 6l-6 6 6 6');
export const upload = line('M12 16V5M7 10l5-5 5 5M5 20h14');
export const check = line('M5 13l4 4L19 7');

// A decorative QR-like pattern for the "how it works" drawing.
export const miniQr = svg('mini-qr', '0 0 21 21',
  '<path d="M0 0h7v7H0zm1 1v5h5V1zm1 1h3v3H2zM14 0h7v7h-7zm1 1v5h5V1zm1 1h3v3h-3zM0 14h7v7H0zm1 1v5h5v-5zm1 1h3v3H2z' +
  'M9 1h2v2H9zm2 3h2v3h-2zM8 8h3v2H8zm5 1h2v2h-2zm4 0h3v2h-3zM1 9h3v2H1zm5 1h2v3H6zm4 2h3v2h-3zm6 0h2v3h-2zm-7 4h2v4H9zm4-1h2v2h-2zm2 3h3v3h-3zm4-4h2v3h-2z" fill-rule="evenodd"/>');
