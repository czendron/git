// Your own phone video, with the brand on top: title, timed captions and the end card.
import { AbsoluteFill, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import brand, { C } from './brand.js';
import { pop, tween } from './lib/motion.js';
import { EndCard, Lockup, Stage, Words } from './lib/ui.jsx';

export const END_FRAMES = 90;
export const footageFrames = ({ durationInSeconds, endCard }, fps = 30) =>
  Math.max(1, Math.floor(durationInSeconds * fps)) + (endCard ? END_FRAMES : 0);

// *stars* mark the words to paint orange.
const rich = (text) => text.split('*').map((part, i) => (
  <span key={i} style={{ color: i % 2 ? C.brand : undefined }}>{part}</span>
));

function Caption({ text, from, to }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = pop(frame, fps, from, { damping: 14 });
  if (frame < from || frame >= to) return null;
  return (
    <div style={{ position: 'absolute', left: 70, right: 70, bottom: 480, display: 'flex', justifyContent: 'center' }}>
      <div style={{
        background: 'rgba(23,17,13,.92)', color: '#fff', borderRadius: 36, padding: '30px 46px', textAlign: 'center',
        fontSize: 64, fontWeight: 800, lineHeight: 1.14, letterSpacing: '-0.02em', whiteSpace: 'pre-line',
        opacity: Math.min(1, p * 1.6), transform: `translateY(${(1 - p) * 40}px) scale(${0.92 + 0.08 * p})`,
      }}>{rich(text)}</div>
    </div>
  );
}

export function Footage({ video, durationInSeconds, captions = [], endCard = true, title = '' }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const length = Math.max(1, Math.floor(durationInSeconds * fps));
  return (
    <Stage bg={C.ink} color="#fff">
      <Sequence durationInFrames={length}>
        {video
          ? <OffthreadVideo src={staticFile(video)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : (
            <AbsoluteFill style={{ background: `linear-gradient(160deg, #5a3b28, ${C.ink})`, justifyContent: 'center', alignItems: 'center', fontSize: 56, fontWeight: 800, opacity: 0.8 }}>
              Your phone footage goes here
            </AbsoluteFill>
          )}
      </Sequence>
      <AbsoluteFill style={{ background: 'linear-gradient(rgba(10,6,3,.45), transparent 22%, transparent 58%, rgba(10,6,3,.5))' }} />
      {title && frame < Math.min(length, 75) && (
        <div style={{ position: 'absolute', top: 390, left: 60, right: 60, textShadow: '0 4px 26px rgba(0,0,0,.6)', opacity: tween(frame, 66, 74, 1, 0) }}>
          <Words text={title} delay={-30} size={104} color="#fff" />
        </div>
      )}
      {captions.map((caption, i) => (
        <Caption key={i} text={caption.text} from={Math.round(caption.from * fps)} to={Math.min(length, Math.round(caption.to * fps))} />
      ))}
      <div style={{ position: 'absolute', top: 268, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
        <div style={{ background: 'rgba(255,255,255,.94)', borderRadius: 999, padding: '14px 30px 14px 24px' }}>
          <Lockup size={36} />
        </div>
      </div>
      {endCard && <Sequence from={length}><EndCard cta={brand.cta} /></Sequence>}
    </Stage>
  );
}
