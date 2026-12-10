# Public site v3: Stitch fidelity (every difference, one row each)

- Role: designer (Opus 5.5). Date: 2026-12-08. For: the developer, then one review.
- Founder, 2026-12-08: "除了字体能有微小改动之外，其他的都要按那个来" (only fonts may differ slightly; everything
  else follows Stitch). He confirmed the same day, through the coordinator: **colours too**, even ones that fail
  a contrast check. **Content** stays ours: real items, our six verdicts and their labels, our rules text, real counts.
- This **supersedes `design/site-v2.md`** wherever v2 says "Stitch's X is replaced by…" for anything visual. The v2
  data rules (B1 to B5, anchors, the "data functions untouched" check) still apply.
- Compared: Stitch `stitch_kanverify_public_verification_portal/*/code.html` against the fixture build
  (`/en/` preview) and `src/site-assets/site.css`. Stitch's `_mobile`, `_desktop` and `_dark_*` files are the same
  responsive HTML (dark adds `class="dark"`), so each row covers 375 px, 1440 px, light and dark unless it says so.

**Classes.** V = visual or layout: make it like Stitch. F = font: may stay slightly different. R = Stitch has no
place for a piece of our real content, or a written rule forbids what Stitch shows; each R gives the Stitch-faithful
placement. Only one R needs a founder choice (Q1).

---

## 1. Every page

| # | Stitch | Today | Class |
| --- | --- | --- | --- |
| G1 | Header row 1, left: wordmark; on inner pages "← Home" link (accent, underlined) beside it | Wordmark + nav "Topics · Method" | V |
| G2 | Language: a bordered **button-look** control (surface fill, 1 px outline, radius 4, padding 4 × 8, 17/600 accent): "FR" / "EN" | Bare bold link | V (keep it an `<a>` to `otherPath`; looks like Stitch's button) |
| G3 | Theme: same bordered control, label names the target: "Dark" / "Light" (FR "Sombre" / "Clair") | "Dark theme", accent fill when pressed | V |
| G4 | Controls are padding-sized (≈ 34 px high): header controls, selects, inputs, filter buttons, chips, accordion rows, language links | 44 px minimum everywhere | V (drop every `min-height: var(--target)`) |
| G5 | Header row 2 left: "{short date} · +{n} added" ("29 Nov 2026 · +3 added"; FR "29 nov. 2026 · +3 ajoutées") | "Updated 7 December 2026 · 7 new items" | V (date only when n = 0) |
| G6 | Header row 2 right: "Change log →" on Home, Person, Topic, Item; "Corrections →" on Method, Corrections, Withdrawn | "Corrections →" everywhere | V (both go to `/{lang}/corrections/`) |
| G7 | Header is the first block inside the page container (max 80rem; padding 16 / 32 px; top padding 24 / 32 px): gap 8, bottom rule, pb 16; row 2 has its own top rule and pt 4 | Full-width header outside the container, extra `::after` rule, other paddings | V |
| G8 | Page = one column, 48 px between blocks, no extra `main` padding | `main` padding 32 / 48 px | V |
| G9 | Footer: only the muted quiet line, top rule, pt 16 (Home: no rule) | Link row + "Every verdict rests on original documents…" + quiet line, padding 32 / 48 | V (see R1 for the one link kept) |
| G10 | Every border, including inputs, selects, buttons, chips: outline `#979490` light / `#6A6A67` dark | `--edge` `#85827a` / `#7f7c75` on controls | V (delete `--edge`) |
| G11 | Swatch: 14 px square, 1 px stroke inset, pattern drawn as 3 lines (5 dots) inside a 2 px margin | CSS repeating gradient at 4 px pitch, edge to edge (denser) | V (use Stitch's inline SVG strings; static, no data) |
| G12 | Swatch to label gap 4 px | 8 px | V |
| G13 | Verdict chip has no border | 1 px `--edge` border | V |
| G14 | Bar segments: Unverifiable lines at 4 px pitch; 4 px gap each side of the 2 px centre line | 8 px pitch; no gap | V |
| G15 | French labels as Stitch wrote them ("Élément", "Journal →", "Dossier complet", "Récents", "Sujet", "Fondé sur, par ordre chronologique"…), except the verdict labels, which already match | Our `T.fr` labels ("Fiche", "Thème"…) | V |
| G16 | Serif: "Source Serif 4" loaded from Google Fonts | System serif stack (Iowan, Charter, Sitka, Cambria, Georgia) | F (keep: no outside server, decision 0001, principle 8) |
| G17 | Sans: config says `"system-ui"` in quotes, which browsers read as a font *named* system-ui, so Stitch actually renders generic sans-serif (Arial on Windows, Helvetica on Mac) | Real `system-ui` (Segoe UI on Windows) | F (keep, or switch to an Arial / Helvetica stack to look closer; either is fine) |
| G18 | `-webkit-font-smoothing: antialiased` on body | Not set | F (add; one line) |
| G19 | No link to Method or to any topic page from Home, Person or Item; no "Request a correction" anywhere | Header nav, footer links, item-page "Request a correction" | **R1**, placement below |

**R1, placement (no question).** Our content has a Method page, topic pages and a correction address; Stitch has
no slot for links to them. Use Stitch's own link styles, nowhere new:
- Topics: Home status-balance row labels become links to the topic page, styled like Stitch's topic-page bar
  names (accent, 600).
- Method: one link "Method" after the quiet footer line, same muted size, accent.
- Request a correction: the address goes into the Corrections page lead paragraph (C1). The item page drops its
  line; its "Change log →" link leads there.

## 2. Home (`kanverify_home_*`)

| # | Stitch | Today | Class |
| --- | --- | --- | --- |
| H1 | Tagline inside the header, between row 1 and row 2, muted | Separate block under the header | V |
| H2 | Counter strip look: accent 2 px left rule, number 24/600 **in accent**, label 17/400 ink, no swatch; same column count at every width; bottom rule, pb 16 | Ink numbers, swatch + label, 3 × 2 / 6 × 1 | V |
| H3 | **Three** counters: Logged · Verified · Pending (not due) | **Six**, one per verdict, zeros shown | **R → Q1: A (founder 2026-12-08)** |
| H4 | Filter bar always visible; placeholder "Person or topic..."; Country first option "All"; label "Type" with "Public figure / Party" | Hidden until the script runs; "Name, topic or words"; "All countries"; "Kind" with "Party / Person" | V (search still matches quote text: behaviour only) |
| H5 | No "{k} of {n} items" / "Clear filters" line | Visible line above the cards | V (keep the count only as a visually hidden live region) |
| H6 | Status balance head: heading + sub on the left, the two buttons on the right of the same row (wraps); section bottom rule, pb 24 | Stacked; buttons hidden until the script runs | V |
| H7 | Buttons "People / Country → Theme", "Theme → Country" (FR "Personne / Pays → Thème", "Thème → Pays") | "By topic", "By country" | V (first = by topic, second = by country, as in Stitch's script) |
| H8 | Sub: "Left: unverified / not due · Right: verified outcomes (by theme)." / "(by country)." | Six-verdict sentence | V |
| H9 | Legend between a top and a bottom rule, py 4; two groups, left-of-line verdicts left, right-of-line verdicts right | One flowing list, no rules | V |
| H10 | Legend has five entries (no Unverifiable) | Six | **R**: our six verdicts are content. Put Unverifiable first in the left group, exactly as Stitch's topic-page legend shows six |
| H11 | Row: label · bar · ratio, 3 / 7 / 2 of 12 from md; below md label 9 + ratio 3, bar full width under; ratio "{left total} / {right total}" ("0 / 2") | 3 / 5 / 4, six counts "0 · 1 · 0 · 1 · 0 · 0" | V (real totals; keep the six counts as visually hidden text) |
| H12 | Row label plain 600 ink | 400 accent link | V, except it stays a link per R1 (Stitch's topic-page link style) |
| H13 | Rows 8 px apart, no divider lines | Divider line above each row | V |
| H14 | "Recent" heading left, sub right on one line; sub "Recently published and verified items." | Stacked; "Newest first, by date of first publication." | V |
| H15 | Card head: name (24/600 sans) left, short date right ("14 Mar 2028"), same line | Name, then "Said 17 March 2022" on its own line | V |
| H16 | One serif quote, accent 2 px rule, **8 px** left padding, 3 lines | 16 px padding | V |
| H17 | Card quote is single-language only (all Stitch quotes are English) | Translation + "Original (French)" | **R**: decision 0007 addendum (line 50): "the original is never hidden". Placement: Stitch's item-page quote block in small: translation (sans) then "Original (French): …" (serif) under one accent rule; 2 lines each, so the original is never clipped away |
| H18 | Card foot, muted, pinned to the bottom: verdict tag on its own line; "Promise · Transport"; reason, 2 lines | Tag · type · "Reviewed by a person" on one line; then the reason | V (review mark: see risks 6) |
| H19 | To be assessed card: reason as plain text | Bold "What is missing:" prefix | V (the text is still the open question; principle 1 holds) |
| H20 | Card is not a link, no hover | Whole card is a link, name underlines on hover | V (keep the link, drop the hover underline: no visible change) |
| H22 | (Founder 2026-12-08, supersedes the left group of H10 and the sub-lines of H8 and P4.) The balance splits as the counters do: left of the line To be verified (Pending, To be assessed), right of it Verified (Came true, Partly came true, Did not come true, Unverifiable). Legend groups, bar segments and "{left} / {right}" follow; sub-lines "Left: to be verified · Right: verified (by theme)." / "(by country)." / Person without the bracket; FR "Gauche : à vérifier · Droite : vérifiées (par thème)." / "(par pays)." | Unverifiable left of the line | V (founder) |
| H21 | "People and parties"; each line one accent link "Name · Public figure · Canada · 1 item", py 16, rules top, between and bottom | "People and parties on record"; name ink + muted kind · country, count right-aligned | V |

## 3. Person (`kanverify_person_*`)

Header, counters (H2, H3 / Q1) and footer as above.

| # | Stitch | Today | Class |
| --- | --- | --- | --- |
| P1 | Identity block: gap 8, bottom rule, pb 24 | No rule | V |
| P2 | Meta line without extra links | Wikidata link when present | V |
| P3 | Coverage names the documents: "These 18 items come from 3 documents (A, B, C). Anything … is not recorded here." | "…from 3 documents, listed below with the items taken from each…" | V (real titles, each once) |
| P4 | Side column: heading, sub "Left: unverified / not due · Right: verified outcomes."; **no legend**; rows = label + ratio on line 1, bar under, no dividers | Six-verdict sub, legend, six-count text, dividers | V |
| P5 | Verdict filter buttons visible, right under the rows; label 400, count 600 right; pressed = accent **border** only | Hidden until script; pressed = accent fill | V (zero still `disabled`) |
| P6 | "These are counts, not a score." alone | Plus link "What the verdicts mean" | V |
| P7 | Topics block: top rule, pt 16, chips always visible, count in the same weight | Hidden until script | V |
| P8 | Group head: serif title left, meta right, same line; meta "Published 12 Jan 2026 · 8 items" (verb by source kind: Published / Broadcast / Delivered; short date) | Meta under the title: "Platform · Published 1 January 2025 · {role} · 1 item" | V (role stays on the item page, "Where it was said") |
| P9 | Closed row: full serif quote (not clipped), then verdict tag; "+" right | Quote clipped to 2 lines; meta line (tag · type · said · deadline · review); reason | V, with P10 and P11 |
| P10 | Closed row shows the verdict **without** its reason (reason only after opening) | Reason under the meta line | **R**: `.claude/agents/designer.md` line 33 and `design/DESIGN.md` rule 1: no verdict without its basis on the same screen. Placement: the reason as a muted 2-line paragraph right under the tag, exactly Stitch's home-card pattern (and Stitch's own system note: "every verdict is followed by two lines") |
| P11 | Row quote single-language | Translation + original | **R**: decision 0007 addendum, as H17, same placement |
| P12 | Open panel (accent rule, pl 16, gap 8): one ink sentence "Based on: {source}, {locator}, and {evidence title} ({publisher}, {date})."; then a bottom line with a top rule: muted "Deadline: {date} · Confirmed by a person on {date}" left, "Full record, item N" (600, accent) right | "Based on" heading + bullet list; dates paragraph; link paragraph | V (reason not repeated, it is already shown closed) |
| P13 | First row of the page open by default | All closed | V (`open` on the first row) |

## 4. Topic (`kanverify_topic_*`)

| # | Stitch | Today | Class |
| --- | --- | --- | --- |
| T1 | Title block holds h1, sub and the counters, one bottom rule; sub "4 public figures · 14 items recorded across France, Sweden, and Canada" | Sub "2 items · France"; counters separate | V (real numbers and countries) |
| T2 | Topic chips padding 4 × 8 | 44 px chips | V |
| T3 | Country and Order always visible; options "By name", "By number of items" | Hidden until script; "by name" | V |
| T4 | Legend between rules; bar row name **and** country inside one accent 600 link ("Amara Okafor · Canada"); no dividers; section bottom rule, pb 24 | Name link 400 + muted "· France"; dividers | V |
| T5 | No "No items on this topic: …" line | Present | V (see risks 4) |
| T6 | Items heading "Recorded items in Health" | "Items on this topic" | V |
| T7 | Closed row: "Name · Country" (600), quote, tag | "Name · Topic", quote, meta, reason | V, plus P10 and P11 |
| T8 | First row open by default | Closed | V |

## 5. Item (`kanverify_item_341/342/345/346/347_*`)

| # | Stitch | Today | Class |
| --- | --- | --- | --- |
| I1 | Meta "Item 342 · Promise · Health", all plain | Topic is a link | V |
| I2 | h1 name: ink, underline in outline colour, accent on hover | Accent link | V |
| I3 | Quote block: py 4, 16 px between the Translation and Original groups, 4 px label to text | 8 px plus extra margin | V |
| I4 | After the chip: "as of {short date}" (decided verdicts), "deadline {short date}" (To be assessed), "due {short date}" (Pending), nothing (Unverifiable) | "Deadline {long date}" for all | V (date = `claim.deadline`) |
| I5 | **Amended 2026-12-10 (founder: "change from company names to model names … each model gets its logo, plus the name, e.g. GPT 6, Opus 5, Mistral 4"):** members are now maker logo · model name (family + major version) · vote pattern; rule, logos and order in components.md "Juror names and logos". Stitch's original row follows. Jury, unanimous (342): one line "AI jury" (600) · members = outline pattern icon in text colour (no hue) + company · muted "2 / 2 Partly came true"; then the person line. Split (341): "AI jury: 3 of 4 say Came true" (600), then the members line, then the person line | One layout: tally, "Company: vote" with filled swatches, person line | V (each vote as visually hidden text next to the company: no visible change, screen readers still get it) |
| I6 | Dissenting member in muted ink | Same ink as the others | V |
| I7 | No "How it was decided · How the jury works" line | Present | V |
| I8 | Columns: 32 px gap at every width | 48 px below lg | V |
| I9 | "Based on, in date order" (600) with top rule and pt 24 | "Based on", no rule | V |
| I10 | Chain horizontal at **every** width (one column per step, also at 375 px); text wraps, no ellipsis; labels plain ink | Vertical below 640 px; one line with ellipsis; labels are links | V (anchors stay in Full record) |
| I11 | Chain words: "Evidence" (number only when there are several); Confirmed detail "Person" | "Evidence 1"; "By a person" | V |
| I12 | Full record rows: title only + sign; **Evidence 1 open by default**; panel (accent rule, pl 16): ink line "{kind}, {publisher} — {title} (published {date}, {locator})." then muted excerpt | Closed; grey sub-summary; quote block + `dl` grid | V (address, retrieval date and fingerprint follow as further muted lines, no grid; a translated excerpt keeps Translation / Original per 0007) |
| I13 | "Where it was said" panel: "Document: {title}, {locator}." + muted "Speaker: … · Date: … · Original language: …" | `dl` grid | V (same extra lines as I12) |
| I14 | Rules box head: "Rules applied, version N" + rule sentences as muted paragraphs, bottom rule | Bulleted list with rule-id links | V (ids dropped here; rules pages stay linked from Method) |
| I15 | Rules accordions: title only; py 8; open panel with an **outline-colour** left rule | Grey sub-summaries; no panel rule | V |
| I16 | Jury table "Reviewer · Verdict · Basis", Basis = each model's reasoning | "Company · Model · Instructions · Vote" | **R**: `db/schema.sql` lines 329–330: a vote's reasoning is never published. Placement: Stitch's three columns; third column headed "Model", showing "{model} · {instructions}" (mono). **Amended 2026-12-10:** the first ("Reviewer") cell shows maker logo + model name (e.g. GPT 6) instead of the company; the third column keeps the full recorded id (components.md "Juror names and logos") |
| I17 | Last table row "Human editor · {verdict} · Confirmed on {date}" | No person row | V (only when a person confirmed) |
| I18 | History: plain muted lines "{date} · {sentence}", last line ink | List with verdict chips | V (sentences from ledger entries only: "Verdict first published: X", "Verdict changed by a person: X → Y", "Withdrawn") |
| I19 | No "Request a correction (Item N)" line | Present | V (per R1) |
| S1 | To be assessed (345): left column starts with "What is missing" (serif h2); no Summary heading | "Summary" then "What is missing" | V (if a summary exists it becomes a second, muted paragraph under it, Stitch's 342 pattern) |
| S2 | 345 chain: Said · Deadline "Passed" · Evidence "Awaiting" with a grey circle | Said · Deadline "Stated" | V ("Passed" = deadline before today; the Evidence step has no detail: Stitch's "Ed. Min." is invented) |
| S3 | Unverifiable (346): no date after the chip; "Based on" is one text line "The wording itself · Vague · no deadline", no chain graphic | Chain with a "The wording itself" step (not visible: fixture has no Unverifiable item) | V |
| S4 | Pending (347): "Summary" always shown | No Summary when the record has none | V (`summary_{lang}`, else our method's Pending meaning: "Not due yet, and no result to record yet.") |
| S5 | 347 chain: one vertical step: circle, "Deadline", "{short date} · Stated in {source title}" | Said + Deadline, horizontal | V ("Inferred: end of term" when inferred) |
| S6 | 345 / 346 / 347 rules box: heading + one line, no accordions | Accordions shown when data exists | V, content-led: show only accordions whose content exists, in the 342 style |

## 6. Withdrawn (`kanverify_item_339_withdrawn_*`)

| # | Stitch | Today | Class |
| --- | --- | --- | --- |
| W1 | Left-aligned column, max 65ch, py 16, 24 px gaps | Centred 44rem | V |
| W2 | h1 "This item has been withdrawn from the archive." | "This item was withdrawn" | V |
| W3 | "Withdrawn on 18 November 2026" (no full stop) | With full stop | V |
| W4 | Ends with "Corrections →" (600, accent) | "Published … · withdrawn … · listed on Corrections" | V (link to `#entry-{id}`) |

## 7. Corrections (`kanverify_corrections_*`)

| # | Stitch | Today | Class |
| --- | --- | --- | --- |
| C1 | Lead muted, block with bottom rule: "A plain dated record of changes, translations fixed, and items withdrawn from the archive." | Ink, no rule; our sentence | V (drop "translations fixed": we do not list them; add the correction address sentence here, R1) |
| C2 | Column max 42rem | 44rem | V |
| C3 | Entry: short date; "Item 341" (600, ink); withdrawn as "Item 339 (Withdrawn)"; one ink sentence; no top rule on the list | Long date; accent link; "Withdrawn" on its own line; swatch tags "A → B" | V (keep the link, ink colour; sentence "Verdict changed from Came true to Did not come true.") |
| C4 | No address paragraph under the list | Present | V (moved to C1) |

## 8. Method (`kanverify_method_*`)

Content stays ours (`design/mockups/method.{lang}.html`): Stitch's text is invented and its "50% to 89%" rule
contradicts decision 0008 and OC-2.

| # | Stitch | Today | Class |
| --- | --- | --- | --- |
| M1 | h1 "Method, version N" + muted lead; block with bottom rule; column 42rem | "Method", ink lead, 44rem | V |
| M2 | Contents: plain block, "Contents" (600), decimal list inside, bottom rule | White bordered card, no heading | V |
| M3 | Section headings numbered ("1. What is recorded"), serif; each section has a top rule + pt 24, 32 px apart | Unnumbered, 48 px margin, no rule | V |
| M4 | Verdict rows: chip column 12rem, rows between top and bottom rules | Same, chips with border (G13) | V |
| M5 | Line under h1 is the page's own lead | Our lead sentence | V (style only; text ours) |

## 9. Language choice (`kanverify_language_choice_*`)

| # | Stitch | Today | Class |
| --- | --- | --- | --- |
| L1 | Wordmark and the two links only | Plus two tagline lines (fr, en) | V |
| L2 | 48 px wordmark to links; links padding 24 × 16, 32 px apart, underline offset 8 | 16 px; offset 4 | V |

**Dark theme:** no difference beyond G10 (Stitch's dark outline `#6A6A67` also on controls). **Mobile:** no
difference beyond rows already listed (counters stay one row: Q1; chain horizontal: I10; header no nav: G1).

---

## 10. Not a design difference

**Stitch's invented content, replaced by our data (do not copy):** all names, quotes, figures and dates; the
"90%+ / 50%–89%" criteria and rule sentences; history events "Evidence attached", "AI jury assessment completed";
the jury "Basis" texts; 347's "Verification will begin after … against …"; 345's "Ed. Min."; Corrections'
free-text notes for non-withdrawals (B5, not recommended); type "Statement" (we have Promise / Prediction); the
Method text; "version 12".

**Differences that come only from the fixture test data** (the founder should not judge the design by them):
- Placeholder quotes ("We will do X before 2027."), "Summary of the outcome.", the same said-date on every card,
  `example.org` addresses, fingerprints "aaaa…", model names "anthropic-model".
- Three subjects and item numbers 1–8 instead of 339–347.
- Three groups all titled "Programme 2022" on the person page: three separate sources with the same title.
- "Published 1 January 2025" for a 2022 programme.
- "7 new items": every fixture item was published on the same day.
- No Unverifiable item, so state 346 cannot be seen in the preview.

**Not fixture, a bug:** the header "Topics" link goes to `/topic/economy/`, the first topic in the list, which has
no items. It disappears with G1 anyway.

## 11. Work list for the developer

`src/site.js` is high-risk (decision 0022): change only render functions, labels and CSS. The reviewer checks that
`git diff` shows no change to `readLedger`, `model`, `checkLabels`, `counts`, `indexJson`, `rulesVersions`,
`checkOutDir`, `buildSite`.

1. `site.css`: tokens (delete `--edge`; borders = outline), padding-sized controls (G4), chip without border,
   header, footer and page rhythm (G7–G9), smoothing (G18).
2. `shell()`: G1–G6, footer quiet line + "Method" link (R1).
3. Shared helpers: `swatch()` as Stitch's inline SVG; tag gap; legend in two groups with rules; balance row with
   ratio + hidden six counts; counter strip (wait for Q1; build the look H2 first).
4. Home: H1–H21.
5. Item: I1–I19 and S1–S6 (`claimPage`, `juryLineHtml`, `rulesBlock` markup, history lines, Full record panels).
6. Shared row, then Person (P1–P13) and Topic (T1–T8).
7. Withdrawn, Corrections, Method (CSS), Language choice.
8. `views.js`: filters always visible; live count visually hidden; verdict button pressed = border; Stitch's group
   labels and sub-line swap.
9. Labels in `T` (English and Stitch's French, G15). Update test assertions, each pointing to a row number here.

## 12. Questions for the founder

**Q1 (H3).** The counters at the top of Home, Person and Topic, in Stitch's style:
- **A.** Stitch's three: "Logged · Verified · Pending (not due)", with real counts (Verified = Came true + Partly
  came true + Did not come true). "To be assessed" and "Unverifiable" then appear only in the status balance.
- **B.** The same Stitch cells, six of them, one per verdict with our labels and zeros (three per row on a phone,
  six in a row on a computer).

Designer recommends **B**: your instruction keeps "our six verdicts and their labels", and with A "To be assessed",
the open questions (principle 1), drop out of the headline count.

**Founder's answer (2026-12-08): A, Stitch's three counters, redefined.** Logged = all items. Verified = Came true +
Partly came true + Did not come true + Unverifiable. The third counter is renamed "To be verified" (FR "À vérifier")
and counts Pending + To be assessed. Logged = Verified + To be verified. The designer's recommendation (B) stays
on record as dissent; "To be assessed" and "Unverifiable" remain visible in the status balance and on each row.

---

## Principles relied on

- **1 (a good question):** "What is missing" opens the To be assessed page (S1), reasons stay visible next to every
  verdict (P10), and "To be assessed" stays visible in the status balance (Q1: founder chose A, three counters).
- **2 (no source, no record):** Full record keeps address, retrieval date and fingerprint (I12, I13); invented
  steps, thresholds and events are not copied.
- **3 (one ruler):** one chip, one tag, one row for all six verdicts; the dissent styling follows Stitch for
  everyone alike.
- **5 (keep it simple):** most rows are CSS or wording; the only new markup is copied from Stitch.
- **6 (backbone):** the objections below are said before the work, then the founder's instruction is followed.
- **8 (independence):** no web font from Google (G16).

## Dissent and risks

1. **Contrast and size (noted once, as asked).** Stitch's light outline `#979490` is 2.8 : 1 on the paper, under
   the 3 : 1 WCAG 1.4.11 asks for the borders of inputs and selects; dark `#6A6A67` passes (3.3 : 1). Controls
   become ≈ 34 px high: within WCAG AA (24 px), below the 44 px we used before. Carried out as instructed.
2. **Two names for one link (G6).** Stitch says "Change log →" on some pages and "Corrections →" on others for
   the same page. Copied as is; I would use one name.
3. **Sub-line wording (H8, P4).** "Left: unverified / not due · Right: verified outcomes" calls Unverifiable and
   To be assessed "unverified", and Did not come true a "verified outcome". Readable, but looser than our verdict
   words. Copied.
4. **Lost information, by choice of the layout:** "No items on this topic: …" (T5), the item's role on the person
   page (P8), rule-id links in the rules box (I14), "Request a correction" on the item page (I19). None is required
   by a written rule; all remain reachable elsewhere.
5. **Two visible deviations stay (P10, H17 / P11)**: the reason under each row's verdict and the original under
   each translation. Both are written rules; they add lines Stitch did not draw.
6. **Decision 0023 is decided but not built.** Today every item is confirmed by a person, and Stitch's
   "Confirmed by a person on …" lines say so; the card mark "Reviewed by a person" and the footer line go (H18,
   G9). Once majority verdicts publish without a person, the site must say it: the Stitch-faithful slots are the
   card type line ("Promise · Transport · Not yet reviewed by a person"), the row's bottom line and the item's
   person line. This must be settled before 0023 ships.
7. **Chain at 320–375 px (I10).** Four columns of about 70 px: labels such as "Confirmed" or long publisher names
   wrap word by word. Stitch accepts it; it will look cramped on small phones.
8. **Method text is still out of date (site-v2 B3)**, unrelated to this layout; must be fixed before launch.
9. **Another large rewrite of the render half of a high-risk file.** The translation rule, the withdrawn page and
   the jury line are the regression risks; keep the existing tests for them.

## Not done and not verified

- No screenshots compared: Stitch and the build were compared as code (HTML classes and the CSS), not rendered
  side by side. The contrast figures were computed from the hex values.
- The French fixture pages were not read row by row; G15 covers the labels in general.
- No skill (critique, accessibility-review) was run on this document.
