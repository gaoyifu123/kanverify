// File formats of the two-layer pipeline (docs/decisions/0010-subscription-vs-api.md) and the
// program's checks on them. Layer 1 (Claude Code agents under the subscription) reads documents
// and writes plain files; this module only checks those files against the archived originals.
// It calls no model and writes nothing to the database.
//
//   candidates file   the shape src/extract.js writes (kind kanverify-extraction-candidates),
//                     plus subject_id at file level: the subjects.id of the speaker, filled in
//                     by the extraction role (design/review-desk.md, coordinator decision 1);
//                     the program recomputes verbatim, verbatim_unit, duplicate_of and problems,
//                     whatever the file says about them.
//   evidence pack     one claim, its criteria, 1..N verbatim excerpts {source_id, locator, text}
//                     from archived sources, and the excerpts looked at but not used.
//   vote file         one judge's verdict on one pack, bound to the pack by its SHA-256.
//
// The text an excerpt is compared with: a web page's visible text (htmlToParagraphs), a
// Légifrance file (legifranceToUnits), plain text by paragraph, or for a PDF the saved
// transcription data/candidates/source-<id>-text.json, made once per file and tied to its hash
// (src/transcribe.js: pdftotext's text layer, flagged pages by a model or, for tables, pdftotext -table;
// decisions 0024 and 0025).

import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { DEFAULT_EVIDENCE_DIR, evidencePath } from './archive.js';
import { openDatabase } from './db.js';
import { candidateProblems, checkVerbatim, htmlToParagraphs, loadPrompt, normalizeForMatch, unitJoin } from './extract.js';
import { textRefusal } from './ai/index.js';
import { isLegifranceSource, legifranceToUnits } from './legifrance.js';
import {
  OFFICIAL_KINDS, REVERSAL_TYPES, deadlineProblem, filled, futureEvidence, publisherKey, renunciationAdmitted, renunciationProblems,
  renunciationRefusal, twoIndependent,
} from './rules.js';
import { loadStandard, rulesAppliedProblems } from './standard.js';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_TEXT_DIR = resolve(here, '../data/candidates');
/** The rules a pack is cut under (team/run/pack-prompt.md); checkPack accepts its current version and EARLIER_PACK_VERSIONS. */
export const PACK_PROMPT_PATH = resolve(here, '../team/run/pack-prompt.md');
export function packPromptVersion(path = PACK_PROMPT_PATH) {
  return loadPrompt(path).version;
}
// pack-0.4 only relaxed reading (decision 0025): a pack cut under pack-0.3 read more, never less, so it stays valid.
// pack-0.5 only adds the SK-1 lapse excerpts (decision 0030), which matter only for promises to keep a state (claims
// 168-170; the packs of 169 and 170 already excerpt Public Law 119-21), so pack-0.4 packs stay valid too.
const EARLIER_PACK_VERSIONS = Object.freeze(['pack-0.3', 'pack-0.4']);

export const VERDICTS = Object.freeze(['unverifiable', 'pending', 'to_evaluate', 'came_true', 'partly_came_true', 'not_came_true']);
// Same three classes as publication_checks in db/schema.sql; with ORIGIN_KINDS, every row of
// source_kinds (a test keeps them equal). OFFICIAL_KINDS lives in src/rules.js: the deadline rule (SK-1) needs it.
export { OFFICIAL_KINDS };
export const INDEPENDENT_KINDS = Object.freeze(['media', 'dataset_study']);
export const EVIDENCE_KINDS = Object.freeze([...OFFICIAL_KINDS, ...INDEPENDENT_KINDS, 'renunciation']);
const ORIGIN_KINDS = ['platform', 'statement'];

export const PACK_KIND = 'kanverify-evidence-pack';
export const VOTE_KIND = 'kanverify-vote';
export const CHANNELS = Object.freeze(['subscription', 'api']);
// A vote can also be entered by hand from a web chat (decision 0026); nothing else is made by hand, so only votes accept it.
export const VOTE_CHANNELS = Object.freeze([...CHANNELS, 'manual']);
// The judges' view of a pack (claim, sources, excerpts) stays near 5k tokens (decision 0010).
export const MAX_PACK_TOKENS = 5_000;
export const MAX_EXCERPTS = 12;
export const MAX_EXCERPT_CHARS = 1_500;

// ---------------------------------------------------------------- small helpers

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function sha256Of(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}
/** Rough token count, about 3.5 characters a token for French and English text. An estimate only. */
export function estimateTokens(text) {
  return Math.ceil(String(text).length / 3.5);
}
function localDateOf(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** "Article 10", "art. 10", "ART 10" -> "art 10"; other labels compared lowercased, spaces collapsed. */
export function articleKey(text) {
  return String(text ?? '').trim().toLowerCase().replace(/^(?:article|art\.?)\s*/, 'art ').replace(/\s+/g, ' ');
}
export function writeJsonAtomic(path, value) {
  const temp = `${path}.tmp-${process.pid}`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { flag: 'w' });
  renameSync(temp, path);
}

// ---------------------------------------------------------------- source text

/**
 * The text of an archived source, in units, for the verbatim checks.
 * @returns {{ kind: 'pdf_page'|'paragraph'|'law', basis: string, units: {unit:number,text:string,label?:string}[], missing: number[] } | { error: string }}
 */
export function sourceUnits(source, { evidenceDir = DEFAULT_EVIDENCE_DIR, textDir = DEFAULT_TEXT_DIR } = {}) {
  const path = evidencePath(evidenceDir, source.sha256);
  if (!existsSync(path)) return { error: `the archived file of source ${source.id} is missing` };
  const bytes = readFileSync(path);
  if (sha256Of(bytes) !== source.sha256) return { error: `the archived file of source ${source.id} does not match its hash` };
  if (source.media_type === 'application/pdf') {
    const textPath = join(textDir, `source-${source.id}-text.json`);
    if (!existsSync(textPath)) return { error: `source ${source.id} is a PDF without a saved transcription (${textPath})` };
    const saved = JSON.parse(readFileSync(textPath, 'utf8'));
    if (saved.sha256 !== source.sha256) return { error: `the transcription of source ${source.id} belongs to another file (hash differs)` };
    const units = (Array.isArray(saved.units) ? saved.units : []).filter((u) => Number.isInteger(u?.unit) && typeof u.text === 'string');
    // Pages a different model transcribed (flagged pages of a text-layer transcription) are named in the basis.
    const others = new Map();
    for (const u of units) {
      const m = u.transcribed_by?.model;
      if (filled(m) && m !== saved.model) others.set(m, [...(others.get(m) ?? []), u.unit]);
    }
    const mixed = [...others].map(([m, list]) => `; ${list.length === 1 ? 'page' : 'pages'} ${unitRanges(list)} by ${m}`).join('');
    const basis = `transcription (${saved.method ?? 'unknown method'}${saved.model ? `, ${saved.model}` : ''}${mixed})`;
    return { kind: 'pdf_page', basis, units, missing: Array.isArray(saved.missing_units) ? saved.missing_units : [] };
  }
  if (source.media_type === 'text/html' || source.media_type === 'application/xhtml+xml') {
    return { kind: 'paragraph', basis: 'html', units: htmlToParagraphs(bytes.toString('utf8')).map((text, i) => ({ unit: i + 1, text })), missing: [] };
  }
  if (source.media_type === 'text/plain') {
    const units = bytes.toString('utf8').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((text, i) => ({ unit: i + 1, text }));
    return { kind: 'paragraph', basis: 'text', units, missing: [] };
  }
  if (isLegifranceSource(source)) {
    try {
      return { kind: 'law', basis: 'legifrance', units: legifranceToUnits(JSON.parse(bytes.toString('utf8'))), missing: [] };
    } catch {
      return { error: `the Légifrance file of source ${source.id} is not valid JSON` };
    }
  }
  if (source.media_type === 'application/json') {
    // Official figures from an API (World Bank, BLS): one record a unit, so an excerpt names its record by §N.
    const text = bytes.toString('utf8').replace(/^\uFEFF/, '');
    let doc;
    try {
      doc = JSON.parse(text);
    } catch {
      return { error: `the JSON file of source ${source.id} is not valid JSON` };
    }
    const changed = jsonChangedByParsing(text);
    if (changed) return { error: `the JSON file of source ${source.id} cannot be quoted as archived: ${changed}` };
    return { kind: 'paragraph', basis: 'json', units: jsonRecords(doc).map((t, i) => ({ unit: i + 1, text: t })), missing: [] };
  }
  return { error: `source ${source.id} has media type ${source.media_type}, which is not handled` };
}

/**
 * The records of a JSON document, each serialized compactly on one line: every element of its outermost
 * arrays (arrays inside them are opened too; an array inside a record stays in the record). A document
 * with no record in an array is one record. Fields beside the outermost arrays (a status line) are not kept.
 */
function jsonRecords(doc) {
  const out = [];
  const walk = (v) => {
    if (Array.isArray(v)) {
      for (const x of v) {
        if (Array.isArray(x)) walk(x);
        else out.push(JSON.stringify(x));
      }
    } else if (v !== null && typeof v === 'object') {
      for (const x of Object.values(v)) walk(x);
    }
  };
  walk(doc);
  return out.length > 0 ? out : [JSON.stringify(doc)];
}

/**
 * Why re-serializing valid JSON `text` would change what it says, or null: a duplicate key (one value is
 * dropped), an integer beyond Number.MAX_SAFE_INTEGER (rounded), a number with more than 15 significant digits
 * or out of range (rounded, null or 0), or integer-like keys that JavaScript moves
 * ahead of the others. Units are quoted as figures from the archive, so these are refused, never normalized.
 */
const NUMBER_AT = /-?\d+(\.\d+)?([eE][-+]?\d+)?/y;
function jsonChangedByParsing(text) {
  const objects = [];
  const intKey = (k) => /^(0|[1-9]\d*)$/.test(k) && Number(k) < 2 ** 32 - 1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') objects.push({ keys: [], wantKey: true });
    else if (ch === '[') objects.push(null);
    else if (ch === '}' || ch === ']') {
      const o = objects.pop();
      if (!o) continue;
      const dup = o.keys.find((k, j) => o.keys.indexOf(k) !== j);
      if (dup !== undefined) return `duplicate key ${JSON.stringify(dup)}`;
      const order = [...o.keys.filter(intKey).sort((a, b) => a - b), ...o.keys.filter((k) => !intKey(k))];
      if (order.some((k, j) => k !== o.keys[j])) return `keys ${o.keys.map((k) => JSON.stringify(k)).join(', ')} would be reordered`;
    } else if (ch === ',' && objects.at(-1)) objects.at(-1).wantKey = true;
    else if (ch === '"') {
      let end = i + 1;
      while (text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
      const top = objects.at(-1);
      if (top?.wantKey) { top.keys.push(JSON.parse(text.slice(i, end + 1))); top.wantKey = false; }
      i = end;
    } else if (/[-\d]/.test(ch)) {
      NUMBER_AT.lastIndex = i;
      const num = NUMBER_AT.exec(text)[0];
      if (/^-?\d+$/.test(num)) {
        if (!Number.isSafeInteger(Number(num))) return `integer ${num} is beyond what can be kept exactly`;
        i += num.length - 1;
        continue;
      }
      // 15 significant digits always survive a double; more may not, and out-of-range values become null or 0.
      const digits = num.replace(/^-/, '').replace(/[eE].*$/, '').replace('.', '').replace(/^0+/, '').replace(/0+$/, '');
      if (!Number.isFinite(Number(num)) || digits.length > 15 || (digits.length > 0 && Number(num) === 0)) return `number ${num} cannot be kept exactly`;
      i += num.length - 1;
    }
  }
  return null;
}

/** [1, 2, 3, 5] -> "1-3, 5", the form parseUnitList reads. */
function unitRanges(list) {
  const sorted = [...list].sort((a, b) => a - b);
  const out = [];
  for (const n of sorted) {
    const last = out.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else out.push([n, n]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(', ');
}

function sourceRow(db, id) {
  return Number.isInteger(id) ? db.prepare('SELECT * FROM sources WHERE id = ?').get(id) ?? null : null;
}

// Notes that say a candidate rests on decision 0035, written before the field existed ("two-media rule, decision 0035").
const MENTIONS_0035 = /\b0035\b|two[- ]media/i;

/**
 * Decision 0035 (Codex review of PR 1, P1): a claim taken from a quote reported by two serious media names the second
 * report as `second_source_id`. It must be a 'statement' in the database, from another publisher than the origin, with
 * another archived file, and that file must be archived here with its hash, before the claim is recorded. A candidate
 * whose notes name decision 0035 without the field is refused too, so the second report is never left in a note.
 * The schema holds the same rules at publication (publication check second_origin_fits) except the archived file.
 */
export function secondSourceProblems(db, c, origin, { evidenceDir = DEFAULT_EVIDENCE_DIR } = {}) {
  const id = c?.second_source_id ?? null;
  if (id === null) {
    return [c?.note, c?.notes].some((t) => typeof t === 'string' && MENTIONS_0035.test(t))
      ? ['its notes name decision 0035 (a quote reported by two media), but second_source_id is not given: name the second report by its sources.id']
      : [];
  }
  const s = sourceRow(db, id);
  if (!s) return [`second_source_id ${JSON.stringify(id)} is not a source in the database (decision 0035)`];
  if (origin && s.id === origin.id) return [`second_source_id ${s.id} is the claim's own source; decision 0035 needs a second report`];
  const problems = [];
  if (s.kind !== 'statement') problems.push(`second source ${s.id} is a ${s.kind}; a media report of someone's words is a statement (decision 0035)`);
  if (origin && publisherKey(s.publisher) === publisherKey(origin.publisher)) problems.push(`second source ${s.id} has the origin's publisher (${s.publisher}); decision 0035 needs two publishers`);
  if (origin && s.sha256 === origin.sha256) problems.push(`second source ${s.id} is the origin's archived file; decision 0035 needs two reports`);
  const path = evidencePath(evidenceDir, s.sha256);
  if (!existsSync(path)) problems.push(`the archived file of second source ${s.id} is missing: archive it before the claim is recorded (decision 0035)`);
  else if (sha256Of(readFileSync(path)) !== s.sha256) problems.push(`the archived file of second source ${s.id} does not match its hash (decision 0035)`);
  return problems;
}

/**
 * Where an excerpt is in its source, and what is wrong with its locator.
 * Returns { problems, unit, label } (unit is where the match starts).
 */
function placeExcerpt(text, locator, pdfPage, st, sourceId, { strictLocator = true } = {}) {
  const problems = [];
  const where = `source ${sourceId}`;
  const found = checkVerbatim(text, st.units);
  if (!found.verbatim) {
    const missingNote = st.missing.length > 0 ? ` (pages not transcribed: ${st.missing.slice(0, 12).join(', ')}${st.missing.length > 12 ? '…' : ''})` : '';
    problems.push(`excerpt not found verbatim in ${where}${missingNote}`);
    return { problems, unit: null, label: null };
  }
  const label = st.units.find((u) => u.unit === found.verbatim_unit)?.label ?? null;
  if (!strictLocator) return { problems, unit: found.verbatim_unit, label };
  if (st.kind === 'pdf_page') {
    if (pdfPage !== found.verbatim_unit) problems.push(`pdf_page ${JSON.stringify(pdfPage ?? null)} but the excerpt starts on PDF page ${found.verbatim_unit} of ${where}`);
    // The printed page cannot be checked; its wording can (Fable review 6 A10).
    if (!/^p\. \S+$/.test(String(locator ?? '').trim())) problems.push(`locator ${JSON.stringify(locator ?? null)} for a PDF must be "p. N", the page number printed on the page`);
  } else if (pdfPage !== null && pdfPage !== undefined) {
    problems.push(`pdf_page given for ${where}, which is not a PDF`);
  }
  if (st.kind === 'law' && articleKey(locator) !== articleKey(label)) {
    problems.push(`locator ${JSON.stringify(locator ?? null)} does not match where the excerpt is in ${where} (${label})`);
  }
  if (st.kind === 'paragraph' && String(locator ?? '').trim() !== `§${found.verbatim_unit}`) {
    problems.push(`locator ${JSON.stringify(locator ?? null)} but the excerpt starts in §${found.verbatim_unit} of ${where}`);
  }
  return { problems, unit: found.verbatim_unit, label };
}

// ---------------------------------------------------------------- candidates file

/**
 * Checks a candidates file written by a layer-1 agent (or by src/extract.js) against its source.
 * The fields the program owns (verbatim, verbatim_unit, duplicate_of, problems) are recomputed.
 * @returns {{ problems: string[], record: object }} file-level problems and the checked record.
 */
export function checkCandidatesFile(db, record, opts = {}) {
  const problems = [];
  if (record?.kind !== 'kanverify-extraction-candidates') problems.push('kind is not kanverify-extraction-candidates');
  for (const field of ['provider', 'model', 'prompt_version']) if (!filled(record?.[field])) problems.push(`${field} is empty`);
  // The speaker: without it no candidate can become a claims row (claims.subject_id is required).
  if (!Number.isInteger(record?.subject_id)) problems.push('subject_id is missing: the subjects.id of the speaker');
  else if (!db.prepare('SELECT 1 FROM subjects WHERE id = ?').get(record.subject_id)) problems.push(`subject ${record.subject_id} is not in the database`);
  const source = sourceRow(db, record?.source?.id);
  if (!source) return { problems: [...problems, `source ${JSON.stringify(record?.source?.id ?? null)} is not in the database`], record };
  if (!ORIGIN_KINDS.includes(source.kind)) problems.push(`source ${source.id} is a ${source.kind}, not the speaker's own words`);
  if (record.source.sha256 !== source.sha256) problems.push(`source ${source.id}: the file's sha256 differs from the archive`);
  const st = sourceUnits(source, opts);
  if (st.error) return { problems: [...problems, st.error], record };
  const unitCount = st.units.length + st.missing.length;
  const seen = new Map();
  const candidates = (Array.isArray(record.candidates) ? record.candidates : []).map((raw, i) => {
    const { verbatim: _v, verbatim_unit: _u, duplicate_of: _d, problems: _p, ...c } = raw ?? {};
    const check = checkVerbatim(c.quote_original, st.units);
    const key = normalizeForMatch(c.quote_original ?? '');
    const duplicateOf = seen.get(key) ?? null;
    if (duplicateOf === null) seen.set(key, i + 1);
    const own = candidateProblems({ ...c }, { unitCount });
    own.push(...secondSourceProblems(db, c, source, opts));
    if (check.verbatim && check.verbatim_unit !== c.unit) own.push(`quote found on unit ${check.verbatim_unit}, not ${c.unit}`);
    return { ...c, index: i + 1, verbatim: check.verbatim, verbatim_unit: check.verbatim_unit, duplicate_of: duplicateOf, problems: own };
  });
  if (candidates.length === 0) problems.push('no candidates');
  const checked = {
    ...record,
    candidates,
    counts: {
      candidates: candidates.length,
      verbatim_ok: candidates.filter((c) => c.verbatim).length,
      verbatim_failed: candidates.filter((c) => !c.verbatim).length,
      with_problems: candidates.filter((c) => c.problems.length > 0).length,
      duplicates: candidates.filter((c) => c.duplicate_of !== null).length,
    },
    checked_by_program: { at: new Date().toISOString(), text_basis: st.basis },
  };
  return { problems, record: checked };
}

// ---------------------------------------------------------------- where an excerpt starts and ends

const INVISIBLE_CHAR = /[\u00AD\u200B-\u200D\u2060\uFEFF]/;
const SINGLE_QUOTES = /[\u2018\u2019\u201A\u201B\u2032`\u00B4]/;
const DOUBLE_QUOTES = /[\u201C\u201D\u201E\u201F\u00AB\u00BB\u2033]/;
const DASH = /[-\u2010-\u2015\u2212]/;
const SPACE = /\s/u;
// A hyphen joining two letters ("non-raccordables") is inside a word (Fable review 6 re-check, R3).
const HYPHEN = /[-‐‑]/;
const LETTER = /\p{L}/u;

/**
 * normalizeForMatch(text), and for every character of the result the index in text.normalize('NFKC')
 * it comes from, so a match can be placed in the text a reader sees. Null when the step-by-step
 * version does not give exactly normalizeForMatch's result (then the boundaries are not checked).
 */
function normalizedWithMap(text) {
  const src = String(text ?? '').normalize('NFKC');
  const skip = (c) => INVISIBLE_CHAR.test(c) || SPACE.test(c);
  let norm = '';
  const map = [];
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (skip(c)) continue;
    if (SINGLE_QUOTES.test(c)) { norm += "'"; map.push(i); continue; }
    if (DOUBLE_QUOTES.test(c)) { norm += '"'; map.push(i); continue; }
    if (c === '\u2026') { norm += '...'; map.push(i, i, i); continue; }
    if (DASH.test(c)) {
      // As in normalizeForMatch: a dash directly before a digit (blanks aside) is a sign and stays.
      let j = i + 1;
      while (j < src.length && skip(src[j])) j++;
      if (/\d/.test(src[j] ?? '')) { norm += '-'; map.push(i); }
      continue;
    }
    norm += c;
    map.push(i);
  }
  return norm === normalizeForMatch(text) ? { src, norm, map } : null;
}

/**
 * Where a verbatim excerpt lies in a source's units: its range in the compared text (for order and
 * overlap), the units it spans, and the characters around it in the unit text (for its boundaries).
 * Null when it is not found or cannot be placed.
 */
export function locateSpan(text, units) {
  const needle = normalizeForMatch(text ?? '');
  if (!needle) return null;
  const parts = [];
  let hay = '';
  let previous = null;
  for (const u of units) {
    const m = normalizedWithMap(u.text);
    if (!m) return null;
    hay += unitJoin(previous, u); // as checkVerbatim: never across a missing unit
    previous = u;
    parts.push({ unit: u.unit, start: hay.length, ...m });
    hay += m.norm;
  }
  const at = hay.indexOf(needle);
  if (at < 0) return null;
  const end = at + needle.length;
  const partOf = (pos) => parts.findIndex((p) => p.start <= pos && pos < p.start + p.norm.length);
  const a = partOf(at);
  const b = partOf(end - 1);
  const sp = parts[a];
  const ep = parts[b];
  const startOffset = sp.map[at - sp.start];
  const endOffset = ep.map[end - 1 - ep.start] + 1;
  return {
    at, end, startUnit: sp.unit, endUnit: ep.unit, units: parts.slice(a, b + 1).map((p) => p.unit),
    before: sp.src.slice(0, startOffset), head: sp.src.slice(startOffset, startOffset + 8),
    upToEnd: ep.src.slice(0, endOffset), after: ep.src.slice(endOffset),
  };
}

const WORD_CHAR = /[\p{L}\p{N}]/u;
const DIGIT_CHAR = /\p{N}/u;
// A space inside a figure, "1 200 000" (NFKC has made no-break and thin spaces plain ones): a digit, one
// space, then a group of exactly three digits.
const GROUP_BEFORE = /\d[^\S\n]$/u;
const GROUP_AFTER = /^[^\S\n]\d{3}(?!\d)/u;
const GROUP_HEAD = /^\d{3}(?!\d)/;
const SIGN_END = /[+\-\u2010-\u2015\u2212]$/;
const SENTENCE_END = /[.!?\u2026]["'\u201D\u2019\u00BB)\]]*$/u;

/**
 * Fable review 6 A5. refuse: the excerpt starts or ends inside a word or a number ("2,4 millions" cut from
 * "42,4 millions", "200 000" from "1 200 000", "raccordables" from "non-raccordables": a hyphen between
 * letters is inside the word, re-check R3), or starts right after a sign ("0,3 %" cut from "-0,3 %"). flag: it does not start or end
 * at a sentence or unit boundary (a negation or an attribution may be cut off); the desk shows these.
 */
export function boundaryProblems(span) {
  const refuse = [];
  const flag = [];
  const { before, head, upToEnd, after } = span;
  const first = head[0] ?? '';
  const second = head[1] ?? '';
  const prev = before.at(-1) ?? '';
  const prev2 = before.at(-2) ?? '';
  const last = upToEnd.at(-1) ?? '';
  const penult = upToEnd.at(-2) ?? '';
  const next = after[0] ?? '';
  const next2 = after[1] ?? '';
  const startsNumber = DIGIT_CHAR.test(first) || (/[.,]/.test(first) && DIGIT_CHAR.test(second));
  if ((WORD_CHAR.test(prev) && WORD_CHAR.test(first))
    || (LETTER.test(prev2) && HYPHEN.test(prev) && LETTER.test(first))
    || (DIGIT_CHAR.test(first) && /[.,]/.test(prev) && DIGIT_CHAR.test(prev2))
    || (/[.,]/.test(first) && DIGIT_CHAR.test(prev) && DIGIT_CHAR.test(second))
    || (GROUP_HEAD.test(head) && GROUP_BEFORE.test(before))) {
    refuse.push('starts inside a word or a number');
  } else if (startsNumber && SIGN_END.test(before.trimEnd())) {
    refuse.push('starts right after a sign (- + −): the sign belongs to the figure');
  }
  if ((WORD_CHAR.test(last) && WORD_CHAR.test(next))
    || (LETTER.test(last) && HYPHEN.test(next) && LETTER.test(next2))
    || (DIGIT_CHAR.test(last) && /[.,]/.test(next) && DIGIT_CHAR.test(next2))
    || (/[.,]/.test(last) && DIGIT_CHAR.test(penult) && DIGIT_CHAR.test(next))
    || (/\d$/.test(upToEnd) && GROUP_AFTER.test(after))) {
    refuse.push('ends inside a word or a number');
  }
  // A line start or a list bullet counts as a boundary.
  if (before.trim() !== '' && !SENTENCE_END.test(before.trimEnd()) && !/(?:\n|[•▪◦])\s*$/u.test(before)) {
    flag.push('does not start at a sentence or unit boundary');
  }
  if (after.trim() !== '' && !SENTENCE_END.test(upToEnd.trimEnd()) && !/^[^\S\n]*\n/.test(after)) {
    flag.push('does not end at a sentence or unit boundary');
  }
  return { refuse, flag };
}

// ---------------------------------------------------------------- the speaker's name

const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The speaker's full name and surname (last word, 3 letters or more), case and accents aside. */
function nameTerms(name) {
  const full = fold(name).trim().replace(/\s+/g, ' ');
  const last = full.split(' ').at(-1);
  return [...new Set([full, ...(last && last.length >= 3 ? [last] : [])])].filter(Boolean)
    .map((t) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(t)}(?![\\p{L}\\p{N}])`, 'u'));
}

// Verbatim text and the program-written parts may name the speaker; everything else a cutter writes may not.
const NAME_FREE_SKIP_TOP = new Set(['kind', 'claim', 'header', 'sources']);
const NAME_FREE_SKIP_ITEM = new Set(['text', 'text_fr', 'text_en', 'locator']);

/** Paths of the free-text fields of a pack that name the speaker (Fable review 6 A10). */
export function speakerNamed(pack, name) {
  if (!filled(name)) return [];
  const terms = nameTerms(name);
  const hits = [];
  const walk = (value, path, inItem) => {
    if (typeof value === 'string') {
      if (terms.some((re) => re.test(fold(value)))) hits.push(path);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((v, i) => walk(v, `${path} ${i + 1}`, true));
      return;
    }
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if (!path && NAME_FREE_SKIP_TOP.has(k)) continue;
        if (inItem && NAME_FREE_SKIP_ITEM.has(k)) continue;
        walk(v, path ? `${path}.${k}` : k, inItem);
      }
    }
  };
  walk(pack, '', false);
  return hits;
}

// ---------------------------------------------------------------- evidence pack

const CLAIM_FIELDS = [
  'quote_original', 'lang', 'quote_fr', 'quote_en', 'type', 'domain', 'verifiability', 'deadline',
  'deadline_basis', 'criteria_fr', 'criteria_en', 'speaker_role_fr', 'speaker_role_en',
];
const SOURCE_FIELDS = ['kind', 'title', 'publisher', 'published_on', 'url', 'lang'];

/**
 * The start of a pack, written by the program (Fable review 6 A2, A4): the claim copied from the record,
 * the given sources in a fixed order (ascending id, so neither the dispatcher nor the cutter orders them),
 * a session id the program stamps, and the current pack prompt version. The cutter fills in the rest;
 * checkPack compares the finished pack with this header.
 */
export function startPack(db, claimId, sourceIds, { now = () => new Date(), promptVersion = packPromptVersion() } = {}) {
  const c = db.prepare('SELECT c.*, s.name AS speaker FROM claims c JOIN subjects s ON s.id = c.subject_id WHERE c.id = ?').get(claimId);
  if (!c) throw new Error(`claim ${claimId} is not in the database`);
  if (['vague', 'hedged'].includes(c.verifiability)) throw new Error(`claim ${claimId} is ${c.verifiability}: it gets no evidence pack (decision 0012 item 5)`);
  if (!Array.isArray(sourceIds) || sourceIds.length === 0) throw new Error('give at least one source id');
  if (new Set(sourceIds).size !== sourceIds.length) throw new Error('a source id is given twice');
  for (const id of sourceIds) if (!sourceRow(db, id)) throw new Error(`source ${JSON.stringify(id)} is not in the database`);
  const origin = sourceRow(db, c.source_id);
  const claim = {
    claim_id: c.id, key: `c${c.id}`, speaker: c.speaker, said_on: c.said_on,
    origin: { source_id: origin.id, title: origin.title, published_on: origin.published_on, locator: c.source_locator },
    ...Object.fromEntries(CLAIM_FIELDS.map((f) => [f, c[f] ?? null])),
  };
  return {
    kind: PACK_KIND, format: 1,
    header: {
      written_by: 'node src/pack.js start', started_at: now().toISOString(), prompt_version: promptVersion,
      session: `pack-${randomUUID()}`, given_sources: [...sourceIds].sort((a, b) => a - b), claim: structuredClone(claim),
    },
    made_by: { role: 'evidence', channel: null, provider: null, via: null, model: null },
    before_reading: { question: null, met: null, not_met: null },
    claim, sources: [], excerpts: [], read: [], considered_not_used: [], transcription_doubts: [], gaps: null,
  };
}

/** "all", or unit numbers and ranges ("1-5, 9") -> a set of unit numbers; null when not well formed. */
export function parseUnitList(spec) {
  if (spec === 'all') return 'all';
  if (typeof spec !== 'string') return null;
  const out = new Set();
  for (const part of spec.split(',')) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (b < a || b - a > 100_000) return null;
    for (let u = a; u <= b; u++) out.add(u);
  }
  return out.size > 0 ? out : null;
}

/**
 * What every judge sees of a pack: the claim, the sources' metadata, the excerpts. Nothing else.
 * The speaker's name is left out, only their role is given, so no judge brings in what it knows
 * of the person (principle 3; Fable review 1, finding 18). The quote or the title may still name them.
 */
export function judgeView(pack) {
  const c = pack.claim ?? {};
  return {
    claim: {
      speaker_role: c.speaker_role_en, made_in: c.origin?.title ?? null, made_on: c.origin?.published_on ?? null,
      quote_original: c.quote_original, quote_lang: c.lang, quote_en: c.quote_en, type: c.type, verifiability: c.verifiability,
      deadline: c.deadline, deadline_basis: c.deadline_basis, criteria_en: c.criteria_en, criteria_fr: c.criteria_fr,
    },
    sources: (pack.sources ?? []).map((s) => ({
      source_id: s.source_id, kind: s.kind, title: s.title, publisher: s.publisher, published_on: s.published_on, url: s.url,
    })),
    excerpts: (pack.excerpts ?? []).map((e, i) => ({
      n: i + 1, source_id: e.source_id, locator: e.locator, pdf_page: e.pdf_page ?? null, text: e.text,
    })),
  };
}

/**
 * The parts of what judges see that the Claude command-line judge would refuse to send (an @ file
 * mention; review 9 F2d), so the cutter finds them at the pack check, not at vote time. Each part is
 * checked as written and as it goes into the prompt (JSON). Not a pack problem: the other judges and
 * the Claude API judge can take it.
 */
export function judgeTextRefusals(pack) {
  const view = judgeView(pack);
  const parts = [['the claim', view.claim], ...view.sources.map((s) => [`source ${s.source_id}`, s]), ...view.excerpts.map((e) => [`excerpt ${e.n}`, e])];
  const out = [];
  for (const [where, value] of parts) {
    const why = textRefusal('claude', JSON.stringify(value)) ?? Object.values(value).map((v) => (typeof v === 'string' ? textRefusal('claude', v) : null)).find(Boolean);
    if (why) out.push(`${where}: ${why}; the Claude command-line judge would refuse the whole pack, so cut or quote it differently`);
  }
  return out;
}

const sortedNums = (set) => [...set].sort((a, b) => a - b);

/**
 * The program's checks on an evidence pack (team/run/pack-prompt.md). Returns
 * { problems, flags, coverage, tokens, docs, texts }: docs and texts are what voteProblems needs (each
 * cited source's metadata from the database, and per source the pack's excerpts as the only text a vote
 * may quote from); flags are excerpt boundaries the desk shows (not refusals); coverage is per given
 * source: units excerpted, declared read and not excerpted, not read, not transcribed.
 */
export function checkPack(db, pack, opts = {}) {
  const problems = [];
  const flags = [];
  const coverage = [];
  if (pack?.kind !== PACK_KIND) problems.push(`kind is not ${PACK_KIND}`);
  if (pack?.format !== 1) problems.push('format is not 1');
  if (!filled(pack?.made_by?.role) || !filled(pack?.made_by?.model)) problems.push('made_by must name the role and the model that cut the pack');
  const claim = pack?.claim;
  if (!claim || typeof claim !== 'object') return { problems: [...problems, 'claim is missing'], flags, coverage, tokens: null, docs: [], texts: new Map() };
  if (!filled(claim.key)) problems.push('claim.key is empty');
  if (!filled(claim.speaker)) problems.push('claim.speaker is empty');

  // The header the program wrote (startPack): current prompt, its session, the claim unchanged, the given sources.
  const header = pack.header;
  let given = [];
  if (!header || typeof header !== 'object') {
    problems.push('header is missing: a pack is started by the program (node src/pack.js start <claim_id> <source_id...>)');
  } else {
    const current = packPromptVersion();
    if (header.prompt_version !== current && !EARLIER_PACK_VERSIONS.includes(header.prompt_version)) {
      problems.push(`header.prompt_version ${JSON.stringify(header.prompt_version ?? null)} is not the current pack prompt ${current} nor ${EARLIER_PACK_VERSIONS.join(', ')}; start the pack again`);
    }
    if (!filled(header.session)) problems.push('header.session is empty: the session is stamped by the program when the pack is started');
    if (!isDeepStrictEqual(header.claim, claim)) {
      const keys = [...new Set([...Object.keys(header.claim ?? {}), ...Object.keys(claim)])].filter((k) => !isDeepStrictEqual(header.claim?.[k], claim[k]));
      problems.push(`claim differs from the claim the program wrote at the start (${keys.join(', ') || 'the whole claim'}); it is copied from the record and stays unchanged`);
    }
    const ids = header.given_sources;
    if (!Array.isArray(ids) || ids.length === 0 || !ids.every(Number.isInteger) || new Set(ids).size !== ids.length) {
      problems.push('header.given_sources must list the given source ids, each once');
    } else given = ids;
  }
  const isGiven = (id) => given.includes(id);

  // The claim: its quote is in its origin, and it would pass the candidate rules.
  const origin = sourceRow(db, claim.origin?.source_id);
  if (!origin) problems.push(`claim origin ${JSON.stringify(claim.origin?.source_id ?? null)} is not in the database`);
  else {
    if (!ORIGIN_KINDS.includes(origin.kind)) problems.push(`claim origin ${origin.id} is a ${origin.kind}, not the speaker's own words`);
    for (const f of ['title', 'published_on']) if ((claim.origin[f] ?? null) !== (origin[f] ?? null)) problems.push(`claim origin: ${f} differs from the database`);
    const st = sourceUnits(origin, opts);
    if (st.error) problems.push(st.error);
    else {
      const found = checkVerbatim(claim.quote_original, st.units);
      if (!found.verbatim) problems.push(`claim quote not found verbatim in its origin, source ${origin.id}`);
      const c = Object.fromEntries(CLAIM_FIELDS.map((f) => [f, Object.hasOwn(claim, f) ? claim[f] : null]));
      problems.push(...candidateProblems({ ...c, unit: found.verbatim_unit ?? 1, locator: claim.origin.locator }, {}).map((p) => `claim: ${p}`));
    }
  }

  const sourceTexts = new Map();
  const textOf = (row) => {
    if (!sourceTexts.has(row.id)) sourceTexts.set(row.id, sourceUnits(row, opts));
    return sourceTexts.get(row.id);
  };
  // Every given source: in the database, its text readable. Units not transcribed may stay so when the cutter does
  // not need them (decision 0025); nothing can be excerpted from them or declared read in them (below).
  const givenRows = new Map();
  for (const id of given) {
    const row = sourceRow(db, id);
    if (!row) { problems.push(`given source ${id} is not in the database`); continue; }
    givenRows.set(id, row);
    const st = textOf(row);
    if (st.error) problems.push(`given source ${id}: ${st.error}`);
  }

  // Sources: given, listed once in the given order, as the database has them, each with at least one excerpt.
  const listed = new Map();
  const docs = [];
  const texts = new Map();
  let lastGivenAt = -1;
  for (const s of Array.isArray(pack.sources) ? pack.sources : []) {
    const row = sourceRow(db, s?.source_id);
    if (!row) { problems.push(`source ${JSON.stringify(s?.source_id ?? null)} is not in the database`); continue; }
    if (listed.has(row.id)) { problems.push(`source ${row.id} is listed twice`); continue; }
    if (!isGiven(row.id)) problems.push(`source ${row.id} was not given (header.given_sources)`);
    else if (given.indexOf(row.id) < lastGivenAt) problems.push(`sources are not in the given order (ascending source id): source ${row.id} comes too late`);
    else lastGivenAt = given.indexOf(row.id);
    listed.set(row.id, row);
    for (const f of SOURCE_FIELDS) if ((s[f] ?? null) !== (row[f] ?? null)) problems.push(`source ${row.id}: ${f} differs from the database`);
    if (['platform', 'statement'].includes(row.kind)) problems.push(`source ${row.id} is a ${row.kind}, never evidence (list it under considered_not_used)`);
    if (row.kind === 'renunciation' && !REVERSAL_TYPES.includes(claim.type)) problems.push(`source ${row.id} is a reversal by the speaker, which counts only on a ${REVERSAL_TYPES.join(' or ')} (RN-1 row 1; list it under considered_not_used)`);
    docs.push({ meta: { source_id: row.id, kind: row.kind, title: row.title, publisher: row.publisher, published_on: row.published_on, url: row.url, media_type: row.media_type, sha256: row.sha256 } });
  }
  const sourceOrder = [...listed.keys()];

  const excerpts = Array.isArray(pack.excerpts) ? pack.excerpts : [];
  if (excerpts.length < 1 || excerpts.length > MAX_EXCERPTS) problems.push(`a pack has 1 to ${MAX_EXCERPTS} excerpts, this one has ${excerpts.length}`);
  const spans = [];
  excerpts.forEach((e, i) => {
    const at = `excerpt ${i + 1}`;
    const row = listed.get(e?.source_id);
    if (!row) { problems.push(`${at}: source ${JSON.stringify(e?.source_id ?? null)} is not listed in sources`); return; }
    if (!filled(e.text)) { problems.push(`${at}: text is empty`); return; }
    if (e.text.length > MAX_EXCERPT_CHARS) problems.push(`${at}: ${e.text.length} characters, over ${MAX_EXCERPT_CHARS}`);
    if (!filled(e.locator)) problems.push(`${at}: locator is empty`);
    const st = textOf(row);
    if (st.error) { problems.push(`${at}: ${st.error}`); return; }
    const placed = placeExcerpt(e.text, e.locator, e.pdf_page, st, row.id);
    problems.push(...placed.problems.map((p) => `${at}: ${p}`));
    const units = texts.get(row.id) ?? [];
    units.push({ unit: units.length + 1, text: e.text, ...(placed.label && { label: placed.label }) });
    texts.set(row.id, units);
    if (placed.unit === null) return;
    const span = locateSpan(e.text, st.units);
    if (!span) { flags.push({ excerpt: i + 1, flag: 'its boundaries could not be checked' }); return; }
    const b = boundaryProblems(span);
    for (const r of b.refuse) problems.push(`${at}: ${r} in source ${row.id} (…${span.before.slice(-12)}[${e.text.slice(0, 12)}…${e.text.slice(-12)}]${span.after.slice(0, 12)}…); cut it at whole words, whole numbers and whole sentences`);
    for (const f of b.flag) flags.push({ excerpt: i + 1, flag: f });
    spans.push({ n: i + 1, source_id: row.id, order: sourceOrder.indexOf(row.id), ...span });
  });
  for (const id of listed.keys()) if (!texts.has(id)) problems.push(`source ${id} is listed but has no excerpt`);
  // A6: a fixed order (the order of sources, then the place in the document), no repeats, no overlaps.
  for (let k = 1; k < spans.length; k++) {
    const p = spans[k - 1];
    const q = spans[k];
    if (q.order < p.order || (q.order === p.order && q.at < p.at)) {
      problems.push(`excerpt ${q.n} comes before excerpt ${p.n} in the fixed order (the order of sources, then the place in the document)`);
    }
  }
  for (const p of spans) {
    for (const q of spans) {
      if (q.n > p.n && q.source_id === p.source_id && p.at < q.end && q.at < p.end) problems.push(`excerpt ${q.n} repeats or overlaps excerpt ${p.n}`);
    }
  }

  // What was looked at and left out, for spot checks (decision 0010). Text, if given, is verbatim.
  const notUsed = new Set();
  if (!Array.isArray(pack.considered_not_used)) problems.push('considered_not_used must be a list (empty if nothing was left out)');
  (Array.isArray(pack.considered_not_used) ? pack.considered_not_used : []).forEach((e, i) => {
    const at = `considered_not_used ${i + 1}`;
    const row = sourceRow(db, e?.source_id);
    if (!row) { problems.push(`${at}: source ${JSON.stringify(e?.source_id ?? null)} is not in the database`); return; }
    if (!isGiven(row.id)) problems.push(`${at}: source ${row.id} was not given (header.given_sources)`);
    notUsed.add(row.id);
    if (!filled(e.why)) problems.push(`${at}: why is empty`);
    if (e.text === null || e.text === undefined) return;
    if (!filled(e.text)) { problems.push(`${at}: text is empty`); return; }
    const st = textOf(row);
    if (st.error) { problems.push(`${at}: ${st.error}`); return; }
    problems.push(...placeExcerpt(e.text, e.locator, e.pdf_page, st, row.id, { strictLocator: false }).problems.map((p) => `${at}: ${p}`));
  });
  if (pack.gaps !== null && pack.gaps !== undefined && typeof pack.gaps !== 'string') problems.push('gaps must be text or null');

  // read (declared by the cutter): each given source once, "all" or the units read, why when not all.
  const reads = new Map();
  if (!Array.isArray(pack.read)) problems.push('read must be a list: one entry per given source');
  (Array.isArray(pack.read) ? pack.read : []).forEach((r, i) => {
    const at = `read ${i + 1}`;
    const row = givenRows.get(r?.source_id);
    if (!row) { problems.push(`${at}: source ${JSON.stringify(r?.source_id ?? null)} was not given`); return; }
    if (reads.has(row.id)) { problems.push(`${at}: source ${row.id} is in read twice`); return; }
    const st = textOf(row);
    if (st.error) return;
    const all = new Set([...st.units.map((u) => u.unit), ...st.missing]);
    const units = parseUnitList(r.units);
    if (!units) { problems.push(`${at}: units must be "all" or unit numbers and ranges such as "1-5, 9"`); return; }
    if (units === 'all') {
      if (st.missing.length > 0) problems.push(`${at}: units "all" but source ${row.id} has units not transcribed (${st.missing.join(', ')}), which cannot be read: list the units read and say in not_read_why what was skipped`);
      reads.set(row.id, new Set(st.units.map((u) => u.unit)));
      return;
    }
    const outside = sortedNums(units).filter((u) => !all.has(u) || st.missing.includes(u));
    if (outside.length > 0) problems.push(`${at}: source ${row.id} has no transcribed unit ${outside.join(', ')}`);
    const set = new Set(sortedNums(units).filter((u) => all.has(u) && !st.missing.includes(u)));
    // An untranscribed unit is a unit not read: it needs the reason as much as a skipped one.
    if (set.size < all.size && !filled(r.not_read_why)) problems.push(`${at}: not every unit of source ${row.id} was read, so not_read_why must say why`);
    reads.set(row.id, set);
  });
  for (const id of givenRows.keys()) {
    if (!reads.has(id) && Array.isArray(pack.read)) problems.push(`source ${id} was given but is not in read`);
    if (!listed.has(id) && !notUsed.has(id)) problems.push(`source ${id} was given but is neither in sources nor in considered_not_used`);
  }
  // RN-1 row 3 and pack rule 4 (Fable review 6 re-check, R1): on a claim of a type RN-1 applies to, every given
  // reversal by the speaker (kind renunciation) is dated, not dated before the claim was made, and excerpted
  // (in sources), so a judge never meets one it cannot place.
  if (REVERSAL_TYPES.includes(claim.type)) {
    const said = claim.said_on ?? claim.origin?.published_on ?? null;
    for (const [id, row] of givenRows) {
      if (row.kind !== 'renunciation') continue;
      if (typeof row.published_on !== 'string') problems.push(`given source ${id} is a reversal by the speaker (kind renunciation) with no date: record its date before the pack is cut (RN-1 row 3)`);
      else if (typeof said === 'string' && row.published_on < said) problems.push(`given source ${id} is a reversal by the speaker (kind renunciation) dated ${row.published_on}, before the claim was made (${said}): its date or kind needs correcting (RN-1 row 3)`);
      if (!listed.has(id)) problems.push(`given source ${id} is a reversal by the speaker (kind renunciation): it is always excerpted, never left out (pack rule 4)`);
    }
  }
  for (const s of spans) {
    const read = reads.get(s.source_id);
    const unread = read ? s.units.filter((u) => !read.has(u)) : [];
    if (unread.length > 0) problems.push(`excerpt ${s.n}: unit ${unread.join(', ')} of source ${s.source_id} is not declared read`);
  }

  // Rule 2's two lists (A9), and transcription doubts (A7: a doubt stops the pack). Neither reaches the judges.
  if (!filled(pack.before_reading?.met) || !filled(pack.before_reading?.not_met)) {
    problems.push('before_reading must give both lists of rule 2: what would show the criteria met, and not met or only partly met');
  }
  // Optional (pack-0.3 has no such field): the question pack-0.4 rule 3 names before reading. Never shown to judges.
  const question = pack.before_reading?.question;
  if (question !== null && question !== undefined && !filled(question)) problems.push('before_reading.question, when given, is one sentence of text (rule 3, step 1)');
  if (!Array.isArray(pack.transcription_doubts)) problems.push('transcription_doubts must be a list (empty if none)');
  else {
    pack.transcription_doubts.forEach((d, i) => problems.push(`transcription doubt ${i + 1} (source ${JSON.stringify(d?.source_id ?? null)}${d?.pdf_page ? `, PDF page ${d.pdf_page}` : ''}): stop; the transcription is checked and fixed before the pack is cut`));
  }
  // A10: the name appears only in claim.speaker (and in verbatim text); judges see the role only.
  for (const path of speakerNamed(pack, claim.speaker)) problems.push(`the speaker's name appears in ${path}; write "the speaker"`);

  // Coverage per given source, from read (declared) and the excerpts (checked).
  for (const [id, row] of givenRows) {
    const st = textOf(row);
    if (st.error) continue;
    const excerpted = new Set(spans.filter((s) => s.source_id === id).flatMap((s) => s.units));
    const read = reads.get(id) ?? new Set();
    coverage.push({
      source_id: id, cited: listed.has(id), units: st.units.length + st.missing.length,
      excerpted: sortedNums(excerpted),
      read_not_excerpted: sortedNums(read).filter((u) => !excerpted.has(u)).length,
      not_read: st.units.map((u) => u.unit).filter((u) => !read.has(u) && !excerpted.has(u)),
      not_transcribed: [...st.missing],
    });
  }

  const tokens = estimateTokens(JSON.stringify(judgeView(pack)));
  if (tokens > MAX_PACK_TOKENS) problems.push(`the judges' view is about ${tokens} tokens, over ${MAX_PACK_TOKENS}`);
  return { problems, flags, coverage, tokens, docs, texts };
}

// ---------------------------------------------------------------- votes

/**
 * The program's checks on one vote (team/run/judge.md): fixed verdicts, the evidence rule of
 * publication_checks, an open question for to_evaluate, summaries in both languages, deadlines,
 * rules_applied, and every excerpt found verbatim in its document. `texts` maps source_id to units,
 * or to null when no text is available to compare with (then the excerpt is reported as unchecked).
 * withinUnit: each quote must lie inside one unit (one excerpt of a pack), never run across two.
 *
 * The rules are docs/methodology/verdict-standard.md (0.7) and are named by id in the messages. Deadlines
 * (DL-1, DL-3, DL-4, EA-1): deadlineProblem, shared with confirm(). Renunciation (RN-1, the truth table):
 * a renunciation is cited only in row 5 (renunciationRefusal names the row otherwise); and because a vote
 * sees every document of the pack, once a given renunciation is in its window and dated on or before
 * `today` only came_true (row 4) or not_came_true citing it (row 5) is possible (renunciationProblems).
 * That check is stricter than the ledger, which sees only the cited evidence.
 * rules_applied: a list of distinct ids of the current standard (src/standard.js); VG-1 on a vague or
 * hedged claim, RN-1 when a renunciation decided the verdict.
 * @param {{ withinUnit?: boolean, standard?: { version: string, rules: Map<string, object> } }} [options]
 */
export function voteProblems(vote, claim, docs, texts, today, { withinUnit = false, standard = loadStandard() } = {}) {
  const problems = [];
  const byId = new Map(docs.map((d) => [d.meta.source_id, d]));
  if (!VERDICTS.includes(vote?.verdict)) return ['verdict is not one of the six'];
  const { verdict } = vote;
  const evidence = Array.isArray(vote.evidence) ? vote.evidence : [];
  if (!filled(vote.reasoning)) problems.push('reasoning is empty');
  const vague = ['vague', 'hedged'].includes(claim.verifiability);
  if (vague && verdict !== 'unverifiable') problems.push('vague or hedged claim, verdict must be unverifiable (VG-1)');
  if (verdict !== 'pending' && !(filled(vote.summary_fr) && filled(vote.summary_en))) problems.push('summary missing in French or English');
  if (verdict === 'to_evaluate' && !(filled(vote.open_question_fr) && filled(vote.open_question_en))) problems.push('to_evaluate without an open question in both languages (DL-4)');
  // Principle 1 (record format 15): "unverifiable" says in its open question why it cannot be checked (VG-1) or which
  // condition did not arise (VG-2), as db/schema.sql requires to save and publish it.
  if (verdict === 'unverifiable' && !(filled(vote.open_question_fr) && filled(vote.open_question_en))) problems.push('unverifiable without an open question in both languages saying why it cannot be checked or which condition did not arise (principle 1)');
  problems.push(...rulesAppliedProblems(vote.rules_applied, standard));
  if (vague && Array.isArray(vote.rules_applied) && !vote.rules_applied.includes('VG-1')) problems.push('rules_applied must name VG-1 on a vague or hedged claim');
  // The deadline and renunciation rules are shared with confirm() (src/rules.js). A pack's claim carries
  // the day it was said as its origin's publication date.
  const said = {
    type: claim.type, verifiability: claim.verifiability, deadline: claim.deadline ?? null,
    said_on: claim.said_on ?? claim.origin?.published_on ?? null,
  };
  const cited = evidence.map((e) => byId.get(e?.source_id)?.meta).filter(Boolean);
  const admitted = cited.filter((m) => renunciationAdmitted(m, said, verdict));
  const late = deadlineProblem(claim, verdict, today, admitted.some((m) => m.published_on <= today), { rulesApplied: vote.rules_applied, cited });
  if (late) problems.push(late);
  problems.push(...renunciationProblems(said, docs.map((d) => d.meta), cited, verdict, vote.rules_applied, today));
  const future = futureEvidence(cited, today);
  if (future) problems.push(future);
  for (const e of evidence) {
    const doc = byId.get(e?.source_id);
    if (!doc) { problems.push(`evidence cites source_id ${e?.source_id}, which was not given`); continue; }
    if (['platform', 'statement'].includes(doc.meta.kind)) problems.push(`source ${doc.meta.source_id} is a ${doc.meta.kind}, never evidence (EV-2)`);
    const refused = renunciationRefusal(doc.meta, said, verdict);
    if (refused) problems.push(refused);
    if (!filled(e.excerpt)) { problems.push(`empty excerpt for source ${doc.meta.source_id}`); continue; }
    const units = texts.get(doc.meta.source_id);
    const match = (text) => (withinUnit ? units.map((u) => checkVerbatim(text, [u])).find((f) => f.verbatim) ?? { verbatim: false, verbatim_unit: null }
      : checkVerbatim(text, units));
    let found = units ? match(e.excerpt) : null;
    // Only when not found as written: a judge that escaped its line breaks twice (see decodeEscapedBreaks).
    if (found && !found.verbatim && decodeEscapedBreaks(e.excerpt) !== e.excerpt) {
      const again = match(decodeEscapedBreaks(e.excerpt));
      if (again.verbatim) { found = again; e.verbatim_after_decoding = true; }
    }
    e.verbatim = found ? found.verbatim : null;
    if (e.verbatim === false) problems.push(`excerpt not found verbatim in source ${doc.meta.source_id}`);
    // Law text: the locator must name the article the excerpt starts in.
    const label = found?.verbatim ? units.find((u) => u.unit === found.verbatim_unit)?.label : undefined;
    if (label && articleKey(e.locator) !== articleKey(label)) {
      problems.push(`locator ${JSON.stringify(e.locator ?? null)} does not match where the excerpt is in source ${doc.meta.source_id} (${label})`);
    }
  }
  // EV-1, or RN-1 row 5 for not_came_true.
  const needsEvidence = ['came_true', 'partly_came_true', 'not_came_true'].includes(verdict) || (verdict === 'unverifiable' && claim.verifiability === 'measurable');
  if (needsEvidence && admitted.length === 0) {
    const kinds = evidence.map((e) => byId.get(e?.source_id)).filter(Boolean);
    const official = kinds.some((d) => OFFICIAL_KINDS.includes(d.meta.kind));
    if (!official && !twoIndependent(kinds.map((d) => d.meta))) problems.push('outcome verdict without one official document or two independent publishers (different publishers and different files) (EV-1)');
  }
  return problems;
}

/** The judge's answer fields of a vote, as the judge prompt asks for them. */
export function answerOf(json) {
  const j = json ?? {};
  return {
    verdict: j.verdict ?? null,
    evidence: Array.isArray(j.evidence) ? j.evidence.map((e) => ({ source_id: e?.source_id ?? null, excerpt: e?.excerpt ?? null, locator: e?.locator ?? null, pdf_page: e?.pdf_page ?? null })) : [],
    rules_applied: Array.isArray(j.rules_applied) ? [...j.rules_applied] : null,
    reasoning: j.reasoning ?? null,
    open_question_fr: j.open_question_fr ?? null,
    open_question_en: j.open_question_en ?? null,
    summary_fr: j.summary_fr ?? null,
    summary_en: j.summary_en ?? null,
  };
}

/**
 * Checks a vote file against the pack it answers. A vote may quote only from the pack's excerpts
 * (which are themselves verbatim in the archived originals), so a judge cannot cite from memory.
 * Each quote must lie inside one excerpt: joining the end of one excerpt to the start of the next
 * is not a passage of the document (Fable review 1, finding 9).
 *
 * The deadline is checked against `today`: the date printed in the judge input the judge read
 * (its "made" date, see src/jury.js judgeInputHeader), never a date the judge typed. Without it
 * (callers that have no judge input) the vote's created_at is used, as before judge-0.5.
 * systemSha256, when given, must equal the vote's system_sha256: the hash of the exact system
 * text (principles + judge prompt) the judge received.
 * Summaries in both languages are required for every verdict, pending included (the prompt asks
 * for them; this is stricter than publication, which needs none for pending).
 * @param checked the result of checkPack for that pack
 */
export function checkVote(vote, pack, checked, { packSha256, promptVersion, systemSha256, today } = {}) {
  const problems = [];
  if (vote?.kind !== VOTE_KIND) problems.push(`kind is not ${VOTE_KIND}`);
  if (vote?.format !== 1) problems.push('format is not 1');
  if (vote?.pack_sha256 !== packSha256) problems.push('pack_sha256 does not match the pack (the vote is about another version of it)');
  if (vote?.claim !== pack.claim?.key) problems.push(`claim ${JSON.stringify(vote?.claim ?? null)} is not the pack's claim ${pack.claim?.key}`);
  for (const f of ['provider', 'model']) if (!filled(vote?.[f])) problems.push(`${f} is empty`);
  if (!VOTE_CHANNELS.includes(vote?.channel)) problems.push(`channel must be one of ${VOTE_CHANNELS.join(', ')}`);
  if (vote?.promptVersion !== promptVersion) problems.push(`promptVersion ${JSON.stringify(vote?.promptVersion ?? null)} is not the current judge prompt ${promptVersion}`);
  if (systemSha256 !== undefined && vote?.system_sha256 !== systemSha256) {
    problems.push('system_sha256 does not match the current system text (principles + judge prompt) the judge input was made with');
  }
  let date = today;
  if (date === undefined) {
    const created = typeof vote?.created_at === 'string' ? new Date(vote.created_at) : null;
    if (!created || Number.isNaN(created.getTime())) return [...problems, 'created_at is not a date and time'];
    date = localDateOf(vote.created_at);
  } else if (typeof date !== 'string' || !DATE_RE.test(date)) {
    return [...problems, 'the date of the judge input is not known'];
  } else if (vote?.judge_input_made !== date) {
    // Fable review 9 F3: a vote is checked against the date its own judge was shown, never a later judge input's.
    problems.push(`judge_input_made ${JSON.stringify(vote?.judge_input_made ?? null)} is not the date of the current judge input (${date}): this judge was shown another date; vote again`);
  }
  if (checked.problems.length > 0) problems.push('the pack itself does not pass its checks');
  // voteProblems asks for summaries for every verdict but pending; a judge owes them for pending too.
  if (vote?.verdict === 'pending' && !(filled(vote.summary_fr) && filled(vote.summary_en))) {
    problems.push('summary missing in French or English (required for every verdict, pending included)');
  }
  problems.push(...voteProblems(vote, pack.claim, checked.docs, checked.texts, date, { withinUnit: true }));
  return problems;
}

// ---------------------------------------------------------------- translations of cited excerpts
//
// Decision D16 (docs/log/2026-12-06-translation-step-proposal.md, option A). The ledger's bilingual rule needs a
// French and an English version of every published excerpt, except into its own language; the pack prompt forbids
// the cutter to translate (rule 6a), and changing the pack would void its votes. So after a jury round the program
// lists the cited excerpts that still need a translation (<stem>.translate-input.json), a separate run of the
// translator role (team/run/translate.md) returns them, and the program checks them into <stem>.translations.json
// beside the pack. Each item is bound to the pack (pack_sha256) and to its excerpt's exact text (text_sha256), so a
// translation of another wording is never used. No model is called here.

export const TRANSLATIONS_KIND = 'kanverify-translations';
export const TRANSLATE_INPUT_KIND = 'kanverify-translate-input';
const TRANSLATION_LANGS = ['fr', 'en'];
// made_by_fr and made_by_en: who made each language, written by writeTranslations (a later run may add a language).
const TRANSLATION_ITEM_FIELDS = new Set(['n', 'source_id', 'text_sha256', 'excerpt_fr', 'excerpt_en', 'made_by_fr', 'made_by_en']);
const TRANSLATION_FILE_FIELDS = new Set(['kind', 'pack_sha256', 'items', 'made_by']);

/** The SHA-256 of an excerpt's exact text, as UTF-8. */
export function textSha256(text) {
  return sha256Of(Buffer.from(String(text), 'utf8'));
}

/**
 * A judge's excerpt with each backslash followed by n or t (two characters) turned into a line break or a tab.
 * Le Chat sometimes escapes the line breaks in its JSON strings twice (2026-12-10, c156 and c169), so the parsed
 * excerpt holds a backslash and an n. normalizeForMatch drops all whitespace, so for matching this amounts to
 * removing those two characters. Used only to match an excerpt not found as written; the vote keeps the excerpt
 * as the judge wrote it. Nothing else is decoded.
 */
export function decodeEscapedBreaks(text) {
  return String(text ?? '').replace(/\\[nt]/g, (m) => (m === '\\n' ? '\n' : '\t'));
}

/** Whether pack excerpt `x` is the one a vote's evidence item `e` quotes from (the desk's match, src/desk.js evidenceOfVote). */
export function excerptCited(x, e) {
  if (x?.source_id !== e?.source_id) return false;
  const hay = normalizeForMatch(x?.text ?? '');
  const cited = (text) => { const needle = normalizeForMatch(text); return needle.length > 0 && hay.includes(needle); };
  return cited(e?.excerpt ?? '') || cited(decodeEscapedBreaks(e?.excerpt));
}

const madeByOk = (m) => filled(m?.model) && CHANNELS.includes(m?.channel);

/**
 * Checks a translations file against the pack it translates. Returns { problems, items }: items maps excerpt
 * number n to its checked item; it is empty when the file as a whole is refused (kind, pack_sha256, made_by).
 * An item is refused when it names no excerpt of the pack, another source, another text (text_sha256), carries
 * an empty translation or one into the source's own language, or an unknown field; the file, for an unknown field too.
 * @param {(sourceId: number) => string|null} sourceLang the source's language as the database has it
 */
export function checkTranslations(record, pack, packSha256, sourceLang) {
  const problems = [];
  const items = new Map();
  if (record?.kind !== TRANSLATIONS_KIND) problems.push(`kind is not ${TRANSLATIONS_KIND}`);
  if (record?.pack_sha256 !== packSha256) problems.push('pack_sha256 is not the pack\'s: these translations are of another version of it');
  if (!madeByOk(record?.made_by)) problems.push(`made_by must name the model and the channel (${CHANNELS.join(' or ')})`);
  if (!Array.isArray(record?.items)) problems.push('items must be a list');
  for (const f of Object.keys(record ?? {})) if (!TRANSLATION_FILE_FIELDS.has(f)) problems.push(`unknown field ${f}`);
  const fileOk = problems.length === 0;
  const excerpts = Array.isArray(pack?.excerpts) ? pack.excerpts : [];
  const list = Array.isArray(record?.items) ? record.items : [];
  // Two translations of one excerpt: neither is taken, since file order must not pick one.
  const twice = new Set(list.map((i) => i?.n).filter((n, k, all) => all.indexOf(n) !== k));
  list.forEach((item, k) => {
    const own = [];
    const n = item?.n;
    const x = Number.isInteger(n) && n >= 1 ? excerpts[n - 1] : undefined;
    for (const f of Object.keys(item ?? {})) if (!TRANSLATION_ITEM_FIELDS.has(f)) own.push(`unknown field ${f}`);
    if (!x) own.push(`n ${JSON.stringify(n ?? null)} is not an excerpt of the pack`);
    else {
      if (twice.has(n)) own.push(`excerpt ${n} is translated twice`);
      if (item.source_id !== x.source_id) own.push(`source_id ${JSON.stringify(item.source_id ?? null)} is not the source of excerpt ${n} (${x.source_id})`);
      if (item.text_sha256 !== textSha256(x.text)) own.push(`text_sha256 does not match the text of excerpt ${n}: the translation is of another wording`);
      const lang = sourceLang(x.source_id);
      const given = TRANSLATION_LANGS.filter((l) => item[`excerpt_${l}`] !== undefined && item[`excerpt_${l}`] !== null);
      if (given.length === 0) own.push('no translation: give excerpt_fr or excerpt_en');
      for (const l of given) {
        if (l === lang) own.push(`excerpt_${l}: excerpt ${n} is in ${lang} already; nothing is translated into the source's own language`);
        else if (!filled(item[`excerpt_${l}`])) own.push(`excerpt_${l} is empty`);
      }
      for (const l of TRANSLATION_LANGS) {
        const m = item[`made_by_${l}`];
        if (m === undefined || m === null) continue;
        if (!given.includes(l)) own.push(`made_by_${l} without excerpt_${l}`);
        else if (!madeByOk(m)) own.push(`made_by_${l} must name the model and the channel`);
      }
    }
    problems.push(...own.map((p) => `item ${k + 1}: ${p}`));
    if (fileOk && own.length === 0) {
      items.set(n, Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined && v !== null)));
    }
  });
  return { problems, items };
}

/** <dir>/<name>.pack.json -> <dir>/<name>.translations.json, the file the desk reads. */
export function translationsFileName(packPath) {
  return `${packPath.slice(0, -'.pack.json'.length)}.translations.json`;
}

/**
 * The checked translations of a pack: { problems, items } as checkTranslations, and sha256, the file's hash (null
 * without a file), so a change to the file is seen even where nothing of it is usable. No file is no translation.
 */
export function readTranslations(path, pack, packSha256, sourceLang) {
  if (!existsSync(path)) return { problems: [], items: new Map(), sha256: null };
  const bytes = readFileSync(path);
  let record;
  try {
    record = JSON.parse(bytes.toString('utf8'));
  } catch {
    return { problems: ['not valid JSON'], items: new Map(), sha256: sha256Of(bytes) };
  }
  return { ...checkTranslations(record, pack, packSha256, sourceLang), sha256: sha256Of(bytes) };
}

/**
 * Checks a returned translations file and writes it to `path`, or throws and writes nothing. It is merged with the
 * valid translations already at `path` language by language, so a later run that translates only what is still
 * missing adds to them; each language keeps the model that made it (made_by_fr, made_by_en).
 */
export function writeTranslations(path, record, pack, packSha256, sourceLang) {
  const { problems, items } = checkTranslations(record, pack, packSha256, sourceLang);
  if (problems.length > 0) throw new Error(`translations refused: ${problems.join('; ')}`);
  const madeBy = { model: record.made_by.model, channel: record.made_by.channel };
  const merged = new Map(readTranslations(path, pack, packSha256, sourceLang).items);
  for (const [n, item] of items) {
    const next = { ...(merged.get(n) ?? {}), n, source_id: item.source_id, text_sha256: item.text_sha256 };
    for (const l of TRANSLATION_LANGS) {
      if (!filled(item[`excerpt_${l}`])) continue;
      next[`excerpt_${l}`] = item[`excerpt_${l}`];
      next[`made_by_${l}`] = item[`made_by_${l}`] ?? madeBy;
    }
    merged.set(n, next);
  }
  const out = { kind: TRANSLATIONS_KIND, pack_sha256: packSha256, items: [...merged.values()].sort((a, b) => a.n - b.n), made_by: madeBy };
  writeJsonAtomic(path, out);
  return out;
}

/**
 * What the translator gets for a pack: the excerpts cited by the votes of its newest closed round that still lack
 * a translation into French or English (never into their own language). `closed` is that round (src/jury.js
 * readRounds); `done` the checked items already translated (readTranslations). Every vote the round recorded is
 * read, counted or not: an excerpt cited only by a vote the desk does not count is translated for nothing, never missed.
 */
export function translateInput(pack, packSha256, closed, sourceLang, done = new Map()) {
  if (!closed) throw new Error('no jury round has been closed for this pack: translations are made after the round (node src/jury.js tally)');
  if (closed.pack_sha256 !== packSha256) throw new Error(`the pack changed after round ${closed.round} was closed: its votes are about another version of it`);
  const excerpts = Array.isArray(pack.excerpts) ? pack.excerpts : [];
  const cited = new Set();
  for (const v of closed.votes ?? []) {
    let vote;
    try {
      vote = JSON.parse(v.text);
    } catch {
      continue;
    }
    if (vote?.pack_sha256 !== packSha256) continue;
    for (const e of Array.isArray(vote.evidence) ? vote.evidence : []) {
      const i = excerpts.findIndex((x) => excerptCited(x, e));
      if (i >= 0) cited.add(i + 1);
    }
  }
  const items = [];
  for (const n of sortedNums(cited)) {
    const x = excerpts[n - 1];
    const lang = sourceLang(x.source_id);
    const targets = TRANSLATION_LANGS.filter((l) => l !== lang && !filled(done.get(n)?.[`excerpt_${l}`]));
    if (targets.length > 0) items.push({ n, source_id: x.source_id, lang, text: x.text, text_sha256: textSha256(x.text), targets });
  }
  return {
    kind: TRANSLATE_INPUT_KIND, claim: pack.claim?.key ?? null, pack_sha256: packSha256, round: closed.round,
    rules: 'team/run/translate.md, evidence excerpts: faithful, nothing added or dropped, no smoothing; translate each text into its targets only, never into its own language',
    answer: {
      kind: TRANSLATIONS_KIND, pack_sha256: packSha256,
      items: [{ n: 'as given', source_id: 'as given', text_sha256: 'as given', 'excerpt_<target>': 'the translation, one field per target' }],
      made_by: { model: 'your model id', channel: 'subscription' },
    },
    items,
  };
}

// ---------------------------------------------------------------- CLI

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/**
 * The units of a source as the program numbers them (Fable review 6 A4): what a cutter reads, and the
 * numbers excerpts, locators, read and coverage use. One line per unit: its number, the locator to
 * write, its text; then the units not transcribed.
 */
export function unitsListing(source, st) {
  if (st.error) return [st.error];
  const where = (u) => (st.kind === 'pdf_page' ? `pdf_page ${u.unit}, locator "p. N" as printed on the page`
    : st.kind === 'law' ? `locator "${u.label ?? '?'}"` : `locator "§${u.unit}"`);
  return [
    `source ${source.id} · ${source.kind} · ${source.title} · ${st.units.length + st.missing.length} units · text: ${st.basis}`,
    ...st.units.map((u) => `[unit ${u.unit}] ${where(u)}\n${u.text}\n`),
    `not transcribed: ${st.missing.length > 0 ? st.missing.join(', ') : 'none'}`,
  ];
}

/** data/candidates/packs-YYYYMMDD/c<id>.pack.json, the folder the desk reads. */
function defaultPackPath(claimId, now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return join(DEFAULT_TEXT_DIR, `packs-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`, `c${claimId}.pack.json`);
}

const USAGE = [
  'Usage: node src/pack.js start <claim_id> <source_id...> [--out <pack file>]   (writes the start of a pack)',
  '       node src/pack.js units <source_id>                                     (prints the units of a source)',
  '       node src/pack.js transcribe <source_id>                                (PDF: writes source-<id>-text.json from the text layer with pdftotext)',
  '       node src/pack.js transcribe-fill <source_id> <answer file>             (fills flagged pages from a model\'s answer)',
  '       node src/pack.js transcribe-table <source_id> <page,...>              (fills pages flagged as tables with pdftotext -table)',
  '       KANVERIFY_PDFTOTEXT=<path> names pdftotext when it is not on PATH',
  '       node src/pack.js pack <evidence pack file>                             (checks a pack)',
  '       node src/pack.js candidates <candidates file>                          (rewrites the program-owned fields)',
  '       node src/pack.js translate-input <pack file>                           (writes <name>.translate-input.json: cited excerpts to translate)',
  '       node src/pack.js translations <pack file> <returned file>              (checks a translator\'s file, writes <name>.translations.json)',
  '       --db <file> opens another database (tests); default data/kanverify.db',
].join('\n');

async function main(argv) {
  const { positionals, values } = parseArgs({ args: argv, allowPositionals: true, options: { out: { type: 'string' }, db: { type: 'string' } } });
  const [what, ...rest] = positionals;
  const ints = rest.map((x) => (/^\d+$/.test(x) ? Number(x) : NaN));
  const isPack = (p) => typeof p === 'string' && p.endsWith('.pack.json') && existsSync(p);
  const usable = (what === 'start' && rest.length >= 2 && ints.every(Number.isInteger))
    || (['units', 'transcribe'].includes(what) && rest.length === 1 && Number.isInteger(ints[0]))
    || (what === 'transcribe-fill' && rest.length === 2 && Number.isInteger(ints[0]) && existsSync(rest[1]))
    || (what === 'transcribe-table' && rest.length === 2 && Number.isInteger(ints[0]) && /^\d+(,\d+)*$/.test(rest[1]))
    || (['candidates', 'pack'].includes(what) && rest.length === 1 && existsSync(rest[0]))
    || (what === 'translate-input' && rest.length === 1 && isPack(rest[0]))
    || (what === 'translations' && rest.length === 2 && isPack(rest[0]) && existsSync(rest[1]));
  if (!usable) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }
  const db = values.db ? openDatabase(resolve(values.db)) : openDatabase();
  try {
    if (what === 'translate-input' || what === 'translations') {
      const packPath = resolve(rest[0]);
      const bytes = readFileSync(packPath);
      const pack = JSON.parse(bytes.toString('utf8'));
      const packSha256 = sha256Of(bytes);
      const sourceLang = (id) => sourceRow(db, id)?.lang ?? null;
      const target = translationsFileName(packPath);
      if (what === 'translations') {
        let record;
        try {
          record = readJson(rest[1]);
        } catch {
          console.log(`translations REFUSED: ${rest[1]} is not valid JSON`);
          process.exitCode = 1;
          return;
        }
        try {
          const out = writeTranslations(target, record, pack, packSha256, sourceLang);
          console.log(`translations OK: ${out.items.length} excerpt(s) translated in ${target}`);
          process.exitCode = 0;
        } catch (error) {
          console.log(error.message);
          process.exitCode = 1;
        }
        return;
      }
      // Imported here, not at the top: src/jury.js imports this module.
      const { readRounds } = await import('./jury.js');
      const closed = readRounds(packPath).reduce((a, r) => (!a || r.round > a.round ? r : a), null);
      const input = translateInput(pack, packSha256, closed, sourceLang, readTranslations(target, pack, packSha256, sourceLang).items);
      const out = `${packPath.slice(0, -'.pack.json'.length)}.translate-input.json`;
      writeJsonAtomic(out, input);
      console.log(`${input.items.length === 0 ? 'nothing to translate' : `${input.items.length} excerpt(s) to translate`} (round ${input.round}): ${out}`);
      process.exitCode = 0;
      return;
    }
    if (what === 'start') {
      const [claimId, ...sourceIds] = ints;
      const pack = startPack(db, claimId, sourceIds);
      const out = resolve(values.out ?? defaultPackPath(claimId));
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, `${JSON.stringify(pack, null, 2)}\n`, { flag: 'wx' }); // never over an existing pack
      console.log(`pack started: ${out}\nsession ${pack.header.session} · ${pack.header.prompt_version} · given sources ${pack.header.given_sources.join(', ')}`);
      return;
    }
    if (what === 'transcribe' || what === 'transcribe-fill' || what === 'transcribe-table') {
      const row = sourceRow(db, ints[0]);
      if (!row) { console.error(`source ${ints[0]} is not in the database`); process.exitCode = 1; return; }
      // Imported here, not at the top: src/transcribe.js imports this module.
      const { fillTranscription, tableTranscription, transcribeSource } = await import('./transcribe.js');
      if (what === 'transcribe-table') {
        const { path, record, filled: done } = await tableTranscription(row, rest[1].split(',').map(Number));
        const by = record.units.find((u) => u.unit === done[0]).transcribed_by.model;
        console.log(`transcribe-table OK: page(s) ${done.join(', ')} by ${by} in ${path}; not transcribed: ${record.missing_units.join(', ') || 'none'}`);
      } else if (what === 'transcribe') {
        const { path, record } = await transcribeSource(row);
        console.log(`transcription written: ${path}\n${record.units.length} page(s) from the text layer (${record.model}); `
          + `${record.flagged.length} flagged, not transcribed until a model fills them${record.flagged.length > 0 ? ':' : ''}`);
        for (const f of record.flagged) console.log(`  page ${f.unit}: ${f.reason}`);
      } else {
        let answer;
        try {
          answer = readJson(rest[1]);
        } catch {
          throw new Error(`transcribe-fill REFUSED: ${rest[1]} is not valid JSON`);
        }
        const { path, record, filled: done } = fillTranscription(row, answer);
        console.log(`transcribe-fill OK: page(s) ${done.join(', ')} by ${answer.model} in ${path}; not transcribed: ${record.missing_units.join(', ') || 'none'}`);
      }
      process.exitCode = 0;
      return;
    }
    if (what === 'units') {
      const row = sourceRow(db, ints[0]);
      if (!row) { console.error(`source ${ints[0]} is not in the database`); process.exitCode = 1; return; }
      const st = sourceUnits(row);
      for (const line of unitsListing(row, st)) console.log(line);
      process.exitCode = st.error ? 1 : 0;
      return;
    }
    const file = rest[0];
    if (what === 'candidates') {
      const { problems, record } = checkCandidatesFile(db, readJson(file));
      if (problems.length === 0) writeJsonAtomic(file, record);
      for (const p of problems) console.log(`file: ${p}`);
      if (record.counts) console.log(`${record.counts.candidates} candidates, ${record.counts.verbatim_ok} verbatim, ${record.counts.with_problems} with problems, ${record.counts.duplicates} duplicates`);
      process.exitCode = problems.length === 0 ? 0 : 1;
      return;
    }
    const checked = checkPack(db, readJson(file));
    for (const p of checked.problems) console.log(p);
    for (const f of checked.flags) console.log(`flag (shown at the desk): excerpt ${f.excerpt} ${f.flag}`);
    for (const r of judgeTextRefusals(readJson(file))) console.log(`judge would refuse: ${r}`);
    for (const c of checked.coverage) {
      console.log(`coverage, source ${c.source_id}${c.cited ? '' : ' (not used)'}: ${c.excerpted.length} of ${c.units} units excerpted, ${c.read_not_excerpted} declared read and not excerpted, ${c.not_read.length} not read, ${c.not_transcribed.length} not transcribed`);
    }
    console.log(`${checked.problems.length === 0 ? 'pack OK' : 'pack REFUSED'}; judges' view about ${checked.tokens} tokens (cap ${MAX_PACK_TOKENS})`);
    process.exitCode = checked.problems.length === 0 ? 0 : 1;
  } finally {
    db.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
