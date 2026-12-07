# Proposal: the missing translation step for evidence excerpts (2026-12-06)

- **By:** the stand-in coordinator. No code has been written (architecture frozen; trust level 0).
- **Founder's decision (2026-12-06, D16): option A** ("A"). Build it on Monday, regression checks first. The
  translator's channel (question 2 in section 7) was not answered separately; the default is the one proposed, the
  same subscription as the packs.
- **For:** the founder to approve, then the Monday coordinator to brief the developer.
- **Principles:** 4 (think, then code), 5 (the smallest change), 7 (no manual translating), 8 (no new vendor).

## 1. The problem

- The founder could not confirm c46 at the desk. The message was "evidence excerpt 1 / 2: English translation
  missing".
- The ledger's `bilingual` rule (`src/ledger.js`) needs a French and an English version of every published evidence
  excerpt, except into its own language. The translator role (`team/run/translate.md`) defines `excerpt_fr` and
  `excerpt_en`.
- **But no step ever produces them.**
  - The desk copies `text_fr` and `text_en` from a pack excerpt *if present* (`src/desk.js`, `evidenceOfVote`,
    around line 321).
  - The pack prompt forbids translating (`team/run/pack-prompt.md` 6a), so they are never present.
  - Flagged as open since `docs/log/2026-11-22-desk-output.md` item 7.
- Result: no verdict that cites evidence can be published.

## 2. Scope (read-only counts, 2026-12-06)

| | Count |
| --- | --- |
| Measurable items (phase 1) | 98 (88 French, 10 English) |
| … deadline already passed | **3** (all French) |
| … deadline in the future | 95 |
| Evidence packs that exist | 6 (c4, c7, c46, c79, c151, c160) |

- **Translation volume: about 2–3 excerpts per item, for every item.**
  - Corrected 2026-12-06 after a read-only check. An earlier draft said a "Pending" verdict normally cites nothing;
    that was wrong.
  - The trial votes all cite evidence: c79, c151 and c160 are "Pending" and cite 1–3 excerpts each; c46 cites 2–3.
  - So every item needs its cited excerpts translated, roughly 200–300 excerpts for 98 items. That is still one
    batch run per group of packs, not manual work.
  - It also means the three "Pending" trial verdicts are blocked like c46.
- **The bigger launch risk is not translation.** 92 of the 98 measurable items have no evidence pack, so the jury has
  not judged them. The desk shows only items that have a pack and a closed jury round, or vague ones. Without packs
  they cannot reach the desk, not even as "Pending".
  - The Monday coordinator should plan for this throughput before 23 December (D2).
  - It needs its own plan; it is not part of this proposal.

## 3. Options

| | Option | Verdict |
| --- | --- | --- |
| A | **A translation file beside the pack**, `<stem>.translations.json`, made after the jury round. It translates only the excerpts the votes cite. The desk merges it in. | **Recommended** |
| B | Put translations inside the pack before the jury | No. It changes the pack's sha256, which ties the votes to the pack, so a new jury round is needed. It also translates uncited excerpts, and the pack prompt forbids it. |
| C | The founder types translations at the desk | No. It is manual work a machine can do (principle 7), and the founder asked for less desk work. |

## 4. Option A in detail

1. **Input (program).** A new subcommand, e.g. `node src/pack.js translations <pack>`.
   - It lists the excerpts cited by any valid vote of the newest closed round that are not yet translated.
   - For each: its number, `source_id`, source language, text, and `text_sha256`.
   - It skips excerpts whose source language is the target language.
2. **Translation (subscription run, like the packs).** The translator role (`team/run/translate.md`, evidence part
   only) returns `{ pack_sha256, items: [{ n, source_id, text_sha256, excerpt_fr | excerpt_en }] }`.
   - Same rules as today: faithful, no smoothing, nothing into the source's own language.
   - Same vendor and channel as the packs (decision 0010), so no new key or vendor.
3. **Check (program).** On write the program refuses:
   - a file whose `pack_sha256` is not the pack's;
   - an item whose `text_sha256` does not match its excerpt;
   - an empty translation;
   - a translation into the source's own language.
4. **Desk (one small change in the confirm path, high-risk under 0022).**
   - `evidenceOfVote` takes `excerpt_fr` and `excerpt_en` from the translation file when `text_sha256` matches.
   - A stale translation is ignored, so the bilingual blocker stays: the safe default.
   - Nothing else in confirming changes. The ledger rule, schema and methodology are unchanged.
5. **Review.** The founder reads translations with the language toggle (L, D14) before pressing C. That is the
   "person confirms" step for translations too.

**What does not change:** the pack files and their hashes, the votes, `db/schema.sql`, `src/ledger.js`, the
methodology, and the judge prompt.

## 5. Regression checks first (decision 0019)

Written before the fix, failing now:

1. A verdict citing a French excerpt with no translation file: C is blocked. This passes today and must keep
   passing.
2. The same verdict with a valid translation file: C is allowed, and `verdict_evidence.excerpt_en` holds the
   translation.
3. A translation file whose `text_sha256` no longer matches (the excerpt changed): it is ignored, and C is blocked.
4. A translation file that translates into the source's own language: refused on write.
5. A `pack_sha256` mismatch: refused.

## 6. Cost and effort

- **Code:** one subcommand and its checks in `src/pack.js`, a merge of about 10 lines in `src/desk.js`, five tests.
- **Run cost:** one subscription run per batch of packs. The input is a few excerpts per item.
- **Review:** Codex, or the Opus code reviewer standing in (0022). `src/desk.js`'s confirm path is high-risk, so the
  founder merges by hand.

## 7. For the founder to decide

1. Option A (a translation file beside the pack), or another?
2. The translator runs on the same subscription model as the packs: agreed?

## 8. Objections and risks

- **A translation slips through unread.** If the founder never presses L, the other-language excerpt is published
  without being seen.
  - Mitigation, a suggestion only: the desk shows "translated by model X, not yet viewed" until L has been pressed
    once on that item.
- **This proposal does not fix the main launch risk** (92 items without packs; section 2). That needs its own plan
  on Monday.
- **c151 and c160 are English sources.** They need French translations, so the same blocker applies to them, in
  the other direction.
