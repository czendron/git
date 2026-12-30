// 10 s, one per café: the name is written, their colours come in, the stamps fall,
// "Want this on your counter?". Made to be shown in person, not published.
import { AbsoluteFill, Img, random, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import brand, { C } from '../brand.js';
import { size } from '../data.js';
import { Burst, StampingCard } from '../lib/art.jsx';
import { pop, tween } from '../lib/motion.js';
import { Lockup, Music, Sound, Stage, Words } from '../lib/ui.jsx';

export const CAFE_FRAMES = 300;

// Shown in the Remotion studio when no café list has been prepared.
export const sampleCafe = () => {
  const faces = Array.from({ length: 9 }, (_, n) => {
    const s = size(`face-${n}`);
    return { file: `../screens/face-${n}.png`, w: s.w, h: s.h, slots: s.boxes.slots, name: s.boxes.name[0] };
  });
  return {
    name: 'Your Café', reward: 'a free coffee', needed: 8,
    colours: { bg: '#1c3d31', accent: '#ff5a1f', ink: '#ffffff', accentInk: '#141726' }, typing: [faces[0]], faces,
  };
};

const picture = (file) => staticFile(file.startsWith('../') ? file.slice(3) : `cafes/${file}`);
// "a free coffee" → "Free coffee"
const short = (reward) => {
  const text = reward.replace(/^(a|an)\s+/i, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export function CafeCard({ cafe }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { colours, needed, typing, faces } = cafe;
  const first = faces[0];
  const width = Math.min(860, (740 * first.w) / first.h);
  const height = (width * first.h) / first.w;
  const left = (1080 - width) / 2;
  const top = 630 + (760 - height) / 2;
  const k = width / first.w;

  // 1. typing
  const letters = typing.length - 1;
  const shown = Math.round(tween(frame, 6, 50, 0, letters, (t) => t));
  const typed = typing[shown];
  const caretOn = frame < 58 && (frame < 50 || Math.floor(frame / 5) % 2 === 0) && letters > 0;
  const enter = pop(frame, fps, -6, { damping: 14, stiffness: 140 });

  // 2. colours spread from the card
  const reveal = tween(frame, 60, 82, 0, 1);
  const radius = reveal * 1500;
  const centre = `${left + width / 2}px ${top + height / 2}px`;

  // 3. stamps
  const gap = Math.min(10, Math.floor(64 / needed));
  const times = Array.from({ length: needed }, (_, i) => 158 + i * gap);
  const full = times[needed - 1] + 8;
  const gift = first.slots[needed];
  const settle = tween(frame, 240, 262, 0, 1);

  const header = first.name;
  const headline = [
    { from: -30, until: 62, text: 'Your name.' },
    { from: 62, until: 104, text: 'Your colours.' },
    { from: 104, until: 152, text: 'Your reward.' },
    { from: 152, until: full + 6, text: 'Their stamps.' },
    { from: full + 6, until: 240, text: `Full card?\n${short(cafe.reward)}.` },
    { from: 240, until: CAFE_FRAMES, text: 'Want this on\nyour counter?' },
  ].find((h) => frame >= h.from && frame < h.until);
  const branded = frame >= 72;

  return (
    <Stage bg={C.soft}>
      <AbsoluteFill style={{ background: colours.accent, clipPath: `circle(${radius}px at ${centre})` }} />
      {headline && (
        <div style={{ position: 'absolute', top: 290, left: 50, right: 50 }}>
          <Words key={headline.from} text={headline.text} delay={headline.from} size={headline.text.length > 24 ? 96 : 118} color={branded ? colours.accentInk : C.ink} />
        </div>
      )}
      <AbsoluteFill style={{ transform: `rotate(${-3 * settle}deg) scale(${1 + 0.03 * settle})`, transformOrigin: centre }}>
        {frame < 84 && (
          <div style={{ position: 'absolute', left, top: top + (1 - enter) * 120 }}>
            <Img src={picture(typed.file)} style={{ width, height, display: 'block', filter: 'drop-shadow(0 34px 40px rgba(20,8,0,.25))' }} />
            {caretOn && typed.name && (
              <div style={{ position: 'absolute', left: (typed.name.x + typed.name.w) * k + 5, top: typed.name.y * k + 4, width: 5, height: typed.name.h * k - 8, background: C.ink }} />
            )}
          </div>
        )}
        {frame >= 60 && (
          <AbsoluteFill style={{ clipPath: `circle(${radius}px at ${centre})` }}>
            <StampingCard
              face={(n) => ({ src: picture(faces[n].file), w: faces[n].w, h: faces[n].h, slots: faces[n].slots })}
              times={times} width={width} left={left} top={top} color={colours.accent} ink={colours.accentInk}
            />
          </AbsoluteFill>
        )}
        {frame >= 112 && frame < 150 && header && (
          <div style={{
            position: 'absolute', left: left + header.x * k - 16, top: top + (header.y + header.h) * k + 2, width: width - header.x * k - 18, height: header.h * k * 0.86,
            border: `6px solid ${colours.accent}`, borderRadius: 22, opacity: tween(frame, 112, 118, 0, 1) * tween(frame, 142, 150, 1, 0),
            transform: `scale(${1 + 0.02 * Math.sin((frame - 112) / 3)})`,
          }} />
        )}
      </AbsoluteFill>
      <Burst x={left + (gift.x + gift.w / 2) * k} y={top + (gift.y + gift.h / 2) * k} at={full + 4} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1486, display: 'flex', justifyContent: 'center', opacity: tween(frame, 248, 258, 0, 0.9) }}>
        <Lockup size={46} color={colours.accentInk} />
      </div>
      {Array.from({ length: Math.min(letters, 16) }, (_, i) => (
        <Sound key={i} at={6 + (i * 44) / Math.min(letters, 16) + random(`key-${i}`) * 1.5} name="tap" volume={0.35} />
      ))}
      <Sound at={60} name="whoosh" />
      <Sound at={104} name="pop" />
      {times.map((at) => <Sound key={at} at={at + 6} name="thunk" volume={needed > 12 ? 0.45 : 0.7} />)}
      <Sound at={full + 4} name="ding" />
      <Sound at={240} name="pop" />
      {brand.music && <Music volume={0.2} />}
    </Stage>
  );
}
