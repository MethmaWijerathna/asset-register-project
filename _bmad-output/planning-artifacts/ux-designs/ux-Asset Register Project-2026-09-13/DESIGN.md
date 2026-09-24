---
name: Asset Register Project
description: Provisional visual system for an approachable Company asset-management web app.
status: final
created: 2026-09-13
updated: 2026-09-13
sources:
  - ../../prds/prd-Asset Register Project-2026-09-13/prd.md
  - ../../prds/prd-Asset Register Project-2026-09-13/addendum.md
  - ../../../implementation-artifacts/spec-asset-lifecycle.md
colors:
  surface-base: '#F7F8FB'
  surface-raised: '#FFFFFF'
  ink-primary: '#1D2433'
  ink-secondary: '#566075'
  border: '#E7EAF0'
  primary: '#5E56D9'
  primary-foreground: '#FFFFFF'
  focus: '#665DDE'
  success-surface: '#E5F7EF'
  success-ink: '#137A56'
  warning-surface: '#FFF2DF'
  warning-ink: '#98530F'
  danger-surface: '#FFE9E8'
  danger-ink: '#A5322D'
typography:
  page-title:
    fontFamily: 'Plus Jakarta Sans'
    fontSize: 25px
    fontWeight: '700'
    lineHeight: '1.25'
  section-title:
    fontFamily: 'Plus Jakarta Sans'
    fontSize: 18px
    fontWeight: '700'
    lineHeight: '1.35'
  body:
    fontFamily: 'DM Sans'
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
  label:
    fontFamily: 'DM Sans'
    fontSize: 12px
    fontWeight: '600'
    lineHeight: '1.4'
rounded:
  sm: 6px
  md: 8px
  lg: 10px
  full: 9999px
spacing:
  '1': 4px
  '2': 8px
  '3': 12px
  '4': 16px
  '5': 24px
  '6': 32px
components:
  button-primary:
    background: '{colors.primary}'
    foreground: '{colors.primary-foreground}'
    radius: '{rounded.sm}'
  content-card:
    background: '{colors.surface-raised}'
    border: '{colors.border}'
    radius: '{rounded.lg}'
  status-warning:
    background: '{colors.warning-surface}'
    foreground: '{colors.warning-ink}'
    radius: '{rounded.full}'
  status-danger:
    background: '{colors.danger-surface}'
    foreground: '{colors.danger-ink}'
    radius: '{rounded.full}'
---

# Asset Register Project — Visual Design Spine

## Brand & Style

The product should make occasional asset work clear for employees, approvers, and staff with other responsibilities. The current React app uses a light canvas, white cards, restrained purple actions, colored status indicators, and compact data tables. **This is a provisional baseline, not a chosen final brand direction.** The user wants a more interactive, colorful direction after core functionality works. [ASSUMPTION: Keep the current shell's visual language for the functional build.] These tokens normalize values from the current CSS; some status inks differ from today's badge rules and require contrast verification before implementation. Until this document is updated and approved, use these tokens when a mockup differs.

The codebase has its own CSS and small React components, not an adopted external UI system. The tokens document the current baseline and do not settle future brand colors, illustration, motion, or icon style.

## Colors

`{colors.surface-base}` and `{colors.surface-raised}` separate the page from working surfaces. `{colors.ink-primary}` is for the primary reading path; `{colors.ink-secondary}` supports secondary facts. `{colors.primary}` marks a primary action or active navigation item. Success, warning, and danger pairs express operational state, but each state also needs a visible text label. These state pairs are provisional proposed tokens, not exact copies of every badge in today's CSS. The specified text/background pairs meet at least 4.5:1 contrast in a token calculation; implementation must verify rendered states before release. [ASSUMPTION: Keep the current palette family during the functionality phase.]

Do not use color alone to mean available, assigned, or expired. Use words and, where helpful, remaining days or a date. The future exploration can increase color without changing the meaning of operational states.

## Typography

The current pairing is Plus Jakarta Sans for headings and DM Sans for body and controls. Use `{typography.page-title}` once per page, `{typography.section-title}` for sections and dialogs, `{typography.body}` for records and guidance, and `{typography.label}` for form labels. Compact tables must not rely on tiny text for the only copy of a status, error, or action. [ASSUMPTION: Keep the current pairing until visual options are reviewed.]

## Layout & Spacing

Use the existing 4/8/12/16/24/32 px scale. Keep navigation and page headers predictable; place a primary page action near the title or list toolbar. Group related fields. The target Asset detail puts identity and current state first, then linked custody, service, warranty, and Supplier records; the current prototype still shows some relations as text. On narrow screens, record identity and actions remain discoverable. Responsive behavior is in `EXPERIENCE.md`.

## Elevation & Depth

Separate ordinary sections by surface tone and `{colors.border}`. Reserve stronger shadow for the active dialog or mobile navigation overlay. Pending approvals, disputed handovers, and failed imports gain priority through content and placement, not shadow alone. [ASSUMPTION: Retain current card/dialog depth until visual refresh.]

## Shapes

`{rounded.sm}` applies to controls, `{rounded.md}` to compact groups, `{rounded.lg}` to cards and dialogs, and `{rounded.full}` to status badges. Current softness is a baseline, not an identity decision.

## Components

| Component | Visual rule |
|---|---|
| Primary action | `{components.button-primary.background}` fill and `{components.button-primary.foreground}` text; one clear primary action per task step. |
| Content card | `{components.content-card.background}` with `{components.content-card.border}`; groups related data and actions. |
| Status badge | Text label plus success, warning, danger, or neutral pair. Pending, rejected, disputed, and expired remain distinct in words. |
| Data row | Lead with stable identifier and human-readable name; place state and action visibly with a full detail destination. |
| Dialog/form | Title names action and subject. Required fields, helper copy, error summary, and result stay legible. |
| Chart | Visible labels, values, and a linked data/list route; never the only way to inspect counts. |
| Focus | Keyboard focus uses `{colors.focus}` with a visible outline beyond color shift alone. |

## Do's and Don'ts

| Do | Don't |
|---|---|
| Preserve consistent control and status meanings. | Give the same color different meanings across pages. |
| Show an action's subject, state, and consequence in text. | Rely on color, hover, animation, or icon alone. |
| Treat the palette and fonts as provisional. | Present them as the user's final brand choice. |
| Explore colorful interactive directions after core flows work. | Make visual exploration a dependency for this functional draft. |

All IA surfaces are **spine-only** visual references in this fast-path draft; no screen mockups were created.
