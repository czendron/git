// 16 s (calendar piece 8): "New barista? This is the whole screen."
import { AbsoluteFill, Sequence, useCurrentFrame } from 'remotion';
import { C } from '../brand.js';
import { PhoneStamp, StaffCamera } from '../lib/art.jsx';
import { camera, tween } from '../lib/motion.js';
import { centre, onCanvas, Phone, Shot } from '../lib/Phone.jsx';
import { Chip, EndCard, Music, Sound, Stage, StampWipe, Tap, Texture, Words } from '../lib/ui.jsx';

export const TEAM_FRAMES = 474;
const T = { scan: 62, cam: 74, found: 126, add1: 164, add2: 236, redeem: 288, next: 352, again: 364, end: 396 };

const Headline = ({ from, until, text, sub, highlight, size = 100 }) => {
  const frame = useCurrentFrame();
  if (frame < from || frame >= until) return null;
  return (
    <div style={{ position: 'absolute', top: 290, left: 50, right: 50 }}>
      <Words text={text} delay={from} size={size} color="#fff" highlight={highlight} />
      {sub && <Words text={sub} delay={from + 8} size={48} weight={700} color="rgba(255,255,255,.72)" style={{ marginTop: 22, letterSpacing: '-0.01em' }} />}
    </div>
  );
};

function Screen() {
  const frame = useCurrentFrame();
  const phone = { left: 240, top: 640, width: 600 };
  const at = (name, key) => onCanvas(phone, centre(name, key));
  const start = at('staff-scan', 'start');
  const add1 = at('staff-5', 'add1');
  const add2 = at('staff-6', 'add2');
  const redeem = at('staff-8', 'redeem');
  const next = at('staff-redeemed', 'next');
  const rise = tween(frame, 0, 20, 0, 1);
  const LIFT = 110;
  const zoom = camera(frame, [
    [0, 540, 960, 1], [T.found + 10, 540, 960, 1], [T.add1 - 8, 540, 1040, 1.12], [T.redeem + 20, 540, 1040, 1.12], [T.next - 10, 540, 960, 1],
  ]);
  return (
    <>
      <AbsoluteFill style={zoom}>
        <Phone width={phone.width} style={{ left: phone.left, top: phone.top + (1 - rise) * LIFT }}>
          {(frame < T.cam || frame >= T.again) && <Shot name="staff-scan" />}
          {frame >= T.cam && frame < T.found && (
            <Sequence from={T.cam} layout="none"><StaffCamera scanFrom={10} beepAt={40} /></Sequence>
          )}
          {frame >= T.found && frame < T.add1 + 14 && <Shot name="staff-5" />}
          {frame >= T.add1 + 14 && frame < T.add2 + 14 && (
            <>
              <Shot name="staff-6" />
              <PhoneStamp before="staff-5" after="staff-6" slot={5} at={T.add1 + 16} />
            </>
          )}
          {frame >= T.add2 + 14 && frame < T.redeem + 14 && (
            <>
              <Shot name="staff-8" />
              <PhoneStamp before="staff-6" after="staff-8" slot={6} at={T.add2 + 16} />
              <PhoneStamp before="staff-6" after="staff-8" slot={7} at={T.add2 + 24} />
            </>
          )}
          {frame >= T.redeem + 14 && frame < T.again && <Shot name="staff-redeemed" />}
        </Phone>
        <Tap x={start.x} y={start.y} at={T.scan} size={130} color="#fff" />
        <Tap x={add1.x} y={add1.y} at={T.add1} />
        <Tap x={add2.x} y={add2.y} at={T.add2} />
        <Tap x={redeem.x} y={redeem.y} at={T.redeem} color="#35e07f" />
        <Tap x={next.x} y={next.y} at={T.next} />
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 630, background: `linear-gradient(${C.ink} 96%, transparent)` }} />
    </>
  );
}

export function TeamScreen() {
  return (
    <Stage bg={C.ink} color="#fff">
      <Texture opacity={0.1} />
      <Sequence durationInFrames={T.end} layout="none">
        <Screen />
        <Headline from={-30} until={T.scan} text={'New barista?\nThis is the\nwhole screen.'} highlight={['barista']} size={96} />
        <Headline from={T.scan} until={T.add1 - 12} text="Scan their card." sub="Or type its six-character code." highlight={['Scan']} />
        <Headline from={T.add1 - 12} until={T.add2 - 14} text="Tap +1." sub="Slipped? Tap Undo." highlight={['+1']} />
        <Headline from={T.add2 - 14} until={T.redeem - 14} text="Two coffees? +2." highlight={['+2']} />
        <Headline from={T.redeem - 14} until={T.next - 18} text={'Full card?\nRedeem.'} highlight={['Redeem']} />
        <Headline from={T.next - 18} until={T.end} text={'Next card.\nThat’s it.'} highlight={['it']} />
        <div style={{ position: 'absolute', left: 34, top: 1404 }}>
          <Chip delay={4} bg="#fff" color={C.ink} size={28} style={{ boxShadow: '0 8px 24px rgba(0,0,0,.35)' }}>Demo data</Chip>
        </div>
      </Sequence>
      <Sequence from={T.end}><EndCard /></Sequence>
      <StampWipe at={T.end} color={C.ink} frames={10} />
      <Sound at={T.scan} name="tap" />
      <Sound at={T.cam + 40} name="beep" />
      <Sound at={T.add1} name="tap" />
      <Sound at={T.add1 + 22} name="thunk" />
      <Sound at={T.add2} name="tap" />
      <Sound at={T.add2 + 22} name="thunk" />
      <Sound at={T.add2 + 30} name="thunk" />
      <Sound at={T.redeem} name="tap" />
      <Sound at={T.redeem + 14} name="chime" />
      <Sound at={T.next} name="tap" />
      <Music volume={0.26} />
    </Stage>
  );
}
