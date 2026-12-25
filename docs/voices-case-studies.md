# The voice, tried in five scenes

The owner: "Revamp the choir scene to be more expressive and melodic. It should be a test of the voice feature, and create several more case studies to see what could be improved."

Five scenes, each leaning on a different side of the `voice` component, made only of what there was. What follows is what each needed, what had to be worked round, and from that, what to build next. The sound was recorded and measured (loudness, notes, timing) in a headless browser. Nobody has listened to it yet.

## The scenes

| Scene | What it tries | Left alone | Touched |
| --- | --- | --- | --- |
| **Choir** (`choir.ts`) | A melody in six parts, by voices that know only their neighbours | After 13 s the soprano begins, and it spreads | A tap or a hold starts a singer, a drag leads the voice; with all six, the window lights |
| **Whales** (`whales.ts`) | A slide with no steps, and one voice answering another | The mother calls now and then | A call comes back two seconds later, an octave off, softer each time; answered, the two draw together |
| **Fireflies** (`fireflies.ts`) | Many small voices, and time that nobody keeps | Eight notes at eight paces; in about 20 s they flash as one, with a bowl under them | A hold gathers them and they agree in 3 s; a tap scatters them |
| **Wind bells** (`windbells.ts`) | A melody from physics: a bell rings as it swings through the middle, as loud as it is fast | A stir of wind | A finger past them swings them the way it went; a hold is wind; enough rings light the lantern and bring the night |
| **Drums** (`drums.ts`) | Rhythm, and a tempo taken from the person | Silent | Four even taps are kept as a beat at that pace; the others join, one a bar; a hand held on one stops it |

## What to improve, most useful first

1. **A tune for a voice.** There is nowhere to write one. Choir's song is 32 notes, and each part of it took a clock, a comparison a note and a link a note, some 30 nodes a singer; the drums' patterns are the same by hand. A voice should take a line of notes (pitch, length, strength), drawn on the grid the synthesizer has, and play it at rest or while held.
2. **One beat for the scene.** A voice's rest patterns start when it does and go by the metronome's period; a tapped tempo reaches neither, and a scene cannot read the beat. So the drums could not use Beat, Skip or Roll at rest, and keep time themselves. A scene should have a beat its voices, formulas and states all read, that a person's taps can set.

   **As built** (step 453), both: `docs/beat-plan.md`. Choir's song is a tune a singer, and its clock, comparisons and links are gone; the drums' patterns are tunes on a beat four taps set. They are together to within a millisecond once going, where the sound's start times were measured.
3. **A voice for every copy.** A voice is on one shape by name. A ring of twenty petals has one voice between them, or twenty written out; the fireflies are eight written out in code, and cannot be a layout. A voice in a layout's slot should sound for the copy touched, its note a formula (`57 + 2 * index`).
4. **Voices that hear one another.** Within one entity a voice can follow another's loudness and pitch; that is all Whales is. Between entities only events pass, so the wind bells and drums tell each other that they sounded, never how a sound goes on. And an answer is at most two seconds late, as far back as a link looks.
5. **A mouth.** The choir has one vowel. Opening it is imitated by brightness. A vowel from closed to open, as a property, would make a held note say something.
6. **Where a thing is struck.** Across and up bend a voice, but not how far from the middle, which is what matters on a drum. It took five nodes to have a rim.
7. **More than eight at once.** Eight voices sound by themselves and eight more play at rest; Choir has twelve and a bell, and is at the edge of it. It is not said anywhere when one is dropped.
8. **Sound before the first lift.** A browser allows sound only as a first finger lifts, so the first hold of a scene is silent.

**Recommended first: 1 and 2 together**, since a tune needs a beat to sit on. They would take most of the code out of Choir and Drums, and put both in the reach of someone who only uses the editor.

## Changed on the way

A voice's pitch, as the rest of its entity hears it, fell to the middle the moment a note stopped, while its loudness was still falling. It now stays where it was until the sound is gone (`given`, `web/audio/played.ts`), so a head raised by a high note does not drop between two notes.

## Costs

In the software renderer of the test machine at 390 by 700: Choir 20 frames a second, Whales 28, Wind bells 29, against 49 to 58 for Gilt, Garden and Candles. Large soft lights over most of the picture are what they have more of. A phone's own graphics are far quicker, but it was not tried on one.
