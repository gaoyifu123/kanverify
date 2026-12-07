# 0024. PDF sources are transcribed with pdftotext first; a model transcribes only the pages flagged as error-prone

- Date: 2026-12-07
- Decided by: the founder, in chat with the coordinator ("可以A和B吗？只是容易转录错误的地方让模型转抄？").
  Record: `docs/log/2026-12-07.md`, D22.
- Principles: 7 (automate what can be automated), 8 (runs locally, no AI vendor), 2 (every page still has a
  checkable text; the rule "no untranscribed page" stands), 5 (a tool already on the machine, no npm dependency).
- Changes: the transcription step of `team/run/transcribe-prompt.md` (transcribe-0.1), which had a model transcribe
  every page because "there is no PDF parser" (`src/extract.js` header). That premise is no longer true.

## Why

- A pack can be cut from a PDF only through a transcription (`data/candidates/source-<id>-text.json`), and
  `checkPack` refuses a given source with untranscribed pages.
- On 2026-12-07, 22 PDF sources of batch 1 had none: about 1,800 pages. A model transcription of all of them does
  not fit the usage budget before the launch around 23 December (D2). Usage hit the 5-hour limit once that day.

## What

- Every page is first extracted from the PDF's text layer by `pdftotext` (xpdf 4.06, which ships with Git for
  Windows: `C:\Program Files\Git\ucrt64\bin\pdftotext.exe`). It is recorded as `method: pdftotext-text-layer`, with
  `transcribed_by` per page.
- The program flags error-prone pages: empty or near-empty pages (scans), garbled characters, and pages that look
  like tables. A flagged page counts as untranscribed, so it blocks the pack until a model transcribes it under
  transcribe-0.1. The model is then recorded for that page.
- Precedent: source 22 (claim c6) was transcribed this way by hand on 2026-11-24, without a record. This decision
  makes the practice a program command.

## Options not taken

- B: transcribe only the relevant pages and let `checkPack` accept the rest as "not read". Not taken: it relaxes the
  rule that guards against omissions no judge can see (Fable review 5, risk 1), and the model would still
  transcribe about 300 pages.
- C: model transcription of every page. Not feasible before 23 December.

## Objections and risks

- **Tables and multi-column layouts can come out in the wrong order.** The table heuristic will miss some pages.
  Mitigations:
  - the cutter flags a page whose text looks broken, and that page goes to the model;
  - the desk shows the basis of each source ("transcription (pdftotext; pages … by …)").
- **Review: case 3 of "用哪个模型" (a change of technical route) calls for Fable 5.2.** Fable had no credits on
  2026-12-07. By the founder's rule of 2026-11-22, Opus reviews that day, and Fable reviews when credits return if
  the founder wants it.
- **`pdftotext` becomes an external program the pipeline relies on.** Decision 0001 says zero npm dependencies; this
  is a binary on the machine, not an npm package, and it is named here so that a move to another machine knows it
  is needed.
- **Status: decided; implementation in progress** (developer agent, regression checks first; uncommitted).
