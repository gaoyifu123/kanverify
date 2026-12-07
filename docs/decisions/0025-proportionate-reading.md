# 0025. Proportionate reading and proportionate checking

- Date: 2026-12-07
- Decided by: the founder, in chat with the coordinator. Record: `docs/log/2026-12-07.md`, D23.
- His words: "我们是进行一些定性的判断，而不是定量，也不是审判。很多时候，更多是common sense。所以在审阅材料时，避免
  overkill，一是阅读的范围，二是审查的细度。"
- Principles: 5 (keep it simple, dare to cut), 7 (people and machines do only what is needed), 3 (the same reading
  rule for everyone).
- Changes:
  - `team/run/pack-prompt.md` rule 3b ("Read every unit of every given source … Never skip a part"), and rule 1d
    for untranscribed units. Both become pack-0.4.
  - The working practice of repeated review rounds on ordinary changes.

## What

1. **Reading scope.**
   - A pack cutter reads what a careful, common-sense checker needs:
     - the passages about the claim;
     - for a law, its entry into force, scope, transitional provisions and exceptions, plus the list of article
       titles;
     - for a long report, its summary and the relevant chapters.
   - Contrary evidence is looked for with the same effort as supporting evidence.
   - Only units actually read are declared read. Skipped parts get a one-line reason, which the desk shows.
   - **A fixed top-down method, settled before reading.** The founder: "在读这些之前，制定一个简单的审查方法，比如
     从结论入手，或者从概述入手。不要像会计师一样工作。" The steps:
     1. name the question (one sentence, taken from the criteria);
     2. read the overview first (titles and contents, summary or conclusions, the key figures);
     3. go straight to the parts that answer the question;
     4. take a brief look for the opposite (exceptions, postponement, repeal, contrary figures);
     5. stop once the question is answered or the source clearly cannot answer it, and say what is missing.
2. **Transcription.**
   - A flagged or untranscribed page no longer stops a pack, unless the cutter needs it.
   - A needed table page is filled with `pdftotext -table`, with no model.
   - A needed scanned page needs a page renderer, which is not installed; the founder decides if one is ever
     needed.
3. **Old packs stay valid.** `checkPack` accepts packs cut under pack-0.3 and pack-0.4, because 0.4 only relaxes
   reading. No re-cut.
4. **Checking depth.**
   - One code review round for changes that touch what can be published.
   - No repeated rounds unless the review finds a severe problem.
   - Ordinary changes rely on their tests.

## Objections and risks

- **Principle 3:** proportionate reading must be the same for every speaker and country. Unread parts are visible
  at the desk, so a reader can check.
- **Transparency:** the site's method page should say that sources are read for the relevant parts, not cover to
  cover (site spec B3 is being rewritten anyway).
- **Missed contrary evidence** is more likely than under full reading. What mitigates it: the jury, the founder at
  the desk, and the published sources, which anyone can check.
- This reverses the stricter line taken after Fable review 5 (risk 1, omissions no judge can see). Fable has no
  credits today; a Fable look at the pack-0.4 text when credits return is recommended, not required.
- Status: decided; implementation in progress (developer agent; uncommitted).
