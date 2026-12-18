# Review: step 39, the device chain (8628edf)

A read-only review by a background agent after slice 4 of the editor plan. Its findings are collected in [../review-findings.md](../review-findings.md).

**Summary.** `deviceChain` is correct for the circle, the small circle and the ring. There are no stale closures, `src/` stays pure, the label scrub works by touch, and the per-frame cost is small. The faults are at the edges of editing: a rack that is not assigned, a refusal that is hard to see, and the scroll inside a frame.

## Medium

**39.M1 An edit to a rack that is not assigned is never checked, and assigning it afterwards throws.** `setNumber` checks the definition only with the racks assigned now. Assigning the rack later goes through `assign`, which has no `try`/`catch`: the error is uncaught, and the switch stays on while the rack is not assigned. Fix: catch in `assign`, put the switch back and show the reason; or have `setNumber` check against every rack the entity offers.

**39.M2 A refused value is shown only by a red border and a `title`.** Nothing is visible on a phone, and nothing is announced. The refused value stays in the field until the next rebuild. Fix: a visible `role="status"` line tied to the field by `aria-describedby`, and put back the last good value.

**39.M3 An edit resets each frame's inner scroll.** `keepPlace` keeps the strip's sideways scroll but not each frame's `.cards` scroll, so a frame jumps back to its top after an edit. Fix: save `.cards` scroll too, or wrap cards so the strip is the only scroller.

## Low

- **39.L1** Typed generator values ignore their limits: a period of 0.05 holds tap at 1. Fix: clamp in `send`.
- **39.L2** A rebuild while Devices is hidden resets the strip, since `scrollLeft` reads 0 under `display: none`. Fix: skip saving when hidden.
- **39.L3** Numbers are shown to 4 decimals: `mood.lapsed` 2.999999999 shows as 3, and a scrub from 3 breaks settling. Fix: scrub from the true value, and show more digits.
- **39.L4** A cancelled scrub commits its partial value. Fix: on cancel, restore and send nothing.
- **39.L5** A tap on a setting's name focuses its field, so the phone keyboard opens (the handle is inside a `<label>`). Fix: a row with an `aria-label`, or cancel the click after a move.
- **39.L6** `src/scene/entity.ts:123-131`: the `PresetKind` block separates `Entry` from its doc comment. Fix: move `PresetKind` above that comment.
