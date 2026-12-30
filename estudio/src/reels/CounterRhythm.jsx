// 15 s: the café counter plays a beat, and every sound drops a stamp on the card.
import { AbsoluteFill, Audio, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { C } from '../brand.js';
import { sfx } from '../data.js';
import { Burst, demoFace, StampingCard } from '../lib/art.jsx';
import { pop, tween } from '../lib/motion.js';
import { EndCard, Sound, Stage, StampMark, StampWipe, thunk, Words } from '../lib/ui.jsx';

export const RHYTHM_FRAMES = 462;
// 120 bpm: a stamp every second beat.
const STAMPS_AT = Array.from({ length: 8 }, (_, i) => 75 + i * 30);
const LEAD = 14;
const INK = '#1d140f';

const Lines = ({ x, y, on, angle = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${angle})`} opacity={on} stroke="#fff" strokeWidth="11" strokeLinecap="round">
    <path d="M0 0l40 -18M8 34l46 4M-6 -34l26 -36" />
  </g>
);

function Grinder({ f }) {
  const busy = f >= 0 && f < 16;
  const shake = busy ? Math.sin(f * 2.9) * 5 : 0;
  return (
    <svg viewBox="0 0 360 360" width="360" height="360" style={{ overflow: 'visible' }}>
      <g transform={`translate(${shake} 0)`}>
        <path d="M104 40h152l-30 92h-92z" fill="rgba(255,255,255,.5)" stroke={INK} strokeWidth="9" strokeLinejoin="round" />
        {[[146, 108], [178, 114], [210, 106], [162, 86], [196, 88], [180, 66], [142, 70], [222, 72]].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y + (busy ? Math.sin(f * 2 + i) * 4 : 0)}) rotate(${i * 47})`}>
            <ellipse rx="15" ry="11" fill="#5a3419" /><path d="M-12 0c8 -6 16 6 24 0" stroke="#2b160a" strokeWidth="3" fill="none" />
          </g>
        ))}
        <rect x="92" y="24" width="176" height="24" rx="10" fill={INK} />
        <rect x="112" y="128" width="136" height="150" rx="24" fill={INK} />
        <circle cx="180" cy="174" r="27" fill={C.brand} />
        <path d="M180 174l15 -15" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
        <path d="M160 224h40l-8 22h-24z" fill="#cdd3d6" />
        <rect x="92" y="270" width="176" height="28" rx="10" fill={INK} />
        <path d="M145 252h70l-8 18h-54z" fill="#aeb5ba" />
        <rect x="212" y="255" width="86" height="14" rx="7" fill="#4a2c17" />
        {busy && Array.from({ length: 7 }, (_, i) => (
          <circle key={i} cx={176 + ((i * 7) % 11) - 2} cy={226 + ((f * 6 + i * 9) % 30)} r="4" fill="#3a1f0e" />
        ))}
      </g>
    </svg>
  );
}

function Steam({ f }) {
  const busy = f >= 0 && f < 18;
  return (
    <svg viewBox="0 0 360 360" width="360" height="360" style={{ overflow: 'visible' }}>
      {Array.from({ length: 7 }, (_, i) => {
        const t = ((f + i * 4) % 22) / 22;
        const side = i % 2 ? 1 : -1;
        return <circle key={i} cx={168 + side * (18 + t * 70) + (i % 3) * 8} cy={176 - t * 150} r={15 + t * 30} fill="#fff" opacity={busy ? 0.85 * (1 - t) : 0} />;
      })}
      <path d="M300 6L196 176" stroke="#8d969c" strokeWidth="22" strokeLinecap="round" />
      <path d="M296 8L194 172" stroke="#dfe4e7" strokeWidth="8" strokeLinecap="round" />
      <path d="M104 174h150l-14 138c-2 16-14 26-30 26h-62c-16 0-28-10-30-26z" fill="#dfe4e7" stroke={INK} strokeWidth="9" strokeLinejoin="round" />
      <path d="M104 174l-34 -22 46 6z" fill="#dfe4e7" stroke={INK} strokeWidth="9" strokeLinejoin="round" />
      <path d="M254 196c44 0 52 26 38 58-8 20-26 30-48 32" fill="none" stroke={INK} strokeWidth="18" strokeLinecap="round" />
      <path d="M132 196l8 110" stroke="#fff" strokeWidth="14" strokeLinecap="round" />
      <rect x="114" y="240" width="128" height="34" fill={C.brand} />
    </svg>
  );
}

function CupArt({ lift = 0 }) {
  return (
    <>
      <ellipse cx="170" cy="300" rx="150" ry="30" fill="#fff" stroke={INK} strokeWidth="9" />
      <ellipse cx="170" cy="294" rx="78" ry="13" fill="#e8e0d8" />
      <g transform={`translate(0 ${-lift})`}>
        <path d="M262 176c46 -4 58 22 40 50-11 17-30 24-52 24" fill="none" stroke={INK} strokeWidth="30" strokeLinecap="round" />
        <path d="M262 176c46 -4 58 22 40 50-11 17-30 24-52 24" fill="none" stroke="#fff" strokeWidth="13" strokeLinecap="round" />
        <path d="M70 160h200c0 82-40 132-100 132S70 242 70 160z" fill="#fff" stroke={INK} strokeWidth="9" strokeLinejoin="round" />
        <path d="M80 202h180c-5 17-12 30-22 42H102c-10-12-17-25-22-42z" fill={C.brand} />
        <ellipse cx="170" cy="160" rx="100" ry="24" fill="#fff" stroke={INK} strokeWidth="9" />
        <ellipse cx="170" cy="162" rx="82" ry="16" fill="#7a4a22" />
        <path d="M150 162c8-10 16-8 20-1 4-7 14-9 20 1-6 8-14 10-20 12-8-2-16-6-20-12z" fill="#f1dfc4" />
      </g>
    </>
  );
}

const Clink = ({ f }) => (
  <svg viewBox="0 0 360 360" width="360" height="360" style={{ overflow: 'visible' }}>
    <CupArt lift={tween(f, -2, 8, 90, 0, (t) => t * t)} />
    <Lines x={318} y={292} on={f >= 8 && f < 20 ? 1 : 0} />
    <g transform="translate(22 292) scale(-1 1)"><Lines x={0} y={0} on={f >= 8 && f < 20 ? 1 : 0} /></g>
  </svg>
);

function Spoon({ f }) {
  const hit = (at) => Math.max(0, 1 - Math.abs(f - at) / 4);
  const angle = -34 + 20 * (1 - Math.max(hit(6), hit(10)));
  return (
    <svg viewBox="0 0 360 360" width="360" height="360" style={{ overflow: 'visible' }}>
      <CupArt />
      <g transform={`rotate(${angle - 8} 330 40)`}>
        <path d="M330 40L246 126" stroke={INK} strokeWidth="30" strokeLinecap="round" />
        <path d="M330 40L246 126" stroke="#dfe4e7" strokeWidth="15" strokeLinecap="round" />
        <ellipse cx="226" cy="146" rx="27" ry="39" transform="rotate(45 226 146)" fill="#dfe4e7" stroke={INK} strokeWidth="9" />
      </g>
      <Lines x={244} y={92} on={f >= 5 && f < 18 ? 1 : 0} angle={-52} />
    </svg>
  );
}

const SOUNDS = [
  { name: 'grinder', word: 'grrrind', Art: Grinder },
  { name: 'steam', word: 'psshhh', Art: Steam },
  { name: 'clink', word: 'clink!', Art: Clink },
  { name: 'spoon', word: 'ting!', Art: Spoon },
];
// The sound leads into the stamp; cups and spoons hit later in their file than the motors start.
const START = { grinder: LEAD, steam: LEAD, clink: 8, spoon: 8 };

function Counter() {
  return (
    <AbsoluteFill style={{ background: '#b98258' }}>
      <svg width="1080" height="1920">
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <rect x={i * 232 - 40} y="0" width="232" height="1920" fill={i % 2 ? '#b47c52' : '#bd875d'} />
            <rect x={i * 232 - 40} y="0" width="5" height="1920" fill="#8c5a36" />
            {[140, 520, 900, 1330, 1700].map((y, j) => (
              <path key={y} d={`M${i * 232 + 30 + (j % 3) * 30} ${y + i * 57}c${20 + j * 3} 90 -18 190 ${6} 300`} stroke="#8c5a36" strokeWidth="4" fill="none" opacity="0.35" />
            ))}
          </g>
        ))}
      </svg>
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 45%, rgba(255,240,220,.18), rgba(40,18,4,.42))' }} />
    </AbsoluteFill>
  );
}

function Moment({ index }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const at = STAMPS_AT[index];
  const { name, word, Art } = SOUNDS[index % SOUNDS.length];
  const start = at - START[name];
  const f = frame - start;
  if (f < -3 || frame >= at + 16) return null;
  const p = pop(frame, fps, start - 3, { damping: 12, stiffness: 220 });
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 268, opacity: tween(frame, at + 10, at + 16, 1, 0) }}>
      <div style={{ position: 'absolute', left: 360, top: 12, transform: `scale(${(0.55 + 0.45 * p) * 1.2})`, transformOrigin: '50% 55%' }}>
        <Art f={f} />
      </div>
      <div style={{ position: 'absolute', left: index % 2 ? 96 : 776, top: index % 2 ? 90 : 56, fontSize: 68, fontWeight: 900, color: '#fff', letterSpacing: '-0.02em', textShadow: `0 6px 0 ${INK}`, transform: `rotate(${index % 2 ? -10 : 9}deg) scale(${0.4 + 0.6 * p})` }}>{word}</div>
    </div>
  );
}

export function CounterRhythm() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = pop(frame, fps, 26, { damping: 15, stiffness: 120 });
  const slam = thunk(frame, 2) ?? { opacity: 0, scale: 2, turn: -30 };
  const width = 780;
  const base = demoFace(0);
  const k = width / base.w;
  const left = (1080 - width) / 2;
  const top = 660;
  const gift = base.slots[8];
  const beat = frame >= 60 && frame < 300 ? 1 + 0.012 * Math.max(0, 1 - ((frame - 60) % 15) / 7) : 1;
  return (
    <Stage bg="#b98258" color="#fff">
      <Counter />
      {frame < 62 && (
        <div style={{ position: 'absolute', inset: 0, opacity: tween(frame, 52, 62, 1, 0) }}>
          <div style={{ position: 'absolute', left: 400, top: tween(frame, 26, 40, 320, 40), opacity: slam.opacity * tween(frame, 26, 38, 1, 0), transform: `scale(${slam.scale}) rotate(${slam.turn}deg)` }}>
            <StampMark size={280} ink="#fff" />
          </div>
          {/* the words move up to make room for the card coming from below */}
          <div style={{ position: 'absolute', top: tween(frame, 24, 44, 640, 340), left: 0, right: 0 }}>
            <Words text="Sound on." delay={-30} size={150} color="#fff" style={{ textShadow: `0 10px 0 ${INK}` }} />
          </div>
        </div>
      )}
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${beat})`, transformOrigin: '540px 1050px' }}>
        <StampingCard face={demoFace} times={STAMPS_AT} width={width} left={left} top={top + (1 - enter) * 1300} />
      </div>
      {STAMPS_AT.map((at, i) => <Moment key={at} index={i} />)}
      {frame >= 330 && (
        <div style={{ position: 'absolute', top: 340, left: 40, right: 40 }}>
          <Words text="Free coffee." delay={332} size={150} color="#fff" style={{ textShadow: `0 10px 0 ${INK}` }} />
        </div>
      )}
      <Burst x={left + (gift.x + gift.w / 2) * k} y={top + (gift.y + gift.h / 2) * k} at={330} count={18} spread={520} />
      {frame >= 396 && (
        <Sequence from={396} layout="none"><EndCard /></Sequence>
      )}
      <StampWipe at={396} color={C.ink} frames={11} />
      <Sound at={6} name="thunk" />
      <Sequence from={60} durationInFrames={240} layout="none"><Audio src={sfx('groove')} /></Sequence>
      {STAMPS_AT.map((at, i) => {
        const { name } = SOUNDS[i % SOUNDS.length];
        return (
          <Sequence key={at} layout="none">
            <Sound at={at - START[name]} name={name} />
            <Sound at={at + 6} name="thunk" />
          </Sequence>
        );
      })}
      <Sound at={330} name="ding" />
    </Stage>
  );
}
