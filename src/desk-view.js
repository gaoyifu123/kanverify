// HTML of the review desk (design/review-desk.md, design/mockups/desk.html). Server-rendered,
// no inline script or style (the page's Content-Security-Policy forbids both); the keyboard
// shortcuts are in desk-assets/desk-client.js. Interface language: English (founder,
// 2026-11-22, through the coordinator). Quotes and excerpts are shown in their original
// language. Verdict pages follow design/review-desk-v2.md: our texts (summaries, criteria, what is missing, role)
// are rendered in both page languages, and L shows the page language's copy (D14). The translation of a French or
// English quote or excerpt is in the page (C's hash covers it) but collapsed (data-tr) until L shows it, in either page
// language (CLAUDE.md: no translation for those at the desk; D15: L shows them). A third-language original keeps its
// page-language translation open. A cited excerpt without its translation says so in its header, whatever the
// page language. The candidate queue keeps its layout: a quote's translation only for a third-language original.

import { JURY_ROUTES, roundMembers } from './jury.js';
import { SITE_LABELS, siteDate, siteShortDate } from './site.js';
import { nameHtml } from './names.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const LABELS = {
  type: { promise: 'Promise', prediction: 'Prediction' },
  verifiability: { measurable: 'Measurable', vague: 'Vague', hedged: 'Hedged' },
  deadline_basis: { stated: 'stated', inferred: 'inferred' },
  verdict: {
    unverifiable: 'Unverifiable', pending: 'Pending', to_evaluate: 'To be assessed', came_true: 'Came true',
    partly_came_true: 'Partly came true', not_came_true: 'Did not come true',
  },
  domain: {
    economy: 'Economy', tax: 'Tax', employment: 'Employment and work', health: 'Health', education: 'Education and research',
    environment: 'Environment', energy: 'Energy', defence: 'Defence', security: 'Internal security', justice: 'Justice',
    immigration: 'Immigration and asylum', foreign_affairs: 'Foreign and European affairs', institutions: 'Institutions and public life',
    social: 'Social protection', housing: 'Housing', transport: 'Transport', agriculture: 'Agriculture and fisheries', digital: 'Digital',
    culture: 'Culture, media and sport', other: 'Other topics',
  },
  kind: {
    platform: 'Platform', statement: 'Statement', renunciation: 'Public reversal by the speaker', law: 'Law', gazette: 'Official gazette',
    statistic: 'Official statistics', budget: 'Budget document', parliament: 'Parliamentary record', court: 'Court decision',
    audit: 'Public audit report', official: 'Official document', media: 'News report', dataset_study: 'Study with published data',
  },
  channel: { subscription: 'subscription', api: 'API', manual: 'entered by hand by the founder' },
};
const label = (group, code) => LABELS[group]?.[code] ?? code ?? '—';
const VERDICT_ORDER = ['unverifiable', 'pending', 'to_evaluate', 'came_true', 'partly_came_true', 'not_came_true'];

function verdictChip(v, big = false) {
  return v ? `<span class="verdict${big ? ' big' : ''}" data-v="${esc(v)}">${esc(label('verdict', v))}</span>` : '<span class="muted">no verdict</span>';
}
function kbd(k) {
  return `<kbd>${esc(k)}</kbd>`;
}
function quoteBlock(text, lang) {
  return `<div class="quote" lang="${esc(lang)}"><p>${esc(text)}</p></div>`;
}
/** Translations only for an original that is neither French nor English. */
function translations(lang, fr, en) {
  if (lang === 'fr' || lang === 'en') return '';
  return [['fr', 'French', fr], ['en', 'English', en]]
    .map(([l, name, t]) => `<div class="translation" lang="${esc(l)}"><span class="label" lang="en">${name} translation</span><p>${t ? esc(t) : '<i lang="en">missing</i>'}</p></div>`)
    .join('');
}
const LANG_NAME = { fr: 'French', en: 'English' };
/** The translations a cited excerpt lacks (design/review-desk-v2.md: "English translation missing" in its header). */
function missingTranslations(lang, row) {
  return row ? ['fr', 'en'].filter((l) => l !== lang && !row[`excerpt_${l}`]).map((l) => `${LANG_NAME[l]} translation missing`) : [];
}
/**
 * D16, D15: an excerpt's translations as C would publish them (`row`, its verdict_evidence row, or null when the
 * verdict does not cite it), marked as a machine's, one per page language that is not the source's. `filed` is the
 * checked item of the translations file: when it has a translation the verdict lacks, the verdict was taken before
 * the file came, and that note shows in either page language. `x` is the pack excerpt.
 */
function excerptTranslations(lang, row, filed, x) {
  const third = lang !== 'fr' && lang !== 'en';
  return ['fr', 'en'].filter((l) => l !== lang).map((l) => {
    const box = (name, t) => `<div class="translation" ${third ? `data-pl-only="${l}"` : 'data-tr'} lang="${l}"><span class="label" lang="en">${name}</span><p>${t ? esc(t) : '<i lang="en">missing</i>'}</p></div>`;
    const t = row?.[`excerpt_${l}`];
    if (t) return box(`Translation (machine) · ${LANG_NAME[l]}`, t);
    if (row && filed?.[`excerpt_${l}`]) return `<p class="muted">The ${LANG_NAME[l]} translation is in the translations file but not in this verdict, which was taken before it: press ${kbd('E')} and save to take it in (the verdict and summary stay as they are).</p>`;
    if (!third) return '';
    return box(`${LANG_NAME[l]} translation`, row ? null : x[`text_${l}`]);
  }).join('');
}
function meta(rows) {
  return `<dl class="meta">${rows.map(([dt, dd]) => `<div><dt>${esc(dt)}</dt><dd>${dd}</dd></div>`).join('')}</dl>`;
}
function textOr(v, lang) {
  return v ? `<span lang="${esc(lang)}">${esc(v)}</span>` : '<span class="muted">—</span>';
}

/** The quote marked in a unit's text: exact, else tolerant of line breaks and spacing. */
export function markQuote(text, quote) {
  const t = String(text ?? '');
  const q = String(quote ?? '');
  let at = q ? t.indexOf(q) : -1;
  let len = q.length;
  if (at < 0 && q.trim()) {
    const words = q.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const m = new RegExp(words.join('[\\s\\u00ad-]+'), 'u').exec(t);
    if (m) { at = m.index; len = m[0].length; }
  }
  if (at < 0) return { html: esc(t), marked: false };
  return { html: `${esc(t.slice(0, at))}<mark>${esc(t.slice(at, at + len))}</mark>${esc(t.slice(at + len))}`, marked: true };
}

/** The archived text around a quote: a PDF page, or a few paragraphs, with the quote marked. */
export function sourcePassage(units, quote, unit, lang) {
  if (!units || units.error) return `<p class="ok-line"><b>The archived text cannot be shown:</b> ${esc(units?.error ?? 'missing')}</p>`;
  const list = units.units;
  const i = list.findIndex((u) => u.unit === unit);
  if (i < 0) return `<p class="ok-line">Unit ${esc(unit)} is not in the archived text${units.missing.includes(unit) ? ' (not transcribed)' : ''}.</p>`;
  const shown = units.kind === 'pdf_page' ? [list[i]] : list.slice(Math.max(0, i - 2), i + 3);
  let anyMark = false;
  const body = shown.map((u) => {
    const paragraphs = units.kind === 'pdf_page' ? String(u.text).split(/\n\s*\n/) : [u.text];
    return paragraphs.map((t) => {
      const m = markQuote(t, quote);
      anyMark ||= m.marked;
      return `<p${u.unit === unit && units.kind !== 'pdf_page' ? ' class="here"' : ''}>${units.kind === 'law' && u.label ? `<b>${esc(u.label)}</b> ` : ''}${m.html}</p>`;
    }).join('');
  }).join('');
  const note = anyMark ? '' : '<p class="muted">The quote could not be marked exactly in this text (spacing or hyphenation differ); the program\'s check ignores those differences.</p>';
  return `<div class="source-text" lang="${esc(lang)}" tabindex="0" aria-label="Archived text">${body}</div>${note}`;
}

function header({ today: t, counts, current, position }) {
  const avg = (v) => (v === null ? '—' : `${v} s`);
  const tab = (queue, href, name, n) => `<li><a href="${href}"${current === queue ? ' aria-current="page"' : ''}>${name} · ${esc(n)} left</a></li>`;
  const rows = [
    ['Auto-accepted', t.autoAccepted], ['Accepted', t.accepted], ['Rejected', t.rejected], ['Confirmed', t.confirmed], ['Sent back', t.sentBack],
    ['Rejected items', t.rejectedClaims], ['Human time', `${t.minutes} min`], ['Candidates avg', avg(t.candidateAvg)], ['Verdicts avg', avg(t.verdictAvg)],
  ];
  return `<header class="desk-head"><div class="desk">
<span class="brand">KANVERIFY review desk</span>
<nav aria-label="Queues"><ul class="tabs">${tab('verdict', '/verdicts', 'Verdicts', counts.verdicts)}${tab('candidate', '/candidates', 'Candidates', counts.candidates)}<li><a href="/admin"${current === 'admin' ? ' aria-current="page"' : ''}>Admin</a></li></ul></nav>
<div class="head-end">
${position ? `<span>Item ${esc(position.n)} of ${esc(position.of)}</span>` : ''}
<details class="today-pop"><summary>Today</summary><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></details>
${current === 'verdict' || current === 'admin' ? `<button type="button" data-key="l" data-lang-toggle class="tertiary"><span data-pl-only="en">Page language: English</span><span data-pl-only="fr">Page language: French</span> ${kbd('L')}</button>` : ''}
</div>
</div></header>`;
}

function page({ title, queue, item, round = null, shown = null, batch = null, top = '', body, toast, today: t, counts, position = null, votes = 0 }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${esc(title)} · KANVERIFY review desk</title>
<link rel="stylesheet" href="/assets/kanverify.css">
<link rel="stylesheet" href="/assets/desk.css">
<script src="/assets/desk-client.js" defer></script>
</head>
<body data-queue="${esc(queue)}" data-item="${esc(item ?? '')}"${round === null ? '' : ` data-round="${esc(round)}"`}${shown === null ? '' : ` data-shown="${esc(shown)}"`}${batch === null ? '' : ` data-batch="${esc(batch)}"`}>
${header({ today: t, counts, current: queue, position })}
<main class="screen desk">
<div id="toasts">${toast ? `<p class="toast" role="status">${esc(toast)}</p>` : ''}<p class="toast error" role="alert" id="error" hidden></p></div>
${top}${body}
</main>
${help(queue, votes)}
</body>
</html>`;
}

function help(queue, votes = 0) {
  const rows = queue === 'admin' ? ADMIN_KEYS : queue === 'candidate'
    ? [['A', 'accept'], ['F', 'apply the proposed fixes and accept'], ['E', 'edit, then accept (Tab between fields, Ctrl+Enter saves, Esc cancels)'], ['R', 'reject (1–4 picks the reason, Enter confirms)'], ['S', 'skip'], ['Z', 'undo the last step (press again to go further back)'], ['O', 'open the archived original'], ['Space', 'scroll the archived text'], ['Q', 'go to the verdict queue'], ['?', 'this list']]
    : [['C', 'confirm and publish, written at once (decision 0027; a mistake is corrected by a new ledger version)'], ...(votes > 0 ? [[votes === 1 ? '1' : `1–${votes}`, 'adopt vote n']] : []), ['E', 'edit the summary (and verdict)'], ['B', 'send back (1–4, a sentence, Enter)'], ['K', 'send back: a source has the wrong kind'], ['T', 'tick an official publisher on its first use'], ['O', 'open the original PDF'], ['X', 'reject the item (never-published items only; a published item is withdrawn in Admin)'], ['S', 'skip'], ['Z', 'undo the last step (not a confirmation: that can only be withdrawn)'], ['U', 'show or hide "considered, not used"'], ['P', 'show or hide the source passage'], ['L', 'switch the page language between English and French (summaries, criteria, what is missing), and show or hide the translations of a French or English quote and excerpts'], ['Q', 'go to the candidate queue'], ['?', 'this list']];
  return `<div class="panel dialog" id="help-panel" role="dialog" aria-label="Keyboard shortcuts" hidden><h2>Keyboard shortcuts</h2><dl class="meta">${rows.map(([k, t]) => `<div><dt>${kbd(k)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl><p class="muted">Keys work when the cursor is not in a text field. Esc closes.</p></div>`;
}

// design/desk-admin.md §10.
const ADMIN_KEYS = [
  ['/', 'focus the search field'], ['↑ ↓, Enter', 'move through the results, open one'], ['R', 'correct in Verdicts, or reopen a withdrawn item to publish it again'],
  ['W', 'open the withdraw dialog; the withdrawal itself has no key'], ['1–4', 'pick a reason in a withdraw dialog'], ['Esc', 'close the dialog, or back to the results'],
  ['Z', 'undo the last log-only step (a reopen); never a withdrawal'], ['L', 'switch the page language of summaries'], ['Q', 'go to Verdicts'], ['?', 'this list'],
];

function reasonsPanel({ id, action, title, reasons, preset = null, noteLabel, noteValue = '', extra = '' }) {
  return `<form class="panel reasons dialog" id="${esc(id)}" data-action="${esc(action)}" role="dialog" aria-label="${esc(title)}" hidden>
<h2>${esc(title)}</h2>
<ol>${reasons.map((r, i) => `<li><label><input type="radio" name="reason" value="${i + 1}" data-n="${i + 1}"${preset === i + 1 ? ' checked' : ''}> ${r}</label></li>`).join('')}</ol>
<label class="label" for="${esc(id)}-note">${esc(noteLabel)}</label>
<input id="${esc(id)}-note" name="note" type="text" value="${esc(noteValue)}" autocomplete="off">
<p class="form-error" role="alert" hidden></p>
${extra}<p class="muted">${kbd('1')}–${kbd('4')} picks a reason · ${kbd('Enter')} done · ${kbd('Esc')} cancel</p>
</form>`;
}

function actionsBar(buttons) {
  return `<div class="actions" role="toolbar" aria-label="Actions">${buttons.join('')}</div>`;
}
function button({ key, text = '', act = null, open = null, href = null, undo = false, disabled = false, primary = false, spacer = false, tertiary = false, vote = null, title = null, aria = null, describedby = null, toast = null }) {
  const attrs = [
    `type="button"`, `data-key="${esc(key.toLowerCase())}"`,
    act ? `data-act="${esc(act)}"` : '', open ? `data-open="${esc(open)}"` : '', href ? `data-href="${esc(href)}"` : '', undo ? 'data-undo' : '',
    vote !== null ? `data-vote="${vote}"` : '', disabled ? 'disabled' : '', title ? `title="${esc(title)}"` : '',
    aria ? `aria-label="${esc(aria)}"` : '', describedby ? `aria-describedby="${esc(describedby)}"` : '', toast ? `data-toast="${esc(toast)}"` : '',
    `class="${[primary && 'primary', spacer && 'spacer', tertiary && 'tertiary'].filter(Boolean).join(' ')}"`,
  ].filter(Boolean).join(' ');
  return `<button ${attrs}>${kbd(key)}${text ? ` ${esc(text)}` : ''}</button>`;
}

// ---------------------------------------------------------------- queue A

function flagList(view, byId) {
  const e = view.entry;
  const items = [];
  const other = (id) => {
    const o = byId.get(id);
    return o ? `${esc(id)} (${esc(o.locator)}) — <span class="quote-inline" lang="${esc(o.lang)}">${esc(o.quote_original)}</span>` : esc(id);
  };
  if (view.reviewMismatch) items.push('<li>The review file has no entry for this candidate, or one with a different quote: treat it as flagged.</li>');
  if (e?.status === 'duplicate') items.push(`<li>Duplicate of ${(e.duplicate_of?.length ? e.duplicate_of : [e.canonical_id]).filter(Boolean).map(other).join('; ')}. <span class="muted">If they are the same promise, reject one with reason 1.</span></li>`);
  if (e?.status === 'possible_duplicate') items.push(`<li>Possible duplicate: worded like ${(e.possible_duplicate_of ?? []).map(other).join('; ')}. <span class="muted">Do not accept both; if they are the same promise, reject one with reason 1.</span></li>`);
  const consistency = [];
  for (const f of e?.flags ?? []) {
    if (f.kind === 'not_a_promise') items.push(`<li>Not a promise (${esc(f.severity)}): <span class="muted">“${esc(f.reason)}”</span></li>`);
    else if (f.kind === 'continuation') items.push(`<li>“Continue / poursuivre”: needs a baseline. ${f.reason ? `<span class="muted">“${esc(f.reason)}”</span>` : ''}</li>`);
    else if (f.kind === 'consistency_note') consistency.push(`<li class="muted">Consistency note: “${esc(f.reason ?? '')}”</li>`);
    else items.push(`<li>${esc(f.kind)}: <span class="muted">“${esc(f.reason ?? '')}”</span></li>`);
  }
  for (const f of view.fixes) {
    items.push(`<li class="fix">Proposed fix${f.needs_founder ? ' (needs your decision)' : ''}: ${esc(FIELD_NAMES[f.field] ?? f.field)} ${esc(fieldText(f.field, f.from))} → ${esc(fieldText(f.field, f.to))}. <span class="muted">“${esc(f.reason)}”</span> Press ${kbd('F')} to apply and accept.</li>`);
  }
  if (e?.needs_founder && view.fixes.every((f) => !f.needs_founder)) items.push('<li>The review marked this one as needing your decision.</li>');
  if (items.length > 0) items.push(...consistency);
  return items.length ? `<ul class="flags" aria-label="Review flags">${items.join('')}</ul>` : '';
}
const FIELD_NAMES = { domain: 'topic', deadline_basis: 'deadline basis', quote_original: 'quote', criteria_fr: 'criteria FR', criteria_en: 'criteria EN' };
function fieldText(field, v) {
  if (v === null || v === undefined) return '(empty)';
  if (['type', 'verifiability', 'domain', 'deadline_basis'].includes(field)) return label(field, v);
  return String(v);
}

function candidateFields(c, speaker, fixes) {
  const proposed = (field) => {
    const f = fixes.find((x) => x.field === field);
    return f ? ` <span class="muted">(proposed: ${esc(fieldText(field, f.to))})</span>` : '';
  };
  const roles = [c.speaker_role_fr && `<span lang="fr">${esc(c.speaker_role_fr)}</span>`, c.speaker_role_en && `<span lang="en">${esc(c.speaker_role_en)}</span>`].filter(Boolean).join(' / ');
  return meta([
    ['Speaker', `${speaker}${roles ? ` · ${roles}` : ''}`],
    ['Type', esc(label('type', c.type)) + proposed('type')],
    ['Topic', esc(label('domain', c.domain)) + proposed('domain')],
    ['Verifiability', esc(label('verifiability', c.verifiability)) + proposed('verifiability')],
    ['Deadline', (c.deadline ? `${esc(c.deadline)} · ${esc(label('deadline_basis', c.deadline_basis))}` : '<span class="muted">none</span>') + proposed('deadline')],
    ['Criteria FR', textOr(c.criteria_fr, 'fr')],
    ['Criteria EN', textOr(c.criteria_en, 'en')],
  ]);
}

function select(name, group, value, allowEmpty, idPrefix) {
  const opts = Object.keys(LABELS[group]).map((k) => `<option value="${esc(k)}"${k === value ? ' selected' : ''}>${esc(LABELS[group][k])}</option>`);
  return `<select name="${name}" id="${idPrefix}${name}">${allowEmpty ? `<option value=""${value ? '' : ' selected'}>(none)</option>` : ''}${opts.join('')}</select>`;
}
function candidateEditForm(c) {
  const input = (name, labelText, value, lang = null) => `<div><label class="label" for="e-${name}">${esc(labelText)}</label><input id="e-${name}" name="${name}" type="text" value="${esc(value ?? '')}"${lang ? ` lang="${esc(lang)}"` : ''} autocomplete="off"></div>`;
  const area = (name, labelText, value, lang = null) => `<div><label class="label" for="e-${name}">${esc(labelText)}</label><textarea id="e-${name}" name="${name}" rows="2"${lang ? ` lang="${esc(lang)}"` : ''}>${esc(value ?? '')}</textarea></div>`;
  const sel = (name, labelText, group, allowEmpty = false) => `<div><label class="label" for="e-${name}">${esc(labelText)}</label>${select(name, group, c[name], allowEmpty, 'e-')}</div>`;
  return `<form class="panel edit dialog" id="edit-panel" data-action="accept_edited" role="dialog" aria-label="Edit, then accept" hidden>
<h2>Edit, then accept</h2>
${area('quote_original', 'Quote (word for word, original language)', c.quote_original, c.lang)}
${input('unit', 'Page or paragraph number in the source text', c.unit)}
${input('locator', 'Location as cited (e.g. p. 9, §17)', c.locator)}
${c.lang !== 'fr' ? area('quote_fr', 'Quote, French translation', c.quote_fr, 'fr') : ''}
${c.lang !== 'en' ? area('quote_en', 'Quote, English translation', c.quote_en, 'en') : ''}
${sel('type', 'Type', 'type')}
${sel('domain', 'Topic', 'domain')}
${sel('verifiability', 'Verifiability', 'verifiability')}
${input('deadline', 'Deadline (YYYY-MM-DD; empty for none)', c.deadline)}
${sel('deadline_basis', 'Deadline basis', 'deadline_basis', true)}
${area('criteria_fr', 'Criteria FR', c.criteria_fr, 'fr')}
${area('criteria_en', 'Criteria EN', c.criteria_en, 'en')}
${input('speaker_role_fr', 'Speaker role FR', c.speaker_role_fr, 'fr')}
${input('speaker_role_en', 'Speaker role EN', c.speaker_role_en, 'en')}
<p class="form-error" role="alert" hidden></p>
<p class="muted">On save the program checks the quote against the source again, and the database rules. ${kbd('Ctrl+Enter')} save and accept · ${kbd('Esc')} discard</p>
</form>`;
}

export function renderCandidatePage(d) {
  const banners = d.files.filter((f) => f.problems.length > 0).map((f) =>
    `<p class="warn"><b>${f.source ? `Source ${f.source.id}` : esc(f.name)}: its candidates cannot be accepted.</b> ${f.problems.map(esc).join('; ')}${f.problems.some((p) => /subject_id/.test(p)) ? '. Link the source to its speaker with <span class="mono">npm run desk -- auto-import &lt;candidates file&gt; --subject &lt;id&gt;</span> (it writes the id into the file).' : ''}</p>`).join('');
  if (d.reviewMissing) {
    return page({ ...d, title: 'Candidates', queue: 'candidate', body: '<div class="panel"><p>No review file found (data/candidates/review-*.json). Start the desk with <span class="mono">--review &lt;file&gt;</span>.</p></div>' });
  }
  const v = d.view;
  if (!v) {
    const body = `${banners}<div class="panel"><p>All candidates done. Today: ${d.today.accepted} accepted, ${d.today.rejected} rejected.</p><p class="muted">${d.counts.verdicts} verdicts left: press ${kbd('Q')} to switch.</p></div>${actionsBar([button({ key: 'Q', text: 'Verdicts', href: '/verdicts' }), button({ key: 'Z', text: 'Undo', undo: true, spacer: true })])}`;
    return page({ ...d, title: 'Candidates', queue: 'candidate', body });
  }
  const c = v.candidate;
  const fileBlocked = v.file.problems.length > 0;
  const where = (unit) => (v.units.kind === 'pdf_page' ? `PDF page ${unit}` : v.units.kind === 'law' ? `unit ${unit}` : `§${unit}`);
  const checkLine = v.units.error ? `<b>The source text cannot be read:</b> ${esc(v.units.error)}. Only ${kbd('S')} (skip).`
    : c.verbatim ? `program check: verbatim match (${where(c.verbatim_unit)})`
      : `<b>Cannot accept: the program cannot find this quote word for word in the source.</b> Press ${kbd('E')} to correct the quote or page and check again, or ${kbd('R')} to reject (reason 3).`;
  const blockers = !fileBlocked && v.problems.length > 0
    ? `<div class="ok-line"><p><b>Cannot accept as it stands:</b></p><ul>${v.problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>${v.fixes.length > 0 && !v.canFix ? `<p class="muted">With the proposed fixes: ${esc(v.fixProblems.join('; '))}</p>` : ''}</div>` : '';
  const dup = ['duplicate', 'possible_duplicate'].includes(v.entry?.status);
  const dupIds = v.entry?.status === 'duplicate' ? (v.entry.duplicate_of?.length ? v.entry.duplicate_of : [v.entry.canonical_id]) : v.entry?.possible_duplicate_of ?? [];
  const speaker = v.file.raw.subject_id ? `person #${esc(v.file.raw.subject_id)}` : '<b>no speaker linked</b>';
  const unitWord = v.units.kind === 'pdf_page' ? 'PDF page' : v.units.kind === 'law' ? 'article' : 'paragraph';
  const body = `${banners}
<div class="screen-title"><h1>Flagged candidate ${d.position.n} / ${d.position.of}</h1>
<span class="muted">${esc(v.label)} · source ${v.source.id}: <span lang="${esc(v.source.lang)}">${esc(v.source.title)}</span> · ${d.counts.candidates} left in total · unflagged candidates were accepted automatically · this item <span id="timer">0:00</span></span></div>
${d.onlySkipped ? `<p class="muted">The ${d.counts.candidates} items left were all skipped.</p>` : ''}
<div class="cols">
<div class="panel">
${flagList(v, d.byId)}
${quoteBlock(c.quote_original, c.lang)}
<p class="muted">Source ${esc(c.locator)} · ${checkLine}</p>
${translations(c.lang, c.quote_fr, c.quote_en)}
${blockers}
${candidateFields(c, speaker, v.fixes)}
</div>
<div class="panel">
<h2>Source, ${unitWord} ${esc(c.unit)} <span class="muted">(${v.units.kind === 'pdf_page' ? 'transcription' : esc(v.units.basis ?? 'text')}, the text the program checks against)</span></h2>
${sourcePassage(v.units, c.quote_original, c.unit, v.source.lang)}
<p class="muted">Space scrolls · ${kbd('O')} opens the archived original (<a href="/original/${v.source.id}" target="_blank" rel="noopener noreferrer" id="open-original">source ${v.source.id}</a>)</p>
</div>
</div>
${actionsBar([
    button({ key: 'A', text: 'Accept', act: 'accept', disabled: !v.canAccept, primary: true }),
    button({ key: 'F', text: 'Apply fixes and accept', act: 'accept_with_fixes', disabled: !v.canFix }),
    button({ key: 'E', text: 'Edit, then accept', open: 'edit-panel', disabled: !v.canEdit }),
    button({ key: 'R', text: 'Reject…', open: 'reject-panel', disabled: !v.canReject }),
    button({ key: 'S', text: 'Skip', act: 'skip' }),
    button({ key: 'Z', text: 'Undo', undo: true, spacer: true }),
    button({ key: 'Q', text: 'Verdicts', href: '/verdicts' }),
    button({ key: '?', text: 'Keys', open: 'help-panel' }),
  ])}
${reasonsPanel({
    id: 'reject-panel', action: 'reject', title: `Reject ${v.label}, reason:`, preset: dup ? 1 : null, noteValue: dup ? `duplicate of ${dupIds.join(', ')}` : '',
    reasons: [`<b>Duplicate</b>${dup ? ` — same as ${esc(dupIds.join(', '))} (from the review flag)` : ''}`, 'Not a promise or prediction (an attitude, an effort, a description)', 'The quote is wrong (cut, not in the source, wrong page that cannot be fixed)', 'Other (one sentence required)'],
    noteLabel: 'One more sentence (required for reason 4)',
  })}
${v.canEdit ? candidateEditForm(c) : ''}`;
  return page({ ...d, title: `Candidate ${v.label}`, queue: 'candidate', item: v.id, body });
}

// ---------------------------------------------------------------- queue B

// The publication checks in the wording of design/review-desk.md §5.4, matched on ledger.js's messages.
const BLOCKER_TEXT = [
  [/subject that does not exist/, 'The person this item points to does not exist'],
  [/origin is missing or is not/, "The origin is missing, or is not the person's own public words"],
  [/has no verdict yet/, 'No verdict yet'],
  [/vague or hedged claim can only be/, 'A vague or hedged item can only be “Unverifiable”'],
  [/needs a summary explaining it/, 'Every verdict except “Pending” needs a summary'],
  [/needs one official document, or two independent/, 'This verdict needs one official document, or independent reports from two different publishers (EV-1); a public reversal by the speaker counts only for “Did not come true”, dated between the day the claim was made and its deadline (RN-1)'],
  [/is used as evidence; evidence must be/, 'The evidence includes a speech, a platform, a missing source, or a public reversal by the speaker outside RN-1 row 5 (cited only for “Did not come true”, dated between the day the claim was made and its deadline); evidence must be official documents or independent reports'],
  [/rules the verdict was judged by are not recorded/, 'The rules applied are missing or not rule ids (decision 0014): name them with E'],
  [/missing its French or English version/, 'A French or English version is missing'],
];
export function blockerText(message) {
  return BLOCKER_TEXT.find(([re]) => re.test(message))?.[1] ?? message;
}

// design/review-desk-v2.md: the regions of a verdict page, top to bottom: banners, promise, decision, jury and
// evidence, Details. Our texts are rendered in both page languages; the CSS shows the one of html[data-pl] (§5).

const PROVIDER_NAME = { openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Google', mistral: 'Mistral' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2027-04-03" as "3 April 2027"; anything else as it is. */
function longDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : String(iso ?? '');
}

// A9: an HTML entity left in a text is pointed out, never decoded here (decoding in the view would hide text that
// will be published as it is). The intake decodes them (B2); texts archived before that still hold some.
const ENTITY_RE = /&(#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/i;
function entityNote(text, fix) {
  const m = ENTITY_RE.exec(String(text ?? ''));
  return m ? `<p class="entity-note" lang="en">This text contains an undecoded HTML entity (“${esc(m[0])}”): ${fix}.</p>` : '';
}
const FIX_EDIT = `correct it with ${kbd('E')}`;
const fixSendBack = (n, what) => `send it back (${kbd('B')}, ${n} ${what})`;

/** Our text in both page languages: each copy carries its lang; a missing copy says so. */
function plCopies(fr, en, what, fix = FIX_EDIT) {
  return [['fr', fr], ['en', en]].map(([l, t]) => `<div class="pl" data-pl-only="${l}" lang="${l}">${t
    ? `<p>${esc(t)}</p>${entityNote(t, fix)}`
    : `<p class="muted" lang="en">${LANG_NAME[l]} ${esc(what)} missing</p>`}</div>`).join('');
}
function plInline(fr, en) {
  return [['fr', fr], ['en', en]].filter(([, t]) => t).map(([l, t]) => `<span data-pl-only="${l}" lang="${l}">${esc(t)}</span>`).join('');
}
/** D15: the quote's translations; collapsed until L for a French or English quote, the page language's for any other. */
function quoteTranslations(lang, fr, en) {
  const third = lang !== 'fr' && lang !== 'en';
  return [['fr', fr], ['en', en]].filter(([l]) => l !== lang)
    .map(([l, t]) => `<div class="translation" ${third ? `data-pl-only="${l}"` : 'data-tr'} lang="${l}"><span class="label" lang="en">${LANG_NAME[l]} translation</span><p>${t ? esc(t) : '<i lang="en">missing</i>'}</p></div>`)
    .join('');
}

/** What the votes say, in the words of §2.4. B1 (the majority pre-selects) is not built: `majority` stays false today. */
function juryState(v) {
  const counts = [...v.tally.values()].sort((a, b) => b - a);
  const ratio = counts.length === 1 ? `${counts[0]} : 0` : counts.join(' : ');
  const pick = v.valid.length >= 2 && !v.preselect && !v.adopted && !(v.ws.verdict && !v.stale);
  const majority = !!v.preselect && !v.unanimous;
  const tie = counts.length > 1 && counts[0] === counts[1];
  const word = v.unanimous ? 'agree' : majority ? 'majority' : v.valid.length === 2 && counts.length === 2 ? 'disagree' : tie ? 'tie' : 'split';
  const top = [...v.tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { counts, ratio, pick, majority, tie, word, top };
}

function stopHint(stop, direct) {
  const s = `${stop} ${blockerText(stop)}`;
  if (/tick it \(T\)/.test(s)) return `Press ${kbd('T')}.`;
  if (/needs a summary|has no verdict yet|rules applied|vague or hedged|\(E\)/.test(s)) return `Fix it here with ${kbd('E')}.`;
  if (/French or English version/.test(s)) return `This is fixed in the translation step, not here: ${kbd('S')} to skip, or ${kbd('B')} to send back (${direct ? 3 : 4}, Translation).`;
  return `This cannot be fixed here: ${kbd('S')} to skip, or ${kbd('B')} to send back.`;
}
function stopsBanner(stops, bilingual, direct) {
  if (!stops.length) return '';
  const item = (s) => `<li>${esc(blockerText(s))}${/missing its French or English version/.test(s) && bilingual.length ? `:<ul>${bilingual.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : ''} <span class="hint">${stopHint(s, direct)}</span></li>`;
  return `<div class="banner" role="alert" id="stops"><p><b>Cannot publish yet:</b></p><ul>${stops.map(item).join('')}</ul></div>`;
}
function pickBanner(v, js) {
  const n = v.p.votes.length;
  const keys = n === 2 ? `${kbd('1')} or ${kbd('2')}` : `${kbd('1')}–${kbd(String(n))}`;
  const own = `or write your own with ${kbd('E')}.`;
  const text = js.word === 'disagree' ? `The two votes disagree: pick one with ${keys}, ${own}`
    : js.tie ? `The votes are tied ${js.ratio}: pick one with ${keys}, ${own}`
      : `The votes are split ${js.ratio}. Nothing is pre-selected on a split: pick one with ${keys}, ${own}`;
  return `<div class="banner" role="alert" id="pick"><p>${text}</p></div>`;
}

const enteredWords = (v) => (v.entered === 'auto' ? 'auto-accepted' : v.entered === 'candidate' ? 'accepted from the candidate queue' : 'entered outside the desk');
const statusWords = (v) => (v.published === 0 ? 'first publication' : v.unconfirmed ? '<b>unconfirmed changes</b>' : 'published');
const statusLine = (v) => `<p class="status"><b>${v.stops.length ? 'Cannot confirm yet: see the top of the page' : 'All checks pass'}</b></p>`;
// Decision 0027: no undo countdown; a mistaken confirmation is corrected by a new ledger version.
const PUBLISH_NOTE = `${kbd('C')} publishes permanently, at once`;
function detailsGrid(rows) {
  return `<dl class="details-grid">${rows.map(([k, val]) => `<div><dt>${k}</dt><dd>${val}</dd></div>`).join('')}</dl>`;
}

function promiseCard(d, c, v, { criteria = true, passage = '', fix }) {
  const role = plInline(c.speaker_role_fr, c.speaker_role_en);
  const meta = [label('type', c.type), label('domain', c.domain), label('verifiability', c.verifiability)].map(esc).join(' · ');
  const basis = c.deadline_basis ? label('deadline_basis', c.deadline_basis) : '';
  const due = c.deadline
    ? `<li><b>${esc(longDate(c.deadline))}</b> · ${basis ? `${esc(basis[0].toUpperCase() + basis.slice(1))} deadline` : 'Deadline'}</li>`
    : '<li class="none">No deadline</li>';
  const left = `${quoteBlock(c.quote_original, c.lang)}${entityNote(c.quote_original, fix)}${quoteTranslations(c.lang, c.quote_fr, c.quote_en)}<p class="muted">${meta}</p>${passage}`;
  return `<section class="card promise" aria-label="The promise">
<div class="card-head"><p><b>${d.subject ? nameHtml(d.subject.name, d.subject.name_native, d.subject.country) : esc(`person #${c.subject_id}`)}</b>${role ? ` · ${role}` : ''}</p><p class="muted">${esc(label('type', c.type))} #${esc(v.claimId)}</p></div>
${criteria ? `<div class="split split-7-5"><div>${left}</div><div><h2>Criteria</h2>${plCopies(c.criteria_fr, c.criteria_en, 'criteria', fix)}</div></div>` : `<div>${left}</div>`}
<ol class="rail" aria-label="Dates"><li><b>${esc(longDate(c.said_on))}</b> · <span class="doc-title" lang="${esc(d.origin?.lang)}">${esc(d.origin?.title ?? '')}</span>, ${esc(c.source_locator)}</li>${due}</ol>
</section>`;
}

function chosenLine(v, js) {
  if (v.adopted) return `Vote ${esc(v.adopted)} adopted`;
  if ((!v.ws.verdict || v.stale) && v.preselect) {
    if (js.majority) return `Majority ${js.ratio} · vote ${esc(v.preselect)} pre-selected; ${kbd('1')}–${kbd(String(v.p.votes.length))} adopts another`;
    const ns = v.valid.map((x) => x.n);
    return `Votes ${ns.slice(0, -1).join(', ')} and ${ns.at(-1)} agree · vote ${esc(v.preselect)} pre-selected`;
  }
  if (v.stale) return `Your decision on round ${esc(v.verdictRound ?? '?')} (older votes)`;
  if (v.ws.verdict) return `Edited at the desk (decided by ${esc(v.ws.verdict.decided_by)})`;
  return 'No vote chosen';
}

function voteCard(x, v, js, excerptIndex) {
  const vote = x.vote;
  // A verdict from an older round does not count: the newest round's vote is what is pre-selected.
  const mark = v.adopted === x.n ? 'adopted' : (!v.ws.verdict || v.stale) && v.preselect === x.n ? 'pre-selected' : '';
  const cites = (vote.evidence ?? []).map((e) => {
    const i = excerptIndex(e);
    return i ? `<a href="#x${i}">[${i}]</a>` : `<span class="muted">source ${esc(e?.source_id)}</span>`;
  }).join(' ');
  const rules = Array.isArray(vote.rules_applied) && vote.rules_applied.length ? vote.rules_applied.join(', ') : 'none named';
  const inMajority = x.valid && vote.verdict === js.top;
  return `<article class="vote${mark ? ' chosen' : ''}" aria-label="Vote ${x.n}${mark ? `, ${mark}` : ''}">
<p><b>Vote ${x.n} · ${esc(PROVIDER_NAME[vote.provider] ?? vote.provider ?? '?')}</b> <span class="muted">${esc(vote.model ?? '?')} · ${esc(label('channel', vote.channel))}</span></p>
${x.valid ? '' : `<p class="ok-line">This vote failed the program's check: ${esc(x.problems.join('; '))}. It does not count towards agreement.</p>`}
<p>${verdictChip(vote.verdict)}${mark ? ` <b class="marker">${mark}</b>` : ''}</p>
${plCopies(vote.summary_fr, vote.summary_en, 'summary')}
${vote.open_question_fr || vote.open_question_en ? `<div class="oq"><span class="label">What is missing</span>${plCopies(vote.open_question_fr, vote.open_question_en, 'version')}</div>` : ''}
<p class="muted">Cited: ${cites || 'nothing'}</p>
<details><summary>Reasoning (working notes, not published)</summary><p>${esc(vote.reasoning ?? '')}</p><p class="muted">Rules named by this vote: ${esc(rules)}</p></details>
${x.sessionUnrecorded ? '<details><summary>Session not named</summary><p class="muted">This Claude vote does not name its session (made_by.session), so the program cannot check that the judge was not the session that cut the pack. Votes from the isolated command-line judge always name one, so this one was made another way (for example by a subagent, the way used before 2026-11-23). A vote that names a session is not thereby shown to be independent: vote files are not signed.</p></details>' : ''}
${js.majority && x.valid ? `<p class="${inMajority ? 'in-majority' : 'muted'}">${inMajority ? 'In the majority' : 'Not in the majority'}</p>` : ''}
</article>`;
}

function juryCard(d, v, js, excerptIndex) {
  // F2: one seat per company of the jury table, in its order. The round's own jury (as it was closed, not today's
  // settings) decides who sat; the other companies are reserved, so the block fits 2 to 4 votes.
  const companies = Object.keys(JURY_ROUTES);
  const members = v.p.closed ? roundMembers(v.p.closed).filter((p) => companies.includes(p)) : null;
  const active = members?.length ?? 0;
  const seat = (provider) => {
    const name = `<b>${esc(PROVIDER_NAME[provider] ?? provider)}</b>`;
    if (!members.includes(provider)) return `<li class="seat reserved">${name} · Reserved</li>`;
    const x = v.p.votes.find((y) => y.valid && y.vote?.provider === provider);
    if (x) return `<li class="seat">${name} · Vote ${x.n} ${verdictChip(x.vote.verdict)}</li>`;
    return `<li class="seat">${name} · <span class="muted">No vote this round</span></li>`;
  };
  const head = v.valid.length < 2 ? `Jury: ${v.valid.length} valid vote${v.valid.length === 1 ? '' : 's'}` : `Jury: ${js.ratio} ${js.word}`;
  return `<section class="card jury" aria-label="Jury">
<h2>${head}</h2>
<p class="muted">Round ${esc(v.round ?? 'none')}${members ? ` · ${active} active, ${companies.length - active} reserved` : ''}</p>
${v.valid.length < 2 ? '<p class="muted">At least two different models must give a vote that passes the program\'s check.</p>' : ''}
${members ? `<ul class="seats" aria-label="Jury seats">${companies.map(seat).join('')}</ul>` : ''}
<div class="votes">${v.p.votes.map((x) => voteCard(x, v, js, excerptIndex)).join('')}</div>
</section>`;
}

/** The rule ids of a verdict row (JSON text) or a vote (list). */
function rulesOf(x) {
  if (Array.isArray(x?.rules_applied)) return x.rules_applied;
  try {
    const list = JSON.parse(x?.rules_applied ?? 'null');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Decision 0014: the rules applied, each with its plain words from the standard of that version. */
function rulesLine(verdict, standard) {
  const ids = rulesOf(verdict);
  if (!ids.length) return '<p class="muted">Rules applied: none named.</p>';
  const words = ids.map((id) => `<b class="rule-id">${esc(id)}</b> ${esc((standard?.rules.get(id)?.en ?? '(not a rule of the current standard)').replace(/\.$/, ''))}`);
  return `<p class="muted">Rules applied (verdict standard ${esc(verdict.rules_version ?? standard?.version ?? '?')}): ${words.join('; ')}. Correct them with ${kbd('E')}.</p>`;
}
const rulesDetails = (verdict, html) => `<details class="rules"><summary>Rules applied (${rulesOf(verdict).length})</summary>${html}</details>`;

/** The action bar (§2.1): one row; B, K, X and T sit in "More", and their keys work with the menu closed. */
function verdictBar({ confirm, adopt = [], edit, more }) {
  return `<div class="actions" role="toolbar" aria-label="Actions">${confirm}${adopt.length ? `<span class="adopt"><span class="muted">Adopt vote</span>${adopt.join('')}</span>` : ''}${edit}${button({ key: 'S', text: 'Skip', act: 'skip' })}<details class="more"><summary>More ▾</summary><div class="menu">${more.join('')}</div></details><span class="end">${button({ key: 'Z', text: 'Undo', undo: true, tertiary: true })}${button({ key: 'Q', text: 'Candidates', href: '/candidates', tertiary: true })}${button({ key: '?', text: 'Keys', open: 'help-panel', tertiary: true })}</span></div>`;
}
const rejectButton = (v) => button({ key: 'X', text: 'Reject item…', open: 'reject-claim-panel', disabled: v.published > 0, title: v.published > 0 ? 'Published items can only be withdrawn' : null });
const dialogHead = (title) => `<div class="dialog-head"><h2>${title}</h2><span class="muted">${kbd('Esc')} Discard</span></div>`;
const dialogFoot = (note) => `<div class="dialog-foot"><p class="muted">${note}</p><button type="button" data-close>${kbd('Esc')} Discard</button><button type="submit" class="primary">${kbd('Ctrl+Enter')} Save</button></div>`;

function verdictEditForm(v) {
  const fromVote = v.preselect ? v.p.votes.find((x) => x.n === v.preselect).vote : null;
  const cur = (v.stale ? fromVote : v.ws.verdict ?? fromVote) ?? {};
  const area = (name, labelText, lang) => `<div><label class="label" for="v-${name}">${esc(labelText)}</label><textarea id="v-${name}" name="${name}" rows="3" lang="${esc(lang)}">${esc(cur[name] ?? '')}</textarea></div>`;
  return `<form class="panel edit dialog" id="edit-panel" data-action="edit" role="dialog" aria-label="Edit summary" hidden>
${dialogHead(`Edit summary · item #${esc(v.claimId)}`)}
<div><label class="label" for="v-verdict">Verdict (changing it records the decision as yours, not the jury's)</label>
<select id="v-verdict" name="verdict">${VERDICT_ORDER.map((k) => `<option value="${esc(k)}"${k === cur.verdict ? ' selected' : ''}>${esc(label('verdict', k))}</option>`).join('')}</select></div>
<div class="grid-2">
${area('summary_fr', 'Summary FR', 'fr')}
${area('summary_en', 'Summary EN', 'en')}
${area('open_question_fr', 'What is missing FR (for “To be assessed”; for “Unverifiable”: why it cannot be checked)', 'fr')}
${area('open_question_en', 'What is missing EN (for “To be assessed”; for “Unverifiable”: why it cannot be checked)', 'en')}
</div>
<div><label class="label" for="v-rules_applied">Rules applied (ids, verdict standard ${esc(v.standard?.version ?? '?')}; blank keeps the current ones)</label><input id="v-rules_applied" name="rules_applied" value="${esc(rulesOf(cur).join(', '))}" autocomplete="off"></div>
<p class="muted">${v.standard ? [...v.standard.rules.values()].map((r) => `<b class="rule-id">${esc(r.id)}</b> ${esc(r.en)}`).join(' · ') : ''}</p>
<p class="form-error" role="alert" hidden></p>
${dialogFoot('Ctrl+Enter save · Esc discard. The publication check runs again after saving.')}
</form>`;
}

/** desk-admin §4, §7: one muted line on an item reopened from Admin, saying what is public now. */
function reopenLine(r) {
  if (!r) return '';
  if (r.withdrawn) return `<p class="muted reopened">Withdrawn on ${esc(longDate(r.since))} with the reason “<span lang="en">${esc(r.noteEn)}</span>”. C publishes it again; the withdrawal stays in its public history.</p>`;
  return `<p class="muted reopened">Reopened for correction from Admin. Public now: ${verdictChip(r.verdict)} (since ${esc(longDate(r.since))}). C writes a new public version; the history will say what changed.</p>`;
}

const QUOTE_CHARS = 200;
/** A batch key as shown: the pack folder relative to data/candidates, or the vague and hedged items. */
const batchLabel = (key) => (key === 'direct' ? 'vague or hedged items (no pack)' : String(key).replace(/^pack:/, ''));
/** Decision 0027: the batch picker, one link per pack folder with its items waiting; the shown batch is marked. */
function batchNav(batches = [], current = null) {
  if (!batches.length) return '';
  return `<nav class="batches" aria-label="Batches"><span class="muted">Batch</span>${batches.map((b) => `<a href="/verdicts?batch=${esc(encodeURIComponent(b.name))}"${b.name === current ? ' aria-current="page"' : ''}>${esc(batchLabel(b.name))} · ${esc(b.waiting)}</a>`).join('')}</nav>`;
}
/**
 * Decision 0027: the unanimous list at the top of the batch. One line per item (speaker, quote in its language, verdict),
 * ticked by default; one button confirms the ticked ones, each through the same path as C. The line carries the round
 * and the hash of what C would publish, as C does, so an item that changed since is refused, not published unseen.
 */
function unanimousCard(list = []) {
  if (!list.length) return '';
  const short = (q) => (q.length > QUOTE_CHARS ? `${q.slice(0, QUOTE_CHARS).trimEnd()}…` : q);
  const line = (x) => `<li><label><input type="checkbox" name="unanimous" value="${esc(x.id)}" data-round="${esc(x.round)}" data-shown="${esc(x.shown)}" checked> <b>${nameHtml(x.speaker, x.speakerNative, x.speakerCountry)}</b> · <q lang="${esc(x.lang)}">${esc(short(x.quote))}</q> · ${verdictChip(x.verdict)}${x.waived?.pdfs.length ? ' · <b>original PDF not opened</b>' : ''}${x.waived?.publishers.length ? ' · <b>official publisher not ticked</b>' : ''}</label> <a href="/verdicts?item=${esc(encodeURIComponent(x.id))}">look at it</a></li>`;
  return `<section class="card unanimous" aria-labelledby="unanimous-title">
<h2 id="unanimous-title">Unanimous: ${esc(list.length)} item${list.length === 1 ? '' : 's'} where every juror gave the same verdict and every check passes</h2>
<p class="muted">Untick a line to review that item one by one. Each ticked item is written to the ledger at once, as confirmed by you (decision 0027).</p>
<ul class="unanimous-list">${list.map(line).join('')}</ul>
<p class="form-error" role="alert" hidden></p>
<button type="button" data-bulk class="primary">Confirm <span data-bulk-n>${esc(list.length)}</span></button>
</section>`;
}

/**
 * Decision 0037: the split items of the batch, grouped by pattern. A group's samples are reviewed one by one as usual;
 * once each was confirmed with the majority verdict, one button publishes the ticked rest by majority. Each rest line
 * shows the minority juror's reason, so a doubtful item can be unticked and reviewed one by one.
 */
/** Fable review of PR 1, P1-4: what was published from the phone since the founder last said "Seen" here. */
function phoneCard(list = []) {
  if (!list.length) return '';
  const line = (x) => `<li>item #${esc(x.claimId)} · <b>${nameHtml(x.speaker ?? '', x.speakerNative, x.speakerCountry)}</b> · ${verdictChip(x.verdict)} · ledger entry ${esc(x.publicationId)}${x.majorityBatch ? ' · rest by majority' : ''} · clicked ${esc(String(x.clickedAt ?? '').slice(0, 16).replace('T', ' '))} · <a href="/admin?item=${esc(x.claimId)}">look at it</a></li>`;
  return `<section class="card phone" aria-labelledby="phone-title">
<h2 id="phone-title">Published from the phone since your last visit: ${esc(list.length)}</h2>
<p class="muted">Each line is a ledger entry the review page's answers wrote, as confirmed by you. If one is not what you clicked, withdraw it in Admin.</p>
<ul class="unanimous-list">${list.map(line).join('')}</ul>
<p class="form-error" role="alert" hidden></p>
<button type="button" data-phone-seen="${esc(list.at(-1).id)}" class="primary">Seen</button>
</section>`;
}

function groupsCard(groups = []) {
  if (!groups.length) return '';
  const short = (q) => (q.length > QUOTE_CHARS ? `${q.slice(0, QUOTE_CHARS).trimEnd()}…` : q);
  const who = (x) => `<b>${nameHtml(x.speaker, x.speakerNative, x.speakerCountry)}</b> · <q lang="${esc(x.lang)}">${esc(short(x.quote))}</q>`;
  const group = (g) => `<div class="split-group" data-group="${esc(g.id)}">
<h3>${verdictChip(g.majority)} by majority, minority ${g.minority.map((v) => verdictChip(v)).join(' ')}: ${esc(g.samples.length + g.rest.length)} item(s)</h3>
<p class="muted">Samples: ${esc(g.agreed)} of ${esc(g.needed)} confirmed with the majority verdict.${g.samples.length ? ` Review one by one: ${g.samples.map((x) => `<a href="/verdicts?item=${esc(encodeURIComponent(x.id))}">item #${esc(x.claimId)}</a>`).join(', ')}.` : ''}</p>
${g.rest.length ? `<ul class="unanimous-list">${g.rest.map((x) => `<li><label><input type="checkbox" name="majority-rest" value="${esc(x.id)}" data-round="${esc(x.round)}" data-shown="${esc(x.shown)}" checked> ${who(x)}</label> <a href="/verdicts?item=${esc(encodeURIComponent(x.id))}">look at it</a>${x.minority.map((v) => `<br><span class="muted">Minority (${esc(v.provider)}, ${esc(label('verdict', v.verdict))}): ${esc(v.reasoning ?? '')}</span>`).join('')}</li>`).join('')}</ul>
<p class="form-error" role="alert" hidden></p>
<button type="button" data-majority-batch="${esc(g.id)}" class="primary"${g.ready ? '' : ' disabled'}>Publish rest by majority (<span data-bulk-n>${esc(g.rest.length)}</span>)</button>${g.ready ? '' : ' <span class="muted">Confirm the samples with the majority verdict first.</span>'}` : ''}
</div>`;
  return `<section class="card unanimous split-groups" aria-labelledby="groups-title">
<h2 id="groups-title">Split verdicts by pattern (decision 0037)</h2>
<p class="muted">Untick a line to review that item one by one. Each published item is written to the ledger at once, as confirmed by you.</p>
${groups.map(group).join('')}
</section>`;
}

export function renderVerdictPage(d) {
  const v = d.view;
  const unlinked = d.unlinked.length ? `<details class="muted"><summary>${d.unlinked.length} evidence pack(s) without a workspace item</summary><ul>${d.unlinked.map((u) => `<li><span class="mono">${esc(u.path)}</span>: ${esc(u.why)}</li>`).join('')}</ul></details>` : '';
  const top = `${phoneCard(d.phone)}${batchNav(d.batches, d.batch)}${unanimousCard(d.unanimous)}${groupsCard(d.groups)}`;
  if (!v) {
    const none = d.unanimous?.length ? 'Nothing else in this batch to review one by one.' : `No verdicts waiting in this batch. Today: ${d.today.confirmed} confirmed, ${d.today.sentBack} sent back.`;
    const body = `<div class="panel"><p>${none}</p><p class="muted">${d.counts.candidates} flagged candidates left: press ${kbd('Q')} to switch.</p></div>${unlinked}${actionsBar([button({ key: 'Q', text: 'Candidates', href: '/candidates' }), button({ key: 'Z', text: 'Undo', undo: true, spacer: true })])}`;
    return page({ ...d, title: 'Verdicts', queue: 'verdict', top, body });
  }
  if (v.direct) return renderDirectPage(d, unlinked, top);
  const c = v.ws.claim;
  const pack = v.p.pack;
  const excerpts = pack.excerpts ?? [];
  const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const excerptIndex = (e) => {
    const i = excerpts.findIndex((x) => x.source_id === e?.source_id && norm(x.text).includes(norm(e?.excerpt)));
    return i >= 0 ? i + 1 : null;
  };
  const src = (id) => d.sources.get(id);
  const after = v.after.state;
  const js = juryState(v);
  // The Pick banner says what the split stop says; it is not said twice.
  const stops = js.pick ? v.stops.filter((s) => !/nothing is pre-selected on a split/.test(s)) : v.stops;
  const cited = new Set(after.evidence.map(excerptIndex).filter(Boolean));
  const evNumbers = after.evidence.map((e) => {
    const i = excerptIndex(e);
    return i ? `<a href="#x${i}">[${i}]</a>` : `(${esc(e.locator)})`;
  }).join(' ');
  const unticked = new Set((v.officials ?? []).map((o) => o.sourceId));
  const pdfLink = (s) => {
    if (s?.media_type !== 'application/pdf') return '';
    const needed = (v.toOpen ?? []).includes(s.id);
    const done = (v.figures ?? []).includes(s.id) && !needed;
    return ` · <a class="open-pdf" data-needed="${needed ? 1 : 0}" href="/original/${esc(s.id)}?view=${esc(d.viewNonce ?? '')}" target="_blank" rel="noopener noreferrer">open the original PDF${needed ? ' (quotes figures)' : ''}</a>${done ? ' <span class="muted">(opened)</span>' : ''}`;
  };
  const fixPack = fixSendBack(1, 'Evidence pack');

  // D15 item 3 (changes decision 0012 A4): consecutive excerpts of one document form a group, and its heading carries
  // kind and publisher once, so a wrong label is still seen right above the words it labels. Pack order is kept.
  const groups = [];
  excerpts.forEach((x, i) => {
    const last = groups.at(-1);
    if (last && last.sourceId === x.source_id) last.items.push([x, i + 1]);
    else groups.push({ sourceId: x.source_id, items: [[x, i + 1]] });
  });
  const excerptItem = (s) => ([x, n]) => {
    // Fable review 6 A5: an excerpt that does not start or end at a sentence or unit boundary may cut off a qualifier.
    const cut = (v.p.checked.flags ?? []).filter((f) => f.excerpt === n).map((f) => f.flag);
    const row = after.evidence.find((e) => excerptIndex(e) === n) ?? null;
    const missing = missingTranslations(s?.lang, row);
    return `<li class="excerpt${cited.has(n) ? ' cited' : ''}" id="x${n}"><p class="x-head"><span class="n">[${n}]</span> ${cited.has(n) ? 'Cited in verdict' : 'Not cited'} · ${esc(x.locator)}${missing.length ? ` · <b class="missing-translation">${esc(missing.join(', '))}</b>` : ''}</p>${quoteBlock(x.text, s?.lang)}${entityNote(x.text, fixPack)}${excerptTranslations(s?.lang, row, v.p.translations?.get(n), x)}${cut.length ? `<p class="muted"><b>Check the cut:</b> this excerpt ${esc(cut.join('; '))}.</p>` : ''}</li>`;
  };
  const docs = groups.map((g) => {
    const s = src(g.sourceId);
    return `<div class="doc"><p class="doc-head"><span class="muted">${esc(label('kind', s?.kind))}</span> · <b lang="${esc(s?.lang)}">${esc(s?.publisher ?? '?')}</b> · <span class="doc-title" lang="${esc(s?.lang)}">${esc(s?.title ?? `source ${g.sourceId}`)}</span>, ${esc(s?.published_on ? longDate(s.published_on) : 'no date')}${pdfLink(s)}${unticked.has(s?.id) ? ` · <b>first use of this official publisher: tick it with ${kbd('T')}</b>` : ''}</p><ol class="excerpts">${g.items.map(excerptItem(s)).join('')}</ol></div>`;
  }).join('');
  // Decision 0012 item 1, Fable review 6 A9: per cited source, what the pack covers; "read" is the cutter's declaration.
  const coverage = (v.p.checked.coverage ?? []).filter((x) => x.cited).map((x) => {
    const s = src(x.source_id);
    // Decision 0025: reading is proportionate, so the cutter's reason for what was skipped is shown, not only counted.
    const why = (Array.isArray(pack.read) ? pack.read : []).find((r) => r?.source_id === x.source_id)?.not_read_why;
    const whyNote = typeof why === 'string' && why.trim() ? ` · <b>Why not read:</b> ${esc(why.trim())}` : '';
    return `<li>source ${esc(x.source_id)} · <span class="doc-title" lang="${esc(s?.lang)}">${esc(s?.title ?? '')}</span>: ${esc(x.excerpted.length)} of ${esc(x.units)} units excerpted · ${esc(x.read_not_excerpted)} declared read, not excerpted · ${esc(x.not_read.length)} not read${x.not_read.length ? ` (${esc(x.not_read.slice(0, 12).join(', '))}${x.not_read.length > 12 ? '…' : ''})` : ''} · ${esc(x.not_transcribed.length)} not transcribed${whyNote}</li>`;
  }).join('');
  const packSources = (pack.sources ?? []).map((x) => src(x.source_id)).filter(Boolean);
  // Fable review 6 re-check R2: a given source that could be evidence but has no excerpt is listed in the open, with
  // the cutter's reason, so a relevant document left out cannot hide in the collapsed list.
  const listedIds = new Set((pack.sources ?? []).map((x) => x.source_id));
  const evidenceKinds = new Set(['law', 'gazette', 'statistic', 'budget', 'parliament', 'court', 'audit', 'official', 'media', 'dataset_study', 'renunciation']);
  const uncitedRows = (pack.considered_not_used ?? []).filter((u) => !listedIds.has(u.source_id) && evidenceKinds.has(src(u.source_id)?.kind));
  const uncitedEvidence = uncitedRows.length
    ? `<div class="ok-line"><p><b>Given as possible evidence, not excerpted (${uncitedRows.length}):</b> check the reason.</p><ul>${uncitedRows.map((u) => {
      const s = src(u.source_id);
      return `<li>source ${esc(u.source_id)} · ${esc(label('kind', s?.kind))} · <span class="doc-title" lang="${esc(s?.lang)}">${esc(s?.title ?? '')}</span>, ${esc(s?.publisher ?? '')}${u.locator ? `, ${esc(u.locator)}` : ''} — why: “${esc(u.why)}”</li>`;
    }).join('')}</ul></div>`
    : '';
  const docCount = new Set(excerpts.map((x) => x.source_id)).size;
  const evidence = `<section class="card evidence" aria-label="Evidence">
<h2>Evidence: ${excerpts.length} excerpt${excerpts.length === 1 ? '' : 's'}</h2>
<p class="muted">${docCount} document${docCount === 1 ? '' : 's'} · ${cited.size ? `cited ${[...cited].sort((a, b) => a - b).map((n) => `[${n}]`).join(' ')}` : 'none cited'}</p>
${v.p.checked.problems.length ? `<p class="ok-line"><b>The evidence pack fails its check:</b> ${esc(v.p.checked.problems.join('; '))}</p>` : ''}
${docs}
${v.p.translationProblems?.length ? `<p class="ok-line"><b>The translations file is not used where it fails its check:</b> ${esc(v.p.translationProblems.join('; '))}</p>` : ''}
${uncitedEvidence}
${coverage ? `<details><summary>Coverage per cited source</summary><p class="muted">Units as the program numbers them; "declared read" is the cutter's word, not checked.</p><ul class="muted">${coverage}</ul></details>` : ''}
<details id="unused"><summary>Considered, not used: ${(pack.considered_not_used ?? []).length} (${kbd('U')})</summary>
<ul>${(pack.considered_not_used ?? []).map((u) => {
    const s = src(u.source_id);
    return `<li>${esc(label('kind', s?.kind))} · <span lang="${esc(s?.lang)}">${esc(s?.title ?? `source ${u.source_id}`)}</span>, ${esc(u.locator ?? '')}${u.text ? ` — <span lang="${esc(s?.lang)}">“${esc(u.text)}”</span>` : ''} — “${esc(u.why)}”</li>`;
  }).join('')}</ul></details>
<details><summary>Gaps</summary><p>${esc(pack.gaps ?? 'none')}</p></details>
</section>`;

  const n = v.p.votes.length;
  const summary = js.pick
    ? `<p class="muted">Pick a vote (${kbd('1')}–${kbd(String(n))}) or write your own (${kbd('E')}).</p>`
    : after.verdict
      ? `${plCopies(after.verdict.summary_fr, after.verdict.summary_en, 'summary')}<p class="muted"><span data-pl-only="en">Also published: the French summary</span><span data-pl-only="fr">Also published: the English summary</span> (${kbd('L')})</p>${after.verdict.open_question_fr || after.verdict.open_question_en ? `<div class="oq"><span class="label">What is missing</span>${plCopies(after.verdict.open_question_fr, after.verdict.open_question_en, 'version')}</div>` : ''}`
      : '<p class="muted">Nothing to publish yet.</p>';
  const decision = `<section class="card decision" aria-labelledby="decision-title">
<h1 id="decision-title">What C will publish</h1>
${reopenLine(v.reopen)}
<div class="split split-5-7">
<div>${statusLine(v)}${js.pick || !after.verdict ? '<p class="no-verdict">No verdict yet</p>' : `<p>${verdictChip(after.verdict.verdict, true)}</p>`}<p class="muted">${js.pick && !v.stale ? '' : chosenLine(v, js)}</p></div>
<div>${summary}
<p class="muted foot">${after.verdict && !js.pick ? `Based on excerpts ${evNumbers || 'none'} · ` : ''}${PUBLISH_NOTE}</p>
${after.verdict && !js.pick ? rulesDetails(after.verdict, rulesLine(after.verdict, d.standard)) : ''}</div>
</div>
</section>`;

  const roundText = v.round ?? (v.p.closed ? `none (closed round ${v.p.closed.round} not recorded)` : 'none closed');
  const details = `<details class="card details"><summary>Item #${esc(v.claimId)} · ${enteredWords(v)} · jury round ${esc(roundText)}</summary>
${detailsGrid([
    ['Item', `#${esc(v.claimId)}`], ['Entered', enteredWords(v)], ['Jury round', esc(roundText)],
    ['Evidence pack', `<span class="mono">${esc(v.p.packSha256.slice(0, 4))}…${esc(v.p.packSha256.slice(-4))}</span>`],
    ['Cut by', `${esc(pack.made_by?.model ?? '?')} (${esc(label('channel', pack.made_by?.channel))})`],
    ['Pack prompt', `<span class="mono">${esc(pack.header?.prompt_version ?? 'none')}</span>`], ['Status', statusWords(v)],
  ])}
${unlinked}
</details>`;

  const confirmBlockedBy = v.canConfirm ? null : stops.length ? 'stops' : js.pick ? 'pick' : null;
  const body = `<div class="v2">
${v.waived?.pdfs.length ? `<p class="ok-line">Original PDF not opened (not required, decision 0027 addendum 2): source ${v.waived.pdfs.map(esc).join(', source ')}.</p>` : ''}
${v.waived?.publishers.length ? `<p class="ok-line">The three jurors agree, so ticking a first-time official publisher is not required (decision 0027 addendum): ${v.waived.publishers.map((x) => `official publisher “${esc(x)}” not ticked`).join('; ')}.</p>` : ''}
${v.recheck ? `<p class="warn"><b>${esc(v.recheck)}.</b> Only the newest votes (round ${esc(v.round)}) are shown; your earlier decision was on round ${esc(v.verdictRound ?? 'unknown')}.</p>` : ''}
${stopsBanner(stops, v.bilingual, false)}
${js.pick ? pickBanner(v, js) : ''}
${v.changed.length ? `<p class="ok-line">Unconfirmed changes since the last ledger entry: ${v.changed.map(esc).join(', ')}</p>` : ''}
${d.onlySkipped ? `<p class="muted">The ${d.counts.verdicts} items left were all skipped.</p>` : ''}
${promiseCard(d, c, v, {
    fix: fixSendBack(3, 'The item itself'),
    passage: v.entered === 'auto' ? `<details id="passage"><summary>Source passage (${kbd('P')}) · auto-accepted item: this is the first time a person sees it</summary>${d.originUnits ? sourcePassage(d.originUnits, c.quote_original, passageUnit(d.originUnits, c.quote_original), d.origin?.lang) : ''}</details>` : '',
  })}
${decision}
<div class="pair${n <= 2 ? ' even' : ''}">${juryCard(d, v, js, excerptIndex)}${evidence}</div>
${details}
</div>
${verdictBar({
    confirm: button({
      key: 'C', text: 'Confirm and publish', act: 'confirm', disabled: !v.canConfirm, primary: true, describedby: confirmBlockedBy,
      toast: `Item #${v.claimId} · ${label('verdict', after.verdict?.verdict)} · ${d.subject?.name ?? `person #${c.subject_id}`}`,
    }),
    adopt: v.p.votes.map((x) => button({ key: String(x.n), act: 'adopt', vote: x.n, disabled: !x.valid || v.adopted === x.n, aria: `Adopt vote ${x.n}` })),
    edit: button({ key: 'E', text: 'Edit summary', open: 'edit-panel' }),
    more: [
      button({ key: 'B', text: 'Send back…', open: 'send-back-panel' }),
      button({ key: 'K', text: 'Wrong kind…', open: 'wrong-kind-panel' }),
      rejectButton(v),
      ...(v.officials?.length ? [button({ key: 'T', text: `Tick “${v.officials[0].publisher}” as official`, act: 'tick_publisher' })] : []),
    ],
  })}
<p hidden>${button({ key: 'U', text: 'Considered, not used', open: 'toggle:unused' })}${v.entered === 'auto' ? button({ key: 'P', text: 'Source passage', open: 'toggle:passage' }) : ''}</p>
<form class="panel reasons kinds dialog" id="wrong-kind-panel" data-action="wrong_kind" role="dialog" aria-label="Wrong kind" hidden>
<h2>Send item #${v.claimId} back: which source has the wrong kind?</h2>
<ol>${packSources.map((s, i) => `<li><label><input type="radio" name="source" value="${esc(s.id)}" data-n="${i + 1}"${i === 0 ? ' checked' : ''}> source ${esc(s.id)}: labelled <b>${esc(label('kind', s.kind))}</b>, publisher ${esc(s.publisher)} — <span lang="${esc(s.lang)}">${esc(s.title)}</span></label></li>`).join('')}</ol>
<p class="form-error" role="alert" hidden></p>
<p class="muted">Goes back to the evidence pack (reason 1) with the source named. ${kbd('1')}–${kbd('9')} picks · ${kbd('Enter')} done · ${kbd('Esc')} cancel</p>
</form>
${reasonsPanel({
    id: 'send-back-panel', action: 'send_back', title: `Send item #${v.claimId} back to:`,
    reasons: ['Evidence pack (excerpts insufficient, wrong, or a key passage missing)', 'Jury again (evidence is enough; the verdict or summary is wrong)', 'The item itself (quote, criteria or deadline need changing)', 'Translation'],
    noteLabel: 'One sentence about what is missing (required)',
  })}
${reasonsPanel({
    id: 'reject-claim-panel', action: 'reject_claim', title: `Reject item #${v.claimId} and delete it from the workspace, reason:`,
    reasons: ['Not a promise or prediction', 'Extraction error (quote cut wrongly, wrong page, wrongly split or merged)', 'Duplicate of another item (give the id)', 'Other (one sentence required)'],
    noteLabel: 'One more sentence (the id for reason 3; required for reason 4)',
    extra: `<p class="muted">The item's quote, verdict, evidence and votes are saved in the desk log; ${kbd('Z')} puts it back.</p>`,
  })}
${verdictEditForm({ ...v, standard: d.standard })}`;
  return page({ ...d, title: `Item #${v.claimId}`, queue: 'verdict', item: v.id, round: v.round, shown: v.shown ?? null, votes: n, top, body });
}

/** A vague or hedged item (decision 0012 A5, spec §2.5): no pack, no jury; the founder writes the reason and confirms "Unverifiable". */
function renderDirectPage(d, unlinked, top) {
  const v = d.view;
  const c = v.ws.claim;
  const after = v.after.state;
  const cur = v.ws.verdict ?? {};
  const vague = label('verifiability', c.verifiability);
  const area = (name, labelText, lang) => `<div><label class="label" for="v-${name}">${esc(labelText)}</label><textarea id="v-${name}" name="${name}" rows="4" lang="${lang}">${esc(cur[name] ?? '')}</textarea></div>`;
  const reason = after.verdict?.summary_fr || after.verdict?.summary_en
    ? plCopies(after.verdict.summary_fr, after.verdict.summary_en, 'reason')
    : `<p class="muted">No reason written yet. Press ${kbd('E')} to write it in French and English.</p>`;
  const body = `<div class="v2">
${stopsBanner(v.stops, v.bilingual, true)}
${d.onlySkipped ? `<p class="muted">The ${d.counts.verdicts} items left were all skipped.</p>` : ''}
${promiseCard(d, c, v, {
    criteria: false,
    fix: fixSendBack(2, 'The item itself'),
    passage: `<details id="passage"${v.entered === 'auto' ? ' open' : ''}><summary>Source passage (${kbd('P')})</summary>${d.originUnits ? sourcePassage(d.originUnits, c.quote_original, passageUnit(d.originUnits, c.quote_original), d.origin?.lang) : ''}</details>`,
  })}
<section class="card decision" aria-labelledby="decision-title">
<h1 id="decision-title">What C will publish</h1>
${reopenLine(v.reopen)}
<div class="split split-5-7">
<div>${statusLine(v)}<p>${verdictChip('unverifiable', true)}</p><p class="muted">a ${esc(vague.toLowerCase())} item can only be “Unverifiable”; the reason is yours</p></div>
<div><h2>Why this cannot be checked</h2>${reason}
${after.verdict?.open_question_fr || after.verdict?.open_question_en ? `<div class="oq"><span class="label">Open question</span>${plCopies(after.verdict.open_question_fr, after.verdict.open_question_en, 'version')}</div>` : ''}
<p class="muted foot">No evidence pack, no jury · ${PUBLISH_NOTE}</p>
${after.verdict ? rulesDetails(after.verdict, rulesLine(after.verdict, d.standard).replace(/ Correct them with .*?\.<\/p>$/, '</p>')) : ''}</div>
</div>
</section>
<details class="card details"><summary>Item #${esc(v.claimId)} · ${enteredWords(v)} · ${esc(vague)}</summary>
${detailsGrid([['Item', `#${esc(v.claimId)}`], ['Entered', enteredWords(v)], ['Verifiability', esc(vague)], ['Status', statusWords(v)]])}
${unlinked}
</details>
</div>
${verdictBar({
    confirm: button({
      key: 'C', text: 'Confirm and publish', act: 'confirm', disabled: !v.canConfirm, primary: true, describedby: !v.canConfirm && v.stops.length ? 'stops' : null,
      toast: `Item #${v.claimId} · ${label('verdict', 'unverifiable')} · ${d.subject?.name ?? `person #${c.subject_id}`}`,
    }),
    edit: button({ key: 'E', text: 'Write reason', open: 'edit-panel' }),
    more: [button({ key: 'B', text: 'Send back…', open: 'send-back-panel' }), rejectButton(v)],
  })}
<p hidden>${button({ key: 'P', text: 'Source passage', open: 'toggle:passage' })}</p>
<form class="panel edit dialog" id="edit-panel" data-action="edit" role="dialog" aria-label="Write the reason" hidden>
${dialogHead(`Why this cannot be checked · item #${esc(v.claimId)}`)}
<div class="grid-2">
${area('summary_fr', 'Why this cannot be checked (FR)', 'fr')}
${area('summary_en', 'Why this cannot be checked (EN)', 'en')}
${area('open_question_fr', 'Open question FR: what the wording lacks to be checked (required)', 'fr')}
${area('open_question_en', 'Open question EN: what the wording lacks to be checked (required)', 'en')}
</div>
<p class="form-error" role="alert" hidden></p>
${dialogFoot('Ctrl+Enter save · Esc discard. The verdict is “Unverifiable”.')}
</form>
${reasonsPanel({
    id: 'send-back-panel', action: 'send_back', title: `Send item #${v.claimId} back to:`,
    reasons: ['Extraction (it is not vague or hedged after all: it needs criteria and a jury)', 'The item itself (quote, type or topic)', 'Translation', 'Other'],
    noteLabel: 'One sentence (required)',
  })}
${reasonsPanel({
    id: 'reject-claim-panel', action: 'reject_claim', title: `Reject item #${v.claimId} and delete it from the workspace, reason:`,
    reasons: ['Not a promise or prediction', 'Extraction error (quote cut wrongly, wrong page, wrongly split or merged)', 'Duplicate of another item (give the id)', 'Other (one sentence required)'],
    noteLabel: 'One more sentence (the id for reason 3; required for reason 4)',
  })}`;
  return page({ ...d, title: `Item #${v.claimId}`, queue: 'verdict', item: v.id, shown: v.shown ?? null, top, body });
}

function passageUnit(units, quote) {
  if (!units || units.error) return null;
  const norm = (s) => String(s).replace(/\s+/g, '');
  const q = norm(quote);
  return units.units.find((u) => norm(u.text).includes(q))?.unit ?? units.units[0]?.unit ?? null;
}

// ---------------------------------------------------------------- Admin (design/desk-admin.md, decision 0029)
//
// What is public about an item or a person now, from the ledger snapshot only, and the three things to do about it.
// No red anywhere (§2.3): the final withdrawal button is the ordinary primary style, armed by the page.

/** Public reason presets, French first (§5, §6.2). `{n}` is the number of the item repeated. */
export const ITEM_PRESETS = [
  ['La citation n’a pas pu être rapprochée de la source indiquée.', 'The quote could not be matched to the source cited.'],
  ['Cette fiche reprend la fiche n° {n}.', 'This item repeats item {n}.'],
  ['Cette déclaration n’entre pas dans le champ décrit dans notre méthode.', 'This statement falls outside the scope described in our method.'],
  ['', ''],
];
export const SUBJECT_PRESETS = [
  ['Ces fiches ont été attribuées à une personne qui n’entre pas dans le champ décrit dans notre méthode.', 'These items were attributed to a speaker outside the scope described in our method.'],
  ['La source de ces fiches n’a pas pu être confirmée comme les propos publiés de la personne.', 'The source of these items could not be confirmed as the speaker’s own published words.'],
  ['', ''],
];
const KIND_LABEL = { person: 'Person', party: 'Party', government: 'Government', institution: 'Institution' };
const ADMIN_QUOTE_CHARS = 140;
const cut = (q, n) => (q.length > n ? `${q.slice(0, n).trimEnd()}…` : q);

function adminItemLink(x) {
  const chip = x.status === 'withdrawn' ? '<span class="muted">Withdrawn</span>' : verdictChip(x.verdict);
  return `<a href="/admin?item=c${esc(x.id)}"><span class="mono">#${esc(x.id)}</span> · ${esc(x.subject)} · ${chip} · <q lang="${esc(x.lang)}">${esc(cut(String(x.quote ?? ''), ADMIN_QUOTE_CHARS))}</q> · <b>${esc(x.word)}</b></a>`;
}
const adminItemRow = (x) => `<li>${adminItemLink(x)}</li>`;
function adminSubjectRow(x) {
  return `<li><a href="/admin?subject=${esc(x.id)}">${nameHtml(x.name, x.name_native, x.country)} · ${esc(KIND_LABEL[x.kind] ?? x.kind)} · ${esc(x.published)} published · ${esc(x.withdrawn)} withdrawn${x.held ? ' · held' : ''}</a></li>`;
}
const more50 = (shown, total) => (total > shown ? `<p class="muted">Showing ${shown} of ${total}; narrow the search.</p>` : '');

function adminSearchBox(q) {
  return `<form class="admin-search" role="search" data-admin-search>
<label class="label" for="admin-q">Find a published item or person</label>
<input id="admin-q" name="q" type="search" value="${esc(q ?? '')}" placeholder="Item number, person, or words from the quote" autocomplete="off">
</form>`;
}

function adminHomeBody(d) {
  const r = d.search;
  let results = '';
  if (r && !r.items.length && !r.subjects.length) {
    results = `<p>Nothing published matches “${esc(r.q)}”. Items not yet published are in the Verdicts and Candidates queues.</p>`;
  } else if (r) {
    results = `${r.subjects.length ? `<section class="card"><h2>People and bodies</h2><ul class="admin-results">${r.subjects.map(adminSubjectRow).join('')}</ul>${more50(r.subjects.length, r.subjectTotal)}</section>` : ''}
${r.items.length ? `<section class="card"><h2>Items</h2><ul class="admin-results">${r.items.map(adminItemRow).join('')}</ul>${more50(r.items.length, r.itemTotal)}</section>` : ''}`;
  }
  const reopened = d.reopened.length ? `<section class="card"><h2>Reopened for correction</h2><ul>${d.reopened.map((x) => `<li>${adminItemLink(x)} <button type="button" data-href="/verdicts?item=c${esc(x.id)}" class="tertiary">Open in Verdicts</button> <button type="button" data-admin-act="cancel_reopen" data-item="c${esc(x.id)}" class="tertiary">Cancel reopen</button></li>`).join('')}</ul></section>` : '';
  const held = d.held.length ? `<section class="card"><h2>Held subjects</h2><ul>${d.held.map((x) => `<li>${nameHtml(x.name, x.name_native, x.country)} · held since ${esc(x.held.since)} · ${esc(x.unpublished)} not yet published · <a href="/admin?subject=${esc(x.id)}">Release hold…</a></li>`).join('')}</ul></section>` : '';
  const line = (x) => {
    const head = `${esc(x.at)} · ${esc(x.text)}${x.note ? ` · “${esc(cut(String(x.note), 60))}”` : ''}${x.missing ? ' · <b>not in the ledger</b>' : ''}`;
    return x.items ? `<li><details><summary>${head}</summary><p class="mono">${x.items.map((i) => `#${esc(i)}`).join(' ')}</p></details></li>` : `<li>${head}</li>`;
  };
  const recent = d.recent.length ? `<section class="card"><h2>Recent admin actions</h2><ul>${d.recent.map(line).join('')}</ul></section>` : '';
  return `${adminSearchBox(d.q)}${results}${reopened}${held}${recent}`;
}

/** The public body of a snapshot: speaker, quote, verdict with its summary and numbered evidence, together (§2.1). */
function snapshotBody(s, standard) {
  const c = s.claim;
  const v = s.verdict;
  const role = plInline(c.speaker_role_fr, c.speaker_role_en);
  const oq = v.open_question_fr || v.open_question_en ? `<div class="oq"><span class="label">What is missing</span>${plCopies(v.open_question_fr, v.open_question_en, 'version')}</div>` : '';
  const evidence = (s.evidence ?? []).map((e, i) => `<li><span class="mono">[${i + 1}]</span> <span lang="${esc(e.lang)}">${esc(e.title ?? `source ${e.source_id}`)}</span> · ${esc(e.publisher ?? '?')} · ${esc(e.published_on ? longDate(e.published_on) : 'no date')}</li>`).join('');
  return `<p><b>${nameHtml(s.subject?.name ?? '', s.subject?.name_native, s.subject?.country)}</b>${role ? ` · ${role}` : ''}</p>
${quoteBlock(c.quote_original, c.lang)}
<p class="muted">${esc(longDate(c.said_on))} · <span lang="${esc(s.origin?.lang)}">${esc(s.origin?.title ?? '')}</span>, ${esc(c.source_locator ?? '')}</p>
<p>${verdictChip(v.verdict, true)}</p>
${plCopies(v.summary_fr, v.summary_en, 'summary')}
${oq}
${rulesLine(v, standard).replace(/ Correct them with .*?\.<\/p>$/, '</p>')}
<h3>Evidence</h3>${evidence ? `<ol class="excerpts">${evidence}</ol>` : '<p class="muted">No evidence cited.</p>'}`;
}

function historyLines(history) {
  const what = (h) => (h.kind === 'withdrawn' ? `Withdrawn · “${esc(h.note)}”` : h.kind === 'first' ? `First published · ${verdictChip(h.verdict)}`
    : h.kind === 'again' ? `Published again · ${verdictChip(h.verdict)}` : h.kind === 'changed' ? `Changed from ${verdictChip(h.was)} to ${verdictChip(h.verdict)}`
      : `Same verdict, republished · ${verdictChip(h.verdict)}`);
  return `<h2>Public history</h2><ol>${history.map((h) => `<li>${esc(h.date)} · ${what(h)} <span class="muted">(ledger entry #${esc(h.id)})</span></li>`).join('')}</ol>`;
}

/** The withdrawn notice as the site renders it (src/site.js claimPage and correctionsPage), in both languages. */
function publicNotice(date, id, notes) {
  const lang = (l) => {
    const L = SITE_LABELS[l];
    return `<div lang="${l}"><p class="muted">${esc(L.itemNo(id))} · ${esc(L.withdrawnLabel)}</p><p><b>${esc(L.withdrawnH1)}</b></p><p class="muted">${esc(L.withdrawnOn(siteDate(date, l)))}</p><p data-preview="${l}">${esc(notes?.[l] ?? '')}</p></div>`;
  };
  const corr = (l) => `<span lang="${l}">“${esc(siteShortDate(date, l))} · ${esc(SITE_LABELS[l].itemWithdrawn(id))} · <span data-preview="${l}">${esc(notes?.[l] ?? '')}</span>”</span>`;
  return `${lang('fr')}${lang('en')}<p class="muted">Corrections page: ${corr('fr')} / ${corr('en')}</p>`;
}

/** A3, A5: presets, both public texts, the preview from the site's strings, and a final button with no key (§5, §6). */
function withdrawDialog({ id, scope, title, presets, labels, attrs, date, previewId, intro = '', arming = '', finalText }) {
  const radio = (p, i) => `<li><label><input type="radio" name="preset" value="${i + 1}" data-n="${i + 1}" data-fr="${esc(p[0])}" data-en="${esc(p[1])}"> ${i + 1} ${labels[i]}</label></li>`;
  return `<div class="panel dialog admin-dialog" id="${esc(id)}" data-scope="${esc(scope)}" ${attrs} role="dialog" aria-label="${esc(title)}" hidden>
<h2>${esc(title)}</h2>
${intro}
<ol class="presets">${presets.map(radio).join('')}</ol>
<div class="grid-2">
<div><label class="label" for="${esc(id)}-fr">Public reason, French</label><textarea id="${esc(id)}-fr" name="note_fr" rows="3" lang="fr"></textarea></div>
<div><label class="label" for="${esc(id)}-en">Public reason, English</label><textarea id="${esc(id)}-en" name="note_en" rows="3" lang="en"></textarea></div>
</div>
<p class="muted">Say what is wrong with the record, not why anyone said it.</p>
<section class="preview" aria-label="Preview"><h3>Preview: what the public will see</h3>${publicNotice(date, previewId, null)}</section>
${arming}
<p class="muted">This cannot be undone. ${scope === 'item' ? 'The item can' : 'Each item can'} be published again later; the withdrawal stays in its history.</p>
<p class="form-error" role="alert" hidden></p>
<p><button type="button" class="primary" data-admin-final disabled>${esc(finalText)}</button> <button type="button" data-close>${kbd('Esc')} cancel</button></p>
</div>`;
}

function adminItemBody(d) {
  const x = d.item;
  if (!x) return `${adminSearchBox('')}<p>Item ${esc(d.itemId)} has never been published. Items not yet published are in the Verdicts and Candidates queues.</p>`;
  const withdrawn = x.status === 'withdrawn';
  const head = `<p class="muted">Item #${esc(x.id)} · ${withdrawn ? 'Withdrawn' : 'Published'} · first published ${esc(x.firstPublished)} · current version ${esc(x.since)} (ledger entry #${esc(x.entry)})</p>`;
  const held = x.held ? `<p class="ok-line">This subject is held since the withdrawal of ${esc(x.held.since)}: <a href="/admin?subject=${esc(x.held.subject)}">release the hold</a> before reopening.</p>` : '';
  const reopened = x.reopened ? `<p class="ok-line">Reopened ${withdrawn ? 'to publish again' : 'for correction'}: <a href="/verdicts?item=c${esc(x.id)}">open it in Verdicts</a>.</p>` : '';
  let body;
  if (withdrawn) {
    body = `<section class="card"><p>Withdrawn on ${esc(longDate(x.since))} (ledger entry #${esc(x.entry)})</p>
<p lang="fr">${esc(x.notes.fr)}</p><p lang="en">${esc(x.notes.en)}</p>
<h2>The public notice</h2>${publicNotice(x.since, x.id, x.notes)}</section>
<section class="card"><h2>What was public before (not shown on the site)</h2>${snapshotBody(x.snap, d.standard)}</section>`;
  } else {
    body = `<section class="card">${snapshotBody(x.snap, d.standard)}
<p class="muted">To change the evidence, open it in Verdicts and send it back (${kbd('B')}).</p></section>
${x.changed.length ? `<p class="ok-line">The workspace differs from what is public: ${x.changed.map(esc).join(', ')}. Correcting it opens it in Verdicts with these changes.</p>` : ''}`;
  }
  const reopen = (text) => button({ key: 'R', text, primary: true, disabled: !!x.held }).replace('<button ', `<button data-admin-act="reopen" data-item="c${esc(x.id)}" data-entry="${esc(x.entry)}" `);
  const bar = actionsBar([
    withdrawn ? reopen('Reopen to publish again') : reopen('Correct in Verdicts'),
    ...(withdrawn ? [] : [button({ key: 'W', text: 'Withdraw this item…', open: 'withdraw-panel' })]),
    button({ key: 'Esc', text: 'Back to results', href: '/admin' }),
    button({ key: 'Z', text: 'Undo', undo: true, spacer: true }), button({ key: 'Q', text: 'Verdicts', href: '/verdicts' }), button({ key: '?', text: 'Keys', open: 'help-panel' }),
  ]);
  const dialog = withdrawn ? '' : withdrawDialog({
    id: 'withdraw-panel', scope: 'item', title: `Withdraw item #${x.id} from the public record`, presets: ITEM_PRESETS, date: d.date, previewId: x.id,
    labels: [esc(ITEM_PRESETS[0][1]), `This item repeats item #<input type="text" inputmode="numeric" name="repeats" size="6" aria-label="Number of the item it repeats" autocomplete="off">.`, esc(ITEM_PRESETS[2][1]), 'Other (write both texts)'],
    attrs: `data-item="c${esc(x.id)}" data-entry="${esc(x.entry)}"`, finalText: `Withdraw item #${x.id} publicly`,
  });
  return `${adminSearchBox('')}${head}${held}${reopened}${body}<section class="card">${historyLines(x.history)}</section>${bar}${dialog}`;
}

function adminSubjectBody(d) {
  const x = d.subject;
  if (!x) return `${adminSearchBox('')}<p>There is no subject ${esc(d.subjectId)}.</p>`;
  const word = x.kind === 'person' ? 'person' : (KIND_LABEL[x.kind] ?? x.kind).toLowerCase();
  const n = x.dryRun.length;
  const head = `<section class="card"><h1>${nameHtml(x.name, x.name_native, x.country)}</h1><p class="muted">${esc(KIND_LABEL[x.kind] ?? x.kind)} · ${esc(x.published)} published · ${esc(x.withdrawn)} withdrawn · ${esc(x.unpublished)} not yet published (in the queues)</p>
${x.held ? `<p class="ok-line">Held since the withdrawal of ${esc(x.held.since)}: the desk will not confirm this ${esc(word)}'s items until the hold is released.</p>` : ''}</section>`;
  const list = `<section class="card"><h2>Items with a ledger entry</h2>${x.items.length ? `<ul class="admin-results">${x.items.map(adminItemRow).join('')}</ul>` : '<p class="muted">None.</p>'}</section>`;
  const bar = actionsBar([
    ...(n > 0 ? [button({ key: 'W', text: `Withdraw all ${n} published items…`, open: 'withdraw-subject-panel' })] : []),
    ...(x.held ? ['<button type="button" data-open="release-panel">Release hold…</button>'] : []),
    button({ key: 'Esc', text: 'Back to results', href: '/admin' }), button({ key: 'Q', text: 'Verdicts', href: '/verdicts', spacer: true }), button({ key: '?', text: 'Keys', open: 'help-panel' }),
  ]);
  const dry = `<p>These ${n} items are public now and would each get their own withdrawal:</p>
<ul class="dry-run">${x.dryRun.map((i) => `<li><span class="mono">#${esc(i.id)}</span> ${verdictChip(i.verdict)} <q lang="${esc(i.lang)}">${esc(cut(String(i.quote), 80))}</q></li>`).join('')}</ul>
${x.reopened.length ? `<p>Reopened, ended by this withdrawal: ${x.reopened.map((i) => `<span class="mono">#${esc(i)}</span>`).join(' ')}. Reopen again after releasing the hold if needed.</p>` : ''}
${x.unpublished ? `<p>Also: ${esc(x.unpublished)} item${x.unpublished === 1 ? '' : 's'} of ${esc(x.name)} ${x.unpublished === 1 ? 'is' : 'are'} not yet published (in the queues). They will be held: the desk will not confirm them until you release the hold here.</p>` : ''}`;
  const list64 = JSON.stringify(x.dryRun.map((i) => ({ item: `c${i.id}`, entry: i.entry })));
  const subjectDialog = n > 0 ? withdrawDialog({
    id: 'withdraw-subject-panel', scope: 'subject', title: `Withdraw every published item of ${x.name}`, presets: SUBJECT_PRESETS, date: d.date, previewId: x.dryRun[0].id,
    labels: [esc(SUBJECT_PRESETS[0][1]), esc(SUBJECT_PRESETS[1][1]), 'Other (write both texts)'], intro: dry,
    attrs: `data-subject="${esc(x.id)}" data-count="${esc(n)}" data-list="${esc(list64)}"`,
    arming: `<p class="muted">The same reason on ${n} item pages and ${n} lines of the Corrections page.</p><div><label class="label" for="withdraw-count">Type the number of items to withdraw</label><input id="withdraw-count" name="count" type="text" inputmode="numeric" size="6" autocomplete="off"></div>`,
    finalText: `Withdraw ${n} items publicly`,
  }) : '';
  const release = x.held ? `<div class="panel dialog admin-dialog" id="release-panel" data-scope="release" data-subject="${esc(x.id)}" role="dialog" aria-label="Release the hold" hidden>
<h2>Release the hold on ${esc(x.name)}</h2>
<label class="label" for="release-note">Why (one sentence, internal, not public)</label><input id="release-note" name="note" type="text" autocomplete="off">
<p class="form-error" role="alert" hidden></p>
<p><button type="button" class="primary" data-admin-final disabled>Release the hold</button> <button type="button" data-close>${kbd('Esc')} cancel</button></p>
</div>` : '';
  return `${adminSearchBox('')}${head}${list}${bar}${subjectDialog}${release}`;
}

export function renderAdminPage(d) {
  const body = `<div class="admin">${d.view === 'item' ? adminItemBody(d) : d.view === 'subject' ? adminSubjectBody(d) : adminHomeBody(d)}</div>`;
  const title = d.view === 'item' ? `Admin · item ${d.itemId}` : d.view === 'subject' ? `Admin · ${d.subject?.name ?? 'subject'}` : 'Admin';
  return page({ ...d, title, queue: 'admin', item: d.view === 'item' ? `c${String(d.itemId).replace(/^c/, '')}` : null, body });
}
