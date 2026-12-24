# Blend: how a voice's moments meet

Built, step 372 (`web/sources/blend.ts`, `web/sources/blended.ts`, `web/audio/played.ts`, `web/ui/voice-view.ts`). **As built:** moments are mixed into samples in code rather than rendered offline by Web Audio, so measuring is pure and tested; the pitch is measured on the moment as played. Mockup: `docs/mockups/voice-blend.html`, on a copy of the Voice view's mockup. **As built, step 377:** hits are found by how the spectrum changes (`web/sources/hits.ts`), a moment is measured for what it is (attack, fall, noisiness, how sure its pitch), a hit comes in whole and a pitch is matched only as far as it is sure.

The owner: "If across the voice there's sudden jumps it might be jarring. Like touch ups so each part coheres", "or offer some transitioning so that the suddenness in volume isn't too hard".

## The view

Blend is a level inside Voice, opened by a button that counts the jumps (6 dB or more). Under the four moments it draws a whole touch by loudness, with each join marked; the white line is the touch with no blend. A join is dragged sideways for a longer or shorter fade. Low, the drawer shows the touch-ups; in the middle, the picture and Remixes too; high, a slider for each value.

## As data

A voice gains one optional field, `blend: {match, fade, over, pitch, tone, room, joins}`. The touch-ups (As it is, Even, Smooth, Melt) are such values. The sound and its parts are never rewritten.

| Value | What it does |
|---|---|
| match | a gain a moment, toward the mean of their loudest 0.2 s; at most 12 dB up, 24 down, and no peak lifted past -1 dB |
| fade | seconds the old moment plays on under the new, and the new takes to go from the loudness it met to its own |
| over | how loud a part that outlasts its moment stays under the next: 1 as it is, 0 gone; reached over the fade |
| pitch | a shift toward the held moment's key, only when within 3 semitones |
| tone | a treble shelf toward their mean brightness |
| room | a send to one short reverb for all |
| joins | a fade of its own, by the moment it leads into |

A new moment always starts at once, at most 14 dB under its own loudness, so a touch is still answered immediately.

## A part longer than its moment

The owner: "each part overlaps if they're longer than their signal, so a hit and a tail might overlap". A tap ends before its hit does, so the tail starts on top of it. The longer part is not cut: it goes under the new one, by `over`, while both are heard. The picture has Tap and Hold, since a tap skips Held, and draws what still rings as thin bars over the new moment's. A new touch puts a ringing Let go under in the same way. In the app today a lift fades the touch's sound within 0.05 s (`lifted` in `web/sources/voice.ts`), so this needs a change there.

## Rules found by measuring

- Measure the moment as played (its steps rendered offline, with an ordinary touch's bends), not its part: overlapping steps add loudness.
- At play time, enter from what is heard then (an analyser on the voice), since a hold can be let go anywhere.
- After a pause there is no join to smooth: the two moments' loudness is compared instead.

Remixes try other parts and behaviours of the same sound, drawn by a seed, rank them by how little they jump before any blend, and offer one per held behaviour, already smoothed.

Checked in headless Chromium by recording the mockup's output, Arp on the spliced sample, Touch to Held: -9 dB as it is, -1 Even, 0 Smooth. Freeze: -24, -8, -6, and -3 with Melt. Not covered: a rest that breathes can still be met at its quietest, and Hum's held sound then comes in 13 dB up with Smooth, 4 with Melt.
