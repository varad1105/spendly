# Spendly Design System

Tokens are defined in `src/index.css` with Tailwind v4's `@theme static` block.
Each `--color-*` variable generates matching utilities (`bg-*`, `text-*`,
`border-*`, `ring-*`, etc.) and is emitted as a CSS custom property so chart
colours can reference the same source of truth.

## Base palette

| Token | Hex | Tailwind utilities | Where it is used |
|---|---|---|---|
| `page` | `#F1F5F9` | `bg-page` | App body and page shell (`Layout`, Login, Register), inset panels, empty-state surface, secondary button hover, inset delete summaries |
| `navy` | `#0F172A` | `bg-navy`, `bg-navy/50` | Top navbar, mobile nav panel, modal backdrop, chart series 3 |
| `brand` | `#10B981` | `bg-brand`, `border-brand`, `border-t-brand` | Primary button background (with ink text), navbar/auth logo icon, on-track budget bar, success toast border, unread alert "New" badge, Admin active tab underline, empty-state icon, loader spinner, chart series 1 |
| `brand-dark` | `#059669` | `bg-brand-dark` | Primary button hover/pressed state |
| `brand-text` | `#047857` | `text-brand-text` | Emerald text on light backgrounds: brand wordmark, active nav pill and Admin tab text on `tint`, on-track budget text, spend decrease KPI, success toast/badge text, chart legend text accents |
| `accent` | `#0EA5E9` | `text-accent`, `outline-accent`, `ring-accent`, `border-accent` | Links, 2px focus rings/outlines on all interactive elements, checkbox accent, bar chart series, line chart stroke and area gradient, input focus borders, info toast border, chart series 2 |
| `surface` | `#FFFFFF` | `bg-surface`, `text-surface` | Cards, tables, modals, inputs/selects, toasts, chart tooltips; light text on the navy navbar |
| `border` | `#E2E8F0` | `border-border`, `divide-border`, `bg-border` | 1px card/table/input borders, dividers, budget progress tracks (slate-200), chart grid and axis lines |
| `tint` | `#ECFDF5` | `bg-tint`, `border-l-tint` | Active nav pill, Admin active tab and count badge, healthy dashboard budget rows, unread alert left border, success toast background, empty-state icon circle, loader track |
| `ink` | `#0F172A` | `text-ink`, `bg-ink` | Primary text, labels, amounts, page titles, primary button text, "New"/alert-count badge text, danger button text, modal title, tooltip text |
| `muted` | `#64748B` | `text-muted`, `placeholder:text-muted` | Secondary text, helper text, timestamps, table headers, placeholders, chart axis ticks |

## Supporting neutrals

| Token | Hex | Tailwind utilities | Where it is used |
|---|---|---|---|
| `nav-muted` | `#CBD5E1` | `text-nav-muted` | Inactive navbar links, bell icon and hamburger icon on navy (slate-300; hover turns white) |
| `subtle` | `#F8FAFC` | `bg-subtle`, `hover:bg-subtle` | Table header row background and table row hover (slate-50) |

## Status colours

| Token | Hex | Tailwind utilities | Where it is used |
|---|---|---|---|
| `warning` | `#F59E0B` | `text-warning`, `bg-warning`, `border-warning` | 80-99% budget warning bar/text/badge, warning alert badge/dot, warning toast text, chart series 5 |
| `warning-bg` | `#FFFBEB` | `bg-warning-bg` | Warning alert badge background and warning toast background |
| `danger` | `#EF4444` | `text-danger`, `bg-danger`, `border-danger` | 100%+ over-budget bar/text/badge, critical alert badge/dot, Navbar unread count badge, error messages, spend increase KPI, danger button background, error toast |
| `danger-bg` | `#FEF2F2` | `bg-danger-bg` | Critical alert badge background, error banners, error toast background |

## Chart palette

Charts use these CSS custom properties in order (Recharts SVG fills/strokes and
tooltip styles all read the tokens, so no hex values live in JSX):

1. `var(--color-brand)` (`#10B981`)
2. `var(--color-accent)` (`#0EA5E9`)
3. `var(--color-navy)` (`#0F172A`)
4. `var(--color-chart-slate)` (`#94A3B8`)
5. `var(--color-warning)` (`#F59E0B`)
6. `var(--color-chart-indigo)` (`#6366F1`)

The monthly trend chart uses `accent` for the line plus a faint top-to-bottom
gradient area fill; the by-team bar chart uses `accent`; the by-service donut
cycles through the six chart colours.

## Typography, shape and focus

- **Font:** `font-sans` resolves to Inter with a system sans-serif fallback
  (`--font-sans` in `index.css`; Inter is loaded in `index.html`). Body text is
  `bg-page text-ink antialiased`.
- **Page headers:** `text-2xl font-semibold text-ink` with a `text-sm text-muted`
  one-line description.
- **Navbar:** full-width sticky `bg-navy` header at 64px (`h-16`), brand logo
  square, center/left links, bell with unread danger badge, user name/role and an
  outline Logout button; content sits in `max-w-7xl` with `p-6`.
- **Cards:** `bg-surface border border-border rounded-xl shadow-sm` — used by
  dashboard panels, KPI cards, budget cards, filter bars, tables, modals, auth
  cards and alert items.
- **Buttons:** Primary buttons use `bg-brand text-ink` with
  `hover:bg-brand-dark` so the label keeps sufficient contrast. Secondary is
  white with a border, danger is `bg-danger text-ink` (AA contrast), ghost is
  muted-on-light, and `outline` is used for Logout on the dark navbar. Emerald
  is never used as text on white directly — `brand-text` is used instead.
- **Tables:** `bg-surface` with `border-border`; header row `bg-subtle` with
  uppercase `text-muted` labels, rows hover to `bg-subtle`.
- **Focus ring:** Every link, button, input, select, textarea and tab gets a 2px
  `accent` (`#0EA5E9`) outline on `:focus-visible` via the base rule in
  `index.css`. Form controls also use
  `focus-visible:ring-2 focus-visible:ring-accent` so the ring stays visible
  when the browser outline is suppressed.
