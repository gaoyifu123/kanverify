// Site v4 (design/site-v4-codex-review.md, decision 0042): the checks of its section 10, step 9, on the fixture of
// test/site-fixture.js. Each test names the spec section it checks. The width, target and chain checks that need a
// browser are a manual check, not part of npm test: node scripts/render-check.mjs (headless local Chrome or Edge).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { buildSite, forTests, SITE_LABELS } from '../src/site.js';
import { siteV2Fixture } from './site-fixture.js';

const NB = ' ';
const NNB = ' ';
const CSS = readFileSync(new URL('../src/site-assets/site.css', import.meta.url), 'utf8');
const VIEWS = readFileSync(new URL('../src/site-assets/views.js', import.meta.url), 'utf8');
const EN = SITE_LABELS.en;
const FR = SITE_LABELS.fr;
let db;
let ids;
let out;
const files = new Map();

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.set(relative(out, full).split(sep).join('/'), readFileSync(full, 'utf8'));
  }
}
const page = (p) => {
  assert.ok(files.has(p), `missing ${p}`);
  return files.get(p);
};
const html = () => [...files].filter(([p]) => p.endsWith('.html'));
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, '');
const between = (h, a, b) => {
  const i = h.indexOf(a);
  assert.ok(i >= 0, a);
  return h.slice(i, h.indexOf(b, i + a.length) + b.length);
};
const cardOf = (h, id) => between(h, `<li id="c-${id}"`, '</li>');

before(() => {
  ({ db, ids } = siteV2Fixture());
  out = mkdtempSync(join(tmpdir(), 'kv-site-v4-'));
  rmSync(out, { recursive: true });
  buildSite(db, out, { today: '2026-12-12' });
  walk(out);
});

after(() => {
  rmSync(out, { recursive: true, force: true });
  db.close();
});

test('v4 §1: the count labels say Reviewed / Awaiting review, as written in the spec', () => {
  assert.equal(EN.cLogged, 'Logged');
  assert.equal(FR.cLogged, 'Enregistrées');
  assert.equal(EN.cVerified, 'Reviewed');
  assert.equal(FR.cVerified, 'Examinées');
  assert.equal(EN.cToVerify, 'Awaiting review');
  assert.equal(FR.cToVerify, 'À examiner');
  assert.equal(EN.countsNote, 'Reviewed: every verdict given, that is Came true, Partly came true, Did not come true and Unverifiable. Awaiting review: Pending and To be assessed.');
  assert.equal(FR.countsNote, `Examinées${NB}: tous les verdicts rendus, soit Réalisée, Partiellement réalisée, Non réalisée et Invérifiable. À examiner${NB}: En attente et À évaluer.`);
  assert.equal(EN.balanceSubTopic, 'Left: awaiting review · Right: reviewed. Figures: left / right (by topic).');
  assert.equal(FR.balanceSubTopic, `Gauche${NB}: à examiner · Droite${NB}: examinées. Chiffres${NB}: gauche / droite (par thème).`);
  assert.equal(EN.balanceSubCountry, 'Left: awaiting review · Right: reviewed. Figures: left / right (by country).');
  assert.equal(FR.balanceSubCountry, `Gauche${NB}: à examiner · Droite${NB}: examinées. Chiffres${NB}: gauche / droite (par pays).`);
  assert.equal(EN.balanceSubPerson, 'Left: awaiting review · Right: reviewed. Figures: left / right.');
  assert.equal(FR.balanceSubPerson, `Gauche${NB}: à examiner · Droite${NB}: examinées. Chiffres${NB}: gauche / droite.`);
  assert.equal(EN.recentSub, 'In order of publication. Each item links to its evidence.');
  assert.equal(FR.recentSub, 'Par ordre de publication. Chaque élément renvoie à ses preuves.');
});

test('v4 §1: the counts note sits directly under the counter strip on Home, Person and Topic, both languages', () => {
  let n = 0;
  for (const [p, h] of html()) {
    if (!h.includes('class="counters"')) continue;
    n++;
    const lang = p.slice(0, 2);
    assert.match(h, new RegExp(`<div class="counters"[^>]*>(?:<div class="counter"[^>]*>[\\s\\S]*?</div>){3}</div>\\s*<p class="counts-note">${SITE_LABELS[lang].countsNote}</p>`), p);
  }
  assert.equal(n, 2 * (1 + 3 + 20));
  assert.match(CSS, /\.counts-note \{[^}]*color: var\(--ink-2\);/);
});

test('v4 §1: "verified" appears nowhere in the built en/ and fr/ pages, text or attributes; method only where it says what can be checked', () => {
  // The old count words, everywhere, no exception at all (method pages included).
  for (const [p, h] of html()) {
    if (!/^(en|fr)\//.test(p)) continue;
    assert.doesNotMatch(h.split('data-count="verified"').join(''), /\bverified\b|vérifiées|[Àà] vérifier/i, p);
  }
  let checked = 0;
  for (const [p, h] of html()) {
    // The verdict rules pages are the founder's rule text (docs/methodology); they are in the strict check above only.
    if (!/^(en|fr)\//.test(p) || p.includes('/method/rules-')) continue;
    const lang = p.slice(0, 2);
    const L = SITE_LABELS[lang];
    // The whole page, tags and attributes included (aria-label, placeholder, data-*), scripts aside. Not a count:
    // the counter's internal key, the verdict name "Invérifiable" and the fingerprint sentence (source rule).
    let rest = h.replace(/<script[\s\S]*?<\/script>/g, '').split('data-count="verified"').join('')
      .split(L.v.unverifiable).join('').split(L.copies).join('');
    if (p.includes('/method/')) {
      // Method page: only where it says whether something can be checked, by these exact words (never a count).
      rest = rest.replace(/(?<![\p{L}])(vérifiable|vérifiée|vérifier)(?![\p{L}])/gu, '');
    }
    assert.doesNotMatch(rest, /Verified|verified|Vérifi|vérifi/, p);
    checked++;
  }
  assert.ok(checked > 40);
});

test('v4 §2.1: duePhrase for a stated deadline, an inferred one and none, short and long, both languages', () => {
  const { duePhrase } = forTests;
  const t = (it, lang, short) => text(duePhrase(it, lang, short));
  const stated = { deadline: '2026-06-30', basis: 'stated' };
  const inferred = { deadline: '2027-05-13', basis: 'inferred' };
  const none = { deadline: null, basis: null };
  assert.equal(t(stated, 'en', true), `Due 30${NB}Jun 2026`);
  assert.equal(t(stated, 'en', false), `Due 30${NB}June 2026`);
  assert.equal(t(stated, 'fr', false), `Échéance le 30${NB}juin 2026`);
  assert.equal(t(inferred, 'en', false), `Inferred deadline: end of term, 13${NB}May 2027`);
  assert.equal(t(inferred, 'fr', false), `Échéance déduite${NB}: fin du mandat, 13${NB}mai 2027`);
  assert.equal(t(inferred, 'fr', true), `Échéance déduite${NB}: fin du mandat, 13${NB}mai 2027`);
  assert.equal(t(none, 'en', true), 'No deadline stated');
  assert.equal(t(none, 'fr', true), 'Aucune échéance énoncée');
  assert.match(duePhrase(stated, 'en', true), /<time datetime="2026-06-30">/);
  // "Due" only for a stated deadline; a deadline with any other basis stops the build (coordinator, Fable P2-1).
  for (const basis of [null, 'guessed', undefined]) {
    assert.throws(() => duePhrase({ deadline: '2026-06-30', basis }, 'en', true), /deadline basis/);
  }
  const { model, homePage } = forTests;
  const m = model(db);
  m.items.find((x) => x.id === ids.came2).basis = null;
  assert.throws(() => homePage('en', m), /deadline basis/);
  // The old deadline words are gone.
  for (const k of ['deadline', 'deadlineOn', 'deadlineColon', 'deadlineShort', 'dueShort', 'inferred', 'stated', 'changeLog', 'jurySummary', 'howJury', 'noDeadline']) {
    for (const L of [EN, FR]) assert.ok(!Object.hasOwn(L, k), k);
  }
});

test('v4 §2.2: card head says "Said …"; card and row reasons open with the due phrase; open row bottom line', () => {
  for (const [lang, said, pub] of [['en', `Said 17${NB}Mar 2022`, 'Published '], ['fr', `Déclaré le 17${NB}mars 2022`, `Date de publication${NB}: `]]) {
    const home = page(`${lang}/index.html`);
    const came = cardOf(home, ids.came2);
    assert.ok(text(between(came, '<span class="card-head">', '</span></span>')).includes(said), came);
    const reason = (c) => text(c.match(/<span class="card-summary">([\s\S]*?)<\/span><\/span><\/span><\/a>/)[1]);
    const L = SITE_LABELS[lang];
    assert.equal(reason(came), `${lang === 'en' ? 'Due' : 'Échéance le'} 30${NB}${L.mShort[5]} 2026 · ${lang === 'en' ? 'Summary of the outcome.' : 'Résumé du résultat.'}`);
    assert.equal(reason(cardOf(home, ids.toEvaluate)), `${lang === 'en' ? 'Due' : 'Échéance le'} 30${NB}${L.mShort[5]} 2026 · ${lang === 'en' ? 'The national housing register for 2026 is missing.' : 'Il manque le registre national des logements pour 2026.'}`);
    // Pending without a summary: the due phrase alone.
    assert.equal(reason(cardOf(home, ids.pending)), lang === 'en' ? `Inferred deadline: end of term, 13${NB}May 2030` : `Échéance déduite${NB}: fin du mandat, 13${NB}mai 2030`);
    // Person page rows: the closed reason and the open bottom line.
    const person = page(`${lang}/subject/1-test-subject/index.html`);
    const r = between(person, `id="r-${ids.came2}"`, '</details>');
    assert.ok(text(between(r, '<span class="row-summary">', '</span>')).startsWith(lang === 'en' ? `Due 30${NB}Jun 2026 · ` : `Échéance le 30${NB}juin 2026 · `), r);
    const foot = text(between(r, '<span class="muted">', '</span>'));
    assert.match(foot, new RegExp(`^${lang === 'en' ? 'Due' : 'Échéance le'} 30${NB}${L.mShort[5].replace('.', '\\.')} 2026 · ${pub}\\d+${NB}\\S+ \\d{4}$`), foot);
  }
  assert.match(CSS, /\.card-summary, \.row-summary \{[^}]*-webkit-line-clamp: 3; line-clamp: 3;/);
});

test('v4 §2.2: item page h1 is the name only, the said line under it; the verdict line gives the due phrase for every verdict', () => {
  for (const lang of ['en', 'fr']) {
    const L = SITE_LABELS[lang];
    for (const id of [ids.came2, ids.partly3, ids.toEvaluate, ids.pending, ids.changed]) {
      const h = page(`${lang}/claim/${id}/index.html`);
      const h1 = between(h, '<h1 id="h-item">', '</h1>');
      assert.doesNotMatch(text(h1), /\d{4}/, `${lang} ${id}: h1 has no date`);
      assert.match(h, new RegExp(`</h1>\\s*<p class="said muted">${lang === 'en' ? 'Said' : 'Déclaré le'} <time datetime="\\d{4}-\\d{2}-\\d{2}">`));
      const line = text(between(h, '<p class="verdict-line">', '</p>'));
      assert.match(line, lang === 'en' ? /(Due \d+ \w+ \d{4}|Inferred deadline: end of term, )/ : /(Échéance le |Échéance déduite : fin du mandat, )/, `${lang} ${id}: ${line}`);
    }
    // "· as of" only for a stated deadline not yet passed at publication (§2.2): pending's deadline is inferred, so none.
    const pend = text(between(page(`${lang}/claim/${ids.pending}/index.html`), '<p class="verdict-line">', '</p>'));
    assert.doesNotMatch(pend, / · (as of|au) /, pend);
    // The same item with its deadline stated: "Due … · as of {date}".
    const { model, claimPage } = forTests;
    const m = model(db);
    const claim = m.claims.get(ids.pending);
    claim.current.snap.claim.deadline_basis = 'stated';
    const stated = text(between(claimPage(lang, m, claim), '<p class="verdict-line">', '</p>'));
    assert.match(stated, new RegExp(`^[^·]*${lang === 'en' ? 'Due' : 'Échéance le'} 13${NB}\\S+ 2030 · ${L.asOfShort('')}\\d`), stated);
    // came2's deadline passed before publication: no "as of".
    assert.doesNotMatch(text(between(page(`${lang}/claim/${ids.came2}/index.html`), '<p class="verdict-line">', '</p>')), / · (as of|au) /);
  }
});

test('v4 §2.2: chain labels: Due / Échéance (Stated), End of term / Fin du mandat (Inferred); the publication is "Published" / "Publié le" (Fable P2-3)', () => {
  const step = (h) => [...between(h, '<ol class="chain"', '</ol>').matchAll(/<span class="step-l">([^<]+)<\/span>(?:<time[^>]*>[^<]*<\/time>|<span class="step-d">[^<]*<\/span>)(?:<span class="step-x"[^>]*>([^<]*)<\/span>)?/g)].map((m) => [m[1], m[2] ?? null]);
  const en = step(page(`en/claim/${ids.came2}/index.html`));
  assert.deepEqual(en.map((s) => s[0]), ['Said', 'Evidence', 'Due', 'Published']);
  assert.deepEqual(en[2], ['Due', 'Stated']);
  const fr = step(page(`fr/claim/${ids.came2}/index.html`));
  assert.deepEqual(fr.map((s) => s[0]), ['Déclaré', 'Preuve', 'Échéance', 'Publié le']);
  assert.deepEqual(fr[2], ['Échéance', 'Énoncée']);
  // To be assessed past its deadline: Passed / Échue.
  assert.deepEqual(step(page(`en/claim/${ids.toEvaluate}/index.html`)).find((s) => s[0] === 'Due'), ['Due', 'Passed']);
  // Pending with an inferred deadline and no evidence: the one-step form, End of term · Inferred.
  for (const [lang, l, d] of [['en', 'End of term', 'Inferred'], ['fr', 'Fin du mandat', 'Déduite']]) {
    const one = between(page(`${lang}/claim/${ids.pending}/index.html`), '<div class="chain-one">', '</div>');
    assert.ok(one.includes(`<span class="step-l">${l}</span>`), one);
    assert.ok(text(one).endsWith(` · ${d}`), one);
  }
  // An inferred deadline inside a full chain uses the same label.
  const { model, claimPage } = forTests;
  const m = model(db);
  const claim = m.claims.get(ids.came4);
  claim.current.snap.claim.deadline_basis = 'inferred';
  assert.ok(step(claimPage('en', m, claim)).some((s) => s[0] === 'End of term' && s[1] === 'Inferred'));
  assert.match(CSS, /\.chain \.step-l, \.chain \.step-x \{ overflow-wrap: anywhere; hyphens: auto; \}/);
});

test('chain below 400 px (coordinator, after Fable): one step per line, label and date on one line, no break inside a word', () => {
  const media = CSS.match(/@media \(max-width: 399\.98px\) \{([\s\S]*?)\n\}/);
  assert.ok(media, 'a max-width 399.98px block');
  const block = media[1];
  assert.match(block, /\.chain \{ grid-template-columns: minmax\(0, 1fr\) !important;/);
  assert.match(block, /\.chain \.step-l, \.chain \.step-d, \.chain \.step-x \{[^}]*overflow-wrap: normal; hyphens: manual;/);
  assert.match(block, /\.chain \.step-l \{[^}]*grid-row: 1;/);
  assert.match(block, /\.chain \.step-d \{[^}]*grid-row: 1;/);
  // It comes after the "anywhere" fallback, so it wins at that width.
  assert.ok(CSS.indexOf('@media (max-width: 399.98px)') > CSS.indexOf('.chain .step-l, .chain .step-x { overflow-wrap: anywhere;'));
});

test('v4 §3.1: the vote block is "Model opinions" / "Avis des modèles"', () => {
  assert.equal(EN.juryHeading, 'Model opinions');
  assert.equal(FR.juryHeading, 'Avis des modèles');
  assert.equal(EN.juryTally(3, 4, 'Came true'), 'Model opinions: 3 of 4 say Came true');
  assert.equal(FR.juryTally(3, 4, 'Réalisée'), `Avis des modèles${NNB}: 3 sur 4 disent Réalisée`);
  assert.match(page(`en/claim/${ids.came2}/index.html`), /<span class="jury-h">Model opinions<\/span>/);
  assert.ok(page(`fr/claim/${ids.came4}/index.html`).includes(`Avis des modèles${NNB}: 3 sur 4 disent Réalisée`));
  for (const [p, h] of html()) assert.doesNotMatch(text(h), /AI jury|Jury IA/, p);
});

test('v4 §3.2: the summary opens with the evidence name and locator only when there is exactly one evidence (Fable P1-1)', () => {
  for (const [lang, colon, sum] of [['en', ': ', 'Summary of the outcome.'], ['fr', `${NB}: `, 'Résumé du résultat.']]) {
    const h = page(`${lang}/claim/${ids.came2}/index.html`);
    const sec = between(h, `<h2 class="serif-h">${SITE_LABELS[lang].summaryH}</h2>`, '</section>');
    assert.ok(sec.includes(`<p><strong class="lead"><span lang="fr">Loi health</span>, art. 1${colon}</strong>${sum}</p>`), sec);
    // Pending without evidence: no lead.
    assert.doesNotMatch(page(`${lang}/claim/${ids.pending}/index.html`), /class="lead"/);
    // Two pieces of evidence: the record does not say which one the summary rests on, so no lead.
    const { model, claimPage } = forTests;
    const m = model(db);
    const claim = m.claims.get(ids.came2);
    const ev = claim.current.snap.evidence;
    ev.push({ ...ev[0], title: 'Second document', locator: 'p. 9' });
    const two = claimPage(lang, m, claim);
    assert.doesNotMatch(two, /class="lead"/);
    assert.ok(two.includes(`<h2 class="serif-h">${SITE_LABELS[lang].summaryH}</h2><p>${sum}</p>`));
  }
});

test('one wording for no deadline (Fable P2-6): dueNone on the wording-only line too', () => {
  const { model, claimPage } = forTests;
  for (const lang of ['en', 'fr']) {
    const m = model(db);
    const claim = m.claims.get(ids.pending);
    const c = claim.current.snap.claim;
    Object.assign(c, { deadline: null, deadline_basis: null, verifiability: 'vague' });
    const h = claimPage(lang, m, claim);
    const L = SITE_LABELS[lang];
    assert.ok(h.includes(`<p>${lang === 'en' ? 'The wording itself' : 'La formulation elle-même'} · ${L.verif.vague} · ${L.dueNone}</p>`), h.slice(h.indexOf('item-sec based'), h.indexOf('item-sec based') + 300));
  }
});

test('v4 §3.3: Full record layer titles name the document: "Evidence 1 · {title}"', () => {
  assert.ok(page(`en/claim/${ids.came2}/index.html`).includes('<summary><span class="t">Evidence 1 · <span lang="fr">Loi health</span></span></summary>'));
  assert.ok(page(`fr/claim/${ids.came2}/index.html`).includes('<summary><span class="t">Preuve 1 · <span lang="fr">Loi health</span></span></summary>'));
});

test('v4 §4.1: home DOM order: heading, first card, the closed overview, the other cards, people', () => {
  for (const lang of ['en', 'fr']) {
    const L = SITE_LABELS[lang];
    const h = page(`${lang}/index.html`);
    const at = (s) => {
      const i = h.indexOf(s);
      assert.ok(i >= 0, `${lang}: ${s}`);
      return i;
    };
    const order = ['<div class="home-grid">', '<div class="recent-head">', '<h2 id="h-recent">', '<ol class="cards" id="cards-first" aria-labelledby="h-recent">',
      '<details class="overview" id="overview">', '<form class="filters"', 'id="shown"', '<div class="counters"', '<p class="counts-note">',
      '<section class="balance-sec"', '<ol class="cards" id="cards-rest" start="2" aria-labelledby="h-recent">', '<section class="people-sec"'].map(at);
    assert.deepEqual(order, [...order].sort((a, b) => a - b), lang);
    assert.ok(h.includes(`<summary>${L.overviewH}</summary>`));
    assert.doesNotMatch(between(h, '<details class="overview"', '>'), /open/);
    const first = between(h, '<ol class="cards" id="cards-first"', '</ol>');
    const rest = between(h, '<ol class="cards" id="cards-rest"', '</ol>');
    assert.equal((first.match(/<li id="c-/g) || []).length, 1);
    assert.equal((rest.match(/<li id="c-\d+"[^>]*>/g) || []).filter((t) => !t.endsWith(' hidden>')).length, 5);
    // Publication order across both lists, newest first, ties by id descending.
    const ids2 = [...(first + rest).matchAll(/<li id="c-(\d+)"/g)].map((m) => Number(m[1]));
    assert.deepEqual(ids2, [...ids2].sort((a, b) => b - a));
    assert.doesNotMatch(h, /class="recent-sec"|id="cards"/);
  }
  assert.equal(EN.overviewH, 'Search, counts and status balance');
  assert.equal(FR.overviewH, 'Recherche, décomptes et équilibre des statuts');
  assert.equal(EN.byTopic, 'By topic');
  assert.equal(EN.byCountry, 'By country');
  assert.equal(FR.byTopic, 'Par thème');
  assert.equal(FR.byCountry, 'Par pays');
});

test('v4 §4.2, §4.3: the home grid, the overview block, one-column cards of one height', () => {
  assert.match(CSS, /@media \(min-width: 1024px\) \{[^@]*\.home-grid \{ display: grid; grid-template-columns: minmax\(0, 2fr\) minmax\(0, 1fr\); grid-template-areas: "head side" "first side" "rest side"; grid-template-rows: auto auto 1fr; gap: var\(--s5\) var\(--s6\); \}/);
  assert.match(CSS, /\.overview > summary \{[^}]*min-height: var\(--target\);/);
  assert.match(CSS, /\.overview \.filters \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(CSS, /\.cards \{[^}]*grid-template-columns: minmax\(0, 1fr\);[^}]*grid-auto-rows: 1fr;/);
  assert.doesNotMatch(CSS, /\.cards \{ grid-template-columns: repeat\(3/);
  // The 3 / 7 / 2 balance row never applies inside the overview (the only place it was used).
  assert.doesNotMatch(CSS, /\.brows-ratio \.brow \{ grid-template-columns: minmax\(0, 3fr\)/);
  // views.js: both card lists, and the overview opened on a wide screen.
  assert.ok(VIEWS.includes("'.cards > li'"));
  assert.ok(VIEWS.includes("'(min-width: 1024px)'"));
});

test('v4 §5.1, §5.2: --edge back (light #85827A, dark #6A6A67) on every control border; 44 px targets', () => {
  const block = (re) => Object.fromEntries([...CSS.match(re)[1].matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().toLowerCase()]));
  const light = block(/:root \{([\s\S]*?)\n\}/);
  assert.equal(light.edge, '#85827a');
  assert.equal(light.rule, '#979490');
  assert.equal(light.target, '44px');
  assert.equal(block(/:root:not\(\[data-theme="light"\]\) \{([\s\S]*?)\}/).edge, '#6a6a67');
  assert.equal(block(/:root\[data-theme="dark"\] \{([\s\S]*?)\}/).edge, '#6a6a67');
  for (const sel of ['.ctl {', 'input, select {', '.group-by button {', '.fbtn, .chip-btn, .chips a {']) {
    const rule = CSS.slice(CSS.indexOf(sel));
    assert.match(rule.slice(0, rule.indexOf('}')), /border: 1px solid var\(--edge\)/, sel);
  }
  assert.match(CSS, /\.ctl, \.back \{ display: inline-flex; align-items: center; justify-content: center;\s*min-height: var\(--target\); min-width: var\(--target\); \}/);
  assert.match(CSS, /\.back \{[^}]*padding: 0 var\(--s2\); margin-left: calc\(-1 \* var\(--s2\)\);/);
  assert.match(CSS, /\.head-brand \{[^}]*align-items: center;/);
});

test('v4 §7: the header link reads "Corrections →" on every page, both languages', () => {
  let n = 0;
  for (const [p, h] of html()) {
    if (!h.includes('<div class="head-2">')) continue;
    n++;
    assert.match(h, /<div class="head-2">\s*<p>[^]*?<\/p>\s*<a href="[^"]*corrections\/">Corrections →<\/a>/, p);
  }
  assert.ok(n > 50);
  for (const [p, h] of html()) assert.doesNotMatch(h, /Change log|Journal →/, p);
});

test('v4 §6.1: the person scope line sits in the name row, before the meta line', () => {
  assert.equal(EN.coverageDocs(5, 3, 'A, B, C', 'Group Party'), 'Covers only these 5 items, from 3 documents (A, B, C), not everything Group Party has said.');
  assert.equal(EN.coverageDocs(1, 1, 'A', 'Jane'), 'Covers only this item, from 1 document (A), not everything Jane has said.');
  assert.equal(EN.coverageDocs(2, 1, 'A', 'Jane'), 'Covers only these 2 items, from 1 document (A), not everything Jane has said.');
  assert.equal(FR.coverageDocs(5, 3, 'A, B, C', 'Group Party'), `Ne couvre que ces 5${NB}éléments, tirés de 3${NB}documents (A, B, C), et non tout ce que Group Party a dit.`);
  assert.equal(FR.coverageDocs(1, 1, 'A', 'Emmanuel Macron'), 'Ne couvre que cet élément, tiré d’un document (A), et non tout ce qu’Emmanuel Macron a dit.');
  assert.equal(FR.coverageDocs(2, 1, 'A', 'Jane'), `Ne couvre que ces 2${NB}éléments, tirés d’un document (A), et non tout ce que Jane a dit.`);
  for (const lang of ['en', 'fr']) {
    const h = page(`${lang}/subject/1-test-subject/index.html`);
    assert.match(h, /<div class="name-row"><h1 id="h-name">Test Subject<\/h1><p class="scope">[^]*?<\/p><\/div>\s*<p class="muted">/);
  }
  assert.match(CSS, /\.name-row \{ display: flex; flex-wrap: wrap; align-items: baseline; gap: var\(--s1\) var\(--s4\); \}/);
});

test('v4 §6.2: the topic sub-line says what the bar length means', () => {
  assert.equal(EN.countsOrderShort(['A', 'B']), 'Bar length = number of items. Order of counts: A · B.');
  assert.equal(FR.countsOrderShort(['A', 'B']), `Longueur de la barre = nombre d’éléments. Ordre${NB}: A · B.`);
  assert.ok(page('en/topic/energy/index.html').includes('<p class="muted">Bar length = number of items. Order of counts: Unverifiable'));
});

test('v4 §6.3: method contents and headings are reader questions; anchors unchanged', () => {
  const Q = {
    en: [['recorded', 'What gets recorded?'], ['verifiability', 'Can every statement be checked?'], ['deadlines', 'When is a promise or prediction due?'],
      ['verdicts', 'What does each verdict mean?'], ['sources', 'What counts as evidence?'], ['archive', 'What if a source disappears?'],
      ['jury', 'Who decides a verdict?'], ['corrections', 'How are errors corrected?'], ['versions', 'Has this method changed?']],
    fr: [['recensement', `Qu’est-ce qui est enregistré${NB}?`], ['verifiabilite', `Toute déclaration peut-elle être vérifiée${NB}?`],
      ['echeances', `Quand une promesse ou une prévision arrive-t-elle à échéance${NB}?`], ['verdicts', `Que signifie chaque verdict${NB}?`],
      ['preuves', `Qu’est-ce qui compte comme preuve${NB}?`], ['copies', `Et si une source disparaît${NB}?`], ['jury', `Qui décide d’un verdict${NB}?`],
      ['corrections-retraits', `Comment les erreurs sont-elles corrigées${NB}?`], ['versions', `Cette méthode a-t-elle changé${NB}?`]],
  };
  for (const lang of ['en', 'fr']) {
    const h = page(`${lang}/method/index.html`).replaceAll('&nbsp;', NB);
    const toc = [...between(h, '<nav ', '</nav>').matchAll(/<li><a href="#([^"]+)">([^<]+)<\/a><\/li>/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(toc, Q[lang]);
    const heads = [...h.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(heads, Q[lang]);
  }
  assert.ok(page('en/method/index.html').includes('“Inferred deadline: end of term”'));
  assert.doesNotMatch(page('en/method/index.html'), /Deadline inferred/);
});
