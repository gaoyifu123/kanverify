# Review desk: the Admin page (developer spec)

- Role: designer
- Date: 2026-12-10
- Request: founder, 2026-12-10: "需要一个后台管理员编辑机制。可以修改一些check的结果，撤下他，撤下一些人等等。"
  (an admin mechanism: change some verdicts, withdraw an item, withdraw some people).
- Approved by the founder: it lives inside the local desk, and every withdrawal states a public reason (no silent deletion).
- Read before writing: `db/schema.sql` (LEDGER), `src/ledger.js`, `src/desk.js`, `src/desk-view.js`, `src/site.js`,
  `design/review-desk-v2.md`, `design/DESIGN.md`, `PRINCIPLES.md`.

## 0. What this page is, in one paragraph

A third tab in the local review desk, **Admin**, reached only from the desk header or `/admin`. It answers one question:
**"What is public about this item or this person right now, and what do I want to do about it?"** It finds published
items, and then does one of three things: (1) sends an item back into the normal verdict queue to be corrected and
confirmed again; (2) withdraws one item with a public reason in French and English; (3) withdraws every published item
of one subject with one shared reason, after a dry-run list. It writes to the ledger only through the two functions that
already exist, `confirm()` and `withdraw()` in `src/ledger.js`. **No new table, no new dependency, no change to
`db/schema.sql` or `src/ledger.js`.** Everything the database has no place for goes into the existing desk log,
`data/desk/actions.jsonl`, under `queue: 'admin'`.

## 1. Where it lives and how you get there

| | |
| --- | --- |
| Routes | `GET /admin`, `GET /admin?q=<text>`, `GET /admin?item=c<id>`, `GET /admin?subject=<id>`; `POST /api/admin` (same Origin, token and JSON rules as `/api/action`) |
| Header | a third tab after Candidates: **Admin**, no count. Same tab style as the other two (`design/review-desk-v2.md` §2.1) |
| Key to reach it | **none on purpose.** Admin is rare and its actions are public and permanent; it must never be one stray key away from the confirm flow. Reach it with the tab (mouse or Tab+Enter) or the address |
| Public site | never. The site is built from the ledger alone (`src/site.js`); nothing of this page is rendered there |
| Who | only a desk started with `actor = 'founder'` (the default). A desk object with any other actor (for example `scripts/apply-triage.mjs`, actor `'coordinator'`) refuses every admin write with "Admin actions are the founder's only" |

## 2. Rules the whole page follows

1. **Verdict and evidence together.** Wherever a published verdict is shown (result row excepted, see A1), it is shown
   with its summary and its numbered evidence titles, exactly as the ledger snapshot holds them.
2. **Equal weight.** The verdict chip is the existing `.verdict` chip with palette B and its pattern. "Came true" and
   "Did not come true" look the same size and weight. No colour marks an item as a candidate for withdrawal.
3. **Withdrawal is calm, not red.** The final withdrawal button uses the ordinary primary style. Its seriousness comes
   from the preview of the public text and an arming step (§5, §6), not from alarm colour. DESIGN.md forbids red; it would
   also suggest that withdrawing is a punishment of the person, which it is not (principle 3).
4. **Outcomes, not motives.** Reason presets describe what is wrong with the record ("the quote could not be matched to
   the source cited"), never what anyone intended. The free text is the founder's; the page reminds him of the rule in
   one muted line under the fields: "Say what is wrong with the record, not why anyone said it."
5. **Nothing is hidden silently.** Every withdrawal is a ledger row with notes in both languages and appears on the public
   Corrections page. There is no "unlist", "hide" or "delete" control anywhere.
6. **One write per press.** Every write button is server-checked against what the page showed (the page carries the
   ledger entry id it was built from; a different current entry refuses the write: "The public record of item #N changed
   since this page was shown; reload and look again"). The 1-second guard of decision 0027 (`checkNotTooSoon`) also
   applies to the two withdrawal writes.

## 3. Screens

Frame, header, card padding, type and tokens: as `design/review-desk-v2.md` §2.0, §4. One column, `max-width: 56rem`
inside the desk container (admin is reading and forms, not side-by-side evidence).

### A1. Admin home (`/admin`, `/admin?q=`)

Top to bottom:

1. **Search** — one text field, label "Find a published item or person", placeholder
   "Item number, person, or words from the quote". `/` focuses it. Submit is Enter (a GET, so the address can be kept).
2. **Results** (only after a search), two groups, each a plain list:
   - **People and bodies** — one row per subject: name, kind label (Person / Party / Government / Institution),
     "N published · M withdrawn". Opens A4.
   - **Items** — one row per item: `#id` (mono), subject name, verdict chip of the current public version (or the
     "Withdrawn" label), the first 140 characters of the original quote in its own language (`lang` set), and a status
     word: **Published**, **Withdrawn**, **Reopened for correction**, or **Changed, not confirmed** (when
     `hasUnconfirmedChanges` is true). Opens A2. The verdict here has no evidence on purpose: the row is a pointer to the
     item, not a display of it; A2 shows both together.
   - At most 50 rows per group, then "Showing 50 of N; narrow the search."
   - No result: "Nothing published matches “<text>”. Items not yet published are in the Verdicts and Candidates queues."
3. **Reopened for correction** — the items currently reopened (§4) and not yet confirmed again, each with **Open in
   Verdicts** and **Cancel reopen**. Hidden when empty.
4. **Held subjects** — subjects held after a subject withdrawal (§6.5), each with **Release hold…**. Hidden when empty.
5. **Recent admin actions** — the last 20 admin log entries, newest first, one line each:
   `2026-12-10 14:02 · Withdrew item #212 · “La citation n’a pas pu…”`. A subject withdrawal is one line
   ("Withdrew 14 items of <name>") that expands (`<details>`) to its item numbers.

**Search rules** (server side, in JS; no SQLite extension, no index):
- `#212`, `212` or `c212` → that item, if it has at least one ledger entry.
- Otherwise case- and accent-insensitive substring match (`normalize('NFD')`, strip combining marks, lower-case) on
  `subjects.name`, and on `claims.quote_original`, `quote_fr`, `quote_en`.
- Only claims with at least one row in `publications`. Never-published items are the queues' business, not Admin's.
- The workspace tables are searched (the desk is local); what is *shown* as public is always the current ledger
  snapshot, never the workspace.

### A2. Item panel (`/admin?item=c<id>`)

Header line: `Item #212 · Published · first published 2026-11-30 · current version 2026-12-04 (ledger entry #57)`.

Body, from the **current ledger snapshot** (this is what the public sees):
- Subject name and role; the quote in its original language; date and source of the quote.
- Verdict chip, summary in the page language (L toggles, as in the verdict queue), rules applied (ids), and the
  numbered evidence list (title, publisher, date) — together, never the verdict alone.
- For "Unverifiable": the open question (where it is stuck, what is missing), as on the public page.
- **Public history** — the same one-line-per-entry list the site builds (I18), so the founder sees what a change adds.
- If `hasUnconfirmedChanges`: a muted box "The workspace differs from what is public: <the existing `snapshotDiff`
  lines>. Correcting it opens it in Verdicts with these changes."

Actions bar (sticky bottom, as the desk's):

| Key | Button | Shown when |
| --- | --- | --- |
| R | **Correct in Verdicts** | current entry is published |
| W | **Withdraw this item…** | current entry is published |
| R | **Reopen to publish again** | current entry is a withdrawal (§7) |
| Esc | Back to results | always |

For a withdrawn item, the body shows instead: "Withdrawn on <date> (ledger entry #N)", the FR and EN notes, and the
public notice exactly as the site renders it (`withdrawnH1`, date, note). The withdrawn snapshot is shown below a
rule, headed "What was public before (not shown on the site)", so the founder can judge a re-publication.

### A3. Withdraw one item (dialog over A2)

See §5.

### A4. Subject panel (`/admin?subject=<id>`)

Header: name, kind, "N published · M withdrawn · K not yet published (in the queues)".
List: every item of the subject with a ledger entry, as A1 item rows. Action: **W Withdraw all N published items…**
(shown when N > 0), and **Release hold…** when the subject is held.

### A5. Withdraw a subject (dialog over A4)

See §6.

## 4. Action 1: correct a published item (verdict, summary, rules applied)

**Why not a new edit screen:** the verdict queue already has the edit dialog (E: verdict, summaries, open question,
rules applied), every rule check, the preview of what C publishes, the diff against the current public version, and the
one-by-one confirm. Decision 0027 review point 2 says corrections are reviewed one by one there. Admin only finds the
item and hands it over.

**The gap today.** `verdictQueue()` drops an item whose ledger already equals the workspace ("Done", desk.js ~line 1119).
A published, unchanged item therefore cannot be reached at the desk at all; `findVerdict` refuses it.

**Flow.**
1. A2 → **R Correct in Verdicts**. Server writes one log line
   `{ queue: 'admin', item: 'c212', action: 'reopen', claim_id, publication_id: <current ledger entry id> }` and
   redirects to `/verdicts?item=c212`.
2. `verdictQueue()` keeps a reopened item even when it is "Done", **while the newest ledger entry of the claim is still
   the `publication_id` the reopen named**. As soon as any new ledger entry exists (a confirmation or a withdrawal), the
   reopen has lapsed by itself; no closing step is needed.
3. The verdict page shows one extra line at the top of the decision card, muted:
   "Reopened for correction from Admin. Public now: <chip> (since <date>). C writes a new public version; the history
   will say what changed." The rest is the ordinary page: E to edit verdict, summaries, rules applied; the stops; C.
4. C goes through `verdictAction('confirm')` → `confirm(db, id, 'founder', …)`. Unchanged item: C is refused with the
   existing stop "nothing has changed since the last confirmation".
5. A reopened item is never in the unanimous one-click list (`juryAgrees` already requires `published === 0`).

**Undo / cancel.** The reopen is a log-only step: Z undoes it like other log-only steps (an `undo` entry), and A1's
"Cancel reopen" does the same. Edits made meanwhile stay in the workspace and show as "Changed, not confirmed" — they
are not public and are not lost.

**Not possible here:** changing the evidence. Evidence comes from the pack and the jury round; a correction that needs
other evidence is sent back with **B** (reason 1), which is the existing path. Admin says so in A2 under the evidence
list: "To change the evidence, open it in Verdicts and send it back (B)."

**Pack not loaded.** The verdict queue shows an item only if its pack folder was passed with `--packs` (or it is a
direct item). If it is not loaded, the reopen is still logged but the redirect would find nothing; instead the server
refuses before writing: "Item #212 has no evidence pack among the folders this desk was started with. Start the desk
with --packs <folder of its pack>." (The folder is known from the last `confirm` log line's pack path if present;
otherwise the message says "its pack folder".)

**Ledger:** one new `published` row, `confirmed_by = 'founder'`, `review_seconds` from the verdict page, as today.
**Public site:** the item page shows the new version; History gains "<date> · Changed from X to Y" (or "Same verdict,
republished"); Corrections gains one line. Already built in `src/site.js`.

## 5. Action 2: withdraw one item

**Dialog A3** (the desk's `reasonsPanel` pattern, extended with two text areas and a preview):

```
Withdraw item #212 from the public record
  ( ) 1 The quote could not be matched to the source cited.
  ( ) 2 This item repeats item #___.
  ( ) 3 This statement falls outside the scope described in our method.
  ( ) 4 Other (write both texts)
  Public reason, French   [ textarea, prefilled from the preset, editable ]
  Public reason, English  [ textarea, prefilled from the preset, editable ]
  Say what is wrong with the record, not why anyone said it.
  ── Preview: what the public will see ───────────────────────────
  [FR] Cet élément a été retiré des archives. / Retiré le 10 décembre 2026 / <note FR>
  [EN] This item has been withdrawn from the archive. / Withdrawn on 10 December 2026 / <note EN>
  Corrections page: "10 déc. · Élément 212 (retiré) · <note FR>"  /  "10 Dec · Item 212 (Withdrawn) · <note EN>"
  ────────────────────────────────────────────────────────────────
  This cannot be undone. The item can be published again later; the withdrawal stays in its history.
  [ Withdraw item #212 publicly ]      Esc cancel
```

Preset texts (public copy; French first because the site is French-first):

| # | French | English |
| --- | --- | --- |
| 1 | La citation n’a pas pu être rapprochée de la source indiquée. | The quote could not be matched to the source cited. |
| 2 | Cette fiche reprend la fiche n° {n}. | This item repeats item {n}. |
| 3 | Cette déclaration n’entre pas dans le champ décrit dans notre méthode. | This statement falls outside the scope described in our method. |
| 4 | (empty) | (empty) |

- 1–4 pick a preset (digits work only in the dialog, as today); preset 2 focuses its number field and fills `{n}` in both
  texts; the number must be an item that is currently published, else "Item {n} is not published".
- **Preview** is rendered by the same strings the site uses (`T.fr.withdrawnH1`, `withdrawnOn`, `itemWithdrawn`), so
  the preview cannot drift from the site. Date: today, local.
- **Arming:** the final button is disabled until both texts are filled (non-blank after the same trim set as the schema)
  and the two texts differ (catches pasting one language into both). It has **no key**; it is pressed with the mouse or
  Tab+Enter. Ctrl+Enter does not submit this dialog.
- **Server:** checks actor, the page's ledger entry id, the 1-second guard; then in one transaction:
  `withdraw(db, id, 'founder', { noteFr, noteEn })` and the log line
  `{ queue: 'admin', item, action: 'withdraw', scope: 'item', claim_id, publication_id: <new>, withdrew: <old entry id>,
  preset, note_fr, note_en, seconds }`. If either fails, neither is kept (the existing `inTransaction` pattern).
- Toast: "Item #212 withdrawn (ledger entry #61). It disappears from lists at the next site build; its page keeps the
  notice and the reason."

**Ledger:** one `withdrawn` row; snapshot = the copy of what was public (trigger `ledger_withdraw`), `note_fr`,
`note_en`, `confirmed_by = 'founder'`, `review_seconds` NULL (`withdraw()` takes none; the seconds go in the log, so
`src/ledger.js` does not change).

**Public site (already built, `src/site.js`):** the item page `/fr|en/claim/212/` keeps its address and shows only the
notice, the date and the reason, plus "Corrections →"; nothing from any snapshot. The item leaves home, topic and person
lists. The Corrections page gains "Item 212 (Withdrawn) · <reason>". The item's history on its own page is not shown
(the page shows only the notice), but the Corrections page keeps every dated step.

## 6. Action 3: withdraw a subject ("withdraw a person")

The schema's unit is the **subject** (person, party, government, institution); the same action covers all four. The
copy says "person" when `kind = 'person'`, otherwise the kind's label.

### 6.1 Dry run (A4 → W)

The dialog A5 opens with the list first, before any reason field:

```
Withdraw every published item of <name>
  These 14 items are public now and would each get their own withdrawal:
   #198  Came true          “…first 80 characters of the quote…”
   #203  Did not come true  “…”
   …
  Also: 3 items of <name> are not yet published (in the queues). They will be held: the desk will not confirm them
  until you release the hold here.
```

The list is computed by the server from `current_publications WHERE status = 'published'` joined to `claims.subject_id`,
and the page carries the exact list of ids and current ledger entry ids it showed.

### 6.2 Reason

Same fields as A3, presets for a subject:

| # | French | English |
| --- | --- | --- |
| 1 | Ces fiches ont été attribuées à une personne qui n’entre pas dans le champ décrit dans notre méthode. | These items were attributed to a speaker outside the scope described in our method. |
| 2 | La source de ces fiches n’a pas pu être confirmée comme les propos publiés de la personne. | The source of these items could not be confirmed as the speaker’s own published words. |
| 3 | Other (write both texts) | |

One shared reason for all items; the preview shows one item's public notice and "the same reason on 14 item pages and
14 lines of the Corrections page".

### 6.3 Arming

Withdrawing many items at once gets one more step than one item: a field "Type the number of items to withdraw" must
equal N (here 14) before the final button **Withdraw 14 items publicly** is enabled. No key; mouse or Tab+Enter.

### 6.4 Server

Checks actor, the 1-second guard, and that the current list of published ids **and** their current ledger entry ids
equal what the page showed (else "The list changed since the dry run: reload and look again"; nothing written). Then one
transaction: for each id, `withdraw(db, id, 'founder', { noteFr, noteEn })` and a log line
`{ queue: 'admin', action: 'withdraw', scope: 'subject', subject_id, batch: <uuid>, of: 14, claim_id, publication_id,
withdrew, preset, note_fr, note_en }`; then one log line `{ queue: 'admin', action: 'hold_subject', subject_id, batch }`.
All or nothing in the database: one failure rolls back every row. Log lines are written inside the transaction, the
pattern `rejectClaim` already uses; the log file is not transactional, so a line whose transaction then failed is
possible, and A1 marks it "not in the ledger" (§8).

**Ledger:** 14 `withdrawn` rows, one per item, each with the shared notes and `confirmed_by = 'founder'`.

### 6.5 The hold

Without it, the next confirmed item of that subject would quietly bring the person back onto the site. While a subject
is held (newest of `hold_subject` / `release_subject` for it is a hold): its items are left out of the verdict queue and
the unanimous list, and `verdictAction('confirm')` refuses them with "<name> is held since the withdrawal of
<date>; release the hold in Admin first". Candidates may still be accepted into the workspace (nothing public).
**Release hold…** (A1, A4) asks for one internal sentence (not public, logged) and writes `release_subject`. A hold is
desk-level; see risks.

### 6.6 What the person's page becomes: two options (founder decides)

**Option A — keep the page with a note.** `/subject/<slug>/` stays, shows the name and "The items about this person
were withdrawn on <date>: <reason>", and lists the withdrawn item numbers.
- Needs: the site to read the subject from a withdrawn snapshot. Today `readLedger` removes every snapshot of a withdrawn
  claim on purpose ("Nothing from any snapshot"), so this reverses a rule about what may be public: a `src/site.js`
  change that needs a Fable review. A subject-level note has no field in the schema; it would be derived from the shared
  item notes (all equal by construction) or need a new column (a schema change I am not proposing).
- For: the most visible form of "no silent hiding".
- Against: keeps the person's name on a page about withdrawn material. Several of the likely reasons to withdraw a
  person (outside our scope, source not their own words, a private individual named by mistake) are exactly reasons
  *not* to keep their name on a page of ours.

**Option B — not listed (recommended).** The person page disappears at the next build because no item of theirs is
published (this is what `buildSite` already does). Each item page stays at its address with the notice and the reason;
the Corrections page lists every item with the date and the reason.
- Needs: no code beyond §6.1–6.5.
- For: nothing is silent (every item number, date and reason stays public and dated, principle 3 and the founder's
  rule); it does not keep repeating a name we decided not to hold a record on; zero site change; same treatment as a
  person whose items were withdrawn one by one (one ruler).
- Against: someone who knew the person's page gets a 404 at that address; the link between the name and the withdrawn
  items is only as visible as the reason text makes it. The founder can name the person in the reason when the cause
  allows it (preset "Other").

**Recommendation: B**, for the reasons above; it is also the only option that needs no change to what may be public.

## 7. Re-publishing a withdrawn item

Nothing in the ledger forbids it: `confirm()` inserts a new `published` row when the workspace is publishable
(`ledger_exact`), whatever came before.

**Flow:** A2 of a withdrawn item → **R Reopen to publish again** → the same `reopen` log line as §4 (naming the
withdrawal's entry id) → `/verdicts?item=c<id>` → the ordinary page with the line "Withdrawn on <date> with the reason
“<note EN>”. C publishes it again; the withdrawal stays in its public history." → E as needed → C.
If the subject is held, the reopen is refused until the hold is released.

**Public site:** item page back with the new version; Corrections gains "Published again." (`republishedPlain`); the
withdrawal line stays.

**Required fix found while designing (blocker for this page).** Today a withdrawn item **comes back into the verdict
queue by itself**: `viewCore` reads `current` only where `status = 'published'`, so after a withdrawal `current` is null,
the "Done" rule no longer holds, and the item is listed with C enabled. One press of C would re-publish it without anyone
deciding to. The rule must be: **an item whose newest ledger entry is a withdrawal is left out of the verdict queue
unless a reopen names that withdrawal**; `verdictAction('confirm')` refuses it otherwise. Regression check first
(decision 0019): withdraw a published item in a test database, assert it is not in `verdictQueue()` and that confirm is
refused.

## 8. Who is recorded, and the action log

- **`publications.confirmed_by`:** `'founder'` for every admin write, the value the desk already passes to `confirm()`.
  Never published (`readLedger` drops it). A desk with another actor cannot write admin actions (§1).
- **Desk log** `data/desk/actions.jsonl` (append-only, existing `appendAction`), `queue: 'admin'`, `by: 'founder'`, `at`:

| action | fields beyond `claim_id` / `item` | undo |
| --- | --- | --- |
| `reopen` | `publication_id` (entry reopened from) | Z / Cancel reopen (an `undo` entry) |
| `withdraw` | `scope` (`item` \| `subject`), `publication_id`, `withdrew`, `preset`, `note_fr`, `note_en`, `seconds`; for a subject also `subject_id`, `batch`, `of` | never |
| `hold_subject` | `subject_id`, `batch` | by `release_subject` only |
| `release_subject` | `subject_id`, `note` (internal) | never |

- `seconds` is the time from opening the dialog to the write, for the weekly manual-effort report (principle 7).
- The ledger stays the record of what happened publicly; the log adds why the founder did it and how long it took.
  If they ever disagree, the ledger wins; A1 "Recent admin actions" reads the log and marks a line "not in the ledger"
  if its `publication_id` does not exist.

## 9. What must never be possible

- Editing or deleting a ledger row, from the page or any route. (Already enforced by `ledger_no_update`,
  `ledger_no_delete`, `ledger_no_overwrite`, `ledger_in_order`; the admin code adds no SQL against `publications`
  besides calling `confirm()` and `withdraw()`.)
- A withdrawal without both reasons (schema CHECK; the page also refuses blank and identical texts).
- Silent hiding: no control that removes an item from lists without a ledger row; no "draft", "unlisted" or "hidden"
  state; no site flag. Rejecting (X, which deletes the workspace) stays impossible for anything that was ever published.
- Withdrawing what is not public now (trigger `ledger_withdraw`), or withdrawing twice.
- A withdrawn item re-published without a reopen (§7 fix), or an item of a held subject confirmed (§6.5).
- A bulk withdrawal different from the list the founder saw (§6.4).
- Any admin write from a non-founder actor, from another origin, or without the desk token.
- Undoing a withdrawal with Z. Re-publishing is the only way back, and it leaves the withdrawal in the public history.

## 10. Keys (admin page)

| Key | Where | Action |
| --- | --- | --- |
| / | A1, A2, A4 | focus the search field |
| ↑ ↓, Enter | A1 results | move, open |
| R | A2 | Correct in Verdicts / Reopen to publish again |
| W | A2, A4 | open the withdraw dialog (opens only; never writes) |
| 1–4 | in a withdraw dialog | pick a preset |
| Esc | anywhere | close the dialog / back to results |
| Z | anywhere | undo the last log-only step (reopen); never a withdrawal |
| Q | anywhere | go to Verdicts |
| ? | anywhere | keys |

The `help('admin')` rows say for W: "open the withdraw dialog; the withdrawal itself has no key". The verdict queue's
X row changes from "never-published items only" to the same text plus "a published item is withdrawn in Admin", and the
desk's refusal text "withdrawal is not done at the desk" becomes "withdraw it in Admin".

## 11. For the developer: what changes where

- `src/desk.js`: routes §1; search; `reopen`, `withdraw` (item, subject), `hold_subject`, `release_subject` handlers;
  `verdictQueue()` and `verdictAction('confirm')` changes in §4 step 2, §6.5 and §7.
- `src/desk-view.js`: `renderAdminPage` (A1, A2, A4) and the two dialogs; the header tab; one line on the verdict page
  for reopened items.
- `src/desk-assets/desk-client.js`: the arming of the final buttons; no key on them.
- **Not changed:** `db/schema.sql`, `src/ledger.js`, `src/site.js` (with Option B).
- **Review:** these changes decide what can become or stop being public (a withdrawal path, a re-publication path, the
  queue fix): `team/README.md` "When to use Fable 5.2", case 1. Opus review per step, one Fable review of the whole area.

### Acceptance checks

1. A published unchanged item: Admin → R → it is on `/verdicts?item=`; E then C writes one new `published` row; the
   reopen has lapsed after it.
2. Withdraw one item: exactly one `withdrawn` row with both notes; the site build shows the notice at the same address
   and one Corrections line; the item is not in the verdict queue afterwards.
3. Withdraw a subject of N items: N rows, one per item, same notes; a changed list between dry run and write writes
   nothing; any failure writes nothing (rows or log lines).
4. Held subject: its unpublished item is not listed and C is refused until released.
5. Reopen a withdrawn item, C: a new `published` row; Corrections shows "Published again." and keeps the withdrawal.
6. Blank or identical FR/EN reasons are refused at the page and at the server; a non-founder actor is refused.
7. Grep: no `UPDATE`/`DELETE`/`INSERT` on `publications` outside `src/ledger.js`.

## Cut (principle 5)

- A separate admin login or password: the desk already accepts only this machine, the exact Origin and the startup token.
- An "admin edit" screen for verdicts: the verdict queue's E and C already do it with every check.
- Editing evidence from Admin: that is a new jury round (send back, B).
- Checkboxes to withdraw part of a subject: withdraw items one by one instead.
- Grouping a subject withdrawal into one Corrections line: needs a site change and a grouping key in the ledger.
- A "withdrawn" count in the Today popover, a search index, filters, sorting options.
- Any key that performs a withdrawal.

## Principles relied on

- **1** — the item panel shows the open question of an "Unverifiable" item next to its verdict; a correction never drops it.
- **2** — a correction goes through `confirm()` and every source and evidence check; a withdrawal keeps the copy of what
  was public.
- **3** — every withdrawal is public, dated and explained in both languages; presets describe the record, not motives;
  a subject withdrawal treats each item the same way as a single withdrawal; no red, equal verdict weight.
- **4 / 5** — no new table, dependency or schema change; reuse `confirm()`, `withdraw()`, the log, the queue and its
  dialogs; the cut list above.
- **6** — the objections below, including a bug found in the current desk.
- **7** — presets prefill both languages; seconds logged for every admin write.
- **8** — local only, no outside service.

## Objections and risks

1. **Existing bug, independent of this page:** a withdrawn item re-enters the verdict queue with C enabled (§7). No
   withdrawal has been possible from the desk so far, so it has not bitten, but `withdraw()` exists and any script
   calling it would expose it. Fix it first, with a regression check, before the Admin page is built.
2. **The hold is desk-level, not database-level.** A script that calls `confirm()` directly ignores it. Making it a
   database rule would need a table or a trigger (a schema change). I judge the desk rule enough while the desk is the
   only path into the ledger; if a second path appears, raise it again.
3. **Option B makes a person's link 404.** Old links to `/subject/<slug>/` break with no notice at that address. A
   static "moved/withdrawn" page there would need to know the slug from a withdrawn snapshot, which is Option A's
   problem. I accept the 404 as the lesser cost; the founder may disagree.
4. **A subject withdrawal floods the Corrections page** with N identical lines. Honest, but noisy for large N. Grouping
   is cut; revisit if a withdrawal of more than ~20 items happens.
5. **The site does not change until it is rebuilt.** The toast says so; the founder must not assume a withdrawal is
   live the moment it is written.
6. **Correcting can be refused for reasons unrelated to the correction** (the verdict standard version moved on, the
   deadline rule on today's date). That is correct (one ruler), but the founder may find a published item he cannot
   re-confirm until its rules are re-checked; the existing stops explain it.
7. **Wording mismatch on the site:** the withdrawn notice says "Cet élément … retiré" while DESIGN.md's French record
   unit is "fiche". The presets here use "fiche". Small; the site strings should be aligned in a later copy pass.
8. **I disagree with one reading of the request:** "撤下一些人" could be taken as "remove the person". The spec
   withdraws their published items, with reasons, and keeps every item page; it never deletes the subject or the
   workspace. If the founder wants the person erased from the record, that conflicts with principle 3 and the approved
   "no silent deletion" rule, and I would argue against it.

## Open questions for the founder

1. Person page after a subject withdrawal: **A** keep it with a note, or **B** not listed (recommended)?
2. Are the three public reason presets for items and the two for subjects worded as you want (FR and EN)?
3. Should a subject withdrawal hold that subject's unpublished items automatically (recommended), or leave them free?
