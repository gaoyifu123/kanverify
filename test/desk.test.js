// The review desk (src/desk.js): auto-import, queue A, queue B, undo, confirmation (at once, decision 0027),
// and the local server's refusals. Scratch databases and temporary folders only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { evidencePath, storeEvidenceBytes } from '../src/archive.js';
import { autoImport, candidateKey, claimQuoteSha, createDesk, evidenceOfVote, hasFigures, linkSecondSource, readActions, samplesNeeded, splitPattern, startDeskServer } from '../src/desk.js';
/** The newest ledger entry's id: what a confirmation just wrote. */
const lastPublicationId = (s) => s.db.prepare('SELECT max(id) AS id FROM publications').get().id;
import { blockerText, renderCandidatePage } from '../src/desk-view.js';
import { applyRawExport, parseRawExport, renderReviewPage, reviewPageData } from '../src/review-page.js';
import { buildSite } from '../src/site.js';
import { closeRound as closeRoundWith, judgeInputText, readRounds, roundsFileName, takeManualVote, voteContext } from '../src/jury.js';
import { publicationBlockers, withdraw } from '../src/ledger.js';
import { packPromptVersion, sha256Of } from '../src/pack.js';
import * as packModule from '../src/pack.js';
import { sameSessionProblem } from '../src/rules.js';
import { TEST_JURY, addClaim, addSource, addVerdict, freshDb, CODEX_VOTE_FACTS, claudeVoteRaw } from './helpers.js';

// The test jury (openai and anthropic on), not the real settings file.
const closeRound = (packPath, options = {}) => closeRoundWith(packPath, { jury: TEST_JURY, ...options });
const JURY_WITH_GEMINI = { ...TEST_JURY, members: { ...TEST_JURY.members, gemini: { channel: 'api', model: 'model-gemini' } } };

const ORIGIN_HTML = '<html><body><p>Préambule.</p><p>Nous ferons X avant 2027. Nous baisserons Y.</p><p>Nous continuerons Z.</p></body></html>';
const LAW_HTML = '<html><body><p>Article 1.</p><p>X est en vigueur depuis 2025.</p></body></html>';

const base = {
  lang: 'fr', type: 'promise', domain: 'economy', verifiability: 'measurable', deadline: '2022-12-31', deadline_basis: 'stated',
  criteria_fr: 'X est en vigueur.', criteria_en: 'X is in force.', speaker_role_fr: 'Candidat', speaker_role_en: 'Candidate',
  quote_fr: null, notes: null,
};
const CANDIDATES = [
  { ...base, quote_original: 'Nous ferons X avant 2027.', quote_en: 'We will do X before 2027.', unit: 2, locator: '§2' },
  { ...base, quote_original: 'Nous baisserons Y.', quote_en: 'We will lower Y.', unit: 2, locator: '§2' },
  { ...base, quote_original: 'Nous continuerons Z.', quote_en: 'We will continue Z.', unit: 3, locator: '§3' },
  { ...base, quote_original: 'Nous inventerons W.', quote_en: 'We will invent W.', unit: 3, locator: '§3' },
];

// Decision 0027 lists an item as unanimous when three named jurors agree; the test packs' third juror is Gemini.
const TEST_JURORS = ['openai', 'anthropic', 'gemini'];
function setup(t, { subjectInFile = true, pdfLaw = false, lawKind = 'law', jurors = TEST_JURORS } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'kv-desk-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const evidenceDir = join(dir, 'evidence');
  const textDir = join(dir, 'text');
  const candDir = join(dir, 'candidates');
  const packDir = join(dir, 'packs');
  for (const d of [textDir, candDir, packDir]) mkdirSync(d, { recursive: true });
  const db = freshDb();
  t.after(() => db.close());
  const store = (text) => storeEvidenceBytes(evidenceDir, Buffer.from(text)).sha256;
  const originSha = store(ORIGIN_HTML);
  const origin = addSource(db, 'platform', { sha256: originSha, media_type: 'text/html', title: 'Programme', published_on: '2022-03-17', url: 'https://example.org/p' });
  // The evidence: a web page by default; a PDF with its saved transcription when pdfLaw is set.
  const lawSha = store(pdfLaw ? '%PDF-1.4 loi' : LAW_HTML);
  const law = addSource(db, lawKind, { sha256: lawSha, media_type: pdfLaw ? 'application/pdf' : 'text/html', title: 'Loi', publisher: 'JO', url: 'https://example.org/l' });
  if (pdfLaw) {
    writeFileSync(join(textDir, `source-${law}-text.json`), JSON.stringify({
      source_id: law, sha256: lawSha, unit_kind: 'pdf_page', method: 'model-transcription', model: 'm', missing_units: [],
      units: [{ unit: 1, text: 'Article 1.' }, { unit: 2, text: 'X est en vigueur depuis 2025.' }],
    }));
  }
  const candName = 'source-1-test.json';
  const candPath = join(candDir, candName);
  writeFileSync(candPath, JSON.stringify({
    kind: 'kanverify-extraction-candidates', provider: 'anthropic', model: 'm', prompt_version: 'extract-0.3',
    ...(subjectInFile && { subject_id: 1 }), source: { id: origin, sha256: originSha }, candidates: CANDIDATES,
  }));
  const entry = (i, over = {}) => ({
    id: `s${origin}-${i}`, source_id: origin, source_file: candName, index: i, locator: CANDIDATES[i - 1].locator,
    quote_original: CANDIDATES[i - 1].quote_original, lang: 'fr', status: 'unique', duplicate_of: [], possible_duplicate_of: [],
    proposed_fixes: [], flags: [], needs_founder: false, ...over,
  });
  const reviewPath = join(candDir, 'review-test.json');
  writeFileSync(reviewPath, JSON.stringify({
    kind: 'kanverify-candidate-review', inputs: [candName],
    candidates: [
      entry(1, { flags: [{ kind: 'consistency_note', reason: 'info only' }] }),
      entry(2, { flags: [{ kind: 'not_a_promise', severity: 'high', reason: 'Lowering what? <b>no</b>' }] }),
      entry(3, { proposed_fixes: [{ field: 'domain', from: 'economy', to: 'tax', reason: 'Z is a tax.', needs_founder: false }] }),
      entry(4),
    ],
  }));
  const logPath = join(dir, 'desk', 'actions.jsonl');
  let clock = Date.parse('2026-11-22T10:00:00Z');
  const now = () => new Date(clock);
  const advance = (ms) => { clock += ms; };
  const opts = { evidenceDir, textDir, logPath, reviewPath, now };
  const desk = createDesk({ db, packDirs: [packDir], unanimousJurors: jurors, batchRoot: dir, ...opts });
  const key = (i) => candidateKey(candName, CANDIDATES[i - 1].quote_original);
  return { db, dir, desk, opts, origin, law, candPath, candName, reviewPath, logPath, packDir, advance, now, store, key, evidenceDir };
}

/** A pack for workspace claim `claimId` (candidate 1) and its votes; then the jury step closes the round, as tally does (close: false leaves it open). */
function writePack(s, verdicts = ['came_true', 'came_true'], { claim: claimOver = {}, cutSession = null, sessions = [], close = true, notUsed = [], made = '2026-11-22', textEn = true, excerptsBefore = [], stem = 'c1' } = {}) {
  const c = CANDIDATES[0];
  const law = s.db.prepare('SELECT * FROM sources WHERE id = ?').get(s.law);
  const where = law.media_type === 'application/pdf' ? { locator: 'p. 2', pdf_page: 2 } : { locator: '§2', pdf_page: null };
  const pack = {
    kind: 'kanverify-evidence-pack', format: 1, made_by: { role: 'evidence', channel: 'subscription', provider: 'anthropic', model: 'claude-opus-5-5' },
    claim: {
      key: 'C1', speaker: 'Test Subject', origin: { source_id: s.origin, title: 'Programme', published_on: '2022-03-17', locator: '§2' },
      ...Object.fromEntries(['quote_original', 'lang', 'quote_fr', 'quote_en', 'type', 'domain', 'verifiability', 'deadline', 'deadline_basis', 'criteria_fr', 'criteria_en', 'speaker_role_fr', 'speaker_role_en'].map((f) => [f, c[f]])),
      ...claimOver,
    },
    sources: [{ source_id: s.law, kind: law.kind, title: 'Loi', publisher: 'JO', published_on: '2025-01-01', url: 'https://example.org/l', lang: 'fr' }],
    // textEn: false is a pack as the pack prompt makes it (rule 6a: no translation); the translation step supplies it (D16).
    excerpts: [...excerptsBefore, { source_id: s.law, locator: where.locator, pdf_page: where.pdf_page, text: 'X est en vigueur depuis 2025.', ...(textEn && { text_en: 'X has been in force since 2025.' }) }],
    considered_not_used: notUsed, gaps: null,
    read: [{ source_id: s.law, units: 'all', not_read_why: null }],
    before_reading: { met: 'X in force', not_met: 'X not in force, or only in part' }, transcription_doubts: [],
  };
  // What node src/pack.js start writes: the program's header with its session.
  pack.header = {
    written_by: 'node src/pack.js start', started_at: '2026-11-22T09:00:00Z', prompt_version: packPromptVersion(),
    session: cutSession ?? 'pack-desk-test', given_sources: [s.law, ...notUsed.map((u) => u.source_id)], claim: JSON.parse(JSON.stringify(pack.claim)),
  };
  const bytes = Buffer.from(JSON.stringify(pack));
  const packPath = join(s.packDir, `${stem}.pack.json`);
  writeFileSync(packPath, bytes);
  writeFileSync(join(s.packDir, `${stem}.judge-input.md`), judgeInputText(pack, sha256Of(bytes), made));
  const ctx = voteContext(packPath, sha256Of(bytes));
  const members = [['anthropic', 'subscription', 'claude-cli'], ['openai', 'subscription', 'codex-cli'], ['gemini', 'api', 'api']];
  verdicts.forEach((verdict, i) => {
    const [provider, channel, via] = members[i];
    writeFileSync(join(s.packDir, `${stem}.vote-${provider}-${channel}.json`), JSON.stringify({
      kind: 'kanverify-vote', format: 1, claim: 'C1', pack_file: `${stem}.pack.json`, pack_sha256: sha256Of(bytes), provider, channel, via,
      model: `model-${provider}`, promptVersion: ctx.promptVersion, system_sha256: ctx.systemSha256, judge_input_made: made, verdict, rules_applied: ['EA-1', 'EV-1'],
      evidence: [{ source_id: s.law, excerpt: 'X est en vigueur depuis 2025.', locator: where.locator, pdf_page: where.pdf_page }],
      // A command-line Claude vote names its run as the adapter wrote it (review 9 F6); sessions[0] null leaves the session out.
      ...(via === 'claude-cli' ? {
        made_by: { role: 'judge', tool: 'claude-cli', tool_version: '2.1.330', ...((sessions[i] ?? sessions[i] === undefined) && { session: sessions[i] ?? 'claude-cli-desk-test' }) },
        model_requested: 'claude-opus-5-5', raw: claudeVoteRaw(),
      } : via === 'codex-cli' ? CODEX_VOTE_FACTS : sessions[i] && { made_by: { session: sessions[i] } }),
      reasoning: `reasoning ${i + 1}`, open_question_fr: null, open_question_en: null,
      summary_fr: `X est en vigueur (vote ${i + 1}).`, summary_en: `X is in force (vote ${i + 1}).`,
    }));
  });
  // Three votes: Gemini is on in the jury of that round too.
  if (close) closeRound(packPath, { now: () => new Date(Date.now()), jury: verdicts.length > 2 ? JURY_WITH_GEMINI : TEST_JURY });
  return packPath;
}
const packPathOf = (s) => join(s.packDir, 'c1.pack.json');

const claims = (db) => db.prepare('SELECT * FROM claims ORDER BY id').all();
/** The round the page shows for this item: adopt, edit and confirm must carry it. */
const roundOf = (s, id) => s.desk.verdictView(id).round;
/** The hash of what C would publish as the page shows it: C must carry it (D16 review 1). */
const shownOf = (s, id) => s.desk.verdictView(id).shown;
const importOne = (s) => autoImport(s.db, s.candPath, s.opts);

test('auto-import: only unflagged candidates that pass the verbatim check, logged as the program, once', (t) => {
  const s = setup(t);
  const r = importOne(s);
  assert.deepEqual(r.imported.map((x) => x.id), [`s${s.origin}-1`]);
  assert.deepEqual(r.flagged, [`s${s.origin}-2`, `s${s.origin}-3`]);
  assert.deepEqual(r.failed, [`s${s.origin}-4`]);
  const [row] = claims(s.db);
  assert.equal(row.subject_id, 1);
  assert.equal(row.said_on, '2022-03-17');
  assert.equal(row.source_locator, '§2');
  const log = readActions(s.logPath);
  assert.equal(log.length, 1);
  assert.equal(log[0].action, 'auto_accept');
  assert.equal(log[0].by, 'program');
  assert.equal(log[0].claim_id, row.id);
  // Running again inserts nothing.
  assert.equal(importOne(s).imported.length, 0);
  assert.equal(claims(s.db).length, 1);
});

test('auto-import: the speaker comes from the file or --subject, never two different ones; the file must have been reviewed', (t) => {
  const s = setup(t, { subjectInFile: false });
  assert.throws(() => importOne(s), /no speaker/);
  assert.throws(() => autoImport(s.db, s.candPath, { ...s.opts, subject: 99 }), /subject 99 is not in the database/);
  autoImport(s.db, s.candPath, { ...s.opts, subject: 1 });
  assert.equal(JSON.parse(readFileSync(s.candPath, 'utf8')).subject_id, 1, 'the speaker is written into the file');
  assert.throws(() => autoImport(s.db, s.candPath, { ...s.opts, subject: 2 }), /refusing/);
  writeFileSync(s.reviewPath, JSON.stringify({ kind: 'kanverify-candidate-review', inputs: ['other.json'], candidates: [] }));
  assert.throws(() => importOne(s), /has not been reviewed/);
});

/** The test candidates file again, candidate 1 with `over` (decision 0035: its second media report). */
function rewriteCandidates(s, over) {
  const raw = JSON.parse(readFileSync(s.candPath, 'utf8'));
  raw.candidates = raw.candidates.map((c, i) => (i === 0 ? { ...c, ...over } : c));
  writeFileSync(s.candPath, JSON.stringify(raw));
}

test('0035: auto-import refuses a two-media candidate whose second report is not archived, or is only named in a note', (t) => {
  const s = setup(t);
  const unarchived = addSource(s.db, 'statement', { publisher: 'Other Daily', url: 'https://example.org/second', sha256: 'c'.repeat(64), media_type: 'text/html' });
  rewriteCandidates(s, { second_source_id: unarchived });
  let r = importOne(s);
  assert.deepEqual(r.imported, []);
  assert.ok(r.failed.includes(`s${s.origin}-1`));
  assert.equal(claims(s.db).length, 0, 'nothing recorded');
  assert.match(s.desk.candidateQueue().items.find((x) => x.label === `s${s.origin}-1`).candidate.problems.join(), /archived file of second source \d+ is missing: archive it before the claim is recorded \(decision 0035\)/);
  // The second report only in a note, as the files of 11 Dec wrote it: refused too.
  rewriteCandidates(s, { second_source_id: null, note: `Second source (two-media rule, decision 0035): source ${unarchived}, https://example.org/second` });
  r = importOne(s);
  assert.deepEqual(r.imported, []);
  assert.equal(claims(s.db).length, 0);
  assert.equal(readActions(s.logPath).length, 0, 'nothing logged');
});

test('0035: a two-media candidate whose second report is archived is recorded with both reports linked', (t) => {
  const s = setup(t);
  const second = addSource(s.db, 'statement', { publisher: 'Other Daily', url: 'https://example.org/second', sha256: s.store('<html><body><p>Nous ferons X avant 2027.</p></body></html>'), media_type: 'text/html' });
  rewriteCandidates(s, { second_source_id: second });
  const r = importOne(s);
  assert.deepEqual(r.imported.map((x) => x.id), [`s${s.origin}-1`]);
  const [row] = claims(s.db);
  assert.deepEqual([row.source_id, row.second_source_id], [s.origin, second]);
  assert.equal(readActions(s.logPath)[0].row.second_source_id, second);
  // The same report as the origin's publisher is not a second one.
  const same = setup(t);
  const twin = addSource(same.db, 'statement', { url: 'https://example.org/twin', sha256: same.store('<p>twin</p>'), media_type: 'text/html' });
  rewriteCandidates(same, { second_source_id: twin });
  assert.deepEqual(importOne(same).imported, []);
  assert.match(same.desk.candidateQueue().items[0].candidate.problems.join(), /has the origin's publisher \(Example publisher\)/);
});

test('queue A: flagged and failing candidates; accept writes the claim, undo takes it back', (t) => {
  const s = setup(t);
  importOne(s);
  const ids = s.desk.candidateQueue().items.map((x) => x.label);
  assert.deepEqual(ids, [`s${s.origin}-2`, `s${s.origin}-3`, `s${s.origin}-4`], 'a consistency note alone does not queue s1-1');
  s.desk.candidateAction({ item: s.key(2), action: 'accept', seconds: 7 });
  const accepted = claims(s.db).find((c) => c.quote_original === 'Nous baisserons Y.');
  assert.equal(accepted.subject_id, 1);
  const entry = readActions(s.logPath).at(-1);
  assert.equal(entry.action, 'accept');
  assert.equal(entry.seconds, 7);
  assert.equal(entry.claim_id, accepted.id);
  assert.ok(!s.desk.candidateQueue().items.some((x) => x.id === s.key(2)));
  s.desk.undo();
  assert.ok(!claims(s.db).some((c) => c.quote_original === 'Nous baisserons Y.'));
  assert.equal(readActions(s.logPath).at(-1).undoes, entry.id);
  assert.ok(s.desk.candidateQueue().items.some((x) => x.id === s.key(2)), 'back in the queue');
});

test('queue A: undo refuses to delete a claim changed since it was accepted', (t) => {
  const s = setup(t);
  s.desk.candidateAction({ item: s.key(2), action: 'accept', seconds: 1 });
  s.db.prepare("UPDATE claims SET criteria_en = 'changed' WHERE quote_original = 'Nous baisserons Y.'").run();
  assert.throws(() => s.desk.undo(), /later changes/);
  assert.ok(claims(s.db).some((c) => c.quote_original === 'Nous baisserons Y.'));
});

test('queue A: a quote not in the source cannot be accepted, only edited; fixes are applied; reject and skip only log', (t) => {
  const s = setup(t);
  const bad = s.key(4);
  assert.equal(s.desk.candidateView(bad).canAccept, false);
  assert.throws(() => s.desk.candidateAction({ item: bad, action: 'accept', seconds: 1 }), /cannot accept/);
  assert.throws(() => s.desk.candidateAction({ item: bad, action: 'accept_edited', fields: { quote_original: 'Nous inventerons Z.' } }), /word for word/);
  assert.equal(claims(s.db).length, 0);
  s.desk.candidateAction({ item: bad, action: 'accept_edited', fields: { quote_original: 'Nous continuerons Z.', quote_en: 'We will continue Z.' }, seconds: 3 });
  assert.deepEqual(readActions(s.logPath).at(-1).edited, ['quote_original', 'quote_en']);
  assert.equal(claims(s.db)[0].quote_original, 'Nous continuerons Z.');

  const fixed = s.key(3);
  // The same quote is now in the workspace, so s-3 has left the queue; take the edited one back first.
  s.desk.undo();
  s.desk.candidateAction({ item: fixed, action: 'accept_with_fixes', seconds: 2 });
  assert.equal(claims(s.db)[0].domain, 'tax');
  assert.deepEqual(readActions(s.logPath).at(-1).fixes, ['domain']);

  const before = claims(s.db).length;
  s.desk.candidateAction({ item: s.key(2), action: 'skip', seconds: 1 });
  assert.equal(s.desk.candidateQueue().items.at(-1).id, s.key(2), 'skipped goes last');
  assert.throws(() => s.desk.candidateAction({ item: s.key(2), action: 'reject', reason: 4, note: '' }), /needs a sentence/);
  s.desk.candidateAction({ item: s.key(2), action: 'reject', reason: 2, seconds: 4 });
  assert.equal(claims(s.db).length, before, 'reject writes nothing to the database');
  assert.ok(!s.desk.candidateQueue().items.some((x) => x.id === s.key(2)));
  s.desk.undo();
  assert.ok(s.desk.candidateQueue().items.some((x) => x.id === s.key(2)), 'undo of a reject puts it back');
});

test('queue A: a candidates file without a speaker disables its candidates', (t) => {
  const s = setup(t, { subjectInFile: false });
  const v = s.desk.candidateView(s.key(2));
  assert.equal(v.canAccept, false);
  assert.equal(v.canEdit, false);
  assert.throws(() => s.desk.candidateAction({ item: s.key(2), action: 'accept' }), /subject_id is missing/);
});

test('queue B: confirm writes at once (decision 0027) and records review_seconds', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const [item] = s.desk.verdictQueue().items;
  assert.equal(item.preselect, 1, 'unanimous votes pre-select');
  assert.equal(item.canConfirm, true);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdicts').get().n, 0, 'pre-selection writes nothing');
  const html = s.desk.verdictPage(item.id);
  assert.match(html, /2 : 0 agree/);
  assert.match(html, /vote 1 pre-selected/);
  assert.match(html, /All checks pass/);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdicts').get().n, 0, 'rendering writes nothing');

  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id), seconds: 81 });
  const pub = s.db.prepare('SELECT * FROM publications WHERE id = ?').get(lastPublicationId(s));
  assert.equal(pub.review_seconds, 81);
  assert.equal(pub.confirmed_by, 'founder');
  const snap = JSON.parse(pub.snapshot);
  assert.equal(snap.verdict.decided_by, 'jury');
  assert.equal(snap.jury.length, 2, 'the valid votes are frozen into the ledger');
  assert.equal(snap.evidence[0].excerpt_en, 'X has been in force since 2025.');
  assert.throws(() => s.desk.undo(), /only be withdrawn/);
  assert.equal(s.desk.verdictQueue().items.length, 0, 'nothing left to confirm');
});

test('queue B: a claim changed after the page was shown is not confirmed; nothing is written', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const [item] = s.desk.verdictQueue().items;
  const shown = shownOf(s, item.id);
  s.db.prepare("UPDATE subjects SET name = 'Corrected Name'").run();
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown, seconds: 5 }), /page is out of date/);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM publications').get().n, 0);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdicts').get().n, 0, 'the pre-selected vote was not written either');
  assert.equal(s.desk.verdictQueue().items.length, 1, 'still in the queue');
});

test('queue B: on a split nothing is pre-selected; adopt and edit set decided_by; undo restores', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'partly_came_true']);
  let [item] = s.desk.verdictQueue().items;
  assert.equal(item.preselect, null);
  assert.equal(item.canConfirm, false);
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id) }), /cannot confirm/);
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'adopt', vote: 2, seconds: 10 });
  const v = () => s.db.prepare('SELECT * FROM verdicts').get();
  assert.equal(v().verdict, 'partly_came_true');
  assert.equal(v().decided_by, 'jury');
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdict_evidence').get().n, 1);
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.adopted, 2);
  assert.equal(item.canConfirm, true);
  // Text only: still the jury's.
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'edit', fields: { verdict: 'partly_came_true', summary_fr: 'Autre.', summary_en: 'Other.' } });
  assert.equal(v().decided_by, 'jury');
  // A different verdict: the founder's.
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'edit', fields: { verdict: 'came_true', summary_fr: 'Autre.', summary_en: 'Other.' } });
  assert.equal(v().decided_by, 'human');
  s.desk.undo();
  assert.equal(v().verdict, 'partly_came_true');
  assert.equal(v().decided_by, 'jury');
  s.desk.undo();
  s.desk.undo();
  assert.equal(v(), undefined, 'back to no verdict');
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes').get().n, 2, 'undo never removes votes: round 1 stays');
});

test('queue B: reject the claim saves everything first, undo restores it; published claims are refused', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  let [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'adopt', vote: 1 });
  [item] = s.desk.verdictQueue().items;
  assert.throws(() => s.desk.verdictAction({ item: item.id, action: 'reject_claim', reason: 3 }), /needs a sentence/);
  s.desk.verdictAction({ item: item.id, action: 'reject_claim', reason: 1, seconds: 9 });
  assert.equal(claims(s.db).length, 0);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes').get().n, 0);
  const entry = readActions(s.logPath).at(-1);
  assert.equal(entry.action, 'reject_claim');
  assert.equal(entry.removed.claim.quote_original, 'Nous ferons X avant 2027.');
  assert.equal(entry.removed.jury.length, 2);
  assert.equal(entry.removed.evidence.length, 1);
  s.desk.undo();
  const [back] = claims(s.db);
  assert.equal(back.quote_original, 'Nous ferons X avant 2027.');
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes WHERE claim_id = ?').get(back.id).n, 2);
  assert.equal(s.db.prepare('SELECT verdict FROM verdicts WHERE claim_id = ?').get(back.id).verdict, 'came_true');

  // Published once (even if withdrawn since): refused.
  [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id), seconds: 1 });
  withdraw(s.db, back.id, 'founder', { noteFr: 'Retiré.', noteEn: 'Withdrawn.' });
  // A withdrawn item is out of the queue (desk-admin §7), so X cannot reach it there either.
  assert.equal(s.desk.verdictQueue().items.length, 0);
  assert.throws(() => s.desk.verdictAction({ item: item.id, action: 'reject_claim', reason: 1 }), /was withdrawn/);
  assert.equal(claims(s.db).length, 1);
});

test('queue B: send back hides the item until its votes change', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const [item] = s.desk.verdictQueue().items;
  assert.throws(() => s.desk.verdictAction({ item: item.id, action: 'send_back', reason: 1, note: ' ' }), /needs a sentence/);
  s.desk.verdictAction({ item: item.id, action: 'send_back', reason: 1, note: 'Need the decree.', seconds: 30 });
  assert.equal(s.desk.verdictQueue().items.length, 0);
  writePack(s, ['came_true', 'came_true', 'came_true']);
  assert.equal(s.desk.verdictQueue().items.length, 1);
  const today = s.desk.today();
  assert.equal(today.sentBack, 1);
  assert.equal(today.autoAccepted, 1);
});

test('view: text from files is escaped', (t) => {
  const s = setup(t);
  const html = s.desk.candidatePage(s.key(2));
  assert.ok(html.includes('Lowering what? &lt;b&gt;no&lt;/b&gt;'));
  assert.ok(!html.includes('<b>no</b>'));
  assert.equal(typeof renderCandidatePage, 'function');
});

// ---------------------------------------------------------------- the server

function call(port, { method = 'GET', path = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    req.on('error', reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

test('server: 127.0.0.1 only; writes need the exact Host, Origin and token; no CORS', async (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const { server, origin, token, url } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.opts.evidenceDir });
  t.after(() => server.close());
  assert.equal(server.address().address, '127.0.0.1');
  assert.ok(url.includes(token));
  const port = server.address().port;
  const host = `127.0.0.1:${port}`;
  const json = (o) => JSON.stringify(o);
  const good = { Host: host, Origin: origin, 'X-Desk-Token': token, 'Content-Type': 'application/json' };
  const skip = json({ queue: 'verdict', item: s.desk.verdictQueue().items[0].id, action: 'skip', seconds: 1 });
  const post = (headers, body = skip) => call(port, { method: 'POST', path: '/api/action', headers, body });
  const logged = () => readActions(s.logPath).length;
  const n = logged();

  const page = await call(port, { path: '/verdicts', headers: { Host: host } });
  assert.equal(page.status, 200);
  assert.match(page.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(page.headers['access-control-allow-origin'], undefined);
  assert.ok(!page.body.includes(token), 'the token is never in a page');
  // DNS rebinding: a foreign Host is refused even for reading.
  assert.equal((await call(port, { path: '/verdicts', headers: { Host: `evil.example:${port}` } })).status, 421);

  const { 'X-Desk-Token': _t, ...noToken } = good;
  assert.equal((await post(noToken)).status, 403);
  assert.equal((await post({ ...good, 'X-Desk-Token': 'x'.repeat(64) })).status, 403);
  const { Origin: _o, ...noOrigin } = good;
  assert.equal((await post(noOrigin)).status, 403);
  assert.equal((await post({ ...good, Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post({ ...good, Origin: `http://localhost:${port}` })).status, 403);
  assert.equal((await post({ ...good, Host: `localhost:${port}` })).status, 421);
  assert.equal((await post({ ...good, 'Content-Type': 'text/plain' })).status, 415);
  const preflight = await call(port, { method: 'OPTIONS', path: '/api/action', headers: { Host: host, Origin: 'https://evil.example' } });
  assert.equal(preflight.headers['access-control-allow-origin'], undefined);
  assert.equal(logged(), n, 'no refused request wrote anything');

  const ok = await post(good);
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(ok.body).ok, true);
  assert.equal(logged(), n + 1);
});

test('server: C through HTTP writes at once; a stale page is refused and writes nothing', async (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const { server, origin, token } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.opts.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const headers = { Host: `127.0.0.1:${port}`, Origin: origin, 'X-Desk-Token': token, 'Content-Type': 'application/json' };
  const item = s.desk.verdictQueue().items[0].id;
  const stale = await call(port, { method: 'POST', path: '/api/action', headers, body: JSON.stringify({ queue: 'verdict', item, round: 1, shown: 'f'.repeat(64), action: 'confirm', seconds: 12 }) });
  assert.equal(stale.status, 409);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM publications').get().n, 0);
  const r = await call(port, { method: 'POST', path: '/api/action', headers, body: JSON.stringify({ queue: 'verdict', item, round: 1, shown: s.desk.verdictView(item).shown, action: 'confirm', seconds: 12 }) });
  assert.equal(r.status, 200);
  assert.match(JSON.parse(r.body).toast, /written to the ledger, entry #\d+ \(12 s\)/);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM publications').get().n, 1);
  assert.match((await call(port, { path: '/verdicts', headers: { Host: `127.0.0.1:${port}` } })).body, /written to the ledger, entry #\d+/, 'the toast stays for the next page');
});

test('server: an archived web page is served sandboxed, so it cannot reach the desk', async (t) => {
  const s = setup(t);
  const { server } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.opts.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const r = await call(port, { path: `/original/${s.origin}`, headers: { Host: `127.0.0.1:${port}` } });
  assert.equal(r.status, 200);
  assert.match(r.headers['content-security-policy'], /^sandbox/);
  assert.equal(r.body, ORIGIN_HTML);
});

// ---------------------------------------------------------------- after the first security review

test('review 2: the token travels in the URL fragment; / is served directly, without a redirect', async (t) => {
  const s = setup(t);
  const { server, origin, token, url } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.opts.evidenceDir });
  t.after(() => server.close());
  assert.equal(url, `${origin}/#token=${token}`);
  const port = server.address().port;
  const root = await call(port, { path: '/', headers: { Host: `127.0.0.1:${port}` } });
  assert.equal(root.status, 200);
  assert.equal(root.headers.location, undefined);
  assert.match(root.body, /KANVERIFY review desk/);
  // A token in the query string counts for nothing.
  const q = await call(port, { method: 'POST', path: `/api/undo?token=${token}`, headers: { Host: `127.0.0.1:${port}`, Origin: origin, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(q.status, 403);
});

test('review 3: the founder\'s verdict meets the judges\' rules, and every path to a verdict records the votes', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'partly_came_true']);
  const [item] = s.desk.verdictQueue().items;
  // Split, nothing adopted: an outcome verdict without evidence is refused, nothing is written.
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'edit', fields: { rules_applied: 'DL-4, EV-1', verdict: 'came_true', summary_fr: 'Fait.', summary_en: 'Done.' } }), /official document/);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdicts').get().n, 0);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes').get().n, 2, 'votes are recorded on first sight, before any decision (decision 9)');
  // Summary in one language only: refused as for a judge.
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'edit', fields: { rules_applied: 'DL-4, EV-1', verdict: 'to_evaluate', summary_fr: 'Manque.', open_question_fr: 'Quoi ?', open_question_en: 'What?' } }), /summary missing/);
  // A verdict that passes: written, and both valid votes are recorded although none was adopted.
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'edit', fields: { rules_applied: 'DL-4, EV-1', verdict: 'to_evaluate', summary_fr: 'Manque.', summary_en: 'Missing.', open_question_fr: 'Quoi ?', open_question_en: 'What?' } });
  assert.equal(s.db.prepare('SELECT decided_by FROM verdicts').get().decided_by, 'human');
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes WHERE round = 1').get().n, 2);
  // Before the deadline only came_true may be given: partly_came_true is refused even with evidence.
  s.db.prepare("UPDATE claims SET deadline = '2030-01-01'").run();
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'adopt', vote: 1 });
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'edit', fields: { rules_applied: 'DL-4, EV-1', verdict: 'partly_came_true', summary_fr: 'En partie.', summary_en: 'In part.' } }), /not reached/);
  // A verdict that breaks the rules outside the desk blocks C.
  s.db.prepare("UPDATE verdicts SET verdict = 'partly_came_true'").run();
  const again = s.desk.verdictQueue().items[0];
  assert.equal(again.canConfirm, false);
  assert.match(again.stops.join(), /rules every judge's vote must meet/);
});

test('review 4: decisions are keyed by file and quote, so reordering a candidates file keeps them', (t) => {
  const s = setup(t);
  s.desk.candidateAction({ item: s.key(2), action: 'reject', reason: 2, seconds: 1 });
  const record = JSON.parse(readFileSync(s.candPath, 'utf8'));
  record.candidates.reverse();
  writeFileSync(s.candPath, JSON.stringify(record));
  const q = s.desk.candidateQueue().items;
  assert.ok(!q.some((x) => x.candidate.quote_original === 'Nous baisserons Y.'), 'the rejection still applies');
  assert.ok(q.some((x) => x.candidate.quote_original === 'Nous continuerons Z.'));
  assert.equal(readActions(s.logPath).at(-1).item, s.key(2));
});

/** Appends a round line the way closeRound writes one, for a set of votes closeRound refuses (to test the desk's own guard). */
function forceRound(packPath, files, jury, extra = {}) {
  const dir = join(packPath, '..');
  const rounds = readRounds(packPath);
  const votes = files.map((file) => {
    const b = readFileSync(join(dir, file));
    return { file, sha256: sha256Of(b), text: b.toString('utf8') };
  });
  appendFileSync(roundsFileName(packPath), `${JSON.stringify({
    kind: 'kanverify-jury-round', format: 1, round: Math.max(0, ...rounds.map((r) => r.round)) + 1, claim: 'C1', pack_file: 'c1.pack.json',
    pack_sha256: sha256Of(readFileSync(packPath)), ...(jury && { jury }), votes, closed_at: new Date().toISOString(), ...extra,
  })}\n`);
}

test('F1: a round holds only the members that are on, records that jury, and the desk counts no one else', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'not_came_true'], { close: false });
  // Gemini voted earlier but is off now: its vote stays out of the round, which names the jury it was closed under.
  const r = closeRound(packPathOf(s));
  assert.deepEqual(r.closed.votes.map((v) => v.file), ['c1.vote-anthropic-subscription.json', 'c1.vote-openai-subscription.json']);
  assert.ok(r.leftOut.includes('c1.vote-gemini-api.json (gemini is off in the jury settings)'));
  assert.deepEqual(r.closed.jury, [
    // Channel and model from the votes in it, not from the settings (review 9 F5).
    { provider: 'openai', channel: 'subscription', model: 'model-openai' }, { provider: 'anthropic', channel: 'subscription', model: 'model-anthropic' },
  ]);
  assert.deepEqual(readRounds(packPathOf(s)).at(-1).jury, r.closed.jury);
  let [item] = s.desk.verdictQueue().items;
  assert.deepEqual(item.p.votes.map((v) => v.file), ['c1.vote-anthropic-subscription.json', 'c1.vote-openai-subscription.json']);
  // A round line naming that jury but listing the Gemini vote (written another way): the desk does not count it.
  forceRound(packPathOf(s), ['c1.vote-anthropic-subscription.json', 'c1.vote-gemini-api.json', 'c1.vote-openai-subscription.json'], r.closed.jury);
  [item] = s.desk.verdictQueue().items;
  const gemini = item.p.votes.find((v) => v.file === 'c1.vote-gemini-api.json');
  assert.equal(gemini.valid, false);
  assert.match(gemini.problems.join(), /gemini is not in the jury round 2 was closed under/);
  assert.equal(item.valid.length, 2);
});

test('review 9 F7: a round line of format 2 or later without its jury is not read', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const path = roundsFileName(packPathOf(s));
  const [closed] = readRounds(packPathOf(s));
  assert.equal(closed.format, 2);
  const { id: _id, jury: _jury, ...noJury } = closed;
  appendFileSync(path, `${JSON.stringify({ ...noJury, round: 2 })}\n`);
  appendFileSync(path, `${JSON.stringify({ ...noJury, round: 3, format: 3 })}\n`);
  // Format 1 only when format is exactly the number 1: a string "1" or "2", or no format, must name its jury too.
  const { format: _f, ...noFormat } = noJury;
  appendFileSync(path, `${JSON.stringify({ ...noJury, round: 5, format: '2' })}\n`);
  appendFileSync(path, `${JSON.stringify({ ...noJury, round: 6, format: '1' })}\n`);
  appendFileSync(path, `${JSON.stringify({ ...noFormat, round: 7 })}\n`);
  assert.deepEqual(readRounds(packPathOf(s)).map((r) => r.round), [1], 'format 2 and 3 lines, and lines without a numeric format 1, are skipped without a jury');
  // A format-1 line (before the jury was recorded) is still read, with the jury of that time.
  appendFileSync(path, `${JSON.stringify({ ...noJury, round: 4, format: 1 })}\n`);
  assert.deepEqual(readRounds(packPathOf(s)).map((r) => r.round), [1, 4]);
});

test('F2: the desk takes only jury members\' votes: no alias provider, no via of another channel', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const vote = JSON.parse(readFileSync(join(s.packDir, 'c1.vote-openai-subscription.json'), 'utf8'));
  writeFileSync(join(s.packDir, 'c1.vote-codex-subscription.json'), JSON.stringify({ ...vote, provider: 'codex' }));
  writeFileSync(join(s.packDir, 'c1.vote-google-api.json'), JSON.stringify({ ...vote, provider: 'google', channel: 'api', via: 'api' }));
  writeFileSync(join(s.packDir, 'c1.vote-anthropic-subscription.json'), JSON.stringify({ ...vote, provider: 'anthropic', via: 'api' }));
  forceRound(packPathOf(s), ['c1.vote-anthropic-subscription.json', 'c1.vote-codex-subscription.json', 'c1.vote-google-api.json', 'c1.vote-openai-subscription.json']);
  const [item] = s.desk.verdictQueue().items;
  const problems = Object.fromEntries(item.p.votes.map((v) => [v.file, v.valid ? 'valid' : v.problems.join('; ')]));
  assert.match(problems['c1.vote-codex-subscription.json'], /not a vote of a jury member: provider "codex"/);
  assert.match(problems['c1.vote-google-api.json'], /not a vote of a jury member: provider "google"/);
  assert.match(problems['c1.vote-anthropic-subscription.json'], /via "api" is not how anthropic votes on subscription/);
  // The alias is not grouped with openai: openai's own vote stays the one vote of its company.
  assert.equal(problems['c1.vote-openai-subscription.json'], 'valid');
});

test('review 5: two votes from one company are set aside; jury rounds are appended, never deleted', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const vote = JSON.parse(readFileSync(join(s.packDir, 'c1.vote-anthropic-subscription.json'), 'utf8'));
  writeFileSync(join(s.packDir, 'c1.vote-anthropic-api.json'), JSON.stringify({ ...vote, channel: 'api', via: 'api', model: 'another-anthropic-model', verdict: 'not_came_true' }));
  // The jury step never closes a round with two votes from one company (decision 0010: the channel is a setting).
  assert.match(closeRound(packPathOf(s)).problem, /anthropic has more than one vote \(c1\.vote-anthropic-api\.json, c1\.vote-anthropic-subscription\.json\); one vote per company/);
  // A round line written another way still counts neither at the desk, whatever their models.
  forceRound(packPathOf(s), ['c1.vote-anthropic-api.json', 'c1.vote-anthropic-subscription.json', 'c1.vote-openai-subscription.json']);
  let [item] = s.desk.verdictQueue().items;
  assert.equal(item.valid.length, 1, 'both votes of the company are set aside; file order picks nothing');
  for (const f of ['anthropic-api.json', 'anthropic-subscription.json']) {
    assert.match(item.p.votes.find((v) => v.file.endsWith(f)).problems.join(), /anthropic has more than one vote .*one vote per company/);
  }
  assert.equal(item.canConfirm, false);
  assert.match(s.desk.verdictPage(item.id), /anthropic has more than one vote/, 'the page shows it, and does not crash');
  rmSync(join(s.packDir, 'c1.vote-anthropic-api.json'));
  closeRound(packPathOf(s));
  [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'adopt', vote: 1 });
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'adopt', vote: 2 });
  // Round 1 (one valid vote, the duplicates set aside) and round 2 (closed after the duplicate went); adopting adds none.
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes').get().n, 3, 'adopting twice adds no round');
  // A new vote arrives: a new round is added, the old one stays.
  writePack(s, ['came_true', 'came_true', 'came_true']);
  [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'adopt', vote: 1 });
  const rounds = s.db.prepare('SELECT round, count(*) AS n FROM jury_votes GROUP BY round ORDER BY round').all().map((r) => [r.round, r.n]);
  assert.deepEqual(rounds, [[1, 1], [2, 2], [3, 3]]);
});

test('review 6: a language code from a file cannot break out of its attribute', (t) => {
  const s = setup(t);
  const record = JSON.parse(readFileSync(s.candPath, 'utf8'));
  record.candidates.push({ ...CANDIDATES[0], quote_original: 'Nous ferons X avant 2027.', lang: 'fr"><script>alert(1)</script>', unit: 2, locator: '§2 bis' });
  writeFileSync(s.candPath, JSON.stringify(record));
  const evil = s.desk.candidateQueue().items.find((x) => String(x.candidate.lang).includes('script'));
  const html = s.desk.candidatePage(evil.id);
  assert.ok(!html.includes('<script>alert'), 'escaped');
  assert.ok(html.includes('lang="fr&quot;&gt;&lt;script&gt;'));
});

test('review 7: an archived PDF is downloaded, never shown on the desk origin', async (t) => {
  const s = setup(t);
  const sha = s.store('%PDF-1.4 test');
  const pdf = addSource(s.db, 'platform', { sha256: sha, media_type: 'application/pdf', url: 'https://example.org/pdf' });
  const { server } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const r = await call(port, { path: `/original/${pdf}`, headers: { Host: `127.0.0.1:${port}` } });
  assert.equal(r.status, 200);
  assert.equal(r.headers['content-disposition'], `attachment; filename="source-${pdf}.pdf"`);
  assert.match(r.headers['content-security-policy'], /^sandbox/);
});

test('review 8: reading a page changes nothing; the toast stays until the next write', (t) => {
  const s = setup(t);
  s.desk.setToast('Rejected s1-2. Z to undo', 'candidate');
  const before = readActions(s.logPath).length;
  assert.match(s.desk.candidatePage(), /Rejected s1-2/);
  assert.match(s.desk.candidatePage(), /Rejected s1-2/, 'still there on the second load');
  assert.equal(readActions(s.logPath).length, before);
  s.desk.beginWrite();
  assert.doesNotMatch(s.desk.candidatePage(), /Rejected s1-2/);
});

// ---------------------------------------------------------------- after the browser test

test('browser test: a toast belongs to its queue', (t) => {
  const s = setup(t);
  s.desk.setToast('Rejected s1-2. Z to undo', 'candidate');
  assert.match(s.desk.candidatePage(), /Rejected s1-2/);
  assert.doesNotMatch(s.desk.verdictPage(), /Rejected s1-2/);
});

test('browser test: --db and --log start the desk on another database and log', async (t) => {
  const s = setup(t);
  const dbPath = join(s.dir, 'other.db');
  const logPath = join(s.dir, 'other-log', 'actions.jsonl');
  const child = spawn(process.execPath, [fileURLToPath(new URL('../src/desk.js', import.meta.url)), '--db', dbPath, '--log', logPath, '--review', s.reviewPath, '--packs', s.packDir, '--port', '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const exited = new Promise((resolve) => child.on('exit', resolve));
  let out = '';
  let timer;
  try {
    await Promise.race([
      new Promise((resolve) => child.stdout.on('data', (d) => { out += d; if (/Ctrl\+C/.test(out)) resolve(); })),
      exited.then((code) => { throw new Error(`desk exited with ${code}: ${out}`); }),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`no start line: ${out}`)), 10_000); }),
    ]);
  } finally {
    clearTimeout(timer);
    // Stop the desk and wait, so the database file is released before the temp folder is removed.
    child.kill();
    await exited;
  }
  assert.match(out, /http:\/\/127\.0\.0\.1:\d+\/#token=[0-9a-f]{64}/);
  assert.ok(out.includes(dbPath), 'the given database is used');
  assert.ok(out.includes(logPath), 'the given log is used');
  assert.ok(existsSync(dbPath), 'the database was created there, not under data/');
});

// ---------------------------------------------------------------- coordinator decision 9 (after Fable review 2)

const roundsOf = (db) => db.prepare('SELECT round, count(*) AS n FROM jury_votes GROUP BY round ORDER BY round').all().map((r) => [r.round, r.n]);

test('decision 9: after a second jury round the newest votes are shown, pre-selected and published, never the old decision', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'partly_came_true']);
  let [item] = s.desk.verdictQueue().items;
  assert.equal(item.round, 1);
  s.desk.verdictAction({ item: item.id, round: 1, action: 'adopt', vote: 1 });
  s.desk.verdictAction({ item: item.id, action: 'send_back', reason: 2, note: 'Judge again.' });
  assert.equal(s.desk.verdictQueue().items.length, 0);
  writePack(s, ['not_came_true', 'not_came_true', 'not_came_true']);
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.round, 2, 'the new vote set is round 2');
  assert.equal(item.stale, true);
  assert.match(item.recheck, /New votes since your last decision/);
  assert.equal(item.preselect, 1);
  assert.equal(item.after.state.verdict.verdict, 'not_came_true', 'what C would publish is the new round');
  const html = s.desk.verdictPage(item.id);
  assert.match(html, /New votes since your last decision/);
  assert.match(html, /vote 1 pre-selected/);
  assert.match(html, /data-round="2"/);
  // The page's round goes with every adopt, edit and confirm.
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: 1, action: 'adopt', vote: 2 }), /new votes arrived/);
  assert.throws(() => s.desk.verdictAction({ item: item.id, action: 'confirm', shown: shownOf(s, item.id) }), /new votes arrived/);
  s.desk.verdictAction({ item: item.id, round: 2, action: 'confirm', shown: shownOf(s, item.id), seconds: 4 });
  const publicationId = lastPublicationId(s);
  const snap = JSON.parse(s.db.prepare('SELECT snapshot FROM publications WHERE id = ?').get(publicationId).snapshot);
  assert.equal(snap.verdict.verdict, 'not_came_true');
  assert.deepEqual(snap.jury.filter((j) => j.round === 2).map((j) => j.verdict), ['not_came_true', 'not_came_true', 'not_came_true']);
  assert.deepEqual(roundsOf(s.db), [[1, 2], [2, 3]]);
});

test('decision 9: new votes after the page was shown stop C, even without a pre-selected vote', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true']);
  let [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: 1, action: 'adopt', vote: 1 });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.preselect, null, 'adopted, so nothing is pre-selected');
  const shown = shownOf(s, item.id);
  writePack(s, ['not_came_true', 'not_came_true']);
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown, seconds: 3 }), /new votes arrived/);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM publications').get().n, 0);
});

test('decision 9: a published item comes back when a new round arrives, labelled as a re-check', (t) => {
  const s = setup(t);
  importOne(s);
  s.db.prepare("UPDATE claims SET deadline = '2027-12-31'").run();
  const claim = { deadline: '2027-12-31' };
  writePack(s, ['pending', 'pending'], { claim });
  let [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown: shownOf(s, item.id), seconds: 2 });
  assert.equal(s.desk.verdictQueue().items.length, 0, 'published, nothing new: not in the queue');
  writePack(s, ['came_true', 'came_true'], { claim });
  [item] = s.desk.verdictQueue().items;
  assert.ok(item, 'back in queue B');
  assert.match(item.recheck, /Re-check of a published item/);
  assert.match(s.desk.verdictPage(item.id), /Re-check of a published item/);
  assert.equal(item.canConfirm, true);
  s.desk.verdictAction({ item: item.id, round: 2, action: 'confirm', shown: shownOf(s, item.id), seconds: 2 });
  const verdicts = s.db.prepare('SELECT snapshot FROM publications ORDER BY id').all().map((r) => JSON.parse(r.snapshot).verdict.verdict);
  assert.deepEqual(verdicts, ['pending', 'came_true'], 'a new ledger entry, as usual');
});

test('decision 9: undo puts the verdict back and never removes a round', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'partly_came_true']);
  let [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: 1, action: 'adopt', vote: 2 });
  writePack(s, ['came_true', 'came_true', 'came_true']);
  [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: 2, action: 'adopt', vote: 1 });
  assert.deepEqual(roundsOf(s.db), [[1, 2], [2, 3]]);
  s.desk.undo();
  assert.equal(s.db.prepare('SELECT verdict FROM verdicts').get().verdict, 'partly_came_true');
  assert.deepEqual(roundsOf(s.db), [[1, 2], [2, 3]], 'both rounds are still there');
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.stale, true, 'the restored verdict is from round 1, so it is stale again');
  s.desk.undo();
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdicts').get().n, 0);
  assert.deepEqual(roundsOf(s.db), [[1, 2], [2, 3]]);
});

test('decision 9: rounds are written once, as soon as the desk sees them, and logged with the quote hash', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  s.desk.verdictQueue();
  s.desk.verdictQueue();
  s.desk.verdictPage();
  assert.deepEqual(roundsOf(s.db), [[1, 2]], 'seen three times, written once');
  const ingested = readActions(s.logPath).filter((e) => e.action === 'round_ingested');
  assert.equal(ingested.length, 1);
  const claim = claims(s.db)[0];
  assert.equal(ingested[0].quote_sha256, claimQuoteSha(claim));
  const [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: 1, action: 'adopt', vote: 1 });
  assert.equal(readActions(s.logPath).at(-1).quote_sha256, claimQuoteSha(claim));
  assert.equal(readActions(s.logPath).at(-1).round, 1);
});

test('decision 9: text that only looks blank counts as missing', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'partly_came_true']);
  const [item] = s.desk.verdictQueue().items;
  for (const blank of ['⠀', '᠎', 'ᅟ', 'ㅤ', ' ​­ ']) {
    assert.throws(() => s.desk.verdictAction({
      item: item.id, round: 1, action: 'edit',
      fields: { rules_applied: 'DL-4, EV-1', verdict: 'to_evaluate', summary_fr: 'Manque.', summary_en: blank, open_question_fr: 'Quoi ?', open_question_en: 'What?' },
    }), /summary missing/, JSON.stringify(blank));
  }
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdicts').get().n, 0);
});

// ---------------------------------------------------------------- record format 10 and decision 0012 (section A)

test('format 10: rounds live in jury_votes.pack_sha256 and verdicts.based_on_round; losing the desk log changes nothing', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'partly_came_true']);
  let [item] = s.desk.verdictQueue().items;
  const sha = item.p.packSha256;
  assert.deepEqual(s.db.prepare('SELECT DISTINCT pack_sha256 FROM jury_votes').all().map((r) => r.pack_sha256), [sha]);
  s.desk.verdictAction({ item: item.id, round: 1, action: 'adopt', vote: 2 });
  assert.equal(s.db.prepare('SELECT based_on_round FROM verdicts').get().based_on_round, 1);
  // The log is an audit trail only: without it the rounds and the verdict's round are still known.
  rmSync(s.logPath);
  const again = createDesk({ db: s.db, packDirs: [s.packDir], ...s.opts });
  [item] = again.verdictQueue().items;
  assert.equal(item.round, 1, 'no new round');
  assert.equal(item.stale, false);
  assert.equal(item.adopted, 2);
  assert.deepEqual(roundsOf(s.db), [[1, 2]]);
});

test('format 10: the deadline rule of confirm() is shown as a reason C is off', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  let [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: 1, action: 'adopt', vote: 1 });
  // Outside the desk: a partly_came_true before the deadline.
  s.db.prepare("UPDATE claims SET deadline = '2030-01-01'").run();
  s.db.prepare("UPDATE verdicts SET verdict = 'partly_came_true'").run();
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, false);
  assert.match(item.stops.join('\n'), /deadline 2030-01-01 not over/);
  assert.match(s.desk.verdictPage(item.id), /deadline 2030-01-01 not over/);
});

test('Fable review 7: the desk does not hand its own date to confirm(); the ledger uses this machine\'s date', (t) => {
  const s = setup(t); // the desk's clock says 2026-11-22; the real date is later
  importOne(s);
  const claim = { deadline: '2026-11-22' };
  s.db.prepare("UPDATE claims SET deadline = '2026-11-22'").run();
  writePack(s, ['pending', 'pending'], { claim });
  const [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true, 'on the desk clock the deadline day is not over');
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown: shownOf(s, item.id), seconds: 2 }), /deadline 2026-11-22 passed, but verdict is pending/);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM publications').get().n, 0);
});

test('0012 A2: a Claude subscription vote from the session that cut the pack is refused', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { cutSession: 'claude-cli-7', sessions: ['claude-cli-7'] });
  let [item] = s.desk.verdictQueue().items;
  const claude = item.p.votes.find((v) => v.vote.provider === 'anthropic');
  assert.equal(claude.valid, false);
  assert.match(claude.problems.join(), /session that cut the pack/);
  assert.equal(item.valid.length, 1);
  writePack(s, ['came_true', 'came_true'], { cutSession: 'claude-cli-7', sessions: ['claude-cli-8'] });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.valid.length, 2, 'a fresh session counts');
  // Not recorded: a command-line Claude vote without its session is not counted (review 9 F6), and the page says why.
  writePack(s, ['came_true', 'came_true'], { sessions: [null] });
  // The jury step leaves it out (no round without it) ...
  assert.ok(closeRound(packPathOf(s)).leftOut.includes('c1.vote-anthropic-subscription.json (not a vote of a jury member)'));
  // ... and a round line written another way does not make the desk count it.
  const sameJury = readRounds(packPathOf(s)).at(-1).jury;
  forceRound(packPathOf(s), ['c1.vote-anthropic-subscription.json', 'c1.vote-openai-subscription.json'], sameJury);
  [item] = s.desk.verdictQueue().items;
  const unnamed = item.p.votes.find((v) => v.vote.provider === 'anthropic');
  assert.equal(unnamed.sessionUnrecorded, true);
  assert.equal(unnamed.valid, false);
  assert.match(unnamed.problems.join(), /must name the session its run reported/);
  assert.match(s.desk.verdictPage(item.id), /does not name its session/);
});

test('0027 addendum 2: figures from an unopened PDF do not stop C; O still opens it and records the opening', async (t) => {
  const s = setup(t, { pdfLaw: true });
  importOne(s);
  writePack(s);
  let [item] = s.desk.verdictQueue().items;
  assert.equal(item.valid.length, 2, 'the PDF fixture passes the vote checks');
  assert.equal(item.canConfirm, true, item.stops.join(' | '));
  assert.deepEqual(item.toOpen, [s.law]);
  assert.match(s.desk.verdictPage(item.id), /Original PDF not opened \(not required, decision 0027 addendum 2\): source \d+\./);
  const { server } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const host = `127.0.0.1:${port}`;
  // Without the page's nonce, or from another site, serving the file proves nothing.
  await call(port, { path: `/original/${s.law}`, headers: { Host: host } });
  await call(port, { path: `/original/${s.law}?view=${'0'.repeat(32)}`, headers: { Host: host } });
  const html = (await call(port, { path: '/verdicts', headers: { Host: host } })).body;
  const nonce = new RegExp(`/original/${s.law}\\?view=([0-9a-f]{32})`).exec(html)[1];
  await call(port, { path: `/original/${s.law}?view=${nonce}`, headers: { Host: host, 'Sec-Fetch-Site': 'cross-site' } });
  [item] = s.desk.verdictQueue().items;
  assert.deepEqual(item.toOpen, [s.law], 'not marked opened');
  const r = await call(port, { path: `/original/${s.law}?view=${nonce}`, headers: { Host: host } });
  assert.equal(r.headers['content-disposition'], `attachment; filename="source-${s.law}.pdf"`);
  [item] = s.desk.verdictQueue().items;
  assert.deepEqual(item.toOpen, []);
  assert.equal(item.waived, null);
  assert.equal(readActions(s.logPath).filter((e) => e.action === 'opened_original').length, 1);
});

test('0012 A4, D15: kind and publisher once per document group, above its excerpts; one key sends back "wrong kind"; an official publisher needs a tick once', (t) => {
  const s = setup(t, { lawKind: 'official' });
  importOne(s);
  writePack(s);
  let [item] = s.desk.verdictQueue().items;
  const html = s.desk.verdictPage(item.id);
  assert.match(html, /<p class="doc-head"><span class="muted">Official document<\/span> · <b lang="fr">JO<\/b>.*<\/p><ol class="excerpts"><li class="excerpt cited" id="x1">/);
  assert.equal(item.canConfirm, false);
  assert.match(item.stops.join(), /first use of the official publisher “JO”/);
  s.desk.verdictAction({ item: item.id, action: 'tick_publisher', seconds: 2 });
  const tick = readActions(s.logPath).at(-1);
  assert.equal(tick.action, 'tick_publisher');
  assert.equal(tick.publisher_key, 'jo');
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true);
  // Kept across a restart (from the log); undo takes the tick back.
  assert.equal(createDesk({ db: s.db, packDirs: [s.packDir], ...s.opts }).verdictQueue().items[0].canConfirm, true);
  s.desk.undo();
  assert.equal(s.desk.verdictQueue().items[0].canConfirm, false);
  // Wrong kind: one action, the source named, the item leaves until the pack changes.
  assert.throws(() => s.desk.verdictAction({ item: item.id, action: 'wrong_kind', source: 999 }), /one of the sources/);
  s.desk.verdictAction({ item: item.id, action: 'wrong_kind', source: s.law, seconds: 1 });
  const back = readActions(s.logPath).at(-1);
  assert.equal(back.action, 'send_back');
  assert.equal(back.reason, 1);
  assert.equal(back.wrong_kind_source, s.law);
  assert.match(back.note, /labelled official/);
  assert.equal(s.desk.verdictQueue().items.length, 0);
});

test('0012 A5: a vague claim goes to queue B without pack or jury; the founder writes the summary and confirms unverifiable', (t) => {
  const s = setup(t);
  const claimId = addClaim(s.db, s.origin, {
    quote_original: 'Nous baisserons Y.', quote_en: 'We will lower Y.', source_locator: '§2', verifiability: 'vague',
    criteria_fr: null, criteria_en: null, deadline: null, deadline_basis: null, said_on: '2022-03-17',
  });
  let [item] = s.desk.verdictQueue().items;
  assert.equal(item.claimId, claimId);
  assert.equal(item.direct, true);
  assert.equal(item.canConfirm, false);
  assert.match(item.stops.join(), /write the summary/);
  assert.match(s.desk.verdictPage(item.id), /No evidence pack, no jury/);
  assert.throws(() => s.desk.verdictAction({ item: item.id, action: 'edit', fields: { summary_fr: 'Trop vague.', summary_en: '⠀', open_question_fr: 'Aucun seuil ni date.', open_question_en: 'No threshold and no date.' } }), /summary missing/);
  // Principle 1 (format 15): without the open question the desk says what to write, and saves nothing.
  assert.throws(() => s.desk.verdictAction({ item: item.id, action: 'edit', fields: { summary_fr: 'Rien de mesurable.', summary_en: 'Nothing measurable.', open_question_fr: 'Aucun seuil.' } }),
    /not saved: “Unverifiable” needs its open question in French and English: why it cannot be checked \(VG-1\)/);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdicts').get().n, 0);
  assert.match(s.desk.verdictPage(item.id), /<textarea id="v-open_question_en" name="open_question_en"/);
  // Whatever verdict is sent, a vague item gets "unverifiable".
  s.desk.verdictAction({ item: item.id, action: 'edit', fields: { verdict: 'came_true', summary_fr: 'Rien de mesurable.', summary_en: 'Nothing measurable.', open_question_fr: 'Aucun seuil ni date.', open_question_en: 'No threshold and no date.' } });
  const v = s.db.prepare('SELECT * FROM verdicts').get();
  assert.deepEqual([v.verdict, v.decided_by, v.based_on_round], ['unverifiable', 'human', null]);
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true);
  s.desk.verdictAction({ item: item.id, action: 'confirm', shown: shownOf(s, item.id), seconds: 6 });
  const publicationId = lastPublicationId(s);
  assert.equal(JSON.parse(s.db.prepare('SELECT snapshot FROM publications WHERE id = ?').get(publicationId).snapshot).verdict.verdict, 'unverifiable');
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes').get().n, 0);
  assert.equal(s.desk.verdictQueue().items.length, 0, 'done');
});

// ---------------------------------------------------------------- re-check after decision 9: closed rounds (step-back 2026-11-23)

test('Fable P1-2: a valid "unverifiable" vote without an open question: the desk asks for it, then publishes with it', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['unverifiable', 'unverifiable', 'unverifiable']);
  let item = s.desk.verdictView('c1');
  assert.equal(item.valid.length, 3, 'the votes count');
  const ask = /the jurors’ “Unverifiable” gives no open question, which publication needs \(principle 1\): press E and write why it cannot be checked, or which condition did not arise, in French and English/;
  assert.equal(item.canConfirm, false);
  assert.match(item.stops.join(), ask);
  assert.ok(!s.desk.verdictQueue().items.find((x) => x.id === 'c1').oneClick, 'not in the one-click list');
  assert.throws(() => s.desk.verdictAction({ item: 'c1', action: 'adopt', vote: item.valid[0].n, round: item.round }), ask);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdicts').get().n, 0);
  s.desk.verdictAction({ item: 'c1', action: 'edit', round: item.round, fields: {
    verdict: 'unverifiable', summary_fr: 'La condition ne s’est pas produite.', summary_en: 'The condition did not arise.',
    open_question_fr: 'La loi X n’a jamais été soumise au vote.', open_question_en: 'Law X was never put to a vote.' } });
  item = s.desk.verdictView('c1');
  assert.equal(item.canConfirm, true, item.stops.join('; '));
  s.desk.verdictAction({ item: 'c1', action: 'confirm', round: item.round, shown: item.shown });
  assert.equal(JSON.parse(pubRows(s)[0].snapshot).verdict.open_question_en, 'Law X was never put to a vote.');
});

test('re-check A: votes arriving one by one make no round until the jury step closes it; the ledger lists each vote once', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true'], { close: false });
  assert.match(closeRound(packPathOf(s)).problem, /no vote on this pack yet from openai \(subscription\)/, 'tally does not close an incomplete round');
  let [item] = s.desk.verdictQueue().items;
  assert.match(item.stops.join(), /no jury round has been closed/);
  assert.equal(item.p.votes.length, 0, 'loose vote files are not read');
  writePack(s, ['came_true', 'came_true'], { close: false });
  s.desk.verdictPage();
  writePack(s, ['came_true', 'came_true', 'not_came_true'], { close: false });
  s.desk.verdictQueue();
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes').get().n, 0, 'no round while the votes arrive');
  const r = closeRound(packPathOf(s), { jury: JURY_WITH_GEMINI });
  assert.deepEqual([r.closed.round, r.closed.votes.length], [1, 3]);
  assert.equal(closeRound(packPathOf(s), { jury: JURY_WITH_GEMINI }).already, true, 'closing again with the same files adds nothing');
  assert.equal(readFileSync(join(s.packDir, 'c1.rounds.jsonl'), 'utf8').trim().split('\n').length, 1);
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.round, 1);
  assert.deepEqual(roundsOf(s.db), [[1, 3]]);
  s.desk.verdictAction({ item: item.id, round: 1, action: 'adopt', vote: 1 });
  s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown: shownOf(s, item.id), seconds: 3 });
  const publicationId = lastPublicationId(s);
  const snap = JSON.parse(s.db.prepare('SELECT snapshot FROM publications WHERE id = ?').get(publicationId).snapshot);
  assert.deepEqual(snap.jury.map((j) => [j.round, j.provider]), [[1, 'anthropic'], [1, 'gemini'], [1, 'openai']], 'three rows for three votes');
  assert.equal(snap.verdict.based_on_round, 1, 'the snapshot names the round its verdict rests on (format 11)');
});

test('format 11: a closed round keeps the text of its votes, so a re-vote that overwrites a file loses nothing', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true']); // closes round 1
  const rounds = () => readFileSync(join(s.packDir, 'c1.rounds.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const first = rounds()[0];
  assert.equal(first.votes.length, 2);
  for (const v of first.votes) {
    assert.equal(sha256Of(Buffer.from(v.text, 'utf8')), v.sha256, v.file);
    assert.equal(JSON.parse(v.text).verdict, 'came_true');
  }
  // Re-vote before the desk looked: both files overwritten, round 2 closed. Round 1's votes are still recorded.
  writePack(s, ['not_came_true', 'not_came_true']);
  const [r1, r2] = rounds();
  assert.deepEqual([r1.round, r2.round], [1, 2]);
  assert.deepEqual(r1.votes.map((v) => JSON.parse(v.text).verdict), ['came_true', 'came_true']);
  assert.deepEqual(r2.votes.map((v) => JSON.parse(v.text).verdict), ['not_came_true', 'not_came_true']);
  assert.notEqual(readFileSync(join(s.packDir, r1.votes[0].file), 'utf8'), r1.votes[0].text, 'the file itself was overwritten');
});

test('Fable review 7: a round is not closed on a vote file that is not UTF-8, and a round line whose text does not hash back is skipped', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { close: false });
  const file = join(s.packDir, 'c1.vote-openai-subscription.json');
  // The same vote saved as Windows-1252: "é" becomes the single byte 0xE9.
  const latin = Buffer.from(readFileSync(file, 'utf8').replace('reasoning 2', 'raisonnement é'), 'latin1');
  writeFileSync(file, latin);
  const r = closeRound(packPathOf(s));
  assert.equal(r.closed, null);
  assert.match(r.problem, /c1\.vote-openai-subscription\.json is not UTF-8 text/);
  assert.equal(existsSync(join(s.packDir, 'c1.rounds.jsonl')), false);
  // Rewritten as UTF-8: the round closes, and the recorded text hashes back to the file.
  writeFileSync(file, Buffer.from(latin.toString('latin1'), 'utf8'));
  const ok = closeRound(packPathOf(s));
  assert.equal(ok.closed.round, 1);
  assert.equal(readRounds(packPathOf(s)).length, 1);
  // A line whose recorded text was altered, or that has no text, is not a round.
  const path = join(s.packDir, 'c1.rounds.jsonl');
  const line = JSON.parse(readFileSync(path, 'utf8').trim());
  const altered = { ...line, round: 2, votes: line.votes.map((v, i) => (i === 0 ? { ...v, text: v.text.replace('came_true', 'not_came_true') } : v)) };
  const textless = { ...line, round: 3, votes: line.votes.map(({ text: _t, ...v }) => v) };
  writeFileSync(path, `${readFileSync(path, 'utf8')}${JSON.stringify(altered)}\n${JSON.stringify(textless)}\n`);
  assert.deepEqual(readRounds(packPathOf(s)).map((x) => x.round), [1]);
});

test('re-check B: a stray vote file neither adds a round nor removes the item; a changed file of the closed round stops C and says so', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  let [item] = s.desk.verdictQueue().items;
  assert.equal(item.round, 1);
  const stray = join(s.packDir, 'c1.vote-anthropic-api.json');
  writeFileSync(stray, readFileSync(join(s.packDir, 'c1.vote-anthropic-subscription.json')));
  [item] = s.desk.verdictQueue().items;
  assert.deepEqual([item.round, item.valid.length], [1, 2], 'the stray file is not in the closed round');
  rmSync(stray);
  const q = s.desk.verdictQueue();
  assert.equal(q.items.length, 1, 'removing it changes nothing');
  assert.deepEqual(q.unlinked, []);
  assert.deepEqual(roundsOf(s.db), [[1, 2]]);
  // The votes stop counting (here: the judge input is gone): the item stays and says why.
  const input = join(s.packDir, 'c1.judge-input.md');
  const inputText = readFileSync(input, 'utf8');
  rmSync(input);
  [item] = s.desk.verdictQueue().items;
  assert.ok(item, 'still in queue B');
  assert.match(item.stops.join(), /only 0 vote\(s\) pass/);
  writeFileSync(input, inputText);
  // A file of the closed round changes after the page was shown: C is refused, nothing is written.
  [item] = s.desk.verdictQueue().items;
  const shown = shownOf(s, item.id);
  const openai = join(s.packDir, 'c1.vote-openai-subscription.json');
  writeFileSync(openai, JSON.stringify({ ...JSON.parse(readFileSync(openai, 'utf8')), reasoning: 'rewritten' }));
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown, seconds: 2 }), /cannot confirm: .*vote file c1\.vote-openai-subscription\.json changed after round 1 was closed/);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM publications').get().n, 0);
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, false);
  assert.match(item.stops.join(), /round 1 of the jury cannot be confirmed: vote file c1\.vote-openai-subscription\.json changed after round 1 was closed/);
  rmSync(openai);
  [item] = s.desk.verdictQueue().items;
  assert.match(item.stops.join(), /c1\.vote-openai-subscription\.json was removed after round 1 was closed/);
  assert.match(s.desk.verdictPage(item.id), /was removed after round 1 was closed/);
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown: shownOf(s, item.id) }), /cannot confirm/);
});

test('re-check C: a vague item sent back returns once the item changes (a translation, a summary)', (t) => {
  const s = setup(t);
  addClaim(s.db, s.origin, {
    quote_original: 'Nous baisserons Y.', quote_en: 'We will lower Y.', source_locator: '§2', verifiability: 'vague',
    criteria_fr: null, criteria_en: null, deadline: null, deadline_basis: null, said_on: '2022-03-17',
  });
  let [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, action: 'edit', fields: { summary_fr: 'Rien de mesurable.', summary_en: 'Nothing measurable.', open_question_fr: 'Aucun seuil ni date.', open_question_en: 'No threshold and no date.' } });
  s.desk.verdictAction({ item: item.id, action: 'send_back', reason: 3, note: 'The English quote is wrong.' });
  assert.equal(s.desk.verdictQueue().items.length, 0);
  s.db.prepare("UPDATE claims SET quote_en = 'We shall lower Y.'").run();
  [item] = s.desk.verdictQueue().items;
  assert.ok(item, 'back after the translation was corrected');
  s.desk.verdictAction({ item: item.id, action: 'send_back', reason: 4, note: 'Summary to redo.' });
  assert.equal(s.desk.verdictQueue().items.length, 0);
  s.db.prepare("UPDATE verdicts SET summary_en = 'Nothing that can be measured.'").run();
  assert.equal(s.desk.verdictQueue().items.length, 1, 'back after the summary changed');
});

test('re-check D: a corrected person row is seen without a restart, and C goes through', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const [item] = s.desk.verdictQueue().items;
  s.desk.verdictPage(item.id);
  s.db.prepare("UPDATE subjects SET name = 'Corrected Name'").run();
  s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown: shownOf(s, item.id), seconds: 2 });
  const publicationId = lastPublicationId(s);
  assert.equal(JSON.parse(s.db.prepare('SELECT snapshot FROM publications WHERE id = ?').get(publicationId).snapshot).subject.name, 'Corrected Name');
});

test('re-check E: the PDF is marked opened only when it was actually served', async (t) => {
  const s = setup(t, { pdfLaw: true });
  importOne(s);
  writePack(s);
  const { server } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const host = `127.0.0.1:${port}`;
  const html = (await call(port, { path: '/verdicts', headers: { Host: host } })).body;
  const nonce = new RegExp(`/original/${s.law}\\?view=([0-9a-f]{32})`).exec(html)[1];
  const file = evidencePath(s.evidenceDir, s.db.prepare('SELECT sha256 FROM sources WHERE id = ?').get(s.law).sha256);
  renameSync(file, `${file}.away`);
  assert.equal((await call(port, { path: `/original/${s.law}?view=${nonce}`, headers: { Host: host } })).status, 404);
  renameSync(`${file}.away`, file);
  let [item] = s.desk.verdictQueue().items;
  assert.deepEqual(item.toOpen, [s.law], 'not opened: nothing was served');
  assert.equal(readActions(s.logPath).filter((e) => e.action === 'opened_original').length, 0);
  assert.equal((await call(port, { path: `/original/${s.law}?view=${nonce}`, headers: { Host: host } })).status, 200);
  [item] = s.desk.verdictQueue().items;
  assert.deepEqual(item.toOpen, []);
});

test('re-check F: no link nonce for another site\'s page load; an old PDF link does not bring a sent-back item back', async (t) => {
  const s = setup(t, { pdfLaw: true });
  importOne(s);
  writePack(s);
  const { server } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const host = `127.0.0.1:${port}`;
  const html = (await call(port, { path: '/verdicts', headers: { Host: host } })).body;
  const nonce = new RegExp(`/original/${s.law}\\?view=([0-9a-f]{32})`).exec(html)[1];
  const foreign = (await call(port, { path: '/verdicts', headers: { Host: host, 'Sec-Fetch-Site': 'cross-site' } })).body;
  assert.doesNotMatch(foreign, /view=[0-9a-f]{32}/, 'a page another site loads gets no nonce, so it cannot push the founder\'s out');
  const [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, action: 'send_back', reason: 1, note: 'Excerpt too short.' });
  await call(port, { path: `/original/${s.law}?view=${nonce}`, headers: { Host: host } });
  assert.equal(readActions(s.logPath).at(-1).action, 'opened_original');
  assert.equal(s.desk.verdictQueue().items.length, 0, 'still sent back');
});

test('re-check F: sessions compared without case; figures written in words count', () => {
  const pack = { header: { session: 'S1' } };
  assert.match(sameSessionProblem(pack, { provider: 'anthropic', channel: 'subscription', made_by: { session: ' s1' } }), /session that cut the pack/);
  for (const text of ['deux millions d’euros', 'two hundred schools', 'cinquante pour cent', '٣', '12', '50 %']) assert.equal(hasFigures(text), true, text);
  for (const text of ['une baisse', 'one plan', 'Article premier', null]) assert.equal(hasFigures(text), false, String(text));
});

test('format 12: the desk stop for misused evidence names the RN-1 conditions', () => {
  const db = freshDb();
  const platform = addSource(db, 'platform');
  const claim = addClaim(db, platform); // said 2022-03-17, due 2027-05-13
  const v = addVerdict(db, claim, 'not_came_true');
  // Dated after the deadline: RN-1 row 7, it changes nothing and is no evidence.
  const ren = addSource(db, 'renunciation', { url: 'https://example.org/ren/desk', published_on: '2028-01-01' });
  db.prepare("INSERT INTO verdict_evidence (verdict_id, source_id, excerpt, excerpt_en, locator) VALUES (?, ?, 'x', 'x', '§1')").run(v, ren);
  const message = publicationBlockers(db, claim, { today: '2030-01-01' }).find((b) => /is used as evidence/.test(b));
  const text = blockerText(message);
  assert.match(text, /outside RN-1 row 5/);
  assert.match(text, /dated between the day the claim was made and its deadline/);
  db.close();
});

test('Fable review 6 (A9, decision 0012 item 1): coverage per cited source, "declared read", the pack prompt, a cut flag; no session, no vote', (t) => {
  const s = setup(t);
  importOne(s);
  const packPath = writePack(s);
  let [item] = s.desk.verdictQueue().items;
  let page = s.desk.verdictPage(item.id);
  assert.match(page, /<dt>Pack prompt<\/dt><dd><span class="mono">pack-\d+\.\d+<\/span>/);
  assert.match(page, /declared read/);
  assert.match(page, /1 of 2 units excerpted · 1 declared read, not excerpted · 0 not read · 0 not transcribed/);
  assert.doesNotMatch(page, /Check the cut/);
  // An excerpt that starts mid-sentence is shown with a flag (the round's votes are then about another version of the pack; only the page is checked here).
  const pack = JSON.parse(readFileSync(packPath, 'utf8'));
  pack.excerpts[0].text = 'est en vigueur depuis 2025.';
  writeFileSync(packPath, JSON.stringify(pack));
  [item] = s.desk.verdictQueue().items;
  page = s.desk.verdictPage(item.id);
  assert.match(page, /Check the cut:<\/b> this excerpt does not start at a sentence or unit boundary/);
  assert.doesNotMatch(page, /Why not read:/, 'nothing shown when every unit was read');
  // Decision 0025: the cutter's one-line reason for units not read is shown with the coverage, escaped like pack text.
  pack.read = [{ source_id: s.law, units: '2', not_read_why: '§1 is the <b>preamble</b> & title' }];
  writeFileSync(packPath, JSON.stringify(pack));
  [item] = s.desk.verdictQueue().items;
  page = s.desk.verdictPage(item.id);
  assert.match(page, /1 not read \(1\) · 0 not transcribed · <b>Why not read:<\/b> §1 is the &lt;b&gt;preamble&lt;\/b&gt; &amp; title<\/li>/);
  // A pack without the program-stamped session: no vote counts.
  const s2 = setup(t);
  importOne(s2);
  const path2 = writePack(s2, ['came_true', 'came_true'], { close: false });
  const p2 = JSON.parse(readFileSync(path2, 'utf8'));
  delete p2.header.session;
  writeFileSync(path2, JSON.stringify(p2));
  writeFileSync(join(s2.packDir, 'c1.judge-input.md'), judgeInputText(p2, sha256Of(readFileSync(path2)), '2026-11-22'));
  closeRound(path2, { now: () => new Date(Date.now()) });
  [item] = s2.desk.verdictQueue().items;
  assert.ok(item.p.votes.every((v) => !v.valid && /no session stamped by the program/.test(v.problems.join())));
});

test('format 12: the desk records the rules a vote names, shows them, and lets the founder correct them', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true']);
  let [item] = s.desk.verdictQueue().items;
  let html = s.desk.verdictPage(item.id);
  assert.match(html, /Rules named by this vote: EA-1, EV-1<\/p>/, 'each vote shows its rules');
  assert.match(html, /Rules applied \(verdict standard 0\.10\): <b class="rule-id">EA-1<\/b> “Came true” may be given before the deadline once the evidence shows the criteria fully met; it is provisional and is judged again at the deadline; not for a promise to keep a state \(SK-1\); <b class="rule-id">EV-1<\/b>/);
  assert.match(html, /name="rules_applied" value="EA-1, EV-1"/);
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'adopt', vote: 1 });
  const v = () => s.db.prepare('SELECT * FROM verdicts').get();
  assert.deepEqual([v().rules_version, v().rules_applied], ['0.10', '["EA-1","EV-1"]']);
  // Corrected at the desk: typed ids, case and separators aside; a text-only change keeps the jury's decision.
  [item] = s.desk.verdictQueue().items;
  const edit = (rules) => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'edit', fields: { verdict: 'came_true', summary_fr: v().summary_fr, summary_en: v().summary_en, rules_applied: rules } });
  edit('oc-1; ev-1 ST-3');
  assert.deepEqual([v().rules_applied, v().decided_by], ['["OC-1","EV-1","ST-3"]', 'jury']);
  assert.deepEqual(JSON.parse(readActions(s.logPath).at(-1).after.verdict.rules_applied), ['OC-1', 'EV-1', 'ST-3']);
  // An id the current standard does not have is refused; nothing changes.
  assert.throws(() => edit('ZZ-9'), /"ZZ-9" is not a rule of the verdict standard 0\.10/);
  assert.equal(v().rules_applied, '["OC-1","EV-1","ST-3"]');
  // Blank keeps the current ones.
  edit('');
  assert.equal(v().rules_applied, '["OC-1","EV-1","ST-3"]');
  // A verdict judged under another version of the standard keeps C off until it is looked at again.
  s.db.prepare("UPDATE verdicts SET rules_version = '0.5'").run();
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, false);
  assert.match(item.stops.join(), /judged under verdict standard 0\.5, the current one is 0\.10/);
  edit('OC-1, EV-1');
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true, item.stops.join(' | '));
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id) });
  const publicationId = lastPublicationId(s);
  const snap = JSON.parse(s.db.prepare('SELECT snapshot FROM publications WHERE id = ?').get(publicationId).snapshot);
  assert.deepEqual([snap.verdict.rules_version, snap.verdict.rules_applied], ['0.10', ['OC-1', 'EV-1']]);
});

test('format 12: a vague item is recorded under VG-1; a vote without rules does not count', (t) => {
  const s = setup(t);
  addClaim(s.db, s.origin, {
    quote_original: 'Nous baisserons Y.', quote_en: 'We will lower Y.', source_locator: '§2', verifiability: 'vague',
    criteria_fr: null, criteria_en: null, deadline: null, deadline_basis: null, said_on: '2022-03-17',
  });
  const [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, action: 'edit', fields: { summary_fr: 'Rien de mesurable.', summary_en: 'Nothing measurable.', open_question_fr: 'Aucun seuil ni date.', open_question_en: 'No threshold and no date.', rules_applied: 'EV-1' } });
  assert.equal(s.db.prepare('SELECT rules_applied FROM verdicts').get().rules_applied, '["VG-1"]');
  assert.match(s.desk.verdictPage(item.id), /Rules applied \(verdict standard 0\.10\): <b class="rule-id">VG-1<\/b>/);
});

test('R2: every given source that could be evidence but has no excerpt is listed in the open, with its why', (t) => {
  const s = setup(t);
  importOne(s);
  const stat = addSource(s.db, 'statistic', { url: 'https://example.org/stat', title: 'Taux X', publisher: 'Insee', sha256: 'e'.repeat(64) });
  const st = addSource(s.db, 'statement', { url: 'https://example.org/st', title: 'Discours', sha256: 'f'.repeat(64) });
  writePack(s, ['came_true', 'came_true'], { notUsed: [
    { source_id: stat, locator: null, pdf_page: null, text: null, why: 'another year' },
    { source_id: st, locator: null, pdf_page: null, text: null, why: 'a statement, never evidence' },
  ] });
  const [item] = s.desk.verdictQueue().items;
  const html = s.desk.verdictPage(item.id);
  const open = html.slice(0, html.indexOf('<details id="unused">'));
  assert.match(open, /Given as possible evidence, not excerpted \(1\):/);
  assert.match(open, new RegExp(`source ${stat} · Official statistics · <span class="doc-title" lang="fr">Taux X</span>, Insee — why: “another year”`));
  assert.doesNotMatch(open, /Discours/, 'a statement is never evidence: it stays in the collapsed list');
});

test('review 8, finding 5: a vague prediction is recorded under VG-1 and VG-3', (t) => {
  const s = setup(t);
  addClaim(s.db, s.origin, {
    type: 'prediction', quote_original: 'Nous baisserons Y.', quote_en: 'We will lower Y.', source_locator: '§2', verifiability: 'vague',
    criteria_fr: null, criteria_en: null, deadline: null, deadline_basis: null, said_on: '2022-03-17',
  });
  const [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, action: 'edit', fields: { summary_fr: 'Sans période.', summary_en: 'No time range.', open_question_fr: 'Aucun seuil ni date.', open_question_en: 'No threshold and no date.' } });
  assert.equal(s.db.prepare('SELECT rules_applied FROM verdicts').get().rules_applied, '["VG-1","VG-3"]');
});

test('review 8, finding 1: an early “came true” comes back after the deadline and C waits for a new round', (t) => {
  const s = setup(t);
  importOne(s);
  // A deadline that today (this machine's date, which confirm() uses) has not passed.
  const pad = (n) => String(n).padStart(2, '0');
  const d = new Date(Date.now() + 2 * 86400_000);
  const deadline = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  s.db.prepare('UPDATE claims SET deadline = ?').run(deadline);
  writePack(s, ['came_true', 'came_true'], { claim: { deadline } });
  let [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id) });
  assert.equal(s.desk.verdictQueue().items.length, 0, 'done while the deadline has not passed');
  // The desk's clock passes the deadline: the item is back, marked, and C is off.
  s.advance(Date.parse(`${deadline}T12:00:00`) + 2 * 86400_000 - s.now().getTime());
  [item] = s.desk.verdictQueue().items;
  assert.ok(item, 'back in queue B after the deadline');
  assert.match(item.recheck, /Deadline re-check: “came true” was confirmed on .*, before the deadline/);
  assert.equal(item.canConfirm, false);
  assert.match(item.stops.join(), /provisional and the state at the deadline decides \(EA-1, DL-2\)/);
  assert.match(s.desk.verdictPage(item.id), /Deadline re-check/);
  // Re-check R2: a newer round whose judges were shown a date on or before the deadline does not clear it.
  writePack(s, ['came_true', 'came_true', 'came_true'], { claim: { deadline }, made: deadline }); // a third member: a new round
  [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'adopt', vote: 3 });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.round, 2);
  assert.match(item.stops.join(), /provisional .*adopt a new round judged after the deadline/);
  assert.equal(item.canConfirm, false);
  // A round judged after the deadline, adopted: C is on again.
  const after = new Date(Date.parse(`${deadline}T12:00:00`) + 86400_000);
  const made = `${after.getFullYear()}-${pad(after.getMonth() + 1)}-${pad(after.getDate())}`;
  rmSync(join(s.packDir, 'c1.vote-gemini-api.json')); // only the two members of this round vote
  writePack(s, ['came_true', 'came_true'], { claim: { deadline }, made });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.round, 3);
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'adopt', vote: 1 });
  [item] = s.desk.verdictQueue().items;
  assert.doesNotMatch(item.stops.join(), /provisional/);
  assert.equal(item.canConfirm, true, item.stops.join(' | '));
});

// ---------------------------------------------------------------- D16: translations of cited excerpts (option A)
//
// docs/log/2026-12-06-translation-step-proposal.md section 5. The module namespace is used so that, before the
// translation step exists, each check fails on its own instead of the whole file failing to load.

const EXCERPT = 'X est en vigueur depuis 2025.';
const EXCERPT_EN = 'X has been in force since 2025.';
const translationsPathOf = (s) => join(s.packDir, 'c1.translations.json');
const packShaOf = (s) => sha256Of(readFileSync(packPathOf(s)));
const langOf = (s) => (id) => s.db.prepare('SELECT lang FROM sources WHERE id = ?').get(id)?.lang ?? null;
function translationsFile(s, item = {}, over = {}) {
  return {
    kind: 'kanverify-translations', pack_sha256: packShaOf(s),
    items: [{ n: 1, source_id: s.law, text_sha256: sha256Of(Buffer.from(EXCERPT, 'utf8')), excerpt_en: EXCERPT_EN, ...item }],
    made_by: { model: 'claude-opus-5-5', channel: 'subscription' }, ...over,
  };
}
const putTranslationsByHand = (s, value) => writeFileSync(translationsPathOf(s), JSON.stringify(value));
const publicationCount = (s) => s.db.prepare('SELECT count(*) AS n FROM publications').get().n;

test('D16 check 1: a verdict citing a French excerpt with no translation file cannot be confirmed', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { textEn: false });
  const [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, false);
  assert.deepEqual(item.bilingual, ['evidence excerpt 1: English translation missing']);
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id), seconds: 3 }), /cannot confirm/);
  assert.equal(publicationCount(s), 0);
});

test('D16 check 2: with a valid translation file C is allowed and verdict_evidence.excerpt_en holds the translation', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { textEn: false });
  assert.equal(s.desk.verdictQueue().items[0].canConfirm, false, 'blocked before the file exists');
  // Written after the desk has read the pack: the desk must notice the new file.
  putTranslationsByHand(s, translationsFile(s));
  const [item] = s.desk.verdictQueue().items;
  assert.deepEqual(item.bilingual, []);
  assert.equal(item.canConfirm, true, item.stops.join(' | '));
  assert.match(s.desk.verdictPage(item.id), /Translation \(machine\) · English<\/span><p>X has been in force since 2025\.<\/p>/, 'the founder can read it before C');
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id), seconds: 3 });
  const r = { publicationId: lastPublicationId(s) };
  const rows = s.db.prepare('SELECT * FROM verdict_evidence').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].excerpt, EXCERPT);
  assert.equal(rows[0].excerpt_en, EXCERPT_EN);
  assert.equal(rows[0].excerpt_fr, null, 'nothing into the source\'s own language');
  const snap = JSON.parse(s.db.prepare('SELECT snapshot FROM publications WHERE id = ?').get(r.publicationId).snapshot);
  assert.equal(snap.evidence[0].excerpt_en, EXCERPT_EN);
});

test('D16 check 3: a translation whose text_sha256 no longer matches its excerpt is ignored, and C stays blocked', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { textEn: false });
  putTranslationsByHand(s, translationsFile(s));
  assert.equal(s.desk.verdictQueue().items[0].canConfirm, true, 'control: the valid file is taken');
  // Replaced by one made for an earlier wording of excerpt 1: the desk notices the change and ignores the item.
  putTranslationsByHand(s, translationsFile(s, { text_sha256: sha256Of(Buffer.from('X est en vigueur depuis 2024.', 'utf8')), excerpt_en: 'X has been in force since 2024 (old).' }));
  const [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, false);
  assert.deepEqual(item.bilingual, ['evidence excerpt 1: English translation missing']);
  assert.doesNotMatch(s.desk.verdictPage(item.id), /X has been in force since 202[45]/);
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id), seconds: 3 }), /cannot confirm/);
  assert.equal(publicationCount(s), 0);
});

test('D16 check 4: a translation into the source\'s own language is refused on write, and ignored by the desk', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { textEn: false });
  const pack = JSON.parse(readFileSync(packPathOf(s), 'utf8'));
  for (const bad of [translationsFile(s, { excerpt_fr: 'X est en vigueur depuis 2025.' }), translationsFile(s, { excerpt_fr: EXCERPT, excerpt_en: undefined })]) {
    assert.throws(() => packModule.writeTranslations(translationsPathOf(s), bad, pack, packShaOf(s), langOf(s)), /own language/);
    assert.equal(existsSync(translationsPathOf(s)), false, 'nothing written');
  }
  putTranslationsByHand(s, translationsFile(s, { excerpt_fr: 'X est en vigueur depuis 2025.' }));
  assert.equal(s.desk.verdictQueue().items[0].canConfirm, false);
});

test('D16 check 5: translations of another version of the pack (pack_sha256) are refused, and ignored by the desk', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { textEn: false });
  const pack = JSON.parse(readFileSync(packPathOf(s), 'utf8'));
  const other = translationsFile(s, {}, { pack_sha256: 'b'.repeat(64) });
  assert.throws(() => packModule.writeTranslations(translationsPathOf(s), other, pack, packShaOf(s), langOf(s)), /pack_sha256/);
  assert.equal(existsSync(translationsPathOf(s)), false, 'nothing written');
  putTranslationsByHand(s, other);
  const [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, false);
  assert.deepEqual(item.bilingual, ['evidence excerpt 1: English translation missing']);
});

test('D16: a verdict taken before the translations came says so; E takes them in and keeps the founder\'s summary; a refused file says why', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { textEn: false });
  let [item] = s.desk.verdictQueue().items;
  assert.match(s.desk.verdictPage(item.id), /<b class="missing-translation">English translation missing<\/b>/, 'a cited excerpt without its translation says so');
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'adopt', vote: 1 });
  const mine = { verdict: 'came_true', summary_fr: 'X est en vigueur, selon le JO.', summary_en: 'X is in force, per the gazette.' };
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'edit', fields: mine });
  putTranslationsByHand(s, translationsFile(s));
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, false, 'the workspace evidence was written without the translation');
  assert.match(s.desk.verdictPage(item.id), /The English translation is in the translations file but not in this verdict, which was taken before it: press <kbd>E<\/kbd> and save/);
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'edit', fields: mine });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true, item.stops.join(' | '));
  assert.equal(s.db.prepare('SELECT excerpt_en FROM verdict_evidence').get().excerpt_en, EXCERPT_EN);
  const v = s.db.prepare('SELECT * FROM verdicts').get();
  assert.deepEqual([v.summary_fr, v.summary_en, v.decided_by], [mine.summary_fr, mine.summary_en, 'jury'], 'the founder\'s summary stays');
  assert.deepEqual(readActions(s.logPath).at(-1).edited, ['evidence translation']);
  // Z puts the evidence back as it was before E.
  s.desk.undo();
  assert.equal(s.db.prepare('SELECT excerpt_en FROM verdict_evidence').get().excerpt_en, null);
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'edit', fields: mine });
  // A refused file: its problems are shown, and nothing of it is used.
  putTranslationsByHand(s, translationsFile(s, {}, { pack_sha256: 'b'.repeat(64), note: 'a longer file' }));
  assert.match(s.desk.verdictPage(item.id), /The translations file is not used where it fails its check:<\/b> pack_sha256 is not the pack/);
});

test('D16: a translation that changes after the page was shown stops C; nothing is written', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { textEn: false });
  putTranslationsByHand(s, translationsFile(s));
  const [item] = s.desk.verdictQueue().items;
  const shown = shownOf(s, item.id);
  putTranslationsByHand(s, translationsFile(s, { excerpt_en: 'X has been in force since 2025, a different wording.' }));
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown, seconds: 3 }), /page is out of date/);
  assert.equal(publicationCount(s), 0);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdict_evidence').get().n, 0);
});

const shownIn = (html) => /data-shown="([0-9a-f]{64})"/.exec(html)?.[1];

test('D16 review 1: C carries what the page showed; a translation rewritten after the page was shown is refused, never published unseen', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { textEn: false });
  putTranslationsByHand(s, translationsFile(s, { excerpt_en: 'SEEN VERSION' }));
  const [item] = s.desk.verdictQueue().items;
  const html = s.desk.verdictPage(item.id);
  assert.match(html, /SEEN VERSION/);
  const shown = shownIn(html);
  putTranslationsByHand(s, translationsFile(s, { excerpt_en: 'NEVER SHOWN VERSION' }));
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', seconds: 3, shown }), /page is out of date/);
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', seconds: 3 }), /page is out of date/, 'no proof of what was shown, no confirmation');
  assert.equal(publicationCount(s), 0, 'nothing written');
  // Reloaded, the page shows the new translation, and C publishes exactly that.
  const again = s.desk.verdictPage(item.id);
  assert.match(again, /NEVER SHOWN VERSION/);
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', seconds: 3, shown: shownIn(again) });
  assert.equal(s.db.prepare('SELECT excerpt_en FROM verdict_evidence').get().excerpt_en, 'NEVER SHOWN VERSION');
  // The browser sends it with every action, as it sends the round.
  const client = readFileSync(new URL('../src/desk-assets/desk-client.js', import.meta.url), 'utf8');
  assert.match(client, /shown: document\.body\.dataset\.shown/);
});

test('D16 review 2: an item sent back for its translation comes back when a translations file arrives', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { textEn: false });
  const [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, action: 'send_back', reason: 4, note: 'excerpt 1 needs its English translation', seconds: 2 });
  assert.equal(s.desk.verdictQueue().items.length, 0, 'away while nothing changes');
  putTranslationsByHand(s, translationsFile(s));
  const back = s.desk.verdictQueue().items;
  assert.equal(back.length, 1, 'back once the translation is there');
  assert.equal(back[0].canConfirm, true, back[0].stops.join(' | '));
});

// ---------------------------------------------------------------- desk v2 (design/review-desk-v2.md §8, the checks a test can make)

const section = (html, start) => {
  const at = html.indexOf(start);
  return at < 0 ? '' : html.slice(at, html.indexOf('</section>', at));
};
const seatsOf = (html) => [...html.matchAll(/<li class="seat( reserved)?">(.*?)<\/li>/g)].map((m) => m[2].replace(/<[^>]+>/g, ''));
const buttonTag = (html, key) => new RegExp(`<button [^>]*data-key="${key}"[^>]*>`).exec(html)?.[0] ?? '';

test('desk v2 §8 checks 1-4, 16: the stylesheet uses two sizes, two weights, no hyphenation, tokens only, nothing remote', () => {
  const css = readFileSync(new URL('../src/desk-assets/desk.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /:root \{ --text: 1rem; \}/, '16 px body text');
  for (const [, v] of css.matchAll(/font-size:\s*([^;}]+)/g)) assert.ok(['var(--text)', 'var(--large)', '1em'].includes(v.trim()), `font-size ${v}`);
  for (const [, v] of css.matchAll(/font-weight:\s*([^;}]+)/g)) assert.ok(['var(--bold)', 'var(--regular)', '400', '600'].includes(v.trim()), `font-weight ${v}`);
  for (const [, v] of css.matchAll(/(?:^|[\s;{])font:\s*([^;}]+)/g)) assert.ok(['inherit', '600 var(--text)/1.5 var(--sans)'].includes(v.trim()), `font ${v}`);
  assert.match(css, /\.mono \{ font-size: 1em; \}/, 'kanverify.css sets .mono below 16 px; the desk sets it back');
  assert.match(css, /body \{ hyphens: none; -webkit-hyphens: none; text-align: left;/);
  assert.doesNotMatch(css, /text-align:\s*justify|hyphens:\s*auto/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'colours are tokens only');
  assert.doesNotMatch(css, /@import|url\(|@font-face|box-shadow|opacity/);
  assert.match(css, /\.desk button:disabled \{ background: var\(--bg\); color: var\(--ink-2\); border: 1px dashed var\(--edge\); cursor: not-allowed; \}/);
  assert.match(css, /html:not\(\[data-pl="fr"\]\) \[data-pl-only="fr"\], html\[data-pl="fr"\] \[data-pl-only="en"\] \{ display: none; \}/);
});

test('desk v2 §8 checks 5, 6, 9, 10, 21: C is disabled exactly when it cannot confirm; the stops come first; cited excerpts are marked', (t) => {
  const s = setup(t, { lawKind: 'official' });
  importOne(s);
  writePack(s, ['came_true', 'came_true'], { excerptsBefore: [{ source_id: s.law, locator: '§1', pdf_page: null, text: 'Article 1.', text_en: 'Article 1.' }] });
  let [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, false);
  let html = s.desk.verdictPage(item.id);
  const c = buttonTag(html, 'c');
  assert.match(c, / disabled /);
  assert.match(c, /aria-describedby="stops"/);
  const stops = html.slice(html.indexOf('id="stops"'), html.indexOf('</div>', html.indexOf('id="stops"')));
  assert.ok(stops.length > 0 && html.indexOf('id="stops"') < html.indexOf('class="card promise"'), '#stops comes before the promise card');
  for (const stop of item.stops) assert.ok(stops.includes(blockerText(stop).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))), stop);
  assert.match(stops, /tick it \(T\).*Press <kbd>T<\/kbd>\./);
  assert.doesNotMatch(html, /Confirm = publish/, 'the heavy box is gone');
  const decision = section(html, '<section class="card decision"');
  assert.match(decision, /<h1 id="decision-title">What C will publish<\/h1>/);
  assert.match(decision, /<kbd>C<\/kbd> publishes permanently, at once/);
  assert.match(decision, /Cannot confirm yet: see the top of the page/);
  // "Based on excerpts" names the cited excerpts, and each one exists; cited and uncited excerpts say which they are.
  const based = /Based on excerpts (.*?) · /.exec(decision)?.[1] ?? '';
  assert.equal(based, '<a href="#x2">[2]</a>');
  assert.match(html, /<li class="excerpt" id="x1"><p class="x-head"><span class="n">\[1\]<\/span> Not cited · §1/);
  assert.match(html, /<li class="excerpt cited" id="x2"><p class="x-head"><span class="n">\[2\]<\/span> Cited in verdict · §2/);
  assert.equal(html.match(/<p class="doc-head">/g).length, 1, 'two excerpts of one document: one group heading');

  s.desk.verdictAction({ item: item.id, action: 'tick_publisher', seconds: 2 });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true, item.stops.join(' | '));
  html = s.desk.verdictPage(item.id);
  assert.doesNotMatch(buttonTag(html, 'c'), / disabled|aria-describedby/);
  assert.match(buttonTag(html, 'c'), /data-toast="Item #\d+ · Came true · Test Subject"/);
  assert.doesNotMatch(html, /id="stops"/);
  assert.match(section(html, '<section class="card decision"'), /All checks pass/);
});

test('desk v2 §8 check 11: on a split nothing is pre-selected, the decision card shows "No verdict yet" (no swatch) and C is disabled', (t) => {
  for (const [votes, jury, banner] of [
    [['came_true', 'partly_came_true'], 'Jury: 1 : 1 disagree', /The two votes disagree: pick one with <kbd>1<\/kbd> or <kbd>2<\/kbd>, or write your own with <kbd>E<\/kbd>\./],
    [['came_true', 'came_true', 'partly_came_true'], 'Jury: 2 : 1 split', /The votes are split 2 : 1\. Nothing is pre-selected on a split: pick one with <kbd>1<\/kbd>–<kbd>3<\/kbd>/],
  ]) {
    const s = setup(t);
    importOne(s);
    writePack(s, votes);
    const [item] = s.desk.verdictQueue().items;
    assert.equal(item.preselect, null);
    assert.equal(item.canConfirm, false);
    const html = s.desk.verdictPage(item.id);
    assert.match(html, banner);
    assert.ok(html.includes(`<h2>${jury}</h2>`), jury);
    assert.doesNotMatch(html, /nothing is pre-selected on a split\)/, 'the split stop is not said twice');
    const decision = section(html, '<section class="card decision"');
    assert.match(decision, /<p class="no-verdict">No verdict yet<\/p>/);
    assert.doesNotMatch(decision, /class="verdict|data-v=/, 'no swatch, and never the Pending one');
    assert.match(decision, /Pick a vote \(<kbd>1<\/kbd>–<kbd>\d<\/kbd>\) or write your own/);
    assert.match(buttonTag(html, 'c'), / disabled .*aria-describedby="(stops|pick)"/);
    assert.doesNotMatch(html, /class="vote chosen"/, 'no vote card is marked');
  }
});

test('desk v2 §8 checks 7, 14, 15: the promise card holds only the promise; both language copies are in the page; one seat per company', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const [item] = s.desk.verdictQueue().items;
  const html = s.desk.verdictPage(item.id);
  const promise = section(html, '<section class="card promise"');
  for (const text of ['depuis 2025', 'since 2025', '(vote 1)', '(vote 2)', 'Came true']) assert.ok(!promise.includes(text), text);
  assert.match(promise, /<h2>Criteria<\/h2><div class="pl" data-pl-only="fr" lang="fr"><p>X est en vigueur\.<\/p><\/div><div class="pl" data-pl-only="en" lang="en"><p>X is in force\.<\/p><\/div>/);
  assert.match(promise, /<span data-pl-only="fr" lang="fr">Candidat<\/span><span data-pl-only="en" lang="en">Candidate<\/span>/);
  // D15, CLAUDE.md: the French quote's English translation, collapsed until L (data-tr); none for the language it was said in.
  assert.match(promise, /<div class="translation" data-tr lang="en"><span class="label" lang="en">English translation<\/span><p>We will do X before 2027\.<\/p><\/div>/);
  assert.doesNotMatch(promise, /class="translation"[^>]*lang="fr"/);
  assert.match(promise, /<b>17 March 2022<\/b>.*<b>31 December 2022<\/b> · Stated deadline/);
  const decision = section(html, '<section class="card decision"');
  assert.match(decision, /<div class="pl" data-pl-only="fr" lang="fr"><p>X est en vigueur \(vote 1\)\.<\/p><\/div><div class="pl" data-pl-only="en" lang="en"><p>X is in force \(vote 1\)\.<\/p><\/div>/);
  assert.match(decision, /<span data-pl-only="en">Also published: the French summary<\/span><span data-pl-only="fr">Also published: the English summary<\/span> \(<kbd>L<\/kbd>\)/);
  assert.match(decision, /Votes 1 and 2 agree · vote 1 pre-selected/);
  // D15: the excerpt's translation is in the page, collapsed until L; the excerpt itself is in every page.
  assert.match(html, /<div class="quote" lang="fr"><p>X est en vigueur depuis 2025\.<\/p><\/div><div class="translation" data-tr lang="en"><span class="label" lang="en">Translation \(machine\) · English<\/span>/);
  // F2: one seat per company of the jury table; the round (closed under the test jury) decides who sat, the rest are reserved.
  assert.deepEqual(seatsOf(html), ['OpenAI · Vote 2 Came true', 'Anthropic · Vote 1 Came true', 'Google · Reserved', 'Mistral · Reserved']);
  assert.match(html, /Round 1 · 2 active, 2 reserved/);
  assert.doesNotMatch(html, /<svg|<img/);
  assert.doesNotMatch(html, /Reporting lag|expected|months/);
});

/** Whether the desk's CSS hides an element (its opening tag) for a state of <html>: page language `pl`, translations `tr`. */
const hiddenBy = (tag, { pl, tr }) => (/data-pl-only="(fr|en)"/.exec(tag)?.[1] ?? pl) !== pl || (/ data-tr[ =>]/.test(tag) && tr !== 'on');

test('CLAUDE.md, D15: a French or English original shows no translation on first render, in either page language; L shows them', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const [item] = s.desk.verdictQueue().items;
  const html = s.desk.verdictPage(item.id);
  const boxes = [...html.matchAll(/<div class="translation"[^>]*>/g)].map((m) => m[0]);
  assert.equal(boxes.length, 2, 'the French quote\'s and the French excerpt\'s English translations are in the page, so C\'s hash covers them');
  assert.doesNotMatch(html.slice(0, html.indexOf('<body')), /data-tr/, 'the server never renders them open');
  for (const pl of ['en', 'fr']) {
    assert.deepEqual(boxes.filter((b) => !hiddenBy(b, { pl, tr: 'off' })), [], `nothing visible on first render, page language ${pl}`);
    assert.equal(boxes.filter((b) => !hiddenBy(b, { pl, tr: 'on' })).length, 2, `L shows both, page language ${pl}`);
  }
  const css = readFileSync(new URL('../src/desk-assets/desk.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /html:not\(\[data-tr="on"\]\) \[data-tr\] \{ display: none; \}/);
  const client = readFileSync(new URL('../src/desk-assets/desk-client.js', import.meta.url), 'utf8');
  const toggle = client.slice(client.indexOf('function toggleLang()'), client.indexOf('}', client.indexOf('function toggleLang()')));
  assert.match(toggle, /root\.dataset\.tr = root\.dataset\.tr === 'on' \? 'off' : 'on';/, 'L shows and hides them');
  assert.doesNotMatch(client, /localStorage\.[a-zA-Z]+\([^)]*\btr\b/, 'not kept across a reload');
  assert.match(client, /if \(item !== trItem\) \{ trItem = item; root\.dataset\.tr = 'off'; \}/, 'each new item starts collapsed');

  // Without a translation the box is collapsed too; the note in the excerpt's header stays visible.
  const s2 = setup(t);
  importOne(s2);
  writePack(s2, ['came_true', 'came_true'], { textEn: false });
  const html2 = s2.desk.verdictPage(s2.desk.verdictQueue().items[0].id);
  const head = /<p class="x-head">[^]*?<\/p>/.exec(html2.slice(html2.indexOf('id="x1"')))[0];
  assert.match(head, /<b class="missing-translation">English translation missing<\/b>/);
  for (const pl of ['en', 'fr']) assert.deepEqual([...html2.matchAll(/<div class="translation"[^>]*>/g)].map((m) => m[0]).filter((b) => !hiddenBy(b, { pl, tr: 'off' })), [], pl);
});

test('CLAUDE.md: an original in a third language keeps its page-language translation open on first render, at the quote and the excerpts', (t) => {
  const s = setup(t);
  importOne(s);
  s.db.prepare("UPDATE claims SET lang = 'de', quote_fr = 'Nous ferons X avant 2027 (traduction).'").run();
  s.db.prepare("UPDATE sources SET lang = 'de' WHERE id = ?").run(s.law);
  writePack(s, ['came_true', 'came_true'], { excerptsBefore: [{ source_id: s.law, locator: '§1', pdf_page: null, text: 'Artikel 1.', text_fr: 'Article 1.', text_en: 'Article 1 (en).' }] });
  const html = s.desk.verdictPage(s.desk.verdictQueue().items[0].id);
  const promise = section(html, '<section class="card promise"');
  const quoteBoxes = [...promise.matchAll(/<div class="translation"[^>]*>/g)].map((m) => m[0]);
  const excerptBoxes = [...html.slice(html.indexOf('id="x1"')).split('</li>')[0].matchAll(/<div class="translation"[^>]*>/g)].map((m) => m[0]);
  for (const [where, boxes] of [['quote', quoteBoxes], ['excerpt', excerptBoxes]]) {
    assert.deepEqual(boxes, ['<div class="translation" data-pl-only="fr" lang="fr">', '<div class="translation" data-pl-only="en" lang="en">'], where);
    for (const pl of ['en', 'fr']) assert.equal(boxes.filter((b) => !hiddenBy(b, { pl, tr: 'off' })).length, 1, `${where}: the ${pl} copy is open on first render`);
  }
});

test('desk v2 §2.1, §5: one action row with B, K, X in "More"; L in the header and the keys list, verdict queue only; the client keeps it', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const [item] = s.desk.verdictQueue().items;
  const html = s.desk.verdictPage(item.id);
  assert.equal(html.match(/role="toolbar"/g).length, 1);
  const bar = html.slice(html.indexOf('role="toolbar"'), html.indexOf('<p hidden>'));
  const more = bar.slice(bar.indexOf('<details class="more">'), bar.indexOf('</details>'));
  for (const k of ['b', 'k', 'x']) assert.ok(more.includes(`data-key="${k}"`), `${k} in More`);
  for (const k of ['c', '1', '2', 'e', 's', 'z', 'q', '?']) assert.ok(bar.includes(`data-key="${k}"`) && !more.includes(`data-key="${k}"`), `${k} in the bar`);
  assert.match(bar, /<button type="button" data-key="1" data-act="adopt" data-vote="1" [^>]*aria-label="Adopt vote 1"[^>]*><kbd>1<\/kbd><\/button>/);
  assert.match(html, /<header class="desk-head">[\s\S]*<button type="button" data-key="l" data-lang-toggle[^>]*><span data-pl-only="en">Page language: English<\/span><span data-pl-only="fr">Page language: French<\/span> <kbd>L<\/kbd><\/button>[\s\S]*<\/header>/);
  assert.match(html, /<dt><kbd>L<\/kbd><\/dt><dd>switch the page language/);
  assert.match(html, /<span>Item 1 of 1<\/span>/);
  assert.match(html, /<ul class="tabs"><li><a href="\/verdicts" aria-current="page">Verdicts · 1 left<\/a><\/li><li><a href="\/candidates">Candidates/);
  assert.doesNotMatch(s.desk.candidatePage(), /data-key="l"|data-lang-toggle/);
  // The edit dialog: six verdicts in our order, both summaries, both "what is missing", the rules; a save and a discard button.
  const edit = html.slice(html.indexOf('<form class="panel edit dialog" id="edit-panel"'));
  assert.deepEqual([...edit.matchAll(/<option value="([a-z_]+)"/g)].map((m) => m[1]), ['unverifiable', 'pending', 'to_evaluate', 'came_true', 'partly_came_true', 'not_came_true']);
  for (const f of ['summary_fr', 'summary_en', 'open_question_fr', 'open_question_en', 'rules_applied']) assert.match(edit, new RegExp(`name="${f}"`));
  assert.match(edit, /<button type="button" data-close><kbd>Esc<\/kbd> Discard<\/button><button type="submit" class="primary"><kbd>Ctrl\+Enter<\/kbd> Save<\/button>/);

  const client = readFileSync(new URL('../src/desk-assets/desk-client.js', import.meta.url), 'utf8');
  assert.match(client, /root\.dataset\.pl = localStorage\.getItem\(LANG_KEY\) === 'fr' \? 'fr' : 'en';/, 'the language survives a reload');
  assert.ok(client.indexOf("hasAttribute('data-lang-toggle')") < client.indexOf("b.dataset.act === 'adopt'"), 'the L branch comes before the actions');
  assert.match(client, /closest\('details\.more'\)\?\.removeAttribute\('open'\)/);
  assert.match(client, /header\.desk-head button\[data-key\]'\)\) wire\(b\)/, 'the header\'s L button works after a refresh');
  // Decision 0027: no countdown; the unanimous list's button posts the ticked lines with their round and hash.
  assert.match(client, /post\('\/api\/confirm-unanimous', \{ items, unticked, seconds \}\)/);
  assert.match(client, /round: Number\(b\.dataset\.round\), shown: b\.dataset\.shown/);
});

test('desk v2 A8: a vague item has no criteria column, says "No deadline", and asks for the reason', (t) => {
  const s = setup(t);
  addClaim(s.db, s.origin, {
    quote_original: 'Nous baisserons Y.', quote_en: 'We will lower Y.', source_locator: '§2', verifiability: 'vague',
    criteria_fr: null, criteria_en: null, deadline: null, deadline_basis: null, said_on: '2022-03-17',
  });
  const [item] = s.desk.verdictQueue().items;
  const html = s.desk.verdictPage(item.id);
  const promise = section(html, '<section class="card promise"');
  assert.doesNotMatch(promise, /Criteria/);
  assert.match(promise, /<li class="none">No deadline<\/li>/);
  assert.match(promise, /Promise · Economy · Vague/);
  assert.match(html, /No reason written yet\. Press <kbd>E<\/kbd> to write it in French and English\./);
  assert.match(html, /a vague item can only be “Unverifiable”; the reason is yours/);
  assert.match(html, /write the summary and the open question, why it cannot be checked, in French and English \(E\).*Fix it here with <kbd>E<\/kbd>\./);
  assert.match(html, /<label class="label" for="v-summary_fr">Why this cannot be checked \(FR\)<\/label>/);
  assert.doesNotMatch(html, /data-key="k"|data-key="1"/, 'no wrong-kind or adopt keys without a pack');
});

test('desk v2 A9, §8 check 20: an undecoded entity in an excerpt is pointed out, never decoded by the page', (t) => {
  const s = setup(t);
  importOne(s);
  const packPath = writePack(s);
  // The round's votes are then about another version of the pack; only the page is checked here.
  const pack = JSON.parse(readFileSync(packPath, 'utf8'));
  pack.excerpts[0].text = 'La loi n&deg; 2020-1525 est en vigueur.';
  writeFileSync(packPath, JSON.stringify(pack));
  const [item] = s.desk.verdictQueue().items;
  const html = s.desk.verdictPage(item.id);
  assert.match(html, /<p>La loi n&amp;deg; 2020-1525 est en vigueur\.<\/p><\/div><p class="entity-note" lang="en">This text contains an undecoded HTML entity \(“&amp;deg;”\): send it back \(<kbd>B<\/kbd>, 1 Evidence pack\)\.<\/p>/);
  assert.doesNotMatch(html, /n° 2020/);
});

// ---------------------------------------------------------------- review of desk v2 (coordinator, 2026-12-07)


test('desk v2 review 1: the seats are the round\'s jury, never the settings file; a vote refused as not in the round is no seat', (t) => {
  // The verdict page does not read jury-members.json at all, so a malformed one cannot break /verdicts.
  const deskSource = readFileSync(new URL('../src/desk.js', import.meta.url), 'utf8');
  assert.doesNotMatch(deskSource, /loadJury|JURY_CONFIG_PATH|jury-members/);
  // Round 1 was closed with Gemini on (the settings file has it off): its seat holds its vote.
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true']);
  let [item] = s.desk.verdictQueue().items;
  let html = s.desk.verdictPage(item.id);
  assert.deepEqual(seatsOf(html), ['OpenAI · Vote 3 Came true', 'Anthropic · Vote 1 Came true', 'Google · Vote 2 Came true', 'Mistral · Reserved']);
  assert.match(html, /Round 1 · 3 active, 1 reserved/);
  // A round line naming a jury without Gemini but listing its vote: the vote is refused, and Gemini is no seat of the round.
  const s2 = setup(t);
  importOne(s2);
  writePack(s2, ['came_true', 'came_true', 'not_came_true'], { close: false });
  const r = closeRound(packPathOf(s2));
  forceRound(packPathOf(s2), ['c1.vote-anthropic-subscription.json', 'c1.vote-gemini-api.json', 'c1.vote-openai-subscription.json'], r.closed.jury);
  [item] = s2.desk.verdictQueue().items;
  assert.equal(item.p.votes.find((v) => v.file === 'c1.vote-gemini-api.json').valid, false);
  html = s2.desk.verdictPage(item.id);
  assert.deepEqual(seatsOf(html), ['OpenAI · Vote 3 Came true', 'Anthropic · Vote 1 Came true', 'Google · Reserved', 'Mistral · Reserved']);
  assert.match(html, /Round \d+ · 2 active, 2 reserved/);
  // A member of the round whose vote is refused has a seat without a vote.
  const s3 = setup(t);
  importOne(s3);
  writePack(s3);
  const vote = JSON.parse(readFileSync(join(s3.packDir, 'c1.vote-anthropic-subscription.json'), 'utf8'));
  writeFileSync(join(s3.packDir, 'c1.vote-anthropic-subscription.json'), JSON.stringify({ ...vote, via: 'api' }));
  forceRound(packPathOf(s3), ['c1.vote-anthropic-subscription.json', 'c1.vote-openai-subscription.json'], readRounds(packPathOf(s3))[0].jury);
  [item] = s3.desk.verdictQueue().items;
  assert.deepEqual(seatsOf(s3.desk.verdictPage(item.id)), ['OpenAI · Vote 2 Came true', 'Anthropic · No vote this round', 'Google · Reserved', 'Mistral · Reserved']);
});

test('desk v2 review 4, 5: the keys list names the real adopt keys; the "More" menu closes on Esc and on a click outside', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true']);
  const [item] = s.desk.verdictQueue().items;
  assert.match(s.desk.verdictPage(item.id), /<dt><kbd>1–3<\/kbd><\/dt><dd>adopt vote n<\/dd>/);
  const s2 = setup(t);
  importOne(s2);
  writePack(s2);
  assert.match(s2.desk.verdictPage(s2.desk.verdictQueue().items[0].id), /<dt><kbd>1–2<\/kbd><\/dt><dd>adopt vote n<\/dd>/);
  const s3 = setup(t);
  addClaim(s3.db, s3.origin, { quote_original: 'Nous baisserons Y.', quote_en: 'We will lower Y.', source_locator: '§2', verifiability: 'vague', criteria_fr: null, criteria_en: null, deadline: null, deadline_basis: null, said_on: '2022-03-17' });
  assert.doesNotMatch(s3.desk.verdictPage(s3.desk.verdictQueue().items[0].id), /adopt vote/, 'no adopt keys without a jury');
  const client = readFileSync(new URL('../src/desk-assets/desk-client.js', import.meta.url), 'utf8');
  assert.match(client, /if \(ev\.key === 'Escape' && \$\('details\.more\[open\]'\)\) \{ ev\.preventDefault\(\); closeMenus\(\); return; \}/);
  assert.match(client, /addEventListener\('click', \(ev\) => closeMenus\(ev\.target instanceof Element \? ev\.target\.closest\('details\.more'\) : null\)\);/);
});

test('0026: a hand vote taken after a round closed with two votes reaches the desk as a new round, labelled as entered by hand', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  let [item] = s.desk.verdictQueue().items;
  assert.match(s.desk.verdictPage(item.id), /Round 1 · 2 active, 2 reserved/);
  const reply = `Voici mon verdict :\n\`\`\`json\n${JSON.stringify({
    verdict: 'came_true', rules_applied: ['EA-1', 'EV-1'], evidence: [{ source_id: s.law, excerpt: 'X est en vigueur depuis 2025.', locator: '§2', pdf_page: null }],
    reasoning: 'r', open_question_fr: null, open_question_en: null, summary_fr: 'X est en vigueur (Mistral).', summary_en: 'X is in force (Mistral).',
  })}\n\`\`\``;
  takeManualVote(s.db, packPathOf(s), reply, { member: 'mistral', model: 'Mistral Medium 3.2', checkOptions: { evidenceDir: s.evidenceDir, textDir: s.opts.textDir } });
  const withMistral = { ...TEST_JURY, members: { ...TEST_JURY.members, mistral: { channel: 'manual', model: 'le-chat' } } };
  assert.equal(closeRound(packPathOf(s), { jury: withMistral }).closed.round, 2);
  [item] = s.desk.verdictQueue().items;
  const html = s.desk.verdictPage(item.id);
  assert.deepEqual(seatsOf(html), ['OpenAI · Vote 3 Came true', 'Anthropic · Vote 1 Came true', 'Google · Reserved', 'Mistral · Vote 2 Came true']);
  assert.match(html, /Round 2 · 3 active, 1 reserved/);
  assert.match(html, /Mistral Medium 3\.2 · entered by hand by the founder/);
});

// ---------------------------------------------------------------- decision 0027: one batch at a time, unanimous items in one click, no countdown

const pubRows = (s) => s.db.prepare('SELECT * FROM publications ORDER BY id').all();
/** The unanimous list as the page shows it: [{ item, round, shown }] per ticked line. */
const unanimousLines = (html) => [...html.matchAll(/<input type="checkbox" name="unanimous" value="([^"]+)" data-round="(\d+)" data-shown="([0-9a-f]{64})" checked>/g)]
  .map((m) => ({ item: m[1], round: Number(m[2]), shown: m[3] }));

test('0027: three jurors with the same verdict and every check passed are listed as unanimous, ticked; 2:1, a missing vote, a failed check are not', (t) => {
  // Three of three agree, every check passes: listed, ticked, with speaker, quote and verdict.
  let s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true']);
  let [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true, item.stops.join(' | '));
  assert.equal(item.oneClick, true);
  let html = s.desk.verdictPage();
  const list = section(html, '<section class="card unanimous"');
  assert.deepEqual(unanimousLines(list).map((x) => x.item), [item.id]);
  assert.match(list, /Test Subject/);
  assert.match(list, /<q lang="fr">Nous ferons X avant 2027\.<\/q>/);
  assert.match(list, /data-v="came_true"/);
  assert.match(list, /<button type="button" data-bulk class="primary">Confirm <span data-bulk-n>1<\/span><\/button>/);
  assert.doesNotMatch(html, /class="card decision"/, 'nothing is left one by one: no item page under the list');

  // 2 : 1: not listed; the item is reviewed one by one.
  s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'not_came_true']);
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.oneClick, false);
  html = s.desk.verdictPage();
  assert.equal(section(html, '<section class="card unanimous"'), '');
  assert.match(html, /class="card decision"/);

  // A juror of the settings did not vote (two of three, both agree): not listed.
  s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true']);
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true, 'C works one by one');
  assert.equal(item.oneClick, false);
  assert.equal(section(s.desk.verdictPage(), '<section class="card unanimous"'), '');

  // Three agree but a check the confirm path runs stops it (a missing English translation of the excerpt): not listed.
  s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true'], { textEn: false });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, false);
  assert.match(item.stops.join(), /missing its French or English version/);
  assert.equal(item.oneClick, false);
  assert.equal(section(s.desk.verdictPage(), '<section class="card unanimous"'), '');
});

test('0027: an untick is logged, so after a restart the item is still reviewed one by one; Z takes it back', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true']);
  let [item] = s.desk.verdictQueue().items;
  assert.equal(item.oneClick, true);
  const r = s.desk.confirmUnanimous([], null, [item.id]);
  assert.match(r.toast, /1 item moved to the one-by-one queue; nothing was written/);
  assert.equal(pubRows(s).length, 0);
  assert.equal(readActions(s.logPath).at(-1).action, 'hold_one_by_one');
  const restarted = createDesk({ db: s.db, packDirs: [s.packDir], unanimousJurors: TEST_JURORS, ...s.opts });
  [item] = restarted.verdictQueue().items;
  assert.equal(item.oneClick, false);
  const html = restarted.verdictPage();
  assert.equal(section(html, '<section class="card unanimous"'), '');
  assert.match(html, new RegExp(`data-item="${item.id}"`), 'shown one by one');
  s.desk.undo();
  assert.equal(s.desk.verdictQueue().items[0].oneClick, true, 'undone: back in the list');
});

test('0027: the three jurors are the companies the decision names, whatever the settings switch on; a missing one keeps the item one by one', (t) => {
  // The default desk: OpenAI, Anthropic and Mistral. Three votes with Gemini instead of Mistral: not listed.
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true']);
  const desk = createDesk({ db: s.db, packDirs: [s.packDir], ...s.opts });
  let [item] = desk.verdictQueue().items;
  assert.equal(item.unanimous, true);
  assert.equal(item.oneClick, false, 'Mistral has no vote');
  // A round with Mistral's hand vote (decision 0026) and the two others, all agreeing: listed.
  const t2 = setup(t);
  importOne(t2);
  writePack(t2);
  const reply = `\`\`\`json\n${JSON.stringify({
    verdict: 'came_true', rules_applied: ['EA-1', 'EV-1'], evidence: [{ source_id: t2.law, excerpt: 'X est en vigueur depuis 2025.', locator: '§2', pdf_page: null }],
    reasoning: 'r', open_question_fr: null, open_question_en: null, summary_fr: 'X est en vigueur (Mistral).', summary_en: 'X is in force (Mistral).',
  })}\n\`\`\``;
  takeManualVote(t2.db, packPathOf(t2), reply, { member: 'mistral', model: 'Mistral Medium 3.2', checkOptions: { evidenceDir: t2.evidenceDir, textDir: t2.opts.textDir } });
  closeRound(packPathOf(t2), { jury: { ...TEST_JURY, members: { ...TEST_JURY.members, mistral: { channel: 'manual', model: 'le-chat' } } } });
  const desk2 = createDesk({ db: t2.db, packDirs: [t2.packDir], ...t2.opts });
  [item] = desk2.verdictQueue().items;
  assert.equal(item.oneClick, true, item.stops.join(' | '));
});

test('0027 review 2: a published item with a new unanimous round is not listed; it is corrected one by one', (t) => {
  const s = setup(t);
  importOne(s);
  s.db.prepare("UPDATE claims SET deadline = '2027-12-31'").run();
  const claim = { deadline: '2027-12-31' };
  writePack(s, ['pending', 'pending'], { claim });
  let [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown: shownOf(s, item.id), seconds: 2 });
  writePack(s, ['came_true', 'came_true', 'came_true'], { claim });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true);
  assert.equal(item.unanimous, true);
  assert.equal(item.oneClick, false);
  assert.equal(section(s.desk.verdictPage(), '<section class="card unanimous"'), '');
});

test('0027 addenda: three jurors agreeing waive the publisher tick; no item waits for the PDF; unopened PDFs are logged', (t) => {
  // Unanimous, evidence quotes figures from an unopened PDF, publisher official and never ticked: listed and confirmable.
  let s = setup(t, { pdfLaw: true, lawKind: 'official' });
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true']);
  let [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true, item.stops.join(' | '));
  assert.equal(item.oneClick, true);
  assert.deepEqual(item.waived, { pdfs: [s.law], publishers: ['JO'] });
  const html = s.desk.verdictPage();
  assert.match(section(html, '<section class="card unanimous"'), /original PDF not opened/);
  // The item page names what was not done: the PDF and the unticked publisher.
  const page = s.desk.verdictPage(item.id);
  assert.match(page, /Original PDF not opened \(not required, decision 0027 addendum 2\): source \d+\./);
  assert.match(page, /The three jurors agree, so ticking a first-time official publisher is not required \(decision 0027 addendum\): official publisher “JO” not ticked\./);
  const r = s.desk.confirmUnanimous(unanimousLines(html), 3);
  assert.equal(r.written.length, 1, JSON.stringify(r.refused));
  // The confirm log line records what was waived, bulk or one by one.
  assert.deepEqual(readActions(s.logPath).find((e) => e.action === 'confirm').waived, { pdfs: [s.law], publishers: ['JO'] });
  {
    const one = setup(t, { pdfLaw: true, lawKind: 'official' });
    importOne(one);
    writePack(one, ['came_true', 'came_true', 'came_true']);
    const [x] = one.desk.verdictQueue().items;
    one.desk.verdictAction({ item: x.id, round: 1, action: 'confirm', shown: shownOf(one, x.id), seconds: 2 });
    assert.deepEqual(readActions(one.logPath).find((e) => e.action === 'confirm').waived, { pdfs: [one.law], publishers: ['JO'] });
  }
  // 2 : 1 with the same unopened PDF and unticked publisher: only the tick stops it; once ticked, it confirms and logs the PDF.
  s = setup(t, { pdfLaw: true, lawKind: 'official' });
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'not_came_true']);
  [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: 1, action: 'adopt', vote: 1 });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, false);
  assert.deepEqual(item.stops, ['first use of the official publisher “JO”: check that it is an official body and tick it (T)']);
  assert.deepEqual(item.waived, { pdfs: [s.law], publishers: [] });
  s.desk.verdictAction({ item: item.id, action: 'tick_publisher' });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.canConfirm, true, item.stops.join(' | '));
  s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown: shownOf(s, item.id), seconds: 2 });
  assert.deepEqual(readActions(s.logPath).find((e) => e.action === 'confirm').waived, { pdfs: [s.law], publishers: [] });
  // A published item whose new round is three-to-nothing: both acts stay, and it is not listed.
  s = setup(t, { pdfLaw: true, lawKind: 'official' });
  importOne(s);
  s.db.prepare("UPDATE claims SET deadline = '2027-12-31'").run();
  writePack(s, ['pending', 'pending'], { claim: { deadline: '2027-12-31' } });
  [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, action: 'tick_publisher' });
  const nonce = new RegExp(`/original/${s.law}\\?view=([0-9a-f]{32})`).exec(s.desk.verdictPage(item.id))[1];
  s.desk.markOpened(nonce, s.law);
  s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown: shownOf(s, item.id), seconds: 2 });
  assert.equal(pubRows(s).length, 1);
  // A new round under another official publisher is not needed: a new round alone resets the PDF-open act.
  writePack(s, ['came_true', 'came_true', 'came_true'], { claim: { deadline: '2027-12-31' } });
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.unanimous, true);
  assert.equal(item.agreed, false);
  assert.deepEqual(item.waived, { pdfs: [s.law], publishers: [] }, 'a new round resets the opening: the PDF is unopened again');
  assert.equal(item.canConfirm, true, item.stops.join(" | "));
  assert.equal(item.oneClick, false);
  // Unanimous but only two of the three jurors: no waiver either.
  s = setup(t, { pdfLaw: true });
  importOne(s);
  writePack(s, ['came_true', 'came_true']);
  [item] = s.desk.verdictQueue().items;
  assert.equal(item.agreed, false);
  assert.equal(item.canConfirm, true, item.stops.join(' | '));
  assert.deepEqual(item.waived, { pdfs: [s.law], publishers: [] });
});

test('0027: a bulk confirmation writes the same ledger entry and log line as a confirmation one by one', (t) => {
  const one = setup(t);
  importOne(one);
  writePack(one, ['came_true', 'came_true', 'came_true']);
  const [a] = one.desk.verdictQueue().items;
  one.desk.verdictAction({ item: a.id, round: roundOf(one, a.id), action: 'confirm', shown: shownOf(one, a.id), seconds: 10 });

  const bulk = setup(t);
  importOne(bulk);
  writePack(bulk, ['came_true', 'came_true', 'came_true']);
  const lines = unanimousLines(bulk.desk.verdictPage());
  assert.equal(lines.length, 1);
  const r = bulk.desk.confirmUnanimous(lines, 10);
  assert.deepEqual([r.written.length, r.refused.length], [1, 0]);
  assert.match(r.toast, /Confirmed 1 of 1 unanimous item/);

  const strip = (p) => ({ ...p, id: null, confirmed_at: null });
  assert.deepEqual(pubRows(bulk).map(strip), pubRows(one).map(strip), 'same snapshot, confirmed by the founder, same review seconds');
  assert.equal(pubRows(bulk)[0].confirmed_by, 'founder');
  // round_id hashes the time the round was closed, which differs between the two setups; it is the closed round's id in both.
  const confirmLine = (s) => {
    const { id: _i, at: _a, round_id: roundId, ...rest } = readActions(s.logPath).find((e) => e.action === 'confirm');
    assert.equal(roundId, readRounds(packPathOf(s)).at(-1).id);
    return rest;
  };
  assert.deepEqual(confirmLine(bulk), confirmLine(one));
  assert.equal(bulk.desk.verdictQueue().items.length, 0, 'done');
});

test('0027: an item a check refuses at the bulk confirmation is not written and stays in the queue, with the reason', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true']);
  const lines = unanimousLines(s.desk.verdictPage());
  // Something changed after the list was shown: what C would publish is no longer what the founder saw.
  s.db.prepare("UPDATE subjects SET name = 'Corrected Name'").run();
  const r = s.desk.confirmUnanimous(lines, 4);
  assert.deepEqual([r.written.length, r.refused.length], [0, 1]);
  assert.match(r.refused[0].why, /out of date/);
  assert.match(r.toast, /Confirmed 0 of 1.*1 refused and still in the queue: item #\d+: .*out of date/s);
  assert.equal(pubRows(s).length, 0);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdicts').get().n, 0, 'the vote was not adopted either');
  assert.equal(s.desk.verdictQueue().items.length, 1, 'still queued');
  // The page's seconds are shared only over the lines that are written: a stale line takes none.
  const fresh = unanimousLines(s.desk.verdictPage());
  const r3 = s.desk.confirmUnanimous([{ ...fresh[0], shown: lines[0].shown }, fresh[0]], 10);
  assert.deepEqual([r3.written.length, r3.refused.length], [1, 1]);
  assert.equal(pubRows(s)[0].review_seconds, 10);
  // An item that is not unanimous is refused by the bulk path, even if a request names it.
  const t2 = setup(t);
  importOne(t2);
  writePack(t2, ['came_true', 'came_true']);
  const [item] = t2.desk.verdictQueue().items;
  const r2 = t2.desk.confirmUnanimous([{ item: item.id, round: roundOf(t2, item.id), shown: shownOf(t2, item.id) }], 1);
  assert.equal(r2.written.length, 0);
  assert.match(r2.refused[0].why, /not unanimous/);
  assert.equal(pubRows(t2).length, 0);
});

test('0027: no countdown: C writes at once, there is no commit path, and no page or key list mentions a 5-second undo', async (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const [item] = s.desk.verdictQueue().items;
  const html = s.desk.verdictPage(item.id);
  assert.doesNotMatch(html, /undoes within 5 s|5 seconds|5-second|Cancel/);
  assert.match(html, /<kbd>C<\/kbd> publishes permanently, at once/);
  const text = s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id), seconds: 7 });
  assert.equal(pubRows(s).length, 1, 'written at once');
  assert.equal(pubRows(s)[0].review_seconds, 7);
  assert.match(text, /written to the ledger, entry #\d+/);
  assert.equal(s.desk.commit, undefined);
  assert.equal(s.desk.pending, undefined);
  const client = readFileSync(new URL('../src/desk-assets/desk-client.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/desk-assets/desk.css', import.meta.url), 'utf8');
  assert.doesNotMatch(client, /countdown|\/api\/commit|X-Desk-View/i);
  assert.doesNotMatch(css, /countdown/);
  const { server, origin, token } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.opts.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const headers = { Host: `127.0.0.1:${port}`, Origin: origin, 'X-Desk-Token': token, 'Content-Type': 'application/json' };
  assert.equal((await call(port, { method: 'POST', path: '/api/commit', headers, body: '{"id":"x"}' })).status, 404);
});

test('0027: the bulk confirmation through HTTP needs the token like every write and reports what was written', async (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true']);
  const { server, origin, token } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.opts.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const host = `127.0.0.1:${port}`;
  const lines = unanimousLines((await call(port, { path: '/verdicts', headers: { Host: host } })).body);
  const body = JSON.stringify({ items: lines, seconds: 6 });
  // Review blocker 1: a click within a second of the page being served (a double click) is refused, nothing written.
  const soon = await call(port, { method: 'POST', path: '/api/confirm-unanimous', headers: { Host: host, Origin: origin, 'X-Desk-Token': token, 'Content-Type': 'application/json' }, body });
  assert.equal(soon.status, 409);
  assert.match(JSON.parse(soon.body).error, /less than a second/);
  assert.equal(pubRows(s).length, 0);
  s.advance(1_100);
  const noToken = await call(port, { method: 'POST', path: '/api/confirm-unanimous', headers: { Host: host, Origin: origin, 'Content-Type': 'application/json' }, body });
  assert.equal(noToken.status, 403);
  assert.equal(pubRows(s).length, 0);
  const ok = await call(port, { method: 'POST', path: '/api/confirm-unanimous', headers: { Host: host, Origin: origin, 'X-Desk-Token': token, 'Content-Type': 'application/json' }, body });
  assert.equal(ok.status, 200);
  const r = JSON.parse(ok.body);
  assert.equal(r.ok, true);
  assert.match(r.toast, /Confirmed 1 of 1/);
  assert.equal(pubRows(s).length, 1);
  assert.equal(pubRows(s)[0].review_seconds, 6);
});

test('0027: the desk shows one batch (pack folder) at a time; the default is the first with items waiting; keys cannot collide', (t) => {
  const s = setup(t);
  importOne(s);
  // Two folders with the same name under different parents, and one named like the vague-or-hedged batch.
  const dirA = join(s.dir, 'a', 'packs');
  const dirB = join(s.dir, 'b', 'packs');
  const dirV = join(s.dir, 'vague-or-hedged');
  for (const d of [dirA, dirB, dirV]) mkdirSync(d, { recursive: true });
  writePack({ ...s, packDir: dirB });
  const desk = createDesk({ db: s.db, packDirs: [dirA, dirB, dirV], unanimousJurors: TEST_JURORS, batchRoot: s.dir, ...s.opts });
  const [item] = desk.verdictQueue().items;
  assert.equal(item.batch, 'pack:b/packs');
  let html = desk.verdictPage();
  assert.match(html, /<nav class="batches" aria-label="Batches">/);
  assert.match(html, /<a href="\/verdicts\?batch=pack%3Ab%2Fpacks" aria-current="page">b\/packs · 1<\/a>/, 'the first batch with items waiting');
  assert.match(html, /<a href="\/verdicts\?batch=pack%3Aa%2Fpacks">a\/packs · 0<\/a>/);
  assert.match(html, /<a href="\/verdicts\?batch=pack%3Avague-or-hedged">vague-or-hedged · 0<\/a>/);
  assert.match(html, /data-batch="pack:b\/packs"/);
  assert.match(html, new RegExp(`data-item="${item.id}"`));
  // Batch a/packs chosen: nothing of b/packs is shown, and the choice is kept for the next page.
  html = desk.verdictPage(null, { batch: 'pack:a/packs' });
  assert.match(html, /No verdicts waiting in this batch/);
  assert.doesNotMatch(html, new RegExp(`data-item="${item.id}"`));
  assert.match(desk.verdictPage(), /No verdicts waiting in this batch/);
});

test('0027: the default batch is the first with something to confirm, else the first with items waiting', (t) => {
  const s = setup(t);
  importOne(s);
  const dirA = join(s.dir, 'a');
  const dirB = join(s.dir, 'b');
  for (const d of [dirA, dirB]) mkdirSync(d, { recursive: true });
  // Batch a: the pack's round is not closed (waiting, nothing to confirm). Batch b: the same item, a closed round.
  writePack({ ...s, packDir: dirA }, ['came_true', 'came_true'], { close: false });
  let desk = createDesk({ db: s.db, packDirs: [dirA, dirB], unanimousJurors: TEST_JURORS, batchRoot: s.dir, ...s.opts });
  assert.match(desk.verdictPage(), /data-batch="pack:a"/, 'nothing confirmable anywhere: the first with items waiting');
  rmSync(join(dirA, 'c1.pack.json'));
  // Batch a now holds a pack for a second item, accepted from the candidate queue, still without a closed round.
  s.desk.candidateAction({ item: s.key(2), action: 'accept' });
  writePack({ ...s, packDir: dirA }, ['came_true', 'came_true'], { close: false, claim: { quote_original: CANDIDATES[1].quote_original, quote_en: CANDIDATES[1].quote_en } });
  writePack({ ...s, packDir: dirB });
  desk = createDesk({ db: s.db, packDirs: [dirA, dirB], unanimousJurors: TEST_JURORS, batchRoot: s.dir, ...s.opts });
  const items = desk.verdictQueue().items;
  assert.ok(items.some((x) => x.batch === 'pack:a' && !x.canConfirm) && items.some((x) => x.batch === 'pack:b' && x.canConfirm), JSON.stringify(items.map((x) => [x.batch, x.canConfirm])));
  assert.match(desk.verdictPage(), /data-batch="pack:b"/);
});

test('0027 review blocker 1: a held or doubled C cannot confirm the next item unseen', async (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const { server, origin, token } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.opts.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const host = `127.0.0.1:${port}`;
  const headers = { Host: host, Origin: origin, 'X-Desk-Token': token, 'Content-Type': 'application/json' };
  const item = s.desk.verdictQueue().items[0].id;
  await call(port, { path: '/verdicts', headers: { Host: host } });
  const body = JSON.stringify({ queue: 'verdict', item, round: 1, shown: s.desk.verdictView(item).shown, action: 'confirm', seconds: 3 });
  const soon = await call(port, { method: 'POST', path: '/api/action', headers, body });
  assert.equal(soon.status, 409);
  assert.match(JSON.parse(soon.body).error, /less than a second/);
  assert.equal(pubRows(s).length, 0);
  s.advance(1_100);
  assert.equal((await call(port, { method: 'POST', path: '/api/action', headers, body })).status, 200);
  assert.equal(pubRows(s).length, 1);
  // The browser ignores key repeat and waits a second after each page swap before C or the bulk button act.
  const client = readFileSync(new URL('../src/desk-assets/desk-client.js', import.meta.url), 'utf8');
  assert.match(client, /if \(ev\.repeat\) return;/);
  assert.match(client, /function tooSoon\(\)/);
  assert.match(client, /data\.action === 'confirm' && tooSoon\(\)/);
  assert.match(client, /if \(tooSoon\(\)\) return;/);
});

// ---------------------------------------------------------------- Admin (design/desk-admin.md, decision 0029)

test('admin §7 regression: a withdrawn item does not come back into the verdict queue, and C is refused', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s);
  const [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id), seconds: 3 });
  assert.equal(s.desk.verdictQueue().items.length, 0, 'published and unchanged: done');
  withdraw(s.db, item.claimId, 'founder', { noteFr: 'Retiré.', noteEn: 'Withdrawn.' });
  assert.deepEqual(s.desk.verdictQueue().items.map((x) => x.id), [], 'a withdrawal does not put the item back in the queue');
  assert.throws(() => s.desk.verdictAction({ item: item.id, round: 1, action: 'confirm', shown: 'f'.repeat(64), seconds: 1 }), /withdrawn/);
  assert.equal(s.db.prepare("SELECT status FROM current_publications WHERE claim_id = ?").get(item.claimId).status, 'withdrawn', 'nothing re-published');
});

test('admin §7 regression: a withdrawn vague item does not come back either', (t) => {
  const s = setup(t);
  const claimId = addClaim(s.db, s.origin, {
    quote_original: 'Nous baisserons Y.', quote_en: 'We will lower Y.', source_locator: '§2', verifiability: 'vague',
    criteria_fr: null, criteria_en: null, deadline: null, deadline_basis: null, said_on: '2022-03-17',
  });
  s.desk.verdictAction({ item: `c${claimId}`, action: 'edit', fields: { summary_fr: 'Rien de mesurable.', summary_en: 'Nothing measurable.', open_question_fr: 'Aucun seuil ni date.', open_question_en: 'No threshold and no date.' } });
  s.desk.verdictAction({ item: `c${claimId}`, action: 'confirm', shown: shownOf(s, `c${claimId}`), seconds: 2 });
  withdraw(s.db, claimId, 'founder', { noteFr: 'Retiré.', noteEn: 'Withdrawn.' });
  assert.deepEqual(s.desk.verdictQueue().items.map((x) => x.id), []);
  assert.throws(() => s.desk.verdictAction({ item: `c${claimId}`, action: 'confirm', shown: 'f'.repeat(64), seconds: 1 }), /withdrawn/);
});

/** The pack item c1, confirmed: the published item most admin tests start from. Returns its ledger entry id. */
function publishPackItem(s) {
  importOne(s);
  writePack(s);
  const [item] = s.desk.verdictQueue().items;
  s.desk.verdictAction({ item: item.id, round: roundOf(s, item.id), action: 'confirm', shown: shownOf(s, item.id), seconds: 3 });
  return lastPublicationId(s);
}
/** A vague item of subject 1, written and confirmed at the desk; `publish: false` leaves it in the queue. */
function vagueItem(s, n, { publish = true } = {}) {
  const id = addClaim(s.db, s.origin, {
    quote_original: `Nous ferons mieux, numéro ${n}.`, quote_en: `We will do better, number ${n}.`, source_locator: '§2', verifiability: 'vague',
    criteria_fr: null, criteria_en: null, deadline: null, deadline_basis: null, said_on: '2022-03-17',
  });
  if (!publish) return id;
  s.desk.verdictAction({ item: `c${id}`, action: 'edit', fields: { summary_fr: `Rien de mesurable ${n}.`, summary_en: `Nothing measurable ${n}.`, open_question_fr: 'Aucun seuil ni date.', open_question_en: 'No threshold and no date.' } });
  s.desk.verdictAction({ item: `c${id}`, action: 'confirm', shown: shownOf(s, `c${id}`), seconds: 1 });
  return id;
}
const adminLines = (s) => readActions(s.logPath).filter((e) => e.queue === 'admin');
const NOTES = { note_fr: 'La citation n’a pas pu être rapprochée de la source indiquée.', note_en: 'The quote could not be matched to the source cited.' };

test('admin §4: R sends a published item to Verdicts; unchanged C is refused; E then C writes one new version; the reopen lapses', (t) => {
  const s = setup(t);
  const entry = publishPackItem(s);
  assert.equal(s.desk.verdictQueue().items.length, 0, 'published and unchanged: not reachable before the reopen');
  assert.throws(() => s.desk.adminAction({ action: 'reopen', item: 'c1', entry: entry + 1 }), /changed since this page was shown/);
  const r = s.desk.adminAction({ action: 'reopen', item: 'c1', entry });
  assert.equal(r.next, '/verdicts?item=c1');
  const line = adminLines(s).at(-1);
  assert.deepEqual([line.action, line.item, line.claim_id, line.publication_id, line.by], ['reopen', 'c1', 1, entry, 'founder']);
  let item = s.desk.verdictView('c1');
  assert.equal(item.reopen.withdrawn, false);
  assert.equal(item.oneClick, false, 'never in the unanimous list');
  assert.equal(item.canConfirm, false);
  assert.match(item.stops.join(), /nothing has changed since the last confirmation/);
  assert.match(s.desk.verdictPage('c1'), /Reopened for correction from Admin\. Public now: <span class="verdict" data-v="came_true">Came true<\/span>/);
  assert.match(s.desk.adminPage(), /Reopened for correction<\/h2>[\s\S]*Cancel reopen/);

  s.desk.verdictAction({ item: 'c1', round: roundOf(s, 'c1'), action: 'edit', fields: { verdict: 'came_true', summary_fr: 'X est en vigueur, résumé corrigé.', summary_en: 'X is in force, summary corrected.' } });
  item = s.desk.verdictView('c1');
  assert.equal(item.canConfirm, true, item.stops.join('; '));
  s.desk.verdictAction({ item: 'c1', round: roundOf(s, 'c1'), action: 'confirm', shown: shownOf(s, 'c1'), seconds: 7 });
  const rows = pubRows(s);
  assert.deepEqual(rows.map((x) => x.status), ['published', 'published']);
  assert.equal(rows[1].confirmed_by, 'founder');
  assert.equal(rows[1].review_seconds, 7);
  assert.equal(s.desk.verdictQueue().items.length, 0, 'the reopen lapsed with the new ledger entry');
  assert.doesNotMatch(s.desk.adminPage(), /Reopened for correction<\/h2>/);
});

test('admin §4: Z and "Cancel reopen" undo a reopen; edits made meanwhile stay unconfirmed, not public', (t) => {
  const s = setup(t);
  const entry = publishPackItem(s);
  s.desk.adminAction({ action: 'reopen', item: 'c1', entry });
  assert.equal(s.desk.verdictQueue().items.length, 1);
  const u = s.desk.undo();
  assert.equal(u.queue, 'admin');
  assert.equal(s.desk.verdictQueue().items.length, 0);
  s.desk.adminAction({ action: 'reopen', item: 'c1', entry });
  s.desk.verdictAction({ item: 'c1', round: roundOf(s, 'c1'), action: 'edit', fields: { verdict: 'came_true', summary_fr: 'Autre résumé.', summary_en: 'Another summary.' } });
  s.desk.adminAction({ action: 'cancel_reopen', item: 'c1' });
  assert.throws(() => s.desk.adminAction({ action: 'cancel_reopen', item: 'c1' }), /not reopened/);
  assert.equal(pubRows(s).length, 1, 'nothing public changed');
  assert.match(s.desk.adminPage({ item: 'c1' }), /The workspace differs from what is public: verdict\.summary_fr, verdict\.summary_en/);
  assert.match(s.desk.adminPage({ q: '1' }), /Changed, not confirmed/);
});

test('admin §4: a reopen is refused before writing when the item\'s pack is not loaded', (t) => {
  const s = setup(t);
  const entry = publishPackItem(s);
  const other = createDesk({ db: s.db, packDirs: [], unanimousJurors: TEST_JURORS, batchRoot: s.dir, ...s.opts });
  const n = readActions(s.logPath).length;
  assert.throws(() => other.adminAction({ action: 'reopen', item: 'c1', entry }), /no evidence pack among the folders this desk was started with/);
  assert.equal(readActions(s.logPath).length, n);
});

test('admin §5: withdraw one item: both reasons, distinct; one withdrawn row and one log line; not in the queue after; Z cannot undo it', (t) => {
  const s = setup(t);
  const entry = publishPackItem(s);
  const vague = vagueItem(s, 2);
  const n = readActions(s.logPath).length;
  const w = (over) => s.desk.adminAction({ action: 'withdraw', item: 'c1', entry, preset: 1, seconds: 40, ...NOTES, ...over });
  assert.throws(() => w({ note_en: ' ​ ' }), /French and in English/);
  assert.throws(() => w({ note_fr: '' }), /French and in English/);
  assert.throws(() => w({ note_en: NOTES.note_fr }), /same text/);
  assert.throws(() => w({ preset: 7 }), /choose a reason, 1 to 4/);
  assert.throws(() => w({ preset: 2, repeats: 99 }), /Item 99 is not published/);
  assert.throws(() => w({ preset: 2, repeats: 1 }), /cannot repeat itself/);
  assert.throws(() => w({ preset: 2, repeats: vague, note_fr: 'Cette fiche reprend la fiche n° {n}.', note_en: 'This item repeats item {n}.' }), /fill in the number/);
  assert.throws(() => w({ entry: entry - 1 }), /changed since this page was shown/);
  assert.equal(readActions(s.logPath).length, n, 'no refusal wrote a line');
  assert.equal(pubRows(s).filter((r) => r.status === 'withdrawn').length, 0);

  const r = w({ preset: 2, repeats: vague, note_fr: `Cette fiche reprend la fiche n° ${vague}.`, note_en: `This item repeats item ${vague}.` });
  assert.match(r.toast, /Item #1 withdrawn \(ledger entry #\d+\)\. It disappears from lists at the next site build/);
  const row = pubRows(s).at(-1);
  assert.deepEqual([row.claim_id, row.status, row.note_fr, row.note_en, row.confirmed_by, row.review_seconds],
    [1, 'withdrawn', `Cette fiche reprend la fiche n° ${vague}.`, `This item repeats item ${vague}.`, 'founder', null]);
  const line = adminLines(s).at(-1);
  assert.deepEqual([line.action, line.scope, line.claim_id, line.publication_id, line.withdrew, line.preset, line.repeats, line.seconds, line.note_en],
    ['withdraw', 'item', 1, row.id, entry, 2, vague, 40, `This item repeats item ${vague}.`]);
  assert.equal(readActions(s.logPath).length, n + 1);
  assert.equal(s.desk.verdictQueue().items.length, 0);
  assert.throws(() => s.desk.undo(), /A withdrawal is public and stays in the history/);
  assert.throws(() => w({ entry: row.id }), /not public now: there is nothing to withdraw/, 'never twice');
  const page = s.desk.adminPage({ item: 'c1' });
  assert.match(page, /Withdrawn on .* \(ledger entry #\d+\)/);
  assert.match(page, /What was public before \(not shown on the site\)/);
  assert.match(page, /data-admin-act="reopen"[^>]*><kbd>R<\/kbd> Reopen to publish again/);
});

test('admin §5: the withdraw dialog: presets in both languages, the site\'s own strings in the preview, a final button with no key', (t) => {
  const s = setup(t);
  publishPackItem(s);
  const html = s.desk.adminPage({ item: 'c1' });
  const dialog = html.slice(html.indexOf('id="withdraw-panel"'));
  assert.match(dialog, /data-fr="La citation n’a pas pu être rapprochée de la source indiquée\." data-en="The quote could not be matched to the source cited\."/);
  assert.match(dialog, /data-fr="Cette fiche reprend la fiche n° \{n\}\." data-en="This item repeats item \{n\}\."/);
  assert.match(dialog, /Cet élément a été retiré des archives\.[\s\S]*This item has been withdrawn from the archive\./);
  assert.match(dialog, /Withdrawn on 22 November 2026/);
  assert.match(dialog, /Élément 1 \(retiré\)[\s\S]*Item 1 \(Withdrawn\)/);
  assert.match(dialog, /Say what is wrong with the record, not why anyone said it\./);
  const final = /<button [^>]*data-admin-final[^>]*>/.exec(dialog)[0];
  assert.ok(final.includes('disabled') && !final.includes('data-key'), final);
  assert.doesNotMatch(html, /class="[^"]*danger|red/i, 'no alarm colour');
  assert.match(html, /<li><a href="\/admin" aria-current="page">Admin<\/a><\/li>/);
  assert.match(html, /<dt><kbd>W<\/kbd><\/dt><dd>open the withdraw dialog; the withdrawal itself has no key/);
  const client = readFileSync(new URL('../src/desk-assets/desk-client.js', import.meta.url), 'utf8');
  assert.match(client, /fr\.trim\(\) !== en\.trim\(\)/, 'the page refuses two identical texts');
  assert.match(s.desk.verdictPage(), /never-published items only; a published item is withdrawn in Admin/);
});

test('admin §6: withdraw a subject: dry run, the typed count, one row per item, the list must not change, all or nothing; the hold', (t) => {
  const s = setup(t);
  publishPackItem(s);
  const a = vagueItem(s, 2);
  const b = vagueItem(s, 3);
  const waiting = vagueItem(s, 4, { publish: false });
  const html = s.desk.adminPage({ subject: '1' });
  assert.match(html, /3 published · 0 withdrawn · 1 not yet published \(in the queues\)/);
  assert.match(html, /These 3 items are public now and would each get their own withdrawal/);
  assert.match(html, /Also: 1 item of Test Subject is not yet published/);
  const list = JSON.parse(/data-list="([^"]+)"/.exec(html)[1].replace(/&quot;/g, '"'));
  assert.deepEqual(list.map((x) => x.item), ['c1', `c${a}`, `c${b}`]);
  const go = (over = {}) => s.desk.adminAction({ action: 'withdraw_subject', subject: 1, list, count: 3, preset: 2, seconds: 90,
    note_fr: 'La source de ces fiches n’a pas pu être confirmée comme les propos publiés de la personne.', note_en: 'The source of these items could not be confirmed as the speaker’s own published words.', ...over });
  const n = readActions(s.logPath).length;
  const rows = pubRows(s).length;
  assert.throws(() => go({ count: 2 }), /type the number of items to withdraw \(3\)/);
  assert.throws(() => go({ list: list.slice(1) }), /The list changed since the dry run/);
  assert.throws(() => go({ preset: 4 }), /choose a reason, 1 to 3/);
  // A failure on the last item rolls back every row, and no line is logged.
  s.db.exec(`CREATE TEMP TRIGGER fail_last BEFORE INSERT ON publications WHEN NEW.claim_id = ${b} AND NEW.status = 'withdrawn' BEGIN SELECT RAISE(ABORT, 'refused for the test'); END`);
  assert.throws(() => go(), /refused for the test/);
  s.db.exec('DROP TRIGGER temp.fail_last');
  assert.equal(pubRows(s).length, rows, 'all or nothing in the ledger');
  assert.equal(readActions(s.logPath).length, n, 'no log line either');
  // A list that changed since the dry run (an item published since) writes nothing.
  const late = vagueItem(s, 5);
  const n2 = readActions(s.logPath).length;
  const rows2 = pubRows(s).length;
  assert.throws(() => go(), /The list changed since the dry run/);
  assert.equal(pubRows(s).length, rows2);
  assert.equal(readActions(s.logPath).length, n2);

  const fresh = JSON.parse(/data-list="([^"]+)"/.exec(s.desk.adminPage({ subject: '1' }))[1].replace(/&quot;/g, '"'));
  const r = go({ list: fresh, count: 4 });
  assert.match(r.toast, /Withdrew 4 items of Test Subject, one ledger entry each/);
  const withdrawn = pubRows(s).filter((x) => x.status === 'withdrawn');
  assert.deepEqual(withdrawn.map((x) => x.claim_id), [1, a, b, late]);
  assert.ok(withdrawn.every((x) => x.note_en === 'The source of these items could not be confirmed as the speaker’s own published words.' && x.confirmed_by === 'founder'));
  const lines = readActions(s.logPath).slice(n2);
  assert.deepEqual(lines.map((x) => x.action), ['withdraw', 'withdraw', 'withdraw', 'withdraw', 'hold_subject']);
  assert.equal(new Set(lines.map((x) => x.batch)).size, 1);
  assert.ok(lines.slice(0, 4).every((x) => x.scope === 'subject' && x.of === 4 && x.subject_id === 1));
  assert.match(s.desk.adminPage(), /Withdrew 4 items of Test Subject/);

  // §6.5: the unpublished item is held: out of the queue, C refused, until released.
  assert.deepEqual(s.desk.verdictQueue().items.map((x) => x.id), []);
  assert.throws(() => s.desk.verdictAction({ item: `c${waiting}`, action: 'confirm', shown: 'f'.repeat(64) }), /Test Subject is held since the withdrawal of 2026-11-22; release the hold in Admin first/);
  assert.throws(() => s.desk.adminAction({ action: 'reopen', item: 'c1', entry: withdrawn[0].id }), /is held since/);
  assert.match(s.desk.adminPage(), /Held subjects<\/h2>[\s\S]*Test Subject · held since 2026-11-22/);
  assert.throws(() => s.desk.adminAction({ action: 'release_subject', subject: 1, note: ' ' }), /one sentence/);
  s.desk.adminAction({ action: 'release_subject', subject: 1, note: 'Checked: the next items are the speaker’s own words.' });
  assert.equal(adminLines(s).at(-1).action, 'release_subject');
  assert.throws(() => s.desk.undo(), /Z does not put it back/);
  assert.deepEqual(s.desk.verdictQueue().items.map((x) => x.id), [`c${waiting}`], 'released: the waiting item is back; the withdrawn ones are not');
});

test('admin §7, Option B: after a subject withdrawal the site drops the person page, keeps each item page and Corrections line; a reopen publishes again', (t) => {
  const s = setup(t);
  publishPackItem(s);
  const a = vagueItem(s, 2);
  const html = s.desk.adminPage({ subject: '1' });
  const list = JSON.parse(/data-list="([^"]+)"/.exec(html)[1].replace(/&quot;/g, '"'));
  s.desk.adminAction({ action: 'withdraw_subject', subject: 1, list, count: 2, preset: 1, note_fr: 'Hors du champ de notre méthode.', note_en: 'Outside the scope of our method.' });
  const out = join(s.dir, 'site');
  buildSite(s.db, out, { today: '2026-11-22' });
  const read = (rel) => readFileSync(join(out, ...rel.split('/')), 'utf8');
  for (const lang of ['fr', 'en']) {
    assert.ok(!existsSync(join(out, lang, 'subject', '1-test-subject')), 'no person page');
    assert.ok(!existsSync(join(out, lang, 'subject', '1')), 'no redirect page either');
    assert.doesNotMatch(read(`${lang}/index.html`), /Test Subject/, 'not listed');
    for (const id of [1, a]) assert.match(read(`${lang}/claim/${id}/index.html`), lang === 'fr' ? /Hors du champ de notre méthode\./ : /Outside the scope of our method\./);
  }
  const corrections = read('en/corrections/index.html');
  assert.equal((corrections.match(/Outside the scope of our method\./g) ?? []).length, 2, 'one Corrections line per item');

  // §7: release, reopen the withdrawn vague item, C: published again; the withdrawal stays in the history.
  s.desk.adminAction({ action: 'release_subject', subject: 1, note: 'Scope checked again.' });
  const w = s.db.prepare('SELECT id FROM current_publications WHERE claim_id = ?').get(a).id;
  assert.deepEqual(s.desk.verdictQueue().items.map((x) => x.id), [], 'released, but a withdrawn item stays out until reopened');
  s.desk.adminAction({ action: 'reopen', item: `c${a}`, entry: w });
  assert.match(s.desk.verdictPage(`c${a}`), /Withdrawn on \d{1,2} [A-Z][a-z]+ \d{4} with the reason “<span lang="en">Outside the scope of our method\.<\/span>”\. C publishes it again/);
  assert.throws(() => s.desk.verdictAction({ item: `c${a}`, action: 'reject_claim', reason: 1 }), /withdraw it in Admin/, 'X stays impossible for anything ever published');
  s.desk.verdictAction({ item: `c${a}`, action: 'confirm', shown: shownOf(s, `c${a}`), seconds: 2 });
  assert.deepEqual(pubRows(s).filter((r) => r.claim_id === a).map((r) => r.status), ['published', 'withdrawn', 'published']);
  buildSite(s.db, out, { today: '2026-11-22' });
  const again = read('en/corrections/index.html');
  assert.match(again, /Published again\./);
  assert.match(again, /Outside the scope of our method\./, 'the withdrawal line stays');
  assert.ok(existsSync(join(out, 'en', 'subject', '1-test-subject')), 'a published item brings the person page back');
});

test('admin §1, §9: a non-founder desk refuses every admin write; no admin code writes publications except through ledger.js', (t) => {
  const s = setup(t);
  const entry = publishPackItem(s);
  const coordinator = createDesk({ db: s.db, packDirs: [s.packDir], unanimousJurors: TEST_JURORS, batchRoot: s.dir, actor: 'coordinator', ...s.opts });
  const n = readActions(s.logPath).length;
  for (const body of [
    { action: 'reopen', item: 'c1', entry }, { action: 'cancel_reopen', item: 'c1' }, { action: 'withdraw', item: 'c1', entry, preset: 1, ...NOTES },
    { action: 'withdraw_subject', subject: 1, list: [{ item: 'c1', entry }], count: 1, preset: 1, ...NOTES }, { action: 'release_subject', subject: 1, note: 'x' },
  ]) assert.throws(() => coordinator.adminAction(body), /Admin actions are the founder's only/, body.action);
  assert.equal(readActions(s.logPath).length, n);
  assert.equal(pubRows(s).length, 1);
  // Acceptance check 7: no UPDATE, DELETE or INSERT on publications outside src/ledger.js.
  const srcDir = new URL('../src/', import.meta.url);
  for (const f of ['desk.js', 'desk-view.js', 'site.js', 'desk-assets/desk-client.js']) {
    const text = readFileSync(new URL(f, srcDir), 'utf8');
    assert.doesNotMatch(text, /(UPDATE|DELETE\s+FROM|INSERT\s+INTO)\s+publications/i, f);
  }
  // No hide, unlist or delete control anywhere on the admin pages.
  for (const html of [s.desk.adminPage(), s.desk.adminPage({ item: 'c1' }), s.desk.adminPage({ subject: '1' })]) {
    assert.doesNotMatch(html, /\b(unlist|hide this|delete)\b/i);
  }
});

test('admin A1: search by number, by name without accents, by quote words; never-published items are not listed', (t) => {
  const s = setup(t);
  publishPackItem(s);
  const waiting = vagueItem(s, 4, { publish: false });
  s.db.prepare("UPDATE subjects SET name = 'Élodie Exemple' WHERE id = 1").run();
  for (const q of ['#1', 'c1', '1']) assert.deepEqual(s.desk.adminSearch(q).items.map((x) => x.id), [1], q);
  assert.deepEqual(s.desk.adminSearch(String(waiting)).items, [], 'never published');
  const byName = s.desk.adminSearch('elodie');
  assert.deepEqual(byName.subjects.map((x) => [x.name, x.published, x.withdrawn]), [['Élodie Exemple', 1, 0]]);
  assert.deepEqual(byName.items.map((x) => x.id), [1]);
  assert.deepEqual(s.desk.adminSearch('FERONS x').items.map((x) => x.id), [1]);
  assert.match(s.desk.adminPage({ q: 'nothing like this' }), /Nothing published matches “nothing like this”\. Items not yet published are in the Verdicts and Candidates queues\./);
  const row = s.desk.adminPage({ q: '1' });
  assert.match(row, /<a href="\/admin\?item=c1"><span class="mono">#1<\/span> · Test Subject · <span class="verdict" data-v="came_true">Came true<\/span> · <q lang="fr">Nous ferons X avant 2027\.<\/q> · <b>Changed, not confirmed<\/b><\/a>/,
    'the public name (ledger snapshot), not the workspace\'s, and the rename shows as an unconfirmed change');
  const item = s.desk.adminPage({ item: 'c1' });
  assert.match(item, /Item #1 · Published · first published \d{4}-\d{2}-\d{2} · current version \d{4}-\d{2}-\d{2} \(ledger entry #1\)/);
  assert.match(item, /<h3>Evidence<\/h3><ol class="excerpts"><li><span class="mono">\[1\]<\/span> <span lang="fr">Loi<\/span> · JO/, 'the verdict comes with its evidence');
  assert.match(item, /To change the evidence, open it in Verdicts and send it back/);
});

test('admin HTTP: /admin is served; POST /api/admin needs the token and Origin; a withdrawal right after the page is refused', async (t) => {
  const s = setup(t);
  const entry = publishPackItem(s);
  const { server, origin, token } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.opts.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const host = `127.0.0.1:${port}`;
  const page = await call(port, { path: '/admin?item=c1', headers: { Host: host } });
  assert.equal(page.status, 200);
  assert.ok(!page.body.includes(token));
  const good = { Host: host, Origin: origin, 'X-Desk-Token': token, 'Content-Type': 'application/json' };
  const body = JSON.stringify({ action: 'withdraw', item: 'c1', entry, preset: 1, ...NOTES, seconds: 5 });
  const post = (headers) => call(port, { method: 'POST', path: '/api/admin', headers, body });
  const { 'X-Desk-Token': _t, ...noToken } = good;
  assert.equal((await post(noToken)).status, 403);
  assert.equal((await post({ ...good, Origin: 'https://evil.example' })).status, 403);
  const soon = await post(good);
  assert.equal(soon.status, 409);
  assert.match(JSON.parse(soon.body).error, /less than a second ago/);
  assert.equal(pubRows(s).length, 1, 'nothing written');
  s.advance(1500);
  const ok = await post(good);
  assert.equal(ok.status, 200, ok.body);
  assert.equal(JSON.parse(ok.body).next, '/admin?item=c1');
  assert.equal(pubRows(s).at(-1).status, 'withdrawn');
  assert.match((await call(port, { path: '/admin?item=c1', headers: { Host: host } })).body, /Item #1 withdrawn \(ledger entry #2\)/, 'the toast shows on the next admin page');
});

// ---------------------------------------------------------------- Admin review findings (Opus review of 0029)

const dryList = (s, id) => JSON.parse(/data-list="([^"]+)"/.exec(s.desk.adminPage({ subject: String(id) }))[1].replace(/&quot;/g, '"'));

test('admin review 1: a reopen made before a subject withdrawal ends with it; releasing the hold does not bring the item back', (t) => {
  const s = setup(t);
  publishPackItem(s);
  const a = vagueItem(s, 2);
  const entryA = s.db.prepare('SELECT id FROM current_publications WHERE claim_id = ?').get(a).id;
  s.desk.adminAction({ action: 'withdraw', item: `c${a}`, entry: entryA, preset: 1, ...NOTES });
  const w = s.db.prepare('SELECT id FROM current_publications WHERE claim_id = ?').get(a).id;
  s.desk.adminAction({ action: 'reopen', item: `c${a}`, entry: w });
  assert.match(s.desk.adminPage({ subject: '1' }), new RegExp(`Reopened, ended by this withdrawal[\\s\\S]*#${a}`), 'the dry run names the reopen it ends');
  s.desk.adminAction({ action: 'withdraw_subject', subject: 1, list: dryList(s, 1), count: 1, preset: 1, note_fr: 'Hors du champ.', note_en: 'Outside the scope.' });
  s.desk.adminAction({ action: 'release_subject', subject: 1, note: 'Checked again.' });
  assert.deepEqual(s.desk.verdictQueue().items.map((x) => x.id), [], 'the old reopen does not survive the subject withdrawal');
  assert.throws(() => s.desk.verdictAction({ item: `c${a}`, action: 'confirm', shown: 'f'.repeat(64) }), /was withdrawn/);
});

test('admin review 2: reopen, send back, then R in Admin brings the item back with a new reopen line', (t) => {
  const s = setup(t);
  const entry = publishPackItem(s);
  s.desk.adminAction({ action: 'reopen', item: 'c1', entry });
  s.desk.verdictAction({ item: 'c1', action: 'send_back', reason: 1, note: 'Need the decree.' });
  assert.equal(s.desk.verdictQueue().items.length, 0);
  const n = adminLines(s).length;
  s.desk.adminAction({ action: 'reopen', item: 'c1', entry });
  assert.equal(adminLines(s).length, n + 1, 'a new reopen line');
  assert.deepEqual(s.desk.verdictQueue().items.map((x) => x.id), ['c1']);
});

test('admin review 3: a subject withdrawal follows the public subject (the snapshot), and refuses when the workspace differs', (t) => {
  const s = setup(t);
  publishPackItem(s);
  s.db.prepare("INSERT INTO subjects (kind, name, country) VALUES ('person', 'Other Person', 'FR')").run();
  s.db.prepare('UPDATE claims SET subject_id = 2 WHERE id = 1').run();
  const one = s.desk.adminPage({ subject: '1' });
  assert.match(one, /1 published · 0 withdrawn/, 'the site shows item 1 under subject 1');
  assert.doesNotMatch(s.desk.adminPage({ subject: '2' }), /These 1 items are public now/);
  assert.throws(() => s.desk.adminAction({ action: 'withdraw_subject', subject: 1, list: dryList(s, 1), count: 1, preset: 1, ...NOTES }),
    /item #1 belongs to Other Person in the workspace but to Test Subject in its public version/);
  assert.equal(pubRows(s).length, 1, 'nothing written');
});

test('admin review 4: a logged withdrawal is "in the ledger" only if that entry is a withdrawal of that item', (t) => {
  const s = setup(t);
  const entry = publishPackItem(s);
  appendFileSync(s.logPath, `${JSON.stringify({ id: 'forged', at: '2026-11-22T11:00:00+00:00', by: 'founder', queue: 'admin', item: 'c1', action: 'withdraw', scope: 'item', claim_id: 1, publication_id: entry, note_fr: 'x', note_en: 'y' })}\n`);
  assert.match(s.desk.adminPage(), /Withdrew item #1 · “x” · <b>not in the ledger<\/b>/);
});

test('stale vote (c156): a closed round holding a vote made for an earlier judge input is not ingested; the stop says redo', (t) => {
  const s = setup(t);
  importOne(s);
  // Three votes on the judge input of 2026-11-22; then the judge input is made again and two members vote anew.
  writePack(s, ['came_true', 'came_true', 'came_true'], { close: false, made: '2026-11-22' });
  writePack(s, ['came_true', 'came_true'], { close: false, made: '2026-11-23' });
  assert.match(closeRound(packPathOf(s), { jury: JURY_WITH_GEMINI }).problem, /c1\.vote-gemini-api\.json is stale: made for the judge input of 2026-11-22/);
  // A round line closed before the fix (as c156 round 3 was): the desk refuses it too.
  forceRound(packPathOf(s), ['c1.vote-anthropic-subscription.json', 'c1.vote-gemini-api.json', 'c1.vote-openai-subscription.json'], [
    { provider: 'openai', channel: 'subscription', model: 'model-openai' }, { provider: 'anthropic', channel: 'subscription', model: 'model-anthropic' },
    { provider: 'gemini', channel: 'api', model: 'model-gemini' },
  ]);
  const [item] = s.desk.verdictQueue().items;
  assert.match(item.p.roundProblems.join(), /vote file c1\.vote-gemini-api\.json is stale: made for the judge input of 2026-11-22 \(.+\); redo/);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes').get().n, 0, 'nothing of the round is written to jury_votes');
});

test('review of fix/tally-stale-vote, item 1: a loose excerpt with escaped line breaks is refused, never stored with a literal backslash-n', () => {
  const pack = { excerpts: [{ source_id: 7, text: 'Une autre phrase.', locator: '§1' }] };
  const vote = { evidence: [{ source_id: 7, excerpt: 'X est en\\nvigueur', locator: '§2' }] };
  assert.throws(() => evidenceOfVote(vote, pack, () => 'fr'), /escaped line breaks/);
  // A loose excerpt without escapes is stored as before.
  assert.equal(evidenceOfVote({ evidence: [{ source_id: 7, excerpt: 'X est en vigueur', locator: '§2' }] }, pack, () => 'fr')[0].excerpt, 'X est en vigueur');
});

test('review of fix/tally-stale-vote, item 2: a vote valid at the desk but not recorded in its ingested round does not count', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true'], { close: false });
  // Gemini quoted with an escaped line break: before the decoding fix it did not count when the round was ingested.
  const geminiPath = join(s.packDir, 'c1.vote-gemini-api.json');
  const gemini = JSON.parse(readFileSync(geminiPath, 'utf8'));
  gemini.evidence[0].excerpt = 'X est en\\nvigueur depuis 2025.';
  writeFileSync(geminiPath, JSON.stringify(gemini));
  const { closed } = closeRound(packPathOf(s), { jury: JURY_WITH_GEMINI });
  // What the desk before the fix wrote: the two other votes as round 1, and its log line.
  const claimId = claims(s.db)[0].id;
  const add = s.db.prepare(`INSERT INTO jury_votes (claim_id, round, provider, model, prompt_version, verdict, reasoning, open_question, evidence_json, pack_sha256)
    VALUES (?, 1, ?, ?, ?, ?, ?, NULL, ?, ?)`);
  for (const f of ['c1.vote-anthropic-subscription.json', 'c1.vote-openai-subscription.json']) {
    const v = JSON.parse(readFileSync(join(s.packDir, f), 'utf8'));
    // As the desk writes them: checkVote has marked each quote verbatim.
    add.run(claimId, v.provider, v.model, v.promptVersion, v.verdict, v.reasoning, JSON.stringify(v.evidence.map((e) => ({ ...e, verbatim: true }))), closed.pack_sha256);
  }
  appendFileSync(s.logPath, `${JSON.stringify({ at: new Date().toISOString(), by: 'program', queue: 'verdict', item: `c${claimId}`, action: 'round_ingested', claim_id: claimId, round: 1, round_id: closed.id })}\n`);
  const [item] = s.desk.verdictQueue().items;
  assert.equal(item.round, 1);
  const g = item.p.votes.find((v) => v.file === 'c1.vote-gemini-api.json');
  assert.equal(g.valid, false);
  assert.match(g.problems.join(), /not recorded in round 1/);
  assert.equal(item.valid.length, 2);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes').get().n, 2, 'nothing is added to the round');
});

// ---------------------------------------------------------------- decision 0032: what a round line says about who stepped aside

const BOTH_VOTES = ['c1.vote-anthropic-subscription.json', 'c1.vote-openai-subscription.json'];

test('0032: the desk voids a vote from a member the round line names as stepped aside', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true']);
  const [claim] = claims(s.db);
  const why = `steps aside: the claim's speaker (subject ${claim.subject_id}) is on openai's step-aside list (decision 0032)`;
  forceRound(packPathOf(s), BOTH_VOTES, readRounds(packPathOf(s)).at(-1).jury, { subject_id: claim.subject_id, stepped_aside: [{ provider: 'openai', why }] });
  const [item] = s.desk.verdictQueue().items;
  const gpt = item.p.votes.find((v) => v.vote.provider === 'openai');
  assert.equal(gpt.valid, false);
  assert.match(gpt.problems.join(), /openai stepped aside for this claim's speaker \(decision 0032\); not counted/);
  assert.equal(item.valid.length, 1);
  assert.deepEqual(s.db.prepare('SELECT provider FROM jury_votes').all().map((r) => r.provider), ['anthropic'], 'only the vote that counts is ingested');
});

test('0032: a round line whose speaker is not the claim\'s speaker in the database is a stop, and the page still opens', (t) => {
  const s = setup(t);
  importOne(s);
  writePack(s, ['came_true', 'came_true']);
  const [claim] = claims(s.db);
  forceRound(packPathOf(s), BOTH_VOTES, readRounds(packPathOf(s)).at(-1).jury, { subject_id: claim.subject_id + 1, stepped_aside: [] });
  const [item] = s.desk.verdictQueue().items;
  assert.match(item.stops.join(), new RegExp(`names speaker \\(subject ${claim.subject_id + 1}\\), but the claim's speaker is subject ${claim.subject_id}`));
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM jury_votes').get().n, 0, 'nothing ingested from that round');
  assert.match(s.desk.verdictPage(item.id), /cannot be confirmed/);
  // A round line with subject_id but no list of who stepped aside is malformed: a stop too.
  forceRound(packPathOf(s), BOTH_VOTES, readRounds(packPathOf(s)).at(-1).jury, { subject_id: claim.subject_id });
  assert.match(s.desk.verdictQueue().items[0].stops.join(), /stepped_aside is not a list/);
});

// ---------------------------------------------------------------- decision 0037: split verdicts in groups

/** Three workspace items (candidates 1 to 3), each with a closed round of three votes: `verdicts[i]` for item i + 1. */
function threeSplits(t, verdicts = [SPLIT, SPLIT, SPLIT], { setupOptions = {}, packOptions = [] } = {}) {
  const s = setup(t, setupOptions);
  importOne(s);
  s.desk.candidateAction({ item: s.key(2), action: 'accept' });
  s.desk.candidateAction({ item: s.key(3), action: 'accept' });
  verdicts.forEach((v, i) => {
    const c = CANDIDATES[i];
    writePack(s, v, { stem: `c${i + 1}`, claim: { quote_original: c.quote_original, quote_en: c.quote_en }, ...packOptions[i] });
  });
  return s;
}
const SPLIT = ['partly_came_true', 'partly_came_true', 'came_true'];
const groupOf = (s) => s.desk.splitGroups().groups;
/** Confirms a sample as the founder does at the desk: adopt a vote with `verdict` (by default the majority's), then C. */
function confirmWithVote(s, id, verdict = 'partly_came_true') {
  const round = roundOf(s, id);
  const n = s.desk.verdictView(id).valid.find((v) => v.vote.verdict === verdict).n;
  s.desk.verdictAction({ item: id, action: 'adopt', vote: n, round });
  return s.desk.verdictAction({ item: id, action: 'confirm', round, shown: shownOf(s, id) });
}
const restLines = (g) => g.rest.map((m) => ({ item: m.item.id, round: m.item.round, shown: m.majority.shown }));

test('0037: split items with the same pattern form one group; the first two are samples, the rest waits', (t) => {
  const s = threeSplits(t);
  const { groups, oneByOne } = s.desk.splitGroups();
  assert.deepEqual(oneByOne.map((x) => [x.item.id, x.why]), []);
  assert.equal(groups.length, 1);
  const [g] = groups;
  assert.equal(g.majority, 'partly_came_true');
  assert.deepEqual(g.minority, ['came_true']);
  assert.deepEqual(g.samples.map((m) => m.item.id), ['c1', 'c2']);
  assert.deepEqual(g.rest.map((m) => m.item.id), ['c3']);
  assert.equal(g.ready, false);
  // Point 4: the minority juror's reason comes with each item.
  assert.equal(g.rest[0].minority[0].provider, 'gemini');
  assert.equal(g.rest[0].minority[0].reasoning, 'reasoning 3');
});

test('0037 point 3: the kinds that are never batched, each with its reason; a 2 : 1 of other verdicts is a pattern', () => {
  const votes = (...verdicts) => verdicts.map((verdict) => ({ vote: { verdict } }));
  assert.equal(splitPattern(votes('came_true', 'came_true', 'came_true')), null, 'unanimous: not a split');
  assert.equal(splitPattern(votes('came_true')), null);
  assert.match(splitPattern(votes('came_true', 'partly_came_true')).why, /only two valid votes/);
  assert.match(splitPattern(votes('came_true', 'came_true', 'not_came_true')).why, /came true.*did not come true/);
  assert.match(splitPattern(votes('not_came_true', 'not_came_true', 'came_true')).why, /came true.*did not come true/);
  assert.match(splitPattern(votes('to_evaluate', 'to_evaluate', 'pending')).why, /majority says “to evaluate”/);
  assert.match(splitPattern(votes('came_true', 'partly_came_true', 'pending')).why, /no majority/);
  assert.match(splitPattern(votes('came_true', 'came_true', 'pending', 'pending')).why, /no majority/);
  const p = splitPattern(votes('not_came_true', 'to_evaluate', 'not_came_true'));
  assert.deepEqual(p, { majority: 'not_came_true', minority: ['to_evaluate'], pattern: 'not_came_true>to_evaluate', why: null });
});

test('0037 point 3: at the desk, an excluded kind and an item a check stops are one by one, the others still grouped', (t) => {
  // c1: came true against did not come true; c2: only two votes; c3: a missing translation stops the confirm path.
  const s = threeSplits(t, [['came_true', 'came_true', 'not_came_true'], ['partly_came_true', 'came_true'], SPLIT], { packOptions: [{}, {}, { textEn: false }] });
  const { groups, oneByOne } = s.desk.splitGroups();
  assert.equal(groups.length, 0);
  const why = new Map(oneByOne.map((x) => [x.item.id, x.why]));
  assert.match(why.get('c1'), /came true.*did not come true/);
  assert.match(why.get('c2'), /only two valid votes/);
  assert.match(why.get('c3'), /a check stops the majority verdict: .*French or English/);
  // A different pattern is a different group; a published item is corrected one by one.
  const u = threeSplits(t, [SPLIT, SPLIT, ['partly_came_true', 'came_true', 'partly_came_true']]);
  assert.deepEqual(groupOf(u).map((g) => [g.minority.join(), g.samples.length + g.rest.length]), [['came_true', 3]], 'same pattern, whoever is the minority');
  const w = threeSplits(t, [SPLIT, SPLIT, ['came_true', 'partly_came_true', 'partly_came_true']]);
  assert.deepEqual(groupOf(w).map((g) => g.samples.length + g.rest.length), [3]);
});

test('0037: the rest is published by majority only after every sample was confirmed with the majority verdict, also after a restart', (t) => {
  const s = threeSplits(t);
  let [g] = groupOf(s);
  assert.throws(() => s.desk.publishRestByMajority({ group: g.id, lines: restLines(g) }), /first confirm the group's 2 sample/);
  assert.equal(pubRows(s).length, 0);
  confirmWithVote(s, 'c1');
  [g] = groupOf(s);
  assert.equal(g.ready, false);
  assert.deepEqual(g.samples.map((m) => m.item.id), ['c2']);
  confirmWithVote(s, 'c2');
  // A restart: the samples are read from the log.
  const desk = createDesk({ db: s.db, packDirs: [s.packDir], unanimousJurors: TEST_JURORS, batchRoot: s.dir, ...s.opts });
  [g] = desk.splitGroups().groups;
  assert.equal(g.ready, true);
  assert.equal(g.agreed, 2);
  assert.deepEqual(g.samples, []);
  const r = desk.publishRestByMajority({ group: g.id, lines: restLines(g) });
  assert.deepEqual(r.written, ['c3'], JSON.stringify(r.refused));
  const pubs = pubRows(s);
  assert.equal(pubs.length, 3);
  assert.ok(pubs.every((p) => p.confirmed_by === 'founder'));
  assert.equal(JSON.parse(pubs[2].snapshot).verdict.verdict, 'partly_came_true');
  const line = readActions(s.logPath).filter((e) => e.action === 'confirm').at(-1);
  assert.equal(line.majority_batch, true);
  assert.equal(line.split.verdict, 'partly_came_true');
  assert.deepEqual(desk.splitGroups().groups, [], 'nothing left');
});

test('0037: a sample confirmed with another verdict, or sent back, puts the whole group back to one by one', (t) => {
  let s = threeSplits(t);
  confirmWithVote(s, 'c1', 'came_true');
  assert.deepEqual(groupOf(s), []);
  assert.deepEqual(s.desk.splitGroups().oneByOne.map((x) => x.item.id), ['c2', 'c3']);
  assert.match(s.desk.splitGroups().oneByOne[0].why, /confirmed with another verdict/);

  s = threeSplits(t);
  const [g] = groupOf(s);
  s.desk.verdictAction({ item: 'c1', action: 'send_back', reason: 2, note: 'The minority is right.' });
  assert.deepEqual(groupOf(s), []);
  assert.throws(() => s.desk.publishRestByMajority({ group: g.id, lines: restLines(g) }), /this group has no items/);
  // Undone: the group is back.
  s.desk.undo();
  assert.equal(groupOf(s).length, 1);
});

test('0037: a rest item unticked is held one by one; a rest line whose item changed is refused, nothing written for it', (t) => {
  const s = threeSplits(t);
  confirmWithVote(s, 'c1');
  confirmWithVote(s, 'c2');
  let [g] = groupOf(s);
  const lines = restLines(g);
  assert.throws(() => s.desk.publishRestByMajority({ group: g.id, lines: [{ ...lines[0], shown: 'f'.repeat(64) }] }), /the rest of this group changed since you saw it/);
  assert.equal(pubRows(s).length, 2);
  const held = s.desk.publishRestByMajority({ group: g.id, lines: [], unticked: ['c3'] });
  assert.deepEqual(held.held, ['c3']);
  assert.deepEqual(groupOf(s), []);
  assert.match(s.desk.splitGroups().oneByOne[0].why, /pulled out/);
});

test('0037: the desk page shows the groups; the button is disabled until the samples are done', (t) => {
  const s = threeSplits(t);
  let html = s.desk.verdictPage();
  assert.match(html, /Split verdicts by pattern/);
  assert.match(html, /<button type="button" data-majority-batch="g[0-9a-f]{12}" class="primary" disabled>Publish rest by majority/);
  assert.match(html, /Minority \(gemini, Came true\): reasoning 3/);
  confirmWithVote(s, 'c1');
  confirmWithVote(s, 'c2');
  html = s.desk.verdictPage();
  assert.match(html, /<button type="button" data-majority-batch="g[0-9a-f]{12}" class="primary">Publish rest by majority/);
});

// ---------------------------------------------------------------- decision 0037: the review page and its answers

const AT = '2026-12-12T08:30:00+01:00';
/** An answer as the page saves it, with the fingerprint the page showed. */
const answer = (data, id, choice, extra = {}) => {
  const sample = data.groups.flatMap((g) => g.samples).find((x) => x.id === id);
  const fp = sample?.fp ?? data.unanimous.find((x) => x.id === id)?.fp;
  return { id, item: id, choice, text: '', at: AT, fp, ...extra };
};
const groupAnswer = (data, at = AT) => {
  const [g] = data.groups;
  return { id: g.id, item: g.id, choice: 'publish_rest', text: '', at, fp: { group: g.id, lines: g.rest.map((x) => x.line), unticked: [] } };
};
const UPDATED = '2026-12-12T07:31:05.123Z';
/** The answers as the db_list output gives them: a summary line, then one document per line, in the wrapper tag. */
const rawExportText = (answers) => [
  '<untrusted-document-1a2b3c4d>',
  JSON.stringify({ collection: 'answers', count: answers.length }),
  ...answers.map(({ id, ...data }, i) => JSON.stringify({ id, data, version: i + 1, updatedAt: UPDATED })),
  '</untrusted-document-1a2b3c4d>',
].join('\n');
let exportCount = 0;
/** Where the coordinator saves an export in this test's folder (data/review-page/ in real use). */
const exportDirOf = (logPath) => join(dirname(logPath), '..', 'review-page');
function saveExport(logPath, text, name = `answers-20261212-0830${String(++exportCount).padStart(2, '0')}.raw.txt`) {
  mkdirSync(exportDirOf(logPath), { recursive: true });
  const path = join(exportDirOf(logPath), name);
  writeFileSync(path, text);
  return path;
}
/** The founder's answers applied as they must be: saved verbatim as a raw export, then applied from that file. */
const applyAnswers = (desk, db, answers, { logPath }) =>
  applyRawExport(desk, db, saveExport(logPath, rawExportText(answers)), { logPath, exportDir: exportDirOf(logPath) });

test('0037 review page: one self-contained file with the groups, samples, fingerprints; no evidence text, no outside asset', (t) => {
  const s = threeSplits(t);
  const data = reviewPageData(s.desk, s.db);
  const html = renderReviewPage(data);
  assert.equal(data.groups.length, 1);
  assert.deepEqual(data.groups[0].samples.map((x) => x.id), ['c1', 'c2']);
  assert.match(html, /<article class="item sample" data-item="c1" data-sample-of="g[0-9a-f]{12}">/);
  assert.match(html, /data-choice="majority">Agree with majority: Partly came true<\/button>/);
  assert.match(html, /data-choice="verdict:came_true">Choose: Came true<\/button>/);
  assert.match(html, /data-publish-rest="g[0-9a-f]{12}" disabled>Publish rest by majority/);
  assert.match(html, /Minority, Google \(Came true\): reasoning 3/);
  assert.match(html, /<blockquote lang="fr">Nous ferons X avant 2027\.<\/blockquote>/);
  assert.match(html, /Deadline: 2022-12-31/);
  assert.match(html, /<a href="https:\/\/example\.org\/l"/);
  assert.match(html, /read_review_answers/);
  const fps = JSON.parse(/<script type="application\/json" id="review-data">(.*?)<\/script>/s.exec(html)[1]).fps;
  assert.deepEqual(Object.keys(fps), ['c1', 'c2']);
  assert.match(fps.c1.shown.partly_came_true, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(html, /depuis 2025/, 'no evidence excerpt');
  assert.doesNotMatch(html, /<link |<script src|<img |URLSearchParams|location\.search/);
  // The page's own script parses (it runs only in the browser).
  assert.doesNotThrow(() => new Function(/<script>(.*)<\/script>/s.exec(html)[1]));
});

test('0037 apply: each answer as clicked, logged as from the review page, confirmed by the founder; twice is once', (t) => {
  const s = threeSplits(t);
  const data = reviewPageData(s.desk, s.db);
  const answers = [groupAnswer(data), answer(data, 'c1', 'majority'), answer(data, 'c2', 'majority')];
  let r = applyAnswers(s.desk, s.db, answers, { logPath: s.logPath });
  assert.deepEqual(r.skipped, []);
  assert.deepEqual(r.applied.map((x) => x.id), ['c1', 'c2', data.groups[0].id], 'samples before the group');
  assert.deepEqual(r.applied[2].written, ['c3']);
  const pubs = pubRows(s);
  assert.equal(pubs.length, 3);
  assert.ok(pubs.every((p) => p.confirmed_by === 'founder'));
  const confirms = readActions(s.logPath).filter((e) => e.action === 'confirm');
  assert.deepEqual(confirms.map((e) => [e.item, e.via, e.clicked_at, e.by]), [['c1', 'review-page', AT, 'founder'], ['c2', 'review-page', AT, 'founder'], ['c3', 'review-page', AT, 'founder']]);
  const lines = readActions(s.logPath).length;
  r = applyAnswers(s.desk, s.db, answers, { logPath: s.logPath });
  assert.deepEqual(r.applied, []);
  assert.deepEqual(r.skipped.map((x) => x.why), ['already applied', 'already applied', 'already applied']);
  assert.equal(pubRows(s).length, 3);
  assert.equal(readActions(s.logPath).length, lines, 'nothing logged the second time');
});

test('Codex P0: every line apply writes names the raw export (its sha256) and the document\'s updatedAt; the file is kept', (t) => {
  const s = threeSplits(t);
  const data = reviewPageData(s.desk, s.db);
  const path = saveExport(s.logPath, rawExportText([answer(data, 'c1', 'majority'), answer(data, 'c2', 'send_back:2', { text: 'Again.' })]));
  const sha = sha256Of(readFileSync(path));
  const r = applyRawExport(s.desk, s.db, path, { logPath: s.logPath, exportDir: exportDirOf(s.logPath) });
  assert.equal(r.exportSha256, sha);
  const lines = readActions(s.logPath).filter((e) => e.via === 'review-page');
  assert.deepEqual(lines.map((e) => [e.action, e.item, e.export_sha256, e.updated_at]), [['confirm', 'c1', sha, UPDATED], ['send_back', 'c2', sha, UPDATED]]);
  assert.ok(existsSync(path), 'the raw export is kept');
});

test('Codex P0: answers not read from a raw export file are refused, and nothing reaches the ledger or the log', (t) => {
  const s = threeSplits(t, [['came_true', 'came_true', 'came_true'], SPLIT, SPLIT]);
  const data = reviewPageData(s.desk, s.db);
  const answers = [answer(data, 'c1', 'confirm'), answer(data, 'c2', 'majority')];
  const opts = { logPath: s.logPath, exportDir: exportDirOf(s.logPath) };
  const good = rawExportText(answers);
  const lines = good.split('\n');
  const refused = [
    // Answers as a JSON array, the input apply took before: in the export folder, but not an export.
    [saveExport(s.logPath, JSON.stringify(answers), 'answers.json'), /not a raw export/],
    // A real export, outside the folder the coordinator saves exports in.
    [(() => { const p = join(s.dir, 'answers-20261212-083000.raw.txt'); writeFileSync(p, good); return p; })(), /not a raw export/],
    // An export with a document edited by hand: not JSON any more, its time removed, data replaced, one line added.
    [saveExport(s.logPath, good.replace('"choice":"confirm"', '"choice":confirm')), /line 3 of the export is not JSON/],
    [saveExport(s.logPath, good.replace(`"updatedAt":"${UPDATED}"`, '"updatedAt":null')), /updatedAt is not a time/],
    [saveExport(s.logPath, [...lines.slice(0, 2), JSON.stringify({ id: 'c1', data: 'confirm', version: 1, updatedAt: UPDATED }), ...lines.slice(3)].join('\n')), /data is not an object/],
    [saveExport(s.logPath, [...lines.slice(0, -1), JSON.stringify({ id: 'c3', data: { choice: 'majority', at: AT }, version: 9, updatedAt: UPDATED }), lines.at(-1)].join('\n')), /counts 2 document\(s\), the export holds 3/],
    [saveExport(s.logPath, lines.slice(2).join('\n')), /first line of the export is not its summary line/],
  ];
  const logged = readActions(s.logPath).length; // the desk's own round_ingested lines, from reading the queue
  for (const [path, why] of refused) assert.throws(() => applyRawExport(s.desk, s.db, path, opts), why, path);
  assert.equal(pubRows(s).length, 0, 'no ledger entry');
  assert.equal(readActions(s.logPath).length, logged, 'no log line');
  // The desk itself refuses a review-page choice that does not name its export.
  const [u] = data.unanimous;
  const r = s.desk.confirmUnanimous([{ item: u.id, round: u.fp.round, shown: u.fp.shown }], null, [], { via: 'review-page', clicked_at: AT, answer_id: u.id });
  assert.deepEqual(r.written, []);
  assert.match(r.refused[0].why, /must come from a raw export/);
  assert.equal(pubRows(s).length, 0);
  // The wrapper tag is optional and may sit on the same line.
  assert.equal(parseRawExport(lines.slice(1, -1).join('\n')).documents.length, 2);
  assert.equal(parseRawExport(`<untrusted-document-x>${lines.slice(1, -1).join('\n')}</untrusted-document-x>`).documents.length, 2);
});

test('0037 apply: a stale answer is skipped and reported; an unanswered item is not touched; another verdict breaks the group', (t) => {
  const s = threeSplits(t);
  const data = reviewPageData(s.desk, s.db);
  // c2 changed after the page was made: a new jury round, the same pattern, so it is still a sample, of another round.
  writePack(s, ['partly_came_true', 'came_true', 'partly_came_true'], { stem: 'c2', claim: { quote_original: CANDIDATES[1].quote_original, quote_en: CANDIDATES[1].quote_en } });
  assert.notEqual(s.desk.verdictView('c2').round, data.groups[0].samples[1].fp.round);
  const before = readActions(s.logPath).length;
  const r = applyAnswers(s.desk, s.db, [answer(data, 'c2', 'majority'), answer(data, 'c1', 'verdict:came_true'), groupAnswer(data)], { logPath: s.logPath });
  assert.deepEqual(r.applied.map((x) => x.id), ['c1']);
  const why = new Map(r.skipped.map((x) => [x.id, x.why]));
  assert.match(why.get('c2'), /stale/);
  assert.match(why.get(data.groups[0].id), /no items to publish by majority/);
  const pubs = pubRows(s);
  assert.deepEqual(pubs.map((p) => [p.claim_id, JSON.parse(p.snapshot).verdict.verdict]), [[1, 'came_true']]);
  const touched = new Set(readActions(s.logPath).slice(before).map((e) => e.item));
  assert.deepEqual([...touched], ['c1'], 'c2 and c3 untouched');
});

test('0037 apply: unanimous confirm and hold, a send-back with its note, a text-only answer reported', (t) => {
  const s = threeSplits(t, [['came_true', 'came_true', 'came_true'], ['came_true', 'came_true', 'came_true'], SPLIT]);
  const data = reviewPageData(s.desk, s.db);
  assert.deepEqual(data.unanimous.map((x) => x.id), ['c1', 'c2']);
  assert.equal(data.groups[0].samples[0].id, 'c3', 'a group of one: its only item is the sample');
  const r = applyAnswers(s.desk, s.db, [
    answer(data, 'c1', 'confirm'), answer(data, 'c2', 'hold'), answer(data, 'c3', 'send_back:2', { text: 'Ask the jury again.' }),
    { id: 'c9', choice: '', text: 'just a thought', at: AT },
  ], { logPath: s.logPath });
  assert.deepEqual(r.applied.map((x) => [x.id, x.choice]), [['c1', 'confirm'], ['c2', 'hold'], ['c3', 'send_back:2']]);
  assert.match(r.skipped[0].why, /no choice; note: “just a thought”/);
  assert.equal(pubRows(s).length, 1);
  const log = readActions(s.logPath);
  assert.equal(log.find((e) => e.action === 'hold_one_by_one').via, 'review-page');
  const back = log.find((e) => e.action === 'send_back');
  assert.deepEqual([back.item, back.reason, back.note, back.clicked_at], ['c3', 2, 'Ask the jury again.', AT]);
  assert.equal(s.desk.verdictQueue().items.find((x) => x.id === 'c2').oneClick, false, 'held: one by one');
});

test('0037: the desk button posts the ticked rest lines over HTTP, with the token like every write', async (t) => {
  const s = threeSplits(t);
  confirmWithVote(s, 'c1');
  confirmWithVote(s, 'c2');
  const { server, origin, token } = await startDeskServer(s.desk, { port: 0, evidenceDir: s.opts.evidenceDir });
  t.after(() => server.close());
  const port = server.address().port;
  const host = `127.0.0.1:${port}`;
  const html = (await call(port, { path: '/verdicts', headers: { Host: host } })).body;
  const group = /data-majority-batch="(g[0-9a-f]{12})"/.exec(html)[1];
  const items = [...html.matchAll(/name="majority-rest" value="([^"]+)" data-round="(\d+)" data-shown="([0-9a-f]{64})"/g)].map((m) => ({ item: m[1], round: Number(m[2]), shown: m[3] }));
  assert.deepEqual(items.map((x) => x.item), ['c3']);
  s.advance(1_100);
  const body = JSON.stringify({ group, items, unticked: [] });
  const noToken = await call(port, { method: 'POST', path: '/api/majority-batch', headers: { Host: host, Origin: origin, 'Content-Type': 'application/json' }, body });
  assert.equal(noToken.status, 403);
  const ok = await call(port, { method: 'POST', path: '/api/majority-batch', headers: { Host: host, Origin: origin, 'X-Desk-Token': token, 'Content-Type': 'application/json' }, body });
  assert.equal(ok.status, 200, ok.body);
  assert.deepEqual(JSON.parse(ok.body).written, ['c3']);
  assert.equal(pubRows(s).length, 3);
  // The log names no review page for a click at the desk.
  assert.equal(readActions(s.logPath).filter((e) => e.action === 'confirm').at(-1).via, undefined);
});

test('0037: a correction of a published verdict is not batched (as in the unanimous list)', (t) => {
  const s = threeSplits(t);
  confirmWithVote(s, 'c1');
  // A new round for c1, the same pattern.
  writePack(s, ['partly_came_true', 'came_true', 'partly_came_true'], { stem: 'c1' });
  const one = s.desk.splitGroups().oneByOne.find((x) => x.item.id === 'c1');
  assert.match(one.why, /correction of a published verdict/);
  assert.deepEqual(groupOf(s)[0].rest.concat(groupOf(s)[0].samples).map((m) => m.item.id).sort(), ['c2', 'c3']);
});

// ---------------------------------------------------------------- decision 0037, independent review 1

/** threeSplits plus a fourth item (candidate 4, its quote edited to a sentence of the source), with its own split round. */
function fourSplits(t) {
  const s = threeSplits(t);
  s.desk.candidateAction({ item: s.key(4), action: 'accept_edited', fields: { quote_original: 'Préambule.', quote_en: 'Preamble.', unit: 1, locator: '§1' } });
  writePack(s, SPLIT, { stem: 'c4', claim: { quote_original: 'Préambule.', quote_en: 'Preamble.' } });
  return s;
}

test('0037 review 1.1: a publish-rest click from an earlier page, whose rest no longer matches, is never applied later', (t) => {
  const s = fourSplits(t);
  const data = reviewPageData(s.desk, s.db);
  assert.deepEqual(data.groups[0].samples.map((x) => x.id), ['c1', 'c2']);
  assert.deepEqual(data.groups[0].rest.map((x) => x.id), ['c3', 'c4']);
  const answers = [answer(data, 'c1', 'majority'), answer(data, 'c2', 'majority'), groupAnswer(data)];
  // B (c2) is stopped by a check before the apply: the group becomes samples [c3], rest [c4].
  writePack(s, SPLIT, { stem: 'c2', claim: { quote_original: CANDIDATES[1].quote_original, quote_en: CANDIDATES[1].quote_en }, textEn: false });
  let r = applyAnswers(s.desk, s.db, answers, { logPath: s.logPath });
  assert.match(new Map(r.skipped.map((x) => [x.id, x.why])).get(data.groups[0].id), /earlier page, not applied/);
  // C (c3) confirmed with the majority at the desk: the group is ready again with rest [c4].
  confirmWithVote(s, 'c3');
  assert.equal(groupOf(s)[0].ready, true);
  r = applyAnswers(s.desk, s.db, answers, { logPath: s.logPath });
  assert.match(new Map(r.skipped.map((x) => [x.id, x.why])).get(data.groups[0].id), /earlier page, not applied/);
  assert.equal(pubRows(s).some((p) => p.claim_id === 4), false, 'D is not published from the old click');
});

test('0037 review 1.2: the batch confirms the verdict the founder adopted or edited at the desk as it is', (t) => {
  const s = threeSplits(t);
  confirmWithVote(s, 'c1');
  confirmWithVote(s, 'c2');
  const v = s.desk.verdictView('c3');
  const second = v.valid.filter((x) => x.vote.verdict === 'partly_came_true')[1];
  s.desk.verdictAction({ item: 'c3', action: 'adopt', vote: second.n, round: v.round });
  let [g] = groupOf(s);
  assert.deepEqual(g.rest.map((m) => m.item.id), ['c3']);
  const r = s.desk.publishRestByMajority({ group: g.id, lines: restLines(g) });
  assert.deepEqual(r.written, ['c3'], JSON.stringify(r.refused));
  assert.equal(JSON.parse(pubRows(s).at(-1).snapshot).verdict.summary_en, second.vote.summary_en);

  // An edit at the desk that keeps the majority verdict: still in the group, published as edited.
  const u = threeSplits(t);
  confirmWithVote(u, 'c1');
  confirmWithVote(u, 'c2');
  const w = u.desk.verdictView('c3');
  u.desk.verdictAction({ item: 'c3', action: 'adopt', vote: w.valid.find((x) => x.vote.verdict === 'partly_came_true').n, round: w.round });
  u.desk.verdictAction({ item: 'c3', action: 'edit', round: w.round, fields: { verdict: 'partly_came_true', summary_fr: 'X est en partie en vigueur.', summary_en: 'X is partly in force.' } });
  [g] = groupOf(u);
  assert.deepEqual(g.rest.map((m) => m.item.id), ['c3']);
  assert.deepEqual(u.desk.publishRestByMajority({ group: g.id, lines: restLines(g) }).written, ['c3']);
  assert.equal(JSON.parse(pubRows(u).at(-1).snapshot).verdict.summary_en, 'X is partly in force.');
});

test('Codex PR 1 P1 (0037 point 2): when one rest item changed since the page was made, the whole click is void, nothing written', (t) => {
  const s = fourSplits(t);
  confirmWithVote(s, 'c1');
  confirmWithVote(s, 'c2');
  const [g] = groupOf(s);
  assert.deepEqual(g.rest.map((m) => m.item.id), ['c3', 'c4']);
  const shown = restLines(g);
  // c3's summary is edited at the desk (same majority verdict): what would be published for it is not what was shown.
  const v = s.desk.verdictView('c3');
  s.desk.verdictAction({ item: 'c3', action: 'adopt', vote: v.valid.find((x) => x.vote.verdict === 'partly_came_true').n, round: v.round });
  s.desk.verdictAction({ item: 'c3', action: 'edit', round: v.round, fields: { verdict: 'partly_came_true', summary_fr: 'X est en partie en vigueur.', summary_en: 'X is partly in force.' } });
  const log = readActions(s.logPath).length;
  assert.throws(() => s.desk.publishRestByMajority({ group: g.id, lines: shown }), /the rest of this group changed since you saw it; look again/);
  assert.throws(() => s.desk.publishRestByMajority({ group: g.id, lines: shown.slice(0, 1) }), /changed since you saw it/, 'a line left out is not the rest shown');
  assert.equal(pubRows(s).length, 2, 'c4 is not published from the old click');
  assert.equal(readActions(s.logPath).length, log, 'nothing logged, nothing held');
  // Looked at again: the click on the current rest goes through.
  assert.deepEqual(s.desk.publishRestByMajority({ group: g.id, lines: restLines(groupOf(s)[0]) }).written, ['c3', 'c4']);
});

test('0037 review 1.3: when the confirm is refused, the adopt is undone: no workspace change, no log line', (t) => {
  const s = threeSplits(t);
  const [g] = groupOf(s);
  const c1 = g.samples[0];
  const log = readActions(s.logPath).length;
  s.db.exec("CREATE TEMP TRIGGER refuse_publication BEFORE INSERT ON publications BEGIN SELECT RAISE(ABORT, 'refused for the test'); END");
  assert.throws(() => s.desk.adoptAndConfirm({ item: 'c1', verdict: 'partly_came_true', round: c1.item.round, shown: c1.majority.shown }), /refused for the test/);
  s.db.exec('DROP TRIGGER refuse_publication');
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM verdicts WHERE claim_id = 1').get().n, 0);
  assert.equal(readActions(s.logPath).length, log);
  // The top of the undo stack is still the last step before: accepting candidate 3 (item #3), not an adopted vote.
  assert.throws(() => s.desk.undo(), /item #3/);
});

test('0037 review 1.4: a decision on an item that was not a member of the group (a published correction) does not count as a sample', (t) => {
  const s = threeSplits(t);
  confirmWithVote(s, 'c1');
  writePack(s, ['partly_came_true', 'came_true', 'partly_came_true'], { stem: 'c1' });
  // The correction, confirmed with the minority verdict: it was one by one, so the group is not broken.
  confirmWithVote(s, 'c1', 'came_true');
  const [g] = groupOf(s);
  assert.ok(g, 'the group still exists');
  assert.equal(g.agreed, 1);
  assert.deepEqual(g.samples.map((m) => m.item.id), ['c2']);
});

test('Codex P1 (0037): the first sample decided fixes the members in the log; an item added later needs samples of its own', (t) => {
  const s = threeSplits(t);
  confirmWithVote(s, 'c1');
  const first = readActions(s.logPath).find((e) => e.action === 'confirm');
  assert.deepEqual(first.split.members, ['c1', 'c2', 'c3']);
  // A fourth item of the same batch and pattern arrives after the first sample was decided.
  s.desk.candidateAction({ item: s.key(4), action: 'accept_edited', fields: { quote_original: 'Préambule.', quote_en: 'Preamble.', unit: 1, locator: '§1' } });
  writePack(s, SPLIT, { stem: 'c4', claim: { quote_original: 'Préambule.', quote_en: 'Preamble.' } });
  let [g1, g2] = groupOf(s);
  assert.deepEqual([g1.samples.map((m) => m.item.id), g1.rest.map((m) => m.item.id)], [['c2'], ['c3']]);
  assert.ok(g2, 'the newcomer is in a group of its own');
  assert.equal(g2.key, `${g1.key}#2`);
  assert.deepEqual([g2.samples.map((m) => m.item.id), g2.rest.map((m) => m.item.id), g2.ready], [['c4'], [], false]);
  // The first group's rest is published by majority; the newcomer is not, until its own sample is decided.
  confirmWithVote(s, 'c2');
  [g1] = groupOf(s);
  assert.deepEqual(s.desk.publishRestByMajority({ group: g1.id, lines: restLines(g1) }).written, ['c3']);
  assert.equal(pubRows(s).some((p) => p.claim_id === 4), false);
  [g2] = groupOf(s);
  assert.deepEqual(g2.samples.map((m) => m.item.id), ['c4']);
  confirmWithVote(s, 'c4');
  assert.deepEqual(readActions(s.logPath).filter((e) => e.action === 'confirm').at(-1).split.members, ['c4']);
});

test('Codex P1 (0037): the samples are taken from different sources where the group has them', (t) => {
  const s = threeSplits(t);
  // Item 3 comes from another document of the speaker; items 1 and 2 share one.
  const other = addSource(s.db, 'platform', { sha256: s.store(`${ORIGIN_HTML}<!-- other -->`), media_type: 'text/html', title: 'Discours', published_on: '2022-03-17', url: 'https://example.org/d' });
  s.db.prepare('UPDATE claims SET source_id = ? WHERE id = 3').run(other);
  writePack(s, SPLIT, { stem: 'c3', claim: { quote_original: CANDIDATES[2].quote_original, quote_en: CANDIDATES[2].quote_en, origin: { source_id: other, title: 'Discours', published_on: '2022-03-17', locator: '§3' } } });
  let [g] = groupOf(s);
  assert.deepEqual([g.samples.map((m) => m.item.id), g.rest.map((m) => m.item.id)], [['c1', 'c3'], ['c2']]);
  // Once a sample is decided, the other is still chosen from another source than the decided one's.
  confirmWithVote(s, 'c1');
  [g] = groupOf(s);
  assert.deepEqual(g.samples.map((m) => m.item.id), ['c3']);
});

test('0037 review 1.5: a note typed with an agree answer is kept in the confirm line', (t) => {
  const s = threeSplits(t);
  const data = reviewPageData(s.desk, s.db);
  applyAnswers(s.desk, s.db, [answer(data, 'c1', 'majority', { text: 'Fine, but the source is thin.' })], { logPath: s.logPath });
  assert.equal(readActions(s.logPath).find((e) => e.action === 'confirm').note, 'Fine, but the source is thin.');
});

test('0038: the desk and the review page show the native form after the speaker, escaped, with its lang', (t) => {
  const span = '<bdi class="name-native" lang="zh-Hans">习近平&lt;i&gt;</bdi>';
  const native = (s) => s.db.prepare("UPDATE subjects SET country = 'CN', name_native = '习近平<i>' WHERE id = 1").run();
  // The unanimous list.
  let s = setup(t);
  native(s);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'came_true']);
  assert.ok(section(s.desk.verdictPage(), '<section class="card unanimous"').includes(`<b>Test Subject ${span}</b>`));
  // One by one, and the admin page of the person.
  s = setup(t);
  native(s);
  importOne(s);
  writePack(s, ['came_true', 'came_true', 'not_came_true']);
  const html = s.desk.verdictPage();
  assert.ok(section(html, '<section class="card decision"').includes(`<b>Test Subject ${span}</b>`) || html.includes(`<p><b>Test Subject ${span}</b>`));
  assert.ok(s.desk.adminPage({ subject: '1' }).includes(`<h1>Test Subject ${span}</h1>`));
  assert.doesNotMatch(html, /习近平<i>/);
  // The phone review page: the majority batch's samples.
  s = threeSplits(t);
  native(s);
  const page = renderReviewPage(reviewPageData(s.desk, s.db));
  assert.ok(page.includes(`<b>Test Subject ${span}</b>`));
  assert.doesNotMatch(page, /习近平<i>/);
});

test('Fable P2-2 (0037): a group of n needs max(2, ceil(n / 10) + 1) samples, never more than n; the same rule for every group', () => {
  assert.deepEqual([1, 2, 3, 10, 11, 20, 21, 35, 100].map(samplesNeeded), [1, 2, 2, 2, 3, 3, 4, 5, 11]);
});

test('Fable P2-3 (0037): the review page shows, per item and per choice, the exact summary that would be published', (t) => {
  const s = threeSplits(t, [['came_true', 'came_true', 'came_true'], SPLIT, SPLIT]);
  // c3: the founder adopted the second majority vote at the desk; the batch publishes that one as it is.
  const v = s.desk.verdictView('c3');
  s.desk.verdictAction({ item: 'c3', action: 'adopt', vote: v.valid.filter((x) => x.vote.verdict === 'partly_came_true')[1].n, round: v.round });
  const html = renderReviewPage(reviewPageData(s.desk, s.db));
  const block = (id) => html.slice(html.indexOf(`data-item="${id}"`), html.indexOf('data-status', html.indexOf(`data-item="${id}"`)));
  const published = (label, n) => `<div class="publishes"><p class="label">${label}</p><p lang="en">X is in force (vote ${n}).</p><p lang="fr">X est en vigueur (vote ${n}).</p></div>`;
  assert.ok(block('c1').includes(published('Published text', 1)), block('c1'));
  assert.ok(block('c2').includes(published('If you agree with the majority, published', 1)), block('c2'));
  assert.ok(block('c2').includes(published('If you choose Came true, published', 3)), block('c2'));
  assert.ok(block('c3').includes(published('If you agree with the majority, published', 2)), block('c3'));
});

test('Fable P2-6: the export\'s wrapper tags are removed only around the JSON, never inside a value', () => {
  const text = 'See <untrusted-document-ab12>quoted</untrusted-document-ab12> here.';
  const doc = JSON.stringify({ id: 'c1', data: { choice: 'send_back:2', text, at: AT }, version: 1, updatedAt: UPDATED });
  const summary = JSON.stringify({ collection: 'answers', count: 1 });
  for (const raw of [`<untrusted-document-zz>\n${summary}\n${doc}\n</untrusted-document-zz>`, `<untrusted-document-zz>${summary}\n${doc}</untrusted-document-zz>`]) {
    assert.equal(parseRawExport(raw).documents[0].data.text, text);
  }
});

test('Fable P1-1 (0035): second-source links an existing claim to its second report, with the same checks, logged; refusals write nothing', (t) => {
  const s = setup(t);
  importOne(s);
  const [claim] = claims(s.db);
  const opts = { logPath: s.logPath, evidenceDir: s.evidenceDir, now: s.now };
  const before = readActions(s.logPath).length;
  const unarchived = addSource(s.db, 'statement', { publisher: 'Other Daily', url: 'https://example.org/u', sha256: 'c'.repeat(64), media_type: 'text/html' });
  const twin = addSource(s.db, 'statement', { url: 'https://example.org/twin', sha256: s.store('<p>twin</p>'), media_type: 'text/html' });
  const good = addSource(s.db, 'statement', { publisher: 'Other Daily', url: 'https://example.org/second', sha256: s.store('<p>Nous ferons X avant 2027.</p>'), media_type: 'text/html' });
  const note = 'Second outlet named in pred-2 candidates file';
  assert.throws(() => linkSecondSource(s.db, claim.id, unarchived, { ...opts, note }), /archived file of second source \d+ is missing/);
  assert.throws(() => linkSecondSource(s.db, claim.id, twin, { ...opts, note }), /has the origin's publisher/);
  assert.throws(() => linkSecondSource(s.db, claim.id, good, { ...opts, note: '  ' }), /--note/);
  assert.throws(() => linkSecondSource(s.db, 999, good, { ...opts, note }), /no claim 999/);
  assert.equal(s.db.prepare('SELECT second_source_id FROM claims WHERE id = ?').get(claim.id).second_source_id, null);
  assert.equal(readActions(s.logPath).length, before, 'nothing logged');
  linkSecondSource(s.db, claim.id, good, { ...opts, note });
  assert.equal(s.db.prepare('SELECT second_source_id FROM claims WHERE id = ?').get(claim.id).second_source_id, good);
  const line = readActions(s.logPath).at(-1);
  assert.deepEqual([line.action, line.by, line.claim_id, line.source_id, line.note, line.was], ['link_second_source', 'coordinator', claim.id, good, note, null]);
  // Once linked, another source is refused; the same one again is a no-op.
  assert.throws(() => linkSecondSource(s.db, claim.id, unarchived, { ...opts, note }), /already has second source/);
  assert.match(linkSecondSource(s.db, claim.id, good, { ...opts, note }), /already linked/);
  assert.equal(readActions(s.logPath).length, before + 1);
});

test('Fable P1-4: the desk lists what was published from the phone since the founder last said "Seen"; Seen is logged', (t) => {
  const s = threeSplits(t, [['came_true', 'came_true', 'came_true'], ['came_true', 'came_true', 'came_true'], SPLIT]);
  assert.doesNotMatch(s.desk.verdictPage(), /Published from the phone/);
  let data = reviewPageData(s.desk, s.db);
  applyAnswers(s.desk, s.db, [answer(data, 'c1', 'confirm')], { logPath: s.logPath });
  let list = s.desk.phonePublished();
  assert.deepEqual(list.map((x) => [x.item, x.verdict, x.publicationId]), [['c1', 'came_true', 1]]);
  const html = s.desk.verdictPage();
  assert.match(html, /<h2 id="phone-title">Published from the phone since your last visit: 1<\/h2>/);
  assert.match(html, /item #1 · <b>Test Subject<\/b> · <span class="verdict" data-v="came_true">Came true<\/span> · ledger entry 1/);
  assert.match(html, new RegExp(`<button type="button" data-phone-seen="${list[0].id}" class="primary">Seen</button>`));
  // Something published from the phone after the page was shown: the old Seen is refused, nothing hidden unseen.
  data = reviewPageData(s.desk, s.db);
  applyAnswers(s.desk, s.db, [answer(data, 'c2', 'confirm')], { logPath: s.logPath });
  assert.throws(() => s.desk.phoneSeen(list[0].id), /published from the phone since this page was shown/);
  list = s.desk.phonePublished();
  assert.equal(list.length, 2);
  s.desk.phoneSeen(list.at(-1).id);
  const seen = readActions(s.logPath).at(-1);
  assert.deepEqual([seen.action, seen.by, seen.through, seen.count], ['seen_phone_publications', 'founder', list.at(-1).id, 2]);
  assert.deepEqual(s.desk.phonePublished(), []);
  assert.doesNotMatch(s.desk.verdictPage(), /Published from the phone/);
  assert.throws(() => s.desk.phoneSeen(list.at(-1).id), /nothing new/);
});

test('review page export: the real db_list shape of 12 Dec (opening tag glued to the summary line, closing tag alone) parses', () => {
  // A verbatim copy of data/review-page/answers-20261212-160500.raw.txt: two answers, c207 and c210.
  const raw = readFileSync(new URL('./fixtures/review-export-20261212-160500.raw.txt', import.meta.url), 'utf8');
  const { summary, documents } = parseRawExport(raw);
  assert.equal(summary.count, 2);
  assert.match(summary.notice, /untrusted-document-8b535abf0461/, 'the tag name inside the summary text is kept');
  assert.deepEqual(documents.map((d) => [d.id, d.data.choice, d.data.fp.claim_id]), [['c207', 'majority', 207], ['c210', 'majority', 210]]);
  // Still strict: the count, and a glued tag only outside the JSON.
  assert.throws(() => parseRawExport(raw.replace('"count":2', '"count":3')), /counts 3 document\(s\), the export holds 2/);
  assert.throws(() => parseRawExport(raw.replace(/\n(\{"data")/, '\n<untrusted-document-8b535abf0461>x$1')), /is not JSON/);
});
