# Step 50 review: automation

**Summary.** The pure functions are small and mostly right, typecheck passes, and all 194 tests pass. I found no High. The most serious problems:
- The loudness follower ends one hop past the end of any sound whose length is not a round number.
- The follower crashes on long sounds.
- A chosen point goes stale after a stroke in the same lane, so Delete removes the wrong point.
- Changes to levels don't tell the device chain.
- Points crowd the lane so much that a stroke can't be drawn over an existing line on a phone.

How I checked: by reading the code, with a Node script for the pure functions, and with Playwright on the served build, emulating an iPhone 13. Scripts are in /tmp/claude-0/s/353230526697/scratchpad/review50/.

## High
None.

## Medium

**50.M1 — The follower's last point lands past the sound's end** (web/sources/levels.ts:155). *Run.*
- **What's wrong:** `round(curve.length * HOP)` rounds up to the next hop. For a 2.345 s sound the last point is at 2.35 s, for 1.003 s it is 1.01 s, and for 3.3333 s it is 3.34 s. `checkLevels` reports "expression at 2.35 s is outside the clip" for all three. Nothing in the page calls `checkLevels` yet, so nothing breaks today, but the saved lanes break the module's own rule (the same kind of bug as the step 48 High about recorded marks past the end).
- **Fix:** pass `length` into `followLoudness` and clamp the last point to it. Add a test with a length that is not a round number.

**50.M2 — The follower crashes on long sounds** (levels.ts:144). *Run.*
- **What's wrong:** `Math.max(0, ...curve)` spreads the whole curve as arguments. A 200,000-hop curve (about 33 minutes of sound) throws `RangeError: Maximum call stack size exceeded`. The click handler doesn't catch it, so the button silently does nothing.
- **Fix:** find the peak with a loop or `reduce`.

**50.M3 — A chosen point goes stale after a stroke in its lane** (web/ui/clip-editor.ts:432–440 and 456–471). *Run.*
- **What's wrong:** a stroke (pointerdown with no point found) never clears `chosenPoint`, but `drawStroke` renumbers the points.
- **Scenario:** tap to add build-up 0.50 at 0.60 s (it becomes chosen), then draw a stroke across the lane. The detail now shows a different point, "at 0.20, value 0.98", and Delete or the detail fields would act on it.
- **Fix:** clear `chosenPoint` when a stroke starts, or after the stroke re-find the chosen point by its time.

**50.M4 — Changing levels doesn't refresh the device chain or the Inspector** (web/ui/sounds.ts:246). *Read.*
- **What's wrong:** `save` calls `hooks.changed()` only when `target` or `marks` change. `wordsOf` now includes level words, but adding the first lane, or emptying one, leaves the sound's generator words stale until some other change. Step 50's note says "a sound's level words make it a generator", and that doesn't show until then.
- **Fix:** also call `hooks.changed()` when `record.levels !== previous.levels`.

**50.M5 — On a phone, a stroke can't be drawn over an existing line** (clip-editor.ts:422–427). *Read; geometry measured in the browser.*
- **What's wrong:** a touch within 14 px across and 21 px up or down of any point grabs that point. A drawn stroke has a point every 0.04 s, which is about 6 px apart at zoom 1 on the phone (a 299 px lane for 2 s), and the follower's points are a few px apart too.
- **Scenario:** a finger that starts on or near the line always picks up one point, which can then move only between its neighbours, about ±6 px. In a 56 px lane, a redraw has to start more than 21 px off the line, which is often impossible for a mid value.
- **Fix:** grab a point only when the touch is within a few px of its dot and the dot is far from its neighbours. Or let a drag that starts on a point but goes mostly sideways become a stroke. Or use a long press to grab a point.

**50.M6 — The drawer can't be scrolled from the level lanes** (web/index.html:284). *Read; the drawer measured in the browser.*
- **What's wrong:** `.clip-grid .lane { touch-action: none }` now covers 168 more px. With levels shown, the drawer body scrolls (scrollHeight 704 vs clientHeight 332 on the iPhone 13), but most of its height is lanes that swallow vertical swipes, and on them a vertical swipe draws.
- **Fix:** leave a scroll gutter (for example, the lane-name column with `touch-action: pan-y`), or start drawing only after the drag's direction shows it is mostly sideways.

## Low

**50.L1 — A one-hop curve gives one point that isn't at 0** (levels.ts:154–155). *Run.* For a one-hop curve, `raw[0]` is first set to `at: 0` and then overwritten as the last point, at 0.01 s. Harmless, but it contradicts the comment "Start and end on the sound's own ends".

**50.L2 — Follow loudness on a silent sound deletes the amount lane** (clip-editor.ts:400–406). *Read.* `followLoudness` returns `[]`, and `withLane` then drops the lane, including anything drawn by hand, with the message "… 0 points". Undo brings it back. Fix: say "too quiet to follow" and leave the lane as it is.

**50.L3 — Six full canvases are redrawn every playing frame** (sounds.ts:431–441, clip-editor.ts:762–805). *Read.*
- Each canvas is the track width × zoom (up to 8×) × the device pixel ratio (up to 2), so at zoom 8 on a phone each is about 4,800 px wide, and the waveform and lanes are repainted even though only the playhead moves.
- Each pointermove of a stroke also rebuilds the whole sounds list through `show()`. That cost was small in headless Chromium: about 3 ms of script per move, the same as the baseline. The store write is already held back to once every 0.3 s.
- Fix: draw the playhead on one overlay canvas.

**50.L4 — Accessibility of points.**
- Points can't be reached from the keyboard, as the step notes say.
- The hidden list gives each lane's point count and range, not its points, although the step notes say "each lane's points and range".
- The detail's fields are labelled just "at" and "value", with no units or range.
- Fix: let Tab cycle through points once the marks are done, or correct the notes.

**50.L5 — A level snaps to the entity's own value when the sound stops** (sounds.ts:383–386). *Read.* When the sound ends or stops, its values are dropped, so amount can fall from 0.89 to 0 in one frame. Not obviously wrong, but jarring for a calming app. Consider easing back to rest, or say in the plan that the snap is intended.

**What checked out:**
- Interpolation, including before the first point and after the last.
- `movePoint` and `addPoint` at the end of a sound whose length is not a round number.
- A stroke drawn backwards.
- Undo: a stroke and a point drag are each one step, and Undo restores marks and levels together.
- The merge of `bend` by the larger lean.
- No page errors on the phone.
