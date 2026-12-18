# Review: commit 6d1addf "The second circle" (scene plan step 7)

## What I checked

- I read the diff against e502c19 (web/entities/small.ts, web/scene.ts, web/main.ts, test/scene.test.ts, web/index.html, and the docs). I also read CLAUDE.md, docs/scene-plan.md, the step 32 entry and the three earlier reviews in docs/reviews/.
- I extracted the tree with `git archive` into a scratch directory and symlinked node_modules. `npm run typecheck` passes. `npm test` passes 151/151. `npm run build` passes, with the usual chunk-size warning.
- I drove the built page (`vite preview`, port 5233) with Playwright and Chromium (swiftshader, WebGL2 fallback) on an emulated iPhone 13 (390x664). Touches were real CDP `Input.dispatchTouchEvent` calls. I measured disc widths from screenshots. I also ran a 1000x800 desktop context to test the keys.
  - Both circles are drawn. The small one is centred at (305, 182) and is 82 px wide, including the anti-aliased edge and some glow.
  - A touch on empty space changes nothing. A touch on the small circle selects it, and a touch on the circle selects it back. There were no page errors.
  - With the metronome on (period 1 s), the circle becomes excited and the small one visibly pulses: its measured width went from about 76 px to 127 px. `excited` fires and the route delivers.
- Artifacts are in /tmp/claude-0/s/353230526697/scratchpad/review7/: initial.png, small-inspector.png, metronome.png, debug-circle.png, small-selected-metronome.png, debug-small.png, desktop-stuck-press.png, and scripts/pw1.cjs and scripts/pw2.cjs.

## Findings

### High

1. **UX: once the small circle is selected, opening any panel hides it completely behind the toolbar, and it cannot be touched again.**
   - Where: `web/main.ts:375-378` (`origin`), with the default placement in `web/scene.ts:16` (y -150).
   - Problem: with a sheet open on the iPhone 13, the sheet is 358 px tall. The origin moves to y 153, so the small circle's centre is at y 3. Its whole disc (bottom edge y 39) lies under the 46 px toolbar. `elementFromPoint` at its centre returns `#toolbar` (screenshot: small-inspector.png).
   - So the entity being inspected is invisible. It also cannot be re-selected or tapped while any sheet is open; only a 2 px strip under the toolbar is still inside its hit reach.
   - The step 30 review (finding 1) raised this for a user-moved circle. This commit makes it worse: the scene's own default layout now triggers it, and on the most common path (select the small one, open the inspector). The step 32 "Not yet" note mentions it, but it is now a blocker for using the editor on the second entity.
   - Fix: centre the camera on the selected entity's placed position, clamped so that its disc lies between the toolbar's bottom and the sheet's top. At the least, subtract the toolbar's height from the free area and offset by `world.placed[selected]`. The hit test already goes through `origin()`, so the two would stay in step.

2. **Correctness: a key held across a selection change gets stuck on the old entity.**
   - Where: `web/main.ts:441-449` with `select` at `web/main.ts:405-416`.
   - Problem: `keydown` holds `press` on `selected`, and `keyup` releases it on whatever `selected` is at that moment. Hold F, click the small circle, release F: the circle's `press` stays at 1 for as long as the window keeps focus.
   - Reproduced on desktop: 4 s and 7 s later the debug panel still shows `press 1.000 hand 1`, `pressGate 1`, and radius 43 (compressed and trembling). See desktop-stuck-press.png. J has the same bug with `tap`.
   - Fix: record the entity at keydown (`const heldKeys = new Map<string, string>()`, key to entity) and release on that entity at keyup. Alternatively, release the owner `key x` on every entity in `select`.

### Medium

3. **UX: the sources follow the selection, so inspecting the small circle stops what pulses it.**
   - Where: `web/main.ts:157-163`.
   - Problem: with the metronome exciting the circle, touching the small one moves the metronome onto it.
     - The circle stops getting beats and calms within 3 s. The debug log showed `circle calming` 3.7 s ago, and every later tap went to `small`.
     - The small circle now gets a metronome tap every beat instead of a pulse per `excited`.
   - So the one entity whose response to the route you would want to watch can't be watched while the route is working. The holder has the same problem: switching mid-hold silently releases one entity and starts a hold on the other.
   - The doc entry says "the sources drive the selected entity", but it does not record this effect.
   - Fix: give each source an explicit target. Either bind it at the moment it is switched on (`source.target = selected`), or put a target selector in the Sources sheet. Show the target in the sheet and in the debug SOURCES lines.

4. **UX: no on-canvas selection mark, and selecting always taps.**
   - Where: `web/main.ts:405-416`, `web/ui/gestures.ts:33-34`.
   - Problem: the only feedback is the 13 px, 0.75-opacity name in the toolbar. On a phone, after a touch the user can't tell whether they selected or just tapped. And a touch whose only purpose is to select also pulses the entity, and counts toward the circle's rhythm detector.
   - The doc lists the first part as "Not yet", but with two entities it is now the main editor affordance.
   - Fix: add a selection ring, a thin outline drawn by the renderer at the selected entity's placed position and radius. Optionally, while a sheet is open, let the first touch on an unselected entity only select it.

5. **UX / code quality: the hint reads "touch the small", and the entity has no display name.**
   - Where: `web/ui/inspector.ts:86` (pre-existing template), shown with the new key `small` (`web/scene.ts:16`). The toolbar and the debug header (`INSIDE SMALL`) show the same bare adjective.
   - Fix: rename the scene key (`moon` or `smallCircle`), or add an optional `label` to `Placement` (data) and use it in the toolbar, the inspector heading and the hint, for example "touch the small circle".

6. **Design / data: the "spread" definition inherits absolute pixel link scales.**
   - Where: `web/entities/small.ts:8-15`.
   - Problem: only `radius` is replaced. Every link still moves it by the circle's pixel amounts: pulse +28, burst +14 per flurry tap, loudness +40, and breathing 6.4 from the scene's behaviour settings.
     - On a 36 px disc, one route tap is a 78% swell, against 35% for the circle.
     - Under steady taps the small circle runs into its range max of 80 and stays there. With it selected and the metronome on, every `tap` event carried `from 80.00`, so the pulse is clipped flat.
   - The spread is still plain data (no functions, JSON-safe), so the "entities are plain data" rule holds. But "a definition built on another" here means "a copy that is not tuned for its size".
     - Its comment, "never grows past 115 px, so it never turns red", depends on the range max. Raising max in the inspector brings the red back.
     - It also carries the circle's whole `excitement` behaviour and `CircleBehaviour` events. These can be assigned from the Behaviours panel, but no route reads them.
   - Fix: override `links` too, scaling the radius links by about 36/80 (or express pulse depth relative to rest, if a `scaleBy: "rest"` link option is ever added). Raise `max` so that a single pulse plus breathing fits without clamping. Reword the red comment.

### Low

7. **Code quality: `select` duplicates `rebuild`'s refresh, and main.ts's per-selection state is spread across five `let`s.**
   - Where: `web/main.ts:45-47, 183-186, 193-202, 405-416`.
   - Problem: `entity`, `patch`, `state`, `program` and `shownNodes` are each reassigned in two places. `history` is cleared on select but not on rebuild. Forgetting one in a future edit desynchronises the debug panel.
   - Fix: one `let current = follow(world.entities[selected]!)` returning `{name, live, patch, program, shownNodes}`, used by both `select` and `rebuild`. This also chips at the step 28 review's finding 21 (main.ts mixes concerns, now 467 lines).

8. **Code quality: an unchecked cast for the inspector's reset target.**
   - Where: `web/main.ts:218`, `SCENE.entities[selected as keyof typeof SCENE.entities].definition`.
   - Problem: the cast hides that `selected` is any string. An entity added at run time, or any future selectable that is not in `SCENE.entities`, throws a TypeError when the inspector opens.
   - Fix: keep the original definitions in a map built once (`const originals = Object.fromEntries(Object.entries(SCENE.entities).map(([n, p]) => [n, p.definition]))`) and pass `originals[selected] ?? live.definition`. Or have the scene keep its `SceneDefinition`.

9. **Correctness: the hit test prefers the nearest centre, not the disc on top.**
   - Where: `web/main.ts:427-432`.
   - Problem: the small circle is drawn after the circle, so it is on top. If it is moved over the circle, a touch on the visible small disc's side nearer the circle's centre selects the circle.
   - Fix: test entities in reverse draw order and take the first whose disc (radius plus slack) contains the point. Fall back to nearest-centre only within the slack.
   - Also, this hit test is still untested page code. The step 30 review suggested pulling it into a pure function in `web/`; with N entities and an overlap rule, that is now more worth doing.

10. **Performance: per-frame allocations now grow with the entity count, including on idle frames.**
    - Where: `web/main.ts:125-137`.
    - Problem: before the idle check, every rAF callback allocates `Object.entries(inputs)` and one `Object.entries(given[name])` per entity, each with its pair arrays. It also builds two `hand.read` key strings per entity. Previously this was one entity's worth.
    - It is small, but it is continuous garbage at 60 Hz while the page claims to be resting.
    - Fix: build flat lists once, for example `const feeds = [{name, own, given: Object.entries(...)}]`, rebuilt only on `rebuild`, and loop with index-based `for` loops.
    - The hit test (one `exposedValues` per entity per pointerdown) is fine.

11. **Correctness (latent): `inputs` and `given` are keyed once, at start-up.**
    - Where: `web/main.ts:62-65, 100-103`.
    - Problem: both are built from each entity's exposed inputs when the page loads. A `rebuild` that changes an entity's exposed inputs (a future inspector edit) leaves them stale. The frame loop's `given[name]!` would also throw for any entity added after start-up.
    - Fix: rebuild the entity's entries in `rebuild`/`select`, or derive them lazily.

12. **UX: the debug panel shows nothing of the non-selected entity.**
    - Where: `web/main.ts:302-307`.
    - Problem: with the small one selected, INSIDE SMALL says "excitement not assigned: no mood", and the circle's mood, which drives the route, is not visible anywhere. It also does not say which entity the sources drive.
    - Fix: add a one-line SCENE summary per entity (name, radius, mood phase if any, which sources drive it). It is debug-only, so reading internals there is allowed.

13. **Tests: the new test covers the engine route; the page behaviour has no test.**
    - Where: `test/scene.test.ts:214-238`.
    - What is good: it checks the give lands on the step after `excited`, the pulse size, and a no-route control.
    - Gaps:
      - It does not check that the small circle pulses exactly once per excitement. Continued steady taps must not re-pulse it, since `excited` is a rising edge.
      - It does not check that the circle's later `excited` (after calming and re-exciting) pulses it again.
      - It does not check that `SMALL_CIRCLE` survives `JSON.parse(JSON.stringify(...))`, the "plain data" claim.
      - The page-level hit test, `select`, and source and key re-targeting (findings 2, 3, 9) are untested.
    - The test also relies on the untagged `"value" in r` discriminator from the step 29 review (finding 14).
    - Fix: add the three engine assertions. Extract the hit test and a `follow/select` helper into a testable module.

## Done well

- The route is the only thing the two circles share. `web/scene.ts` states this in data, and the test proves it with a no-route control. This is the plan's test of success, and in the page the pulse is clearly visible (76 px to 127 px wide).
- `small.ts` holds no functions. A spread of `CIRCLE` with one property replaced is a clean, JSON-safe way to show "a definition built on another".
- `stepScene` now gets every entity's inputs, so the hand and sliders work per entity. Each finger keeps the entity it landed on (`gestures.ts` stores `entity` per pointer), so a hold on one circle survives a touch that selects the other.
- `select` early-returns on the same entity, so re-touching the selected circle does not rebuild the open panel (this sidesteps the step 28 focus-loss finding for that path). History is cleared, so the graph does not splice two entities' traces.
- The docs are honest: the step 32 "Not yet" lists the missing selection mark, the source behaviour and the toolbar overlap.
