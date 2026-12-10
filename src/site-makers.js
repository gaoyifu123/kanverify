// Jurors on the public site: the model's display name and the maker's official mark
// (design/components.md "Juror names and logos", decision 0031).
//
// Kept out of site.js because it holds a small PNG reader, which has nothing to do with pages.
// No dependency: the marks are the makers' files in src/site-assets/makers, byte for byte, with their source notes in
// makers.json. The build reads them here and stops when one is missing, changed, undated or not plain markup:
// every juror shows a logo, or none does.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

/** provider → maker. The maker is the logo's accessible name and the fallback name. A provider not here stops the build. */
export const COMPANY = { anthropic: 'Anthropic', claude: 'Anthropic', openai: 'OpenAI', codex: 'OpenAI', gemini: 'Google', mistral: 'Mistral AI' };

const cap = (s) => s[0].toUpperCase() + s.slice(1);

// One line per model family; the first match wins. A new major version needs no change, a new family one line.
const FAMILIES = [
  { providers: ['openai', 'codex'], re: /^gpt-(\d{1,2})(?!\d)/, name: (m) => `GPT ${Number(m[1])}` },
  { providers: ['anthropic', 'claude'], re: /^claude-(opus|sonnet|haiku)-(\d{1,2})(?!\d)/, name: (m) => `${cap(m[1])} ${Number(m[2])}` },
  { providers: ['anthropic', 'claude'], re: /^claude-(\d{1,2})(?:-\d{1,2})?-(opus|sonnet|haiku)/, name: (m) => `${cap(m[2])} ${Number(m[1])}` },
  { providers: ['mistral'], re: /^mistral-(?:large|medium|small)-(\d{1,2})(?!\d)/, name: (m) => `Mistral ${Number(m[1])}` },
  { providers: ['gemini'], re: /^gemini-(\d{1,2})(?!\d)/, name: (m) => `Gemini ${Number(m[1])}` },
];

/**
 * The name shown for a juror: family and major version (GPT 6, Opus 5, Mistral 4), or the maker when no line matches.
 * @returns {{ maker: string, name: string, fallback: boolean }}
 */
export function jurorLabel(provider, model) {
  if (!Object.hasOwn(COMPANY, provider)) throw new Error(`unknown jury provider "${provider}" has no maker name`);
  const maker = COMPANY[provider];
  const id = String(model ?? '').toLowerCase().replace(/[\s_]+/g, '-');
  for (const f of FAMILIES) {
    if (!f.providers.includes(provider)) continue;
    const m = id.match(f.re);
    if (m) return { maker, name: f.name(m), fallback: false };
  }
  return { maker, name: maker, fallback: true };
}

// ------------------------------------------------------------------ PNG

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/**
 * Size of a PNG and the bounds [x, y, w, h] of its drawn (non-transparent) pixels.
 * Reads 8-bit RGBA or grey + alpha, not interlaced; anything else stops with a message, so it is looked at by a person.
 */
export function pngBounds(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error('not a PNG file');
  let at = 8;
  let ihdr = null;
  const idat = [];
  while (at + 8 <= buf.length) {
    const len = buf.readUInt32BE(at);
    const type = buf.toString('latin1', at + 4, at + 8);
    const data = buf.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') ihdr = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    at += 12 + len;
  }
  if (!ihdr) throw new Error('not a PNG file (no header)');
  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  const [depth, colour, , , interlace] = ihdr.subarray(8, 13);
  const channels = { 6: 4, 4: 2 }[colour];
  if (depth !== 8 || !channels || interlace !== 0) {
    throw new Error(`PNG with bit depth ${depth}, colour type ${colour}, interlace ${interlace}: this build reads only 8-bit images with an alpha channel, not interlaced`);
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  let prev = Buffer.alloc(stride);
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    const start = y * (stride + 1);
    const filter = raw[start];
    const line = Buffer.from(raw.subarray(start + 1, start + 1 + stride));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let add;
      if (filter === 0) add = 0;
      else if (filter === 1) add = a;
      else if (filter === 2) add = b;
      else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else throw new Error(`PNG row ${y} has an unknown filter ${filter}`);
      line[i] = (line[i] + add) & 0xff;
    }
    for (let x = 0; x < width; x++) {
      if (line[x * channels + channels - 1] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    prev = line;
  }
  if (maxX < 0) throw new Error('PNG has no drawn pixel');
  return { width, height, bounds: [minX, minY, maxX - minX + 1, maxY - minY + 1] };
}

// ------------------------------------------------------------------ SVG

const SVG_ROOT_ATTRS = new Set(['width', 'height', 'viewBox', 'fill', 'xmlns', 'version']);
const PATH_ATTRS = { d: /^[0-9MLHVCSQTAZmlhvcsqtaz.,\se-]+$/, fill: /^(#[0-9a-fA-F]{3,8}|black|white)$/, 'fill-rule': /^(evenodd|nonzero)$/, 'clip-rule': /^(evenodd|nonzero)$/ };

function attrs(text) {
  const out = [];
  const rest = text.replace(/\s*([A-Za-z:-]+)="([^"]*)"/g, (_, k, v) => { out.push([k, v]); return ''; });
  return rest.trim() ? null : out;
}

/** The <path/> elements of a plain SVG, rebuilt from allowed attributes only; null when the file holds anything else. */
function plainPaths(text) {
  const body = text.replace(/^\uFEFF?\s*(<\?xml[^?]*\?>\s*)?/, '').trim();
  const root = body.match(/^<svg((?:\s+[A-Za-z:-]+="[^"]*")*)\s*>([\s\S]*)<\/svg>$/);
  if (!root) return null;
  const rootAttrs = attrs(root[1]);
  if (!rootAttrs || rootAttrs.some(([k]) => !SVG_ROOT_ATTRS.has(k))) return null;
  const paths = [];
  const rest = root[2].replace(/<path((?:\s+[A-Za-z:-]+="[^"]*")*)\s*\/>/g, (_, a) => {
    const list = attrs(a);
    if (!list || list.some(([k, v]) => !PATH_ATTRS[k] || !PATH_ATTRS[k].test(v)) || !list.some(([k]) => k === 'fill')) paths.push(null);
    else paths.push(`<path ${list.map(([k, v]) => `${k}="${v}"`).join(' ')}/>`);
    return '';
  });
  if (rest.trim() || !paths.length || paths.includes(null)) return null;
  return paths.join('');
}

// ------------------------------------------------------------------ the makers folder

const THEME_CLASS = { light: 'maker maker-light', dark: 'maker maker-dark', both: 'maker' };
const MIN_PNG_MARK = 64; // px: 16 px × 200 % zoom × 2× screens (components.md "Logos")

/**
 * Reads every mark listed in makersDir/makers.json. Stops on a missing file, a missing fetch date, a file that is not
 * the one noted (sha256), an SVG that is not plain path markup, or a PNG whose mark is under 64 px tall.
 * @returns {Map<string, { cls: string, viewBox: string, svg?: string, png?: { file: string, width: number, height: number } }[]>}
 */
export function loadMakers(makersDir) {
  const notes = JSON.parse(readFileSync(join(makersDir, 'makers.json'), 'utf8'));
  const makers = new Map();
  const stop = (what) => new Error(`${what}. Every juror shows a logo, or none does (design/components.md "Juror names and logos"). Nothing was written.`);
  for (const [maker, files] of Object.entries(notes)) {
    if (maker === 'about') continue;
    const marks = [];
    for (const [theme, note] of Object.entries(files)) {
      if (!THEME_CLASS[theme]) throw stop(`Juror logo note for ${maker} has an unknown theme "${theme}"`);
      const path = join(makersDir, note.file);
      if (!existsSync(path)) throw stop(`Juror logo missing: ${path} (${maker}, ${theme})`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(note.fetched ?? '')) throw stop(`Juror logo ${note.file} has no fetch date in makers.json`);
      const bytes = readFileSync(path);
      if (createHash('sha256').update(bytes).digest('hex') !== note.sha256) throw stop(`Juror logo ${note.file} does not match its sha256 in makers.json`);
      if (note.file.endsWith('.svg')) {
        const svg = plainPaths(bytes.toString('utf8'));
        if (!svg) throw stop(`Juror logo ${note.file} is not plain path markup (only <svg> with <path d fill> is inlined)`);
        if (!Array.isArray(note.bounds) || note.bounds.length !== 4) throw stop(`Juror logo ${note.file} has no measured bounds in makers.json`);
        marks.push({ cls: THEME_CLASS[theme], viewBox: note.bounds.join(' '), svg });
      } else if (note.file.endsWith('.png')) {
        let png;
        try {
          png = pngBounds(bytes);
        } catch (error) {
          throw stop(`Juror logo ${note.file}: ${error.message}`);
        }
        if (png.bounds[3] < MIN_PNG_MARK) throw stop(`Juror logo ${note.file}: the drawn mark is ${png.bounds[3]} px tall, under ${MIN_PNG_MARK} px; it would blur at 200 % zoom`);
        marks.push({ cls: THEME_CLASS[theme], viewBox: png.bounds.join(' '), png: { file: note.file, width: png.width, height: png.height } });
      } else {
        throw stop(`Juror logo ${note.file} is neither SVG nor PNG`);
      }
    }
    makers.set(maker, marks);
  }
  return makers;
}

/** The PNG files the site must carry in assets/makers/. */
export function makerAssets(makers) {
  return [...makers.values()].flat().filter((x) => x.png).map((x) => x.png.file);
}

/**
 * The maker's mark(s), 16 px, cropped to the drawn mark by the viewBox only; the maker is the accessible name and the
 * tooltip. Returns null when the maker has no mark (Google, for now).
 */
export function makerMark(makers, maker, up) {
  const marks = makers.get(maker);
  if (!marks) return null;
  return marks.map((x) => {
    const body = x.svg ?? `<image href="${up}assets/makers/${encodeURI(x.png.file)}" width="${x.png.width}" height="${x.png.height}"/>`;
    return `<svg class="${x.cls}" width="16" height="16" viewBox="${x.viewBox}" role="img" aria-label="${maker}"><title>${maker}</title>${body}</svg>`;
  }).join('');
}
