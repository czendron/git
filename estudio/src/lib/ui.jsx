import { AbsoluteFill, Audio, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import brand, { C } from '../brand.js';
import { META, sfx } from '../data.js';
import { FONT } from '../fonts.js';
import { CLAMP, pop, tween } from './motion.js';

// The app's own stamp drawing, painted like the app does it.
const STAMP_CSS = `
  .sc svg{display:block;width:100%;height:100%;overflow:visible}
  .sc .disc{fill:currentColor}
  .sc .ring{fill:none;stroke:var(--accent-ink);stroke-width:1.3;stroke-dasharray:1.6 3;opacity:.55}
  .sc .fill{fill:var(--accent-ink)}
  .sc .line{fill:none;stroke:var(--accent-ink);stroke-width:2.2;stroke-linecap:round}
  .sc .gift{fill:none;stroke:currentColor;stroke-width:2.8;stroke-linejoin:round;width:66%;height:66%;margin:17%}
`;

export function Stage({ bg = C.soft, color = C.ink, children, style }) {
  return (
    <AbsoluteFill style={{ backgroundColor: bg, color, fontFamily: FONT, overflow: 'hidden', ...style }}>
      <style>{STAMP_CSS}</style>
      {children}
    </AbsoluteFill>
  );
}

export const StampMark = ({ size, index = 0, color = C.brand, ink = '#141726', tilt = -9, style }) => (
  <div
    className="sc"
    style={{ width: size, height: size, color, '--accent-ink': ink, transform: `rotate(${tilt}deg)`, ...style }}
    dangerouslySetInnerHTML={{ __html: META.icons.stamps[index % META.icons.stamps.length] }}
  />
);

// Each slot's lean, as on the real card.
export const TILTS = [-9, 7, -4, 11, -6, 3, -11, 8, -2, 9, -7, 5];

export const Gift = ({ size, color = '#141726', style }) => (
  <div className="sc" style={{ width: size, height: size, color, ...style }} dangerouslySetInnerHTML={{ __html: META.icons.gift }} />
);

// The same "thunk" as the app: big and faded, squashes, settles.
export function thunk(frame, at) {
  const f = frame - at;
  if (f < 0) return null;
  return {
    opacity: tween(f, 0, 6, 0, 1),
    scale: f < 8 ? tween(f, 0, 8, 2, 0.86) : tween(f, 8, 14, 0.86, 1),
    turn: tween(f, 0, 8, -30, 0),
  };
}

// Faint oversized stamp rings, so flat backgrounds have some depth.
export function Texture({ color = C.brand, opacity = 0.08 }) {
  const frame = useCurrentFrame();
  const rings = [[-260, 240, 760], [700, 1180, 900], [880, -140, 420]];
  return (
    <AbsoluteFill style={{ opacity }}>
      {rings.map(([x, y, d], i) => (
        <svg key={i} viewBox="0 0 48 48" width={d} height={d}
          style={{ position: 'absolute', left: x, top: y, transform: `rotate(${frame * (i % 2 ? -0.12 : 0.15)}deg)` }}>
          <circle cx="24" cy="24" r="22" fill="none" stroke={color} strokeWidth="1.6" />
          <circle cx="24" cy="24" r="18" fill="none" stroke={color} strokeWidth="0.5" strokeDasharray="0.9 1.5" />
        </svg>
      ))}
    </AbsoluteFill>
  );
}

// Headline whose words rise one after another.
export function Words({ text, delay = 0, size = 100, color, weight = 900, align = 'center', highlight = [],
  highlightColor = C.brand, lineHeight = 1.02, style }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  let index = 0;
  return (
    <div style={{ fontSize: size, fontWeight: weight, letterSpacing: '-0.035em', lineHeight, textAlign: align, color, ...style }}>
      {text.split('\n').map((line, l) => (
        <div key={l}>
          {line.split(' ').map((word, w) => {
            const p = pop(frame, fps, delay + index++ * 2.5, { damping: 18, stiffness: 190 });
            const marked = highlight.includes(word.replace(/[.,!?]/g, ''));
            return (
              <span key={w} style={{
                display: 'inline-block', whiteSpace: 'pre', opacity: Math.min(1, p * 1.4),
                transform: `translateY(${(1 - p) * size * 0.45}px)`, color: marked ? highlightColor : undefined,
              }}>
                {word}{w < line.split(' ').length - 1 ? ' ' : ''}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// "1 They scan the sign": a numbered stamp next to the step.
export function Step({ n, text, delay = 0, color = C.ink, size = 76, top = 270 }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = pop(frame, fps, delay, { damping: 12 });
  return (
    <div style={{ position: 'absolute', top, left: 80, right: 80, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 26 }}>
      <div style={{ position: 'relative', width: 112, height: 112, transform: `scale(${p}) rotate(-8deg)` }}>
        <svg viewBox="0 0 48 48" width="112" height="112"><circle cx="24" cy="24" r="23" fill={C.brand} />
          <circle cx="24" cy="24" r="18.5" fill="none" stroke={C.ink} strokeWidth="1.2" strokeDasharray="1.6 2.6" opacity="0.55" /></svg>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: C.ink, fontWeight: 900, fontSize: 56 }}>{n}</div>
      </div>
      <Words text={text} delay={delay + 3} size={size} color={color} />
    </div>
  );
}

export function Chip({ children, delay = 0, bg = C.ink, color = '#fff', size = 40, style }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = pop(frame, fps, delay);
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 14, padding: `${size * 0.38}px ${size * 0.8}px`, borderRadius: 999,
      background: bg, color, fontSize: size, fontWeight: 800, letterSpacing: '-0.01em', whiteSpace: 'nowrap',
      opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - p) * 30}px) scale(${0.9 + 0.1 * p})`, ...style,
    }}>{children}</div>
  );
}

// Finger tap: a dot presses and a ring spreads out.
export function Tap({ x, y, at, size = 110, color = C.brand }) {
  const frame = useCurrentFrame();
  const f = frame - at;
  if (f < -8 || f > 18) return null;
  const press = tween(f, -8, 0, 1.6, 1);
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: 0, height: 0 }}>
      <div style={{
        position: 'absolute', width: size, height: size, left: -size / 2, top: -size / 2, borderRadius: '50%',
        background: 'rgba(23,17,13,.28)', border: '4px solid rgba(255,255,255,.95)',
        opacity: f < 10 ? tween(f, -8, -2, 0, 1) : tween(f, 10, 18, 1, 0), transform: `scale(${f < 0 ? press : tween(f, 0, 6, 0.82, 1)})`,
      }} />
      {f >= 0 && (
        <div style={{
          position: 'absolute', width: size, height: size, left: -size / 2, top: -size / 2, borderRadius: '50%',
          border: `6px solid ${color}`, opacity: tween(f, 0, 16, 1, 0), transform: `scale(${tween(f, 0, 16, 1, 2.4)})`,
        }} />
      )}
    </div>
  );
}

export const Sound = ({ at, name, volume = 1 }) => (
  <Sequence from={Math.max(0, Math.round(at))} layout="none">
    <Audio src={sfx(name)} volume={volume} />
  </Sequence>
);

// Soft music under the whole piece (generated by scripts/sfx.mjs); fades out at the end.
export function Music({ volume = 0.32 }) {
  const { durationInFrames } = useVideoConfig();
  if (!brand.music) return null;
  return (
    <Audio src={sfx('bed')} volume={(f) => volume * Math.min(1, f / 10) * tween(f, durationInFrames - 24, durationInFrames - 2, 1, 0)} />
  );
}

export function Lockup({ size = 64, color = C.ink, mark = C.brand, markInk = '#fff', style }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: size * 0.3, ...style }}>
      <StampMark size={size * 1.15} color={mark} ink={markInk} />
      <div style={{ fontSize: size, fontWeight: 900, letterSpacing: '-0.045em', color, whiteSpace: 'nowrap' }}>{brand.name}</div>
    </div>
  );
}

export function EndCard({ cta = brand.cta }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const slam = thunk(frame, 2) ?? { opacity: 0, scale: 2, turn: -30 };
  const shake = frame > 9 && frame < 16 ? Math.sin(frame * 2.4) * (16 - frame) * 1.6 : 0;
  return (
    <Stage bg={C.ink} color="#fff">
      <Texture color={C.brand} opacity={0.14} />
      <AbsoluteFill style={{ alignItems: 'center', transform: `translateY(${shake}px)` }}>
        <div style={{ position: 'absolute', top: 420, opacity: slam.opacity, transform: `scale(${slam.scale})` }}>
          <StampMark size={360} tilt={-9 + slam.turn} ink="#fff" />
        </div>
        <div style={{ position: 'absolute', top: 830, left: 60, right: 60, textAlign: 'center' }}>
          <Words text={brand.name} delay={10} size={brand.name.length > 14 ? 100 : 128} color="#fff" />
          <Words text={brand.tagline} delay={16} size={60} weight={700} color="#fff"
            highlight={['regulars']} style={{ marginTop: 34, letterSpacing: '-0.02em' }} />
        </div>
        <div style={{ position: 'absolute', top: 1250 }}>
          <Chip delay={24} bg={C.brand} color={C.ink} size={46}>{cta}</Chip>
        </div>
        <div style={{
          position: 'absolute', top: 1400, fontSize: 36, fontWeight: 600, opacity: tween(frame, 30, 40, 0, 0.7),
        }}>{[brand.url, brand.place].filter(Boolean).join('  ·  ')}</div>
      </AbsoluteFill>
      <Sound at={4} name="thunk" />
      <Sound at={24} name="chime" volume={0.5} />
    </Stage>
  );
}

// Slides a scene in over the previous one.
export function Enter({ children, from = 'up', frames = 14 }) {
  const frame = useCurrentFrame();
  const t = tween(frame, 0, frames, 0, 1);
  const move = {
    up: `translateY(${(1 - t) * 100}%)`,
    left: `translateX(${(1 - t) * 100}%)`,
    zoom: `scale(${1.18 - 0.18 * t})`,
    none: 'none',
  }[from];
  return (
    <AbsoluteFill style={{ transform: move, opacity: from === 'zoom' ? t : 1, borderRadius: from === 'up' && t < 1 ? 48 : 0, overflow: 'hidden' }}>
      {children}
    </AbsoluteFill>
  );
}

// An orange stamp grows over everything, then pulls back to show the next scene.
export function StampWipe({ at, x = 540, y = 960, color = C.brand, frames = 12 }) {
  const frame = useCurrentFrame();
  const grow = tween(frame, at - frames, at, 0, 1, (t) => t * t);
  const shrink = tween(frame, at, at + frames, 0, 1, (t) => 1 - (1 - t) * (1 - t));
  if (frame < at - frames || frame > at + frames) return null;
  const d = 4600;
  const s = frame <= at ? grow : 1 - shrink;
  return (
    <svg viewBox="0 0 48 48" width={d} height={d} style={{
      position: 'absolute', left: x - d / 2, top: y - d / 2, transform: `scale(${s}) rotate(${frame * 2}deg)`, zIndex: 50,
    }}>
      <circle cx="24" cy="24" r="23.5" fill={color} />
      <circle cx="24" cy="24" r="19" fill="none" stroke="#fff" strokeWidth="0.25" strokeDasharray="0.8 1.3" opacity="0.8" />
    </svg>
  );
}

export const Safe = () => (
  <AbsoluteFill style={{ pointerEvents: 'none' }}>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 250, background: 'rgba(0,120,255,.18)' }} />
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 420, background: 'rgba(0,120,255,.18)' }} />
    <div style={{ position: 'absolute', right: 0, top: 800, width: 140, bottom: 420, background: 'rgba(0,120,255,.18)' }} />
  </AbsoluteFill>
);

export { CLAMP };
