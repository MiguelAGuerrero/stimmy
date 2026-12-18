# Review of step 29, "Routes" (commit 5e7d935)

Method: I reviewed a clean export of 5e7d935 (git archive into the scratchpad, because the working tree has someone else's uncommitted edits). There, `npm test` passes 147/147, the typecheck is clean and the build succeeds. I ran each suspected issue as a throwaway probe test against the export. On an iPhone 13 emulation, with the metronome on, the circle gets excited, rings spawn and grow, and `ring N ended` shows in the debug log. The page logged no errors. Screenshots: /tmp/claude-0/s/353230526697/scratchpad/review4/rings.png and /tmp/claude-0/s/353230526697/scratchpad/review4/debug.png.

Process note: while I was reviewing, I briefly detached HEAD with `git checkout 5e7d935`. I restored `claude/friendly-heisenberg-c6wyxp` straight away. It was the same commit, and the uncommitted edits in the working tree were not touched.

## Findings (ranked)

1. **Coding / medium. src/scene/scene.ts:196-200. A template instance's events on its last step are dropped.** The phase that collects events skips any instance that is `!isLive` *after* `stepPool`. On its final step the instance was stepped, but its age has just reached its life, so the events its rules raise on that step are never collected.
   *Scenario (verified):* I gave a ring a rule that fires on every step it is live (`when: "life"`). It was stepped 100 times and only 99 events came out. A rule such as "faded out" or "burst", which fires on the last step, would never be heard.
   *Fix:* Collect events for the instances that were live before the step (the `wasLive[i]` already computed at line 185), not the ones live after it.

2. **Coding / medium. src/scene/scene.ts:185-189 with pool.ts:61-75. A recycled instance never announces `ended`.** A full pool's oldest instance is cut short by `wake`, which resets its age to 0 during the routing phase, so `wasLive && !isLive` is never true for that life. The docs say "every live instance announces ended" (routes.ts:22, implementation-steps step 29).
   *Scenario (verified):* With a pool of 1 and taps every 0.3 s, there were 10 spawns and 0 `ended` events. A route that counts live rings, or one that triggers on `ended` (the plan's own example of chaining), misses every recycled life. That is the normal case on the page whenever 4 rings are live and the circle keeps tapping.
   *Fix:* When `wake` recycles a live instance, push an `ended` for it (for example, `wake` reports whether it cut one short), or document that a cut-short life does not end.

3. **Coding / medium. src/scene/scene.ts:180 and :214. Negative given values are floored at 0.** Both merges use `Math.max(x ?? 0, value)`. A route that gives -0.5 delivers 0, but `routed` still reports -0.5.
   *Scenario (verified):* `give: { to: "other", input: "loudness", value: -1 }` leaves `pending = {other: {loudness: 0}}`. The debug log says `other loudness -1`. Any bipolar input, such as a future pan or offset, would be silently clipped.
   *Fix:* Merge with `own[input] === undefined ? value : Math.max(own[input], value)`, and use the same rule in the pending merge.

4. **Coding / medium. src/scene/scene.ts:97-121. Route checking has holes that its own comment says are covered.** The doc comment says a route's "carried value" is checked, but nothing checks it.
   *Scenarios (verified):*
   - `value: "frm"` (a typo for `from`) is accepted, then silently skipped on every event by `givenValue`'s `undefined` at line 212.
   - A spawn on `beat`, which carries no `from`, is accepted, so every ring would start at radius 0.

   *Fix:* Have `possibleEvents` return each event's `carry` keys as well as its name. Then check a string `value` against them, and check the template's declared inputs (minus `wake`) against what the event carries.

5. **Coding / medium. src/scene/scene.ts:112-119. A route that is neither spawn nor give crashes with a TypeError.** `"spawn" in route` is the only discriminator, so a route loaded from JSON with no action, or a misspelled `spawns`, falls into the give branch.
   *Scenario (verified):* `{from:"circle", on:"tap"}` throws "Cannot read properties of undefined (reading 'to')". The scene is meant to load from JSON, so this will happen.
   *Fix:* In `checkRoutes`, throw a named error unless exactly one of `spawn` and `give` is present.

6. **Coding / medium. src/scene/scene.ts:151-160. `replaceEntity` does not re-check routes.** Routes are checked once, in `createScene`. Replacing a definition (the inspector does this) can remove an event, or an input that a route needs.
   *Scenario (verified):* I replaced the circle with a definition that has no events and no `loudness` input. It was accepted, and the route on `tap` then went silently dead. Today the inspector edits only properties, but step 7 and routes edited from the editor will hit this.
   *Fix:* Factor out the check for one route, and run it in `replaceEntity` against the routes that name `name`.

7. **Coding / medium. src/scene/scene.ts:180, 214; test/scene.test.ts (the give-route test). Given values ignore the target input's declared range.** The test itself gives the circle's radius (~90) to `loudness`, which is declared `{min:0, max:1}`. Nothing clamps or checks it.
   *Scenario:* A route carrying `from` into a 0..1 input drives the entity 90 times past its range. The inspector's slider range is then a lie.
   *Fix:* Clamp to the declared range when the value is merged, or reject a numeric `value` outside the range in `checkRoutes`. Use an in-range value in the test.

8. **Code quality / medium. web/entities/ring.ts:27, 29, 42 and web/scene.ts:15. The ring's life is written in three places, and the template's life in a fourth, with nothing tying them together.** The old `RING_LIFE` constant linked the pool lifetime to the animation. Now `duration: 1`, `b: 1`, the comment, and `life: 1` in scene.ts are independent. test/pool.test.ts:8 adds a fifth copy.
   *Scenario (verified):* Setting the template's `life: 0.5` freezes a ring at alpha 0.11, visible until it is recycled. Setting it to 2 keeps the scene from resting for an extra invisible second.
   *Fix:* Drive the ring from a `life` input the pool provides (the pool knows its lifetime). Otherwise, check in `createScene` that a template's life is not shorter than its entity's play phase, and document the coupling.

9. **UI / low. web/main.ts:209-210. The shader's four ring slots are assumed silently.** `ringRadius.value.set(...(... as [number,number,number,number]))` casts away the template's size. With `size: 3`, w is `undefined`, which puts NaN in the uniform. With `size: 6`, two rings are spawned and stepped but never drawn.
   *Fix:* Assert `rings.instances.length === 4` at startup with a clear error, until step 6 removes the limit.

10. **UX / low. web/main.ts:197-203 (EVENT_LOG_SIZE 8). Ring `ended` events now crowd the debug log.** Each excited beat logs `tap`, `beat`, `excited tap`, then a `ring N ended`. The 8-line log holds only about two beats, so `excited` and `calming` scroll away almost at once. I saw this in the emulated run.
   *Fix:* Raise the log size, or collapse or filter lifecycle events (for example, a toggle to hide `ended`).

11. **Performance / low. src/scene/scene.ts:173-219. Allocations on every step.** On every frame `stepScene` allocates:
    - four `Object.entries` arrays;
    - a spread of `inputs[name]` per entity, plus an `Object.entries(given[name] ?? {})`;
    - a `wasLive` array and two `forEach` closures per template;
    - `ended`, `events` and `routed` arrays.

    `stepPool` adds a `{...start, wake}` per live instance. web/main.ts:208 adds 4 `exposedValues` objects and three arrays.

    It is fine at one entity, and step time measured 0.20 ms. It will grow with step 7's second entity and step 6's unbounded rings.
    *Fix:* Cache entity and template entries at `createScene`, reuse one scratch inputs object per entity, replace `forEach` with indexed loops, and skip the give-merge when `given` is empty.

12. **Performance / low. web/main.ts:170 → src/scene/scene.ts:223-228. The idle check allocates every idle frame.** `isSceneSettled` builds `Object.keys` and two `Object.values` arrays and closures on each idle requestAnimationFrame callback (60 Hz while the page is "resting"). That is small but continuous garbage on a phone that should be quiet.
    *Fix:* Loop over the cached entries with early `return false`.

13. **Performance / low. src/scene/scene.ts:93-95, 109. `possibleEvents` instantiates the whole source entity once per route.** The cost is paid only at `createScene`; main.ts calls it once, and `replaceEntity` does not call it. But N routes from the circle build the circle N extra times. Adding the re-check from finding 6 on every edit would multiply this.
    *Fix:* Memoise by source name inside `checkRoutes`. Better, derive the possible events from the definition's `exposes.events` plus each behaviour's declared events, without building nodes.

14. **Coding / low. src/scene/routes.ts:52-54 and web/main.ts:200. `Routed` has no tag and is told apart by `"instance" in r`.** `SceneEvent` also has an optional `instance`, so `r.instance` and `r.event.instance` mean different things one level apart. Adding a third route kind with an `instance` field would misroute the log.
    *Fix:* Narrow on `"spawn" in r.route`, or add a literal `kind: "spawn" | "give"` to `Routed`.

15. **Coding / low. src/scene/scene.ts:110-111. The lifecycle event name `ended` can collide with an entity's own event.** A template, or an entity, whose definition declares an event named `ended` is accepted. Its rule events and the lifecycle `ended` would then be indistinguishable to routes.
    *Fix:* Reject `ended` as an event name in templates' definitions, either in `createScene` or in `checkEntity`.

16. **Code quality / low. src/scene/events.ts:31 (`Event.time` doc).** The doc says "the state's time at the end of the step". `stepScene` now overwrites it with the scene clock, and for a pooled instance the state's time is not even per-life. There are also stale docs:
    - docs/implementation-steps.md:33 still lists `react` and "reactions".
    - docs/implementation-steps.md:432 still says pools are "woken by event rules" in `src/pool.ts`.
    - docs/modulation-core-concepts.md:149 still describes `{on, wake}` reactions without saying they are gone. The new As built note sits elsewhere.

    *Fix:* Update the three lines, and say on `Event.time` that the scene restamps it.

17. **Coding / low (purity). src/scene/scene.ts:76-78. `pending` and `time` are memory outside `State`.** CLAUDE.md says "Memory lives only in State". The scene now keeps a mutable clock and an input queue on `Scene`, as the pool already keeps `age`, `start` and `woken`. Replay still works, because everything is deterministic from inputs and dt, but a scene snapshot is no longer "the states".
    *Fix:* Record this as an explicit As built exception in scene-plan.md, or group the scene's runtime memory (`time`, `pending`, pool bookkeeping) into one serialisable `SceneState`.

18. **Code quality / low. test/scene.test.ts (routes section). The new tests leave gaps.** Nothing covers:
    - events raised by template instances, which is where finding 1 hides;
    - a route *from* a template instance (the `instance` field);
    - recycling with `ended` (finding 2);
    - a give whose carried value is missing;
    - order independence with routes and templates present (the order test at line 47 has no routes).

    Also, the page's `SCENE` is round-tripped through JSON but never run from the parsed copy.
    *Fix:* Add those five cases, and a "SCENE from JSON steps identically" test.

19. **Code quality / low. src/scene/scene.ts:107-110 and :132. The check order makes a name clash give a misleading error.** `checkRoutes` runs before the "both an entity and a template" check. A clashing name is therefore resolved as the entity, and a route `on: "ended"` fails with "never announces ended" instead of the real clash error.
    *Fix:* Check for name clashes first, at the top of `createScene`.

20. **UX / low. src/scene/scene.ts:209 (next-step spawn). Rings now start one frame late, from the radius of the frame before.** Before this step a woken ring was stepped in the same frame. Now it first draws a frame later, starting from the radius the circle had at the tap's step. While the circle is swelling on a tap, the ring begins a few px inside the edge. It was not noticeable in the emulated run, and it is the intended price of decision 2.
    *Fix:* None needed now. If it shows on a 120 Hz phone, carry the circle's target radius instead.

## Done well

- The next-step rule is applied cleanly. Gives go into `pending`, are swapped out at the start of the step, and are merged before stepping, and spawns are first stepped on the next step. So entity order truly cannot change the result. The tests pin the one-step lag and the one-step lifetime of a give.
- Reactions were removed fully from code: there are no dead exports, `checkEvents` is simplified, the obsolete tests were deleted, and pool tests now build the ring through `instantiate`.
- The ring is now a plain-data entity with a declared surface, and the renderer reads rings through `exposedValues`. This keeps the "only the surface" rule, with the debug panel as the labelled exception.
- Idle detection moved into `isSceneSettled`, which covers pending inputs and live instances. This removed the page's ad hoc ring check. In the emulated run the page drew rings and ended them as expected, with no errors.
- routes.ts is small, typed and documented with examples. Its header states the semantics (next step, order independence) in the project's style, and `ENDED` is a named constant.
