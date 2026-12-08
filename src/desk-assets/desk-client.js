// Review desk, browser side: keyboard shortcuts, the per-item timer, the unanimous list's one-click
// confirmation, and the writes (always with the desk token in a header; the server refuses anything else).
//
// The token arrives once in the address printed in the terminal, after '#': a fragment is never sent
// to the server and never appears in a Referer. It is moved into this tab's sessionStorage and the
// address is cleaned at once.
//
// Decision 0027: C writes to the ledger at once and the next item follows; nothing waits to be cancelled.
(() => {
  'use strict';
  const KEY = 'kanverify-desk-token';
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (fragment.has('token')) {
    sessionStorage.setItem(KEY, fragment.get('token'));
    history.replaceState(null, '', location.pathname + location.search);
  }
  const token = sessionStorage.getItem(KEY);

  // Page language of the verdict queue (design/review-desk-v2.md §5). It sits on <html>, which the body swap in
  // go() keeps, and in localStorage, which a reload keeps. The CSS shows the copies of that language.
  const LANG_KEY = 'kanverify-desk-lang';
  const root = document.documentElement;
  root.dataset.pl = localStorage.getItem(LANG_KEY) === 'fr' ? 'fr' : 'en';
  // The translations of a French or English quote and excerpts (data-tr) start collapsed on each item, whatever the
  // page language (CLAUDE.md), and L shows or hides them (D15). Not stored: a reload or the next item starts collapsed.
  let trItem = null;
  function collapseOnNewItem() {
    const item = document.body.dataset.item ?? '';
    if (item !== trItem) { trItem = item; root.dataset.tr = 'off'; }
  }
  function toggleLang() {
    root.dataset.pl = root.dataset.pl === 'fr' ? 'en' : 'fr';
    localStorage.setItem(LANG_KEY, root.dataset.pl);
    root.dataset.tr = root.dataset.tr === 'on' ? 'off' : 'on';
  }

  let seconds = 0;
  let lastActivity = Date.now();
  let openPanel = null;
  let busy = false;
  // Review blocker 1 of 0027: C and the bulk button do nothing for a second after a page swap, so a held or doubled
  // key or a double click cannot confirm the next item before it is seen. The server refuses it too.
  let pageAt = Date.now();
  function tooSoon() {
    return Date.now() - pageAt < 1000;
  }

  const $ = (sel) => document.querySelector(sel);
  function toast(text, { error = false } = {}) {
    const box = $('#toasts');
    if (!box) return;
    if (error) {
      const e = $('#error');
      e.textContent = text;
      e.hidden = false;
      return;
    }
    const p = document.createElement('p');
    p.className = 'toast';
    p.setAttribute('role', 'status');
    p.textContent = text;
    box.prepend(p);
    return p;
  }

  // ---- timer: counts only while the page is in front and someone did something in the last 120 s
  for (const ev of ['keydown', 'mousemove', 'mousedown', 'wheel', 'touchstart', 'scroll']) {
    addEventListener(ev, () => { lastActivity = Date.now(); }, { passive: true, capture: true });
  }
  setInterval(() => {
    if (document.hidden || Date.now() - lastActivity > 120_000) return;
    seconds += 1;
    const timer = $('#timer');
    if (timer) timer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }, 1000);

  // ---- requests
  async function post(path, data) {
    if (!token) return { error: 'This tab has no desk token. Open the address printed in the terminal.' };
    if (busy) return null;
    busy = true;
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Desk-Token': token },
        body: JSON.stringify(data),
        credentials: 'omit',
      });
      const json = await res.json();
      return json.ok ? json : { error: json.error, next: json.next };
    } catch (e) {
      return { error: `The desk did not answer (${e.message}). Nothing was written.` };
    } finally {
      busy = false;
    }
  }

  /** Fetches another page of the desk, to be swapped into this one. */
  async function fetchPage(url) {
    const res = await fetch(url, { credentials: 'omit' });
    return new DOMParser().parseFromString(await res.text(), 'text/html');
  }
  async function go(url, { push = true, keepTimer = false } = {}) {
    try {
      const doc = await fetchPage(url);
      document.title = doc.title;
      document.body.replaceWith(document.adoptNode(doc.body));
      // History grows only when the address changes.
      const here = location.pathname + location.search;
      if (push && url !== here) history.pushState(null, '', url);
      else if (push) history.replaceState(null, '', url);
      init({ keepTimer });
    } catch (e) {
      toast(`The desk did not answer (${e.message}).`, { error: true });
    }
  }
  /**
   * After the original PDF was opened: fresh header ("Today"), toasts and blockers for the item on screen.
   * The whole page is redrawn unless a panel is open or a field has focus; then only header and toasts.
   */
  async function refresh() {
    const url = location.pathname + location.search;
    if (!openPanel && !typing(document.activeElement)) return go(url, { keepTimer: true });
    try {
      const doc = await fetchPage(url);
      for (const sel of ['header.desk-head', '#toasts']) {
        const fresh = doc.querySelector(sel);
        if (fresh) $(sel)?.replaceWith(document.adoptNode(fresh));
      }
      for (const a of document.querySelectorAll('.tabs a')) a.addEventListener('click', (ev) => { ev.preventDefault(); go(a.getAttribute('href')); });
      for (const b of document.querySelectorAll('header.desk-head button[data-key]')) wire(b);
    } catch (e) {
      toast(`The desk did not answer (${e.message}).`, { error: true });
    }
  }
  addEventListener('popstate', () => go(location.pathname + location.search, { push: false }));

  async function act(data, form = null) {
    if (data.action === 'confirm' && tooSoon()) return;
    // The round the page shows goes with every action: the server refuses adopt, edit and confirm on newer votes.
    // So does the hash of what C would publish as this page shows it: the server refuses C on anything else (D16 review).
    const round = document.body.dataset.round === undefined ? undefined : Number(document.body.dataset.round);
    const r = await post('/api/action', { queue: document.body.dataset.queue, item: document.body.dataset.item, seconds, round, shown: document.body.dataset.shown, ...data });
    if (!r) return;
    if (r.error) {
      const slot = form?.querySelector('.form-error');
      if (slot) { slot.textContent = r.error; slot.hidden = false; } else toast(r.error, { error: true });
      return;
    }
    await go(r.next);
  }

  async function undo() {
    const r = await post('/api/undo', {});
    if (!r) return;
    if (r.error) toast(r.error, { error: true });
    else await go(r.next);
  }

  /**
   * Decision 0027: the unanimous list. Ticked lines are confirmed one after another by the server, each through the
   * same path as C, with the round and the hash of what C would publish that this page shows; unticked lines go to
   * the one-by-one queue. No key: a click on the button only, so no key press publishes a whole list.
   */
  function wireBulk() {
    const bulk = $('button[data-bulk]');
    if (!bulk) return;
    const boxes = () => [...document.querySelectorAll('input[type=checkbox][name="unanimous"]')];
    const count = () => {
      const n = bulk.querySelector('[data-bulk-n]');
      if (n) n.textContent = String(boxes().filter((b) => b.checked).length);
    };
    for (const b of boxes()) b.addEventListener('change', count);
    bulk.addEventListener('click', async () => {
      if (tooSoon()) return;
      const all = boxes();
      const items = all.filter((b) => b.checked).map((b) => ({ item: b.value, round: Number(b.dataset.round), shown: b.dataset.shown }));
      const unticked = all.filter((b) => !b.checked).map((b) => b.value);
      const r = await post('/api/confirm-unanimous', { items, unticked, seconds });
      if (!r) return;
      if (r.error) {
        const slot = bulk.closest('section')?.querySelector('.form-error');
        if (slot) { slot.textContent = r.error; slot.hidden = false; } else toast(r.error, { error: true });
        return;
      }
      await go(r.next);
    });
  }

  // ---- panels
  function open(id) {
    if (id.startsWith('toggle:')) {
      const d = document.getElementById(id.slice(7));
      if (d) d.open = !d.open;
      return;
    }
    const p = document.getElementById(id);
    if (!p) return;
    if (openPanel) openPanel.hidden = true;
    p.hidden = false;
    openPanel = p;
    if (!p.querySelector('input[type=radio]')) p.querySelector('input, textarea, select')?.focus();
    p.scrollIntoView({ block: 'nearest' });
  }
  function close() {
    if (openPanel) openPanel.hidden = true;
    openPanel = null;
  }
  function submit(form) {
    const data = new FormData(form);
    const action = form.dataset.action;
    if (form.classList.contains('kinds')) {
      act({ action, source: Number(data.get('source')) }, form);
    } else if (form.classList.contains('reasons')) {
      act({ action, reason: Number(data.get('reason')), note: String(data.get('note') ?? '') }, form);
    } else {
      const fields = {};
      for (const [k, v] of data.entries()) fields[k] = String(v);
      act({ action, fields }, form);
    }
  }

  function wire(b) {
    b.addEventListener('click', () => {
      if (b.disabled) return;
      // A button in the "More" menu closes the menu; its key works with the menu closed too.
      b.closest('details.more')?.removeAttribute('open');
      if (b.hasAttribute('data-lang-toggle')) return toggleLang();
      if (b.hasAttribute('data-undo')) return undo();
      if (b.dataset.href) return go(b.dataset.href);
      if (b.dataset.open) return open(b.dataset.open);
      if (b.dataset.act === 'adopt') return act({ action: 'adopt', vote: Number(b.dataset.vote) });
      if (b.dataset.act) return act({ action: b.dataset.act });
    });
  }

  /** Wires up the page that is showing: buttons, forms, the timer, the marked quote. */
  function init({ keepTimer = false } = {}) {
    if (!keepTimer) seconds = 0;
    pageAt = Date.now();
    openPanel = null;
    collapseOnNewItem();
    for (const form of document.querySelectorAll('form.dialog')) {
      form.addEventListener('submit', (ev) => { ev.preventDefault(); submit(form); });
    }
    for (const b of document.querySelectorAll('form.dialog button[data-close]')) b.addEventListener('click', () => close());
    for (const b of document.querySelectorAll('button[data-key]')) wire(b);
    for (const a of document.querySelectorAll('.tabs a')) {
      a.addEventListener('click', (ev) => { ev.preventDefault(); go(a.getAttribute('href')); });
    }
    wireBulk();
    const mark = document.querySelector('.source-text mark');
    if (mark) {
      const box = mark.closest('.source-text');
      box.scrollTop = Math.max(0, mark.offsetTop - box.offsetTop - box.clientHeight / 3);
    }
  }

  // ---- keys (not while typing in a field)
  const typing = (t) => t instanceof HTMLElement && (t.isContentEditable || (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) && t.type !== 'radio' && t.type !== 'checkbox'));
  // The "More" menu closes on Esc and on a click outside it (a click inside it is handled by its buttons).
  const closeMenus = (keep = null) => {
    for (const m of document.querySelectorAll('details.more[open]')) if (m !== keep) m.removeAttribute('open');
  };
  addEventListener('click', (ev) => closeMenus(ev.target instanceof Element ? ev.target.closest('details.more') : null));
  addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    if (ev.key === 'Escape' && $('details.more[open]')) { ev.preventDefault(); closeMenus(); return; }
    if (openPanel) {
      if (ev.key === 'Escape') { ev.preventDefault(); close(); return; }
      if (openPanel.tagName === 'FORM' && openPanel.classList.contains('reasons')) {
        if (/^[1-9]$/.test(ev.key) && !typing(ev.target)) {
          ev.preventDefault();
          const r = openPanel.querySelector(`input[type=radio][data-n="${ev.key}"]`);
          if (r) { r.checked = true; openPanel.querySelector('input[type=text]')?.focus(); }
          return;
        }
        if (ev.key === 'Enter') { ev.preventDefault(); submit(openPanel); }
        return;
      }
      if (openPanel.tagName === 'FORM' && ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); submit(openPanel); }
      return;
    }
    if (typing(ev.target) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === ' ') {
      const src = $('.source-text');
      if (src) { ev.preventDefault(); src.scrollBy({ top: src.clientHeight * 0.8 }); }
      return;
    }
    if (ev.key.toLowerCase() === 'o') {
      // On a verdict: the PDF the item still requires, else the first PDF; on a candidate: its source.
      const pdf = $('a.open-pdf[data-needed="1"]') ?? $('a.open-pdf');
      const a = pdf ?? $('#open-original');
      if (a) {
        ev.preventDefault();
        a.click();
        // Opening it is what enables C; redraw so the page knows.
        if (pdf) setTimeout(() => refresh(), 800);
      }
      return;
    }
    const k = ev.key === '?' ? '?' : ev.key.toLowerCase();
    const b = document.querySelector(`button[data-key="${CSS.escape(k)}"]`);
    if (b) { ev.preventDefault(); if (!b.disabled) b.click(); }
  });

  init();
})();
