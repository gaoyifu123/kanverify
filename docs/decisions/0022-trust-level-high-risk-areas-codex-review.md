# 0022. Starting trust level, high-risk areas, Codex code review

- Date: 2026-12-05
- Decided by: the founder, in chat with the stand-in Claude. He chose the recommended option to each of three
  questions. Record: `docs/log/2026-12-05-standin.md`, D5.
- Principles: 6 (backbone; writing and checking separate), 8 (no single AI vendor), 5 (keep it simple)
- Settles: the three prerequisites that decision 0019 left to the founder (rollout step 7)
- Changes: decision 0018 rule 3 ("everything else gets one Opus code review")

## Decision

1. **Starting trust level: 0, with read-only helpers.**
   - One writing agent at a time.
   - Read-only helpers (a code review, a triage) are allowed when the founder has asked for the work.
   - Strict level 0 was not chosen: it leaves no separate reviewer, against "做事和检查分开" (CLAUDE.md).
2. **High-risk areas** (at most level 1, always merged by hand):
   - `db/schema.sql`, and the ledger and upgrade code in `src/db.js`;
   - `docs/methodology/` and the judge prompt;
   - publication and export: `src/site.js`, and the confirm path in `src/desk.js`;
   - `data/`;
   - `.env`;
   - `src/ai/`: all data sent to AI vendors leaves through it;
   - `scripts/backup.mjs`: since decision 0020 it sends data off the machine;
   - the rule files: `PRINCIPLES.md`, `AGENTS.md`, `CLAUDE.md`, `.claude/`.
3. **Codex reviews Claude's code changes**, replacing the one Opus code review for ordinary changes.
   - It runs on the founder's ChatGPT subscription.
   - It is read-only, with no access to `data/` or `.env`.
   - Fable still reviews changes that can alter the public record (0018 rule 3, otherwise unchanged).

## Why

- A reviewer from another vendor is more independent than Claude reviewing Claude (principles 6 and 8).
- It also saves Claude usage, the project's tightest resource (0018).
- The extra high-risk areas follow the brief's own list: "对外发送数据" (sending data out) and "权限" (permissions).

## Still to do

- Write the level, the thresholds and this list into `docs/ai/rule-map.md` (rollout step 7).
- Amend 0019. Edit 0018 rule 3.
- **How Codex reviews code is not designed yet.** The existing adapter `src/ai/codex-cli.js` is built for judging
  evidence packs. A plan goes to the founder before anything is built (principle 5; architecture frozen until launch).
  Until then, the Opus code review stays in use.

## Objections and risks

- The code under review is sent to OpenAI. The code is not secret, but `data/` and `.env` must never be in Codex's
  reach. That needs a check, not just a rule (0019).
- A Codex review is one more moving part. If wiring it costs more than it saves before launch, keep the Opus review
  until after launch.
