# 0039. Principle 8: what may leave this machine

- Date: 2026-12-12
- Decided by: the founder ("修改原则", then "同意，不用加密"), after Codex's review of PR 1.
- Principles: 8 (the principle being made precise), 6 (Codex raised the conflict and it is answered, not hidden)
- Resolves: the conflict Codex found between principle 8 ("data stays local") and decisions 0020 (Drive backup) and
  0037 (claude.ai review page).

## Decision

1. **Principle 8's one-line text stays word for word.** A new section of `PRINCIPLES.md`, "What may leave this
   machine", says what "data stays local" means.
   - The database and the evidence live on the founder's machine.
   - Copies leave it only as listed in the table: Drive backup, review page, board, jury packs, public code, and
     confirmed verdicts on the site.
   - A new row needs a decision record first, and the founder's agreement.
2. **The Drive backup stays unencrypted.** Founder: "不用加密".
3. **`CLAUDE.md` is aligned:** "不把数据库或存证放到本机以外的地方" now names the table as the only exception.

## Why the one-line text is not reworded

The jury and the extractor get `PRINCIPLES.md` up to its first second-level heading as part of their system text,
and every vote is tied to that text's hash. Rewording line 8 would void every jury round not yet confirmed: the
batch P1 splits, batch P2 and the others waiting at the desk. All of them would then need re-voting, at real cost.
The meaning is now defined below the heading, which the jury does not receive. The coordinator checked that the
jury text is unchanged once line endings are ignored.

## Objections and risks

- **Google can read the backups.** The Drive backup holds the database and the original evidence. The founder
  accepts this. It can be revisited before launch.
- **The jury does not see the clarification.** The jury never handles storage, so this does not affect any verdict.
