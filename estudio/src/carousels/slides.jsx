// The four carousels of the 30-day calendar. Each entry is one slide: (theme) => content.
import { Freeze, Img } from 'remotion';
import brand, { C } from '../brand.js';
import { box, img, META, size } from '../data.js';
import { Burst, CameraView, Counter, PaperCard, SignStand, StaffCamera } from '../lib/art.jsx';
import { Phone, Shot } from '../lib/Phone.jsx';
import { StampMark } from '../lib/ui.jsx';
import { FloatingCard, StatsTiles } from '../reels/Explainer.jsx';
import { Pill, Sub, THEMES, theme, Title } from './Slide.jsx';

const Card = ({ name, width, left, top, rotate = 0 }) => (
  <FloatingCard name={name} width={width} style={{ left, top, transform: `rotate(${rotate}deg)` }} />
);
const Screen = ({ name, width, left, top, rotate = 0, children }) => (
  <Phone width={width} style={{ left, top, transform: `rotate(${rotate}deg)` }}>
    {name ? <Shot name={name} /> : children}
  </Phone>
);

const Step = ({ n, t }) => (
  <div style={{ position: 'absolute', right: 80, top: 40, width: 104, height: 104, transform: 'rotate(-8deg)' }}>
    <StampMarkNumber n={n} t={t} />
  </div>
);
const StampMarkNumber = ({ n, t }) => (
  <>
    <svg viewBox="0 0 48 48" width="104" height="104"><circle cx="24" cy="24" r="23" fill={t.mark} /><circle cx="24" cy="24" r="18.5" fill="none" stroke={t.markInk} strokeWidth="1.2" strokeDasharray="1.6 2.6" opacity="0.6" /></svg>
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 52, fontWeight: 900, color: t.markInk }}>{n}</div>
  </>
);

// Outline over part of a screenshot, to point at it.
const Ring = ({ rect, color = C.brand, pad = 12, radius = 22 }) => (
  <div style={{ position: 'absolute', left: rect.x - pad, top: rect.y - pad, width: rect.w + pad * 2, height: rect.h + pad * 2, borderRadius: radius, border: `7px solid ${color}`, boxSizing: 'border-box', boxShadow: '0 10px 30px rgba(0,0,0,.25)' }} />
);

// Where a box of a screenshot lands on the canvas when that shot is in a phone.
const onPhone = (name, key, { left, top, width }) => {
  const b = box(name, key);
  const k = width / 416;
  return { x: left + (13 + b.x / 3) * k, y: top + (13 + 54 + b.y / 3) * k, w: (b.w / 3) * k, h: (b.h / 3) * k };
};

const EndSlide = ({ t }) => (
  <>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 260, display: 'flex', justifyContent: 'center' }}>
      <StampMark size={300} color={C.brand} ink="#fff" />
    </div>
    <Title t={t} top={630} size={brand.name.length > 14 ? 96 : 118} align="center">{brand.name}</Title>
    <Sub t={t} top={790} size={56} align="center">{brand.tagline.replace('regulars', '*regulars*')}</Sub>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 960, display: 'flex', justifyContent: 'center' }}>
      <Pill bg={C.brand} color={C.ink} size={44} style={{ position: 'static' }}>{brand.cta}</Pill>
    </div>
  </>
);

// ---- 1. Three steps (calendar piece 2) ----
const threeSteps = [
  [THEMES.soft, (t) => (
    <>
      <Title t={t} size={100}>{'A stamp card\nwith *no app.*\nHere’s the\nwhole thing.'}</Title>
      <SignStand width={340} style={{ left: 66, top: 690 }} />
      <Screen name="card-3" width={430} left={578} top={640} rotate={5} />
    </>
  )],
  [THEMES.soft, (t) => (
    <>
      <Step n={1} t={t} />
      <Title t={t}>{'Customers scan\nthe sign on\n*your counter.*'}</Title>
      <Counter top={1130} height={260} />
      <SignStand width={390} style={{ left: 62, top: 560 }} />
      <Phone width={420} dark bg="#000" style={{ left: 580, top: 500, transform: 'rotate(-6deg)' }}>
        <Freeze frame={70}><CameraView lockAt={20} linkAt={30} /></Freeze>
      </Phone>
    </>
  )],
  [THEMES.ink, (t) => (
    <>
      <Step n={2} t={t} />
      <Title t={t} size={84}>{'They show their\ncard. Your team\nscans it and\ntaps *+1.*'}</Title>
      <Phone width={450} style={{ left: 74, top: 590, transform: 'rotate(-5deg)' }}>
        <Freeze frame={33}><StaffCamera scanFrom={10} beepAt={60} /></Freeze>
      </Phone>
      <Screen name="staff-6" width={450} left={556} top={660} rotate={5} />
    </>
  )],
  [THEMES.brand, (t) => (
    <>
      <Step n={3} t={t} />
      <Title t={t} size={108}>{'Card full?\n*Reward ready.*'}</Title>
      {/* behind the card, so the stamps fly out around it without covering the reward */}
      <Freeze frame={18}><Burst x={540} y={920} at={0} spread={620} count={18} /></Freeze>
      <Card name="face-8" width={730} left={175} top={500} rotate={-3} />
    </>
  )],
  [THEMES.soft, (t) => (
    <>
      <Title t={t}>{'Your logo, your\ncolours, *your\nreward.*'}</Title>
      <Card name="variant-pink" width={520} left={480} top={520} rotate={8} />
      <Card name="variant-ink" width={520} left={90} top={570} rotate={-7} />
      <Card name="variant-main" width={600} left={240} top={660} rotate={1} />
      <Pill bg={C.brand} color={C.ink} size={40} style={{ left: 80, top: 1170 }}>Café owner? DM us.</Pill>
    </>
  )],
];

// ---- 2. Paper vs phone (calendar piece 4) ----
const Pen = ({ style }) => (
  <svg viewBox="0 0 120 420" width="120" height="420" style={{ position: 'absolute', overflow: 'visible', filter: 'drop-shadow(0 20px 16px rgba(40,20,5,.3))', ...style }}>
    <rect x="34" y="0" width="52" height="300" rx="20" fill="#2346a8" />
    <rect x="34" y="40" width="52" height="30" fill="#17110d" />
    <path d="M86 20h14c8 0 10 6 10 14v110h-12V36H86z" fill="#17110d" />
    <path d="M34 300h52l-19 74h-14z" fill="#d9dde0" />
    <path d="M53 374h14l-7 34z" fill="#17110d" />
  </svg>
);

const Missing = ({ label, children }) => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
    <svg viewBox="0 0 120 120" width="140" height="140">
      <circle cx="60" cy="60" r="56" fill="#fff" />
      {children}
      <path d="M22 98L98 22" stroke={C.brand} strokeWidth="11" strokeLinecap="round" />
    </svg>
    <div style={{ fontSize: 34, fontWeight: 800 }}>{label}</div>
  </div>
);

const paperVsPhone = [
  [THEMES.soft, (t) => (
    <>
      <Title t={t} size={96}>{'Paper card vs\nphone card.\n*What actually\nchanges?*'}</Title>
      <div style={{ position: 'absolute', left: 36, top: 800, transform: 'rotate(-9deg)' }}><PaperCard width={620} ticks={4} /></div>
      <Screen name="card-4" width={430} left={590} top={610} rotate={6} />
    </>
  )],
  [THEMES.soft, (t) => (
    <>
      <Title t={t}>{'Paper gets left\n*at home.*'}</Title>
      <Sub t={t} top={382}>This one sits on the phone they already carry.</Sub>
      <div style={{ position: 'absolute', left: -70, top: 640, transform: 'rotate(-18deg)', opacity: 0.5 }}><PaperCard width={520} ticks={4} /></div>
      <Screen name="card-4" width={500} left={440} top={510} rotate={4} />
    </>
  )],
  [THEMES.soft, (t) => (
    <>
      <Title t={t}>{'Paper can’t tell\nyou *how many\ncome back.*'}</Title>
      <Sub t={t} top={494}>{'With ours, you see cards, stamps,\nrewards and repeat visits.'}</Sub>
      <Freeze frame={200}><StatsTiles from={0} width={920} top={700} highlightAt={0} /></Freeze>
      <Pill size={28} style={{ left: 80, top: 618 }}>Demo data</Pill>
    </>
  )],
  [THEMES.ink, (t) => (
    <>
      <Title t={t}>{'A new offer\nmeans new paper\ncards.'}</Title>
      <Sub t={t} top={494}>{'With ours, you change the reward\n*once* and every card updates.'}</Sub>
      <Card name="face-new-2" width={440} left={60} top={720} rotate={-8} />
      <Card name="face-new-4" width={440} left={580} top={720} rotate={8} />
      <Card name="face-new-6" width={520} left={280} top={760} />
      <Pill bg={C.brand} color={C.ink} size={38} style={{ left: 292, top: 664 }}>free coffee → free pastry</Pill>
    </>
  )],
  [THEMES.soft, (t) => (
    <>
      <Title t={t}>{'Anyone with a\npen can add\na tick.'}</Title>
      <Sub t={t} top={494}>{'With ours, only *your team* can\nstamp, with a PIN.'}</Sub>
      <div style={{ position: 'absolute', left: -40, top: 700, transform: 'rotate(-10deg)' }}><PaperCard width={640} ticks={6} /></div>
      <Pen style={{ left: 420, top: 540, transform: 'rotate(34deg)' }} />
      <Screen name="staff-login" width={420} left={600} top={660} rotate={5} />
    </>
  )],
  [THEMES.soft, (t) => (
    <>
      <Title t={t}>{'To be fair to\npaper: it needs\n*no phone* and\n*no internet.*'}</Title>
      <Sub t={t} top={580}>Ours needs both.</Sub>
      <div style={{ position: 'absolute', left: 250, top: 668, transform: 'rotate(-4deg)' }}><PaperCard width={580} ticks={5} /></div>
      <div style={{ position: 'absolute', left: 80, right: 80, top: 1036, display: 'flex', justifyContent: 'center', gap: 170 }}>
        <Missing label="No phone">
          <rect x="42" y="28" width="36" height="64" rx="8" fill="none" stroke={C.ink} strokeWidth="7" /><path d="M54 80h12" stroke={C.ink} strokeWidth="6" strokeLinecap="round" />
        </Missing>
        <Missing label="No internet">
          <path d="M28 52c18-18 46-18 64 0M40 66c11-11 29-11 40 0" fill="none" stroke={C.ink} strokeWidth="8" strokeLinecap="round" /><circle cx="60" cy="84" r="7" fill={C.ink} />
        </Missing>
      </div>
    </>
  )],
  [THEMES.ink, (t) => <EndSlide t={t} />],
];

// ---- 3. Which one looks like your café? (calendar piece 6) ----
const colours = (key) => META.cafes[key];
const lookSlide = (key, name, detail) => {
  const bg = key === 'pink' ? colours(key).accent : colours(key).accent;
  const fg = colours(key).accentInk;
  return [theme(bg, fg), (t) => {
    const s = size(`variant-${key}`);
    const width = Math.min(900, (760 * s.w) / s.h);
    return (
      <>
        <Title t={t} size={170} align="center" top={168}>{`${name}.`}</Title>
        <Sub t={t} top={372} align="center">{detail}</Sub>
        <Card name={`variant-${key}`} width={width} left={(1080 - width) / 2} top={480} rotate={-2} />
      </>
    );
  }];
};

const Callout = ({ text, style }) => <Pill bg={C.ink} size={34} style={style}>{text}</Pill>;

const whichCard = [
  [THEMES.soft, (t) => (
    <>
      <Title t={t} size={108}>{'Which one looks\nlike *your café?*'}</Title>
      <Card name="variant-espresso" width={470} left={52} top={470} rotate={-7} />
      <Card name="variant-reef" width={470} left={556} top={500} rotate={5} />
      <Card name="variant-pink" width={470} left={70} top={840} rotate={4} />
      <Card name="variant-ink" width={470} left={548} top={880} rotate={-5} />
    </>
  )],
  lookSlide('espresso', 'Espresso', '10 stamps, then a free pastry.'),
  lookSlide('reef', 'Reef', '6 stamps, then a free drink.'),
  lookSlide('pink', 'Pink', '5 stamps, then a free coffee.'),
  lookSlide('ink', 'Ink', '12 stamps, then a free toastie.'),
  [THEMES.soft, (t) => (
    <>
      <Title t={t} size={96}>{'Or your own\ncolours and\n*your logo.*'}</Title>
      <Card name="variant-main" width={620} left={230} top={530} />
      <Callout text="Your logo" style={{ left: 90, top: 496 }} />
      <Callout text="Your colours" style={{ right: 70, top: 668 }} />
      <Callout text="Your reward" style={{ left: 72, top: 960 }} />
      <Pill bg={C.brand} color={C.ink} size={40} style={{ right: 80, top: 1156 }}>Café owner? DM us.</Pill>
    </>
  )],
];

// ---- 4. Owner questions (calendar piece 9) ----
const Qa = ({ t, q, a, qSize = 88 }) => (
  <div style={{ position: 'absolute', top: 160, left: 80, right: 80 }}>
    <div style={{ fontSize: qSize, fontWeight: 900, letterSpacing: '-0.035em', lineHeight: 1.04, whiteSpace: 'pre-line' }}>{q}</div>
    <div style={{ marginTop: 30, fontSize: 46, fontWeight: 700, lineHeight: 1.24, color: t.muted, whiteSpace: 'pre-line' }}>
      {a.split('*').map((part, i) => <span key={i} style={{ color: i % 2 ? t.highlight : undefined }}>{part}</span>)}
    </div>
  </div>
);

const Row = ({ icon, title, note }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 36, background: '#fff', borderRadius: 40, padding: '46px 40px' }}>
    <svg viewBox="0 0 48 48" width="104" height="104" style={{ flex: 'none' }}>
      <circle cx="24" cy="24" r="23" fill={C.brand} />
      <g fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">{icon}</g>
    </svg>
    <div>
      <div style={{ fontSize: 50, fontWeight: 900, letterSpacing: '-0.02em' }}>{title}</div>
      <div style={{ fontSize: 34, fontWeight: 600, color: C.muted, marginTop: 6, lineHeight: 1.25 }}>{note}</div>
    </div>
  </div>
);

const ownerQuestions = [
  [THEMES.ink, (t) => (
    <>
      <Title t={t} size={104}>{'Questions we’d\nask if it were\n*our café.*'}</Title>
      {[[150, 620, 300, -12, C.brand, '#fff'], [590, 700, 360, 10, '#fff', C.ink], [300, 900, 260, 6, C.brand, '#fff']].map(([x, y, d, tilt, fill, ink]) => (
        <div key={x} style={{ position: 'absolute', left: x, top: y, width: d, height: d, transform: `rotate(${tilt}deg)` }}>
          <svg viewBox="0 0 48 48" width={d} height={d}><circle cx="24" cy="24" r="23" fill={fill} /><circle cx="24" cy="24" r="19" fill="none" stroke={ink} strokeWidth="0.9" strokeDasharray="1.4 2.2" opacity="0.6" /></svg>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: d * 0.52, fontWeight: 900, color: ink }}>?</div>
        </div>
      ))}
    </>
  )],
  [THEMES.soft, (t) => (
    <>
      <Qa t={t} q={'Do customers\nneed an app?'} a={'*No.* The card opens in their browser.'} />
      <Screen name="landing" width={520} left={280} top={540} />
    </>
  )],
  [THEMES.soft, (t) => (
    <>
      <Qa t={t} q={'What does my\nteam need?'} a={'A *phone or tablet* with a camera\nand internet.'} />
      <Screen name="staff-scan" width={520} left={280} top={560} />
      <Pill size={28} style={{ right: 80, top: 1120 }}>Demo data</Pill>
    </>
  )],
  [THEMES.soft, (t) => {
    const phone = { left: 205, top: 500, width: 670 };
    return (
      <>
        <Qa t={t} q={'Camera won’t\nread a card?'} a={'Type its *six-character code.*'} />
        <Screen name="staff-code" width={phone.width} left={phone.left} top={phone.top} />
        <Ring rect={onPhone('staff-code', 'code', phone)} />
        <Pill size={28} style={{ right: 56, top: 1150 }}>Demo data</Pill>
      </>
    );
  }],
  [THEMES.soft, (t) => {
    const link = size('keep-link');
    const width = 800;
    const Old = ({ left, old }) => (
      <>
        <div style={{ filter: old ? 'grayscale(1)' : 'none', opacity: old ? 0.5 : 1 }}>
          <Screen name="card-7" width={300} left={left} top={972} />
        </div>
        <Pill size={30} bg={old ? C.ink : C.brand} color={old ? '#fff' : C.ink} style={{ left: left + (old ? 56 : 48), top: 1150 }}>{old ? 'Old phone' : 'New phone'}</Pill>
      </>
    );
    return (
      <>
        <Qa t={t} qSize={80} q={'What if a customer\nchanges phones?'} a={'If they saved their card link, the card\ncomes across. If not, your team can add\ntheir stamps to a new one.'} />
        <div style={{ position: 'absolute', left: (1080 - width) / 2 - 24, top: 580, padding: 24, borderRadius: 48, background: '#fff', boxShadow: '0 30px 50px -28px rgba(23,17,13,.4)' }}>
          <Img src={img('keep-link')} style={{ display: 'block', width, height: (width * link.h) / link.w }} />
        </div>
        <Old left={150} old />
        <Old left={630} />
        <svg width="120" height="80" viewBox="0 0 120 80" style={{ position: 'absolute', left: 480, top: 1070 }}>
          <path d="M8 40h96M74 12l32 28-32 28" fill="none" stroke={C.brand} strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </>
    );
  }],
  [THEMES.soft, (t) => (
    <>
      <Qa t={t} qSize={80} q={'What do you keep\nabout customers?'} a={'As little as possible.'} />
      <div style={{ position: 'absolute', left: 80, right: 80, top: 510, display: 'flex', flexDirection: 'column', gap: 30 }}>
        <Row title="A random code" note="It’s how we tell cards apart." icon={<path d="M14 16v16M19 16v16M25 16v16M29 16v16M34 16v16" />} />
        <Row title="Stamps and dates" note="And the rewards earned." icon={<path d="M14 17h20v17H14zM14 22h20M19 13v7M29 13v7" />} />
        <Row title="Name and email" note="Only if your café turns that on and they choose to share." icon={<path d="M24 23a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM13 37c1-7 6-10 11-10s10 3 11 10" />} />
      </div>
    </>
  )],
  [THEMES.brand, (t) => (
    <>
      <Qa t={t} q={'Apple or Google\nWallet?'} a={'*Not yet.* It opens in the browser.'} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 482, display: 'flex', justifyContent: 'center' }}>
        <Pill size={36} style={{ position: 'static' }}>Got one we missed? Ask below.</Pill>
      </div>
      <Screen name="card-6" width={470} left={305} top={610} />
    </>
  )],
];

export const CAROUSELS = {
  'three-steps': threeSteps,
  'paper-vs-phone': paperVsPhone,
  'which-card': whichCard,
  'owner-questions': ownerQuestions,
};
