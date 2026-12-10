# 0030. A promise to keep a state must hold for the whole period: one lapse breaks it

- Date: 2026-12-10
- Decided by: the founder, in chat with the coordinator, at the desk on claim 169.
- Principles: 3 (one ruler: the same test for every promise to keep a state, whoever made it), 2 (a lapse is shown by a
  cited official document, never assumed), 1 (where the evidence cannot show a lapse, the item says what is missing)
- Changes: `docs/methodology/verdict-standard.md` (0.10: new rule SK-1, DL-2, DL-3 and EA-1 point to it);
  `team/run/judge-prompt.md` (judge-0.10); `src/rules.js` (the deadline check accepts SK-1); the packs of claims 169
  and 170 go to a new jury round.
- Review: Fable 5.2 (team/README.md cases 1 and 4: verdict rules and the judge prompt).

## Why

At the desk, claim 169 (Trump: "Fight for and protect social security and medicare with no cuts") had three
"pending" votes, although every judge cited Public Law 119-21, which ends Medicare entitlement for some lawfully
present non-citizens. The rules left them no choice: before the deadline only EA-1 (early "came true") and RN-1 (a
public reversal) end "pending" (DL-3).

The founder: "如果他承诺的是一个比较高质量的事情，但是在这之前就已经做了这个违反承诺的事情，这应该算是违反承诺，不应该等到
二零二九年。" And, widening it: "我承诺这个东西不会变，或者是我承诺这个事情不会变坏，但是它确实发生过变坏，哪怕最后又改回来了，
这个也算是违反承诺……它不像是从未完成到完成……它这是一个状态的维持，如果状态没有维持住，那就说明不行。"

So there are two kinds of promise. A promise to **reach** something (from not done to done) is judged on the result
at the deadline (DL-2), and "achieved once = achieved" lets it come true early (EA-1). A promise to **keep** something
(it will not change, will not be cut, will not get worse) is a promise about every day of the period. It is the mirror
of EA-1: broken once = broken.

## Decision

1. **SK-1** (promises only). A promise to keep a state (that something will not change, will not be cut or reduced,
   or will not get worse) is kept only if the state holds on every day from the day it was made to its deadline. As
   soon as a cited official document (EV-1) shows the state not held (a law, rule or measure that changes, cuts or
   worsens what was promised and has actually taken effect on some day between the day the promise was made and the
   deadline, for at least some of the people or things it covers), the verdict is "did not come true", before or
   after the deadline. It is **final**: undoing the
   change later does not restore the promise; the summary mentions the undoing only if a cited document shows it.
2. Silence is still not evidence (EV-3): "did not come true" under SK-1 needs a passage that shows the lapse. A bill
   tabled or announced is not a lapse (OC-3). The change must be in force: one enacted but not yet in force is not yet
   a lapse (the verdict stays "pending" and the summary says when it takes effect); one enacted and repealed before it
   took effect is no lapse; one in force before the promise was made is the state the promise found, not a lapse of it.
   A lapse on any state the promise names makes the whole claim "did not come true", never "partly came true"; in a
   claim that mixes a part to keep and a part to reach, a lapse on the part to keep decides, otherwise the part to
   reach is judged by the other rules.
3. Before the deadline a promise to keep a state cannot "come true": the period is not over (EA-1 does not apply). At
   the deadline, with no lapse shown, it is "came true" when the evidence shows the state held to the deadline,
   otherwise "to be assessed" (DL-4).
4. Whether a promise is one to keep a state is read from the quote (ST-3, common sense): "no cuts", "no changes",
   "keep", "protect … with no cuts", "maintain", a promise that taxes "will not rise". The criteria say so in their
   wording, and the judge names SK-1 in `rules_applied` when it applies.
5. No new column or table (principle 5): the kind of promise is in the criteria and in the judge's `rules_applied`;
   the deadline check in `src/rules.js` accepts "did not come true" before the deadline when SK-1 is named and a
   non-renunciation official document is cited.
6. Claims affected today (measurable): 169 (Social Security and Medicare, no cuts) and 170 (no changes to the
   retirement age), both Trump. Claim 168 ("Keep the U.S. dollar as the world's reserve currency") is a state too; it
   waits for phase 2 (founder, 2026-12-10) and falls under SK-1 when it is judged. Vague ones (for example 190) stay in
   phase 2 (0021).

**Amended after Fable review (2026-12-10, before release; coordinator's rulings on the founder's words "它确实发生过变坏",
it actually got worse).** SK-1 applies to promises only (a prediction is judged against the outcome); "in force" is
spelled out in points 1 and 2; a lapse is never "partly came true". The program refuses SK-1 on a prediction. The site
shows a verdict confirmed before the deadline as of the day it was confirmed, not as of the deadline. The extraction
prompt names the third kind of promise (extract-0.4) and the pack prompt asks for every change in force in the period.

## Objections and risks (principle 6)

- **For now the rule bites only on one speaker.** The three measurable state promises are all Trump's; Macron's
  manifesto has none. The rule is the same for everyone (principle 3), and the weekly distribution count should show
  this cause when it is built. The site should not suggest more than the rule says.
- **"Worse" must be the state the promise names**, shown by a document, not a statistical wobble in some indicator.
  Where the quote gives no level to keep, the criteria name the state (for example "benefits under current law"), and
  only a change in that state counts.
- **Small cuts count.** "No cuts" is broken by a narrow cut (claim 169: one group of beneficiaries). That is what the
  promise said; the summary states the scope of the cut so readers can weigh it.
- **Reading a promise as "keep" or "reach" is a judgement.** It is made from the quote with common sense; borderline
  cases are listed in the pack's gaps for the founder.
