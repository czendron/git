// ~31 s: paper card → scan the sign → team stamps → card fills → your brand → numbers → call to action.
import { AbsoluteFill, Easing, Img, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { C } from '../brand.js';
import { box, img, size } from '../data.js';
import { Burst, CameraView, Counter, Cup, PaperCard, SignStand, StaffCamera } from '../lib/art.jsx';
import { camera, pop, tween } from '../lib/motion.js';
import { centre, onCanvas, onScreen, Phone, SCREEN, Shot } from '../lib/Phone.jsx';
import { Chip, EndCard, Enter, Gift, Music, Sound, Stage, StampMark, StampWipe, Step, Tap, Texture, thunk, TILTS, Words } from '../lib/ui.jsx';

export const EXPLAINER_FRAMES = 930;
const AT = { hook: [0, 108], scan: [92, 228], team: [306, 202], fill: [494, 178], brand: [658, 102], numbers: [746, 96], end: [828, 102] };

// ---- 1. The problem ----
function Hook() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const settle = pop(frame, fps, -4, { damping: 11 });
  const fall = tween(frame, 46, 70, 0, 1, Easing.in(Easing.quad));
  const stain = tween(frame, 24, 29, 0, 1);
  const rise = pop(frame, fps, 58, { damping: 17, stiffness: 120 });
  return (
    <Stage>
      <Texture />
      <div style={{ position: 'absolute', top: 310, left: 60, right: 60 }}>
        {frame < 52
          ? <Words text={'Paper cards get\nleft at home.'} delay={-30} size={112} highlight={['left', 'at', 'home']} />
          : <Words text={'Put yours on\ntheir phone.'} delay={52} size={118} highlight={['phone']} />}
      </div>
      <div style={{ position: 'absolute', left: 110, top: 800, transform: `translateY(${fall * 1300}px) rotate(${-6 - 34 * fall}deg) scale(${1.08 - 0.08 * settle})` }}>
        <PaperCard width={860} ticks={3} stain={stain} />
      </div>
      {frame >= 56 && (
        <Phone width={580} style={{ left: 250, top: 690 + (1 - rise) * 1300, transform: `rotate(${(1 - rise) * 9}deg)` }}>
          <Shot name="card-3" />
        </Phone>
      )}
      <Sound at={1} name="thunk" volume={0.5} />
      <Sound at={25} name="splat" volume={0.6} />
      <Sound at={46} name="whoosh" volume={0.7} />
    </Stage>
  );
}

// ---- 2. The customer ----
function Scan() {
  const frame = useCurrentFrame();
  const move = tween(frame, 80, 98, 0, 1, Easing.bezier(0.5, 0, 0.2, 1));
  const enter = tween(frame, 16, 34, 0, 1);
  const width = 450 + 150 * move;
  const left = 588 + (240 - 588) * move;
  const top = 860 + (610 - 860) * move + (1 - enter) * 1100;
  const phone = { left: 240, top: 610, width: 600 };
  const button = onCanvas(phone, centre('landing', 'button'));
  const poster = size('poster');
  const qr = box('poster', 'qr');
  const linkPoint = { x: SCREEN.w / 2, y: 150 + 300 * (poster.h / poster.w) + 22 + 24 };
  const linkCam = onCanvas({ left: 588, top: 860, width: 450 }, linkPoint);
  const zoom = camera(frame, [[0, 540, 960, 1], [146, 540, 960, 1], [220, 540, 940, 1.06]]);
  const screenIn = tween(frame, 98, 106, 0, 1);
  return (
    <Stage>
      <Texture />
      <AbsoluteFill style={zoom}>
        <div style={{ opacity: 1 - move, transform: `translateX(${-260 * move}px)` }}>
          <Counter top={1500} height={520} />
          <SignStand width={404} style={{ left: 92, top: 838 }} />
          <div style={{ position: 'absolute', left: 868, top: 1360 }}><Cup width={150} /></div>
        </div>
        <Phone width={width} dark={frame < 102} bg={frame < 102 ? '#000' : C.soft} style={{ left, top, transform: `rotate(${-5 * (1 - tween(frame, 60, 72, 0, 1))}deg)` }}>
          {frame < 106 && <CameraView lockAt={46} linkAt={58} />}
          {frame >= 98 && frame < 140 && <Shot name="landing" style={{ opacity: screenIn }} />}
          {frame >= 140 && <Shot name="card-0" style={{ transform: `scale(${tween(frame, 140, 148, 0.95, 1)})`, opacity: tween(frame, 140, 144, 0.4, 1) }} />}
        </Phone>
        <Tap x={linkCam.x} y={linkCam.y} at={76} />
        <Tap x={button.x} y={button.y} at={130} />
      </AbsoluteFill>
      {frame < 142
        ? <Step n={1} text={'They scan the sign\non your counter.'} delay={6} />
        : <Step n={1} text={'No app.\nNo sign-up.'} delay={142} />}
      <Sound at={46} name="focus" volume={0.5} />
      <Sound at={76} name="tap" />
      <Sound at={130} name="tap" />
      <Sound at={136} name="pop" volume={0.8} />
    </Stage>
  );
}

// ---- 3. The team ----
function Team() {
  const frame = useCurrentFrame();
  const phone = { left: 240, top: 640, width: 600 };
  const add = onCanvas(phone, centre('staff-5', 'add1'));
  const card = onCanvas(phone, centre('staff-6', 'card'));
  // Zoom targets sit below the headline: the focus point lands a little under mid-screen.
  const zoom = camera(frame, [
    [0, 540, 960, 1], [68, 540, 960, 1], [92, add.x, add.y - 150, 1.42], [112, add.x, add.y - 150, 1.42],
    [130, card.x, card.y - 140, 1.3], [146, card.x, card.y - 140, 1.3], [166, 540, 960, 1],
  ]);
  const LAND = 112;
  const land = thunk(frame, LAND);
  const before = onScreen(box('staff-5', 'slots', 5));
  const after = onScreen(box('staff-6', 'slots', 5));
  const undo = onScreen(box('staff-6', 'undo'));
  return (
    <Stage bg={C.ink} color="#fff">
      <Texture opacity={0.1} />
      <AbsoluteFill style={zoom}>
        <Phone width={600} style={{ left: phone.left, top: phone.top }}>
          {frame < 58 && <StaffCamera scanFrom={16} beepAt={46} />}
          {frame >= 58 && frame < LAND - 4 && <Shot name="staff-5" />}
          {frame >= LAND - 4 && <Shot name="staff-6" />}
          {/* hide the new stamp until it lands: the empty slot from the screen before */}
          {frame >= LAND - 4 && frame < LAND + 14 && (
            <div style={{ position: 'absolute', left: after.x - 5, top: after.y - 5, width: after.w + 10, height: after.h + 10, overflow: 'hidden', borderRadius: '50%' }}>
              <Shot name="staff-5" style={{ left: -(before.x - 5), top: SCREEN.bar - (before.y - 5) }} />
            </div>
          )}
          {land && frame < LAND + 14 && (
            <StampMark size={after.w + 8} index={5} style={{ position: 'absolute', left: after.x - 4, top: after.y - 4, opacity: land.opacity, transform: `rotate(${TILTS[5] + land.turn}deg) scale(${land.scale})` }} />
          )}
          {frame >= 150 && frame < 184 && (
            <div style={{ position: 'absolute', left: undo.x - 8, top: undo.y - 4, width: undo.w + 16, height: undo.h + 8, borderRadius: 14, border: `3px solid ${C.brand}`, opacity: tween(frame, 150, 156, 0, 1), transform: `scale(${1 + 0.08 * Math.sin((frame - 150) / 3)})` }} />
          )}
        </Phone>
        <Tap x={add.x} y={add.y} at={94} />
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 660, background: `linear-gradient(${C.ink} 90%, transparent)` }} />
      {frame < 70 && <Step n={2} text={'Your team scans\nit with the shop phone.'} delay={6} color="#fff" size={70} />}
      <div style={{ position: 'absolute', left: 34, top: 1404 }}>
        <Chip delay={20} bg="#fff" color={C.ink} size={28} style={{ boxShadow: '0 8px 24px rgba(0,0,0,.35)' }}>Demo data</Chip>
      </div>
      {frame >= 70 && frame < 150 && <Step n={2} text={'And taps to add\nthe stamp.'} delay={70} color="#fff" />}
      {frame >= 150 && <Step n={2} text={'Slipped?\nTap Undo.'} delay={150} color="#fff" />}
      <Sound at={46} name="beep" />
      <Sound at={94} name="tap" />
      <Sound at={LAND + 6} name="thunk" />
    </Stage>
  );
}

// ---- 4. The card fills ----
export function FloatingCard({ name, width, style, children }) {
  const s = size(name);
  const height = width * (s.h / s.w);
  const k = width / s.w;
  return (
    <div style={{ position: 'absolute', width, height, ...style }}>
      <Img src={img(name)} style={{ width, height, display: 'block', filter: 'drop-shadow(0 40px 45px rgba(40,15,0,.35))' }} />
      {children?.(k)}
    </div>
  );
}

// The app's stamp landing on slot i of a floating card.
export function Landing({ name, k, i, at }) {
  const frame = useCurrentFrame();
  const t = thunk(frame, at);
  if (!t) return null;
  const slot = box(name, 'slots', i);
  return (
    <StampMark size={(slot.w + 24) * k} index={i} style={{ position: 'absolute', left: (slot.x - 12) * k, top: (slot.y - 12) * k, opacity: t.opacity, transform: `rotate(${TILTS[i] + t.turn}deg) scale(${t.scale})` }} />
  );
}

function Fill() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = pop(frame, fps, 4, { damping: 14, stiffness: 120 });
  const tilt = tween(frame, 120, 170, 0, 1);
  const name = frame < 44 ? 'face-s6' : frame < 66 ? 'face-s7' : 'face-s8';
  const width = 790;
  const s = size(name);
  const gift = box('face-s8', 'slots', 8);
  const k = width / s.w;
  const left = (1080 - width) / 2;
  const giftPos = { x: left + (gift.x + gift.w / 2) * k, y: 630 + (gift.y + gift.h / 2) * k };
  const bounce = frame >= 68 && frame < 88 ? 1 + 0.25 * Math.sin(((frame - 68) / 20) * Math.PI) : 1;
  return (
    <Stage bg={C.brand} color={C.ink}>
      <Texture color="#fff" opacity={0.22} />
      <div style={{ position: 'absolute', top: 300, left: 60, right: 60 }}>
        {frame < 70
          ? <Words text={'Their card\nfills up.'} delay={6} size={130} />
          : <Words text={'Full card?\nFree coffee.'} delay={70} size={130} highlight={['Free', 'coffee']} highlightColor="#fff" />}
      </div>
      <FloatingCard name={name} width={width} style={{ left, top: 630 + (1 - enter) * 900, transform: `rotate(${-2.5 * tilt}deg) scale(${1 + 0.05 * tilt})` }}>
        {(scale) => (
          <>
            {frame < 44 && <Landing name="face-s6" k={scale} i={6} at={30} />}
            {frame >= 44 && frame < 66 && <Landing name="face-s7" k={scale} i={7} at={52} />}
            {frame >= 68 && frame < 90 && (
              <div style={{ position: 'absolute', left: gift.x * scale, top: gift.y * scale, width: gift.w * scale, height: gift.h * scale, borderRadius: '50%', background: C.brand, display: 'grid', placeItems: 'center', transform: `scale(${bounce}) rotate(${(bounce - 1) * -40}deg)` }}>
                <Gift size={gift.w * scale} color="#141726" />
              </div>
            )}
          </>
        )}
      </FloatingCard>
      <Burst x={giftPos.x} y={giftPos.y} at={70} />
      <Sound at={36} name="thunk" />
      <Sound at={58} name="thunk" />
      <Sound at={70} name="chime" />
    </Stage>
  );
}

// ---- 5. Your brand ----
export const VARIANTS = ['main', 'espresso', 'reef', 'pink', 'ink'];

export function Deck({ from = 0, every = 17, width = 760, top = 660, names = VARIANTS }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shown = Math.max(0, Math.min(names.length - 1, Math.floor((frame - from) / every)));
  return names.slice(0, shown + 1).map((key, i) => {
    const p = pop(frame, fps, from + i * every, { damping: 15, stiffness: 140 });
    const behind = shown - i;
    const rotate = [-3, 4, -5, 3, -2][i % 5] * (behind ? 1.4 : 0.6);
    return (
      <FloatingCard key={key} name={`variant-${key}`} width={width} style={{
        left: (1080 - width) / 2 + (1 - p) * 700 - behind * 14,
        top: top - behind * 30 - (1 - p) * 120,
        transform: `rotate(${rotate + (1 - p) * 18}deg) scale(${1 - Math.min(behind, 3) * 0.035})`,
        filter: behind ? `brightness(${1 - Math.min(behind, 3) * 0.06})` : 'none',
      }} />
    );
  });
}

function Brand() {
  return (
    <Stage>
      <Texture />
      <div style={{ position: 'absolute', top: 280, left: 60, right: 60 }}>
        <Words text={'Your café,\nyour card.'} delay={4} size={124} highlight={['your', 'card']} />
        <Words text="Your logo, colours and reward." delay={14} size={48} weight={700} color={C.muted} style={{ marginTop: 28, letterSpacing: '-0.01em' }} />
      </div>
      <Deck from={10} every={17} width={740} top={780} />
      {VARIANTS.map((v, i) => <Sound key={v} at={10 + i * 17} name="pop" volume={0.7} />)}
    </Stage>
  );
}

// ---- 6. Numbers ----
export function StatsTiles({ from = 6, width = 920, top = 800, highlightAt = 46 }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = size('stats');
  const k = width / s.w;
  const left = (1080 - width) / 2;
  const tiles = [0, 1, 2, 3].map((i) => box('stats', 'tiles', i));
  return (
    <>
      {tiles.map((t, i) => {
        const p = pop(frame, fps, from + i * 6, { damping: 12 });
        const marked = i === 3 && frame >= highlightAt;
        return (
          <div key={i} style={{
            position: 'absolute', left: left + t.x * k, top: top + t.y * k, width: t.w * k, height: t.h * k, overflow: 'hidden',
            borderRadius: 60 * k, opacity: Math.min(1, p * 1.5), transform: `scale(${(0.7 + 0.3 * p) * (marked ? 1 + 0.05 * pop(frame, fps, highlightAt) : 1)})`,
            boxShadow: marked ? `0 0 0 8px ${C.brand}, 0 30px 50px -24px rgba(23,17,13,.4)` : '0 30px 50px -30px rgba(23,17,13,.35)',
            zIndex: marked ? 2 : 1,
          }}>
            <Img src={img('stats')} style={{ position: 'absolute', left: -t.x * k, top: -t.y * k, width, height: s.h * k }} />
          </div>
        );
      })}
    </>
  );
}

function Numbers() {
  return (
    <Stage>
      <Texture />
      <div style={{ position: 'absolute', top: 310, left: 60, right: 60 }}>
        <Words text={'See who\ncomes back.'} delay={2} size={128} highlight={['back']} />
        <Words text="Right on your shop phone." delay={12} size={48} weight={700} color={C.muted} style={{ marginTop: 28 }} />
      </div>
      <StatsTiles from={6} top={830} highlightAt={46} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 1372, textAlign: 'center' }}>
        <Chip delay={10} bg={C.ink} color="#fff" size={34}>Demo data</Chip>
      </div>
      {[0, 1, 2, 3].map((i) => <Sound key={i} at={6 + i * 6} name="pop" volume={0.55} />)}
    </Stage>
  );
}

export function Explainer() {
  const at = ([from, frames]) => ({ from, durationInFrames: frames });
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <Sequence {...at(AT.hook)}><Hook /></Sequence>
      <Sequence {...at(AT.scan)}><Scan /></Sequence>
      <Sequence {...at(AT.team)}><Enter from="left"><Team /></Enter></Sequence>
      <Sequence {...at(AT.fill)}><Fill /></Sequence>
      <Sequence {...at(AT.brand)}><Enter from="up"><Brand /></Enter></Sequence>
      <Sequence {...at(AT.numbers)}><Enter from="left"><Numbers /></Enter></Sequence>
      <Sequence {...at(AT.end)}><EndCard /></Sequence>
      <StampWipe at={AT.scan[0]} x={840} y={1400} />
      <StampWipe at={AT.fill[0]} x={540} y={1500} frames={11} />
      <StampWipe at={AT.end[0]} color={C.ink} frames={11} />
      <Sound at={AT.scan[0] - 8} name="whoosh" />
      <Sound at={AT.team[0]} name="whoosh" volume={0.6} />
      <Sound at={AT.fill[0] - 8} name="whoosh" volume={0.7} />
      <Sound at={AT.brand[0]} name="whoosh" volume={0.5} />
      <Sound at={AT.numbers[0]} name="whoosh" volume={0.5} />
      <Music />
    </AbsoluteFill>
  );
}
