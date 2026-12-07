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

### Later, 5–6 December (weekend plan D6: "everything, in order")

6. **B: criteria draft** for #45, #174 and #176, in `data/candidates/criteria-draft-d4-20261205.md` (local, ignored
   by git).
   - It holds FR and EN criteria, open questions, and risks R1–R3.
   - The workspace is untouched: all three are still `vague` with no criteria.
   - R1: all three are "leviers à construire ensemble". Precedent (#20, #41 measurable) supports D4, but there is no
     written rule.
7. **E: decision records** 0020 (backup to Google Drive), 0021 (phase 1 checkable only) and 0022 (trust level,
   high-risk areas, Codex review). Not committed.
8. **C: backup script fix**, high-risk under 0022. **Not committed: the founder merges it by hand.**
   - The fix:
     - renamed evidence `<sha256>.<ext>` with matching content counts as present;
     - every file in `data/desk/` is backed up.
   - Regression checks: 3 failed before the fix and passed after. `npm test`: 454/454.
   - Opus code review (standing in for Codex): "accept with nits"; the nits are applied.
   - Real run on Drive: 0 copied, 38 already there, 112 other files. No duplicates.
9. **D: 0019 rollout.** `docs/ai/rule-map.md` was created. It holds:
   - the step-7 section (from 0022);
   - the step-1 audit by a read-only Sonnet helper: rules table and Top 10, first pass, not yet checked row by row.

   Not committed.

## What I did not do

- **No change** to `data/kanverify.db`, `db/schema.sql`, `docs/methodology/`, the judge prompt or the ledger.
  - The only code change is the backup fix (item 8), uncommitted.
  - The only new file in `data/` is the criteria draft (item 6).
- **Nothing applied in the workspace or at the desk.** The vague-item decisions (D3, D4) are not applied: those items
  are still as they were.
- **Nothing published, deployed or pushed.** `board/board.html` is unchanged: this account cannot reach the board or
  its answers.
- **Agents:** two read-only helpers, one at a time: an Opus code review of item 8 and a Sonnet audit for item 9.

## Founder decisions in chat (put these on the board)

| Id | Decision | Board / repo follow-up |
| --- | --- | --- |
| D1 | Backups go to Google Drive (G:), not the USB drive | Decision record or amendment to 0005's backup addendum; align the CLAUDE.md "不把数据库或存证放到本机以外" line and the principle-8 row of PRINCIPLES.md (founder only); mark "backup" done on the board |
| D2 | Launch around 23 December, both countries (option B) | `meta.launch`; re-date the two-week plan; confirm the exact day; stand-in suggests a checkpoint around 15 Dec |
| D3 | Phase 1 publishes only items that meet the standard; vague promises and predictions move to phase 2; source texts kept for checking and a later per-speech "checkable vs empty" count | Decision record, which reverses "launch publishes … all unverifiable"; a methodology note on publication scope (Fable review). The four vg-* cards close as "deferred to phase 2", except D4. The 91 vague items stay as recorded: neither published nor rejected |
| D4 | #45, #174, #176 reclassified as measurable, into phase 1; the other 6 of vg-concrete stay vague (phase 2) | Change verifiability; write criteria (draft in `data/candidates/criteria-draft-d4-20261205.md`; the founder's answers to its open questions are D7, if given); cut three packs (Sonnet); run the two judges; founder confirms at the desk |
| D7 | Items listed as "des leviers à construire ensemble" are `hedged` (phase 2). **D4 is void.** Answers to the criteria draft's questions kept on file only | A methodology rule (Fable review). Apply it to every such item at once, including #41 (now measurable), and leave #20 alone (it is not a lever); vg-concrete closes as "phase 2" |
| D6 | Weekend plan: everything in order (A, B, E, C, D); the Monday rule for the public record kept | See items 6–9 above |
| D5 | 0019 prerequisites: trust level 0 with read-only helpers; 8 high-risk areas (the 5 in 0019, plus `src/ai/`, `scripts/backup.mjs` and the rule files); Codex replaces the Opus code review for ordinary changes | Write into `docs/ai/rule-map.md` (rollout step 7); amend 0019 and 0018 rule 3; propose how Codex reviews code before building anything |

## Open items and risks for Monday

1. **Backup script: fixed but not merged** (item 8).
   - Waiting for the founder's hand merge of `scripts/backup.mjs` and `test/backup.test.js`.
   - Restore rule (decision 0020): look for `<sha256>` or `<sha256>.<ext>` and check the sha256. By the second run
     Drive had renamed 17 of the 38.
   - Also uncommitted: the stand-in log changes, 0020–0022, and `docs/ai/rule-map.md`. These are rule or decision
     files; the founder decides how they are committed.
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
5a. **Done on 7 December (D17, the Monday rule lifted).** All uncommitted; details in the stand-in log.
   - Translation step D16: built, reviewed (REJECT, fixed, then accept with nits), and run on the 4 trial packs:
     12 excerpts checked in.
   - Entity intake fix B2.
   - Desk v2, view-only part (A1–A10), with the review nits fixed.
   - `npm test`: 480/480.
   - Founder to merge by hand: `src/desk.js` and `scripts/backup.mjs`.
   - c46 is blocked until it is re-cut; c79, c151 and c160 can be tried at the desk.
6. **Launch blocker (now built, see 5a): no verdict could be published.** The translation step for evidence excerpts was never built.
   - Background: decision 3, "jury → translation → desk", and the open item in `docs/log/2026-11-22-desk-output.md`,
     item 7.
   - The ledger's bilingual rule therefore stops C on every outcome verdict. The founder hit it on c46 on
     2026-12-06.
   - Must be built before 23 December. It is high-risk: it touches the packs and the confirm path.
   - **Option A approved (D16).** Spec: `docs/log/2026-12-06-translation-step-proposal.md`. Build it first on
     Monday.
   - **The bigger risk, found while writing the proposal:** 92 of the 98 measurable items have no evidence pack.
     Without one they cannot reach the desk, not even as "Pending". Plan this throughput first.
7. **Desk redesign (D8, D9).**
   - Stitch screens D1–D6 are in `stitch_kanverify_review_desk/` (project root, untracked), from Stitch project
     15253383108386063646.
   - Brief: `design/stitch-brief-desk.md`.
   - Still to do:
     - review the screens against the brief's 15 problems;
     - write the developer spec (plain CSS, system fonts: the export loads Tailwind and Google Fonts);
     - implement it in `src/desk-view.js` and `desk.css`.
   - The stopped designer agent's `design/mockups/desk-verdict-v2.html` and `design/review-desk-v2.md` are unreviewed;
     keep them as reference or delete them.
   - Rendering bug seen at the desk: an excerpt shows `n&deg;` (an entity escaped twice).
7b. **Two developer specs are ready, uncommitted and not reviewed:** `design/review-desk-v2.md` (desk) and
   `design/site-v2.md` (site).
   - Each splits layout-only work from the high-risk parts.
   - The site's B1 (review state per ledger entry) is a release gate for 0023.
   - The method page text must be fixed before 0023 ships (site spec, B3).
7a. **Start Monday from the throughput plan:** `docs/log/2026-12-06-launch-throughput-plan.md`.
   - Order: decisions first (translation step, 0023), then build, then 4 pack batches, with the jury at night.
   - Checkpoint 15 December.
8a. **Majority verdicts are published without the founder's C (D15).** Recorded as decision 0023: decided, not
   implemented. Items he has reviewed get a mark.
   - This reverses "不发布未经确认的结论" (CLAUDE.md) and the site's "Every verdict is confirmed by a person".
   - Needed first, all high-risk: a decision record; then the methodology, the confirm path, the ledger, possibly the
     schema, and the site.
   - Open: does 2 : 0 count as a majority? Do the automatic checks still block?
   - Objections are recorded in the stand-in log under D15: the lawyer question, a visible mark, and random sampling
     for calibration.
8. **Majority rule decided (D13, F4).** "原则是多数决定": the majority of the jury decides, and a tie goes to the
   founder.
   - Needs a decision record and a methodology note (Fable review) before `src/jury.js` and the desk change.
   - The design decisions for both Stitch designs (F1–F5, S1–S6, R1–R4) are in
     `design/stitch-critique-2026-12-06.md`; write the developer specs from it.
9. **Jury of 4 models? (D11).** The founder had Stitch draw Claude, GPT, Gemini and Mistral. He decides on Monday
   whether the real jury changes. Costs: twice the calls, and two more keys.
10. **Public-site redesign in Stitch (D10): received; build to Stitch's layout (D13).** 48 screens are in
   `stitch_kanverify_public_verification_portal/`, from Stitch project 17827333747832112356.
   - Rule check: in the stand-in log under D10.
   - **Do not copy the method page's "90%+ = came true" thresholds**: Stitch made them up, and they contradict OC-2.
   - Still to do:
     - the founder's visual verdict;
     - a developer spec for `src/site.js`;
     - the French text for the pages that lack it.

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
