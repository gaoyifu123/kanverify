# KANVERIFY: UI design brief for Google Stitch

- **For:** whoever designs the KANVERIFY screens in Google Stitch (stitch.withgoogle.com).
- **From:** the KANVERIFY founder. Written on 2026-11-30 from the project's frozen MVP design spec (`design/DESIGN.md`,
  `ia.md`, `tokens.md`, `components.md`, `review-desk.md`).
- **How to use this file:**
  1. Parts 1–7 are for the person, not for Stitch: read them once. Do not paste them into Stitch whole; Prompt 0
     already sums them up.
  2. Start a Stitch project, choose **Web**, and paste **Prompt 0 (project context)** from Part 8 first.
  3. Then paste **Part 7 (sample data)** as it is, with the line "Use only this sample data in every screen."
  4. Paste one screen prompt at a time.
  5. When a screen breaks a rule, paste that rule from Part 2 or Part 4 as a correction, e.g. "Fix this: no green or
     red, no ticks" followed by the rule's text.
  6. Design every screen at **375 px (phone) first**, then at **1440 px (desktop)**, each in **light and dark** theme.
  7. Send back the deliverables listed in Part 9.

## Update 2026-12-06: read this first

Founder decisions since this brief was written change what the site shows at launch. Where this box and the parts
below disagree, this box wins.

1. **Launch: around 23 December 2026, France and the United States.**
2. **Phase 1 shows only checkable promises.**
   - Five verdicts appear at launch: Pending, To be assessed, Came true, Partly came true, Did not come true.
   - **"Unverifiable" items and predictions come in phase 2.** Still draw them (item state (d), the "Prediction"
     label), because the design must hold them later.
   - Every screen must also look right with **Unverifiable 0** and **no predictions**: the counts still show all six
     verdicts, zeros included (Part 2, rule 1).
   - Add one quiet line on the Home and Method pages: *"Vague statements are kept and will be counted in a later
     phase."* / « Les déclarations trop vagues sont conservées et seront comptées dans une phase ultérieure. »
3. **Same family as the review desk** designed in Stitch on 6 December: same tokens, same verdict hues and
   patterns, same calm book-like feel. The site is public, mobile-first and in two languages; the desk is private
   and desktop-only.
4. **The AI jury: two to four models, each from a different company.** Today there are two (Anthropic, OpenAI).
   The founder asked for a 4-model jury in the desk mockups (adding Google and Mistral); the final number is not
   decided yet.
   - The jury line and the jury table must work for 2, 3 or 4 votes.
   - Draw two in the sample data, and one variant of the item page with four votes, 3 : 1.
5. **Fonts and code.** Stitch previews may use Tailwind and Google Fonts. The real site loads nothing from other
   servers and is rebuilt by hand in plain CSS with system fonts (Part 2, rule 10), so do not rely on a web font
   for the look.
6. **Order of work if time is short:**
   1. Prompt 0 (context);
   2. Prompt 1, Home (the main page);
   3. Prompt 4, Item page;
   4. Prompt 2, Person page;
   5. the rest.

---

All sample content in this file is **fictional**. Use only the fictional people, quotes and documents in Part 7. Never put a real
politician's name next to a verdict in a mockup: a mockup showing a real person with "Did not come true" could be
read as a published judgement, and we publish nothing that has not been checked and confirmed.

---

## Part 1. What KANVERIFY is

KANVERIFY is a public chronicle. It records what public figures, parties and governments said would happen,
promises and predictions alike. When the deadline comes, it checks the outcome against original documents: laws,
official statistics, budgets, court decisions and parliamentary records. The site is in **French and English**.

Every item on the site shows four things:

- **who** said it, **when**, and **where** (a programme, a speech, an interview);
- **the exact words**, in the original language, with a translation when needed;
- **a verdict**, one of six (Part 3);
- **what the verdict is based on**: a dated chain of documents, with nothing hidden.

**Readers:** curious citizens, journalists, students and researchers, mostly French- and English-speaking, often
on a phone.

**One sentence for the feel:** *a calm history book, not a newspaper and not a scoreboard.*

---

## Part 2. Rules that are never broken (please read twice)

These come from the project's founding principles. A design that breaks one of them cannot be used, however good
it looks.

1. **No scores, ever.** No percentages, grades, meters, gauges, rankings, "best/worst", "truth-o-meter" or
   thermometers. Only **counts** ("12 items: 3 came true, 2 pending, …"), and every count always shows all six
   verdicts, zeros included. The person page states it in words: *"These are counts, not a score."*
2. **No good/bad colours.** No green and no red. No traffic lights, ticks (✓), crosses (✗) or warning signs. The
   six verdicts each have a **muted hue of similar lightness** plus a **line pattern** (Part 4). Colour is never the
   only cue: the pattern and the written label are always there.
3. **Equal weight for all six verdicts.** One chip style for all six, so no verdict looks more important or louder
   than another.
4. **A verdict never appears without its reason.** Next to every verdict chip, on cards, rows and pages, there are
   two lines of its summary. For "To be assessed", the line is "What is missing: …".
5. **Their words versus our words.** A quote (someone's actual words) is set in a **serif** typeface. Everything we
   write is set in a **sans-serif** typeface, including translations. When a quote was said in another language, show our
   **translation first** (sans, labelled "Translation") and **the original directly underneath** (serif, labelled
   "Original (French)"). The original is never hidden, collapsed or greyed out.
6. **No pictures of people.** No portraits, party colours, party logos, flags, mascots, stock photos, hero
   banners, carousels, pop-ups or share images.
7. **Neutral order.** Lists of people are sorted by name or by number of items, never by "performance".
8. **Words describe outcomes, never motives.** No exclamation marks, rhetorical questions, irony or adjectives
   such as "broken", "betrayed" or "kept!".
9. **Two layers.** The first screen is short. Details are one tap deeper (rows that open in place, collapsible
   sections). Nothing is cut, only moved deeper. A tap never opens more than about one phone screen of text.
10. **No web fonts and no third-party assets.** The real site uses the system font stacks (Part 4) and loads nothing
    from other servers. Stitch may preview with similar fonts; name the stacks in your notes.

---

## Part 3. Words used on the site

### The six verdicts, always in this order

| # | English | Français | What the item shows |
| --- | --- | --- | --- |
| 1 | Unverifiable | Invérifiable | why: the wording is too vague, or a condition never arose |
| 2 | Pending | En attente | the deadline; no summary needed |
| 3 | To be assessed | À évaluer | summary plus **"What is missing / Ce qui manque"**, never collapsed |
| 4 | Came true | Réalisée | summary; the criteria were met in full |
| 5 | Partly came true | Partiellement réalisée | summary with the figures: what was promised, what the documents show |
| 6 | Did not come true | Non réalisée | summary; only after the deadline, or after a public reversal by the speaker |

### Other labels

- **Item types:** Promise / Promesse; Prediction / Prévision. Shown as a quiet text label and used as a filter.
- **An entry is an "item" / « fiche ».** Never call it "statement".
- **Topics (20):** Economy, Tax, Employment and work, Health, Education and research, Environment, Energy, Defence,
  Internal security, Justice, Immigration and asylum, Foreign and European affairs, Institutions and public life,
  Social protection, Housing, Transport, Agriculture and fisheries, Digital, Culture media and sport, Other topics.
- **Kinds of evidence:** Law, Official gazette, Official statistics, Budget document, Parliamentary record, Court
  decision, Public audit report, Official document, News report, Study with published data, Public reversal by
  the speaker.
- **Deadlines say whose they are:** "Deadline stated in the promise" or "Deadline inferred: end of term".
- **Dates:** "22 November 2026" / « 22 novembre 2026 » (« 1er » for the first of the month). French text has a space
  before `: ; ? !` and inside « ».
- **French text is about 20–30% longer than English.** Every screen must also work with the French text.

---

## Part 4. Visual system

### Type: two sizes, two weights (the founder's explicit request: "too many sizes and weights is tiring")

| Use | Size | Weight | Family |
| --- | --- | --- | --- |
| Everything: body, labels, buttons, chips, table cells, chart text | 17 px | 400 regular, 600 for headings and chips | sans: system UI stack (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`) |
| Page title (h1) and the timeline year only | 24 px | 600 | serif: system serif stack (`Charter, Georgia, Cambria, serif`) |
| Quotes (someone's own words) and their document titles | 17 px | 400 | serif |
| SHA-256 fingerprints and model ids only | 0.94 em | 400 | monospace |

There is **no small text size**. Secondary information is shown in the secondary ink colour, never in smaller type.
Line height is 1.55 (1.25 for 24 px).

### Colour

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| page background | #F7F6F3 (warm paper) | #171716 | page |
| surface | #FFFFFF | #1F1F1D | cards, rows, controls |
| ink | #1C1C1A | #E8E6E1 | text, chart outlines |
| ink-2 | #4A4945 | #BDBAB3 | secondary text |
| rule | #DCD9D2 | #353430 | separators |
| edge | #85827A | #7F7C75 | borders of chips, controls, quotes |
| tint | #EEECE7 | #272725 | chip fill, hover, notices |
| accent | #1D4F7A (ink blue) | #9CC2E5 | links, focus ring, selected state; the only accent |

### Verdict hues and patterns

Each verdict has a pattern of 8 × 8 px tiles with 1.3 px strokes in the ink colour, on its hue. Every shape has a
1 px ink outline. The verdict chip uses the same pattern as a small square icon (0.8 em) before its label, on a
50% wash of the hue.

| Verdict | Hue, light | Hue, dark | Pattern |
| --- | --- | --- | --- |
| Unverifiable | #D8D4CA stone | #47453F | horizontal lines "—" |
| Pending | #F1EFEA paper | #262624 | blank (empty square) |
| To be assessed | #E9D7A6 ochre | #5A4E2C | dots |
| Came true | #ABC7E3 blue | #2F4964 | diagonal "/" |
| Partly came true | #C8BFE2 lavender | #474063 | vertical "\|" |
| Did not come true | #DBC2B0 clay | #5A4537 | diagonal "\\" (mirror of "/") |

### Shape and space

- Space scale: 4, 8, 12, 16, 24, 32, 48 px.
- Corner radius: 3 px on chips and controls, 8 px on cards and rows. Rows and cards are **white cards on the warm paper
  background**.
- Running text is at most **44rem (≈ 700 px)** wide, even on wide screens.
- Touch targets are at least 44 px.
- **No motion, no shadows beyond a hairline, no gradients, no icons**, except the verdict pattern squares.

### Layout

- **375 px:** one column.
- **1024 px:** two columns: a side column of 26rem for filters and counts, and the main column. On the item page,
  the summary and the detail sit side by side. Cards show in 2 columns.
- **1440 px:** content up to 84rem wide; cards in 3 columns; item lists in 2 columns.

### Accessibility (WCAG 2.2 AA)

- Text contrast at least 4.5:1 in both themes; UI edges and chart strokes at least 3:1.
- Visible focus ring in the accent colour.
- Every chart also shows its counts as text.
- Pages are usable at 320 px width and at 200% zoom.

---

## Part 5. Screens

**Header (all pages):** "KANVERIFY" wordmark as plain text, and links to People, Topics and Method. On the right, a
language switch (FR | EN) and a light/dark theme button. **Footer:** method link, corrections link, the corrections
email, and the line "Every verdict is confirmed by a person." Nothing else: no newsletter or social links.

### S1. Home `/en/`

**Purpose:** show at a glance that this is a dated chronicle, and let the reader start browsing.

**Content, in this order:**

1. **Tagline:** "A chronicle of public promises and predictions, checked against original documents."
2. **Timeline of the current year.** This is the site's identity.
   - A horizontal line with months and items placed as dots by deadline (or by date said, through a toggle).
   - Above it, the year in large serif type, with arrows to move between years.
   - Filters sit in one collapsed row: "Period · Placed by: deadline / date said · Type: all / promises / predictions".
   - On a phone, the timeline can turn vertical.
3. **Cards** for the items in the selected period. Each card shows:
   - the person's name and the date;
   - the quote (serif, at most 3 lines, translation first when needed);
   - the verdict chip and the type label;
   - two lines of the summary.

   Tapping a card opens the item.
4. **People and parties:** an alphabetical list of name, kind (Person / Party / Government), country and item count.

**Not on this page:** methodology, "latest", "featured", statistics or counts in big numbers.

### S2. Person `/en/subject/12-jeanne-moreau/`

**Purpose:** everything recorded for one person, without turning it into a score.

1. **Name** (h1, serif 24 px), then one line: "Person · France · 18 items · verdicts as of 29 November 2026".
2. **Coverage sentence:** "These 18 items come from 3 documents, listed below with the items taken from each.
   Anything Jeanne Moreau said outside these documents is not recorded here."
3. **Donut chart and legend.**
   - The donut shows the six verdicts with their patterns and hues, and the count written on or beside every sector.
   - The legend lists all six verdicts in the fixed order, each with its count, zeros included.
   - Under it, the sentence "These are counts, not a score."
   - Every count is also a filter: tapping "Came true 4" filters the list below.
4. **Topics:** chips with a label and a count, also used as filters.
5. **Items, grouped by where they were said.**
   - Each group heading shows the document title (serif, it is their document), kind · date · speaker's role, and
     the group's six counts.
   - Inside each group, rows (component C2).
6. **Detail layer:** a period filter, collapsed.

### S3. Topic `/en/topic/health/`

**Purpose:** compare everyone on one subject, side by side, on the same scale, without ranking.

1. Topic selector: 20 topics, each with its count. A country filter. Order: by name / by number of items.
2. **One horizontal patterned bar per person**, all on one shared scale (the longest bar is the person with the most items), split
   into six patterned segments. The six counts are written next to it as text. People with no items in this topic
   are named in one line.
3. Detail layer: the same counts as a table (six columns, zeros shown), and a period filter.
4. **Item list:** rows (component C2) showing the person's name and the topic.

### S4. Item `/en/claim/341/`: the most important screen

**Summary layer (top to bottom):**

1. Small line: "Item 341 · Promise · Health" (the topic is a link).
2. Heading: person's name (link) and the date said.
3. **The quote:** in a serif block with a left rule in the edge colour. If it was said in another language,
   show the translation first (sans, labelled "Translation"), then the original (serif, labelled "Original (French)").
4. **Verdict chip.**
5. **Jury line:** one plain sentence of body text. Example: "Confirmed by a person on 23 November 2026. AI jury:
   Anthropic: Came true · OpenAI: Came true. How it was decided · How the jury works".
6. **Summary:** one or two sentences, outcome and figures first.
7. Only for "To be assessed": a heading **"What is missing"** and its text, always open.
8. **"Based on, in date order":** a vertical dated chain, like a small timeline:
   - Said, in the Platform, p. 12
   - each evidence document: title, kind, and publisher
   - Deadline: stated in the promise, or inferred as the end of term
   - Confirmed by a person
9. **"Rules applied, version 12":** one plain-language line per rule, each with its id as a link.

**Detail layer ("Full record")**, one collapsible section each, in this order:

- Evidence 1…n: the excerpt, title, locator, URL, retrieval date, SHA-256.
- Where it was said.
- Criteria.
- How this was decided: a jury table of company, model and verdict.
- History of every published version.

On 1024 px and wider, the summary layer and the detail layer sit side by side.
At the end of the page: "Request a correction" (an email link).

**States to draw:**

- (a) Came true, said in English, on the English site.
- (b) Partly came true, said in French, on the English site (translation plus original).
- (c) To be assessed, with "What is missing".
- (d) Unverifiable: a vague promise. The chain shows "The wording itself · Vague · no deadline".
- (e) Pending.
- (f) Withdrawn item: only "This item was withdrawn", the date, the reason and a link to Corrections. Nothing else.

### S5. Method `/en/method/`

A long-read page: how items are chosen, what counts as evidence, the six verdicts with their patterns, how the AI
jury works and that a person confirms every verdict, corrections and independence. Running text of at most 44rem,
with a simple contents list. Calm and readable, like a book chapter.

### S6. Corrections `/en/corrections/`

A plain list, newest first. Each entry shows the date, the item (as a link), and either "verdict before → verdict after" or
"Withdrawn" with the note. The correction email address is at the end.

### S7. Language choice `/`

The KANVERIFY wordmark, one line in each language, and two large links: Français and English. No redirect, no
cookie banner.

### S8 (optional, private tool). Review desk

A local page used only by the founder to confirm items quickly with the keyboard. It is **not public**. Design it
only if asked. It is a dense, keyboard-first screen with two queues:

- **A Candidates:** accept or reject extracted quotes.
- **B Verdicts:** confirm a verdict with its evidence.

It shows one item per screen, has a key legend (A accept, R reject, C confirm, Z undo, S skip), a time-per-item
counter, and a 5-second undo bar. The same tokens apply, but density is allowed here.

---

## Part 6. Components

### C1. Verdict chip

- Height 32 px; padding 4 × 10 px; 3 px corner radius; 1 px border in the edge colour.
- Fill: a 50% wash of the verdict's hue.
- A pattern square of 0.8 em, then the label in 17 px, weight 600, ink colour.
- The same style for all six verdicts. There is no large variant.

### C2. Item row (accordion)

- A white card with an 8 px radius.
- **Closed:** the name and topic (topic page only); the quote (serif, 2 lines); the verdict chip and type label; the date said · role · deadline;
  the summary line (2 lines), or "What is missing: …".
- **Open, in place:** "Based on": the evidence list; the deadline and its basis; "Confirmed by a person on …"; and a
  link "Full record, item 341".

### C3. Timeline card

This is the same content as a closed row, shown as a card in the home grid.

### C4. Dated chain

A vertical line with dated points: the date on the left in the ink-2 colour, the event on the right.

### C5. Translated quote

The translation comes first (sans, label "Translation"), then the original (serif, label "Original (French)", its own
`lang`). Both are full ink. The block has a left rule in the edge colour.

### C6. Donut and legend

- The ring is about 240 px on a phone, with six patterned sectors, each outlined in ink.
- The count is written beside each sector.
- The legend shows all six verdicts in the fixed order, each as a filter button.

### C7. Patterned bar

One bar per person, 22 px high. The six segments have a 1.5 px gap and are outlined in ink. The counts are written
next to the bar.

### C8. Filters

- Quiet text buttons and selects in a single row, collapsed on phones.
- The selected state uses the accent colour plus an underline, never colour alone.

---

## Part 7. Sample data (fictional; label every mockup "Sample data, fictional")

### People

| id | Name | Kind | Country | Role |
| --- | --- | --- | --- | --- |
| 12 | Jeanne Moreau | Person | France | Candidate in the 2027 presidential election |
| 14 | Parti des Rives | Party | France | — |
| 21 | Daniel Harper | Person | United States | Governor (fictional state of Westland) |

### Items

| Item | Who | Verdict | Content |
| --- | --- | --- | --- |
| 341 | Jeanne Moreau | Came true | **Said** 3 April 2027, in the Platform, p. 12: « Recruter 8 000 infirmiers supplémentaires dans les hôpitaux publics d’ici la fin 2028. »<br>**Translation:** "Recruit 8,000 additional nurses in public hospitals by the end of 2028."<br>**Summary:** "The national hospital staff statistics show 8,420 more nurses in public hospitals at the end of 2028 than in April 2027."<br>**Evidence:** Official statistics, Ministry of Health, "Hospital staff 2028", published 15 March 2029.<br>**Deadline:** 31 December 2028, stated. |
| 342 | Jeanne Moreau | Partly came true | « Ouvrir 200 maisons de santé dans les zones rurales. »<br>**Summary:** "Official records list 120 of the 200 promised centres open at the deadline." |
| 343 | Jeanne Moreau | To be assessed | « Réduire de moitié les délais d’attente aux urgences. »<br>**Summary:** "The figures for 2028 have not been published yet."<br>**What is missing:** "The 2028 emergency waiting-time report from the national statistics office." |
| 344 | Jeanne Moreau | Unverifiable | « Renforcer le réseau des sous-préfectures. »<br>**Summary:** "The text sets no number of sub-prefectures and no level of resources, so whether the network was \"strengthened\" cannot be checked." |
| 501 | Daniel Harper | Pending | "Westland will have universal pre-K by the 2029 school year."<br>**Deadline:** 1 September 2029. |
| 502 | Daniel Harper | Did not come true | "We will cut the state sales tax to 5% in my first year."<br>**Summary:** "The sales tax was 6.5% at the end of the first year, per the state budget act." |

**Person page counts for Jeanne Moreau (18 items):** Unverifiable 4 · Pending 5 · To be assessed 2 · Came true 4 · Partly
came true 2 · Did not come true 1.

---

## Part 8. Prompts to paste into Stitch (in this order)

**Prompt 0: project context. Paste this once, first.**

> Design a bilingual (French/English) public website called KANVERIFY: a calm, minimal "history book" that records
> promises and predictions made by public figures and checks them later against original documents. Mobile-first
> (375 px), also 1440 px desktop, light and dark themes. Strict rules: no scores, percentages, meters, rankings,
> photos, portraits, flags, logos, icons, gradients, hero banners or animation; no green or red, no ticks or crosses.
> Exactly two type sizes (17 px and 24 px) and two weights (400, 600). System sans for all our text; system serif
> only for quoted words of others and for the page title. Warm paper background #F7F6F3, white cards with an 8 px
> radius, ink #1C1C1A, secondary ink #4A4945, one accent ink-blue #1D4F7A for links and focus. Six verdicts, each a
> chip with a muted hue and a line-pattern square: Unverifiable (stone #D8D4CA, horizontal lines), Pending (paper
> #F1EFEA, blank), To be assessed (ochre #E9D7A6, dots), Came true (blue #ABC7E3, "/" lines), Partly came true
> (lavender #C8BFE2, vertical lines), Did not come true (clay #DBC2B0, "\" lines). Every verdict is always followed
> by two lines of its reason. Use only the fictional sample data I give you. At launch the site holds only checkable
> promises (no "Unverifiable" items and no predictions yet), so every count must still show all six verdicts with
> zeros. Keep the same visual family as the KANVERIFY review desk in this account, but this is the public site:
> mobile-first and bilingual.

**Prompt 1: Home.**

> Home page. Top: the tagline "A chronicle of public promises and predictions, checked against original documents."
> Then a timeline of the year 2028:
> - the year in 24 px serif with previous/next arrows;
> - a horizontal month axis with items as small outlined dots, vertical on mobile;
> - one collapsed filter row below it: period, placed by deadline or date said, and type.
>
> Below that, a grid of white cards: 1 column on mobile, 3 on desktop. Each card shows the person's name and date,
> the quote in serif (max 3 lines), the verdict chip, a "Promise" label and two lines of summary.
> At the bottom, an alphabetical list "People and parties" showing name · kind · country · item count.
> No statistics and no featured items. One quiet line near the bottom: "Vague statements are kept and will be counted
> in a later phase."

**Prompt 2: Person page.**

> Person page for "Jeanne Moreau" (fictional).
> 1. The name in 24 px serif, then the line "Person · France · 18 items · verdicts as of 29 November 2026".
> 2. The sentence "These 18 items come from 3 documents… Anything Jeanne Moreau said outside these documents is not
>    recorded here."
> 3. A donut chart with six patterned, outlined sectors and the count on each, and a legend in this fixed order:
>    Unverifiable 4, Pending 5, To be assessed 2, Came true 4, Partly came true 2, Did not come true 1. Each legend
>    entry is a filter button. Then the line "These are counts, not a score."
> 4. Topic filter chips with counts.
> 5. Items grouped under the heading of their source document ("Programme présidentiel 2027", in serif), with
>    accordion rows. Show one row open with "Based on: …", the deadline, "Confirmed by a person on …" and a link
>    "Full record, item 341".
>
> On desktop, the donut and the filters go in a left side column and the groups in the main column.

**Prompt 3: Topic page.**

> Topic page "Health". A topic selector with counts, a country filter and an order selector (by name / by number of
> items). One horizontal patterned bar per person on one shared scale, with six outlined segments and the six counts
> written as text beside it. Then a list of accordion item rows. No ranking language.

**Prompt 4: Item page, Partly came true, said in French, shown on the English site.**

> Item page.
> 1. Small line: "Item 342 · Promise · Health".
> 2. "Jeanne Moreau, 3 April 2027".
> 3. The quote block: "Translation", in sans: "Open 200 health centres in rural areas." Directly under it,
>    "Original (French)", in serif: « Ouvrir 200 maisons de santé dans les zones rurales. »
> 4. The chip "Partly came true".
> 5. The jury line: "Confirmed by a person on 23 November 2026. AI jury: Anthropic: Partly came true · OpenAI: Partly
>    came true."
> 6. The summary.
> 7. "Based on, in date order", as a vertical dated chain: said → evidence (Official statistics, Ministry of Health)
>    → deadline (stated) → confirmed.
> 8. "Rules applied, version 12", with two plain-language lines.
>
> Then a "Full record" section of collapsible rows: Evidence 1, Where it was said, Criteria, How this was decided
> (a jury table), and History. On desktop, the summary and the full record sit side by side.

**Prompt 5: Item page variants.**

> Draw the item page in four more states.
> - "To be assessed": the "What is missing" heading and its text, always visible.
> - "Unverifiable": the chain shows "The wording itself · Vague · no deadline".
> - "Pending": a deadline only.
> - "Withdrawn": only the notice, the date, the reason and a link to Corrections.
>
> Then one more variant of item 341 with an AI jury of four models from four companies (Anthropic, OpenAI, Google,
> Mistral) voting 3 : 1: the jury line reads "AI jury: 3 of 4 say Came true", and the jury table lists all four votes.

**Prompt 6: Method page, Corrections page and Language choice page.**

> - **Method page:** a long-read text page, max 700 px wide, with a contents list and a section showing the six
>   verdict chips with one-line meanings.
> - **Corrections page:** a plain dated list.
> - **Language choice page:** the wordmark and two large links, Français and English.

After each screen, ask Stitch: *"Now the same screen in dark theme"* and *"Now in French"*, using the French labels in
Part 3.

---

## Part 9. What to send back

1. The Stitch project link, and an export of every screen: HTML/CSS (or the Figma export) and PNGs.
2. Each screen at 375 px and at 1440 px, in light and dark theme, with **one screen fully in French**.
3. A short note listing every place where you deviated from Part 2 or Part 4, and why.
4. A list of any new component or colour you needed. We will check whether it can be avoided first.

**What happens next:** the founder reviews the screens. The development team then implements the chosen direction
in the existing static site generator, which uses plain HTML, CSS and a little JavaScript, with no framework, web
fonts or third-party scripts. Visual ideas that need a framework or external services cannot be used.
