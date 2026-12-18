# Review: step 36, the editor's shell (836d6ce)

A read-only review by a background agent after slice 1 of the editor plan. Its findings are collected in [../review-findings.md](../review-findings.md).

**Summary.** The shell does what slice 1 asks: the desktop docked layout, the phone drawers and Edit/Play work, with no console errors. Rebuilds are well guarded: the `laidOut` check prevents ResizeObserver loops, and the Graph is rebuilt only when what shows changes. Four real problems: landscape phones get the desktop layout; splits can push the scene to zero width; the scene keeps rendering while the Graph covers it; and the tabs are tabs in name only for keyboard and screen-reader users.

## High

**36.H1 Landscape phones get the desktop layout, with almost no scene.** `web/ui/shell.ts:38`, `web/index.html:48-50`. Phone or desktop is decided by width alone (`max-width: 799px`). An iPhone 13 held sideways is 844 × 390, so it gets the docked grid. Measured: the scene view is 304 × 74 px; Hierarchy 200 × 106, Inspector 340 × 346, dock 504 × 240. Turned sideways in Edit, the circle can no longer be seen or touched. Fix: the phone layout for `(max-width: 799px), (max-height: 499px)`, the same query in `PHONE` and both CSS blocks.

## Medium

**36.M1 Dragged splits can make the scene zero wide and push the Inspector off screen.** `web/ui/shell.ts:40-44,130-135`. Each split is clamped only against its own min and max; nothing checks the window or the other split, and nothing re-clamps when the window shrinks. Measured at 900 × 800 after dragging both: the centre is 0 px wide, the Inspector runs to x = 1060, and `resize()` returns early, so the scene is gone. Fix: clamp each against the window less the other split and a minimum centre (about 240 px); the same for the bottom split; re-clamp on resize.

**36.M2 The scene is rendered every frame while the Graph covers it.** `web/main.ts:195-196`. `renderer.render` runs on every active frame even when the scene is not showing, and breathing never settles. Fix: skip `drawing.sync` and `renderer.render` while the scene is hidden, but keep stepping.

**36.M3 Choosing an entity in the Hierarchy drops keyboard focus.** `web/ui/hierarchy.ts`, `web/main.ts`. `select` → `showPanels` → `renderHierarchy` replaces every row; after Enter on a row, `document.activeElement` is `BODY`. Finding 28.1 again, in new code. Fix: update `aria-current` in place and rebuild only when the set of entities changes; at least re-focus the row with the same name.

**36.M4 The tabs have tab roles but do not behave as tabs.** `web/index.html`, `web/ui/shell.ts:70-78`. No `aria-controls`, no `role="tabpanel"`, every tab in the tab order, no arrow keys. The phone tab bar's buttons are toggles that open a drawer and can all be off: a disclosure, not tabs. Fix: on the desktop, `aria-controls`, tabpanels with `aria-labelledby`, roving tabindex and Arrow/Home/End; on the phone, drop `role="tab"` for `aria-expanded` and `aria-controls`; move focus into a drawer when it opens and back to its tab when it closes (Escape inside a drawer leaves focus on a hidden element).

**36.M5 Switching the dock's tab rebuilds the Graph and loses the chosen box.** `web/main.ts:280-286`. The "what shows" key includes `console` and `inspector`, so switching the dock calls `showPatch()`. Fix: key the rebuild on `shell.showing("graph")` alone.

## Low

- **36.L1** Moving the selection does not keep it in view: `setPosition` does not call `resize()`, so x = 400 moves the small circle off a phone's screen.
- **36.L2** The split handles are `aria-hidden` divs: no keyboard use. Fix: `role="separator"`, `tabindex=0`, arrow keys.
- **36.L3** Split sizes are measured from the window, not the layout: the bottom split drags about 44 px off the pointer near its top limit. Fix: measure the panel's own rect.
- **36.L4** Play's faint Edit button has well under 3:1 contrast and a 53 × 30 px target. Fix: more contrast on hover and focus, a `:focus-visible` outline, a 44 px target.
- **36.L5** `#graph` is the Console's chart canvas while the Graph panel is `#patch`. Fix: rename `#graph` to `#consoleChart`.

## Against the plan's test of success

Met: the panels sit in their conventional places; the chips and the sheet are gone; Play shows the scene and a faint Edit only. Not met: "checked on a phone" holds only in portrait (36.H1).
