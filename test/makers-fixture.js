// A copy of the makers folder (src/site-assets/makers) that a test may change, to check what stops the build.
// Not a test file.

import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REAL_MAKERS = resolve(dirname(fileURLToPath(import.meta.url)), '../src/site-assets/makers');

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/**
 * A fresh copy of the makers folder; edit(notes, dir) may change the notes or the files.
 * @returns {string} the folder (removed when the process exits)
 */
export function makersFixture(edit = null) {
  const dir = mkdtempSync(join(tmpdir(), 'kv-makers-'));
  process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
  for (const f of readdirSync(REAL_MAKERS)) copyFileSync(join(REAL_MAKERS, f), join(dir, f));
  const notes = JSON.parse(readFileSync(join(dir, 'makers.json'), 'utf8'));
  if (edit) edit(notes, dir);
  writeFileSync(join(dir, 'makers.json'), JSON.stringify(notes, null, 2));
  return dir;
}

/** Writes an SVG into a fixture folder and records its sha256 in the notes, so only its content is under test. */
export function putSvg(notes, dir, maker, theme, svg) {
  writeFileSync(join(dir, notes[maker][theme].file), svg);
  notes[maker][theme].sha256 = sha256(Buffer.from(svg));
}
