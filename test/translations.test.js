// D16 (docs/log/2026-12-06-translation-step-proposal.md, option A): the translation step's files in src/pack.js,
// and its two subcommands, run on a temporary database. The desk side is in test/desk.test.js ("D16 check").

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkTranslations, readTranslations, sha256Of, textSha256, translateInput, translationsFileName, writeTranslations,
} from '../src/pack.js';
import { addSource, freshDb } from './helpers.js';

const PACK = {
  claim: { key: 'C9' },
  excerpts: [
    { source_id: 1, locator: '§1', text: 'Le chômage est de 7,4 %.' },
    { source_id: 2, locator: '§3', text: 'Unemployment was 7.4%.' },
    { source_id: 1, locator: '§5', text: 'Un passage que personne ne cite.' },
  ],
};
const PACK_SHA = 'c'.repeat(64);
const LANG = (id) => ({ 1: 'fr', 2: 'en' }[id] ?? null);
const MADE = { model: 'claude-opus-5-5', channel: 'subscription' };
const item = (n, fields) => ({ n, source_id: PACK.excerpts[n - 1].source_id, text_sha256: textSha256(PACK.excerpts[n - 1].text), ...fields });
const file = (items, over = {}) => ({ kind: 'kanverify-translations', pack_sha256: PACK_SHA, items, made_by: MADE, ...over });
/** A closed round as src/jury.js readRounds returns it: each vote's exact text. */
const round = (votes, packSha = PACK_SHA) => ({
  round: 1, pack_sha256: packSha, votes: votes.map((v, i) => ({ file: `c9.vote-${i}.json`, text: JSON.stringify({ pack_sha256: packSha, ...v }) })),
});

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'kv-translations-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('D16: a checked item is kept; empty text, an unknown excerpt, another source, an unknown field or a missing made_by are refused', () => {
  const ok = checkTranslations(file([item(1, { excerpt_en: 'Unemployment is 7.4%.' }), item(2, { excerpt_fr: 'Le chômage était de 7,4 %.' })]), PACK, PACK_SHA, LANG);
  assert.deepEqual(ok.problems, []);
  assert.deepEqual([...ok.items.keys()], [1, 2]);
  const cases = [
    [file([item(1, { excerpt_en: ' ​ ' })]), /item 1: excerpt_en is empty/],
    [file([item(1, {})]), /item 1: no translation/],
    [file([{ ...item(1, { excerpt_en: 'x' }), n: 4 }]), /item 1: n 4 is not an excerpt/],
    [file([{ ...item(1, { excerpt_en: 'x' }), source_id: 2 }]), /item 1: source_id 2 is not the source of excerpt 1/],
    [file([item(1, { excerpt_EN: 'x', excerpt_en: 'x' })]), /item 1: unknown field excerpt_EN/],
    [file([item(1, { excerpt_en: 'x' }), item(1, { excerpt_en: 'y' })]), /item 1: excerpt 1 is translated twice; item 2: excerpt 1 is translated twice/],
    [file([item(2, { excerpt_en: 'Unemployment was 7.4%.' })]), /item 1: excerpt_en: excerpt 2 is in en already/],
    [file([item(1, { excerpt_en: 'x' })], { made_by: { model: 'm' } }), /made_by must name the model and the channel/],
    [file([item(1, { excerpt_en: 'x' })], { kind: 'other' }), /kind is not kanverify-translations/],
    [file([item(1, { excerpt_en: 'x' })], { note: 'extra' }), /unknown field note/],
    [file([item(1, { excerpt_en: 'x', made_by_fr: MADE })]), /item 1: made_by_fr without excerpt_fr/],
    [file([item(1, { excerpt_en: 'x', made_by_en: { model: 'm' } })]), /item 1: made_by_en must name the model and the channel/],
  ];
  for (const [record, re] of cases) {
    const r = checkTranslations(record, PACK, PACK_SHA, LANG);
    assert.match(r.problems.join('; '), re);
    assert.equal(r.items.size, 0, `${re}: nothing usable`);
  }
  // A file-level refusal voids every item, even well-formed ones.
  assert.equal(checkTranslations(file([item(1, { excerpt_en: 'x' })], { pack_sha256: 'd'.repeat(64) }), PACK, PACK_SHA, LANG).items.size, 0);
});

test('D16: a later run adds to the file; each item keeps the model that made it; a refused file writes nothing', (t) => {
  const path = translationsFileName(join(tempDir(t), 'c9.pack.json'));
  writeTranslations(path, file([item(1, { excerpt_en: 'Unemployment is 7.4%.' })]), PACK, PACK_SHA, LANG);
  const before = readFileSync(path, 'utf8');
  assert.throws(() => writeTranslations(path, file([item(2, { excerpt_en: 'x' })]), PACK, PACK_SHA, LANG), /translations refused: .*own language/);
  assert.equal(readFileSync(path, 'utf8'), before, 'a refused file leaves the earlier one as it was');
  const other = { model: 'other-model', channel: 'api' };
  const out = writeTranslations(path, file([item(2, { excerpt_fr: 'Le chômage était de 7,4 %.' })], { made_by: other }), PACK, PACK_SHA, LANG);
  assert.deepEqual(out.items.map((i) => [i.n, i.made_by_en?.model ?? null, i.made_by_fr?.model ?? null]), [[1, MADE.model, null], [2, null, other.model]]);
  const read = readTranslations(path, PACK, PACK_SHA, LANG);
  assert.deepEqual(read.problems, []);
  assert.equal(read.items.get(1).excerpt_en, 'Unemployment is 7.4%.');
  assert.equal(read.items.get(2).excerpt_fr, 'Le chômage était de 7,4 %.');
  assert.deepEqual(readTranslations(join(tempDir(t), 'none.json'), PACK, PACK_SHA, LANG), { problems: [], items: new Map(), sha256: null });
  assert.equal(read.sha256, sha256Of(readFileSync(path)));
});

test('D16: the translator\'s input lists the cited excerpts still untranslated, each into the other language only', () => {
  const votes = [
    { evidence: [{ source_id: 1, excerpt: 'chômage est de 7,4 %' }] },
    { evidence: [{ source_id: 2, excerpt: 'Unemployment was 7.4%.' }, { source_id: 1, excerpt: 'not in the pack' }] },
  ];
  const input = translateInput(PACK, PACK_SHA, round(votes), LANG);
  assert.equal(input.kind, 'kanverify-translate-input');
  assert.equal(input.pack_sha256, PACK_SHA);
  assert.deepEqual(input.items, [
    { n: 1, source_id: 1, lang: 'fr', text: PACK.excerpts[0].text, text_sha256: textSha256(PACK.excerpts[0].text), targets: ['en'] },
    { n: 2, source_id: 2, lang: 'en', text: PACK.excerpts[1].text, text_sha256: textSha256(PACK.excerpts[1].text), targets: ['fr'] },
  ], 'excerpt 3 is cited by no vote; a quote not in the pack is no excerpt');
  const done = checkTranslations(file([item(1, { excerpt_en: 'Unemployment is 7.4%.' })]), PACK, PACK_SHA, LANG).items;
  assert.deepEqual(translateInput(PACK, PACK_SHA, round(votes), LANG, done).items.map((i) => i.n), [2]);
  // A source in another language needs both.
  assert.deepEqual(translateInput(PACK, PACK_SHA, round(votes), (id) => (id === 1 ? 'de' : 'en')).items[0].targets, ['fr', 'en']);
  assert.throws(() => translateInput(PACK, PACK_SHA, null, LANG), /no jury round has been closed/);
  assert.throws(() => translateInput(PACK, PACK_SHA, round(votes, 'e'.repeat(64)), LANG), /pack changed after round 1/);
});

test('D16: the two subcommands, on a temporary database: input, then a returned file checked into <name>.translations.json', (t) => {
  const dir = tempDir(t);
  const dbPath = join(dir, 'kv.db');
  const db = freshDb(dbPath);
  addSource(db, 'statistic', { lang: 'fr' });
  addSource(db, 'media', { lang: 'en', url: 'https://example.org/m' });
  db.close();
  const packPath = join(dir, 'c9.pack.json');
  const bytes = Buffer.from(JSON.stringify(PACK));
  writeFileSync(packPath, bytes);
  const packSha = sha256Of(bytes);
  const text = JSON.stringify({ pack_sha256: packSha, evidence: [{ source_id: 1, excerpt: PACK.excerpts[0].text }] });
  const line = { kind: 'kanverify-jury-round', format: 1, round: 1, pack_sha256: packSha, votes: [{ file: 'c9.vote-openai-subscription.json', sha256: sha256Of(Buffer.from(text, 'utf8')), text }], closed_at: '2026-12-07T09:00:00Z' };
  writeFileSync(join(dir, 'c9.rounds.jsonl'), `${JSON.stringify(line)}\n`);
  const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../src/pack.js', import.meta.url)), ...args, '--db', dbPath], { encoding: 'utf8' });

  let r = cli('translate-input', packPath);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /1 excerpt\(s\) to translate \(round 1\)/);
  const input = JSON.parse(readFileSync(join(dir, 'c9.translate-input.json'), 'utf8'));
  assert.deepEqual(input.items.map((i) => [i.n, i.lang, i.targets]), [[1, 'fr', ['en']]]);

  const returned = join(dir, 'returned.json');
  const answer = (fields, over = {}) => ({ kind: 'kanverify-translations', pack_sha256: packSha, items: [{ n: 1, source_id: 1, text_sha256: input.items[0].text_sha256, ...fields }], made_by: MADE, ...over });
  writeFileSync(returned, JSON.stringify(answer({ excerpt_fr: 'Le chômage est de 7,4 %.' })));
  r = cli('translations', packPath, returned);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /translations refused: item 1: excerpt_fr: excerpt 1 is in fr already/);
  assert.equal(existsSync(join(dir, 'c9.translations.json')), false);
  writeFileSync(returned, JSON.stringify(answer({ excerpt_en: 'Unemployment is 7.4%.' }, { pack_sha256: 'f'.repeat(64) })));
  assert.equal(cli('translations', packPath, returned).status, 1);
  writeFileSync(returned, JSON.stringify(answer({ excerpt_en: 'Unemployment is 7.4%.' })));
  r = cli('translations', packPath, returned);
  assert.equal(r.status, 0, r.stdout);
  assert.equal(JSON.parse(readFileSync(join(dir, 'c9.translations.json'), 'utf8')).items[0].excerpt_en, 'Unemployment is 7.4%.');

  r = cli('translate-input', packPath);
  assert.match(r.stdout, /nothing to translate/);
  assert.equal(cli('translations', packPath).status, 2, 'usage');
});

test('D16 review 3: a later run for a source in a third language adds the missing language; the earlier one and its model stay', (t) => {
  const pack = { claim: { key: 'C9' }, excerpts: [{ source_id: 3, locator: '§1', text: 'Die Arbeitslosigkeit liegt bei 7,4 %.' }] };
  const lang = (id) => (id === 3 ? 'de' : null);
  const it = (fields) => ({ n: 1, source_id: 3, text_sha256: textSha256(pack.excerpts[0].text), ...fields });
  const votes = round([{ evidence: [{ source_id: 3, excerpt: pack.excerpts[0].text }] }]);
  const path = translationsFileName(join(tempDir(t), 'c9.pack.json'));
  writeTranslations(path, file([it({ excerpt_fr: 'Le chômage est de 7,4 %.' })]), pack, PACK_SHA, lang);
  assert.deepEqual(translateInput(pack, PACK_SHA, votes, lang, readTranslations(path, pack, PACK_SHA, lang).items).items.map((i) => i.targets), [['en']]);
  const other = { model: 'other-model', channel: 'api' };
  writeTranslations(path, file([it({ excerpt_en: 'Unemployment is 7.4%.' })], { made_by: other }), pack, PACK_SHA, lang);
  const got = readTranslations(path, pack, PACK_SHA, lang);
  assert.deepEqual(got.problems, []);
  const item1 = got.items.get(1);
  assert.equal(item1.excerpt_fr, 'Le chômage est de 7,4 %.', 'the earlier language stays');
  assert.equal(item1.excerpt_en, 'Unemployment is 7.4%.');
  assert.deepEqual([item1.made_by_fr?.model, item1.made_by_en?.model], [MADE.model, 'other-model'], 'each language keeps the model that made it');
  assert.deepEqual(translateInput(pack, PACK_SHA, votes, lang, got.items).items, [], 'nothing left: no endless loop');
});
