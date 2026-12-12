# 0042. Codex's design review taken in full; no lawyer in the plan

- Date: 2026-12-12
- Decided by: the founder ("都改。并且去掉所有关于'律师'的item，我们没有律师"), on
  `docs/strategy/codex-design-review-2026-12-12.md` (PR 3).
- Principles: 1 and 3 (a count must not read as "true"), 5 (cut what does not exist), 6 (risk below)
- Changes:
  - The rule "the site follows Stitch exactly" (2026-12-08) is relaxed where this review departs from it.
  - Decision 0041's note on lawyer conditions.
  - Every plan item that waits for a lawyer.

## Decision

1. **The whole design review is taken**, both the changes within Stitch and those that depart from it:
   - **Counts.** "Verified / Vérifiées" becomes "Reviewed / Examinées", and "To be verified" becomes
     "Awaiting review / À examiner". The caption says that reviewed items include the unverifiable ones.
   - **Dates.**
     - A card's date is labelled "Said / Déclaré le".
     - A settled item opens with "Due … · result".
     - "Due / Échéance" is used only for a real deadline. An inferred deadline says so, and a claim with no
       deadline says that too.
   - **Item page.** The vote block is titled "Model opinions / Avis des modèles". The summary opens with the
     original file name, page and figure, and evidence files have short, recognisable names.
   - **Home page: records first** (departs from Stitch).
     - The latest records come right after the header, in publication order, all cards the same size.
     - Search, the three counts and the status chart go to the side on desktop, and into a collapsible block after
       the first record on phones.
   - **Controls** (departs from Stitch).
     - The light-mode control border goes back to #85827A, so it reaches 3:1.
     - Language, theme and back controls get a 44 px target.
     - Labels that overflow are shortened.
   - **Smaller text changes.**
     - On the person page, the scope line ("covers only these files") sits beside the name.
     - The topic page says "bar length = number of records".
     - Method page contents become reader questions.
     - "Journal" and "Corrections" get one name.
2. **Reader test as acceptance.** French and English readers look at the home page and an item page for five
   seconds, then answer: who, what was said, when it was due, what happened, and whether "5 reviewed" means "5 came
   true". This replaces pixel matching as the acceptance test for these changes.
3. **No lawyer.** The project has no lawyer, so every roadmap and board item that waits for a lawyer's answer is
   removed. No launch, feed or outreach step depends on one. Going public still needs the founder's explicit word
   (CLAUDE.md).
   - Older decisions and logs that mention a lawyer stay as historical records.

## Objections and risks (principle 6)

- **Defamation and legal risk do not go away with the lawyer items.** The roadmap keeps the risk without a lawyer
  step. The mitigations are:
  - outcomes only, never motives (principle 3);
  - every claim tied to its original source (principle 2);
  - a visible corrections process;
  - no verdict published without the founder's confirmation.
- **Departing from Stitch.** On 8 December the founder was unhappy when the site drifted from Stitch. This time the
  departure is his explicit choice and is limited to the points above. Everything else stays as in Stitch.
