# 0028. A promised measure counts as kept once the law that does it is in force

- Date: 2026-12-08
- Decided by: the founder, in chat with the coordinator ("按建议改").
- Principles: 3 (one ruler: the same test for every promise of a measure), 2 (the law in force is the primary
  evidence), 5 (criteria ask for no more than the promise said)
- Changes: `team/run/extract-prompt.md` (extract-0.3); the criteria of claims 25, 47, 72, 93, 124, 134.
- Does not change: `docs/methodology/verdict-standard.md` (0.8). OC-3 still holds: a bill tabled, a plan published or
  money announced is a step, not a result.

## Why

Reviewing at the desk, the founder saw a trend: measures already enacted stayed "pending". He asked whether the
rules were too strict: "如果已经立法来实行这个，其实就可以视为实现，而不用一定要等成立法的成效产生。"

The coordinator read every vote that cites a law and was not "came true". Most were right: the law enacted is not
the one promised (retirement age 64, not 65; a capped deduction, not a tax exemption; a five-year trial, not an
obligation; abolition postponed to 2030), and before the deadline such a gap can only be "pending" (DL-3). But some
criteria, written at extraction, asked for more than the promise: proof that the measure is applied, paid out or
working ("and that rule is applied", "and actually paid", "official data on its rollout").

## Decision

1. **A promise of a measure** (create, abolish, raise, cap or require something: a tax, an aid, a body, a rule, an
   amount) counts as kept once the law, decree or order that does it is in force. Its criteria name that measure,
   with its figures and scope, and the text that would show it; they do not ask for proof of effects or of how it
   is applied.
2. **A promise of a result** (a level, a number of people, a delay, a share, a service people can actually use) is
   still judged on the result. A law alone does not meet it.
3. The extraction prompt says so (extract-0.3), so new criteria follow it.
4. Existing criteria were rewritten where they asked for proof of application on a promise of a measure, and the
   claim has no confirmed verdict yet: claims 25, 47, 72, 93, 124, 134. Claim 25 had a pack and a jury round
   (batch 3); its pack was brought to the new criteria and goes to a new round. The others have no pack yet.
5. Claims with a confirmed verdict keep their criteria for now: 51 and 76 are already "came true"; 50, 85 and 125 are
   "pending" for reasons the new wording does not touch (no single contact point; no guarantee for every parent;
   1,200 € a year, not 2,500 €). Their criteria are brought to this rule before they are judged again at the deadline.
6. Borderline, left as results: 41 (appointment within 48 hours), 58 (aid paid without asking), 60 and 61 (a single
   desk and a phone number that work), 119 (tests carried out), 131 (a force deployed). What was promised there is
   the service working, not only the text creating it.

The database was copied to `data/kanverify.before-0028.db` before the criteria were changed (local only).

## Objections and risks (principle 6)

- **A law can stay on paper.** A measure in force but never applied would count as kept. Accepted: the promise was
  the measure; whether it works is a separate question, and the summary can say what the evidence shows.
- **Where the line falls is a judgement.** Measure or result is decided per claim when the criteria are written; the
  six borderline claims above are the coordinator's reading and can be revisited.
- **Criteria changed after a jury round** (claim 25) mean the earlier round no longer matches the pack; it stays in
  the round history and a new round decides.

## Addendum, 2026-12-08: "fully met" is read on the substance of the quote (rules 0.9, OC-4)

At the desk, claim 81 (special pension schemes closed to new entrants) had two "came true" votes and one "pending":
the law closes the schemes to staff hired from 1 September 2023, but no excerpt says in so many words that new hires
fall under the general scheme, a detail the criteria added. The founder: "如果它本来就不是一个非常可量化的，就不要去做到
面面俱到……在比较宽泛的层面上做到了，或者做到了一些比较主要的，然后就可以。"

The coordinator agreed with the direction but not with "most of it is enough", which would blur "came true" and
"partly came true" and let each judge draw the line differently (principle 3). The founder chose the narrower version
("A，按原话实质"):

1. "Fully met" is judged on the substance of what the quote says, read plainly (ST-3). The criteria spell out the
   claim; they do not add to it.
2. A detail the criteria add is not a separate condition. Claim 81's quote only promises closing the schemes to new
   entrants; "who then fall under the general scheme" came from the criteria.
3. A claim without figures is met when what it says is done in substance, not every detail the criteria add.
4. Every measure, group or figure the quote itself names is still needed and needs a passage that shows it ("EDF and
   RATP" with only RATP done is partly, after the deadline). No judge supplies a fact no excerpt shows.

This is a new rule, OC-4, in verdict standard 0.9 (OC-1 keeps its id and meaning), and step 3f of judge prompt
judge-0.9.

### Objections and risks

- **Every unconfirmed vote is void under a new rules version** (verdict standard, "Versions"). The change is merged
  only after the founder has finished the items now at the desk; after that, every unconfirmed pack gets a new round,
  Mistral included.
- **The judge prompt changed**, so it gets the one review the rules call for (team/README.md, item 4). Fable 5.2 was
  out of credits, so Opus 5.5 reviewed it (founder's rule of 2026-11-22). Its findings were applied: the French no
  longer says "l'essentiel" (the bulk), the example no longer relies on pension law the excerpts do not state, and
  the "follows plainly from the evidence" clause was dropped, so OC-4 never lets a judge supply a fact.
- **Why a rule and not only better criteria.** Criteria are written by a model at intake and will sometimes add to
  the quote; OC-4 is the backstop at judging time, and extract-0.3 already asks for criteria that do not.
- **"Substance" is a judgement.** Item 4 is the guard: what the quote names is never waived.
