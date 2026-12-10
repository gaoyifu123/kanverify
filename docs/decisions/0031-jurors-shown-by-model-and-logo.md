# 0031. Jurors are shown by model name and maker's logo

- Date: 2026-12-10
- Decided by: the founder, in chat with the coordinator.
- Principles: 8 (who judged stays visible: the maker's name is the logo's accessible name and tooltip, and the full
  recorded model id stays in the "How it was decided" table), 3 (one display rule for every juror), 5 (one small
  mapping table; logos are inline SVG files in the repo, no new dependency), 2 (the logos are the makers' official
  marks, each file notes its source page and fetch date).
- Changes: `design/components.md` ("Juror names and logos (2026-12-10)"), `design/site-v3-stitch-fidelity.md` (I5,
  I16), `design/DESIGN.md` (§6, §8: one exception to "no outside assets / no logos": jurors' maker marks);
  `src/site.js` and the logo files follow from the spec.

## Why

The founder: "把网站上面投票的那些从公司的名字改成模型的名字，不用写具体模型是几点几。然后里面每个模型就用他们那个 logo，
然后再加上名字，就比如说 GPT 几，或者是 Opus 几，或者是 Mistral 四之类的。"

So the jury block and the first column of the jury table show the maker's logo and the model family with its major
version only (GPT 6, Opus 5, Mistral 4), mapped from the recorded model id by a fixed rule, so a new version needs no
code change. This record is the approval decision 0004 and DESIGN.md ask for before outside assets are used.

## Objections and risks (principle 6)

- The designer recommends "Claude Opus 5" and "Mistral Large 4": "Opus" alone does not say whose model it is, and
  "Large" is a model size, not a point version. The founder's own examples are used; switching is one column of the
  mapping table, offered to the founder.
- Trademarks: the marks only say which model voted and must not imply endorsement; OpenAI's permission can be
  withdrawn. Black and white marks only, never recoloured.
- Mistral's model name is typed in by the founder at each hand vote, not reported by the service; on the site it looks
  as certain as the others.
