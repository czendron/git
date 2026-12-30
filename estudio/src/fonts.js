import { continueRender, delayRender, staticFile } from 'remotion';

export const FONT = "'Schibsted Grotesk', sans-serif";

if (typeof window !== 'undefined') {
  const handle = delayRender('Loading Schibsted Grotesk');
  const face = new FontFace(
    'Schibsted Grotesk',
    `url(${staticFile('fonts/schibsted-grotesk-latin-wght-normal.woff2')})`,
    { weight: '400 900' },
  );
  face.load().then(() => {
    document.fonts.add(face);
    continueRender(handle);
  });
}
