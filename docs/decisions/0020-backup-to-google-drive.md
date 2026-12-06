# 0020. Backups go to Google Drive

- Date: 2026-12-05
- Decided by: the founder, in chat with the stand-in Claude ("备份在G盘把", then, after the objection below, "就用
  Google Drive"). Record: `docs/log/2026-12-05-standin.md`, D1.
- Principles: 8 (independence, data stays local), 5 (keep it simple), 6 (the objection was raised before acting)
- Changes: the backup addendum of decision 0005 ("no network, no cloud; onto the founder's own drive")

## Decision

- `node scripts/backup.mjs` targets the founder's Google Drive for desktop folder (`G:\我的云端硬盘`), not a USB
  drive.
- Google Drive syncs the folder to Google's cloud. The script itself is unchanged. It still reads and writes only
  local paths, and its manifest and sha256 checks still apply.
- What goes up:
  - the database, by SQLite's online backup;
  - `data/evidence/`;
  - every file in `data/desk/`: the action log and its dated snapshots, and anything a future tool drops there;
  - `data/candidates/`, including drafts kept there, such as the D4 criteria draft.
- `data/wmy/` (the offline analysis) is not in the backup set and does not go up.
- **Restore rule:** an evidence file on the drive may be named `<sha256>` or `<sha256>.<ext>`. The sync client
  renames files after they are written, so a restore looks for both and checks the sha256. The manifest does not
  record stored names.

## Why

The founder chose it. The USB backup had been deferred since 24 November, so until 5 December no copy of the data
existed off this machine. One command into a synced folder gets a real off-site copy with no new part (principle 5).

## Objections and risks

- **Principle 8 and CLAUDE.md.**
  - Principle 8's implementation row says "数据库只在本机" (the database only on this machine), and CLAUDE.md says
    "不把数据库或存证放到本机以外的地方". This decision puts copies on Google's servers.
  - CLAUDE.md is a rule file: it changes by a hand-merged edit (decision 0022). PRINCIPLES.md changes only by the
    founder.
  - Until both are edited, this record is the exception they refer to.
- **Drive renames files.**
  - On the first run (2026-12-05), Drive added `.pdf` to 6 of the 38 sha256-named evidence files. Their content was
    checked and is identical.
  - Fixed in `scripts/backup.mjs`, the same day:
    - a regular file `<sha256>.<extension of 1–5 letters or digits>` with matching content counts as present and is
      not copied again;
    - one with other content stops the run and is left alone;
    - every file in `data/desk/` is now backed up; before, the two dated desk snapshots never were.
  - Regression checks are in `test/backup.test.js`. Opus code review: "accept with nits"; the nits are applied.
  - The fix is high-risk under decision 0022, so it is merged by hand.
- **"Backup written" means written locally.** The off-site copy exists only once Drive has finished uploading.
- **Vendor dependence:** a single cloud provider holds the only off-site copy. A USB copy alongside it would remove
  that dependence. It stays optional.
