// The browser script (src/site-assets/views.js), run in a bare VM. Site v2 (design/site-v2.md A8): it only shows and
// hides what the generator printed. Its pure parts are tested here (check 15 of §6); the wiring is a thin loop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function loadViews() {
  const listeners = [];
  const document = { addEventListener: (type, fn) => listeners.push([type, fn]), querySelector: () => null };
  const window = {};
  runInNewContext(readFileSync(new URL('../src/site-assets/views.js', import.meta.url), 'utf8'), { window, document });
  return { V: window.KVViews, listeners };
}

const card = (q, country = 'FR', kind = 'person', domain = 'tax') => ({ q, country, kind, domain });

test('it waits for the page and touches nothing when the page has no view', () => {
  const { V, listeners } = loadViews();
  assert.deepEqual(listeners.map((l) => l[0]), ['DOMContentLoaded']);
  listeners[0][1](); // main[data-view] not found: returns without error
  assert.deepEqual(Object.keys(V).sort(), ['fill', 'fold', 'homeVisible', 'personGroups', 'topicOrder']);
});

test('home: no filter shows the first 6 as printed; any filter shows every match and says "{k} of {n}"', () => {
  const { V } = loadViews();
  const cards = Array.from({ length: 9 }, (_, i) => card(`name${i} sante economie`, i % 2 ? 'CA' : 'FR', i < 3 ? 'party' : 'person', i % 3 ? 'tax' : 'health'));
  const none = V.homeVisible(cards, { q: '', country: '', kind: '', domain: '' }, 6);
  assert.equal(none.on, false);
  assert.deepEqual(none.show, [true, true, true, true, true, true, false, false, false]);
  const byCountry = V.homeVisible(cards, { q: '', country: 'CA', kind: '', domain: '' }, 6);
  assert.equal(byCountry.on, true);
  assert.equal(byCountry.shown, 4); // 1, 3, 5, 7: beyond the first six too
  assert.equal(byCountry.show[7], true);
  assert.equal(V.homeVisible(cards, { q: '', country: '', kind: 'party', domain: '' }, 6).shown, 3);
  assert.equal(V.homeVisible(cards, { q: '', country: '', kind: '', domain: 'health' }, 6).shown, 3);
  // Filters combine.
  assert.equal(V.homeVisible(cards, { q: '', country: 'FR', kind: 'person', domain: 'health' }, 6).show.flatMap((s, i) => (s ? [i] : [])).join(), '6');
  assert.equal(V.fill('{k} of {n} items', 4, 9), '4 of 9 items');
  assert.equal(V.fill('{k} sur {n} fiches', 4, 9), '4 sur 9 fiches');
});

test('home search: case- and accent-insensitive, every word must appear', () => {
  const { V } = loadViews();
  assert.equal(V.fold('Santé ÉCOLE Ça'), 'sante ecole ca');
  const cards = [card(V.fold('Marie Curie · Santé · Nous ferons X')), card(V.fold('Jean Dupont · Fiscalité · Nous baisserons Y'))];
  const find = (q) => V.homeVisible(cards, { q, country: '', kind: '', domain: '' }, 6).show;
  assert.deepEqual(find('SANTE'), [true, false]);
  assert.deepEqual(find('  marie   santé '), [true, false]);
  assert.deepEqual(find('marie fiscalite'), [false, false]);
  assert.deepEqual(find('nous'), [true, true]);
  assert.deepEqual(find('   '), [true, true]); // blank: no filter
});

test('person: verdict and topic filters combine; a group with no visible row hides; the count line says "{k} of {n}"', () => {
  const { V } = loadViews();
  const groups = [
    { rows: [{ verdict: 'came_true', domain: 'tax' }, { verdict: 'pending', domain: 'tax' }, { verdict: 'came_true', domain: 'health' }] },
    { rows: [{ verdict: 'pending', domain: 'health' }] },
  ];
  const t = '{k} of {n} items';
  const off = V.personGroups(groups, { verdict: '', domain: '' }, t);
  assert.deepEqual(off.map((g) => [g.hidden, g.label]), [[false, null], [false, null]]); // null: the printed line comes back
  const ct = V.personGroups(groups, { verdict: 'came_true', domain: '' }, t);
  assert.deepEqual(ct[0].show, [true, false, true]);
  assert.equal(ct[0].label, '2 of 3 items');
  assert.equal(ct[1].hidden, true);
  const both = V.personGroups(groups, { verdict: 'came_true', domain: 'tax' }, t);
  assert.deepEqual(both[0].show, [true, false, false]);
  assert.equal(both[0].label, '1 of 3 items');
  const topic = V.personGroups(groups, { verdict: '', domain: 'health' }, '{k} sur {n} fiches');
  assert.deepEqual(topic.map((g) => g.label), ['1 sur 3 fiches', '1 sur 1 fiches']);
});

test('topic: order by name keeps the printed order; by number of items puts most first, ties by name', () => {
  const { V } = loadViews();
  const bars = [{ i: 0, items: 1 }, { i: 1, items: 3 }, { i: 2, items: 1 }, { i: 3, items: 3 }];
  assert.deepEqual(V.topicOrder(bars, 'items'), [1, 3, 0, 2]);
  assert.deepEqual(V.topicOrder(bars, 'name'), [0, 1, 2, 3]);
  assert.deepEqual(V.topicOrder([...bars].reverse(), 'name'), [0, 1, 2, 3]);
});

// ------------------------------------------------------------ wiring, on a stub DOM (each element answers the selectors the script asks)

function el(attrs = {}, sel = {}) {
  const e = {
    attrs: { ...attrs }, hidden: 'hidden' in attrs, disabled: 'disabled' in attrs, textContent: attrs.text ?? '', listeners: {},
    getAttribute(n) { return Object.hasOwn(this.attrs, n) ? String(this.attrs[n]) : null; },
    setAttribute(n, v) { this.attrs[n] = String(v); },
    removeAttribute(n) { delete this.attrs[n]; },
    addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); },
    fire(t) { (this.listeners[t] || []).forEach((fn) => fn({ preventDefault() {} })); },
    querySelector(s) { return (sel[s] || [])[0] ?? null; },
    querySelectorAll(s) { return sel[s] || []; },
    appendChild(c) { this.appended = [...(this.appended || []), c]; },
  };
  return e;
}

function run(main, { toggle = null, theme = null, matchMedia = null } = {}) {
  const listeners = [];
  const document = {
    addEventListener: (t, fn) => listeners.push(fn),
    querySelector: (s) => (s === 'main[data-view]' ? main : s === '[data-theme-toggle]' ? toggle : null),
    documentElement: { getAttribute: () => theme },
  };
  runInNewContext(readFileSync(new URL('../src/site-assets/views.js', import.meta.url), 'utf8'), { window: matchMedia ? { matchMedia } : {}, document });
  listeners.forEach((fn) => fn());
}

test('wiring, person page (site-v3 P5, P7: buttons always shown); verdict and topic combine; a group hides; its count line changes and comes back', () => {
  const row = (verdict, domain) => el({ 'data-verdict': verdict, 'data-domain': domain });
  const r1 = row('came_true', 'tax'); const r2 = row('pending', 'tax'); const r3 = row('came_true', 'health');
  const c1 = el({ text: '2 items', 'data-n': 2 }); const c2 = el({ text: '1 item', 'data-n': 1 });
  const g1 = el({}, { '.gcount': [c1], 'li[data-verdict]': [r1, r2] });
  const g2 = el({}, { '.gcount': [c2], 'li[data-verdict]': [r3] });
  const box = el({ 'data-of': '{k} of {n} items' }, { '.group': [g1, g2] });
  const vb = ['came_true', 'pending', 'unverifiable'].map((v) => el({ 'data-verdict': v, 'aria-pressed': 'false', ...(v === 'unverifiable' ? { disabled: '' } : {}) }));
  const tb = ['', 'tax', 'health'].map((d) => el({ 'data-domain': d, 'aria-pressed': String(d === '') }));
  const vbox = el({}, { button: vb });
  const tbox = el({}, { button: tb });
  run(el({ 'data-view': 'subject' }, { '#vfilters': [vbox], '#tfilters': [tbox], '#rows': [box] }));
  vb[0].fire('click'); // came true
  assert.deepEqual([r1.hidden, r2.hidden, r3.hidden], [false, true, false]);
  assert.equal(c1.textContent, '1 of 2 items');
  assert.equal(vb[0].getAttribute('aria-pressed'), 'true');
  tb[1].fire('click'); // and tax
  assert.equal(g2.hidden, true);
  assert.equal(tb[1].getAttribute('aria-pressed'), 'true');
  assert.equal(tb[0].getAttribute('aria-pressed'), 'false');
  vb[2].fire('click'); // disabled: nothing changes
  assert.equal(vb[0].getAttribute('aria-pressed'), 'true');
  vb[0].fire('click'); tb[0].fire('click'); // both off
  assert.deepEqual([r1.hidden, r2.hidden, r3.hidden, g1.hidden, g2.hidden], [false, false, false, false, false]);
  assert.equal(c1.textContent, '2 items');
});

test('wiring, home (site-v3 H4, H5, H8): a filter shows every match and says "{k} of {n}" to a screen reader; none brings back the first six; the sub-line follows the grouping', () => {
  const cards = Array.from({ length: 8 }, (_, i) => el({ 'data-q': `name${i}`, 'data-country': i === 7 ? 'CA' : 'FR', 'data-kind': 'person', 'data-domain': 'tax', ...(i >= 6 ? { hidden: '' } : {}) }));
  const fields = { q: { value: '' }, country: { value: '' }, kind: { value: '' }, domain: { value: '' } };
  const form = el({ 'data-of': '{k} of {n} items' });
  form.elements = fields;
  fields.q.focus = () => {};
  form.reset = () => { for (const f of Object.values(fields)) f.value = ''; };
  const status = el();
  const sub = el({ 'data-sub-domain': 'by theme', 'data-sub-country': 'by country', text: 'by theme' });
  const byButtons = [el({ 'data-group-by': 'domain', 'aria-pressed': 'true' }), el({ 'data-group-by': 'country', 'aria-pressed': 'false' })];
  const by = el({}, { button: byButtons });
  const groupings = [el({ 'data-grouping': 'domain' }), el({ 'data-grouping': 'country', hidden: '' })];
  run(el({ 'data-view': 'home' }, { '#filters': [form], '.cards > li': cards, '#shown': [status], '#balance-sub': [sub], '.group-by': [by], '[data-grouping]': groupings }));
  fields.country.value = 'CA';
  form.fire('change');
  assert.deepEqual(cards.map((c) => c.hidden), [true, true, true, true, true, true, true, false]);
  assert.equal(status.textContent, '1 of 8 items');
  fields.country.value = '';
  form.fire('input');
  assert.deepEqual(cards.map((c) => c.hidden), [false, false, false, false, false, false, true, true]);
  assert.equal(status.textContent, '');
  byButtons[1].fire('click');
  assert.deepEqual(groupings.map((g) => g.hidden), [true, false]);
  assert.deepEqual(byButtons.map((b) => b.getAttribute('aria-pressed')), ['false', 'true']);
  assert.equal(sub.textContent, 'by country');
  byButtons[0].fire('click');
  assert.equal(sub.textContent, 'by theme');
});

test('wiring, home (v4 §4.2): the overview opens on a wide screen, and when the screen becomes wide; it stays as it is on a phone', () => {
  const media = (matches) => {
    const q = { matches, listeners: [], addEventListener(t, fn) { this.listeners.push(fn); } };
    return { q, matchMedia: (s) => { assert.equal(s, '(min-width: 1024px)'); return q; } };
  };
  const wide = media(true);
  const open = el();
  run(el({ 'data-view': 'home' }, { '#overview': [open] }), { matchMedia: wide.matchMedia });
  assert.equal(open.open, true);
  const phone = media(false);
  const closed = el();
  run(el({ 'data-view': 'home' }, { '#overview': [closed] }), { matchMedia: phone.matchMedia });
  assert.equal(closed.open, undefined);
  phone.q.matches = true;
  phone.q.listeners.forEach((fn) => fn());
  assert.equal(closed.open, true);
  // No matchMedia (an old browser): nothing breaks, the block stays as printed.
  const plain = el();
  run(el({ 'data-view': 'home' }, { '#overview': [plain] }));
  assert.equal(plain.open, undefined);
});

test('wiring, topic page (site-v3 T3: controls always shown); country hides other bar and item rows; order re-orders the bars', () => {
  const bars = [el({ 'data-i': 0, 'data-items': 1, 'data-country': 'FR' }), el({ 'data-i': 1, 'data-items': 3, 'data-country': 'CA' })];
  const list = el({}, { li: bars });
  const rows = [el({ 'data-country': 'FR' }), el({ 'data-country': 'CA' })];
  const controls = el(); const country = el(); const order = el();
  country.value = ''; order.value = 'name';
  run(el({ 'data-view': 'topic' }, { '#controls': [controls], '#country': [country], '#order': [order], '.brows': [list], '#rows > li[data-country]': rows }));
  country.value = 'CA'; country.fire('change');
  assert.deepEqual([bars[0].hidden, bars[1].hidden, rows[0].hidden, rows[1].hidden], [true, false, true, false]);
  order.value = 'items'; order.fire('change');
  assert.deepEqual(list.appended.slice(-2), [bars[1], bars[0]]);
});

test('wiring, theme button (site-v3 G3): it names the theme it switches to, and says it without aria-pressed', () => {
  const toggle = el({ 'data-label-dark': 'Dark', 'data-label-light': 'Light', 'aria-pressed': 'false', text: 'Dark' });
  run(el({ 'data-view': 'topic' }), { toggle, theme: 'dark' });
  assert.equal(toggle.textContent, 'Light');
  assert.equal(toggle.getAttribute('aria-pressed'), null);
  const light = el({ 'data-label-dark': 'Sombre', 'data-label-light': 'Clair', text: 'Sombre' });
  run(el({ 'data-view': 'topic' }), { toggle: light, theme: 'light' });
  assert.equal(light.textContent, 'Sombre');
});
