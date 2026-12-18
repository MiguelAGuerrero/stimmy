# Review: commit 0a360f0 "Wire each source to one entity" (step 33)

## What I checked

- Read the diff against 1eb43b1 (`web/index.html`, `web/main.ts`, two docs), the step 33 entry, the two new decision rows and `docs/review-findings.md`.
- On the extracted tree: `npm run typecheck` passes, `npm test` passes with 0 failures, and `npm run build` succeeds. The only output is the existing chunk-size warning.
- Built page, `vite preview` on port 5234, Playwright as an iPhone 13, touches sent through CDP. Scripts are in `scripts/` and screenshots in this folder:
  - **Sources panel:** two selects, each offering `circle` and `small`, each 223 x 29 px with a 14 px font.
  - **Retarget mid-hold, circle selected:** the hold was set to 5 s and the holder turned on for the circle, giving circle `press 1.000 hand 0 holder 1`. I switched the holder to `small` while it was down. On the next frame the circle showed `press 0.000 hand 0` and the debug line read `holder small.press on down`. The old entity drops cleanly, because the frame loop resets every gesture input from the hand before sources apply.
  - **Retarget mid-hold, small selected:** with the small circle selected and the holder moved onto it mid-hold, the small circle showed `press 1.000 hand 0 holder 1` at once and again 0.4 s later. Its hold is coherent: it starts as a press now and ends when the source's cycle ends.
  - **Metronome on the circle, small selected:** the circle went excited and routed taps to the small circle. Under INPUTS the small circle listed no metronome, which is correct.
  - No page errors in any run.
- Hand and source merge: `own[drives] = Math.max(own[drives], source.value)` runs after `own` is set from `hand.read`, so the larger value still wins. Two sources on one entity and input would also merge correctly.

## Findings

### Medium

**M1. Nothing outside the Sources panel shows where a source is wired.** `web/main.ts:170-175`, `web/index.html:66-71`
With the sheet closed, the toolbar reads only `circle | Inspector | Behaviours | Sources | Debug`. The canvas shows no mark either. A user who turns the metronome on for the circle and then selects the small circle has no visible sign that the taps still go to the circle, except that the circle reacts. This is the owner's complaint ("no notion of state") moved rather than removed. The debug panel's `metronome circle.tap` line is the only other place it shows.
Fix, smallest first:
- Show each running source in the toolbar, such as a chip "♩ circle", that opens the Sources sheet.
- Or put a small marker or pulse on the target entity's shape while a source drives it.
Step 34's patch view will draw the wire, but it is full screen, so the main view still needs a cheap mark.

**M2. The target is stored in the DOM, not in data.** `web/main.ts:84`, `:173`, `:281`, `:340`
`Source.target` is an `HTMLSelectElement`, and the frame loop, `describeSource` and the INPUTS list all read `source.target.value`. That makes the `<select>` the source of truth for the wiring. Step 34's patch view has to draw this wiring, and the step's own "Not yet" says sources should become scene data. Both will want a plain `target: string`. It would also keep the frame loop free of the DOM, which matters once main.ts is split (28.21).
Fix:
- Make it `target: string` on `Source`, with a separate `targetField: HTMLSelectElement`.
- On `change`, set `source.target = targetField.value`.
- Render the field from the data.

Performance is not the issue here. Reading `select.value` causes no style or layout work: two reads per frame, plus two in the debug panel, cost too little to measure.

### Low

**L1. Stale comments.** `web/main.ts:112` still says the inputs get "for the selected one the sources". `web/main.ts:414-415` (`select`) still lists "the sources" among what acts on the selected entity. Fix: "and the sources wired to it", and remove "the sources" from `select`'s doc.

**L2. The options are built once and never refreshed.** `web/main.ts:94-99`
The options come from `exposes.inputs` at startup. If a rebuild changes an entity's inputs, the list goes stale in both directions:
- an entity that drops `tap` stays offered, and the source keeps writing an input the entity no longer has (32.11 makes this worse);
- an entity that gains `tap` is never offered.

If no entity reads the input, the select is empty, `target.value` is `""`, and `inputs[""]!` throws a TypeError every frame. This is latent: today both entities read both inputs. Fix: rebuild a source's options in `rebuild()`. If its target no longer reads the input, fall back to the first entity that does, or switch the source off. Guard `inputs[target]` in the loop.

**L3. The options show raw keys.** `web/main.ts:98`
The options read `small`, the scene's key, so the panel says "taps small". This is the same root as 32.5 (entities need a display label). Fix: use a label once 32.5 adds one. Until then, at least "small circle".

**L4. The select is undersized for touch, as in 28.6 and 28.7.** `web/index.html:50`
It is 29 px tall with a 14 px font, so it falls below 44 px and iOS will zoom on focus. Fix: give it the same treatment as the other fields when 28.6 and 28.7 are fixed (`min-height: 44px`, `font-size: 16px`).

**L5. The hint's wording is awkward.** `web/index.html:78`
"…whichever is selected" reads as if the source drives whichever entity is selected, the opposite of what it means. Fix: "Each source drives the entity chosen under it, even when another is selected."

## Done well

- Small and well aimed: it settles 32.3, records the owner's decision and notes what is not done yet.
- Retargeting is clean by construction: the hand resets the gesture inputs each frame, so the old entity is released and the new one starts on the next frame, without extra code.
- The debug panel names the wiring (`circle.tap`) and lists a source under INPUTS only for the entity it drives, so the panel stays truthful.
- The options are filtered by the input each source drives, so a ring or an entity without `tap` would not be offered.
