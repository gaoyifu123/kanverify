import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix, relative, sep } from 'node:path';
import { buildSite } from '../src/site.js';
import { confirm, withdraw } from '../src/ledger.js';
import { addClaim, addEvidence, addSource, addVerdict, addVote, freshDb, readyClaim } from './helpers.js';

// Unique strings that must never reach any output file.
const WITHDRAWN = 'Wdmarkqz7';
const UNCONFIRMED = 'Uncnfmarkq8';
const NEVER = 'Nevermarkq9';
const REVIEWER = 'reviewer-zq5'; // publications.confirmed_by is internal
const TODAY = '2026-11-22';
// The deadline rule in confirm() (record format 10): verdicts that wait for the deadline
// (to_evaluate, not_came_true, ...) are confirmed in this fixture as if after it.
const AFTER_DEADLINE = { today: '2027-06-01' };
// A confirmation date is publications.confirmed_at, which the schema pins to the real clock
// (trigger ledger_now), so the tests read it back instead of assuming the day they were written.
const confirmedOn = (claimId) => db.prepare('SELECT substr(confirmed_at, 1, 10) AS d FROM publications WHERE claim_id = ? ORDER BY id DESC LIMIT 1').get(claimId).d;
const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
};
const longDate = (iso, lang) => `${lang === 'fr' && Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))}${String.fromCharCode(160)}${MONTHS[lang][Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

let db;
let out;
let ids;
const files = new Map(); // relative path with "/" → content

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.set(relative(out, full).split(sep).join('/'), readFileSync(full, 'utf8'));
  }
}

const page = (path) => {
  assert.ok(files.has(path), `missing ${path}`);
  return files.get(path);
};

/** A promise resting on one law, verdict "came_true". */
function outcomeClaim(d, subjectId) {
  const platform = addSource(d, 'platform');
  const law = addSource(d, 'law', { sha256: 'd'.repeat(64) });
  const claim = addClaim(d, platform, { subject_id: subjectId, domain: 'justice' });
  const v = addVerdict(d, claim, 'came_true');
  addEvidence(d, v, law);
  return { claim, v };
}

function fixture() {
  const d = freshDb(); // subject 1: "Test Subject", FR
  const c = {};

  // 1. Came true, two jury votes. Then edited in the workspace without a new confirmation.
  c.cameTrue = readyClaim(d).claim;
  addVote(d, c.cameTrue, 'model-a', 'came_true');
  addVote(d, c.cameTrue, 'model-b', 'to_evaluate', { provider: 'provider-b', open_question: 'Which decree?' });
  confirm(d, c.cameTrue, REVIEWER);
  d.prepare('UPDATE claims SET quote_en = ? WHERE id = ?').run(`We will do X. ${UNCONFIRMED}`, c.cameTrue);

  // 2. Pending prediction, due this year.
  // Its origin address is recorded in a non-normal form (upper case, a space).
  const p2 = addSource(d, 'platform', { url: 'HTTPS://Example.ORG/p2 path' });
  c.pending = addClaim(d, p2, { type: 'prediction', domain: 'health', deadline: '2026-12-31' });
  addVerdict(d, c.pending, 'pending');
  confirm(d, c.pending, REVIEWER);

  // 3. Vague claim whose quote tries to inject markup; its origin address is not http(s).
  const p3 = addSource(d, 'platform', { url: 'javascript:alert(1)' });
  c.vague = addClaim(d, p3, {
    domain: 'environment',
    quote_original: 'Nous ferons <script>alert("x")</script> & mieux.',
    quote_en: 'We will do <script>alert(2)</script> better.',
    verifiability: 'vague',
    deadline: null,
    deadline_basis: null,
    criteria_fr: null,
    criteria_en: null,
  });
  addVerdict(d, c.vague, 'unverifiable');
  confirm(d, c.vague, REVIEWER);

  // 4. To be assessed, confirmed twice (a correction).
  const p4 = addSource(d, 'platform', { url: 'https://example.org/p4' });
  c.toEvaluate = addClaim(d, p4, { domain: 'housing' });
  addVerdict(d, c.toEvaluate, 'to_evaluate', {
    open_question_fr: 'Il manque le registre des logements.',
    open_question_en: 'The housing register is missing.',
  });
  confirm(d, c.toEvaluate, REVIEWER, AFTER_DEADLINE);
  d.prepare("UPDATE verdicts SET summary_en = 'Updated summary.', summary_fr = 'Résumé mis à jour.' WHERE claim_id = ?").run(c.toEvaluate);
  confirm(d, c.toEvaluate, REVIEWER, AFTER_DEADLINE);

  // 5. Published twice, then withdrawn. Its subject has nothing else published.
  d.prepare("INSERT INTO subjects (kind, name, country) VALUES ('person', ?, 'CA')").run(`Withdrawn Person ${WITHDRAWN}`);
  const p5 = addSource(d, 'platform', { url: `https://example.org/${WITHDRAWN}`, title: `Platform ${WITHDRAWN}` });
  const law5 = addSource(d, 'law', { url: `https://example.org/law-${WITHDRAWN}`, sha256: 'c'.repeat(64) });
  c.withdrawn = addClaim(d, p5, {
    subject_id: 2,
    domain: 'transport',
    quote_original: `Nous ferons ${WITHDRAWN}.`,
    quote_en: `We will do ${WITHDRAWN}.`,
    criteria_fr: `Critère ${WITHDRAWN}.`,
    criteria_en: `Criterion ${WITHDRAWN}.`,
  });
  const v5 = addVerdict(d, c.withdrawn, 'came_true', { summary_fr: `Résumé ${WITHDRAWN}.`, summary_en: `Summary ${WITHDRAWN}.` });
  addEvidence(d, v5, law5, `Article ${WITHDRAWN}.`, { excerpt_fr: null, excerpt_en: `Article ${WITHDRAWN} (en).` });
  confirm(d, c.withdrawn, REVIEWER);
  d.prepare('UPDATE verdicts SET summary_en = ? WHERE id = ?').run(`Second summary ${WITHDRAWN}.`, v5);
  confirm(d, c.withdrawn, REVIEWER);
  withdraw(d, c.withdrawn, REVIEWER, {
    noteFr: 'Cité d’un brouillon jamais publié.',
    noteEn: 'Quoted from a draft that was never published.',
  });

  // 6. Never confirmed.
  const p6 = addSource(d, 'platform', { url: 'https://example.org/p6' });
  c.never = addClaim(d, p6, { quote_original: `Nous ferons ${NEVER}.` });
  addVerdict(d, c.never, 'pending');

  // 7. Published (came true), withdrawn, then confirmed again as did not come true: P, W, P.
  //    The first entry is the withdrawn content; only the last one may show a verdict.
  d.prepare("INSERT INTO subjects (kind, name, country) VALUES ('person', 'Third Subject', 'FR')").run();
  let v;
  ({ claim: c.republished, v } = outcomeClaim(d, 3));
  confirm(d, c.republished, REVIEWER);
  withdraw(d, c.republished, REVIEWER, { noteFr: 'La mauvaise page était citée.', noteEn: 'The wrong page was cited.' });
  d.prepare("UPDATE verdicts SET verdict = 'not_came_true' WHERE id = ?").run(v);
  confirm(d, c.republished, REVIEWER, AFTER_DEADLINE);

  // 8. Published as came true, then as did not come true, then withdrawn: P, P, W.
  //    No verdict of this item may appear anywhere, not even the superseded one.
  ({ claim: c.changedThenWithdrawn, v } = outcomeClaim(d, 1));
  confirm(d, c.changedThenWithdrawn, REVIEWER);
  d.prepare("UPDATE verdicts SET verdict = 'not_came_true' WHERE id = ?").run(v);
  confirm(d, c.changedThenWithdrawn, REVIEWER, AFTER_DEADLINE);
  withdraw(d, c.changedThenWithdrawn, REVIEWER, { noteFr: 'La citation n’était pas de cette personne.', noteEn: 'The quote was not the speaker’s.' });

  // 9. Subject 4, for the person page grouped by where it was said (round 4).
  //    Source g1 (said 2020 and 2021, same role) → one group of two, plus one item in another
  //    role → its own group; source g2 (said 2019) → first group; source g3 → an early "came true"
  //    resting on a dated statistic and an undated Légifrance text; one withdrawn item on g1.
  d.prepare("INSERT INTO subjects (kind, name, country) VALUES ('party', 'Group Party', 'FR')").run();
  const g1 = addSource(d, 'platform', { url: 'https://example.org/g1', title: 'Programme g1', published_on: '2020-01-01' });
  const g2 = addSource(d, 'statement', { url: 'https://example.org/g2', title: 'Interview g2', published_on: null, lang: 'en' });
  const g3 = addSource(d, 'platform', { url: 'https://example.org/g3', title: 'Programme g3' });
  c.g1a = addClaim(d, g1, { subject_id: 4, domain: 'tax', said_on: '2021-03-01', deadline: '2027-01-01' });
  // An open question on a verdict other than to_evaluate: shown on the item page, never as a row's line.
  addVerdict(d, c.g1a, 'pending', { open_question_fr: 'Question ouverte g1a.', open_question_en: 'Open question g1a.' });
  confirm(d, c.g1a, REVIEWER);
  c.g1b = addClaim(d, g1, { subject_id: 4, domain: 'tax', said_on: '2020-06-01', verifiability: 'vague', deadline: null, deadline_basis: null, criteria_fr: null, criteria_en: null });
  addVerdict(d, c.g1b, 'unverifiable');
  confirm(d, c.g1b, REVIEWER);
  c.g1other = addClaim(d, g1, { subject_id: 4, domain: 'tax', said_on: '2022-01-01', speaker_role_fr: 'Maire', speaker_role_en: 'Mayor' });
  addVerdict(d, c.g1other, 'pending');
  confirm(d, c.g1other, REVIEWER);
  c.g2 = addClaim(d, g2, {
    subject_id: 4, domain: 'tax', said_on: '2019-05-01', deadline: '2026-10-01', lang: 'en',
    quote_original: 'We will cut tax Y.', quote_fr: 'Nous baisserons l’impôt Y.', quote_en: null,
  });
  addVerdict(d, c.g2, 'to_evaluate', {
    summary_fr: 'Résumé <b>gras</b> & « citation ».', summary_en: 'Summary <b>bold</b> & "quoted".',
    open_question_fr: 'Il manque <i>le décret</i>.', open_question_en: 'Missing <i>the decree</i>.',
  });
  confirm(d, c.g2, REVIEWER);
  c.g1withdrawn = addClaim(d, g1, { subject_id: 4, domain: 'tax', said_on: '2020-02-01', quote_original: `Nous ferons ${WITHDRAWN} encore.` });
  addVerdict(d, c.g1withdrawn, 'pending');
  confirm(d, c.g1withdrawn, REVIEWER);
  withdraw(d, c.g1withdrawn, REVIEWER, { noteFr: 'Doublon.', noteEn: 'Duplicate.' });
  const stat = addSource(d, 'statistic', { url: 'https://example.org/stat', title: 'Statistique 2025', published_on: '2025-01-01', sha256: 'e'.repeat(64) });
  const lf = addSource(d, 'law', {
    url: 'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000000000001', title: 'Loi n° 1', publisher: 'Légifrance (DILA)',
    published_on: null, media_type: 'application/json', sha256: 'f'.repeat(64),
  });
  c.early = addClaim(d, g3, { subject_id: 4, domain: 'tax', said_on: '2023-01-01', deadline: '2027-12-31' });
  const vEarly = addVerdict(d, c.early, 'came_true');
  addEvidence(d, vEarly, lf, 'Article 1er.', { excerpt_fr: null, excerpt_en: 'Article 1.' });
  addEvidence(d, vEarly, stat, 'Chiffre : 100.', { excerpt_fr: null, excerpt_en: 'Figure: 100.' });
  confirm(d, c.early, REVIEWER);

  return { d, c };
}

before(() => {
  ({ d: db, c: ids } = fixture());
  out = mkdtempSync(join(tmpdir(), 'kv-site-'));
  rmSync(out, { recursive: true });
  buildSite(db, out, { today: TODAY });
  walk(out);
});

after(() => {
  rmSync(out, { recursive: true, force: true });
  db.close();
});

test('the fixture really holds the withdrawn content in the ledger', () => {
  const { n } = db.prepare('SELECT count(*) AS n FROM publications WHERE snapshot LIKE ?').get(`%${WITHDRAWN}%`);
  assert.equal(n, 5); // item 5: two confirmations and the withdrawal; item g1withdrawn: one of each
});

test('writes exactly the files listed in ia.md, for both languages', () => {
  const expected = new Set(['.kanverify-site', 'index.html', 'assets/kanverify.css', 'assets/site.js']);
  const domains = ['economy', 'tax', 'employment', 'health', 'education', 'environment', 'energy', 'security', 'defence',
    'justice', 'immigration', 'foreign_affairs', 'institutions', 'social', 'housing', 'transport', 'agriculture',
    'digital', 'culture', 'other'];
  for (const lang of ['fr', 'en']) {
    for (const p of ['index.html', 'index.json', 'method/index.html', 'method/rules-0.10/index.html', 'corrections/index.html']) expected.add(`${lang}/${p}`);
    for (const d of domains) expected.add(`${lang}/topic/${d}/index.html`);
    expected.add(`${lang}/subject/1-test-subject/index.html`);
    expected.add(`${lang}/subject/1/index.html`);
    expected.add(`${lang}/subject/3-third-subject/index.html`);
    expected.add(`${lang}/subject/3/index.html`);
    expected.add(`${lang}/subject/4-group-party/index.html`);
    expected.add(`${lang}/subject/4/index.html`);
    for (const id of [ids.cameTrue, ids.pending, ids.vague, ids.toEvaluate, ids.withdrawn, ids.republished, ids.changedThenWithdrawn, ids.g1a, ids.g1b, ids.g1other, ids.g2, ids.g1withdrawn, ids.early]) expected.add(`${lang}/claim/${id}/index.html`);
  }
  assert.deepEqual([...files.keys()].sort(), [...expected].sort());
});

test('both sites are built in their own language', () => {
  const en = page(`en/claim/${ids.cameTrue}/index.html`);
  const fr = page(`fr/claim/${ids.cameTrue}/index.html`);
  assert.match(en, /<html lang="en">/);
  assert.match(fr, /<html lang="fr">/);
  // site-v3 G11, G13: the chip holds Stitch's SVG square, then its label.
  assert.match(en, /<span class="verdict" data-v="came_true"><svg[^>]*>[\s\S]*?<\/svg><span>Came true<\/span><\/span>/);
  assert.match(fr, /<span class="verdict" data-v="came_true"><svg[^>]*>[\s\S]*?<\/svg><span>Réalisée<\/span><\/span>/);
  assert.match(en, /Summary of the outcome\./);
  assert.match(fr, /Résumé du résultat\./);
});

test('the page is in its own language: translation first, the original under it, labelled (decision 0007 addendum)', () => {
  const en = page(`en/claim/${ids.cameTrue}/index.html`);
  const fr = page(`fr/claim/${ids.cameTrue}/index.html`);
  // Item page, English: the translation is the main text, the French original follows, labelled and with its lang.
  // Typography (components.md "Translated quote"): .translated = our translation (sans, labelled),
  // .original = their words (serif, full ink, labelled), and only their own words use the serif .quote.
  // site-v3 I3: two groups under one rule, the original in serif as a blockquote.
  assert.ok(en.includes('<div class="q-group translated" lang="en"><span class="label">Translation</span><p>We will do X before 2027.</p></div>' +
    '<div class="q-group"><span class="label">Original (French)</span><blockquote class="quote" lang="fr"><p>Nous ferons X avant 2027.</p></blockquote></div>'));
  assert.doesNotMatch(en, /<blockquote class="quote" lang="en">/);
  // The evidence excerpt follows the same rule.
  // site-v3 I12: the excerpt as muted lines, Translation then the labelled original (0007).
  assert.ok(en.includes('<p class="muted"><span class="label-inline">Translation: </span><span lang="en">Article 1: X enters into force on 1 January 2025.</span></p>' +
    '<p class="muted"><span class="label-inline">Original (French): </span><span lang="fr">Article 1 : X entre en vigueur le 1er janvier 2025.</span></p>'));
  // Already in the page language: shown as before (serif quote), no translation block.
  assert.ok(fr.includes('<blockquote class="quote" lang="fr"><p>Nous ferons X avant 2027.</p></blockquote>'));
  assert.doesNotMatch(fr, /class="q-group translated"/);
  // An English original on the French site.
  const frG2 = page(`fr/claim/${ids.g2}/index.html`);
  assert.ok(frG2.includes('<div class="q-group translated" lang="fr"><span class="label">Traduction</span><p>Nous baisserons l’impôt Y.</p></div>' +
    '<div class="q-group"><span class="label">Original (anglais)</span><blockquote class="quote" lang="en"><p>We will cut tax Y.</p></blockquote></div>'));
  // Rows and cards: translation (sans) then the original (serif) with an inline label.
  assert.ok(page('en/topic/economy/index.html').includes(
    '<span class="row-translated" lang="en"><span class="visually-hidden">Translation: </span>We will do X before 2027.</span>' +
    '<span class="row-original"><span class="label-inline">Original (French): </span><span lang="fr">Nous ferons X avant 2027.</span></span>'));
  const nb = String.fromCharCode(160);
  assert.ok(page('fr/index.html').includes(
    // site-v3 H17: one accent rule over the translation and the labelled original.
    `<span class="card-quotes"><span class="card-translated" lang="fr"><span class="visually-hidden">Traduction${nb}: </span>Nous baisserons l’impôt Y.</span>` +
    `<span class="card-original"><span class="label-inline">Original (anglais)${nb}: </span><span lang="en">We will cut tax Y.</span></span></span>`));
  // The original is never dropped: every published quote appears verbatim on both sites' item pages.
  for (const lang of ['en', 'fr']) {
    for (const item of JSON.parse(page(`${lang}/index.json`)).items) {
      assert.ok(page(`${lang}/claim/${item.id}/index.html`).includes(`lang="${item.lang}">`), `${lang} ${item.id}`);
    }
  }
});

test('counts per verdict on subject and topic pages match the current published set', () => {
  const rows = db
    .prepare("SELECT json_extract(snapshot, '$.verdict.verdict') AS v FROM current_publications WHERE status = 'published' AND json_extract(snapshot, '$.subject.id') = 1")
    .all();
  const expected = { unverifiable: 0, pending: 0, to_evaluate: 0, came_true: 0, partly_came_true: 0, not_came_true: 0 };
  for (const r of rows) expected[r.v]++;
  assert.deepEqual(expected, { unverifiable: 1, pending: 1, to_evaluate: 1, came_true: 1, partly_came_true: 0, not_came_true: 0 });
  const asOf = db.prepare("SELECT max(substr(confirmed_at, 1, 10)) AS d FROM current_publications WHERE status = 'published' AND json_extract(snapshot, '$.subject.id') = 1").get().d;

  for (const lang of ['fr', 'en']) {
    const html = page(`${lang}/subject/1-test-subject/index.html`);
    for (const [v, n] of Object.entries(expected)) {
      // site-v3 P5: the six counts are on the verdict filter buttons.
      assert.match(html, new RegExp(`data-verdict="${v}" aria-pressed="false"[^>]*>[\\s\\S]*?<span class="n">${n}</span></button>`), `${lang} ${v}`);
    }
    // site-v3 H3 (founder 2026-12-08): Logged 4 = Verified 2 (came true 1 + unverifiable 1) + To be verified 2 (pending 1 + to be assessed 1).
    assert.match(html, /data-count="logged"><span class="n">4<\/span>[\s\S]*?data-count="verified"><span class="n">2<\/span>[\s\S]*?data-count="to-verify"><span class="n">2<\/span>/);
    assert.match(html, new RegExp(`<p class="muted">[^<]+ · ${lang === 'fr' ? '4 éléments · verdicts au' : '4 items · verdicts as of'} <time datetime="${asOf}">`));
    assert.equal((html.match(/<details class="row"/g) || []).length, 4);
  }
  // site-v2 §2.4 row 6 (the table layer is cut, §1): one bar row per person, six counts as text.
  const housing = page('en/topic/housing/index.html');
  assert.ok(housing.includes('<span class="ctext"><span aria-hidden="true">0 · 0 · 1 · 0 · 0 · 0</span><span class="visually-hidden">Unverifiable 0, Pending 0, To be assessed 1, Came true 0, Partly came true 0, Did not come true 0</span></span>'));
  assert.equal((page('en/topic/transport/index.html').match(/<details class="row"/g) || []).length, 0);

  for (const lang of ['fr', 'en']) {
    const index = JSON.parse(page(`${lang}/index.json`));
    assert.deepEqual(index.items.map((i) => i.id), [ids.cameTrue, ids.pending, ids.vague, ids.toEvaluate, ids.republished, ids.g1a, ids.g1b, ids.g1other, ids.g2, ids.early]);
    assert.deepEqual(Object.keys(index.subjects), ['1', '3', '4']);
    assert.deepEqual(Object.keys(index.items[0]).sort(),
      ['basis', 'confirmed', 'deadline', 'domain', 'en', 'fr', 'id', 'lang', 'q', 'role_en', 'role_fr', 's', 'said', 'type', 'verdict', 'verif',
        'sum_fr', 'sum_en', 'oq_fr', 'oq_en', 'src', 'ev'].sort());
    assert.deepEqual(Object.keys(index).sort(), ['items', 'sources', 'subjects']);
    assert.deepEqual(Object.keys(index.items[0].ev[0]).sort(), ['k', 'l', 'p', 't']);
    assert.deepEqual(Object.keys(Object.values(index.sources)[0]).sort(), ['date', 'kind', 'lang', 'publisher', 'title']);
    assert.deepEqual(index.subjects['1'], { id: 1, name: 'Test Subject', kind: 'person', country: 'FR', slug: 'test-subject' });
  }
});

test('withdrawn content appears in no output file; the item page keeps only the notice', () => {
  for (const [path, content] of files) assert.ok(!content.includes(WITHDRAWN), `withdrawn content in ${path}`);
  const en = page(`en/claim/${ids.withdrawn}/index.html`);
  assert.match(en, /This item has been withdrawn from the archive\./); // site-v3 W2
  assert.match(en, /Quoted from a draft that was never published\./);
  assert.doesNotMatch(en, /Cité d’un brouillon/);
  assert.doesNotMatch(en, /class="verdict"/);
  const fr = page(`fr/claim/${ids.withdrawn}/index.html`);
  assert.match(fr, /Cet élément a été retiré des archives\./);
  // Each site shows the reason in its own language, and only that one.
  assert.match(fr, /Cité d’un brouillon jamais publié\./);
  assert.doesNotMatch(fr, /Quoted from a draft/);
  // No trace in lists or counts: its subject has no page and is not on the home page.
  assert.ok(![...files.keys()].some((p) => p.includes('/subject/2')));
  assert.doesNotMatch(page('en/index.html'), /Withdrawn Person/);
  // Corrections lists the withdrawal with its reason, and no verdict of the withdrawn item.
  const corr = page('en/corrections/index.html');
  // Each language's punctuation: no space before the colon in English, a no-break space in French.
  // site-v2 §2.7 and §3 "Corrections": the "Item N" link, then "Withdrawn" and the note.
  // site-v3 C3: "Item N (Withdrawn)", then the note as the entry's one sentence.
  assert.ok(corr.includes(`Item ${ids.withdrawn} (Withdrawn)</a><p>Quoted from a draft`));
  assert.ok(page('fr/corrections/index.html').includes(`Élément ${ids.withdrawn} (retiré)</a><p>Cité d’un brouillon`));
  const corrFr = page('fr/corrections/index.html');
  assert.match(corrFr, /<p>Cité d’un brouillon jamais publié\.<\/p>/);
  assert.doesNotMatch(corrFr, /Quoted from a draft/);
});

test('unconfirmed workspace changes and unconfirmed claims never appear', () => {
  for (const [path, content] of files) {
    assert.ok(!content.includes(UNCONFIRMED), `unconfirmed edit in ${path}`);
    assert.ok(!content.includes(NEVER), `unconfirmed claim in ${path}`);
    assert.ok(!content.includes(REVIEWER), `confirmed_by in ${path}`);
  }
  assert.ok(!files.has(`en/claim/${ids.never}/index.html`));
});

test('all text is escaped and only http(s) addresses become links', () => {
  for (const [path, content] of files) {
    assert.ok(!content.includes('<script>alert'), `unescaped markup in ${path}`);
    assert.ok(!/href="\s*javascript:/i.test(content), `javascript: link in ${path}`);
  }
  const fr = page(`fr/claim/${ids.vague}/index.html`);
  assert.match(fr, /Nous ferons &lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt; &amp; mieux\./);
  assert.match(fr, /: javascript:alert\(1\)<\/p>/); // site-v3 I13: the address as text, not a link
  // site-v3 S3: no chain, one text line.
  assert.ok(page(`en/claim/${ids.vague}/index.html`).includes('<p>The wording itself · Vague · No deadline stated</p>')); // v4 §2.1 dueNone (Fable P2-6)
  // The JSON index keeps the words but cannot be read as markup.
  const index = JSON.parse(page('en/index.json'));
  assert.equal(index.items.find((i) => i.id === ids.vague).q, 'Nous ferons <script>alert("x")</script> & mieux.');
});

test('to be assessed shows what is missing in the summary layer; history shows both entries', () => {
  const en = page(`en/claim/${ids.toEvaluate}/index.html`);
  // site-v3 S1: "What is missing" opens the left column; the summary follows, muted.
  assert.match(en, /<h2 class="serif-h">What is missing<\/h2><p>The housing register is missing\.<\/p><p class="muted">Updated summary\.<\/p>/);
  assert.doesNotMatch(en, /<h2 class="serif-h">Summary<\/h2>/);
  // site-v3 I18: one dated line per ledger entry.
  assert.equal((en.match(/ · Verdict [^<]*: To be assessed<\/p>/g) || []).length, 2);
  assert.match(page(`fr/claim/${ids.toEvaluate}/index.html`), /<h2 class="serif-h">Ce qui manque<\/h2>/);
});

test('home prints the recent cards and every subject without JavaScript', () => {
  const en = page('en/index.html');
  // site-v2 §2.2 "Recent" (the year timeline is cut, §1): every published item is a card, the first 6 visible.
  assert.doesNotMatch(en, /class="month"/);
  assert.match(en, new RegExp(`href="\\.\\./en/claim/${ids.pending}/"`));
  assert.equal((en.match(/<li id="c-\d+"/g) || []).length, 10);
  assert.equal((en.match(/<li id="c-\d+"[^>]* hidden>/g) || []).length, 4);
  assert.match(en, /href="\.\.\/en\/subject\/1-test-subject\/">Test Subject · Public figure · France · 4 items<\/a>/); // site-v3 H21
  assert.match(page('en/subject/1/index.html'), /url=\.\.\/1-test-subject\//);
});

test('refuses to clear a folder it did not make, and clears its own previous build', () => {
  const foreign = mkdtempSync(join(tmpdir(), 'kv-foreign-'));
  try {
    writeFileSync(join(foreign, 'keep.txt'), 'mine');
    assert.throws(() => buildSite(db, foreign, { today: TODAY }), /not empty/);
    assert.ok(existsSync(join(foreign, 'keep.txt')));
  } finally {
    rmSync(foreign, { recursive: true, force: true });
  }
  const own = mkdtempSync(join(tmpdir(), 'kv-own-'));
  try {
    buildSite(db, own, { today: TODAY });
    mkdirSync(join(own, 'en', 'subject', '9-stale'), { recursive: true });
    writeFileSync(join(own, 'en', 'subject', '9-stale', 'index.html'), 'stale');
    buildSite(db, own, { today: TODAY });
    assert.ok(!existsSync(join(own, 'en', 'subject', '9-stale')));
  } finally {
    rmSync(own, { recursive: true, force: true });
  }
});

// Each of the two blanking rules in readLedger is needed: "the next entry is a withdrawal"
// (fixture 7) and "the claim is currently withdrawn" (fixture 8).
const between = (html, start, end) => {
  const i = html.indexOf(start);
  assert.ok(i >= 0, `no ${start}`);
  return html.slice(i, html.indexOf(end, i) + end.length);
};
const historyOf = (html) => between(html, '<span class="t">Histor', '</details>'); // site-v3 I18
const correctionsOf = (html, id) =>
  html.split('<li id="entry-').slice(1).map((li) => li.slice(0, li.indexOf('</li>'))).filter((li) => li.includes(`/claim/${id}/"`));

test('a withdrawn entry shows no verdict even after the item is confirmed again (P, W, P)', () => {
  for (const [lang, came, notCame, withdrawn, published] of [
    ['en', 'Came true', 'Did not come true', 'Withdrawn', 'Published'],
    ['fr', 'Réalisée', 'Non réalisée', 'Retiré', 'Publié'],
  ]) {
    const html = page(`${lang}/claim/${ids.republished}/index.html`);
    const history = historyOf(html);
    assert.doesNotMatch(history, new RegExp(`${came}`), `${lang} history`);
    assert.equal((history.match(/<p[ >]/g) || []).length, 3);
    assert.match(history, new RegExp(`</time> · ${published}</p>`));
    assert.match(history, new RegExp(`</time> · ${withdrawn}</p>`));
    assert.match(history, new RegExp(`</time> · [^<]*: ${notCame}</p>`));
    const corr = correctionsOf(page(`${lang}/corrections/index.html`), ids.republished);
    assert.equal(corr.length, 2);
    for (const li of corr) assert.doesNotMatch(li, new RegExp(`>${came}<`), `${lang} corrections`);
  }
});

test('an item withdrawn after a change of verdict shows none of its verdicts (P, P, W)', () => {
  for (const lang of ['en', 'fr']) {
    assert.doesNotMatch(page(`${lang}/claim/${ids.changedThenWithdrawn}/index.html`), /class="verdict"/);
    const corr = correctionsOf(page(`${lang}/corrections/index.html`), ids.changedThenWithdrawn);
    assert.equal(corr.length, 2);
    for (const li of corr) assert.doesNotMatch(li, /class="verdict"/, `${lang} corrections`);
  }
});

test('an address links to its normalised form and shows the text as recorded', () => {
  assert.ok(page(`en/claim/${ids.pending}/index.html`)
    .includes('<a class="mono" href="https://example.org/p2%20path">HTTPS://Example.ORG/p2 path</a>'));
});

/** A stand-in for the database that returns one ledger row with the given snapshot. */
function fakeLedger(snapshot) {
  const row = { id: 1, claim_id: 1, status: 'published', note_fr: null, note_en: null, confirmed_at: '2026-11-22T10:00:00Z', snapshot: JSON.stringify(snapshot), is_current: 1 };
  return { prepare: () => ({ all: () => [row] }) };
}

test('"partly came true" is labelled in both languages and has its own chart pattern', () => {
  const snap = currentSnapshot(ids.cameTrue);
  snap.verdict.verdict = 'partly_came_true';
  const dir = mkdtempSync(join(tmpdir(), 'kv-partly-'));
  try {
    const site = join(dir, 'site');
    buildSite(fakeLedger(snap), site, { today: TODAY });
    const read = (p) => readFileSync(join(site, ...p.split('/')), 'utf8');
    assert.match(read(`en/claim/${snap.claim.id}/index.html`), /<span class="verdict" data-v="partly_came_true"><svg[\s\S]*?<\/svg><span>Partly came true<\/span>/);
    assert.match(read(`fr/claim/${snap.claim.id}/index.html`), /<span class="verdict" data-v="partly_came_true"><svg[\s\S]*?<\/svg><span>Partiellement réalisée<\/span>/);
    for (const lang of ['en', 'fr']) {
      // site-v3 P5: the count is on the verdict filter button.
      assert.match(read(`${lang}/subject/1-test-subject/index.html`), /data-verdict="partly_came_true" aria-pressed="false">[\s\S]*?<span class="n">1<\/span><\/button>/, lang);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // site-v3 G11, G14: the chip takes its hue from data-v; bar segments keep one CSS pattern class each, all distinct.
  const css = readFileSync(new URL('../src/site-assets/site.css', import.meta.url), 'utf8');
  const order = ['unverifiable', 'pending', 'to_evaluate', 'came_true', 'partly_came_true', 'not_came_true'];
  for (const v of order) assert.ok(css.includes(`.verdict[data-v="${v}"] { --hue: var(--v-${v}); }`), v);
  const rules = order.map((v) => (css.match(new RegExp(`\\.pat-${v} \\{([^}]*)\\}`)) || [])[1]);
  rules.forEach((r, i) => assert.ok(r && r.includes(`--hue: var(--v-${order[i]})`), order[i]));
  assert.equal(new Set(rules.map((r) => r.replace(/--hue:[^;]*;/, '').trim())).size, order.length, 'patterns are distinct');
});

test('format 11: the jury shown is the round the verdict rests on, not every round', () => {
  const snap = currentSnapshot(ids.cameTrue);
  const vote = (round, provider, verdict) => ({ round, provider, model: `m-${provider}-${round}`, prompt_version: 'judge-0.6', verdict });
  snap.jury = [vote(1, 'anthropic', 'pending'), vote(1, 'openai', 'pending'), vote(2, 'anthropic', 'came_true'), vote(2, 'openai', 'came_true')];
  const dir = mkdtempSync(join(tmpdir(), 'kv-round-'));
  try {
    const build = (based_on_round) => {
      snap.verdict.based_on_round = based_on_round;
      const site = join(dir, `site-${based_on_round}`);
      buildSite(fakeLedger(snap), site, { today: TODAY });
      return readFileSync(join(site, 'en', 'claim', String(snap.claim.id), 'index.html'), 'utf8');
    };
    // site-v3 I5: a jury that voted as one shows "k / n {verdict}" after its members.
    const two = build(2);
    assert.match(two, /<span class="muted">2 \/ 2 Came true<\/span>/, 'a 2:0 round is two votes');
    assert.match(two, /m-anthropic-2/);
    assert.doesNotMatch(two, /m-anthropic-1/, 'earlier rounds are not counted or listed as this jury');
    const one = build(1);
    assert.match(one, /<span class="muted">2 \/ 2 Pending<\/span>/);
    assert.match(one, /m-anthropic-1/);
    assert.doesNotMatch(one, /m-anthropic-2/);
    // A verdict resting on no round shows no jury.
    assert.doesNotMatch(build(null), /jury-h|jury-tally|jury-members/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// site-v3 I5–I7 (was site-v2 §3 "Jury block"): a divided jury's tally, or "k / n {verdict}" for a jury that voted as
// one; each member A–Z, its icon drawn in its vote's pattern (data-v) and its vote written as hidden text; the person
// line; no links. Check 8 of site-v2 §6.
function juryLines(snap) {
  const dir = mkdtempSync(join(tmpdir(), 'kv-juryline-'));
  try {
    buildSite(fakeLedger(snap), join(dir, 'site'), { today: TODAY });
    const read = (lang) => readFileSync(join(dir, 'site', lang, 'claim', String(snap.claim.id), 'index.html'), 'utf8');
    const parts = (html) => {
      const m = html.match(/<div class="jury">([\s\S]*?<p class="jury-line">[^<]*<\/p>)/);
      assert.ok(m, 'the item page has a jury block');
      const b = m[1];
      const one = (re) => (b.match(re) || [])[1] ?? null;
      // components.md "Juror names and logos": maker mark(s) · name · vote pattern · the vote as hidden text.
      const members = [...b.matchAll(/<li data-v="([a-z_]+)"[^>]*>(?:<svg class="maker[^"]*"[\s\S]*?<\/svg>)+<span>(.*?)<\/span><svg class="swatch"[\s\S]*?<\/svg><span class="visually-hidden">(.*?)<\/span><\/li>/g)];
      return {
        tally: one(/<p class="jury-tally">([^<]*)<\/p>/),
        ratio: one(/<span class="jury-h">[^<]*<\/span><ul class="jury-members">[\s\S]*?<\/ul><span class="muted">([^<]*)<\/span>/),
        members: members.map((x) => x[2] + x[3]),
        swatches: members.map((x) => x[1]),
        person: one(/<p class="jury-line">([^<]*)<\/p>/),
        links: one(/<p class="jury-links">([\s\S]*?)<\/p>/),
        block: b,
      };
    };
    return { en: parts(read('en')), fr: parts(read('fr')), enPage: read('en') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function jurySnap(verdict, votes, { round = 2, decidedBy = 'human' } = {}) {
  const snap = currentSnapshot(ids.cameTrue);
  snap.verdict.verdict = verdict;
  snap.verdict.decided_by = decidedBy;
  snap.verdict.based_on_round = round;
  snap.jury = votes.map(([provider, v, model = `model-${provider}`, r = 2]) => ({ round: r, provider, model, prompt_version: 'judge-0.6', verdict: v }));
  return snap;
}

const NNB = String.fromCharCode(0x202f);
const JD = { en: longDate('2026-11-22', 'en'), fr: longDate('2026-11-22', 'fr') }; // fakeLedger's confirmed_at

test('jury block: every counted vote = the verdict → tally, confirmed; links to the layer and the method page', () => {
  const snap = jurySnap('came_true', [['openai', 'came_true'], ['anthropic', 'came_true'], ['anthropic', 'pending', 'old', 1]]);
  const { en, fr, enPage } = juryLines(snap);
  const id = snap.claim.id;
  assert.equal(en.tally, null); // site-v3 I5: one line for a jury that voted as one
  assert.equal(en.ratio, '2 / 2 Came true');
  assert.deepEqual(en.members, ['Anthropic: Came true', 'OpenAI: Came true']);
  assert.deepEqual(en.swatches, ['came_true', 'came_true']);
  assert.equal(en.person, `Published on ${JD.en}.`); // decision 0040
  assert.equal(en.links, null); // site-v3 I7: no links line
  assert.equal(fr.ratio, '2 / 2 Réalisée');
  assert.deepEqual(fr.members, [`Anthropic${NNB}: Réalisée`, `OpenAI${NNB}: Réalisée`]);
  assert.equal(fr.person, `Publié le ${JD.fr}.`);
  assert.match(enPage, new RegExp(`<details class="layer" id="decided-${id}">\\s*<summary><span class="t">How this was decided`));
  // Under the chip, before the summary.
  assert.ok(enPage.indexOf('class="verdict-line"') < enPage.indexOf('class="jury"'));
  assert.ok(enPage.indexOf('class="jury-line"') < enPage.indexOf('Summary of the outcome.'));
});

test('jury block: some votes = the verdict → the tally, the jury divided; the date line only (decision 0040)', () => {
  const { en, fr } = juryLines(jurySnap('came_true', [['openai', 'came_true'], ['anthropic', 'to_evaluate']]));
  assert.equal(en.tally, 'Model opinions: 1 of 2 say Came true');
  assert.deepEqual(en.members, ['Anthropic: To be assessed', 'OpenAI: Came true']);
  assert.equal(en.person, `Published on ${JD.en}.`);
  assert.deepEqual(fr.members, [`Anthropic${NNB}: À évaluer`, `OpenAI${NNB}: Réalisée`]);
  assert.equal(fr.person, `Publié le ${JD.fr}.`);
});

test('jury block: no vote = the verdict → no tally (k = 0); the date line only (decision 0040)', () => {
  const { en, fr } = juryLines(jurySnap('came_true', [['mistral', 'pending'], ['gemini', 'to_evaluate']]));
  assert.equal(en.tally, 'Model opinions'); // site-v3 I5, v4 §3.1: a divided jury with no vote for the verdict: the heading alone
  assert.deepEqual(en.members, ['Google: To be assessed', 'Mistral AI: Pending']);
  assert.deepEqual(en.swatches, ['to_evaluate', 'pending']);
  assert.equal(en.person, `Published on ${JD.en}.`);
  assert.deepEqual(fr.members, [`Google${NNB}: À évaluer`, `Mistral AI${NNB}: En attente`]);
  assert.equal(fr.person, `Publié le ${JD.fr}.`);
});

test('jury block: 2, 3 and 4 members render; the tally counts the votes for the verdict; a dissenting vote is muted (site-v3 I6)', () => {
  const two = juryLines(jurySnap('came_true', [['anthropic', 'came_true'], ['openai', 'came_true']])).en;
  assert.equal(two.ratio, '2 / 2 Came true');
  const three = juryLines(jurySnap('partly_came_true', [['anthropic', 'partly_came_true'], ['openai', 'partly_came_true'], ['mistral', 'not_came_true']])).en;
  assert.equal(three.tally, 'Model opinions: 2 of 3 say Partly came true');
  assert.deepEqual(three.members, ['Anthropic: Partly came true', 'Mistral AI: Did not come true', 'OpenAI: Partly came true']);
  const four = juryLines(jurySnap('came_true', [['anthropic', 'came_true'], ['openai', 'came_true'], ['gemini', 'came_true'], ['mistral', 'pending']])).en;
  assert.equal(four.tally, 'Model opinions: 3 of 4 say Came true');
  assert.equal(four.members.length, 4);
  // site-v3 I6 (founder: follow Stitch): the member that voted otherwise is muted, by one class, the same for everyone.
  assert.deepEqual([...four.block.matchAll(/<li data-v="([a-z_]+)"( class="dissent")?>/g)].map((m) => [m[1], Boolean(m[2])]),
    [['came_true', false], ['came_true', false], ['pending', true], ['came_true', false]]);
  assert.doesNotMatch(four.block, /opacity|style=/);
});

test('jury block: a Mistral vote entered by hand (decision 0026, channel "manual") renders as the company and builds', () => {
  // src/jury.js take records provider "mistral" with the model name the founder saw (src/jury-members.json: "le-chat").
  const { en, fr } = juryLines(jurySnap('came_true', [['anthropic', 'came_true'], ['openai', 'came_true'], ['mistral', 'came_true', 'le-chat']]));
  assert.equal(en.ratio, '3 / 3 Came true');
  assert.deepEqual(en.members, ['Anthropic: Came true', 'Mistral AI: Came true', 'OpenAI: Came true']);
  assert.doesNotMatch(en.block, /le-chat|manual/, 'the jury block names the company, never the model or the channel');
  assert.deepEqual(fr.members, [`Anthropic${NNB}: Réalisée`, `Mistral AI${NNB}: Réalisée`, `OpenAI${NNB}: Réalisée`]);
});

test('jury block: no counted vote → the date line only (decision 0040)', () => {
  for (const snap of [jurySnap('came_true', [['anthropic', 'came_true', 'm', 1]]), jurySnap('came_true', [['anthropic', 'came_true']], { round: null })]) {
    const { en, fr } = juryLines(snap);
    assert.equal(en.person, `Published on ${JD.en}.`);
    assert.equal(fr.person, `Publié le ${JD.fr}.`);
    assert.equal(en.tally, null);
    assert.deepEqual(en.members, []);
    assert.equal(en.links, null);
  }
  // The real ledger fixture: a verdict resting on no round.
  assert.match(page(`en/claim/${ids.pending}/index.html`), /<div class="jury"><p class="jury-line">Published on /);
});

test('jury block: companies A–Z whatever the input order or agreement; one company twice shows each model', () => {
  const { en } = juryLines(jurySnap('came_true', [
    ['openai', 'came_true'], ['mistral', 'came_true'], ['claude', 'pending', 'claude-z'], ['gemini', 'came_true'], ['anthropic', 'came_true', 'claude-a'],
  ]));
  assert.deepEqual(en.members, ['Anthropic (<span class="mono">claude-a</span>): Came true', 'Anthropic (<span class="mono">claude-z</span>): Pending',
    'Google: Came true', 'Mistral AI: Came true', 'OpenAI: Came true']);
  const { en: en2 } = juryLines(jurySnap('came_true', [['openai', 'came_true', 'gpt-y'], ['codex', 'came_true', 'gpt-x']]));
  assert.deepEqual(en2.members, ['OpenAI (<span class="mono">gpt-x</span>): Came true', 'OpenAI (<span class="mono">gpt-y</span>): Came true']);
});

test('jury block: nothing on rows, cards, other pages or index.json', () => {
  for (const [path, content] of files) {
    if (!/\/claim\/\d+\/index\.html$/.test(path) && path.endsWith('.html')) assert.doesNotMatch(content, /jury-line|decided-\d/, path);
  }
  assert.doesNotMatch(page('en/index.json'), /jury|decided-\d/);
});

test('jury block: an unknown provider, or "decided by the jury" with no vote for the verdict, stops the build', () => {
  const unknown = jurySnap('came_true', [['anthropic', 'came_true'], ['fake', 'came_true']]);
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(unknown), site, { today: TODAY }), /unknown jury provider "fake"/);
  const contradicts = jurySnap('came_true', [['anthropic', 'pending'], ['openai', 'pending']], { decidedBy: 'jury' });
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(contradicts), site, { today: TODAY }), /decided by the jury, but no counted vote/);
  const noVotes = jurySnap('came_true', [], { decidedBy: 'jury', round: null });
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(noVotes), site, { today: TODAY }), /decided by the jury, but no counted vote/);
  // decided_by = 'jury' with one matching vote builds.
  assert.ok(juryLines(jurySnap('came_true', [['anthropic', 'came_true'], ['openai', 'pending']], { decidedBy: 'jury' })).en.person.startsWith('Published on'));
});

function currentSnapshot(id) {
  return JSON.parse(db.prepare('SELECT snapshot FROM current_publications WHERE claim_id = ?').get(id).snapshot);
}

function assertPreviousSiteKept(breakIt, message) {
  const parent = mkdtempSync(join(tmpdir(), 'kv-swap-'));
  const site = join(parent, 'site');
  try {
    buildSite(db, site, { today: TODAY });
    const before = readFileSync(join(site, 'en', 'index.html'), 'utf8');
    assert.throws(breakIt(site), message);
    assert.equal(readFileSync(join(site, 'en', 'index.html'), 'utf8'), before);
    assert.ok(existsSync(join(site, 'en', 'claim', String(ids.cameTrue), 'index.html')));
    assert.deepEqual(readdirSync(parent), ['site']); // no build or old folder left behind
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

test('a code without a label stops the build before anything is replaced', () => {
  const snap = currentSnapshot(ids.cameTrue);
  snap.claim.domain = 'space';
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(snap), site, { today: TODAY }), /unknown domain "space"/);
  const snap2 = currentSnapshot(ids.cameTrue);
  snap2.evidence[0].kind = 'rumour';
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(snap2), site, { today: TODAY }), /unknown source kind "rumour"/);
});

test('a snapshot shape the code does not know stops the build (format 13: the snapshot says its shape)', () => {
  const snap = currentSnapshot(ids.cameTrue);
  assert.equal(snap.format, 1);
  snap.format = 4;
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(snap), site, { today: TODAY }), /snapshot shape 4 is not one this code can show/);
  // Shape 3 (decision 0035) has second_origin, and no other shape has it.
  snap.format = 3;
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(snap), site, { today: TODAY }), /a shape 3 snapshot without second_origin/);
  snap.format = 1;
  snap.second_origin = { ...snap.origin, id: 999 };
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(snap), site, { today: TODAY }), /a shape 1 snapshot with second_origin/);
  delete snap.second_origin;
  // Shape 2 (decision 0038) is shape 1 with subject.name_native: one without the other stops the build.
  snap.format = 2;
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(snap), site, { today: TODAY }), /a shape 2 snapshot without subject\.name_native/);
  snap.format = 1;
  snap.subject.name_native = '习近平';
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(snap), site, { today: TODAY }), /a shape 1 snapshot with subject\.name_native/);
  delete snap.subject.name_native;
  delete snap.format;
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(snap), site, { today: TODAY }), /snapshot shape null/);
});

test('a page that fails to render leaves the previous site in place', () => {
  const snap = currentSnapshot(ids.cameTrue);
  snap.claim.said_on = null; // passes the label check, breaks rendering
  assertPreviousSiteKept((site) => () => buildSite(fakeLedger(snap), site, { today: TODAY }), TypeError);
});

test('a failed swap keeps the previous site and leaves no build folder behind', () => {
  for (const failOn of [1, 2]) { // moving the old site away, or moving the new one in
    let calls = 0;
    const rename = (from, to) => {
      calls++;
      if (calls === failOn) throw Object.assign(new Error('simulated'), { code: 'EPERM' });
      renameSync(from, to);
    };
    assertPreviousSiteKept((site) => () => buildSite(db, site, { today: TODAY, rename }),
      (error) => error.message.startsWith('Could not replace ') && error.message.endsWith('(EPERM). The previous site was kept.'));
  }
});

// ------------------------------------------------------------------ round 4

const NBSP = String.fromCharCode(160);

/** The person page's groups as printed without JavaScript. */
function groupsOf(html) {
  return html.split('<section class="group" data-group="').slice(1).map((part) => {
    const body = part.slice(0, part.indexOf('</section>'));
    const key = body.slice(0, body.indexOf('"'));
    // site-v2 §1 "What is cut": no six counts under a group heading; the item count ends the meta line (§2.3 row 5).
    const rows = body.split('<details class="row" id="r-').slice(1).map((r) => {
      const at = r.indexOf('data-v="') + 8;
      return { id: Number(r.slice(0, r.indexOf('"'))), verdict: r.slice(at, r.indexOf('"', at)) };
    });
    const total = Number(body.match(/<span class="gcount" data-n="(\d+)">/)[1]);
    return { key, rows, total, body };
  });
}

test('the person page groups items by where they were said; each group counts exactly its rows', () => {
  for (const lang of ['en', 'fr']) {
    const html = page(`${lang}/subject/4-group-party/index.html`);
    const groups = groupsOf(html);
    const srcOf = (id) => JSON.parse(page(`${lang}/index.json`)).items.find((i) => i.id === id).src;
    // Oldest first: g2 (2019), g1 default role (2020), g1 "Maire" (2022), g3 (2023).
    assert.deepEqual(groups.map((g) => g.rows.map((r) => r.id)), [[ids.g2], [ids.g1b, ids.g1a], [ids.g1other], [ids.early]]);
    assert.equal(groups[1].key, `${srcOf(ids.g1a)}|Candidat à la présidence, 2022`);
    assert.equal(groups[2].key, `${srcOf(ids.g1other)}|Maire`);
    for (const g of groups) {
      assert.equal(g.total, g.rows.length, `${lang} ${g.key} item count`);
      assert.doesNotMatch(g.body, /class="six"|class="gcounts"/, 'no six counts under a group heading (site-v2 §1, cut)');
    }
    // site-v3 P9, P10: a closed row is the quote, the tag and its reason; the role is not repeated, nor the dates.
    const closedRows = groups[1].body.split('<details class="row"').slice(1).map((r) => r.slice(0, r.indexOf('</summary>')));
    assert.equal(closedRows.length, 2);
    for (const r of closedRows) {
      assert.doesNotMatch(r, /Candida|Said |Formulée le/);
      assert.match(r, /class="vtag"/);
    }
    // site-v3 P8: "Published {short date} · {n} items"; the role stays on the item page.
    assert.match(groups[1].body, lang === 'en' ? /<p class="muted">Published <time datetime="2020-01-01">1 Jan 2020<\/time> · <span class="gcount" data-n="2">2 items<\/span><\/p>/
      : /<p class="muted">Publié le <time datetime="2020-01-01">1er janv\. 2020<\/time> · <span class="gcount" data-n="2">2 éléments<\/span><\/p>/);
    // site-v3 P3, v4 §6.1: the scope sentence names the 3 documents, each once.
    assert.match(html, lang === 'en'
      ? /<p class="scope">Covers only these 5 items, from 3 documents \(<span lang="en">Interview g2<\/span>, <span lang="fr">Programme g1<\/span>, <span lang="fr">Programme g3<\/span>\), not everything Group Party has said\.<\/p>/
      : /<p class="scope">Ne couvre que ces 5\u00a0éléments, tirés de 3\u00a0documents \(<span lang="en">Interview g2<\/span>, <span lang="fr">Programme g1<\/span>, <span lang="fr">Programme g3<\/span>\), et non tout ce que Group Party a dit\.<\/p>/);
    assert.ok(html.includes(lang === 'en' ? 'These are counts, not a score.' : 'Ce sont des décomptes, pas un score.'));
    assert.doesNotMatch(html, /<pattern|url\(#/, 'site-v3 G11: inline squares, no shared SVG pattern block');
  }
});

test('a withdrawn item leaves no trace in groups, counts or index.json', () => {
  const html = page('en/subject/4-group-party/index.html');
  assert.ok(!html.includes(`id="r-${ids.g1withdrawn}"`));
  assert.ok(!html.includes(`/claim/${ids.g1withdrawn}/`));
  for (const lang of ['en', 'fr']) {
    const index = JSON.parse(page(`${lang}/index.json`));
    const withdrawn = [ids.withdrawn, ids.changedThenWithdrawn, ids.g1withdrawn];
    assert.ok(index.items.every((i) => !withdrawn.includes(i.id)));
    // The sources map holds exactly the origins of published items.
    const byNumber = (a, b) => a - b;
    assert.deepEqual(Object.keys(index.sources).map(Number).sort(byNumber), [...new Set(index.items.map((i) => i.src))].sort(byNumber));
  }
});

test('summary lines and what is missing are shown on rows and cards, escaped', () => {
  const en = page('en/subject/4-group-party/index.html');
  // site-v3 H19, P10: to_evaluate's closed row shows what is missing as plain text, after the due phrase (v4 §2.2);
  // P12: the open row adds the summary.
  assert.ok(en.includes(`<span class="row-summary">Due <time datetime="2026-10-01">1${NBSP}Oct 2026</time> · Missing &lt;i&gt;the decree&lt;/i&gt;.</span>`));
  assert.match(en, /<div class="row-body"><p>Based on: [^]*?<\/p><p class="muted">Summary &lt;b&gt;bold&lt;\/b&gt; &amp; &quot;quoted&quot;\.<\/p>/);
  assert.ok(en.includes(`<a href="../../../en/claim/${ids.g2}/">Full record, item ${ids.g2}</a>`));
  // site-v3 P10, v4 §2.2: Pending without a summary gives its due phrase as the reason; vague without evidence is based on "the wording itself".
  const g1a = en.slice(en.indexOf(`id="r-${ids.g1a}"`));
  assert.ok(g1a.slice(0, g1a.indexOf('</summary>')).includes(`<span class="row-summary">Due <time datetime="2027-01-01">1${NBSP}Jan 2027</time></span>`));
  assert.ok(en.includes(', and the wording itself (vague).</p>'));
  // The home card carries the same line (H19).
  assert.ok(page('fr/index.html').includes(`<span class="card-summary">Échéance le <time datetime="2026-10-01">1er${NBSP}oct. 2026</time> · Il manque &lt;i&gt;le décret&lt;/i&gt;.</span>`));
  for (const [path, content] of files) {
    assert.ok(!content.includes('<b>bold') && !content.includes('<i>the decree'), `unescaped summary in ${path}`);
  }
  const index = JSON.parse(page('en/index.json'));
  const item = index.items.find((i) => i.id === ids.g2);
  assert.equal(item.sum_en, 'Summary <b>bold</b> & "quoted".');
  assert.equal(item.oq_en, 'Missing <i>the decree</i>.');
  // oq only for to_evaluate; pending has no summary.
  assert.equal(index.items.find((i) => i.id === ids.g1a).sum_en, null);
  assert.equal(index.items.find((i) => i.id === ids.cameTrue).oq_en, null);
  assert.equal(index.items.find((i) => i.id === ids.g1a).oq_en, null);
  assert.ok(!en.includes('Open question g1a.'));
  // site-v2 §2.5 "Left column, by state": every verdict other than to_evaluate, Pending included, shows "Open question" on the item page.
  assert.match(page(`en/claim/${ids.g1a}/index.html`), /<h2>Open question<\/h2>\s*<p>Open question g1a\.<\/p>/);
  const snap = currentSnapshot(ids.g1a);
  snap.verdict.verdict = 'unverifiable';
  snap.verdict.summary_fr = 'Résumé.';
  snap.verdict.summary_en = 'Summary.';
  const dir = mkdtempSync(join(tmpdir(), 'kv-oq-'));
  try {
    buildSite(fakeLedger(snap), join(dir, 'site'), { today: TODAY });
    // fakeLedger writes ledger claim 1.
    assert.match(readFileSync(join(dir, 'site', 'en', 'claim', '1', 'index.html'), 'utf8'), /<h2>Open question<\/h2>\s*<p>Open question g1a\.<\/p>/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the item page lists its basis as a dated chain', () => {
  // site-v3 I10, I11: one column per step at every width, labels plain (anchors stay in Full record), text wraps.
  const MS = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'] };
  const shortDate = (iso, lang) => `${lang === 'fr' && Number(iso.slice(8, 10)) === 1 ? '1er' : Number(iso.slice(8, 10))}${NBSP}${MS[lang][Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
  const whens = (html) => {
    const start = html.indexOf('<ol class="chain"');
    return [...html.slice(start, html.indexOf('</ol>', start)).matchAll(/class="step-d"[^>]*>([^<]+)</g)].map((m) => m[1]);
  };
  const en = page(`en/claim/${ids.early}/index.html`);
  // said → dated evidence → confirmation → deadline after it (early came true) → undated evidence last.
  assert.deepEqual(whens(en), [`1${NBSP}Jan 2023`, `1${NBSP}Jan 2025`, shortDate(confirmedOn(ids.early), 'en'), `31${NBSP}Dec 2027`, 'Date not stated']);
  assert.ok(en.includes('<ol class="chain" style="grid-template-columns:repeat(5, minmax(0, 1fr))">'));
  assert.match(en, /<li><span class="mark" aria-hidden="true"><span class="dot"><\/span><span class="line"><\/span><\/span><span class="step-l">Said<\/span><time class="step-d" datetime="2023-01-01">1 Jan 2023<\/time><span class="step-x">Platform, p\. 4<\/span><\/li>/);
  assert.match(en, /<details class="layer" id="src-\d+">/);
  assert.ok(en.includes(`<span class="step-l">Due</span><time class="step-d" datetime="2027-12-31">31${NBSP}Dec 2027</time><span class="step-x">Stated</span>`)); // v4 §2.2
  // Two pieces of evidence: numbered as in Full record (I11); the undated one last; Légifrance's label as the publisher.
  assert.ok(en.includes('<span class="step-l">Evidence 1</span><span class="step-d">Date not stated</span><span class="step-x">Légifrance (official database)</span>'));
  // Decision 0040: the last step is the date it was published, nothing about who confirmed it (Fable P2-3: "Published").
  assert.match(en, /<span class="step-l">Published<\/span><time class="step-d" datetime="[^"]+">[^<]+<\/time><\/li>/);
  assert.doesNotMatch(between(en, '<ol class="chain"', '</ol>'), /<a /);
  const fr = page(`fr/claim/${ids.early}/index.html`);
  assert.ok(fr.includes('<span class="step-x">Légifrance (base officielle)</span>'));
  assert.ok(fr.includes(`<time class="step-d" datetime="2023-01-01">1er${NBSP}janv. 2023</time>`));
  assert.ok(fr.includes('Date non indiquée'));
  for (const lang of ['en', 'fr']) {
    const ev = JSON.parse(page(`${lang}/index.json`)).items.find((i) => i.id === ids.early).ev;
    assert.deepEqual(ev.map((e) => e.p), [lang === 'en' ? 'Légifrance (official database)' : 'Légifrance (base officielle)', 'Example publisher']);
  }
  // site-v3 S3: a vague claim without evidence has no chain, one text line.
  const vague = page(`fr/claim/${ids.vague}/index.html`);
  assert.doesNotMatch(vague, /<ol class="chain"/);
  assert.ok(vague.includes('<p>La formulation elle-même · Imprécise · Aucune échéance énoncée</p>')); // v4 §2.1 dueNone (Fable P2-6)
});

test('corrections entries carry their ledger id; the withdrawn page links to its own entry', () => {
  for (const lang of ['en', 'fr']) {
    const html = page(`${lang}/claim/${ids.g1withdrawn}/index.html`);
    const entry = html.match(/corrections\/#entry-(\d+)"/)[1];
    assert.ok(page(`${lang}/corrections/index.html`).includes(`<li id="entry-${entry}">`));
    assert.ok(html.includes(lang === 'en' ? 'Duplicate.' : 'Doublon.'));
  }
});

test('the root page offers both languages without any script', () => {
  const root = page('index.html');
  assert.match(root, /<html lang="fr">/);
  assert.doesNotMatch(root, /<script|http-equiv|cookie/i);
  assert.doesNotMatch(root, /A chronicle of public promises/); // site-v3 L1: the wordmark and the two links only
  assert.ok(root.includes('<a href="fr/" hreflang="fr" lang="fr">') && root.includes('<a href="en/" hreflang="en" lang="en">'));
});

// ------------------------------------------------ a reversal by the speaker on the item page (record format 12)

/** cameTrue's snapshot with a renunciation before the law (same date), a second law and a later renunciation. */
function renouncedSnapshot(verdict) {
  const snap = currentSnapshot(ids.cameTrue);
  snap.verdict.verdict = verdict;
  const [law] = snap.evidence;
  const ren = (title, published_on, sha) => ({ ...law, source_id: 90 + published_on.length, kind: 'renunciation', title, publisher: 'Ren Publisher', published_on, excerpt: `${title} excerpt.`, sha256: sha.repeat(64) });
  snap.evidence = [
    ren('Renonciation A', '2025-01-01', 'c'),
    law,
    { ...law, source_id: 80, title: 'Second law', published_on: '2025-06-01', sha256: 'd'.repeat(64) },
    ren('Renonciation B', '2026-03-01', 'e'),
  ];
  return snap;
}

function buildRenounced(verdict, fn) {
  const snap = renouncedSnapshot(verdict);
  const dir = mkdtempSync(join(tmpdir(), 'kv-ren-'));
  try {
    const site = join(dir, 'site');
    buildSite(fakeLedger(snap), site, { today: TODAY });
    fn((p) => readFileSync(join(site, ...p.split('/')), 'utf8'), snap.claim.id);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const layerIds = (html) => [...html.matchAll(/<details class="layer" id="([^"]+)"(?: open)?>\s*<summary><span class="t">(.*?)<\/span><\/summary>/g)].map((m) => `${m[1]}=${m[2].replace(/<[^>]+>/g, '')}`);
const chainOf = (html) => between(html, '<ol class="chain"', '</ol>');

test('reversal under not_came_true: numbered among the evidence; the format-11 "wait ends here" display is gone', () => {
  buildRenounced('not_came_true', (read, id) => {
    const en = read(`en/claim/${id}/index.html`);
    // site-v3 S6: no jury, so no "How this was decided" layer. v4 §3.3: each evidence title is "Evidence n · {title}".
    assert.deepEqual(layerIds(en).map((x) => x.replace(/ · [^·]+$/, '')), [1, 2, 3, 4].map((n) => `ev-${id}-${n}=Evidence ${n}`).concat(`src-${id}=Where it was said`));
    assert.equal(layerIds(en)[0], `ev-${id}-1=Evidence 1 · Renonciation A`);
    for (const x of layerIds(en).slice(0, 4)) assert.match(x, /=Evidence \d · \S/);
    // site-v3 I12: Evidence 1 open; its panel opens with "{kind}, {publisher} — {title} (published …)".
    assert.match(en, new RegExp(`id="ev-${id}-1" open>\\s*<summary><span class="t">Evidence 1 · <span lang="[a-z]+">Renonciation A</span></span></summary>\\s*<div class="panel"><p>Public reversal by the speaker, <span lang="[a-z]+">Ren Publisher</span> — <span lang="[a-z]+">Renonciation A</span> \\(published `));
    assert.doesNotMatch(en, /ren-\d|wait for the deadline|Ends the wait|publicly gave up/);
    // v4 §3.2, Fable P1-1: four pieces of evidence, so the summary gets no "{name}, {locator}:" lead.
    assert.doesNotMatch(en, /class="lead"/);
    assert.match(en, /<h2 class="serif-h">Summary<\/h2><p>[^<]+<\/p>/); // the summary is there, without a lead
    // site-v2 §3 "Chain": the step shows the publisher; title, kind and publisher are in its `title`.
    // site-v3 I10, I11: the step shows the publisher, the label is plain and numbered among four.
    assert.ok(chainOf(en).includes('<span class="step-l">Evidence 1</span>'));
    assert.ok(chainOf(en).includes('<span class="step-x" lang="fr">Ren Publisher</span>'));
    assert.match(read(`fr/claim/${id}/index.html`), /<span class="t">Preuve 4 · <span lang="[a-z]+">[^<]+<\/span><\/span><\/summary>\s*<div class="panel"><p>Revirement public de l’auteur, /);
    // site-v3 P12: the row's "Based on" sentence names it with its publisher.
    assert.ok(read('en/subject/1-test-subject/index.html').includes('<span lang="fr">Renonciation A</span> (<span lang="fr">Ren Publisher</span>'));
  });
  const site = readFileSync(new URL('../src/site.js', import.meta.url), 'utf8') + readFileSync(new URL('../src/site-assets/views.js', import.meta.url), 'utf8');
  assert.doesNotMatch(site, /endsWaitOnly|renWait|renPara/);
});

// The test "rows drawn by the page script show the reversal the same way" is gone with the drawing: site-v2 A8, the
// page script no longer renders rows (it only shows and hides the printed ones). The printed row is checked above.
test('the page script draws nothing and reads no data file (site-v2 A8)', () => {
  const views = readFileSync(new URL('../src/site-assets/views.js', import.meta.url), 'utf8');
  assert.doesNotMatch(views, /innerHTML|index\.json|fetch\(|XMLHttpRequest|createElement/);
});

// ------------------------------------------------ rules applied (decision 0014, record format 12)

test('each verdict shows the rules it was judged by after the chain, sentence then id link, in the standard\'s order (components.md)', () => {
  const en = page(`en/claim/${ids.cameTrue}/index.html`);
  const fr = page(`fr/claim/${ids.cameTrue}/index.html`);
  // site-v3 I14: the rules box opens with "Rules applied, version N" and each rule sentence as a muted line (no id links).
  const block = (html) => between(html, '<section class="rules-box">', '</section>');
  assert.match(block(en), /<section class="rules-box">\s*<div class="rules-head">\s*<h2><a href="\.\.\/\.\.\/\.\.\/en\/method\/rules-0\.10\/">Rules applied, version 0\.10<\/a><\/h2>\s*<p class="muted" data-rule="EA-1">“Came true” may be given before the deadline once the evidence shows the criteria fully met; it is provisional and is judged again at the deadline; not for a promise to keep a state \(SK-1\)\.<\/p>\s*<p class="muted" data-rule="EV-1">An outcome needs one official document, or two independent sources from different publishers\.<\/p>\s*<p class="muted" data-rule="OC-1">“Came true” means every criterion fully met, read as in OC-4; a bundle of measures needs every measure\.<\/p>\s*<\/div>/);
  assert.match(block(fr), /<a href="\.\.\/\.\.\/\.\.\/fr\/method\/rules-0\.10\/">Règles appliquées, version 0\.10<\/a><\/h2>\s*<p class="muted" data-rule="EA-1">« Réalisée » peut être donné avant l’échéance/);
  // After both columns (chain, Full record), before Criteria and How this was decided; nowhere else (rows, cards).
  assert.ok(en.indexOf('<ol class="chain"') < en.indexOf('rules-head') && en.indexOf('class="item-record"') < en.indexOf('rules-head'));
  assert.ok(en.indexOf('rules-head') < en.indexOf('<span class="t">Criteria</span>'));
  assert.doesNotMatch(page('en/subject/1-test-subject/index.html'), /rules-head/);
  // The standard's order and each id once, whatever order the verdict lists them in.
  const snap = currentSnapshot(ids.cameTrue);
  snap.verdict.rules_applied = ['OC-1', 'ST-3', 'EV-1', 'OC-1'];
  const dir = mkdtempSync(join(tmpdir(), 'kv-rules-order-'));
  try {
    buildSite(fakeLedger(snap), join(dir, 'site'), { today: TODAY });
    const html = readFileSync(join(dir, 'site', 'en', 'claim', String(snap.claim.id), 'index.html'), 'utf8');
    assert.deepEqual([...html.matchAll(/data-rule="([A-Z]{2}-\d+)">/g)].map((m) => m[1]), ['ST-3', 'EV-1', 'OC-1']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // The rules page: h1, intro, standards then rules, each a div.rule with its id as anchor; no "newer" note on the current version.
  const rules = page('en/method/rules-0.10/index.html');
  assert.ok(rules.includes('<h1>Verdict rules, version 0.10</h1>'));
  assert.ok(rules.includes('These are the rules of version 0.10, in plain words. A rule is never changed in place'));
  assert.ok(rules.indexOf('<h2>Standards</h2>') < rules.indexOf('<div class="rule" id="ST-1"><dt>ST-1</dt>'));
  assert.ok(rules.indexOf('<h2>Rules</h2>') < rules.indexOf('<div class="rule" id="VG-1"><dt>VG-1</dt>'));
  for (const id of ['ST-1', 'ST-3', 'VG-1', 'VG-3', 'DL-2', 'EA-1', 'RN-1', 'SK-1', 'EV-1', 'OC-1']) assert.ok(rules.includes(`<div class="rule" id="${id}">`), id);
  assert.doesNotMatch(rules, /A newer version exists/);
  const frRules = page('fr/method/rules-0.10/index.html');
  assert.ok(frRules.includes('Règles de verdict, version 0.10') && frRules.includes('<h2>Principes de jugement</h2>'));
  assert.doesNotMatch(frRules, /reniée|prédiction/, 'finding 4: no blame word, the site says « prévision »');
});

test('a page of an older rules version says a newer one exists', () => {
  const snap = currentSnapshot(ids.cameTrue);
  snap.verdict.rules_version = '0.9';
  const dir = mkdtempSync(join(tmpdir(), 'kv-rules-old-'));
  try {
    buildSite(fakeLedger(snap), join(dir, 'site'), { today: TODAY });
    const old = readFileSync(join(dir, 'site', 'en', 'method', 'rules-0.9', 'index.html'), 'utf8');
    assert.ok(old.includes('<p class="muted">A newer version exists: version 0.10. Each verdict keeps the version it was judged under.</p>'), 'no link: 0.10 has no page in this build');
    assert.ok(readFileSync(join(dir, 'site', 'en', 'claim', String(snap.claim.id), 'index.html'), 'utf8').includes('Rules applied, version 0.9'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a verdict whose rules version or rule id is not kept stops the build before anything is replaced', () => {
  for (const [field, value, message] of [['rules_version', '0.1', /verdict standard 0.1 is not kept/], ['rules_applied', ['ZZ-9'], /rule ZZ-9 is not in the verdict standard 0.10/]]) {
    const snap = currentSnapshot(ids.cameTrue);
    snap.verdict[field] = value;
    const dir = mkdtempSync(join(tmpdir(), 'kv-rules-'));
    try {
      assert.throws(() => buildSite(fakeLedger(snap), join(dir, 'site'), { today: TODAY }), message, field);
      assert.equal(existsSync(join(dir, 'site')), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('decision 0014: every item page links to the rules page of its version, and every rules page has a link in besides its language switch', () => {
  // Every link of every page, resolved to a site path; a language switch (hreflang) does not count.
  const inbound = new Map();
  for (const [from, html] of files) {
    if (!from.endsWith('.html')) continue;
    for (const [tag, href] of html.matchAll(/<a\b[^>]*\bhref="([^"#:]+)[^"]*"[^>]*>/g)) {
      if (/\bhreflang=/.test(tag)) continue;
      const target = posix.normalize(posix.join(posix.dirname(from), href)).replace(/\/$/, '') + '/index.html';
      if (!inbound.has(target)) inbound.set(target, new Set());
      inbound.get(target).add(from);
    }
  }
  const rulesPages = [...files.keys()].filter((p) => /^(en|fr)\/method\/rules-[^/]+\/index\.html$/.test(p));
  assert.ok(rulesPages.length >= 2);
  for (const p of rulesPages) assert.ok([...(inbound.get(p) || [])].some((from) => from !== p), `no link to ${p}`);
  for (const lang of ['en', 'fr']) {
    for (const item of JSON.parse(page(`${lang}/index.json`)).items) {
      const version = currentSnapshot(item.id).verdict.rules_version;
      const from = `${lang}/claim/${item.id}/index.html`;
      assert.ok(inbound.get(`${lang}/method/rules-${version}/index.html`)?.has(from), `${from} → rules ${version}`);
    }
  }
});

test('a verdict confirmed before the deadline shows the date it was confirmed, after the original deadline (SK-1, EA-1; v4 §2.2)', () => {
  for (const [verdict, rules] of [['not_came_true', ['SK-1', 'EV-1']], ['came_true', ['EA-1', 'EV-1']]]) {
    const snap = currentSnapshot(ids.cameTrue);
    snap.verdict.verdict = verdict;
    snap.verdict.rules_applied = rules;
    assert.ok(snap.claim.deadline > '2026-11-22', 'fakeLedger confirms on 2026-11-22, before the deadline');
    const dir = mkdtempSync(join(tmpdir(), 'kv-early-'));
    try {
      buildSite(fakeLedger(snap), join(dir, 'site'), { today: TODAY });
      for (const [lang, due, asOf] of [['en', 'Due', 'as of'], ['fr', 'Échéance le', 'au']]) {
        const html = readFileSync(join(dir, 'site', lang, 'claim', String(snap.claim.id), 'index.html'), 'utf8');
        const line = between(html, '<p class="verdict-line">', '</p>');
        // An item settled early keeps the original deadline in the phrase, then the day it was published.
        assert.match(line, new RegExp(`<span class="muted">${due} <time datetime="${snap.claim.deadline}">[^<]+</time> · ${asOf} <time datetime="2026-11-22">[^<]+</time></span>`), `${verdict} ${lang}`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});
