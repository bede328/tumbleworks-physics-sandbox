// TumbleWorks — the entry program (Node 22, standard library only).
//
// Hands the game in: copies this repository's game/ and screenshots/
// into /output (or $MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with the vendored make.fun library, exactly as
// the kit's starter does. The program runs twice and both runs must
// write the same bytes, so it only copies and writes — it never edits,
// deletes, or renames anything in place.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The scorer's own caps (from the kit's gate): only text_max_bytes
// shapes the dossier's bytes; the rest refuse an entry the scorer
// would refuse anyway (too many screenshots, one too big, game/ too
// large or too many files, a path too long).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(listAllRefusals(outputDir, 'game', caps, err));
  process.exitCode = 1;
}

// ---- refusal reporting: every reason buildDossier would refuse, at once ----

/** True when `path` is a directory; false for anything else or unreadable. */
function isDirectory(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** One line per dossier refusal found under `dir`, game/ plus screenshots/. */
function listAllRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');
  const capFor = (key: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${root}_${key}`];

  const treeDir = join(dir, root);
  if (!isDirectory(treeDir)) {
    found.push(`dossier: ${root}/ is missing or not a directory`);
  } else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    let entries = 0;
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      let listing;
      try {
        listing = readdirSync(rel === '' ? treeDir : join(treeDir, rel), { withFileTypes: true });
      } catch {
        found.push(`dossier: ${root}/${rel} cannot be read`);
        continue;
      }
      for (const entry of listing) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        if (Buffer.byteLength(path) > (capFor('path_max_bytes') ?? GAME_PATH_MAX_BYTES)) {
          found.push(`dossier cap: ${root}/${path} is a path of ${fmt(Buffer.byteLength(path))} bytes`);
        }
        entries++;
        const stats = lstatSync(join(treeDir, path));
        if (stats.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (stats.isFile()) {
          files.push({ path, bytes: stats.size });
        } else {
          found.push(`dossier: ${root}/${path} is a symbolic link or special file`);
        }
      }
    }
    if (entries > (capFor('max_files') ?? Infinity)) {
      found.push(`dossier cap: ${root}/ has ${fmt(entries)} files and directories (max ${fmt(capFor('max_files') ?? 0)})`);
    }
    const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
    if (totalBytes > (capFor('max_bytes') ?? Infinity)) {
      found.push(`dossier cap: ${root}/'s files come to ${fmt(totalBytes)} bytes (max ${fmt(capFor('max_bytes') ?? 0)})`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) {
      found.push(`dossier: ${root}/index.html is a directory, not the page`);
    } else if (index === undefined) {
      found.push(`dossier: ${root}/index.html is missing`);
    } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: ${root}/index.html is ${fmt(index.bytes)} bytes`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    let shots: string[] = [];
    try {
      shots = readdirSync(shotsDir, { withFileTypes: true })
        .filter((e) => e.isFile() && !e.name.startsWith('.'))
        .map((e) => e.name)
        .sort();
    } catch {
      found.push('dossier: screenshots/ cannot be read');
    }
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)})`);
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: bad name`);
      }
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }

  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
