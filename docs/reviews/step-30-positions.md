# Review: commit c67e863 "Hierarchy and positions" (scene plan step 5)

I reviewed the commit in an extracted tree, not the working copy. Tests (all pass), typecheck and build are clean. I ran edge cases against `src/scene` with a Node script and drove the built page with Playwright on an emulated iPhone 13 (WebGL2 via SwiftShader). Results:
- A moved circle draws in the right place.
- Rings spawn on the moved circle and follow it.
- A touch on the moved circle taps it, and a touch on the old centre does not.
- `replaceEntity` keeps the position.

## Findings (ranked)

1. **UX, medium. web/main.ts:418-425 (`origin`) with the new offset at main.ts:214-217 and 455-456.** When the sheet opens, the scene still recentres on the scene's origin, not on the selected entity. The comment's promise, "the circle is never hidden behind a panel", is no longer true once the circle can move.
   - Verified: with the circle at (-80, 150), opening Debug puts the circle's centre at screen y 303, but the sheet starts at y 306. The lower half of the circle is under the sheet (debug-open.png).
   - At (100, -120) with the Inspector open, the circle sits under the toolbar and is cut off at the top of the screen (moved-sheet.png). You can't see the result of the edit you just made, and touches on the circle land on the toolbar.
   - Fix: when a sheet is open, centre the camera on the selected entity's placed position, or clamp the camera so it stays inside the free area. Then fix the comment.

2. **UI, medium. web/ui/inspector.ts:55.** The position fields use `inputMode: "decimal"`. The iOS decimal keypad has digits and a decimal point but no minus key.
   - Left and up are negative, so on an iPhone you can't type half the possible positions. You can't move the circle up at all.
   - Unlike the property fields at line 96, a negative value here is routine.
   - Fix: use `inputMode: "text"` with `pattern="-?[0-9]*"`, or add a ± toggle. Dragging the circle (step 6 or later) is the real answer.

3. **UX, medium. web/ui/inspector.ts:50-68.** Positions have no bounds and nothing resets them.
   - x = 5000 moves the circle off screen. The plane is only ±4000 px, so the glow is also clipped there.
   - The only gesture target is then gone, and nothing shows where it went.
   - "Reset to the definition" doesn't reset position, because position is not in the definition.
   - Fix: clamp to the viewport, or to the plane less the radius, or add a "centre" button next to the fields. Also show the placed position in Debug.

4. **Coding practices, medium. src/scene/scene.ts:196-218 (`createScene`) and :245 (`moveEntity`).** Positions are never checked, unlike parents and routes.
   - Verified: an entity without `position` throws `Cannot read properties of undefined (reading 'x')` from `place`.
   - A template without `position` gets through `createScene`, because `place` skips instances that are not live. It throws the same TypeError at the first spawn, inside the frame loop, every frame.
   - `moveEntity(world, "c", {x: NaN, y: 0})` is accepted, and `placed.c` becomes NaN, which the shader draws as nothing.
   - Scenes are meant to be data loaded from JSON, so this should fail at load time with a named error.
   - Fix: add a `checkPositions` step to `createScene` (finite x and y on every entity and template), and the same guard in `moveEntity`.

5. **Coding practices, low. src/scene/scene.ts:301.** An instance spawned by another instance's event takes the spawner's *parent*. It is placed at `template.position` relative to that parent, not where the spawning instance is.
   - Example: a "sparkle" spawned on a ring's `ended` would appear at the circle's centre, not on the ring. This is documented ("makes it a sibling"), but it is surprising for effects that chain.
   - It is not tested. My check: ring→ring on `ended` gives parents `['c','c']`, and both are placed at the circle plus the offset.
   - Fix: either add the spawner's offset (`placed` of the instance) when the event comes from an instance, or keep the rule and add a test that pins it down.

6. **Coding practices, low. src/scene/scene.ts:134-143 (`checkTree`).** A cycle that does not contain the entity being checked is reported against the wrong entity.
   - Verified: a→b, b→c, c→b throws `"a" is its own ancestor`, but `a` is not in the cycle.
   - Fix: report the entity where the walk repeats, e.g. `"b" is its own ancestor (via a)`. Or walk from each entity and report only when `parent === name`, catching other repeats as "cycle among …".

7. **Performance, low. src/scene/scene.ts:146-163 (`place`), main.ts:214-217.** Every step rebuilds every position:
   - In `place`: a new `Record`, a closure, and a new object per entity and per live instance (plus a `forEach` closure), even when nothing moved. `moveEntity` runs it again on top.
   - In the frame: two `map` arrays for the ring uniforms.
   - Negligible at 1 entity and 4 rings, but it scales with the whole tree on every step.
   - The fragment shader now computes 5 `length()` calls per pixel instead of 1 shared one. That is acceptable, but worth knowing at 2x DPR.
   - Fix: only re-place when something moved or spawned (a dirty flag set by `moveEntity` and spawn routes), and fill the existing `placed` objects in place. Write the ring uniforms with a loop rather than `map`.

8. **Code quality, low. src/scene/scene.ts:85-96 (`LiveTemplate`).** Placement state is split, and partly stale:
   - Entity positions live in `scene.placed`, but instance positions live in `template.placed`.
   - For instances that are not live, `placed` and `parents` keep old values: their last position, or `template.position` relative to nothing.
   - The arrays are mutable and public, and the "readonly" on the property only guards the reference.
   - The renderer reads all four slots and depends on alpha 0 to hide the stale ones.
   - Fix: say in the doc comment that slots for instances that are not live are stale, or clear them when an instance ends. Consider one `placedInstance(scene, template, i)` reader.

9. **Code quality, low. src/scene/scene.ts:47-68.** `Template` no longer extends `Placement`, so it repeats `definition`, `behaviours` and `position` by hand. Fix: `interface Template extends Omit<Placement, "parent">`. This keeps the two in step when a field is added.

10. **Code quality, low. src/scene/scene.ts:257.** `stepScene`'s doc still says "Phases 2 to 4", but it now also runs phase 5 (place). Fix: change it to "Phases 2 to 5" and mention placement.

11. **Code quality, low. test/scene.test.ts:10-13.** The new `const O` was inserted between the JSDoc "Taps at the listed steps" and `tapsAt`, so that comment now documents `O`. Fix: move `O` and its comment above the `tapsAt` doc.

12. **Code quality, low. web/ui/inspector.ts:58-67.** `let position` is declared after the loop whose listeners close over it. This is safe only because the listeners run later (TDZ), and it reads like a bug. Fix: declare it before the loop.

13. **Tests, low. test/scene.test.ts:180-212.** These are not covered:
   - Parentage when an instance spawns an instance (finding 5).
   - `replaceEntity` and `assignBehaviours` keeping `position` and `parent`. I checked by hand that they do.
   - Moving a middle node of a nested tree. Only the root is moved.
   - A scene with `parent` surviving a JSON round trip.
   - Instances that are not live keeping stale `placed`.
   - The page's y flip and hit test.
   - Fix: add the first four as scene tests. Cover the hit test by pulling it into a pure function in web/ that takes origin, placed and radius.

## Done well

- `place` memoises each ancestor while it recurses, so a deep tree is placed in linear time. `checkTree` rejects both missing parents and cycles before anything is built.
- The engine stays pure. Positions are plain data in the scene, `parent` is added only when present (so it is JSON- and `exactOptionalPropertyTypes`-safe), and the y-down to y-up flip is kept in the renderer, where it belongs.
- Rings follow their spawner because each instance records which entity spawned it. This is decided in the route phase, so placement after routes sees the new instance on the same step. Verified in the page: rings stay centred on a moved circle.
- `replaceEntity` now spreads the old live entity into `live(...)`, so a rebuild keeps position and parent for free.
- The inspector's position fields follow the existing editing pattern: commit on change, `aria-invalid` for bad input, labelled fields. A move sets `needsDraw`, so a scene at rest redraws at once.

Artifacts (screenshots, scripts) are in /tmp/claude-0/s/353230526697/scratchpad/review5/: moved-sheet.png, rings2.png, debug-open.png, moved-closed.png, edge.test.ts, pw*.cjs.
