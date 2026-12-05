# Stand-in handback (2026-12-05)

From the stand-in Claude (another account, Opus 5.5) back to the Monday coordinator, KV-main-2 or KV-main-3.

**Read this, then `docs/log/2026-12-05-standin.md`.** That file holds the full text of each decision: the context,
the options given, the founder's words, objections, and evidence.

## What I did

1. **Read in** the files `docs/log/2026-12-05-handoff.md` lists, in its order, and checked the local state against
   it. `git status` was clean; 7 commits were unpushed; `docs/ai/rule-map.md` was absent, so trust level 0 applied.
2. **Backup to Google Drive (D1).**
   - Ran `node scripts/backup.mjs 'G:\我的云端硬盘'`; exit code 0. The backup is in
     `G:\我的云端硬盘\kanverify-backups\2026-12-05T20-17-55`.
   - Checked it independently with `Get-FileHash` against `data/`:
     - the database matches its manifest;
     - 108 candidates and `desk/actions.jsonl` match;
     - 38 of 38 evidence files match by content, but Drive renamed 6 of them with a `.pdf` suffix.
3. **Researched how professional promise trackers sort pledges** (the founder asked about SMART). The finding behind
   D3 is in the stand-in log.
4. **Recorded five founder decisions** (D1–D5) in `docs/log/2026-12-05-standin.md`. Committed as `d39581a`.
5. **Wrote this handback.**

## What I did not do

- **No change** to `data/`, `db/schema.sql`, `docs/methodology/`, the judge prompt, the ledger or any code.
- **Nothing applied in the workspace or at the desk.** This covers the vague-item decisions (D3, D4), whose items are
  still as they were.
- **Nothing published, deployed or pushed.** `board/board.html` is unchanged: this account cannot reach the board or
  its answers.
- **No agents started.**

## Founder decisions in chat (put these on the board)

| Id | Decision | Board / repo follow-up |
| --- | --- | --- |
| D1 | Backups go to Google Drive (G:), not the USB drive | Decision record or amendment to 0005's backup addendum; align the CLAUDE.md "不把数据库或存证放到本机以外" line and the principle-8 row of PRINCIPLES.md (founder only); mark "backup" done on the board |
| D2 | Launch around 23 December, both countries (option B) | `meta.launch`; re-date the two-week plan; confirm the exact day; stand-in suggests a checkpoint around 15 Dec |
| D3 | Phase 1 publishes only items that meet the standard; vague promises and predictions move to phase 2; source texts kept for checking and a later per-speech "checkable vs empty" count | Decision record, which reverses "launch publishes … all unverifiable"; a methodology note on publication scope (Fable review). The four vg-* cards close as "deferred to phase 2", except D4. The 91 vague items stay as recorded: neither published nor rejected |
| D4 | #45, #174, #176 reclassified as measurable, into phase 1; the other 6 of vg-concrete stay vague (phase 2) | Change verifiability; write criteria; cut three packs (Sonnet); run the two judges; founder confirms at the desk |
| D5 | 0019 prerequisites: trust level 0 with read-only helpers; 8 high-risk areas (the 5 in 0019, plus `src/ai/`, `scripts/backup.mjs` and the rule files); Codex replaces the Opus code review for ordinary changes | Write into `docs/ai/rule-map.md` (rollout step 7); amend 0019 and 0018 rule 3; propose how Codex reviews code before building anything |

## Open items and risks for Monday

1. **Backup script on Google Drive.**
   - On the next run, `backup.mjs` will copy the 6 renamed evidence files again, because it looks for the bare
     sha256 name. A restore must strip the `.pdf` suffix.
   - Two desk files are never backed up: `actions-before-triage-20261124.jsonl` and
     `actions-before-triage2-20261125.jsonl`.
   - The script is now high-risk (D5). Any fix needs a regression check (AGENTS.md) and a hand merge.
2. **Upload not confirmed.** Whether Drive finished uploading was not checked. The cloud copy exists only once it has.
3. **The ledger is empty** (`0 publications`). With D2's date, the founder's desk time is the bottleneck:
   - s3-28 (queue A);
   - the 4 trial verdicts (c46, c79, c151, c160);
   - then every phase-1 verdict.
4. **Still undecided from the board:**
   - where to host the static site;
   - the Gemini API key;
   - the lawyer question before promotion.
5. **The 0019 rollout** must fit around launch work without pushing it back (0019).

## Principle check

- **1 (a good question):** D3 weakens principle 1 for launch, because no "unverifiable" items are published. Flagged
  in D3 with a suggested line for the site.
- **2 (no source, no record):** sources of deferred items are kept (D3).
- **3 (one ruler):** D3's effect on speakers with mostly vague words is flagged. SMART's A and R were rejected because
  they would mean judging the politician.
- **4 (think, then code):** no code written.
- **5 (keep it simple):** nothing added. The Codex code review must be planned before anything is built.
- **6 (backbone):**
  - the Google Drive objection was raised before acting, then the founder's decision was carried out;
  - option A was recommended over B, and the risks of B were recorded.
- **7 (automate):** templated summaries and batch confirmation were proposed for phase 2.
- **8 (independence):** D1 moves data copies onto Google's cloud; recorded as a conflict with this principle's
  implementation row.

## Evidence

```
> node scripts/backup.mjs 'G:\我的云端硬盘'
Backup written: G:\我的云端硬盘\kanverify-backups\2026-12-05T20-17-55
  database: record format 13, integrity ok, 0 publications, 270 rows in 9 tables
  evidence: 38 files (38 copied, 0 already on the drive), every sha256 checked
  other files: 109 (desk log, candidates), every sha256 checked
exit code: 0

> (Get-FileHash comparison against data/)
evidence content: 38 match, 0 differ (6 of them under a .pdf name)
kanverify-backups on G: 149 files, 50.1 MB

> git log --oneline -1
d39581a Stand-in log 2026-12-05: backup to Google Drive and five founder decisions
```
