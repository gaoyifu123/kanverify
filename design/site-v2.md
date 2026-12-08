# Public site v2: developer spec (Stitch layout, our rules)

- Role: designer (Opus 5.5). Date: 2026-12-06. For: the developer, Monday 2026-12-07.
- Direction approved by the founder on 2026-12-06 (D13, D14 in `design/stitch-critique-2026-12-06.md`; D15 in
  `docs/log/2026-12-05-standin.md`).
- Visual reference: `stitch_kanverify_public_verification_portal/` (each screen is one responsive file; the
  `_mobile` and `_desktop` files are the same HTML at 375 and 1440 px). All figures and people in it are fictional.
- Supersedes, for the public site only: `design/ia.md` §3–4 (page regions), `design/tokens.md` (dark verdict hues,
  borders), `design/components.md` (chip, row, card, donut, timeline). Data rules in `ia.md` §1–2 still apply.
  The review desk is not touched.

**Rule of this spec:** Stitch decides layout and look. Our rules decide content inside it: the six verdicts and
their labels, all six counts with zeros, figures and never percentages, no thresholds, a verdict never without its
reason, the original words never hidden.

---

## 1. Scope and order of work

### (a) Template, CSS and label work. No new data, no SQL, no record-format change

`src/site.js` is high-risk as a whole (decision 0022): merged by hand by the founder, one review. Every (a) step
touches only render functions and labels. **The reviewer checks that `git diff` shows no change to `readLedger`,
`model`, `checkLabels`, `counts`, `indexJson`, `rulesVersions`, `checkOutDir`, or `buildSite` except the one
stylesheet line in A1.**

| Step | Work | Where | Pure layout? |
| --- | --- | --- | --- |
| A1 | New stylesheet `src/site-assets/site.css` (§4). `buildSite` copies it to the same output name `assets/kanverify.css`, instead of `design/mockups/kanverify.css`. Reason for a new file (principle 5): the desk serves `design/mockups/kanverify.css` (`src/desk.js` line 40), so editing it would change the desk | `site.css`; one line in `buildSite` | yes |
| A2 | Shared parts: `shell()` header and footer; `verdictTag()`, `chip()`, `swatch()`, `sixCounts()`, `balance()`, `card()`, `row()`, `chain()`, `reviewMark()` | `site.js` render helpers | yes |
| A3 | Home | `homePage` | yes. Reads `m.claims[].entries` (already loaded) for first-publication dates |
| A4 | Item page, all states, and the withdrawn page | `claimPage`, `juryLineHtml`, `rulesBlock` (markup only) | yes |
| A5 | Person page | `subjectPage`, `groupsHtml` | yes |
| A6 | Topic page | `topicPage` | yes |
| A7 | Corrections, Method (CSS only), Language choice, rules pages (CSS only) | `correctionsPage`, `rootPage` | yes |
| A8 | Rewrite `src/site-assets/views.js` as a small filter script: show/hide server-rendered cards and rows by `data-*` attributes. Drop the timeline, donut, period layer and the re-rendering from `index.json` | `views.js` | yes (no data) |
| A9 | New labels, English and French (§5), in `T` | `site.js` `T` | yes |

Order: A1 → A2 → A3 (Home) → A4 (Item) → A5 (Person) → A6 (Topic) → A7 → A8 → A9 alongside each step. This is the
founder's priority order (Home, Item, Person, the rest).

What is cut from today's site: the year timeline and its period filters, the person-page donut, the period layer,
the topic page's "same counts as a table" layer, the six counts under each person-page group heading, the SVG
pattern `<defs>` (patterns become CSS only). `index.json` is still written, unchanged; no script reads it any more
(see Objections).

### (b) Needs new data, a schema or ledger field, or a decision record first

| # | What | Why it cannot be (a) | Until it lands |
| --- | --- | --- | --- |
| B1 | **Review state of each ledger entry (D15):** whether a person reviewed it, exposed by `readLedger` as a boolean `reviewed` (never the reviewer's name). Needs the D15 decision record, a ledger field or a defined `confirmed_by` value, Fable review | Changes `readLedger` and possibly `db/schema.sql`: what is public | `reviewMark()` returns `reviewed` for every entry. True today: `confirm()` in `src/ledger.js` is the only writer and needs the founder's C |
| B2 | **Majority publication wording (F4, D15):** the "Published on the AI jury's majority" jury line, chain step and footer line | Depends on B1 and the F4 decision record | Strings exist (A9), never rendered: the switch is `reviewed === false`, which cannot happen before B1 |
| B3 | Method page text: "Who decides" says "Nothing is published without this step"; "Deadlines" says "Partly came true" can be given before the deadline, while OC-2 says after | Content of `design/mockups/method.{lang}.html` (designer) and `docs/methodology/` (high-risk) | Unchanged. Must be fixed before B1 ships |
| B4 | Optional, **recommended not to do:** a short title per source for the chain (R4 "Prog. 2027") | New column on `sources` | CSS ellipsis, full text kept in the page (§3, chain) |
| B5 | Optional, **recommended not to do:** a free-text note on corrections that are not withdrawals (Stitch: "Added Mistral dissent note…") | `readLedger` selects notes only for withdrawals | Corrections shows verdict before → after |

**Release gate for B1 (the reviewer checks it):** after B1, a ledger entry without an explicit review state must
stop the build, never default to `reviewed`. Entries written before B1 get the value explicitly in B1's upgrade.

Nothing in this spec needs data for a 2-, 3- or 4-model jury (D11): the jury block renders any number of votes,
and `COMPANY` already maps `gemini` → Google and `mistral` → Mistral AI.

---

## 2. Pages

Breakpoints (Stitch's): **sm 640 px, md 768 px, lg 1024 px.** Container: max 80rem (1280 px), side padding
16 px below md, 32 px from md. Top-level regions are separated by 48 px and, where Stitch draws one, a 1 px `--rule`
line. Running text never exceeds 44rem.

### 2.1 Every page: header and footer

| Region | 375 px | 1440 px | vs today |
| --- | --- | --- | --- |
| Header row 1 | Wordmark "KANVERIFY" (serif 24/600, link to `/{lang}/`). Right: language link, theme button. Nav "Topics · Method" wraps under the wordmark | One line: wordmark, nav, then language link and theme button at the right | Wordmark serif 24 (was sans 17 letter-spaced). Stitch's "← Home" is replaced by the nav (the wordmark already goes home) |
| Language link | One link showing the **other** language's code ("FR" on `/en/`, "EN" on `/fr/`), `hreflang`, `lang`, with visually hidden "Français" / "English". Same target as today (`otherPath`) | same | Was "FR EN" with the current one marked |
| Theme button | Today's `data-theme-toggle` button and `theme.js`, unchanged behaviour | same | Look only |
| Header row 2 | 1 px `--rule` on top. Left: "Updated {date} · {n} new items". Right: "Corrections →" link | same | New |
| Footer | Links: Topics · Method · Corrections · Request a correction. Then the footer line (§2.1 note). Then the quiet line "Vague statements are kept and will be counted in a later phase." Every page except Language choice | same | Footer line was on Home only; quiet line is new |

- "Updated {date}" = the newest `confirmed_at` date of any ledger entry. "{n} new items" = claims whose **first**
  entry has that date and whose current entry is published. Omit "· {n} new items" when n = 0.
- Footer line: today's `footerLine` while every current entry is reviewed. When any current entry has
  `reviewed === false` (only possible after B1): `footerLineMajority` (§5). Chosen by data, no flag.

### 2.2 Home `/{lang}/` (Stitch `kanverify_home_*`)

| # | Region | 375 px | 1440 px | Data |
| --- | --- | --- | --- | --- |
| 1 | Header | §2.1 | §2.1 | |
| 2 | Tagline | one paragraph, `--ink-2` | same | `L.tagline` (unchanged). Visually hidden `h1` stays |
| 3 | Six counts | 3 columns × 2 rows | 6 columns in one row (from md) | `counts(m.items)` |
| 4 | Filter bar | 2 columns: Search full width; Country, Kind; Topic full width | 4 columns in one row (from md) | see below |
| 5 | Status balance | heading, sub line, "By topic / By country" buttons, legend (six), rows: label + six counts on one line, bar below | rows on one line: label (3/12), bar (5/12), six counts (4/12) | items grouped by `domain` or by subject `country` |
| 6 | Recent | heading + sub; cards in 1 column | 3 columns (from lg) | see below |
| 7 | People and parties | list, one per line | same | today's `subjects` list |
| 8 | Footer | §2.1 | §2.1 | |

- **Recent:** current published items sorted by first-publication date (`claim.entries[0].date`), newest first, then
  id descending. The first 6 are visible; all others are printed with `hidden`. A corrected item does not move up.
- **Filters** (shown only once `views.js` runs; without JavaScript the bar is `hidden` and the 6 cards show):
  Search matches the subject name, topic label and the visible quote text, case- and accent-insensitive. Country,
  Kind (`subject.kind`) and Topic list only values present. With any filter on, every matching card shows (not just
  6) and a line "{k} of {n} items" plus a "Clear filters" button appears above the grid (`aria-live="polite"`).
  Filters act on the cards only, as in Stitch.
- **Status balance rows:** only topics (or countries) with at least one item, sorted by label
  (`localeCompare(lang)`). Default "By topic". Both groupings are printed; the buttons toggle `hidden`
  (`aria-pressed`). Without JavaScript: "By topic" only, buttons hidden.

### 2.3 Person `/{lang}/subject/{id}-{slug}/` (Stitch `kanverify_person_*`)

| # | Region | 375 px | 1440 px | Data |
| --- | --- | --- | --- | --- |
| 1 | Header | §2.1 | | |
| 2 | Identity | `h1` name; meta line; coverage sentence | same, coverage ≤ 44rem | today's `h1`, meta (`kind · country · n items · verdicts as of … · Wikidata`), `L.coverage` |
| 3 | Six counts | 3 × 2 | 6 × 1 | `counts(mine)` |
| 4 | Side column | stacked above the groups, with a `--rule` line under it | left column 4/12 with a `--rule` line on its right, 32 px gap | |
| 4a | Status balance | by topic, stacked rows (label + six counts, bar below) | same | `mine` by `domain` |
| 4b | Verdict filters | six full-width buttons: swatch, label, count; fixed order; zero = `disabled` | same | `counts(mine)`; filter rows by `data-verdict` |
| 4c | Counts note | "These are counts, not a score." + link "What the verdicts mean" | same | `L.notScore`, `L.verdictsMean` |
| 4d | Topics | heading; chips "All {n}" + one per topic with count; selected = filled accent | same | `byDomain`; filter rows by `data-domain` |
| 5 | Groups | per source document: `h2` title (serif 24, `lang` = source lang); meta line; divided rows | main column 8/12 | `groupItems(mine)` |
| 6 | Footer | §2.1 | | |

- Group meta line: `{kind} · Published {date} · {role} · {n items}`; parts absent in the data are omitted.
- 4b and 4d are filter buttons (Stitch), no longer links to topic pages. They are `hidden` until `views.js` runs.
  Filters combine (verdict AND topic). A group with no visible row is hidden; the line under the heading becomes
  "{k} of {n} items" while a filter is on (today's behaviour, test `site-views.test.js`).

### 2.4 Topic `/{lang}/topic/{domain}/` (Stitch `kanverify_topic_*`)

| # | Region | 375 px | 1440 px | Data |
| --- | --- | --- | --- | --- |
| 1 | Header | §2.1 | | |
| 2 | Title | `h1` = topic label (was "Topics"); line "{n items} · {countries}" | same | `L.d[domain]`; countries of subjects with items here, by name |
| 3 | Six counts | 3 × 2 | 6 × 1 | `counts(inTopic)` |
| 4 | Topic links | chips that wrap: topics with ≥ 1 item, plus the current one; label + count; current = filled accent, `aria-current="page"` | same | `domainCount` |
| 5 | Controls | Country, Order (selects) in 2 columns | 4-column grid, 2 used | today's controls; Order becomes a `<select>` |
| 6 | Counts by person | heading, order line, legend (six), one diverging bar per person; "No items on this topic: …" line | rows on one line: name · country link (3/12), bar (5/12), six counts (4/12) | `withItems`, `without` |
| 7 | Items | `h2` "Items on this topic" (serif 24), rows with name and topic | same | `listed` |
| 8 | Footer | §2.1 | | |

- One scale for every bar on the page (§3, balance). Order "by name" (default) or "by number of items" re-orders the
  bar rows only; Country hides bar rows and item rows of other countries. Both need `views.js`; without it the page
  shows everyone by name.

### 2.5 Item `/{lang}/claim/{id}/` (Stitch `kanverify_item_*`)

| # | Region | 375 px | 1440 px | Data |
| --- | --- | --- | --- | --- |
| 1 | Header | §2.1 | | |
| 2 | Identity | meta line; `h1`; quote block; verdict line; jury block. `--rule` line under it | same, full width | below |
| 3 | Left column | Summary; What is missing / Open question; Based on | 6/12, `--rule` line on its right | |
| 4 | Full record | `h2` (serif 24); Evidence 1…n; Where it was said | right column 6/12 | today's layers |
| 5 | Rules box | white surface card, 1 px `--rule`, 8 px radius, 24 px padding: "Rules applied, version N" + lines; then rows Criteria, How this was decided, History; then "Request a correction" | full width under both columns | `rulesBlock`, today's layers |
| 6 | Footer | §2.1 | | |

Identity region, top to bottom:

1. Meta line, `--ink-2`: "Item 342 · Promise · Health" (topic is a link). Unchanged.
2. `h1`: name (link to the person page), ", {date said}". Unchanged.
3. Quote block (§3). Translation first (label "Translation", sans), then "Original (French)" (serif, own `lang`).
   Same language: the original alone under the label "Original ({language})", as in Stitch.
4. Verdict line: filled chip (§3), then "Deadline {date}" in `--ink-2` when `claim.deadline` exists. Stitch's
   "as of 31 Oct 2026" is replaced by this.
5. Jury block (§3), when the verdict rests on a jury round; otherwise only the person line.

Left column, by state:

| State | Summary (`h2` "Summary", serif 24) | Question block | Based on |
| --- | --- | --- | --- |
| Came true / Partly / Did not come true | `summary_{lang}` | "Open question" if `open_question_{lang}` exists | chain |
| To be assessed | `summary_{lang}` | **"What is missing"** (`h2`, serif 24) + `open_question_{lang}`, always open, directly after the summary | chain |
| Unverifiable | `summary_{lang}` (the reason) | "Open question" if present | chain; with no evidence its step is "The wording itself · {Vague} · no deadline" |
| Pending | `summary_{lang}` only if present; otherwise no Summary heading (superseded by site-v3 S4: the Summary is always shown, with the line "Not due yet, and no result to record yet." when there is no summary). Never Stitch's invented "Verification will begin…" | "Open question" if present (founder 2026-12-08: a good question matters as much as a conclusion, principle 1) | chain (said, deadline) |

Full record rows: as today (`ev-{id}-{n}`, `src-{id}`), styled as Stitch's accordions. Rules box rows: Criteria,
How this was decided (`decided-{id}`), History, as today, moved under the rules lines.

**Withdrawn item** (Stitch `kanverify_item_339_*`): one column ≤ 44rem. Meta "Item 339 · Withdrawn"; `h1`
`L.withdrawnH1`; "Withdrawn on {date}." in `--ink-2`; the note with a 2 px `--rule` left border; today's history
line ("Published … · withdrawn … · listed on Corrections", link to `#entry-{id}`). Nothing from any snapshot.

### 2.6 Method `/{lang}/method/` (Stitch `kanverify_method_*`)

Content: today's `design/mockups/method.{lang}.html`, unchanged (B3 is separate). Stitch's text is not used: its
"90%+ / 50%–89%" thresholds contradict OC-2.

| Region | 375 / 1440 px |
| --- | --- |
| `h1` "Method", intro | one column ≤ 44rem |
| Contents (`nav` with the `ol`) | white surface card, 1 px `--rule`, 24 px padding; links in accent |
| Sections | `h2` serif 24; 48 px between sections |
| The six verdicts (`dl.meta`) | divided rows: chip on the left, meaning on the right (from sm); stacked below sm |
| Tables | as today, 1 px `--rule` cell lines |

CSS only. No template change except the shell.

### 2.7 Corrections `/{lang}/corrections/` (Stitch `kanverify_corrections_*`)

| Region | 375 px | ≥ 640 px |
| --- | --- | --- |
| `h1` + intro (`L.correctionsIntro`) | ≤ 44rem, `--rule` line under | same |
| List, newest first, `id="entry-{id}"` kept | date on its own line, then "Item N" (600, link), then "{tag before} → {tag after}" or "Withdrawn" + note | date column 9rem on the left, the rest on the right |
| Correction address line | as today | same |

### 2.8 Language choice `/` (Stitch `kanverify_language_choice_*`)

Centred, vertically centred in the viewport: wordmark (`h1`, serif 24/600); today's two lines (`rootLine` fr, en);
two links "Français" and "English" in serif 24/600, accent, underlined, ≥ 44 px targets: stacked below sm, side by
side from sm. No script, no redirect, no cookie (unchanged). Stitch dropped the two lines; they are kept because
they say what the site is before the reader picks a language.

---

## 3. Element map

"Today" = a field or function `site.js` already has. "New (derived)" = computed in a render function from data
already loaded, (a). "Needs new data" = (b). "Invented by Stitch" = drop or replace as stated.

### Shared

| Stitch element | Maps to |
| --- | --- |
| Wordmark | literal "KANVERIFY" → `/{lang}/` |
| "← Home" | dropped; nav "Topics · Method" (`/{lang}/topic/{DOMAINS[0]}/`, `/{lang}/method/`) |
| "FR" toggle button | link to `otherPath` (today) |
| "Dark" button | today's theme button |
| "29 Nov 2026 · +3 added" | new (derived): newest ledger date; claims first published that day (§2.1) |
| "Change log →" | "Corrections →" → `/{lang}/corrections/` |
| Quiet footer line | new label `quietNote` (§5) |
| Counters "Logged · Verified · Pending (not due)" | **replaced** by six counts, one per verdict, fixed order, zeros shown (§3 components). "Verified" never appears |
| "Status balance" heading | kept, label `balance` |
| "Left: unverified / not due · Right: verified outcomes" | **replaced**: `balanceSub` names the six verdicts (§5) |
| Ratio "2 / 3" beside a bar | **replaced** by the six counts "1 · 0 · 0 · 2 · 1 · 0" + a visually hidden full sentence |
| Five-entry legend | six entries, fixed order, Unverifiable included |
| "People / Country → Theme", "Theme → Country" | "By topic", "By country" |
| Pattern SVG `<defs>`, `preserveAspectRatio="none"` bars | dropped; CSS pattern classes (§4), so tiles are never stretched |

### Home

| Stitch element | Maps to |
| --- | --- |
| Tagline | `L.tagline` (today) |
| Search | new (client): name + topic label + quote text in the page language |
| Country select | `subject.country` via `countryName()` |
| "Type: Public figure / Party" | `subject.kind` via `L.sk`; label "Kind" (our "Type" means Promise / Prediction) |
| Topic select | `domain` via `L.d` |
| "Recent" / "Recently published and verified items." | `recent` / `recentSub` (§5); no "verified" |
| Card: name (24/600 sans) | `subjects.get(it.s).name` |
| Card: date | `it.said`, as "Said {date}" (full date, `fmt`) |
| Card: quote, accent left rule, 3 lines | `quoteLines(it, 'card')` (translation first) |
| Card: verdict swatch + label | `verdictTag(it.verdict)` |
| Card: "Promise · Transport" | `L.ty[it.type]` · `L.d[it.domain]`, then `reviewMark()` |
| Card: reason, 2 lines | `summaryLine()`; for pending: "Deadline {date}, stated / inferred: end of term" |
| Card hover / link | the whole card links to the item (today) |
| People list line | today's `subjects` list |
| Sample people (Sweden, Canada, Spain) | invented; data decides |

### Person

| Stitch element | Maps to |
| --- | --- |
| Name, meta line | today |
| Coverage sentence with titles in brackets | `L.coverage` (today); titles are the group headings, not repeated |
| Balance by topic | new (derived): `mine` by `domain` |
| Six verdict filter buttons with counts | `counts(mine)`; zero → `disabled` (today's rule) |
| "These are counts, not a score." | `L.notScore` (today) |
| Topic chips "All 18", "Energy 5" | `allN` label; `byDomain` |
| Group `h2` (serif 24) | `src.title`, `lang` = `src.lang` |
| "Published 12 Jan 2026 · 8 items" | kind · `src.published_on` · role · `L.items(c.total)` |
| Row closed: quote + verdict | `quoteLines` + `verdictTag`, **plus** meta (type, said, deadline), `reviewMark()`, `summaryLine()` (2 lines). Stitch's closed row has no reason: our rule adds it |
| Row "+ / −" | `<details>`/`<summary>` (today), sign drawn in CSS |
| Open: "Based on: …" | `rowBody()` evidence list (today) |
| Open: reason paragraph | for to_evaluate the summary (today); others already show it closed |
| Open: "Deadline … · Confirmed by a person on …" | today; the second part follows B1 |
| Open: "Full record, item 341" | today |
| Donut, period filter (today) | dropped |

### Topic

| Stitch element | Maps to |
| --- | --- |
| `h1` "Health" | `L.d[domain]` |
| "4 public figures · 14 items recorded across France, Sweden, and Canada" | "{L.items(n)} · {countries}"; the people count is dropped (the bars show it) |
| Topic chips with counts | links to topic pages, `domainCount()` |
| Country, Order | today's controls, as selects |
| "Counts by person (shared scale)" + order line + legend | `barsHeading`, `countsOrder`, six-entry legend |
| Person bar row, "1 · 0 · 0 · 0 · 1 · 0" | `withItems` → name link · country, diverging bar, six counts |
| "Recorded items in Health" | `itemsOnTopic` |
| Table layer, period layer (today) | dropped |

### Item

| Stitch element | Maps to |
| --- | --- |
| "Item 342 · Promise · Health" | today |
| `h1` name, date | today |
| Translation / Original labels | `L.transl`, `L.original(lang name)` (today) |
| Filled chip | `chip(v.verdict)`, new look (§4) |
| "as of 31 Oct 2026", "due …", "deadline …" | one label: "Deadline {date}" (`deadlineOn`) from `claim.deadline`; none without a deadline |
| "AI jury" + company squares + "2 / 2 Partly came true" | jury block (§3): `jury` of `based_on_round`, `COMPANY`, each vote **written** |
| "AI jury: 3 of 4 say Came true" | `juryTally` (k = votes equal to the published verdict); omitted when k = 0 |
| Dissenting member in grey (341) | all members in `--ink`: dissent is not dimmed |
| "Confirmed by a person on …" | `L.juryPerson[kase]` (today); `majority` variant after B1 |
| "Summary" heading | `summaryH` |
| Summary text with "64%" | `summary_{lang}` as recorded. Our summaries give figures ("128 of the 200"); the template adds no number |
| "What is missing" | `L.missing` + `open_question_{lang}` (today) |
| Horizontal chain "Said / Evidence / Deadline / Confirmed" | today's chain entries, split into label · short date · detail (§3) |
| Chain "Prog. 2027", "Health Min." | detail text, one line, ellipsis (R4); full text stays in the page |
| Chain "Evidence · Awaiting · Ed. Min." (345) | invented: no such record. Drop |
| Chain detail "Passed" | invented; use "Stated" / "Inferred: end of term" |
| Full record: Evidence n (source line, excerpt) | `docLayer()` (today: excerpt with translation rule, title, locator, address, retrieved, SHA-256) |
| Where it was said | today |
| "Rules applied, version 12" + lines | `rulesBlock()`: sentence from `src/standard.js` + id link (today). Stitch's sentences are invented |
| Criteria "Came true: 180 or more (90%+) · Partly …: 100 to 179 (50%–89%)" | **invented thresholds, contradict OC-2: drop.** Show `criteria_{lang}` + deadline basis line (today) |
| Jury table "Reviewer · Verdict/Vote · Basis" | columns Company · Model · Instructions · Vote (today). **"Basis" dropped:** a vote's reasoning is never published (`db/schema.sql`, `jury_votes`) |
| Jury table row "Human editor" | dropped; the person line above the table says it (today) |
| History "Evidence 1 attached", "AI jury assessment completed" | invented events, not in the ledger; History lists ledger entries (today) |
| Pending "Verification will begin after … against …" | invented; nothing unless the record has a summary |
| (not in Stitch) Request a correction | kept, at the end of the rules box (today) |

### Corrections, Language choice

| Stitch element | Maps to |
| --- | --- |
| Date column | `fmt(e.date)` |
| "Item 341" / "Item 339 (Withdrawn)" | `L.itemNo(id)` link; withdrawn shows "Withdrawn" on the next line with `note_{lang}` |
| Free-text change descriptions | needs new data (B5, not recommended); show `{tag before} → {tag after}` |
| Lead "A plain dated record of changes, translations fixed…" | `L.correctionsIntro` (today) |
| Language links | today's links, new look |

### Components (used above)

| Component | Anatomy and rules |
| --- | --- |
| **Six counts** | `<ul aria-label="{countsAria}">` of six `<li>` in fixed order: number (24/600, `--ink`, tabular) above a label line (swatch 14 px + verdict label, 17/400). 2 px `--accent` left border, 8 px left padding (Stitch). Zeros shown. Not interactive |
| **Verdict tag** (cards, rows, legends, corrections) | swatch 14 px + label 17/400 `--ink-2` |
| **Chip** (item page only) | full hue background, 1 px `--edge` border, 4 px radius, 4 × 8 px padding; pattern square 14 px (pattern lines, no fill); label 17/600 `--pat-ink`. Same in both themes. One style for all six |
| **Swatch** | 14 × 14 px, verdict hue + pattern, 1 px `--pat-ink` border. Always next to a written label |
| **Balance bar** | grid: name · bar · counts. Bar = two halves of equal width around a 2 px `--ink` centre line. Left half, read left to right: Unverifiable, Pending, To be assessed (To be assessed touches the centre). Right half: Came true, Partly came true, Did not come true (Came true touches the centre). Segment width = count ÷ S × 100% of its half, where S = the largest half-total of any row in **that chart**; a non-zero segment is at least 3 px. Height 16 px; segments outlined 1 px `--pat-ink`. Bar is `aria-hidden`; the counts carry the meaning |
| **Six counts text** | `<span aria-hidden="true">1 · 0 · 0 · 2 · 1 · 0</span>` + visually hidden "Unverifiable 1, Pending 0, To be assessed 0, Came true 2, Partly came true 1, Did not come true 0". Tabular, `--ink-2`, right-aligned from md |
| **Card** | `<a class="card">` on `--surface`, 1 px `--rule`, 8 px radius, 24 px padding, 16 px gap; equal heights in a row; verdict, type line and reason pinned to the bottom (Stitch `mt-auto`) |
| **Row** | `<details>` in a list divided by 1 px `--rule` lines (no card background, as Stitch). Summary: who + topic (topic page), quote (serif, 2 lines), tag line (tag · type · said · deadline · review mark), reason (2 lines). "+" / "−" at the right, 600, accent. Open panel: 2 px `--accent` left border, 16 px left padding, 8 px top margin |
| **Quote block** | 2 px `--accent` left border, 16 px padding. Labels 17/600 `--ink-2`; translation sans `--ink`; original serif `--ink`; both full contrast, neither collapsed |
| **Jury block** | line 1, 600: `juryTally`. Line 2 (wraps, 24 px gaps): per member swatch(vote) + "{Company}: {vote label}", sorted A–Z (today's order; model id in mono when a company has two). Line 3, `--ink-2`: person line. Line 4: links "How it was decided · How the jury works" (today). Works for 1–4 members |
| **Review mark** | plain text, `--ink-2`, 17/400, no icon, no colour: "Reviewed by a person" or "Not yet reviewed by a person". Both states look the same; only the words differ. On every card and row (tag line) and in the item's jury block (the person line) |
| **Chain** | `<ol>` of steps: label (600), short date (`<time>`, `--ink-2`), detail (`--ink-2`, one line, `white-space: nowrap; overflow: hidden; text-overflow: ellipsis`, full text in `title`). Below 640 px: vertical (date left 7rem, label + detail right, a 1 px `--rule` line down the left). From 640 px: horizontal, `grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr))`, a 12 px circle (2 px accent border) and a 1 px `--rule` line to the next step; the last step's circle is filled accent. Undated steps keep today's placement and show "Date not stated" / "No date" |
| **Accordion (Full record, rules box)** | `<details>`; summary = title 600 + today's grey summary text; "+" / "−" sign at the right; rows divided by 1 px `--rule` |
| **Filter button** | ≥ 44 px high, 1 px `--edge`, 4 px radius, `--surface`. Pressed: `--accent` fill, `--on-accent` text, `aria-pressed="true"` |
| **Select / search input** | label above (17/600, `--ink-2`); control ≥ 44 px high, 1 px `--edge`, 4 px radius, `--surface` |

Chain step content:

| Step | Label | Date | Detail (one line) | Link |
| --- | --- | --- | --- | --- |
| Said | "Said" | `said_on` | "{origin kind}, {source_locator}" | `#src-{id}` |
| Evidence n | "Evidence n" | `published_on` or "Date not stated" | publisher (Légifrance label for its texts); `title` attribute: title · kind · publisher | `#ev-{id}-{n}` |
| Deadline | "Deadline" | `deadline` | "Stated" or "Inferred: end of term" | none |
| Wording | "The wording itself" | "No date" | "{verifiability label}" + " · no deadline" when none | none |
| Confirmed | "Confirmed" | ledger date | "By a person" | `#decided-{id}` |
| (after B1, unreviewed) | "Published" | ledger date | "AI jury majority" | `#decided-{id}` |

Short dates in the chain only: "3 Apr 2027" / « 3 avr. 2027 » (« 1er » for the first). Everywhere else: full dates (`fmt`).

---

## 4. CSS

Plain CSS in `src/site-assets/site.css`. No framework, no web font, no `@import`, no URL to another server.
Light theme by default; dark by `prefers-color-scheme` unless `data-theme="light"`, or forced by
`data-theme="dark"` (today's mechanism, `theme.js` unchanged).

```css
:root {
  color-scheme: light;
  --bg: #f7f6f3; --surface: #ffffff; --ink: #1c1c1a; --ink-2: #4a4945;
  --rule: #979490;      /* dividers and card borders (Stitch outline); decorative */
  --edge: #85827a;      /* control, chip and input borders: 3.6:1 on --bg (Stitch's #979490 is 2.8:1, too low) */
  --accent: #1d4f7a; --on-accent: #ffffff;
  --pat-ink: #1c1c1a;   /* pattern strokes, swatch borders, chip text: the same in both themes */
  --v-unverifiable: #d8d4ca; --v-pending: #f1efea; --v-to_evaluate: #e9d7a6;
  --v-came_true: #abc7e3; --v-partly_came_true: #c8bfe2; --v-not_came_true: #dbc2b0;
  --sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif;
  --serif: "Iowan Old Style", Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif;
  --mono: ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Liberation Mono", monospace;
  --text: 1.0625rem;   /* 17 px */
  --large: 1.5rem;     /* 24 px */
  --s1: 4px; --s2: 8px; --s4: 16px; --s5: 24px; --s6: 32px; --s7: 48px;
  --radius: 4px; --radius-card: 8px; --target: 44px; --measure: 44rem; --page: 80rem;
}
/* dark: same block under @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }
   and :root[data-theme="dark"] { … } */
--bg: #161614; --surface: #20201d; --ink: #f2f0ea; --ink-2: #b8b5ad;
--rule: #6a6a67; --edge: #7f7c75; --accent: #7eb0db; --on-accent: #101e2b;
/* verdict hues and --pat-ink do NOT change in dark (Stitch): the tiles read as printed swatches */
```

| Topic | Rule |
| --- | --- |
| Sizes | Only `--text` (17 px, line height 26 px) and `--large` (24 px, line height 32 px, letter-spacing −0.2px). Mono for SHA-256 and model ids at 0.94em (today). No other `font-size` |
| Weights | 400 and 600 only |
| Families | sans for all our text; serif for: wordmark, `h1`, serif `h2`s (Summary, What is missing, Full record, group titles, "Items on this topic", method sections), quotes and their document titles, the language links |
| Label `h2`s | 17/600 sans: Status balance, Recent, People and parties, Topics, Counts by person, Based on, Rules applied |
| Numbers | `font-variant-numeric: tabular-nums` on dates and counts. Six-count numbers in `--ink`, not accent (accent means "link"; Stitch's own note reserves it for links and focus) |
| Text | `hyphens: manual` (today's `auto` dropped); `overflow-wrap: break-word`; `text-wrap: pretty` on paragraphs |
| Links | `--accent`, underline offset 4 px |
| Focus | 2 px solid `--accent`, offset 2 px, on every interactive element |
| Targets | ≥ 44 px for header links and buttons, filter buttons, selects, inputs, accordion summaries |
| Shadows, gradients, motion | none (`transition: none`). The only gradients are the pattern tiles below |
| Spacing | 4, 8, 16, 24, 32, 48 px |
| Radii | 4 px controls and chips; 8 px cards and the rules box; 50% for chain circles |

Verdict patterns (one set of classes, used by swatch, chip square and bar segment; `--p` = line pitch, 4 px for
swatches and chips, 8 px for bars):

| Verdict | Class | `background-image` on the hue |
| --- | --- | --- |
| Unverifiable | `.pat-unverifiable` | `repeating-linear-gradient(180deg, transparent 0 calc(var(--p) - 1px), var(--pat-ink) calc(var(--p) - 1px) var(--p))` |
| Pending | `.pat-pending` | none (blank) |
| To be assessed | `.pat-to_evaluate` | `radial-gradient(circle, var(--pat-ink) 0.9px, transparent 1.3px)`, `background-size: var(--p) var(--p)` |
| Came true "/" | `.pat-came_true` | `repeating-linear-gradient(135deg, …same stops…)` |
| Partly came true "\|" | `.pat-partly_came_true` | `repeating-linear-gradient(90deg, …)` |
| Did not come true "\\" | `.pat-not_came_true` | `repeating-linear-gradient(45deg, …)` |

The chip's square shows the lines only (transparent ground), since the chip itself carries the hue.

Layout:

| Element | < 640 | 640–767 | 768–1023 | ≥ 1024 |
| --- | --- | --- | --- | --- |
| Six counts | 3 columns | 3 | 6 | 6 |
| Home filter bar | 2 columns (Search and Topic span 2) | 2 | 4 | 4 |
| Balance rows (Home, Topic) | 2 lines | 2 lines | 1 line: 3 / 5 / 4 of 12 | 1 line |
| Balance rows (Person side column) | 2 lines | 2 lines | 2 lines | 2 lines |
| Home cards | 1 column | 1 | 1 | 3 |
| Person | 1 column | 1 | 1 | 4 / 8 of 12, 32 px gap |
| Item | 1 column | 1 | 1 | 6 / 6 of 12, 32 px gap |
| Chain | vertical | horizontal | horizontal | horizontal |
| Corrections | stacked | date column 9rem | same | same |

---

## 5. French: labels still needed

Stitch translated only Home, Person, Topic and item 342, and used words we do not ("Élément", "Vérifiées",
"Où cela a été dit"). **Our existing French labels in `T.fr` win.** New keys for `T`; French spacing rules apply
(no-break space before `: ; ? !`, narrow no-break space in the jury line as today). Content (summaries, method text,
notes) is not in this list.

| Key | English | French |
| --- | --- | --- |
| `updated` | Updated {date} | Mis à jour le {date} |
| `added` | 1 new item / {n} new items | 1 nouvelle fiche / {n} nouvelles fiches |
| `correctionsArrow` | Corrections → | Corrections → |
| `quietNote` | Vague statements are kept and will be counted in a later phase. | Les déclarations trop vagues sont conservées et seront comptées dans une phase ultérieure. |
| `countsAria` | Counts by verdict | Décomptes par verdict |
| `balance` | Status balance | Équilibre des statuts |
| `balanceSub` | Left of the line: Unverifiable, Pending, To be assessed. Right of the line: Came true, Partly came true, Did not come true. | À gauche du trait : Invérifiable, En attente, À évaluer. À droite du trait : Réalisée, Partiellement réalisée, Non réalisée. |
| `groupBy` (aria) | Group by | Regrouper par |
| `byTopic` | By topic | Par thème |
| `byCountry` | By country | Par pays |
| `recent` | Recent | Récentes |
| `recentSub` | Newest first, by date of first publication. | Les plus récentes d’abord, selon la date de première publication. |
| `search` | Search | Rechercher |
| `searchHint` | Name, topic or words | Nom, thème ou mots |
| `kindLabel` | Kind | Catégorie |
| `allKinds` | All | Toutes |
| `allTopics` | All topics | Tous les thèmes |
| `shownOf` | {k} of {n} items | {k} sur {n} fiches |
| `clearFilters` | Clear filters | Effacer les filtres |
| `saidOn` | Said {date} | Formulée le {date} |
| `reviewed` | Reviewed by a person | Relue par une personne |
| `notReviewed` | Not yet reviewed by a person | Pas encore relue par une personne |
| `juryPerson.majority` (B2) | Not yet reviewed by a person. Published on {date} on the AI jury’s majority. | Pas encore relue par une personne. Publiée le {date} sur la majorité du jury d’IA. |
| `footerLineMajority` (B2) | Every verdict rests on original documents. Items marked “Not yet reviewed by a person” were published on the AI jury’s majority; all others were confirmed by a person. | Chaque verdict repose sur des documents d’origine. Les fiches marquées « Pas encore relue par une personne » ont été publiées sur la majorité du jury d’IA ; toutes les autres ont été confirmées par une personne. |
| `filterVerdict` (aria) | Filter by verdict | Filtrer par verdict |
| `filterTopic` (aria) | Filter by topic | Filtrer par thème |
| `allN` | All {n} | Toutes {n} |
| `barsHeading` | Counts by person (shared scale) | Décomptes par personne (échelle commune) |
| `countsOrder` | Order of counts: {six labels joined by " · "}. | Ordre des décomptes : {six libellés séparés par « · »}. |
| `itemsOnTopic` | Items on this topic | Fiches sur ce thème |
| `summaryH` | Summary | Résumé |
| `deadlineOn` | Deadline {date} | Échéance : {date} |
| `juryTally` | AI jury: {k} of {n} say {verdict} | Jury d’IA : {k} voix sur {n} pour « {verdict} » |
| `chainSaid` | Said | Formulée |
| `chainConfirmed` | Confirmed | Confirmée |
| `chainPublished` (B2) | Published | Publiée |
| `chainByPerson` | By a person | Par une personne |
| `chainMajority` (B2) | AI jury majority | Majorité du jury d’IA |
| `chainStated` | Stated | Fixée |
| `chainInferred` | Inferred: end of term | Déduite : fin du mandat |
| `mShort` | Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec | janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc. |
| `otherLangName` (hidden) | Français (on `/en/`) | English (on `/fr/`) |

Reused unchanged: verdict, type, topic, kind and verifiability labels; `itemNo`, `withdrawnLabel`, `withdrawnH1`,
`withdrawnOn`, `notScore`, `verdictsMean`, `coverage`, `missing`, `openQuestion`, `evidence(n)`, `deadline`,
`noDate`, `dateNotStated`, `wording`, `transl`, `original`, `fullRecord`, `howDecided`, `howJury`,
`howDecidedLink`, `juryPerson.*`, `rulesApplied`, `correctionsIntro`, `correctionsAsk`, `topics`, `method`,
`corrections`, `requestCorrection`, `darkTheme`, `country`, `allCountries`, `order`, `byName`, `byItems`,
`noneTopic`, `people`, `tagline`, `rootLine`.

---

## 6. Acceptance checks (a reviewer can run or look)

Build a fixture site (`node src/site.js <tmp>`) from a test ledger that has: one item per verdict except
Unverifiable (zero), one French quote on `/en/`, one To be assessed item, one Pending item without summary, one
withdrawn item, one corrected item, juries of 2 (2 : 0), 3 (2 : 1) and 4 (3 : 1) votes, and one verdict changed
by a person against the jury.

| # | Check | How |
| --- | --- | --- |
| 1 | No outside requests | `grep -rE 'fonts\.googleapis|cdn\.tailwindcss|@import|<script src="http' <tmp>` → nothing |
| 2 | Two sizes, two weights | in `site.css`, every `font-size` is `var(--text)`, `var(--large)` or the mono 0.94em; every `font-weight` is 400/600 or a variable for them |
| 3 | Six counts everywhere, zeros shown | every six-count strip, legend, balance row and topic bar row has six entries in fixed order; the Unverifiable entry reads 0 |
| 4 | "Verified" never appears | `grep -riE 'verified|vérifié' <tmp>` → nothing outside quoted content |
| 5 | No percentages or thresholds from the templates | no `%` in rendered text except inside `style` attributes and recorded content; no "90%", "50%–89%" |
| 6 | A verdict never alone | every verdict tag on a card or row is followed in the same element by a summary, "What is missing: …", or (pending) a deadline line |
| 7 | Review mark | every card, row and item page shows "Reviewed by a person"; temporarily setting one entry's `reviewed` to `false` in a unit test shows "Not yet reviewed by a person" in the same place and style, switches the footer line, and the chain's last step to "Published · AI jury majority" |
| 8 | Jury block | 2, 3 and 4 members render; tally "3 of 4 say Came true"; each member's vote is written; no tally when k = 0; dissent not dimmed |
| 9 | Translation rule | on `/en/`, the French quote shows Translation first and "Original (French)" under it, in the page, never inside a closed `<details>` |
| 10 | What is missing | on the To be assessed item, heading and text are visible without any click, directly after the summary |
| 11 | Chain | ≥ 640 px horizontal, below 640 vertical; no step text wraps; every detail's full text is in the DOM |
| 12 | Anchors kept | `#src-{id}`, `#ev-{id}-{n}`, `#decided-{id}`, `#entry-{id}`, `#r-{id}`, `#c-{id}` still exist; links from item History and the withdrawn page reach Corrections entries |
| 13 | Withdrawn page | shows only number, notice, date, note, history line; nothing from any snapshot (existing test) |
| 14 | JavaScript off | Home shows 6 cards and the balance by topic; Person and Topic show every row; no filter control is visible |
| 15 | Filters | Home: search, country, kind, topic each narrow the cards and show "{k} of {n} items"; Person: verdict and topic filters combine, zero verdicts are disabled; Topic: country and order work |
| 16 | Contrast | text ≥ 4.5 : 1 and control borders ≥ 3 : 1 in both themes (pairs in §4); verdict hues and `--pat-ink` identical in dark |
| 17 | Width and zoom | no horizontal scroll at 320 px and at 200% zoom on every page; chain, tables and bar rows included |
| 18 | Targets and focus | header links, buttons, filters, selects and summaries ≥ 44 px; visible 2 px accent focus ring |
| 19 | French | every new key in §5 exists in both `T.en` and `T.fr` (extend the label-parity test); `/fr/` pages show no English label |
| 20 | Desk untouched | `git diff design/mockups/kanverify.css design/mockups/theme.js src/desk*` → empty |
| 21 | Ledger code untouched | `git diff` of the functions listed in §1 (a) → empty, except the one stylesheet line |
| 22 | Tests | `npm test` passes; each changed assertion in `test/site*.test.js` points to a row of this spec |

---

## Principles relied on

- **1 (a good question):** "What is missing" always open, directly under the summary; Unverifiable keeps its reason
  and its "wording itself" step.
- **2 (no source, no record):** the chain and Full record keep every document, address and fingerprint; abbreviations
  are visual only; invented chain steps, thresholds and history events from Stitch are dropped.
- **3 (one ruler):** one chip style and one tag style for six verdicts; six counts with zeros everywhere; dissenting
  votes not dimmed; the two review-mark states look the same and are equally visible; lists by name.
- **5 (keep it simple):** charts become server-rendered HTML with CSS patterns; the script shrinks to show/hide;
  donut, timeline, period layer and table layer cut; one hue set for both themes.
- **6 (backbone):** objections below, before the work.
- **8 (independence):** system fonts only, nothing loaded from other servers.

## Objections and risks

1. **The concept change is the founder's decision, and I carry it out, but I disagree on two points.** Home now has
   big counts, a "Status balance" and a "Recent" list: the brief excluded all three because they pull a chronicle
   towards a scoreboard and a news feed. Inside the layout I have removed what made them scores ("Verified",
   ratios, five verdicts). The risk that remains is reading the right half of the balance as "done" and the left
   as "failed"; the sub line names the six verdicts to counter it.
2. **D15 (publishing majority verdicts without a person) is the larger risk.** The mark is the only thing that
   tells a reader a verdict about a real politician was not checked by anyone. It is designed equal and visible,
   but it is small text. Until B1 lands, `reviewMark()` says "Reviewed by a person" for every item, which is true
   only because `confirm()` is the sole writer. If auto-publication ships before B1, the site would state something
   false. That is why §1 makes B1 a release gate.
3. **Method text is out of date in two places (B3):** "Nothing is published without this step" (false after D15),
   and "Partly came true … before the deadline" (OC-2 says after). Not in this spec's scope; must be fixed before
   launch, and B3 before B1.
4. **Person page shows the six counts twice** (the strip and the filter buttons). I kept both because Stitch has
   both; the strip could go. Cut candidate.
5. **Ellipsis in the chain (R4)** can cut mid-word ("Ministère de la Sa…"). The full text stays in the page, in a
   `title` and in Full record, so nothing is hidden from a screen reader, but a sighted phone reader sees less than
   the brief wanted. B4 would fix it with data; I recommend not adding a column for this.
6. **Home prints every item as a card, most `hidden`.** Fine at launch volumes; above about 1,000 items the page
   gets heavy and the filter should move back to `index.json`.
7. **`index.json` becomes unused** by our scripts. It stays, unchanged, because removing it touches high-risk code
   for no reader benefit now. Cut candidate after launch.
8. **Same verdict hues in dark (Stitch):** light tiles on a dark page; Pending (#F1EFEA) is the brightest tile and
   draws the eye slightly more than the others. It was already the lightest in the light theme. Accepted for
   simplicity; worth one look by the founder in dark mode.
9. **Stitch's own colours fail two checks**, fixed here: its outline #979490 is 2.8 : 1 on the paper, below 3 : 1 for
   control borders (we use `--edge`); its controls are about 34 px high, below the 44 px target (we raise them).
   The header and filter bar will be taller than in the Stitch preview.
10. **Accent used as decoration.** Stitch draws blue left rules on quotes, counters and open panels while its note
    reserves blue for links and focus. I kept the rules for the look, but not blue numbers, which would look tappable.
11. **`src/site.js` is high-risk and this is a large rewrite of its render half.** The risk is a regression in what
    is shown (the translation rule, the withdrawn page, the jury line). Checks 9, 12, 13 and 21 target exactly that;
    keep the existing tests and change an assertion only where this spec says so.

## Not done and not verified

- No mockup HTML in `design/pages/`: the Stitch export is the visual reference and this spec is the delta. No
  screenshot was rendered; the contrast figures above were computed from the hex values, not measured on screen.
- The Stitch mobile, dark and French variants were read as code only (they are the same responsive files).
- No accessibility-review or critique skill was run on this spec.
