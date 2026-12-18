# Review: step 37, the Hierarchy (d3b235d)

A read-only review by a background agent after slice 2 of the editor plan. Its findings are collected in [../review-findings.md](../review-findings.md).

**Summary.** The slice works and is clean. Checked and correct: the label survives `replaceEntity` and `moveEntity`; hit testing skips hidden entities and everything under them; Play shows every entity; hiding redraws even when the scene has settled; instances are hidden with their spawner; the core stays pure (`src/` gained only the data fields `label` and `size`). No high-severity issues, on a 1280 × 800 desktop and an emulated iPhone 13.

## Medium

**37.M1 A child hidden through its parent still looks shown in the tree.** `web/ui/hierarchy.ts:96-103`. `shownInScene` hides everything under a hidden entity, but only the row whose eye was pressed is dimmed. Hide the circle: the small circle leaves the scene view, but its row stays at full opacity with ◉ and "Shown". Fix: pass an "under a hidden entity" flag down `entityRow`; dim those rows and say "Hidden with circle"; the same for template rows.

**37.M2 A template spawned by another template's route is missing from the tree.** `web/ui/hierarchy.ts:74`. `checkRoutes` allows `route.from` to be a template (`{from: "ring", on: "ended", spawn: "spark"}`), and the new instance takes its spawner's parent; `spawns(name)` only matches routes from the entity itself. Fix: collect spawned templates transitively, or list a template under every entity in its pool's `parents`.

## Low

- **37.L1** Per-frame allocations while the Hierarchy shows: `exposedValues` twice per row (`activity` and `fill`), each a fresh object; `pool.instances.filter` per template row. Fix: one `exposedValues` per row, read `state.values` directly, count with a loop.
- **37.L2** Touch targets under 44 px on a phone: eyes 32 × 32, rows 36 px, edge to edge. Fix: 44 px under `(pointer: coarse)`.
- **37.L3** The pressed (hidden) eye is a thin ◌ at 35% opacity: nearly invisible, and it is the control that undoes the hide. Fix: full opacity, a distinct glyph; let the dimmed label say "hidden".
- **37.L4** The label shows only in the top bar; the Inspector heading, "Racks: small" and the hint use the scene name. (Settled by step 38.)
- **37.L5** The template row's explanation is a `title` on a non-focusable `div`: unreachable by touch or screen reader, so "0 of 4" has no context. Fix: visually hidden text, or an `aria-label` such as "0 of 4 rings live".
