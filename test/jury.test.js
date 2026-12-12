import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeAdapter } from '../src/ai/fake.js';
import {
  archiveEvidence, judgeClaim, judgeRun, loadEvidenceDoc, searchEvidence, suggestionProblems, urlKey, voteProblems,
} from '../src/jury.js';
import { addSource, freshDb } from './helpers.js';

const CLAIM = {
  key: 'C1', speaker: 'Test Speaker', origin: { title: 'Platform', published_on: '2022-03-17' },
  quote_original: 'les 20% de Français qui la payent encore ne paieront plus rien en 2023', lang: 'fr', quote_en: 'x',
  type: 'promise', verifiability: 'measurable', deadline: '2023-12-31', deadline_basis: 'stated',
  criteria_fr: 'Loi.', criteria_en: 'A law.', speaker_role_en: 'Candidate',
};
// Each document is its own archived file (sha256 differs by id) unless told otherwise.
const doc = (id, kind, publisher = 'Pub', { sha256 = String(id).padStart(64, '0'), published_on = '2025-01-01' } = {}) =>
  ({ meta: { source_id: id, kind, publisher, title: 't', sha256, published_on } });
const UNITS = [{ unit: 1, text: 'Article 16. La taxe d’habitation sur les résidences principales est supprimée.' }];
const okVote = (over = {}) => ({
  verdict: 'came_true', reasoning: 'r', summary_fr: 'f', summary_en: 'e', rules_applied: ['VG-1', 'EV-1'],
  evidence: [{ source_id: 1, excerpt: "La taxe d'habitation sur les résidences principales est supprimée", locator: '§1' }],
  // Principle 1 (format 15): "unverifiable" says why it cannot be checked.
  ...(over.verdict === 'unverifiable' && { open_question_fr: 'Rien ne permet de le vérifier.', open_question_en: 'Nothing allows it to be checked.' }), ...over,
});

test('voteProblems: a well-formed vote on official evidence passes, and excerpts are checked verbatim', () => {
  const texts = new Map([[1, UNITS]]);
  const v = okVote();
  assert.deepEqual(voteProblems(v, CLAIM, [doc(1, 'law')], texts, '2026-11-22'), []);
  assert.equal(v.evidence[0].verbatim, true);
  const bad = okVote({ evidence: [{ source_id: 1, excerpt: 'La taxe est supprimée', locator: '§1' }] });
  assert.match(voteProblems(bad, CLAIM, [doc(1, 'law')], texts, '2026-11-22').join(), /not found verbatim/);
  // No text to compare with: unchecked (null), not failed.
  const unchecked = okVote();
  voteProblems(unchecked, CLAIM, [doc(1, 'law')], new Map([[1, null]]), '2026-11-22');
  assert.equal(unchecked.evidence[0].verbatim, null);
});

test('voteProblems: the evidence rule of publication_checks', () => {
  const texts = new Map([[1, UNITS], [2, UNITS], [3, UNITS]]);
  const two = okVote({ evidence: [1, 2].map((id) => ({ source_id: id, excerpt: 'Article 16', locator: '§1' })) });
  assert.deepEqual(voteProblems(two, CLAIM, [doc(1, 'media', 'A'), doc(2, 'media', 'B')], texts, '2026-11-22'), []);
  assert.match(voteProblems(two, CLAIM, [doc(1, 'media', 'A'), doc(2, 'media', ' a ')], texts, '2026-11-22').join(), /one official document or two/);
  // One normalisation for publisher names (review 3, finding 3): NFKC, case-fold, invisible
  // characters and runs of blanks — the same function the database uses.
  // Invisible characters (zero-width, joiners, soft hyphen, BOM) are removed; other blanks are one space.
  for (const [base, twin] of [['Le Monde', 'ＬＥ　ＭＯＮＤＥ'], ['Lemonde', 'le​monde'], ['Le Monde', 'LE   MONDE'],
    ['Le Monde', '﻿Le Monde '], ['Le monde', 'le⁠­ monde'], ['Straße', 'STRASSE']]) {
    const pair = [doc(1, 'media', base), doc(2, 'media', twin)];
    assert.match(voteProblems(two, CLAIM, pair, texts, '2026-11-22').join(), /one official document or two/, JSON.stringify(twin));
  }
  // The same archived file under two publisher names is one source, not two.
  const sameFile = [doc(1, 'media', 'A', { sha256: 'f'.repeat(64) }), doc(2, 'media', 'B', { sha256: 'f'.repeat(64) })];
  assert.match(voteProblems(two, CLAIM, sameFile, texts, '2026-11-22').join(), /one official document or two/);
  const st = okVote();
  const p = voteProblems(st, CLAIM, [doc(1, 'statement')], texts, '2026-11-22').join();
  assert.match(p, /never evidence/);
  assert.match(p, /one official document or two/);
  assert.match(voteProblems(okVote({ evidence: [{ source_id: 9, excerpt: 'x' }] }), CLAIM, [doc(1, 'law')], texts, '2026-11-22').join(), /not given/);
});

test('voteProblems: verdict values, deadlines, open question, summaries, vague claims', () => {
  const texts = new Map([[1, UNITS]]);
  const d = [doc(1, 'law', 'Pub', { published_on: '2020-01-01' })]; // dated before every date checked here
  assert.deepEqual(voteProblems({ verdict: 'kept' }, CLAIM, d, texts, '2026-11-22'), ['verdict is not one of the six']);
  // Before the deadline only came_true may be given early; partly_came_true, not_came_true
  // and to_evaluate wait for the deadline (standard section 5, as amended).
  const early = { ...CLAIM, deadline: '2029-01-20', deadline_basis: 'inferred' };
  assert.deepEqual(voteProblems(okVote(), early, d, texts, '2026-11-22'), []);
  assert.match(voteProblems(okVote({ verdict: 'partly_came_true' }), early, d, texts, '2026-11-22').join(), /not over .*but verdict is partly_came_true/);
  assert.deepEqual(voteProblems(okVote({ verdict: 'partly_came_true' }), CLAIM, d, texts, '2026-11-22'), []);
  // Before the deadline, part done is pending: the summary says what has been done so far.
  assert.deepEqual(voteProblems({ verdict: 'pending', rules_applied: ['VG-1'], reasoning: 'r', summary_fr: 'f', summary_en: 'e', evidence: [] }, early, d, texts, '2026-11-22'), []);
  assert.match(voteProblems(okVote({ verdict: 'not_came_true' }), early, d, texts, '2026-11-22').join(), /not reached/);
  const teEarly = { verdict: 'to_evaluate', rules_applied: ['DL-4'], reasoning: 'r', summary_fr: 'f', summary_en: 'e', evidence: [], open_question_fr: 'q', open_question_en: 'q' };
  assert.match(voteProblems(teEarly, early, d, texts, '2026-11-22').join(), /not reached/);
  // partly_came_true is held to the same evidence rule as came_true.
  assert.match(voteProblems(okVote({ verdict: 'partly_came_true', evidence: [] }), CLAIM, d, texts, '2026-11-22').join(), /one official document/);
  assert.deepEqual(voteProblems({ verdict: 'pending', rules_applied: ['VG-1'], reasoning: 'r', evidence: [] }, early, d, texts, '2026-11-22'), []);
  assert.match(voteProblems({ verdict: 'pending', rules_applied: ['VG-1'], reasoning: 'r', evidence: [] }, CLAIM, d, texts, '2026-11-22').join(), /passed, but verdict is pending/);
  const te = { verdict: 'to_evaluate', rules_applied: ['DL-4'], reasoning: 'r', summary_fr: 'f', summary_en: 'e', evidence: [], open_question_fr: 'q', open_question_en: '' };
  assert.match(voteProblems(te, CLAIM, d, texts, '2026-11-22').join(), /open question/);
  assert.match(voteProblems(okVote({ summary_en: ' ' }), CLAIM, d, texts, '2026-11-22').join(), /summary missing/);
  // Blank means the project's list (src/rules.js), not only what String.trim removes.
  for (const blank of ['​', '⁠­', '‌‍']) {
    assert.match(voteProblems(okVote({ summary_en: blank }), CLAIM, d, texts, '2026-11-22').join(), /summary missing/, JSON.stringify(blank));
    assert.match(voteProblems(okVote({ reasoning: blank }), CLAIM, d, texts, '2026-11-22').join(), /reasoning is empty/, JSON.stringify(blank));
  }
  assert.match(voteProblems(okVote(), { ...CLAIM, verifiability: 'vague' }, d, texts, '2026-11-22').join(), /must be unverifiable/);
  assert.match(voteProblems({ verdict: 'unverifiable', rules_applied: ['VG-1'], reasoning: 'r', summary_fr: 'f', summary_en: 'e', evidence: [] }, CLAIM, d, texts, '2026-11-22').join(), /one official document/);
});

// ---- RN-1 in the vote checks, one test per row of the truth table (verdict-standard.md 0.6 section 5) ----
// The claim: said 2022-03-17 (origin), due 2029-01-20; the judge input's date 2026-11-22 is before the deadline.
const RN_CLAIM = { ...CLAIM, deadline: '2029-01-20', deadline_basis: 'inferred' };
const RN_TEXTS = new Map([[1, UNITS], [3, UNITS], [4, UNITS]]);
const LAW_E = { source_id: 1, excerpt: "La taxe d'habitation sur les résidences principales est supprimée", locator: '§1' };
const REN_E = { source_id: 3, excerpt: 'Article 16', locator: '§1' };
const renDoc = (published_on, id = 3) => doc(id, 'renunciation', 'Pub', { published_on });
const Q = { open_question_fr: 'q', open_question_en: 'q' };
const TODAY = '2026-11-22';

test('RN-1 row 1: on a prediction a reversal is a lead: never cited, and it forces nothing', () => {
  const pred = { ...RN_CLAIM, type: 'prediction' };
  const docs = [doc(1, 'law'), renDoc('2025-06-01')];
  assert.match(voteProblems(okVote({ verdict: 'not_came_true', evidence: [REN_E], rules_applied: ['RN-1'] }), pred, docs, RN_TEXTS, TODAY).join(), /on a prediction it is a lead, never evidence \(RN-1 row 1\)/);
  assert.deepEqual(voteProblems(okVote({ verdict: 'pending', evidence: [], rules_applied: ['DL-3'] }), pred, docs, RN_TEXTS, TODAY), []);
  assert.deepEqual(voteProblems(okVote({ evidence: [LAW_E], rules_applied: ['EA-1', 'EV-1'] }), pred, docs, RN_TEXTS, TODAY), []);
});

test('RN-1 row 2: a vague or hedged promise stays unverifiable and cites no reversal', () => {
  for (const verifiability of ['vague', 'hedged']) {
    const vague = { ...RN_CLAIM, verifiability };
    const docs = [renDoc('2025-06-01')];
    assert.deepEqual(voteProblems(okVote({ verdict: 'unverifiable', evidence: [], rules_applied: ['VG-1'] }), vague, docs, RN_TEXTS, TODAY), [], verifiability);
    assert.match(voteProblems(okVote({ verdict: 'unverifiable', evidence: [REN_E], rules_applied: ['VG-1'] }), vague, docs, RN_TEXTS, TODAY).join(), /cites none \(VG-1, RN-1 row 2\)/);
    assert.match(voteProblems(okVote({ verdict: 'not_came_true', evidence: [REN_E], rules_applied: ['RN-1'] }), vague, docs, RN_TEXTS, TODAY).join(), /must be unverifiable/);
    assert.match(voteProblems(okVote({ verdict: 'unverifiable', evidence: [], rules_applied: ['VG-2'] }), vague, docs, RN_TEXTS, TODAY).join(), /must name VG-1/);
  }
});

test('RN-1 row 3: an undated reversal, or one dated before the promise, is no evidence and forces nothing', () => {
  for (const published_on of [null, '2022-03-16']) {
    const docs = [renDoc(published_on)];
    const p = voteProblems(okVote({ verdict: 'not_came_true', evidence: [REN_E], rules_applied: ['RN-1'] }), RN_CLAIM, docs, RN_TEXTS, TODAY).join();
    assert.match(p, /RN-1 row 3/, String(published_on));
    assert.match(p, /not over/, String(published_on));
    assert.deepEqual(voteProblems(okVote({ verdict: 'pending', evidence: [], rules_applied: ['DL-3'] }), RN_CLAIM, docs, RN_TEXTS, TODAY), [], String(published_on));
  }
});

test('RN-1 row 4: criteria fully met before the reversal: came_true on its evidence, naming RN-1, without citing the reversal', () => {
  const docs = [doc(1, 'law'), renDoc('2025-06-01')];
  assert.deepEqual(voteProblems(okVote({ evidence: [LAW_E], rules_applied: ['EA-1', 'RN-1', 'EV-1'] }), RN_CLAIM, docs, RN_TEXTS, TODAY), []);
  assert.match(voteProblems(okVote({ evidence: [LAW_E], rules_applied: ['EA-1', 'EV-1'] }), RN_CLAIM, docs, RN_TEXTS, TODAY).join(), /must name RN-1/);
  assert.match(voteProblems(okVote({ evidence: [LAW_E, REN_E], rules_applied: ['EA-1', 'RN-1', 'EV-1'] }), RN_CLAIM, docs, RN_TEXTS, TODAY).join(), /cited only under not_came_true \(RN-1 row 5\)/);
});

test('RN-1 row 5: not_came_true citing the reversal, alone, before or after the deadline; no other verdict', () => {
  const docs = [doc(1, 'law'), renDoc('2025-06-01')];
  const nct = (evidence, rules = ['RN-1']) => okVote({ verdict: 'not_came_true', evidence, rules_applied: rules });
  assert.deepEqual(voteProblems(nct([REN_E]), RN_CLAIM, docs, RN_TEXTS, TODAY), []);
  assert.deepEqual(voteProblems(nct([LAW_E, REN_E]), RN_CLAIM, docs, RN_TEXTS, TODAY), []); // done in part or later: still not_came_true
  assert.deepEqual(voteProblems(nct([REN_E]), RN_CLAIM, docs, RN_TEXTS, '2029-02-01'), []); // after the deadline too
  // Window bounds: on the day of the claim and on the deadline day.
  assert.deepEqual(voteProblems(nct([REN_E]), RN_CLAIM, [renDoc('2022-03-17')], RN_TEXTS, TODAY), []);
  assert.deepEqual(voteProblems(nct([REN_E]), RN_CLAIM, [renDoc('2029-01-20')], RN_TEXTS, '2029-01-20'), []);
  // Must cite it, and name RN-1.
  assert.match(voteProblems(nct([LAW_E]), RN_CLAIM, docs, RN_TEXTS, '2029-02-01').join(), /cite the earliest reversal, source 3 \(2025-06-01\)/);
  assert.match(voteProblems(nct([REN_E], ['EV-3']), RN_CLAIM, docs, RN_TEXTS, TODAY).join(), /must name RN-1/);
  // Every other verdict is refused, cited or not, before or after the deadline.
  for (const today of [TODAY, '2029-02-01']) {
    for (const verdict of ['pending', 'partly_came_true', 'to_evaluate', 'unverifiable']) {
      const p = voteProblems(okVote({ verdict, ...(verdict === 'to_evaluate' && Q), evidence: [LAW_E], rules_applied: ['RN-1'] }), RN_CLAIM, docs, RN_TEXTS, today).join();
      assert.match(p, /not_came_true citing it, or came_true .* \(RN-1 rows 4, 5\), not /, `${verdict} ${today}`);
      assert.match(p, /explicit, precise reversal/, `${verdict} ${today}`);
    }
  }
  // With two, the one in the window decides.
  const two = [doc(1, 'law'), renDoc('2030-01-01'), renDoc('2025-06-01', 4)];
  assert.deepEqual(voteProblems(nct([{ ...REN_E, source_id: 4 }]), RN_CLAIM, two, RN_TEXTS, TODAY), []);
  // With two in the window, the earliest is the one cited (Fable review 8, finding 5).
  const both = [doc(1, 'law'), renDoc('2026-01-01'), renDoc('2025-06-01', 4)];
  assert.match(voteProblems(nct([REN_E]), RN_CLAIM, both, RN_TEXTS, TODAY).join(), /cite the earliest reversal, source 4 \(2025-06-01\)/);
  assert.deepEqual(voteProblems(nct([{ ...REN_E, source_id: 4 }]), RN_CLAIM, both, RN_TEXTS, TODAY), []);
});

test('RN-1 row 6: a reversal dated after the judge input is not one yet', () => {
  const docs = [doc(1, 'law'), renDoc('2026-12-01')];
  assert.deepEqual(voteProblems(okVote({ verdict: 'pending', evidence: [], rules_applied: ['DL-3'] }), RN_CLAIM, docs, RN_TEXTS, TODAY), []);
  const p = voteProblems(okVote({ verdict: 'not_came_true', evidence: [REN_E], rules_applied: ['RN-1'] }), RN_CLAIM, docs, RN_TEXTS, TODAY).join();
  assert.match(p, /dated 2026-12-01, after 2026-11-22; it cannot be cited before it is published/);
  assert.match(p, /not over/);
});

test('RN-1 row 7: a reversal after the deadline changes nothing (N2 closed)', () => {
  const docs = [doc(1, 'law'), renDoc('2029-01-21')];
  const after = '2029-02-01';
  assert.match(voteProblems(okVote({ verdict: 'not_came_true', evidence: [REN_E], rules_applied: ['RN-1'] }), RN_CLAIM, docs, RN_TEXTS, after).join(),
    /after the deadline 2029-01-20: it changes nothing.*\(RN-1 row 7, DL-2\)/);
  // The state at the deadline decides by the other rules: partly_came_true is open again.
  assert.deepEqual(voteProblems(okVote({ verdict: 'partly_came_true', evidence: [LAW_E], rules_applied: ['DL-2', 'OC-2'] }), RN_CLAIM, docs, RN_TEXTS, after), []);
});

test('format 12: rules_applied lists distinct ids of the current verdict standard', () => {
  const docs = [doc(1, 'law')];
  const at = (rules) => voteProblems(okVote({ evidence: [LAW_E], rules_applied: rules }), RN_CLAIM, docs, RN_TEXTS, TODAY).join();
  assert.equal(at(['EA-1', 'EV-1']), '');
  assert.equal(at(['ST-3', 'EA-1']), ''); // the standards have ids too (decision 0015)
  assert.match(at(undefined), /rules_applied must list the ids/);
  assert.match(at([]), /rules_applied must list the ids/);
  assert.match(at(['XX-9']), /"XX-9" is not a rule of the verdict standard/);
  assert.match(at(['ea-1']), /is not a rule/);
  assert.match(at(['EV-1', 'EV-1']), /EV-1 is listed twice/);
  assert.match(at('EV-1'), /must list the ids/);
});

test('voteProblems: the deadline day is inside the deadline (Fable review 1, finding 3)', () => {
  const texts = new Map([[1, UNITS]]);
  const d = [doc(1, 'law', 'Pub', { published_on: '2020-01-01' })]; // dated before every date checked here
  const pending = { verdict: 'pending', rules_applied: ['DL-3'], reasoning: 'r', summary_fr: 'f', summary_en: 'e', evidence: [] };
  // On the deadline day: still pending; outcome verdicts other than came_true wait.
  assert.deepEqual(voteProblems(pending, CLAIM, d, texts, '2023-12-31'), []);
  assert.match(voteProblems(okVote({ verdict: 'not_came_true' }), CLAIM, d, texts, '2023-12-31').join(), /not over/);
  assert.match(voteProblems(okVote({ verdict: 'partly_came_true' }), CLAIM, d, texts, '2023-12-31').join(), /not over/);
  assert.deepEqual(voteProblems(okVote(), CLAIM, d, texts, '2023-12-31'), []);
  // The day after: pending is void, the others are allowed.
  assert.match(voteProblems(pending, CLAIM, d, texts, '2024-01-01').join(), /passed, but verdict is pending/);
  assert.deepEqual(voteProblems(okVote({ verdict: 'not_came_true' }), CLAIM, d, texts, '2024-01-01'), []);
});

test('voteProblems: unverifiable on a measurable claim only after the deadline, with evidence (finding 5)', () => {
  const texts = new Map([[1, UNITS]]);
  const d = [doc(1, 'law', 'Pub', { published_on: '2020-01-01' })]; // dated before every date checked here
  const unv = okVote({ verdict: 'unverifiable' });
  assert.match(voteProblems(unv, CLAIM, d, texts, '2023-06-01').join(), /not over .*but verdict is unverifiable/);
  assert.match(voteProblems(unv, CLAIM, d, texts, '2023-12-31').join(), /not over/);
  assert.deepEqual(voteProblems(unv, CLAIM, d, texts, '2024-01-01'), []);
  // A vague or hedged claim is unverifiable at any date, before the deadline too.
  for (const verifiability of ['vague', 'hedged']) {
    assert.deepEqual(voteProblems({ ...unv, evidence: [] }, { ...CLAIM, verifiability }, d, texts, '2023-06-01'), []);
  }
});

test('voteProblems withinUnit: a quote may not join the end of one unit to the start of the next (finding 9)', () => {
  const units = [{ unit: 1, text: 'Il reste 3 millions de locaux à rendre raccordables.' }, { unit: 2, text: 'Le ralentissement du rythme des déploiements se confirme.' }];
  const joined = okVote({ evidence: [{ source_id: 1, excerpt: 'à rendre raccordables. Le ralentissement du rythme', locator: '§1' }] });
  assert.deepEqual(voteProblems(joined, CLAIM, [doc(1, 'law')], new Map([[1, units]]), '2026-11-22'), []);
  assert.match(voteProblems(joined, CLAIM, [doc(1, 'law')], new Map([[1, units]]), '2026-11-22', { withinUnit: true }).join(), /not found verbatim/);
  const inside = okVote({ evidence: [{ source_id: 1, excerpt: 'Le ralentissement du rythme', locator: '§1' }] });
  assert.deepEqual(voteProblems(inside, CLAIM, [doc(1, 'law')], new Map([[1, units]]), '2026-11-22', { withinUnit: true }), []);
});

test('suggestionProblems: only http(s) URLs that were among the search results, with an evidence kind', () => {
  const seen = new Set([urlKey('https://www.legifrance.gouv.fr/jorf/id/X#a')]);
  const s = { url: 'https://www.legifrance.gouv.fr/jorf/id/X/', kind: 'law', title: 't', publisher: 'p', lang: 'fr', published_on: '2019-12-28' };
  assert.deepEqual(suggestionProblems(s, seen), []);
  assert.match(suggestionProblems({ ...s, url: 'https://www.legifrance.gouv.fr/guessed' }, seen).join(), /not among the search results/);
  assert.match(suggestionProblems({ ...s, kind: 'statement' }, seen).join(), /not an evidence kind/);
  assert.match(suggestionProblems({ ...s, url: 'file:///etc/passwd' }, seen).join(), /http/);
  assert.match(suggestionProblems({ ...s, lang: 'FR', published_on: '2019-13-01' }, seen).join(), /two-letter.*date/);
});

test('searchEvidence: asks with web search and checks each suggestion against the results', async () => {
  const base = createFakeAdapter([JSON.stringify({
    evidence: [
      { url: 'https://www.legifrance.gouv.fr/a', kind: 'law', title: 'Loi', publisher: 'République française', published_on: null, lang: 'fr', why: 'w' },
      { url: 'https://made.up/b', kind: 'official', title: 'B', publisher: 'P', published_on: null, lang: 'fr', why: 'w' },
    ],
    leads: [], gaps: null,
  })]);
  const adapter = {
    ...base, webSearch: true,
    async call(req) {
      const r = await base.call(req);
      return { ...r, webSearch: { requests: 3, results: [{ url: 'https://www.legifrance.gouv.fr/a', title: 'Loi' }], errors: 0 } };
    },
  };
  const r = await searchEvidence(CLAIM, { provider: 'fake', model: 'claude-sonnet-5-5', today: '2026-11-22', askOptions: { adapters: { fake: adapter } } });
  assert.deepEqual(base.calls[0].webSearch, { maxUses: 8 });
  assert.match(base.calls[0].promptVersion, /^evidence-/);
  assert.match(base.calls[0].system, /^# KANVERIFY principles/);
  assert.deepEqual(r.evidence[0].problems, []);
  assert.match(r.evidence[1].problems.join(), /not among the search results/);
  assert.equal(r.call.web_searches, 3);
  assert.equal(r.call.cost_usd_estimate, 0.03);
});

test('archiveEvidence: usable suggestions are archived, failures recorded, problem suggestions skipped', async () => {
  const db = freshDb();
  const run = { claims: [{ search: { evidence: [
    { url: 'https://ok.example/a', kind: 'law', title: 't', publisher: 'p', lang: 'fr', problems: [] },
    { url: 'https://fail.example/b', kind: 'law', title: 't', publisher: 'p', lang: 'fr', problems: [] },
    { url: 'https://made.up/c', kind: 'law', title: 't', publisher: 'p', lang: 'fr', problems: ['url was not among the search results'] },
    { url: 'https://failed.before/d', kind: 'law', title: 't', publisher: 'p', lang: 'fr', problems: [], archive_error: 'HTTP 403' },
  ] } }] };
  const seen = [];
  const archiveImpl = async (d, s) => {
    seen.push(s.url);
    if (s.url.includes('fail')) throw new Error('Download failed: HTTP 403 for https://fail.example/b');
    return { id: addSource(d, s.kind, { url: s.url, media_type: 'text/html' }), url: s.url, redirects: [s.url], sha256: 'a'.repeat(64) };
  };
  await archiveEvidence(db, run, { archiveImpl });
  const [a, b, c] = run.claims[0].search.evidence;
  assert.deepEqual(seen, ['https://ok.example/a', 'https://fail.example/b']);
  assert.equal(a.archived.media_type, 'text/html');
  assert.match(b.archive_error, /403/);
  assert.equal(c.archived, undefined);
  db.close();
});

test('judgeRun: PDFs attached as documents, pages as §N text; votes checked; nothing written to claims, verdicts or votes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kv-jury-'));
  try {
    const html = Buffer.from('<html><body><p>Article 16. La taxe d’habitation sur les résidences principales est supprimée.</p></body></html>');
    const pdf = Buffer.from('%PDF-1.5\n1 0 obj << /Type /Pages /Count 3 >> endobj', 'latin1');
    const sha = (b) => createHash('sha256').update(b).digest('hex');
    writeFileSync(join(dir, sha(html)), html);
    writeFileSync(join(dir, sha(pdf)), pdf);
    const db = freshDb();
    const h = addSource(db, 'law', { sha256: sha(html), media_type: 'text/html' });
    const p = addSource(db, 'statistic', { sha256: sha(pdf), media_type: 'application/pdf' });
    const vote = (pdfExcerpt) => JSON.stringify({
      verdict: 'came_true', rules_applied: ['OC-1', 'EV-1'], reasoning: 'r', summary_fr: 'f', summary_en: 'e', open_question_fr: null, open_question_en: null,
      evidence: [
        { source_id: h, excerpt: "La taxe d'habitation sur les résidences principales est supprimée", locator: '§1', pdf_page: null },
        { source_id: p, excerpt: pdfExcerpt, locator: 'p. 2', pdf_page: 2 },
      ],
    });
    const fake = createFakeAdapter([
      vote('Tableau 1 : 0 foyer'),
      vote('Tableau 1 : 99 foyers'),
      JSON.stringify({ pages: [{ page: 1, text: 'Titre' }, { page: 2, text: 'Tableau 1 : 0 foyer' }, { page: 3, text: 'Fin' }] }),
    ]);
    const run = { claims: [{ ...CLAIM, search: { evidence: [{ archived: { source_id: h } }, { archived: { source_id: p } }] } }] };
    await judgeRun(db, run, {
      jury: [{ provider: 'fake', model: 'claude-opus-5-5' }, { provider: 'fake', model: 'claude-sonnet-5-5' }],
      today: '2026-11-22', transcribeProvider: 'fake', transcribeModel: 'claude-haiku-5-5', evidenceDir: dir, askOptions: { adapters: { fake } },
    });
    // Two judge calls, then one transcription of the cited PDF page ±1 for the excerpt check.
    assert.equal(fake.calls.length, 3);
    assert.match(fake.calls[2].prompt, /pages 1, 2, 3/);
    const [first, second] = fake.calls;
    assert.equal(first.documents.length, 1);
    assert.ok(Buffer.from(first.documents[0].data).equals(pdf));
    assert.match(first.prompt, /§1 Article 16\./);
    assert.match(first.promptVersion, /^judge-/);
    assert.equal(first.prompt, second.prompt, 'both members get the same input and nothing about each other');
    const c = run.claims[0];
    assert.equal(c.votes[0].valid, true);
    assert.equal(c.votes[1].valid, false);
    assert.match(c.votes[1].problems.join(), new RegExp(`not found verbatim in source ${p}`));
    assert.equal(c.agreement, 'incomplete');
    for (const t of ['claims', 'verdicts', 'jury_votes', 'publications']) {
      assert.equal(db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n, 0, t);
    }
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('loadEvidenceDoc: overlong or script-only documents are excluded with a reason, not cut', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kv-jury-'));
  try {
    const put = (b) => { const s = createHash('sha256').update(b).digest('hex'); writeFileSync(join(dir, s), b); return s; };
    const big = put(Buffer.from('%PDF-1.5 << /Type /Pages /Count 101 >>', 'latin1'));
    const empty = put(Buffer.from('<html><body><script>render()</script></body></html>'));
    const src = (sha256, media_type) => ({ id: 1, kind: 'law', title: 't', publisher: 'p', sha256, media_type });
    assert.match(loadEvidenceDoc(src(big, 'application/pdf'), { evidenceDir: dir }).excluded, /101 pages/);
    assert.match(loadEvidenceDoc(src(empty, 'text/html'), { evidenceDir: dir }).excluded, /no visible text/);
    assert.match(loadEvidenceDoc(src(empty, 'image/png'), { evidenceDir: dir }).excluded, /not handled/);
    const long = put(Buffer.from(`${'x'.repeat(150_000)}\n\n${'y'.repeat(60_000)}`));
    assert.match(loadEvidenceDoc(src(long, 'text/plain'), { evidenceDir: dir }).excluded, /210000 characters/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('renderReview: per claim the quote, evidence, each vote and a blank line for the founder', async () => {
  const { renderReview } = await import('../src/jury.js');
  const md = renderReview({ claims: [{
    ...CLAIM, spec: '1:100', origin: { title: 'Avec vous', locator: 'p. 12' }, quote_en: 'the 20%… will pay nothing in 2023',
    search: { evidence: [
      { title: 'Loi', publisher: 'JO', kind: 'law', archived: { source_id: 7, url: 'https://x/loi', media_type: 'text/html', sha256: 'b'.repeat(64) } },
      { title: 'Stat', publisher: 'INSEE', kind: 'statistic', url: 'https://y', archive_error: 'Download failed: HTTP 403', problems: [] },
    ] },
    documents: [{ source_id: 7, excluded: null }],
    votes: [
      { model: 'claude-opus-5-5', verdict: 'came_true', valid: true, evidence: [{ source_id: 7, excerpt: 'Article 16', locator: '§1', verbatim: true }], reasoning: 'r', summary_fr: 'f', summary_en: 'e' },
      { model: 'claude-sonnet-5-5', error: 'anthropic: HTTP 529' },
    ],
    agreement: 'incomplete',
  }] });
  assert.match(md, /> les 20% de Français/);
  assert.match(md, /source 7：Loi（JO，法律文本）/);
  assert.match(md, /存证失败.*\n.*\n  原因：Download failed: HTTP 403/);
  assert.match(md, /\*\*claude-opus-5-5\*\*：成真（`came_true`）/);
  assert.match(md, /逐字核对通过/);
  assert.match(md, /claude-sonnet-5-5：调用失败/);
  assert.match(md, /创始人确认：/);
});

test('archiveEvidence warns when the download ends on another host; triedDocuments lists what cannot be used', async () => {
  const { triedDocuments } = await import('../src/jury.js');
  const db = freshDb();
  const claim = { key: 'C1', search: { evidence: [
    { url: 'https://www.federalregister.gov/documents/x', kind: 'gazette', title: 't', publisher: 'p', lang: 'en', problems: [] },
    { url: 'https://www.legifrance.gouv.fr/y', kind: 'law', title: 't', publisher: 'p', lang: 'fr', problems: [] },
    { url: 'https://guess.example/z', kind: 'law', title: 't', publisher: 'p', lang: 'fr', problems: ['url was not among the search results'] },
  ] } };
  const archiveImpl = async (d, s) => {
    if (s.url.includes('legifrance')) throw new Error('Download failed: HTTP 403');
    const final = 'https://unblock.federalregister.gov/';
    return { id: addSource(d, s.kind, { url: final }), url: final, redirects: [s.url, final], sha256: 'a'.repeat(64) };
  };
  await archiveEvidence(db, { claims: [claim] }, { archiveImpl });
  assert.match(claim.search.evidence[0].archived.warning, /www\.federalregister\.gov to unblock\.federalregister\.gov/);
  claim.documents = [{ source_id: claim.search.evidence[0].archived.source_id, excluded: 'the PDF has 331 pages, over the 100-page limit' }];
  assert.deepEqual(triedDocuments(claim).map((t) => t.reason), [
    'the PDF has 331 pages, over the 100-page limit', 'Download failed: HTTP 403', 'url was not among the search results',
  ]);
  db.close();
});

test('review 7 re-check: a vote citing a source of any kind dated after today is refused', () => {
  const texts = new Map([[1, UNITS], [2, UNITS], [3, UNITS]]);
  const LAW = { source_id: 1, excerpt: "La taxe d'habitation sur les résidences principales est supprimée", locator: '§1' };
  const after = { ...CLAIM, deadline: '2020-01-01' };
  assert.deepEqual(voteProblems(okVote({ evidence: [LAW] }), after, [doc(1, 'law', 'Pub', { published_on: '2026-11-22' })], texts, '2026-11-22'), []);
  assert.match(voteProblems(okVote({ evidence: [LAW] }), after, [doc(1, 'law', 'Pub', { published_on: '2030-01-01' })], texts, '2026-11-22').join(),
    /the law document \(source 1\) is dated 2030-01-01, after 2026-11-22; it cannot be cited before it is published/);
  const two = [doc(2, 'media', 'A', { published_on: '2026-12-01' }), doc(3, 'media', 'B', { published_on: '2026-01-01' })];
  const media = [{ source_id: 2, excerpt: "La taxe d'habitation", locator: '§1' }, { source_id: 3, excerpt: "La taxe d'habitation", locator: '§1' }];
  assert.match(voteProblems(okVote({ evidence: media }), after, two, texts, '2026-11-22').join(), /the media document \(source 2\) is dated 2026-12-01/);
});

// ---- SK-1 (decision 0030): a promise to keep a state is broken by one lapse, before the deadline too ----
test('SK-1: before the deadline, not_came_true on a promise to keep a state needs SK-1 and a cited official document', () => {
  const docs = [doc(1, 'law'), doc(2, 'media', 'A'), doc(4, 'media', 'B')];
  const texts = new Map([[1, UNITS], [2, UNITS], [4, UNITS]]);
  const nct = (evidence, rules_applied) => okVote({ verdict: 'not_came_true', evidence, rules_applied });
  // (a) SK-1 named, an enacted law cited: accepted before the deadline.
  assert.deepEqual(voteProblems(nct([LAW_E], ['SK-1', 'EV-1']), RN_CLAIM, docs, texts, TODAY), []);
  // (b) Without SK-1, DL-3 still refuses it.
  assert.match(voteProblems(nct([LAW_E], ['EV-3', 'EV-1']), RN_CLAIM, docs, texts, TODAY).join(), /not over .*but verdict is not_came_true \(DL-3\)/);
  // (c) SK-1 with no evidence, or with media only (no official document), is refused by DL-3.
  assert.match(voteProblems(nct([], ['SK-1']), RN_CLAIM, docs, texts, TODAY).join(), /not over .*\(DL-3\)/);
  const media = [2, 4].map((id) => ({ source_id: id, excerpt: 'Article 16', locator: '§1' }));
  assert.match(voteProblems(nct(media, ['SK-1', 'EV-1']), RN_CLAIM, docs, texts, TODAY).join(), /not over .*\(DL-3\).*SK-1/);
  // A promise to keep a state cannot come true before its deadline: the period is not over.
  assert.match(voteProblems(okVote({ evidence: [LAW_E], rules_applied: ['SK-1', 'EV-1'] }), RN_CLAIM, docs, texts, TODAY).join(), /cannot come true before its deadline \(SK-1\)/);
  // After the deadline SK-1 changes nothing in the deadline check.
  assert.deepEqual(voteProblems(okVote({ evidence: [LAW_E], rules_applied: ['SK-1', 'OC-1', 'EV-1'] }), CLAIM, docs, texts, TODAY), []);
});

test('SK-1 after review: promises only; partly_came_true and to_evaluate still wait; the deadline day is still before it', () => {
  const docs = [doc(1, 'law')];
  const texts = new Map([[1, UNITS]]);
  // A prediction is not a promise to keep a state: SK-1 does not end the wait (S1).
  const pred = { ...RN_CLAIM, type: 'prediction', deadline_basis: 'stated' };
  assert.match(voteProblems(okVote({ verdict: 'not_came_true', evidence: [LAW_E], rules_applied: ['SK-1', 'EV-1'] }), pred, docs, texts, TODAY).join(), /not over .*\(DL-3\).*SK-1 applies to promises only/);
  // Under SK-1 only not_came_true ends the wait: partly_came_true and to_evaluate are refused before the deadline.
  assert.match(voteProblems(okVote({ verdict: 'partly_came_true', evidence: [LAW_E], rules_applied: ['SK-1', 'EV-1'] }), RN_CLAIM, docs, texts, TODAY).join(), /not over .*but verdict is partly_came_true \(DL-3\)/);
  const te = { verdict: 'to_evaluate', rules_applied: ['SK-1'], reasoning: 'r', summary_fr: 'f', summary_en: 'e', evidence: [LAW_E], ...Q };
  assert.match(voteProblems(te, RN_CLAIM, docs, texts, TODAY).join(), /not over .*but verdict is to_evaluate \(DL-3\)/);
  // DL-1: on the deadline day the period is not over, so came_true under SK-1 is still refused.
  assert.match(voteProblems(okVote({ evidence: [LAW_E], rules_applied: ['SK-1', 'EV-1'] }), RN_CLAIM, docs, texts, RN_CLAIM.deadline).join(), /cannot come true before its deadline \(SK-1\)/);
});
