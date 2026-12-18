# Step 45 review: the Sounds panel

Reviewed commit 8d18d60 by a fresh agent, read-only, for UI, UX, accessibility, performance, web-platform practice and correctness. It ran the tests and drove the built site in Playwright on a desktop and a 320 px iPhone SE.

**Summary.** The main path works: import, the 60 s question, keeping, playing, delete with Undo, and reload. Two races and the memory held by decoded audio are the real problems. Focus, the playhead and touch targets have smaller ones.

## High

**45.H1 Decoded audio is kept at full length and never evicted.** `web/ui/sounds.ts`, `web/audio/player.ts`. *Verified by running:* a 90 s WAV kept as "first 60 s" plays from a 90 s buffer.
- The whole file is decoded before the 60 s check.
- The full buffer stays cached for as long as the sound exists, and so does every sound that has been played.
- A 10 MB MP3 of about 11 minutes decodes to about 250 MB, and a few of them can get the tab killed on an iPhone.
- *Fix:* copy the first `length` s into a new `AudioBuffer` and cache only that. Keep an LRU of 2 or 3 sounds and clear it on `pagehide`. Consider storing the trimmed audio rather than the file.

**45.H2 A sound deleted while it decodes plays on, and can't be stopped.** `toggle` awaits the buffer and then plays without checking that the sound still exists. *Verified by running:* after a reload, ▶ then ✕ in one task leaves it playing with no row. After Undo the row shows ■.
- *Fix:* return after the await if the sound is gone, and cancel a pending play in `remove`.

## Medium

**45.M1 A second import during the 60 s question loses the first, and leaks it.** `say()` replaces the first question's buttons, so its promise never settles. *Fix:* one import at a time, or answer Cancel to the pending question.

**45.M2 The playhead freezes.** `animate()` restarts only from ▶. Choosing the playing sound again, or returning to the tab, leaves the playhead still. *Fix:* call `animate()` at the end of `show()`.

**45.M3 Keyboard focus is lost on every redraw.** `show()` rebuilds the rows, so focus goes to the body. After a delete, the 6 s Undo is several Tabs away (WCAG 2.2.1). *Fix:* update rows in place, keyed by id. Move focus to Undo after a delete, and keep Undo while it has focus.

**45.M4 Storage failures are swallowed or reported as success.**
- `put` and `remove` resolve on the request, not on the transaction's commit.
- `keep()` and Undo do not catch a rejected `put`: the status is stuck at "Reading…".
- *Fix:* resolve on `oncomplete`, reject on `onabort`/`onerror`, and say "Couldn't keep this sound (storage full?)".

**45.M5 Audio may not start on iOS Safari.** *Verified by reading.*
- The context is created inside the file input's `change` handler.
- `resume()` happens only after an await.
- The `"interrupted"` state is not handled.
- *Fix:* create and resume the context at the start of each ▶ tap, before any await. Treat `"interrupted"` as `"suspended"`.

**45.M6 The wand can miss the opening hit.** At i=1 the recent average is `curve[0]` alone, not silence: a tone pulsed once a second gets no hit at 0.01. *Fix:* treat hops before the start as zeros (divide by `back`). Add the case to the tests.

## Low

- **45.L1** "Kept for this visit only" shows whenever `persist()` is not granted, which is common in Chrome, where storage survives visits. Say "may clear them if space runs low" there, and keep "for this visit only" for the memory store. The rejection message in `attachSounds` is unreachable.
- **45.L2** IndexedDB lifecycle:
  - no `oldVersion` check;
  - no `onblocked`, `onversionchange` or `onclose`, so a blocked open leaves Import disabled forever.
  - *Fix:* add the handlers, and a timeout that falls back to memory.
- **45.L3** Touch targets at 320 px: the name button is 17 px, Undo about 22 px, Import 31 px.
- **45.L4** At 320 px the status line wraps and unwraps, which moves the list by about 40 px. The chosen sound's wave is below the drawer's fold.
- **45.L5** Deleting A and then B leaks A's buffer.
- **45.L6** A file dropped outside the panel makes the browser open it, leaving the app. `dragleave` flickers on child elements.
- **45.L7** Smaller points:
  - the canvas lacks `role="img"`;
  - the "No sound? Check the silent switch" hint (S.M7) is not built;
  - a file named `.mp3` gets an empty name;
  - importing the same file twice gives duplicate rows.
