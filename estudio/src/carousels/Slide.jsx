// The layout every carousel slide shares. 1080 x 1350, 80 px margins.
import brand, { C } from '../brand.js';
import { Lockup, Stage, StampMark, Texture } from '../lib/ui.jsx';

export const THEMES = {
  soft: { bg: C.soft, fg: C.ink, muted: C.muted, mark: C.brand, markInk: '#fff', ring: 'rgba(23,17,13,.28)', highlight: C.brand, texture: 0.07, rings: C.brand },
  ink: { bg: C.ink, fg: '#fff', muted: 'rgba(255,255,255,.74)', mark: C.brand, markInk: '#fff', ring: 'rgba(255,255,255,.38)', highlight: C.brand, texture: 0.12, rings: C.brand },
  brand: { bg: C.brand, fg: C.ink, muted: 'rgba(23,17,13,.78)', mark: C.ink, markInk: '#fff', ring: 'rgba(23,17,13,.4)', highlight: '#fff', texture: 0.2, rings: '#fff' },
};
export const theme = (bg, fg = C.ink) => ({ ...THEMES.soft, bg, fg, muted: fg, mark: fg, markInk: bg, ring: fg, highlight: fg, texture: 0.14, rings: '#fff' });

export function Rich({ text, color }) {
  // *stars* mark highlighted words.
  return text.split('*').map((part, i) => <span key={i} style={{ color: i % 2 ? color : undefined }}>{part}</span>);
}

export function Title({ children, t, top = 168, size = 92, align = 'left' }) {
  return (
    <div style={{ position: 'absolute', top, left: 80, right: 80, fontSize: size, fontWeight: 900, letterSpacing: '-0.035em', lineHeight: 1.03, whiteSpace: 'pre-line', textAlign: align }}>
      <Rich text={children} color={t.highlight} />
    </div>
  );
}

export function Sub({ children, t, top, size = 42, align = 'left' }) {
  return (
    <div style={{ position: 'absolute', top, left: 80, right: 80, fontSize: size, fontWeight: 600, lineHeight: 1.25, color: t.muted, whiteSpace: 'pre-line', textAlign: align }}>
      <Rich text={children} color={t.highlight} />
    </div>
  );
}

export const Pill = ({ children, bg = C.ink, color = '#fff', size = 36, style }) => (
  <div style={{ position: 'absolute', zIndex: 2, display: 'inline-flex', alignItems: 'center', padding: `${size * 0.42}px ${size * 0.85}px`, borderRadius: 999, background: bg, color, fontSize: size, fontWeight: 800, whiteSpace: 'nowrap', boxShadow: '0 18px 30px -18px rgba(23,17,13,.6)', ...style }}>{children}</div>
);

// Progress as a little stamp card: one stamp per slide seen.
function Progress({ index, total, t }) {
  return (
    <div style={{ position: 'absolute', left: 80, bottom: 46, display: 'flex', gap: 14, alignItems: 'center', zIndex: 3 }}>
      {Array.from({ length: total }, (_, i) => (i <= index
        ? <StampMark key={i} size={40} index={i} color={t.mark} ink={t.markInk} tilt={[-9, 7, -4, 11, -6, 3, -11][i % 7]} />
        : <div key={i} style={{ width: 40, height: 40, borderRadius: '50%', boxSizing: 'border-box', border: `3px dashed ${t.ring}` }} />
      ))}
    </div>
  );
}

export function Slide({ t = THEMES.soft, index, total, children }) {
  const last = index === total - 1;
  return (
    <Stage bg={t.bg} color={t.fg}>
      <Texture opacity={t.texture} color={t.rings} />
      {children}
      {/* a soft fade so pictures can run off the bottom without fighting the progress row */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 160, zIndex: 1, background: `linear-gradient(transparent, ${t.bg} 52%)` }} />
      <div style={{ position: 'absolute', left: 80, top: 66 }}><Lockup size={34} color={t.fg} mark={t.mark} markInk={t.markInk} /></div>
      <Progress index={index} total={total} t={t} />
      {!last && (
        <div style={{ position: 'absolute', right: 56, bottom: 30, height: 72, display: 'flex', alignItems: 'center', gap: 12, padding: index === 0 ? '0 26px 0 34px' : '0 22px', borderRadius: 999, background: t.fg, color: t.bg, fontSize: 32, fontWeight: 800, zIndex: 3 }}>
          {index === 0 ? 'Swipe' : ''}
          <svg width="48" height="34" viewBox="0 0 56 40"><path d="M4 20h44M32 6l16 14-16 14" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
      )}
      {last && brand.place && <div style={{ position: 'absolute', right: 80, bottom: 50, fontSize: 28, fontWeight: 600, color: t.muted, zIndex: 3 }}>{brand.place}</div>}
    </Stage>
  );
}
