# Review: step 41, the bottom dock (dc03086)

A read-only review by a background agent after slice 6 of the editor plan. Its findings are collected in [../review-findings.md](../review-findings.md).

**Summary.** The slice works. In Chromium at 1280 × 800 and an emulated iPhone 13, the Timeline draws property, event and phase lanes, follows a devicePixelRatio change (900 × 180 → 1800 × 360) and a resize while hidden. The Console's filter and Clear work, and after 200 events while hidden it comes back newest first with no duplicates. Hidden, the Timeline makes no canvas calls and the Console no DOM writes; shown, the Timeline costs about 0.5 ms a frame. The Console's filter cannot go stale today, since template instances are filtered by template and the scene cannot add or rename entities. No High findings.

## Medium

**41.M1 The Project panel is rendered once from `SCENE` and goes stale.** `web/main.ts:632`, `web/ui/project.ts`. Assigned racks come from the scene's placements, never from `world`: after assigning `excitement` on the small circle it still reads "racks: breathing, (excitement)". It never shows which entity is selected. Fix: build it from `world`, re-render it when shown and changed, mark the selected entity with `aria-current`, and say what the brackets mean.

**41.M2 The Timeline canvas is invisible to assistive technology.** `web/index.html:281`. An `aria-label` on a bare `<canvas>` is dropped. Fix: `role="img"`, and a text summary (each lane's value, the phase, the last event) updated about once a second.

**41.M3 A phase's colour depends on its order in the window.** `web/ui/timeline.ts:179-185`. `excited` is green while `calm` is in the window, purple once it scrolls out. Fix: keep each machine's phase colours from first sight, cleared on `reset`; also run each span to the next sample, closing a one-frame gap.

**41.M4 The phone drawer stacks a 220 px Timeline over the Console in one scroller.** `web/index.html:200`, `web/ui/shell.ts:64-67`. About 1½ Console rows show, scrolling them scrolls the Timeline away, rows peek above the sticky bar, and the drawer is labelled only "Timeline". Fix: a flex column with the Console as its own scroller, or a Timeline | Console switch inside the drawer.

**41.M5 The Timeline is clipped when the dock is small.** `web/index.html:198-199`: `min-height: 180px` against a dock that can be 87 px high, so the events and mood lanes fall below the fold. Fix: let lanes shrink, and past about 14 px drop property lanes before the events and state lanes.

## Low

- **41.L1** `draw()` reads the canvas size after other panels wrote to the DOM (a forced layout), and `record()` splices and allocates every active frame, Play mode included. Fix: size from a `ResizeObserver`, a ring buffer, prune marks only when needed, skip in Play.
- **41.L2** Ticks are drawn over earlier labels, and `fillText`'s `maxWidth` squashes long lane names. Fix: ticks first, then labels on a small background; ellipsis truncation. An inner `width` shadows the outer one.
- **41.L3** The time axis has no labels or "now" edge, and runs on scene time: a settled scene skips `record`, so idle stretches vanish. Unranged lanes (`fill.h`) show no scale. Fix: label −8 s … 0, say "scene time", show each lane's bounds or value.
- **41.L4** Assigning a rack wipes all history, though the property lanes are unchanged. Fix: keep lanes whose names survive; start fresh only on a new selection.
- **41.L5** Under a filter the Console's DOM can hold rows already evicted from its 200, and truncated cells have no `title`. Fix: trim evicted rows; titles; a unit test of the bookkeeping.
- **41.L6** The dock tabs have tab roles without `aria-controls`, tab panels or arrow keys (as 36.M4, now over four tabs).
- **41.L7** The J and F key hint moved inside the closed Debug fold. Fix: put it under the pads.
- **41.L8** `web/main.ts:409` rebuilds the Graph on Console and Inspector changes it does not depend on; the `el()` helper is copied in five files. Fix: `["graph"]` only; one `web/ui/dom.ts`.
