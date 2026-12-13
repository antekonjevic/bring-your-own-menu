# Design reference

The visual system behind the guest menu: tokens, preset palettes, fonts and layouts. The demo menus at `/demo/<name>/` and the visual snapshots in `tests/e2e/__screenshots__/visual/` show every layout in every preset at phone width.

## Tokens

Set per menu by the theme (generated stylesheet, `src/core/theme.ts`):

| Token | Meaning |
|-------|---------|
| `--c-accent` | Section titles, active nav item, tag and icon colour, focus ring |
| `--c-on-accent` | Text on the accent (black or white, whichever has more contrast) |
| `--c-bg` | Page background |
| `--c-surface` | Cards, nav chips, info panel |
| `--c-text` | Names, prices, body text |
| `--c-muted` | Descriptions, size labels, footer, allergen icons |
| `--font-heading`, `--font-body` | Font stacks, with system fallbacks |
| `--radius`, `--radius-sm`, `--radius-pill` | Corners: sharp `0/0/0`, soft `10/6/8px`, round `20/12/999px` |

Fixed for every preset (`src/menu/base.css`):

| Group | Values |
|-------|--------|
| Derived colours | `--c-line` (text 13% over background), `--c-tint` (accent 9% over surface, photo placeholder) |
| Spacing | `--space-1…7`: 0.25, 0.5, 0.75, 1, 1.5, 2, 3 rem |
| Type scale | `--text-xs…3xl`: 0.8125, 0.875, 0.9375, 1, 1.0625, 1.375, 1.625, 2.125 rem |
| Measure | `--max`: 40 rem content width; sticky nav height 3.25 rem |

All sizes are in `rem`, so the menu follows the phone's text size setting.

## Preset palettes

Contrast ratios are WCAG 2.2; body text needs 4.5:1, the accent (large headings, icons, borders) 3:1. `npm test` enforces this for every preset.

| Preset | Scheme | Accent | Background | Surface | Text | Muted | Text/bg | Muted/bg | Muted/surface | Accent/bg | Fonts | Corners |
|--------|--------|--------|------------|---------|------|-------|---------|----------|---------------|-----------|-------|---------|
| `paper` | light | `#9A4425` | `#FAF8F4` | `#FFFFFF` | `#1C1B19` | `#5E5A53` | 16.2 | 6.5 | 6.9 | 6.1 | inter / inter | soft |
| `bistro` | light | `#8E1F2C` | `#F6EFE3` | `#FFFAF2` | `#2A1D17` | `#66554A` | 14.3 | 6.2 | 6.8 | 7.7 | fraunces / source-sans | sharp |
| `fresh` | light | `#1C7547` | `#FFFFFF` | `#F2F7F3` | `#14211A` | `#4F5E57` | 16.6 | 6.8 | 6.3 | 5.7 | outfit / outfit | round |
| `midnight` | dark | `#D4AF6A` | `#121214` | `#1D1D21` | `#F2EBDD` | `#B0A898` | 15.8 | 7.9 | 7.1 | 9.0 | playfair / inter | soft |

## Fonts

All are open-licensed variable fonts, self-hosted as Latin and Latin Extended subsets (loaded only when a page needs the characters). A menu downloads at most two families.

| Id | Character | Heading | Body |
|----|-----------|---------|------|
| `inter` | Neutral sans | ✓ | ✓ |
| `outfit` | Geometric sans | ✓ | ✓ |
| `source-sans` | Humanist sans | ✓ | ✓ |
| `lora` | Text serif | ✓ | ✓ |
| `fraunces` | Soft display serif | ✓ | — |
| `playfair` | High-contrast serif | ✓ | — |
| `oswald` | Condensed sans | ✓ | — |
| `caveat` | Handwritten (shown 25% larger) | ✓ | — |

## Layouts

| Layout | Item | Photo |
|--------|------|-------|
| `list` | Name and prices on one line (prices right-aligned, wrapping), description, tags and allergen icons below; hairline between items | Not shown |
| `rows` | Name, description, prices, marks on the left; square photo on the right (92 px, 112 px from 480 px wide) | 1:1, centre crop; placeholder or text-only when missing |
| `cards` | One column of surface cards; photo on top, then name and prices on one line, description, marks | 3:2, centre crop; placeholder or text-only when missing |

Shared parts: centred header (logo at 72 px height, or the name in the heading font), language switch at top right (pills up to four languages, a dropdown with full names beyond that), info panel with icons, sticky horizontally scrolling section nav (hidden with one section), allergen legend listing only the allergens used, footer. Tags show as small outlined pills with an icon and label; allergens as round icon badges with hidden text labels and a title tooltip. Sold-out items are muted, with a struck-through price and a "Sold out" badge. The paused screen shows the venue, the message in the guest's language, and the info panel.
