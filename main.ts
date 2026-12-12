// Emberwick hand-in (Node 22, standard library only). The game is the
// static site under game/ — index.html plus ES modules, no build step, no
// network. This program copies game/ and screenshots/ beside it into
// /output and writes dossier.json with the kit's vendored buildDossier,
// exactly the bytes the gate rebuilds and compares. Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps: dossier text 160 KiB, at most 4 screenshots of 256 KiB,
// game/ at most 993 entries and 48 MiB, paths at most 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Preflight the screenshot rule locally, where the message can be read:
// 3 or 4 images, the first by name the cover.
const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
if (shots.length < 3 || shots.length > 4) {
  console.error(`emberwick: screenshots/ holds ${shots.length} images, the gate wants 3 or 4`);
  process.exitCode = 1;
} else {
  console.log('emberwick: screenshots', shots.join(', '), '(cover first)');
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('emberwick: game/, screenshots/ and dossier.json written to', out);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('emberwick: dossier refused:', err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
