# 0032. A maker's model never judges its own company's claims

- Date: 2026-12-11
- Decided by: the founder, on the board (card "ai-conflict", option 2).
- Principles: 8 (independence from AI vendors), 3 (one ruler: the same step-aside for every maker), 6 (the conflict
  is stated, not hidden).
- Changes: when a claim by an AI company's leader or the company itself enters the record, the jury for that
  claim leaves out the model made by that company (e.g. no Claude vote on an Anthropic claim, no GPT vote on an
  OpenAI claim). The founder confirmed on 2026-12-11 that Altman's claims are judged by Claude and Mistral.
  - In code (2026-12-11): the jury settings (`src/jury-members.json`, `step_aside`: member -> the subject ids of the
    speakers it does not judge; openai: 38 Sam Altman, anthropic: 37 Dario Amodei). `src/jury.js`: `vote` does not
    ask a member that steps aside and says why; `take` refuses its vote; `tally` and closing a round count only
    the other members (still at least two a claim); the round line records the speaker and who stepped aside.
  - Not yet: the review desk (`src/desk.js`) does not re-check the step-aside lists itself; it counts the votes of
    the jury the round line names, which `closeRound` already leaves the stepping-aside member out of. A re-check
    there conflicts with the desk rule that the verdict page never reads the jury settings (desk v2 review 1);
    to be decided. The site and the desk do not show which juror stepped aside and why.

## Why

The research on people found that AI lab leaders make many long-range predictions, and TIME's 2026 Person of the
Year is Anthropic's CEO, whose company makes one of our jurors. Options were: disclose only; the maker's model steps
aside; a person decides; or only governments' AI promises. The founder chose the step-aside.

## Same day, also decided on the board

- The ten draft themes of `docs/research/method-themes-visionary-2026-12-11.md` (local) are approved as step 1.
- Heads of tech and AI companies go in the "other" bucket, not "economy".

## Objections and risks

- With one juror out, such a claim has two votes: the majority rule (0023) then needs both to agree, or the founder
  decides at the desk.
- "Own company" needs a fixed list (maker → companies, including subsidiaries); kept in the jury settings.
