---
name: "KANVERIFY review desk"
description: "Calm, book-like desktop review interface on warm paper with hairline-bordered white cards, system sans UI, serif quotes, and keyboard-first controls."
---

## Overview

KANVERIFY review desk is a private, desktop-only (1440px) review environment built for hour-long editorial and verification sessions. It pairs the calm legibility of a well-set book page with the focused precision of a code-review or document-approval desk. Every visual decision minimizes cognitive fatigue: warm paper ground, crisp hairline borders with zero shadows, strict typographic hierarchy, and single-key keyboard shortcuts surfaced directly on every control.

- **No icons, no green, no red, no ticks or crosses, no scores.** All meaning is carried by typography, spacing, muted verdict hues paired with distinct line patterns, and ink-blue accents.
- **Bilingual parity:** French and English appear side by side at equal weight without automatic translation.

## Colors

The palette is anchored on warm paper (`#F7F6F3`), crisp white cards (`#FFFFFF`), deep charcoal ink (`#1C1C1A`), secondary ink (`#4A4945`), and a single ink-blue accent (`#1D4F7A`). Six muted verdict hues pair with geometric line patterns so status is never conveyed by color alone.

```yaml
colors:
  primary: "#1D4F7A"
  on-primary: "#FFFFFF"
  primary-tint: "#EBF2F8"
  surface: "#F7F6F3"
  surface-card: "#FFFFFF"
  surface-subtle: "#F1EFEA"
  on-surface: "#1C1C1A"
  on-surface-secondary: "#4A4945"
  outline: "#E3E2DF"
  outline-strong: "#C7C6C4"
  verdict-unverifiable: "#D8D4CA"
  verdict-pending: "#F1EFEA"
  verdict-to-be-assessed: "#E9D7A6"
  verdict-came-true: "#ABC7E3"
  verdict-partly-came-true: "#C8BFE2"
  verdict-did-not-come-true: "#DBC2B0"
```

## Typography

System sans (`system-ui`) is used for all interface text, navigation, metadata, and summaries. System serif (`Georgia`) is reserved exclusively for quoted words of others (the politician's promise and evidence document excerpts). Body copy is 16–17 px with 1.5 line height, left-aligned, with no hyphenation and lines capped at 70 characters (`max-w-[70ch]`).

```yaml
typography:
  quote-lg:
    fontFamily: "Source Serif 4"
    fontSize: 24px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.2px
  quote-md:
    fontFamily: "Source Serif 4"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  headline-md:
    fontFamily: "system-ui"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "system-ui"
    fontSize: 17px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.1px
  title-sm:
    fontFamily: "system-ui"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "system-ui"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "system-ui"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  label-md:
    fontFamily: "system-ui"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "system-ui"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0.1px
  keycap:
    fontFamily: "system-ui"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

Designed exclusively for a 1440 px desktop viewport. Content sits in a centered, generous reading frame (`max-w-[1180px]`) with 24 px outer gutters, 24 px vertical rhythm between major cards, and 24 px internal card padding. A sticky bottom action bar remains docked without ever obscuring underlying text (matching bottom padding on the main container).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 32px
```

## Elevation & Depth

Strictly flat paper-and-ink hierarchy. Zero drop shadows (`shadow-none`) anywhere in the interface. Cards sit directly on the warm paper ground (`#F7F6F3`) as pure white surfaces (`#FFFFFF`) bounded by 1 px hairline borders (`#E3E2DF`). Interactive key caps and secondary controls use subtle paper fills (`#F1EFEA`) and crisp 1 px borders (`#C7C6C4`).

## Shapes

Cards, decision panels, and primary action buttons use an 8 px corner radius (`DEFAULT`). Small inline key caps, excerpt citation tags, and verdict swatches use a 4 px radius (`sm`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Subtle, instantaneous feedback suited to keyboard-driven review. Hover and focus transitions complete within 100 ms with no decorative loops or layout-shifting animations.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  panel-toggle:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
```

## Voice & Content Strategy

- **Tone:** Calm, factual, editorial, and unhurried. No marketing copy, no exclamation marks, no celebratory badges.
- **Capitalisation:** Sentence case for headings, buttons, labels, and metadata.
- **Keyboard-first labels:** Every interactive button displays its single-key shortcut as a small key cap (`C`, `1`, `2`, `E`, `S`, `B`, `K`, `X`, `Z`, `Q`, `?`).
- **Sample data disclosure:** Every screen includes a quiet `"Sample data, fictional"` label.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
