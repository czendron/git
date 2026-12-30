// Small inline drawings. Colours and sizes come from CSS.
const svg = (className, viewBox, body) =>
  `<svg class="${className}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;

const line = (path) => svg('icon', '0 0 24 24', `<path d="${path}"/>`);

// Slightly uneven circles, so stamps look pressed by hand.
const DISCS = [
  'M45.7 24C45.6 28.1 44.8 32.7 42.7 36C40.6 39.4 36.8 42.3 33.1 44C29.5 45.7 24.8 46.7 20.8 46.2C16.8 45.7 12.2 43.6 9.3 40.9C6.4 38.3 4.4 33.9 3.4 30C2.5 26.2 2.6 21.9 3.5 18C4.5 14.1 6.2 9.4 9.1 6.8C12 4.2 16.9 2.9 20.9 2.5C24.9 2 29.3 2.7 33 4.2C36.8 5.8 41.3 8.2 43.4 11.5C45.5 14.8 45.8 19.9 45.7 24Z',
  'M46.1 24C46.2 27.9 44.9 32.6 42.8 36.1C40.7 39.5 37.2 43.2 33.5 44.9C29.9 46.5 24.9 46.6 20.8 45.9C16.8 45.2 12.5 43.4 9.5 40.8C6.4 38.2 3.6 34.1 2.5 30.3C1.5 26.5 2.1 21.8 3.2 17.9C4.4 14.1 6.5 9.9 9.4 7.2C12.4 4.5 16.8 2.4 20.8 1.8C24.8 1.1 29.9 1.6 33.4 3.3C37 5.1 39.9 8.9 42.1 12.4C44.2 15.8 46 20.1 46.1 24Z',
  'M46.3 24C46.3 27.9 44.6 32.4 42.4 35.9C40.3 39.3 37.1 43.1 33.5 44.8C29.9 46.4 24.9 46.3 20.9 45.6C16.9 44.9 12.4 43.4 9.4 40.8C6.5 38.2 4.1 34 3 30.2C1.9 26.3 1.9 21.7 2.8 17.8C3.8 13.9 5.9 9.1 8.9 6.6C11.9 4.1 16.9 3.2 20.9 2.7C25 2.3 29.6 2.3 33.2 3.9C36.7 5.5 40.1 8.9 42.3 12.3C44.4 15.6 46.3 20.1 46.3 24Z',
];

export const stamp = (index) => svg('mark', '0 0 48 48',
  `<path class="disc" d="${DISCS[index % DISCS.length]}"/>` +
  '<circle class="ring" cx="24" cy="24" r="17.5"/>' +
  '<path class="fill" d="M15.5 21.5h14V28a7 7 0 0 1-14 0z"/>' +
  '<path class="line" d="M29.5 23h1.6a3.3 3.3 0 0 1 0 6.6h-2"/>' +
  '<path class="line" d="M19.5 18c-1.5-1.7 1.5-3 0-4.7M25.5 18c-1.5-1.7 1.5-3 0-4.7"/>');

// The big stamp behind the home page demo.
export const bigStamp = svg('big-stamp', '0 0 48 48',
  `<path class="disc" d="${DISCS[1]}"/><circle class="ring" cx="24" cy="24" r="19.5"/>`);

export const gift = svg('gift', '0 0 48 48',
  '<path d="M10 18h28v7H10zM13 25h22v13H13zM24 18v20"/>' +
  '<path d="M24 18c-2-6-10-8-10-3.5 0 2.5 5 3.5 10 3.5zm0 0c2-6 10-8 10-3.5 0 2.5-5 3.5-10 3.5z"/>');

export const scan = line('M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16');
export const chevron = line('M9 6l6 6-6 6');
export const back = line('M19 12H5M11 6l-6 6 6 6');
export const upload = line('M12 16V5M7 10l5-5 5 5M5 20h14');
export const check = line('M5 13l4 4L19 7');

// A decorative QR-like pattern for the "how it works" drawing.
export const miniQr = svg('mini-qr', '0 0 21 21',
  '<path d="M0 0h7v7H0zm1 1v5h5V1zm1 1h3v3H2zM14 0h7v7h-7zm1 1v5h5V1zm1 1h3v3h-3zM0 14h7v7H0zm1 1v5h5v-5zm1 1h3v3H2z' +
  'M9 1h2v2H9zm2 3h2v3h-2zM8 8h3v2H8zm5 1h2v2h-2zm4 0h3v2h-3zM1 9h3v2H1zm5 1h2v3H6zm4 2h3v2h-3zm6 0h2v3h-2zm-7 4h2v4H9zm4-1h2v2h-2zm2 3h3v3h-3zm4-4h2v3h-2z" fill-rule="evenodd"/>');
