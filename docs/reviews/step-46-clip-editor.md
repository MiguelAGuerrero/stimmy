# Step 46 review: the clip editor

Reviewed commit bad128a by a fresh agent, read-only, for UI, UX, accessibility, performance and correctness. It ran the tests and drove the built site in Playwright on a desktop and at 360 × 740. Partway through, the site was rebuilt from slice 4's uncommitted work, but the code it exercised was the same in both.

**Summary.** The gestures, the pure edits in `marks.ts`, undo grouping for drags and the canvas sizes mostly hold up. Recording is fragile: three ways to start or stop it leave it broken, and one overflows the stack. Rounding can save marks that `checkMarks` refuses, after which every edit is refused.

## High

**46.H1 Choosing another sound while recording overflows the stack.** `clip-editor.ts` `show()`, `sounds.ts`.
- `show()` calls `host.stop(record)` before `finish()` and before `record = next`. `host.stop` re-shows the panel, which calls `editor.show(next)` again while `recording` is still set.
- *Verified:* Record on one wind-up, then a tap on the other's name gives `RangeError: Maximum call stack size exceeded`. The status stays "Recording…". Deleting the recorded sound takes the same path.
- *Fix:* take the recording out first (`const r = recording; recording = undefined`), and stop with `player.stop`, or set `record = next` first.

**46.H2 Stopping the sound outside the editor leaves the recording open forever.**
- `player.stop` clears `onended`, so `finish` never runs.
- A ▶ from the list replaces the `ended` that called `finish`.
- *Verified:* ■ in the list during a recording leaves "■ Stop recording" and the pad showing, and later presses record at time 0. A failed decode is stuck the same way.
- *Fix:* end or cancel the recording whenever its sound stops for any reason, and disable the list's ▶/■ for it while recording.

**46.H3 A held N never ends a hold while recording.** There is no `keyup`, so `lift()` runs only from the pad. Every later H and N is then ignored. *Verified:* N held 0.4 s gave a hold from 0.45 s to the end. *Fix:* `keyup` for `n` calls `lift()`, and a press still held finishes on `blur`.

**46.H4 A recording can save marks past the clip's end; then every edit is refused.** `marks.ts` rounds after clamping.
- *Verified:* with `length = 2.3456`, a note held to the end ends at 2.35, which `checkMarks` refuses. Every later edit checks all marks, so all are refused until Delete or Undo.
- The same rounding stops a beat or an edge reaching the end.
- The wind-up, exactly 2.00 s long, hides it.
- *Fix:* clamp after rounding, and check recorded marks before saving.

## Medium

- **46.M1** Each typed value or Delete loses focus: the detail row is rebuilt on every `show()`. A playback that ends during typing also destroys the input. *Fix:* update the fields in place, and focus the lanes after Delete.
- **46.M2** Clearing a field writes 0 (`Number("")`): the hold starts at 0, the beat moves to 0, or the strength mutes. *Fix:* ignore an empty or non-finite value.
- **46.M3** The status line's Undo acts on whatever sound is shown, not the one that was edited. *Fix:* bind it to the sound and the stack depth; clear it on a switch.
- **46.M4** On a phone, a chosen mark's detail row is below the drawer's fold. *Fix:* scroll it into view.
- **46.M5** `role="group"` does not put NVDA or JAWS into focus mode, so H and N are taken by browse mode. *Fix:* `role="application"` with an `aria-roledescription`.

## Low

- **46.L1** When zoomed, the keyboard cursor and the playhead leave the view.
- **46.L2** Shift+Tab into the lanes from after them leaves at once, and tabbing past costs one press per mark.
- **46.L3** Drags push undo steps past the 50-step cap, including no-op steps. The lanes, the wand and the detail stay live while recording.
- **46.L4** The wand can write one sound's marks onto another if the sound is switched during a first decode.
- **46.L5** A second finger's lift ends the record pad's press.
- **46.L6** The last edits are lost if the app closes within 0.3 s: no flush on `pagehide`. The debounce comment is wrong.
- **46.L7** Every frame redraws all three full-width canvases (13332 px wide at 8× on a desktop). Every drag move rebuilds the whole list.
- **46.L8** The lanes block the drawer's vertical scroll on a phone. *Fix:* `pan-y` on the beat lane.
