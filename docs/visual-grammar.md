# A visual grammar from music

The owner's proposal: scenes that let forces decide everything read as chaos, because music is not built so. Notes, chords, progressions, meter and tempo are its building blocks; a picture needs blocks of its own, used the same way. The structure is shared: one score, read by what is heard and by what is seen.

Which block carries the feeling is not known. So there are six scenes, each a guess, all playing **the same piece** (`web/scenes/score.ts`): 92 beats a minute, four chords of two bars (home, away, further, tense), three parts (ground, once a bar; middle, twice; lead, a figure said three times and then changed). Only the picture differs.

## The grammar they share

- A shape is an instrument, and its arrival is the note: moves end as notes sound, they do not begin there.
- A chord says which places and colours fit now. It changes everywhere, on the bar line, over the beat before.
- Hue is the chord's, never a pitch's; a part is told by size, lightness and how often it moves.
- Tense is out of true, and home is true again.
- A touch sounds and lights at once, a note of the chord there is; what comes of it lands on the beat.

## The six guesses

| Scene | What makes a picture musical | What a chord is | It fails if, with the sound off |
|---|---|---|---|
| Rings | harmony: how patterns fit | where five pools stand, evenly or not | tense looks no different from home but in colour |
| Arms | harmony: ratio (after John Whitney) | how many arms the dots make; tense, none | coming home is not felt as things falling into place |
| Chase | time alone: free, but landing together | a figure they come to for the first beat of a bar | it looks as chaotic as Pursuit |
| Strands | line: parts moving as little as they need | where four strands lean | it is read as a chart, not felt |
| Canon | repeating: one figure passed round six | what is done to the figure: mirrored, larger, small and turned | nobody notices that they all do the same |
| Measure | counting: twice as long is twice as large | how far off square the squares rest | the beat is seen, but nothing seems to go anywhere |

Pursuit and Crossing, the scenes Chase and Rings come from, are the comparison.

## How to try them

1. Sound off, half a minute each. Tap a finger on the table with it. Is there one beat to tap?
2. Still without sound: point at when it comes home. The bar line where the hue returns is every eighth bar.
3. Sound on. Do they seem to be one thing?
4. Play it. Does what is touched feel like a part of the piece?

A guess that holds for 1 but not 2 has rhythm and no harmony, and the other way round; two that hold for different things can be put together.

## Measured, roughly

Each was filmed for sixteen beats, 30 pictures a second, and how much of the picture changed from one to the next compared with a steady pulse: 1 is all of it starting on that pulse, 0 is chance. Of the beat, its half and two beats, the best was: Strands 0.86, Canon 0.80, Arms 0.65, Measure 0.63, Chase 0.56, Rings 0.42; Crossing 0.27 and Pursuit 0.18, which keep no beat. Some other tempo fits Crossing and Pursuit better (0.44 and 0.34), and comes near for Measure (0.50) and Rings (0.32), so of the six those two show their beat least plainly. It says that movement is in time, not that it is felt to be. Chase had trails when it was filmed, since taken out as they hid its figures.

The whole picture's brightness never moved by a tenth within a sixth of a second. Flashing in a part of it was not measured.

## How it is made

The piece is lines of formulas (`web/scenes/lines.ts`) that any formula in the scene may read: `hue`, `tense`, `go`, `groundHit`, `middleGo`, `leadN`. Nothing was added to the engine or the library: chords, places and the figure are these scenes' own. A crowd (`web/scenes/crowd.ts`) may now say where it is seen apart from where it is moved to (`at`), which is how a chase that never stops can land on a beat.

`test/score.test.ts` holds the six to the same notes on the same beats, the chords to their bar lines, and the chase to its figure on the first beat of a bar.

## Not known

Whether any of it is felt: that is what they are for. None was heard, or tried on a real phone. The piece is 32 beats round and says nothing new after that. A touch adds a note and is not remembered; a scene that takes up what is played, as Downbeat does, comes after a guess has held.
