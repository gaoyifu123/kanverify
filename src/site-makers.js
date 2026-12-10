// Jurors on the public site: the model's display name and the maker's mark
// (design/components.md "Juror names and logos", decision 0031).
//
// No dependency: the marks are SVG files supplied by the founder (2026-12-10), kept byte for byte in
// src/site-assets/makers with their source notes in makers.json. The build reads them here and stops when one is
// missing, changed, undated, not plain path markup, or not pure black (light theme) / pure white (dark theme):
// every juror shows a logo, or none does.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** provider → maker. The maker is the logo's accessible name and the fallback name. A provider not here stops the build. */
export const COMPANY = { anthropic: 'Anthropic', claude: 'Anthropic', openai: 'OpenAI', codex: 'OpenAI', gemini: 'Google', mistral: 'Mistral AI' };

const cap = (s) => s[0].toUpperCase() + s.slice(1);

// One line per model family; the first match wins. A new major version needs no change, a new family one line.
// Mistral only: a number followed by "." is a date name ("Mistral Large 24.11"), so it falls back to the maker.
const FAMILIES = [
  { providers: ['openai', 'codex'], re: /^gpt-(\d{1,2})(?!\d)/, name: (m) => `GPT ${Number(m[1])}` },
  { providers: ['anthropic', 'claude'], re: /^claude-(opus|sonnet|haiku)-(\d{1,2})(?!\d)/, name: (m) => `${cap(m[1])} ${Number(m[2])}` },
  { providers: ['anthropic', 'claude'], re: /^claude-(\d{1,2})(?:-\d{1,2})?-(opus|sonnet|haiku)/, name: (m) => `${cap(m[2])} ${Number(m[1])}` },
  { providers: ['mistral'], re: /^mistral-(?:large|medium|small)-(\d{1,2})(?![\d.])/, name: (m) => `Mistral ${Number(m[1])}` },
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

// ------------------------------------------------------------------ SVG

const SVG_ROOT_ATTRS = new Set(['width', 'height', 'viewBox', 'fill', 'xmlns', 'version', 'xml:space', 'role']);
const PATH_ATTRS = new Set(['d', 'fill', 'style', 'fill-rule', 'clip-rule']);
const PATH_D = /^[0-9MLHVCSQTAZmlhvcsqtaz.,\se+-]+$/;
const PLAIN_VALUE = /^[#0-9A-Za-z.\s-]*$/; // no "(", ":", quotes or "&": nothing that can point elsewhere
// A hex of a length CSS does not know (the founder's white OpenAI file has fill="#ffffff000") is ignored, as a browser
// ignores it. Every other fill value is kept, and anything but pure black or white stops the build (loadMakers).
const IGNORED_FILL = /^#(?:[0-9a-f]{1,2}|[0-9a-f]{5}|[0-9a-f]{7}|[0-9a-f]{9,})$/i;
const fillOf = (v) => (v === undefined || v === null || IGNORED_FILL.test(v) ? null : v);
const BLACK = new Set(['#000', '#000000', 'black']);
const WHITE = new Set(['#fff', '#ffffff', 'white']);

function attrs(text) {
  const out = new Map();
  const rest = text.replace(/\s*([A-Za-z:-]+)="([^"]*)"/g, (_, k, v) => { out.set(k, v); return ''; });
  return rest.trim() ? null : out;
}

/**
 * The paths of a plain SVG, each with every fill that applies to it, the drawn one first (path style, path fill, root
 * fill; black when none; an invalid hex is ignored, as a browser ignores it). Null when the file holds anything but
 * <svg>, one optional text-only <title> and <path> elements with plain attributes.
 * @returns {{ d: string, fills: string[], rules: string }[] | null}
 */
function plainPaths(text) {
  const body = text.replace(/^\uFEFF?\s*(<\?xml[^?]*\?>\s*)?/, '').trim();
  const root = body.match(/^<svg((?:\s+[A-Za-z:-]+="[^"]*")*)\s*>([\s\S]*)<\/svg>$/);
  if (!root) return null;
  const rootAttrs = attrs(root[1]);
  if (!rootAttrs || [...rootAttrs].some(([k, v]) => !SVG_ROOT_ATTRS.has(k) || (k !== 'xmlns' && !PLAIN_VALUE.test(v)))) return null;
  const rootFill = fillOf(rootAttrs.get('fill'));
  const paths = [];
  const rest = root[2].replace(/<title>[^<&]*<\/title>/, '').replace(/<path((?:\s+[A-Za-z:-]+="[^"]*")*)\s*\/>/g, (_, a) => {
    const list = attrs(a);
    const style = list?.get('style');
    const styleMatch = style === undefined ? null : style.match(/^\s*fill\s*:\s*([#0-9A-Za-z]+)\s*;?\s*$/);
    if (!list || !PATH_D.test(list.get('d') ?? '') || [...list].some(([k, v]) => !PATH_ATTRS.has(k) || (k !== 'd' && k !== 'style' && !PLAIN_VALUE.test(v)))
      || (style !== undefined && !styleMatch)) {
      paths.push(null);
    } else {
      // Every fill that counts, the one drawn first: style, path, root. None: black, as a browser draws it.
      const fills = [fillOf(styleMatch?.[1]), fillOf(list.get('fill')), rootFill].filter((v) => v !== null);
      const rules = ['fill-rule', 'clip-rule'].filter((k) => list.has(k)).map((k) => ` ${k}="${list.get(k)}"`).join('');
      paths.push({ d: list.get('d'), fills: fills.length ? fills : ['#000'], rules });
    }
    return '';
  });
  if (rest.trim() || !paths.length || paths.includes(null)) return null;
  return paths;
}

// ------------------------------------------------------------------ the makers folder

const THEMES = { light: { cls: 'maker maker-light', colours: BLACK, word: 'black', out: '#000' }, dark: { cls: 'maker maker-dark', colours: WHITE, word: 'white', out: '#fff' } };

/**
 * Reads every mark listed in makersDir/makers.json: a black file for the light theme and a white one for the dark.
 * Stops on a missing file, a missing date, a file that is not the one noted (sha256), an SVG that is not plain path
 * markup, or a mark that is not pure black (light) / pure white (dark).
 * @returns {Map<string, { cls: string, viewBox: string, svg: string }[]>}
 */
export function loadMakers(makersDir) {
  const notes = JSON.parse(readFileSync(join(makersDir, 'makers.json'), 'utf8'));
  const makers = new Map();
  const stop = (what) => new Error(`${what}. Every juror shows a logo, or none does (design/components.md "Juror names and logos"). Nothing was written.`);
  for (const [maker, files] of Object.entries(notes)) {
    if (maker === 'about') continue;
    const marks = [];
    for (const [theme, note] of Object.entries(files)) {
      const t = THEMES[theme];
      if (!t) throw stop(`Juror logo note for ${maker} has an unknown theme "${theme}"`);
      if (typeof note.file !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(note.file) || note.file.includes('..')) {
        throw stop(`Juror logo note for ${maker}, ${theme}: "${note.file}" is not a bare file name`);
      }
      const path = join(makersDir, note.file);
      if (!existsSync(path)) throw stop(`Juror logo missing: ${path} (${maker}, ${theme})`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(note.date ?? '')) throw stop(`Juror logo ${note.file} has no date in makers.json`);
      const bytes = readFileSync(path);
      if (createHash('sha256').update(bytes).digest('hex') !== note.sha256) throw stop(`Juror logo ${note.file} does not match its sha256 in makers.json`);
      const paths = note.file.endsWith('.svg') ? plainPaths(bytes.toString('utf8')) : null;
      if (!paths) throw stop(`Juror logo ${note.file} is not plain path markup (only <svg>, <title> and <path d fill> are inlined)`);
      const wrong = paths.flatMap((p) => p.fills).find((v) => !t.colours.has(v.toLowerCase()));
      if (wrong) throw stop(`Juror logo ${note.file} draws in ${wrong}, not ${t.word} (the ${theme} theme's mark is pure ${t.word})`);
      const b = note.bounds;
      if (!Array.isArray(b) || b.length !== 4 || !b.every((n) => typeof n === 'number' && Number.isFinite(n)) || b[2] <= 0 || b[3] <= 0) {
        throw stop(`Juror logo ${note.file} has no valid bounds in makers.json (four finite numbers: x, y, width > 0, height > 0)`);
      }
      marks.push({ cls: t.cls, viewBox: note.bounds.join(' '), svg: paths.map((p) => `<path d="${p.d}" fill="${t.out}"${p.rules}/>`).join('') });
    }
    makers.set(maker, marks);
  }
  return makers;
}

/**
 * The maker's two marks (one shown per theme), 16 px, cropped to the drawn mark by the viewBox only; the maker is the
 * accessible name and the tooltip. Null when the maker has no mark.
 */
export function makerMark(makers, maker) {
  const marks = makers.get(maker);
  if (!marks) return null;
  const name = maker.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return marks.map((x) => `<svg class="${x.cls}" width="16" height="16" viewBox="${x.viewBox}" role="img" aria-label="${name}"><title>${name}</title>${x.svg}</svg>`).join('');
}
