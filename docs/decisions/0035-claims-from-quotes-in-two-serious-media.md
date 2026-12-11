# 0035. A claim may come from a quote reported by two serious media

- Date: 2026-12-11
- Decided by: the founder, in chat ("如果来源很明确，并且有两个或以上的严肃媒体 second，那么也可以用").
- Principles: 2 (no source, no record: still the speaker's exact words, checked twice), 3 (one ruler: removes a bias
  toward speakers whose words happen to be on open web pages, mostly American), 7.
- Changes: `docs/methodology/source-rule.md` 0.8, rule 1. Besides the speaker's own publications and verbatim
  interviews (0034), a claim may originate from a quote that at least two serious media from different publishers
  report in quotation marks, each saying where and when it was said.

## How it is applied

- Both articles are archived with kind `statement` (a record of someone's words: an origin, never evidence; no code
  change, the database already accepts it as an origin). The claim's source is the earlier or fuller one; the second
  is archived too and named in the candidates file and the intake report (the record format holds one origin).
- Not two: one outlet repeating another, or both carrying the same agency wire (same rule as EV-1 for evidence).
- Not enough: paraphrase, partial quote cut mid-sentence, quote whose time or occasion is unclear.
- Translated quotes: the wording must match in substance in both; the original language is kept where one gives it.
- Still only the origin of a claim: a quote in the press is never evidence for a verdict (EV-2).

## Why

Research on 11 Dec: most well-known forecasts outside the US are on video, X, in books or behind paywalls; the strict
rule kept the list about half American and dropped most leads.

## Objections and risks

- Media misquote; two outlets agreeing lowers the risk but does not remove it. A speaker's own denial of the quote
  stops the claim.
- "Serious media" is a judgement; the reviewer lists both outlets so the founder can see them at the desk.
- Video captions on the speaker's official channel (founder, same day) are not yet usable by the program; held.
