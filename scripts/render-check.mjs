// Render check of the public site in a real browser (design/site-v4-codex-review.md §5, §10 step 9; coordinator after
// Fable's review). A manual check, not part of npm test: it needs a browser installed on this machine.
// Usage: node scripts/render-check.mjs [site folder]
//   Without a folder it builds the test fixture (test/site-fixture.js) into a temporary folder and checks that.
//   The browser: KANVERIFY_BROWSER=<path to chrome or msedge>, else the usual install paths of Chrome and Edge.
//
// Every page of en/ and fr/ at 1440, 390 and 320 px, light and dark. It fails (exit 1) when
//   - a page is wider than the viewport (document scrollWidth > viewport width);
//   - the language, theme or "← Home" control is under 44 × 44 px;
//   - below 400 px, a chain step's label and date are not on one line, or a word in a step does not fit (it would
//     have to break inside the word).
// Exit 2 when no browser is found. No dependency: the browser's own DevTools protocol over Node's built-in WebSocket.
//
// Why a script and not an npm test (principle 5): the suite stays runnable on any machine with Node alone.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const WIDTHS = [1440, 390, 320];
const THEMES = ['light', 'dark'];
const PORT = 9300 + Math.floor(Math.random() * 600);

function findBrowser() {
  const env = process.env.KANVERIFY_BROWSER;
  if (env) return existsSync(env) ? env : null;
  const pf = process.env.ProgramFiles || 'C:/Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)';
  const local = process.env.LOCALAPPDATA || '';
  return [
    join(pf, 'Google/Chrome/Application/chrome.exe'), join(pf86, 'Google/Chrome/Application/chrome.exe'),
    join(local, 'Google/Chrome/Application/chrome.exe'),
    join(pf, 'Microsoft/Edge/Application/msedge.exe'), join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
  ].find((p) => existsSync(p)) || null;
}

function pagesOf(site) {
  const out = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.html') && !readFileSync(full, 'utf8').includes('http-equiv="refresh"')) out.push(full);
    }
  };
  for (const lang of ['en', 'fr']) walk(join(site, lang));
  return out.sort();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs in the page. Returns what the checks need.
const PROBE = `(() => {
  const d = document.documentElement;
  const size = (el) => { if (!el || el.offsetParent === null) return null; const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
  let widest = null;
  if (d.scrollWidth > window.innerWidth) for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.right > window.innerWidth + 0.5 && (!widest || r.right > widest.right)) widest = { right: Math.round(r.right), el: el.tagName.toLowerCase() + '.' + el.className, text: (el.textContent || '').trim().slice(0, 40) };
  }
  const chain = [];
  if (window.innerWidth < 400) for (const li of document.querySelectorAll('.chain li')) {
    const l = li.querySelector('.step-l'); const t = li.querySelector('.step-d'); const x = li.querySelector('.step-x');
    const lr = l.getBoundingClientRect(); const tr = t.getBoundingClientRect();
    const oneLine = (r, el) => r.height <= parseFloat(getComputedStyle(el).lineHeight) * 1.5;
    const fits = (el) => !el || el.scrollWidth <= el.clientWidth + 1;
    chain.push({ label: l.textContent, sameLine: Math.abs(lr.top - tr.top) < 4, labelOneLine: oneLine(lr, l), dateOneLine: oneLine(tr, t), wordsFit: fits(l) && fits(t) && fits(x) });
  }
  return JSON.stringify({ sw: d.scrollWidth, vw: window.innerWidth, widest,
    controls: { lang: size(document.querySelector('.ctl.lang')), theme: size(document.querySelector('[data-theme-toggle]')), back: size(document.querySelector('.back')) },
    chain });
})()`;

async function main() {
  const browser = findBrowser();
  if (!browser) {
    console.error('No Chrome or Edge found. Set KANVERIFY_BROWSER to the browser executable.');
    process.exit(2);
  }
  const work = mkdtempSync(join(tmpdir(), 'kv-render-'));
  let site = process.argv[2] ? resolve(process.argv[2]) : null;
  if (!site) {
    const { siteV2Fixture } = await import('../test/site-fixture.js');
    const { buildSite } = await import('../src/site.js');
    const { db } = siteV2Fixture();
    site = join(work, 'site');
    buildSite(db, site);
    db.close();
  }
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(work, 'profile')}`, 'about:blank'], { stdio: 'ignore' });
  const failures = [];
  let renders = 0;
  const maxWidth = {};
  try {
    let list;
    for (let i = 0; i < 100 && !list; i++) {
      await sleep(100);
      try { list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); } catch { /* not up yet */ }
    }
    if (!list) throw new Error('the browser did not open its DevTools port');
    const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
    let id = 0;
    const waiting = new Map();
    let loaded = false;
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } else if (m.method === 'Page.loadEventFired') loaded = true;
    });
    const send = (method, params = {}) => new Promise((r) => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    await send('Page.enable');
    const pages = pagesOf(site);
    for (const file of pages) {
      const name = relative(site, file).split(sep).join('/');
      for (const width of WIDTHS) for (const theme of THEMES) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
        loaded = false;
        await send('Page.navigate', { url: pathToFileURL(file).href });
        for (let i = 0; i < 250 && !loaded; i++) await sleep(20);
        await sleep(20);
        const r = JSON.parse((await send('Runtime.evaluate', { expression: PROBE, returnByValue: true })).result.result.value);
        renders++;
        const at = `${name} ${width}px ${theme}`;
        maxWidth[`${width} ${theme}`] = Math.max(maxWidth[`${width} ${theme}`] || 0, r.sw);
        if (r.sw > width) failures.push(`${at}: page is ${r.sw}px wide${r.widest ? ` (widest: ${r.widest.el} "${r.widest.text}" to ${r.widest.right}px)` : ''}`);
        for (const [k, s] of Object.entries(r.controls)) if (s && (s[0] < 44 || s[1] < 44)) failures.push(`${at}: ${k} control is ${s[0]} × ${s[1]}px`);
        for (const c of r.chain) {
          if (!c.sameLine || !c.labelOneLine || !c.dateOneLine || !c.wordsFit) failures.push(`${at}: chain step "${c.label}" ${JSON.stringify(c)}`);
        }
      }
    }
    ws.close();
    console.log(`Browser: ${browser}`);
    console.log(`Site: ${site}`);
    console.log(`${pages.length} pages, ${renders} renders (${WIDTHS.join('/')} px, ${THEMES.join('/')}).`);
    console.log(`Widest document per width and theme: ${Object.entries(maxWidth).map(([k, v]) => `${k} ${v}px`).join(', ')}.`);
  } finally {
    proc.kill();
    await sleep(300);
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  if (failures.length) {
    console.log(`FAIL: ${failures.length} problem(s).`);
    for (const f of failures) console.log(`  ${f}`);
    process.exit(1);
  }
  console.log('PASS: no page wider than the viewport, header controls at least 44 × 44 px, chain steps on one line below 400 px.');
}

await main();
