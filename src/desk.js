// The local review desk (design/review-desk.md, including "总协调的决定"). Two queues:
//   A  flagged candidates: accept into the workspace claims table, or reject, skip, undo;
//   B  verdicts: read an evidence pack and its vote files, adopt a vote or edit the summary,
//      then confirm into the ledger (written at once, decision 0027); or send back, reject the claim.
//      The verdict queue shows one batch (pack folder) at a time; at its top, the items all jurors agree on
//      and that pass every check are listed to be confirmed in one click, each through the same confirm path.
// Plus `auto-import`: unflagged candidates that pass the verbatim check go straight into claims.
//
// Everything the database has no place for (reject, skip, send back, removed claims, auto
// imports) is appended to data/desk/actions.jsonl, one JSON object a line, never rewritten.
//
// Security (design §10): the server listens on 127.0.0.1 only; every request must carry
// Host 127.0.0.1:<port>; every write must also carry Origin http://127.0.0.1:<port> exactly
// and the startup token in the X-Desk-Token header, with a JSON body. No CORS headers are
// ever sent. The token is printed once in the terminal and never put in a page.
//
// No model is called here (principle 8). Nothing leaves this machine.

import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { DEFAULT_EVIDENCE_DIR, evidencePath } from './archive.js';
import { openDatabase } from './db.js';
import { candidateProblems, checkVerbatim } from './extract.js';
import { confirm, hasUnconfirmedChanges, publicationBlockers, withdraw } from './ledger.js';
import { juryVoteProblems, readRounds, roundMembers, roundsFileName, sameCompanyProblems, staleVoteProblem, voteContext } from './jury.js';
import { publisherKey, sameSessionProblem, sessionsRecorded } from './rules.js';
import {
  DEFAULT_TEXT_DIR, PACK_PROMPT_PATH, VERDICTS, checkCandidatesFile, checkPack, checkVote, decodeEscapedBreaks, excerptCited, readTranslations, secondSourceProblems, sha256Of, sourceUnits, textSha256,
  translationsFileName, voteProblems, writeJsonAtomic,
} from './pack.js';
import { renderAdminPage, renderCandidatePage, renderVerdictPage } from './desk-view.js';
import { STANDARD_PATH, loadStandard, parseRuleList } from './standard.js';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
export const DEFAULT_LOG_PATH = resolve(ROOT, 'data/desk/actions.jsonl');
export const DEFAULT_CANDIDATES_DIR = resolve(ROOT, 'data/candidates');
const JUDGE_PROMPT_PATH = resolve(ROOT, 'team/run/judge-prompt.md');
const PRINCIPLES_PATH = resolve(ROOT, 'PRINCIPLES.md');
const ASSETS = {
  '/assets/kanverify.css': [resolve(ROOT, 'design/mockups/kanverify.css'), 'text/css; charset=utf-8'],
  '/assets/desk.css': [resolve(here, 'desk-assets/desk.css'), 'text/css; charset=utf-8'],
  '/assets/desk-client.js': [resolve(here, 'desk-assets/desk-client.js'), 'text/javascript; charset=utf-8'],
};
export const DEFAULT_PORT = 4818;
// Batch keys: 'pack:<folder relative to data/candidates>' for a pack folder, 'direct' for the vague and hedged items,
// which have no pack (decision 0012 A5). The prefix keeps the two kinds apart, the relative path keeps folders apart.
export const DIRECT_BATCH = 'direct';
// Decision 0027: the three jurors whose agreement lists an item as unanimous (Codex, Claude, Mistral), whatever the
// settings switch on today. Not read from the settings file, so a malformed one cannot break /verdicts.
export const UNANIMOUS_JURORS = Object.freeze(['openai', 'anthropic', 'mistral']);
// Review blocker 1 of 0027: C or the bulk button within this long after a verdict page was served is refused, so a
// held or doubled key cannot confirm the next item before it is seen.
export const MIN_PAGE_MS = 1_000;
const MAX_BODY_BYTES = 256 * 1024;
const MAX_SECONDS = 24 * 3600;

// ---------------------------------------------------------------- small helpers

function filled(v) {
  return typeof v === 'string' && v.trim().length > 0;
}
// Characters that show nothing: whitespace, the zero-width and joiner family, soft hyphen, BOM, and
// U+180E, U+2800, U+115F, U+3164 (decision 9, item 6), which neither JavaScript's trim nor the schema knows; and U+1160,
// U+FFA0, U+FE0F, which the open-question rules of format 15 also count as blank (Fable review of PR 1, P2-4).
const BLANK_RE = /[\s\u00AD\u115F\u1160\u180E\u200B-\u200F\u2060\u2800\u3164\uFE0F\uFEFF\uFFA0]/gu;
/** True when the text has something a reader can see. */
export function deskFilled(v) {
  return typeof v === 'string' && v.replace(BLANK_RE, '').length > 0;
}
/** A juror's "unverifiable" that gives no open question: valid as a vote, but not as it is a verdict (format 15). */
const missingQuestion = (vote) => vote?.verdict === 'unverifiable' && !deskFilled(vote.open_question_fr) && !deskFilled(vote.open_question_en);
const MISSING_QUESTION = 'the jurors’ “Unverifiable” gives no open question, which publication needs (principle 1): press E and write why it cannot be checked, or which condition did not arise, in French and English; then confirm';
/** Local time with its UTC offset, e.g. 2026-11-22T10:31:07+01:00. */
export function localIso(d = new Date()) {
  const pad = (n) => String(Math.trunc(Math.abs(n))).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${off >= 0 ? '+' : '-'}${pad(off / 60)}:${pad(off % 60)}`;
}
function localDate(d) {
  return localIso(d).slice(0, 10);
}
function cleanSeconds(s) {
  if (s === null || s === undefined) return null;
  if (typeof s !== 'number' || !Number.isFinite(s) || s < 0) throw new DeskError('seconds must be a non-negative number');
  return Math.min(Math.round(s), MAX_SECONDS);
}
// Figures in an excerpt (decision 0012 A3): digits of any script, a per cent or per mille sign, or a
// number written in words in French or English. "One", "un" and "une" are left out: they are mostly
// articles. Fable re-check F: numbers in words were not caught before.
const NUMBER_WORDS = [
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen',
  'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety',
  'hundreds?', 'thousands?', 'millions?', 'billions?', 'trillions?', 'dozens?', 'half', 'percent', 'per cent',
  'deux', 'trois', 'quatre', 'cinq', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize',
  'vingts?', 'trente', 'quarante', 'cinquante', 'soixante', 'cents?', 'mille', 'milliers?', 'milliards?', 'douzaines?',
  'moitié', 'pour cent', 'pourcentage',
];
const FIGURE_RE = new RegExp(String.raw`[\p{Nd}%‰]|(?<!\p{L})(?:${NUMBER_WORDS.join('|')})(?!\p{L})`, 'iu');
/** True when the text holds a figure: digits, %, or a number in words (French or English). */
export function hasFigures(text) {
  return typeof text === 'string' && FIGURE_RE.test(text);
}
/** A refusal the founder should read; the message is shown as is, and nothing was written. */
export class DeskError extends Error {}

/** Runs fn in a transaction; nothing is kept if it throws. Nested calls use savepoints. */
function inTransaction(db, fn) {
  const name = `desk_${randomBytes(4).toString('hex')}`;
  db.exec(`SAVEPOINT ${name}`);
  try {
    const result = fn();
    db.exec(`RELEASE ${name}`);
    return result;
  } catch (error) {
    db.exec(`ROLLBACK TO ${name}`);
    db.exec(`RELEASE ${name}`);
    throw error;
  }
}
/** Runs fn and always undoes what it wrote: a look at what a change would do. */
function preview(db, fn) {
  const name = `preview_${randomBytes(4).toString('hex')}`;
  db.exec(`SAVEPOINT ${name}`);
  try {
    return fn();
  } finally {
    db.exec(`ROLLBACK TO ${name}`);
    db.exec(`RELEASE ${name}`);
  }
}

// ---------------------------------------------------------------- the action log

const ENTRY_DEFAULTS = {
  reason: null, note: null, claim_id: null, publication_id: null, fixes: null, edited: null, seconds: null, undoes: null, removed: null,
};

/** Every entry of the log, in order. A line that is not JSON (an interrupted write) is skipped. */
export function readActions(path) {
  if (!existsSync(path)) return [];
  const out = [];
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      // Only the last line can be cut short; it held nothing that was committed.
    }
  }
  return out;
}

export function appendAction(path, fields, now = new Date()) {
  return appendActions(path, [fields], now)[0];
}

/** Several entries in one write, so a step made of many lines (a subject withdrawal) is not left half logged. */
export function appendActions(path, list, now = new Date()) {
  mkdirSync(dirname(path), { recursive: true });
  const entries = list.map((fields) => ({ id: randomUUID(), at: localIso(now), by: 'founder', ...ENTRY_DEFAULTS, ...fields }));
  appendFileSync(path, entries.map((e) => `${JSON.stringify(e)}\n`).join(''));
  return entries;
}

// Lines that record what happened around an item, not a decision on it: they never count as its last action
// (Fable re-check F: an old PDF link must not bring a sent-back item back).
const NOT_DECISIONS = new Set(['opened_original', 'round_ingested', 'tick_publisher', 'hold_one_by_one']);

/** The log with undone entries taken out: last effective decision per queue and item. */
export function actionState(entries) {
  const undone = new Set(entries.filter((e) => e.action === 'undo' && e.undoes).map((e) => e.undoes));
  const effective = entries.filter((e) => e.action !== 'undo' && !undone.has(e.id));
  const last = new Map();
  for (const e of effective) if (!NOT_DECISIONS.has(e.action)) last.set(`${e.queue}|${e.item}`, e);
  return { undone, effective, last };
}

const ACCEPTED = new Set(['auto_accept', 'accept', 'accept_with_fixes']);
const CANDIDATE_DONE = new Set([...ACCEPTED, 'reject']);

// ---------------------------------------------------------------- candidates

const EDITABLE_FIELDS = [
  'quote_original', 'unit', 'locator', 'quote_fr', 'quote_en', 'type', 'domain', 'verifiability', 'deadline', 'deadline_basis',
  'criteria_fr', 'criteria_en', 'speaker_role_fr', 'speaker_role_en',
];

/** Should a reviewed candidate go to a person (queue A)? A consistency note alone does not. */
export function reviewFlagged(entry) {
  if (!entry) return true;
  return ['duplicate', 'possible_duplicate'].includes(entry.status)
    || (entry.flags ?? []).some((f) => f?.kind !== 'consistency_note')
    || (entry.proposed_fixes ?? []).length > 0
    || entry.needs_founder === true;
}

/** The human label of a candidate, as in the review file (s<source>-<index>). Shown, never used as a key. */
export function candidateItemId(sourceId, index) {
  return `s${sourceId}-${index}`;
}

/**
 * The key every desk decision is filed under: the candidates file's name and the SHA-256 of the
 * quote. Unlike the index it does not move when a file is regenerated or reordered. Two candidates
 * with the very same quote in one file share a key (and are the same claim).
 */
export function candidateKey(sourceFile, quote) {
  return `${sourceFile}#${sha256Of(Buffer.from(String(quote ?? ''), 'utf8'))}`;
}

function claimRowOf(subjectId, source, c) {
  return {
    subject_id: subjectId, speaker_role_fr: c.speaker_role_fr ?? null, speaker_role_en: c.speaker_role_en ?? null,
    type: c.type, domain: c.domain, quote_original: c.quote_original, lang: c.lang, quote_fr: c.quote_fr ?? null,
    quote_en: c.quote_en ?? null, said_on: source.published_on, source_id: source.id, source_locator: c.locator,
    verifiability: c.verifiability, deadline: c.deadline ?? null, deadline_basis: c.deadline_basis ?? null,
    criteria_fr: c.criteria_fr ?? null, criteria_en: c.criteria_en ?? null, second_source_id: c.second_source_id ?? null,
  };
}
const CLAIM_COLUMNS = Object.keys(claimRowOf(0, { id: 0, published_on: null }, {}));

function insertClaim(db, row) {
  const cols = CLAIM_COLUMNS;
  const result = db.prepare(`INSERT INTO claims (${cols.join(', ')}) VALUES (${cols.map((c) => `:${c}`).join(', ')})`).run(row);
  return Number(result.lastInsertRowid);
}

function claimInWorkspace(db, sourceId, c) {
  return db.prepare('SELECT id FROM claims WHERE source_id = ? AND quote_original = ? AND source_locator = ?')
    .get(sourceId, c.quote_original ?? '', c.locator ?? '')?.id ?? null;
}

/**
 * Problems that stop a candidate (as it stands, or after a fix or edit) from becoming a claims
 * row: verbatim check against the archived source, the page, the candidate rules, said_on.
 */
function acceptProblems(c, source, units) {
  const problems = [];
  if (!source.published_on) problems.push(`source ${source.id} has no publication date, so said_on cannot be filled in; fix the source first`);
  if (units.error) return [...problems, units.error];
  const found = checkVerbatim(c.quote_original, units.units);
  if (!found.verbatim) problems.push('the program cannot find this quote word for word in the archived original');
  else if (found.verbatim_unit !== c.unit) problems.push(`the quote is on ${unitName(units.kind)} ${found.verbatim_unit}, but the candidate says ${c.unit}`);
  problems.push(...candidateProblems(c, { unitCount: units.units.length + units.missing.length }));
  return problems;
}
function unitName(kind) {
  return kind === 'pdf_page' ? 'page' : kind === 'law' ? 'article unit' : 'paragraph';
}

/** Applies the review's proposed fixes. Throws when a fix no longer matches the candidate. */
function withFixes(c, fixes) {
  const out = { ...c };
  for (const f of fixes) {
    if (!EDITABLE_FIELDS.includes(f.field)) throw new DeskError(`a proposed fix changes ${f.field}, which the desk cannot change`);
    if ((out[f.field] ?? null) !== (f.from ?? null)) throw new DeskError(`the proposed fix for ${f.field} expects ${JSON.stringify(f.from)}, but the candidate has ${JSON.stringify(out[f.field] ?? null)}`);
    out[f.field] = f.to;
  }
  return out;
}

function withEdits(c, fields) {
  const out = { ...c };
  const edited = [];
  for (const f of EDITABLE_FIELDS) {
    if (!fields || !Object.hasOwn(fields, f)) continue;
    let v = fields[f];
    if (typeof v === 'string') v = v.trim() === '' ? null : v;
    if (f === 'unit') v = v === null ? null : Number(v);
    if (v !== null && f !== 'unit' && typeof v !== 'string') throw new DeskError(`${f} must be text`);
    if ((out[f] ?? null) !== v) edited.push(f);
    out[f] = v;
  }
  return { candidate: out, edited };
}

// ---------------------------------------------------------------- verdict queue helpers

const PACK_CLAIM_FIELDS = [
  'quote_original', 'lang', 'quote_fr', 'quote_en', 'type', 'domain', 'verifiability', 'deadline', 'deadline_basis',
  'criteria_fr', 'criteria_en', 'speaker_role_fr', 'speaker_role_en',
];

/** Everything the workspace holds about one claim: what reject_claim saves and undo restores. */
export function workspaceOf(db, claimId) {
  const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(claimId) ?? null;
  const verdict = db.prepare('SELECT * FROM verdicts WHERE claim_id = ?').get(claimId) ?? null;
  const evidence = verdict ? db.prepare('SELECT * FROM verdict_evidence WHERE verdict_id = ? ORDER BY id').all(verdict.id).map((r) => ({ ...r })) : [];
  const jury = db.prepare('SELECT * FROM jury_votes WHERE claim_id = ? ORDER BY id').all(claimId).map((r) => ({ ...r }));
  return { claim: claim && { ...claim }, verdict: verdict && { ...verdict }, evidence, jury };
}

/** The verdict and its evidence without row ids, to compare two states. Votes are not part of it: they only grow. */
function verdictKey(state) {
  const strip = (r, ...keys) => (r ? Object.fromEntries(Object.entries(r).filter(([k]) => !keys.includes(k))) : null);
  return JSON.stringify({
    verdict: strip(state.verdict, 'id'),
    evidence: state.evidence.map((e) => strip(e, 'id', 'verdict_id')),
  });
}

/** Puts a claim's verdict and evidence back as they were in `state`. Never touches jury_votes (decision 9). */
function restoreVerdict(db, claimId, state) {
  db.prepare('DELETE FROM verdicts WHERE claim_id = ?').run(claimId);
  if (state.verdict) {
    const v = state.verdict;
    const verdictId = Number(db.prepare(
      `INSERT INTO verdicts (claim_id, verdict, summary_fr, summary_en, open_question_fr, open_question_en, based_on_round, decided_by, rules_version, rules_applied)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(claimId, v.verdict, v.summary_fr, v.summary_en, v.open_question_fr, v.open_question_en, v.based_on_round ?? null, v.decided_by, v.rules_version, v.rules_applied).lastInsertRowid);
    const add = db.prepare('INSERT INTO verdict_evidence (verdict_id, source_id, excerpt, excerpt_fr, excerpt_en, locator) VALUES (?, ?, ?, ?, ?, ?)');
    for (const e of state.evidence) add.run(verdictId, e.source_id, e.excerpt, e.excerpt_fr, e.excerpt_en, e.locator);
  }
}

/** Identifies a claim in the log together with its id, which a deleted, never-published claim can hand on. */
export function claimQuoteSha(claim) {
  return sha256Of(Buffer.from(`${claim.source_id}\n${claim.quote_original}`, 'utf8'));
}

/**
 * The pack excerpts a vote cites, as verdict_evidence rows: text and locator from the pack. Translations come from
 * the pack's translations file (D16; `translations` maps excerpt n to its checked item), and only while the item is
 * of this excerpt's exact text; never into the source's own language.
 */
export function evidenceOfVote(vote, pack, sourceLang, translations = new Map()) {
  const excerpts = pack.excerpts ?? [];
  const used = new Map();
  const loose = [];
  for (const e of vote.evidence ?? []) {
    const i = excerpts.findIndex((x) => excerptCited(x, e));
    if (i >= 0) used.set(i, true);
    else loose.push(e);
  }
  const rows = [...used.keys()].sort((a, b) => a - b).map((i) => {
    const x = excerpts[i];
    const lang = sourceLang(x.source_id);
    const t = translations.get(i + 1);
    const own = t && t.source_id === x.source_id && t.text_sha256 === textSha256(x.text) ? t : {};
    return {
      n: i + 1, source_id: x.source_id, excerpt: x.text, locator: x.locator,
      excerpt_fr: lang === 'fr' ? null : filled(x.text_fr) ? x.text_fr : own.excerpt_fr ?? null,
      excerpt_en: lang === 'en' ? null : filled(x.text_en) ? x.text_en : own.excerpt_en ?? null,
    };
  });
  for (const e of loose) {
    // Principle 2: a stored excerpt is the source's words. One with literal \n or \t that cites no pack excerpt would be
    // stored with the backslash (the ledger does not re-check excerpts), so it is refused rather than stored or rewritten.
    if (decodeEscapedBreaks(e.excerpt) !== e.excerpt) {
      throw new DeskError(`an excerpt of source ${e.source_id} holds escaped line breaks (\\n or \\t) and matches no excerpt of the pack, so it cannot be stored word for word`);
    }
    rows.push({ n: null, source_id: e.source_id, excerpt: e.excerpt, locator: e.locator, excerpt_fr: null, excerpt_en: null });
  }
  return rows;
}

const sameText = (a, b) => (a ?? null) === (b ?? null);
function voteMatchesVerdict(vote, verdict) {
  return verdict && vote.verdict === verdict.verdict && sameText(vote.summary_fr, verdict.summary_fr) && sameText(vote.summary_en, verdict.summary_en)
    && sameText(vote.open_question_fr, verdict.open_question_fr) && sameText(vote.open_question_en, verdict.open_question_en);
}

/**
 * Decision 0037 points 2 and 3: the pattern of a split round from its counted votes ({ vote }), or null when the votes
 * are not split. `why` says why its items are never batched (always one by one); null when they can be grouped.
 */
// Key order is not kept by every store, so fingerprints are compared with their keys sorted.
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
export const sameFingerprint = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
/**
 * Decision 0037 point 2: a publish-rest click is for this rest only when its ticked lines and unticked items are exactly
 * the rest's lines ([{ item, round, shown }]). Shared by the desk and the phone page.
 */
export function restMatches(fp, rest) {
  const lines = Array.isArray(fp?.lines) ? fp.lines : [];
  const unticked = Array.isArray(fp?.unticked) ? fp.unticked.map(String) : [];
  const ids = [...lines.map((l) => String(l?.item)), ...unticked];
  if (new Set(ids).size !== ids.length || ids.length !== rest.length) return false;
  return rest.every((r) => (unticked.includes(r.item) ? true : lines.some((l) => sameFingerprint(l, r))));
}

/**
 * Decision 0037 (Fable review of PR 1, P2-2): how many samples a group of n items needs before the rest may be published
 * by majority: 2, and one more per 10 items beyond the first 10 (ceil(n / 10) + 1), never more than the group has. The
 * same rule for every group (principle 3).
 */
export function samplesNeeded(n) {
  return Math.min(n, Math.max(2, Math.ceil(n / 10) + 1));
}

export function splitPattern(valid) {
  const tally = new Map();
  for (const v of valid) tally.set(v.vote.verdict, (tally.get(v.vote.verdict) ?? 0) + 1);
  if (valid.length < 2 || tally.size < 2) return null;
  const [majority, count] = [...tally].sort((a, b) => b[1] - a[1])[0];
  const strict = count * 2 > valid.length;
  const minority = strict ? valid.map((v) => v.vote.verdict).filter((x) => x !== majority).sort() : [];
  const why = valid.length === 2 ? 'only two valid votes, and they differ'
    : !strict ? 'no majority verdict'
      : tally.has('came_true') && tally.has('not_came_true') ? 'one side says “came true”, the other “did not come true”'
        : majority === 'to_evaluate' ? 'the majority says “to evaluate”'
          : null;
  return { majority: strict && valid.length > 2 ? majority : null, minority, pattern: why ? null : `${majority}>${minority.join('+')}`, why };
}

/** Bilingual gaps, said precisely (design §5.4): which text is missing which language. */
export function bilingualGaps(state, sourceLangOf) {
  const gaps = [];
  const blank = (v) => !filled(v);
  const c = state.claim;
  if (!c) return gaps;
  if (c.lang !== 'fr' && blank(c.quote_fr)) gaps.push('quote: French translation missing');
  if (c.lang !== 'en' && blank(c.quote_en)) gaps.push('quote: English translation missing');
  state.evidence.forEach((e, i) => {
    const lang = sourceLangOf(e.source_id);
    if (lang !== 'fr' && blank(e.excerpt_fr)) gaps.push(`evidence excerpt ${i + 1}: French translation missing`);
    if (lang !== 'en' && blank(e.excerpt_en)) gaps.push(`evidence excerpt ${i + 1}: English translation missing`);
  });
  const pair = (label, fr, en) => { if (blank(fr) !== blank(en)) gaps.push(`${label}: ${blank(fr) ? 'French' : 'English'} version missing`); };
  pair('speaker role', c.speaker_role_fr, c.speaker_role_en);
  pair('criteria', c.criteria_fr, c.criteria_en);
  if (state.verdict) {
    pair('summary', state.verdict.summary_fr, state.verdict.summary_en);
    pair('what is missing', state.verdict.open_question_fr, state.verdict.open_question_en);
  }
  return gaps;
}

/** Which top-level snapshot fields differ (for "has unconfirmed changes"). */
function snapshotDiff(a, b) {
  const out = [];
  const A = JSON.parse(a);
  const B = b ? JSON.parse(b) : {};
  for (const part of ['claim', 'subject', 'origin', 'verdict']) {
    for (const k of new Set([...Object.keys(A[part] ?? {}), ...Object.keys(B[part] ?? {})])) {
      if (JSON.stringify(A[part]?.[k]) !== JSON.stringify(B[part]?.[k])) out.push(`${part}.${k}`);
    }
  }
  for (const part of ['evidence', 'jury']) if (JSON.stringify(A[part]) !== JSON.stringify(B[part])) out.push(part);
  return out;
}

// ---------------------------------------------------------------- the desk

/**
 * The desk's state and actions, without HTTP. One founder, one process.
 * @param {object} o
 * @param {import('node:sqlite').DatabaseSync} o.db
 * @param {string} [o.reviewPath] review-*.json with the flags; its inputs are the candidate files
 * @param {string[]} [o.packDirs] directories holding <name>.pack.json and its vote files
 */
export function createDesk({
  db, logPath = DEFAULT_LOG_PATH, reviewPath = null, packDirs = [], evidenceDir = DEFAULT_EVIDENCE_DIR, textDir = DEFAULT_TEXT_DIR,
  now = () => new Date(),
  // Decision 0027: the companies that must all have voted the same (tests use their own); see UNANIMOUS_JURORS.
  unanimousJurors = UNANIMOUS_JURORS,
  // Batch names are pack folders relative to this folder.
  batchRoot = DEFAULT_CANDIDATES_DIR,
  // Who the log names for decisions made through this desk object: the founder at the desk, or
  // 'coordinator' when a batch the founder approved is applied by scripts/apply-triage.mjs.
  actor = 'founder',
}) {
  const opts = { evidenceDir, textDir };
  // Decision 0035: the second media report, when named, is checked like the file's own source.
  const candidateAcceptProblems = (c, source, units) => [...acceptProblems(c, source, units), ...secondSourceProblems(db, c, source, opts)];
  const undoStack = [];
  let toast = null;
  // The batch the founder last picked (?batch= or an item of it); null until then: see verdictPage for the default.
  let chosenBatch = null;
  // When a verdict page was last served (review blocker 1 of 0027); null until one was.
  let pageServedAt = null;
  const unitsCache = new Map();
  const fileCache = new Map();

  const log = (fields) => {
    if (fields.claim_id !== null && fields.claim_id !== undefined && !fields.quote_sha256) {
      const c = db.prepare('SELECT source_id, quote_original FROM claims WHERE id = ?').get(fields.claim_id);
      if (c) fields = { ...fields, quote_sha256: claimQuoteSha(c) };
    }
    return appendAction(logPath, { by: actor, ...fields }, now());
  };
  const sourceRow = (id) => db.prepare('SELECT * FROM sources WHERE id = ?').get(id) ?? null;
  const sourceLang = (id) => sourceRow(id)?.lang ?? null;
  function unitsOf(source) {
    const key = `${source.id}|${source.sha256}`;
    if (!unitsCache.has(key)) unitsCache.set(key, sourceUnits(source, opts));
    return unitsCache.get(key);
  }

  // ------------------------------------------------ queue A

  function review() {
    if (!reviewPath || !existsSync(reviewPath)) return null;
    return JSON.parse(readFileSync(reviewPath, 'utf8'));
  }

  function candidateFile(path) {
    const st = statSync(path);
    const subjects = db.prepare('SELECT count(*) AS n, max(id) AS m FROM subjects').get();
    const key = `${st.mtimeMs}|${st.size}|${subjects.n}|${subjects.m}`;
    const hit = fileCache.get(path);
    if (hit?.key === key) return hit.value;
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    const { problems, record } = checkCandidatesFile(db, raw, opts);
    const value = { path, name: basename(path), raw, record, problems, source: sourceRow(raw?.source?.id) };
    fileCache.set(path, { key, value });
    return value;
  }

  /** Every flagged candidate not yet decided, in queue order (skipped ones last). */
  function candidateQueue() {
    const r = review();
    if (!r) return { items: [], files: [], reviewMissing: true };
    const { last } = actionState(readActions(logPath));
    const byId = new Map((r.candidates ?? []).map((e) => [e.id, e]));
    const byKey = new Map((r.candidates ?? []).map((e) => [candidateKey(e.source_file, e.quote_original), e]));
    const files = [];
    const items = [];
    for (const name of r.inputs ?? []) {
      const path = join(dirname(reviewPath), name);
      if (!existsSync(path)) { files.push({ name, problems: [`candidate file ${name} is missing`] }); continue; }
      const f = candidateFile(path);
      files.push({ name, problems: f.problems, source: f.source, subjectId: f.raw.subject_id ?? null });
      if (!f.source) continue;
      for (const c of f.record.candidates ?? []) {
        const id = candidateKey(name, c.quote_original);
        const label = candidateItemId(f.source.id, c.index);
        const entry = byKey.get(id) ?? null;
        const reviewMismatch = !entry;
        const checked = Array.isArray(c.problems);
        const needsPerson = reviewFlagged(entry) || reviewMismatch || f.problems.length > 0 || !checked || !c.verbatim || c.problems.length > 0;
        // Clean candidates of a file without a speaker wait for auto-import, not for the desk.
        const cleanButFileBlocked = !reviewFlagged(entry) && !reviewMismatch && checked && c.verbatim && c.problems.length === 0;
        if (!needsPerson || cleanButFileBlocked) continue;
        const lastAction = last.get(`candidate|${id}`);
        if (lastAction && CANDIDATE_DONE.has(lastAction.action)) continue;
        if (claimInWorkspace(db, f.source.id, c)) continue;
        items.push({ id, label, file: f, candidate: c, entry, reviewMismatch, skippedAt: lastAction?.action === 'skip' ? lastAction.at : null });
      }
    }
    items.sort((a, b) => (a.skippedAt ? 1 : 0) - (b.skippedAt ? 1 : 0) || (a.skippedAt ?? '').localeCompare(b.skippedAt ?? '')
      || a.file.source.id - b.file.source.id || a.candidate.index - b.candidate.index);
    return { items, files, byId };
  }

  /** One candidate with what the founder may do with it. */
  function candidateView(item) {
    const { file, candidate: c, entry } = item;
    const source = file.source;
    const units = unitsOf(source);
    const fileBlocked = file.problems.length > 0;
    const problems = fileBlocked ? [] : candidateAcceptProblems(c, source, units);
    const fixes = entry?.proposed_fixes ?? [];
    let fixProblems = [];
    if (fixes.length > 0 && !fileBlocked) {
      try {
        fixProblems = candidateAcceptProblems(withFixes(c, fixes), source, units);
      } catch (error) {
        fixProblems = [error.message];
      }
    }
    const sourceError = units.error ?? null;
    return {
      ...item, source, units, problems, fixProblems, fixes,
      canAccept: !fileBlocked && !sourceError && problems.length === 0,
      canFix: !fileBlocked && !sourceError && fixes.length > 0 && fixProblems.length === 0,
      canEdit: !fileBlocked && !sourceError && !!source.published_on,
      canReject: !sourceError,
    };
  }

  function findCandidate(id) {
    const q = candidateQueue();
    const item = q.items.find((x) => x.id === id);
    if (!item) throw new DeskError('this candidate is not in the queue (already decided, or not flagged)');
    return candidateView(item);
  }

  function acceptCandidate(view, c, action, extra, seconds) {
    const problems = candidateAcceptProblems(c, view.source, view.units);
    if (problems.length > 0) throw new DeskError(`not accepted: ${problems.join('; ')}`);
    if (claimInWorkspace(db, view.source.id, c)) throw new DeskError('this quote is already in the workspace');
    const row = claimRowOf(view.file.raw.subject_id, view.source, c);
    return inTransaction(db, () => {
      const claimId = insertClaim(db, row);
      const entry = log({ queue: 'candidate', item: view.id, label: view.label, action, claim_id: claimId, seconds, source_file: view.file.name, row, ...extra });
      undoStack.push(entry);
      return { claimId, entry };
    });
  }

  function candidateAction({ item, action, seconds, reason, note, fields }) {
    const view = findCandidate(item);
    seconds = cleanSeconds(seconds);
    if (action === 'accept') {
      if (!view.canAccept) throw new DeskError(`cannot accept: ${[...view.file.problems, ...view.problems].join('; ') || 'blocked'}`);
      const { claimId } = acceptCandidate(view, view.candidate, 'accept', { note: note || null }, seconds);
      return `Accepted ${view.label} → workspace item #${claimId}. Z to undo`;
    }
    if (action === 'accept_with_fixes') {
      if (!view.canFix) throw new DeskError(`cannot apply the fixes: ${view.fixProblems.join('; ') || 'no proposed fix'}`);
      const fixed = withFixes(view.candidate, view.fixes);
      const { claimId } = acceptCandidate(view, fixed, 'accept_with_fixes', { fixes: view.fixes.map((f) => f.field), note: note || null }, seconds);
      return `Accepted ${view.label} with fixes (${view.fixes.map((f) => f.field).join(", ")}) → workspace item #${claimId}. Z to undo`;
    }
    if (action === 'accept_edited') {
      if (!view.canEdit) throw new DeskError(`cannot edit: ${view.file.problems.join('; ') || view.units.error || `source ${view.source.id} has no publication date`}`);
      const { candidate, edited } = withEdits(view.candidate, fields);
      const { claimId } = acceptCandidate(view, candidate, 'accept', { edited, note: note || null }, seconds);
      return `Accepted ${view.label} after editing ${edited.join(', ') || 'nothing'} → workspace item #${claimId}. Z to undo`;
    }
    if (action === 'reject') {
      if (!view.canReject) throw new DeskError('the source text cannot be read; only skip is possible');
      reason = checkReason(reason, note, { needsNote: [4] });
      const entry = log({ queue: 'candidate', item, label: view.label, action: 'reject', reason, note: note || null, seconds, source_file: view.file.name });
      undoStack.push(entry);
      return `Rejected ${view.label}. Z to undo`;
    }
    if (action === 'skip') {
      const entry = log({ queue: 'candidate', item, label: view.label, action: 'skip', seconds, source_file: view.file.name });
      undoStack.push(entry);
      return `Skipped ${view.label}; it moves to the end. Z to undo`;
    }
    throw new DeskError(`unknown candidate action ${action}`);
  }

  // ------------------------------------------------ queue B
  //
  // Coordinator decision 9 (design/review-desk.md), on record format 10, as amended by the step-back of
  // 2026-11-23: the desk never infers a round from the files on disk. The jury step closes a round
  // explicitly (src/jury.js closeRound, <name>.rounds.jsonl); the desk reads only the newest closed round
  // of each pack and the vote files it lists, and ignores any other vote file. The first time the desk
  // sees a closed round whose files are intact it writes its valid votes to jury_votes once, under the
  // claim's next round number, each row carrying the pack's sha256; the `round_ingested` log line keeps
  // which closed round that was (`round_id`). Every verdict records its round in
  // verdicts.based_on_round; a verdict from an older round is stale and the item comes back to queue B,
  // published or not. A closed round whose pack or vote files changed afterwards is shown with a stop.
  //
  // Vague and hedged claims (decision 0012 A5) skip pack and jury: their only verdict is
  // "unverifiable"; the founder writes the summary and confirms directly.

  // Pack index: path -> { key, value }. A pack is read and checked again only when one of its files
  // (pack, votes, judge input), the judge prompt or the sources table changed.
  const packIndex = new Map();
  function statKey(path) {
    try {
      const st = statSync(path);
      return `${st.size}:${st.mtimeMs}`;
    } catch {
      return 'missing';
    }
  }
  function packFiles() {
    const out = [];
    for (const dir of packDirs) {
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir).sort()) {
        if (!f.endsWith('.pack.json')) continue;
        out.push({ path: join(dir, f), dir, stem: f.slice(0, -'.pack.json'.length) });
      }
    }
    return out;
  }
  // The newest closed round of a pack, read again only when its rounds file changed.
  const roundsCache = new Map();
  function newestClosed(packPath) {
    const path = roundsFileName(packPath);
    const key = statKey(path);
    const hit = roundsCache.get(path);
    if (hit?.key === key) return hit.value;
    const value = readRounds(packPath).reduce((a, r) => (!a || r.round > a.round ? r : a), null);
    roundsCache.set(path, { key, value });
    return value;
  }
  function packEntry(f, globalKey) {
    const closed = newestClosed(f.path);
    const key = [
      globalKey, statKey(f.path), statKey(join(f.dir, `${f.stem}.judge-input.md`)), statKey(translationsFileName(f.path)), closed?.id ?? 'no round',
      ...(closed?.votes ?? []).map((v) => `${v.file}=${statKey(join(f.dir, v.file))}`),
    ].join('|');
    const hit = packIndex.get(f.path);
    if (hit?.key === key) return hit.value;
    let value;
    try {
      value = { ...loadPack(f, closed), key };
    } catch (error) {
      value = { path: f.path, error: error.message };
    }
    packIndex.set(f.path, { key, value });
    return value;
  }

  /** A jury_votes row as the desk writes it from a vote. */
  const voteRow = (vote) => ({
    provider: vote.provider, model: vote.model, prompt_version: vote.promptVersion, verdict: vote.verdict, reasoning: vote.reasoning,
    open_question: vote.open_question_en ?? vote.open_question_fr ?? null, evidence_json: JSON.stringify(vote.evidence ?? []),
  });
  /** What identifies a round's votes: the counted votes, in a fixed order. */
  const rowKey = (r) => JSON.stringify([r.provider, r.model, r.prompt_version, r.verdict, r.reasoning, r.open_question, r.evidence_json]);
  const roundSig = (rows) => JSON.stringify(rows.map(rowKey).sort());

  /**
   * A pack and the votes of its newest closed round (none without one). A vote file of the round that is
   * missing, or whose sha256 differs from the round's, is not read as a vote: the round cannot be
   * confirmed (`roundProblems`), and the item says so.
   */
  function loadPack({ path, dir, stem }, closed) {
    const bytes = readFileSync(path);
    const pack = JSON.parse(bytes.toString('utf8'));
    const packSha256 = sha256Of(bytes);
    const checked = checkPack(db, pack, opts);
    // The same context tallyPack uses: current prompt and system text, and the date from the judge input.
    const ctx = voteContext(path, packSha256);
    const roundProblems = [];
    if (closed && closed.pack_sha256 !== packSha256) {
      roundProblems.push(`the evidence pack changed after round ${closed.round} was closed, so its votes are about another version of it`);
    }
    const members = roundMembers(closed);
    const votes = (closed?.votes ?? []).map(({ file: f, sha256 }, i) => {
      const at = join(dir, f);
      if (!existsSync(at)) {
        roundProblems.push(`vote file ${f} was removed after round ${closed.round} was closed`);
        return { n: i + 1, file: f, vote: {}, valid: false, problems: ['this vote file was removed after the round was closed'] };
      }
      const b = readFileSync(at);
      if (sha256Of(b) !== sha256) {
        roundProblems.push(`vote file ${f} changed after round ${closed.round} was closed`);
        return { n: i + 1, file: f, vote: {}, valid: false, problems: ['this vote file changed after the round was closed; the vote of the round is no longer on disk'] };
      }
      let vote;
      try {
        vote = JSON.parse(b.toString('utf8'));
      } catch {
        return { n: i + 1, file: f, vote: {}, valid: false, problems: ['not valid JSON'] };
      }
      // The same test as tally and closeRound: a jury member's vote, of a member of the jury the round was closed under.
      const identity = juryVoteProblems(vote, f, stem);
      const problems = [...identity, ...(ctx.problem ? [ctx.problem] : checkVote(vote, pack, checked, ctx))];
      // A vote in the round is stale (made for another judge input; c156, 2026-12-10): none of the round is written.
      const stale = ctx.problem ? null : staleVoteProblem(vote, ctx);
      if (stale) roundProblems.push(`vote file ${f} is ${stale}`);
      if (identity.length === 0 && !members.includes(vote.provider)) problems.push(`${vote.provider} is not in the jury round ${closed.round} was closed under; not counted`);
      // Decision 0012 A2: a vote from the session that cut the pack is not independent; a pack with no program-stamped session counts no vote.
      const session = sameSessionProblem(pack, vote);
      if (session) problems.push(session);
      const unrecorded = vote?.provider === 'anthropic' && vote?.channel === 'subscription' && !sessionsRecorded(pack, vote);
      return { n: i + 1, file: f, vote, valid: problems.length === 0, problems, sessionUnrecorded: unrecorded, member: identity.length === 0 };
    });
    // One vote per company in a round (decision 0010: the channel is a setting, not another judge), the
    // same rule as tally and closeRound: file order must not pick one, so none of them is counted.
    const twice = sameCompanyProblems(votes.filter((v) => v.member).map((v) => ({ file: v.file, provider: v.vote.provider })));
    for (const v of votes) {
      if (!twice[v.file]) continue;
      v.valid = false;
      v.problems = [...v.problems, twice[v.file]];
    }
    const validSig = roundSig(votes.filter((v) => v.valid).map((v) => voteRow(v.vote)));
    // D16: the checked translations of cited excerpts; a refused file or item gives none, so the bilingual stop stays.
    const translations = readTranslations(translationsFileName(path), pack, packSha256, sourceLang);
    // judgedOn: the date the judges of this round were shown (the judge input's "made" date), for the deadline re-check.
    return {
      path, pack, packSha256, checked, votes, closed, roundProblems, validSig, judgedOn: ctx.today ?? null, mtime: statSync(path).mtimeMs,
      translations: translations.items, translationProblems: translations.problems, translationsSha256: translations.sha256,
    };
  }

  /** The rounds of a claim as recorded in jury_votes: round -> { pack_sha256, sig }. */
  function roundsOf(claimId) {
    const byRound = new Map();
    for (const r of db.prepare('SELECT * FROM jury_votes WHERE claim_id = ? ORDER BY round, id').all(claimId)) {
      byRound.set(r.round, [...(byRound.get(r.round) ?? []), r]);
    }
    return [...byRound.entries()].map(([round, rows]) => ({ round, pack_sha256: rows[0].pack_sha256, sig: roundSig(rows) }));
  }

  /**
   * Writes a closed round seen for the first time: its valid votes into jury_votes under the claim's next
   * round number, with the pack's sha256 (never deleted), and a log line naming the closed round.
   */
  function ingestRound(claim, p, known) {
    const round = Math.max(0, ...known.map((r) => r.round)) + 1;
    return inTransaction(db, () => {
      const add = db.prepare(
        `INSERT INTO jury_votes (claim_id, round, provider, model, prompt_version, verdict, reasoning, open_question, evidence_json, pack_sha256)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const { vote } of p.votes.filter((v) => v.valid)) {
        const r = voteRow(vote);
        add.run(claim.id, round, r.provider, r.model, r.prompt_version, r.verdict, r.reasoning, r.open_question, r.evidence_json, p.packSha256);
      }
      log({
        by: 'program', queue: 'verdict', item: `c${claim.id}`, action: 'round_ingested', claim_id: claim.id, quote_sha256: claimQuoteSha(claim), round,
        round_id: p.closed.id, closed_round: p.closed.round, pack_sha256: p.packSha256, pack_file: basename(p.path),
        votes: p.votes.map((v) => ({ file: v.file, valid: v.valid })),
      });
      return round;
    });
  }

  const isDirect = (claim) => ['vague', 'hedged'].includes(claim.verifiability);

  /**
   * Decision 0032, from the round line only (the desk never reads the jury settings): a round that names its
   * claim's speaker must name the speaker the database has, or it cannot be confirmed; a vote of a member it
   * lists under stepped_aside is not counted. Round lines without subject_id are as before. Returns a copy of
   * the cached pack entry when anything changes, so the cache is never changed.
   */
  function steppedAsideChecked(p, claim) {
    if (!p.closed || !Object.hasOwn(p.closed, 'subject_id')) return p;
    const { subject_id: named, stepped_aside: aside } = p.closed;
    const problems = [];
    if (named !== claim.subject_id) problems.push(`the round names speaker (subject ${named}), but the claim's speaker is subject ${claim.subject_id}`);
    if (!Array.isArray(aside)) problems.push('the round names a speaker but its stepped_aside is not a list');
    const out = new Set(Array.isArray(aside) ? aside.map((a) => a?.provider) : []);
    const votes = p.votes.map((v) => (v.member && out.has(v.vote.provider)
      ? { ...v, valid: false, problems: [...v.problems, `${v.vote.provider} stepped aside for this claim's speaker (decision 0032); not counted`] } : v));
    if (problems.length === 0 && votes.every((v, i) => v === p.votes[i])) return p;
    return { ...p, votes, roundProblems: [...p.roundProblems, ...problems], validSig: roundSig(votes.filter((v) => v.valid).map((v) => voteRow(v.vote))) };
  }

  /**
   * Decision 0003 (every vote recorded): only votes written to jury_votes for the round count. A vote that did not
   * count when the round was written (say, an escaped line break before 2026-12-10) and passes the checks now is not
   * counted, so it can neither be adopted under that round nor lift it to two valid votes. Returns p, or a copy.
   */
  function recordedOnly(p, round, known) {
    const recorded = known.find((r) => r.round === round);
    if (!recorded || recorded.sig === p.validSig) return p;
    const keys = new Set(JSON.parse(recorded.sig));
    return {
      ...p,
      votes: p.votes.map((v) => (v.valid && !keys.has(rowKey(voteRow(v.vote)))
        ? { ...v, valid: false, problems: [...v.problems, `this vote is not recorded in round ${round} (it did not count when the round was written); not counted`] }
        : v)),
    };
  }

  /** Closed round id -> the claim round it was written as, from the desk log's round_ingested lines. */
  function ingestedRounds(entries) {
    const out = new Map();
    for (const e of entries) if (e.action === 'round_ingested' && typeof e.round_id === 'string') out.set(e.round_id, e.round);
    return out;
  }

  /**
   * Reads the pack index, links packs to claims, writes closed rounds not seen before, and returns per
   * claim its pack with the newest closed round, the claim round that closed round was written as
   * (null while there is none, or none of its votes counts), and the closed round's id. Loose vote files
   * play no part. Vague and hedged claims are returned without a pack.
   */
  function scan(entries = readActions(logPath), world = worldKey()) {
    const globalKey = `${world}|${statKey(JUDGE_PROMPT_PATH)}|${statKey(PACK_PROMPT_PATH)}|${statKey(PRINCIPLES_PATH)}|${statKey(STANDARD_PATH)}`;
    const allClaims = db.prepare('SELECT id, subject_id, source_id, quote_original, verifiability FROM claims').all();
    const claimsByQuote = new Map();
    for (const c of allClaims) {
      const k = `${c.source_id}
${c.quote_original}`;
      claimsByQuote.set(k, [...(claimsByQuote.get(k) ?? []), c]);
    }
    const unlinked = [];
    const byClaim = new Map();
    for (const f of packFiles()) {
      const p = packEntry(f, globalKey);
      if (p.error) { unlinked.push({ path: f.path, why: `cannot read: ${p.error}` }); continue; }
      let claim = null;
      if (Number.isInteger(p.pack.claim?.claim_id)) claim = allClaims.find((c) => c.id === p.pack.claim.claim_id) ?? null;
      else {
        const found = claimsByQuote.get(`${p.pack.claim?.origin?.source_id}
${p.pack.claim?.quote_original}`) ?? [];
        if (found.length === 1) claim = found[0];
      }
      if (!claim) { unlinked.push({ path: f.path, why: 'no single workspace claim matches this pack' }); continue; }
      if (isDirect(claim)) { unlinked.push({ path: f.path, why: `item #${claim.id} is vague or hedged: it is confirmed at the desk without pack or jury` }); continue; }
      byClaim.set(claim.id, { claim, packs: [...(byClaim.get(claim.id)?.packs ?? []), steppedAsideChecked(p, claim)] });
    }
    const ingested = ingestedRounds(entries);
    const out = new Map();
    for (const [claimId, { claim, packs }] of byClaim) {
      const closedPacks = packs.filter((x) => x.closed);
      if (closedPacks.length === 0) {
        // No closed round yet: the item is shown with its newest pack and no votes (its stops say why).
        out.set(claimId, { claim, p: [...packs].sort((a, b) => b.mtime - a.mtime)[0], round: null, roundId: null });
        continue;
      }
      // The newest closed round over the claim's packs (one pack per claim is the normal case).
      const p = closedPacks.sort((a, b) => String(b.closed.closed_at).localeCompare(String(a.closed.closed_at)) || b.closed.round - a.closed.round)[0];
      const known = roundsOf(claimId);
      const top = known.reduce((a, r) => (r.round > (a?.round ?? 0) ? r : a), null);
      const logged = ingested.get(p.closed.id);
      let round = null;
      if (logged !== undefined && known.some((r) => r.round === logged && r.pack_sha256 === p.closed.pack_sha256)) round = logged;
      // Without the log line (log lost): the newest round in the database with the same pack and votes is this one.
      else if (top && top.pack_sha256 === p.packSha256 && top.sig === p.validSig) round = top.round;
      // Written once, and only while every file of the round is as it was closed and some vote counts.
      else if (p.roundProblems.length === 0 && p.votes.some((v) => v.valid)) round = ingestRound(claim, p, known);
      out.set(claimId, { claim, p: recordedOnly(p, round, known), round, roundId: p.closed.id });
    }
    // Vague and hedged claims: every one is an item, pack or not.
    for (const c of allClaims) if (isDirect(c)) out.set(c.id, { claim: c, p: null, round: null, roundId: null, direct: true });
    return { byClaim: out, unlinked };
  }

  /**
   * Writes vote n of a round into the workspace: verdict (decided_by jury, based on that round) and its evidence.
   * `question`: the open question the founder wrote, for a vote that gives none (format 15, principle 1).
   */
  function applyVote(p, claimId, n, round, question = null) {
    const v = p.votes.find((x) => x.n === n);
    if (!v?.valid) throw new DeskError(`vote ${n} does not pass the program's checks and cannot be adopted`);
    const vote = missingQuestion(v.vote) && question ? { ...v.vote, ...question } : v.vote;
    if (missingQuestion(vote)) throw new DeskError(MISSING_QUESTION);
    // Before anything is written: evidenceOfVote may refuse an excerpt it cannot store word for word.
    const evidence = evidenceOfVote(vote, p.pack, sourceLang, p.translations);
    const existing = db.prepare('SELECT id FROM verdicts WHERE claim_id = ?').get(claimId);
    // Decision 0014: the rules the vote names, under the standard its ids were checked against (the current one).
    const fields = [vote.verdict, vote.summary_fr ?? null, vote.summary_en ?? null, vote.open_question_fr ?? null, vote.open_question_en ?? null, round,
      loadStandard().version, JSON.stringify(vote.rules_applied)];
    let verdictId;
    if (existing) {
      db.prepare(`UPDATE verdicts SET verdict = ?, summary_fr = ?, summary_en = ?, open_question_fr = ?, open_question_en = ?, based_on_round = ?, rules_version = ?, rules_applied = ?, decided_by = 'jury' WHERE id = ?`).run(...fields, existing.id);
      verdictId = existing.id;
      db.prepare('DELETE FROM verdict_evidence WHERE verdict_id = ?').run(verdictId);
    } else {
      verdictId = Number(db.prepare(
        `INSERT INTO verdicts (claim_id, verdict, summary_fr, summary_en, open_question_fr, open_question_en, based_on_round, rules_version, rules_applied, decided_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'jury')`
      ).run(claimId, ...fields).lastInsertRowid);
    }
    const add = db.prepare('INSERT INTO verdict_evidence (verdict_id, source_id, excerpt, excerpt_fr, excerpt_en, locator) VALUES (?, ?, ?, ?, ?, ?)');
    for (const e of evidence) add.run(verdictId, e.source_id, e.excerpt, e.excerpt_fr, e.excerpt_en, e.locator);
  }

  /**
   * D16 review: a verdict taken before the pack's translations file came keeps its evidence without them. On E, each
   * kept row of an excerpt of this pack gets the checked file's translation where the row has none (the same rule as
   * evidenceOfVote: exact source and text); the verdict and its summaries are not touched, and nothing is overwritten.
   * Returns the number of rows filled.
   */
  function fillTranslations(verdictId, p) {
    const excerpts = p.pack.excerpts ?? [];
    let n = 0;
    for (const row of db.prepare('SELECT * FROM verdict_evidence WHERE verdict_id = ?').all(verdictId)) {
      const i = excerpts.findIndex((x) => x.source_id === row.source_id && x.text === row.excerpt);
      const t = i < 0 ? null : p.translations.get(i + 1);
      if (!t || t.source_id !== row.source_id || t.text_sha256 !== textSha256(row.excerpt)) continue;
      const lang = sourceLang(row.source_id);
      for (const l of ['fr', 'en']) {
        const col = `excerpt_${l}`;
        if (l === lang || filled(row[col]) || !filled(t[col])) continue;
        db.prepare(`UPDATE verdict_evidence SET ${col} = ? WHERE id = ?`).run(t[col], row.id);
        n++;
      }
    }
    return n;
  }

  /** The judges' rules (pack.js voteProblems) applied to a workspace verdict, whoever wrote it (principle 3). */
  function verdictRuleProblems(p, claim, state) {
    if (!state.verdict) return [];
    const v = state.verdict;
    let rules = null;
    try {
      rules = JSON.parse(v.rules_applied);
    } catch {
      // reported below as rules_applied not being a list of ids
    }
    const asVote = {
      verdict: v.verdict, summary_fr: v.summary_fr, summary_en: v.summary_en, open_question_fr: v.open_question_fr,
      open_question_en: v.open_question_en, reasoning: `decided by ${v.decided_by}`, rules_applied: rules,
      evidence: state.evidence.map((e) => ({ source_id: e.source_id, excerpt: e.excerpt, locator: e.locator })),
    };
    const problems = voteProblems(asVote, claim, p?.checked.docs ?? [], p?.checked.texts ?? new Map(), localDate(now()), { withinUnit: true });
    // Decision 0014: a verdict is confirmed under the current rules; one judged under another version is looked at again (E).
    const current = loadStandard().version;
    if (v.rules_version !== current) problems.push(`the verdict was judged under verdict standard ${v.rules_version}, the current one is ${current}: check the rules applied and save (E)`);
    // Text made only of characters that look blank (decision 9, item 6) counts as missing.
    for (const f of ['summary_fr', 'summary_en', 'open_question_fr', 'open_question_en']) {
      if (typeof v[f] === 'string' && !deskFilled(v[f])) problems.push(`${f} looks blank`);
    }
    return problems;
  }

  /** The preview, publication checks and judges' rules for the workspace as it would be after `prepare`. */
  function publishPreview(claimId, prepare) {
    const today = localDate(now());
    return preview(db, () => {
      prepare?.();
      const snap = db.prepare('SELECT snapshot FROM publishable WHERE claim_id = ?').get(claimId)?.snapshot ?? null;
      return { blockers: publicationBlockers(db, claimId, { today }), snapshot: snap, state: workspaceOf(db, claimId) };
    });
  }

  /**
   * EA-1 and DL-2 (verdict-standard.md 0.7; founder, Fable review 8 finding 1): an early "came true" is provisional.
   * When the claim's current ledger entry is "came true", confirmed on or before the deadline, and today is after the
   * deadline, the item comes back to be judged again on the state at the deadline. Null otherwise. Why here and not a
   * new table or a scheduled job (principle 5): the ledger already holds the verdict, its confirmation date and the
   * deadline, and the desk is where a verdict is re-judged.
   */
  function earlyCameTrue(claimId, today) {
    const cur = db.prepare("SELECT snapshot, confirmed_at FROM current_publications WHERE claim_id = ? AND status = 'published'").get(claimId);
    if (!cur) return null;
    const s = JSON.parse(cur.snapshot);
    const deadline = s.claim?.deadline;
    if (s.verdict?.verdict !== 'came_true' || !deadline || today <= deadline) return null;
    const confirmedOn = localDate(new Date(cur.confirmed_at));
    if (confirmedOn > deadline) return null;
    return { confirmedOn, deadline, round: s.verdict.based_on_round ?? null };
  }

  /**
   * One verdict item: the newest round's pack and votes, the workspace, and what C would publish.
   * This is the costly part (a preview in a rolled-back savepoint, the publication checks, the judges'
   * rules); verdictView keeps it per claim until something it depends on changes.
   */
  function viewCore({ claim, p, round, direct }, ws) {
    const claimId = claim.id;
    const published = db.prepare('SELECT count(*) AS n FROM publications WHERE claim_id = ?').get(claimId).n;
    const current = db.prepare("SELECT snapshot FROM current_publications WHERE claim_id = ? AND status = 'published'").get(claimId)?.snapshot ?? null;
    const unconfirmed = hasUnconfirmedChanges(db, claimId);
    if (direct) {
      // Decision 0012 A5: no pack, no jury. The founder writes the summary; the verdict can only be "unverifiable".
      const after = publishPreview(claimId);
      const ruleProblems = verdictRuleProblems(null, ws.claim, after.state);
      const stops = [];
      if (!ws.verdict) stops.push('write the summary and the open question, why it cannot be checked, in French and English (E); a vague or hedged item is confirmed as “Unverifiable”, without pack or jury');
      if (after.blockers.length > 0 && !after.blockers.includes('there is no such claim')) stops.push(...after.blockers);
      if (ruleProblems.length > 0) stops.push(`the verdict breaks the rules every judge's vote must meet: ${ruleProblems.join('; ')}`);
      if (current && after.snapshot === current) stops.push('nothing has changed since the last confirmation');
      return {
        id: `c${claimId}`, claimId, direct: true, p: null, round: null, stale: false, ws, after, valid: [], tally: new Map(), unanimous: false,
        adopted: null, preselect: null, mismatch: [], stops, group: stops.length ? 2 : 0, published, unconfirmed, current, recheck: null,
        changed: unconfirmed && current ? snapshotDiff(current, after.snapshot) : [], bilingual: bilingualGaps(after.state, sourceLang),
      };
    }
    const stale = !!ws.verdict && ws.verdict.based_on_round !== round;
    const currentVerdict = stale ? null : ws.verdict;
    const early = earlyCameTrue(claimId, localDate(now()));
    const valid = p.votes.filter((v) => v.valid);
    const tally = new Map();
    for (const v of valid) tally.set(v.vote.verdict, (tally.get(v.vote.verdict) ?? 0) + 1);
    const unanimous = valid.length >= 2 && tally.size === 1 && round !== null;
    const adopted = currentVerdict ? valid.find((v) => voteMatchesVerdict(v.vote, currentVerdict))?.n ?? null : null;
    const preselect = !currentVerdict && unanimous ? valid[0].n : null;
    const mismatch = PACK_CLAIM_FIELDS.filter((f) => (p.pack.claim?.[f] ?? null) !== (ws.claim[f] ?? null));
    // A unanimous "unverifiable" without an open question cannot be written as it is: the founder writes it (E) first.
    const asks = preselect !== null && missingQuestion(valid.find((v) => v.n === preselect).vote);
    const after = publishPreview(claimId, preselect && !asks ? () => applyVote(p, claimId, preselect, round) : null);
    const ruleProblems = verdictRuleProblems(p, ws.claim, after.state);
    const stops = [];
    if (asks) stops.push(MISSING_QUESTION);
    if (!p.closed) stops.push('no jury round has been closed for this pack yet: when the judges have voted, run node src/jury.js tally on the pack; until then no vote is shown');
    if (p.roundProblems.length > 0) stops.push(`round ${p.closed.round} of the jury cannot be confirmed: ${p.roundProblems.join('; ')}. Run the jury again and close a new round (node src/jury.js tally)`);
    if (p.checked.problems.length > 0) stops.push('the evidence pack does not pass its checks; send it back (reason 1)');
    if (mismatch.length > 0) stops.push(`the pack's claim differs from the workspace claim (${mismatch.join(', ')}); the votes judged the pack's version`);
    if (valid.length < 2) stops.push(`only ${valid.length} vote(s) pass the program's checks; at least two different models must vote`);
    if (!currentVerdict && !preselect && valid.length >= 2) {
      stops.push(stale
        ? `new votes since your last decision: adopt one with 1–${p.votes.length}, or edit (nothing is pre-selected on a split)`
        : `the votes are split: adopt one with 1–${p.votes.length} (nothing is pre-selected on a split)`);
    }
    if (after.blockers.length > 0 && !after.blockers.includes('there is no such claim')) stops.push(...after.blockers);
    if (ruleProblems.length > 0) stops.push(`the verdict breaks the rules every judge's vote must meet: ${ruleProblems.join('; ')}`);
    if (current && after.snapshot === current) stops.push('nothing has changed since the last confirmation');
    // EA-1: the early "came true" is re-judged on the newest round, newer than the one it was confirmed on, and judged
    // after the deadline (its judge input's date), so it is about the state at the deadline (Fable re-check R2).
    const afterRound = after.snapshot ? JSON.parse(after.snapshot).verdict?.based_on_round ?? null : null;
    const rejudged = afterRound !== null && afterRound === round && afterRound !== early?.round && typeof p.judgedOn === 'string' && p.judgedOn > early?.deadline;
    if (early && !rejudged) {
      stops.push(`“came true” was confirmed early (${early.confirmedOn}), before the deadline (${early.deadline}); it is provisional and the state at the deadline decides (EA-1, DL-2): send the pack back for the deadline's evidence (B, reason 1) and adopt a new round judged after the deadline`);
    }
    const group = !p.closed || p.roundProblems.length > 0 || p.checked.problems.length > 0 || mismatch.length > 0 || valid.length < 2 || after.blockers.length > 0 || ruleProblems.length > 0 ? 2 : unanimous ? 0 : 1;
    return {
      id: `c${claimId}`, claimId, direct: false, p, round, verdictRound: ws.verdict?.based_on_round ?? null, stale, ws, after, valid, tally, unanimous,
      adopted, preselect, mismatch, stops, group, published, unconfirmed, current,
      recheck: early ? `Deadline re-check: “came true” was confirmed on ${early.confirmedOn}, before the deadline ${early.deadline}; the state at the deadline decides`
        : stale ? (published > 0 ? 'Re-check of a published item: new votes since it was published' : 'New votes since your last decision') : null,
      early,
      changed: unconfirmed && current ? snapshotDiff(current, after.snapshot) : [],
      bilingual: bilingualGaps(after.state, sourceLang),
    };
  }

  // Originals opened in an item view (decision 0012 A3): `${claimId}|${round}|${sourceId}`, this desk run only.
  const opened = new Set();
  // Page nonces: a link to an original carries the nonce of the page it is on, so only that page can mark it opened.
  const viewNonces = new Map();
  function newViewNonce(claimId, round) {
    const nonce = randomBytes(16).toString('hex');
    viewNonces.set(nonce, { claimId, round });
    while (viewNonces.size > 200) viewNonces.delete(viewNonces.keys().next().value);
    return nonce;
  }
  /** Called when an original is served for a link from an item page. */
  function markOpened(nonce, sourceId) {
    const v = viewNonces.get(nonce);
    if (!v) return;
    const key = `${v.claimId}|${v.round}|${sourceId}`;
    if (opened.has(key)) return;
    opened.add(key);
    log({ queue: 'verdict', item: `c${v.claimId}`, action: 'opened_original', claim_id: v.claimId, round: v.round, source_id: sourceId });
  }

  /** PDF sources whose excerpts, as they would be published, contain figures (decision 0012 A3). */
  function pdfsWithFigures(state) {
    const ids = new Set();
    for (const e of state.evidence) if (hasFigures(e.excerpt) && sourceRow(e.source_id)?.media_type === 'application/pdf') ids.add(e.source_id);
    return [...ids];
  }
  /** `official` publishers used as evidence that the founder has not ticked yet (decision 0012 A4). */
  function untickedOfficials(state, ticked) {
    const out = new Map();
    for (const e of state.evidence) {
      const s = sourceRow(e.source_id);
      if (s?.kind !== 'official') continue;
      const key = publisherKey(s.publisher);
      if (!ticked.has(key) && !out.has(key)) out.set(key, { key, publisher: s.publisher, sourceId: s.id });
    }
    return [...out.values()];
  }

  // claim id -> { key, value }. The key holds everything viewCore reads: the round and its files, the
  // claim's workspace rows (verdict round included), its ledger rows, people and sources, and today's
  // date (the deadline rules depend on it).
  const viewCache = new Map();
  // fresh: computed and not cached, for a view of a workspace that a preview rolls back (adoptedView).
  function verdictView(entry, actions, world, { fresh = false } = {}) {
    const claimId = entry.claim.id;
    const ws = workspaceOf(db, claimId);
    const pubs = db.prepare('SELECT count(*) AS n, max(id) AS m FROM publications WHERE claim_id = ?').get(claimId);
    const key = JSON.stringify([entry.p?.path ?? null, entry.p?.key ?? null, entry.round, ws, pubs.n, pubs.m, world, localDate(now())]);
    let core = !fresh && viewCache.get(claimId)?.key === key ? viewCache.get(claimId).value : null;
    if (!core) {
      core = viewCore(entry, ws);
      if (!fresh) viewCache.set(claimId, { key, value: core });
    }
    const stops = [...core.stops];
    const figures = pdfsWithFigures(core.after.state);
    const toOpen = figures.filter((id) => !opened.has(`${claimId}|${core.round}|${id}`));
    const officials = untickedOfficials(core.after.state, actions.ticked);
    // Decision 0027 addendum: when the three jurors agree on a never-published item, the publisher tick does not apply.
    // Addendum 2: an unopened PDF never stops an item; it is only recorded in waived.pdfs.
    const agreed = juryAgrees(core);
    if (!agreed) for (const o of officials) stops.push(`first use of the official publisher “${o.publisher}”: check that it is an official body and tick it (T)`);
    const waivedPublishers = agreed ? officials.map((o) => o.publisher) : [];
    const waived = toOpen.length > 0 || waivedPublishers.length > 0 ? { pdfs: toOpen, publishers: waivedPublishers } : null;
    const origin = actions.originOf.get(claimId) ?? null;
    return {
      ...core, roundId: entry.roundId ?? null, stops, canConfirm: stops.length === 0, figures, toOpen, officials: agreed ? [] : officials,
      agreed, waived,
      // What C would publish, as this page shows it: the page sends it back with C, and C is refused on any other.
      shown: sha256Of(Buffer.from(core.after.snapshot ?? '', 'utf8')),
      entered: origin === 'auto_accept' ? 'auto' : origin ? 'candidate' : null,
      lastAction: actions.last.get(`verdict|c${claimId}`) ?? null,
    };
  }
  /**
   * The people and sources tables, by content: a corrected name or title changes it (Fable re-check D),
   * so no cached pack check or view outlives the rows it was built from.
   */
  function worldKey() {
    const rows = [db.prepare('SELECT * FROM subjects ORDER BY id').all(), db.prepare('SELECT * FROM sources ORDER BY id').all()];
    return sha256Of(Buffer.from(JSON.stringify(rows), 'utf8'));
  }
  /** The claim's workspace rows that a send-back waits on (votes aside: a new round changes the round id). */
  function workspaceSha(claimId) {
    const { claim, verdict, evidence } = workspaceOf(db, claimId);
    return sha256Of(Buffer.from(JSON.stringify([claim, verdict, evidence]), 'utf8'));
  }
  function deskActions(entries = readActions(logPath)) {
    const actions = actionState(entries);
    actions.originOf = new Map();
    actions.ticked = new Set();
    // Decision 0027: items unticked in the unanimous list are reviewed one by one, also after a restart.
    actions.held = new Set();
    // Admin (design/desk-admin.md): the newest reopen per claim, the newest hold or release per subject, and each
    // entry's place in the log, to tell whether a send-back came after a reopen.
    actions.reopens = new Map();
    actions.holds = new Map();
    actions.lastHold = new Map();
    actions.order = new Map();
    for (const [i, e] of actions.effective.entries()) {
      actions.order.set(e.id, i);
      if (e.queue !== 'admin') continue;
      if (e.action === 'reopen') actions.reopens.set(e.claim_id, e);
      if (e.action === 'hold_subject' || e.action === 'release_subject') actions.holds.set(e.subject_id, e);
      if (e.action === 'hold_subject') actions.lastHold.set(e.subject_id, e);
    }
    for (const e of actions.effective) {
      if (e.action === 'hold_one_by_one') actions.held.add(e.item);
      if (ACCEPTED.has(e.action) && e.claim_id !== null && e.claim_id !== undefined) actions.originOf.set(e.claim_id, e.action);
      if (e.action === 'tick_publisher' && typeof e.publisher_key === 'string') actions.ticked.add(e.publisher_key);
    }
    return actions;
  }

  /**
   * Decision 0027: the three jurors (unanimousJurors) each gave a valid vote in the newest round, all votes agree, C
   * would publish that verdict from a vote (pre-selected or adopted, not edited), and the item was never published
   * (a correction of a published verdict is reviewed one by one: 0027 review point 2).
   */
  function juryAgrees(core) {
    if (core.direct || core.published > 0 || !core.unanimous) return false;
    if ((core.preselect ?? core.adopted) === null) return false;
    if (!unanimousJurors.every((provider) => core.valid.some((x) => x.vote.provider === provider))) return false;
    return core.after.state.verdict?.verdict === core.valid[0].vote.verdict;
  }
  /** Listed in the unanimous list: the jury agrees, C is allowed (every other check passes), and it was not unticked. */
  const isOneClick = (view, held) => view.agreed && view.canConfirm && !held.has(view.id);
  function batchKey(dir) {
    const rel = relative(resolve(batchRoot), resolve(dir));
    return `pack:${rel && !rel.startsWith('..') && !isAbsolute(rel) ? rel.split(/[\\/]/).join('/') : resolve(dir)}`;
  }
  const batchOf = (entry) => (entry.direct ? DIRECT_BATCH : batchKey(dirname(entry.p.path)));

  function verdictQueue() {
    const entries = readActions(logPath);
    const world = worldKey();
    const { byClaim, unlinked } = scan(entries, world);
    const actions = deskActions(entries);
    const items = [];
    for (const entry of byClaim.values()) {
      const newest = newestEntry(entry.claim.id);
      const reopen = liveReopen(actions, entry.claim.id, newest);
      // Design desk-admin §7: an item whose newest ledger entry is a withdrawal stays out of the queue; only a reopen
      // from Admin brings it back, so nobody re-publishes it by pressing C without deciding to.
      if (newest?.status === 'withdrawn' && !reopen) continue;
      // §6.5: a subject held after its withdrawal is not brought back by its next confirmed item.
      if (heldSince(actions, entry.claim.subject_id)) continue;
      const la = actions.last.get(`verdict|c${entry.claim.id}`);
      // Sent back: away until something it was sent back for changes: the claim, its verdict or evidence
      // (Fable re-check C: a translation fixed in the workspace brings it back), or for a judged item the pack,
      // the closed round or the pack's translations file (D16: a new or changed file brings it back). A stray
      // vote file outside the closed round changes nothing. A reopen from Admin after the send-back brings it back.
      if (la?.action === 'send_back' && !(reopen && actions.order.get(reopen.id) > actions.order.get(la.id)) && la.ws_sha256 === workspaceSha(entry.claim.id)
        && (entry.direct ? la.direct === true : la.pack_sha256 === entry.p.packSha256 && la.round_id === entry.roundId
          && (la.translations_sha256 ?? null) === (entry.p.translationsSha256 ?? null))) continue;
      let view;
      try {
        view = verdictView(entry, actions, world);
      } catch (error) {
        unlinked.push({ path: entry.p?.path ?? `item #${entry.claim.id}`, why: `cannot be shown: ${error.message}` });
        continue;
      }
      // Done: the verdict is from the newest round and the ledger already says exactly this; unless reopened from Admin
      // for a correction (desk-admin §4), which lasts until the next ledger entry of the claim.
      if (!reopen && !view.stale && !view.early && view.current && view.after.snapshot === view.current) continue;
      items.push({
        ...view, batch: batchOf(entry), oneClick: isOneClick(view, actions.held), skippedAt: la?.action === 'skip' ? la.at : null,
        reopen: reopen ? reopenInfo(newest) : null,
      });
    }
    items.sort((a, b) => (a.skippedAt ? 1 : 0) - (b.skippedAt ? 1 : 0) || (a.skippedAt ?? '').localeCompare(b.skippedAt ?? '')
      || a.group - b.group || a.claimId - b.claimId);
    return { items, unlinked };
  }

  function findVerdict(id) {
    const item = verdictQueue().items.find((x) => x.id === id);
    if (!item) {
      const claimId = Number(/^c(\d+)$/.exec(id)?.[1] ?? NaN);
      const subjectId = db.prepare('SELECT subject_id FROM claims WHERE id = ?').get(claimId)?.subject_id;
      const held = subjectId === undefined ? null : heldSince(deskActions(), subjectId);
      if (held) throw new DeskError(heldMessage(subjectId, held));
      if (newestEntry(claimId)?.status === 'withdrawn') {
        throw new DeskError(`item #${claimId} was withdrawn; to publish it again, reopen it in Admin`);
      }
      throw new DeskError(`${id} is not in the verdict queue`);
    }
    return item;
  }

  /** The claim's newest ledger entry (published or withdrawn), or null when it was never published. */
  function newestEntry(claimId) {
    return db.prepare('SELECT id, status, confirmed_at, note_fr, note_en, snapshot FROM current_publications WHERE claim_id = ?').get(claimId) ?? null;
  }
  /** The reopen from Admin still in force: it names the claim's newest ledger entry (desk-admin §4, §7). */
  function liveReopen(actions, claimId, newest = newestEntry(claimId)) {
    const r = actions.reopens.get(claimId);
    if (!r || !newest || r.publication_id !== newest.id) return null;
    // A subject withdrawal ends every reopen of its items made before it, also of an item already withdrawn (review 1).
    const subjectId = db.prepare('SELECT subject_id FROM claims WHERE id = ?').get(claimId)?.subject_id;
    const hold = actions.lastHold.get(subjectId);
    return hold && actions.order.get(hold.id) > actions.order.get(r.id) ? null : r;
  }
  /** The hold on a subject, while its newest hold or release line is a hold (desk-admin §6.5). */
  function heldSince(actions, subjectId) {
    const h = actions.holds.get(subjectId);
    return h?.action === 'hold_subject' ? h : null;
  }
  function heldMessage(subjectId, hold) {
    const name = db.prepare('SELECT name FROM subjects WHERE id = ?').get(subjectId)?.name ?? `subject #${subjectId}`;
    return `${name} is held since the withdrawal of ${String(hold.at).slice(0, 10)}; release the hold in Admin first`;
  }
  /** What the verdict page says about a reopened item: what is public now, or the withdrawal it would undo. */
  function reopenInfo(newest) {
    const withdrawn = newest.status === 'withdrawn';
    return {
      withdrawn, since: newest.confirmed_at.slice(0, 10), entry: newest.id, noteEn: withdrawn ? newest.note_en : null,
      verdict: withdrawn ? null : JSON.parse(newest.snapshot).verdict?.verdict ?? null,
    };
  }

  // adoptedVote: only from adoptAndConfirm, which applied that vote in the same transaction (never from a request).
  function verdictAction({ item, action, seconds, reason, note, vote, fields, round, source, shown: shownSnapshot, meta = null, adoptedVote = null }) {
    seconds = cleanSeconds(seconds);
    const view = findVerdict(item);
    const { claimId, p } = view;
    const extra = metaFields(meta);
    // Decision 0037: a decision on a member of a split group names the group, so its samples are known after a restart.
    const split = ['confirm', 'send_back', 'reject_claim'].includes(action) ? memberSplit(view) : null;
    // Adopt, edit and confirm act on the round the page showed; newer votes mean the page is out of date.
    const shown = round === undefined || round === null || round === '' ? null : Number(round);
    if (['adopt', 'edit', 'confirm'].includes(action) && shown !== view.round) {
      throw new DeskError(`new votes arrived (round ${view.round}) since this page was shown (round ${shown ?? 'none'}); look again`);
    }
    const base = {
      queue: 'verdict', item, claim_id: claimId, quote_sha256: claimQuoteSha(view.ws.claim), round: view.round,
      pack_sha256: p?.packSha256 ?? null, round_id: view.roundId ?? null, ws_sha256: workspaceSha(claimId), ...(view.direct && { direct: true }),
      ...(!view.direct && { translations_sha256: p?.translationsSha256 ?? null }), ...extra, ...(split && { split }),
    };
    if (action === 'adopt') {
      if (view.direct) throw new DeskError('a vague or hedged item has no votes');
      const n = Number(vote);
      return inTransaction(db, () => {
        const before = workspaceOf(db, claimId);
        applyVote(p, claimId, n, view.round);
        const entry = log({ ...base, action: 'adopt_vote', note: `vote ${n}`, seconds, before, after: workspaceOf(db, claimId) });
        undoStack.push(entry);
        return `Adopted vote ${n} of round ${view.round} for item #${claimId}. Z to undo`;
      });
    }
    if (action === 'edit') {
      const next = {};
      for (const f of ['verdict', 'summary_fr', 'summary_en', 'open_question_fr', 'open_question_en']) {
        const v = fields?.[f];
        next[f] = deskFilled(v) ? v : null;
      }
      if (view.direct) next.verdict = 'unverifiable';
      if (!VERDICTS.includes(next.verdict)) throw new DeskError('choose one of the six verdicts');
      // Principle 1 (format 15): asked for here, in the founder's words, before the database refuses it.
      if (next.verdict === 'unverifiable' && !(next.open_question_fr && next.open_question_en)) {
        throw new DeskError('not saved: “Unverifiable” needs its open question in French and English: why it cannot be checked (VG-1), or which condition did not arise (VG-2)');
      }
      // Decision 0014: the founder may correct the rules applied; typed as ids ("DL-2, EV-1"). Blank keeps those of the
      // verdict edited from; a vague or hedged item is always VG-1. Checked against the current standard below.
      const typedRules = typeof fields?.rules_applied === 'string' ? parseRuleList(fields.rules_applied) : [];
      return inTransaction(db, () => {
        const before = workspaceOf(db, claimId);
        // A verdict from an older round is not a base to edit from: start from the pre-selected vote, or from nothing.
        if ((!before.verdict || view.stale) && view.preselect) {
          applyVote(p, claimId, view.preselect, view.round, { open_question_fr: next.open_question_fr, open_question_en: next.open_question_en });
        }
        const cur = db.prepare('SELECT * FROM verdicts WHERE claim_id = ?').get(claimId);
        const baseRow = (view.stale && !view.preselect) || view.direct ? null : cur;
        // A vague or hedged item: VG-1; a vague prediction is vague for want of a time range too (VG-3).
        const direct = before.claim.type === 'prediction' ? ['VG-1', 'VG-3'] : ['VG-1'];
        const rulesApplied = view.direct ? direct : typedRules.length > 0 ? typedRules : baseRow ? JSON.parse(baseRow.rules_applied) : [];
        if (rulesApplied.length === 0) throw new DeskError('name the rules applied (ids such as DL-2, EV-1; see the verdict standard)');
        next.rules_applied = JSON.stringify(rulesApplied);
        const values = [next.verdict, next.summary_fr, next.summary_en, next.open_question_fr, next.open_question_en, view.round, loadStandard().version, next.rules_applied];
        const edited = baseRow ? ['verdict', 'summary_fr', 'summary_en', 'open_question_fr', 'open_question_en', 'rules_applied'].filter((f) => (baseRow[f] ?? null) !== next[f]) : ['verdict'];
        // decided_by: text-only edits keep the jury's; a changed verdict, or one with no jury at all, is the founder's (decision 6).
        const decidedBy = !baseRow || baseRow.verdict !== next.verdict ? 'human' : baseRow.decided_by;
        if (cur) {
          db.prepare('UPDATE verdicts SET verdict = ?, summary_fr = ?, summary_en = ?, open_question_fr = ?, open_question_en = ?, based_on_round = ?, rules_version = ?, rules_applied = ?, decided_by = ? WHERE id = ?').run(...values, decidedBy, cur.id);
          // A stale verdict's evidence belongs to the old round; a decision without a vote has none.
          if (!baseRow) db.prepare('DELETE FROM verdict_evidence WHERE verdict_id = ?').run(cur.id);
          else if (p && fillTranslations(cur.id, p) > 0) edited.push('evidence translation');
        } else {
          db.prepare('INSERT INTO verdicts (claim_id, verdict, summary_fr, summary_en, open_question_fr, open_question_en, based_on_round, rules_version, rules_applied, decided_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(claimId, ...values, decidedBy);
        }
        // One ruler (principle 3): the founder's verdict meets the rules a judge's vote must meet.
        const problems = verdictRuleProblems(p, before.claim, workspaceOf(db, claimId));
        if (problems.length > 0) throw new DeskError(`not saved: a judge's vote with this verdict would be refused: ${problems.join('; ')}`);
        const entry = log({ ...base, action: 'edit_verdict', edited, seconds, before, after: workspaceOf(db, claimId) });
        undoStack.push(entry);
        return `Saved the verdict of item #${claimId} (decided by ${decidedBy}). Z to undo`;
      });
    }
    if (action === 'send_back') {
      reason = checkReason(reason, note, { needsNote: [1, 2, 3, 4] });
      const entry = log({ ...base, action: 'send_back', reason, note, seconds });
      undoStack.push(entry);
      return `Sent item #${claimId} back; it returns when its pack or votes change. Z to undo`;
    }
    if (action === 'wrong_kind') {
      // Decision 0012 A4: one key sends the pack back because a source carries the wrong kind.
      if (view.direct) throw new DeskError('a vague or hedged item has no evidence');
      const id = Number(source);
      if (!(p.pack.sources ?? []).some((s) => s.source_id === id)) throw new DeskError('choose one of the sources of this pack');
      const row = sourceRow(id);
      const entry = log({
        ...base, action: 'send_back', reason: 1, seconds, wrong_kind_source: id,
        note: `wrong kind: source ${id} ("${row?.title ?? ''}", ${row?.publisher ?? ''}) is labelled ${row?.kind ?? '?'}`,
      });
      undoStack.push(entry);
      return `Sent item #${claimId} back: source ${id} has the wrong kind. Z to undo`;
    }
    if (action === 'tick_publisher') {
      const next = view.officials[0];
      if (!next) throw new DeskError('no official publisher here waits for a tick');
      const entry = log({ ...base, action: 'tick_publisher', publisher_key: next.key, publisher: next.publisher, source_id: next.sourceId, seconds });
      undoStack.push(entry);
      return `Ticked “${next.publisher}” as an official body; it will not be asked again. Z to undo`;
    }
    if (action === 'reject_claim') {
      reason = checkReason(reason, note, { needsNote: [3, 4] });
      return rejectClaim(claimId, { ...base, reason, note: note || null, seconds });
    }
    if (action === 'skip') {
      const entry = log({ ...base, action: 'skip', seconds });
      undoStack.push(entry);
      return `Skipped item #${claimId}; it moves to the end. Z to undo`;
    }
    if (action === 'confirm') {
      // Decision 0027: written at once, no undo window. The view was just computed from the files and the database,
      // and the page's round was checked above, so a newer round or a changed round file is caught here.
      if (!view.canConfirm) throw new DeskError(`cannot confirm: ${view.stops.join('; ')}`);
      // D16 review: a file outside the database (a translation, a vote) can change between the page view and C.
      if (shownSnapshot !== view.shown) throw new DeskError('the page is out of date: what C would publish has changed since this page was shown; reload the page and look again');
      const publicationId = inTransaction(db, () => {
        if (view.preselect) applyVote(p, claimId, view.preselect, view.round);
        const snap = db.prepare('SELECT snapshot FROM publishable WHERE claim_id = ?').get(claimId)?.snapshot ?? null;
        if (snap !== view.after.snapshot) throw new DeskError('what would be published is not what the page showed; nothing was written');
        // No date passed: confirm() applies the deadline rule on this machine's date (only tests pass one).
        const pubId = confirm(db, claimId, 'founder', { reviewSeconds: seconds });
        log({
          queue: 'verdict', item, action: 'confirm', claim_id: claimId, quote_sha256: claimQuoteSha(view.ws.claim), round: view.round,
          adopted_vote: adoptedVote ?? view.preselect, publication_id: pubId, ...(deskFilled(note) && { note }), pack_sha256: p?.packSha256 ?? null, round_id: view.roundId ?? null,
          // Decision 0027 addendum: the PDFs not opened and publishers not ticked because the three jurors agreed.
          waived: view.waived ?? null, ...extra, ...(split && { split: { ...split, verdict: view.after.state.verdict?.verdict ?? null } }),
        });
        return pubId;
      });
      undoStack.push({ action: 'confirm', claim_id: claimId, publication_id: publicationId });
      return `Item #${claimId} written to the ledger, entry #${publicationId}${seconds !== null ? ` (${seconds} s)` : ''}. From now on it can only be withdrawn, and the withdrawal is public.`;
    }
    throw new DeskError(`unknown verdict action ${action}`);
  }

  function rejectClaim(claimId, fields) {
    const published = db.prepare('SELECT count(*) AS n FROM publications WHERE claim_id = ?').get(claimId).n;
    if (published > 0) throw new DeskError('Published items can only be withdrawn; withdraw it in Admin');
    return inTransaction(db, () => {
      const removed = workspaceOf(db, claimId);
      // Delete and log in one step: if either fails, neither is kept. The log keeps the whole item, rounds included.
      db.prepare('DELETE FROM claims WHERE id = ?').run(claimId);
      const entry = log({ ...fields, action: 'reject_claim', removed });
      undoStack.push(entry);
      return `Rejected item #${claimId}: deleted from the workspace, saved in the desk log. Z puts it back`;
    });
  }

  /**
   * Decision 0027: confirms the ticked items of the unanimous list, one after another, each through verdictAction's
   * confirm, the path C takes (same checks, same ledger entry, confirmed by the founder). An item that is no longer
   * unanimous, or that a check refuses, is not written and stays in the queue; the result says why.
   * `lines` are [{ item, round, shown }] as the page showed them; `seconds` is the page's time, shared out evenly.
   * `unticked` are the item ids left unticked: they leave the list and are reviewed one by one.
   */
  function confirmUnanimous(lines, seconds, unticked = [], meta = null) {
    if (!Array.isArray(lines) || !Array.isArray(unticked)) throw new DeskError('items must be a list');
    if (lines.length === 0 && unticked.length === 0) throw new DeskError('nothing was ticked or unticked');
    const listed = new Map(verdictQueue().items.filter((x) => x.oneClick).map((x) => [x.id, x]));
    // An untick is logged (review point 4), so the item stays one by one after a restart; Z takes it back.
    for (const id of new Set(unticked.map(String))) {
      const x = listed.get(id);
      if (!x) continue;
      undoStack.push(log({ queue: 'verdict', item: id, action: 'hold_one_by_one', claim_id: x.claimId, round: x.round, ...metaFields(meta) }));
    }
    // The page's seconds are shared over the lines that will be written (review point 5): those still listed and
    // showing what C would publish now. A line refused later by the ledger itself keeps no seconds back.
    const total = cleanSeconds(seconds);
    const writable = lines.filter((l) => listed.get(String(l?.item ?? ''))?.shown === l?.shown && listed.get(String(l.item)).round === (l.round ?? null)).length;
    const share = total === null || writable === 0 ? null : Math.round(total / writable);
    const written = [];
    const refused = [];
    for (const line of lines) {
      const item = String(line?.item ?? '');
      try {
        if (!listed.has(item)) throw new DeskError('not unanimous any more, or not every juror voted, or a check stops it; review it one by one');
        verdictAction({ item, action: 'confirm', round: line?.round ?? null, shown: typeof line?.shown === 'string' ? line.shown : null, seconds: share, meta });
        written.push(item);
      } catch (error) {
        refused.push({ item, why: error.message });
      }
    }
    const name = (item) => `item #${item.replace(/^c/, '')}`;
    const moved = unticked.length ? `${unticked.length} item${unticked.length === 1 ? '' : 's'} moved to the one-by-one queue` : '';
    if (lines.length === 0) return { written, refused, toast: `${moved}; nothing was written.` };
    const toastText = `Confirmed ${written.length} of ${lines.length} unanimous item${lines.length === 1 ? '' : 's'}; each is a ledger entry confirmed by you.`
      + (moved ? ` ${moved}.` : '')
      + (refused.length ? ` ${refused.length} refused and still in the queue: ${refused.map((r) => `${name(r.item)}: ${r.why}`).join('; ')}` : '');
    return { written, refused, toast: toastText };
  }

  // ------------------------------------------------ decision 0037: split verdicts in groups

  /** The group of a split item ({ group, majority }), or null: not split, or a kind that is never batched (point 3). */
  function splitGroupOf(view) {
    const sp = view.direct || view.round === null ? null : splitPattern(view.valid);
    return sp?.pattern ? { group: `${view.batch}|${sp.pattern}`, majority: sp.majority } : null;
  }
  /**
   * The group of an item that is a member of it now (splitState): groupable, not a published correction, not pulled
   * out, and its majority verdict passes every check. A workspace verdict other than the majority's does not take it out
   * here: at a decision that is the founder's own choice on this item (adopted at the desk, then C), which is what
   * changes a sample. The first decision in a group also records who its members are (`members`), which fixes them.
   */
  function memberSplit(view) {
    if (!splitGroupOf(view) || view.published > 0) return null;
    const m = splitState().membership.get(view.id);
    if (!m) return null;
    return { group: m.key, majority: m.majority, ...(!m.fixed && { members: m.members }) };
  }
  const groupId = (key) => `g${sha256Of(Buffer.from(key, 'utf8')).slice(0, 12)}`;

  /** The item as it would be after adopting vote n: rolled back, so nothing is written. */
  function adoptedView(view, n, actions, world) {
    const entry = { claim: view.ws.claim, p: view.p, round: view.round, roundId: view.roundId };
    return preview(db, () => {
      applyVote(view.p, view.claimId, n, view.round);
      return verdictView(entry, actions, world, { fresh: true });
    });
  }
  /**
   * Per verdict the jurors gave: the first valid vote with it, and what adopting it then confirming would publish
   * (`shown`, the same hash C checks) and whether every check of the confirm path would let it through.
   */
  // claim id -> { key, value }: the base view's cache key and the publishers ticked, everything an adopted view reads.
  const choicesCache = new Map();
  function choicesOf(view, actions, world) {
    const base = viewCache.get(view.claimId)?.key;
    const key = base ? `${base}|${[...actions.ticked].sort().join(',')}` : null;
    const hit = choicesCache.get(view.claimId);
    if (key && hit?.key === key) return hit.value;
    const out = [];
    // A verdict of this round already in the workspace (adopted, or edited at the desk) is confirmed as it is.
    const kept = view.ws.verdict && !view.stale ? view.ws.verdict.verdict : null;
    for (const v of view.valid) {
      if (out.some((c) => c.verdict === v.vote.verdict)) continue;
      // `published`: the summary confirming would publish, word for word (Fable review of PR 1, P2-3).
      const published = (state) => ({ fr: state.verdict?.summary_fr ?? null, en: state.verdict?.summary_en ?? null });
      if (v.vote.verdict === kept) {
        out.push({ verdict: kept, vote: null, shown: view.shown, canConfirm: view.canConfirm, stops: view.stops, published: published(view.after.state) });
        continue;
      }
      try {
        const after = adoptedView(view, v.n, actions, world);
        out.push({ verdict: v.vote.verdict, vote: v.n, shown: after.shown, canConfirm: after.canConfirm, stops: after.stops, published: published(after.after.state) });
      } catch (error) {
        out.push({ verdict: v.vote.verdict, vote: v.n, shown: null, canConfirm: false, stops: [error.message] });
      }
    }
    if (key) choicesCache.set(view.claimId, { key, value: out });
    return out;
  }

  /**
   * Who belongs to which group (decision 0037; Codex review of PR 1, P1). The base group is batch and pattern. Its
   * members are fixed by the first decision on one of them (confirm, send-back or reject, read from the log's `split`
   * field, so they hold after a restart): that line lists them. An item that comes later is not a member of a group
   * whose samples were already chosen from others: it joins the next group of the same batch and pattern (key "#2",
   * "#3", ...), which needs samples of its own. `membership` holds every item that is a member now, whatever verdict
   * is in its workspace; `decided` the founder's decisions per group.
   */
  function splitState() {
    const actions = deskActions(readActions(logPath));
    const world = worldKey();
    const { items } = verdictQueue();
    const decided = new Map();
    const fixed = new Map();
    for (const e of actions.effective) {
      if (!e.split?.group || e.majority_batch || !['confirm', 'send_back', 'reject_claim'].includes(e.action)) continue;
      // A line written before members were recorded fixes the group to the item it decided.
      if (!fixed.has(e.split.group)) fixed.set(e.split.group, new Set(Array.isArray(e.split.members) ? e.split.members.map(String) : [e.item]));
      const d = decided.get(e.split.group) ?? { agreed: 0, changed: null, claims: [] };
      if (e.action === 'confirm' && e.split.verdict === e.split.majority) d.agreed++;
      else d.changed ??= e;
      d.claims.push(e.claim_id);
      decided.set(e.split.group, d);
    }
    const groupOfItem = (base, id) => {
      for (let n = 1; ; n++) {
        const key = n === 1 ? base : `${base}#${n}`;
        const members = fixed.get(key);
        if (!members || members.has(id)) return { key, fixed: !!members };
      }
    };
    const candidates = [];
    const oneByOne = [];
    for (const x of [...items].sort((a, b) => a.claimId - b.claimId)) {
      const sp = x.direct || x.round === null ? null : splitPattern(x.valid);
      if (!sp) continue;
      const minority = x.valid.filter((v) => v.vote.verdict !== sp.majority).map((v) => v.vote);
      const one = (why) => oneByOne.push({ item: x, why, minority });
      if (sp.why) { one(sp.why); continue; }
      if (actions.held.has(x.id)) { one('pulled out of its group for one-by-one review'); continue; }
      // As in the unanimous list (0027 review point 2): a correction of a published verdict is reviewed one by one.
      if (x.published > 0) { one('a correction of a published verdict'); continue; }
      const choices = choicesOf(x, actions, world);
      const majority = choices.find((c) => c.verdict === sp.majority);
      if (!majority?.canConfirm) { one(`a check stops the majority verdict: ${majority?.stops.join('; ') ?? 'no juror’s vote with it can be adopted'}`); continue; }
      candidates.push({ x, sp, minority, choices, majority, ...groupOfItem(`${x.batch}|${sp.pattern}`, x.id) });
    }
    const membership = new Map();
    for (const c of candidates) {
      const members = candidates.filter((o) => o.key === c.key).map((o) => o.x.id);
      membership.set(c.x.id, { key: c.key, majority: c.sp.majority, fixed: c.fixed, members });
    }
    return { candidates, oneByOne, decided, fixed, membership };
  }

  /**
   * Decision 0037 points 2 to 4: the split items of the queue, in groups (splitState), or listed one by one with the
   * reason. A group needs samplesNeeded(n) samples (two up to 10 items, all when it has two or fewer), from different sources where it
   * can (the claim's own source: items of one document share its extraction), then in claim order. Once every sample
   * was confirmed with the majority verdict, the rest can be published by majority; a sample confirmed with another
   * verdict, sent back or rejected puts the whole group back to one by one.
   */
  function splitGroups() {
    const { candidates, oneByOne, decided, fixed } = splitState();
    const byKey = new Map();
    for (const { x, sp, minority, choices, majority, key } of candidates) {
      if (x.ws.verdict && !x.stale && x.ws.verdict.verdict !== sp.majority) {
        oneByOne.push({ item: x, why: 'a verdict other than the majority’s is in the workspace (adopted or edited at the desk)', minority });
        continue;
      }
      const g = byKey.get(key) ?? { key, id: groupId(key), batch: x.batch, majority: sp.majority, minority: sp.minority, members: [] };
      g.members.push({ item: x, choices, majority, minority });
      byKey.set(key, g);
    }
    const sourceOf = (claimId) => db.prepare('SELECT source_id FROM claims WHERE id = ?').get(claimId)?.source_id ?? null;
    const groups = [];
    for (const g of byKey.values()) {
      const d = decided.get(g.key) ?? { agreed: 0, changed: null, claims: [] };
      if (d.changed) {
        for (const m of g.members) oneByOne.push({ item: m.item, why: `a sample of its group was ${d.changed.action === 'confirm' ? 'confirmed with another verdict' : 'sent back or rejected'} (${String(d.changed.at).slice(0, 10)})`, minority: m.minority });
        continue;
      }
      const needed = samplesNeeded(fixed.has(g.key) ? fixed.get(g.key).size : d.agreed + g.members.length);
      const pending = Math.max(0, needed - d.agreed);
      const used = new Set(d.claims.map(sourceOf));
      const picked = new Set();
      for (const m of g.members) {
        if (picked.size >= pending) break;
        if (!used.has(m.item.ws.claim.source_id)) { picked.add(m); used.add(m.item.ws.claim.source_id); }
      }
      for (const m of g.members) if (picked.size < pending) picked.add(m);
      const samples = g.members.filter((m) => picked.has(m));
      const rest = g.members.filter((m) => !picked.has(m));
      groups.push({ key: g.key, id: g.id, batch: g.batch, majority: g.majority, minority: g.minority, agreed: d.agreed, needed, samples, rest, ready: pending === 0 && rest.length > 0 });
    }
    return { groups, oneByOne };
  }

  /**
   * Adopts the first valid vote with `verdict` and confirms, through verdictAction (same checks, same ledger entry,
   * confirmed by the founder). `shown` is what the page showed would be published; anything else is refused before
   * anything is written.
   */
  function adoptAndConfirm({ item, verdict, round, shown, seconds = null, meta = null, note = null }) {
    const view = findVerdict(item);
    if (view.round === null || Number(round) !== view.round) throw new DeskError(`new votes arrived (round ${view.round}) since the page was made (round ${round ?? 'none'})`);
    if (!splitPattern(view.valid)) throw new DeskError('not a split item');
    const c = choicesOf(view, deskActions(), worldKey()).find((x) => x.verdict === verdict);
    if (!c) throw new DeskError(`no juror voted ${verdict} for this item`);
    if (c.shown !== shown) throw new DeskError('the item changed since the page was made: what would be published is not what the page showed');
    if (!c.canConfirm) throw new DeskError(`cannot confirm: ${c.stops.join('; ')}`);
    // One transaction: if the confirm is refused, the adopted vote is not kept. Only the confirm line is logged; it names
    // the vote adopted (null: the workspace verdict was confirmed as it is).
    return inTransaction(db, () => {
      if (c.vote !== null) applyVote(view.p, view.claimId, c.vote, view.round);
      return verdictAction({ item, action: 'confirm', round: view.round, shown, seconds, meta, note, adoptedVote: c.vote });
    });
  }

  /**
   * Decision 0037 point 2: publishes the rest of a group by majority, once its samples were confirmed with the majority
   * verdict. `lines` are [{ item, round, shown }] as the page showed them (shown: after adopting the majority vote);
   * `unticked` are rest items pulled out: they are logged as held and reviewed one by one.
   */
  function publishRestByMajority({ group, lines, unticked = [], meta = null }) {
    if (!Array.isArray(lines) || !Array.isArray(unticked)) throw new DeskError('items must be a list');
    const g = splitGroups().groups.find((x) => x.id === group);
    if (!g) throw new DeskError('this group has no items to publish by majority now (it changed, or a sample was changed or sent back)');
    if (!g.ready) throw new DeskError(`first confirm the group's ${g.needed} sample item(s) with the majority verdict (${g.agreed} done)`);
    // The whole click is void when the rest changed since it was shown: every line, ticked or not, must be the rest now.
    if (!restMatches({ lines, unticked }, g.rest.map((m) => ({ item: m.item.id, round: m.item.round, shown: m.majority.shown })))) {
      throw new DeskError('the rest of this group changed since you saw it; look again');
    }
    const rest = new Map(g.rest.map((m) => [m.item.id, m]));
    const held = [];
    for (const id of new Set(unticked.map(String))) {
      const m = rest.get(id);
      if (!m) continue;
      undoStack.push(log({ queue: 'verdict', item: id, action: 'hold_one_by_one', claim_id: m.item.claimId, round: m.item.round, ...metaFields(meta) }));
      held.push(id);
    }
    const written = [];
    const refused = [];
    for (const line of lines) {
      const item = String(line?.item ?? '');
      try {
        if (held.includes(item)) throw new DeskError('pulled out for one-by-one review');
        if (!rest.has(item)) throw new DeskError('not in the rest of this group any more; review it one by one');
        adoptAndConfirm({ item, verdict: g.majority, round: line?.round ?? null, shown: typeof line?.shown === 'string' ? line.shown : null, meta: { ...meta, majority_batch: true } });
        written.push(item);
      } catch (error) {
        refused.push({ item, why: error.message });
      }
    }
    const toastText = `Published ${written.length} of ${lines.length} item${lines.length === 1 ? '' : 's'} by majority; each is a ledger entry confirmed by you.`
      + (held.length ? ` ${held.length} moved to the one-by-one queue.` : '')
      + (refused.length ? ` ${refused.length} refused and still in the queue: ${refused.map((r) => `item #${r.item.replace(/^c/, '')}: ${r.why}`).join('; ')}` : '');
    return { written, refused, held, toast: toastText };
  }

  /** Review blocker 1: called when a verdict page is served; tooSoon() refuses C or the bulk button within MIN_PAGE_MS. */
  function pageServed() {
    pageServedAt = now().getTime();
  }
  function checkNotTooSoon() {
    if (pageServedAt !== null && now().getTime() - pageServedAt < MIN_PAGE_MS) {
      throw new DeskError('the page changed less than a second ago (a held or doubled key?); look at it, then confirm again');
    }
  }

  // ------------------------------------------------ undo

  function undo() {
    const top = undoStack.at(-1);
    if (!top) throw new DeskError('nothing to undo since the desk was started');
    if (top.action === 'confirm') throw new DeskError(`Written to the ledger (item #${top.claim_id}, entry #${top.publication_id}); it can only be withdrawn, in Admin`);
    // desk-admin §9: Z never undoes a withdrawal; publishing again (a reopen in Admin) is the only way back.
    if (top.action === 'withdraw') throw new DeskError(`A withdrawal is public and stays in the history (${top.what}); to publish again, reopen the item in Admin`);
    if (top.action === 'release_subject') throw new DeskError(`The hold on ${top.what} was released; Z does not put it back`);
    const done = inTransaction(db, () => {
      let toastText;
      let item = top.item;
      let claimId = top.claim_id;
      if (ACCEPTED.has(top.action)) {
        const row = db.prepare('SELECT * FROM claims WHERE id = ?').get(top.claim_id);
        const untouched = row && CLAIM_COLUMNS.every((c) => (row[c] ?? null) === (top.row[c] ?? null));
        const follows = db.prepare('SELECT (SELECT count(*) FROM verdicts WHERE claim_id = ?) + (SELECT count(*) FROM jury_votes WHERE claim_id = ?) + (SELECT count(*) FROM publications WHERE claim_id = ?) AS n').get(top.claim_id, top.claim_id, top.claim_id).n;
        if (!untouched || follows > 0) throw new DeskError(`This item has later changes; edit it in the workspace (item #${top.claim_id})`);
        db.prepare('DELETE FROM claims WHERE id = ?').run(top.claim_id);
        toastText = `Undone: ${top.label ?? top.item} is back in the queue (workspace item #${top.claim_id} deleted).`;
      } else if (top.action === 'reject_claim') {
        const r = top.removed;
        const { id: _id, ...claim } = r.claim;
        claimId = insertClaim(db, Object.fromEntries(CLAIM_COLUMNS.map((c) => [c, claim[c] ?? null])));
        restoreVerdict(db, claimId, r);
        // The item comes back with its own rounds, under the same numbers and pack hashes.
        const vote = db.prepare(
          `INSERT INTO jury_votes (claim_id, round, provider, model, prompt_version, verdict, reasoning, open_question, evidence_json, pack_sha256)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const j of r.jury) vote.run(claimId, j.round, j.provider, j.model, j.prompt_version, j.verdict, j.reasoning, j.open_question, j.evidence_json, j.pack_sha256);
        item = `c${claimId}`;
        toastText = `Undone: the item is back in the workspace as #${claimId}.`;
      } else if (top.action === 'adopt_vote' || top.action === 'edit_verdict') {
        // Only the verdict (with the round it was based on) and its evidence go back; votes and rounds are never removed.
        if (verdictKey(workspaceOf(db, top.claim_id)) !== verdictKey(top.after)) throw new DeskError(`the verdict of item #${top.claim_id} has changed since; edit it in the workspace`);
        restoreVerdict(db, top.claim_id, top.before);
        toastText = `Undone: the verdict of item #${top.claim_id} is as it was.`;
      } else {
        toastText = `Undone: ${top.action.replace('_', ' ')} of ${top.label ?? top.item}.`;
      }
      log({ queue: top.queue, item: top.item, action: 'undo', undoes: top.id, claim_id: claimId });
      return { toast: toastText, queue: top.queue, item };
    });
    undoStack.pop();
    return done;
  }

  // ------------------------------------------------ admin (design/desk-admin.md, decision 0029)
  //
  // The ledger is written only through withdraw() here and confirm() in verdictAction (a correction is a reopen, then
  // the ordinary E and C). Everything the database has no place for is a log line under queue 'admin'.

  function requireFounder() {
    if (actor !== 'founder') throw new DeskError("Admin actions are the founder's only");
  }
  function claimIdOf(item) {
    const m = /^c?(\d+)$/.exec(String(item ?? ''));
    if (!m) throw new DeskError('unknown item');
    return Number(m[1]);
  }
  const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const subjectRow = (id) => db.prepare('SELECT * FROM subjects WHERE id = ?').get(id) ?? null;
  const claimRow = (id) => db.prepare('SELECT * FROM claims WHERE id = ?').get(id) ?? null;
  /**
   * Published items of a subject now, by claim id, with the ledger entry each is public under. The subject is the one
   * of the public version (the snapshot), which is what the site builds person pages from (review 3).
   */
  function publishedOf(subjectId) {
    return db.prepare(
      `SELECT p.claim_id, p.id AS entry, p.snapshot, c.subject_id AS workspace_subject FROM current_publications p JOIN claims c ON c.id = p.claim_id
       WHERE json_extract(p.snapshot, '$.subject.id') = ? AND p.status = 'published' ORDER BY p.claim_id`
    ).all(subjectId);
  }
  function subjectSummary(subjectId, actions) {
    const s = subjectRow(subjectId);
    const n = {
      ...db.prepare(
        `SELECT coalesce(sum(status = 'published'), 0) AS published, coalesce(sum(status = 'withdrawn'), 0) AS withdrawn
         FROM current_publications WHERE json_extract(snapshot, '$.subject.id') = ?`
      ).get(subjectId),
      unpublished: db.prepare('SELECT count(*) AS n FROM claims c WHERE c.subject_id = ? AND NOT EXISTS (SELECT 1 FROM publications p WHERE p.claim_id = c.id)').get(subjectId).n,
    };
    const hold = heldSince(actions, subjectId);
    return { id: subjectId, name: s?.name ?? `subject #${subjectId}`, name_native: s?.name_native ?? null, country: s?.country ?? null, kind: s?.kind ?? null, ...n, held: hold ? { since: String(hold.at).slice(0, 10) } : null };
  }
  /** One item as a result row: what is public about it now, never the workspace. */
  function itemRow(claimId, actions) {
    const newest = newestEntry(claimId);
    const snap = JSON.parse(newest.snapshot);
    const word = liveReopen(actions, claimId, newest) ? 'Reopened for correction' : newest.status === 'withdrawn' ? 'Withdrawn'
      : hasUnconfirmedChanges(db, claimId) ? 'Changed, not confirmed' : 'Published';
    return {
      id: claimId, entry: newest.id, status: newest.status, subject: snap.subject?.name ?? '', verdict: newest.status === 'published' ? snap.verdict.verdict : null,
      quote: snap.claim.quote_original, lang: snap.claim.lang, word,
    };
  }

  /** Search (desk-admin A1): an item number, or words of a subject's name or of a quote; published items only. */
  function adminSearch(q, actions) {
    const text = String(q ?? '').trim();
    if (!text) return null;
    const ever = db.prepare('SELECT c.id, c.subject_id, c.quote_original, c.quote_fr, c.quote_en FROM claims c WHERE EXISTS (SELECT 1 FROM publications p WHERE p.claim_id = c.id) ORDER BY c.id').all();
    const num = /^(?:#|c)?(\d+)$/i.exec(text);
    let items;
    let subjects = [];
    if (num) items = ever.filter((c) => c.id === Number(num[1]));
    else {
      const f = fold(text);
      const named = new Set(db.prepare('SELECT id, name FROM subjects ORDER BY name, id').all().filter((s) => fold(s.name).includes(f)).map((s) => s.id));
      subjects = [...named].filter((id) => ever.some((c) => c.subject_id === id));
      items = ever.filter((c) => named.has(c.subject_id) || [c.quote_original, c.quote_fr, c.quote_en].some((x) => x && fold(x).includes(f)));
    }
    return {
      q: text, subjectTotal: subjects.length, itemTotal: items.length,
      subjects: subjects.slice(0, 50).map((id) => subjectSummary(id, actions)), items: items.slice(0, 50).map((c) => itemRow(c.id, actions)),
    };
  }

  /** The ledger history of a claim, one line per entry, in the words of the site's History and Corrections. */
  function historyOf(claimId) {
    const rows = db.prepare('SELECT id, status, confirmed_at, note_en, snapshot FROM publications WHERE claim_id = ? ORDER BY id').all(claimId);
    return rows.map((r, i) => {
      const before = rows[i - 1];
      const v = r.status === 'published' ? JSON.parse(r.snapshot).verdict.verdict : null;
      const was = before?.status === 'published' ? JSON.parse(before.snapshot).verdict.verdict : null;
      const kind = r.status === 'withdrawn' ? 'withdrawn' : i === 0 ? 'first' : before.status === 'withdrawn' ? 'again' : was !== v ? 'changed' : 'same';
      return { id: r.id, date: r.confirmed_at.slice(0, 10), kind, verdict: v, was, note: r.note_en };
    });
  }

  function adminItem(claimId, actions) {
    const newest = newestEntry(claimId);
    if (!newest) return null;
    const history = historyOf(claimId);
    const snap = JSON.parse(newest.snapshot);
    const unconfirmed = hasUnconfirmedChanges(db, claimId);
    const workspaceNow = unconfirmed ? db.prepare('SELECT snapshot FROM publishable WHERE claim_id = ?').get(claimId)?.snapshot ?? null : null;
    const claim = claimRow(claimId);
    const hold = claim ? heldSince(actions, claim.subject_id) : null;
    return {
      id: claimId, entry: newest.id, status: newest.status, since: newest.confirmed_at.slice(0, 10), firstPublished: history[0].date, history, snap,
      notes: newest.status === 'withdrawn' ? { fr: newest.note_fr, en: newest.note_en } : null,
      changed: unconfirmed ? (workspaceNow ? snapshotDiff(newest.snapshot, workspaceNow) : ['the workspace no longer passes the publication checks']) : [],
      reopened: !!liveReopen(actions, claimId, newest), held: hold ? { since: String(hold.at).slice(0, 10), subject: claim.subject_id } : null,
      row: itemRow(claimId, actions),
    };
  }

  function adminSubject(subjectId, actions) {
    if (!subjectRow(subjectId)) return null;
    const ids = db.prepare("SELECT claim_id AS id FROM current_publications WHERE json_extract(snapshot, '$.subject.id') = ? ORDER BY claim_id").all(subjectId);
    // Review 1: the reopens a subject withdrawal would end, so the founder sees them go.
    const reopened = ids.map((r) => r.id).filter((id) => liveReopen(actions, id));
    const published = publishedOf(subjectId).map((r) => {
      const s = JSON.parse(r.snapshot);
      return { id: r.claim_id, entry: r.entry, verdict: s.verdict.verdict, quote: s.claim.quote_original, lang: s.claim.lang };
    });
    return { ...subjectSummary(subjectId, actions), items: ids.map((r) => itemRow(r.id, actions)), dryRun: published, reopened };
  }

  /** A1: the reopened items, the held subjects and the last 20 admin steps (a subject withdrawal is one line). */
  function adminHome(actions) {
    const reopened = [...actions.reopens.keys()].filter((id) => liveReopen(actions, id)).map((id) => itemRow(id, actions));
    const held = [...actions.holds.keys()].filter((id) => heldSince(actions, id)).map((id) => subjectSummary(id, actions));
    const inLedger = (id, claimId) => !!db.prepare("SELECT 1 FROM publications WHERE id = ? AND claim_id = ? AND status = 'withdrawn'").get(id, claimId);
    const recent = [];
    const batches = new Map();
    for (const e of [...actions.effective].reverse()) {
      if (e.queue !== 'admin' || e.action === 'hold_subject') continue;
      const when = String(e.at).slice(0, 16).replace('T', ' ');
      if (e.action === 'withdraw' && e.scope === 'subject') {
        let b = batches.get(e.batch);
        if (!b) {
          b = { at: when, text: `Withdrew ${e.of} items of ${subjectRow(e.subject_id)?.name ?? `subject #${e.subject_id}`}`, note: e.note_fr, items: [], missing: false };
          batches.set(e.batch, b);
          recent.push(b);
        }
        b.items.push(e.claim_id);
        b.missing ||= !inLedger(e.publication_id, e.claim_id);
        continue;
      }
      const name = (id) => subjectRow(id)?.name ?? `subject #${id}`;
      const text = e.action === 'reopen' ? `Reopened item #${e.claim_id}` : e.action === 'withdraw' ? `Withdrew item #${e.claim_id}`
        : e.action === 'release_subject' ? `Released the hold on ${name(e.subject_id)}` : `${e.action} ${e.item ?? ''}`;
      recent.push({ at: when, text, note: e.action === 'withdraw' ? e.note_fr : e.action === 'release_subject' ? e.note : null, missing: e.action === 'withdraw' && !inLedger(e.publication_id, e.claim_id) });
    }
    for (const b of recent) if (b.items) b.items.sort((x, y) => x - y);
    return { reopened, held, recent: recent.slice(0, 20) };
  }

  /** The public reasons of a withdrawal: both languages, and not one text pasted into both (desk-admin §5). */
  function publicNotes(noteFr, noteEn) {
    if (!deskFilled(noteFr) || !deskFilled(noteEn)) throw new DeskError('write the public reason in French and in English');
    if (noteFr.trim() === noteEn.trim()) throw new DeskError('the French and English reasons are the same text; write each in its own language');
    if (/\{n\}/.test(noteFr + noteEn)) throw new DeskError('fill in the number of the item it repeats');
    return { noteFr: noteFr.trim(), noteEn: noteEn.trim() };
  }
  function checkPreset(preset, max) {
    const p = Number(preset);
    if (!Number.isInteger(p) || p < 1 || p > max) throw new DeskError(`choose a reason, 1 to ${max}`);
    return p;
  }
  function checkShownEntry(claimId, entry) {
    const newest = newestEntry(claimId);
    if (!newest) throw new DeskError(`item #${claimId} was never published; it is in the Verdicts queue`);
    if (Number(entry) !== newest.id) throw new DeskError(`The public record of item #${claimId} changed since this page was shown; reload and look again`);
    return newest;
  }

  /** R in A2 (§4, §7): back into the verdict queue, to be corrected and confirmed again, or published again. */
  function adminReopen({ item, entry }) {
    requireFounder();
    const claimId = claimIdOf(item);
    const current = checkShownEntry(claimId, entry);
    const entries = readActions(logPath);
    const actions = deskActions(entries);
    const claim = claimRow(claimId);
    const hold = heldSince(actions, claim.subject_id);
    if (hold) throw new DeskError(heldMessage(claim.subject_id, hold));
    const next = `/verdicts?item=c${claimId}`;
    const live = liveReopen(actions, claimId, current);
    const sentBack = actions.last.get(`verdict|c${claimId}`);
    // A send-back after the reopen hides the item; R again is a new reopen, not "already reopened" (review 2).
    const hidden = live && sentBack?.action === 'send_back' && actions.order.get(sentBack.id) > actions.order.get(live.id);
    if (live && !hidden) return { toast: `Item #${claimId} is already reopened.`, next };
    if (!scan(entries).byClaim.has(claimId)) {
      throw new DeskError(`Item #${claimId} has no evidence pack among the folders this desk was started with. Start the desk with --packs <its pack folder>.`);
    }
    undoStack.push(log({ queue: 'admin', item: `c${claimId}`, action: 'reopen', claim_id: claimId, publication_id: current.id }));
    return { toast: `Item #${claimId} reopened ${current.status === 'withdrawn' ? 'to publish again' : 'for correction'}. Z to undo`, next };
  }

  /** "Cancel reopen" in A1: the same undo line Z writes, for a reopen that is not the last step. */
  function adminCancelReopen({ item }) {
    requireFounder();
    const claimId = claimIdOf(item);
    const live = liveReopen(deskActions(), claimId);
    if (!live) throw new DeskError(`item #${claimId} is not reopened`);
    log({ queue: 'admin', item: live.item, action: 'undo', undoes: live.id, claim_id: claimId });
    const i = undoStack.findIndex((x) => x.id === live.id);
    if (i >= 0) undoStack.splice(i, 1);
    return { toast: `Reopen of item #${claimId} cancelled; edits made meanwhile stay in the workspace, not public.`, next: '/admin' };
  }

  /** A3 (§5): one withdrawn row with both reasons, and its log line, in one transaction. */
  function adminWithdrawItem({ item, entry, preset, repeats, note_fr: noteFr, note_en: noteEn, seconds }) {
    requireFounder();
    seconds = cleanSeconds(seconds);
    const claimId = claimIdOf(item);
    const current = checkShownEntry(claimId, entry);
    if (current.status !== 'published') throw new DeskError(`item #${claimId} is not public now: there is nothing to withdraw`);
    const p = checkPreset(preset, 4);
    let repeatsId = null;
    if (p === 2) {
      repeatsId = Number(repeats);
      if (repeatsId === claimId) throw new DeskError('an item cannot repeat itself');
      if (!Number.isInteger(repeatsId) || newestEntry(repeatsId)?.status !== 'published') throw new DeskError(`Item ${String(repeats ?? '')} is not published`);
    }
    const notes = publicNotes(noteFr, noteEn);
    const id = inTransaction(db, () => {
      const pubId = withdraw(db, claimId, 'founder', notes);
      appendActions(logPath, [{
        by: actor, queue: 'admin', item: `c${claimId}`, action: 'withdraw', scope: 'item', claim_id: claimId, quote_sha256: claimQuoteSha(claimRow(claimId)),
        publication_id: pubId, withdrew: current.id, preset: p, ...(repeatsId !== null && { repeats: repeatsId }), note_fr: notes.noteFr, note_en: notes.noteEn, seconds,
      }], now());
      return pubId;
    });
    undoStack.push({ action: 'withdraw', what: `item #${claimId}` });
    return {
      toast: `Item #${claimId} withdrawn (ledger entry #${id}). It disappears from lists at the next site build; its page keeps the notice and the reason.`,
      next: `/admin?item=c${claimId}`,
    };
  }

  /** A5 (§6): every published item of a subject, exactly the list the dry run showed, then the hold; all or nothing. */
  function adminWithdrawSubject({ subject, list, count, preset, note_fr: noteFr, note_en: noteEn, seconds }) {
    requireFounder();
    seconds = cleanSeconds(seconds);
    const subjectId = Number(subject);
    const s = subjectRow(subjectId);
    if (!s) throw new DeskError('unknown subject');
    const rows = publishedOf(subjectId);
    const listed = rows.map((r) => [r.claim_id, r.entry]);
    const shown = Array.isArray(list) ? list.map((x) => [claimIdOf(x?.item), Number(x?.entry)]).sort((a, b) => a[0] - b[0]) : null;
    if (!shown || JSON.stringify(shown) !== JSON.stringify(listed)) throw new DeskError('The list changed since the dry run: reload and look again');
    if (listed.length === 0) throw new DeskError(`${s.name} has nothing published to withdraw`);
    // The hold and the queue go by the workspace subject; both must be this one, or the hold would miss the item (review 3).
    for (const r of rows) {
      if (r.workspace_subject === subjectId) continue;
      const other = subjectRow(r.workspace_subject)?.name ?? `subject #${r.workspace_subject}`;
      throw new DeskError(`item #${r.claim_id} belongs to ${other} in the workspace but to ${s.name} in its public version; confirm it again or correct the workspace first`);
    }
    if (Number(count) !== listed.length) throw new DeskError(`type the number of items to withdraw (${listed.length}) to arm the button`);
    const p = checkPreset(preset, 3);
    const notes = publicNotes(noteFr, noteEn);
    const batch = randomUUID();
    const share = seconds === null ? null : Math.round(seconds / listed.length);
    const written = inTransaction(db, () => {
      const lines = listed.map(([claimId, was]) => {
        const pubId = withdraw(db, claimId, 'founder', notes);
        return {
          by: actor, queue: 'admin', item: `c${claimId}`, action: 'withdraw', scope: 'subject', subject_id: subjectId, batch, of: listed.length, claim_id: claimId,
          quote_sha256: claimQuoteSha(claimRow(claimId)), publication_id: pubId, withdrew: was, preset: p, note_fr: notes.noteFr, note_en: notes.noteEn, seconds: share,
        };
      });
      // Written once every row is in, in one append: a refused row leaves neither rows nor lines (acceptance check 3).
      appendActions(logPath, [...lines, { by: actor, queue: 'admin', item: `s${subjectId}`, action: 'hold_subject', subject_id: subjectId, batch }], now());
      return lines.length;
    });
    undoStack.push({ action: 'withdraw', what: `${written} items of ${s.name}` });
    return {
      toast: `Withdrew ${written} items of ${s.name}, one ledger entry each. They disappear from lists at the next site build; each page keeps the notice and the reason. ${s.name} is held.`,
      next: `/admin?subject=${subjectId}`,
    };
  }

  /** Release hold… (§6.5): one internal sentence, logged; never public. */
  function adminRelease({ subject, note }) {
    requireFounder();
    const subjectId = Number(subject);
    if (!heldSince(deskActions(), subjectId)) throw new DeskError('this subject is not held');
    if (!deskFilled(note)) throw new DeskError('write one sentence on why the hold is released (internal, not public)');
    const name = subjectRow(subjectId)?.name ?? `subject #${subjectId}`;
    log({ queue: 'admin', item: `s${subjectId}`, action: 'release_subject', subject_id: subjectId, note: note.trim() });
    undoStack.push({ action: 'release_subject', what: name });
    return { toast: `Released the hold on ${name}; its items can be confirmed again.`, next: `/admin?subject=${subjectId}` };
  }

  function adminAction(body) {
    const a = String(body.action ?? '');
    if (a === 'reopen') return adminReopen(body);
    if (a === 'cancel_reopen') return adminCancelReopen(body);
    if (a === 'withdraw') return adminWithdrawItem(body);
    if (a === 'withdraw_subject') return adminWithdrawSubject(body);
    if (a === 'release_subject') return adminRelease(body);
    throw new DeskError(`unknown admin action ${a}`);
  }

  function adminPage({ q = null, item = null, subject = null } = {}) {
    const actions = deskActions();
    const common = {
      today: today(), counts: { candidates: candidateQueue().items.length, verdicts: verdictQueue().items.length },
      toast: toast?.queue === 'admin' ? toast.text : null, date: localDate(now()), standard: loadStandard(),
    };
    if (item !== null) {
      const id = /^c?(\d+)$/.exec(item)?.[1];
      return renderAdminPage({ ...common, view: 'item', itemId: id ?? item, item: id ? adminItem(Number(id), actions) : null });
    }
    if (subject !== null) {
      const id = Number(subject);
      return renderAdminPage({ ...common, view: 'subject', subjectId: subject, subject: Number.isInteger(id) ? adminSubject(id, actions) : null });
    }
    return renderAdminPage({ ...common, view: 'home', search: adminSearch(q, actions), q, ...adminHome(actions) });
  }

  // ------------------------------------------------ today

  function today() {
    const day = localDate(now());
    const { effective } = actionState(readActions(logPath));
    const todays = effective.filter((e) => typeof e.at === 'string' && e.at.slice(0, 10) === day);
    const count = (...actions) => todays.filter((e) => actions.includes(e.action)).length;
    const pubs = db.prepare("SELECT confirmed_at, review_seconds FROM publications WHERE status = 'published'").all()
      .filter((r) => localDate(new Date(r.confirmed_at)) === day);
    const candSecs = todays.filter((e) => e.queue === 'candidate' && e.by === 'founder' && Number.isFinite(e.seconds)).map((e) => e.seconds);
    const verdSecs = [
      ...todays.filter((e) => e.queue === 'verdict' && e.action !== 'confirm' && Number.isFinite(e.seconds)).map((e) => e.seconds),
      ...pubs.filter((r) => r.review_seconds !== null).map((r) => r.review_seconds),
    ];
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    const avg = (a) => (a.length ? Math.round(sum(a) / a.length) : null);
    return {
      autoAccepted: count('auto_accept'), accepted: count('accept', 'accept_with_fixes'), rejected: count('reject'),
      confirmed: pubs.length, rejectedClaims: count('reject_claim'), sentBack: count('send_back'),
      minutes: Math.round((sum(candSecs) + sum(verdSecs)) / 60), candidateAvg: avg(candSecs), verdictAvg: avg(verdSecs),
    };
  }

  // ------------------------------------------------ pages

  /** Called before every write: clears the last toast. */
  function beginWrite() {
    toast = null;
  }

  function candidatePage(wanted) {
    const q = candidateQueue();
    const vq = verdictQueue();
    const chosen = q.items.find((x) => x.id === wanted) ?? q.items[0] ?? null;
    const view = chosen ? candidateView(chosen) : null;
    const sameSource = view ? q.items.filter((x) => x.file.source.id === view.source.id) : [];
    return renderCandidatePage({
      today: today(), counts: { candidates: q.items.length, verdicts: vq.items.length }, toast: toast?.queue === 'candidate' ? toast.text : null,
      view, files: q.files, reviewMissing: !!q.reviewMissing, byId: q.byId ?? new Map(),
      position: view ? { n: sameSource.indexOf(chosen) + 1, of: sameSource.length } : null,
      onlySkipped: q.items.length > 0 && q.items.every((x) => x.skippedAt),
    });
  }

  /** The batches (pack folders, in the desk's order, then the vague and hedged items) with their counts. */
  function batchesOf(items) {
    const names = [...new Set(packDirs.map((d) => batchKey(d)))];
    if (items.some((x) => x.batch === DIRECT_BATCH)) names.push(DIRECT_BATCH);
    for (const x of items) if (!names.includes(x.batch)) names.push(x.batch);
    return names.map((name) => {
      const inBatch = items.filter((x) => x.batch === name);
      return { name, waiting: inBatch.length, unanimous: inBatch.filter((x) => x.oneClick).length, confirmable: inBatch.filter((x) => x.canConfirm).length };
    });
  }

  /**
   * @param {{ nonce?: boolean, batch?: string|null }} [o] nonce false for a page another site loaded: it cannot read the page,
   * so it gets no link nonce (Fable re-check F); batch: the batch picked (?batch=), kept for the next pages.
   */
  function verdictPage(wanted, { nonce = true, batch = null } = {}) {
    const vq = verdictQueue();
    const q = candidateQueue();
    const batches = batchesOf(vq.items);
    const known = (name) => (name && batches.some((b) => b.name === name) ? name : null);
    const wantedItem = vq.items.find((x) => x.id === wanted) ?? null;
    if (wantedItem) chosenBatch = wantedItem.batch;
    else if (known(batch)) chosenBatch = batch;
    // The default: the first batch with something C or the unanimous list can confirm, else the first with items waiting.
    const current = known(chosenBatch) ?? batches.find((b) => b.confirmable > 0)?.name ?? batches.find((b) => b.waiting > 0)?.name ?? batches[0]?.name ?? null;
    const inBatch = vq.items.filter((x) => x.batch === current);
    const oneByOne = inBatch.filter((x) => !x.oneClick);
    const chosen = wantedItem ?? oneByOne[0] ?? null;
    // The speaker as the views show it: the Latin name, then the native form (decision 0038).
    const speakerOf = (claim) => {
      const s = db.prepare('SELECT name, name_native, country FROM subjects WHERE id = ?').get(claim.subject_id);
      return { speaker: s?.name ?? `person #${claim.subject_id}`, speakerNative: s?.name_native ?? null, speakerCountry: s?.country ?? null };
    };
    const unanimous = inBatch.filter((x) => x.oneClick).map((x) => ({
      id: x.id, claimId: x.claimId, round: x.round, shown: x.shown, ...speakerOf(x.ws.claim), quote: x.ws.claim.quote_original,
      lang: x.ws.claim.lang, verdict: x.after.state.verdict.verdict, waived: x.waived,
    }));
    const line = (x) => ({ id: x.id, claimId: x.claimId, ...speakerOf(x.ws.claim), quote: x.ws.claim.quote_original, lang: x.ws.claim.lang });
    const groups = splitGroups().groups.filter((g) => g.batch === current).map((g) => ({
      id: g.id, majority: g.majority, minority: g.minority, agreed: g.agreed, needed: g.needed, ready: g.ready,
      samples: g.samples.map((m) => line(m.item)),
      rest: g.rest.map((m) => ({ ...line(m.item), round: m.item.round, shown: m.majority.shown, minority: m.minority.map((v) => ({ provider: v.provider, verdict: v.verdict, reasoning: v.reasoning })) })),
    }));
    const subject = chosen ? db.prepare('SELECT * FROM subjects WHERE id = ?').get(chosen.ws.claim.subject_id) : null;
    const origin = chosen ? sourceRow(chosen.ws.claim.source_id) : null;
    const sources = new Map();
    if (chosen?.p) for (const s of [...(chosen.p.pack.sources ?? []), ...(chosen.p.pack.considered_not_used ?? [])]) {
      const row = sourceRow(s.source_id);
      if (row) sources.set(row.id, row);
    }
    const at = chosen ? oneByOne.indexOf(chosen) : -1;
    return renderVerdictPage({
      today: today(), counts: { candidates: q.items.length, verdicts: vq.items.length }, toast: toast?.queue === 'verdict' ? toast.text : null,
      view: chosen, subject, origin, sources, originUnits: chosen && (chosen.entered === 'auto' || chosen.direct) && origin ? unitsOf(origin) : null,
      viewNonce: chosen && nonce ? newViewNonce(chosen.claimId, chosen.round) : null, standard: loadStandard(),
      position: at >= 0 ? { n: at + 1, of: oneByOne.length } : null, unlinked: vq.unlinked,
      onlySkipped: oneByOne.length > 0 && oneByOne.every((x) => x.skippedAt),
      batches, batch: current, unanimous, groups, phone: phonePublished(),
    });
  }

  // ------------------------------------------------ Fable review of PR 1, P1-4: what the phone published

  /**
   * The ledger entries written from the review page (decision 0037 point 6) since the founder last said "Seen" at the
   * desk, oldest first. His "Seen" names the last entry he was shown, so an entry written after the page was made is
   * never acknowledged unseen. An audit trail he reads, not a proof of who clicked (decision 0037, objections).
   */
  function phonePublished(entries = readActions(logPath)) {
    const { effective } = actionState(entries);
    const ack = effective.findLast((e) => e.action === 'seen_phone_publications');
    const after = ack ? Math.max(effective.findIndex((e) => e.id === ack.through), effective.indexOf(ack)) : -1;
    return effective.slice(after + 1).filter((e) => e.via === 'review-page' && e.action === 'confirm' && Number.isInteger(e.publication_id)).map((e) => {
      const pub = db.prepare('SELECT snapshot FROM publications WHERE id = ?').get(e.publication_id);
      const snap = pub ? JSON.parse(pub.snapshot) : null;
      const subject = snap ? db.prepare('SELECT name, name_native, country FROM subjects WHERE id = ?').get(snap.subject.id) : null;
      return {
        id: e.id, item: e.item, claimId: e.claim_id, publicationId: e.publication_id, verdict: snap?.verdict.verdict ?? null,
        speaker: subject?.name ?? null, speakerNative: subject?.name_native ?? null, speakerCountry: subject?.country ?? null,
        clickedAt: e.clicked_at ?? null, at: e.at, majorityBatch: e.majority_batch === true,
      };
    });
  }
  function phoneSeen(through) {
    const list = phonePublished();
    if (list.length === 0) throw new DeskError('nothing new was published from the phone');
    if (through !== list.at(-1).id) throw new DeskError('more items were published from the phone since this page was shown; look at the list again');
    log({ queue: 'admin', item: 'phone', action: 'seen_phone_publications', through, count: list.length });
    return `Seen: ${list.length} item${list.length === 1 ? '' : 's'} published from the phone.`;
  }

  return {
    phonePublished: () => phonePublished(), phoneSeen,
    candidateQueue, candidateView: (id) => findCandidate(id), verdictQueue, verdictView: (id) => findVerdict(id),
    candidateAction, verdictAction, confirmUnanimous, splitGroups, adoptAndConfirm, publishRestByMajority, pageServed, checkNotTooSoon, undo, today, candidatePage, verdictPage,
    adminAction, adminPage, adminSearch: (q) => adminSearch(q, deskActions()),
    setToast: (text, queue) => { toast = text ? { text, queue } : null; },
    beginWrite,
    markOpened,
    sourceRow,
  };
}

// Decision 0037 point 6: what a review-page answer adds to the log lines it causes; nothing else passes.
function metaFields(meta) {
  const out = {};
  if (!meta || typeof meta !== 'object') return out;
  if (meta.via === 'review-page') out.via = 'review-page';
  if (typeof meta.clicked_at === 'string') out.clicked_at = meta.clicked_at;
  if (typeof meta.answer_id === 'string') out.answer_id = meta.answer_id;
  // A choice from the review page names the raw export it was read from and the time its document was saved
  // (Codex review of PR 1, P0); without both it is not written.
  if (out.via === 'review-page') {
    if (typeof meta.export_sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(meta.export_sha256) || typeof meta.updated_at !== 'string') {
      throw new DeskError('a review-page choice must come from a raw export (export_sha256 and updated_at); nothing was written');
    }
    out.export_sha256 = meta.export_sha256;
    out.updated_at = meta.updated_at;
  }
  if (meta.majority_batch === true) out.majority_batch = true;
  return out;
}

function checkReason(reason, note, { needsNote }) {
  const r = Number(reason);
  if (![1, 2, 3, 4].includes(r)) throw new DeskError('choose a reason, 1 to 4');
  if (needsNote.includes(r) && !filled(note)) throw new DeskError(`reason ${r} needs a sentence`);
  return r;
}

// ---------------------------------------------------------------- auto-import

/**
 * Inserts every candidate of one file that the review did not flag and that passes the
 * verbatim check and the candidate rules, logging each as auto_accept (by: program).
 * The file's subject_id is used; `subject` fills it in (and is written into the file) when absent.
 */
export function autoImport(db, candidatesPath, { subject = null, reviewPath, logPath = DEFAULT_LOG_PATH, evidenceDir = DEFAULT_EVIDENCE_DIR, textDir = DEFAULT_TEXT_DIR, now = () => new Date() } = {}) {
  const opts = { evidenceDir, textDir };
  const raw = JSON.parse(readFileSync(candidatesPath, 'utf8'));
  if (subject !== null && raw.subject_id !== undefined && raw.subject_id !== null && raw.subject_id !== subject) {
    throw new Error(`the file says subject ${raw.subject_id}, but --subject ${subject} was given; refusing`);
  }
  const subjectId = raw.subject_id ?? subject;
  if (!Number.isInteger(subjectId)) throw new Error('no speaker: the file has no subject_id; give --subject <subjects.id>');
  if (!reviewPath || !existsSync(reviewPath)) throw new Error('no review file: unflagged means "reviewed and not flagged", so a review is needed');
  const review = JSON.parse(readFileSync(reviewPath, 'utf8'));
  const name = basename(candidatesPath);
  if (!(review.inputs ?? []).includes(name)) throw new Error(`${name} is not among the inputs of ${basename(reviewPath)}; it has not been reviewed`);
  const { problems, record } = checkCandidatesFile(db, { ...raw, subject_id: subjectId }, opts);
  if (problems.length > 0) throw new Error(`the candidates file does not pass its checks: ${problems.join('; ')}`);
  const source = db.prepare('SELECT * FROM sources WHERE id = ?').get(raw.source.id);
  if (!source.published_on) throw new Error(`source ${source.id} has no publication date, so said_on cannot be filled in`);
  if (raw.subject_id === undefined || raw.subject_id === null) writeJsonAtomic(candidatesPath, { ...raw, subject_id: subjectId });

  const byKey = new Map((review.candidates ?? []).map((e) => [candidateKey(e.source_file, e.quote_original), e]));
  const { last } = actionState(readActions(logPath));
  const result = { imported: [], flagged: [], failed: [], already: [] };
  for (const c of record.candidates) {
    const id = candidateKey(name, c.quote_original);
    const label = candidateItemId(source.id, c.index);
    const entry = byKey.get(id);
    if (!entry || reviewFlagged(entry)) { result.flagged.push(label); continue; }
    if (!c.verbatim || c.problems.length > 0) { result.failed.push(label); continue; }
    const done = last.get(`candidate|${id}`);
    if ((done && CANDIDATE_DONE.has(done.action)) || claimInWorkspace(db, source.id, c)) { result.already.push(label); continue; }
    const row = claimRowOf(subjectId, source, c);
    inTransaction(db, () => {
      const claimId = insertClaim(db, row);
      appendAction(logPath, { by: 'program', queue: 'candidate', item: id, label, action: 'auto_accept', claim_id: claimId, source_file: name, row }, now());
      result.imported.push({ id: label, key: id, claimId });
    });
  }
  return result;
}

// ---------------------------------------------------------------- second-source (decision 0035 backfill)

/**
 * Links an existing claim to the second media report of its quote (claims.second_source_id; Fable review of PR 1,
 * P1-1), for the claims recorded before format 15 kept it. The same checks as at import (secondSourceProblems: a
 * statement in the database, another publisher, another file, archived here with its hash), one log line with the
 * reason. A published claim then shows "Changed, not confirmed" in Admin and is confirmed again there (snapshot shape 3).
 * @returns {string} what was done
 */
export function linkSecondSource(db, claimId, sourceId, { note, logPath = DEFAULT_LOG_PATH, evidenceDir = DEFAULT_EVIDENCE_DIR, now = () => new Date() } = {}) {
  if (!deskFilled(note)) throw new Error('say why with --note "<the candidates file or report that names this second report>"');
  const claim = db.prepare('SELECT id, source_id, second_source_id FROM claims WHERE id = ?').get(claimId);
  if (!claim) throw new Error(`there is no claim ${claimId}`);
  if (claim.second_source_id === sourceId) return `claim ${claimId} is already linked to source ${sourceId}; nothing to do`;
  if (claim.second_source_id !== null) throw new Error(`claim ${claimId} already has second source ${claim.second_source_id}; register a corrected claim instead of replacing it`);
  const origin = db.prepare('SELECT * FROM sources WHERE id = ?').get(claim.source_id);
  const problems = secondSourceProblems(db, { second_source_id: sourceId }, origin, { evidenceDir });
  if (problems.length > 0) throw new Error(`not linked: ${problems.join('; ')}`);
  inTransaction(db, () => {
    db.prepare('UPDATE claims SET second_source_id = ? WHERE id = ?').run(sourceId, claimId);
    appendAction(logPath, { by: 'coordinator', queue: 'admin', item: `c${claimId}`, action: 'link_second_source', claim_id: claimId, source_id: sourceId, was: null, note: note.trim() }, now());
  });
  return `claim ${claimId}: second report source ${sourceId} linked`;
}

// ---------------------------------------------------------------- HTTP

function securityHeaders(res) {
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
}

function send(res, status, type, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.end(body);
}
function sendJson(res, status, value) {
  send(res, status, 'application/json; charset=utf-8', JSON.stringify(value));
}

function tokenMatches(given, token) {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

function readBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) { reject(new DeskError('request too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const LOOPBACK = new Set(['127.0.0.1', '::ffff:127.0.0.1']);

/**
 * The request handler. `origin()` gives http://127.0.0.1:<port> once the server listens.
 * Exported for tests; use startDeskServer to run it.
 */
export function deskHandler(desk, { token, origin, evidenceDir = DEFAULT_EVIDENCE_DIR }) {
  return async (req, res) => {
    securityHeaders(res);
    try {
      const local = origin();
      if (!LOOPBACK.has(req.socket.remoteAddress)) return send(res, 403, 'text/plain; charset=utf-8', 'Refused: not from this machine.');
      if (req.headers.host !== local.slice('http://'.length)) return send(res, 421, 'text/plain; charset=utf-8', 'Refused: wrong Host.');
      const url = new URL(req.url, local);
      if (req.method === 'GET' || req.method === 'HEAD') return handleGet(desk, url, res, evidenceDir, req);
      if (req.method !== 'POST') return send(res, 405, 'text/plain; charset=utf-8', 'Method not allowed.');
      // Writes: exact Origin, the token, JSON only. No CORS headers are ever sent.
      if (req.headers.origin !== local) return sendJson(res, 403, { ok: false, error: 'Refused: wrong or missing Origin.' });
      if (!tokenMatches(req.headers['x-desk-token'], token)) return sendJson(res, 403, { ok: false, error: 'Refused: missing or wrong desk token. Open the address printed in the terminal.' });
      if (!String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) return sendJson(res, 415, { ok: false, error: 'Refused: JSON only.' });
      let body;
      try {
        body = JSON.parse((await readBody(req)) || '{}');
      } catch (error) {
        return sendJson(res, 400, { ok: false, error: error instanceof DeskError ? error.message : 'Body is not JSON.' });
      }
      return handlePost(desk, url.pathname, body ?? {}, res);
    } catch (error) {
      return sendJson(res, error instanceof DeskError ? 409 : 500, { ok: false, error: `${error.message} — nothing was written.` });
    }
  };
}

function handleGet(desk, url, res, evidenceDir, req) {
  const path = url.pathname;
  if (path === '/' || path === '/candidates') return send(res, 200, 'text/html; charset=utf-8', desk.candidatePage(url.searchParams.get('item')));
  if (path === '/verdicts') {
    // Another site's page load does not pick the batch either (it cannot read the page, but it could move the founder's view).
    const own = req.headers['sec-fetch-site'] !== 'cross-site';
    desk.pageServed();
    return send(res, 200, 'text/html; charset=utf-8', desk.verdictPage(url.searchParams.get('item'), { nonce: own, batch: own ? url.searchParams.get('batch') : null }));
  }
  if (path === '/admin') {
    // The 1-second guard of decision 0027 covers the two withdrawal writes too (desk-admin §2.6).
    desk.pageServed();
    const p = url.searchParams;
    return send(res, 200, 'text/html; charset=utf-8', desk.adminPage({ q: p.get('q'), item: p.get('item'), subject: p.get('subject') }));
  }
  if (Object.hasOwn(ASSETS, path)) {
    const [file, type] = ASSETS[path];
    return send(res, 200, type, readFileSync(file));
  }
  const m = /^\/original\/(\d+)$/.exec(path);
  if (m) {
    const source = desk.sourceRow(Number(m[1]));
    // A link from an item page carries that page's nonce: serving it counts as "opened in this item view" (decision 0012 A3).
    const view = url.searchParams.get('view');
    if (!source) return send(res, 404, 'text/plain; charset=utf-8', 'No such source.');
    const file = evidencePath(evidenceDir, source.sha256);
    if (!existsSync(file)) return send(res, 404, 'text/plain; charset=utf-8', `The archived file of source ${source.id} is missing.`);
    const bytes = readFileSync(file);
    if (sha256Of(bytes) !== source.sha256) return send(res, 409, 'text/plain; charset=utf-8', `The archived file of source ${source.id} does not match its hash.`);
    const pdf = source.media_type === 'application/pdf';
    // An archived page is someone else's content: no script, an opaque origin, so it can never reach the desk.
    // A PDF is downloaded, not shown, so no browser PDF viewer runs on the desk's origin.
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'none'");
    if (pdf) res.setHeader('Content-Disposition', `attachment; filename="source-${source.id}.pdf"`);
    const type = pdf ? 'application/pdf' : ['text/html', 'application/xhtml+xml'].includes(source.media_type) ? 'text/html; charset=utf-8'
      : source.media_type === 'application/json' ? 'application/json' : 'text/plain; charset=utf-8';
    send(res, 200, type, bytes);
    // Marked only once the file was served with its hash checked (Fable re-check E).
    if (view && req.headers['sec-fetch-site'] !== 'cross-site') desk.markOpened(view, source.id);
    return undefined;
  }
  return send(res, 404, 'text/plain; charset=utf-8', 'Not found.');
}

function handlePost(desk, path, body, res) {
  desk.beginWrite();
  const pageOf = (queue, item) => `/${queue === 'verdict' ? 'verdicts' : queue === 'admin' ? 'admin' : 'candidates'}${item ? `?item=${encodeURIComponent(item)}` : ''}`;
  if (path === '/api/admin') {
    // Same Origin, token and JSON rules as /api/action (checked above for every POST).
    if (['withdraw', 'withdraw_subject'].includes(body.action)) desk.checkNotTooSoon();
    const r = desk.adminAction(body);
    desk.setToast(r.toast, r.next.startsWith('/verdicts') ? 'verdict' : 'admin');
    return sendJson(res, 200, { ok: true, toast: r.toast, next: r.next });
  }
  if (path === '/api/action') {
    const queue = body.queue === 'verdict' ? 'verdict' : body.queue === 'candidate' ? 'candidate' : null;
    if (!queue) throw new DeskError('unknown queue');
    const args = { item: String(body.item ?? ''), action: String(body.action ?? ''), seconds: body.seconds ?? null, reason: body.reason, note: typeof body.note === 'string' ? body.note : null, fields: body.fields && typeof body.fields === 'object' ? body.fields : null, vote: body.vote, round: body.round, source: body.source, shown: typeof body.shown === 'string' ? body.shown : null };
    if (queue === 'verdict' && args.action === 'confirm') desk.checkNotTooSoon();
    const text = queue === 'candidate' ? desk.candidateAction(args) : desk.verdictAction(args);
    desk.setToast(text, queue);
    // Adopting or editing stays on the same item; everything else moves on.
    const stay = ['adopt', 'edit'].includes(args.action);
    return sendJson(res, 200, { ok: true, toast: text, next: pageOf(queue, stay ? args.item : null) });
  }
  if (path === '/api/confirm-unanimous') {
    // Decision 0027: the ticked lines of the unanimous list, each confirmed through the same path as C.
    if (!Array.isArray(body.items)) throw new DeskError('items must be a list');
    desk.checkNotTooSoon();
    const lines = body.items.map((x) => ({ item: String(x?.item ?? ''), round: x?.round ?? null, shown: typeof x?.shown === 'string' ? x.shown : null }));
    const unticked = Array.isArray(body.unticked) ? body.unticked.map((x) => String(x)) : [];
    const r = desk.confirmUnanimous(lines, body.seconds ?? null, unticked);
    desk.setToast(r.toast, 'verdict');
    return sendJson(res, 200, { ok: true, toast: r.toast, written: r.written, refused: r.refused, next: '/verdicts' });
  }
  if (path === '/api/majority-batch') {
    // Decision 0037: the rest of a group, each adopted from a majority juror and confirmed through the same path as C.
    if (!Array.isArray(body.items)) throw new DeskError('items must be a list');
    desk.checkNotTooSoon();
    const lines = body.items.map((x) => ({ item: String(x?.item ?? ''), round: x?.round ?? null, shown: typeof x?.shown === 'string' ? x.shown : null }));
    const unticked = Array.isArray(body.unticked) ? body.unticked.map((x) => String(x)) : [];
    const r = desk.publishRestByMajority({ group: String(body.group ?? ''), lines, unticked });
    desk.setToast(r.toast, 'verdict');
    return sendJson(res, 200, { ok: true, toast: r.toast, written: r.written, refused: r.refused, next: '/verdicts' });
  }
  if (path === '/api/phone-seen') {
    const text = desk.phoneSeen(String(body.through ?? ''));
    desk.setToast(text, 'verdict');
    return sendJson(res, 200, { ok: true, toast: text, next: '/verdicts' });
  }
  if (path === '/api/undo') {
    const r = desk.undo();
    desk.setToast(r.toast, r.queue);
    return sendJson(res, 200, { ok: true, toast: r.toast, next: pageOf(r.queue, r.item) });
  }
  return sendJson(res, 404, { ok: false, error: 'Not found.' });
}

/**
 * Starts the desk on 127.0.0.1. Tries `port`, then a random free port if it is taken.
 * @returns {Promise<{ server: import('node:http').Server, url: string, origin: string, token: string }>}
 */
export function startDeskServer(desk, { port = DEFAULT_PORT, token = randomBytes(32).toString('hex'), evidenceDir = DEFAULT_EVIDENCE_DIR } = {}) {
  let origin = null;
  const server = createServer(deskHandler(desk, { token, origin: () => origin, evidenceDir }));
  const listen = (p) => new Promise((ok, fail) => {
    const onError = (e) => { server.off('listening', onListen); fail(e); };
    const onListen = () => { server.off('error', onError); ok(); };
    server.once('error', onError);
    server.once('listening', onListen);
    server.listen(p, '127.0.0.1');
  });
  return listen(port).catch((e) => {
    if (e.code !== 'EADDRINUSE' || port === 0) throw e;
    return listen(0);
  }).then(() => {
    origin = `http://127.0.0.1:${server.address().port}`;
    return { server, origin, token, url: `${origin}/#token=${token}` };
  });
}

// ---------------------------------------------------------------- CLI

function latest(dir, re) {
  if (!existsSync(dir)) return null;
  const names = readdirSync(dir).filter((f) => re.test(f)).sort();
  return names.length ? join(dir, names.at(-1)) : null;
}

/** The desk's pack folders: those given, else every packs-* folder under data/candidates. */
export function defaultPackDirs(given) {
  return given?.map((d) => resolve(d))
    ?? (existsSync(DEFAULT_CANDIDATES_DIR) ? readdirSync(DEFAULT_CANDIDATES_DIR).filter((f) => /^packs-/.test(f)).map((f) => join(DEFAULT_CANDIDATES_DIR, f)) : []);
}
/** The desk's review file: the one given, else the newest review-*.json under data/candidates. */
export function defaultReviewPath(given) {
  return given ? resolve(given) : latest(DEFAULT_CANDIDATES_DIR, /^review-.*\.json$/);
}

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv, allowPositionals: true,
    options: {
      subject: { type: 'string' }, review: { type: 'string' }, packs: { type: 'string', multiple: true }, port: { type: 'string' },
      db: { type: 'string' }, log: { type: 'string' }, note: { type: 'string' },
    },
  });
  const reviewPath = defaultReviewPath(values.review);
  // --db and --log point the desk at another database and log (e.g. a copy for testing); default data/.
  const db = values.db ? openDatabase(resolve(values.db)) : openDatabase();
  const logPath = values.log ? resolve(values.log) : DEFAULT_LOG_PATH;
  if (positionals[0] === 'second-source') {
    try {
      const [claimId, sourceId] = positionals.slice(1, 3).map(Number);
      if (!Number.isInteger(claimId) || !Number.isInteger(sourceId)) {
        console.error('Usage: node src/desk.js second-source <claims.id> <sources.id> --note "<why>" [--db <database>] [--log <actions.jsonl>]');
        process.exitCode = 2;
        return;
      }
      console.log(linkSecondSource(db, claimId, sourceId, { note: values.note, logPath }));
    } finally {
      db.close();
    }
    return;
  }
  if (positionals[0] === 'auto-import') {
    try {
      const file = positionals[1];
      if (!file || !existsSync(file)) {
        console.error('Usage: node src/desk.js auto-import <candidates file> [--subject <subjects.id>] [--review <review file>] [--db <database>] [--log <actions.jsonl>]\n       node src/desk.js [--db <database>] [--log <actions.jsonl>] [--review <file>] [--packs <dir>]... [--port <n>]');
        process.exitCode = 2;
        return;
      }
      const subject = values.subject === undefined ? null : Number(values.subject);
      if (subject !== null && !Number.isInteger(subject)) throw new Error('--subject must be a subjects.id (an integer)');
      const r = autoImport(db, resolve(file), { subject, reviewPath, logPath });
      console.log(`Imported ${r.imported.length} into the workspace; ${r.flagged.length} flagged (desk queue A); ${r.failed.length} failed a check (desk queue A); ${r.already.length} already decided.`);
    } finally {
      db.close();
    }
    return;
  }
  const packDirs = defaultPackDirs(values.packs);
  const desk = createDesk({ db, reviewPath, packDirs, logPath });
  // Read and check every pack once before the address is printed, so the first page is as fast as the rest
  // (about 12 s for 500 packs on this machine; afterwards only changed files are read again).
  console.log('Reading the evidence packs and votes…');
  const started = Date.now();
  const { items } = desk.verdictQueue();
  desk.candidateQueue();
  console.log(`${items.length} verdict(s) waiting; ready in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
  const port = values.port === undefined ? DEFAULT_PORT : Number(values.port);
  const { url } = await startDeskServer(desk, { port });
  console.log('KANVERIFY review desk, on this machine only. Open this address (the part after # is a one-time token; it is never sent to the server in the URL; do not share it):');
  console.log(`  ${url}`);
  console.log(`Database: ${values.db ? resolve(values.db) : 'data/kanverify.db'}; log: ${logPath}; review file: ${reviewPath ?? '(none found)'}; pack folders: ${packDirs.length}. Ctrl+C stops the desk.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
