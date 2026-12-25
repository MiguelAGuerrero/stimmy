# Scenes that see a sound for what it is

The owner: a scene is an instrument, and one's own sounds are to be remixed into pictures; as satisfying as a coin in Mario, where what is seen and what is heard land together and something adds up; high as bright and low as dark or rough are rules of a scene, never of the engine; "if there is a way to derive a signal from inputted sound that serves as input into the engine, then ultimately it's permissible"; and a loop between the two, "me pinching, twisting the scene, and that already confers a quality of sound, or me inputting a riser, and the scene morphs in response".

Built as step 458: a signal from any sound, a signal from two fingers, and four scenes, abstract to concrete, made to find out where the idea holds.

## The signals

A sound's marks said *when* something happens in it. Nothing said *what it is*, so a kick and a hat gave a scene the same tap.

| Input | From | Shape |
|---|---|---|
| `heardHit` | a sound lands (its marked hits, or its start if it has none), as loud as it is played | moment |
| `heardLoud` | how loud it is now, of its own loudest | level |
| `heardHigh` | where the middle of its spectrum is, 70 Hz to 7 kHz | level |
| `heardRough` | how full its spectrum is: a tone 0, noise 1 | level |
| `pinching`, `pinch`, `twist` | two fingers on one thing, from where the second came down | span, directions |

- `web/sources/ear.ts` reads the audio itself, a look every 10 ms as it plays, so it needs no marking and follows a riser all the way up. `HEARD` and `TWO_FINGERS` (`web/vocabulary.ts`) are for a scene to add to its inputs: one that does not ask pays nothing and is as it was.
- None of them says what anything looks like. The hue of a high sound is a line in each scene.
- A sound on the pad, in a loop, rolled or echoed is heard alike.
- `STIMULUS` (`web/scenes/stimulus.ts`) makes a finger the same thing as a sound: up is high, right is rough. So each scene's rules are written once, a place on it is a kind of sound, and all of it plays in a session, where there is no pad.
- `sounds` on a built-in scene names the presets its pad starts with.

## The four

| Scene | What it is | What is learned | What adds up |
|---|---|---|---|
| **Resonance** | abstract: rings over a field | one sound opens a light, a *different* one takes it; a roll winds its ring up, an echo walks round the field | twelve on the rim, a note higher each, then the field bursts and is sown otherwise |
| **Morph** | one form | the shape is the sound, all along it: corners, spikes, size; its rise is written round it | what moved far enough is kept, in the shape it ended in; six and it opens |
| **Leap** | a game | a leap is as high as the sound; only a rough one breaks a block | sixteen coins in the sky, then the sun and another country |
| **Orchard** | concrete, after Seasons | low rains, high shines, rough shakes the fruit down; only in that order is there fruit | twelve in the basket and the year turns |

## What they showed

**Where a sound can be seen**

- *Change* is seen at once. Morph needs no learning: a riser is read as a rise with the sound off.
- *Rough and smooth* is the surest of the three pairs: spikes for noise, a smooth edge for a tone.
- *Up for high* is sure too, as a place (Leap). As a colour it is only a habit of the scene's: gold for high could as well be blue.
- *Order* carries meaning better than any one mapping. Resonance and Orchard are about which sound follows which, and there the picture tells one what to play next.

**Where it does not hold**

- `heardHigh` is brightness, not the note. The same C is 0.28 as a sine and 0.59 as a sawtooth. An octave is about 0.15 and a whole tone 0.02 to 0.04, so a melody hardly moves a scene; a kick and a chime do.
- Two sounds of a kind look the same: Kick and Sub are both about 0.05. A scene tells kinds of sound apart, not one sound from another like it.
- Sounds at once are told as one: hits a step apart, the rest an average by loudness. A chord or a layered loop loses its parts.
- Concrete pictures use the signal least: Orchard only sorts a sound into three. The more a picture is of something, the more it is the rule that is seen and the less the sound.

**Strong already**: states and counts as formulas, so rules in which order matters are a few lines; emitters whose copies keep what they were thrown with, so a picture can remember a sound; one shape between smooth and spiked; picture and struck note on the same step; no new drawing needed for any of the four.

**Missing**, in the order it would matter:

1. A pinch or a twist does not reach a sound on the pad. It shapes the picture and the scene's own voices; the person's sound plays on as it was. The loop is closed one way only.
2. A session has no pad, so a person's own sounds play nowhere but the studio.
3. The rules cannot be made in the editor: they are lines in a file (`written`, `web/scenes/lines.ts`), and the new inputs are not offered to scenes of one's own.
4. The note itself (a pitch) as an input, for a melody to be seen.
5. Each sound heard by itself, so a scene can answer two at once by what each is.
6. A voice that plays a person's sound by touch is not heard by the scene, only the pad is.
7. No microphone, and no pinch or twist with a mouse or a trackpad.

**Blind spots**: whether the hits *feel* right, which nobody has judged with ears or a thumb on a real phone; whether the rules are found without being told; how long recordings with music in them, rather than single sounds, behave.
