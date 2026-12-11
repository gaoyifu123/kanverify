# Roadmap meeting, position memo 1: communication and social media

- Author: comms agent (Opus 5.5), 2026-12-11
- Read: 00-brief, PRINCIPLES.md, board JSON (phases), decisions 0013, 0018, 0021, 0023, 0027, 0033, ideas/reader-submissions,
  `data/kanverify.db` (read-only).
- Data tonight: 133 published items: 26 came true, 1 partly, 7 did not come true, 98 pending. By person: Macron 79
  (23 / 1 / 1 / 54), Trump 11 (2 / 0 / 2 / 7), and one each for Lichtman, Tedros and Myllyvirta, all three
  "did not come true".

## 1. Audience and positioning

People who care, in order of how reachable they are:

1. **Fact-checkers and political journalists** (Les Décodeurs, AFP Factuel, CheckNews, Full Fact, PolitiFact).
   They need dated, sourced items to cite at the moment a deadline falls. Our edge over them is long memory and
   archived originals. We are not competing on speed.
2. **Forecasting people** (Metaculus, the Tetlock and superforecaster crowd, Astral Codex Ten readers). They already
   value keeping score on predictions. Round 2, which has more predictions than promises, is aimed at them.
3. **Engaged citizens in France and the anglosphere**: Reddit, Bluesky and LinkedIn readers who share
   "did they do what they said?" content.
4. **Teachers and researchers**, through the comparative pledge literature (Polimètre, CPP project).

One-line pitch:

- EN: **"They said it, with a date. We checked it, with the record."**
- FR: **« Ils l'ont dit, avec une date. On a vérifié, pièces à l'appui. »**

The positioning line is **an outcome ledger, not an opinion outlet**. Every post leads with the original quote, the
deadline, the verdict label exactly as the site shows it, and a link to the evidence. Precedent: the Macronomètre
(iFRAP and Le Figaro) and Le Monde's 2022 end-of-term count got press because they landed at the end of a term. Their
weak point was method: two counts of the same term came out very differently. Ours is one published ruler plus
archived sources, and the comms should sell that.

## 2. Hooks that respect the principles

**Allowed. Each of these is a calendar or a counter, not a judgement of the person:**

- **"Due this month" calendar.** The list of deadlines that fall in the month. It is neutral by construction and an
  agent can generate it from the database.
- **"Checked this week".** Verdicts newly published, in the order they were confirmed, both directions mixed.
- **Deadline anniversaries and terms ending.** These are the strongest hooks we have, and they are real:
  - **31 Dec 2026**: about ten items fall due on one day. Musk's "Starship departs for Mars at the end of next year",
    Li Qiang's 2026 growth, jobs and deficit targets, Merz's pension reform proposal, Takaichi's population strategy,
    Wang Yi's China–Arab summit and Zhao Leji's anti-corruption law. That makes a natural "New Year's checks" piece in
    January.
  - **Mid-January 2027**: China's statistics bureau publishes 2026 data, which settles the Li Qiang items.
  - **20 Jan 2027**: Trump at mid-term. Two years in, show what is due and what is judged.
  - **Early March 2027**: China's Two Sessions (new targets that will be due Dec 2027), and on **9 Mar 2027** the
    deadline of Admiral Davidson's "Taiwan threat in the next six years". Report the outcome only, with strict wording.
  - **18 Apr and 2 May 2027**: the French presidential election (official dates). See the quiet period under
    off-limits.
  - **30 Apr 2027**: UK property and savings tax rise (Healey).
  - **13–14 May 2027**: Macron's term ends. **About 70 items of his 2022 programme fall due on 13 May.** This is the
    single biggest hook of the six months, and it comes once every five years.
  - **May 2027**: the World Health Assembly, one year after Tedros's annex prediction failed.
  - The 2027 G7 is hosted by the US (date not yet set). The G20 in Manchester is on 27–28 Nov 2027, outside the
    window.
- **Per-person scorecards**, with rules:
  - only from about 20 judged items upward;
  - always show the denominator and the pending count;
  - always carry a line on how the items were selected.
- **Predictions next to outcomes**, for example "Lichtman's 2024 call: did not come true". Allowed only as part of a
  series that shows hits as well as misses, once round 2 has some.

**Off-limits (principle 3, plus principle 2 where noted):**

- Motive words: "lied", "broken", "betrayed", "u-turn". The label is the verdict, word for word.
- Superlatives that need judgement: "the prediction that aged worst" or "biggest flop". There is no rule that ranks
  them, so these are editorial picks. The only allowed version is a mechanical one, such as "stated certainty vs
  outcome", and only once the standard defines it.
- **Comparing people or countries across our sample.** Macron 23/1 against Trump 2/2 tells you about our selection
  (165 vs 32 claims recorded), not about them. A per-country leaderboard is off for the same reason until the
  144-person list is balanced.
- Posting only one side's misses in a given week. Every weekly digest takes whatever the confirmation order gives.
- Candidates' election promises (0033), including "what X would do".
- **A French quiet period**: no new posts on French domestic items from 11 Apr to 2 May 2027. Macron is not a
  candidate, but a scorecard of the outgoing camp in the last week reads as campaigning. This applies the same rule to
  all French items. The founder decides.
- Any hook on a verdict a person has not confirmed (0027 keeps "confirmed by a person"; the site says so).

## 3. Channels and cadence (one founder plus agents)

| Channel | Why | Cadence |
| --- | --- | --- |
| Site, plus a per-language RSS feed | the record itself | on publish |
| Newsletter (FR and EN editions) | owned audience, not tied to any platform's algorithm | monthly ("Due / Checked") |
| Bluesky | fact-checkers, academics, FR journalists; open protocol | 2–3 posts a week |
| X | still where French political journalists are | same posts, cross-posted |
| LinkedIn (founder's own account) | press, researchers, credibility of a named founder | 2 a month |
| Reddit (r/france, r/europe, r/geopolitics, forecasting subs) | spikes, sharp feedback | only for big pieces (Jan, May); follow each subreddit's self-promotion rules |
| Press | the multiplier | 3 planned pushes (Jan, Mar, May) |

**Not in these six months:** TikTok, Shorts, Instagram, Chinese platforms. Video costs founder time we do not have,
and Chinese platforms need their own legal and neutrality review. Chinese stays in phase 3 as the board says.

**Automation (principle 7):**

- Agents draft every post, the newsletter and press notes, **only from published snapshots**: quote, label,
  deadline, link. No free text about people.
- The drafts land in the desk as one "Posts" list. The founder ticks or unticks and confirms in one click, as for
  unanimous verdicts (0027).
- The founder alone: approving each post, answering journalists, the LinkedIn voice.
- His target load is **30 minutes a week**, plus about 2 hours in May.
- Analytics: server logs or a cookie-free counter, with no third-party trackers (principle 8).

## 4. Six-month timeline, against the board phases

| When | Board phase | Comms work |
| --- | --- | --- |
| 15–23 Dec | Checkpoint, launch | Quiet launch. Founder decides handles and newsletter host (his word, not ours). **Lawyer question asked.** Agents draft the "31 December" calendar. |
| late Dec–Jan | 2 starts | **Soft circle**: about 20 personal emails to fact-checkers and forecasting people asking for criticism, not coverage. If the lawyer clears it: Bluesky and X accounts go live, "New Year's checks" (Musk, Li Qiang, Merz) after the January data, Trump mid-term card on 20 Jan. Newsletter #1. |
| Feb | 2 | Predictions series begins (round 2 items). Newsletter #2. |
| Mar | 2 | Li Qiang outcomes after the Two Sessions; Davidson deadline 9 Mar. Press push 2 (EN, forecasting angle). |
| Apr | 2 → 3 | "Due 13 May: about 70 promises" countdown calendar, calendar only, no interim scores. Quiet period 11 Apr–2 May. |
| 14 May–Jun | 3 | **Macron 2022 programme: the check at the deadline.** Press push 3 (FR), Reddit, newsletter special edition. June: a six-month transparency report (counts by country and verdict, corrections, method). |

**Dissent on "phase 2 = no promotion" (principle 6).** I disagree with it as written.

- "At least 3 readers a week" with zero outreach measures nothing: the only readers will be people the founder told.
- Phase 3 has no date. If promotion waits for it, we risk missing 13 May 2027, the one hook in the window that
  cannot be moved.

My proposal is to split "promotion" in two:

- **No paid promotion and no ads** in phase 2. I agree with that.
- **Low-volume organic posting plus a personal feedback circle** from January, **gated only on the lawyer answer**.
- Then set a firm phase-3 date: **1 April 2027** at the latest.

If the founder keeps "no promotion", the fallback is to prepare the May piece anyway and decide in April.

## 5. Targets (honest ranges) and costs

Targets by mid-June 2027, with a low / likely / high range:

- Newsletter subscribers: 50 / 200 / 600
- Bluesky and X followers combined: 150 / 600 / 2,000
- Site unique visitors in the May peak month: 500 / 3,000 / 20,000+. The high end only happens if a national outlet
  picks up the Macron piece, which we cannot plan for.
- Press or newsletter mentions: 0 / 2 / 6. **Goal: at least one French outlet cites the 13 May check.**
- Weekly readers in phase 2 (the board's ≥3): we should pass it by February if the soft circle happens.

There is also a quality metric: **corrections asked for by readers, and how fast we answer them.** It shows the ruler
is open to checking.

Costs:

- Platforms €0.
- The newsletter on a free tier that exports its list (no lock-in).
- **The one real cost is the lawyer**: a single media-law consultation, roughly €200–500, or free through a law
  clinic. That is the founder's decision (no payment without his word).

## 6. Risks and mitigations

- **Defamation** (French press law of 1881, UK defamation law). Verdict labels about real people, put out in public.
  - Ask the lawyer before any posting.
  - Labels on outcomes, never on the person.
  - Every post links the archived original and the evidence.
  - A visible Corrections page and a fast takedown-and-review path.
- **Quote fidelity.** A cropped quote in a post is the classic way to get attacked.
  - Posts use the verbatim original from the database, never a paraphrase.
  - The translation is marked as a translation.
  - The deadline basis is shown when the date was inferred.
- **Looking partisan.** The sample is about 60% Macron. Depending on the reader, 23 "came true" reads as pro-Macron
  and the misses read as anti.
  - Always show method and selection.
  - Post in confirmation order.
  - Speed up the 144-person balance before any scorecard.
  - Run a neutrality review (team role) on every batch of posts, not only on verdicts.
- **"AI fact-checking" backlash.** Get ahead of it:
  - say plainly "three AI jurors from different companies, then a person confirms";
  - publish the jury votes;
  - never let a model judge its own company's boss (0032).
- **Brigading and pile-ons**, especially on Trump, China and Taiwan items. A fixed reply template ("here is the
  source; tell us if it is wrong"), no arguing, and comments not amplified.
- **Platform risk** on X: Bluesky and the newsletter are the owned and portable base.

## 7. Dissent and risks

1. **"No promotion in phase 2" should become "no paid promotion".** Organic posting should start in January, after
   the lawyer, with a hard phase-3 date of 1 April (see §4). Otherwise the 13 May hook is lost.
2. **The lawyer question is the real gate** for all public comms, and it is unanswered. It should become a
   board item for the founder this month.
3. **The 13 May piece needs about 70 items judged within days of 13 May**, plus Mistral pastes and desk time, while
   the round-2 work is still running. If the pipeline cannot deliver, publish what is confirmed with
   "pending, N still under review" rather than rushing verdicts. Never let the hook set the pace of the verdicts.
4. **Many of the 13 May items are vague** ("better recognise teachers", "fight medical deserts"). Under 0021 they are
   phase-2 "unverifiable". A scorecard heavy with unverifiables could read as evasive. Frame it as "how much of a
   programme can be checked at all", the phase-2 count. That is principle 1, and it is a genuinely new story.
5. **The quiet period** (11 Apr–2 May) is my recommendation, not a rule. Some will say silence is itself a choice. The
   founder decides.

Sources checked: [2027 French presidential election dates, info.gouv.fr](https://www.info.gouv.fr/actualite/election-presidentielle-2027),
[Jakarta Post / Reuters, 1 Jul 2026](https://www.thejakartapost.com/world/2026/07/01/french-presidential-vote-to-be-held-on-april-18-and-may-2-next-year),
[G20 2027 Manchester, gov.uk](https://www.gov.uk/government/news/manchester-to-host-world-leaders-at-the-2027-g20-summit),
[G7/G20 agenda, Focus 2030](https://focus2030.org/en/lesagendas/agenda-of-the-g7-and-g20-summits/?annee=2027),
[Macronomètre end-of-term review, iFRAP](https://www.ifrap.org/etat-et-collectivites/macronometre-le-bilan-du-quinquennat),
[Le Monde count via La Libre, 2022](https://www.lalibre.be/international/europe/2022/03/19/lheure-des-comptes-pour-emmanuel-macron-a-t-il-respecte-son-programme-de-2017-5E2DS55HGNFJHF2QRJIA2QCZJI/).
