# 0040. The site says nothing about how a verdict was confirmed

- Date: 2026-12-12
- Decided by: the founder, after the Fable review of PR 1 (finding P1-3): "网站上，不论有没有人工确认，都不记录，也不显示。这个对读者不重要"
- Principles: 5 (cut what readers don't need), 6 (the review's objection is answered by removing the claim, not by hiding a difference)
- Changes: decision 0027's reason "the site still says every verdict is confirmed by a person" no longer applies.

## Decision

1. **Removed from the public site:**
   - lines such as "confirmed by a person";
   - the label "published on the AI jury's majority";
   - any distinction between items reviewed one by one, from the unanimous list or by majority batch.
2. **What the site still shows** per verdict: the verdict, the evidence, the jurors' votes, and the date.
3. **Inside, on this machine, nothing changes.** The desk log keeps how each item was confirmed (`majority_batch`,
   `via: review-page`, the export hash) as the audit trail. It is not public and not part of the snapshot.

## Why

The Fable review found that majority-batch items were shown as "confirmed by a person", although the founder read
only the group's samples. The founder judged that how a verdict was confirmed does not matter to readers, so the
site no longer makes that claim for any verdict. This also removes a statement the lawyer would otherwise have to
weigh.

## Objections and risks

- **Readers lose a quality signal.** They can no longer tell a verdict the founder read in full from one published
  by majority after a sample. The founder accepts this.
- **The internal record depends on the desk log.** It is backed up with the rest of `data/desk/` (decision 0020).
