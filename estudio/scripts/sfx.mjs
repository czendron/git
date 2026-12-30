// All sounds are synthesised here (no downloads, no licences): public/sfx/*.wav
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44100;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sfx');

// Same "random" noise on every run.
let seed = 7;
const noise = () => {
  seed = (seed * 48271) % 2147483647;
  return (seed / 2147483647) * 2 - 1;
};

const buffer = (seconds) => new Float32Array(Math.ceil(seconds * RATE));
const sine = (phase) => Math.sin(2 * Math.PI * phase);
const buzz = (phase) => Math.tanh(4 * Math.sin(2 * Math.PI * phase));

// Adds a tone starting at `at` seconds. freq and env are functions of time since it started.
function tone(out, at, seconds, freq, env, shape = sine) {
  let phase = 0;
  const start = Math.floor(at * RATE);
  for (let i = 0; i < seconds * RATE && start + i < out.length; i += 1) {
    const t = i / RATE;
    phase += freq(t) / RATE;
    out[start + i] += shape(phase) * env(t);
  }
}

// Filtered noise: low-pass (and optional high-pass) whose cutoff can move.
function hiss(out, at, seconds, env, low, high = () => 0) {
  let lp = 0;
  let hp = 0;
  const start = Math.floor(at * RATE);
  for (let i = 0; i < seconds * RATE && start + i < out.length; i += 1) {
    const t = i / RATE;
    const x = noise();
    const a = 1 - Math.exp((-2 * Math.PI * low(t)) / RATE);
    lp += a * (x - lp);
    let y = lp;
    if (high(t) > 0) {
      const b = 1 - Math.exp((-2 * Math.PI * high(t)) / RATE);
      hp += b * (y - hp);
      y -= hp;
    }
    out[start + i] += y * env(t);
  }
}

const decay = (rate, attack = 0.002) => (t) => Math.min(1, t / attack) * Math.exp(-t * rate);
const bell = (length) => (t) => Math.sin(Math.PI * Math.min(1, t / length)) ** 2;
const gate = (length, attack = 0.03, release = 0.08) => (t) => Math.max(0, Math.min(1, t / attack, (length - t) / release));

// A soft kalimba-like pluck.
function pluck(out, at, note, level, length = 0.9) {
  const f = 440 * 2 ** ((note - 69) / 12);
  tone(out, at, length, () => f, (t) => level * decay(6, 0.004)(t));
  tone(out, at, length * 0.6, () => f * 2, (t) => level * 0.28 * decay(11)(t));
  tone(out, at, length * 0.35, () => f * 5.4, (t) => level * 0.09 * decay(28)(t));
}

// Struck ceramic or metal: a few partials that don't line up, plus the click of the hit.
function struck(out, at, partials, level, ring) {
  partials.forEach(([f, gain, rate]) => tone(out, at, ring, () => f, (t) => level * gain * decay(rate, 0.001)(t)));
  hiss(out, at, 0.02, (t) => level * 0.6 * decay(260, 0.0005)(t), () => 9000, () => 3000);
}

function kick(out, at, level) {
  tone(out, at, 0.18, (t) => 48 + 80 * Math.exp(-t * 30), (t) => level * decay(19)(t));
}

const SOUNDS = {
  // A rubber stamp hitting paper on a wooden counter.
  thunk() {
    const out = buffer(0.42);
    tone(out, 0, 0.4, (t) => 62 + 130 * Math.exp(-t * 38), (t) => 0.95 * decay(14)(t));
    tone(out, 0, 0.2, () => 310, (t) => 0.18 * decay(38)(t));
    hiss(out, 0, 0.12, (t) => 0.9 * decay(52, 0.001)(t), () => 2600);
    return out;
  },
  tap() {
    const out = buffer(0.12);
    hiss(out, 0, 0.05, decay(190, 0.001), () => 6500, () => 1800);
    tone(out, 0, 0.09, () => 1150, (t) => 0.3 * decay(75)(t));
    return out;
  },
  pop() {
    const out = buffer(0.16);
    tone(out, 0, 0.15, (t) => 280 + 620 * Math.min(1, t / 0.05), (t) => 0.6 * decay(32, 0.006)(t));
    return out;
  },
  // A stamp taken back: the pop, going down.
  undo() {
    const out = buffer(0.34);
    tone(out, 0, 0.3, (t) => 180 + 620 * Math.exp(-t * 11), (t) => 0.6 * gate(0.3, 0.02, 0.12)(t));
    hiss(out, 0, 0.3, (t) => 0.35 * (t / 0.3) ** 3 * gate(0.3, 0.02, 0.02)(t), () => 3500, () => 900);
    return out;
  },
  // Scanner recognises a code.
  beep() {
    const out = buffer(0.24);
    tone(out, 0, 0.07, () => 1568, (t) => 0.42 * bell(0.07)(t));
    tone(out, 0.085, 0.12, () => 2093, (t) => 0.42 * bell(0.12)(t));
    return out;
  },
  focus() {
    const out = buffer(0.2);
    tone(out, 0, 0.04, () => 2400, (t) => 0.22 * bell(0.04)(t));
    tone(out, 0.09, 0.04, () => 2400, (t) => 0.22 * bell(0.04)(t));
    return out;
  },
  // Reward.
  chime() {
    const out = buffer(1.6);
    [76, 80, 83, 88].forEach((note, i) => pluck(out, i * 0.085, note, 0.4, 1.3));
    tone(out, 0.34, 1.2, () => 2637, (t) => 0.07 * decay(4, 0.02)(t));
    return out;
  },
  // A counter bell.
  ding() {
    const out = buffer(1.8);
    struck(out, 0, [[1318.5, 0.7, 2.4], [2637, 0.3, 3.4], [3968, 0.18, 5.5], [5270, 0.08, 9]], 0.8, 1.8);
    return out;
  },
  whoosh() {
    const out = buffer(0.55);
    hiss(out, 0, 0.55, (t) => 1.7 * bell(0.55)(t) ** 1.4, (t) => 500 + 4200 * bell(0.55)(t), () => 320);
    return out;
  },
  // Coffee drop landing on the paper card.
  splat() {
    const out = buffer(0.3);
    hiss(out, 0, 0.16, decay(30, 0.003), (t) => 1900 * Math.exp(-t * 14) + 220);
    tone(out, 0.01, 0.2, (t) => 180 - 320 * t, (t) => 0.4 * decay(24)(t));
    return out;
  },
  // Burr grinder: motor hum, rattle of beans, then it stops.
  grinder() {
    const out = buffer(0.62);
    const env = gate(0.58, 0.05, 0.09);
    tone(out, 0, 0.6, (t) => 92 + 10 * Math.min(1, t * 8), (t) => 0.22 * env(t), buzz);
    tone(out, 0, 0.6, () => 188, (t) => 0.08 * env(t), buzz);
    hiss(out, 0, 0.6, (t) => 0.9 * env(t) * (0.65 + 0.35 * Math.abs(Math.sin(t * 190) * Math.sin(t * 71))), () => 3400, () => 500);
    for (let i = 0; i < 38; i += 1) {
      const at = 0.04 + (i / 38) * 0.5 + (noise() + 1) * 0.004;
      hiss(out, at, 0.012, (t) => 0.8 * env(at) * decay(500, 0.0005)(t), () => 7000, () => 1500);
    }
    return out;
  },
  // Steam wand.
  steam() {
    const out = buffer(0.62);
    const env = (t) => gate(0.6, 0.09, 0.18)(t) * (0.85 + 0.15 * Math.sin(t * 58));
    hiss(out, 0, 0.6, (t) => 1.4 * env(t), () => 11000, () => 2600);
    hiss(out, 0, 0.6, (t) => 0.7 * env(t) * Math.max(0, Math.sin(t * 47) * Math.sin(t * 23)), () => 900, () => 350);
    return out;
  },
  // Cup set down on a saucer.
  clink() {
    const out = buffer(0.45);
    const cup = [[2093, 0.5, 22], [3310, 0.35, 28], [5120, 0.22, 40], [6890, 0.12, 55]];
    struck(out, 0, cup, 0.9, 0.3);
    struck(out, 0.075, cup.map(([f, g, r]) => [f * 1.013, g, r * 1.4]), 0.45, 0.25);
    kick(out, 0, 0.2);
    return out;
  },
  // Spoon tapped on the rim, twice.
  spoon() {
    const out = buffer(0.7);
    const metal = [[4186, 0.4, 9], [5920, 0.26, 12], [7450, 0.14, 16], [2640, 0.18, 14]];
    struck(out, 0, metal, 0.7, 0.55);
    struck(out, 0.13, metal, 0.5, 0.55);
    return out;
  },
  // Quiet pulse under the counter-rhythm video, 120 bpm, 16 s.
  groove() {
    const out = buffer(16);
    for (let beat = 0; beat < 32; beat += 1) {
      const at = beat * 0.5;
      kick(out, at, 0.5);
      hiss(out, at + 0.25, 0.05, decay(90, 0.003), () => 9000, () => 5000);
      if (beat % 2 === 1) hiss(out, at, 0.09, (t) => 0.5 * decay(48, 0.001)(t), () => 3000, () => 900);
    }
    return out;
  },
  // Background music: kalimba over C–G–Am–F at 96 bpm, soft bass and a light shaker.
  bed() {
    const seconds = 44;
    const out = buffer(seconds);
    const beat = 60 / 96;
    const chords = [[60, 64, 67, 72], [59, 62, 67, 71], [57, 60, 64, 69], [57, 60, 65, 69]];
    const bass = [36, 43, 45, 41];
    const pattern = [0, 2, 1, 3, 2, 1, 3, 2];
    for (let bar = 0; bar * beat * 4 < seconds; bar += 1) {
      const start = bar * beat * 4;
      const chord = chords[bar % 4];
      pattern.forEach((step, i) => {
        pluck(out, start + (i * beat) / 2, chord[step] + 12, i % 2 ? 0.13 : 0.19, 0.75);
      });
      for (const half of [0, 2]) {
        const f = 440 * 2 ** ((bass[bar % 4] - 69) / 12);
        tone(out, start + half * beat, beat * 1.9, () => f, (t) => 0.22 * decay(2.4, 0.02)(t));
        kick(out, start + half * beat, 0.3);
      }
      for (let i = 0; i < 8; i += 1) {
        hiss(out, start + (i * beat) / 2, 0.06, (t) => (i % 2 ? 0.075 : 0.035) * decay(70, 0.004)(t), () => 9000, () => 4500);
      }
    }
    return out;
  },
};

const PEAKS = {
  bed: 0.55, thunk: 0.85, chime: 0.6, whoosh: 0.5, beep: 0.5, tap: 0.6, pop: 0.55, focus: 0.3, splat: 0.6,
  undo: 0.55, ding: 0.6, grinder: 0.55, steam: 0.5, clink: 0.6, spoon: 0.5, groove: 0.4,
};

export function writeSounds() {
  mkdirSync(OUT, { recursive: true });
  const report = [];
  for (const [name, make] of Object.entries(SOUNDS)) {
    seed = 7;
    const samples = make();
    let peak = 0;
    for (const s of samples) peak = Math.max(peak, Math.abs(s));
    const gain = PEAKS[name] / (peak || 1);
    const data = Buffer.alloc(44 + samples.length * 2);
    data.write('RIFF', 0);
    data.writeUInt32LE(36 + samples.length * 2, 4);
    data.write('WAVEfmt ', 8);
    data.writeUInt32LE(16, 16);
    data.writeUInt16LE(1, 20);
    data.writeUInt16LE(1, 22);
    data.writeUInt32LE(RATE, 24);
    data.writeUInt32LE(RATE * 2, 28);
    data.writeUInt16LE(2, 32);
    data.writeUInt16LE(16, 34);
    data.write('data', 36);
    data.writeUInt32LE(samples.length * 2, 40);
    let energy = 0;
    samples.forEach((s, i) => {
      const v = Math.max(-1, Math.min(1, s * gain));
      energy += v * v;
      data.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
    });
    writeFileSync(path.join(OUT, `${name}.wav`), data);
    report.push(`${name} ${(samples.length / RATE).toFixed(2)}s peak ${PEAKS[name]} rms ${Math.sqrt(energy / samples.length).toFixed(3)}`);
  }
  return report;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(writeSounds().join('\n'));
