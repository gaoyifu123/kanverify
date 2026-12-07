// The transcription of a PDF source, data/candidates/source-<id>-text.json (decision 0024): every page is
// taken from the file's text layer by pdftotext (xpdf); pages the program flags as error-prone stay in
// missing_units, where nothing can be excerpted or declared read (src/pack.js checkPack), until a model's answer
// fills them, or pdftotext -table for a page flagged only as a table (decision 0025).
// A separate module from src/pack.js because this one runs an outside program; pack.js only checks files.
// It calls no model: the answer for flagged pages is a file a model wrote (layer 1, decision 0010).
//
// Known limits, not flagged: tables made of words only; wrong digits or words in a scan's OCR text layer
// (pdffonts, which would show an OCR font, is not on this machine: only pdftotext ships with Git for Windows);
// multi-column pages read in the wrong order. A cutter who sees such a page sends it to a model.

import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_EVIDENCE_DIR, evidencePath } from './archive.js';
import { loadPrompt, pdfPageCount } from './extract.js';
import { DEFAULT_TEXT_DIR, sha256Of, writeJsonAtomic } from './pack.js';

const here = dirname(fileURLToPath(import.meta.url));
const TRANSCRIBE_PROMPT_PATH = resolve(here, '../team/run/transcribe-prompt.md');
export const TEXT_LAYER_METHOD = 'pdftotext-text-layer';
const VIA = 'src/pack.js transcribe';

// Below this many letters a page is a scan, an image or a cover: its words, if any, are not in the text layer.
const MIN_LETTERS = 25;
// pdftotext's reading-order mode writes a table one cell per line, so a table shows as many short lines with
// more digits than letters; running prose has few (a page number, a date), hence 30% of at least 8 lines.
const TABLE_MIN_LINES = 8;
const TABLE_SHARE = 0.3;
const SHORT_LINE = 40;
// A letter from these blocks touching a Latin letter is a glyph mapped to the wrong code point, as when a
// "ti" ligature comes out as "Ɵ" (U+019F): Latin Extended-B, IPA, Greek, Cyrillic.
const MISMAPPED = /[A-Za-z\u00C0-\u017F][\u0180-\u02AF\u0370-\u03FF\u0400-\u04FF]|[\u0180-\u02AF\u0370-\u03FF\u0400-\u04FF][A-Za-z\u00C0-\u017F]/u;
const UNMAPPED = /[\uFFFD\p{Co}]/u;
// Per pdftotext run: the largest archived PDFs take seconds; output is a few MB at most.
const RUN_TIMEOUT_MS = 120_000;
const RUN_MAX_BUFFER = 64 * 1024 * 1024;

const count = (text, re) => (text.match(re) ?? []).length;
const EMPTY_REASON = 'empty or nearly empty text layer';
/** A page may be declared blank only when its one flag is the empty text layer: other flags mean text is there. */
const blankAllowed = (reason) => typeof reason === 'string' && reason.startsWith(EMPTY_REASON) && !reason.includes('; ');

/** Why a page's text layer should not be trusted; empty when it can be. */
export function pageFlags(text) {
  const reasons = [];
  const letters = count(text, /\p{L}/gu);
  if (letters < MIN_LETTERS) reasons.push(`${EMPTY_REASON} (${letters} letters): a scan or an image`);
  if (text.includes('\uFFFD')) reasons.push('U+FFFD in the text: characters pdftotext could not map');
  if (/\p{Co}/u.test(text)) reasons.push('private use characters in the text: a font without a Unicode map');
  const odd = MISMAPPED.exec(text);
  if (odd) reasons.push(`letters from an unusual script inside a Latin word ("${odd[0]}"): mis-mapped ligatures`);
  const lines = text.split('\n').filter(Boolean);
  const numeric = lines.filter((l) => l.length <= SHORT_LINE && /\d/.test(l) && count(l, /\d/g) >= count(l, /\p{L}/gu)).length;
  if (lines.length >= TABLE_MIN_LINES && numeric / lines.length >= TABLE_SHARE) {
    reasons.push(`looks like a table (${numeric} of ${lines.length} lines are short and mostly digits)`);
  }
  return reasons;
}

/** As the source-22 precedent: whitespace runs collapsed to one space, blank lines removed. */
function cleanPage(raw) {
  return raw.split('\n').map((l) => l.replace(/\s+/gu, ' ').trim()).filter(Boolean).join('\n');
}

/**
 * Runs a program without a shell; resolves with its exit code and output. Rejects if it cannot start,
 * runs past the timeout, or writes more than maxBuffer.
 */
export function runFile(file, args, { timeoutMs = RUN_TIMEOUT_MS, maxBuffer = RUN_MAX_BUFFER } = {}) {
  return new Promise((resolveRun, reject) => {
    execFile(file, args, { encoding: 'buffer', maxBuffer, timeout: timeoutMs, windowsHide: true }, (error, stdout, stderr) => {
      if (error?.killed && typeof error.code !== 'string') reject(new Error(`${file} timed out after ${timeoutMs} ms`));
      else if (error && typeof error.code === 'string') reject(error);
      else resolveRun({ code: error ? error.code ?? 1 : 0, stdout, stderr: String(stderr ?? '') });
    });
  });
}

const isFile = (path) => { try { return statSync(path).isFile(); } catch { return false; } };

/**
 * Where pdftotext is, as absolute paths: KANVERIFY_PDFTOTEXT if absolute, then each absolute folder on PATH.
 * Relative entries (including an empty one, the working folder) are skipped, so a pdftotext.exe dropped in
 * the working folder is never run.
 */
function pdftotextCandidates(env) {
  const out = [];
  const named = env.KANVERIFY_PDFTOTEXT;
  if (named && isAbsolute(named) && isFile(named)) out.push(named);
  const names = process.platform === 'win32'
    ? (env.PATHEXT ?? '.COM;.EXE').split(';').filter(Boolean).map((ext) => `pdftotext${ext.toLowerCase()}`)
    : ['pdftotext'];
  for (const dir of String(env.PATH ?? env.Path ?? '').split(delimiter)) {
    if (!dir || !isAbsolute(dir)) continue;
    for (const name of names) if (isFile(join(dir, name))) out.push(join(dir, name));
  }
  return [...new Set(out)];
}

/** The pdftotext to use, by absolute path: KANVERIFY_PDFTOTEXT if it runs, else the first that runs on PATH. */
export async function pdftotextTool({ run = runFile, env = process.env } = {}) {
  const tried = [];
  if (env.KANVERIFY_PDFTOTEXT && !(isAbsolute(env.KANVERIFY_PDFTOTEXT) && isFile(env.KANVERIFY_PDFTOTEXT))) {
    tried.push(`KANVERIFY_PDFTOTEXT=${env.KANVERIFY_PDFTOTEXT} (not an absolute path to a file)`);
  }
  for (const path of pdftotextCandidates(env)) {
    let out;
    try {
      out = await run(path, ['-v']);
    } catch (error) {
      tried.push(`${path} (${error.code ?? error.message})`);
      continue;
    }
    const text = `${out.stdout}\n${out.stderr}`;
    const version = /pdftotext version (\S+)/.exec(text)?.[1];
    if (!version) { tried.push(`${path} (no "pdftotext version" in its -v output)`); continue; }
    const family = /xpdf/i.test(text) ? 'xpdf' : /poppler/i.test(text) ? 'poppler' : 'unknown build';
    return { path, version: `pdftotext ${version}`, tool: `pdftotext ${version} (${family})` };
  }
  throw new Error(`pdftotext does not run (tried ${tried.join(', ') || 'nothing: no absolute PATH folder has it'}). Set KANVERIFY_PDFTOTEXT to its full path, `
    + 'e.g. C:\\Program Files\\Git\\ucrt64\\bin\\pdftotext.exe (xpdf, ships with Git for Windows), or put it on PATH');
}

async function pdftotext(tool, run, file, pageArgs = []) {
  const out = await run(tool.path, [...pageArgs, '-enc', 'UTF-8', '-eol', 'unix', file, '-']);
  if (out.code !== 0) throw new Error(`pdftotext failed (exit ${out.code}): ${out.stderr.trim()}`);
  return out.stdout.toString('utf8');
}

/**
 * Writes the transcription of a PDF source from its text layer; never over an existing one.
 * One pdftotext run gives every page (it ends each page with a form feed); the page count is checked against
 * the PDF's own count when it can be read, and the last page against a run of that page alone, so that a
 * missing page break cannot shift every page number after it.
 */
export async function transcribeSource(source, {
  evidenceDir = DEFAULT_EVIDENCE_DIR, textDir = DEFAULT_TEXT_DIR, run = runFile, env = process.env, tool: given = null, now = () => new Date(),
} = {}) {
  if (source.media_type !== 'application/pdf') throw new Error(`source ${source.id} is ${source.media_type}, not a PDF`);
  const path = join(textDir, `source-${source.id}-text.json`);
  if (existsSync(path)) throw new Error(`${path} already exists: a transcription is made once per file`);
  const file = evidencePath(evidenceDir, source.sha256);
  if (!existsSync(file)) throw new Error(`the archived file of source ${source.id} is missing`);
  const bytes = readFileSync(file);
  if (sha256Of(bytes) !== source.sha256) throw new Error(`the archived file of source ${source.id} does not match its hash`);
  const tool = given ?? await pdftotextTool({ run, env });

  const parts = (await pdftotext(tool, run, file)).split('\f');
  if (parts.length < 2 || parts.at(-1).trim() !== '') throw new Error('pdftotext output does not end with a page break: pages cannot be numbered');
  const pages = parts.slice(0, -1).map(cleanPage);
  const declared = pdfPageCount(bytes);
  if (declared !== null && declared !== pages.length) throw new Error(`pdftotext wrote ${pages.length} pages; the PDF declares ${declared}`);
  // A lost or added page break shifts every page after it. Pages re-extracted alone must equal their
  // segment: the last page, the last page with text and a middle page with text (blank pages compare
  // equal to any other blank page, so they prove nothing). With no text anywhere, only the PDF's own
  // count can vouch for the numbering.
  const withText = pages.flatMap((text, i) => (text ? [i + 1] : []));
  if (withText.length === 0 && declared === null) throw new Error('no page has text and the PDF\'s page count cannot be read: page numbers cannot be checked');
  const probes = [...new Set([pages.length, withText.at(-1), withText[Math.floor(withText.length / 2)]])].filter(Boolean);
  for (const n of probes) {
    const alone = cleanPage((await pdftotext(tool, run, file, ['-f', String(n), '-l', String(n)])).split('\f')[0]);
    if (alone !== pages[n - 1]) throw new Error(`page ${n} differs when extracted alone: a page break was lost or added, page numbers would be shifted`);
  }

  const by = { provider: 'local', tool: tool.tool, channel: 'local-tool', via: VIA, prompt_version: null };
  const units = [];
  const flagged = [];
  pages.forEach((text, i) => {
    const reasons = pageFlags(text);
    if (reasons.length > 0) flagged.push({ unit: i + 1, reason: reasons.join('; ') });
    else units.push({ unit: i + 1, text, transcribed_by: by });
  });
  const record = {
    source_id: source.id,
    sha256: source.sha256,
    unit_kind: 'pdf_page',
    made_at: now().toISOString(),
    method: TEXT_LAYER_METHOD,
    provider: 'local',
    model: tool.version,
    prompt_version: null,
    note: 'Text layer of the archived file (same sha256) extracted by pdftotext, no model. Whitespace runs collapsed to one '
      + 'space, blank lines removed; line-end hyphens not rejoined; printed_pages not recorded. Flagged pages are in '
      + 'missing_units until a model transcribes them (node src/pack.js transcribe-fill).',
    calls: [{ purpose: 'extract-text-layer', units: units.map((u) => u.unit), provider: 'local', model: tool.version, channel: 'local-tool', via: VIA, prompt_version: null }],
    missing_units: flagged.map((f) => f.unit),
    flagged,
    units,
  };
  mkdirSync(textDir, { recursive: true });
  // Written whole to a temporary file, then linked to its name: a link never replaces an existing file.
  const temp = `${path}.tmp-${randomUUID()}`; // unique: a file left by a crashed run is never in the way
  writeFileSync(temp, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx' });
  try {
    linkSync(temp, path);
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`${path} already exists: a transcription is made once per file`);
    throw error;
  } finally {
    unlinkSync(temp);
  }
  return { path, record };
}

const filledString = (x) => typeof x === 'string' && x.trim() !== '';

/**
 * Puts a model's transcription of flagged pages into a source's transcription file.
 * answer: { source_id, sha256, provider, model, prompt_version, channel?, units: [{ unit, text } | { unit, blank: true }] }.
 * A blank page is said so with blank: true and kept as text '' with blank: true.
 * Only units still in missing_units; everything is checked before anything is written.
 */
export function fillTranscription(source, answer, {
  textDir = DEFAULT_TEXT_DIR, now = () => new Date(), promptVersion = loadPrompt(TRANSCRIBE_PROMPT_PATH).version,
} = {}) {
  if (source.media_type !== 'application/pdf') throw new Error(`source ${source.id} is ${source.media_type}, not a PDF`);
  const path = join(textDir, `source-${source.id}-text.json`);
  if (!existsSync(path)) throw new Error(`source ${source.id} has no transcription to fill (${path}); run transcribe first`);
  const saved = JSON.parse(readFileSync(path, 'utf8'));
  if (saved.sha256 !== source.sha256) throw new Error(`the transcription of source ${source.id} belongs to another file (hash differs)`);
  const problems = [];
  if (answer?.source_id !== source.id) problems.push(`source_id ${JSON.stringify(answer?.source_id ?? null)} is not ${source.id}`);
  if (answer?.sha256 !== source.sha256) problems.push('sha256 is not the hash of the archived file');
  for (const f of ['provider', 'model']) if (!filledString(answer?.[f])) problems.push(`${f} is empty`);
  if (answer?.prompt_version !== promptVersion) problems.push(`prompt_version ${JSON.stringify(answer?.prompt_version ?? null)} is not the current transcription prompt ${promptVersion}`);
  if (answer?.channel !== undefined && !filledString(answer.channel)) problems.push('channel, when given, must not be empty');
  const missing = Array.isArray(saved.missing_units) ? saved.missing_units : [];
  const given = Array.isArray(answer?.units) ? answer.units : [];
  if (given.length === 0) problems.push('units must list at least one { unit, text }');
  const reasons = new Map((Array.isArray(saved.flagged) ? saved.flagged : []).map((f) => [f?.unit, f?.reason]));
  const seen = new Set();
  for (const u of given) {
    if (!Number.isInteger(u?.unit) || !missing.includes(u.unit)) { problems.push(`unit ${JSON.stringify(u?.unit ?? null)} is not in missing_units`); continue; }
    if (seen.has(u.unit)) problems.push(`unit ${u.unit} is given twice`);
    seen.add(u.unit);
    if (Object.hasOwn(u, 'blank')) {
      if (u.blank !== true) problems.push(`unit ${u.unit}: blank must be true when given`);
      else if (u.text !== undefined && u.text !== '') problems.push(`unit ${u.unit}: a blank page has no text`);
      else if (!blankAllowed(reasons.get(u.unit))) problems.push(`unit ${u.unit}: blank: true is only for a page flagged for an empty text layer alone (flag: ${reasons.get(u.unit) ?? 'none'})`);
    } else if (!filledString(u.text)) problems.push(`unit ${u.unit}: text is empty (a blank page is given as blank: true)`);
    else if (UNMAPPED.test(u.text)) problems.push(`unit ${u.unit}: text has U+FFFD or private use characters`);
  }
  if (problems.length > 0) throw new Error(`transcribe-fill REFUSED:\n${problems.join('\n')}`);

  const by = { provider: answer.provider, model: answer.model, prompt_version: answer.prompt_version, ...(answer.channel && { channel: answer.channel }) };
  const filled = given.map((u) => u.unit).sort((a, b) => a - b);
  const record = {
    ...saved,
    calls: [...(Array.isArray(saved.calls) ? saved.calls : []), { purpose: 'transcribe-flagged', units: filled, at: now().toISOString(), ...by, via: 'src/pack.js transcribe-fill' }],
    missing_units: missing.filter((n) => !seen.has(n)),
    units: [...saved.units, ...given.map((u) => (u.blank === true
      ? { unit: u.unit, text: '', blank: true, transcribed_by: by }
      : { unit: u.unit, text: u.text.trim(), transcribed_by: by }))].sort((a, b) => a.unit - b.unit),
  };
  writeJsonAtomic(path, record);
  return { path, record, filled };
}

const TABLE_REASON = 'looks like a table';
const TABLE_VIA = 'src/pack.js transcribe-table';

/**
 * Fills flagged table pages with pdftotext -table, no model (decision 0025): -table keeps each table row on one
 * line, where the reading-order text that flagged the page wrote one cell per line. Not -layout: on xpdf 4.06,
 * -layout moved a column with an empty top cell up one row, pairing each figure with the wrong year; -table did not. Only pages in missing_units whose
 * one flag is "looks like a table": a page also flagged for lost or mis-mapped characters or an empty text layer
 * would carry the same fault in its table-mode text. Leading spaces are kept (they align the columns; the verbatim check
 * ignores spaces); trailing spaces and blank lines are dropped. Every page is run before anything is written.
 */
export async function tableTranscription(source, pages, {
  evidenceDir = DEFAULT_EVIDENCE_DIR, textDir = DEFAULT_TEXT_DIR, run = runFile, env = process.env, tool: given = null, now = () => new Date(),
} = {}) {
  if (source.media_type !== 'application/pdf') throw new Error(`source ${source.id} is ${source.media_type}, not a PDF`);
  const path = join(textDir, `source-${source.id}-text.json`);
  if (!existsSync(path)) throw new Error(`source ${source.id} has no transcription to fill (${path}); run transcribe first`);
  const saved = JSON.parse(readFileSync(path, 'utf8'));
  if (saved.sha256 !== source.sha256) throw new Error(`the transcription of source ${source.id} belongs to another file (hash differs)`);
  const missing = Array.isArray(saved.missing_units) ? saved.missing_units : [];
  const reasons = new Map((Array.isArray(saved.flagged) ? saved.flagged : []).map((f) => [f?.unit, f?.reason]));
  const problems = [];
  if (!Array.isArray(pages) || pages.length === 0) problems.push('give at least one page');
  const seen = new Set();
  for (const n of Array.isArray(pages) ? pages : []) {
    if (!Number.isInteger(n) || !missing.includes(n)) { problems.push(`page ${JSON.stringify(n ?? null)} is not in missing_units`); continue; }
    if (seen.has(n)) problems.push(`page ${n} is given twice`);
    seen.add(n);
    const reason = reasons.get(n);
    if (!(typeof reason === 'string' && reason.startsWith(TABLE_REASON) && !reason.includes('; '))) {
      problems.push(`page ${n} is flagged for another reason than a table (${reason ?? 'no flag recorded'}): a model transcribes it (transcribe-fill)`);
    }
  }
  if (problems.length > 0) throw new Error(`transcribe-table REFUSED:\n${problems.join('\n')}`);
  const file = evidencePath(evidenceDir, source.sha256);
  if (!existsSync(file)) throw new Error(`the archived file of source ${source.id} is missing`);
  if (sha256Of(readFileSync(file)) !== source.sha256) throw new Error(`the archived file of source ${source.id} does not match its hash`);
  const tool = given ?? await pdftotextTool({ run, env });

  const filled = [...seen].sort((a, b) => a - b);
  const texts = new Map();
  for (const n of filled) {
    const raw = (await pdftotext(tool, run, file, ['-table', '-f', String(n), '-l', String(n)])).split('\f')[0];
    const text = raw.split('\n').map((l) => l.trimEnd()).filter(Boolean).join('\n');
    if (!/\S/u.test(text)) problems.push(`page ${n}: pdftotext -table wrote nothing`);
    else if (UNMAPPED.test(text)) problems.push(`page ${n}: pdftotext -table wrote U+FFFD or private use characters`);
    texts.set(n, text);
  }
  if (problems.length > 0) throw new Error(`transcribe-table REFUSED:\n${problems.join('\n')}`);

  const by = { provider: 'local', tool: tool.tool, model: `${tool.version} -table`, channel: 'local-tool', via: TABLE_VIA, prompt_version: null };
  const record = {
    ...saved,
    calls: [...(Array.isArray(saved.calls) ? saved.calls : []), {
      purpose: 'table-mode', units: filled, at: now().toISOString(), provider: by.provider, model: by.model, channel: by.channel, via: by.via, prompt_version: null,
    }],
    missing_units: missing.filter((n) => !seen.has(n)),
    units: [...saved.units, ...filled.map((n) => ({ unit: n, text: texts.get(n), transcribed_by: by }))].sort((a, b) => a.unit - b.unit),
  };
  writeJsonAtomic(path, record);
  return { path, record, filled };
}
