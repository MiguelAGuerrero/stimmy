# Step 47 review: a sound drives an entity

Reviewed commit 0ce3653 by a fresh agent, read-only. It ran the tests and drove the built site in headless Chromium, where the wind-up drove the circle's build to −40 and then it sprang back.

**Summary.** The main path works: the Inspector reads on and off at the right times, pausing holds the audio, and the page logs no errors. Two real bugs: playing from a point fires every earlier beat at once, and a sound starting or stopping rebuilds every panel, which lets go of a held pad. A sound named like a source also takes over that source's switch.

**Checked and correct:**
- a beat at 0 on the first frame;
- a hidden page stays quiet while paused;
- un-pausing before playing;
- a paused frame skips the sounds;
- a note running to the end is released;
- the frame cap does not desync, since marks follow the audio clock.

## High

- **47.H1 Playing from a point fires every earlier beat at once.** A new play followed from −∞, so its first frame held every beat before the point. Auditioning a sound's tail (a touch on the wave, Space from the cursor) made the circle jump. *Fix:* follow from the play's start; a beat exactly there still fires. **Fixed in the Highs pass after step 48.**

## Medium

- **47.M1 A sound starting or ending lets go of a held pad.** The playing state is in the panels' rebuild key, and `showPanels()` releases every pad before rebuilding. *Verified:* the Inspector's note pad held with the mouse lost `.down` when the wind-up ended. *Fix:* update a sound's on/off in place.
- **47.M2 A sound named like a source takes over that source.** Generators are looked up by name, sources first: importing `metronome.wav` makes its switch turn on the metronome. *Fix:* key generators by id (`sound:<id>`).

## Low

- **47.L1** Numbered labels can collide ("knock", "knock" and "knock 2" give two "knock 2").
- **47.L2** The chain shows one value, the largest, for every word's row.
- **47.L3** The transport's Step does not move a sound: its audio clock is suspended.
- **47.L4** A missing target is silent, and Drives shows the first entity with no way to choose it.
- **47.L5** A beat dragged past the playhead fires twice.
- **47.L6** Two sounds on one entity hide each other's releases (merge by max). Document it.
- **47.L7** A failed play still un-pauses the scene.
- **47.L8** The list doesn't say what a sound drives. The Graph doesn't offer sounds, and the chain shows a sound only on its target.
- **47.L9** `soundGenerators()` is rebuilt per generator row per frame.
