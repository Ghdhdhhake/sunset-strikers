// Sunset Strikers — the hand-in program (Node 22.18+, standard library only).
//
// The game itself is the static site under game/ (open game/index.html in a
// desktop browser, no build step, no network). This program hands it in: it
// copies game/ and screenshots/ from beside this file into the output
// directory and writes dossier.json there with buildDossier from the vendored
// make.fun library, exactly as the bounty requires.
//
// In the grader the output directory is /output; anywhere else set
// MAKEFUN_OUTPUT_DIR to stand in for it:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play the game locally with:  node serve.ts   (then http://localhost:8080)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The sealed scorer's caps for this bounty: the dossier text is capped, at
// most 4 screenshots of at most 256 KiB each, and game/ holds at most 993
// files and directories totalling at most 48 MiB with no path over 1,000
// bytes. buildDossier refuses anything over them, which is what we want:
// better to fail here, where the message is readable, than in the grader.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${dossier.length} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
