# 0038. Names in non-Latin scripts are also shown in the person's own script

- Date: 2026-12-12
- Decided by: the founder, in chat with the coordinator.
- Principles: 3 (one ruler for every person), 2 (the native form needs a source too), 5 (one nullable column)

## Founder's words

"中文和日文，还有一些其他的那些非拉丁文字的，他们的名字就是除了用拉丁文显示之外，还要用他们本国的语言显示"

## Decision

1. **New column.** `subjects` gets one nullable column, `name_native`: the name in the person's own script, for
   people whose name is natively written in a non-Latin script (Chinese, Japanese, Korean, Cyrillic, Arabic,
   Ge'ez, Greek, Hebrew and so on).
   - Why the current fields are not enough: `name` holds one form only, the Latin one used in French and English.
2. **One rule for the form.** The form used is Wikidata's "name in native language" (P1559), or the person's own
   official page. A model never transliterates or guesses it.
   - In practice this means simplified Chinese for mainland figures and traditional Chinese for Taiwan and Hong
     Kong figures, as each writes it.
   - With no source, the column stays empty and only the Latin name is shown.
3. **Display.** The Latin name comes first; the native form follows in smaller text, for example "Xi Jinping 习近平".
   It is shown everywhere a speaker's name is shown: the site, the review desk and the review page.
4. **Not changed:** quotes, which are always kept in their original language.

## Objections and risks (principle 6)

- **Diaspora and mixed cases.** Examples: Kai-Fu Lee, Yi Fuxian. The rule follows how the person writes their own
  name. If the sources disagree, the column stays empty and the question goes to the founder.
- **Fonts.** The site must load CJK, Cyrillic and Ge'ez glyphs without a heavy web font. The system fonts are enough
  on phones and on Windows and macOS. The designer checks this before release.
