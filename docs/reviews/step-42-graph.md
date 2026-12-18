# Review: step 42, the Graph in its tab (25ad4a0)

A read-only review by a background agent after slice 7 of the editor plan. Its findings are collected in [../review-findings.md](../review-findings.md).

**Summary.** Most of the slice works. On a 1280 × 800 desktop and an emulated iPhone 13, with no console errors:
- The Graph runs top to bottom on a phone and redraws when it turns, with kind colours matching the chain.
- Choosing pulse lights its 4 wires.
- "Open its device" focuses the right card (pulse, mood.rhythm, breath, redness, excitedTap).
- The chosen box survives a rebuild and a trip to Devices.
- The close button returns focus. Fit stops at 0.6.
- Graph pads are released across rebuilds.
- Late placement settles correctly in about 0.4 ms; a source switch that rebuilds every panel takes 9.6 ms, and frames stay at 16.7 ms.

The claimed fixes:
- **34.H3:** fixed on a desktop; on a phone it fails (42.H1).
- **34.M3:** fixed for wires; the end boxes are not lit.
- **34.M4:** fixed.
- **34.M2:** partly, as claimed.

## High

**42.H1 A Graph pad lets go as soon as the finger drifts on a phone.** `web/index.html:108,119`, `web/ui/patch-view.ts:233-237`. The pads sit in a panning container (`touch-action: pan-x pan-y`), so a touch that moves past the slop becomes a scroll and sends `pointercancel`: tap reads 0 with the finger still down. A still hold stays held. The pads also lack the Inspector pad's `touch-action: none; user-select: none`, so iOS can select text on a long press. Fix: give pad boxes the `.pad` rules.

## Medium

**42.M1 A source box shows, and lights, a source driving another entity.** `web/main.ts:376,388`. With the metronome on the small circle, the circle's Graph shows it beating and lights its wire, while the circle's tap stays 0; tapping it silently takes it. Fix: its value only when it drives this entity; show "→ small circle"; say that tapping moves it here.

**42.M2 Every rebuild scrolls the device chain to the Graph's chosen card.** `web/ui/patch-view.ts:297,362`, `web/main.ts:406`. `chose` runs on every render, so editing redness's field with pulse chosen jumps the chain to pulse while focus stays on the now off-screen field. Fix: call it only from the click. (The chain also loses its scroll on a rebuild without the Graph; a separate, older fault.)

**42.M3 Switching a source from the keyboard loses focus.** `web/ui/patch-view.ts:249`, `web/main.ts:101-108`. `switchSource` rebuilds every panel and the Graph, and releases every pad, to change one `aria-pressed`; focus falls to `<body>`. Fix: update in place, or refocus the box with the same key.

**42.M4 On a phone the drivable boxes start off screen, and Fit does not fit.** `web/ui/patch-view.ts:86-131`, `web/index.html:261`. The picture is 1202 × 1014 px against a 390 × 423 px body: tap is cut off and press is off screen; Fit gives 721 px. The hint and header take about 200 px. Fix: Fit on at first, scroll to the inputs, pads first, a one-line hint; later fold chains (34.M2b).

## Low

- **42.L1** Late placement lengthens wires from inputs: pressGate sits 7 columns after `press`. Fix: keep nodes that read only inputs early, or place by the median of earliest and latest. Also: build a readers list once, and test a case where evaluation order differs from wire order.
- **42.L2** Fit recomputes only on a window resize, not when the parts drawer opens or a split is dragged. Fix: observe `.patch-body`.
- **42.L3** Escape closes the whole Graph while the parts drawer is open. Fix: close the parts first.
- **42.L4** The chosen state is not exposed (`aria-expanded`, `aria-controls`); a box's name includes a value that changes every frame; tab order is not column order.
- **42.L5** A pad does not track more than one pointer, and a window blur leaves it showing pressed.
- **42.L6** `program_` is a poor name. `showPatch` compiles again and builds the chain a second time. "× 40.0" keeps a trailing zero. The hint says "Touch" on a desktop. The boxes at the ends of a chosen box's wires are not lit.
