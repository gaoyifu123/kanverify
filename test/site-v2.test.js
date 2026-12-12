// Site v2 (design/site-v2.md, section 1 (a)): the acceptance checks of §6 that a program can run, on the fixture
// of test/site-fixture.js. Each test names its check. Checks 17 and 18 (width, zoom, targets) need a browser; this file
// checks only what the stylesheet must say for them.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { buildSite, forTests, SITE_LABELS } from '../src/site.js';
import { siteV2Fixture } from './site-fixture.js';

const VERDICTS = ['unverifiable', 'pending', 'to_evaluate', 'came_true', 'partly_came_true', 'not_came_true'];
const CSS = readFileSync(new URL('../src/site-assets/site.css', import.meta.url), 'utf8');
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
const mainOf = (h) => h.slice(h.indexOf('<main'), h.indexOf('</main>'));
/** The opening tag of the element with this id (or first match of a pattern). */
const tagOf = (h, re) => (h.match(re) || [null])[0];

before(() => {
  ({ db, ids } = siteV2Fixture());
  out = mkdtempSync(join(tmpdir(), 'kv-site-v2-'));
  rmSync(out, { recursive: true });
  buildSite(db, out, { today: '2026-12-08' });
  walk(out);
});

after(() => {
  rmSync(out, { recursive: true, force: true });
  db.close();
});

test('check 1: no request to another server', () => {
  for (const [p, content] of files) {
    assert.doesNotMatch(content, /fonts\.googleapis|cdn\.tailwindcss|@import|<script src="http|<link[^>]+href="http/, p);
  }
  // site-v3 G4: the select arrow is an inline data: image, the only url() in the sheet; nothing is fetched.
  assert.doesNotMatch(CSS, /url\((?!"data:image\/svg\+xml,)/);
});

test('check 2: two sizes and two weights in site.css', () => {
  const sizes = [...CSS.matchAll(/font-size:\s*([^;}]+)/g)].map((m) => m[1].trim());
  assert.ok(sizes.length > 0);
  for (const s of sizes) assert.ok(['var(--text)', 'var(--large)', '0.94em'].includes(s), s);
  for (const [, w] of CSS.matchAll(/font-weight:\s*([^;}]+)/g)) assert.ok(['400', '600'].includes(w.trim()), w);
  for (const [, f] of CSS.matchAll(/(?<![-\w])font:\s*([^;}]+)/g)) assert.equal(f.trim(), 'inherit');
});

test('check 3 (site-v3 H3, founder Q1; v4 §1 words): three counters, Logged = Reviewed + Awaiting review; six counts where they remain, fixed order', () => {
  const three = (h) => ['logged', 'verified', 'to-verify'].map((k) => Number(h.match(new RegExp(`data-count="${k}"><span class="n">(\\d+)</span>`))[1]));
  let pages = 0;
  for (const [p, h] of html()) {
    if (!h.includes('class="counters"')) continue;
    pages++;
    const [logged, verified, toVerify] = three(h);
    assert.equal(logged, verified + toVerify, p);
    for (const [legend, ...groups] of h.matchAll(/<div class="legend">(<div class="legend-g">[\s\S]*?<\/div>)(<div class="legend-g">[\s\S]*?<\/div>)?<\/div>/g)) {
      const order = (g) => [...(g || '').matchAll(/data-v="([a-z_]+)"/g)].map((m) => m[1]);
      if (groups[1]) {
        // H22 (founder 2026-12-08): left group = To be verified, right group = Verified, as the counters split.
        assert.deepEqual(order(groups[0]), ['pending', 'to_evaluate'], p);
        assert.deepEqual(order(groups[1]), ['came_true', 'partly_came_true', 'not_came_true', 'unverifiable'], p);
      } else {
        assert.deepEqual(order(legend), VERDICTS, p); // Topic: one row of six, fixed order
      }
    }
    // Every balance row: left + right = that row's Logged (H11, H22, P4); a topic row's six counts add up to its items (T4).
    for (const [row] of h.matchAll(/<li class="brow"[^>]*>[\s\S]*?<\/li>/g)) {
      const shown = row.match(/<span class="ctext"><span aria-hidden="true">([^<]+)<\/span><span class="visually-hidden">([^<]+)<\/span>/);
      const six = [...shown[2].matchAll(/ (\d+)(?:,|$)/g)].map((m) => Number(m[1]));
      assert.equal(six.length, 6, p);
      const logged = six.reduce((a, b) => a + b, 0);
      const ratio = shown[1].match(/^(\d+) \/ (\d+)$/);
      if (ratio) {
        assert.equal(Number(ratio[1]) + Number(ratio[2]), logged, `${p}: ${shown[1]}`);
        // Left = Pending + To be assessed (the hidden sentence is in VERDICTS order).
        assert.equal(Number(ratio[1]), six[1] + six[2], `${p}: ${shown[1]}`);
      } else {
        assert.match(shown[1], /^\d+ · \d+ · \d+ · \d+ · \d+ · \d+$/, p);
        assert.equal(logged, Number(row.match(/data-items="(\d+)"/)[1]), p);
      }
    }
  }
  assert.equal(pages, 2 * (1 + 3 + 20)); // Home, three people, twenty topics, both languages
  // The definitions: Verified = came true + partly + did not + unverifiable; To be verified = pending + to be assessed.
  const def = (items) => [items.length, items.filter((i) => ['came_true', 'partly_came_true', 'not_came_true', 'unverifiable'].includes(i.verdict)).length,
    items.filter((i) => ['pending', 'to_evaluate'].includes(i.verdict)).length];
  for (const lang of ['en', 'fr']) assert.deepEqual(three(page(`${lang}/index.html`)), def(JSON.parse(page(`${lang}/index.json`)).items));
  assert.deepEqual(three(page('en/index.html')), [7, 5, 2]);
  assert.match(page('fr/index.html'), /<span>Enregistrées<\/span>[\s\S]*?<span>Examinées<\/span>[\s\S]*?<span>À examiner<\/span>/); // v4 §1
  // Unverifiable counts as verified: the fixture has none, so one item is changed in memory.
  const { model, homePage } = forTests;
  const m = model(db);
  m.items.find((x) => x.id === ids.pending).verdict = 'unverifiable';
  assert.deepEqual(three(homePage('en', m)), [7, 6, 1]);
  // Person filter buttons: six, fixed order, a zero is disabled.
  const vf = page('en/subject/1-test-subject/index.html').match(/<div class="vfilters"[^>]*>([\s\S]*?)<\/div>/)[1];
  assert.deepEqual([...vf.matchAll(/class="fbtn" data-verdict="([a-z_]+)"/g)].map((m) => m[1]), VERDICTS);
  assert.match(vf, /data-verdict="unverifiable" aria-pressed="false" disabled>/);
  assert.match(vf, /data-verdict="came_true" aria-pressed="false">/);
});

test('check 4: "verified" appears only in the words Stitch gives it (site-v3 H3, H8, H14, P4)', () => {
  const allowed = ['en', 'fr'].flatMap((l) => ['cVerified', 'cToVerify', 'balanceSubTopic', 'balanceSubCountry', 'balanceSubPerson', 'recentSub'].map((k) => SITE_LABELS[l][k]));
  for (const [p, content] of files) {
    if (p.includes('/method/')) continue; // method text is the designer's content, unchanged (B3)
    let rest = content.split('data-count="verified"').join('');
    for (const a of allowed) rest = rest.split(a).join('');
    assert.doesNotMatch(rest, /verified|vérifié/i, p);
  }
});

test('check 5: no percentage or threshold from the templates', () => {
  for (const [p, h] of html()) {
    if (p.includes('/method/')) continue; // recorded method text (B3)
    const text = h.replace(/ style="[^"]*"/g, '').replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /%/, p);
  }
});

test('check 6: a verdict never alone on a card or a row', () => {
  for (const [p, h] of html()) {
    const elements = [...h.matchAll(/<a class="card"[\s\S]*?<\/a><\/li>/g), ...h.matchAll(/<summary>[\s\S]*?<\/summary>/g)].map((m) => m[0]);
    for (const el of elements) {
      const at = el.indexOf('class="vtag"');
      if (at < 0) continue;
      const after = el.slice(at);
      assert.ok(/class="(card|row)-summary"/.test(after) || /<span>(Deadline|Échéance) /.test(after), `${p}: ${el.slice(0, 120)}`);
    }
  }
});

test('decision 0040: no page says how a verdict was confirmed; an entry published by majority reads exactly like any other', () => {
  const { model, homePage, subjectPage, topicPage, claimPage } = forTests;
  const said = /by a person|par une personne|relue|reviewed|Human editor|Éditeur humain|jury’s majority|majorité du jury|class="review"/i;
  // Decision 0042: "Reviewed" names a count (v4 §1). Only the exact counter cell and the exact note and sub-line
  // sentences are taken out before the check; the bare word anywhere else still fails it.
  const sentences = ['en', 'fr'].flatMap((l) => ['countsNote', 'balanceSubTopic', 'balanceSubCountry', 'balanceSubPerson'].map((k) => SITE_LABELS[l][k]));
  const cell = new RegExp(`<div class="counter" data-count="verified"><span class="n">\\d+</span><span>(${SITE_LABELS.en.cVerified}|${SITE_LABELS.fr.cVerified})</span></div>`, 'g');
  for (const [p, h] of html()) assert.doesNotMatch(sentences.reduce((rest, a) => rest.split(a).join(''), h.replace(cell, '')), said, p);
  assert.match('<p>Reviewed by a person</p>', said); // the bare word is still caught
  for (const lang of ['en', 'fr']) {
    assert.ok(page(`${lang}/claim/${ids.came2}/index.html`).includes(`<p class="jury-line">${lang === 'en' ? 'Published on ' : 'Publié le '}`));
    const pages = (m) => {
      const claim = m.claims.get(ids.partly3);
      const it = m.items.find((x) => x.id === ids.partly3);
      return [homePage(lang, m), subjectPage(lang, m, m.subjects.get(it.s)), topicPage(lang, m, 'health'), claimPage(lang, m, claim)];
    };
    const before = pages(model(db));
    const m = model(db);
    m.claims.get(ids.partly3).current.reviewed = false;
    assert.deepEqual(pages(m), before, lang);
  }
});

test('check 8 (site-v3 I5, I6; v4 §3.1 words): juries of 2, 3 and 4 members; one line when the jury voted as one; the tally when divided; each vote written', () => {
  const jury = (id, lang = 'en') => page(`${lang}/claim/${id}/index.html`).match(/<div class="jury">([\s\S]*?<p class="jury-line">[^<]*<\/p>)/)[1];
  assert.match(jury(ids.came2), /<span class="jury-h">Model opinions<\/span>[\s\S]*<span class="muted">2 \/ 2 Came true<\/span>/);
  assert.match(jury(ids.partly3), /Model opinions: 2 of 3 say Partly came true/);
  assert.match(jury(ids.partly3), /<li data-v="not_came_true" class="dissent">[\s\S]*?<span>Mistral AI<\/span><svg class="swatch"[\s\S]*?<\/svg><span class="visually-hidden">: Did not come true<\/span>/);
  assert.match(jury(ids.came4), /Model opinions: 3 of 4 say Came true/);
  assert.equal((jury(ids.came4).match(/<li data-v=/g) || []).length, 4);
  // A verdict other than the jury's, which voted as one: the jury's own line, then only the date (decision 0040).
  assert.doesNotMatch(jury(ids.changed), /jury-tally/);
  assert.match(jury(ids.changed), /2 \/ 2 Came true/);
  assert.match(jury(ids.changed), /<p class="jury-line">Published on [^<]+\.<\/p>$/);
  assert.match(jury(ids.came4, 'fr'), /Avis des modèles\u202f: 3 sur 4 disent Réalisée/); // G15, v4 §3.1 (NNB)
});

test('check 9 (site-v3 I3): on /en/, a French quote shows Translation first and "Original (French)" under it, never in a closed <details>', () => {
  const h = page(`en/claim/${ids.came2}/index.html`);
  const head = h.slice(h.indexOf('<section class="item-head"'), h.indexOf('<div class="item-grid">'));
  assert.ok(head.indexOf('<span class="label">Translation</span>') < head.indexOf('<span class="label">Original (French)</span>'));
  assert.doesNotMatch(head, /<details/);
  // Same language: the original alone, labelled.
  assert.ok(page(`en/claim/${ids.came4}/index.html`).includes('<div class="quote-block"><div class="q-group"><span class="label">Original (English)</span><blockquote class="quote" lang="en"><p>We will build ten wind farms.</p></blockquote></div></div>'));
  assert.ok(page(`fr/claim/${ids.came4}/index.html`).includes('<div class="q-group"><span class="label">Original (anglais)</span><blockquote class="quote" lang="en"><p>We will build ten wind farms.</p></blockquote></div>'));
});

test('check 10 (site-v3 S1, S4): what is missing opens To be assessed, its summary under it; Pending always has a Summary', () => {
  for (const [lang, missing, summary] of [['en', 'What is missing', 'Summary'], ['fr', 'Ce qui manque', 'Résumé']]) {
    const h = page(`${lang}/claim/${ids.toEvaluate}/index.html`);
    const left = h.slice(h.indexOf('<div class="item-main">'), h.indexOf('<section class="item-sec based">'));
    assert.match(left, new RegExp(`^<div class="item-main">\\s*<section class="item-sec"><h2 class="serif-h">${missing}</h2><p>[^<]+</p>(<p class="muted">[^<]+</p>)?</section>`));
    assert.doesNotMatch(left, new RegExp(`>${summary}<|<details`));
    // Pending without a summary: our method's meaning of Pending, never Stitch's invented sentence.
    const p = page(`${lang}/claim/${ids.pending}/index.html`);
    assert.ok(p.includes(`<h2 class="serif-h">${summary}</h2><p>${SITE_LABELS[lang].pendingMeaning}</p>`));
    assert.doesNotMatch(p, /Verification will begin/);
  }
  // The pending card shows its due phrase as its reason (v4 §2.2).
  assert.match(page('en/index.html'), new RegExp(`<li id="c-${ids.pending}"[\\s\\S]*?<span class="card-summary">Inferred deadline: end of term, <time datetime="2030-05-13">13\\u00a0May 2030</time></span>`));
});

test('check 11 (site-v3 I10): the chain is one column per step from 400 px (a vertical list below, see site-v4.test.js), and its text wraps', () => {
  assert.doesNotMatch(CSS, /\.step-[lxd][^{]*\{[^}]*(white-space: nowrap|text-overflow)/);
  for (const [p, h] of html()) {
    for (const [, n, list] of h.matchAll(/<ol class="chain" style="grid-template-columns:repeat\((\d+), minmax\(0, 1fr\)\)">([\s\S]*?)<\/ol>/g)) {
      assert.equal((list.match(/<li[ >]/g) || []).length, Number(n), p);
    }
  }
});

test('check 12: anchors kept, and the withdrawn page reaches its Corrections entry', () => {
  for (const lang of ['en', 'fr']) {
    const item = page(`${lang}/claim/${ids.came2}/index.html`);
    // The anchors stay on Full record and the rules box; the chain and jury links to them are gone (site-v3 I7, I10).
    for (const id of [`src-${ids.came2}`, `ev-${ids.came2}-1`, `decided-${ids.came2}`]) assert.ok(item.includes(`id="${id}"`), id);
    assert.ok(page(`${lang}/index.html`).includes(`id="c-${ids.came2}"`));
    assert.ok(page(`${lang}/subject/1-test-subject/index.html`).includes(`id="r-${ids.came2}"`));
    const corrections = page(`${lang}/corrections/index.html`);
    const entries = new Set([...corrections.matchAll(/<li id="entry-(\d+)">/g)].map((m) => m[1]));
    assert.equal(entries.size, 2); // the correction and the withdrawal
    for (const id of [ids.corrected, ids.withdrawn]) {
      for (const [, e] of page(`${lang}/claim/${id}/index.html`).matchAll(/corrections\/#entry-(\d+)"/g)) assert.ok(entries.has(e), `${lang} ${id} → ${e}`);
    }
    // site-v3 C3: one sentence for a change of verdict.
    const sentence = lang === 'en' ? 'Verdict changed from Came true to Did not come true.' : 'Verdict modifié de Réalisée en Non réalisée.';
    assert.ok(corrections.includes(`<a href="../../${lang}/claim/${ids.corrected}/">${SITE_LABELS[lang].itemNo(ids.corrected)}</a><p>${sentence}</p>`));
  }
});

test('check 13 (site-v3 W1–W4): the withdrawn page shows the number, notice, date, note and the Corrections link only', () => {
  const m = mainOf(page(`en/claim/${ids.withdrawn}/index.html`));
  assert.ok(m.includes(`Item ${ids.withdrawn} · Withdrawn`));
  assert.ok(m.includes('<h1>This item has been withdrawn from the archive.</h1>'));
  assert.ok(m.includes('<p class="note">Quoted from a draft that was never published.</p>'));
  assert.match(m, /<a class="strong" href="\.\.\/\.\.\/\.\.\/en\/corrections\/#entry-\d+">Corrections →<\/a>/);
  assert.doesNotMatch(m, /class="(verdict|vtag|quote-block|chain|jury)"|Nous ferons|We will do/);
});

test('check 14 (site-v3 H4, H5, H6, P5, P7, T3, P13, T8): every page is complete without JavaScript; filters always show; the first row is open', () => {
  for (const lang of ['en', 'fr']) {
    const home = page(`${lang}/index.html`);
    assert.equal((home.match(/<li id="c-\d+"[^>]*>/g) || []).filter((t) => !t.endsWith(' hidden>')).length, 6);
    assert.doesNotMatch(tagOf(home, /<form class="filters"[^>]*>/), / hidden/);
    assert.doesNotMatch(tagOf(home, /<div class="group-by"[^>]*>/), / hidden/);
    assert.doesNotMatch(tagOf(home, /<div data-grouping="domain"[^>]*>/), /hidden/);
    assert.match(tagOf(home, /<div data-grouping="country"[^>]*>/), / hidden/);
    assert.match(tagOf(home, /<p [^>]*id="shown"[^>]*>/), /class="visually-hidden"/);
    const person = page(`${lang}/subject/2-parti-exemple/index.html`);
    assert.doesNotMatch(tagOf(person, /<div class="vfilters"[^>]*>/), / hidden/);
    assert.doesNotMatch(tagOf(person, /<section class="tfilters"[^>]*>/), / hidden/);
    assert.equal((person.match(/<details class="row"/g) || []).length, 3);
    assert.equal((person.match(/<details class="row" id="r-\d+" open>/g) || []).length, 1);
    assert.doesNotMatch(person, /<li data-verdict="[^"]+"[^>]* hidden/);
    const topic = page(`${lang}/topic/health/index.html`);
    assert.doesNotMatch(tagOf(topic, /<div class="controls"[^>]*>/), / hidden/);
    assert.equal((topic.match(/<details class="row"/g) || []).length, 2);
    assert.equal((topic.match(/<details class="row" id="r-\d+" open>/g) || []).length, 1);
    assert.doesNotMatch(topic, /<li [^>]*hidden/);
  }
  assert.match(CSS, /\[hidden\] \{ display: none !important; \}/);
});

test('check 16: contrast pairs in both themes; verdict hues and --pat-ink are not redefined in dark; lines in --rule, control borders in --edge (site-v3 G10, v4 §5.1)', () => {
  const block = (re) => Object.fromEntries([...CSS.match(re)[1].matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
  const light = block(/:root \{([\s\S]*?)\n\}/);
  const darkMedia = block(/:root:not\(\[data-theme="light"\]\) \{([\s\S]*?)\}/);
  const darkForced = block(/:root\[data-theme="dark"\] \{([\s\S]*?)\}/);
  assert.deepEqual(darkMedia, darkForced, 'the two dark blocks are the same');
  for (const k of Object.keys(darkMedia)) assert.ok(!k.startsWith('v-') && k !== 'pat-ink', k);
  // v4 §5.1: a control's border reaches 3 : 1 on the page and on the surface, both themes (WCAG 1.4.11).
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const [name, t] of [['light', light], ['dark', { ...light, ...darkMedia }]]) {
    for (const fg of ['ink', 'ink-2', 'accent']) for (const bg of ['bg', 'surface']) assert.ok(ratio(t[fg], t[bg]) >= 4.5, `${name} ${fg} on ${bg}`);
    assert.ok(ratio(t['on-accent'], t.accent) >= 4.5, `${name} on-accent`);
    for (const bg of ['bg', 'surface']) assert.ok(ratio(t.edge, t[bg]) >= 3, `${name} edge on ${bg}`);
    for (const v of VERDICTS) assert.ok(ratio(t['pat-ink'], t[`v-${v}`]) >= 4.5, `${name} chip text on ${v}`);
  }
  // G10 (Stitch's outline) for every line; v4 §5.1 (decision 0042): --edge back for the border of a control.
  assert.equal(light.rule, '#979490');
  assert.equal(darkMedia.rule, '#6a6a67');
  assert.equal(light.edge, '#85827a');
  assert.equal(darkMedia.edge, '#6a6a67');
});

test('checks 17 and 18 (stylesheet part): no fixed widths that force a scroll; controls sized by padding (site-v3 G4), header controls 44 px (v4 §5.2); focus ring', () => {
  assert.doesNotMatch(CSS.replace(/min-width: \d+px\)/g, ''), /(?<!max-|min-)width:\s*\d{3,}px/);
  assert.match(CSS, /--target: 44px;/);
  assert.match(CSS, /\.ctl, \.back \{[^}]*min-height: var\(--target\); min-width: var\(--target\);/);
  for (const sel of ['.ctl', 'input, select', '.group-by button', '.fbtn, .chip-btn, .chips a']) {
    const rule = CSS.slice(CSS.indexOf(`${sel} {`));
    assert.match(rule.slice(0, rule.indexOf('}')), /padding: var\(--s1\) var\(--s2\)/, sel);
  }
  assert.match(CSS, /:focus-visible[^{]*\{\s*outline: 2px solid var\(--accent\); outline-offset: 2px;/);
  assert.match(CSS, /\.table-scroll \{ overflow-x: auto;/);
});

test('check 19: every label in both languages; /fr/ pages show no English label', () => {
  const keys = (o, prefix = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`])).sort();
  assert.deepEqual(keys(SITE_LABELS.fr), keys(SITE_LABELS.en));
  for (const k of ['updatedOn', 'added', 'correctionsArrow', 'quietNote', 'countsAria', 'balance', 'balanceSub', 'groupBy', 'byTopic', 'byCountry',
    'recent', 'recentSub', 'search', 'searchHint', 'kindLabel', 'allKinds', 'allTopics', 'shownOf', 'clearFilters', 'saidOn',
    'filterVerdict', 'filterTopic', 'allN', 'barsHeading', 'countsOrder', 'itemsOnTopic', 'summaryH',
    'dueStated', 'dueInferred', 'dueNone', 'countsNote', 'overviewH', 'juryTally', 'chainSaid', 'chainPublished', 'chainStated', 'chainInferred', 'chainDue', 'chainEndOfTerm', 'juryDate',
    'mShort', 'otherLangName']) {
    for (const lang of ['en', 'fr']) assert.ok(Object.hasOwn(SITE_LABELS[lang], k), `${lang} ${k}`);
  }
  const en = SITE_LABELS.en;
  const fr = SITE_LABELS.fr;
  const english = [];
  const collect = (a, b) => {
    for (const k of Object.keys(a)) {
      if (typeof a[k] === 'string' && a[k] !== b[k] && a[k].length > 3) english.push(a[k]);
      else if (a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) collect(a[k], b[k]);
    }
  };
  collect(en, fr);
  for (const [p, h] of html()) {
    if (!p.startsWith('fr/')) continue;
    const text = mainOf(h).replace(/<[^>]*lang="en"[^>]*>[^<]*/g, ''); // quoted English words are content
    for (const label of english) assert.ok(!text.includes(`>${label}<`), `${p}: "${label}"`);
  }
});

test('header (site-v3 G1–G6, v4 §7) and footer (G9, R1): date and new items, Corrections link, quiet line with the Method link', () => {
  for (const lang of ['en', 'fr']) {
    const L = SITE_LABELS[lang];
    const h = page(`${lang}/index.html`);
    const newest = db.prepare('SELECT max(substr(confirmed_at, 1, 10)) AS d FROM publications').get().d;
    assert.match(h, new RegExp(`<div class="head-2">\\s*<p><time datetime="${newest}">[^<]+</time> · \\${L.addedShort(7)}</p>\\s*<a href="\\.\\./${lang}/corrections/">${L.correctionsArrow}</a>`));
    assert.ok(h.includes(`<p class="quiet">${L.quietNote} <a href="../${lang}/method/">${L.method}</a></p>`));
    assert.doesNotMatch(h, /site-nav|foot-links/); // G1, G9: no header nav, no footer link row
    assert.doesNotMatch(h, /class="back"/); // G1: no "← Home" on Home
    assert.ok(page(`${lang}/topic/health/index.html`).includes(`<a class="back" href="../../../${lang}/">${L.backHome}</a>`));
    // The language link names the other language and looks like Stitch's control (G2).
    const other = lang === 'en' ? 'fr' : 'en';
    assert.ok(h.includes(`<a class="ctl lang" href="../${other}/" hreflang="${other}" lang="${other}"><span aria-hidden="true">${other.toUpperCase()}</span><span class="visually-hidden">${L.otherLangName}</span></a>`));
    // G3: the theme button names the theme it switches to.
    assert.ok(h.includes(`data-label-dark="${L.themeDark}" data-label-light="${L.themeLight}" hidden>${L.themeDark}</button>`));
    // Method page: built without the model, so no date; "Corrections →" (G6).
    assert.match(page(`${lang}/method/index.html`), /<div class="head-2">\s*<p><\/p>\s*<a href="\.\.\/\.\.\/[a-z]+\/corrections\/">Corrections →<\/a>/);
  }
  assert.doesNotMatch(page('index.html'), /site-footer|quiet/);
});

test('home: recent order, balance rows by topic and by country on one scale each', () => {
  const h = page('en/index.html');
  // All first published the same day: id descending. A corrected item keeps its first date.
  const order = [...h.matchAll(/<li id="c-(\d+)"/g)].map((m) => Number(m[1]));
  assert.deepEqual(order, [...order].sort((a, b) => b - a));
  const domain = h.match(/<div data-grouping="domain">([\s\S]*?)<\/div>/)[1];
  assert.deepEqual([...domain.matchAll(/<span class="blabel"><a [^>]+>([^<]+)<\/a>/g)].map((m) => m[1]), ['Energy', 'Health', 'Housing', 'Tax', 'Transport']);
  const country = h.match(/<div data-grouping="country"[^>]*>([\s\S]*?)<\/div>/)[1];
  assert.deepEqual([...country.matchAll(/<span class="blabel">([^<]+)<\/span>/g)].map((m) => m[1]), ['Canada', 'France']);
  // France: 1 to be assessed left; came true 1, partly 1, not 2 right → S = 4 for the country chart.
  assert.ok(country.includes('<span class="seg pat-not_came_true" style="width:50%"></span>'));
  // Segments sit in fixed halves (H22, founder 2026-12-08): left Pending, To be assessed; right Came true, Partly,
  // Did not, Unverifiable. One item set to Unverifiable in memory shows on the right.
  const { model, homePage } = forTests;
  const m = model(db);
  m.items.find((x) => x.id === ids.pending).verdict = 'unverifiable';
  const h2 = homePage('en', m);
  assert.ok(h2.includes('pat-unverifiable'));
  for (const doc of [h, h2]) {
    for (const [, left, right] of doc.matchAll(/<span class="half half-l">(.*?)<\/span><span class="half half-r">(.*?)<\/span><\/span>/g)) {
      assert.doesNotMatch(left, /pat-(came_true|partly_came_true|not_came_true|unverifiable)/);
      assert.doesNotMatch(right, /pat-(pending|to_evaluate)/);
    }
  }
  assert.match(h2, /<span class="half half-r">[^]*?pat-unverifiable/);
});

test('topic (site-v3 T1–T6): title block, chips with the current one, bars on one scale, items heading', () => {
  const h = page('en/topic/energy/index.html');
  assert.match(h, /<h1 id="h-topic">Energy<\/h1><p class="muted">1 public figure · 2 items recorded across Canada<\/p>/);
  assert.match(h, /<a href="\.\.\/\.\.\/\.\.\/en\/topic\/energy\/" aria-current="page">Energy <span class="n">2<\/span><\/a>/);
  assert.doesNotMatch(h.match(/<ul class="chips">[\s\S]*?<\/ul>/)[0], /topic\/economy\//); // no chip for an empty topic
  assert.match(h, /<li class="brow" data-country="CA" data-items="2" data-i="0"><span class="blabel"><a [^>]+>Jane Example · Canada<\/a><\/span>/);
  assert.doesNotMatch(h, /No items on this topic/); // T5
  assert.match(h, /<h2 id="h-items" class="serif-h">Recorded items in Energy<\/h2>/);
  // An empty topic page still lists its own chip.
  assert.match(page('en/topic/economy/index.html'), /aria-current="page">Economy <span class="n">0<\/span>/);
});

test('language choice (site-v3 L1): the wordmark and the two links, no script', () => {
  const root = page('index.html');
  assert.match(root, /<main class="choose">\s*<h1 class="brand">KANVERIFY<\/h1>\s*<nav class="langs"/);
  assert.ok(root.includes('<a href="fr/" hreflang="fr" lang="fr">Français</a>') && root.includes('<a href="en/" hreflang="en" lang="en">English</a>'));
  assert.doesNotMatch(root, /<script|<p[ >]/);
});

// ------------------------------------------------------------ review findings (2026-12-08)

test('review F1: an open row lifts the line clamp on its quote and its summary (what is missing is never collapsed)', () => {
  const rule = CSS.match(/\.row\[open\] \.row-quote, \.row\[open\] \.row-translated, \.row\[open\] \.row-original, \.row\[open\] \.row-summary \{([^}]*)\}/);
  assert.ok(rule, 'a .row[open] rule for the quote and the summary');
  assert.match(rule[1], /display: block;/);
  assert.match(rule[1], /-webkit-line-clamp: none;/);
  assert.match(rule[1], /overflow: visible;/);
  // It comes after the clamps, so it wins at equal or higher specificity.
  for (const clamp of ['.card-translated, .card-original, .row-translated, .row-original {', '.card-summary, .row-summary {']) {
    assert.ok(CSS.indexOf(clamp) > 0, clamp);
    assert.ok(CSS.indexOf('.row[open] .row-summary') > CSS.indexOf(clamp), clamp);
  }
});

test('review F3: the jury table names each juror by maker mark and model name, never the provider code; no row for who confirmed (site-v3 I16, I17; decision 0040)', () => {
  for (const lang of ['en', 'fr']) {
    const h = page(`${lang}/claim/${ids.came4}/index.html`);
    const table = h.match(/<table>[\s\S]*?<\/table>/)[0];
    const jurors = [...table.matchAll(/<tr><td><span class="juror"><svg class="maker[^"]*"[^>]*aria-label="([^"]+)">[\s\S]*?<\/svg><span>([^<]+)<\/span><\/span><\/td>/g)].map((m) => `${m[1]} · ${m[2]}`);
    // The fixture's ids are made up ("anthropic-model"), so each falls back to the maker's name.
    assert.deepEqual(jurors, ['Anthropic · Anthropic', 'Google · Google', 'Mistral AI · Mistral AI', 'OpenAI · OpenAI']);
    const rows = [...table.matchAll(/<tr><td>(.*?)<\/td>/g)];
    assert.equal(rows.length, jurors.length, 'jurors only');
    assert.doesNotMatch(table, /<td>(mistral|anthropic|openai|gemini|claude|codex)<\/td>/);
  }
});

test('review F4: a Pending card with no deadline and no summary still has a reason line ("No deadline stated", v4 §2.1)', () => {
  // The ledger cannot hold this case today (a measurable claim needs a deadline; a vague or hedged one can only be
  // "unverifiable"), so the fixture's model is changed in memory.
  const { model, homePage } = forTests;
  for (const lang of ['en', 'fr']) {
    const m = model(db);
    const it = m.items.find((x) => x.id === ids.pending);
    it.deadline = null;
    it.basis = null;
    const h = homePage(lang, m);
    const at = h.indexOf(`<li id="c-${ids.pending}"`);
    const card = h.slice(at, h.indexOf('</li>', at));
    assert.ok(card.includes(`<span class="card-summary">${SITE_LABELS[lang].dueNone}</span>`), card);
  }
});
