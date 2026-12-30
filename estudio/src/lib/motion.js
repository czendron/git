import { Easing, interpolate, spring } from 'remotion';

export const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
export const SMOOTH = Easing.bezier(0.2, 0.8, 0.2, 1);

export const tween = (frame, from, to, a, b, easing = SMOOTH) =>
  interpolate(frame, [from, to], [a, b], { ...CLAMP, easing });

export const pop = (frame, fps, delay = 0, config = {}) =>
  spring({ frame: frame - delay, fps, config: { damping: 15, stiffness: 170, mass: 0.7, ...config } });

// Moves between camera positions [frame, x, y, zoom]; (x, y) ends up at the centre.
export function camera(frame, keys, { width = 1080, height = 1920 } = {}) {
  let i = 0;
  while (i < keys.length - 2 && frame > keys[i + 1][0]) i += 1;
  const [f0, x0, y0, s0] = keys[i];
  const [f1, x1, y1, s1] = keys[i + 1] ?? keys[i];
  const t = f1 === f0 ? 1 : tween(frame, f0, f1, 0, 1, Easing.bezier(0.45, 0, 0.2, 1));
  const x = x0 + (x1 - x0) * t;
  const y = y0 + (y1 - y0) * t;
  const s = s0 + (s1 - s0) * t;
  return {
    transformOrigin: '0 0',
    transform: `translate(${width / 2 - x * s}px, ${height / 2 - y * s}px) scale(${s})`,
  };
}
