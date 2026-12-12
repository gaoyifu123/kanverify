// The test command runs the same way on Windows and Linux (Codex review of PR 1, verification).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('npm test hands Node one quoted glob of the test files, never a bare folder (Node on Linux cannot resolve "test/")', () => {
  const script = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts.test;
  const m = /^node --test "([^"]+)"$/.exec(script);
  assert.ok(m, `the test script is ${JSON.stringify(script)}`);
  // Node expands the quoted pattern itself, so no shell's globbing is needed; it matches every test file and nothing else.
  const matched = globSync(m[1], { cwd: root }).map((p) => p.replaceAll('\\', '/')).sort();
  const files = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.test.js')).map((f) => `test/${f}`).sort();
  assert.deepEqual(matched, files);
});
