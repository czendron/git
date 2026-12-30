import { Composition } from 'remotion';
import { Slide } from './carousels/Slide.jsx';
import { CAROUSELS } from './carousels/slides.jsx';
import { Footage, footageFrames } from './Footage.jsx';
import { CafeCard, CAFE_FRAMES, sampleCafe } from './reels/CafeCard.jsx';
import { CounterRhythm, RHYTHM_FRAMES } from './reels/CounterRhythm.jsx';
import { Explainer, EXPLAINER_FRAMES } from './reels/Explainer.jsx';
import { MinusTheCard, MINUS_FRAMES } from './reels/MinusTheCard.jsx';
import { TeamScreen, TEAM_FRAMES } from './reels/TeamScreen.jsx';

const REEL = { width: 1080, height: 1920, fps: 30 };

const CarouselSlide = ({ name, index }) => {
  const [theme, content] = CAROUSELS[name][index];
  return <Slide t={theme} index={index} total={CAROUSELS[name].length}>{content(theme)}</Slide>;
};

export const Root = () => (
  <>
    <Composition id="reel-explainer" component={Explainer} durationInFrames={EXPLAINER_FRAMES} {...REEL} />
    <Composition id="reel-minus-the-card" component={MinusTheCard} durationInFrames={MINUS_FRAMES} {...REEL} />
    <Composition id="reel-team-screen" component={TeamScreen} durationInFrames={TEAM_FRAMES} {...REEL} />
    <Composition id="reel-counter-rhythm" component={CounterRhythm} durationInFrames={RHYTHM_FRAMES} {...REEL} />
    <Composition id="cafe-card" component={CafeCard} durationInFrames={CAFE_FRAMES} {...REEL} defaultProps={{ cafe: sampleCafe() }} />
    <Composition
      id="footage" component={Footage} durationInFrames={330} {...REEL}
      defaultProps={{ video: null, durationInSeconds: 8, captions: [{ from: 1, to: 4, text: 'Customers *scan* the sign.' }], endCard: true, title: 'This goes on\nyour counter.' }}
      calculateMetadata={({ props }) => ({ durationInFrames: footageFrames(props) })}
    />
    {Object.entries(CAROUSELS).map(([name, slides]) => slides.map((_, index) => (
      // Slides are rendered as frame 0; the length only lets pictures freeze a later moment.
      <Composition key={`${name}-${index}`} id={`carousel-${name}-${index + 1}`} component={CarouselSlide} width={1080} height={1350} fps={30} durationInFrames={240} defaultProps={{ name, index }} />
    )))}
  </>
);
