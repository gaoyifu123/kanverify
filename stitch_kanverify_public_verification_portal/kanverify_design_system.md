---
name: "KANVERIFY — Archival History Book"
description: "A calm, bilingual (FR/EN) archival system for recording and verifying public promises against original documents."
---

## Overview

KANVERIFY is a bilingual (French/English) public archive—a calm, minimal "history book" that records promises and predictions made by public figures and checks them later against original documents. Its visual language is deliberately quiet, editorial, and non-judgmental: warm archival paper, crisp white record cards, restrained typography locked to two sizes and two weights, and six muted, pattern-coded verdict chips that never rely on color alone or red/green polarity.

## Colors

Warm archival paper (`#F7F6F3`) grounds the reading experience, paired with clean white cards (`#FFFFFF`), deep charcoal ink (`#1C1C1A`), secondary ink (`#4A4945`), and a single ink-blue accent (`#1D4F7A`) reserved strictly for links and focus rings. Dark mode uses warm charcoal surfaces (`#161614` background, `#20201D` card) rather than pure black. Six muted verdict hues pair with distinct geometric line-pattern squares and high-contrast ink (`#1C1C1A`).

```yaml
colors:
  verdict-unverifiable: "#D8D4CA"
  verdict-pending: "#F1EFEA"
  verdict-assessed: "#E9D7A6"
  verdict-true: "#ABC7E3"
  verdict-partly: "#C8BFE2"
  verdict-false: "#DBC2B0"
  on-verdict: "#1C1C1A"
  light:
    background: "#F7F6F3"
    on-background: "#1C1C1A"
    surface: "#FFFFFF"
    on-surface: "#1C1C1A"
    on-surface-muted: "#4A4945"
    primary: "#1D4F7A"
    on-primary: "#FFFFFF"
    outline: "#979490"
  dark:
    background: "#161614"
    on-background: "#F2F0EA"
    surface: "#20201D"
    on-surface: "#F2F0EA"
    on-surface-muted: "#B8B5AD"
    primary: "#7EB0DB"
    on-primary: "#101E2B"
    outline: "#6A6A67"
```

## Typography

Typography is strictly constrained to **two sizes (`17px` and `24px`)** and **two weights (`400` and `600`)**. System sans-serif (`system-ui`) is used for all interface copy, metadata, labels, and summaries. Serif (`Source Serif 4`, substituting for system serif on Google Fonts) is reserved exclusively for quoted words of others, the page title, and the timeline year heading.

```yaml
typography:
  title-serif:
    fontFamily: "Source Serif 4"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.2px
  quote-serif:
    fontFamily: "Source Serif 4"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body:
    fontFamily: "system-ui"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  label:
    fontFamily: "system-ui"
    fontSize: 17px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
```

## Layout & Spacing

Mobile-first single-column layout (`375px` baseline) expanding to a `1440px` max-width desktop container with generous margins and a 3-column card grid. All spacing follows an `8px` grid with a `4px` micro-step.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Flat archival layering. Depth is communicated solely through surface contrast (white `#FFFFFF` cards over warm paper `#F7F6F3`) and `1px` hairline borders (`outline`). Drop shadows, blurs, and gradients are strictly prohibited.

## Shapes

Cards use an `8px` corner radius (`DEFAULT`). Verdict chips and interactive controls use `4px` (`sm`) or `8px` (`DEFAULT`). Timeline dots use `9999px` (`full`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  full: 9999px
```

## Motion & Micro-interaction

No animation. State changes (language toggle, theme toggle, collapsed filter expansion, year navigation) occur instantaneously with `0ms` duration so the archive reads like a printed reference book.

```yaml
motion:
  state-change:
    duration: 0ms
    delay: 0ms
    timingFunction: linear
```

## Voice & Content Strategy

Calm, documentary, and bilingual (English and French). Use sentence case, neutral factual phrasing, and `tabular-nums` for all dates and item counts. Every verdict is always followed by two lines explaining its documentary basis. At launch, only checkable promises are published (no "Unverifiable" items and no predictions yet).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **List** → `@components/list.html` — `list-single`, `list-two-line`, `list-leading-icon`, `list-trailing-action`, `list-interactive`, `list-interactive-2`

## Do's and Don'ts

- **Do** use only `17px` and `24px` type sizes and `400` and `600` weights.
- **Do** pair every verdict chip with its muted hue and its distinct line-pattern square (horizontal lines, blank, dots, `/` lines, vertical lines, `\` lines).
- **Do** follow every verdict with two lines of its reason/summary.
- **Don't** include scores, percentages, meters, rankings, featured items, or statistics.
- **Don't** include photos, portraits, flags, logos, icons, gradients, hero banners, or animations.
- **Don't** use green or red, or ticks or crosses.
