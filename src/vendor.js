// The 3D cup is bundled with only the parts of three.js it uses, once, when the server starts.
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { buildSync } from 'esbuild';

let built;

export function cupBundle() {
  if (built) return built;
  const [output] = buildSync({
    entryPoints: [fileURLToPath(new URL('./client/cup3d.js', import.meta.url))],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2020',
    legalComments: 'eof',
    write: false,
  }).outputFiles;
  const code = Buffer.from(output.contents);
  // The address changes whenever the code does, so phones can keep it for good.
  const hash = createHash('sha256').update(code).digest('hex').slice(0, 12);
  built = { path: `/vendor/cup3d-${hash}.js`, code, gzipped: gzipSync(code, { level: 9 }) };
  return built;
}
