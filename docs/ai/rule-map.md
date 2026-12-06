# Rule map (decision 0019 rollout)

Status:
- Step 1, the audit: first pass done (2026-12-05). It still needs a row-by-row check against the acceptance list in
  the brief.
- Step 7, the trust level: written below from decision 0022.

## Rules and where they are enforced (step 1)

Layers:
- L1: codebase design, so the wrong thing cannot be written;
- L2: static checks and tests (`npm test`; there is no CI yet);
- L3: verification against the real product;
- L4: text only;
- L5: human review.

Audit by a read-only Sonnet helper, 2026-12-05. The coordinator has not yet checked it row by row (step-1 acceptance
still open).

How it was counted:
- There are 54 commits, none with "fix" in the subject.
- 12 commits are "passed on re-check" or "hardened", each marking a review that sent work back.
- One review finding counts as one violation.

| Rule | Current layer | Enforced by (test / check / none) | Can it move to L1–L3? How? | Violations, last 90 days |
| --- | --- | --- | --- | --- |
| P1 Question as important as conclusion | L1 | schema; `schema.test.js` (to_evaluate must say what is missing) | Already L1 | 0 known |
| P2 No source, no record | L1 | schema `outcome_has_evidence`, `evidence_is_primary`; `confirm()` | Already L1 | 1 (step-back-database-rules) |
| P3 One ruler | L4/L5 | neutrality review prompt; country stats not built | Partly: a per-country verdict-count report (L2/L3); wording stays L5 | unknown |
| P4 Think, then code; circuit breaker | L4 | none | Partly: flag a file changed in 2+ consecutive fix commits | 3 step-backs fired late |
| P5 Keep it simple | L4/L5 | none | Yes for dependencies: a test that `package.json` has no `dependencies` | 0 known |
| P6 Backbone ("Objections and risks") | L4 | none | Partly: check the heading exists in outputs | unknown |
| P7 Automate | L3 | desk records seconds; weekly report not built | Yes: a small report script | unknown |
| P8 Independence | L2 | `ai.test.js:301`, `ai-secrets.test.js`, `backup.test.js:42` | Already L2 (text scan) | 2 (step-back-ai-guard) |
| "Done" needs evidence | L4/L5 | none | Partly: `npm run verify` on the real flow plus an L3 smoke test | unknown |
| Numbers say what limits them | L4 | none | No: judgment | unknown |
| Regression check before a fix | L4 | none | Yes: reject a fix commit that does not touch `test/` | unknown |
| Fix at the shared interface, root cause | L4/L5 | none | No: design judgment | 3 (step-backs) |
| Repeated correction becomes a check | L4 | none | No: process; this file is the register | unknown |
| One change per commit; no skip, only or ignore comments | L4/L5 | none | Yes: scan for `.skip`, `.only`, `eslint-disable`, `@ts-ignore` | unknown |
| Comments explain why only | L4 | none | No: judgment | unknown |
| Trust level gates parallel agents | L4 | none | No: policy | n/a |
| Language (Chinese to founder; English docs, code, commits) | L4 | none | Yes for commit subjects (ASCII/English check) | unknown |
| Coordinator does not design or write complex code | L4/L5 | none | No | unknown |
| Model choice (Opus default, Fable in 4 cases) | L4 | `model:` in `.claude/agents/*.md` | Partly (subagents L1) | unknown |
| Decisions recorded in `docs/decisions/` | L4 | none | Yes: a test that each decision names a principle | unknown |
| Board updated daily, `meta.updated`, daily log | L4 | none | Yes: a script comparing dates with today | unknown |
| Read the founder's board replies first | L4 | none | No | unknown |
| No deploy, pay or publish; data stays local | L4 | `backup.test.js` target refusals | Partly: permission deny rules (L1). Note: 0020 changes "data stays local" | unknown |
| Doer and checker separate | L1 (reviewer) / L5 | `code-reviewer.md` has no Edit or Write | Reviewer already L1 | unknown |
| PRINCIPLES prepended to run-group prompts | L2 | `extract.test.js:166`, `pack.test.js:233` | Already L2 | 0 known |
| Output records role, model, prompt version | L2 | `ask()` requires `prompt_version`; votes record the judge | Already L2 (see Top 10 #10) | 4 |
| Jury of 2+ models, blind; founder confirms | L1/L2 | `jury.test.js`; schema; `confirm()` | Already L1/L2 | 2 (review 9) |
| Design before dev; escalation; file handoff; cost discipline | L4 | none | No: process | unknown |
| All DB access through `openDatabase` | L5 | none (only `src/db.js` uses `new DatabaseSync`) | Yes: an L2 scan test | 0 known |
| A test with every change | L4 | none | Partly: a commit touching `src/` must touch `test/` | unknown |
| Code-reviewer "always send back" list (PRAGMA, REPLACE, `publications`, ids, `today`) | L1/L5 | `upgrade.test.js:296`, triggers, `schema.test.js:70,117` | Yes: a source-scan test | 1 (review 7 #1) |
| Migration rules | L2 | `src/sql-statements.js`, `upgrade.test.js` | Already L2 | 3 (review 11) |
| Designer: verdict with evidence, equal weight, open question shown | L5 | `site.test.js`, `site-views.test.js` (not mapped) | Partly: L2 checks on rendered HTML | unknown |
| Designer: no schema change, approved skills only | L4 | none | No: low risk | unknown |
| Verdict rules (`verdict-standard.md`) | L1/L2 mixed | its "where applied" table | Judge-only rules stay with the judges | see Top 10 #1, #2, #5 |

## Repeated corrections: Top 10 (step 1)

Sources, as decision 0019 says (there are no merged pull requests yet): the code reviews, the Fable reviews, the
step-back notes in `docs/log/`, and the commits.

1. **One rule written in many places, found piece by piece.**
   - The renunciation rule lives in about 9 places. It took 5 rounds: Fable reviews 6, 6-recheck, 7 and 8; the step-back
     note; commits `3e73622` and `c17b7a4`.
   - Check: write the rule once as a truth table, and test every cell through `confirm()`, the vote check and the desk.
2. **Prompt or doc text contradicts the program or is stale.**
   - About 15 findings: Fable review 1, review 6 B1 and B7, review 8 #4; commits `f14c950` and `c17b7a4`.
   - Check: an L2 test that every rule id, section number and field name cited in prompts and docs exists.
3. **A guard written too narrow, bypassed by the next alias.**
   - About 6 rounds: the AI guard, the subject-id aliases, the database rules, review 9 F2a and F2b, review 11.
   - Check: L1 design plus L2 adversarial and fuzz tests over aliases and Unicode.
4. **A rule on the honour system that a program should check.**
   - About 10 findings: review 5, review 6 A4, A6, A8; review 1; commits `68ec4ed` and `7c8739d`.
   - Check: a `checkPack` or vote check, with a test, for each prompt rule.
5. **Date and deadline edge cases.**
   - 7 findings: review 1, review 3, review 7, review 8, review 9.
   - Check: L1, remove `today` from `confirm()`; L2, a table-driven test with an injected clock.
6. **The desk guesses state it cannot know.**
   - 3 build rounds: review 2; step-back-desk-rounds; commit `29675e8`.
   - Check: L3, a scripted desk run with votes arriving mid-run.
7. **Ids, hashes and numbers reused or unstable.**
   - 3 times. Check: a test that undo, delete and re-insert never reuse an id.
8. **Text normalised differently in SQL, JS and the desk.**
   - 5 times. Check: one shared normaliser, plus a fuzz test across SQL, JS and the desk.
9. **Secrets and file safety in fetching and judging.**
   - About 9 findings: review 4, review 9; commits `45c655a` and `3217625`.
   - Check: an environment allowlist, extending `ai-secrets.test.js`, and L3 positive-control runs on the real CLI.
10. **Recorded provenance or success differs from what happened.**
    - 7 findings: review 3 #2, review 9, review 8 #3.
    - Check: L2, assert `changes === 1` after ledger writes; L3, smoke runs comparing recorded fields with a real run.

## Trust level (step 7)

Decided by the founder on 2026-12-05 (decision 0022).

**Current level: 0, with read-only helpers.**
- One writing agent at a time.
- Read-only helpers (a code review, a triage, an audit) are allowed when the founder has asked for the work.
- No more parallel agents and no automatic merging until the next level is reached.

| Level | What is allowed | Threshold to reach it (the founder may change it) |
| --- | --- | --- |
| 0 | One agent, local, a person sees every step (here: plus read-only helpers) | — |
| 1 | 2–3 agents in parallel, locally | Steps 1–5 done; 10 commits in a row with full evidence |
| 2 | Cloud agents, with the same verification tools | One month at level 1, rollback rate within the founder's target |
| 3 | Agents take bug reports themselves: reproduce, then report or fix | Every cloud output reproducible and verified |
| 4 | Automatic merging in low-risk areas | 20 merged changes sampled, all pass; rollback rate stable |

Until there is a pull-request flow, "PR" means one commit on main (decision 0019).

**High-risk areas.** These stay at level 1 at most and are always merged by hand:
- `db/schema.sql`, and the ledger and upgrade code in `src/db.js`;
- `docs/methodology/` and the judge prompt;
- publication and export: `src/site.js`, and the confirm path in `src/desk.js`;
- `data/`;
- `.env`;
- `src/ai/`: all data sent to AI vendors leaves through it;
- `scripts/backup.mjs`: since decision 0020 it sends data off the machine;
- the rule files: `PRINCIPLES.md`, `AGENTS.md`, `CLAUDE.md`, `.claude/`.

**Code review** (decision 0022):
- Codex reviews Claude's code changes. It is read-only, with no access to `data/` or `.env`.
- Fable reviews changes that can alter the public record.
- Until Codex code review is wired up and approved by the founder, the Opus code-reviewer agent stands in.
