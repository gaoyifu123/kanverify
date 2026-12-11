# 2026-12-11 afternoon (KV-main-4)

- Took over from KV-main-3 (handoff note). Founder's board answers read; `people-grid` and `people-cap` unanswered.
- Merged them into one card (48 people, cap 3); founder chose **all 144, no cap** (in chat).
- Claim search, two passes, 3 research agents each (local files `docs/research/theme-claims-*`, not in git):
  pass 2 result 70 ready (primary read), 34 news only, 40 empty; 10 swaps proposed and applied in the research files.
- Founder: candidates' election promises left out (decision 0033).
- Open on the board: `interview-source` (can a claim originate from a verbatim interview?).

## Principle check

- 2 (no source, no record): only claims whose primary page was read count as ready; news is a lead. Gates's date came
  from memory in pass 2: must be read on the page before recording.
- 3 (one ruler): 0033 applies to every candidate; it empties the opposition slots for now (risk stated on the board).
- 5 / 7: one question to the founder at a time, with a recommendation; research run by agents.
- 6 (backbone): I recommended recording election promises; the founder decided otherwise; recorded in 0033.

## Objections and risks

- Horizon mix is short-term (about 3:3:4 instead of 5:3:2); several claims fall due 31 Dec 2026.
- About a third of "ready" claims are an institution's target announced by the person; borderline under rule 1.
- Some official sites (kremlin.ru, cbo.gov, senate.gov, pib.gov.in) block automated reading; those need a person.

## Later the same afternoon

- Intake of the people round: 70 "ready" re-checked against rule 1, 32 candidates; independent review; 16 auto-imported.
- Founder: second round must have more predictions than promises. Prediction search (44 found, 29 passed intake),
  two-media rescue (decision 0035, 9 kept), hedged predictions count (decision 0036, my objection recorded there).
- Founder approved the desk card for 19 flagged claims (Altman: Claude and Mistral judge, GPT steps aside);
  applied with scripts/apply-triage.mjs, logged as coordinator with the approval. Workspace: 24 predictions, 19 promises
  for the new people (claims 191-233 range), nothing published.
- Left in queue A: Medvedev x2 (same label twice, reject at the desk), Macron EPR2 (quote cut needs a re-review),
  Altman x2 (no page date), Amodei (0032), phase-2 items. 0032 step-aside not yet in code: build before votes.

## Evening (desk, batch P1)

- Mistral's 12 hand votes taken in and tallied; 45 cited excerpts translated (all packs "translations OK").
- Desk: the founder published 6 unanimous verdicts (c201 came true; c206, c213, c224, c225, c232 did not) and accepted 19 new claims (234–252). The 6 split verdicts (c202, c207, c210, c211, c222, c233) wait at the desk.
- Sources 234 and 235 (Altman blog posts) got their dates from the pages' own `data-unix-time`: 2025-01-05 (US Pacific; 2025-01-06 UTC) and 2025-06-10. Backup: `data/kanverify.before-altman-dates-20261211.db`.
- Claim 240 (Macron EPR2): criteria check only electricity from 2038, not the "14 EPR2 reactors" in the quote. The founder chose to leave it as it is. Objection (principle 6): the criteria are narrower than the quote.

## Night (founder asleep)

- Roadmap meeting (three agents: communication, web research, coordination; three rounds). Final draft
  `docs/roadmap/roadmap-2026-12-to-2027-06.md`, notes in `docs/roadmap/meeting/`, visual page published privately
  (https://claude.ai/artifact/NE9Gwc1Pu66pztLk3D25st). 16 founder decisions; F2 and F8 due 15 Dec are on the board.
- Batch P2: evidence fetched (sources 295-302, report `data/candidates/fetch-p2-20261211.md`), 4 packs cut and checked
  (`data/candidates/packs-p2/`), Codex and Claude voted: c246 came true ×2; c251 not ×2; c250 to_evaluate / not;
  c243 Codex to_evaluate, Claude stepped aside (0032). Judge inputs in `data/jury-share/p2/` for Mistral.
- Round-2 predictions search: 28 candidates (22 past due), `docs/research/predictions-round2-2026-12-12.md`; about 22
  pass rule 1 cleanly; region mix still US-heavy; no French commentator passed.
- Board republished at 23:15:44.

### Principle check

- 2 No source, no record: Altman dates taken from the pages' own markup; round-2 rows lacking a clean origin are marked.
- 3 One ruler: the roadmap bans scorecards and country rankings while the sample is skewed; campaign rule applies to every French item.
- 5 Keep it simple: every roadmap gate has a cut written in advance; founder budget 3 h a week.
- 6 Backbone: objection on Macron 240 criteria logged; roadmap lists six disagreements instead of picking silently.
