# Stitch designs: stand-in's critique (2026-12-06)

The founder asked for an independent critique of the Stitch designs, with proposals to improve reading. Changes to
content, layout or colour need his OK first.

## How the screens were checked

- Each screen was rendered at 1440 × 900 from a read-only local server (scratchpad `serve.mjs`, 127.0.0.1 only).
- A script measured type sizes, weights, contrast and the C button's state, and each screen's page text was read.
- **Checked:**
  - desk D1, D2, D3, D3a, D4 and D6;
  - site Home, item 342 and Person, desktop only.
- **Not checked:**
  - desk D3b and D5;
  - the mobile and dark variants;
  - the site's Topic, Method, Corrections, Language and the other item states.

---

## Part A. Review desk

### What works

- Contrast: no text below 4.5:1. No hyphenation.
- The promise sits at the top. The decision card is in the first screen.
- The blocked banner (D2) is at the top, and C is truly disabled (`disabled` and `aria-disabled`).
- The disagreement banner (D3) names the keys. The undo toast (D6) is the strongest element on screen.
- Cited excerpts are marked "Cited in verdict", and uncited ones "Not cited".

### Reading only (proposed; no change to content, layout or colour)

| # | Finding | Proposal |
| --- | --- | --- |
| R1 | 7 type sizes (13–24 px) and 3 weights; 45–53 text pieces below 14 px on every screen | Two sizes: 16 px for everything, 24 px for the quote. Weights 400 and 600. Labels set apart by ink-2 colour, not by a smaller size |
| R2 | Excerpt numbers [1] [2] [3] at 13 px | 16 px |
| R3 | The disabled C has opacity 1 in D2: it may not *look* disabled | Use the same visual disabled state everywhere: edge-coloured border and ink-2 text |

### Need the founder's OK (content or layout)

| # | Finding | Proposal |
| --- | --- | --- |
| F1 | **Only English summaries.** "What C will publish" and every vote show the English summary only, but C publishes French and English | FR and EN side by side at equal weight, in the decision card and in each vote card |
| F2 | "Reserved" Gemini and Mistral slots in every jury block, even with 2 active models | Show only the models that voted; mention the reserved ones in Details |
| F3 | **Invented timeline content**: "Reporting lag 1–2 mo", "2028 figures published (expected)". The outcome figure "+8,420 FTE" also appears under the deadline, inside the promise card | Keep only the date said and the deadline. Never show the outcome inside the promise card: the founder should read the promise before the result |
| F4 | **D3a pre-selects the 3 : 1 majority and shows "Ready to confirm with C".** That is a jury rule ("the majority wins"), not a layout choice | Until the founder decides the jury (D11, Monday), a split of any kind is shown as "pick a vote", as in D3 |
| F5 | D4 puts "Skipped jury evaluation…" under "Criteria". A vague item has no criteria | Hide the Criteria row for vague items |

---

## Part B. Public site

### What works

- Typography follows the brief exactly: only 17 and 24 px, weights 400 and 600, serif only for quotes.
- No icons, photos, or green and red.

### Need the founder's OK. These are the big ones: Stitch changed the concept of the pages

| # | Finding | Why it matters | Proposal |
| --- | --- | --- | --- |
| S1 | **Big counters at the top** of Home and Person: "6 Logged · 4 Verified · 1 Pending" | The brief forbids "statistics or counts in big numbers" on Home. "Verified" is not one of our six verdicts, and a reader can take it as "true" | Remove them. On Person, use the brief's six counts with zeros and "These are counts, not a score." |
| S2 | **"Status balance"** chart: unverified on the left, verified on the right, by theme, with ratios such as "2/3" | It reads as a scoreboard (principle 3, rule 1). It shows 5 verdicts, not 6: "Unverifiable" is missing | Remove. Person page: the donut and legend with all six. Topic page: the patterned bars from the brief |
| S3 | **The timeline is missing from Home.** The brief calls it "the site's identity". Stitch put a "Recent" list there instead | "Recent / latest" was excluded on purpose: the site is a chronicle, not a news feed | Restore the year timeline, with cards for the selected period |
| S4 | **Stitch ignored the sample data.** Home uses its own people from Sweden, Canada and Spain | These are outside the launch countries (France and the US) | Use Part 7: Jeanne Moreau, Parti des Rives, Daniel Harper |
| S5 | **Invented verdict thresholds** ("90%+ = came true") on Method and item 342. Item 342 also says "64% of the 200" | This contradicts OC-2: anything short of the whole is "partly", never rounded up | Rewrite from `verdict-standard.md`; give figures, not percentages ("128 of the 200") |
| S6 | Item 342 sample dates are impossible: said 3 Apr 2027, deadline 31 Oct 2026 | A sample error, but the chain would hide it | Fix the sample |

### Reading only

| # | Finding | Proposal |
| --- | --- | --- |
| R4 | The dated chain on item 342 abbreviates sources ("Prog. 2027", "Health Min.") | Full names; let the line wrap |

---

## Founder's decisions on this critique (2026-12-06, D13)

These replace the proposals above where they differ.

| # | Founder (chat) | What the developer spec says |
| --- | --- | --- |
| F1 | "页面语言选择后，只在原文是不用语言的情况下才显示翻译" | The desk has a page language. Texts are shown in that language; a translation appears only when the original is in another language. The French/English pair is not shown side by side. |
| F2 | "先留着，灵活适应" | Keep the reserved slots; the jury block adapts to 2–4 models. |
| F3 | "对" | Remove the invented timeline content ("reporting lag", "figures expected"). No outcome figure in the promise card. |
| F4 | "原则是多数决定" | **The majority decides.** 3 : 1 pre-selects the majority; a tie (1 : 1, 2 : 2) asks the founder to pick. This is a jury rule: it needs a decision record and a methodology note on Monday before it is built (high-risk under 0022). |
| F5 | "这只是示例" | No change. |
| S1–S6 | "所有的S，都按STITCH的来。里面的数字什么的都是编造的，规则也按我们的来。" | Build the site to Stitch's layout: counters, "Status balance", "Recent", no year timeline. All figures in the mockups are fictional. Our rules apply inside that layout: verdict labels from our six, figures not percentages, no invented thresholds (OC-2). |
| R1–R3 | (not discussed) | Reading only: applied. |
| R4 | "不换行，简写适应显示" | Keep the abbreviations; no wrapping. |

**Objections recorded (principle 6), then carried out:**

- **F1.** C publishes both summaries, French and English. With one page language, the other summary goes out
  under the founder's name unread. Suggestion: the other-language summary one key away, e.g. a toggle, not hidden
  entirely.
- **S.** Two of our rules sit uneasily in Stitch's layout, and the build must resolve them:
  - "Verified" is not one of the six verdicts.
  - "Status balance" shows five verdicts, but every count must show all six.

  The spec will word the counters from our verdicts and add "Unverifiable" to the balance. The look stays Stitch's.

**Founder's answer to the objections (2026-12-06, D14):** "F1 按你的建议，加一个键切换语言。其他的按你说的来。"

- **F1, final.** The desk shows texts in the page language. **One key toggles the language** of the whole verdict
  page (the summaries, the criteria and the "what is missing" text), so the other-language summary can be read
  before C. The developer picks a free key and lists it in the ? panel; L is suggested.
- **S, final.** Stitch's look and layout. The counters are worded with our six verdicts, not "Verified". The
  "Status balance" shows all six, "Unverifiable" included, zeros shown.
