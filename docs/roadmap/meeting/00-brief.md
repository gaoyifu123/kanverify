# Roadmap meeting brief (2026-12-11, evening)

The founder asked: three agents — a communication / social-media specialist (strong on "hooks", what makes a
finding spread), a coordinator, and a researcher strong at web search — meet and produce a detailed roadmap for
the next six months (mid-December 2026 to mid-June 2027). A presentable version will later be shown on the
KANVERIFY site.

## What KANVERIFY is (read the files for detail)

- Records promises and predictions by public figures and governments; after the deadline, checks the outcome
  against primary, verifiable sources. Launch in French and English. One founder plus a team of AI agents.
- `PRINCIPLES.md` (eight principles; they override everything), `CLAUDE.md`, `team/README.md`.
- Board data: the JSON block at the top of `board/board.html` (phases, next, needs, decisions, open).
- Decisions: `docs/decisions/0001`–`0036`. Method: `docs/methodology/` (source rule 0.8, verdict standard).
- Market and feasibility report: `C:\Users\gaoyi\Desktop\KANVERIFY\docs\research\reports\` (Chinese).
  Research notes in `C:\Users\gaoyi\Desktop\KANVERIFY\docs\research\` (method-*, predictions-*, theme-*).
- Ideas: `docs/ideas/reader-submissions.md`. Daily logs: `docs/log/`.

## Where things stand tonight

- Current plan on the board: 1b measurable items (to 22 Dec), checkpoint 15 Dec, launch about 23 Dec,
  phase 2 "vague items and quiet polishing, at least 3 readers a week, no promotion", phase 3 "expansion:
  promotion, donations and ads, Chinese, reader submissions" (date open).
- Database: 252 claims (217 promises, 35 predictions); Macron 165, Trump 32, about 40 other people.
  About 140 published verdicts so far (6 more tonight). Pipeline: archive → candidates → independent review →
  desk import → evidence fetch → evidence pack → AI jury (Codex, Claude automatic; Mistral pasted by the founder
  in Le Chat) → translations → founder's desk → static site (`npm run site`, local; deploy only on his word).
- Today the founder chose: 144 people (12 themes × 4 regions × 3); verbatim interviews count as origin (0034);
  a quote in two serious media counts (0035); hedged predictions count (0036); a model never judges its own
  company's boss (0032). **Second round must have MORE predictions than promises**: visionary leaders, scholars,
  famous commentators. Batch P1 tonight: Trump, Tedros, Macron, Lichtman, Chang, Pettis, Musk, Fukuyama, Altman…
- Bottleneck: the founder's own time (desk review, one Mistral paste per batch, decisions). He follows from his
  phone and is very visual.

## Hard constraints

- No deploy, registration, payment or public posting without the founder's explicit word.
- Self-funded, no lock-in to an AI vendor, data stays local (principle 8).
- One ruler: same rules for everyone, report outcomes, never guess motives (principle 3). Nothing unconfirmed is
  published. A "hook" may never distort a verdict, imply motives, or favour a side or a country.
- Keep it simple (principle 5): what can a single founder plus agents really sustain each week?

## Output of the meeting

`docs/roadmap/roadmap-2026-12-to-2027-06.md`: month-by-month (or two-week) milestones, owners (founder /
which agent), measurable targets, gates and what gets cut if a gate is missed, risks, and what the founder must
decide. Plus a short public-facing version suitable for the site (no internal details, no promises we cannot keep).
