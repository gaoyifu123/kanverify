# 0034. A claim may come from a verbatim interview

- Date: 2026-12-11
- Decided by: the founder, in chat ("Accept interviews"), on the board question "interview-source".
- Principles: 2 (no source, no record: the person's exact words are still required), 3 (one ruler: the same for
  politicians and company heads), 7 (forecasters who speak mostly in interviews become recordable).
- Changes: `docs/methodology/source-rule.md` 0.7, rule 1. A claim may originate from an interview when we have the
  person's exact words in a full transcript or a video of them saying it, cited with page, section or timestamp.
  Not enough: a journalist's summary or a partial quote inside an article.

## What does not change

- An interview is `statement`: the origin of a claim, never evidence for a verdict (EV-2).
- No change in code: the database already stores interviews as `statement`.

## Objections and risks

- Interview transcripts can be edited by the outlet; prefer the video or the outlet's full transcript over excerpts.
- Interviews invite loose wording; criteria stay as broad as the quote, never narrower (founder, 2026-12-10).
