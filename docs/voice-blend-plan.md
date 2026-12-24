# Blend: how a voice's moments meet

Proposed, not built. Mockup: `docs/mockups/voice-blend.html`, on a copy of the Voice view's mockup.

The owner: "If across the voice there's sudden jumps it might be jarring. Like touch ups so each part coheres", "or offer some transitioning so that the suddenness in volume isn't too hard".

## The view

Blend is a level inside Voice, opened by a button that counts the jumps (6 dB or more). Under the four moments it draws a whole touch by loudness, with each join marked; the white line is the touch with no blend. A join is dragged sideways for a longer or shorter fade. Low, the drawer shows the touch-ups; in the middle, the picture and Remixes too; high, a slider for each value.

## As data

A voice gains one optional field, `blend: {match, fade, pitch, tone, room, joins}`. The touch-ups (As it is, Even, Smooth, Melt) are such values. The sound and its parts are never rewritten.

| Value | What it does |
|---|---|
| match | a gain a moment, toward the mean of their loudest 0.2 s; at most 12 dB up, 24 down, and no peak lifted past -1 dB |
| fade | seconds the old moment plays on under the new, and the new takes to go from the loudness it met to its own |
| pitch | a shift toward the held moment's key, only when within 3 semitones |
| tone | a treble shelf toward their mean brightness |
| room | a send to one short reverb for all |
| joins | a fade of its own, by the moment it leads into |

A new moment always starts at once, at most 14 dB under its own loudness, so a touch is still answered immediately.

## Rules found by measuring

- Measure the moment as played (its steps rendered offline, with an ordinary touch's bends), not its part: overlapping steps add loudness.
- At play time, enter from what is heard then (an analyser on the voice), since a hold can be let go anywhere.
- After a pause there is no join to smooth: the two moments' loudness is compared instead.

Remixes try other parts and behaviours of the same sound, drawn by a seed, rank them by how little they jump before any blend, and offer one per held behaviour, already smoothed.

Checked in headless Chromium by recording the mockup's output, Arp on the spliced sample, Touch to Held: -9 dB as it is, -1 Even, 0 Smooth. Freeze: -24, -8, -6, and -3 with Melt. Not covered: a rest that breathes can still be met at its quietest, and Hum's held sound then comes in 13 dB up with Smooth, 4 with Melt.
