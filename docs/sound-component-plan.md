# Sound as a component

The owner's aim: a relationship between audio and visual, not audio simply feeding signals into the engine. "A shrink action in a component might shape the synth itself." Everything is an entity, so a sound should be part of one: a component, rendered by an audio renderer as a disc is rendered by the drawing.

## As built (step 122)

- **`voice`, a component kind** (`src/library/components.ts`): level (loudness, 0 at rest: silent), note (pitch, as a MIDI note; it glides), bright (the low-pass cutoff), edge (its resonance), wobble and rate (a vibrato), and wave (sine, triangle, square, sawtooth, noise; rounded). Like every component it has a place (x, y, scale, angle), not yet heard.
- **A kind may be heard** (`ComponentKind.heard`, `src/scene/entity.ts`): it has no reach, the drawing leaves it out, and the audio renderer plays it. The engine knows nothing of sound, as it knows nothing of drawing.
- **The audio renderer** (`web/audio/voices.ts`): each frame, beside the drawing's sync, every voice of every shown entity is an oscillator (or fixed noise) through a filter and a gain, every value gliding to its target over 30 ms so a step does not click. A hidden or removed entity fades out. At most 8 voices sound at once; one voice is at most a quarter of full scale. The transport's pause holds it, as it holds every sound.
- **Hum**, a scene (`web/scenes/hum.ts`): the circle with a voice nested in its disc. The links and behaviours that move the disc move the voice: breathing swells both; a tap (energy) grows the disc and makes the hum louder and brighter; a hold (heat) shrinks the disc and drops the hum a fifth, darker and wobbling; excitement swings the hue and the pitch together.
- The Inspector, Graph and Hierarchy need nothing new: a voice's properties are listed with what moves them (heat, energy, excitement), and can be linked, mapped and moved by behaviours as any other.

**As built (step 124), the owner's report "I don't hear a hum":** the audio was asked for on the first frame, outside a touch; browsers refuse that, and the player then made the audio anew in the next touch, leaving the voices on the closed one, silent. Now the voices wait for audio a gesture has made (`player.current()`), the page unlocks it on the first touch, and "Tap anywhere to hear the scene" shows over the scene until then. Hum was also too quiet and too low for a phone's speaker (147 Hz, about −34 dB): it is now a warm sawtooth on D4 (294 Hz), louder at rest, and a tap opens its filter from 900 Hz to about 4.7 kHz and lifts it two semitones.

**As built (step 125):** voices sound in Play only, and not while the transport is paused (the owner's ask): back in Edit the hum goes quiet, though the scene still moves. Entering Play by a touch starts the audio at once, with no second tap.

**As built (step 126), plucked notes:** a voice may be struck. Its use names the events of its entity that strike it (`strikes: ["hit"]`, read by the renderer only, as `layer` is), and at each one the audio renderer plucks a note: the voice's wave, at its pitch and brightness at that moment, through its own filter, from a 5 ms attack to silence over `ring` seconds, as loud as `strike` (and the event's `strength`, if it carries one). Its held tone is still `level`, so a voice at level 0 is only plucked. In Hum, a chime an octave above the hum is plucked by every tap, and the circle's state tunes it: a hold lowers it a fifth and darkens it, excitement swings it.

**As built (step 370), a room, an echo and a harmony:** a voice has `space` and `echo`, how much of it sounds in the scene's room and is repeated (`web/audio/space.ts`), 0 at rest. A scene may have a harmony (`web/sources/harmony.ts`): the notes its played voices make go to the chord of the moment, and the chord's lean is an input its colours follow.

**As built (step 436), more than a tone:** `wave` is one of thirty sounds by number (`SOUNDS`, `src/library/sounds.ts`): the five waves as they were, then notes, nature and hits, made in code (`web/audio/timbres.ts`). A held voice of one is its loop played at the voice's pitch in place of the oscillator; a struck one is its hit. A sound is made between frames when a scene first asks for it, and until then the voice goes on as it was.

Not yet: a voice in a template instance or a repeated placement's copies beyond the 8; pan from its place; a sustained voice drawn to the harmony.

## Next: re-architecting how sounds meet the scene (to discuss)

Today an imported or made sound is a clip outside the scene whose marks are broadcast as inputs: audio feeds the engine. With voices in, the questions for the owner are how the rest of sound joins the scene as entities:

1. **A clip as a component**: a `clip` kind (which sound, playing, its rate and loudness as properties), so a sound playing is part of an entity, its marks that entity's own events, and its loudness and rate movable by the entity's state (a wind-down slows the loop as it dims the scene).
2. **Routes that carry levels and states**, not only moments, so one entity's state (a conductor's mood, the synth's wind-up) leans the rest of the scene continuously.
3. **A conductor**: an ordinary entity with states and no shape, whose states (wind down, anticipation) the scene follows; and the gesture that winds a synth up as that entity's feed.
4. **Channels** (docs/channels-plan.md) as the delivery of a clip's marks, now an entity's events by name (kick, snare, crash) rather than scene-wide words.
