// French elision on the static site: "de"/"que" joined to a variable name become "d’"/"qu’" before a vowel or h
// ("Promesse d’Emmanuel Macron", not "Promesse de Emmanuel Macron"). English output is unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite, SITE_LABELS } from '../src/site.js';
import { MAKERS } from './makers-fixture.js';
import { confirm } from '../src/ledger.js';
import { freshDb, readyClaim } from './helpers.js';

const TODAY = '2026-11-22';

function titles(dir) {
  const found = [];
  for (const e of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (!e.isFile() || !e.name.endsWith('.html')) continue;
    const m = readFileSync(join(e.parentPath ?? e.path, e.name), 'utf8').match(/<title>([^<]*)<\/title>/);
    if (m) found.push(m[1]);
  }
  return found;
}

function siteTitlesFor(name) {
  const db = freshDb();
  db.prepare('UPDATE subjects SET name = ? WHERE id = 1').run(name);
  const { claim } = readyClaim(db);
  confirm(db, claim, 'reviewer', { today: '2027-06-01' });
  const out = join(mkdtempSync(join(tmpdir(), 'kv-elision-')), 'site');
  try {
    buildSite(db, out, { today: TODAY, makersDir: MAKERS });
    return titles(out);
  } finally {
    rmSync(join(out, '..'), { recursive: true, force: true });
    db.close();
  }
}

test('French claim page title elides "de" before a vowel and keeps it before a consonant', () => {
  const vowel = siteTitlesFor('Emmanuel Macron');
  assert.ok(vowel.some((t) => t.startsWith('Promesse d’Emmanuel Macron, ')), vowel.join('\n'));
  assert.ok(!vowel.some((t) => t.includes('de Emmanuel')), vowel.join('\n'));
  assert.ok(vowel.some((t) => t.startsWith('Promise by Emmanuel Macron, ')), 'English unchanged');

  const consonant = siteTitlesFor('Marine Le Pen');
  assert.ok(consonant.some((t) => t.startsWith('Promesse de Marine Le Pen, ')), consonant.join('\n'));
});

test('every French label that joins de/que to a name or label elides', () => {
  const fr = SITE_LABELS.fr;
  assert.equal(fr.by('Prévision', 'Édouard Philippe', 'x'), 'Prévision d’Édouard Philippe, x');
  assert.equal(fr.by('Promesse', 'Hervé Morin', 'x'), 'Promesse d’Hervé Morin, x');
  assert.equal(fr.by('Promesse', 'yannick Jadot', 'x'), 'Promesse d’yannick Jadot, x');
  assert.equal(fr.by('Promesse', 'Gabriel Attal', 'x'), 'Promesse de Gabriel Attal, x');
  assert.match(fr.coverageDocs(1, 1, 't', 'Emmanuel Macron'), /Tout ce qu’Emmanuel Macron a dit/);
  assert.match(fr.coverageDocs(1, 1, 't', 'Gabriel Attal'), /Tout ce que Gabriel Attal a dit/);
  assert.match(fr.coverage(1, 1, 'Emmanuel Macron'), /Les propos d’Emmanuel Macron /);
  assert.match(fr.coverage(1, 1, 'Gabriel Attal'), /Les propos de Gabriel Attal /);
  assert.equal(fr.changedFromTo(fr.v.unverifiable, fr.v.came_true), 'Verdict modifié d’Invérifiable en Réalisée.');
  assert.equal(fr.changedFromTo(fr.v.to_evaluate, fr.v.came_true), 'Verdict modifié d’À évaluer en Réalisée.');
  assert.equal(fr.changedFromTo(fr.v.pending, fr.v.came_true), 'Verdict modifié d’En attente en Réalisée.');
  assert.equal(fr.changedFromTo(fr.v.came_true, fr.v.not_came_true), 'Verdict modifié de Réalisée en Non réalisée.');
  assert.equal(SITE_LABELS.en.by('Promise', 'Emmanuel Macron', 'x'), 'Promise by Emmanuel Macron, x');
});
