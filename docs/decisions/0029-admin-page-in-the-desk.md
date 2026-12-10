# 0029. An Admin page in the local desk: correct, withdraw an item, withdraw a person

- Date: 2026-12-10
- Decided by: the founder, in chat with the coordinator ("需要一个后台管理员编辑机制。可以修改一些check的结果，撤下他，撤下一些人等等";
  "Yes, in the desk"; person page "B, page disappears").
- Principles: 3 (one ruler: every withdrawal is public, with its reason; nothing is hidden silently), 2 (the ledger
  stays append-only; a correction is a new version), 5 (reuse `confirm()` and `withdraw()`, no new table), 8 (local
  only: no admin surface on the public site).
- Spec: `design/desk-admin.md`.

## Decision

1. A third desk tab, "Admin", local only. It writes only through `src/ledger.js` (`confirm`, `withdraw`).
2. **Correct a published item:** found by number, person or quote words, sent back to the Verdicts queue, confirmed
   one by one as a new ledger version (0027 review point 2).
3. **Withdraw an item:** French and English public reasons required, preview first. It can be published again later;
   the withdrawal stays in the public history.
4. **Withdraw a person:** a dry-run list first, then one ledger entry per published item with one shared reason.
   **Option B:** the person's page disappears from the site; each item page (withdrawn notice and reason) and each
   Corrections line stay.
5. Defaults taken from the spec, founder did not object (can be changed at review): the three preset reasons in the
   spec; withdrawing a person also holds their unpublished items so the desk cannot bring the person back quietly.
6. Before anything else: a regression check and fix for the latent bug the designer found (a withdrawn item returns to
   the Verdicts queue with C enabled, `viewCore` in `src/desk.js`).
7. Review: this decides what is public, so one Fable 5.2 review, narrow to this change (team/README.md, case 1);
   the founder merges.

## Objections and risks

- The hold works only inside the desk; a script calling `confirm()` directly ignores it.
- Option B: old links to the person page return 404.
- A person withdrawal adds as many identical lines to Corrections as items withdrawn.
- Changes reach the public only at the next site build.
