# 0027. Unanimous jury verdicts are confirmed in one click; splits are reviewed one by one; no undo countdown

- Date: 2026-12-08
- Decided by: the founder, in chat with the coordinator.
- Principles: 7 (people do only what machines cannot), 2 (no unconfirmed conclusion is published), 5 (smallest change)
- Revises: decision 0023 (majority verdicts published without a person). 0023 stays recorded but is **not built**;
  this decision replaces its points 1 and 2 for now.
- Changes: `design/review-desk-v2.md` §2.7 (undo countdown) and every "Z undoes within 5 s" line.

## Decision

1. **Unanimous verdicts: one click.** When all three jurors (Codex, Claude, Mistral) have voted and give the same
   verdict, and the item passes every publication check, the desk lists it in one "Unanimous" list: one line per
   item (who, what was said, the verdict). The founder can untick any line, then confirms the whole list with one
   click. Each item is still written to the ledger as confirmed by a person.
   - Founder's words: "如果三个都是一致的……把它们合在一起，让我一次性就是点选择发布。他们三个不一致的，再让我来看。"
   - He chose this ("A，一键确认") over publishing unanimous items with no person (option B).
2. **Everything else is reviewed one by one, as today:** splits (2 : 1), items with a missing vote, items that fail a
   check.
3. **No undo countdown.** Confirming writes at once; the next item follows. Founder's words: "取消那个……倒数的那个".
   A mistaken confirmation is fixed the existing way: a new ledger version, shown in the item's history and on
   Corrections.
4. **The desk shows one batch at a time** (pack folder), so the founder sees only the batch being prepared.

## Why not 0023 as decided

The site still says every verdict is confirmed by a person, and the lawyer question is open. One click costs the
founder minutes, not hours, so automatic publication saves almost nothing yet. It can be revisited after launch.

## Objections and risks (principle 6)

- **Calibration (0003).** Unanimous items confirmed in bulk are a weaker check on the jury than one-by-one review.
  Suggestion, not built: a small random sample of unanimous items stays in the one-by-one queue.
- **No undo.** A slip of the hand publishes (locally) at once; the fix is a visible correction. Accepted by the founder.
- **High-risk code (0022).** The confirm path in `src/desk.js` changes: one independent review, founder merges.

## Addendum, 2026-12-08: unanimous items skip the PDF-open and publisher-tick acts

The first run on real data listed only 4 of 41 unanimous items: the rest were stopped by three checks. The
founder decided:

- **Missing French or English translation:** still blocks. The coordinator supplies the translations.
- **"Open the original PDF" (decision 0012 A3) and "first use of an official publisher: tick it":** do **not**
  apply to an item whose three jurors agree. Such an item goes into the one-click list without them. Founder's
  words: "B：三家一致就免掉这两步" (after first answering "C, keep as is", then changing his answer).
- Every other check of the confirm path still applies. Split items keep both acts, unchanged.

**Coordinator's dissent (principle 6), recorded before the founder chose:** the PDF-open act exists because
`pdftotext` can garble figures. All three jurors read the same transcription, so a garbled figure would be
garbled for all of them and their agreement does not catch it. A wrong figure could then be published under a
real politician's name with "confirmed by a person". Mitigation, not built: keep a random sample of these items
in the one-by-one queue, or show the PDF figures next to the transcription in the list.

## Addendum 2, 2026-12-08: the "open the original PDF" act is dropped for every item

The founder found the act not worth its time on split items too: "这个打开原文必须要做的事情，我觉得没有太大必要"
and chose "A，直接取消" over replacing it with an automatic second transcription check (option B, recommended by
the coordinator). This changes decision 0012 A3.

- No item is stopped any more because a cited PDF was not opened. O still opens the original for anyone who wants it.
- Every confirmation whose evidence cites figures from a PDF nobody opened records it in the log line
  (`waived.pdfs`), so such verdicts can be found later.
- The first-use official-publisher tick stays for split items (addendum 1 unchanged).

**Coordinator's dissent:** the PDF-open act was the only check against a garbled figure in a transcription; it is now
gone for every item. Option B (a second, independent transcription of the cited passages, compared figure by
figure) would restore that check with no work for the founder. Recorded; built as decided.
