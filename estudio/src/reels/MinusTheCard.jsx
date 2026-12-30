// 12 s (calendar piece 1): "Your coffee card. Minus the card."
import { AbsoluteFill, Easing, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { C } from '../brand.js';
import { box, size } from '../data.js';
import { Burst, CameraView, Counter, demoFace, PaperCard, SignStand, StampingCard } from '../lib/art.jsx';
import { pop, tween } from '../lib/motion.js';
import { onCanvas, Phone, SCREEN, Shot } from '../lib/Phone.jsx';
import { EndCard, Music, Sound, Stage, StampMark, StampWipe, Tap, Texture, thunk, Words } from '../lib/ui.jsx';

export const MINUS_FRAMES = 372;
const STAMPS_AT = Array.from({ length: 8 }, (_, i) => 22 + i * 12);

function Hook() {
  const frame = useCurrentFrame();
  const slam = thunk(frame, -6) ?? { opacity: 1, scale: 1, turn: 0 };
  const shake = frame > 2 && frame < 12 ? Math.sin(frame * 2.3) * (12 - frame) * 2 : 0;
  const strike = tween(frame, 34, 42, 0, 1);
  const fly = tween(frame, 46, 66, 0, 1, Easing.in(Easing.cubic));
  return (
    <Stage bg={C.brand}>
      <Texture color="#fff" opacity={0.2} />
      <AbsoluteFill style={{ transform: `translateY(${shake}px)` }}>
        <div style={{ position: 'absolute', top: 290, left: 40, right: 40 }}>
          <Words text="Your coffee card." delay={-30} size={108} />
          {frame >= 36 && <Words text="Minus the card." delay={36} size={108} color="#fff" style={{ marginTop: 14 }} />}
        </div>
        <div style={{ position: 'absolute', left: 140, top: 660, transform: `translate(${fly * 1100}px, ${fly * -160}px) rotate(${-7 + fly * 38}deg)` }}>
          <PaperCard width={800} ticks={5} stain={1} />
          <svg width="800" height="488" style={{ position: 'absolute', left: 0, top: 0 }}>
            <path d="M40 440 L760 50" stroke={C.ink} strokeWidth="34" strokeLinecap="round" fill="none" strokeDasharray="830" strokeDashoffset={830 * (1 - strike)} />
          </svg>
        </div>
        <div style={{ position: 'absolute', left: 590 - 260 * fly, top: 950 + 30 * fly, opacity: slam.opacity, transform: `scale(${slam.scale * (1 + 0.35 * fly)}) rotate(${slam.turn}deg)` }}>
          <StampMark size={430} color={C.ink} ink="#fff" />
        </div>
      </AbsoluteFill>
      <Sound at={2} name="thunk" />
      <Sound at={34} name="whoosh" volume={0.5} />
      <Sound at={46} name="whoosh" volume={0.8} />
    </Stage>
  );
}

function ScanSign() {
  const frame = useCurrentFrame();
  const enter = tween(frame, 4, 22, 0, 1);
  const open = tween(frame, 52, 60, 0, 1);
  const phone = { left: 560, top: 830, width: 470 };
  const poster = size('poster');
  const link = onCanvas(phone, { x: SCREEN.w / 2, y: 150 + 300 * (poster.h / poster.w) + 46 });
  const slot = box('card-0', 'ticket');
  return (
    <Stage>
      <Texture />
      <Counter top={1500} height={420} />
      <SignStand width={420} style={{ left: 74, top: 814 }} />
      <Phone width={phone.width} dark={open < 0.5} bg={open < 0.5 ? '#000' : C.soft} style={{ left: phone.left, top: phone.top + (1 - enter) * 1100, transform: `rotate(${-5 * (1 - open)}deg)` }}>
        {open < 1 && <CameraView lockAt={24} linkAt={32} />}
        {slot && open > 0 && <Shot name="card-0" style={{ opacity: open }} />}
      </Phone>
      <Tap x={link.x} y={link.y} at={46} />
      <div style={{ position: 'absolute', top: 330, left: 60, right: 60 }}>
        <Words text={'Scan the sign.'} delay={2} size={124} highlight={['Scan']} />
        <Words text={'On your counter. No app.'} delay={12} size={56} weight={700} color={C.muted} style={{ marginTop: 26, letterSpacing: '-0.01em' }} />
      </div>
      <Sound at={24} name="focus" volume={0.5} />
      <Sound at={46} name="tap" />
      <Sound at={54} name="pop" />
    </Stage>
  );
}

function GetStamped() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = pop(frame, fps, 0, { damping: 15, stiffness: 130 });
  const full = STAMPS_AT[7] + 8;
  const width = 830;
  const base = demoFace(0);
  const k = width / base.w;
  const left = (1080 - width) / 2;
  const top = 640;
  const gift = base.slots[8];
  return (
    <Stage bg={C.ink} color="#fff">
      <Texture opacity={0.12} />
      <div style={{ position: 'absolute', top: 330, left: 60, right: 60 }}>
        {frame < full + 16
          ? <Words text="Get stamped." delay={4} size={132} highlight={['stamped']} />
          : <Words text="Reward ready." delay={full + 16} size={132} highlight={['Reward']} />}
      </div>
      <StampingCard face={demoFace} times={STAMPS_AT} width={width} left={left} top={top + (1 - enter) * 700} />
      <Burst x={left + (gift.x + gift.w / 2) * k} y={top + (gift.y + gift.h / 2) * k} at={full + 14} />
      {STAMPS_AT.map((at) => <Sound key={at} at={at + 6} name="thunk" volume={0.75} />)}
      <Sound at={full + 14} name="chime" />
    </Stage>
  );
}

export function MinusTheCard() {
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <Sequence durationInFrames={72}><Hook /></Sequence>
      <Sequence from={66} durationInFrames={84}><ScanSign /></Sequence>
      <Sequence from={150} durationInFrames={150}><GetStamped /></Sequence>
      <Sequence from={300} durationInFrames={72}><EndCard /></Sequence>
      <StampWipe at={66} x={900} y={1500} color={C.ink} />
      <StampWipe at={150} x={540} y={1500} color={C.brand} frames={11} />
      <StampWipe at={300} color={C.ink} frames={10} />
      <Music volume={0.3} />
    </AbsoluteFill>
  );
}
