# Launch throughput: getting 98 measurable items to the site by 23 December (2026-12-06)

- **By:** the stand-in coordinator. A plan proposal for the Monday coordinator and the founder; no code.
- **Basis:**
  - D2 (launch around 23 December) and D3 (phase 1 publishes only measurable items);
  - decision 0018 (cost discipline; Sonnet cuts packs);
  - read-only counts from `data/kanverify.db` on 2026-12-06.

## 1. Where things stand

| Step | Done | Left |
| --- | --- | --- |
| Measurable items in the workspace | 98: Macron programme 88 (French), Trump 10 (English) | — |
| Evidence pack cut | 6 (c4, c7, c46, c79, c151, c160) | **92** |
| Jury round closed (2 judges) | 4 (c46, c79, c151, c160) | 94 |
| Excerpt translations | 0: the step does not exist (`2026-12-06-translation-step-proposal.md`) | all |
| Published | 0 | 98 |

**Deadlines:**
- 75 items end on 2027-05-13 (end of Macron's term);
- 10 on 2029-01-20 (end of Trump's term);
- 5 in 2030, 3 at the end of 2027, 2 in 2050;
- **3 have passed** (2 on 2022-12-31, 1 other).

So at launch nearly every verdict is "Pending" or a provisional "Came true" (DL-3, EA-1). The packs must still look
for evidence: EA-1 allows "came true" early, and the trial "Pending" votes cite 1–3 excerpts each.

**Measured pace on 2026-11-24:**
- 4 packs cut between 10:06 and 11:10, about 16 minutes each;
- both judges voted on all 4 by 11:35.

**Known blockers from then:**
- tables in PDFs need page images (poppler is not installed);
- some sources need transcription first.

## 2. Order of work (each step needs the previous one)

1. **Monday, day 1: decisions that gate everything.**
   - The translation step (option A, or another). **Nothing can be published without it.**
   - D15 (majority verdicts published without the founder's C): its decision record, or a deferral.
   - D13 F4 (majority pre-selection): its decision record.
2. **Days 1–3: build.**
   - The translation step, with regression checks first, reviewed and merged by hand.
   - The desk redesign (`design/review-desk-v2.md`, view-only part first).
   - Fix poppler: either install it (needs the founder's yes) or skip the table sources.
3. **Days 2–10: packs in batches by topic**, so that one search for official sources serves several items.

   | Batch | Topics | Items |
   | --- | --- | --- |
   | 1 | education, social | 25 |
   | 2 | security, defence, justice, immigration | 23 |
   | 3 | health, tax, employment, economy | 22 |
   | 4 | institutions, digital, energy, housing, environment, culture, agriculture, transport, other | 28 |

   - About 9 packs a day. Sonnet cuts them (0018 rule 5).
   - Batches run back to back, each followed by a `checkPack` pass.
4. **Each night after a batch: the jury.**
   - `node src/jury.js vote` runs the two subscription judges (Claude CLI, Codex CLI) on the day's packs, then
     `tally`.
   - Then the translation run for the cited excerpts.
5. **Rolling: desk or automatic publication** (D15).
   - If the founder confirms by hand: about 98 items at 1–2 minutes each, **2–3 hours in total**, spread over the
     batches.
6. **About 20–22 December:** site build from the Stitch spec (`design/site-v2.md`), and the founder's deploy
   decision.

## 3. Risks

- **Subscription usage (0018).** 92 packs, 184 votes and a translation run are much more than the trial. Run in
  batches at night, and watch usage after batch 1. If it runs short, cut scope (fewer topics at launch) before
  dropping quality.
- **The founder's desk time is not the bottleneck.** About 2–3 hours for 98 items, so D15's automatic publication
  is not needed for throughput. Its risks (the open lawyer question, principle 3) can wait until after launch at no
  cost to the date. This is the stand-in's view (principle 6); the decision stays the founder's.
- **PDF tables.** Items whose evidence is only in table images need poppler or a manual source swap.
- **The `n&deg;` intake bug** (desk spec B2): fixing it changes archived text, and packs cut before the fix may fail
  the verbatim check. **Fix it before batch 1**, not after.

## 4. Checkpoint

On **15 December** (stand-in suggestion, as in D2), count the published or ready items. If fewer than about 50 are
ready, decide then whether to launch on 23 December with what is ready.
