// The acceptance fixture of design/site-v2.md §6, in a real ledger: one item per verdict except Unverifiable (zero), a
// French quote on /en/, a To be assessed item, a Pending item without summary, a withdrawn item, a corrected item,
// juries of 2 (2 : 0), 3 (2 : 1) and 4 (3 : 1) votes, and a verdict changed by a person against the jury. Two
// countries and two kinds of subject, so the home filters and the topic page have something to act on.
// Not a test file: test/site-v2.test.js uses it, and so can a preview build (node test/site-fixture.js <dir>).

import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { confirm, withdraw } from '../src/ledger.js';
import { buildSite } from '../src/site.js';
import { MAKERS } from './makers-fixture.js';
import { addClaim, addEvidence, addSource, addVerdict, addVote, freshDb } from './helpers.js';

const AFTER_DEADLINE = { today: '2027-06-01' };
const WHO = 'fixture-reviewer';

/** Votes of round 1 for a claim, and the verdict marked as resting on that round. */
function jury(db, claimId, verdictId, votes) {
  for (const [provider, verdict, model] of votes) addVote(db, claimId, model ?? `${provider}-model`, verdict, { provider, prompt_version: 'judge-0.6' });
  db.prepare('UPDATE verdicts SET based_on_round = 1 WHERE id = ?').run(verdictId);
}

function outcome(db, { subject, domain, verdict, votes, quote, said = '2022-03-17', deadline = '2026-06-30' }) {
  const platform = addSource(db, 'platform', { url: `https://example.org/p-${domain}-${verdict}`, title: 'Programme 2022' });
  const law = addSource(db, 'law', { url: `https://example.org/law-${domain}-${verdict}`, title: `Loi ${domain}`, sha256: 'b'.repeat(64) });
  const claim = addClaim(db, platform, { subject_id: subject, domain, said_on: said, deadline, ...quote });
  const v = addVerdict(db, claim, verdict);
  addEvidence(db, v, law, 'Article 1 : la mesure est en vigueur.', { excerpt_fr: null, excerpt_en: 'Article 1: the measure is in force.' });
  if (votes) jury(db, claim, v, votes);
  return { claim, verdict: v };
}

export function siteV2Fixture() {
  const db = freshDb(); // subject 1: "Test Subject", person, FR
  db.prepare("INSERT INTO subjects (kind, name, country) VALUES ('party', 'Parti Exemple', 'FR')").run(); // 2
  db.prepare("INSERT INTO subjects (kind, name, country) VALUES ('person', 'Jane Example', 'CA')").run(); // 3
  const ids = {};

  // Came true, jury of 2, 2 : 0. French quote, shown on /en/ as a translation with the original under it.
  ({ claim: ids.came2 } = outcome(db, { subject: 1, domain: 'health', verdict: 'came_true', votes: [['anthropic', 'came_true'], ['openai', 'came_true']] }));
  confirm(db, ids.came2, WHO, AFTER_DEADLINE);

  // Partly came true, jury of 3, 2 : 1 (Mistral by hand dissents, decision 0026).
  ({ claim: ids.partly3 } = outcome(db, { subject: 2, domain: 'health', verdict: 'partly_came_true',
    votes: [['anthropic', 'partly_came_true'], ['openai', 'partly_came_true'], ['mistral', 'not_came_true', 'le-chat']] }));
  confirm(db, ids.partly3, WHO, AFTER_DEADLINE);

  // Came true, jury of 4, 3 : 1.
  ({ claim: ids.came4 } = outcome(db, { subject: 3, domain: 'energy', verdict: 'came_true',
    votes: [['anthropic', 'came_true'], ['openai', 'came_true'], ['claude', 'came_true', 'claude-sonnet-5'], ['mistral', 'pending', 'le-chat']],
    quote: { lang: 'en', quote_original: 'We will build ten wind farms.', quote_fr: 'Nous construirons dix parcs éoliens.', quote_en: null } }));
  confirm(db, ids.came4, WHO, AFTER_DEADLINE);

  // Did not come true, changed by a person against the jury (both said came true).
  ({ claim: ids.changed } = outcome(db, { subject: 1, domain: 'transport', verdict: 'not_came_true',
    votes: [['anthropic', 'came_true'], ['openai', 'came_true']] }));
  confirm(db, ids.changed, WHO, AFTER_DEADLINE);

  // To be assessed: what is missing.
  const p5 = addSource(db, 'platform', { url: 'https://example.org/p5', title: 'Programme 2022' });
  ids.toEvaluate = addClaim(db, p5, { subject_id: 2, domain: 'housing', deadline: '2026-06-30' });
  addVerdict(db, ids.toEvaluate, 'to_evaluate', {
    open_question_fr: 'Il manque le registre national des logements pour 2026.',
    open_question_en: 'The national housing register for 2026 is missing.',
  });
  confirm(db, ids.toEvaluate, WHO, AFTER_DEADLINE);

  // Pending, without a summary; the deadline is inferred (end of term).
  const p6 = addSource(db, 'statement', { url: 'https://example.org/p6', title: 'Entretien', lang: 'en' });
  ids.pending = addClaim(db, p6, { subject_id: 3, domain: 'energy', deadline: '2030-05-13', deadline_basis: 'inferred', lang: 'en',
    quote_original: 'We will halve energy bills.', quote_fr: 'Nous diviserons les factures d’énergie par deux.', quote_en: null });
  addVerdict(db, ids.pending, 'pending');
  confirm(db, ids.pending, WHO);

  // Corrected: published as came true, then confirmed again as did not come true.
  const c7 = outcome(db, { subject: 2, domain: 'tax', verdict: 'came_true' });
  ids.corrected = c7.claim;
  confirm(db, ids.corrected, WHO, AFTER_DEADLINE);
  db.prepare("UPDATE verdicts SET verdict = 'not_came_true', rules_applied = '[\"EV-3\",\"RN-1\"]' WHERE id = ?").run(c7.verdict);
  confirm(db, ids.corrected, WHO, AFTER_DEADLINE);

  // Withdrawn after publication.
  const c8 = outcome(db, { subject: 1, domain: 'tax', verdict: 'came_true' });
  ids.withdrawn = c8.claim;
  confirm(db, ids.withdrawn, WHO, AFTER_DEADLINE);
  withdraw(db, ids.withdrawn, WHO, { noteFr: 'Cité d’un brouillon jamais publié.', noteEn: 'Quoted from a draft that was never published.' });

  return { db, ids };
}

// node test/site-fixture.js <dir>: builds the fixture site into <dir> for a look in a browser.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] || 'site-preview');
  const { db } = siteV2Fixture();
  const r = buildSite(db, out, { makersDir: MAKERS });
  db.close();
  console.log(`Built ${r.files.length} files into ${out}: ${r.items} published items, ${r.claims} item pages, ${r.subjects} subjects.`);
}
