// Real screenshots from the app (npm run capture) and where things are on them.
import { staticFile } from 'remotion';
import meta from '../public/screens/screens.json';

export const META = meta;
export const img = (name) => staticFile(`screens/${name}.png`);
export const sfx = (name) => staticFile(`sfx/${name}.wav`);
export const size = (name) => meta.images[name];
// Position of something on a screenshot, in screenshot pixels.
export const box = (name, key, i = 0) => {
  const found = meta.images[name]?.boxes[key]?.[i];
  if (!found) throw new Error(`Sem "${key}" em ${name}: rode npm run capture`);
  return found;
};
