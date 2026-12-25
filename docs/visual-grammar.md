# A visual grammar from music

The owner's proposal: scenes that let forces decide everything read as chaos, because music is not built so. Notes, chords, progressions, meter and tempo are its building blocks; a picture needs blocks of its own, used the same way. The structure is shared: one score, read by what is heard and by what is seen.

Which block carries the feeling is not known. So there were first six scenes, each a guess, all playing **the same piece** (`web/scenes/score.ts`): 92 beats a minute, four chords of two bars (home, away, further, tense), three parts (ground, once a bar; middle, twice; lead, a figure said three times and then changed). Only the picture differs.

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

## What the owner found

Time held: the pictures were felt to be one with the music, "because the relationship to time was very apparent". The grammar did not: "I didn't get a feel for what was a note or what was a chord or what was a progression", each piece "very static in what was offered, even though musically it seemed to have progressed". So a picture that keeps time is not yet a grammar. The six change one thing's place and colour; nothing in them is made of anything else.

## Sculpt: an instrument, the picture first

What follows from it, in the owner's words: touches shape the picture, and its changes of state map to pleasing sound; from nothing, these constructs emerge from how it is played, "like playing an instrument"; and it is no guided experience, at most "events that emulate a user's interaction". `web/scenes/sculpt.ts`:

| Hands | What is seen | What is heard |
|---|---|---|
| a tap | a petal, as long as where it was touched | a note, as high as it is long |
| a drag | petals drawn out and in, each open one joined to the next | a tune |
| a hold, or three petals | a three-cornered shape in the middle, each corner pointing to its note round the clock | a chord, and its ground |
| holding on | the shape turns to another and leaves where it was, home the furthest out; the figure goes out of true | a progression |
| letting go | what was left closes up, the figure comes true | home, on the next half bar |
| a tap in the middle | what was made goes out round the rest; with nothing made it comes in again | a second part, an octave above |

- **Each is made of the one before**: notes joined are a tune, three are a chord, chords in turn a progression, a whole figure a part.
- **A chord's shape is its sound.** Corners are a twelfth of the way round a half tone, so minor is major mirrored, another root is the same shape turned, and a corner that stays is a note held over.
- **Nothing happens of itself.** Left alone it is a point of light, silent. No stages, no timers, nothing unlocked: the only thing that plays without a hand is a light that goes round once a bar and touches again what was touched.
- **Its rules are seen**: petals stand evenly (a beat), their lengths come to rings (a scale), those beside one another stay near (small steps).

**Sculpt, no rules** (`sculptFree`) is the same hands with none of them. Sixteen spells of the same careless playing on both, 30 seconds each, as notes and not as sound: on the beat's sixteenths 0.94 with and 0.45 without (1 is all of them; a touch is heard at once, so not all are); roughness between notes near one another 0.125 and 0.152. The first is a large difference, the second a small one, and neither says it is pleasing.

It fails if careless playing is no better to hear in one than in the other, or if someone who has played for a few minutes cannot say what makes a note, a chord and a way home.

## How to try the six

1. Sound off, half a minute each. Tap a finger on the table with it. Is there one beat to tap?
2. Still without sound: point at when it comes home. The bar line where the hue returns is every eighth bar.
3. Sound on. Do they seem to be one thing?
4. Play it. Does what is touched feel like a part of the piece?

A guess that holds for 1 but not 2 has rhythm and no harmony, and the other way round; two that hold for different things can be put together.

## Measured, roughly

Each was filmed for sixteen beats, 30 pictures a second, and how much of the picture changed from one to the next compared with a steady pulse: 1 is all of it starting on that pulse, 0 is chance. Of the beat, its half and two beats, the best was: Strands 0.86, Canon 0.80, Arms 0.65, Measure 0.63, Chase 0.56, Rings 0.42; Crossing 0.27 and Pursuit 0.18, which keep no beat. Some other tempo fits Crossing and Pursuit better (0.44 and 0.34), and comes near for Measure (0.50) and Rings (0.32), so of the six those two show their beat least plainly. It says that movement is in time, not that it is felt to be. Chase had trails when it was filmed, since taken out as they hid its figures.

## Flashing

Measured on the safe side of WCAG's limit: the share of any 341 by 256 pixels that flashes more than three times in some second, together or not; past 0.25 is past it. Twelve seconds left alone and twelve played hard, five taps a second at worst.

| Scene | Left alone | Played hard |
|---|---|---|
| Sculpt | 0 | 0.02 |
| Sculpt, no rules | 0 | 0.01 |
| **Rings** | **0.81** | **0.81** |
| Arms | 0.15 | **0.55** |
| Canon | 0 | **0.54** |
| Strands | 0 | **0.26** |
| Measure | 0.01 | 0.20 |
| Chase | 0.02 | 0.07 |
| **Crossing** (in the app) | **0.39** | **0.48** |
| Pursuit (in the app) | 0 | 0 |

**Rings is past it by itself**, and so is Crossing, which it was made from: their lines cross one another all over. Neither should be shown to others until it is slower or dimmer. Arms, Canon and Strands are past it only under five taps a second. An earlier note here said the whole picture's brightness never moved by a tenth; that was true and missed this.

## How it is made

The piece is lines of formulas (`web/scenes/lines.ts`) that any formula in the scene may read: `hue`, `tense`, `go`, `groundHit`, `middleGo`, `leadN`. Nothing was added to the engine or the library: chords, places and the figure are these scenes' own. A crowd (`web/scenes/crowd.ts`) may now say where it is seen apart from where it is moved to (`at`), which is how a chase that never stops can land on a beat.

`test/sculpt.test.ts` holds Sculpt to its table. `test/score.test.ts` holds the six to the same notes on the same beats, the chords to their bar lines, and the chase to its figure on the first beat of a bar.

## Not known

Whether any of it is felt: that is what they are for. The owner has played the six; Sculpt nobody has yet, and it was not heard as it was made. The piece is 32 beats round and says nothing new after that. A touch adds a note and is not remembered; a scene that takes up what is played, as Downbeat does, comes after a guess has held.
