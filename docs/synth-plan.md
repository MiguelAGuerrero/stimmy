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

- **A voice** (`web/audio/synth.ts`): a recipe of numbers: a wave (sine, triangle, square, saw, or noise), a low-pass filter (bright, edge), a pitch that starts on a note, slides and wobbles, and an envelope (attack, decay, sustain, hold, release) with a level. Nine presets. The dice make a new voice within pleasant ranges; mutate nudges each knob a little. A note is sounded with a strength: louder and brighter when harder.
- **A shot:** the voice played once, at its own pitch. Marked a beat at its start, and a hold while it is held.
- **A phrase** (`web/sources/phrase.ts`): notes on a grid of 8 rows (the notes of a scale from a key and octave up) by 16 steps a bar, played by a voice (a preset, or the shot beside it). Each note has a step, a row, a length and a strength. Marked from its notes: a beat at each start (the strongest where several start together), a hold over each longer note (overlapping holds as one).
- **Keep** bakes it offline (`OfflineAudioContext`) into a WAV, stores it as a sound with its marks and its recipe (`SoundRecord.made`). **Remake** opens it again; Keep then replaces its audio and marks and keeps its name and levels.

## Steps

1. **Done (step 116).** The shot: the voice, presets, dice and mutate, the editor, Keep and Remake.
2. **Done (step 117).** The phrase: the grid, scales, keys, octaves, 1 to 4 bars at the project's tempo, a strength lane, its marks from its notes, loop cut on the bar.
3. **Next.** Effects: filter, delay and reverb on both kinds.
4. **Then.** A build-up lane on a phrase (a level, as the clip editor's levels) that shapes the voice and is baked as the sound's level.
5. **Later.** Live: a made sound's recipe played as a voice by the scene's words instead of a baked clip.

**As built (steps 116 and 117):**
- The mockup's New sheet of three became a **Make** button beside Import (and **Make one** in the empty panel), opening the editor on a shot with its Shot/Phrase switch: one control fewer, the same choices.
- The strength lane sets the strength of every note starting at a step, a column at a time: a chord's notes share one strength.
- A softer note is darker as well as quieter: its filter falls by up to 1.5 octaves (`SOFT_OCTAVES`).
- The live sound goes through the player's audio, so a paused scene plays again when the synthesizer sounds, as for any sound.
