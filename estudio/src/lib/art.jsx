// Drawn scenery: a paper card, the café counter, the sign stand, a takeaway cup and the camera views.
import { Img, useCurrentFrame } from 'remotion';
import { C } from '../brand.js';
import { box, img, size } from '../data.js';
import { FONT } from '../fonts.js';
import { tween } from './motion.js';
import { onScreen, SCREEN, Shot } from './Phone.jsx';
import { StampMark, thunk, TILTS } from './ui.jsx';

export function PaperCard({ width = 820, ticks = 3, stain = 1 }) {
  const k = width / 820;
  return (
    <div style={{ width, height: 500 * k, position: 'relative' }}>
      <svg viewBox="0 0 820 500" width={width} height={500 * k} style={{ overflow: 'visible', filter: 'drop-shadow(0 30px 40px rgba(80,55,30,.28))' }}>
        <path d="M22 8 800 0l12 470-14 22L10 500 0 30z" fill="#efe1c2" />
        <path d="M22 8 800 0l12 470-14 22L10 500 0 30z" fill="none" stroke="#c9b48a" strokeWidth="3" />
        <path d="M812 470l-14 22-4-26z" fill="#d8c49c" />
        <text x="410" y="92" textAnchor="middle" fontFamily={FONT} fontWeight="900" fontSize="58" fill="#6b4a2b" letterSpacing="4">COFFEE CARD</text>
        <text x="410" y="138" textAnchor="middle" fontFamily={FONT} fontWeight="600" fontSize="30" fill="#8a6a48">buy 8, the next one’s on us</text>
        {Array.from({ length: 9 }, (_, i) => {
          const col = i % 5;
          const row = Math.floor(i / 5);
          const cx = 130 + col * 140 + (row ? 70 : 0);
          const cy = 232 + row * 130;
          return (
            <g key={i}>
              <circle cx={cx} cy={cy} r="50" fill="none" stroke="#a98d63" strokeWidth="4" strokeDasharray={i === 8 ? 'none' : '10 9'} />
              {i === 8 && <text x={cx} y={cy + 10} textAnchor="middle" fontFamily={FONT} fontWeight="900" fontSize="30" fill="#8a6a48">FREE</text>}
              {i < ticks && (
                <path d={`M${cx - 26} ${cy + 2 + i * 2}l18 20 36-44`} fill="none" stroke="#23406e" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
              )}
            </g>
          );
        })}
        <path d="M250 8 236 496" stroke="#d3bf96" strokeWidth="3" opacity="0.7" />
        <g transform={`translate(640 380) scale(${1.25 - 0.25 * stain})`} opacity={0.55 * stain}>
          <path d="M-70 0a70 66 0 1 0 140 0a70 66 0 1 0-140 0" fill="none" stroke="#7a4a1f" strokeWidth="9" opacity="0.8" />
          <path d="M-62 6a62 60 0 1 0 122-10" fill="none" stroke="#7a4a1f" strokeWidth="4" opacity="0.6" />
          <circle cx="84" cy="34" r="7" fill="#7a4a1f" opacity="0.6" />
        </g>
      </svg>
    </div>
  );
}

export function Cup({ width = 220 }) {
  const frame = useCurrentFrame();
  return (
    <svg viewBox="0 0 220 330" width={width} height={width * 1.5} style={{ overflow: 'visible' }}>
      {[70, 110, 150].map((x, i) => (
        <path key={i} d={`M${x} 60c-14-16 14-26 0-44`} fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round"
          opacity={0.35 + 0.35 * Math.sin(frame / 9 + i * 2)} transform={`translate(0 ${-6 * Math.sin(frame / 13 + i)})`} />
      ))}
      <path d="M38 108h144l-20 205c-1 10-9 17-19 17H77c-10 0-18-7-19-17z" fill="#fbf8f5" />
      <path d="M45 176h130l-9 92H54z" fill={C.brand} />
      <circle cx="110" cy="222" r="30" fill="#fff" />
      <path d="M95 214h26v12a13 13 0 0 1-26 0z M121 217h3a6 6 0 0 1 0 12h-4" fill={C.ink} stroke={C.ink} strokeWidth="2" />
      <rect x="26" y="88" width="168" height="24" rx="9" fill={C.ink} />
      <path d="M46 88l8-22h112l8 22z" fill="#2c231d" />
    </svg>
  );
}

export function Counter({ top = 1470, height = 450 }) {
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top, height }}>
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(#c8946a, #a86f46 60%, #8d5a37)' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 18, background: '#e2b88f' }} />
      <svg width="1080" height={height} style={{ position: 'absolute', inset: 0, opacity: 0.22 }}>
        {[60, 130, 225, 330].map((y, i) => (
          <path key={y} d={`M0 ${y}c200 ${i % 2 ? 16 : -14} 420 ${i % 2 ? -12 : 14} 640 0s340 12 440 -4`} fill="none" stroke="#5a3416" strokeWidth={i % 2 ? 3 : 5} />
        ))}
      </svg>
    </div>
  );
}

// The printed counter sign in an acrylic stand. `width` is the sheet width.
export function SignStand({ width = 420, style }) {
  const s = size('poster');
  const h = width * (s.h / s.w);
  return (
    <div style={{ position: 'absolute', width: width + 36, ...style }}>
      <div style={{ padding: 18, borderRadius: 34, background: 'rgba(255,255,255,.55)', boxShadow: '0 34px 50px -26px rgba(40,20,5,.55)' }}>
        <Img src={img('poster')} style={{ width, height: h, display: 'block' }} />
      </div>
      <div style={{ width: width * 0.62, height: 26, margin: '-2px auto 0', borderRadius: '0 0 16px 16px', background: 'linear-gradient(#f4efe9, #cfc6bd)' }} />
    </div>
  );
}

// What the customer's camera sees: the sign, with brackets locking onto the code.
export function CameraView({ lockAt = 40, linkAt = 54 }) {
  const frame = useCurrentFrame();
  const s = size('poster');
  const width = 300;
  const k = width / s.w;
  const left = (SCREEN.w - width) / 2;
  const top = 150;
  const qr = box('poster', 'qr');
  const lock = tween(frame, lockAt, lockAt + 8, 0, 1);
  const pad = 30 - 22 * lock;
  const q = { x: left + qr.x * k - pad, y: top + qr.y * k - pad, w: qr.w * k + pad * 2, h: qr.h * k + pad * 2 };
  const drift = Math.sin(frame / 11) * 3 * (1 - lock);
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#120d0a' }}>
      <div style={{ position: 'absolute', inset: 0, transform: `translate(${drift}px, ${drift * 0.6}px)` }}>
        <div style={{ position: 'absolute', left: -40, right: -40, top: 90, bottom: 110, background: 'linear-gradient(#3a2a1f, #6b4429 70%, #8d5a37)' }} />
        <Img src={img('poster')} style={{ position: 'absolute', left, top, width, height: s.h * k, borderRadius: 18 }} />
        <Brackets rect={q} color={C.brand} weight={6} arm={34} opacity={tween(frame, lockAt - 14, lockAt - 6, 0, 1)} />
      </div>
      <div style={{
        position: 'absolute', left: 0, right: 0, top: top + s.h * k + 22, display: 'flex', justifyContent: 'center',
        opacity: tween(frame, linkAt, linkAt + 5, 0, 1), transform: `translateY(${tween(frame, linkAt, linkAt + 8, 14, 0)}px)`,
      }}>
        <div style={{ padding: '14px 22px', borderRadius: 999, background: C.brand, color: C.ink, fontSize: 19, fontWeight: 900, fontFamily: FONT }}>Open link ↗</div>
      </div>
      <div style={{ position: 'absolute', left: (SCREEN.w - 74) / 2, bottom: 34, width: 74, height: 74, borderRadius: '50%', border: '5px solid #fff', boxSizing: 'border-box' }}>
        <div style={{ position: 'absolute', inset: 5, borderRadius: '50%', background: '#fff' }} />
      </div>
    </div>
  );
}

export function Brackets({ rect, color, weight = 6, arm = 40, opacity = 1 }) {
  const corner = (dx, dy) => (
    <div style={{
      position: 'absolute', width: arm, height: arm,
      left: dx ? rect.x + rect.w - arm : rect.x, top: dy ? rect.y + rect.h - arm : rect.y,
      borderColor: color, borderStyle: 'solid', borderRadius: 6,
      borderWidth: `${dy ? 0 : weight}px ${dx ? weight : 0}px ${dy ? weight : 0}px ${dx ? 0 : weight}px`,
    }} />
  );
  return <div style={{ opacity }}>{corner(0, 0)}{corner(1, 0)}{corner(0, 1)}{corner(1, 1)}</div>;
}

// The shop phone's scanner, live: the customer's card seen through the camera.
export function Viewfinder({ scanFrom = 18, beepAt = 46, cardShot = 'card-again-5' }) {
  const frame = useCurrentFrame();
  const cam = onScreen(box('staff-camera', 'camera'));
  const qr = box(cardShot, 'qr');
  const k = 0.62;
  const qrCentre = { x: (qr.x / 3 + qr.w / 6) * k, y: (qr.y / 3 + qr.h / 6) * k };
  const approach = tween(frame, 0, scanFrom, 0, 1);
  const phoneLeft = cam.w / 2 - qrCentre.x + (1 - approach) * 90 + Math.sin(frame / 7) * 2;
  const phoneTop = cam.h / 2 - qrCentre.y + (1 - approach) * 150 + Math.cos(frame / 9) * 2;
  const scan = tween(frame, scanFrom, beepAt, 0, 1, (t) => 0.5 - 0.5 * Math.cos(Math.PI * t * 2));
  const hit = frame >= beepAt;
  const inset = cam.w * 0.14;
  return (
    <div style={{ position: 'absolute', left: cam.x, top: cam.y, width: cam.w, height: cam.h, borderRadius: 28, overflow: 'hidden', background: 'linear-gradient(150deg, #4b3424, #1d130c)' }}>
      <div style={{ position: 'absolute', left: phoneLeft, top: phoneTop, width: 390 * k, height: 780 * k, transform: 'rotate(-6deg)', transformOrigin: `${qrCentre.x}px ${qrCentre.y}px`, borderRadius: 34, border: '7px solid #0e0a08', overflow: 'hidden', background: C.soft, boxShadow: '0 20px 30px rgba(0,0,0,.5)' }}>
        <Img src={img(cardShot)} style={{ width: 390 * k, height: 780 * k }} />
      </div>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle, transparent 45%, rgba(0,0,0,.45))' }} />
      <Brackets rect={{ x: inset, y: inset, w: cam.w - inset * 2, h: cam.h - inset * 2 }} color={hit ? '#35e07f' : C.brand} weight={6} arm={44} />
      {!hit && frame >= scanFrom && (
        <div style={{ position: 'absolute', left: inset, right: inset, top: inset + scan * (cam.h - inset * 2), height: 3, background: C.brand, boxShadow: `0 0 18px 4px ${C.brand}` }} />
      )}
      <div style={{ position: 'absolute', inset: 0, background: '#fff', opacity: hit ? tween(frame, beepAt, beepAt + 7, 0.85, 0) : 0 }} />
    </div>
  );
}

// The staff camera screen with the live view dropped into the app's camera box.
export const StaffCamera = ({ scanFrom, beepAt }) => (
  <>
    <Shot name="staff-camera" />
    <Viewfinder scanFrom={scanFrom} beepAt={beepAt} />
  </>
);

// A burst of little stamps, for the moment a reward is earned.
export function Burst({ x, y, at, count = 14, spread = 420 }) {
  const frame = useCurrentFrame();
  const f = frame - at;
  if (f < 0 || f > 30) return null;
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + 0.3;
    const reach = spread * (0.65 + 0.35 * ((i * 7) % 5) / 4);
    const t = tween(f, 0, 24, 0, 1);
    const d = 54 + ((i * 13) % 4) * 14;
    return (
      <div key={i} style={{ position: 'absolute', left: x + Math.cos(angle) * reach * t - d / 2, top: y + Math.sin(angle) * reach * t + 90 * t * t - d / 2, opacity: tween(f, 18, 30, 1, 0) }}>
        <StampMark size={d} index={i} tilt={angle * 40 + f * 4} color={i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? C.ink : C.brand} ink={i % 3 === 0 ? C.ink : '#fff'} />
      </div>
    );
  });
}

// The real card, filling up. `face(n)` gives the picture of the card with n stamps
// ({ src, w, h, slots }); times[i] is the frame at which stamp i + 1 starts to fall.
export function StampingCard({ face, times, width, left, top, color = C.brand, ink = '#141726', from = 0, style }) {
  const frame = useCurrentFrame();
  const landed = times.filter((t) => frame >= t + 8).length;
  const base = face(from + landed);
  const k = width / base.w;
  return (
    <div style={{ position: 'absolute', left, top, width, height: base.h * k, ...style }}>
      <Img src={base.src} style={{ width, height: base.h * k, display: 'block', filter: 'drop-shadow(0 40px 45px rgba(20,8,0,.38))' }} />
      {times.map((at, i) => {
        const t = frame < at + 15 ? thunk(frame, at) : null;
        if (!t) return null;
        const slot = base.slots[from + i];
        const d = (slot.w + 24) * k;
        return (
          <StampMark key={i} size={d} index={from + i} color={color} ink={ink} style={{
            position: 'absolute', left: (slot.x - 12) * k, top: (slot.y - 12) * k, opacity: t.opacity,
            transform: `rotate(${TILTS[(from + i) % TILTS.length] + t.turn}deg) scale(${t.scale})`,
          }} />
        );
      })}
    </div>
  );
}

// Faces captured from the demo card: face-0 … face-8.
export const demoFace = (n) => {
  const s = size(`face-${n}`);
  return { src: img(`face-${n}`), w: s.w, h: s.h, slots: s.boxes.slots };
};

// A new stamp on a phone screenshot: hides it until it falls into place.
export function PhoneStamp({ before, after, slot, at }) {
  const frame = useCurrentFrame();
  const t = thunk(frame, at);
  if (frame > at + 14) return null;
  const a = onScreen(box(after, 'slots', slot));
  const b = onScreen(box(before, 'slots', slot));
  return (
    <>
      <div style={{ position: 'absolute', left: a.x - 5, top: a.y - 5, width: a.w + 10, height: a.h + 10, overflow: 'hidden', borderRadius: '50%' }}>
        <Shot name={before} style={{ left: -(b.x - 5), top: SCREEN.bar - (b.y - 5) }} />
      </div>
      {t && <StampMark size={a.w + 8} index={slot} style={{ position: 'absolute', left: a.x - 4, top: a.y - 4, opacity: t.opacity, transform: `rotate(${TILTS[slot] + t.turn}deg) scale(${t.scale})` }} />}
    </>
  );
}
