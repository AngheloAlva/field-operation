# field-operation — Interface Design System

## Direction

Control-room clarity on a light surface. Calm, structural, and quiet: gray builds
structure, color communicates. The interface should read like an operations tool,
not a brochure — nothing decorative, every color means a state.

## Depth strategy: borders-only

- Zero shadows on cards, panels, tables, and page surfaces.
- All top-level panels: `rounded-xl border bg-card`.
- Shadows are allowed ONLY on true overlays: dialogs, popovers, dropdowns,
  tooltips, command palette, chart tooltips, map controls.
- `Card` base (`src/components/ui/card.tsx`) already encodes this — use it,
  don't re-add `shadow-*` at call sites.

## Color

- Single accent: teal `--primary` (oklch 0.511 0.096 186). It means
  "active / current / identity" — sidebar active state, primary actions,
  in-progress status.
- Semantic tones, used only when the state is true:
  - emerald = completed / verified (`text-emerald-600 dark:text-emerald-400`)
  - red = overdue / suspicious, only when count > 0
  - amber = attention (integrity < 80, open findings > 0)
  - neutral (`bg-muted text-muted-foreground`) when a metric is at rest
- Tinted fills at 10% alpha: `bg-primary/10`, `bg-emerald-500/10`, etc.
- Never introduce a second brand hue. Never color for decoration.

## Sidebar

- Rest state: `text-sidebar-foreground/70`, icons at `/60`, `font-medium`.
- Active state: `bg-primary/10` + primary text + primary icon. Teal only ever
  means "you are here" — hover stays neutral gray.
- Logo mark: `size-8 rounded-lg bg-primary text-primary-foreground`.

## KPI pattern (tower/kpi-row.tsx)

- One card, divided cells (`divide-x/y`), not separate cards.
- Each KPI: icon in a `size-8 rounded-md` tinted chip + 11px uppercase
  tracked label (muted) + 2xl/semibold tabular-nums hero number.
- Labels must fit at 6 columns — shorten the label, never truncate.
- Icons from `@hugeicons/core-free-icons`, `strokeWidth={1.8}`.

## Maps

- `MapCanvas` (`src/components/ui/map.tsx`) defaults to `theme="light"`.
  The app has NO dark mode, so the basemap must never follow the OS
  preference — do not remove that default, do not pass `theme` per call site.
- Map containers: `rounded-xl border overflow-hidden`, same as cards.
- maplibre-gl stays pinned to ^5 — v6 renders a blank map.

## Radius & spacing

- Panel/card radius: `rounded-xl` everywhere at top level. Chips and inner
  controls: `rounded-md`/`rounded-lg`. No `rounded-2xl+` in app components.
- Cell padding rhythm: `px-4 py-3`–`py-3.5` for KPI/list cells.

## Typography tiers

- Label/meta: 11px, `font-medium`, `tracking-wide uppercase`, muted.
- Body: 14px (`text-sm`).
- Hero numbers: `text-2xl font-semibold tabular-nums` (+ muted `text-sm`
  suffix for units like `/100`).
- All dynamic numbers get `tabular-nums`.

## Motion

- Demo simulations (tower live feed, terrain sim, route replay) are
  deterministic and ephemeral: scripted from the seeded PRNG, never mutating
  seeded historical data, reset on unmount.
- Entrances: ~200-300ms, ease-out `cubic-bezier(0.23,1,0.32,1)`, fade +
  small slide; one event at a time — ambience, not fireworks.
- Always gate movement behind `motion-safe:` / respect
  `prefers-reduced-motion` (replay falls back to instantly-revealed final
  state).
- Map animation drives maplibre positions via requestAnimationFrame;
  DOM animates transform/opacity only.

## Language

- UI copy: Spanish (as shipped). Code identifiers and comments: English.
