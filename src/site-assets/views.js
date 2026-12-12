// Filters for the public site (design/site-v2.md §2, step A8; site-v3 H4–H8, P5, T3, the theme label of G3; site-v4 §4.1, §4.2). The pages are complete without this script: it
// only shows and hides the cards, rows and bar rows the generator printed, by their data-* attributes. It draws
// nothing, reads no data file and holds no label (the words come from the page). The pure parts are on
// window.KVViews for the tests.
(function () {
  'use strict';

  /** Lower case, accents removed: the generator folds data-q the same way. */
  function fold(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  /** "{k} of {n} items" from the page's own template. */
  function fill(template, k, n) {
    return String(template).replace('{k}', k).replace('{n}', n);
  }

  /**
   * Home cards. No filter: the first `first` cards, as printed. Any filter: every card that matches, the search
   * as words that must all appear (name, topic, quote text).
   */
  function homeVisible(cards, f, first) {
    var words = fold(f.q).split(/\s+/).filter(Boolean);
    var on = words.length > 0 || !!f.country || !!f.kind || !!f.domain;
    var show = cards.map(function (c, i) {
      if (!on) return i < first;
      return words.every(function (w) { return c.q.indexOf(w) >= 0; })
        && (!f.country || c.country === f.country) && (!f.kind || c.kind === f.kind) && (!f.domain || c.domain === f.domain);
    });
    return { on: on, show: show, shown: show.filter(Boolean).length };
  }

  /** Person rows: verdict AND topic. Per group: which rows show, whether the group hides, its count line. */
  function personGroups(groups, f, template) {
    var on = !!f.verdict || !!f.domain;
    return groups.map(function (g) {
      var show = g.rows.map(function (r) {
        return (!f.verdict || r.verdict === f.verdict) && (!f.domain || r.domain === f.domain);
      });
      var k = show.filter(Boolean).length;
      return { show: show, hidden: k === 0, label: on ? fill(template, k, g.rows.length) : null };
    });
  }

  /** Topic bar rows: printed by name (index i); "items" puts the most items first, then by name. */
  function topicOrder(bars, by) {
    var copy = bars.slice();
    if (by === 'items') copy.sort(function (a, b) { return b.items - a.items || a.i - b.i; });
    else copy.sort(function (a, b) { return a.i - b.i; });
    return copy.map(function (b) { return b.i; });
  }

  window.KVViews = { fold: fold, fill: fill, homeVisible: homeVisible, personGroups: personGroups, topicOrder: topicOrder };

  // ------------------------------------------------------------ wiring

  function all(root, selector) { return Array.prototype.slice.call(root.querySelectorAll(selector)); }
  function attr(el, name) { return el.getAttribute(name) || ''; }

  function home(main) {
    var form = main.querySelector('#filters');
    var cards = all(main, '.cards > li'); // v4 §4.1: both lists (#cards-first, #cards-rest), in document order
    var status = main.querySelector('#shown');
    var by = main.querySelector('.group-by');
    var sub = main.querySelector('#balance-sub');
    // v4 §4.2: the overview is open beside the records on a wide screen; on a phone it starts closed.
    var overview = main.querySelector('#overview');
    if (overview && window.matchMedia) {
      var wide = window.matchMedia('(min-width: 1024px)');
      var openWide = function () { if (wide.matches) overview.open = true; };
      openWide();
      if (wide.addEventListener) wide.addEventListener('change', openWide);
    }
    if (by) {
      var buttons = all(by, 'button');
      buttons.forEach(function (b) {
        b.addEventListener('click', function () {
          var g = attr(b, 'data-group-by');
          buttons.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
          all(main, '[data-grouping]').forEach(function (d) { d.hidden = attr(d, 'data-grouping') !== g; });
          if (sub) sub.textContent = attr(sub, 'data-sub-' + g);
        });
      });
    }
    if (!form || !cards.length) return;
    var first = cards.filter(function (c) { return !c.hidden; }).length;
    var data = cards.map(function (c) {
      return { q: attr(c, 'data-q'), country: attr(c, 'data-country'), kind: attr(c, 'data-kind'), domain: attr(c, 'data-domain') };
    });
    function update() {
      var r = homeVisible(data, { q: form.elements.q.value, country: form.elements.country.value, kind: form.elements.kind.value, domain: form.elements.domain.value }, first);
      cards.forEach(function (c, i) { c.hidden = !r.show[i]; });
      status.textContent = r.on ? fill(attr(form, 'data-of'), r.shown, cards.length) : '';
    }
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
  }

  function subject(main) {
    var vbox = main.querySelector('#vfilters');
    var tbox = main.querySelector('#tfilters');
    var box = main.querySelector('#rows');
    if (!vbox || !tbox || !box) return;
    var groups = all(box, '.group').map(function (g) {
      var count = g.querySelector('.gcount');
      return { el: g, count: count, text: count.textContent, rows: all(g, 'li[data-verdict]') };
    });
    var shape = groups.map(function (g) {
      return { rows: g.rows.map(function (r) { return { verdict: attr(r, 'data-verdict'), domain: attr(r, 'data-domain') }; }) };
    });
    var f = { verdict: '', domain: '' };
    function update() {
      personGroups(shape, f, attr(box, 'data-of')).forEach(function (r, i) {
        var g = groups[i];
        g.rows.forEach(function (row, j) { row.hidden = !r.show[j]; });
        g.el.hidden = r.hidden;
        g.count.textContent = r.label === null ? g.text : r.label;
      });
      all(vbox, 'button').forEach(function (b) { b.setAttribute('aria-pressed', String(attr(b, 'data-verdict') === f.verdict)); });
      all(tbox, 'button').forEach(function (b) { b.setAttribute('aria-pressed', String(attr(b, 'data-domain') === f.domain)); });
    }
    all(vbox, 'button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled) return;
        var v = attr(b, 'data-verdict');
        f.verdict = f.verdict === v ? '' : v;
        update();
      });
    });
    all(tbox, 'button').forEach(function (b) {
      b.addEventListener('click', function () { f.domain = attr(b, 'data-domain'); update(); });
    });
  }

  function topic(main) {
    var controls = main.querySelector('#controls');
    var country = main.querySelector('#country');
    var order = main.querySelector('#order');
    if (!controls || !country || !order) return;
    var list = main.querySelector('.brows');
    var bars = list ? all(list, 'li') : [];
    var info = bars.map(function (b) { return { i: Number(attr(b, 'data-i')), items: Number(attr(b, 'data-items')) }; });
    var rows = all(main, '#rows > li[data-country]');
    function update() {
      var c = country.value;
      bars.forEach(function (b) { b.hidden = !!c && attr(b, 'data-country') !== c; });
      rows.forEach(function (r) { r.hidden = !!c && attr(r, 'data-country') !== c; });
      topicOrder(info, order.value).forEach(function (i) { list.appendChild(bars[i]); });
    }
    country.addEventListener('change', update);
    order.addEventListener('change', update);
  }

  /** G3: the theme button names the theme it switches to ("Dark" on a light page). theme.js does the switching. */
  function themeLabel() {
    var btn = document.querySelector('[data-theme-toggle]');
    if (!btn) return;
    function set() {
      var t = document.documentElement.getAttribute('data-theme') ||
        (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      btn.textContent = attr(btn, t === 'dark' ? 'data-label-light' : 'data-label-dark');
      btn.removeAttribute('aria-pressed'); // the label says what the button does
    }
    set();
    btn.addEventListener('click', set);
  }

  document.addEventListener('DOMContentLoaded', function () {
    themeLabel();
    var main = document.querySelector('main[data-view]');
    if (!main) return;
    var view = main.getAttribute('data-view');
    if (view === 'home') home(main);
    else if (view === 'subject') subject(main);
    else if (view === 'topic') topic(main);
  });
})();
