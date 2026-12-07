# Review desk v2: developer spec

- Role: designer (Opus 5.5). Date: 2026-12-06. Status: for the developer, Monday 2026-12-07.
- Visual reference: `stitch_kanverify_review_desk/` (founder approved the direction on 2026-12-06). It is **only** a
  picture. Build it with our stack: server-rendered HTML in `src/desk-view.js`, plain CSS in `src/desk-assets/desk.css`,
  keys in `src/desk-assets/desk-client.js`. No Tailwind, no web fonts, nothing loaded from another server.
- Binding inputs:
  - `design/stitch-critique-2026-12-06.md`: the founder's decisions (D13) and his answer to the objections (D14).
  - `design/stitch-brief-desk.md`.
  - `design/review-desk.md`: behaviour, keys and the desk log. Unchanged unless this file says otherwise.
  - `design/tokens.md`.
- Scope: the **verdict queue** (D1 to D6 below). The candidate queue keeps its layout. It picks up the new header,
  type, buttons, dialogs and disabled style because it uses the same `desk.css`.

---

## 1. Scope and order of work

### 1a. View only (normal review)

These steps touch `desk-view.js`, `desk.css` and `desk-client.js`, plus **one line** in `desk.js` `verdictPage()`
(§3 V1). That line passes data to the view. The confirm path, `jury.js` and `ledger.js` are not touched.

| Step | What | Files |
| --- | --- | --- |
| A1 | Tokens, two sizes, two weights, no hyphenation, line length, disabled style (§4) | `desk.css` |
| A2 | Header: tabs, "Item n of N", "Today" popover, page-language indicator (§2.1) | `desk-view.js` `header()` |
| A3 | Action bar: one row, a "More" menu, adopt keys as one group (§2.1) | `desk-view.js`, `desk.css`, `desk-client.js` (close the menu after a click) |
| A4 | Verdict page regions in the new order: banners, promise, decision, jury and evidence, Details (§2.2) | `desk-view.js` `renderVerdictPage()` |
| A5 | Page language and the **L** key (§5) | `desk-view.js`, `desk.css`, `desk-client.js` |
| A6 | Jury seats, including reserved members (§2.2, F2) | `desk-view.js`, plus the one line in `desk.js` `verdictPage()`: `jury: loadJury()` |
| A7 | Undo toast with a countdown bar (§2.7) | `desk-client.js` `startCountdown()`, `desk.css` |
| A8 | Vague item page and edit dialog (§2.5, §2.6) | `desk-view.js` `renderDirectPage()`, `verdictEditForm()` |
| A9 | Visible note on text that holds an undecoded HTML entity (§7, stopgap) | `desk-view.js` |
| A10 | Update the markup assertions in `test/desk.test.js` that A4 breaks. Do not remove logic tests | `test/` |

Order: A1 first (it fixes most of the reading problems on its own), then A2 to A4, then the rest in any order.

### 1b. High risk under decision 0022 (separate tasks, separate review)

| # | Change | Where | Gate |
| --- | --- | --- | --- |
| B1 | **The majority pre-selects (F4).** 3 : 1 and 2 : 1 pre-select a majority vote; a tie goes to the founder | `desk.js` line 889 (`preselect`), the stop text at lines 899–902, `group` at line 914. The confirm path reads `view.preselect` at lines 1090 and 1156 | **Do not build until there is a decision record and a methodology note (Monday).** Until then, today's behaviour stays: anything other than unanimity is a split, nothing is pre-selected, and C stays disabled until a vote is adopted. Fable review: it changes what gets published |
| B2 | **Fix the entity decoding at intake** (§7) | `src/extract.js` `ENTITIES`/`decodeEntities`; `src/legifrance.js` `add('titre'…)` and `add('JORF'…)` | Write the regression test first (decision 0019). The fix changes archived text, and existing packs may stop passing the verbatim check. Coordinator decides re-cutting. It changes published excerpt text, so Fable (or that day's stand-in) reviews it |

Nothing else in this spec touches the confirm path, the jury rules or the record format.

---

## 2. Layout per screen

### 2.0 Frame (all screens)

| Measure | Value |
| --- | --- |
| Container | `max-width: 84rem` (1344 px) including 24 px side padding, centred |
| Content width at 1440 | 1296 px |
| Content width at 1280 | ≈ 1217 px (1232 minus the scrollbar) |
| Gap between regions | 24 px (`--s5`) |
| Card padding | 24 px; gaps inside a card are 16 px |
| Grid gap between columns | 32 px (`--s6`) in a card; 24 px between cards |
| Below 1024 px | one column (existing breakpoint); not a target |

### 2.1 Shared bars

**Header** (sticky top, `--surface` fill, 1 px `--rule` bottom border, min-height 56 px, one row):

| Left | Right |
| --- | --- |
| "KANVERIFY review desk" (600) · tab "Verdicts · N left" · tab "Candidates · N left" (Verdicts first; the current tab has a 3 px `--accent` underline and 600) | "Item n of N" · "Today" (a `<details>` popover, no JS) · "Page language: English **L**" (verdict queue only) |

The "Today" popover is a two-column `<dl>`. It shows Auto-accepted, Accepted, Rejected, Confirmed, Sent back, Rejected
items, Human time, Candidates avg and Verdicts avg, with values from `d.today` (§3 H4).

**Action bar** (sticky bottom, `--surface` fill, 1 px `--rule` top border, one row, `flex-wrap: wrap` only as a fallback):

| Left group | Middle | Right group |
| --- | --- | --- |
| **C Confirm and publish** (primary) | "Adopt vote" label, then one key-cap button per vote: **1** **2** … (accessible name "Adopt vote n") · **E** Edit summary · **S** Skip · **More ▾** (`<details>` menu: **B** Send back… · **K** Wrong kind… · **X** Reject item… · **T** Tick "…" as official, only when `v.officials.length`) | **Z** Undo · **Q** Candidates · **?** Keys |

- The keys B, K, X and T work with the menu closed. The client finds `button[data-key]` anywhere in the DOM.
- Width check at 1280 with 4 votes: C ≈ 230, adopt group ≈ 280, E ≈ 150, S ≈ 80, More ≈ 90, right group ≈ 300, plus gaps,
  ≈ 1180 px. It fits in one row.
- **The quiet line "C publishes permanently; Z undoes within 5 s" moves out of the bar into the decision card footer.**
  Stitch had it as a second line in the bar. A one-row bar keeps more of a 900 px screen for reading.

### 2.2 D1: verdict ready to confirm (votes agree, no stops)

Regions, top to bottom:

| # | Region | 1440 | 1280 | Was (today) |
| --- | --- | --- | --- | --- |
| 1 | Banners (only when needed, §2.3) | full width | full width | the heavy "Confirm = publish" box sat here on every item: **removed**; its words go to the decision card footer and the toast |
| 2 | **Promise card.** Header row: speaker line, left; "Promise #341", right. Body: 7 / 5 columns. Left: quote (24 px serif), meta line, Source passage (P). Right: criteria, in the page language. Footer: two-node rail (said → deadline) | left 737, right 527 | left ≈ 693, right ≈ 492 | the same panel, but the meta was a `<dl>` and both criteria were shown |
| 3 | **Decision card** ("What C will publish", `<h1>`): 5 / 7 columns. Left: status line, verdict (large swatch + 24 px label), "chosen" line. Right: summary (page language), "Also published: the French summary (**L**)", what is missing (when present), footer "Based on excerpts [1] [2] [3]" · "C publishes permanently; Z undoes within 5 s", collapsed "Rules applied (n)" | left 527, right 737 | left ≈ 492, right ≈ 693 | was the last panel, below evidence and votes: **moves up to second place** |
| 4 | **Jury and evidence**: two cards side by side, equal height. **2 votes: 6 / 6.** **3–4 votes: 7 / 5.** Vote cards are always stacked one per row, never 2 × 2 (2 × 2 gives ≈ 340 px cards, ≈ 38 characters a line) | 2 votes: 636 each; 3–4 votes: 742 / 530 | 2 votes: ≈ 596 each; 3–4: ≈ 700 / 500 | evidence on the left (5), votes on the right (7) in 3 narrow columns: **swapped, votes stacked** |
| 5 | **Details** (`<details>`, collapsed): summary line "Item #341 · auto-accepted · jury round 1"; inside, a 3-column `<dl>` (§3 D-rows) and the "Evidence packs without a workspace item" list | full width | full width | was the `screen-title` line under the h1 and the "Clipped by" line in the evidence panel |
| 6 | Action bar | — | — | 11 equal buttons, two rows |

Line lengths: at 6 / 6 the vote and evidence text runs ≈ 588 px, about 65 characters. At 7 / 5 the evidence text runs
≈ 482 px (1440) or ≈ 452 px (1280), about 52–55 characters. All are within 45–75.

### 2.3 D2: blocked (`v.stops` not empty and not only the split stop)

- **Banner at the very top of `main`, before the promise card**, `role="alert"`, `id="stops"`:
  - first line: "Cannot publish yet:" (600);
  - then one `<li>` per stop, worded with `blockerText()` (bilingual gaps keep their sub-list `v.bilingual`);
  - after each stop, the hint from the table below.
- The decision card status line says "Cannot confirm yet: see the top of the page". The verdict still shows, so the
  founder can read it.
- C is disabled (§4.6) and carries `aria-describedby="stops"`.
- Excerpts that lack a translation say so in their own header, e.g. "English translation missing" (ink, 600), for
  `!x.text_en` (or `!x.text_fr`) when the source language is not that language.
- No buttons inside the banner (Stitch had S and B there). Keys are named in the text only.

| Stop matches (regex on the stop text) | Hint appended |
| --- | --- |
| `/open the original first \(O\)/` | "Press O to open it." |
| `/tick it \(T\)/` | "Press T." |
| `/needs a summary\|has no verdict yet\|rules applied\|vague or hedged/` (and their `blockerText` forms) | "Fix it here with E." |
| `/French or English version/` | "This is fixed in the translation step, not here: S to skip, or B to send back (4, Translation)." |
| `/5-second window/` | "Wait for it to finish." |
| anything else | "This cannot be fixed here: S to skip, or B to send back." |

### 2.4 D3 / D3a / D3b: votes disagree, tie, majority

The view picks one of three states from data that exists today:

| State | Condition in the view | Today (until B1) | After B1 |
| --- | --- | --- | --- |
| Agree | `v.unanimous` | as D1 | as D1 |
| **Pick** (split or tie) | `v.valid.length >= 2 && !v.preselect && !v.adopted && !(v.ws.verdict && !v.stale)` | every non-unanimous result | only ties: the two largest counts are equal (1 : 1, 2 : 2, 1 : 1 : 1 : 1, 2 : 1 : 1) |
| **Majority** | `v.preselect && !v.unanimous` | **never true** (`preselect` is set only on unanimity): the markup is built but dormant | a strict majority of valid votes |

**Pick state (D3, D3b):**
- A banner at the top, worded by the view. The desk.js split stop is filtered out of the stop list, so it is not said
  twice:
  - 2 votes: "The two votes disagree: pick one with 1 or 2, or write your own with E."
  - more votes, a tie: "The votes are tied 2 : 2: pick one with 1–4, or write your own with E."
  - more votes, not a tie (before B1 only): "The votes are split 3 : 1. Nothing is pre-selected on a split: pick one
    with 1–4, or write your own with E."
- Decision card: in place of the verdict, a box with a **dashed `--edge` border, no fill and no pattern**, reading "No
  verdict yet" in ink-2. It must not look like "Pending": Stitch used the Pending swatch, and that is dropped. The
  summary area reads "Pick a vote (1–n) or write your own (E)." in ink-2.
- C is disabled.
- Jury header: "Jury: 1 : 1 disagree", "Jury: 2 : 2 tie" or (before B1) "Jury: 3 : 1 split".
- Vote cards stay in vote-number order. Stitch's grouping "by position", with keys that adopt a *position*, is cut:
  keys stay 1–n = vote n.

**Majority state (D3a), dormant until B1:**
- No banner.
- Decision card: the majority verdict, as in D1. The chosen line reads "Majority 3 : 1 · vote 2 pre-selected; 1–4
  adopts another".
- Jury header: "Jury: 3 : 1 majority".
- Each vote card has a footer word: "In the majority" (accent) or "Not in the majority" (ink-2). Stitch's "Dissent"
  is dropped: it sounds like a judgement on the vote.
- The pre-selected card has a 2 px `--accent` border, as today's `.judge.adopted`.
- C is enabled if there are no other stops.
- "All 4 checks passed" and "Ready to confirm with C" from Stitch are dropped. The status line is the same as D1.

### 2.5 D4: vague or hedged item (`v.direct`)

| Region | Content |
| --- | --- |
| Banner | stops, as in D2. The first stop is "write the summary…" until a reason exists |
| Promise card | as D1, but there is **no criteria column** (today's behaviour, F5 "no change"). The quote takes all 12 columns, up to 70ch. The meta line reads "Promise · Institutions · Vague". The rail has one node and the words "No deadline". Source passage is **open** when `entered === 'auto'` (as today) |
| Decision card | left: Unverifiable swatch and label; "a vague item can only be “Unverifiable”; the reason is yours". Right: "Why this cannot be checked", in the page language, read-only. When empty: "No reason written yet. Press E to write it in French and English." in ink-2. Footer: "No evidence pack, no jury" · "C publishes permanently; Z undoes within 5 s" |
| Jury and evidence | absent |
| Details | Item #, entered, verifiability, status |
| Action bar | C · **E** Write reason · S · More (B, X) · Z · Q · ? |

The Stitch inline text areas are **not** built: the reason is written in the E dialog, as today, so no key fires
while typing.

### 2.6 D5: edit dialog (E)

- A fixed, centred panel. Width `min(56rem, 100vw − 48px)`, top 10vh, `max-height: 80vh`, scrolls inside.
- 1 px `--edge` border, 8 px radius, no shadow, no scrim.
- Same `form.dialog` element and the same `data-action`. Only the CSS changes; today the panel is sticky at the bottom.

Contents, top to bottom:
1. Title: "Edit summary · item #341", with "Esc Discard" on the right.
2. Verdict `<select>`: six options in `VERDICT_ORDER`. **Keep our order.** Stitch put Came true first. Keep the label
   that says changing it makes the decision yours.
3. A 2 × 2 grid: Summary FR | Summary EN; What is missing FR | What is missing EN. Both languages are always shown here,
   whatever the page language, each textarea with its `lang`.
4. Rules applied: the input and the rule list from today. Sans, not mono.
5. The form-error slot.
6. Footer: "Ctrl+Enter save · Esc discard". Buttons: Esc Discard, then **Ctrl+Enter Save** (primary).

Cut: the verdict swatch next to the select. It needs a change listener, and the select already shows the label.

The vague-item dialog has the same frame, with only two text areas: "Why this cannot be checked (FR / EN)".

### 2.7 D6: undo toast (after C)

- A fixed panel centred on the screen, `max-width: 36rem`. Fill `--ink`, text `--bg`, 8 px radius. It is the strongest
  element on screen.
- `role="status"` and `aria-live="assertive"`.
- Contents:
  - line 1, 24 px, 600: "Publishing in 4 s · press Z to cancel";
  - line 2: "Item #341 · Came true · Jeanne Moreau";
  - a button "**Z** Cancel" (`data-undo`);
  - a `<progress max="5000">` countdown bar, full width, 6 px high, bar colour `--bg` on an `--ink-2` track. Use
    `<progress>` and update `.value` from JS: no inline style is needed, so the CSP is unchanged.
- Line 2 comes from a `data-toast` attribute that the view puts on the C button. The client reads it when C is pressed,
  before it swaps the page. No server change.
- After the commit, the server's toast ("Written to the ledger, entry #…") shows in the normal `#toasts` slot. So does
  the "Cancelled" notice.
- Error toasts: as today (`role="alert"`, 2 px ink border).

---

## 3. Element map: Stitch element → today's data

`v` = `d.view`, `c` = `v.ws.claim`, `after` = `v.after.state`, `x` = a vote entry in `v.p.votes`, `s` = `d.sources.get(id)`.

**Header**

| # | Stitch element | Source | Note |
| --- | --- | --- | --- |
| H1 | "KANVERIFY review desk" | static | |
| H2 | "Sample data, fictional" chip | invented by Stitch: **drop** | mock-only |
| H3 | "Verdicts · 97 left", "Candidates · 0 left" | `d.counts.verdicts`, `d.counts.candidates` | |
| H4 | "Item 30 of 97" | `d.position.n`, `d.position.of` | |
| H5 | Today: Confirmed / Edited / Skipped / Sent back | `d.today.confirmed`, `d.today.sentBack`; also `autoAccepted`, `accepted`, `rejected`, `rejectedClaims`, `minutes`, `candidateAvg`, `verdictAvg` | "Edited" and "Skipped" are **not counted today: drop** (no new counters) |
| H6 | (new) "Page language: English L" | client state (§5) | |

**Banners**

| # | Stitch element | Source |
| --- | --- | --- |
| N1 | Blocked banner text | `v.stops` → `blockerText()`, `v.bilingual`; hints §2.3 |
| N2 | "The two votes disagree / tied 2 : 2" | `v.tally`, `v.valid`, `v.p.votes.length` |
| N3 | (not in Stitch; keep) re-check banner | `v.recheck`, `v.round`, `v.verdictRound` |
| N4 | (not in Stitch; keep) unconfirmed changes | `v.changed` |
| N5 | (not in Stitch; keep) "The items left were all skipped" | `d.onlySkipped` |

**Promise card**

| # | Stitch element | Source | Note |
| --- | --- | --- | --- |
| P1 | Speaker name | `d.subject.name` (fallback `person #c.subject_id`) | |
| P2 | Role "Candidate in the 2027…" | `c.speaker_role_en` / `c.speaker_role_fr`, in the page language | today: EN only |
| P3 | Source title, date, page | `d.origin.title` (serif, `lang`), `c.said_on` (format "3 April 2027"), `c.source_locator` | |
| P4 | "Promise #341" | `label('type', c.type)` + `v.claimId` | |
| P5 | Quote | `c.quote_original`, `lang=c.lang` | 24 px serif 400 (Stitch used 600: no) |
| P6 | Third-language translation | `c.quote_fr` / `c.quote_en`, the page-language one only | only when `c.lang` is neither `fr` nor `en` (as today) |
| P7 | "Promise · Health · Deadline …, stated" | `c.type`, `c.domain`, `c.verifiability` (Stitch omitted it: keep it) | the deadline moves to the rail |
| P8 | Source passage (P) | `d.originUnits` via `sourcePassage()` | only when it is loaded today (`entered === 'auto'` or direct) |
| P9 | Criteria | `c.criteria_en` / `c.criteria_fr`, in the page language | |
| P10 | Rail node "3 April 2027 · Programme présidentiel, p. 12" | `c.said_on`, `d.origin.title`, `c.source_locator` | |
| P11 | Rail node "31 December 2028 · Stated deadline" | `c.deadline`, `label('deadline_basis', c.deadline_basis)` | "No deadline" when null |
| P12 | "21 months" span label | computable, but **drop** | F3: only the date said and the deadline |
| P13 | "+8,420 FTE" under the deadline | invented by Stitch: **drop** | F3: no outcome in the promise card |
| P14 | "Reporting lag · 1–2 mo", dashed span | invented by Stitch: **drop** | F3 |
| P15 | "Jan – Feb 2029 · 2028 figures published (expected)" | invented by Stitch: **drop** | F3 |
| P16 | D4 "Open-ended · Cannot be scheduled for verification" | invented wording: **drop** | the words are "No deadline" |
| P17 | D4 criteria text "Skipped jury evaluation…" | invented by Stitch: **drop** | there is no criteria column for vague items |

**Decision card**

| # | Stitch element | Source | Note |
| --- | --- | --- | --- |
| C1 | "What C will publish" | static, `<h1>` | |
| C2 | "All checks pass" / "Blocked · …" | `v.stops.length === 0` → "All checks pass"; else "Cannot confirm yet: see the top of the page" | |
| C3 | Verdict badge | `after.verdict?.verdict` → large `.verdict` | the "No verdict yet" box in the Pick state |
| C4 | "Proposed by both jury models · Unanimous" | rebuilt from `v.adopted`, `v.preselect`, `v.unanimous`, `v.stale`, `v.verdictRound`, `v.ws.verdict.decided_by` (today's `chosen`). Wording: "Votes 1 and 2 agree · vote 1 pre-selected", "Vote 2 adopted", "Edited at the desk (decided by human)", "Your decision on round 1 (older votes)" | |
| C5 | "Summary to publish" | `after.verdict.summary_en` / `summary_fr`, in the page language | |
| C6 | (new) "Also published: the French summary (L)" | static, names the other language | F1 objection, §5 |
| C7 | What is missing | `after.verdict.open_question_fr` / `_en`, in the page language | shown when present (To be assessed) |
| C8 | "Based on excerpts [1] [2] [3]" | `after.evidence` via `excerptIndex()` (today's `evNumbers`); each is a link to `#xN` | "(locator)" when no index (as today) |
| C9 | "Press C to confirm and publish" | static: **replaced** by "C publishes permanently; Z undoes within 5 s" | |
| C10 | (not in Stitch; keep, collapsed) Rules applied | `rulesLine(after.verdict, d.standard)` inside `<details>` "Rules applied (n)" | decision 0014 |
| C11 | D3a "Jury majority · 3 : 1", "Press 1–4 to adopt another" | `v.tally`, `v.p.votes.length` | dormant until B1 |
| C12 | D3a "All 4 checks passed", "Ready to confirm with C" | invented by Stitch: **drop** | |
| C13 | D4 "Pre-classified as vague · Reason required" | `label('verifiability', c.verifiability)` | wording in §2.5 |

**Jury**

| # | Stitch element | Source | Note |
| --- | --- | --- | --- |
| J1 | "Jury: 2 : 0 agree" | `v.tally`, `v.valid`, `v.unanimous` (today's `agreementLine`) | "n valid votes" line when `v.valid.length < 2`, as today |
| J2 | "Round 1 · 2 active, 2 reserved" | `v.round`; active and reserved from `d.jury` (**V1: new prop, `loadJury()` in `verdictPage()`**) | active = channel ≠ off |
| J3 | Seat strip, one seat per member | `d.jury` in `JURY_ROUTES` order; a seat is filled from the vote whose `x.vote.provider` matches | seat text: provider name, "Vote n", verdict chip; or "Reserved" (off, no vote); or "No vote this round" (on, no vote). Dashed `--edge` border for reserved seats |
| J4 | Model logos (SVG) | **drop** | no logos, no icons |
| J5 | "Vote 1 · Anthropic (Claude)" | `x.n`, provider label of `x.vote.provider`, `x.vote.model` (sans, not mono), `label('channel', x.vote.channel)` in ink-2 | provider labels: openai "OpenAI", anthropic "Anthropic", gemini "Google", mistral "Mistral" |
| J6 | Vote verdict chip | `x.vote.verdict` | |
| J7 | Vote summary | `x.vote.summary_en` / `summary_fr`, in the page language | today: FR plus a grey EN |
| J8 | (keep) What is missing | `x.vote.open_question_*`, in the page language | |
| J9 | "Cited: [1] [2] [3]" | `x.vote.evidence` via `excerptIndex()` | |
| J10 | "Reasoning (collapsed)" | `x.vote.reasoning` | label: "Reasoning (working notes, not published)". Put the rule ids of the vote (`rules_applied`) inside it too |
| J11 | (keep) failed-check note | `x.valid`, `x.problems` | visible, not collapsed |
| J12 | (keep) session-not-named note | `x.sessionUnrecorded` | inside its own `<details>` "Session not named" in the card |
| J13 | "Majority" / "Dissent" tags | derived from `v.tally` | majority state only; the words are in §2.4 |
| J14 | Pre-selected or adopted marker | `v.adopted`, `v.preselect`, `v.stale` (today's `isAdopted`/`isPre`) | 2 px accent border and the words "pre-selected" / "adopted" |

**Evidence**

| # | Stitch element | Source | Note |
| --- | --- | --- | --- |
| E1 | "Evidence: 4 excerpts" | `pack.excerpts.length` | |
| E2 | "2 documents · [1]–[3] cited" | distinct `x.source_id`; cited set from `after.evidence` | |
| E3 | Document group heading "DREES — …, Jan 2029" | `label('kind', s.kind)` (ink-2), `s.publisher` (600), `s.title` (serif, `lang`), `s.published_on`, `pdfLink(s)`, the T note (`v.officials`) | Group only **consecutive** excerpts with the same `source_id`, so the numbering stays in pack order |
| E4 | Excerpt number [1] | index + 1, `id="x{n}"` | 16 px (R2). Cited: accent fill, `--bg` text. Not cited: `--edge` outline, ink text |
| E5 | "Cited in verdict · p. 4" / "Not cited · p. 14" | cited set + `x.locator` | |
| E6 | Excerpt text | `x.text`, `lang=s.lang`, serif 16, **always `--ink`** | Stitch greyed uncited text: no (their words stay ink) |
| E7 | (keep) third-language translation | `x.text_fr` / `x.text_en`, the page-language one | as P6 |
| E8 | D2 "English translation missing" | `!x.text_en` (or `!x.text_fr`) when `s.lang` is not that language | view-only test |
| E9 | (keep) "Check the cut" | `v.p.checked.flags` | |
| E10 | (keep, **open**) "Given as possible evidence, not excerpted (n)" | `pack.considered_not_used` filtered as today (`uncitedRows`) | must stay visible (Fable review 6, re-check R2) |
| E11 | (keep, collapsed) "Coverage per cited source" | `v.p.checked.coverage` | decision 0012 A1 |
| E12 | (keep, collapsed) "Considered, not used: n (U)" | `pack.considered_not_used` | `id="unused"` |
| E13 | (keep, collapsed) "Gaps" | `pack.gaps` | |
| E14 | (keep) pack fails its check | `v.p.checked.problems` | also in the banner via stops |
| E15 | Stitch excerpt texts, page numbers, "DREES/SAE" titles | sample content: never hard-coded | |

**Details row**

| # | Stitch element | Source |
| --- | --- | --- |
| D-1 | "Item #341" | `v.claimId` |
| D-2 | "Auto-accepted" | `v.entered` (today's `entered` words) |
| D-3 | "Jury round 1" | `v.round` (or today's "none closed" wording) |
| D-4 | "Evidence pack 66bf…061c" | `v.p.packSha256` (first 4 … last 4), mono allowed here |
| D-5 | "Segmentation: Cut by model" | `pack.made_by.model`, `label('channel', pack.made_by.channel)`; label "Cut by" |
| D-6 | "Prompt version verdict-jury-v2.4" | the value is invented. Real field: `pack.header.prompt_version`, labelled "Pack prompt" |
| D-7 | (keep) status | `v.published`, `v.unconfirmed`: "first publication" / "published" / "unconfirmed changes" |
| D-8 | (keep) packs without a workspace item | `d.unlinked` |

**Toast**

| # | Stitch element | Source |
| --- | --- | --- |
| T1 | "Publishing in 5 s" | `pending.ms`, counted down in the client |
| T2 | "Item #341 · Came true · Jeanne Moreau" | `data-toast` on the C button: `v.claimId`, `label('verdict', after.verdict.verdict)`, `d.subject.name` |
| T3 | Countdown bar colour (Stitch: came-true blue) | **change** to `--bg` on `--ink-2`: a verdict hue must not carry another meaning |

---

## 4. CSS (`desk.css`; `kanverify.css` stays loaded for tokens and the `.verdict` chip)

### 4.1 Tokens

Use the existing custom properties from `design/mockups/kanverify.css`. **No new colour.** Stitch's `primary-tint`
#EBF2F8, `outline` #E3E2DF and `outline-strong` #C7C6C4 are not used.

| Role | Token | Light | Stitch equivalent |
| --- | --- | --- | --- |
| page | `--bg` | #F7F6F3 | surface |
| card, control fill | `--surface` | #FFFFFF | surface-card |
| text | `--ink` | #1C1C1A | on-surface |
| secondary text, labels | `--ink-2` | #4A4945 | on-surface-secondary |
| card borders, separators | `--rule` | #DCD9D2 | outline |
| control borders, key caps, dashed states | `--edge` | #85827A | outline-strong (#C7C6C4 is 1.7:1, below the 3:1 a control border needs) |
| hover, notices | `--tint` | #EEECE7 | surface-subtle |
| primary button, focus, cited marker | `--accent` | #1D4F7A | primary |
| banner fill (blocked, pick) | `--v-to_evaluate` | #E9D7A6, plus a 1 px `--ink` border, no pattern | as Stitch |
| verdict hues | `--v-*` | tokens.md | same values |

Dark theme follows the system through `kanverify.css`. Use only tokens, so dark works without extra rules.

### 4.2 Type

| Rule | Value |
| --- | --- |
| Size override | `:root { --text: 1rem; }` (16 px) in `desk.css`; `--large` stays 1.5rem (24 px) |
| Sizes in use | **16 px** everything, key caps and excerpt numbers included; **24 px** only for the promise quote and the decision verdict label |
| Weights | 400 and 600 only. Stitch's 500 becomes 400 |
| Line height | 1.5 at 16 px; 1.4 at 24 px |
| Labels | told apart by `--ink-2`, never by size |
| Families | `--sans` for our words; `--serif` for their words (quote, excerpts, source passage, document titles); `--mono` only inside Details, at 1em (override `.mono { font-size: 1em }`) |
| h1, h2 | `.desk h1, .desk h2 { font: 600 var(--text)/1.5 var(--sans); margin: 0; }` (kanverify.css makes h1 24 px serif) |

### 4.3 Text flow

```css
body { hyphens: none; -webkit-hyphens: none; text-align: left; }  /* kanverify.css sets hyphens: auto: the cause of "pro-messe" */
.desk p, .desk li, .desk .quote, .desk dd { max-width: 70ch; }
```

### 4.4 Space and shape

- Space scale 4, 8, 12, 16, 24, 32, 48 = `--s1` … `--s7`.
- Cards: `--surface` fill, 1 px `--rule` border, `--radius-card` (8 px), padding `--s5`.
- Controls and chips: `--radius` (3 px).
- No `box-shadow` anywhere. The existing `.dialog { box-shadow }` is replaced by a border.

### 4.5 Verdict pattern squares

Reuse `.verdict[data-v]::before` from `kanverify.css`: its patterns, its hues and its 1 px ink outline. Sizes:

| Where | Square |
| --- | --- |
| vote cards, seats, chips | 1em × 1em (16 px) |
| decision card (`.verdict.big`) | 48 × 32 px, label 24 px 600, chip padding 12 px 16 px, 1 px `--edge` border |
| "No verdict yet" (Pick state) | no square; dashed 1 px `--edge` box, ink-2 text |

Stitch's lighter patterns (15 % ink, 6 px pitch) are not used. Ours are in tokens.md, with contrast calculated.

### 4.6 Buttons and the disabled state (R3)

| State | Style |
| --- | --- |
| Primary (C, Save) | fill `--accent`, text `--bg`, 1 px `--accent` border, 600 |
| Secondary | fill `--surface`, text `--ink`, 1 px `--edge` border; hover `--tint` |
| Tertiary (Z, Q, ?) | no border, text `--ink-2`; hover `--tint` |
| **Disabled (every button, C included)** | `button:disabled { background: var(--bg); color: var(--ink-2); border: 1px dashed var(--edge); cursor: not-allowed; }`, and for its key cap `button:disabled kbd { color: var(--ink-2); border-color: var(--edge); background: transparent; }`. One style everywhere, set by the `disabled` attribute, never by opacity |
| Focus | `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }` |
| Key cap `kbd` | 16 px, 600, 1 px `--edge` border, 3 px radius, min-width 1.6em, centred. On the primary button: border `currentColor`, transparent fill |

Every button keeps a minimum height of 44 px (`--target`).

### 4.7 Cited excerpts

- Cited: 1 px `--accent` border around the excerpt block, an 8 px radius, and the number chip filled `--accent`.
- Not cited: 1 px `--rule` border, number chip outlined in `--edge`.
- No tint fill.

---

## 5. Keys

Checked against `desk-client.js`. The generic handler clicks `button[data-key=…]`; it also handles `o` and Space
directly, and digits and Enter inside reason panels. **L is not used by any button or handler, in either queue.**

| Key | Verdict queue | Candidate queue | Change |
| --- | --- | --- | --- |
| C | confirm and publish (5 s to cancel) | — | — |
| 1–9 | adopt vote n (only n ≤ number of votes); in a reasons panel, pick reason n | in the reject panel, reason n | — |
| E | edit summary / write reason | edit, then accept | — |
| S | skip | skip | — |
| B | send back… (in More) | — | moved into the menu, key unchanged |
| K | wrong kind… (in More) | — | as B |
| X | reject item… (in More) | — | as B |
| T | tick publisher (in More, only when shown) | — | as B |
| O | open the required (else the first) PDF | open the archived original | — |
| U | show/hide "Considered, not used" | — | — |
| P | show/hide source passage | — | — |
| **L** | **toggle the page language English ⇄ French** | — (no button on that page) | **new** |
| Z | undo / cancel the pending confirmation | undo | — |
| Q | go to candidates | go to verdicts | — |
| ? | keyboard shortcuts | keyboard shortcuts | label "Keys" on the button |
| A, F, R | — | accept, apply fixes, reject | — |
| Space | — | scroll the archived text | — |
| Esc / Enter / Ctrl+Enter | close panel / done in reasons / save in forms | same | — |

**How L works (A5):**
- **Markup.** The view renders **both** languages for each switchable text: summaries, criteria, what is missing,
  speaker role, and the third-language translations. Each copy is wrapped in `data-pl-only="fr|en"` and carries its
  `lang`. A missing copy renders as "French summary missing" in ink-2. The publication check blocks it anyway.
- **CSS.** `html:not([data-pl="fr"]) [data-pl-only="fr"], html[data-pl="fr"] [data-pl-only="en"] { display: none; }`.
  The default is English.
- **Client.**
  - On load, set `document.documentElement.dataset.pl` from `localStorage['kanverify-desk-lang']`. It sits on `<html>`,
    so it survives the body swap in `go()`.
  - The header button `<button data-key="l" data-lang-toggle>` flips it and stores it. Add one branch in the click
    handler, before `data-act`.
  - The indicator text is two `data-pl-only` spans ("Page language: English" / "Page language: French"), so no JS
    text update is needed.
- **The ? panel** gets the row `['L', 'switch the page language (summaries, criteria, what is missing) between English and French']`.
- **Not switched:** the quote and the excerpts. They are always in their original language, with no translation for
  French or English originals (CLAUDE.md). The edit dialog always shows both languages.

---

## 6. F4: the majority (summary)

- **Designed:** both states, Pick (tie) and Majority, in §2.4.
- **Built now:** the view markup for both. The majority markup stays dormant, because `v.preselect` is set only on
  unanimity today.
- **Not built until Monday's decision record and methodology note:** B1. Pre-selecting the majority is a **jury
  rule**, not a layout. It reverses the coordinator's decision 7 of 2026-11-22 ("on a split, no vote is pre-selected").
  Points the record must settle before code:
  1. Is the majority counted over valid votes or over seats? Proposal: over valid votes, a strict majority (> half).
  2. Which majority vote is pre-selected, given that each has its own summary and its own cited excerpts? Proposal: the
     lowest-numbered one. Stitch showed a summary that belongs to no vote, and that is not possible.
  3. Is 2 : 1 : 1 (plurality, no majority) a tie? Proposal: yes, the founder picks.
  4. How is a pre-selected majority logged, so that calibration (decision 0003) can tell "founder agreed by default"
     apart from "founder chose"? See Objection 1.
- With today's jury settings (2 members on, 2 off), only 2 : 0 and 1 : 1 can occur. **B1 changes nothing in practice
  until a third member is switched on.** There is no hurry.

---

## 7. Known bug: `n&deg;` in an excerpt

**Most likely cause (from the code, not confirmed on the data):**
1. `src/extract.js` lines 118–134. `decodeEntities()` knows only the named entities in `ENTITIES`, and `deg` is not
   among them. Neither are `sect`, `euro`, `ordm`, `ordf`, `shy`, `thinsp`, `Agrave`, `Ccedil`, `Egrave`, `OElig` and
   many others. An unknown name is left as typed (`return ENTITIES[name] ?? whole`), so `n&deg;` stays literal text in
   the archived units.
2. The pack cutter copies excerpts verbatim from those units, so the excerpt holds `&deg;`, and the verbatim check
   passes because both texts are equally wrong.
3. `desk-view.js` `esc()` then correctly escapes the `&`, and the browser shows `n&deg;`.

So it is not a double escape in the view: the text was never decoded. A second, smaller path is
`src/legifrance.js` `legifranceToUnits()`. `add('titre', json.title)` and `add('JORF', json.jorfText)` are not passed
through any decoding.

**Fix (B2, high risk):**
- Complete the named-entity table: at least all of Latin-1 and the common typographic entities.
- Decode the Légifrance title and issue line too.
- Write the regression test first: `htmlToParagraphs('n&deg; 12')` gives `n° 12`.
- Then find the archived sources and packs whose text matches `/&[A-Za-z]+;|&#\d+;/`. Re-transcribing them changes
  the units, so their packs must be re-cut. The coordinator decides that.

**Do not** "fix" it by un-escaping in the view. That would open an injection path and hide bad text that will be
published.

**Stopgap (A9, view only):** when a quote, excerpt, summary or criteria text matches `/&(#\d+|#x[0-9a-f]+|[a-z]+);/i`,
show a line under it: "This text contains an undecoded HTML entity (“&deg;”): send it back (B, 1 Evidence pack)." The
line is ink, 600, and does not block. A publication blocker would be a `ledger.js` change; propose it separately if
wanted.

---

## 8. Acceptance checks (for the code reviewer)

Rendered checks run in a browser at 1440 × 900 and 1280 × 800, light theme, on a verdict page with stops, one without,
and a direct item.

| # | Check | How |
| --- | --- | --- |
| 1 | No text below 16 px; the only computed font sizes on text are 16 px and 24 px; 24 px only on `.quote` (the promise) and `.verdict.big` | script over all elements with text nodes |
| 2 | Font weights are only 400 and 600 | same script |
| 3 | `hyphens` computes to `none` on every text element; no `text-align: justify` | same script |
| 4 | No request leaves 127.0.0.1; `desk.css` has no `@import`, no `url(http`, no `@font-face`; no Tailwind class names in the markup | network log; grep |
| 5 | **C has the `disabled` attribute and the disabled style whenever `v.canConfirm` is false**, and is enabled when it is true | unit test on `renderVerdictPage` with and without stops; computed border dashed and colour `--ink-2` |
| 6 | Every `v.stops` entry appears in `#stops`, and `#stops` comes before the promise card in DOM order | unit test |
| 7 | The promise card contains no text from `after.verdict`, the votes or the excerpts | unit test with distinctive strings |
| 8 | No "Reporting lag", "expected", "months" or outcome figure is rendered anywhere | grep the rendered HTML |
| 9 | Whenever a verdict is shown in the decision card, "Based on excerpts" lists its numbers, and each `#xN` exists | unit test |
| 10 | Each excerpt cited in `after.evidence` has the cited style and the words "Cited in verdict"; the others say "Not cited" | unit test |
| 11 | Pick state: on a split (before B1, every non-unanimous result), nothing is pre-selected, the decision card shows "No verdict yet" (no Pending swatch), and C is disabled | unit test with 1 : 1 and 2 : 1 votes |
| 12 | `desk.js` lines 885–914 and the confirm path are unchanged by the A-steps | `git diff` |
| 13 | L toggles `html[data-pl]`; summaries, criteria, what is missing and role swap; the choice survives the next item (body swap) and a reload; L does nothing while typing in a field; L is listed in the ? panel | manual plus a client check |
| 14 | Both language copies of each switchable text are in the DOM with the right `lang` | unit test |
| 15 | With `jury-members.json` at 2 on and 2 off, the seat strip shows 4 seats, 2 of them "Reserved"; no `<svg>` or `<img>` in desk pages | unit test |
| 16 | The colours in `desk.css` are only `var(--…)` tokens; no hex literals | grep |
| 17 | The action bar is one row at 1440 and at 1280 with 2 votes; at the end of the scroll, the last line of Details is visible above the bar | screenshot |
| 18 | Undo toast: appears on C; seconds and `<progress>` count down; Z cancels and nothing is written; after 5 s the normal toast shows the ledger entry | manual, plus the existing desk tests |
| 19 | The edit dialog has the six verdicts in `VERDICT_ORDER`, both summaries, both "what is missing" fields and the rules field; Ctrl+Enter saves, Esc discards | unit test plus manual |
| 20 | An excerpt holding `&deg;` shows the A9 note (until B2) | unit test |
| 21 | The heavy "Confirm = publish" box is gone, and the sentence "C publishes permanently; Z undoes within 5 s" is in the decision card | unit test |
| 22 | `npm test` passes; changed test assertions are markup only | diff of `test/` |

---

## Cut (principle 5)

- Model logos, the third timeline node, "reporting lag", "expected publication", the "21 months" label and outcome
  figures in the promise card.
- The "Sample data" chip.
- The "Edited" and "Skipped" counters (no data exists for them).
- Buttons inside banners.
- Grouping votes "by position" and the "Adopt position n" keys.
- The verdict swatch in the edit dialog.
- Inline text areas on the vague item.
- The `primary-tint` colour and the light Stitch borders.
- The second line of the action bar.
- 2 × 2 vote cards.

## Principles relied on

- **2 (no source, no record):** the verdict, "Based on excerpts" and the cited excerpts stay on one screen. Uncited
  given documents stay in the open. The entity bug is fixed at the source, not hidden in the view.
- **1 (a good question):** "What is missing" sits in the decision card and in the votes. The vague item says plainly
  that the reason is the founder's to write.
- **3 (one ruler):** one chip style for all six verdicts. No green or red. "Not in the majority" replaces "Dissent".
  The blocked banner uses ochre, never red.
- **5 (simplest):** no new colour, no new counter, no new endpoint, no server change for the language or the toast;
  the cuts are listed above.
- **7 (automate):** one key per action. L gives the other language in one key. The hints say which key fixes each stop.
- **6 (backbone):** the objections below.
- **8 (independent):** no web fonts, no CDN, no remote assets.

## Objections and risks

1. **F4 pulls against calibration (decision 0003).** The founder's confirmations are the data that will decide when
   "unanimous = auto-approve" is safe. A pre-selected majority turns some of those into agreement by default. That is
   why decision 7 (2026-11-22) forbade pre-selection on a split. I comply (majority decides) but ask that the decision
   record:
   - logs whether a confirmed verdict was pre-selected by majority;
   - counts those items separately in calibration.
2. **F1 has two readings.** The founder's words ("show a translation only when the original is in a different
   language") can mean: also show the page-language translation of a French or English quote and excerpts. I followed
   D14 and CLAUDE.md instead: the toggle switches our texts, and quotes and excerpts stay in their original language.
   Related risk: the English and French translations of quotes and excerpts are published (the bilingual check needs
   them) but are never shown at the desk. They go out under the founder's name unread, the same class of risk as the
   F1 objection. The founder should decide whether L also shows those translations.
3. **The verdict label at 24 px is my reading of R1.** R1 says 24 px for the quote. I also use 24 px for the verdict in
   the decision card, because the brief makes the verdict "large and unmistakable" (problem 8). It is still two sizes.
   If the founder wants R1 literally, set `.verdict.big` to 16 px 600; the 48 × 32 swatch carries it.
4. **Decision 0012 A4 says "kind and publisher beside each excerpt".** Grouping puts them once per document, directly
   above its excerpts. I read that as "beside"; the coordinator should confirm. If not, repeat kind and publisher on
   each excerpt line (ink-2).
5. **The banner fill is the "To be assessed" hue.** The founder approved it. It has no dot pattern and has an ink
   border, but a reader could still take it for a verdict. Fallback: `--tint` fill with a 2 px ink border.
6. **Coverage is collapsed.** Decision 0012 asks that the desk shows it. Collapsed means it is shown but rarely read.
   The "Given as possible evidence, not excerpted" block stays open on purpose.
7. **The seat strip repeats the vote cards.** It is kept for F2 (reserved slots). If it adds nothing after a week of
   use, cut it to a single line ("2 voting, 2 reserved: Google, Mistral").
8. **The centred toast covers the next item's decision card for 5 s.** That is accepted, so that the toast is the
   strongest element; it never takes focus.
9. **B2 will make some existing packs fail the verbatim check** once their units are re-decoded. Plan the re-cut
   before merging, or the verdict queue will fill with blocked items.
10. **Not verified:**
    - Widths, line lengths and the one-row bar are computed, not rendered.
    - The accessibility review and a dark-theme pass are still to do on the built page.
    - D3b and D5 were not measured in the critique either.
