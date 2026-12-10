// Jurors shown by model name and maker's logo (design/components.md "Juror names and logos", decision 0031).

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite } from '../src/site.js';
import { jurorLabel, makerMark } from '../src/site-makers.js';
import { siteV2Fixture } from './site-fixture.js';
import { REAL_MAKERS, makersFixture, putSvg, sha256 } from './makers-fixture.js';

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
    ['gemini', 'gemini-pro', 'Google'],
    // Mistral date names (YY.MM), and so any dotted Mistral number (components.md, code review 2026-12-10).
    ['mistral', 'Mistral Large 24.11', 'Mistral AI'],
    ['mistral', 'mistral-large-24.11', 'Mistral AI'],
    ['mistral', 'Mistral Small 24.09', 'Mistral AI'],
    ['mistral', 'mistral_medium_3.2', 'Mistral AI'],
  ]) {
    assert.deepEqual(jurorLabel(provider, model), { maker, name: maker, fallback: true }, `${provider} ${model}`);
  }
});

test('display name: an unknown provider stops', () => {
  assert.throws(() => jurorLabel('fake', 'gpt-6'), /unknown jury provider "fake"/);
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

function build(s, makersDir = undefined) {
  const dir = mkdtempSync(join(tmpdir(), 'kv-jurors-'));
  try {
    buildSite(fakeLedger(s), join(dir, 'site'), { today: TODAY, makersDir });
    const read = (p) => readFileSync(join(dir, 'site', ...p.split('/')), 'utf8');
    const page = (lang) => read(`${lang}/claim/${s.claim.id}/index.html`);
    return { en: page('en'), fr: page('fr'), assets: readdirSync(join(dir, 'site', 'assets')) };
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
  const both = (maker) => [maker, maker]; // the light theme's copy and the dark theme's
  assert.deepEqual(members(en), [
    [both('OpenAI'), 'GPT 6', 'came_true', ': Came true'],
    [both('Mistral AI'), 'Mistral 4', 'not_came_true', ': Did not come true'],
    [both('Anthropic'), 'Opus 5', 'came_true', ': Came true'],
  ]);
  assert.deepEqual(members(fr), [
    [both('OpenAI'), 'GPT 6', 'came_true', `${NNB}: Réalisée`],
    [both('Mistral AI'), 'Mistral 4', 'not_came_true', `${NNB}: Non réalisée`],
    [both('Anthropic'), 'Opus 5', 'came_true', `${NNB}: Réalisée`],
  ]);
  // The maker's name is not visible text in the block any more, and no model id is on the line.
  const block = en.match(/<div class="jury">[\s\S]*?<p class="jury-line">/)[0].replace(/<svg[\s\S]*?<\/svg>/g, '');
  assert.doesNotMatch(block, /OpenAI|Anthropic|Mistral AI|gpt-6\.2|claude-opus|Large/);
});

test('jury block: a Gemini vote shows "Gemini N" with Google\'s mark', () => {
  const { en } = build(snap('came_true', [['gemini', 'came_true', 'gemini-4-pro'], ['openai', 'came_true', 'gpt-6.2-sol']]));
  assert.deepEqual(members(en).map((m) => [m[0][0], m[1]]), [['Google', 'Gemini 4'], ['OpenAI', 'GPT 6']]);
});

test('jury block: each mark as supplied, black in the light theme and white in the dark, cropped only by the viewBox', () => {
  const { en, assets } = build(snap('came_true', [...TODAYS_JURY, ['gemini', 'came_true', 'gemini-4-pro']]));
  const ul = en.match(/<ul class="jury-members">([\s\S]*?)<\/ul>/)[1];
  const marks = [...ul.matchAll(/<svg class="(maker[^"]*)" width="16" height="16" viewBox="([^"]+)" role="img" aria-label="([^"]+)"><title>[^<]+<\/title>([\s\S]*?)<\/svg>/g)]
    .map((m) => ({ cls: m[1], viewBox: m[2], maker: m[3], body: m[4] }));
  const notes = JSON.parse(readFileSync(join(REAL_MAKERS, 'makers.json'), 'utf8'));
  const expected = [];
  for (const maker of ['Google', 'OpenAI', 'Mistral AI', 'Anthropic']) { // A–Z ignoring case: Gemini 4 · GPT 6 · Mistral 4 · Opus 5
    for (const [theme, colour] of [['light', '#000'], ['dark', '#fff']]) {
      const note = notes[maker][theme];
      const d = readFileSync(join(REAL_MAKERS, note.file), 'utf8').match(/<path[^>]* d="([^"]+)"/)[1];
      expected.push({ cls: `maker maker-${theme}`, viewBox: note.bounds.join(' '), maker, body: `<path d="${d}" fill="${colour}"/>` });
    }
  }
  assert.deepEqual(marks, expected);
  assert.deepEqual(assets.sort(), ['kanverify.css', 'site.js'], 'no image file: every mark is inlined');
  assert.doesNotMatch(en, /<img|<image|href="https?:\/\/[^"]*(openai|mistral|claude|anthropic|google)/);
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

test('all or none: a missing logo file, a maker without a logo, or an unknown provider stops the build', () => {
  const missing = makersFixture((notes, dir) => unlinkSync(join(dir, notes['Mistral AI'].dark.file)));
  assert.throws(() => build(snap('came_true', TODAYS_JURY), missing), /Juror logo missing: .*mistral-white\.svg \(Mistral AI, dark\)/);
  // Missing even when no Mistral vote is on the site: every juror shows a logo, or none does.
  assert.throws(() => build(snap('came_true', [['openai', 'came_true', 'gpt-6.2-sol']]), missing), /Juror logo missing/);
  const noGoogle = makersFixture((notes) => { delete notes.Google; });
  assert.throws(() => build(snap('came_true', [['openai', 'came_true', 'gpt-6.2-sol'], ['gemini', 'came_true', 'gemini-4-pro']]), noGoogle),
    /no logo for Google/);
  assert.throws(() => build(snap('came_true', [['openai', 'came_true', 'gpt-6.2-sol'], ['fake', 'came_true', 'x']])), /unknown jury provider "fake"/);
});

test('the real makers folder: four makers, a black and a white file each, present, unchanged (sha256), dated and sourced', () => {
  const notes = JSON.parse(readFileSync(join(REAL_MAKERS, 'makers.json'), 'utf8'));
  assert.deepEqual(Object.keys(notes).filter((k) => k !== 'about').sort(), ['Anthropic', 'Google', 'Mistral AI', 'OpenAI']);
  for (const [maker, files] of Object.entries(notes)) {
    if (maker === 'about') continue;
    assert.deepEqual(Object.keys(files).sort(), ['dark', 'light'], maker);
    for (const [theme, note] of Object.entries(files)) {
      assert.equal(note.source, 'supplied by the founder, 2026-12-10', `${maker} ${theme}`);
      assert.match(note.originalName, /\.svg$/, `${maker} ${theme}`);
      assert.match(note.date, /^\d{4}-\d{2}-\d{2}$/, `${maker} ${theme}`);
      assert.ok(existsSync(join(REAL_MAKERS, note.file)), `${maker} ${theme}`);
      assert.equal(sha256(readFileSync(join(REAL_MAKERS, note.file))), note.sha256, `${maker} ${theme}: the file as supplied, unchanged`);
    }
  }
});

test('a logo file that is not plain path markup, is the wrong colour for its theme, has changed or has no date stops the build', () => {
  const jury = snap('came_true', TODAYS_JURY);
  const svg = (inner, root = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"${root}>${inner}</svg>`;
  const cases = [
    [svg('<script>alert(1)</script><path d="M0 0H10V10Z"/>'), 'light', /openai-black\.svg is not plain path markup/],
    [svg('<path d="M0 0H10V10Z" onload="alert(1)"/>'), 'light', /is not plain path markup/],
    [svg('<foreignObject></foreignObject><path d="M0 0H10V10Z"/>'), 'light', /is not plain path markup/],
    [svg('<path d="M0 0H10V10Z" style="fill:url(#g)"/>'), 'light', /is not plain path markup/],
    [svg('<title><a href="x">t</a></title><path d="M0 0H10V10Z"/>'), 'light', /is not plain path markup/],
    [svg('<path d="M0 0H10V10Z" fill="#fff"/>'), 'light', /openai-black\.svg draws in #fff, not black/],
    [svg('<path d="M0 0H10V10Z"/>'), 'dark', /openai-white\.svg draws in #000, not white/],
    [svg('<path d="M0 0H10V10Z" fill="#D97757"/>'), 'light', /draws in #D97757, not black/],
  ];
  for (const [content, theme, message] of cases) {
    assert.throws(() => build(jury, makersFixture((notes, dir) => putSvg(notes, dir, 'OpenAI', theme, content))), message, content);
  }
  const changed = makersFixture((notes) => { notes.Anthropic.light.sha256 = '0'.repeat(64); });
  assert.throws(() => build(jury, changed), /claude-black\.svg does not match its sha256/);
  const undated = makersFixture((notes) => { notes['Mistral AI'].light.date = null; });
  assert.throws(() => build(jury, undated), /mistral-black\.svg has no date/);
});

test('the colour a browser would draw: path style, then a valid path fill, then the root fill, then black', () => {
  const jury = snap('came_true', TODAYS_JURY);
  const svg = (inner, root = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"${root}>${inner}</svg>`;
  for (const [content, colour] of [
    [svg('<path d="M0 0H10V10Z" style="fill:#fff"/>'), '#fff'],
    [svg('<path fill="#ffffff000" d="M0 0H10V10Z"/>', ' fill="#fff"'), '#fff'], // an invalid fill is ignored
    [svg('<title>X</title><path d="M0 0H10V10Z"/>', ' fill="#FFFFFF" role="img"'), '#fff'],
  ]) {
    const dir = makersFixture((notes, d) => putSvg(notes, d, 'OpenAI', 'dark', content));
    assert.match(build(jury, dir).en, new RegExp(`<path d="M0 0H10V10Z" fill="${colour}"/>`), content);
  }
});

test('any fill that is not pure black or white stops the build, on the path, in its style or on the root; only an invalid hex is ignored', () => {
  const jury = snap('came_true', TODAYS_JURY);
  const svg = (inner, root = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"${root}>${inner}</svg>`;
  for (const v of ['red', 'none', '#0000', '#00000080', 'currentColor', 'transparent']) {
    for (const content of [
      svg(`<path d="M0 0H10V10Z" fill="${v}"/>`),
      svg(`<path d="M0 0H10V10Z" style="fill:${v}"/>`),
      svg('<path d="M0 0H10V10Z" fill="#000"/>', ` fill="${v}"`), // even where the path overrides it
    ]) {
      const message = new RegExp(`openai-black\\.svg draws in ${v}, not black`);
      assert.throws(() => build(jury, makersFixture((notes, dir) => putSvg(notes, dir, 'OpenAI', 'light', content))), message, content);
    }
  }
});

test('makers.json: bounds are four finite numbers with a positive size; file is a bare file name', () => {
  const jury = snap('came_true', TODAYS_JURY);
  for (const bounds of [[0, 0, 24], ['0', 0, 24, 24], [0, 0, 24, -1], [0, 0, 0, 24], null]) {
    assert.throws(() => build(jury, makersFixture((notes) => { notes.OpenAI.light.bounds = bounds; })), /openai-black\.svg has no valid bounds/, JSON.stringify(bounds));
  }
  for (const file of ['../openai-black.svg', 'sub/openai-black.svg', 'sub\\openai-black.svg', 'C:openai-black.svg', '']) {
    assert.throws(() => build(jury, makersFixture((notes) => { notes.OpenAI.light.file = file; })), /is not a bare file name/, file);
  }
});

test('the maker name is escaped in the accessible name and the tooltip', () => {
  const html = makerMark(new Map([['A"<&>', [{ cls: 'maker', viewBox: '0 0 1 1', svg: '' }]]]), 'A"<&>');
  assert.equal(html, '<svg class="maker" width="16" height="16" viewBox="0 0 1 1" role="img" aria-label="A&quot;&lt;&amp;&gt;"><title>A&quot;&lt;&amp;&gt;</title></svg>');
});
