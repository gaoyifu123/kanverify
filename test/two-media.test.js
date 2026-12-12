// Decision 0035 (Codex review of PR 1, P1): a claim taken from a quote reported by two serious media keeps both reports
// linked in the database (claims.second_source_id, record format 15), and its snapshot and claim page show both.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { confirm, publicationBlockers } from '../src/ledger.js';
import { buildSite } from '../src/site.js';
import { addSource, freshDb, publishableSnapshot, readyClaim } from './helpers.js';

const TODAY = '2026-11-23';
const SECOND = { publisher: 'Other Daily', url: 'https://example.org/second', title: 'Second report', sha256: 'd'.repeat(64), published_on: '2022-03-18', lang: 'en' };

test('0035: without a second report the snapshot has no second_origin key; with one it is shape 3 and carries it', () => {
  const db = freshDb();
  const { claim } = readyClaim(db);
  const plain = publishableSnapshot(db, claim);
  assert.equal(JSON.parse(plain).format, 1);
  assert.doesNotMatch(plain, /second_origin/);
  const second = addSource(db, 'statement', SECOND);
  db.prepare('UPDATE claims SET second_source_id = ? WHERE id = ?').run(second, claim);
  const s = JSON.parse(publishableSnapshot(db, claim));
  assert.equal(s.format, 3);
  assert.deepEqual(s.second_origin, {
    id: second, kind: 'statement', url: SECOND.url, title: SECOND.title, publisher: SECOND.publisher, published_on: SECOND.published_on,
    retrieved_on: '2026-11-22', sha256: SECOND.sha256, media_type: 'application/pdf', lang: 'en',
  });
  // Taking it away gives back the earlier snapshot, byte for byte.
  db.prepare('UPDATE claims SET second_source_id = NULL WHERE id = ?').run(claim);
  assert.equal(publishableSnapshot(db, claim), plain);
  db.close();
});

test('0035: the second report must be another statement, from another publisher, with another file; never the origin itself', () => {
  const db = freshDb();
  const { claim, platform } = readyClaim(db);
  assert.throws(() => db.prepare('UPDATE claims SET second_source_id = source_id WHERE id = ?').run(claim), /CHECK constraint failed/);
  assert.throws(() => db.prepare('UPDATE claims SET second_source_id = 999 WHERE id = ?').run(claim), /FOREIGN KEY/);
  const why = /second media report \(decision 0035\)/;
  const cases = {
    'same publisher': addSource(db, 'statement', { ...SECOND, publisher: 'Example publisher', url: 'https://example.org/s1' }),
    'same file': addSource(db, 'statement', { ...SECOND, sha256: db.prepare('SELECT sha256 FROM sources WHERE id = ?').get(platform).sha256, url: 'https://example.org/s2' }),
    'a media kind': addSource(db, 'media', { ...SECOND, url: 'https://example.org/s3' }),
  };
  for (const [name, id] of Object.entries(cases)) {
    db.prepare('UPDATE claims SET second_source_id = ? WHERE id = ?').run(id, claim);
    assert.ok(publicationBlockers(db, claim, { today: TODAY }).some((b) => why.test(b)), name);
    assert.throws(() => confirm(db, claim, 'founder', { today: TODAY }), why, name);
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM publications').get().n, 0);
  db.close();
});

test('0035: the claim page shows the second report under where it was said, in both languages', (t) => {
  const db = freshDb();
  const { claim } = readyClaim(db);
  const second = addSource(db, 'statement', SECOND);
  db.prepare('UPDATE claims SET second_source_id = ? WHERE id = ?').run(second, claim);
  confirm(db, claim, 'founder', { today: TODAY });
  const out = join(mkdtempSync(join(tmpdir(), 'kv-0035-')), 'site');
  t.after(() => rmSync(join(out, '..'), { recursive: true, force: true }));
  buildSite(db, out, { today: TODAY });
  const en = readFileSync(join(out, 'en', 'claim', String(claim), 'index.html'), 'utf8');
  const fr = readFileSync(join(out, 'fr', 'claim', String(claim), 'index.html'), 'utf8');
  assert.match(en, /<p>Also reported by: Other Daily, [^<]*2022 · <span lang="en">Second report<\/span><\/p>/);
  assert.match(en, new RegExp('d'.repeat(64)));
  assert.match(fr, /<p>Également rapporté par/);
  db.close();
});
