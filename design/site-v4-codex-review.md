# Public site v4: Codex's design review, taken in full (decision 0042)

- Role: designer (Opus 5.5). Date: 2026-12-12. For: the developer, then one code review.
- Source: `docs/strategy/codex-design-review-2026-12-12.md` (PR 3), decision 0042 point 1 (every change) and point 2
  (acceptance test).
- Builds on `design/site-v3-stitch-fidelity.md`. Each row here **replaces** the v3 row it names. Every v3 row not named
  here stays as it is. Where this file departs from Stitch, the departure is the founder's explicit choice (0042) and
  is limited to the rows marked **departs**.
- `src/site.js` is high-risk (decision 0022). Change only `T` labels, render functions and CSS. `git diff` must show no
  change to `readLedger`, `model`, `checkLabels`, `counts`, `indexJson`, `rulesVersions`, `checkOutDir` or `buildSite`.
  `threeCounts()` keeps its keys and its sums; only the labels change.
- French strings: `NB` = U+00A0 and `NNB` = U+202F, exactly as `src/site.js` uses them today (`NB` before `:` in
  labels, `NNB` in the jury line). A French `?` takes `NB` before it.

---

## 1. Counts: "Reviewed", not "Verified" (replaces v3 H3 labels, H8, H22 sub-lines, P4 sub-line, H14 sub)

| Key in `T` | en | fr |
| --- | --- | --- |
| `cLogged` | Logged (unchanged) | Enregistrées (unchanged) |
| `cVerified` | **Reviewed** | **Examinées** |
| `cToVerify` | **Awaiting review** | **À examiner** |
| `countsNote` (new) | Reviewed: every verdict given, that is Came true, Partly came true, Did not come true and Unverifiable. Awaiting review: Pending and To be assessed. | `Examinées${NB}: tous les verdicts rendus, soit Réalisée, Partiellement réalisée, Non réalisée et Invérifiable. À examiner${NB}: En attente et À évaluer.` |
| `balanceSubTopic` | Left: awaiting review · Right: reviewed. Figures: left / right (by topic). | `Gauche${NB}: à examiner · Droite${NB}: examinées. Chiffres${NB}: gauche / droite (par thème).` |
| `balanceSubCountry` | … (by country). | … (par pays). |
| `balanceSubPerson` | Left: awaiting review · Right: reviewed. Figures: left / right. | `Gauche${NB}: à examiner · Droite${NB}: examinées. Chiffres${NB}: gauche / droite.` |
| `recentSub` | In order of publication. Each item links to its evidence. | Par ordre de publication. Chaque élément renvoie à ses preuves. |

- `countsNote` is a muted `<p class="counts-note">` (17 px, `--ink-2`) directly under the counter strip, on every page
  that shows the counters (Home, Person, Topic). It is the caption 0042 asks for: it says that reviewed includes the
  unverifiable ones, and it answers reader-test question 5.
- The word "verified" / "vérifiées" no longer appears anywhere in the visible text of the site. Test: grep the built
  `en/` and `fr/` pages for `Verified|verified|Vérifi|vérifi` (method text excepted only where it describes the source
  rule, not a count).
- What the counters count does not change (founder's Q1 answer, 2026-12-08).

## 2. Dates (replaces v3 H15, H18 reason line, I4, P12 bottom line, S5 and the chain words of I11)

### 2.1 The one deadline phrase

One helper, `duePhrase(item, lang, short)`, used by the card, the row (closed and open), the item page and the chain.
`short` = `fmtShort` (cards, rows, verdict line), otherwise `fmt`.

| Case (from `claims.deadline`, `claims.deadline_basis`) | en | fr |
| --- | --- | --- |
| `stated` | Due 30 Jun 2026 | Échéance le 30 juin 2026 |
| `inferred` (promises only, schema line 302) | Inferred deadline: end of term, 13 May 2027 | `Échéance déduite${NB}: fin du mandat, 13 mai 2027` |
| no deadline | No deadline stated | Aucune échéance énoncée |

"Due" / "Échéance le" is used **only** for a stated deadline. No other label on the site says "Due" or "Deadline" for an
inferred date. The old keys `deadline`, `deadlineOn`, `deadlineColon`, `deadlineShort`, `dueShort`, `inferred`,
`stated` and the function `deadlineText()` go once nothing uses them.

### 2.2 Where it appears

| Place | Before | After |
| --- | --- | --- |
| Card head date (H15) | `17 Mar 2022` | **Said 17 Mar 2022** / **Déclaré le 17 mars 2022** (`saidOn` with `fmtShort`; the French `saidOn` "Formulée le" becomes "Déclaré le") |
| Card and closed row reason (H18, P10) | summary, or open question, or "Deadline 13 May 2027, stated" | **`{duePhrase} · {reason}`**: the due phrase first, then the summary (settled), the open question (To be assessed), the summary or nothing (Pending, Unverifiable). The reason clamp goes from 2 to **3 lines** so the result is not cut off after the date |
| Open row bottom line (P12) | `Deadline: 13 May 2027 (inferred: end of term) · Published …` | `{duePhrase} · Published 12 Dec 2026` / `{duePhrase} · Date de publication${NB}: 12 déc. 2026` |
| Item page, under the h1 | `, 17 March 2022` inside the h1 | h1 = the name only; directly under it `<p class="said muted">Said 17 March 2022</p>` / `Déclaré le 17 mars 2022` |
| Item page verdict line (I4) | `as of` / `deadline` / `due` / nothing, by verdict | `{duePhrase}` for **every** verdict, Unverifiable included. If the verdict was published on or before a stated deadline (the existing `early` test), add ` · as of {cur.date short}` / ` · au {cur.date short}` |
| Chain step for the deadline (I10, S2, S5) | label "Deadline", detail Stated / Inferred / Passed | label **Due** / **Échéance** with detail Stated / Énoncée (or Passed / Échue); when inferred, label **End of term** / **Fin du mandat**, detail **Inferred** / **Déduite** |
| Chain step for the publication (I11) | Published / Publié | **Verdict** / **Verdict** (shorter; this label overflowed at 320 px) |

An item settled early keeps the original deadline in the phrase. The record has no field for the date the result was
reached (see section 9, F1). Until it has one, the summary gives that date in words.

## 3. Item page (replaces v3 I5 headings, I12 titles, S1 summary)

### 3.1 "Model opinions"

| Key | en | fr |
| --- | --- | --- |
| `juryHeading` | Model opinions | Avis des modèles |
| `juryTally(k, n, v)` | Model opinions: 3 of 4 say Came true | `Avis des modèles${NNB}: 3 sur 4 disent Réalisée` |

The position, logos, model names, vote icons, muted dissent and the "Published on …" line stay as they are (v3 I5, I6,
decision 0040). The `jurySummary` and `howJury` keys still say "AI jury": rename them to the same wording if they
are rendered anywhere; otherwise delete them.

### 3.2 The summary opens with the file, page and figure

- The Summary paragraph starts with a generated lead in 600 ink: **`{evidence[0] name}, {evidence[0].locator}: `** /
  **`{nom}, {emplacement}${NB}: `**, then the summary text. The name carries `lang` of the evidence.
- When the item has no evidence (wording only, Pending without evidence), there is no lead.
- The figure is content: the summary writer's first clause gives the observed figure and its date ("117 of 200
  centres open on 30 June 2026"). This is a rule for the summary prompt, not for the site; the coordinator passes
  it to whoever owns the jury prompt. Existing summaries are not rewritten by the site.
- "What is missing" on To be assessed pages (S1) is unchanged. It already names what is missing.

### 3.3 Short, recognisable evidence names

- Full record layer titles (I12): `Evidence 1` becomes **`Evidence 1 · {name}`** / **`Preuve 1 · {nom}`**. Wraps; no
  ellipsis.
- `{name}` = the source's recorded `title` (in its own language) for now. The record has no short title (section 9,
  F2). Until it does, intake keeps titles as the document gives them; the site never shortens a title by cutting it.
- The chain keeps "Evidence" / "Evidence 2" as its label and the publisher as its detail (narrow columns).

## 4. Home page: records first (departs from Stitch; replaces v3 H2 position, H4 position, H6 position, H14)

### 4.1 Order and markup

DOM order = phone reading order:

```
<div class="page">
  <h1 class="visually-hidden">…</h1>
  <div class="home-grid">
    <div class="recent-head"> h2#h-recent "Recent" / "Récents" + p.muted recentSub </div>
    <ol class="cards" id="cards-first" aria-labelledby="h-recent"> the first card </ol>
    <details class="overview" id="overview">
      <summary>Search, counts and status balance</summary>
      <div class="overview-body"> form.filters · p#shown · counters · p.counts-note · section.balance-sec </div>
    </details>
    <ol class="cards" id="cards-rest" start="2" aria-labelledby="h-recent"> every other card </ol>
  </div>
  <section class="people-sec"> unchanged </section>
</div>
```

- Summary label: **Search, counts and status balance** / **Recherche, décomptes et équilibre des statuts** (`overviewH`).
- Card order: newest first publication first, ties by item id, highest first; a corrected item does not move. This
  is today's `recent` sort; keep it. Nobody chooses which card leads.
- Cards shown without a filter: the first six, as today (1 in `#cards-first`, 5 in `#cards-rest`).
- `views.js`: the card selector becomes `.cards > li` inside `main` (both lists, document order). Filtering works as
  today across both lists. When a filter hides the first card, `#cards-first` is simply empty.

### 4.2 Layout

| Width | Layout |
| --- | --- |
| < 1024 px (phone, tablet) | One column in DOM order: heading, first card, the overview block **closed**, the other cards, people. The `summary` is a full-width row: top and bottom 1 px `--rule`, `min-height: var(--target)`, 600 ink, "+" / "−" sign on the right as `.layer > summary` |
| ≥ 1024 px | `.home-grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); grid-template-areas: "head side" "first side" "rest side"; grid-template-rows: auto auto 1fr; gap: var(--s5) var(--s6); }`. Records take about 2/3, the overview 1/3, `align-self: start`, not sticky. `views.js` sets `overview.open = true` while `matchMedia('(min-width: 1024px)')` matches; CSS hides its `summary` at that width |

Inside the overview (both widths):

- Filters in **one column** (`.overview .filters { grid-template-columns: minmax(0, 1fr); }`), the four fields
  stacked.
- Counters: three in one row, as now, then `counts-note`.
- Status balance: always the stacked row layout (label and ratio, bar under), never the 3 / 7 / 2 desktop row; the
  `@media (min-width: 768px) .brows-ratio` rule must not apply inside `.overview`.
- Group-by buttons: **By topic** / **Par thème** and **By country** / **Par pays** (`byTopic`, `byCountry`).

### 4.3 Cards: one size

- One card component, no featured or larger first card: same width in its list, same type (24 px name, 17 px serif
  quote, 17 px sans foot), same clamps (quote 3 lines; translation 2 + original 2; reason 3).
- `.cards { grid-template-columns: minmax(0, 1fr); grid-auto-rows: 1fr; }` at every width, so cards in one list are
  the same height. The v3 three-column card grid at ≥ 1024 px goes (the records column is too narrow for it).

## 5. Controls (departs from Stitch; replaces v3 G4 for three controls, G10 for controls)

### 5.1 Tokens

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--edge` (back) | **#85827A** | #6A6A67 (unchanged, Stitch) | border of every control whose border identifies it: `.ctl`, `.group-by button`, `.fbtn`, `.chip-btn`, `.chips a`, `input`, `select` |
| `--rule` | #979490 (unchanged) | #6A6A67 | every other line: rules, cards, legend, tables |
| `--target` (back) | 44px | 44px | minimum target of the three controls below and of the overview summary |

Contrast, computed from the hex values: #85827A on page #F7F6F3 = 3.56 : 1, on surface #FFFFFF = 3.84 : 1 (WCAG 1.4.11
asks 3 : 1). Dark #6A6A67 on #161614 was measured at 3.35 : 1 by Codex.

### 5.2 44 px targets

```
.ctl, .back { display: inline-flex; align-items: center; justify-content: center;
              min-height: var(--target); min-width: var(--target); }
.back { padding: 0 var(--s2); margin-left: calc(-1 * var(--s2)); }  /* visible text stays where it is */
.head-brand { align-items: center; }
```

Applies to the language control, the theme control and "← Home" / "← Accueil". The visible look (surface fill,
1 px `--edge`, radius 4, 600 accent) stays. The header row may grow from about 34 to 44 px, and may wrap to two lines
at 320 px; that is accepted.

### 5.3 Labels that overflowed, shortened

| Where | Before | After |
| --- | --- | --- |
| Home group-by | People / Country → Theme · Theme → Country (FR Personne / Pays → Thème · Thème → Pays) | By topic · By country (Par thème · Par pays) |
| Chain, publication step | Published / Publié | Verdict / Verdict |
| Header link (section 7) | Change log → / Journal → | Corrections → |

Fallback for what cannot be shortened (several evidence steps, long publisher names): `.chain .step-l, .chain .step-x
{ overflow-wrap: anywhere; hyphens: auto; }`. Acceptance: at 320 px no built page is wider than the viewport
(`document.documentElement.scrollWidth <= 320`), en and fr, light and dark.

## 6. Smaller text changes

### 6.1 Person: the scope line beside the name (replaces v3 P3)

The scope line moves into the h1 row: `<div class="name-row"><h1>…</h1><p class="scope">…</p></div>`, `display: flex;
flex-wrap: wrap; align-items: baseline; gap: var(--s1) var(--s4)`. On a phone it falls directly under the name; on a
wide screen it sits to its right when it fits. Nothing comes between the name and the scope line; the meta line
("Person · France · 2 items · verdicts as of …") follows. The scope line is ink, 17 px, not muted.

| Key | en | fr |
| --- | --- | --- |
| `coverageDocs`, n > 1 | Covers only these {n} items, from {m} documents ({titles}), not everything {name} has said. | `Ne couvre que ces ${n}${NB}éléments, tirés de ${m}${NB}documents (${titres}), et non tout ce ${elide('que', name)} a dit.` |
| n = 1, m = 1 | Covers only this item, from 1 document ({title}), not everything {name} has said. | `Ne couvre que cet élément, tiré d’un document (${titre}), et non tout ce ${elide('que', name)} a dit.` |
| n > 1, m = 1 | … these {n} items, from 1 document ({title}) … | … `ces ${n}${NB}éléments, tirés d’un document (${titre})` … |

### 6.2 Topic: what the bar length means (replaces the T4 sub-line)

`countsOrderShort` becomes: **Bar length = number of items. Order of counts: {labels}.** /
**`Longueur de la barre = nombre d’éléments. Ordre${NB}: {labels}.`** Order by name stays the default; no "best" wording.

### 6.3 Method: contents as reader questions (replaces v3 M2, M3 text)

The contents entries **and** the section headings change together, in `design/mockups/method.{en,fr}.html` (the
method page's source). Anchors (`id`) do not change, so existing links keep working.

| # | id (en / fr) | en | fr |
| --- | --- | --- | --- |
| 1 | recorded / recensement | What gets recorded? | `Qu’est-ce qui est enregistré${NB}?` |
| 2 | verifiability / verifiabilite | Can every statement be checked? | `Toute déclaration peut-elle être vérifiée${NB}?` |
| 3 | deadlines / echeances | When is a promise or prediction due? | `Quand une promesse ou une prévision arrive-t-elle à échéance${NB}?` |
| 4 | verdicts / verdicts | What does each verdict mean? | `Que signifie chaque verdict${NB}?` |
| 5 | sources / preuves | What counts as evidence? | `Qu’est-ce qui compte comme preuve${NB}?` |
| 6 | archive / copies | What if a source disappears? | `Et si une source disparaît${NB}?` |
| 7 | jury / jury | Who decides a verdict? | `Qui décide d’un verdict${NB}?` |
| 8 | corrections / corrections-retraits | How are errors corrected? | `Comment les erreurs sont-elles corrigées${NB}?` |
| 9 | versions / versions | Has this method changed? | `Cette méthode a-t-elle changé${NB}?` |

In the same file, section 3, the English quote "Deadline inferred: end of term" becomes "Inferred deadline: end of
term" (the French already says « Échéance déduite : fin du mandat »). The stylesheet numbering ("1. …") stays.

## 7. One name for Journal / Corrections (replaces v3 G6)

- The header link reads **Corrections →** on every page, both languages. The page's h1 is already "Corrections".
- Remove the `log` option from `shell()` and the `changeLog` key. "Corrections →" on the withdrawn page (W4) stays.

## 8. What stays as in Stitch

Everything not named above, in particular:

- Paper, ink, accent and the six verdict colours and patterns, both themes; `--rule` #979490 / #6A6A67 for lines.
- Type sizes (17 / 24), serif for spoken words only, system sans; no web font.
- The counter strip look (accent left rule, accent number), the legend in two groups between rules, the balance bars
  and ratios (H9–H13, H22 grouping).
- Card anatomy (name, accent-ruled quote, tag, type line, reason), rows, groups and open panels on Person and Topic.
- Header structure (wordmark, back link, language, theme, date line), the quiet footer and its Method link.
- Item page order and look: meta line, quote block, chip, model block, "Based on, in date order" as a horizontal
  chain, Full record accordions (first open), rules box, history lines.
- Withdrawn, Corrections and Language choice pages; the Method arrangement apart from the headings in 6.3.

## 9. Fields the design needs that the record does not have (not changed; raised)

- **F1. Date the result was reached.** For an early "Came true" the review asks for the date achieved and the
  original deadline. The record has `deadline` and the publication date only. Until a field exists, the summary
  states the date in words.
- **F2. Short title of a source.** `sources.title` is the document's own title, sometimes long (Légifrance law
  titles). An optional short title, written at intake, would give the "short, recognisable names" 0042 asks for
  without cutting the record. Until then the full title is shown.

Both are for the coordinator and the founder to decide; this spec works without them.

## 10. Work list for the developer

1. `site.css`: `--edge` and `--target` back (5.1); `.ctl`, `.back` targets (5.2); `.home-grid`, `.overview`, its
   summary, the one-column cards with `grid-auto-rows: 1fr` (4.2, 4.3); `.counts-note`; reason clamp 3; `.name-row`;
   chain wrap fallback (5.3).
2. `T.en` and `T.fr`: every string in sections 1, 2, 3, 4, 5.3, 6.1, 6.2, 7, as written here.
3. `duePhrase()` and its use in `reasonLine()`, `rowBody()`, `claimPage()` verdict line and chain (2.2).
4. `homePage()`: the markup of 4.1. `shell()`: drop `log` (7).
5. `claimPage()`: h1 name only plus the said line; summary lead (3.2); layer titles (3.3); jury labels (3.1).
6. `subjectPage()`: name row (6.1). `topicPage()`: sub-line (6.2).
7. `design/mockups/method.{en,fr}.html`: headings and contents (6.3).
8. `views.js`: card selector (4.1); open the overview at ≥ 1024 px (4.2).
9. Tests, each naming a row here: the strings of sections 1–7; no "verified" in the built pages; `duePhrase` for
   stated, inferred and none; the home DOM order (first card before `#overview`); every page at 320 px no wider than
   the viewport; the three header controls at least 44 × 44 px; `--edge` light = #85827A.

## 11. Acceptance: the five-second reader test (0042 point 2)

This replaces pixel matching for these changes. Automated checks (section 10, step 9) must pass first; the reader
test is the one step a machine cannot do (principle 7).

**Material.** A local build from the real database, items the founder has already confirmed only, shown on the
founder's own device. Nothing is deployed for the test. Pages: Home and one item page, each in French and English.
Two builds swap the first card: one where it is "Came true" and one where it is "Did not come true", one person with a
short quote and one with a long one. Phone (390 px) for half the readers, desktop (1440 px) for the other half.

**Readers.** At least 5 French and 5 English readers who have not seen the site and are not on the team.

**Procedure, per reader and page.** Show the page for 5 seconds, hide it, ask the questions below in the reader's
language, write down the answers word for word. Then show the item page again and time how long the reader takes to
point at the original document (Full record, first evidence).

| # | en | fr | Correct when |
| --- | --- | --- | --- |
| 1 | Who is this about? | De qui s’agit-il ? | names the person on the first card / the item |
| 2 | What did they say? | Qu’a dit cette personne ? | gives the gist of the quote |
| 3 | By when was it due? | Pour quand était-ce prévu ? | gives the deadline, or says there was none / it was inferred, as the page does |
| 4 | What happened? | Que s’est-il passé ? | gives the verdict, in any words that match it |
| 5 | (Home only) The page said "5 Reviewed". Does that mean 5 came true? | (Accueil) La page indiquait « 5 Examinées ». Cela veut-il dire que 5 se sont réalisées ? | says no, or "not necessarily" |
| 6 | (Item, page visible) Where would you check this? Show me. | (Fiche, page visible) Où vérifieriez-vous cela ? Montrez-moi. | points at the first evidence within 30 seconds |

**Pass.** Per language and page, at least 4 of 5 readers correct on each of questions 1, 3, 4 and 5, and 6 within
30 seconds. Results go in a short note under `docs/log/`, with the answers, the build used and the widths.

**If it fails.** Change wording or order only, then test once more with new readers. If the same question fails a
second time, stop and write a step-back note (principle 4, `team/templates/step-back.md`) before any further change.

---

## Principles this rests on

- **1 (a good question):** "Reviewed" is defined next to the count, so an Unverifiable or To be assessed item is not
  read as a success; "No deadline stated" and "Inferred deadline" say what is not known instead of hiding it.
- **2 (no source, no record):** the summary opens with the file and page; evidence layers carry the document's name.
  No title is cut and no date is invented where the record has none (section 9).
- **3 (one ruler):** one due phrase, one card size and publication order for every person; the first card is never
  chosen; "Came true" and "Did not come true" keep the same weight.
- **5 (keep it simple):** one helper for every date, one name for one page, no new colour or type size; the three-column
  card grid and two labels are cut.
- **6 (backbone):** the objections below are stated before the work.
- **7 (automate):** overflow, target size, contrast and strings are tests; people only do the reader test.

## Objections and risks

1. **Home order conflicts with the roadmap.** Roadmap step 1 (0041) says "Home page leads with settled items, not
   'pending', with one 'what evidence is still missing' example beside them". 0042 says publication order, all cards
   the same. This spec follows 0042, the later decision. The roadmap line should be changed or dropped by the
   coordinator; otherwise the developer gets two instructions.
2. **"Awaiting review" for To be assessed.** A To be assessed item has been looked at: it is due and stuck. "Awaiting
   review" may suggest nobody has looked. The definition is the founder's (Q1, 2026-12-08) and is not changed here;
   the reader test will show whether it misleads.
3. **The counters move off the phone's first screen** and into a closed block. Reader-test question 5 tests the
   counts on Home; on a phone the reader may not see them in 5 seconds. Then question 5 is asked after opening the
   block, and that is recorded.
4. **One publication batch can fill the first screen with one person** (Codex said so). Publication order is still
   the right rule (no editorial choice), but a large batch on one person will look like a feature. Not solved here.
5. **Cards are equal height only within a list.** The first card is in its own list and can differ from the others
   by a line or two. Making them identical would need a fixed card height that clips content; not done.
6. **Short evidence names and the early-result date need fields** (section 9). Without them, 3.3 shows long titles
   and early results show the deadline only.
7. **Summary lead may repeat the summary.** Existing summaries often name their source. The generated lead plus such a
   summary reads "INSEE, p. 12: According to INSEE…" until the summary rule is applied to new verdicts.
8. **Reader test costs founder time** (finding ten readers, about 5 minutes each). It does not fit inside the 3 hours
   a week of roadmap F2 in the same week as a desk session; schedule it.
9. **"Bar length = number of items"** uses "items", the site's word, not "records" as 0042 phrases it. One word for one
   thing across the site.
10. **Not taken from Codex, because 0042 does not list them:** "Recorded" for Logged; the item page two-row
    "promised / recorded" table; the right-hand source column on the item page; the method's worked example; a note
    when the final verdict differs from the model votes. Each is a possible later change.

## Not done and not verified

- No page was built or rendered for this spec; the developer's tests are the first check.
- The contrast figures for #85827A were computed by hand from the hex values; the dark figure is Codex's.
- The `summary { display: none }` inside an open `details` at ≥ 1024 px must be checked in Chromium, Firefox and
  Safari; if one shows a default "Details" marker, keep the summary visible as the block's heading instead.
- No design-plugin critique, accessibility review or UX-writing check was run on these strings.
