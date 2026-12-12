// The private review page for the phone (decision 0037), and the command that applies the founder's answers.
//
//   node src/review-page.js --out <file.html> [--db <database>] [--log <actions.jsonl>] [--packs <dir>]... [--review <file>]
//     writes one self-contained HTML file from the desk's own data: the unanimous list, the split groups with their
//     samples, and per group a "publish rest by majority" button. No AI writes its content.
//   node src/review-page.js apply data/review-page/answers-<timestamp>.raw.txt [same options]
//     applies the answers saved on the page, each exactly as clicked, through the desk's functions on this machine. The
//     only input is the raw export of the artifact database's `answers` collection (the db_list output, saved verbatim
//     by the coordinator under data/review-page/): never answers typed or re-written by hand (Codex review of PR 1, P0).
//     Its sha256 and each document's updatedAt go into every log line the apply writes; the file is kept.
//
// The page holds only what a decision needs: speaker, quote, deadline, each juror's verdict and reason, source links.
// No database, evidence file or pack goes into it (principle 8). Answers are stored like the board's: collection
// `answers`, document id = item key, fields choice, text, at, plus the fingerprint of the item as the page showed it.
// An answer whose fingerprint no longer matches the item is not applied; the item comes back on the next page.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { openDatabase } from './db.js';
import { DEFAULT_LOG_PATH, DeskError, createDesk, defaultPackDirs, defaultReviewPath, localIso, readActions } from './desk.js';
import { LABELS } from './desk-view.js';
import { COMPANY } from './site-makers.js';
import { nameHtml } from './names.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const verdictName = (v) => LABELS.verdict[v] ?? v;
const chip = (v) => `<span class="verdict" data-v="${esc(v)}">${esc(verdictName(v))}</span>`;
const httpUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);

// Where the coordinator saves each raw export, verbatim; apply reads from here only, and never deletes.
export const DEFAULT_EXPORT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../data/review-page');
const EXPORT_NAME = /^answers-[A-Za-z0-9T:.+_-]+\.raw\.txt$/;

// The log lines that end an answer: once one carries the answer's id and click time, the answer is not applied again.
const DECISIONS = new Set(['confirm', 'send_back', 'hold_one_by_one']);

/** What the page shows of one queue item: nothing beyond what a decision needs. */
function itemData(db, desk, x) {
  const c = x.ws.claim;
  const subject = db.prepare('SELECT name, name_native, country FROM subjects WHERE id = ?').get(c.subject_id);
  const sources = [];
  const seen = new Set();
  const add = (id, role) => {
    if (seen.has(id)) return;
    seen.add(id);
    const s = desk.sourceRow(id);
    if (s) sources.push({ role, title: s.title, publisher: s.publisher ?? null, url: httpUrl(s.url) });
  };
  add(c.source_id, 'said in');
  if (c.second_source_id) add(c.second_source_id, 'also reported in'); // decision 0035: both outlets, for the founder to see
  for (const s of x.p?.pack.sources ?? []) add(s.source_id, 'evidence');
  return {
    id: x.id, claimId: x.claimId, speaker: subject?.name ?? `person #${c.subject_id}`, speakerNative: subject?.name_native ?? null, speakerCountry: subject?.country ?? null, role: c.speaker_role_en ?? null,
    quote: c.quote_original, lang: c.lang, translation: ['fr', 'en'].includes(c.lang) ? null : c.quote_en ?? null, deadline: c.deadline ?? null,
    votes: x.valid.map((v) => ({
      juror: `${COMPANY[v.vote.provider] ?? v.vote.provider}${v.vote.model ? ` (${v.vote.model})` : ''}`, verdict: v.vote.verdict,
      summary: v.vote.summary_en ?? v.vote.summary_fr ?? null, reasoning: v.vote.reasoning ?? null,
    })),
    sources,
  };
}

/**
 * The page's content from the desk's queue. Each answerable entry carries `fp`, the fingerprint an answer is checked
 * against: the round and the hash of what confirming would publish (the desk's `shown`), per choice for a split item.
 */
export function reviewPageData(desk, db, { now = new Date() } = {}) {
  const { items } = desk.verdictQueue();
  const { groups, oneByOne } = desk.splitGroups();
  const unanimous = items.filter((x) => x.oneClick).map((x) => ({
    ...itemData(db, desk, x), verdict: x.after.state.verdict.verdict, fp: { item: x.id, claim_id: x.claimId, round: x.round, shown: x.shown },
    published: { fr: x.after.state.verdict.summary_fr ?? null, en: x.after.state.verdict.summary_en ?? null },
  }));
  const member = (m) => ({
    ...itemData(db, desk, m.item),
    minority: m.minority.map((v) => ({ juror: COMPANY[v.provider] ?? v.provider, verdict: v.verdict, reasoning: v.reasoning ?? null, summary: v.summary_en ?? v.summary_fr ?? null })),
    choices: m.choices.map((c) => ({ verdict: c.verdict, canConfirm: c.canConfirm, why: c.canConfirm ? null : c.stops.join('; '), published: c.published })),
    published: m.majority.published,
    fp: {
      item: m.item.id, claim_id: m.item.claimId, round: m.item.round,
      shown: Object.fromEntries(m.choices.filter((c) => c.canConfirm).map((c) => [c.verdict, c.shown])),
    },
    line: { item: m.item.id, round: m.item.round, shown: m.majority.shown },
  });
  return {
    generated: localIso(now),
    unanimous,
    groups: groups.map((g) => ({
      id: g.id, batch: g.batch, majority: g.majority, minority: g.minority, agreed: g.agreed, needed: g.needed,
      samples: g.samples.map(member), rest: g.rest.map(member),
    })),
    oneByOne: oneByOne.map((o) => ({ id: o.item.id, claimId: o.item.claimId, ...speakerOf(itemData(db, desk, o.item)), quote: o.item.ws.claim.quote_original, lang: o.item.ws.claim.lang, why: o.why })),
  };
}

function itemDetails(x, { open = false } = {}) {
  const votes = x.votes.map((v) => `<li>${chip(v.verdict)} <b>${esc(v.juror)}</b>${v.summary ? `<br><span lang="en">${esc(v.summary)}</span>` : ''}${v.reasoning ? `<details><summary>Reason</summary><p>${esc(v.reasoning)}</p></details>` : ''}</li>`).join('');
  const sources = x.sources.map((s) => `<li>${esc(s.role)}: ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>` : esc(s.title)}${s.publisher ? ` <span class="muted">(${esc(s.publisher)})</span>` : ''}</li>`).join('');
  return `<details class="full"${open ? ' open' : ''}><summary>Quote, votes and sources</summary>
<p><b>${speakerHtml(x)}</b>${x.role ? ` <span class="muted">${esc(x.role)}</span>` : ''}</p>
<blockquote lang="${esc(x.lang)}">${esc(x.quote)}</blockquote>${x.translation ? `<p class="muted" lang="en">${esc(x.translation)}</p>` : ''}
<p>Deadline: ${esc(x.deadline ?? 'none')}</p>
<ul class="votes">${votes}</ul>
<ul class="sources">${sources}</ul>
</details>`;
}
const speakerOf = (x) => ({ speaker: x.speaker, speakerNative: x.speakerNative, speakerCountry: x.speakerCountry });
const speakerHtml = (x) => nameHtml(x.speaker, x.speakerNative, x.speakerCountry);
const headline = (x) => `<b>${speakerHtml(x)}</b> · <q lang="${esc(x.lang)}">${esc(x.quote.length > 160 ? `${x.quote.slice(0, 160).trimEnd()}…` : x.quote)}</q>`;
/** The summary that confirming would publish, exactly, in both languages (Fable review of PR 1, P2-3). */
const publishes = (label, t) => (t && (t.en || t.fr) ? `<div class="publishes"><p class="label">${esc(label)}</p><p lang="en">${esc(t.en ?? '')}</p><p lang="fr">${esc(t.fr ?? '')}</p></div>` : '');
const minorityLine = (x) => x.minority.map((v) => `<p class="minority">Minority, ${esc(v.juror)} (${esc(verdictName(v.verdict))}): ${esc(v.reasoning ?? v.summary ?? '')}</p>`).join('');

/** One self-contained HTML file (inline CSS and script, no external asset), mobile first, English interface. */
export function renderReviewPage(d) {
  const unanimous = d.unanimous.length ? `<section id="unanimous"><h2>Unanimous: ${d.unanimous.length}</h2>
<p class="muted">Every juror gave the same verdict and every check passes. Untick an item to review it one by one at the desk.</p>
<ul class="list">${d.unanimous.map((x) => `<li class="item" data-item="${esc(x.id)}"><label><input type="checkbox" data-unanimous="${esc(x.id)}" checked> ${headline(x)} · ${chip(x.verdict)}</label>${publishes('Published text', x.published)}${itemDetails(x)}<p class="status" data-status="${esc(x.id)}"></p></li>`).join('')}</ul>
<button type="button" class="primary" data-confirm-unanimous>Confirm ticked (<span data-n>${d.unanimous.length}</span>)</button></section>` : '';
  const sample = (g, x) => `<article class="item sample" data-item="${esc(x.id)}" data-sample-of="${esc(g.id)}">
${headline(x)}${minorityLine(x)}${x.choices.filter((c) => c.canConfirm).map((c) => publishes(c.verdict === g.majority ? 'If you agree with the majority, published' : `If you choose ${verdictName(c.verdict)}, published`, c.published)).join('')}${itemDetails(x, { open: true })}
<div class="choices">${x.choices.map((c) => `<button type="button" data-choice="${c.verdict === g.majority ? 'majority' : `verdict:${esc(c.verdict)}`}"${c.canConfirm ? '' : ` disabled title="${esc(c.why)}"`}>${c.verdict === g.majority ? 'Agree with majority: ' : 'Choose: '}${esc(verdictName(c.verdict))}</button>`).join('')}</div>
<label class="note">Note (needed to send back)<textarea data-text="${esc(x.id)}" rows="2"></textarea></label>
<div class="choices"><select data-reason="${esc(x.id)}" aria-label="Send back to"><option value="1">Evidence pack</option><option value="2" selected>Jury again</option><option value="3">The item itself</option><option value="4">Translation</option></select><button type="button" data-choice="send_back">Send back</button></div>
<p class="status" data-status="${esc(x.id)}"></p></article>`;
  const group = (g) => `<section class="group" data-group="${esc(g.id)}">
<h2>${chip(g.majority)} by majority, minority ${g.minority.map(chip).join(' ')}</h2>
<p class="muted">${esc(g.batch.replace(/^pack:/, ''))} · ${g.samples.length + g.rest.length + g.agreed} item(s). Samples confirmed at the desk with the majority: ${g.agreed} of ${g.needed}.</p>
${g.samples.length ? `<h3>Review these ${g.samples.length}</h3>${g.samples.map((x) => sample(g, x)).join('')}` : ''}
${g.rest.length ? `<h3>The rest: ${g.rest.length}</h3><p class="muted">Untick a doubtful item to review it one by one at the desk.</p>
<ul class="list">${g.rest.map((x) => `<li class="item"><label><input type="checkbox" data-rest-of="${esc(g.id)}" value="${esc(x.id)}" checked> ${headline(x)}</label>${minorityLine(x)}${publishes('Published by majority', x.published)}${itemDetails(x)}</li>`).join('')}</ul>
<button type="button" class="primary" data-publish-rest="${esc(g.id)}" disabled>Publish rest by majority (<span data-n>${g.rest.length}</span>)</button>
<p class="status" data-status="${esc(g.id)}"></p>` : ''}
</section>`;
  const desk = d.oneByOne.length ? `<section><details><summary>At the desk, one by one: ${d.oneByOne.length}</summary><ul class="list">${d.oneByOne.map((o) => `<li>${headline(o)}<br><span class="muted">${esc(o.why)}</span></li>`).join('')}</ul></details></section>` : '';
  const empty = !d.unanimous.length && !d.groups.length ? '<p>Nothing to decide on this page.</p>' : '';
  // What the script needs: the fingerprints and each group's samples and rest lines. Never the database.
  const script = {
    fps: Object.fromEntries([...d.unanimous, ...d.groups.flatMap((g) => g.samples)].map((x) => [x.id, x.fp])),
    groups: Object.fromEntries(d.groups.map((g) => [g.id, { samples: g.samples.map((x) => x.id), lines: g.rest.map((x) => x.line) }])),
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="claude:viewport-fit-sides" content="cover">
<title>KANVERIFY review</title>
<style>${CSS}</style>
</head>
<body>
<header><h1>KANVERIFY review</h1>
<p class="muted">Made ${esc(d.generated)} from the desk on the founder's computer. Your answer is applied only as clicked; an item that changed since is not applied and comes back on the next page.</p>
<p class="muted" id="store-note">Loading your earlier answers…</p>
<button type="button" id="refresh">Refresh</button> <span id="told" class="muted"></span></header>
<main>${empty}${unanimous}${d.groups.map(group).join('')}${desk}</main>
<script type="application/json" id="review-data">${JSON.stringify(script).replace(/</g, '\\u003c')}</script>
<script>${CLIENT}</script>
</body>
</html>
`;
}

const CSS = `
:root { color-scheme: light; --bg:#f7f6f3; --surface:#fff; --ink:#1c1c1a; --ink-2:#4a4945; --rule:#dcd9d2; --edge:#85827a; --tint:#eeece7; --accent:#1d4f7a;
  --v-unverifiable:#d8d4ca; --v-pending:#f1efea; --v-to_evaluate:#e9d7a6; --v-came_true:#abc7e3; --v-partly_came_true:#c8bfe2; --v-not_came_true:#dbc2b0;
  --sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif;
  --serif: "Iowan Old Style", Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif; }
@media (prefers-color-scheme: dark) { :root { color-scheme: dark; --bg:#171716; --surface:#1f1f1d; --ink:#e8e6e1; --ink-2:#bdbab3; --rule:#353430; --edge:#7f7c75; --tint:#272725; --accent:#9cc2e5;
  --v-unverifiable:#47453f; --v-pending:#262624; --v-to_evaluate:#5a4e2c; --v-came_true:#2f4964; --v-partly_came_true:#474063; --v-not_came_true:#5a4537; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 400 1.0625rem/1.55 var(--sans); }
header, main { max-width: 44rem; margin: 0 auto; padding: 0.75rem 1rem; }
h1 { font-size: 1.5rem; margin: 0.5rem 0; } h2 { font-size: 1.0625rem; margin: 1.5rem 0 0.5rem; } h3 { font-size: 1rem; margin: 1rem 0 0.25rem; }
section { border-top: 1px solid var(--rule); }
.muted { color: var(--ink-2); font-size: 0.95rem; }
.name-native { font-size: 0.85em; font-weight: 400; }
a { color: var(--accent); }
.list { list-style: none; padding: 0; margin: 0; }
.item { background: var(--surface); border-radius: 8px; padding: 0.75rem; margin: 0.5rem 0; }
blockquote, q { font-family: var(--serif); }
blockquote { margin: 0.5rem 0; padding-left: 0.75rem; border-left: 3px solid var(--edge); }
.verdict { display: inline-block; padding: 0 0.4rem; border-radius: 3px; border: 1px solid var(--edge); white-space: nowrap; font-size: 0.95rem; }
.verdict[data-v="unverifiable"] { background: var(--v-unverifiable); } .verdict[data-v="pending"] { background: var(--v-pending); }
.verdict[data-v="to_evaluate"] { background: var(--v-to_evaluate); } .verdict[data-v="came_true"] { background: var(--v-came_true); }
.verdict[data-v="partly_came_true"] { background: var(--v-partly_came_true); } .verdict[data-v="not_came_true"] { background: var(--v-not_came_true); }
.minority { margin: 0.25rem 0; padding: 0.25rem 0.5rem; background: var(--tint); border-radius: 3px; font-size: 0.95rem; }
.votes, .sources { padding-left: 1.1rem; } .votes li { margin: 0.4rem 0; }
.choices { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.5rem 0; }
button, select { min-height: 44px; font: inherit; padding: 0 0.9rem; border-radius: 3px; border: 1px solid var(--edge); background: var(--surface); color: var(--ink); }
button.primary { background: var(--accent); color: var(--bg); border-color: var(--accent); margin: 0.5rem 0; }
button[aria-pressed="true"] { outline: 3px solid var(--accent); }
button:disabled { opacity: 0.45; }
textarea { width: 100%; font: inherit; border: 1px solid var(--edge); border-radius: 3px; background: var(--surface); color: var(--ink); }
.note { display: block; font-size: 0.95rem; color: var(--ink-2); }
.status { margin: 0.25rem 0 0; font-size: 0.95rem; color: var(--accent); } .status:empty { display: none; }
.status.old { color: var(--ink-2); }
input[type=checkbox] { width: 1.2rem; height: 1.2rem; vertical-align: -0.2rem; }
`;

// Browser side: the board's way of answering (window.claude 'db' and 'room'). Each click saves one document at once.
const CLIENT = `(function () {
  'use strict';
  var D = JSON.parse(document.getElementById('review-data').textContent);
  var store = { db: null }, saved = {}, room = null, canSend = 'off';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function localIso(d) {
    var off = -d.getTimezoneOffset(), s = off >= 0 ? '+' : '-', a = Math.abs(off);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + s + pad(Math.floor(a / 60)) + ':' + pad(a % 60);
  }
  function canon(v) {
    if (Array.isArray(v)) return v.map(canon);
    if (!v || typeof v !== 'object') return v;
    var o = {}; Object.keys(v).sort().forEach(function (k) { o[k] = canon(v[k]); }); return o;
  }
  function same(a, b) { return JSON.stringify(canon(a)) === JSON.stringify(canon(b)); }
  function current(id) { var a = saved[id]; return a && D.fps[id] && same(a.fp, D.fps[id]) ? a : null; }
  function groupOk(id) {
    var a = saved[id], g = D.groups[id];
    if (!a || !g || !a.fp || a.fp.group !== id || !Array.isArray(a.fp.lines)) return null;
    // The same rule as the apply command: the ticked lines and the unticked items are exactly this page's rest.
    var unticked = Array.isArray(a.fp.unticked) ? a.fp.unticked.map(String) : [];
    var ids = a.fp.lines.map(function (l) { return String(l && l.item); }).concat(unticked);
    var uniq = ids.filter(function (x, i) { return ids.indexOf(x) === i; });
    if (uniq.length !== ids.length || ids.length !== g.lines.length) return null;
    var ok = g.lines.every(function (m) { return unticked.indexOf(m.item) >= 0 || a.fp.lines.some(function (l) { return same(l, m); }); });
    return ok ? a : null;
  }
  function label(a) {
    if (a.choice === 'confirm') return 'Confirm';
    if (a.choice === 'hold') return 'Review one by one at the desk';
    if (a.choice === 'majority') return 'Agree with majority';
    if (a.choice === 'publish_rest') return 'Publish rest by majority (' + a.fp.lines.length + ')';
    if (a.choice.indexOf('verdict:') === 0) return 'Choose ' + a.choice.slice(8);
    if (a.choice.indexOf('send_back:') === 0) return 'Send back';
    return a.choice;
  }
  function tell(t) { document.getElementById('told').textContent = t; }
  function paint() {
    document.querySelectorAll('[data-status]').forEach(function (el) {
      var id = el.getAttribute('data-status'), a = D.groups[id] ? groupOk(id) : current(id), old = !a && saved[id];
      el.className = 'status' + (old ? ' old' : '');
      el.textContent = a ? 'Saved: ' + label(a) + ' (' + a.at + ')' : old ? 'An answer from an earlier page; it will not be applied. Choose again.' : '';
    });
    document.querySelectorAll('[data-sample-of]').forEach(function (art) {
      var a = current(art.getAttribute('data-item'));
      art.querySelectorAll('[data-choice]').forEach(function (b) {
        var c = b.getAttribute('data-choice');
        b.setAttribute('aria-pressed', a && (a.choice === c || (c === 'send_back' && a.choice.indexOf('send_back:') === 0)) ? 'true' : 'false');
      });
    });
    Object.keys(D.groups).forEach(function (id) {
      var b = document.querySelector('[data-publish-rest="' + id + '"]');
      if (!b) return;
      var ready = D.groups[id].samples.every(function (s) { var a = current(s); return a && a.choice === 'majority'; });
      b.disabled = !store.db || !ready;
    });
    var note = document.getElementById('store-note');
    note.textContent = store.db ? 'Answers are saved as you click.' : 'Cannot save answers from here: open this page in Claude.';
  }
  function save(id, body) {
    if (!store.db) { tell('Cannot save from here: open this page in Claude.'); return; }
    body.item = id; body.at = localIso(new Date());
    return store.db.doc('answers/' + id).set(body).then(function () { saved[id] = body; paint(); }, function () {
      tell('Not saved; please click again in a moment.');
    });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('button') : null;
    if (!t || t.disabled) return;
    var art = t.closest('[data-sample-of]');
    if (art && t.hasAttribute('data-choice')) {
      var id = art.getAttribute('data-item'), c = t.getAttribute('data-choice');
      var text = (art.querySelector('[data-text]').value || '').trim();
      if (c === 'send_back') {
        if (!text) { tell('Write a note to send back.'); return; }
        c = 'send_back:' + art.querySelector('[data-reason]').value;
      }
      save(id, { choice: c, text: text, fp: D.fps[id] });
      return;
    }
    if (t.hasAttribute('data-confirm-unanimous')) {
      document.querySelectorAll('[data-unanimous]').forEach(function (box) {
        var id = box.getAttribute('data-unanimous');
        save(id, { choice: box.checked ? 'confirm' : 'hold', text: '', fp: D.fps[id] });
      });
      return;
    }
    if (t.hasAttribute('data-publish-rest')) {
      var gid = t.getAttribute('data-publish-rest'), g = D.groups[gid];
      var boxes = Array.prototype.slice.call(document.querySelectorAll('[data-rest-of="' + gid + '"]'));
      var ticked = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
      var unticked = boxes.filter(function (b) { return !b.checked; }).map(function (b) { return b.value; });
      var lines = g.lines.filter(function (l) { return ticked.indexOf(l.item) >= 0; });
      save(gid, { choice: 'publish_rest', text: '', fp: { group: gid, lines: lines, unticked: unticked } });
    }
  });
  document.addEventListener('change', function (e) {
    var box = e.target;
    if (!box.matches || !box.matches('input[type=checkbox]')) return;
    var sec = box.closest('section'), n = sec && sec.querySelector('[data-n]');
    if (n) n.textContent = String(sec.querySelectorAll('input[type=checkbox]:checked').length);
  });
  function sendable() { return !!room && (canSend === 'available' || canSend === 'available_if_summoned' || canSend === 'available_if_opened'); }
  document.getElementById('refresh').addEventListener('click', function () {
    var answered = Object.keys(saved).filter(function (id) { return D.groups[id] ? groupOk(id) : current(id); });
    if (sendable()) {
      room.sendToClaudeSession({ label: 'Answers on the review page', action: 'read_review_answers', answered: answered.slice(0, 200) }, { deliver: 'send', attachPresence: false })
        .then(function () { tell('Handed to Claude. If a confirmation window pops up, click send.'); }, function () { tell('Could not notify Claude; say "review page filled in" in the conversation.'); });
    } else {
      tell('Refreshed. Say "review page filled in" in the conversation.');
    }
    if (store.db) store.db.collection('answers').get().then(function (snap) {
      var next = {}; snap.docs.forEach(function (d) { next[d.id] = d.data() || {}; }); saved = next; paint();
    }, function () {});
  });
  var c = window.claude;
  if (c && typeof c.use === 'function') {
    c.use('db').then(function (db) {
      if (!db) { paint(); return; }
      store.db = db;
      db.collection('answers').onSnapshot(function (snap) {
        var next = {}; snap.docs.forEach(function (d) { next[d.id] = d.data() || {}; }); saved = next; paint();
      }, function () { paint(); });
      paint();
    }, function () { paint(); });
    c.use('room').then(function (r) {
      room = r;
      r.canSendToClaudeSession().then(function (v) { canSend = v; document.getElementById('refresh').textContent = sendable() ? 'Refresh and notify Claude' : 'Refresh'; }, function () {});
    }, function () {});
  }
  paint();
})();`;

// ---------------------------------------------------------------- apply

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * The documents of a raw export of the `answers` collection: a JSON summary line, then one JSON object per line with
 * id, data, version and updatedAt. A wrapper tag (<untrusted-document-...> and its closing tag) around the whole or
 * around a line is ignored, at the start or end of a line only; anything else that is not exactly such an object stops
 * the apply.
 * @returns {{ summary: object, documents: { id: string, data: object, version: number|string, updatedAt: string }[] }}
 */
export function parseRawExport(text) {
  // Numbered as in the file, so a refusal names the line to look at. A wrapper tag, opening or closing, is taken off only
  // at the very start or end of a line, outside the JSON object, so a value that contains such a text keeps it (Fable
  // review of PR 1, P2-6). db_list glues the opening tag to the end of the summary line and puts the closing tag alone
  // on the last line (the first real export, 12 Dec).
  const unwrap = (l) => l.trim().replace(/^<\/?untrusted-document-[^>]*>/, '').replace(/<\/?untrusted-document-[^>]*>$/, '').trim();
  const lines = String(text).split(/\r?\n/).map((l, i) => ({ n: i + 1, line: unwrap(l) })).filter((x) => x.line !== '');
  if (lines.length === 0) throw new Error('the export is empty');
  const parse = (line, n) => {
    try {
      return JSON.parse(line);
    } catch {
      throw new Error(`line ${n} of the export is not JSON: ${line.slice(0, 60)}`);
    }
  };
  const summary = parse(lines[0].line, lines[0].n);
  if (!isObject(summary) || (Object.hasOwn(summary, 'id') && Object.hasOwn(summary, 'data'))) throw new Error('the first line of the export is not its summary line');
  const seen = new Set();
  const documents = lines.slice(1).map(({ line, n }) => {
    const d = parse(line, n);
    if (!isObject(d)) throw new Error(`line ${n} of the export is not a document`);
    if (typeof d.id !== 'string' || d.id === '') throw new Error(`line ${n}: the document has no id`);
    if (!isObject(d.data)) throw new Error(`line ${n} (${d.id}): data is not an object`);
    if (!(Number.isInteger(d.version) || (typeof d.version === 'string' && d.version !== ''))) throw new Error(`line ${n} (${d.id}): no version`);
    if (typeof d.updatedAt !== 'string' || Number.isNaN(Date.parse(d.updatedAt))) throw new Error(`line ${n} (${d.id}): updatedAt is not a time`);
    if (seen.has(d.id)) throw new Error(`line ${n}: document ${d.id} appears twice`);
    seen.add(d.id);
    return { id: d.id, data: d.data, version: d.version, updatedAt: d.updatedAt };
  });
  if (Number.isInteger(summary.count) && summary.count !== documents.length) throw new Error(`the summary line counts ${summary.count} document(s), the export holds ${documents.length}`);
  return { summary, documents };
}

/** One answer per document of the export: what the page saved, with where it came from. */
function answersOf(documents) {
  return documents.map(({ id, data, updatedAt }) => ({
    id, choice: typeof data.choice === 'string' ? data.choice : '', text: typeof data.text === 'string' ? data.text : '',
    at: typeof data.at === 'string' ? data.at : null, fp: data.fp ?? null, updatedAt,
  }));
}

/**
 * Decision 0037 point 6, from the raw export only: reads `rawPath` (data/review-page/answers-<timestamp>.raw.txt, the
 * db_list output saved verbatim), records its sha256 in every log line with each document's updatedAt, and applies.
 * Refuses, before anything is written, a file elsewhere or named otherwise, and a file that is not such an export.
 * @returns {{ applied: object[], skipped: object[], exportSha256: string }}
 */
export function applyRawExport(desk, db, rawPath, { logPath = DEFAULT_LOG_PATH, exportDir = DEFAULT_EXPORT_DIR } = {}) {
  const path = resolve(rawPath);
  if (dirname(path) !== resolve(exportDir) || !EXPORT_NAME.test(basename(path))) {
    throw new Error(`not a raw export: apply reads only ${resolve(exportDir)}/answers-<timestamp>.raw.txt, the db_list output saved verbatim`);
  }
  const bytes = readFileSync(path);
  const exportSha256 = createHash('sha256').update(bytes).digest('hex');
  const { documents } = parseRawExport(bytes.toString('utf8'));
  return { ...applyAnswers(desk, db, answersOf(documents), { logPath, exportSha256 }), exportSha256 };
}

// Key order is not kept by every store, so fingerprints are compared with their keys sorted.
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
/** A publish-rest answer is for this rest when its ticked lines and unticked items are exactly the rest's lines. */
export function restMatches(fp, rest) {
  const lines = Array.isArray(fp?.lines) ? fp.lines : [];
  const unticked = Array.isArray(fp?.unticked) ? fp.unticked.map(String) : [];
  const ids = [...lines.map((l) => String(l?.item)), ...unticked];
  if (new Set(ids).size !== ids.length || ids.length !== rest.length) return false;
  return rest.every((r) => (unticked.includes(r.item) ? true : lines.some((l) => same(l, r))));
}

/**
 * Decision 0037 point 6: applies each answer exactly as clicked, through the desk; never an item without an answer.
 * Order: the unanimous list, then the samples, then the groups (a group needs its samples confirmed first).
 * Not exported: answers reach it only from a raw export (applyRawExport).
 * @returns {{ applied: object[], skipped: object[] }}
 */
function applyAnswers(desk, db, answers, { logPath, exportSha256 }) {
  const page = reviewPageData(desk, db);
  const unanimous = new Map(page.unanimous.map((x) => [x.id, x]));
  const samples = new Map(page.groups.flatMap((g) => g.samples.map((x) => [x.id, { x, g }])));
  const appliedLines = readActions(logPath).filter((e) => e.via === 'review-page' && DECISIONS.has(e.action));
  const already = (a, item) => appliedLines.some((e) => e.answer_id === a.id && e.clicked_at === a.at && e.item === item);
  const applied = [];
  const skipped = [];
  const skip = (a, why) => skipped.push({ id: a.id, choice: a.choice, why });
  const rank = (a) => (['confirm', 'hold'].includes(a.choice) ? 0 : a.choice === 'publish_rest' ? 2 : 1);
  for (const a of [...answers].sort((x, y) => rank(x) - rank(y))) {
    if (!a.id) { skip(a, 'no document id'); continue; }
    if (!a.choice) { skip(a, `no choice${a.text ? `; note: “${a.text}”` : ''}`); continue; }
    if (!a.at) { skip(a, 'no click time'); continue; }
    const meta = { via: 'review-page', clicked_at: a.at, answer_id: a.id, export_sha256: exportSha256, updated_at: a.updatedAt };
    try {
      if (a.choice === 'publish_rest') {
        const lines = Array.isArray(a.fp?.lines) ? a.fp.lines.filter((l) => !already(a, String(l?.item))) : [];
        const unticked = Array.isArray(a.fp?.unticked) ? a.fp.unticked.map(String).filter((id) => !already(a, id)) : [];
        if (!lines.length && !unticked.length && (a.fp?.lines?.length || a.fp?.unticked?.length)) { skip(a, 'already applied'); continue; }
        // The click counts only for the rest it was made on: the group as it is now, before this run's samples.
        const g = page.groups.find((x) => x.id === a.id);
        if (a.fp?.group !== a.id || !g || !restMatches(a.fp, g.rest.map((x) => x.line))) { skip(a, 'earlier page, not applied: the rest of this group is no longer the one clicked'); continue; }
        const r = desk.publishRestByMajority({ group: a.id, lines, unticked, meta });
        if (r.written.length || r.held.length) applied.push({ id: a.id, choice: a.choice, written: r.written, held: r.held });
        for (const f of r.refused) skipped.push({ id: f.item, choice: a.choice, why: `stale or refused: ${f.why}` });
        continue;
      }
      if (already(a, a.id)) { skip(a, 'already applied'); continue; }
      if (a.choice === 'confirm' || a.choice === 'hold') {
        const x = unanimous.get(a.id);
        if (!x || !same(a.fp, x.fp)) { skip(a, 'stale: the item changed since the page was made, or is no longer in the unanimous list'); continue; }
        const r = a.choice === 'confirm' ? desk.confirmUnanimous([{ item: a.id, round: x.fp.round, shown: x.fp.shown }], null, [], meta) : desk.confirmUnanimous([], null, [a.id], meta);
        if (r.refused.length) skip(a, `refused: ${r.refused[0].why}`);
        else applied.push({ id: a.id, choice: a.choice });
        continue;
      }
      const s = samples.get(a.id);
      if (!s || !same(a.fp, s.x.fp)) { skip(a, 'stale: the item changed since the page was made, or is no longer a sample'); continue; }
      if (a.choice === 'majority' || a.choice.startsWith('verdict:')) {
        const verdict = a.choice === 'majority' ? s.g.majority : a.choice.slice('verdict:'.length);
        const shown = s.x.fp.shown[verdict];
        if (!shown) { skip(a, `no juror's ${verdict} vote can be confirmed for this item`); continue; }
        desk.adoptAndConfirm({ item: a.id, verdict, round: s.x.fp.round, shown, meta, note: a.text || null });
        // A note with an agreement is not stored anywhere by the desk; the report shows it to whoever applies.
        applied.push({ id: a.id, choice: a.choice, ...(a.text && { note: a.text }) });
        continue;
      }
      const back = /^send_back:([1-4])$/.exec(a.choice);
      if (back) {
        // The round the page showed: verdictAction refuses nothing on it for a send-back, so the check above is the guard.
        desk.verdictAction({ item: a.id, action: 'send_back', reason: Number(back[1]), note: a.text, meta });
        applied.push({ id: a.id, choice: a.choice });
        continue;
      }
      skip(a, 'unknown choice');
    } catch (error) {
      if (!(error instanceof DeskError)) throw error;
      skip(a, `refused: ${error.message}`);
    }
  }
  return { applied, skipped };
}

// ---------------------------------------------------------------- CLI

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv, allowPositionals: true,
    options: { out: { type: 'string' }, db: { type: 'string' }, log: { type: 'string' }, packs: { type: 'string', multiple: true }, review: { type: 'string' } },
  });
  const apply = positionals[0] === 'apply';
  if ((apply && !positionals[1]) || (!apply && !values.out)) {
    console.error('Usage: node src/review-page.js --out <file.html> [--db <database>] [--log <actions.jsonl>] [--packs <dir>]... [--review <file>]\n       node src/review-page.js apply data/review-page/answers-<timestamp>.raw.txt [same options]');
    process.exitCode = 2;
    return;
  }
  const db = values.db ? openDatabase(resolve(values.db)) : openDatabase();
  const logPath = values.log ? resolve(values.log) : DEFAULT_LOG_PATH;
  try {
    const desk = createDesk({ db, reviewPath: defaultReviewPath(values.review), packDirs: defaultPackDirs(values.packs), logPath });
    if (apply) {
      const r = applyRawExport(desk, db, positionals[1], { logPath });
      console.log(`export ${resolve(positionals[1])} sha256 ${r.exportSha256}`);
      for (const x of r.applied) console.log(`applied  ${x.id}  ${x.choice}${x.written ? `: published ${x.written.join(', ') || 'none'}${x.held.length ? `; held ${x.held.join(', ')}` : ''}` : ''}${x.note ? `; note: “${x.note}”` : ''}`);
      for (const x of r.skipped) console.log(`skipped  ${x.id}  ${x.choice || '(none)'}: ${x.why}`);
      console.log(`${r.applied.length} applied, ${r.skipped.length} skipped. Log: ${logPath}`);
      return;
    }
    const data = reviewPageData(desk, db);
    const html = renderReviewPage(data);
    writeFileSync(resolve(values.out), html);
    const n = data.groups.reduce((k, g) => k + g.samples.length + g.rest.length, 0);
    console.log(`Wrote ${resolve(values.out)} (${Math.round(Buffer.byteLength(html) / 1024)} KB): ${data.unanimous.length} unanimous, ${data.groups.length} group(s) with ${n} item(s), ${data.oneByOne.length} split item(s) for the desk one by one.`);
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
