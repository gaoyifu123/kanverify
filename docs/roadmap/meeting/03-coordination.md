# 03. Coordination position: capacity, streams, gates (roadmap meeting, 2026-12-11)

- **By:** coordinator (Opus 5.5). Read-only measurements from `data/kanverify.db` on 2026-12-11, evening.
- **Basis:** principles 5 (cut), 7 (founder does only what machines cannot), 2, 3, 8; decisions 0013, 0017–0023,
  0026, 0027, 0036; `team/run/pipeline.md`; board of 2026-12-11 17:29.

## 1. Honest capacity

### What the database shows

| Measure | Fact |
| --- | --- |
| Claims | 252: 183 extracted from two manifestos on 24–25 Nov, 7 more up to 8 Dec, **none from 26 Nov to 10 Dec**, 62 on 11 Dec |
| Items live in the ledger | **93 distinct items** (132 confirmations: some items were confirmed again after re-votes). The brief's "about 140" counts confirmations, not items |
| Live verdict mix | 61 pending, 25 came true, 6 did not, 1 partly |
| Desk sessions | 3 in two weeks: 8 Dec (48 items), 10 Dec (77), 11 Dec (6, plus 19 claims accepted). Desk timer total: about 20 minutes. The timer counts per-item time only; real sessions took longer |
| Jury | 454 votes on 101 claims, 3 jurors |
| Commits | 91 since 27 Nov |

Intake and publication come in **bursts**, not as a steady flow. There is no stable weekly rate yet. One day of
research gave 62 claims. One evening at the desk gave 77 verdicts. In between, days went to rules, code and reviews.

### What falls due (deadline on or before 30 June 2027)

| When | Measurable | Vague or hedged | Already published |
| --- | --- | --- | --- |
| Already past | 20 (13 predictions, 7 promises) | 3 | 8 |
| 31 Dec 2026 | 9 | 1 | 0 |

The ten due on 31 Dec: Li Qiang ×5, Wang Yi, Merz, Takaichi, Zhao Leji and Musk (Starship).

| When | Measurable | Vague or hedged | Already published |
| --- | --- | --- | --- |
| Jan, Feb, Jun 2027 | 0 | 0 | — |
| Mar–Apr 2027 | 2 (Davidson on Taiwan, Healey) | 0 | 0 |
| **13 May 2027** (end of Macron's term) | **75** | **72** | 66, nearly all as "pending" |

Two facts matter for the roadmap:

- The 31 Dec items cannot be judged in January. China's full-year statistics come out in mid-January, and the
  verdict on "around 5%" waits for the National Bureau of Statistics release and the March work report. Their real
  checking window is **February to March 2027**.
- **May 2027 is a cliff.** 75 published "pending" verdicts must be judged again within weeks, during and just after
  the French presidential election. That is the project's biggest moment and its biggest workload in one month.

### Sustainable weekly load (my estimate, to be measured from January)

| Resource | Per week | Where it breaks |
| --- | --- | --- |
| Agents (Sonnet fetch and cut, CLI votes) | 1–2 batches of 20–25 packs, so **25–40 new verdicts** | Claude subscription usage (0018). Fable ran out on 10 Dec. Sites that block automated reading (kremlin.ru, cbo.gov, pib.gov.in) need a person |
| Founder: Mistral paste | 1 paste per batch, about 15 minutes of waiting in Le Chat | Scales linearly with batches. Two batches a week is the ceiling |
| Founder: desk | 20–40 minutes per batch (unanimous in one click, splits one by one) | Splits. P1 split 6 of 12, because hedged predictions split the jury more than manifesto promises do |
| Founder: decisions | 2–4 cards a week | 11 Dec produced 5 decisions (0032–0036) in one day. That pace cannot continue alongside the desk |
| Coordinator | 1 conversation per 2–3 days, then a handoff | Context length. Every handoff costs a re-read |

**Proposed founder budget: 3 hours a week**: two desk sessions, two pastes and one decision slot. Anything that
needs more goes on the cut list, not onto his evenings.

## 2. Work streams for six months

| Stream | Position |
| --- | --- |
| **Launch, about 23 Dec** | Realistic as a **quiet launch**: 93 items are ready, against a checkpoint threshold of 50. Gaps: (a) no written launch checklist exists (the board card from 5 Dec is still "todo"); (b) 0021's phase-1 note on the methodology page and the site line "vague statements are kept and counted in phase 2" are **not written** (Fable review needed); (c) the hosting choice and the deploy word; (d) the lawyer question (board); (e) the 0032 step-aside branch is not merged; (f) 61 of 93 items read "pending", so the home page should lead with what is settled |
| **Phase 2: vague items (0021)** | 72 vague and hedged Macron items fall due in May. Do the phase-2 count per speech/article **before May**, so the term-end page can say "N checkable, M not" |
| **144 people, predictions > promises** | 50 subjects today. The founder chose all 144 slots, but filling them is research-bound (pass 2 found 40 empty slots). Target: **~10 new claims a week, at least 6 of them predictions**, chosen by deadline (soonest due first). 144 people is a six-month horizon, not a January one |
| **Deadline watch** | A program, not a person: a weekly list of items due or past due, built from `claims.deadline`. February–March: the Chinese and Japanese 2026 targets. April–June: the Macron term-end batch, in 3–4 batches of 20–25 |
| **Site** | Already built: item, person and topic pages. To add: a public roadmap page (the short version from this meeting) and one Macron term-end page. No new features before May |
| **Chinese** | Phase 3. A third language triples translation and checks. Not before the Macron term-end batch is published |
| **Reader submissions** | Phase 3, as decided. Before opening: the judges' file access (0013) and the subscription terms (a reader-triggered vote must use the API). Not in this window except as a design note |
| **Backup (0020)** | Done by script; last run 7 Dec. Make it weekly and show "last backup" on the board. The optional USB copy removes the single-vendor dependence |
| **AI-coding rollout (0019)** | Rule map step 1 done (first pass); steps 3–6 not done. Do them in the quiet weeks of January, one step a week |
| **Costs (0018)** | No running cost table exists. Add one board line with the monthly total (subscriptions, domain, hosting) |
| **Independence (principle 8)** | Correction to the brief: **the AI interface layer is built** (`src/ai/index.js`, four vendors, board "done"); only the PRINCIPLES.md table row is stale, and only the founder can edit it. The real exposure: two of three jurors run on consumer subscriptions, and every builder agent is Claude. Codex code review (0022) is decided but not designed |

## 3. Gates (each with what is cut if it is missed)

| Date | Gate | If missed, cut |
| --- | --- | --- |
| 15 Dec | Launch checklist written and green, except the deploy itself | Launch moves to 6 Jan; no new people until it passes |
| ~23 Dec | Founder's word to deploy | Stay local; no roadmap page |
| 31 Jan | 2 batches a week sustained for 3 weeks, founder ≤3 h/week (desk timer + log) | Drop to 1 batch a week; 144 people becomes 48 (one office-holder per region per theme) |
| 28 Feb | Phase-2 count done for the Macron programme | The term-end page shows measurable items only, with a line saying the rest are counted later |
| 31 Mar | Due 2026 targets judged; term-end packs pre-cut (evidence to date) | Chinese and reader submissions leave the six-month plan |
| 15 Apr | Term-end dry run: 20 Macron items re-voted end to end | Term-end batch limited to items with official data; others shown "to be assessed" with the open question (principle 1) |
| 30 Jun | 75 term-end verdicts published | Nothing else starts until they are |

## 4. Who does what

**Founder only** (one copyable block each, never files to create, rename or drag):
1. One Mistral paste per batch, then "done".
2. Desk session per batch: one click for unanimous items, splits one by one.
3. Decisions on the board: at most 2–4 a week, each with a recommendation.
4. Deploy word; hosting/domain registration and payment, done by him.
5. Edits to PRINCIPLES.md and CLAUDE.md (the stale interface-layer row; the Google Drive exception of 0020).
6. Lawyer question (one email he sends himself).

**Agents:** research and intake (web researcher, Sonnet); fetch and cut (Sonnet); votes, tally, translations
(programs); deadline list (program); site pages (designer, then developer); reviews (Codex/Opus; Fable only where
the public record changes); board and logs (coordinator); social copy (communication agent; nothing posted
without his word).

## 5. Decisions for the founder

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| D1 | Launch form | A: quiet launch ~23 Dec, no promotion. B: wait for the term-end. C: launch with promotion | **A.** It starts the reader count. B wastes five months; C is blocked by the lawyer question |
| D2 | Founder time budget | 2 h / 3 h / 5 h a week | **3 h**, measured by the desk timer |
| D3 | People pace | A: all 144 by June. B: 48 first, then grow. C: deadline-led (people whose claims fall due soonest) | **C**, which keeps predictions above promises and gives results within the window |
| D4 | Macron term-end | A: one dedicated batch, April–June. B: re-judge as data arrives | **A**, with a dry run by 15 April |
| D5 | Chinese | A: phase 3 after June. B: item pages only from March | **A** |
| D6 | Mistral by hand | A: keep it. B: Mistral API (paid, small) from the term-end batch | **A until April**, then decide on measured paste time |

## 6. Dissent and risks

- **"Predictions > promises" and "launch soon" pull apart.** Most predictions fall due after 2027, so they give
  "pending" pages, not results. Only the 13 past-due predictions give verdicts now. If the communication plan
  promises a stream of settled predictions, it promises something the data cannot deliver before mid-2027.
- **0033 versus the French election.** Candidates' promises are excluded, so in April 2027 we cover the outgoing
  president's record and nothing the candidates promise. That is consistent (principle 3), but the site must say why,
  or it looks like a choice of sides.
- **The May cliff falls on one person.** 75 re-judgements plus the phase-2 count, at election time, with a single
  reviewer. If he is unavailable for two weeks in May, the gate fails. Pre-cutting packs in March is the only buffer.
- **Hedged predictions split the jury** (half of P1). More predictions means more one-by-one desk work, not less.
  Measure the split rate before scaling (0036's own risk).
- **Quality checks waived for speed.** The PDF-open act is gone (0027); no second transcription check exists. One
  garbled figure under a real name can cost more than every hook gains. I recommend the automatic second
  transcription (0027 option B) before the term-end batch.
- **The subscription route is fragile.** Claude and Codex judges run on personal plans whose terms fit only our own
  use; a policy or limit change stops the jury. The API adapters exist; keep a costed fallback ready.
- **Bursty work hides the real rate.** My weekly figures are estimates from three desk sessions, not a trend. The
  31 January gate exists to replace them with measurements.
- **Six-month roadmaps invite promises.** The public version should list gates and what we already do, never dates
  for Chinese, donations or submissions.
