# Review of fd8e387, "The editor UI" (scene plan step 3)

How it was checked: the commit was extracted with `git archive` into a scratch tree, so the in-progress changes in the working copy did not affect it. In that tree, typecheck, 144/144 tests and the build all pass. The built page was then driven with Playwright and Chromium (swiftshader, WebGL2 fallback): iPhone 13 (390x664), 320x568, 844x390 landscape and a 1440x1100 desktop. Touches were sent as real CDP `Input.dispatchTouchEvent` events, and the debug panel's INPUTS lines were read back to see the result. Scripts and screenshots are in `/tmp/claude-0/s/353230526697/scratchpad/review3/`. Line numbers are for fd8e387.

## Findings, by severity

1. **UX / best practice, high: every edit rebuilds the panel and throws away focus.** `web/main.ts:254` (`rebuild` → `showPanel(toolbar.open)`), `web/ui/inspector.ts:227` and `web/ui/behaviours.ts:155` (`replaceChildren`).
   - Failure: type 100 in "radius rest", then tap "radius min". The blur fires `change`, the panel is rebuilt, and the field just tapped is destroyed, so focus ends on `<body>` (reproduced: `active after clicking min: BODY`). On a phone the keyboard closes and the person has to tap again. Tab between fields and Space on a behaviour switch also drop focus to body (reproduced).
   - Fix: update the panel in place after a rebuild (refresh values and the reset button, keep the elements). If it must re-render, restore focus to the field with the same `aria-label` or `data-key`.

2. **UI, high: the toolbar overflows narrow phones.** `web/index.html` `#toolbar` (flex, no wrap, no scroll; `body { overflow: hidden }`).
   - Failure: at 320 px wide the bar is 389 px (`scrollWidth 389 > 320`), so Debug is off-screen and cannot be reached (`phone-320.png`). At 390 px it fits with 0 px to spare, so any larger system text size overflows on an iPhone 13 too.
   - Fix: allow `flex-wrap`, or use icon+label buttons or a "more" overflow. Drop or shorten the "circle" label below a breakpoint.

3. **UX, medium: touching the circle does not commit a half-typed field.** `web/ui/gestures.ts:31` (`preventDefault` on pointerdown) with `web/ui/inspector.ts:264` (`change` only).
   - Failure: type 120 into "radius rest", then touch the circle to see it. The field keeps focus (reproduced: still focused, value 120, not applied), the phone keyboard stays up, and nothing changes until some later blur applies it by surprise.
   - Fix: in `attachGestures`, blur `document.activeElement` when it is a text or number field. Or apply on `input` with a short debounce and validation.

4. **UX / a11y, medium: an invalid edit is shown only by a red border.** `web/ui/inspector.ts:266`, CSS `.field[aria-invalid]`.
   - Failure: a minimum of 500 for radius sets `aria-invalid` but gives no message and no `aria-describedby` (verified null). A colour-blind or screen-reader user gets no reason, and the field keeps showing 500 though it is not applied. The next valid edit elsewhere re-renders the panel and silently reverts it.
   - Fix: add a short message element, such as "min must be below max (160)", linked by `aria-describedby` and announced politely. Then revert the field or keep it marked until it is fixed.

5. **UX, medium: a rest outside the range is accepted silently.** `web/ui/inspector.ts:300` (`edit` checks only `isFinite` for rest).
   - Failure: rest radius 500 is accepted (no `aria-invalid`). The circle clamps to 160 while the field says 500 (verified: now 160.0, field 500). The same happens with a min or max moved past the rest.
   - Fix: refuse a rest outside `[min, max]` the way a bad range is refused, or clamp the field to the range and say so.

6. **UI / a11y, medium: touch targets are below 44 px.** Measured on the phone:
   - toolbar buttons 30 px tall;
   - the close button 36x36;
   - number fields 27 px;
   - range thumbs 16 px tracks;
   - behaviour and source checkboxes 13 px, inside labels about 20 px tall.

   Failure: misses on the toolbar right next to the gesture surface, which matters most for an anxious or shaky user.

   Fix: give buttons and fields `min-height: 44px` (40 at least) on `(pointer: coarse)`, and pad `.check` labels to 44 px.

7. **UI, medium: iOS zooms the page when a number field gets focus.** `web/index.html` `.field { font: inherit }` gives 14 px.
   - Failure: iOS Safari zooms the viewport when an input under 16 px gets focus (known platform behaviour, not reproducible in Chromium). The full-screen canvas app is left zoomed and panned after editing.
   - Fix: `font-size: 16px` for `.field` on `(pointer: coarse)`. Do not disable zoom.

8. **A11y, medium: the canvas, the only gesture surface, cannot be reached by keyboard or screen reader, and the keys are hidden.** `web/index.html` `<canvas aria-label>` has no role and no tabindex. The F/J hint is only inside the Debug panel (`index.html` `.keys`), and is hidden on touch devices.
   - Failure: a VoiceOver or TalkBack user cannot tap or hold the circle at all. A desktop keyboard user has to open Debug to learn that F and J exist.
   - Fix: give the canvas (or an overlay over the circle) `role="button"`, `tabindex="0"` and an `aria-label`. Map Space/Enter to tap, and to hold while held. Put the key hint in the inspector's gesture hint.

9. **Code quality, medium: the inspector and the hit test read the entity's internals, not its surface.** `web/ui/inspector.ts:290` reads `current.state.values[property]` for every defined property, and `web/main.ts:449` reads `state.values.radius`.
   - Failure: CLAUDE.md says code outside an entity reads only its surface, with the debug panel as the one exception. A property that is defined but not exposed would show in the inspector, and the rule is quietly widened to two more readers.
   - Fix: read `exposedValues(live.entity, live.state)` in both places, or name the inspector as an exception in CLAUDE.md and in the file header.

10. **Performance, medium: DOM is written every active frame, even when nothing is shown.** `web/main.ts:333-336` writes the three source `<output>`s and `web/ui/inspector.ts:289-292` writes five table cells, unconditionally.
    - Failure: breathing never rests, so the loop never idles. With the sheet closed that is about 60 mutations a second (measured 63/s), and 184/s with the inspector open. The table cells re-layout every frame on a phone, for values that often have not changed.
    - Fix: update the source outputs on their `input` events, and only while the sources panel is open. In `inspector.update`, write a cell only when its formatted text changes.

11. **UX, medium: the circle jumps when the sheet changes height.** `web/main.ts:424-442,475` (ResizeObserver → `resize` moves the origin at once).
    - Failure: the circle snaps when the sheet opens or closes. On desktop it also snaps 21 px when "Reset to the definition" appears after the first edit (sheet 408 → 451 px, measured). This is abrupt for a calming app.
    - Fix: ease the camera's origin toward its target over about 200 ms in the frame loop. Hit-test against the eased origin. Reserve the reset button's space.

12. **UI, medium: in landscape, or with a large radius, the circle sits under the toolbar.** `web/main.ts:424-427` centres in `innerHeight - sheet`, ignoring the toolbar. `#sheet { max-height: 50vh }`.
    - Failure: at 844x390 with the inspector open, the free height is 195 px with the centre at 97, so an 80 px circle reaches y 17 under the 46 px toolbar (`phone-landscape-inspector.png`). Touches there land on the `<nav>`, not the circle.
    - Fix: centre in the space between the toolbar's bottom and the sheet's top. Cap the sheet lower in landscape, for example `min(50dvh, 100dvh - toolbar - 2*radius)`, and use `dvh` rather than `vh` for iOS.

13. **UX, low: the toolbar's transparent strip blocks touches on the canvas.** `#toolbar` is full-width and `position: fixed`.
    - Failure: the empty area between "circle" and the buttons swallows touches on the scene beneath it, which matters for #12.
    - Fix: `#toolbar { pointer-events: none }` and `#toolbar button { pointer-events: auto }`.

14. **Best practice, low: the right and middle mouse buttons tap the circle.** `web/ui/gestures.ts:28` has no `event.button` check.
    - Failure: on desktop a right-click taps (reproduced: tap 1.000, hand 1), and the context menu is suppressed with it.
    - Fix: `if (event.pointerType === "mouse" && event.button !== 0) return;`.

15. **Best practice, low: `releaseAll` on blur does not know about the gesture timers.** `web/main.ts:468`, `web/ui/hand.ts:44`, `web/ui/gestures.ts:36-40`.
    - Failure: the window blurs within 0.25 s of a press. The hand is cleared, then the pending timer re-adds `press` for "pointer N". The `fingers` map still lists the finger, so the state is inconsistent until a later pointerup. With pointerId 1 reused by the mouse, a lost pointerup can leave an old timer firing after a new lift.
    - Fix: have `attachGestures` return a `release()` that clears its timers and fingers, call it with `releaseAll`, and clear any existing timer when a pointerId is reused in pointerdown.

16. **UX, low: Escape applies a pending edit instead of cancelling it.** `web/ui/toolbar.ts:34-36`.
    - Failure: the person types into a field, then presses Escape to back out. The sheet hides, the field blurs, `change` fires, and the edit is applied.
    - Fix: on Escape while a `.field` has focus, restore its value and blur it first. Close the sheet only on a second Escape, or when no field has focus.

17. **A11y, low: the toolbar's toggle semantics and focus.** `web/ui/toolbar.ts:23`.
    - Failure: the buttons use `aria-pressed`, but they open a region, so they should be `aria-expanded` with `aria-controls="sheet"`. Opening a panel does not move focus into it (Tab goes to the next toolbar button, verified), and closing with Escape or × drops focus to body instead of returning it to the button.
    - Fix: use `aria-expanded` and `aria-controls`, focus the sheet heading on open, and return focus to the opening button on close.

18. **UX, low: the inspector can leave the circle permanently in its "alarm" red.** `web/entities/circle.ts` (`big` above 115 px drives `redness`) with the inspector's rest field.
    - Failure: rest radius 120 turns the circle pure red indefinitely (seen while testing). For an anxious user it reads as an error state.
    - Fix: no change to the engine. Note the 115 threshold next to the radius row, or have the inspector warn when rest is beyond a threshold the entity's nodes compare against.

19. **UI, low: the properties table is too wide for small phones.** `table.properties` holds three 5em (80 px) fields, a label and a "now" column.
    - Failure: at 390 px it just fits; at 320 px the max column is cut off and the sheet scrolls sideways (`phone-320.png`).
    - Fix: `width: 100%` on fields inside `td` with `table-layout: fixed`. Or stack rest over min–max on narrow screens.

20. **Code quality, low: "circle" is hard-coded next to a `selected` variable.** `web/main.ts:174,179,211,247,272`.
    - Failure: `given.circle`, `hand.read("circle")`, `stepScene({circle: inputs})`, `replaceEntity(world, "circle")` and `SCENE.entities.circle.definition` ignore `selected`. Selection is half-generalised, and a second entity would get the inspector but not the rebuild or the gestures.
    - Fix: use `selected` (and `SCENE.entities[selected]`) throughout. Better, loop over `world.entities` for inputs.

21. **Code quality, low: main.ts is 484 lines and mixes six concerns.** These are the shader, sources, the frame loop, rebuild, the debug panel (~140 lines, 283–417) and the keyboard.
    - Failure: every later step will add to it. The debug panel is also the one sanctioned reader of internals, which is easier to keep fenced in its own file.
    - Fix: move `showData`, the `describe*` functions and the graph to `web/ui/debug.ts`, and the F/J keys to `web/ui/keys.ts` next to the gestures.

22. **Code quality / docs, low: the docs and the code disagree, and `onTouch` is dead.** `docs/scene-plan.md:26` (decision 14: "a hold begins *as well*"), but `gestures.ts:36-37` ends the tap when the hold starts. `scene-plan.md:44` (step 3 "Done": "Tapping the circle selects it and opens its inspector"), which is not what was built.
    - Failure: `GestureOptions.onTouch` (`gestures.ts:19,33`) is never passed by main.ts.
    - Fix: correct the two plan lines to match the as-built (step 28 already records the choice). Wire `onTouch` to selection or remove it.

23. **Performance, low: there are small allocations in every active frame.** For example:
    - `Object.entries(given.circle)` (`main.ts:174`);
    - the template-string keys in `hand.read` (`hand.ts:22`);
    - `sources.flatMap(...Object.values)` (`main.ts:333`);
    - two `rings.instances.map` with spreads (`main.ts:225-227`);
    - the `oklchToLinear` tuple spread.

    Failure: about 15–20 short-lived objects a frame, forever while breathing is on. That is GC churn on low-end phones.

    Fix: cache the slider list and source-output pairs once, write ring uniforms with an indexed loop, and key the hand with a nested Map (entity → input) to avoid string building.

24. **Best practice, low: `replaceEntity` builds and throws away a full fresh `State`.** `src/scene/scene.ts:88` (`live()` calls `createState`, which `carryState` then replaces).
    - Failure: a wasted allocation of every node's state on each edit. It is harmless now, but it grows with entity size and editing frequency (slider-like editing later).
    - Fix: give `live` an optional state, or skip `createState` when called from `replaceEntity`.

## Done well

- `createHand` separates the owners (each finger and key) and adds a one-frame latch, so a tap shorter than a frame is never lost and a key release cannot cancel a finger. Both are covered by focused tests.
- The gestures are per pointer with pointer capture. Real touch tests confirm that a touch taps at once, becomes a hold after 0.25 s (press 1, tap 0), keeps holding when the finger drifts off the circle, and lets a second finger tap while the first holds. The hit target never shrinks below a 44 px radius.
- `replaceEntity` generalises `assignBehaviours` cleanly over `carryState`, and is tested to keep the mood across a definition edit and rest at the new value.
- The engine additions stay plain data and pure: surface `inputs` with ranges, checked against node names, and `about` excluded from the settings. The inspector is built from the surface rather than a hard-coded list of sliders.
- The idle path is preserved. The heavy debug text is computed only while its panel is open. The sheet sits inside the safe areas and the scene re-centres above it, so nothing covers the circle at rest.
