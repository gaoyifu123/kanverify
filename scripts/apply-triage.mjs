// Applies a queue A triage that the founder approved as a whole (principle 7: the founder rules on the
// uncertain cases and approves the batch; he does not click 150 items). Each decision goes through the
// desk's own candidateAction, so every check of a click at the desk applies; the log names
// by: 'coordinator' and carries the approval in the note.
//
// Usage: node scripts/apply-triage.mjs <triage.json> --approval "<where and when the founder approved>"
//          [--db <database>] [--log <actions.jsonl>] [--review <review file>] [--dry-run]
// Stop the desk first (Ctrl+C in its terminal); start it again afterwards.
//
// triage.json: [{ id: "s1-4", decision: "reject"|"accept"|"accept_with_fixes", reason_code, why,
//                 deadline_fix?: "YYYY-MM-DD" }]. Any other decision stops the run before anything is written.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { openDatabase } from '../src/db.js';
import { createDesk } from '../src/desk.js';

const REASON = { duplicate: 1, not_a_promise: 2, fragment: 3, past_fact: 4, other: 4 };

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { approval: { type: 'string' }, db: { type: 'string' }, log: { type: 'string' }, review: { type: 'string' }, 'dry-run': { type: 'boolean' } },
});
const file = positionals[0];
if (!file || !existsSync(file) || !values.approval?.trim()) {
  console.error('Usage: node scripts/apply-triage.mjs <triage.json> --approval "<founder approval>" [--db ..] [--log ..] [--review ..] [--dry-run]');
  process.exit(2);
}

const triage = JSON.parse(readFileSync(file, 'utf8'));
const bad = triage.filter((t) => !['reject', 'accept', 'accept_with_fixes'].includes(t.decision)
  || (t.decision === 'reject' && !REASON[t.reason_code])
  || !t.why?.trim()
  || (t.deadline_fix && t.decision !== 'accept'));
if (bad.length) {
  console.error(`Nothing written: ${bad.length} entries are not decided (${bad.map((t) => t.id).join(', ')}).`);
  process.exit(1);
}

const cands = 'data/candidates';
const reviewPath = resolve(values.review ?? join(cands, readdirSync(cands).filter((f) => /^review-.*\.json$/.test(f)).sort().at(-1)));
const db = values.db ? openDatabase(resolve(values.db)) : openDatabase();
const desk = createDesk({ db, reviewPath, actor: 'coordinator', ...(values.log ? { logPath: resolve(values.log) } : {}) });

// Every id must be in the queue exactly once before anything is written.
const queue = desk.candidateQueue().items;
const byLabel = new Map();
for (const it of queue) byLabel.set(it.label, [...(byLabel.get(it.label) ?? []), it]);
// The label is only shown at the desk, never a key: it must still name the quote the review (and so the
// founder) saw, or the file was regenerated since and nothing is written.
const missing = triage.filter((t) => (byLabel.get(t.id) ?? []).length !== 1 || byLabel.get(t.id)[0].entry?.id !== t.id);
if (missing.length) {
  console.error(`Nothing written: not in queue A exactly once: ${missing.map((t) => t.id).join(', ')}.`);
  process.exit(1);
}

const approval = values.approval.trim();
const done = { reject: 0, accept: 0, failed: [] };
for (const t of triage) {
  const item = byLabel.get(t.id)[0].id;
  const note = `Coordinator triage, ${approval}: ${t.why}`.slice(0, 600);
  try {
    if (values['dry-run']) { done[t.decision === 'reject' ? 'reject' : 'accept'] += 1; continue; }
    if (t.decision === 'reject') {
      desk.candidateAction({ item, action: 'reject', reason: REASON[t.reason_code], note });
      done.reject += 1;
    } else if (t.deadline_fix) {
      if (t.decision !== 'accept') throw new Error('deadline_fix only with a plain accept');
      desk.candidateAction({ item, action: 'accept_edited', fields: { deadline: t.deadline_fix }, note });
      done.accept += 1;
    } else {
      desk.candidateAction({ item, action: t.decision, note });
      done.accept += 1;
    }
  } catch (error) {
    done.failed.push(`${t.id}: ${error.message}`);
  }
}
db.close();
console.log(`${values['dry-run'] ? '[dry run] ' : ''}Rejected ${done.reject}, accepted ${done.accept}, failed ${done.failed.length}.`);
for (const f of done.failed) console.log(`  ${f}`);
if (done.failed.length) process.exitCode = 1;
