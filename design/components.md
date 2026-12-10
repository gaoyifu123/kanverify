# KANVERIFY components (MVP)

- Role: designer. Date: 2026-11-22. Status: frozen for the MVP; round 4 the same day (coordinator, on
  the founder's delegation). Tokens: `design/tokens.md`.
  Reference markup and CSS: `design/mockups/` (class names below are the ones used there).
  2026-11-23: record format 12 — public reversal shown as ordinary evidence; rules line and rules page added.
- Labels: six verdicts (decision 0008, revised) — Invérifiable / Unverifiable, En attente / Pending,
  À évaluer / To be assessed, Réalisée / Came true, Partiellement réalisée / Partly came true,
  Non réalisée / Did not come true. Fixed order: unverifiable, pending, to_evaluate, came_true,
  partly_came_true, not_came_true.

| Component | Purpose | Anatomy | States | Content rules |
| --- | --- | --- | --- | --- |
| Header `.site-header` | find your way | brand (home), Topics, Method, FR/EN, theme button | current page `aria-current` | nothing else; no search in MVP |
| Footer `.site-footer` | secondary links | Timeline, Topics, Method, Corrections, Request a correction (`mailto:`) | — | one address |
| Verdict chip `.verdict[data-v]` | name a verdict | pattern icon (0.8em square, the verdict's chart pattern on its hue, CSS) + label, in a bordered box filled with a 50 % wash of the verdict's hue | — | identical for all six; no tick, cross or warning sign; wherever it appears it has its basis next to it (summary line) or sits inside the item's row/link |
| Quote `.quote` | someone's words, said in the page language | serif text, `--ink`, 3 px `--edge` left rule | — | `lang` = ISO 639-1; never paraphrased |
| Translated quote `.translated` + `.original` (decision 0007 addendum) | someone's words, said in another language | 1. `.translated`: label "Translation" / « Traduction » (sans, `--ink-2`), then our translation: **sans**, `--ink`, 3 px `--edge` rule — the main text. 2. directly underneath, `.original`: label "Original (French)" / « Original (anglais) » (sans, `--ink-2`), then their words: **serif**, **`--ink`** (not greyed), 3 px `--rule` rule, `lang` of the original | always both; the original is never collapsed, hidden or truncated on the item page | Typography rule: **serif = their actual words, only.** A translation is our text, so it is sans; the original keeps the serif and full ink even though it comes second. Secondary position is shown by order, the lighter rule and the label, never by grey or a smaller size. Same rule for evidence excerpts (`excerpt_{lang}` sans, `excerpt` serif). Language names: French/English on EN pages, français/anglais on FR pages |
| Row `.row` (accordion, `<details>`) | an item in a list | white card. Closed (summary layer): (name · topic) / words: either the quote (serif, 3 lines max) or, when said in another language, the translation (sans, 3 lines max) then "Original (French): …" (label sans `--ink-2`, words serif `--ink`, 2 lines max) / chip · type · date said and role · deadline and basis / **summary line** / "+" | open: "–", summary line unclamped, then the body: (summary, for To be assessed) · "Based on" + each evidence title · kind, publisher (or "the wording itself · vague/hedged") · deadline and basis · "Confirmed by a person on …" · link "Full record, item n" | summary line = `summary_{lang}`, 2 lines max; for To be assessed it is "What is missing:" + `open_question_{lang}`; none for Pending. Summaries must lead with the outcome and its figures, since only two lines show. Inside a person-page group, date said, role and deadline move into the body |
| Card `.card` | an item on the timeline | white card: name · "due"/"said" date / words (as Row) / chip · type / summary line | hover tint | grouped under month headings; whole card is a link (no accordion: the timeline stays a quick scan) |
| Dated chain `.chain` | the verdict's basis on the item page, as a chronicle | heading "Based on, in date order"; one ruled vertical line, one dot per entry; each entry: date / what happened | hollow dot = no date (the wording itself) or not confirmed | entries, in date order: said (link to "Where it was said"), each evidence by `published_on` (title link · kind, publisher for media and studies), deadline with basis, "Confirmed by a person". Evidence without `published_on`: after the dated entries, "Date not stated". Vague/hedged without evidence: one undated entry "The wording itself · vague/hedged · no deadline". A future deadline (early Came true / Partly came true) is placed by its date after the confirmation |
| Document group `.group` | person page: items by where they were said | serif h3 = source title (in its language) / kind · date · role / item count / six counts with swatches (zeros shown) / rows | — | one group per (`origin.id`, role); groups oldest first; rows inside by `said_on`, then id. Counts are of the group within the current topic and period, before the verdict filter |
| Timeline `.tl` | browse by time | year (`--large`) with ‹ ›; line, identical dots (stacked), dashed today line; month/year labels at body size | collapsed row: basis (deadline / date said), type (both / promises / predictions), From–To, This year / All years | dots are pointer shortcuts; cards are the keyboard path; items without a date for the basis are counted in one line |
| Donut `.donut` | one person's verdicts | six patterned sectors clockwise from the top in fixed order, count beside each, total in the centre | — | counts only, never %; followed by "These are counts, not a score." |
| Legend `.legend` | the counts, and a filter | six rows: swatch, label, count (zeros shown) | pressed = filtering (accent border) | tapping again clears; the filtered list contains exactly the items counted in that row (same set, same verdict value, no other condition) |
| Topic list `.topics` | one person's topics | topic label, count, plain bar | pressed | bar is item count, no verdict meaning |
| Side-by-side bars `.people` | everyone on one topic | name · country, item count, patterned bar on one shared scale, six counts written out | pressed = filters the list | order: by name (default) or number of items, never by a verdict; people with no items named in one line; key shown once above |
| Count table | the same numbers as text | rows = people, columns = six verdicts | in a collapsed row | zeros shown |
| Layer row `.layer` | the detail layer | `<details>`: title + one-line description, "+"/"–" | open/closed; opens when its id is the URL hash | one row per evidence, source, criteria, decision, history; never more than about one phone screen when opened |
| Person header | who, how much, as of when, from where | h1 (serif) / kind · country · item count · "verdicts as of {latest confirmed_at}" / one sentence: "These N items come from M documents, listed below with the items taken from each. Anything {name} said outside these documents is not recorded here." | — | numbers computed by the generator; no portrait, party or position label |
| What is missing | principle 1 | h2 + paragraph (`open_question_{lang}`) | — | always in the summary layer for `to_evaluate`; other verdicts show it only if present, as "Open question" |
| Notice `.notice` | withdrawal | date, reason (`note_{lang}`) | — | nothing from the withdrawn snapshot |
| Toggle `.toggle` | choose one option | radio buttons styled as bordered labels | checked = accent border | each label ≥ 44 px high |
| Split `.split` | wide screens | side column + main column | ≥ 1024 px only | running text ≤ 44rem |
| Rules applied `.rules-applied` (record format 12, decision 0014) | the rules this verdict was judged by | item page only, see "Rules applied and the rules page" below | — | plain words, never ids alone; never on rows, cards or the timeline |
| Rules page entry `.rules` (`dl`) | one rule of one version, the target of a rules link | id + plain-words sentence | `:target` = accent rule | see below |

## Public reversal by the speaker (record format 12; replaces the 2026-11-23 "the wait ends here" spec)

Retired: the unnumbered "ends the wait" entry, the `#ren-…` anchors and the "Public renunciation" layer. Since the
founder's amendment to decision 0013 (and decision 0015, ST-1 / RN-1), a reversal can only be cited under
`not_came_true`, where it is ordinary evidence: numbered "Evidence N" / « Preuve N », in the chain and the row body
like any other document, anchor `#ev-…`. Kind label: "Public reversal by the speaker" / « Revirement public de
l’auteur » (lower-case in the chain: "public reversal by the speaker" / « revirement public de l’auteur »). Nothing
else is special; the rules line (RN-1) is what tells the reader why a speaker's own words count here.

Label check: both are neutral and describe the act, not a motive. Rejected: "renunciation" (sounds like a confession),
« reniement » (moral blame), "U-turn" / « volte-face » (mocking).

## Rules applied and the rules page (record format 12, decision 0014)

### On the item page

Placed at the **end of the summary layer, after the dated chain** (not between the summary and the chain as in the
placeholder): the order stays chip → summary → what is missing → "Based on" (rule 1 of DESIGN.md), and the rules close
the basis. On ≥ 1024 px it stays in the summary column.

```html
<p class="muted">Rules applied, version 0.6</p>
<ul class="rules-applied">
  <li>After the deadline, the state on the deadline counts; what happened later is only mentioned. <a href="../../method/rules-0.6/#DL-2">DL-2</a></li>
  <li>An outcome needs one official document, or two independent sources from different publishers. <a href="…#EV-1">EV-1</a></li>
</ul>
```

- Label: EN `Rules applied, version {v}` / FR `Règles appliquées, version {v}` (`{v}` = `rules_version`). `.muted`,
  no heading (it is not a section of its own).
- One `li` per id: the rule's sentence in the page language (from `src/standard.js`, that version), then a space and
  the **id as the link** to `/{lang}/method/rules-{v}/#{id}`. The sentence is not the link: a link several lines long
  is hard to read and to tap. Sentence 17/400 `--ink-2`; id 17/400 `--accent`, underlined like every link.
- No bullets, no indent; 0.25rem between items; the same top gap as between other summary-layer blocks.
- Order: the order of the standard (ST-1…3, then the "Rules" table), not the order the judge typed; duplicates once.
- Empty `rules_applied`: nothing shown (the desk already refuses to confirm without rules). Unknown id or version:
  the build stops (as now).
- Not on rows, cards, the timeline or the desk's public view: the item page is one tap away and the rows stay short.
- History layer: past verdicts do not show their rules (cut; their version pages still exist).

### The rules page `/{lang}/method/rules-{version}/`

One page per version used by any ledger entry (current or past), header item "Method" current.

1. `h1` (display: serif 24/600): EN `Verdict rules, version {v}` / FR `Règles de verdict, version {v}`.
2. Intro `p`:
   - EN: `Each verdict on this site names the rules it was judged by. These are the rules of version {v}, in plain words. A rule is never changed in place: a changed rule gets a new id, in a new version.`
   - FR: `Chaque verdict de ce site indique les règles selon lesquelles il a été rendu. Voici les règles de la version {v}, en mots simples. Une règle n’est jamais modifiée sur place : une règle changée reçoit un nouvel identifiant, dans une nouvelle version.`
   This replaces the placeholder's "the full text, in English, is the verdict standard of the method": that text is
   not published on the site, so the sentence would point nowhere. Put it back with a link if the Method page ever
   carries the full standard.
3. Only when `{v}` is not the current version, `.muted` `p`:
   EN `A newer version exists: {link: version 0.7}. Each verdict keeps the version it was judged under.` /
   FR `Une version plus récente existe : {lien : version 0.7}. Chaque verdict garde la version selon laquelle il a été rendu.`
4. `h2` EN `Standards` / FR `Principes de jugement`, then a `dl.rules` with ST-1…3.
5. `h2` EN `Rules` / FR `Règles`, then a `dl.rules` with the other rules, in table order.

`dl.rules`: one `div.rule id="{id}"` per rule, 1 px `--rule` line between them, 0.75rem vertical padding.
`dt` = id, **sans 600 `--ink`** (not mono: mono is kept for fingerprints and model ids); `dd` = the sentence, 17/400
`--ink`, `lang` of the page. Phone: id above the sentence; ≥ 640 px: two columns, id column 4.5rem. `:target`: 3 px
`--accent` left rule, 0.75rem left padding, `scroll-margin-top` clear of the header. No fill, no motion. Running text
≤ 44rem (`.prose`). No new size, weight, colour or icon.

Cut: a short title per rule (would need a new column in the standard's table, not mine), per-rule "comes from ST-n"
lines, a version switcher, a diff between versions, the rules line on rows and cards.

## Jury line on the item page (2026-11-23, founder: "show the AI jury and what each one judged" / "keep it simple")

One plain sentence directly under the verdict chip, before the summary. No new component, class, size, weight or
colour: a `<p>` in body text, `--ink`, with ordinary links. Nothing on rows, cards, the timeline or `index.json`.

```html
<p class="jury-line">Confirmed by a person on 23 November 2026. AI jury: Anthropic: Came true · OpenAI: Came true.
  <a href="#decided-12">How it was decided</a> · <a href="../../method/#jury">How the jury works</a></p>
```

(`jury-line` is only a hook for the generator and tests; it has no CSS of its own.)

**Which votes.** Only votes whose `round` = `verdict.based_on_round` (as the detail layer already does). Earlier
rounds are never named here.

**First sentence: what the person did** (the person before the machine, DESIGN.md rule 11). Computed by comparing
`verdict.verdict` with the counted votes, so it is true whatever the jury said:

| Case | EN | FR |
| --- | --- | --- |
| every vote = the published verdict | Confirmed by a person on {date}. | Confirmé par une personne le {date}. |
| some votes = the verdict, some not | Decided by a person on {date}; the AI jury was divided. | Tranché par une personne le {date} ; le jury d’IA était partagé. |
| no vote = the verdict | Changed by a person on {date}; the AI jury voted otherwise. | Modifié par une personne le {date} ; le jury d’IA avait voté autrement. |
| no counted vote (`based_on_round` empty, or no votes in that round) | Written by a person on {date}, without an AI jury vote. | Rédigé par une personne le {date}, sans vote du jury d’IA. |

`{date}` = `confirmed_at` of the current entry, long date format. `decided_by` is not used for this sentence (the
vote comparison is what a reader can check against the names that follow); it stays in the "How it was decided"
layer as today. If `decided_by = 'jury'` but no vote matches the verdict, the build stops: that record contradicts
itself.

**Second sentence: each member and its vote.** EN `AI jury: {Company}: {verdict label} · …` /
FR `Jury d’IA : {Société} : {libellé du verdict} · …` (narrow no-break space before each French colon). Omitted in
the last case of the table.

- **Superseded 2026-12-10:** jurors are now named by model, with their maker's logo, per "Juror names and logos"
  below. The company table that follows is kept only as the source of each logo's accessible name and of the fallback
  name. An unknown `provider` value still stops the build.
- (Until 2026-12-10) Name = the company, not the adapter or the model, from this fixed table (vendors named factually,
  none favoured, principle 8). An unknown `provider` value stops the build.

  | `provider` | Shown as |
  | --- | --- |
  | anthropic, claude | Anthropic |
  | openai, codex | OpenAI |
  | gemini | Google |
  | mistral | Mistral AI |

- Two counted votes from the same company (e.g. `anthropic` and `claude`): add the model id after the name, in the
  existing mono style: `Anthropic (claude-…): Came true`.
- Order: company name A–Z, always. Never grouped by agreement, never the agreeing votes first.
- The verdict label as plain text (the six labels of DESIGN.md), not a chip: a row of chips would compete with the
  verdict itself and make the jury look like the verdict.
- **A member that did not vote** is shown as `{Company}: did not vote` / `{Société} : n’a pas voté`, in A–Z order with
  the others — **only once the record says so.** Today the snapshot holds only votes that were cast; it does not say
  who was on the jury for that round. See Objections.

**Links.** "How it was decided" / « Comment ce verdict a été rendu » → the existing "How this was decided" layer,
which gets `id="decided-{claim.id}"` (and opens when it is the URL hash, like every layer). "How the jury works" /
« Fonctionnement du jury » → `/{lang}/method/#jury` (existing string `howJury`).

**Agreement at a glance** is the first sentence (confirmed / divided / changed); no "2/2" mark, no count, no icon.

Wide screens: in the summary column, under the chip, like the chip. The dated chain keeps its "Confirmed by a person"
entry (it is the chronology; the line is the who).

Cut (principle 5): any mark on rows and cards (a "2/2" there is a score without its basis, and the open row already
says "Confirmed by a person"; jury data stays out of `index.json`); vendor colours or logos; per-member chips; model
ids and prompt versions on the line (they stay in the layer's table); a jury count in the layer summary line
(`jurySummary`) may stay as is. (Logos: reversed by the founder on 2026-12-10, next section. Vendor colours stay cut.)

## Juror names and logos (2026-12-10)

Founder, 2026-12-10 (translated): "On the site, where the votes are shown, change from company names to model names.
Don't write the exact point version. Each model gets its logo, plus the name, e.g. GPT 6, Opus 5, Mistral 4."

This reverses "no logos" (DESIGN.md §6 and §8) for one place only: the maker's mark beside a juror. No other logo
anywhere on the site.

### Where it applies

Every place the public site names a juror, and nowhere else:

| Place | Before | After |
| --- | --- | --- |
| Jury block under the chip (I5), unanimous and split | vote pattern + "Anthropic" | logo + "Opus 5" + vote pattern |
| "How it was decided" table, first column (I16) | "Anthropic" | logo + "Opus 5" |
| Same table, third column "Model" | `claude-opus-5-5 · judge-0.10` (mono) | **unchanged** (see Objections: this is the record, not a label) |
| Visually hidden vote text after each member | "Anthropic: Came true" via the name | the logo's accessible name + display name + vote, e.g. "Anthropic, Opus 5: Came true" |
| Method page "Who decides" | "AI models from different companies" | **unchanged**: still true, names no vendor |

Not affected: rows, cards, timeline, `index.json`, Corrections (none of them name jurors), the review desk (it keeps
full model ids; it is a working tool, not the public record).

### Display name: the rule

Input: the vote's `provider` and `model` as they are in the ledger snapshot. Normalise the model id: lower case,
spaces and underscores to `-`. Then the first matching line of this table wins. The table is data, one line per model
family, so a new major version (`gpt-7.0`, `claude-opus-6`, `Mistral Large 5`, `gemini-4-pro`) maps with no change.
A new *family* (e.g. a new OpenAI name that does not start with `gpt-`) needs one new line.

| `provider` | Pattern on the normalised id | Shown | Logo | Maker (accessible name) |
| --- | --- | --- | --- | --- |
| openai, codex | `^gpt-(\d{1,2})(?!\d)` | GPT {n} | OpenAI Blossom | OpenAI |
| anthropic, claude | `^claude-(opus\|sonnet\|haiku)-(\d{1,2})(?!\d)` | Opus {n} / Sonnet {n} / Haiku {n} | Claude mark | Anthropic |
| anthropic, claude | `^claude-(\d{1,2})(?:-\d{1,2})?-(opus\|sonnet\|haiku)` (older order, `claude-3-5-sonnet`) | same | Claude mark | Anthropic |
| mistral | `^mistral-(?:large\|medium\|small)-(\d{1,2})(?!\d)` | Mistral {n} | Mistral icon | Mistral AI |
| gemini | `^gemini-(\d{1,2})(?!\d)` | Gemini {n} | not yet (see Logos) | Google |

- `{n}` = the major version as an integer: `gpt-6.2-sol` → GPT 6; `claude-opus-5-5` → Opus 5; `Mistral Large 4` →
  Mistral 4. Everything after the major number (point version, `-sol`, `-pro`, dates) is dropped on the label and kept
  in the table's third column.
- The number is one or two digits not followed by another digit, so date-stamped ids (`mistral-large-2411`) and
  aliases (`mistral-large-latest`) never produce a fake version; they fall to the fallback.
- Family words are written as the maker writes them: GPT upper case, Opus / Sonnet / Haiku / Mistral / Gemini with
  a capital. One space before the number. Same string in French and English (proper names, not translated).
- **Fallback, known provider, no matching line:** show the maker's name from the company table (e.g. "OpenAI") with
  the maker's logo. Never guess a number. The build prints a warning naming the provider and the id, so someone adds a
  line; it does not stop (the vote is still true and shown).
- **Unknown provider:** the build stops, as today.
- **Two members with the same display name in one counted round** (e.g. `claude-opus-5-5` via `anthropic` and
  `claude-opus-5-1` via `claude`): add the full model id after the name in mono, as today: `Opus 5 (claude-opus-5-1)`.
  If the full ids are also identical, the build stops: the jury rule is "different models" (team/README.md), and the
  line could not tell the two votes apart.
- **Order:** A–Z by display name, then by full model id. Today that reads GPT 6 · Mistral 4 · Opus 5. Never by
  agreement, never the maker first because of who they are.

### Anatomy and look

Jury block member (`li`), left to right: **logo · name · vote pattern**.

```html
<li data-v="came_true">
  <svg class="maker" width="16" height="16" viewBox="…" role="img" aria-label="OpenAI"><title>OpenAI</title>…</svg>
  <span>GPT 6</span>
  <svg class="swatch" … aria-hidden="true">…pattern of the vote…</svg>
  <span class="visually-hidden">: Came true</span>
</li>
```

- **Logo size, one visual size for all three:** each mark is shown so that **its drawn bounds** (not its file's
  canvas) fit a 16 × 16 px box, own proportions, centred. Built-in clear space is cropped *at display only* and given
  back as CSS spacing; the mark itself is never altered. SVG: the page sets the `viewBox` to the mark's bounds (paths
  untouched). PNG: a 16 px box with `overflow: hidden`, the image scaled and offset inside it (file untouched). The
  developer measures each mark's bounds once and writes them in the file's sidecar note. Without this the OpenAI
  Blossom, which fills only about half of its 716 × 716 canvas, would render at about 8 px beside 16 px marks. The vote
  pattern stays 14 px. Line height stays 24 px; no new size.
- **Gaps (the clear space given back):** logo to name 8 px (`--s2`) for every maker, the same for all; name to pattern
  4 px (`--s1`); between members 24 px (`--s5`, as today). 8 px at a 16 px mark is roughly the margin the OpenAI file
  carries around its Blossom.
- **Colour (amended 2026-12-10, see below):** each mark exactly as its official page supplies it. No recolouring, no
  redrawing, no tint, no grey. Per maker: OpenAI black SVG in the light theme, white SVG in the dark theme; Claude
  spark in its official Clay colour (#D97757) in both themes; Mistral black PNG in the light theme, white PNG in the
  dark theme. Theme switching follows the same rule the stylesheet uses for its dark tokens (two elements, one hidden
  per theme; the Claude spark needs only one). The name next to the mark stays `--ink`.
  *Why changed:* the spec first asked every maker for a single-colour black and white mark. The developer found
  (2026-12-10) that Anthropic's press kit has no single-colour stand-alone Claude mark: only the Clay spark, and a
  white full logo with the wordmark. Redrawing or recolouring the spark would break "as supplied", so the Clay spark
  is used as is.
  *Contrast of the Clay spark (#D97757, my calculation):* about 2.8:1 on white cards (`--surface` #ffffff) and 2.6:1 on
  the paper (`--bg` #f7f6f3), **below the 3:1 for graphics in the light theme**; about 5.9:1 on `#20201d` and 6.5:1 on
  `#161614` in the dark theme, which passes. Accepted only because the mark is not what tells the reader who voted:
  the name beside it does that, in `--ink`, and the maker is in the accessible name. If the founder or the
  accessibility review does not accept that, the fallback is "all or none": no logos.
- **Dissenting member (I6):** the name and pattern turn `--ink-2` as today; **the logo does not** (OpenAI and Mistral
  forbid recolouring their marks; a grey logo is a recolour). The dissent is still marked by the muted name.
- **Jury table first cell:** the same logo + name pair, same size and gap, no pattern (the verdict column has it in words).
- **Placement in the split layout:** unchanged; the members line is the same `ul`.
- **Phone:** members wrap as today; a member (logo + name + pattern) never breaks inside itself (`white-space: nowrap`
  on the `li`).
- **Focus and links:** the logo is not a link. Nothing links to a vendor site.

### Accessible name and tooltip (where the maker stays)

The maker's name is not shown as text on the page any more; it stays in two places so who judged is never hidden
(principle 8):

- The logo's accessible name: `role="img"` with `aria-label` and a `<title>` = the maker, identical in French and
  English (proper names): **OpenAI**, **Anthropic**, **Mistral AI**, **Google**. A screen reader reads "OpenAI, GPT 6:
  Came true" / « OpenAI, GPT 6 : Réalisée » (French colon spacing as today).
- The `<title>` is also the hover tooltip on desktop. No custom tooltip component. For the Mistral PNG the same is
  `alt` + `title` on the `<img>`; the hidden theme's copy is `display: none`, so it is never read twice.
- The full model id stays visible in the "How it was decided" table, third column, unchanged.

Alt text is therefore the maker, not "logo of …": the mark stands for the maker, and "logo" adds nothing for a
listener.

### Logos: which mark, where from

Store each official file unchanged in the repo (e.g. `src/site-assets/makers/`), with a sidecar note per file:
source page, date fetched, file name inside the kit, the mark's measured bounds. Nothing is ever loaded from a maker's
server. SVG marks are **inlined** into each page (only the `viewBox` set at display; strip scripts and metadata on
import, keep paths and fills as supplied). The Mistral PNGs are **copied** to the site's own `assets/` and shown with
`<img alt="Mistral AI" title="Mistral AI">` (a copied file, not a data URI: one cached request instead of repeating
the bytes on every item page). The developer fetches these; the designer did not download anything.

| Maker | Mark to use (as fetched 2026-12-10) | Official source | Notes |
| --- | --- | --- | --- |
| OpenAI | `OAI_OpenAI-Blossom_Black.svg` (light), `OAI_OpenAI-Blossom_White.svg` (dark); single path, viewBox 0 0 716 716 | https://openai.com/brand/ ("Download logos" in the Blossom section) | No colours may be added; approved colour format; prescribed spacing (given back as the 8 px gap); no implied endorsement |
| Anthropic | `Claude Spark - Clay.svg`, both themes (the spark, not the Anthropic wordmark: the name shown is a Claude model) | https://www.anthropic.com/press-kit (zip) | The kit has no guidelines document and no single-colour stand-alone spark; the white full logo carries the wordmark and is not used |
| Mistral AI | The **Icon**, official PNGs `Icon-Mistral-Black.png` (light) and `Icon-Mistral-White.png` (dark), from cms.mistral.ai | https://mistral.ai/brand | The SVG zip sits behind a bot check, which we do not bypass. Forbids recolouring, stretching, rotating, a frame, a coloured background. **Resolution:** the mark's drawn height in the PNG must be at least 64 px (16 px × 200% zoom × 2× screens); if it is smaller, say so before shipping: the mark would blur at 200% zoom. Never upscale or redraw |
| Google (Gemini) | Not now | Google's brand centre: https://partnermarketinghub.withgoogle.com/brands/google-gemini/brand-introduction/ | Assets appear to need an application to the Partner Marketing Hub. No Gemini vote is on the site; decide when one is |

**All or none.** Every juror on the public site gets a logo, or none does. If a maker's mark cannot be used as
supplied (or at all), no juror shows a logo until that is settled with the founder; we do not show some makers with marks
and others without (principle 3, one ruler).

### Content rules

- The label is the model's family and major version, never a ranking word ("best", "latest"), never the company alone
  unless it is the fallback.
- The verdict and its basis stay with the juror: each member still carries its vote; the table still carries the full id
  and the instructions version.
- No per-model tallies, accuracy or agreement figures anywhere (unchanged; see Objections (d) of the jury line).

Cut (principle 5): a legend of logos; logos on the method page; a "provided by" line; the maker's name as visible text
next to every juror; a custom tooltip; Gemini's mark before Gemini votes. (Vendor colours were cut in the first
version; since 2026-12-10 the Claude spark keeps its official Clay because no single-colour spark is supplied.)

## Principles relied on

3 (one chip, equal-ink patterns, neutral order, no good/bad icons), 1 (what is missing never collapsed,
shown on rows too), 2 (summary line on every row and card; dated chain on the item page; the rules a verdict was
judged by, in plain words, on its page), 3 again (one rule set, shown the same way for every verdict and person), 5 (one
component per job, native `<details>` for the accordion: no script needed to open a row).
Juror names and logos (2026-12-10): 8 (who judged stays visible: the maker as the logo's accessible name and tooltip,
the full model id in the table), 3 (one naming rule; one treatment for every maker: each mark as its maker supplies
it, one visual size, one gap; all logos or none; A–Z order), 2 (the label is derived from the recorded id, never typed by hand), 5 (a data table, no new
component, size or colour; Gemini's mark not added before Gemini votes).

## Objections and risks

- The donut is a share by shape even without numbers; the counts beside it are mandatory.
- **Chip icons: I did not use ✓ / × / ⚠** although the coordinator listed them as transferable. The
  frozen spec (DESIGN.md, What NOT to do) rules out ticks and crosses, and ✓ next to "Came true" and ×
  next to "Did not come true" is exactly the praise/blame mark principle 3 forbids. The icon is the
  verdict's pattern instead. If the founder wants ✓ / ×, it is his decision to change the spec.
- Two lines of summary cut most summaries short; writers (jury prompt and reviewers) must put the
  outcome and figures first. Worth a line in `team/run/judge-prompt.md` (not my file).
- Rows are longer on phones (summary line + card padding): about 4–5 rows per screen instead of 6.
- An open row shows evidence titles but not excerpts or fingerprints: those stay on the item page.
- Public reversal (format 12): a statement wrongly labelled `renunciation` would be shown as evidence under
  `not_came_true`; the desk reading is the only guard. The chain still shows the original deadline after the
  reversal's date, which is correct (RN-1) but a quick reader may wonder why; the RN-1 line explains it.
- Rules applied (format 12): the block makes the summary layer longer by 3–6 muted lines on a phone. If judges name
  ST-3 ("common sense") on almost every verdict it becomes noise; ask that judges name a standard only when it decided
  the verdict (team/run/judge-prompt.md, not my file).
- **Wording in the standard (not my file; raised for whoever owns docs/methodology/verdict-standard.md):** the French
  rule texts say « prédiction » (ST-2, VG-3) while the site says « Prévision »; they should match. VG-1 and RN-1 say
  « reniée », which carries blame (principle 3); « sur laquelle son auteur est revenu explicitement et publiquement »
  matches the label « Revirement public de l’auteur ». These sentences are now shown on every item page.
- **Jury line (2026-11-23).** (a) "Did not vote" cannot be shown truthfully yet: the record holds only cast votes, not
  who was on the jury for that round. Taking the roster from today's configuration would mislabel older verdicts
  (Gemini was not a member when they were decided). Showing a non-voter needs the record to carry it, e.g. a
  per-round list of members asked, with no vote for those that did not answer — a record-format change I may not
  make; raised to the coordinator. Until then the line names voters only, and the method page says who the jury is.
  (b) Order differs from the founder's wording ("names and votes, then confirmed by a person"): I put the person
  first, because the AI votes are not the decision and DESIGN.md rule 11 says so; "decided by AI votes" alone would
  be untrue. (c) With two members, "divided" means one against one; readers may read it as a coin toss. The verdict
  is still the person's, which the sentence says. (d) Naming companies on every verdict invites "which AI is right
  most often" comparisons; per-vendor tallies are not shown anywhere (counts by verdict only).
- **Juror names and logos (2026-12-10).** (a) *Names.* I followed the founder's examples, but "Opus 5" is weaker than
  the other two: "GPT" and "Mistral" name their maker's family, "Opus" is only a tier word, and a reader who does not
  know Claude learns nothing from it except via the logo. "Mistral 4" has the opposite problem: it drops "Large", a
  different model size, not a point version. My recommendation is **GPT 6 · Claude Opus 5 · Mistral Large 4** (each
  maker's own product name, minus the point version); it is one column of the table to change if the founder agrees.
  (b) *Exact version.* The founder said not to write the point version; I kept the full model id in the "How it was
  decided" table's third column, because that column is the record of what judged (principles 2 and 8) and the label
  rule throws information away. If he meant the table too, the column becomes "Instructions" only. (c) *Brand rules.*
  We use marks nominatively (to say which model voted), which brand pages allow only without implying endorsement or a
  relationship; OpenAI's terms say the licence is revocable and asks for the "approved colour format". Using each
  file as supplied, cropped only at display, is my reading of what is allowed; nobody has checked it with a lawyer, and
  Anthropic's kit has no guidelines to check against. A footer line ("Model names
  and logos belong to their owners; their use does not imply endorsement.") would be the usual cover; I did not add it
  (principle 5) but would if the founder wants belt and braces. (d) *External assets.* DESIGN.md and decision 0004
  forbid third-party assets unless approved in `docs/decisions/`; the founder's words should be recorded there as a
  decision before the developer imports the files (coordinator's job, not mine). (e) *Mistral's model is stated, not
  reported.* Mistral votes are typed in by the founder (`model_reported: false`, `model_stated: "Mistral Large 4"`); the
  label "Mistral 4" looks as certain as "GPT 6", which the API reported. Same today with the company name, but a version
  number makes it look more exact. (f) *Small sizes.* At 16 px the Mistral pixel icon and the Claude mark lose detail;
  a PNG with less than 64 px of drawn mark blurs at 200% zoom. Check both themes at 100% and 200% before shipping; go
  to 20 px only if they fail (24 px line height holds it). (h) *Unequal weight (2026-12-10 amendment).* With the Clay
  spark the only coloured mark, Opus 5 stands out from GPT 6 and Mistral 4 in every jury line, and in the light theme
  the spark is also below 3:1. That is a visible tilt towards one maker, which principle 3 and DESIGN.md rule 2 were
  meant to prevent. I comply because the coordinator's rule (each mark as supplied) is the honest one and no
  single-colour spark exists; the clean fixes are Anthropic supplying a one-colour spark, or the founder choosing "no
  logos" under all-or-none. I would rather ship without logos than with one coloured one, and say so for the founder
  to decide. (g) *Stitch fidelity.* Stitch has no logos; adding them is a visible
  change to I5. I put the vote pattern after the name (logo · name · pattern) rather than first, so two small marks
  never sit side by side; if the founder wants Stitch's order kept, it is pattern · logo · name.
- Decision 0013's amendment says decision 0014 is "removed in record format 12", while the code and 0014 itself show
  it is in force; I designed for "in force". The coordinator should reword the amendment.
