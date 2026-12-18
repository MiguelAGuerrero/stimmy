# Step 48 review: the soundboard

Reviewed commit 387d480 by a fresh agent, read-only, in headless Chromium at 320 to 430 px and in landscape.

**Summary.** The pads fire on pointerdown, two fingers play two sounds, and touches in the gaps reach the scene. Three things break the plan's promises: the two-row count, a board already faded when Play opens, and focus thrown away on every rebuild.

**Agrees with the plan:**
- shown only in Play mode, and only with sounds;
- a playing pad restarts, and ■ (44 px) stops it;
- it fades to 25 % after 5 s;
- a side column in landscape;
- the gaps pass touches through.

## High

- **48.H1 The row count ignores padding and gaps, so pads are clipped and "+N" is hidden.** At 430 px with ten sounds, ten places were counted but only four pads fit a row: the third row was clipped and there was no "+N". At 390 and 320 px, "+N" sat below the visible board. *Fix:* count from the content width with gaps, and keep a place for "+N". **Fixed in the Highs pass after step 48.**

## Medium

- **48.M1 The board is already faded when Play opens:** its 5 s timer runs out in Edit. *Fix:* wake it on entering Play. **Fixed with 48.H1:** the board is measured and woken on entering Play.
- **48.M2 Rebuilding the pads loses keyboard focus and drops the pointer capture.**
  - A pad is replaced as it starts playing.
  - Enter on a pad leaves focus on the body.
  - A finger's captured button is disconnected while it is still down.
  - `resize` also rebuilds.
  - *Fix:* update pads in place, keyed by id.
- **48.M3 Repeated names make identical pads and labels.** *Fix:* use the numbered labels.

## Low

- **48.L1** The playing state is visual only. *Fix:* `aria-pressed`, or "playing" in the label.
- **48.L2** In landscape, the wake zone (the lowest quarter) misses most of the column.
- **48.L3** The side column is padded by both safe-area insets.
- **48.L4** No reduced-motion rule for the fade.
- **48.L5** Small points:
  - the fade's unit was misdocumented (milliseconds);
  - constants are repeated from the CSS;
  - the "+N" element is built inline;
  - firing a pad changes the Sounds panel's chosen sound;
  - the "scene was paused" message is invisible in Play.
