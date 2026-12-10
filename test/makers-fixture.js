// A makers folder for site builds in tests: the real marks and source notes from src/site-assets/makers, plus a small
// generated PNG for each file not in the repo yet (the Mistral icons). Not a test file.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

export const REAL_MAKERS = resolve(dirname(fileURLToPath(import.meta.url)), '../src/site-assets/makers');

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/**
 * An RGBA PNG of width × height, transparent except an opaque rectangle [x, y, w, h] in the given grey.
 * Rows use filter 1 (Sub) on odd rows so the reader's unfiltering is exercised.
 */
export function pngFixture(width, height, [x, y, w, h], grey = 0) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let r = 0; r < height; r++) {
    const row = Buffer.alloc(width * 4);
    for (let c = 0; c < width; c++) {
      if (c >= x && c < x + w && r >= y && r < y + h) row.set([grey, grey, grey, 255], c * 4);
    }
    const at = r * (1 + width * 4);
    if (r % 2) {
      raw[at] = 1;
      for (let i = 0; i < row.length; i++) raw[at + 1 + i] = (row[i] - (i >= 4 ? row[i - 4] : 0)) & 0xff;
    } else {
      raw[at] = 0;
      row.copy(raw, at + 1);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA, no interlace
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/**
 * A fresh makers folder: the real files and notes; every file missing from the repo is replaced by a 100 × 100 PNG
 * whose mark is 80 px tall at (10, 10), with a fetch date and its sha256 filled in. edit(notes) may change the notes.
 * @returns {string} the folder (removed when the process exits)
 */
export function makersFixture(edit = null) {
  const dir = mkdtempSync(join(tmpdir(), 'kv-makers-'));
  process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
  const notes = JSON.parse(readFileSync(join(REAL_MAKERS, 'makers.json'), 'utf8'));
  for (const [maker, files] of Object.entries(notes)) {
    if (maker === 'about') continue;
    for (const note of Object.values(files)) {
      const real = join(REAL_MAKERS, note.file);
      if (existsSync(real)) {
        copyFileSync(real, join(dir, note.file));
      } else {
        const png = pngFixture(100, 100, [10, 10, 60, 80]);
        writeFileSync(join(dir, note.file), png);
        note.fetched = '2026-12-10';
        note.sha256 = sha256(png);
      }
    }
  }
  if (edit) edit(notes, dir);
  writeFileSync(join(dir, 'makers.json'), JSON.stringify(notes, null, 2));
  return dir;
}

/** One shared folder for the ordinary site tests. */
export const MAKERS = makersFixture();
