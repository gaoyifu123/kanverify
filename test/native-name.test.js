// Names in the person's own script (decision 0038): the column's rule, the display (lang, escaping), the
// command that sets it from a source, and the public snapshot (existing snapshots unchanged).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from '../src/db.js';
import { confirm, hasUnconfirmedChanges } from '../src/ledger.js';
import { buildSite } from '../src/site.js';
import { nameHtml, nativeLang, setNameNative } from '../src/subjects.js';
import { freshDb, readyClaim } from './helpers.js';

const SUBJECTS_JS = fileURLToPath(new URL('../src/subjects.js', import.meta.url));
const SOURCE = 'https://www.wikidata.org/wiki/Q15031';

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'kv-native-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const setRaw = (db, value) => db.prepare('UPDATE subjects SET name_native = ? WHERE id = 1').run(value);

// Letters of the scripts decision 0038 lists, plus Devanagari and Thai; and what is not one of them.
const NATIVE_OK = ['习近平', '賴清德', '岸田文雄', 'ひらがな', 'カタカナ', '윤석열', 'ᄀ', 'ㄱ', 'Владимир Путин', 'ዐቢይ አሕመድ',
  'Κυριάκος Μητσοτάκης', 'عبد الفتاح السيسي', 'בנימין נתניהו', 'नरेन्द्र मोदी', 'แพทองธาร', '𠀀', 'Xi 习',
  // Not a fixed list (re-review of 0038): one rule for every script, so Georgian, Armenian, Bengali, Tamil, Burmese,
  // Khmer, Sinhala and Lao too.
  'ირაკლი კობახიძე', 'Նիկոլ Փաշինյան', 'শেখ হাসিনা', 'மு. க. ஸ்டாலின்', 'မင်းအောင်လှိုင်', 'ហ៊ុន ម៉ាណែត', 'අනුර කුමාර දිසානායක', 'ທອງລຸນ ສີສຸລິດ'];
const NATIVE_BAD = ['', '   ', '\u3000', ' \u200b ', 'Xi Jinping', 'Ñandú Müller', 'Nguyễn Phú Trọng', 'Ｘｉ', 'Xi\u3000Jinping', 'Xi\u2014Jinping',
  // Invisible fillers and marks (independent review of 0038, finding 1).
  '\u3164', '\uFFA0', '\u115F', '\u1160', '\u2800', '\u061C', '\u180E', '\uFE0F', '\u{E0041}', 'Xi\u3164', 'Xi\u2800',
  // Symbols, emoji, mathematical letters, Latin outside the usual blocks.
  'Macron →', 'Macron 😀', '𝐗𝐢', 'Xi\u{1DF00}', '·', '々',
  // The edges of the letter ranges: Latin phonetic extensions, Latin Extended C, D and E, combining marks, the Ogham
  // space, squared Latin units, Yijing hexagrams.
  '\u1D00', '\u1D80', '\u2C61', '\uA730', '\uAB30', 'Xi\u0301', '\u2DE0', '\u1AB0', '\u1680', '\u3099', '㎞', '\u4DC0'];
// Letters with something that must never be stored next to them (findings 2 and 3).
const NATIVE_SMUGGLED = ['习\u0000Xi', '\u202E习近平', '习近平\u200F', '\u2066习\u2069', '\u061Cعبد', '\u200Eأ', '习\u202A'];

test('0038 schema: a native name is empty or holds a letter of a non-Latin script, with no NUL and no bidi control', () => {
  const db = freshDb();
  for (const ok of [...NATIVE_OK, null]) {
    assert.doesNotThrow(() => setRaw(db, ok), String(ok));
  }
  for (const bad of [...NATIVE_BAD, ...NATIVE_SMUGGLED]) {
    assert.throws(() => setRaw(db, bad), /CHECK/, JSON.stringify(bad));
  }
  // The NUL built in SQL, as a migration or a hand edit would (bound text and SQL text reach the CHECK alike).
  assert.throws(() => db.prepare("UPDATE subjects SET name_native = '习' || char(0) || 'Xi' WHERE id = 1").run(), /CHECK/);
  assert.throws(() => setRaw(db, 12), /cannot store INT value in TEXT column|CHECK/);
  assert.throws(
    () => db.prepare("INSERT INTO subjects (kind, name, country, name_native) VALUES ('person', 'A', 'FR', 'A')").run(),
    /CHECK/,
  );
  db.close();
});

test('0038 display: Latin name first, the native form after it, escaped, with the lang of its country and script', () => {
  assert.equal(nativeLang('CN', '习近平'), 'zh-Hans');
  assert.equal(nativeLang('TW', '賴清德'), 'zh-Hant');
  assert.equal(nativeLang('HK', '李家超'), 'zh-Hant');
  assert.equal(nativeLang('JP', '岸田文雄'), 'ja');
  assert.equal(nativeLang('KR', '윤석열'), 'ko');
  assert.equal(nativeLang('RU', 'Владимир Путин'), 'ru');
  assert.equal(nativeLang('ET', 'ዐቢይ አሕመድ'), 'am');
  // The country's script is not the one written: no lang rather than a wrong one.
  assert.equal(nativeLang('ET', 'Абий'), null);
  assert.equal(nativeLang('RU', '习近平'), null);
  assert.equal(nativeLang('FR', '习近平'), null);
  assert.equal(nativeLang('GR', 'Κυριάκος'), null, 'not in the map');

  // <bdi>: an Arabic or Hebrew form is isolated, so it cannot reorder the text around it (finding 3).
  assert.equal(nameHtml('Xi Jinping', '习近平', 'CN'), 'Xi Jinping <bdi class="name-native" lang="zh-Hans">习近平</bdi>');
  assert.equal(nameHtml('Kyriakos Mitsotakis', 'Κυριάκος', 'GR'), 'Kyriakos Mitsotakis <bdi class="name-native">Κυριάκος</bdi>');
  assert.equal(nameHtml('A & B', null, 'CN'), 'A &amp; B');
  assert.equal(nameHtml('Xi', '<b>习"\'&</b>', 'CN'), 'Xi <bdi class="name-native" lang="zh-Hans">&lt;b&gt;习&quot;&#39;&amp;&lt;/b&gt;</bdi>');
});

test('0038 command: refuses without an http(s) source; with one, writes the column and logs the source', (t) => {
  const dir = tempDir(t);
  const dbPath = join(dir, 'kv.db');
  const logPath = join(dir, 'desk', 'actions.jsonl');
  const db = freshDb(dbPath);
  db.prepare("UPDATE subjects SET country = 'CN' WHERE id = 1").run();

  assert.throws(() => setNameNative(db, 1, '习近平', { source: undefined, logPath }), /source/);
  assert.throws(() => setNameNative(db, 1, '习近平', { source: '  ', logPath }), /source/);
  assert.throws(() => setNameNative(db, 1, '习近平', { source: 'wikidata Q15031', logPath }), /http/);
  assert.throws(() => setNameNative(db, 9, '习近平', { source: SOURCE, logPath }), /no subject 9/);
  assert.throws(() => setNameNative(db, 1, 'Xi Jinping', { source: SOURCE, logPath }), /"Xi Jinping" is not a native name/);
  // The command refuses what the schema refuses, and before it: control and format characters, no listed letter.
  for (const bad of [...NATIVE_BAD.filter((x) => x !== ''), ...NATIVE_SMUGGLED]) {
    assert.throws(() => setNameNative(db, 1, bad, { source: SOURCE, logPath }), /is not a native name/, JSON.stringify(bad));
  }
  // Also what the schema lets through: a filler, or a format character, beside a letter.
  for (const bad of ['习\u3164', '习\u00AD近平', '习\u200B', '习\u{E0041}']) {
    assert.throws(() => setNameNative(db, 1, bad, { source: SOURCE, logPath }), /is not a native name/, JSON.stringify(bad));
  }
  assert.equal(db.prepare('SELECT name_native FROM subjects WHERE id = 1').get().name_native, null);
  assert.throws(() => readFileSync(logPath), /ENOENT/, 'nothing logged for a refusal');

  for (const ok of NATIVE_OK) assert.doesNotThrow(() => setNameNative(db, 1, ok, { source: SOURCE, logPath }), ok);
  rmSync(logPath);
  // Stored in NFC: the decomposed Hangul syllable is stored composed.
  setNameNative(db, 1, '\u1112\u1161\u11AB', { source: SOURCE, logPath });
  assert.equal(db.prepare('SELECT name_native FROM subjects WHERE id = 1').get().name_native, '한');
  rmSync(logPath);

  const entry = setNameNative(db, 1, '习近平', { source: SOURCE, logPath });
  assert.equal(db.prepare('SELECT name_native FROM subjects WHERE id = 1').get().name_native, '习近平');
  const lines = readFileSync(logPath, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 1);
  assert.equal(lines[0].id, entry.id);
  assert.deepEqual(
    [lines[0].queue, lines[0].item, lines[0].action, lines[0].subject_id, lines[0].name_native, lines[0].was, lines[0].source_url],
    ['subject', 's1', 'set_name_native', 1, '习近平', '한', SOURCE],
  );
  db.close();

  // From the command line: no --source, no change, exit code 2.
  const run = (...args) => spawnSync(process.execPath, [SUBJECTS_JS, 'native', '1', '習近平', ...args, '--db', dbPath, '--log', logPath], { encoding: 'utf8' });
  const refused = run();
  assert.equal(refused.status, 2, refused.stderr);
  assert.match(refused.stderr, /--source/);
  const done = run('--source', SOURCE);
  assert.equal(done.status, 0, done.stderr);
  const check = openDatabase(dbPath); // not freshDb: that would add a second subject
  assert.equal(check.prepare('SELECT name_native FROM subjects WHERE id = 1').get().name_native, '習近平');
  check.close();
  assert.equal(readFileSync(logPath, 'utf8').trim().split('\n').length, 2);

  // --clear empties it, from a source too, logged the same way (finding 4).
  const clear = (...args) => spawnSync(process.execPath, [SUBJECTS_JS, 'native', '1', '--clear', ...args, '--db', dbPath, '--log', logPath], { encoding: 'utf8' });
  assert.equal(clear().status, 2, 'no source');
  const both = spawnSync(process.execPath, [SUBJECTS_JS, 'native', '1', '習近平', '--clear', '--source', SOURCE, '--db', dbPath, '--log', logPath], { encoding: 'utf8' });
  assert.equal(both.status, 2, 'a name and --clear');
  const cleared = clear('--source', SOURCE);
  assert.equal(cleared.status, 0, cleared.stderr);
  const after = openDatabase(dbPath);
  assert.equal(after.prepare('SELECT name_native FROM subjects WHERE id = 1').get().name_native, null);
  after.close();
  const last = readFileSync(logPath, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(last.length, 3);
  assert.deepEqual([last[2].action, last[2].subject_id, last[2].name_native, last[2].was, last[2].source_url], ['set_name_native', 1, null, '習近平', SOURCE]);
});

test('0038 snapshot: without a native name the snapshot is shape 1 as before; with one, shape 2 and a change to confirm', () => {
  const db = freshDb();
  const { claim } = readyClaim(db);
  const snap = () => JSON.parse(db.prepare('SELECT snapshot FROM publishable WHERE claim_id = ?').get(claim).snapshot);
  assert.equal(snap().format, 1);
  assert.deepEqual(Object.keys(snap().subject), ['id', 'wikidata_id', 'name', 'kind', 'country'], 'no name_native key at all');
  confirm(db, claim, 'founder');
  assert.equal(hasUnconfirmedChanges(db, claim), false);

  db.prepare("UPDATE subjects SET country = 'CN', name_native = '习近平' WHERE id = 1").run();
  assert.equal(snap().format, 2);
  assert.equal(snap().subject.name_native, '习近平');
  assert.equal(hasUnconfirmedChanges(db, claim), true, 'the public page changes only through a confirmation');
  db.close();
});

test('0038 site: the native form follows the Latin name on the person, home and item pages, escaped', (t) => {
  const db = freshDb();
  const { claim } = readyClaim(db);
  db.prepare("UPDATE subjects SET country = 'CN', name_native = '习近平<i>' WHERE id = 1").run();
  confirm(db, claim, 'founder');
  const out = join(tempDir(t), 'site');
  buildSite(db, out, { today: '2026-12-12' });
  db.close();
  const span = '<bdi class="name-native" lang="zh-Hans">习近平&lt;i&gt;</bdi>';
  const page = (p) => readFileSync(join(out, p), 'utf8');
  for (const lang of ['en', 'fr']) {
    const home = page(`${lang}/index.html`);
    assert.ok(home.includes(`<span class="card-who">Test Subject ${span}</span>`), `${lang} home card`);
    assert.ok(home.includes(`Test Subject ${span} · `), `${lang} people list`);
    assert.ok(page(`${lang}/claim/${claim}/index.html`).includes(`Test Subject ${span}</a>`), `${lang} item heading`);
  }
  const person = readFileSync(join(out, 'en', 'subject', readSubjectDir(out), 'index.html'), 'utf8');
  assert.ok(person.includes(`<h1 id="h-name">Test Subject ${span}</h1>`));
  assert.doesNotMatch(person, /习近平<i>/, 'never unescaped');
});

function readSubjectDir(out) {
  const home = readFileSync(join(out, 'en', 'index.html'), 'utf8');
  return /href="\.\.\/en\/subject\/([^/"]+)\/"/.exec(home)[1];
}

test('0038 site: an Arabic native form is isolated in the claim page heading (finding 3)', (t) => {
  const db = freshDb();
  const { claim } = readyClaim(db);
  db.prepare("UPDATE subjects SET name = 'Abdel Fattah el-Sisi', country = 'EG', name_native = 'عبد الفتاح السيسي' WHERE id = 1").run();
  confirm(db, claim, 'founder');
  const out = join(tempDir(t), 'site');
  buildSite(db, out, { today: '2026-12-12' });
  db.close();
  for (const lang of ['en', 'fr']) {
    const page = readFileSync(join(out, lang, 'claim', String(claim), 'index.html'), 'utf8');
    assert.match(page, /<h1 id="h-item"><a href="[^"]+">Abdel Fattah el-Sisi <bdi class="name-native">عبد الفتاح السيسي<\/bdi><\/a>/, lang);
  }
});
