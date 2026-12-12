# 0037. A private review page for the phone; split verdicts in batches, published by majority after a sample

- Date: 2026-12-12
- Decided by: the founder, in chat with the coordinator ("好，开始做吧").
- Principles: 7 (people do only what machines cannot), 2 (no unconfirmed conclusion is published),
  5 (reuse the board's way of answering), 8 (database and evidence stay on this machine), 6 (objections below)
- Extends: decision 0027 (unanimous list, one click). Point 2 of 0027 ("splits one by one") is replaced by point 2 here.

## Founder's words

- "我们以后三票一致的情况，由我一键发布。其他的按照分类也批量给我，我审几个之后，如果可以，也是按多数发布。"
- "因为很多时候我不在电脑旁边……有没有一个什么办法，就是不用站在电脑旁边"

## Decision

1. **Unanimous verdicts:** unchanged from 0027, one click. The click can also be made on the review page.
2. **Split verdicts are grouped by pattern:** the majority verdict plus the minority vote. For example, "2 not came true,
   1 to evaluate" is one group. Each group shows samples to review: max(2, ceil(n/10) + 1) of its n members, capped at n, taken from different sources where possible (Fable review P2-2; the same rule for every group).
   - If the founder's choice on every sample item equals the majority, the rest of the group can be published by
     majority in one click. Each item adopts a majority juror's vote and is confirmed through the desk's normal
     adopt and confirm path, with the same checks.
   - If he changes or sends back any sample item, the whole group goes back to one-by-one review.
   - Samples count per batch folder and pattern. Only decisions on items that are members of the group count.
     This lasts for the batch: an item added to the same folder later joins a group that is already ready. It
     still needs his "publish rest" click, with its minority reason shown. Batch folders are one per batch, so
     this rarely happens.
   - A verdict he already adopted or edited at the desk is published as he left it. The batch never replaces it with
     another juror's text.
   - A "publish rest" click applies only to the rest list the page showed. If the group has changed since, the click
     is void and he chooses again.
3. **Never batched; always one by one:**
   - a split where one side says "came true" and the other "did not come true";
   - only two valid votes (for example one juror stepped aside under 0032) and they differ;
   - a majority of "to evaluate";
   - any item that fails a publication check.
4. **Every item in a batch list shows the minority juror's reason**, so a doubtful item can be pulled out for
   one-by-one review.
5. **Review page.** This is a private claude.ai page (owner only), with a fixed address, built the same way as the
   board's "Waiting on you":
   - It holds only what a decision needs: quote, speaker, deadline, the votes and their reasons, and source links.
   - The database, the archived evidence files and the packs stay on this machine.
   - A script generates the page from the desk's own data. No AI writes its content.
6. **Who confirms.** The founder's click on the page is his confirmation. The coordinator applies only items he
   clicked, exactly as clicked, through the desk on this machine.
   - The ledger records the founder as the confirmer.
   - The action log records that the choice came from the review page, with the time of his click.
   - An item he did not click is never touched.
   - If an item changed after the page was generated (new round, edited workspace), his choice is not applied. The
     item comes back on the next page.

## Objections and risks (principle 6)

- **A 2 : 1 split means one model saw a problem.** Two samples show that a group is sound in general, not that every
  item in it is right. Mitigation: points 3 and 4. A wrong item is fixed the existing way: a new ledger version,
  shown on Corrections.
- **The confirming hand moves from the founder to the coordinator.** Until now the founder clicked at the desk
  himself. Mitigation: point 6. Every ledger entry made this way can be matched to one click of his in the log.
- **The phone click is an audit trail, not authentication** (Fable review of PR 1, P1-4). Nothing proves the founder
  made a click: the coordinator applies only the raw export of the page's answers, records its sha256 and each answer's
  time in the log, and the desk lists every entry published from the phone until the founder presses "Seen", so he
  sees each one and can withdraw what he did not click.
- **Unpublished conclusions sit on claude.ai.** They are visible only to the founder, but they are off this machine.
  The record of truth stays local; the page is a copy that is regenerated each time.
