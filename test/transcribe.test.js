// PDF transcription from the text layer (decision 0024): pdftotext first, flagged pages to a model.
// pdftotext is never run here: a fake runner stands in for it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evidencePath, storeEvidenceBytes } from '../src/archive.js';
import { loadPrompt } from '../src/extract.js';
import { sourceUnits } from '../src/pack.js';
import { fillTranscription, tableTranscription, pageFlags, pdftotextTool, runFile, transcribeSource } from '../src/transcribe.js';
import { addSource, freshDb } from './helpers.js';

const TRANSCRIBE_VERSION = loadPrompt(new URL('../team/run/transcribe-prompt.md', import.meta.url)).version;
const PROSE = 'Nous rénoverons toutes les écoles primaires\navant la fin du quinquennat, avec un plan de dix milliards.';
const TABLE = ['Tableau 3 : dépenses', 'Année', 'Montant', '2019', '12,4', '2020', '13,1', '2021', '14,0', '2022', '15,2'].join('\n');

/**
 * A stand-in for pdftotext: the given pages, each followed by a form feed, as xpdf writes them.
 * `whole`, when given, is what the whole-document run writes instead (a page break lost or added).
 */
function fakePdftotext(pages, calls = [], whole = null) {
  return async (file, args) => {
    calls.push({ file, args });
    if (args.includes('-v')) return { code: 99, stdout: Buffer.from('pdftotext version 4.06 [www.xpdfreader.com]\nCopyright 1996-2025 Glyph & Cog, LLC\n'), stderr: '' };
    const f = args.indexOf('-f');
    if (f < 0 && whole !== null) return { code: 0, stdout: Buffer.from(whole, 'utf8'), stderr: '' };
    const chosen = f >= 0 ? pages.slice(Number(args[f + 1]) - 1, Number(args[args.indexOf('-l') + 1])) : pages;
    return { code: 0, stdout: Buffer.from(chosen.map((p) => `${p}\f`).join(''), 'utf8'), stderr: '' };
  };
}
/** The pdftotext the tests use; resolving the real one is tested on its own (pdftotextTool). */
const TOOL = { path: 'C:/tools/pdftotext.exe', version: 'pdftotext 4.06', tool: 'pdftotext 4.06 (xpdf)' };

function setup(t, bytes = '%PDF-1.4 programme') {
  const dir = mkdtempSync(join(tmpdir(), 'kv-transcribe-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const evidenceDir = join(dir, 'evidence');
  const textDir = join(dir, 'text');
  mkdirSync(textDir, { recursive: true });
  const db = freshDb();
  const sha = storeEvidenceBytes(evidenceDir, Buffer.from(bytes)).sha256;
  const id = addSource(db, 'platform', { sha256: sha });
  const source = db.prepare('SELECT * FROM sources WHERE id = ?').get(id);
  const now = () => new Date('2026-12-07T10:00:00Z');
  return { db, evidenceDir, textDir, source, sha, now, opts: { evidenceDir, textDir }, path: join(textDir, `source-${id}-text.json`) };
}

test('transcribe: refuses an archived file that does not match its hash, and runs nothing', async (t) => {
  const s = setup(t);
  writeFileSync(evidencePath(s.evidenceDir, s.sha), '%PDF-1.4 changed');
  const calls = [];
  await assert.rejects(transcribeSource(s.source, { ...s.opts, tool: TOOL, run: fakePdftotext([PROSE], calls), now: s.now }), /does not match its hash/);
  assert.equal(calls.filter((c) => !c.args.includes('-v')).length, 0);
  assert.equal(existsSync(s.path), false);
});

test('transcribe: never overwrites an existing transcription', async (t) => {
  const s = setup(t);
  writeFileSync(s.path, '{"kept":true}');
  await assert.rejects(transcribeSource(s.source, { ...s.opts, tool: TOOL, run: fakePdftotext([PROSE]), now: s.now }), /already exists/);
  assert.equal(readFileSync(s.path, 'utf8'), '{"kept":true}');
});

test('transcribe: writes the source-22 shape; empty, garbled and table pages are flagged into missing_units', async (t) => {
  const s = setup(t);
  const pages = [`  ${PROSE.replace(' ', '   ')}\n\n`, ' \n 12 \n', 'Une phrase avec un caract\uFFFDre perdu au milieu du texte.', `Un texte avec \uE000 privé, assez long pour compter.`, TABLE];
  const { path, record } = await transcribeSource(s.source, { ...s.opts, tool: TOOL, run: fakePdftotext(pages), now: s.now });
  assert.equal(path, s.path);
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), record);
  for (const k of ['source_id', 'sha256', 'unit_kind', 'made_at', 'method', 'provider', 'model', 'prompt_version', 'note', 'calls', 'missing_units', 'units']) assert.ok(Object.hasOwn(record, k), k);
  assert.equal(record.source_id, s.source.id);
  assert.equal(record.sha256, s.sha);
  assert.equal(record.unit_kind, 'pdf_page');
  assert.equal(record.method, 'pdftotext-text-layer');
  assert.equal(record.provider, 'local');
  assert.equal(record.model, 'pdftotext 4.06');
  assert.equal(record.made_at, '2026-12-07T10:00:00.000Z');
  // Whitespace runs collapsed, blank lines removed, as in the source-22 precedent.
  assert.deepEqual(record.units.map((u) => u.unit), [1]);
  assert.equal(record.units[0].text, PROSE);
  assert.equal(record.units[0].transcribed_by.provider, 'local');
  assert.equal(record.units[0].transcribed_by.tool, 'pdftotext 4.06 (xpdf)');
  assert.deepEqual(record.missing_units, [2, 3, 4, 5]);
  assert.deepEqual(record.flagged.map((f) => f.unit), [2, 3, 4, 5]);
  assert.match(record.flagged[0].reason, /empty/);
  assert.match(record.flagged[1].reason, /U\+FFFD/);
  assert.match(record.flagged[2].reason, /private use/);
  assert.match(record.flagged[3].reason, /table/);
  assert.deepEqual(record.calls[0].units, [1]);
  // A flagged page counts as not transcribed.
  assert.deepEqual(sourceUnits(s.source, s.opts).missing, [2, 3, 4, 5]);
});

test('pageFlags: prose passes; a list of figures inside prose is not a table', () => {
  assert.deepEqual(pageFlags(PROSE), []);
  const prose = Array.from({ length: 12 }, (_, i) => `Ligne ${i + 1} d’un paragraphe ordinaire sur les écoles et les budgets de 2022.`).join('\n');
  assert.deepEqual(pageFlags(prose), []);
  assert.equal(pageFlags(TABLE).length, 1);
});

test('transcribe: a page count that disagrees with the PDF, or a shifted last page, is refused', async (t) => {
  const s = setup(t, '%PDF-1.4 << /Type /Pages /Count 3 /Kids [] >>');
  await assert.rejects(transcribeSource(s.source, { ...s.opts, tool: TOOL, run: fakePdftotext([PROSE, PROSE]), now: s.now }), /2 pages.*3/);
  const s2 = setup(t);
  const run = fakePdftotext([PROSE, `${PROSE} Fin.`]);
  const shifted = async (file, args) => (args.includes('-f') ? { code: 0, stdout: Buffer.from(`${PROSE}\f`), stderr: '' } : run(file, args));
  await assert.rejects(transcribeSource(s2.source, { ...s2.opts, tool: TOOL, run: shifted, now: s2.now }), /page 2 differs when extracted alone/);
  assert.equal(existsSync(s2.path), false);
});

test('pdftotextTool: KANVERIFY_PDFTOTEXT if absolute, else an absolute path found on PATH; never the working folder', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kv-pdftotext-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  for (const name of ['pdftotext', 'pdftotext.exe']) writeFileSync(join(bin, name), '');
  const tried = [];
  const run = async (file, args) => { tried.push(file); return fakePdftotext([])(file, args); };
  const found = await pdftotextTool({ run, env: { PATH: ['', '.', 'relative/bin', bin].join(delimiter) } });
  assert.ok(isAbsolute(found.path) && found.path.startsWith(bin), found.path);
  assert.equal(found.version, 'pdftotext 4.06');
  assert.equal(found.tool, 'pdftotext 4.06 (xpdf)');
  assert.ok(tried.every((f) => isAbsolute(f)), tried.join());
  const named = join(bin, 'pdftotext.exe');
  assert.equal((await pdftotextTool({ run, env: { KANVERIFY_PDFTOTEXT: named, PATH: '' } })).path, named);
  // Only relative places on PATH, or a relative KANVERIFY_PDFTOTEXT: nothing is run, and the error says what to set.
  tried.length = 0;
  await assert.rejects(pdftotextTool({ run, env: { KANVERIFY_PDFTOTEXT: 'pdftotext.exe', PATH: ['', '.'].join(delimiter) } }), /KANVERIFY_PDFTOTEXT/);
  assert.deepEqual(tried, []);
  const missing = async () => { const e = new Error('spawn ENOENT'); e.code = 'ENOENT'; throw e; };
  await assert.rejects(pdftotextTool({ run: missing, env: { PATH: bin } }), /does not run/);
});

test('runFile: a hung or flooding program is stopped, not waited for', async () => {
  await assert.rejects(runFile(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], { timeoutMs: 300 }), /timed out/);
  await assert.rejects(runFile(process.execPath, ['-e', 'process.stdout.write("x".repeat(1000))'], { maxBuffer: 100 }), /maxBuffer|output/i);
  const ok = await runFile(process.execPath, ['-e', 'process.stdout.write("é")']);
  assert.equal(ok.code, 0);
  assert.equal(ok.stdout.toString('utf8'), 'é');
});

test('transcribe (F1): a lost or added page break is refused even when the last pages are blank', async (t) => {
  // The PDF's own page count cannot be read here (no /Count), so only the re-extraction guards the numbering.
  const lost = setup(t);
  await assert.rejects(transcribeSource(lost.source, { ...lost.opts, tool: TOOL, run: fakePdftotext([PROSE, `${PROSE} Deux.`, '', ''], [], `${PROSE}\n${PROSE} Deux.\f\f\f`), now: lost.now }), /differs when extracted alone/);
  assert.equal(existsSync(lost.path), false);
  const added = setup(t);
  await assert.rejects(transcribeSource(added.source, { ...added.opts, tool: TOOL, run: fakePdftotext([PROSE, `${PROSE} Deux.`, ''], [], `${PROSE}\f${PROSE}\fDeux.\f\f`), now: added.now }), /differs when extracted alone/);
  // One break lost early and one added later: the last page is right, a page in the middle is not.
  const both = setup(t);
  const five = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq'].map((w) => `${w} : ${PROSE}`);
  await assert.rejects(transcribeSource(both.source, { ...both.opts, tool: TOOL, run: fakePdftotext(five, [], `${five[0]}\n${five[1]}\f${five[2]}\fQuatre\f${five[3]}\f${five[4]}\f`), now: both.now }), /differs when extracted alone/);
});

test('transcribe (F1): a file with no text at all is written only when its page count can be checked', async (t) => {
  const unknown = setup(t);
  await assert.rejects(transcribeSource(unknown.source, { ...unknown.opts, tool: TOOL, run: fakePdftotext(['', '']), now: unknown.now }), /no page has text/);
  assert.equal(existsSync(unknown.path), false);
  const counted = setup(t, '%PDF-1.4 << /Type /Pages /Count 2 /Kids [] >>');
  const { record } = await transcribeSource(counted.source, { ...counted.opts, tool: TOOL, run: fakePdftotext(['', '']), now: counted.now });
  assert.deepEqual(record.missing_units, [1, 2]);
  assert.deepEqual(record.units, []);
});

test('transcribe (F4): the first write refuses a file that appeared meanwhile and leaves no temporary file', async (t) => {
  const s = setup(t);
  const run = fakePdftotext([PROSE]);
  const racing = async (file, args) => { if (!existsSync(s.path)) writeFileSync(s.path, '{"other":true}'); return run(file, args); };
  await assert.rejects(transcribeSource(s.source, { ...s.opts, tool: TOOL, run: racing, now: s.now }), /already exists/);
  assert.equal(readFileSync(s.path, 'utf8'), '{"other":true}');
  assert.deepEqual(readdirSync(s.textDir), [`source-${s.source.id}-text.json`]);
});

test('pageFlags (F2): letters from unusual blocks inside Latin words are mis-mapped ligatures', () => {
  const text = `${PROSE}\nUne consultaƟon naƟonale sera organisée par le gouvernement.`;
  assert.match(pageFlags(text).join(), /mis-mapped/);
  assert.deepEqual(pageFlags(`${PROSE}\nLa croissance (Δ PIB) et la constante π restent stables.`), []);
});

test('transcribe-fill: only units in missing_units, non-empty, same file; the model is recorded per page', async (t) => {
  const s = setup(t);
  await transcribeSource(s.source, { ...s.opts, tool: TOOL, run: fakePdftotext([PROSE, '', 'x\uFFFDy', PROSE]), now: s.now });
  const answer = (over = {}) => ({
    source_id: s.source.id, sha256: s.sha, provider: 'anthropic', model: 'claude-x', prompt_version: TRANSCRIBE_VERSION,
    units: [{ unit: 2, text: 'Page deux, lue sur l’image.' }, { unit: 3, text: 'Page trois.' }], ...over,
  });
  const before = readFileSync(s.path, 'utf8');
  const refused = [
    [{ units: [{ unit: 1, text: 'déjà là' }] }, /unit 1 is not in missing_units/],
    [{ units: [{ unit: 9, text: 'hors du fichier' }] }, /unit 9 is not in missing_units/],
    [{ units: [{ unit: 2, text: '  ' }] }, /unit 2: text is empty/],
    [{ units: [{ unit: 2, text: 'a' }, { unit: 2, text: 'b' }] }, /unit 2 is given twice/],
    [{ sha256: 'f'.repeat(64) }, /sha256/],
    [{ source_id: s.source.id + 1 }, /source_id/],
    [{ model: '' }, /model/],
    [{ prompt_version: 'transcribe-0.0' }, /prompt_version/],
    [{ units: [] }, /units/],
  ];
  for (const [over, re] of refused) {
    assert.throws(() => fillTranscription(s.source, answer(over), { textDir: s.textDir, now: s.now }), re);
    assert.equal(readFileSync(s.path, 'utf8'), before, 'a refused answer changes nothing');
  }
  const { record, filled } = fillTranscription(s.source, answer({ units: [{ unit: 3, text: 'Page trois.' }] }), { textDir: s.textDir, now: s.now });
  assert.deepEqual(filled, [3]);
  assert.deepEqual(record.missing_units, [2]);
  assert.deepEqual(record.units.map((u) => u.unit), [1, 3, 4]);
  assert.deepEqual(record.units[1].transcribed_by, { provider: 'anthropic', model: 'claude-x', prompt_version: TRANSCRIBE_VERSION });
  assert.deepEqual(JSON.parse(readFileSync(s.path, 'utf8')), record);
  assert.equal(record.calls.at(-1).model, 'claude-x');
  // Unit 3 is filled now: it cannot be filled again.
  assert.throws(() => fillTranscription(s.source, answer(), { textDir: s.textDir, now: s.now }), /unit 3 is not in missing_units/);
  // F6: the model's text must not carry the characters that flagged the page.
  for (const bad of ['x\uFFFDy', 'x\uE000y']) {
    assert.throws(() => fillTranscription(s.source, answer({ units: [{ unit: 2, text: bad }] }), { textDir: s.textDir, now: s.now }), /U\+FFFD or private use/);
  }
  // A blank page is said so explicitly, never with free text or an empty string.
  assert.throws(() => fillTranscription(s.source, answer({ units: [{ unit: 2, blank: true, text: '[page blanche]' }] }), { textDir: s.textDir, now: s.now }), /blank page has no text/);
  assert.throws(() => fillTranscription(s.source, answer({ units: [{ unit: 2, blank: 'yes' }] }), { textDir: s.textDir, now: s.now }), /blank must be true/);
  const blank = fillTranscription(s.source, answer({ units: [{ unit: 2, blank: true }] }), { textDir: s.textDir, now: s.now }).record;
  assert.deepEqual(blank.units.find((u) => u.unit === 2), { unit: 2, text: '', blank: true, transcribed_by: { provider: 'anthropic', model: 'claude-x', prompt_version: TRANSCRIBE_VERSION } });
  const st = sourceUnits(s.source, s.opts);
  assert.deepEqual(st.missing, []);
  assert.equal(st.basis, 'transcription (pdftotext-text-layer, pdftotext 4.06; pages 2-3 by claude-x)');
});

test('transcribe-fill: a transcription of another file is refused', async (t) => {
  const s = setup(t);
  await transcribeSource(s.source, { ...s.opts, tool: TOOL, run: fakePdftotext([PROSE, '']), now: s.now });
  const saved = JSON.parse(readFileSync(s.path, 'utf8'));
  writeFileSync(s.path, JSON.stringify({ ...saved, sha256: 'e'.repeat(64) }));
  const answer = { source_id: s.source.id, sha256: s.sha, provider: 'anthropic', model: 'm', prompt_version: TRANSCRIBE_VERSION, units: [{ unit: 2, text: 'x' }] };
  assert.throws(() => fillTranscription(s.source, answer, { textDir: s.textDir, now: s.now }), /belongs to another file/);
});

test('transcribe-fill: a source that is not a PDF is refused', (t) => {
  const s = setup(t);
  const html = { ...s.source, media_type: 'text/html' };
  assert.throws(() => fillTranscription(html, {}, { textDir: s.textDir, now: s.now }), /not a PDF/);
});

test('CLI: transcribe and transcribe-fill are routed; refusals exit 1 before any file is touched', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kv-transcribe-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbPath = join(dir, 'kv.db');
  const db = freshDb(dbPath);
  const id = addSource(db, 'gazette', { media_type: 'text/html' });
  db.close();
  const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../src/pack.js', import.meta.url)), ...args, '--db', dbPath], { encoding: 'utf8' });
  let r = cli('transcribe', String(id));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /is text\/html, not a PDF/);
  const answer = join(dir, 'answer.json');
  writeFileSync(answer, '{ not json');
  r = cli('transcribe-fill', String(id), answer);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /answer\.json is not valid JSON/);
  r = cli('transcribe', String(id), 'extra');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /transcribe-fill <source_id> <answer file>/);
});

test('transcribe-fill (N1): blank: true only for a page flagged for an empty text layer and nothing else', async (t) => {
  const s = setup(t);
  await transcribeSource(s.source, { ...s.opts, tool: TOOL, run: fakePdftotext([PROSE, '', `${PROSE} caract�re`, TABLE, '�']), now: s.now });
  const answer = (unit) => ({ source_id: s.source.id, sha256: s.sha, provider: 'anthropic', model: 'claude-x', prompt_version: TRANSCRIBE_VERSION, units: [{ unit, blank: true }] });
  for (const unit of [3, 4, 5]) {
    assert.throws(() => fillTranscription(s.source, answer(unit), { textDir: s.textDir, now: s.now }), new RegExp(`unit ${unit}: blank: true is only for a page flagged for an empty text layer`));
  }
  assert.deepEqual(fillTranscription(s.source, answer(2), { textDir: s.textDir, now: s.now }).record.missing_units, [3, 4, 5]);
});

test('transcribe (N2): a temporary file left by a crashed run does not block the next one', async (t) => {
  const s = setup(t);
  writeFileSync(`${s.path}.tmp-${process.pid}`, 'half written');
  const { record } = await transcribeSource(s.source, { ...s.opts, tool: TOOL, run: fakePdftotext([PROSE]), now: s.now });
  assert.deepEqual(JSON.parse(readFileSync(s.path, 'utf8')), record);
});

// ---------------------------------------------------------------- D23 / decision 0025: table pages by pdftotext -table

/** pdftotext -table keeps the columns of a table on one line each; trailing spaces and blank lines are dropped. */
const TABLE_MODE = 'Tableau 3 : dépenses   \n\n   Année      Montant\n   2019          12,4\n   2020          13,1\n   2021          14,0\n   2022          15,2\n';
function withTableMode(run, layout, calls = []) {
  return async (file, args) => {
    if (!args.includes('-table')) return run(file, args);
    calls.push(args);
    const n = Number(args[args.indexOf('-f') + 1]);
    return { code: 0, stdout: Buffer.from(`${layout[n - 1] ?? ''}\f`, 'utf8'), stderr: '' };
  };
}

test('transcribe-table (D23): fills only table-flagged pages with pdftotext -table and records the method', async (t) => {
  const s = setup(t);
  const pages = [PROSE, '', TABLE, `${TABLE}\nUne ligne avec un caract�re perdu.`, TABLE];
  await transcribeSource(s.source, { ...s.opts, tool: TOOL, run: fakePdftotext(pages), now: s.now });
  const calls = [];
  const run = withTableMode(fakePdftotext(pages), ['', '', TABLE_MODE, TABLE_MODE, ' \n  \n'], calls);
  const opts = { ...s.opts, tool: TOOL, run, now: s.now };
  const before = readFileSync(s.path, 'utf8');
  const refused = [
    [[1], /page 1 is not in missing_units/],
    [[9], /page 9 is not in missing_units/],
    [[2], /page 2 is flagged for another reason than a table/],
    [[4], /page 4 is flagged for another reason than a table/],
    [[3, 3], /page 3 is given twice/],
    [[], /at least one page/],
    [[5], /page 5: pdftotext -table wrote nothing/],
  ];
  for (const [list, re] of refused) {
    await assert.rejects(tableTranscription(s.source, list, opts), re, JSON.stringify(list));
    assert.equal(readFileSync(s.path, 'utf8'), before, 'a refusal changes nothing');
  }
  const { record, filled } = await tableTranscription(s.source, [3], opts);
  assert.deepEqual(filled, [3]);
  assert.deepEqual(record.missing_units, [2, 4, 5]);
  const unit = record.units.find((u) => u.unit === 3);
  assert.equal(unit.text, 'Tableau 3 : dépenses\n   Année      Montant\n   2019          12,4\n   2020          13,1\n   2021          14,0\n   2022          15,2');
  assert.deepEqual(unit.transcribed_by, { provider: 'local', tool: 'pdftotext 4.06 (xpdf)', model: 'pdftotext 4.06 -table', channel: 'local-tool', via: 'src/pack.js transcribe-table', prompt_version: null });
  assert.deepEqual(record.calls.at(-1), { purpose: 'table-mode', units: [3], at: '2026-12-07T10:00:00.000Z', provider: 'local', model: 'pdftotext 4.06 -table', channel: 'local-tool', via: 'src/pack.js transcribe-table', prompt_version: null });
  assert.deepEqual(JSON.parse(readFileSync(s.path, 'utf8')), record);
  assert.ok(calls.some((a) => a.join(' ').startsWith('-table -f 3 -l 3 -enc UTF-8')), JSON.stringify(calls));
  const st = sourceUnits(s.source, s.opts);
  assert.deepEqual(st.missing, [2, 4, 5]);
  assert.equal(st.basis, 'transcription (pdftotext-text-layer, pdftotext 4.06; page 3 by pdftotext 4.06 -table)');
  // Page 3 is filled now; an archived file that no longer matches its hash runs nothing.
  await assert.rejects(tableTranscription(s.source, [3], opts), /page 3 is not in missing_units/);
  writeFileSync(evidencePath(s.evidenceDir, s.sha), '%PDF-1.4 changed');
  const n = calls.length;
  await assert.rejects(tableTranscription(s.source, [5], opts), /does not match its hash/);
  assert.equal(calls.length, n);
});

test('CLI: transcribe-table is routed; a bad page list exits 2, a refusal exits 1', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kv-transcribe-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbPath = join(dir, 'kv.db');
  const db = freshDb(dbPath);
  const id = addSource(db, 'gazette', { media_type: 'text/html' });
  db.close();
  const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../src/pack.js', import.meta.url)), ...args, '--db', dbPath], { encoding: 'utf8' });
  let r = cli('transcribe-table', String(id), '3,4');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /is text\/html, not a PDF/);
  r = cli('transcribe-table', String(id), '3-4');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /transcribe-table <source_id> <page,\.\.\.>/);
});
