import { Img } from 'remotion';
import { C } from '../brand.js';
import { box, img } from '../data.js';

// Screen is 390 x 834 "points": a 54 pt status bar plus the 780 pt screenshot.
export const SCREEN = { w: 390, h: 834, bar: 54 };
const BEZEL = 13;
export const PHONE_RATIO = (SCREEN.h + BEZEL * 2) / (SCREEN.w + BEZEL * 2);

// A box on a screenshot (image pixels, 3x) in screen points.
export const onScreen = ({ x, y, w, h }) => ({ x: x / 3, y: y / 3 + SCREEN.bar, w: w / 3, h: h / 3 });
export const centre = (name, key, i) => {
  const b = onScreen(box(name, key, i));
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
};
// Where a screen point lands on the canvas for a phone at (left, top) with this width.
export const onCanvas = ({ left, top, width }, point) => {
  const k = width / (SCREEN.w + BEZEL * 2);
  return { x: left + (point.x + BEZEL) * k, y: top + (point.y + BEZEL) * k };
};

export const Shot = ({ name, style }) => (
  <Img src={img(name)} style={{ position: 'absolute', left: 0, top: SCREEN.bar, width: SCREEN.w, height: 780, ...style }} />
);

function StatusBar({ dark }) {
  const ink = dark ? '#fff' : C.ink;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: SCREEN.bar, color: ink, zIndex: 5 }}>
      <div style={{ position: 'absolute', left: 30, top: 18, fontSize: 16, fontWeight: 800 }}>8:24</div>
      <svg width="74" height="14" viewBox="0 0 74 14" style={{ position: 'absolute', right: 26, top: 21 }}>
        <g fill={ink}>
          <rect x="0" y="9" width="3" height="4" rx="1" /><rect x="5" y="6" width="3" height="7" rx="1" />
          <rect x="10" y="3" width="3" height="10" rx="1" /><rect x="15" y="0" width="3" height="13" rx="1" />
          <path d="M31 3c4-3 9-3 13 0l-6.5 9z" opacity="0.9" />
          <rect x="51" y="1" width="19" height="11" rx="3" fill="none" stroke={ink} strokeWidth="1.2" opacity="0.6" />
          <rect x="53" y="3" width="13" height="7" rx="1.5" /><rect x="71.5" y="4.5" width="2" height="4" rx="1" />
        </g>
      </svg>
    </div>
  );
}

export function Phone({ width = 600, children, bg = C.soft, dark = false, style, shadow = true }) {
  const k = width / (SCREEN.w + BEZEL * 2);
  return (
    <div style={{ position: 'absolute', width, height: width * PHONE_RATIO, ...style }}>
      <div style={{
        position: 'absolute', left: 0, top: 0, width: SCREEN.w + BEZEL * 2, height: SCREEN.h + BEZEL * 2,
        transform: `scale(${k})`, transformOrigin: '0 0', borderRadius: 68, background: '#1d1612',
        boxShadow: shadow
          ? '0 0 0 2px #4a3f38 inset, 0 50px 80px -30px rgba(23,17,13,.45), 0 18px 40px -18px rgba(23,17,13,.35)'
          : '0 0 0 2px #4a3f38 inset',
      }}>
        <div style={{ position: 'absolute', left: -3, top: 150, width: 4, height: 34, borderRadius: 3, background: '#2b221c' }} />
        <div style={{ position: 'absolute', left: -3, top: 205, width: 4, height: 62, borderRadius: 3, background: '#2b221c' }} />
        <div style={{ position: 'absolute', right: -3, top: 230, width: 4, height: 96, borderRadius: 3, background: '#2b221c' }} />
        <div style={{ position: 'absolute', left: BEZEL, top: BEZEL, width: SCREEN.w, height: SCREEN.h, borderRadius: 55, overflow: 'hidden', background: bg }}>
          {children}
          <StatusBar dark={dark} />
          <div style={{ position: 'absolute', left: (SCREEN.w - 116) / 2, top: 11, width: 116, height: 33, borderRadius: 20, background: '#000', zIndex: 6 }} />
        </div>
      </div>
    </div>
  );
}
