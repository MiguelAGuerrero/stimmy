# Review: step 40, the transport (6a91bdc)

A read-only review by a background agent after slice 5 of the editor plan. Its findings are collected in [../review-findings.md](../review-findings.md).

**Summary.** Pausing works. Paused frames set `lastFrame = now`, so the first frame after play has a one-frame `dt`. The hand is not read while paused, so a press waits for the next step or for play, and sources freeze. A step forces `changed`, so the idle skip cannot swallow it; steps queue one per frame, and six steps moved the clock by a tenth of a second. Entering Play mode unpauses; the step button is disabled while playing. No console errors.

## Medium

**40.M1 The tempo field shows a value the metronome does not have.** `web/ui/transport.ts:74-84`. After `setPeriod` clamps, `showTempo()` leaves the field alone because it still has focus, and nothing writes it once focus moves. Typing 500 sets the period to 0.3 (200 BPM) but the field keeps "500"; typing 0 leaves "0". Fix: in the `change` handler, always write the field from `hooks.tempo()`, the rejected branch too.

**40.M2 At 320 px the "Play mode" button breaks onto two lines.** `web/index.html:27-36`. `#mode` is 46 px tall in a 44 px top bar, and the selected entity's name is squeezed to "c..". At 390 px it fits. Fix: `white-space: nowrap` on `#mode`; below about 360 px hide `.brand` or shorten the label to "Play".

**40.M3 The pause button changes its name and is also `aria-pressed`.** `web/ui/transport.ts:56-58`. Paused, it reads "Play the scene, pressed", which sounds like playing. Fix: one pattern: a fixed name "Pause" with `aria-pressed`, or a changing name without it.

## Low

- **40.L1** Checking screenshots committed to the repo root (`s5-desktop.png`, `s5-phone.png`, and earlier `e_held.png`, `e_tap.png`). Fix: remove them and ignore `/*.png`. (**Fixed in step 41.**)
- **40.L2** `web/index.html:214`: `aria-label` on a plain `<span>` is ignored; the clock reads as "0:02.8 ♩" and "Scene time" is never read. Fix: `role="timer"` or visually hidden text, and `aria-hidden` on the ♩.
- **40.L3** A typed tempo can make the device chain's period field invalid: 70 BPM sets 0.8571 against `step=0.05`. Fix: round to the setting's step in `setPeriod`, or `step="any"` on that field.
- **40.L4** `web/main.ts:362-366`: each spinner click fires `change`, so `setPeriod` rebuilds the panels (letting go of any held pad), and `showTempo()` runs twice. Fix: update only the chain's period, and drop the second `showTempo`.
- **40.L5** `web/ui/transport.ts:102`: "17.5 ms · step 0.20" leaves the step figure without its unit. Fix: "step 0.20 ms".
