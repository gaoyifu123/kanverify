// Jurors shown by model name and maker's logo (design/components.md "Juror names and logos", decision 0031).

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite } from '../src/site.js';
import { jurorLabel, pngBounds } from '../src/site-makers.js';
import { siteV2Fixture } from './site-fixture.js';
import { MAKERS, makersFixture, pngFixture, sha256 } from './makers-fixture.js';

const NNB = String.fromCharCode(0x202f);
const TODAY = '2026-12-10';

test('display name: family and major version from the recorded id, by a fixed rule', () => {
  const cases = [
    ['openai', 'gpt-6.2-sol', 'OpenAI', 'GPT 6'],
    ['codex', 'gpt-6', 'OpenAI', 'GPT 6'],
    ['openai', 'gpt-7.0', 'OpenAI', 'GPT 7'],
    ['anthropic', 'claude-opus-5-5', 'Anthropic', 'Opus 5'],
    ['claude', 'claude-opus-6', 'Anthropic', 'Opus 6'],
    ['anthropic', 'claude-sonnet-4-5-20250929', 'Anthropic', 'Sonnet 4'],
    ['anthropic', 'claude-3-5-sonnet', 'Anthropic', 'Sonnet 3'],
    ['anthropic', 'claude-3-haiku', 'Anthropic', 'Haiku 3'],
    ['mistral', 'Mistral Large 4', 'Mistral AI', 'Mistral 4'],
    ['mistral', 'mistral_medium_3.2', 'Mistral AI', 'Mistral 3'],
    ['gemini', 'gemini-4-pro', 'Google', 'Gemini 4'],
  ];
  for (const [provider, model, maker, name] of cases) {
    assert.deepEqual(jurorLabel(provider, model), { maker, name, fallback: false }, `${provider} ${model}`);
  }
});

test('display name: a date-stamped id, an alias or an unknown family of a known maker falls back to the maker, never a guessed number', () => {
  for (const [provider, model, maker] of [
    ['mistral', 'mistral-large-2411', 'Mistral AI'],
    ['mistral', 'mistral-large-latest', 'Mistral AI'],
    ['mistral', 'le-chat', 'Mistral AI'],
    ['openai', 'gpt-123', 'OpenAI'],
    ['openai', 'o9-preview', 'OpenAI'],
    ['anthropic', 'claude-opus', 'Anthropic'],
  ]) {
    assert.deepEqual(jurorLabel(provider, model), { maker, name: maker, fallback: true }, `${provider} ${model}`);
  }
});

test('display name: an unknown provider stops', () => {
  assert.throws(() => jurorLabel('fake', 'gpt-6'), /unknown jury provider "fake"/);
});

test('pngBounds: the drawn mark of an RGBA PNG, from its non-transparent pixels', () => {
  assert.deepEqual(pngBounds(pngFixture(100, 90, [7, 12, 30, 65])), { width: 100, height: 90, bounds: [7, 12, 30, 65] });
  assert.throws(() => pngBounds(Buffer.from('<!DOCTYPE html>')), /not a PNG/);
});

// ---------------------------------------------------------------- the site

const { db: fixtureDb, ids } = siteV2Fixture();
const BASE = JSON.parse(fixtureDb.prepare('SELECT snapshot FROM current_publications WHERE claim_id = ?').get(ids.came2).snapshot);

function fakeLedger(snapshot) {
  const row = { id: 1, claim_id: snapshot.claim.id, status: 'published', note_fr: null, note_en: null, confirmed_at: '2026-11-22T10:00:00Z', snapshot: JSON.stringify(snapshot), is_current: 1 };
  return { prepare: () => ({ all: () => [row] }) };
}

function snap(verdict, votes) {
  const s = structuredClone(BASE);
  s.verdict.verdict = verdict;
  s.verdict.decided_by = 'human';
  s.verdict.based_on_round = 1;
  s.jury = votes.map(([provider, v, model]) => ({ round: 1, provider, model, prompt_version: 'judge-0.10', verdict: v }));
  return s;
}

const TODAYS_JURY = [['openai', 'came_true', 'gpt-6.2-sol'], ['anthropic', 'came_true', 'claude-opus-5-5'], ['mistral', 'not_came_true', 'Mistral Large 4']];

function build(s, makersDir = MAKERS) {
  const dir = mkdtempSync(join(tmpdir(), 'kv-jurors-'));
  try {
    buildSite(fakeLedger(s), join(dir, 'site'), { today: TODAY, makersDir });
    const read = (p) => readFileSync(join(dir, 'site', ...p.split('/')), 'utf8');
    const page = (lang) => read(`${lang}/claim/${s.claim.id}/index.html`);
    const copied = ['Icon-Mistral-Black.png', 'Icon-Mistral-White.png'].filter((f) => existsSync(join(dir, 'site', 'assets', 'makers', f)));
    return { en: page('en'), fr: page('fr'), assets: (f) => copied.includes(f) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The members of the jury block: [maker marks' accessible names, shown name, vote pattern, hidden vote text]. */
function members(html) {
  const ul = html.match(/<ul class="jury-members">([\s\S]*?)<\/ul>/)[1];
  return [...ul.matchAll(/<li data-v="([a-z_]+)"[^>]*>((?:<svg class="maker[^"]*"[\s\S]*?<\/svg>)+)<span>(.*?)<\/span><svg class="swatch"[\s\S]*?<\/svg><span class="visually-hidden">(.*?)<\/span><\/li>/g)]
    .map((m) => [[...m[2].matchAll(/role="img" aria-label="([^"]+)"><title>([^<]+)<\/title>/g)].map((x) => (x[1] === x[2] ? x[1] : `${x[1]}≠${x[2]}`)), m[3], m[1], m[4]]);
}

test('jury block: logo · model name · vote pattern, A–Z by name, the maker as the logo\'s accessible name, FR and EN', () => {
  const { en, fr } = build(snap('came_true', TODAYS_JURY));
  assert.deepEqual(members(en), [
    [['OpenAI', 'OpenAI'], 'GPT 6', 'came_true', ': Came true'],
    [['Mistral AI', 'Mistral AI'], 'Mistral 4', 'not_came_true', ': Did not come true'],
    [['Anthropic'], 'Opus 5', 'came_true', ': Came true'],
  ]);
  assert.deepEqual(members(fr), [
    [['OpenAI', 'OpenAI'], 'GPT 6', 'came_true', `${NNB}: Réalisée`],
    [['Mistral AI', 'Mistral AI'], 'Mistral 4', 'not_came_true', `${NNB}: Non réalisée`],
    [['Anthropic'], 'Opus 5', 'came_true', `${NNB}: Réalisée`],
  ]);
  // The maker's name is not visible text in the block any more, and no model id is on the line.
  const block = en.match(/<div class="jury">[\s\S]*?<p class="jury-line">/)[0].replace(/<svg[\s\S]*?<\/svg>/g, '');
  assert.doesNotMatch(block, /OpenAI|Anthropic|Mistral AI|gpt-6\.2|claude-opus|Large/);
});

test('jury block: the marks as supplied, cropped only by the viewBox; one copy per theme where the maker supplies two', () => {
  const { en } = build(snap('came_true', TODAYS_JURY));
  const ul = en.match(/<ul class="jury-members">([\s\S]*?)<\/ul>/)[1];
  const marks = [...ul.matchAll(/<svg class="(maker[^"]*)" width="16" height="16" viewBox="([^"]+)" role="img" aria-label="([^"]+)"><title>[^<]+<\/title>([\s\S]*?)<\/svg>/g)]
    .map((m) => ({ cls: m[1], viewBox: m[2], maker: m[3], body: m[4] }));
  assert.deepEqual(marks.map((x) => [x.maker, x.cls, x.viewBox]), [
    ['OpenAI', 'maker maker-light', '180 180 356 356'],
    ['OpenAI', 'maker maker-dark', '180 180 356 356'],
    ['Mistral AI', 'maker maker-light', '10 10 60 80'],
    ['Mistral AI', 'maker maker-dark', '10 10 60 80'],
    ['Anthropic', 'maker', '0.4 0.2 93.6 93.6'],
  ]);
  const file = (f) => readFileSync(join(MAKERS, f), 'utf8');
  const pathOf = (svg) => svg.match(/<path [^>]*\/>/)[0];
  assert.equal(marks[0].body, pathOf(file('OAI_OpenAI-Blossom_Black.svg')));
  assert.equal(marks[1].body, pathOf(file('OAI_OpenAI-Blossom_White.svg')));
  assert.equal(marks[4].body, pathOf(file('Claude Spark - Clay.svg')));
  assert.match(marks[4].body, /fill="#D97757"/);
  // Mistral: the official PNG, copied into the site's assets, never loaded from Mistral's server.
  assert.equal(marks[2].body, '<image href="../../../assets/makers/Icon-Mistral-Black.png" width="100" height="100"/>');
  assert.equal(marks[3].body, '<image href="../../../assets/makers/Icon-Mistral-White.png" width="100" height="100"/>');
  assert.doesNotMatch(en, /mistral\.ai|openai\.com|claude\.com|anthropic\.com/);
});

test('jury table: the first cell is the same logo and model name; the third keeps the full recorded id', () => {
  const { en, fr } = build(snap('came_true', TODAYS_JURY));
  for (const html of [en, fr]) {
    const table = html.match(/<table>[\s\S]*?<\/table>/)[0];
    const rows = [...table.matchAll(/<tr><td><span class="juror">((?:<svg class="maker[^"]*"[\s\S]*?<\/svg>)+)<span>([^<]+)<\/span><\/span><\/td><td>[^<]*<\/td><td class="muted"><span class="mono">([^<]+)<\/span>/g)]
      .map((m) => [[...m[1].matchAll(/aria-label="([^"]+)"/g)].map((x) => x[1])[0], m[2], m[3]]);
    assert.deepEqual(rows.sort(), [['Anthropic', 'Opus 5', 'claude-opus-5-5'], ['Mistral AI', 'Mistral 4', 'Mistral Large 4'], ['OpenAI', 'GPT 6', 'gpt-6.2-sol']]);
  }
});

test('the dark theme shows the white marks, the light theme the black ones; a dissenting member\'s logo is not greyed', () => {
  const css = readFileSync(new URL('../src/site-assets/site.css', import.meta.url), 'utf8');
  assert.match(css, /\.maker-dark \{ display: none; \}/);
  assert.match(css, /:root\[data-theme="dark"\] \.maker-light \{ display: none; \}/);
  assert.match(css, /:root\[data-theme="dark"\] \.maker-dark \{ display: inline-block; \}/);
  assert.match(css, /@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \.maker-light \{ display: none; \}\s*:root:not\(\[data-theme="light"\]\) \.maker-dark \{ display: inline-block; \}/);
  assert.doesNotMatch(css, /\.dissent \.maker|\.maker[^{]*\{[^}]*(opacity|filter|fill)/);
});

test('a known maker with an unknown family: the maker\'s name with its logo, and a warning naming provider and id', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { en } = build(snap('came_true', [['openai', 'came_true', 'o9-preview'], ['anthropic', 'came_true', 'claude-opus-5-5']]));
  assert.deepEqual(members(en).map((m) => [m[0][0], m[1]]), [['OpenAI', 'OpenAI'], ['Anthropic', 'Opus 5']]);
  const said = warn.mock.calls.map((c) => c.arguments.join(' '));
  assert.equal(said.length, 1, 'one warning per build, not per page');
  assert.match(said[0], /openai.*o9-preview/);
});

test('two members with the same name show their full ids; identical full ids stop the build', () => {
  const { en } = build(snap('came_true', [['anthropic', 'came_true', 'claude-opus-5-5'], ['claude', 'came_true', 'claude-opus-5-1']]));
  assert.deepEqual(members(en).map((m) => m[1]), ['Opus 5 (<span class="mono">claude-opus-5-1</span>)', 'Opus 5 (<span class="mono">claude-opus-5-5</span>)']);
  assert.throws(() => build(snap('came_true', [['anthropic', 'came_true', 'claude-opus-5-5'], ['claude', 'came_true', 'claude-opus-5-5']])),
    /two jury members with the same model "claude-opus-5-5"/);
});

test('all or none: a missing logo file, a maker without a logo (Google), or an unknown provider stops the build', () => {
  const missing = makersFixture((notes, dir) => unlinkSync(join(dir, 'Icon-Mistral-White.png')));
  assert.throws(() => build(snap('came_true', TODAYS_JURY), missing), /Juror logo missing: .*Icon-Mistral-White\.png \(Mistral AI, dark\)/);
  // Missing even when no Mistral vote is on the site: every juror shows a logo, or none does.
  assert.throws(() => build(snap('came_true', [['openai', 'came_true', 'gpt-6.2-sol']]), missing), /Juror logo missing/);
  assert.throws(() => build(snap('came_true', [['openai', 'came_true', 'gpt-6.2-sol'], ['gemini', 'came_true', 'gemini-4-pro']])),
    /no logo for Google/);
  assert.throws(() => build(snap('came_true', [['openai', 'came_true', 'gpt-6.2-sol'], ['fake', 'came_true', 'x']])), /unknown jury provider "fake"/);
});

test('the real makers folder: every file present, unchanged (sha256) and dated, or the build says what is missing', () => {
  const notes = JSON.parse(readFileSync(new URL('../src/site-assets/makers/makers.json', import.meta.url), 'utf8'));
  const dir = new URL('../src/site-assets/makers/', import.meta.url);
  for (const [maker, files] of Object.entries(notes)) {
    if (maker === 'about') continue;
    for (const [theme, note] of Object.entries(files)) {
      assert.match(note.source, /^https:\/\//, `${maker} ${theme}`);
      if (!existsSync(new URL(note.file, dir))) continue; // the Mistral PNGs, until they are placed (the build stops)
      assert.match(note.fetched, /^\d{4}-\d{2}-\d{2}$/, `${maker} ${theme}`);
      assert.equal(sha256(readFileSync(new URL(note.file, dir))), note.sha256, `${maker} ${theme}: the file is the official file, unchanged`);
    }
  }
});

test('a logo file that is not plain path markup, has changed, has no fetch date, or draws under 64 px stops the build', () => {
  const jury = snap('came_true', TODAYS_JURY);
  const withScript = makersFixture((notes, dir) => {
    const svg = '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><path d="M0 0H10V10Z" fill="black"/></svg>';
    writeFileSync(join(dir, 'OAI_OpenAI-Blossom_Black.svg'), svg);
    notes.OpenAI.light.sha256 = sha256(Buffer.from(svg));
  });
  assert.throws(() => build(jury, withScript), /OAI_OpenAI-Blossom_Black\.svg is not plain path markup/);
  const onEvent = makersFixture((notes, dir) => {
    const svg = '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><path d="M0 0H10V10Z" fill="black" onload="alert(1)"/></svg>';
    writeFileSync(join(dir, 'OAI_OpenAI-Blossom_Black.svg'), svg);
    notes.OpenAI.light.sha256 = sha256(Buffer.from(svg));
  });
  assert.throws(() => build(jury, onEvent), /is not plain path markup/);
  const changed = makersFixture((notes) => { notes.Anthropic.both.sha256 = '0'.repeat(64); });
  assert.throws(() => build(jury, changed), /Claude Spark - Clay\.svg does not match its sha256/);
  const undated = makersFixture((notes) => { notes['Mistral AI'].light.fetched = null; });
  assert.throws(() => build(jury, undated), /Icon-Mistral-Black\.png has no fetch date/);
  const small = makersFixture((notes, dir) => {
    const png = pngFixture(64, 64, [2, 2, 60, 60]);
    writeFileSync(join(dir, 'Icon-Mistral-Black.png'), png);
    notes['Mistral AI'].light.sha256 = sha256(png);
  });
  assert.throws(() => build(jury, small), /Icon-Mistral-Black\.png: the drawn mark is 60 px tall, under 64 px/);
});

test('the Mistral PNGs are copied into the site\'s assets', () => {
  const { assets } = build(snap('came_true', TODAYS_JURY));
  assert.ok(assets('Icon-Mistral-Black.png'));
  assert.ok(assets('Icon-Mistral-White.png'));
});
