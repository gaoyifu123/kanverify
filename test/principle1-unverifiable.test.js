// Principle 1 for "unverifiable" (record format 15; Codex review of PR 1, P0): the verdict says in its open question
// why the claim cannot be checked (VG-1) or which condition did not arise (VG-2). Saved with at least one language,
// published only with both, like "to_evaluate".

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirm, publicationBlockers } from '../src/ledger.js';
import { voteProblems } from '../src/pack.js';
import { addClaim, addSource, freshDb, RULES_VERSION } from './helpers.js';

const TODAY = '2026-11-23';
const SAYS_WHY = /an "unverifiable" verdict says why it cannot be checked/;

function vagueClaim(db) {
  const origin = addSource(db, 'platform');
  return addClaim(db, origin, { verifiability: 'vague', criteria_fr: null, criteria_en: null, deadline: null, deadline_basis: null });
}
const insert = (db, claimId, { fr = null, en = null, verdict = 'unverifiable' } = {}) => db.prepare(
  `INSERT INTO verdicts (claim_id, verdict, summary_fr, summary_en, open_question_fr, open_question_en, decided_by, rules_version, rules_applied)
   VALUES (?, ?, 'Trop vague.', 'Too vague.', ?, ?, 'human', ?, '["VG-1"]')`,
).run(claimId, verdict, fr, en, RULES_VERSION);

test('format 15: an "unverifiable" verdict without its open question cannot be saved, by insert or by update', () => {
  const db = freshDb();
  const claim = vagueClaim(db);
  assert.throws(() => insert(db, claim), SAYS_WHY);
  // Blank-looking text counts as missing (the schema's list of spaces).
  assert.throws(() => insert(db, claim, { fr: '​ ', en: '　' }), SAYS_WHY);
  // A verdict of another kind turned into "unverifiable" later is held to the same rule.
  insert(db, claim, { verdict: 'pending' });
  assert.throws(() => db.prepare("UPDATE verdicts SET verdict = 'unverifiable' WHERE claim_id = ?").run(claim), SAYS_WHY);
  db.close();
});

test('format 15: with the open question in one language it is saved but not published; with both it is', () => {
  const db = freshDb();
  const claim = vagueClaim(db);
  insert(db, claim, { fr: 'Aucun seuil ni date : rien à mesurer.' });
  assert.throws(() => confirm(db, claim, 'founder', { today: TODAY }), /missing its French or English version/);
  db.prepare("UPDATE verdicts SET open_question_en = 'No threshold and no date: nothing to measure.' WHERE claim_id = ?").run(claim);
  confirm(db, claim, 'founder', { today: TODAY });
  const snap = JSON.parse(db.prepare('SELECT snapshot FROM publications').get().snapshot);
  assert.equal(snap.verdict.open_question_en, 'No threshold and no date: nothing to measure.');
  db.close();
});

test('format 15: the publication check holds even if the row guards were removed', () => {
  const db = freshDb();
  const claim = vagueClaim(db);
  db.exec('DROP TRIGGER IF EXISTS verdicts_unverifiable_says_why_insert');
  insert(db, claim);
  assert.ok(publicationBlockers(db, claim, { today: TODAY }).some((b) => /"unverifiable" why it cannot be checked/.test(b)));
  assert.throws(() => confirm(db, claim, 'founder', { today: TODAY }), /"unverifiable" why it cannot be checked/);
  assert.equal(db.prepare('SELECT count(*) AS n FROM publications').get().n, 0);
  db.close();
});

test('format 15: a judge\'s "unverifiable" vote without an open question is still a valid vote (Fable P1-2: the judge prompt is unchanged)', () => {
  const claim = { type: 'promise', verifiability: 'vague', deadline: null, said_on: '2022-03-17' };
  const vote = { verdict: 'unverifiable', reasoning: 'r', summary_fr: 'Trop vague.', summary_en: 'Too vague.', rules_applied: ['VG-1'], evidence: [], open_question_fr: null, open_question_en: null };
  assert.deepEqual(voteProblems(vote, claim, [], new Map(), TODAY), []);
});

test('format 15: the site lists carry the open question of "unverifiable" too, in both languages (Fable P2-5)', async (t) => {
  const { mkdtempSync, readFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { buildSite } = await import('../src/site.js');
  const db = freshDb();
  const claim = vagueClaim(db);
  insert(db, claim, { fr: 'Aucun seuil ni date : rien à mesurer.', en: 'No threshold and no date: nothing to measure.' });
  confirm(db, claim, 'founder', { today: TODAY });
  const dir = mkdtempSync(join(tmpdir(), 'kv-oq-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  buildSite(db, join(dir, 'site'), { today: TODAY });
  const item = JSON.parse(readFileSync(join(dir, 'site', 'en', 'index.json'), 'utf8')).items.find((x) => x.id === claim);
  assert.deepEqual([item.oq_fr, item.oq_en], ['Aucun seuil ni date : rien à mesurer.', 'No threshold and no date: nothing to measure.']);
  db.close();
});

test('format 15: an open question made only of invisible marks, fillers, braille blank or a variation selector counts as blank (Fable P2-4)', () => {
  const marks = ['‎', '‏', 'ㅤ', 'ᅟ', 'ᅠ', 'ﾠ', '⠀', '᠎', '️'];
  for (const m of marks) {
    const db = freshDb();
    const claim = vagueClaim(db);
    const code = m.codePointAt(0).toString(16);
    assert.throws(() => insert(db, claim, { fr: `${m} ${m}`, en: m }), SAYS_WHY, code);
    // With the row guards gone, publication refuses it too.
    db.exec('DROP TRIGGER verdicts_unverifiable_says_why_insert');
    insert(db, claim, { fr: `${m} ${m}`, en: m });
    assert.throws(() => confirm(db, claim, 'founder', { today: TODAY }), /"unverifiable" why it cannot be checked/, code);
    db.close();
  }
  // A real text with such a mark inside is not blank.
  const db = freshDb();
  insert(db, vagueClaim(db), { fr: '‎Rien à mesurer.', en: 'Nothing to measure.️' });
  db.close();
});
