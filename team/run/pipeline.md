# Batch pipeline: from claims to the desk

Founder, 2026-12-07: "形成一个简单自动的流程，以后就是可以流水线". This is the runbook the coordinator follows for
every batch. Steps marked **program** are commands; **agent** steps are dispatched one writing agent at a time
(decision 0022, level 0); **founder** steps are the only hand work.

| # | Step | Who | How | Done when |
| --- | --- | --- | --- | --- |
| 1 | Pick the batch | coordinator | Measurable claims by `domain`, 20–25 per batch; skip claims that already have a valid pack (`node src/pack.js pack`) | list of ids |
| 2 | Fetch sources | agent (Sonnet), 8–10 claims each | `team/run/fetch.md` + the standing lessons below; archive with `src/archive.js` | per claim: source ids, gaps as questions |
| 3 | Transcribe PDFs | program | `node src/pack.js transcribe <id>` for each new PDF source (pdftotext on PATH) | `source-<id>-text.json` |
| 4 | Cut packs | agent (Sonnet), 3 claims each | `team/run/pack-prompt.md` (pack-0.4), out to `data/candidates/packs-<batch>/` | `node src/pack.js pack` says "pack OK" (coordinator re-checks all packs after each round) |
| 5 | Two automatic votes | program | `node src/jury.js vote <pack>` for each pack (Codex and Claude on subscription) | two vote files per pack |
| 6 | Mistral by hand | founder, once per batch | Coordinator copies only the judge inputs to `data/jury-share/<batch>/`, makes `results/`, and gives the one copyable instruction of `le-chat-vote.md`; the founder pastes it and says "done"; he makes, renames and drags no files | 1 reply per pack |
| 7 | Take in, close rounds | program | `node src/jury.js take <pack> <reply> --member mistral --model "<name>"`, then `tally` | rounds closed; refused replies listed for a redo |
| 8 | Translate cited excerpts | program + agent | `translate-input`, one translator agent, `translations` | "translations OK" per pack |
| 9 | Desk | founder | `node src/desk.js` | confirmed items in the ledger |
| 10 | Site | program | `npm run site` (local; deploy only on the founder's word) | pages built |

## Standing lessons (put into every agent brief)

- Read a document before archiving it. Never guess a date (null). Reuse sources already held.
- Légifrance may answer 429: try once, do not loop; report the gap.
- Declare a unit read only if its whole text was read; skipped parts get a one-line reason.
- Table pages: `transcribe-table`; report which source pages were re-extracted (other packs share sources), and the
  coordinator re-checks every pack that uses that source.
- Criteria that leave a baseline or counting rule open: the cutter says so as a question; nobody reinterprets them.
- No scratch files in pack folders.
- Never move, rename or delete a `data/jury-share/<batch>/` folder once the founder has been given it: a hand-run
  juror may be writing `results/` into it (2026-12-08, the coordinator deleted batch 2's folder with its `results/`
  inside). One folder per batch, created once, left alone until its replies are taken in.
- Never re-run `vote` on a pack whose round is closed unless the pack changed: it remakes the judge input and voids
  the votes.

## Usage

Run in chunks: about one fetch agent, or one cutting round, at a time. Stop at the 5-hour limit and report where the
batch stands.
- After taking in Mistral's hand votes, run `translate-input` again on every pack of that batch: a late vote can
  cite excerpts nobody translated yet, and the desk then stops on "English translation missing" (2026-12-08: six
  packs in packs-20261207).
