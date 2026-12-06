# KANVERIFY review desk: redesign brief for Google Stitch

- **For:** whoever designs the review desk in Google Stitch (stitch.withgoogle.com).
- **From:** the KANVERIFY founder. Written 2026-12-06 by the stand-in coordinator after the founder's verdict: the
  current desk is "very hard to read, the layout is broken, and it looks bad".
- **Companion file:** `design/stitch-brief.md` is the brief for the public site. This file is self-contained: Stitch
  needs only this one.
- **How to use this file:**
  1. Read Parts 1–6 once.
  2. In Stitch, start a project, choose **Web**, and paste **Prompt 0** from Part 8.
  3. Then paste the screen prompts one at a time.
  4. Send back what Part 9 lists.

**All sample content here is fictional.** Do not upload screenshots of the real desk to Stitch. They show real
politicians next to verdicts nobody has confirmed yet, and nothing unconfirmed leaves this computer.

---

## Part 1. KANVERIFY in five lines

KANVERIFY is a public chronicle in French and English. It records what public figures and governments promised or
predicted. When the deadline comes, it checks the outcome against original documents: laws, official statistics,
budgets, audit reports. An AI jury of two models from different companies proposes each verdict. **A person reads it
and confirms it before anything is published.** The review desk is where that person works.

---

## Part 2. What the review desk is

- **A private page on one laptop.** It runs only on the founder's computer, never online, with one user: the founder.
- **Who he is.**
  - He reads French and English equally well, so French and English texts are shown as they are, with no translation.
  - He is a very visual person.
  - He works in sessions of an hour or more, often late in the evening.
- **What he does there.** He goes through a queue, one item per screen, and for each item decides:
  - Is the AI jury's verdict right?
  - Does the evidence support it?
  - Is the bilingual summary correct?
  - Then he confirms it (**C**), fixes the summary (**E**), sends it back (**B**) or skips it (**S**).
- **Confirm means publish.** Publishing writes to a public ledger. An entry there cannot be edited or deleted, only
  withdrawn in public. After C there is a 5-second window in which **Z** cancels.
- **Keyboard first.** Every action has a single-key shortcut. The mouse is optional.
- **The test the design must pass:** the founder can read and decide an item in under a minute, and still read
  comfortably after an hour.

---

## Part 3. Screens to design

| # | Screen | Priority |
| --- | --- | --- |
| D1 | **Verdict, ready to confirm**: two jury votes agree, all checks pass | must |
| D2 | **Verdict, blocked**: a check fails (e.g. a translation is missing), so C cannot work | must |
| D3 | **Verdict, votes disagree**: vote 1 says "Came true", vote 2 says "Partly came true"; the founder must pick | must |
| D4 | **Vague item**: no evidence and no jury; the founder writes a one-sentence reason and confirms "Unverifiable" | must |
| D5 | **Edit summary dialog** (E): verdict select, French and English summary, "what is missing" fields | must |
| D6 | **Undo toast** after C: "Publishing in 5 s · Z to cancel" | must |
| D7 | **Send back dialog** (B): 4 reasons, one required sentence | should |
| D8 | **Candidate queue**: accept or reject one extracted quote, with the flag that sent it here | could |

Desktop only: **1440 px** first, then **1280 px**. Light theme; dark theme is optional.

---

## Part 4. What the verdict screen must contain

The founder reads the page top to bottom in this order. Items marked *quiet* may sit in a collapsed "Details" area.

### 4.1 Header bar (thin, always visible)

- "KANVERIFY review desk".
- Two queue tabs: "Verdicts · 97 left" (current) and "Candidates · 0 left".
- *Quiet:* today's counters (confirmed 3 · sent back 1 · skipped 2 · time 24 min). Today these sit in one long line;
  make them small and calm, or put them behind a click.
- Position: "Item 30 of 97".

### 4.2 Status banner (only when needed)

- **Blocked (D2):** a clear banner at the very top, saying in plain words:
  - what is wrong: "The English translation of evidence excerpts 1 and 2 is missing";
  - who fixes it: "This is fixed in the pipeline, not here";
  - what to do now: "S to skip, B to send back".

  The C button looks disabled.
- **Votes disagree (D3):** the banner says "The two votes disagree: pick one with 1 or 2".

### 4.3 The promise

- Speaker's name, role ("Candidate in the 2027 presidential election"), source document title, date said, page.
- **The quote**, the person's own words, in the original language. This is the most prominent text on the page.
- Type and topic ("Promise · Health"), the deadline and whose it is ("31 Dec 2028, stated in the promise").
- **Criteria** in French and in English: what counts as "came true". Side by side on wide screens.
- "Source passage" (P): the paragraph around the quote, collapsed.

### 4.4 The jury

- One line: "2 : 0 agree · Came true" (or "1 : 1 disagree").
- Two vote cards, **wide enough to read**. Each shows:
  - the provider and model;
  - the vote's verdict;
  - its summary in French and English;
  - which excerpts it cites, e.g. [3] [4];
  - *quiet:* "Reasoning (working notes, not published)", collapsed.
- The pre-selected vote is marked. 1 or 2 adopts a vote.

### 4.5 What C will publish (the decision, the visual centre of the page)

- **The verdict**, large and unmistakable: one of six (Part 6).
- The summary in French, and the summary in English. Same weight, side by side or stacked, **not** one greyed out.
- "Based on excerpts [3] [4]".
- For "To be assessed" only: "What is missing", in French and English.
- *Quiet:* "Rules applied". Today this is grey jargon ("DL-2 … EV-1 … OC-1 …"). Make it one plain line, or hide it
  behind a click.
- The publication check: "All checks pass", or what blocks it (also in the banner, 4.2).

### 4.6 The evidence

- "Evidence: 11 excerpts". Each excerpt shows:
  - a number [1]…[11];
  - the kind of document ("Public audit report");
  - the publisher;
  - the locator ("§118");
  - the excerpt text, in its original language.
- **The excerpts the verdict cites are visibly marked.** Today [3] and [4] look like the other nine.
- Long, repeated headers ("Public audit report · publisher … · title, no date, §92") should be shortened. The kind
  and publisher are often the same for every excerpt, so group them or show them once.
- *Quiet:* "Considered, not used (U)", "Gaps", "Coverage per source", "Open the original PDF".

### 4.7 Actions

- **Primary:** C "Confirm and publish", disabled when blocked.
- **Frequent:** 1 / 2 "Adopt vote", E "Edit summary", S "Skip".
- **Rare:** B "Send back…", K "Wrong kind…", X "Reject item…", T "Tick publisher as official" (only sometimes).
- **Navigation:** Z "Undo", Q "Switch queue", ? "Shortcuts".
- Today there are 11 equal buttons in two rows, stuck to the bottom and covering the content. Show one primary
  button, a few secondary ones, and the rare ones grouped (a "More" menu, or keys listed in the ? panel).
- The warning "Confirm = publish, cannot be undone after 5 seconds" is today a heavy black box on every item.
  Make it one quiet line next to the C button, and make the 5-second undo toast (D6) strong instead.

### 4.8 Technical details (always collapsed, the founder rarely opens them)

- Item number and how it entered: auto-accepted, or accepted from candidates.
- The jury round number.
- The evidence pack fingerprint ("pack 66bf…061c").
- The model that cut the evidence and the prompt version.
- "Evidence packs without a workspace item".

---

## Part 5. What is wrong today (fix every one)

| # | Problem | Direction |
| --- | --- | --- |
| 1 | The page opens scrolled to the middle: which promise it is is off-screen while he reads the verdict | One screen reads top to bottom; the promise is always at the top |
| 2 | Technical metadata ("Clipped by model … pack prompt 0.3") has its own card at reading level | Move to collapsed Details (4.8) |
| 3 | The header counters are one dense run of text | Small, calm, or behind a click |
| 4 | The blocker is buried at the bottom; C still looks clickable; he pressed C and nothing happened | Banner at the top; C visibly disabled; plain words (4.2) |
| 5 | Rule codes in grey running text | One plain line or collapsed |
| 6 | 11 equal buttons in two rows | One primary, a few secondary, rare ones grouped |
| 7 | Words split mid-word by hyphenation ("automati-quement", "out-come", "pro-messe") | **No hyphenation, no justified text** |
| 8 | The verdict is a small chip; the decision is not the centre | The verdict is the largest element in "What C will publish" |
| 9 | Vote cards squeezed into 250 px columns (one or two words a line) while half the screen is empty; columns of unrelated height make a ragged staircase | A layout grid that uses the width; columns of readable width (45–75 characters per line) |
| 10 | Three typefaces at reading level (serif, sans, monospace) | Sans for everything; serif **only** for quoted words (the quote, the excerpts); monospace only inside Details |
| 11 | The sticky action bar covers content and takes two rows | One row, never covering text |
| 12 | Heavy black "Confirm = publish" box on every item | One quiet line; strong undo toast |
| 13 | 11 excerpts with long repeated headers; the cited ones are not marked | Short headers, grouped by document; cited excerpts highlighted |
| 14 | The English summary is greyed out as if secondary | French and English at equal weight |
| 15 | Big empty areas next to cramped ones | Even rhythm, consistent spacing |

---

## Part 6. Visual rules

These are the public site's rules, kept for the desk so the two feel like one project. The desk may be denser than
the site.

### Never

- No green or red, no ticks or crosses, no traffic lights, no scores or percentages, no warning-sign icons.
- No photos, portraits, logos or flags.
- No animation beyond the undo countdown.

### Type

- System sans (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`) for everything we write.
- System serif (`Charter, Georgia, Cambria, serif`) **only** for other people's words.
- Monospace only in technical details.
- Body text 16–17 px, line height 1.5–1.55, **no hyphenation, left-aligned**.
- At most two sizes and two weights. Secondary information uses a lighter ink colour, not smaller type.
- Running text at most about 70 characters per line.

### Colour

| Token | Light | Use |
| --- | --- | --- |
| page | #F7F6F3 warm paper | background |
| surface | #FFFFFF | cards |
| ink | #1C1C1A | text |
| ink-2 | #4A4945 | secondary text (still readable, never pale grey) |
| rule | #DCD9D2 | separators |
| edge | #85827A | borders of controls |
| tint | #EEECE7 | notices, hover |
| accent | #1D4F7A ink blue | links, focus, primary button, the "cited" marker |
| blocked | ochre #E9D7A6 fill with an ink border | the blocked banner (not red) |

### The six verdicts

Each verdict has a muted hue and a line pattern. Colour is never the only cue: the pattern and the written label are
always there.

| Verdict | Hue | Pattern |
| --- | --- | --- |
| Unverifiable | #D8D4CA stone | horizontal lines |
| Pending | #F1EFEA paper | blank |
| To be assessed | #E9D7A6 ochre | dots |
| Came true | #ABC7E3 blue | "/" diagonals |
| Partly came true | #C8BFE2 lavender | vertical lines |
| Did not come true | #DBC2B0 clay | "\" diagonals |

### Shape

- Cards: 8 px radius, white on warm paper, a hairline border, no shadows.
- Controls: 3 px radius.
- Space scale: 4, 8, 12, 16, 24, 32, 48 px.
- Key hints are small key caps on the buttons ("C Confirm and publish"), not inside sentences.

---

## Part 7. Sample data (fictional; label every screen "Sample data, fictional")

- **Speaker:** Jeanne Moreau, candidate in the 2027 presidential election (fictional).
- **Source:** "Programme présidentiel 2027 – Ensemble", 3 April 2027, p. 12.
- **Quote:** « Recruter 8 000 infirmiers supplémentaires dans les hôpitaux publics d'ici la fin 2028. »
- **Type and topic:** Promise · Health.
- **Deadline:** 31 December 2028, stated in the promise.
- **Criteria FR:** « Les effectifs d'infirmiers des hôpitaux publics fin 2028 dépassent d'au moins 8 000 ceux d'avril
  2027, selon la statistique officielle du ministère de la Santé. »
- **Criteria EN:** "Public-hospital nurse numbers at the end of 2028 exceed those of April 2027 by at least 8,000,
  according to the Health Ministry's official statistics."

**Evidence, 4 excerpts:**

- [1] Official statistics · Ministère de la Santé · "Personnels hospitaliers 2028", table 3:
  « Infirmiers, hôpitaux publics, 31 décembre 2028 : 412 650. »
- [2] Official statistics · Ministère de la Santé · "Personnels hospitaliers 2027", table 3:
  « Infirmiers, hôpitaux publics, 30 avril 2027 : 404 230. »
- [3] Public audit report · Haute Autorité des finances publiques · "Rapport 2029", §42:
  « La hausse des effectifs infirmiers entre 2027 et 2028 atteint 8 420 postes pourvus. »
- [4] News report · Le Quotidien de Lyon · 16 March 2029: « Le gouvernement revendique 8 420 recrutements. »

**Votes:**

- **Vote 1** (Anthropic): Came true. It cites [1] [2] [3].
  - FR: « Les statistiques officielles montrent 8 420 infirmiers de plus fin 2028 qu'en avril 2027, au-delà des
    8 000 promis. »
  - EN: "Official statistics show 8,420 more nurses at the end of 2028 than in April 2027, above the 8,000 promised."
- **Vote 2** (OpenAI): Came true, with a similar summary. It cites [1] [2].
  - For D3, vote 2 is "Partly came true" instead: "The increase counts posts filled, not new recruits."

**Blocked state (D2):** "Evidence excerpts 1 and 2: English translation missing".

**Vague item (D4):** « Renforcer le réseau des sous-préfectures. » (Promise · Institutions; vague; no deadline). The
summary is to be written by the founder.

---

## Part 8. Prompts to paste into Stitch, in order

**Prompt 0: context. Paste once, first.**

> Design a private, desktop-only web tool called "KANVERIFY review desk", used by one person on his own laptop for
> hour-long sessions. He reviews one item per screen: a politician's promise (quoted in French or English), the
> documents used as evidence, and the verdict two AI models propose. Then he confirms it with one key (C), which
> publishes it permanently. He reads French and English equally, so nothing is translated. Goal: **calm,
> highly readable, clearly hierarchical**, like a well-set book page combined with a focused review tool (think of a
> code-review or document-approval screen, not a dashboard). Keyboard-first: every button shows its single-key
> shortcut as a small key cap.
>
> Rules:
> - Warm paper background #F7F6F3, white cards with an 8 px radius and hairline borders, no shadows.
> - Ink #1C1C1A, secondary ink #4A4945, one accent ink-blue #1D4F7A.
> - System sans for all interface text; system serif only for quoted words of others.
> - 16–17 px body, line height 1.5, left-aligned, no hyphenation, lines of at most 70 characters.
> - No green, no red, no icons, no ticks or crosses, no scores.
> - Six verdicts, each a muted hue plus a line pattern: Unverifiable (stone #D8D4CA, horizontal lines), Pending
>   (paper #F1EFEA, blank), To be assessed (ochre #E9D7A6, dots), Came true (blue #ABC7E3, "/" lines), Partly came
>   true (lavender #C8BFE2, vertical lines), Did not come true (clay #DBC2B0, "\" lines).
>
> Use only the fictional sample data I give you, and label each screen "Sample data, fictional". 1440 px wide.

**Prompt 1: D1, verdict ready to confirm.**

> The verdict review screen, top to bottom.
> - **Thin header:** "KANVERIFY review desk", tabs "Verdicts · 97 left" (active) and "Candidates · 0 left", "Item
>   30 of 97" on the right, small counters behind a "Today" link.
> - **The promise card:** "Jeanne Moreau · Candidate in the 2027 presidential election · Programme présidentiel 2027
>   – Ensemble, 3 April 2027, p. 12". Then the quote, large, in serif: « Recruter 8 000 infirmiers supplémentaires
>   dans les hôpitaux publics d'ici la fin 2028. » Then "Promise · Health · Deadline 31 December 2028, stated". Then
>   the criteria in French and English side by side, and a collapsed "Source passage (P)".
> - **The decision card, the visual centre:** heading "What C will publish". A large "Came true" verdict with its
>   blue "/" pattern. The French and English summaries side by side at equal weight. "Based on excerpts [1] [2] [3]".
>   A plain line "All checks pass".
> - **Two columns of equal height below:**
>   - left, "Jury: 2 : 0 agree", with two readable vote cards (provider, verdict, summary FR and EN, cited
>     excerpts, collapsed reasoning);
>   - right, "Evidence: 4 excerpts", short headers grouped by document, the cited excerpts [1] [2] [3] marked with
>     the accent colour, the excerpt text in serif.
> - **A single-row action bar that never covers text:** a primary "C Confirm and publish" with the quiet line
>   "Publishing is permanent; Z undoes within 5 s"; secondary "1 Adopt vote 1", "2 Adopt vote 2", "E Edit summary",
>   "S Skip"; a "More" menu for "B Send back", "K Wrong kind", "X Reject item"; and "Z Undo", "Q Candidates", "?
>   Shortcuts" at the right.
> - **A collapsed "Details" row at the bottom:** item #341, auto-accepted, jury round 1, pack 66bf…061c, cut by
>   model, prompt version.

**Prompt 2: D2, blocked.**

> The same screen, but blocked. At the very top, under the header, a full-width banner with an ochre fill and an
> ink border (not red), in plain words: "Cannot publish yet: evidence excerpts 1 and 2 have no English translation.
> This is fixed in the translation step, not here. Press S to skip or B to send back." The C button is visibly
> disabled. In the evidence list, excerpts 1 and 2 carry a small "English translation missing" note.

**Prompt 3: D3, votes disagree.**

> The same screen with "Jury: 1 : 1 disagree". Vote 1 says "Came true", vote 2 says "Partly came true" with the
> summary "The increase counts posts filled, not new recruits." The two vote cards sit side by side, clearly
> contrasted. A banner at the top says "The two votes disagree: pick one with 1 or 2, or write your own with E." The
> decision card shows no verdict yet, only "Pick a vote", and C is disabled.

**Prompt 4: D4, vague item.**

> The screen for a vague item: no evidence and no jury. The promise card shows « Renforcer le réseau des
> sous-préfectures. » (Promise · Institutions · Vague · no deadline). The decision card shows the verdict
> "Unverifiable" (stone, horizontal lines). It also has two empty text areas, "Why this cannot be checked (FR)" and
> "(EN)", and the line "Write the reason with E, then confirm with C". Actions: C, E, B, X, S, Z, Q, ?.

**Prompt 5: D5 and D6, edit dialog and undo toast.**

> Two overlays on the D1 screen.
> - **(a) "Edit summary" dialog:** a verdict select with the six verdicts; text areas "Summary FR", "Summary EN",
>   "What is missing FR", "What is missing EN"; the hint "Ctrl+Enter save · Esc discard".
> - **(b) After pressing C:** a strong, centred toast "Publishing in 5 s · press Z to cancel", with a thin countdown
>   bar. It is the strongest element on the screen.

**Prompt 6 (optional): D7 and D8.**

> - **(a) "Send back" dialog:** four radio choices (Evidence pack · Jury again · The item itself · Translation),
>   each with a number key, and a required one-sentence note.
> - **(b) The candidate queue screen:** one extracted quote with its source passage, the flag that sent it here
>   ("possible duplicate of #188"), and actions A Accept, R Reject, E Edit, S Skip.

---

## Part 9. What to send back

1. The Stitch project link and an export of every screen: HTML/CSS and PNG.
2. D1 to D6 at 1440 px; D1 also at 1280 px.
3. A short note on every place you departed from Part 6, and why.
4. The coordinator then turns the chosen design into a spec for the developer. The desk is built from plain HTML and
   CSS generated by a small Node.js program, with no framework and no web fonts, so anything that needs a framework
   or an external service cannot be used.
