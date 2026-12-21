# The synthesizer plan: sounds made, not only imported

The owner wanted to try out kinds of sound without first finding a file to import: a small studio in the Sounds panel where notes are placed at pitches, shaped, and each result kept in the project to play with.

**Mockup:** [mockups/synth.html](mockups/synth.html) (its two editors work, with real sound), screenshot [mockups/synth.png](mockups/synth.png).

## Decisions (the owner's)

| Question | Decision |
|---|---|
| What is made | **Both** one-off sounds (shots) and melodic phrases, in one editor |
| Baked or live | **Baked for now**, into a clip kept with the imported sounds; the recipe is kept beside it, the way to playing it live later |
| Screen | **Phone first**: a step grid in a scale with big cells, not a piano roll; sliders, not knobs |
| Effects | Filter, delay and reverb, **after** the synthesizer itself |
| A phrase's length | **1, 2 or 4 bars** of sixteenths |
| A phrase's tempo | **The project's** (the metronome's, step 81), so a phrase lines up with loops and the beat grid |
| A note's strength | **The same vocabulary the visuals hear.** A note is a beat with a strength, and a held note is a hold; one strength sets how loud it sounds and how hard the scene feels it. Build-ups and pressure are levels over time, read the same way (see below) |
| A library | **None.** Hand-rolled on Web Audio, as the rest of the app (docs/library-survey.md); ZzFX's idea of a sound as a short list of numbers is borrowed |

**The owner's parity, distilled.** Sound and picture should be driven by the same signals. A note in a phrase is not a sound-only "velocity": it speaks the vocabulary (docs/interaction-plan.md) that taps, holds, sounds and loops already speak. So a note's start is a `hit` with the note's strength, a note held longer than a step is a `note` span with that strength, and the strength that makes it louder (and brighter) is the strength its mark gives the scene. A build-up drawn over a phrase would be a `mod` or `expression` level that shapes the voice as it shapes the visuals. Live, the same words would drive the voice directly, so a tap is heard and seen at once.

## The model

- **A voice** (`web/audio/synth.ts`): a recipe of numbers: a starting note and 1 to 3 layers (step 130). Each layer has a wave (sine, triangle, square, saw, or noise), an offset and fine tuning from the note, unison (voices, spread, and width across left and right), a filter (low-pass, high-pass or band: cutoff, edge, and a sweep that settles back to the cutoff), a pitch that slides (over its own time, evenly or with a snap) and wobbles, an envelope (attack, decay, sustain, hold, release) with a level, and drive after it. Presets come in three families: Soft, Drums, Synths. The dice make a new voice within pleasant ranges; mutate nudges each knob a little. A note is sounded with a strength: louder and brighter when harder.
- **A shot:** the voice played once, at its own pitch. Marked a beat at its start, and a hold while it is held.
- **A phrase** (`web/sources/phrase.ts`): notes on a grid of 8 rows (the notes of a scale from a key and octave up) by 16 steps a bar, played by a voice (a preset, or the shot beside it). Each note has a step, a row, a length and a strength. Marked from its notes: a beat at each start (the strongest where several start together), a hold over each longer note (overlapping holds as one).
- **Keep** bakes it offline (`OfflineAudioContext`) into a WAV, stores it as a sound with its marks and its recipe (`SoundRecord.made`). **Remake** opens it again; Keep then replaces its audio and marks and keeps its name and levels.

## Steps

1. **Done (step 120).** The shot: the voice, presets, dice and mutate, the editor, Keep and Remake.
2. **Done (step 121).** The phrase: the grid, scales, keys, octaves, 1 to 4 bars at the project's tempo, a strength lane, its marks from its notes, loop cut on the bar.
3. **Done (step 130).** Layers and unison: a sound is a note and 1 to 3 layers, each a whole voice with its own length, offset and detuned copies (below).
4. **Done (step 132).** Filter types (low-pass, high-pass, band) and a sweep: the cutoff starts octaves away and settles back.
5. **Done (step 134).** The slide's own time and a snap: an 808's fast drop under a long decay.
6. **Done (step 136).** Drive on every layer: saturation after the envelope, so a sub grows overtones a phone can play.
7. **Done (step 137).** Stereo bakes, with a width per layer spreading its unison copies left and right.
8. **Done (step 138).** A tempo-synced ping-pong delay on the whole sound: effects are a sound's own, after its layers.
9. **Done (step 139).** A reverb on the whole sound: a made stereo room that hears the echoes too.
10. **Done (step 140).** A chorus on the whole sound: two swaying copies, one on each side, first in the chain.
11. **Next.** A build-up lane on a phrase (a level, as the clip editor's levels) that shapes the voice and is baked as the sound's level.
12. **Later.** Live: a made sound's recipe played as a voice by the scene's words instead of a baked clip.

**As built (steps 120 and 121):**
- The mockup's New sheet of three became a **Make** button beside Import (and **Make one** in the empty panel), opening the editor on a shot with its Shot/Phrase switch: one control fewer, the same choices.
- The strength lane sets the strength of every note starting at a step, a column at a time: a chord's notes share one strength.
- A softer note is darker as well as quieter: its filter falls by up to 1.5 octaves (`SOFT_OCTAVES`).
- The live sound goes through the player's audio, so a paused scene plays again when the synthesizer sounds, as for any sound.

**As built (step 130), layers:**
- The owner chose layers before effects. The industry splits three ways:
  - Melodic synths (Serum, Vital) feed several oscillators into one filter, and use a mod matrix to give one a different length.
  - Drum synths (Microtonic, TR-8S) give tone and noise their own envelopes.
  - Workstations (Omnisphere, Phase Plant) stack whole voices.
- Stacked whole voices were chosen. They cover the drums and the melodic sounds, a phone shows one layer as a tab of the sliders it already had, and nothing rules out a shared filter or a matrix later.
- A layer's pitch is an **offset** from the sound's note, not a note of its own. So a phrase transposes the whole stack, and a kick's click stays two octaves over its body at any pitch.
- Unison is per layer (Voices and Spread). Its copies start out of phase, as a hardware supersaw's free-running oscillators do. Without that, seven saws in phase would spike and then flange.
- A bake is no longer limited but turned down as a whole past a ceiling, so drums keep their attack (step 130 in the build log).

**As built (step 132), the filter:**
- The filter envelope is one depth (Sweep, in octaves either way) and one time (Settle), with no attack and no sustain of its own: an AD envelope.
- A full ADSR for the filter, as on most synths, would add three sliders to every layer on a phone. Every sound the owner named comes from a jump that settles: a pluck or acid line closing, a pad opening.
- It moves the filter's detune, so it adds to the slide and wobble on noise.

**As built (step 134), the pitch envelope:**
- The slide already was a pitch envelope of one segment. It gains a time of its own and a curve (Snap), rather than becoming a second envelope beside it: two sliders, not a new section.
- An even slide is still an exponential ramp, sample-for-sample what it was. A snapped one is a curve of 64 points.

**As built (step 136), drive:**
- Drive is per layer, not on the whole sound. A kick's body can be driven while its click stays clean, and the drive sits after the layer's own envelope.
- It is a symmetric tanh, so its overtones are odd ones. An uneven curve (a tube's even overtones) would be a second knob, left out.

**As built (step 137), stereo:**
- The decision said effects would come after the synthesizer. Stereo came first, because chorus and reverb mean little in one channel.
- The width is the layer's own unison, placed across the sides, as hardware supersaws do it.
- A copy in the middle stays full on both sides (a balance law, not equal power), so no-width sounds are unchanged to the sample and still kept mono.

**As built (step 138), effects:**
- Effects are the sound's, after its layers are mixed, as a synth's FX section is. Delay first: Mix, Time in beats of the project's tempo, Repeats.
- A shot rings on for its echoes. A looped phrase wraps its tail onto its start.
- Mix at 0 leaves a sound unrouted, so old sounds bake as they did.

**As built (step 139), reverb:**
- An algorithmic room (decaying noise through a convolver), not a recorded one, so there is no file to ship and a bake is the same every time.
- Two knobs, Mix and Size. Its darkening as it fades and its 15 ms gap are fixed, not knobs.

**As built (step 140), chorus:**
- Two copies 15 ms late, swayed ±6 ms × depth at a fixed 0.8 Hz, in opposite directions left and right. Rate is not a knob: two knobs, Mix and Depth.
- First in the chain, so the delay and the room take the chorused sound.
- Live, the swaying oscillators are stopped 8 s after the chain is replaced or the editor closed.
