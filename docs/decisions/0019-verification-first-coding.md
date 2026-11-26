# 0019. Verification-first AI coding rules

- Date: 2026-11-26
- Decided by: the founder ("put it into the highest executable rules; start next week when usage is back; make sure
  these are strictly followed")
- Principles: 4 (think, then code), 6 (backbone), 7 (automate), 5 (keep it simple)

## Decision

The rules in `docs/ai/rollout-brief.md` are adopted.

- The rule block from step 2 is in `AGENTS.md`, word for word, with a short note on how it applies here.
- `CLAUDE.md` points to it as binding, second only to `PRINCIPLES.md`.
- Every agent follows the block from today:
  - a claim of "done" comes with evidence;
  - a fix comes with a regression check that fails before it and passes after;
  - the same mistake pointed out a second time becomes a check, not another line of text.
- The rollout (steps 1, 3, 4, 5, 6 and 7) starts in the week of 2026-11-30, when usage is back. Decision 0018 still
  holds for how it is run: Sonnet for batch work, one Opus review, and Fable only where the public record is touched.

## How it maps onto this project

- **No pull requests or CI yet.** Until there is a pull-request flow, "PR" means one commit on main and "CI" means
  `npm test`. Step 5 (the PR template) waits for a pull-request flow, or becomes a commit-message template.
- **History is short:** 5 days and 48 commits, with no merged pull requests. So step 1 (the audit) takes its
  "repeated corrections" from the code reviews, the Fable reviews and the step-back notes in docs/log/, not from GitHub.
- **Already at L1 or L2:**
  - the database constraints enforce principles 1 and 2;
  - there are 450 tests;
  - the circuit-breaker rule is the same idea as "the same mistake is not corrected twice".
- **High-risk areas for step 7** (proposed, the founder confirms next week; at most level 1, merged by hand):
  - db/schema.sql and the ledger and upgrade code in src/db.js;
  - docs/methodology/ and the judge prompt;
  - publication and export (src/site.js and the confirm path in src/desk.js);
  - data/;
  - .env.

## Objections and risks

- **Trust level 0 conflicts with how this project has worked.** Level 0 means "one agent, local, a person sees every
  step". This project has used parallel subagents: a Sonnet triage, an Opus code review and Fable reviews. Strictly
  read, level 0 forbids that. The founder sets the starting level next week.
  - Until then, the coordinator runs one writing agent at a time.
  - Read-only helpers (triage, review) are used only when the founder asked for the work.
- **The full rollout costs more than the two cheap steps (2 and 7).** It is scheduled after the pause and must not
  push back the launch work. Whether launch stays on 5 December is the founder's decision next week.
