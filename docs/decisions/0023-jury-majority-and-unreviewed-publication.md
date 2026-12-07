# 0023. The jury's majority decides; majority verdicts are published without a person, reviewed ones are marked

- Date: 2026-12-06
- Decided by: the founder, in chat with the stand-in Claude. Records: `docs/log/2026-12-05-standin.md`, D13 (F4)
  and D15.
- Principles: 7 (people do only what machines cannot); 3 and 6 (see objections)
- Changes:
  - CLAUDE.md "不发布未经确认的结论". Only the founder edits CLAUDE.md.
  - The site's footer line "Every verdict is confirmed by a person" (`design/stitch-brief.md`, Part 5).
  - The 2026-11-22 desk rule: nothing pre-selected when the votes split.
- **Status: decided, NOT implemented.** All of it touches high-risk areas (0022):
  - the confirm path in `src/desk.js`;
  - `src/jury.js`;
  - `src/ledger.js`;
  - possibly `db/schema.sql`;
  - `src/site.js`;
  - `docs/methodology/`.

  It needs the methodology note (Fable review, 0018 rule 3) and regression checks before any code.

## Decision

1. **The majority of the jury decides the verdict.**
   - The founder's words: "原则是多数决定".
   - With 3 : 1 the majority vote is selected. A tie (1 : 1, 2 : 2) goes to the founder.
2. **A majority verdict is published without the founder's confirmation.**
   - The founder's words: "多数票自动选中发布，如果人工审核后再加一个小标识". He chose this reading over "pre-select,
     the founder still presses C" (AskUserQuestion, 2026-12-06).
3. **Items a person has reviewed carry a small mark.**

## Open points (Monday, before the methodology note)

- **Unanimity.** Does 2 : 0 count as a majority, and so publish automatically? The stand-in assumes yes, since it is
  the strongest agreement.
- **Checks.** Do the program's publication checks (origin, evidence, bilingual, summary) still block an automatic
  publication? The stand-in assumes yes, as today.
- **The ledger.** What does it record as "who confirmed" for an automatic publication? Possibly a schema change.
- **Correction after review.** When the founder disagrees with a published majority verdict, it becomes a new
  ledger version with the reviewed mark, shown in the item's history and on Corrections.
- **Unreviewed items on the site.** They need a visible label as well, e.g. "Not yet reviewed by a person", not
  only a mark on the reviewed ones (principle 3).

## Objections and risks (principle 6)

- **Legal.** Unreviewed verdicts about real politicians become public while "the lawyer question before promotion"
  is still open on the board.
- **Throughput does not need it.** About 98 phase-1 items take the founder 2–3 hours at the desk
  (`docs/log/2026-12-06-launch-throughput-plan.md`). The same automation could start after launch with no effect
  on the date.
- **Calibration (0003).** The founder's confirmations are how the jury is calibrated. To keep a fair measure,
  reviewed items should include a random sample, not only items he picks.
- **Pre-selection steers judgement.** This was the reason for the 2026-11-22 rule. The designer suggests counting
  reviews of majority verdicts apart from the rest (`design/review-desk-v2.md`, objections).
