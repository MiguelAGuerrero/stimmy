# A visual grammar from music

The owner's proposal: scenes that let forces decide everything read as chaos, because music is not built so. Notes, chords, progressions, meter and tempo are its building blocks; a picture needs blocks of its own, used the same way. The structure is shared: one score, read by what is heard and by what is seen.

Which block carries the feeling is not known. So there were first six scenes, each a guess, all playing **the same piece** (`web/scenes/score.ts`): 92 beats a minute, four chords of two bars (home, away, further, tense), three parts (ground, once a bar; middle, twice; lead, a figure said three times and then changed). Only the picture differs.

**Definitions, the statements being tested and which study bears on each** are kept in one running document, the owner's to change: https://claude.ai/artifact/1W39179pAiGU3RxFyMj7rg. Read it before a new study, name the statement the study tests and what would count against it, and write the result there. What follows here is how each was made.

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

## What the owner found of Sculpt

It makes "some interesting melodies", but by reading it: "I'm using my understanding of music notation to interact with this visual output, when in reality I should be playing with a visual output as its own instrument". Its elements only stand beside one another; "nothing with these elements is interacting with each other in a way that's expressive". What is wanted is few rules and what emerges of them, played well or badly, "visually pleasing first and foremost", and happening to be pleasing to hear; a melody still exact; and guardrails, if any, only on what a hand can leave, so that without them the same can be made.

## Overtone: one grammar, seen and heard

`web/scenes/overtone.ts`. A body of light has waves round its edge, 4 to 12 of them, and is heard as that overtone of one deep note. Nothing stands for anything: one number is both.

| Rule | Seen | Heard |
|---|---|---|
| a whole number of waves fits | a form at rest, its waves deep; between two, flat | an exact note; between, out of tune |
| two lie on one another | crests that meet, and a shape of so many points in the middle | the deep note between them, which neither has |
| how soon their patterns come round together | still, or shivering | sweet, or rough (`test/overtone.test.ts` holds one to the other) |
| a struck body sends its form out | what was played crosses what is | what fits it answers, when the wave gets there |
| kept pressed | deeper waves, and what fits it swells along | a held, brighter tone |

Its hues are its numbers' too: twice the waves is the same hue.

**Overtone, guided** is the same with guardrails: forms come to rest at whole waves, and lying on another, at one that fits; laid nearly on another, they lie on it. In **Overtone** all of that is the hand's to do. The test holds the two to the same bodies and the same notes for the same careful touches.

A check for what comes next, from the owner: music has different instruments, of one grammar, that together make a new sound. A picture's would be the same form in another character: the shape of its edge (a wave's shape is its tone), how it comes and goes, its substance. Overtone leaves these free and has one instrument.

It fails if two forms that belong together cannot be found with the sound off, or if what is found is no better to hear.

## What the owner found of Overtone

"Just having different objects in a scene doesn't produce visual harmony": it is their relations that do. And it is self-contained: "its visual outputs can[not] be layered across different types of compositions", where instruments always can be. What was agreed in talking it through, as working ideas and no design:

- **Qualities are the vocabulary, relations the grammar.** A sight always has shape and colour, as a sound has pitch and loudness; what an instrument allows of time and of recognition is what makes it that one.
- **Time is the bridge.** Pitch is pulses too fast to count, so a fifth is three against two at a speed the eye can follow.
- **Two kinds of relation**: within one frame, as a chord, and from frame to frame, as a progression.
- **Layers agree in something and differ in something**: alike in all they merge, in nothing they are clutter.

## Weave: harmony in what they share

`web/scenes/weave.ts`. Overtone's rules are in its bodies, each reading the others', so nothing of another kind could join. In Weave two instruments, ripples and threads, are written with no line that reads both. What they share is a medium, which does three things for whatever is in it: carries every pattern's lines as fast, adds their light, and keeps for a while the places where that comes to more than one line's.

| | Ripples: a tap | Threads: a pull |
|---|---|---|
| note | how close the lines are, pulled in or out | the same |
| loud | how bright | the same |
| tone | pulled round the heart, a circle comes to a star, and brighter | a net opens, and brighter |
| time | heard as touched, spread from the point, fade slowly | heard as let go, there at once, fade sooner |

A crossing of the two, both going as fast, always goes along one curve (a parabola about the ripples' heart, or of two ripples a hyperbola). How many such curves there are is the ratio of the spacings: one a line for a unison, two for an octave, three for a fifth, and for a pair that does not fit so many that they run into grey. `test/weave.test.ts` holds both: that neither instrument reads the other, and that a tritone has more curves than a fifth.

**First simulated**, to see whether adding alone would do. It would not: with light only added, a unison stood out and an octave a little, and a fifth no more than a tritone. It is the keeping of the crossings that shows the rest.

**Where it does not hold.** A half tone, the roughest to hear, is not the roughest to see: its curves are few and clean, and only slide. So near a unison, being out of tune is seen as moving, not as disorder. And the curves count the ratio, not how sweet it is: a third is more tangled than a fifth, but a wide spacing looks calmer than a close one whatever the ratio.

**Three at once tangle.** Ripples laid on ripples and threads over both fill in, a major chord as much as any: the figures of each two cross one another. Kept apart, so that each ripples draw their own with the threads, they stay clear.

**Weave, played** (`web/scenes/weave-played.ts`) is a minute of it by itself, for what it can come to: a tune, a turn of chords (C, F, G, C), their tone, and all three brought home to one spacing. It is gestures written as data and given to the scene as a finger's are (`web/performed.ts`), so nothing in it is out of a person's reach, and a touch takes it over. Any scene of a session may come with one (`performance`).

It fails if, with the sound off, a pull cannot be stopped where the figure clears, or if where it clears is no better to hear; or if the two cannot be told apart once laid over one another.

## Reed: the limits are the instrument

`web/scenes/reed.ts`. The owner found something expressive in Weave and could not trace it: a finger changed where, how close, how sharp and how bright, and all of it met. They set a flute beside it, whose hand does little, in steps, and hears a small and definite difference; and saw that a canvas has no tube of its own, so the limits placed in the model are what makes an instrument.

| The hand says | The picture answers | Never changes |
|---|---|---|
| whether it sounds: down or up | a band leaves the middle for as long as it does | its place, its shape, its colour, its loudness |
| which of eight notes: how high the finger is | how far round the shape is turned, 10 degrees a semitone | how fast what was played goes out |

The shape has three lobes, so an octave, a third of a turn, lies on itself again. As all of it goes out as fast, how far out is how long ago. The rest follows, with no line for it: an even beat is even bands, one note repeated lies in itself, a scale is a spiral, a chord played a note at a time a star, and a tune come round again the same figure again.

**Where it does not hold.** How far two notes are turned apart is how far apart they are, not how sweet they sound together: a tritone is furthest from lying on the note below, but a fifth is nearly as far. It has one note at a time, so harmony is only what is left on the canvas from before. And its eight marks at the side are nearer to a keyboard than to a picture.

**Reed, played** (`web/scenes/reed-played.ts`): the first two lines of the Ode to Joy, nearly all steps and nearly alike.

It fails if a person cannot say, after a minute, what a finger moved up will do before it does it; or cannot tell, with the sound off, a steady rhythm from an uneven one.

## A form with range (a study, not a scene)

`docs/mockups/form-study.html`. The owner found Reed clear and without range, Weave with range and neither clear nor good to look at, and asked for the rules and limits first, with neither sound nor gestures. So Reed's form alone: a soft triangle, the same again inside it, 24 deep, and one limit: **no line crosses the one round it; at the most they touch**. Weave's disorder was lines crossing.

| Signal | What it changes |
|---|---|
| twist, either way | how far each is turned in the one round it, as a share of the turn at which they touch |
| open | how much smaller each is than the one round it |
| edge | round to pointed |
| weight | how much of the room between two is line |

- **Degrees**: twist is how near to touching. Even spacing is rest, crowded lines are tense, and as they crowd they warm in colour, which is worked out and not a signal.
- **Direction**: the way it winds is the way it has to unwind.
- **They lean on one another**: how far it can turn is worked out from how open and how pointed it is, so the same twist is a different turn in each.
- **Time is in it**: a change enters at the middle and goes outward, 0.11 s a line, so a still picture holds the last two and a half seconds.

Asked what looks harmonious to them, the owner said a mandala, balanced by design, and fractals. So the same form and rules are built up three more ways, moved by the same phrase: **Mandala**, six about a middle, each wound against its neighbours; **Fractal**, cut in four over and over; **Both**. A first mandala, of loose shapes in rings, was thrown away: it was well ordered and formed nothing. In this one the six are separate at rest, and as they wind and sharpen their edges meet and curves run from one through the next, a figure none has alone. That is the nearest so far to harmony between parts, and its degrees are the same as the one form's.

Measured of the nested one, over its phrase and at the ends of every signal: no line crosses. Not answered: harmony between two forms, and whether what a line has to do with the next is felt as harmony at all.

## Good and bad on one symmetry (a study, not a scene)

`docs/mockups/mandala-levers.html`. The owner: the symmetry is fixed, and what is laid on it, shapes, lines and colours, makes a good mandala or a bad one; an instrument gives a class of pictures that differ by degrees, whose good can be told from its bad. So the symmetry never changes there, and seven levers do, each from loose to held: **proportion** (rings grow by one share), **fit** (petals rise in the gaps before them and fill their room), **family** (one petal shape), **lead** (one ring heavier and brighter), **quiet** (plain rings between worked ones), **colour** (two hues, light in the middle), **time** (rings open in turn on one beat). Pairs differ in one lever and are picked before it is said which is which; then five steps with all of them together, and a slider for each.

Which end is good is a guess of ours, and the picking is there to find it wrong. Seen as it was made: all loose is plainly worse than all held; of one at a time, proportion, fit and colour are plainest, family and lead leave a picture some may like better loose, and quiet is slight. So a lever by itself may matter less than how many are held at once.

## A mandala instrument (a study, not a scene)

`docs/mockups/mandala-instrument.html`. The owner found the mandalas before it static: no way to say the shapes, the symmetry, the placing, the colours or the proportions, where what is interesting is how inputs act on one another. So: one shape, repeated round a middle, in rings, each the one outside it made smaller, and one rule for what they make together: **where shapes lie over one another there is a new shape, coloured by how many lie there**.

Twelve inputs: repeats, rings, step (how far each ring is turned from the last); width, point and lean of the shape; reach (how far in it goes, past the middle at its least) and growth (how much smaller each ring is); hue, spread, cut (overlaps build up light, or are light and dark by turns) and line. Few have an effect of their own only: width says nothing of how things meet until there are repeats enough, nor growth until shapes reach the next ring, and one step is a gap to rise in, a line or a spiral by the rest. Two are shown crossed, 25 at a time.

Twelve types of it, each unlike the rest, go into one another without a jump, but for the repeats, which fade from a number to the next. Set at random it is mostly good to look at, and where it is not it is sparse, or full of shapes pressed to one light mass in the middle: many repeats, wide, with overlaps built up.

## An ensemble (a study, not a scene)

`docs/mockups/ensemble.html`. The owner: each of these is one instrument, and visual harmony comes as instruments are stacked and played together. So three that are nothing alike in how they are made, each seen alone and then together, in a silent piece of 64 beats:

| Instrument | Its part | What it is |
|---|---|---|
| Bands | ground | across all of it, with no middle, slow |
| Thread | lead | a line and its reflection, crossing on each beat, a note how far apart they go between |
| Mandala | chords | one shape round a middle; a chord a stance of its shape, and a hue |

None is written with a word of the others. One medium holds them, and has the one rule the mandala has within itself: what lies over what is another colour. What they may share is said outside them, each with a switch: one **beat**, one set of **colours**, one **proportion** (a ring to the next, one band's edge to the next, how far apart the thread goes, and a beat of the thread as long as the mandala is from middle to edge).

Seen as it was made: with none shared the same three look laid on one another by chance, and shared they look one picture. Colours do most of that in a still, proportion next, so that on a beat the thread crosses at the mandala's middle and its edges; the beat can only be seen moving. A first thread, one line going from height to height, looked like a chart, and was thrown away. Whether a picture none of them has alone comes of it is for the owner to say, as is whether any two would do as well.

### What the owner found of it

"There's no harmony between these three, and two of them lack real expressive range": Bands and Thread. Sharing a beat, colors and proportions was matching, not harmony. Then: "Layering still is probably the point to refine. A visual output stands in frame 1."

## Ways to layer (studies, not scenes)

`docs/mockups/ways-to-layer.html`: the same two mandalas in 21 stills, one thing about how they are laid together changed at a time, for four pairs. By eye, as they were made, and still for the owner to judge:

- What decides it is **light against dark**. Two quiet voices and an overlap much lighter than either read as one picture, even in one hue. All three equally light, it comes apart into pieces.
- A plain front and back loses a voice, and see-through dulls both. An overlap with a **color of its own** keeps both and adds a third figure.
- Drawn over and under by turns, filled petals were only cut up; it was left out.
- Fine beside coarse works to about twice as many petals; at four times it is texture.

`docs/mockups/two-mandalas.html`: six pairs, each lined up, turned a little, and with counts that do not divide. Lined up, what is between them is a figure as balanced as they are. Turned, it leans one way: the clearest pull there is. With counts that do not divide (7 on 12) it is lopsided, not a clash. A size off by a twentieth is hardly seen.

**What appears lasts.** A shape between is known by which petals of each it lies in. Turning the second mandala 7.5 degrees, 93% or more of the yellow (by area) was still in shapes of the same petals for five of six pairs, and half for the sixth; from 0.9 to 1.1 times the size, 92% or more for all six. A new count changes which petals there are, and so all of them. `docs/mockups/shapes-between.html` uses that: a yellow shape struck, on the beat or by a finger, makes its petals in both mandalas answer. Set aside until a still holds by layering alone.

`docs/mockups/bands-and-thread.html`: the two made again. Neither could overlap itself, so there was little either could become; now each does, by the mandala's rule (light and dark by turns), twelve types of each. They have not been put with the mandala again.

## The note is a turn (a study, not a scene)

After a violin: the shape is the instrument, how far it is turned is the note, and how it moves is the bow (proposed to the owner, not yet answered). Turned by a whole petal it is itself again, an octave, here cut in twelve. `docs/mockups/intervals.html`: one voice holds and the other goes up a step at a time, nothing else changed, for five pairs of shapes with as many petals each.

By eye: 0, 6 and 12 are settled, the only ones that are the same left and right. 1 and 2 (and 11 and 10) are the tense ones, all thin edges, nearly together and not. 3 to 5 lean. Two things are not as in music. Halfway is at rest, where a tritone is not. And a step up and a step down are one picture mirrored, so there are seven looks and not twelve. The turn alone gives rest, tension and leaning, and no richer kinds of interval.

## Lining up (a study, not a scene)

The owner, of the row of turns: "harmonics is the alignment of visual properties on a scale. In this case, aligning purely one-to-one in shape is the payoff from anticipation, which is developed through motion."

`docs/mockups/lining-up.html`: one silent phrase of 26 beats. The two begin as one, so that home is known. Blue leaves in turn, size and width, each on steps of its own, and comes back in one after another, each begun before the one before it is done. Three endings differ only in the turn from the sixteenth beat: it arrives, it waits a bar and arrives, or it stops one step short. It plays once and stops, since beginning again would show home.

One-to-one is unison, the end of the scale: nothing is left of two voices. Lined up in some properties and not in others is where they can be in harmony and still be two. Not tried here.

## A scale for each property (a study, not a scene)

The owner asked for a study of each property alone, and a scale made from them. `docs/mockups/scales.html`: turn, color, size, stretch and distance, for two shapes of six petals. The first four were measured: how much of the picture is thin pieces, as the two come apart. (The share a square of each of four sizes does not fit in, 320 points across. It depends on those sizes, and is a stand-in for how it looks, not a measure of what is felt.) Turn, size and distance were also run for eight petals, five petals and a third shape, and had the same form.

- **The most broken is right beside the same**: about a tenth off in size or stretch, an eighth to a sixth of a petal in turn, a tenth of the radius in distance. In music the roughest interval is also beside unison.
- Past it, it calms, and there are places where other edges meet. Turn has the clearest, halfway. Size has one near 0.44 for both shapes. Distance has some, at other places for each shape. Stretch hardly has any: a poor scale.
- That gives five steps: **same, close, crossing, meeting, apart**. Turn has four, since it comes round.
- Color has no edges to count and is by eye only. Near hues belong together and opposite ones divide. Nothing jars beside the same, so it is a scale of near and far, not of rest and tension.

The owner's reading: in the mandala, harmony comes from angle and color; how to shape one, and its range of expression, is not found; mixing instruments is the design work; and instruments need **a shared vocabulary that they can all target**. The medium is pixels, and the grammar is the arrangements of them that carry meaning.

## Two instruments on the same steps (a study, not a scene)

`docs/mockups/two-instruments.html`: the five steps of the scales, tried with bands against a mandala rather than two mandalas. They carry over only in part.

- **Two instruments that share no shape have no "same".** The nearest is fitted: the bands along the mandala's own lines.
- **Angle carries over.** Fitted is the calmest, and it grows less settled the further it tilts, with no sharp clash just beside it.
- **Color carries over**, by eye, as near and far.
- **Size does not.** Bands just off a petal's edge are hardly seen to be off.
- The bands mostly cut the mandala up; they make no third figure as two mandalas do. What an ensemble can share so far is angle and color.

## How far a shape bends (a study, not a scene)

`docs/mockups/how-far-it-bends.html`: one mandala on a pad, how wide its petals are across, how far from the center they begin up. Its overlaps come and go at lines on the pad. Between two lines is a guess at one voice's range, and a line at where another voice begins. It is told by the most petals over one another anywhere, which is rough: a thin star whose petals only cross at the center counts with the full ones.

## What holds still (a study, not a scene)

The owner, of Lining up: "in between frames, there's always one consistent thing for the eye to latch onto... I didn't feel any sense of brokenness from the transition period, because I recognized that they were the same size and had the same shape."

So how broken a frame is (the scales, above) says something of stills and does not say where tension is as things move. The scales' "just off" is to be read that way only. The guess in its place: what holds still is what the rest is heard against, as a key is, and tension is how far what moves has still to go.

Then the owner found the clearest tension in **stretch**, which the measure of the scales had called weak: "you change not only the shape, the individual shapes of the pattern, but the visual box that you try to identify the mandala in... my mind is trying to understand quickly what's going on." So a mandala is known by at least two things, its petals and its outline, and a change that leaves one alone is followed, while one that takes both is not. (A stretch also ends the even turn from petal to petal, a third thing that may count.) Tension is then how much of what a figure is known by is changing at once, and rest is knowing it again.

`docs/mockups/what-holds-still.html` tests it: stretch, its petals alone, its outline alone, turn, size, color and place each move or hold, gliding or jumping, together or each at its own pace.

Of size the owner said the same: "individual shapes come into view that aren't represented elsewhere in the canvas. And there's multiple things that have changed as a result of one parameter changing." Counted (pieces told apart by color, area and widths, two mandalas, 21 steps each): the kinds of piece go from 5 to 16 as one shrinks, and settle back to about 8 as it comes clear of the other. But a turn makes as many, 5 to 17, and did not feel broken. So new shapes are not enough by themselves to tell the two apart. The page has a switch for it: with one mandala laid in front there are no new colors between them, and what is left is the change itself.

## Fit, inside symmetry (a hypothesis, from the owner's observations)

Of a small mandala inside a large one: "the yellow doesn't quite align in scale with its containing shape, which is the purple... It broke the pattern I was holding in my head." And: "it's still visually pleasing to look at because there is a sense of symmetry still there, but now there's tension."

So tension is in how a shape made by the mixing relates to the one that contains it, not in how chopped up the whole is, and symmetry is what keeps it pleasing. A guess from that: release is the made shape coming to fit, and losing the symmetry is noise rather than more tension. These are observations to refine a hypothesis with, not faults to fix. `docs/mockups/fit-and-symmetry.html` is a sketch of the four cases (fits or not, symmetric or not), not shown to the owner.

**Over time.** The owner, next: the frame alone "would feel a little off because it would be imbalanced. However, the balance comes from the pattern I held in my head as I transformed the mandala. I held a model of change that matched my expectations. This is the time lever." Watching gives the same expectation as doing. A stretch that always came back was "somewhat pleasing, but not fulfilling" as true symmetry is. So harmony "is alignment within some dimension of visual perception, whether that be through memory... or something within the composition itself. But there's always a relationship."

What may follow, not tried: what instruments share is relationships (returning together, one fitting in another) rather than properties. Open: whether the return pleased, or the symmetry it returned to, since the stretch's rest was both.

## Return or symmetry (a study, not a scene)

`docs/mockups/return-or-symmetry.html`: the open question above. Six ways to move, each for stretch, size and turn, told by letter until revealed: A regular, never lines up; B irregular, lines up; C both; D regular, and lines up only at the end; E neither; F regular and lining up, then stops short. Lined up is symmetric (stretch), its tips on the larger one's crossings (size), or the same angle (turn).

What the hypothesis expects, written before the owner tried it: C pleases most of the four that go on, E least. If A pleases, regular return is harmony by itself, in memory. If B pleases more than A, symmetry counts for more. D should fulfil most of all, and F leave something owed. If stretch, size and turn come out in different orders, it is about the property and not a principle.

## Mixing by relationship (a study, not a scene)

The owner: "see how different instruments composite and mix together, given this idea of visual harmonics... Where there is some relationship that establishes a way to get satisfaction and a way to discern tension from balance, anticipation from release, and dissonance with congruency."

`docs/mockups/mixing-by-relationship.html`: a flower, a ring and a braid, which share no shape and no property, in pairs or all three. What they share is a rest at which they touch: the flower's tips, the ring's edge, the top of the braid's middle eye. Each does one thing, grows and shrinks in its own way. Five cases by letter: A apart, and meet; B nothing to do with each other; C apart and meeting, then one is late; D as one; E one answers another.

- **Congruent or dissonant** is whether they touch. Where two overlap is gold, so at rest the gold is whole petals, tips or a ring, and off it petals stick out and the gold is cut.
- **Balance or tension** is how far they are from touching.
- **Anticipation and release** need both time and a rest known already: C, once three meetings have taught it.
- B holds the same instruments and colors with no meeting, so if it pleases as much, the relationship is not what does it.

As stills, by eye, these mix far better than bands over a mandala: at rest each pair reads as one thing. Whether that is the shared rest or only better shapes is not known.

## Peaks (a study, not a scene)

The owner: "what are the extremes on these transformations, and what sort of states are observed when I get that feeling of satisfaction. My intuition is telling me that to look at this is peak alignment and oscillations."

`docs/mockups/peaks.html`: the mixes above, with the moment each instrument turns known from its path. A button marks what felt good. The marks are counted by what was turning just before (0.6 s, for a finger to answer), beside how many there would be if they were made at any time at all.

What the paths say by themselves, before any mark: peaks line up all the time in A, C, D and E and almost never in B. So lined-up peaks tell related from unrelated. They do not tell tension from release: in A the peaks line up at both ends, furthest apart and touching, and only half are meetings. The guess to test is that satisfaction is a peak that lines up **and** touches; if marks fall as much on the far ends, lined-up peaks are enough.

For trial and error (the owner: "navigate each frame by frame based on the inputs into the functions where I change delta time") time can be scrubbed, by a slider or by dragging the plot, or stepped by a Δt that is picked, with what each instrument is given at that moment. A mark made on a held frame counts for that frame alone.

**The owner's first 20 marks do not support the guess.** All turning or resting and touching: 1, where chance gives 0.9; so but apart: 2 against 1.0; one turning as others move: 2 against 3.2; nothing turning: 15 against 14.9. So neither peaks that line up, nor those that touch, were marked more than any other time. Worked back from the chance column (if all were of pairs): 14 to 18 of them were made on held frames, and 7 to 13 on B, the mix with no relationship. A held frame has no return in it, so this says little yet of time, and says that stills which please are found outside the shared rest. The page now shows the frames marked, and tells them also by whether the instruments were closing in and how far apart they were. Those tellings were added after the marks, so they can suggest and not prove.

Export (the owner: "a clear export to capture the state of each capture"): each capture with its picture, mix, case and time, each instrument's value, size, speed and way, how long since its last peak and to its next, how far apart they are and whether closing in, and how it was marked. As one picture, as data, as text, or sent to where Claude can read it (the page's own store, its owner's alone).

**29 captures, 12 playing and 17 on held frames, and the two differ.** The owner: "the experience I had scrubbing and seeing the moment to moment felt different from seeing the animation."

- **Playing, the guess holds so far.** 6 of the 12 fell as all turned or rested and touched, where chance gives 1.6 (p about 0.001). All six were of the nine in mixes with a relationship, and came 0.05 to 0.23 s after the meeting began, sooner than an eye and a finger usually answer: they were probably expected. Of the three left in those mixes one fell on the furthest turn (0.06 s after) and two on the way back.
- **Held, it does not.** None of 17 fell on a meeting, and 13 were far apart, where chance gives 8.1. 13 were on the way back together, where chance gives 6.8. Most, by eye, are one thing whole inside another, or a corner on an edge the rest was not made for: two of ring and braid lie either side of where the braid's corners meet the ring's outer edge. Edges meeting in general is not shown (9 of 15 against 5.8, p 0.07).

So there may be two harmonies: arriving, in time, and composition, in the frame. Limits: one person who knew the guess, few marks, the plot perhaps in view, and the window of 0.25 s seen only after.

The owner: "compositionally, the flower and braid didn't really resonate so much with me." It has 2 of the marks, none held; ring and braid 10 held, flower and ring 3, all three 4. A guess, not tried: two mix as far as the parts of one each have a counterpart in the other. Six tips meet the ring; two meet the braid and four point at nothing. A ring, having no direction, may join two that do not fit alone.

## Direction and arrival (a hypothesis)

The owner, of why the flower and the braid did not mix: "following curves or objects that indicate direction throughout a composition guides the eye, and if it guides it to a place that rewards anticipation, there's some satisfaction in that, or resolves to something meaningful... in traditional compositions there's a focal point and the composition seeks to make that focal point emphasized."

So the two harmonies of "Peaks" may be one: direction, anticipation, arrival. As things move, the shape travels and arrives at a meeting; in a still, the eye does and arrives at a focal point. What instruments share would then be two things each has: where it points, and where it receives. Two mix as one points to where the other receives; tension is pointing at what is not reached; a focal point is where several point.

What is known of the eye: points where lines converge draw it (https://arxiv.org/pdf/1512.01722, 10 and 14 people); a painting's composition holds for which parts are looked at and not for their order (https://pmc.ncbi.nlm.nih.gov/articles/PMC7963460/, 65 people); photographs with leading lines were liked more with their subject than with it taken out (https://pmc.ncbi.nlm.nih.gov/articles/PMC11763225/, 34 people, none without the lines, so not of the lines themselves).

Not tried yet: the same instruments pointing at nothing, at each other, and at one place.

## Direction and arrival, tried, and a beat

The owner: following curves, or things that show a direction, guides the eye, and
where it is led somewhere that rewards the wait there is satisfaction.
`docs/mockups/direction-and-arrival.html` tests it: nine leaves and a ring, in
three layouts, each made three ways. Within a layout the leaves have the same
shape, color and place, and only the way they are turned differs: past
everything, each at the tail of the next, or all at the ring. The nine pictures
come one at a time, mixed and unnamed. Each is a still first, where a tap says
where the eye came to rest, and then moves: each leaf reaches as far as what it
points at, and all arrive at once. The end compares how far the taps were from
the ring, how far they moved when only direction changed, and what felt good
still, moving and on the beat. Two things are not held equal: where they point
at nothing some reach less far, for want of room, and all at one ring is also the
most regular of the three.

The owner then asked for a beat, an addition to the smooth motion and not in its
place, that can be aimed at any property, as pulses are in the app. It is in that
page (reach, size, turn, width, light) and in `docs/mockups/peaks.html` (size,
turn, width, light, over the mixes' own motion). Each beat is a pulse, there at
once and fading, or a step, one of four up and four down, with a tempo, a
strength and a length (a share of the beat). With nothing on the beat both pages
move as before. In Peaks the beat moves all the instruments alike, so how far
apart they are, and what is counted from it, stays the relationship's own. What
the beat was set to is kept with each mark. A tap is asked for rather than the
eye followed, and one person who knows the guess is not proof.

## What an instrument is, and a score

On Direction and arrival the owner found that only the leaves pointing at the
ring came near to feeling congruent, and that the ring, not answering, felt out
of balance. Anticipation, squash and stretch and the rest of animation's
principles were named, and set aside: space is to be understood first. Then, the
two of us thinking aloud, none of it tested:

- Negative space belongs to the composition. An instrument divides the canvas,
  and both parts have weight; a radial design is one way to balance, not the way.
- The principle being looked for: nothing in the picture is left over.
- Rules alone produce nothing. An instrument is what makes a mark, with the few
  rules it cannot break; a rule the player could break is technique. So harmony
  is the player's to reach, not the tool's to give.
- The app is a workshop of instruments, a scene each, which is why playing it is
  opaque. The same gestures everywhere say how it is played and not what is
  played: for a score the scenes need steps in common. When, how long and how
  strong they have; which note they do not.

The owner: "let's develop a score, and try to interpret it".
`docs/mockups/score.html`: a note says how far from home (five steps), when, how
long and how strong, and nothing of how it looks. Three unlike instruments play
it: an edge that bends, its halves always equal; bars that slide; rings that
leave their center. The score is written by touch. In Match an instrument plays
one of four scores with the same times, strengths and steps in another order, so
only the steps can tell them apart; 3 of 12 are right by chance. The steps are
even in how far things go, not measured as even to the eye. If the four can be
told on all three, the steps are a scale in common.

## Where they meet

The owner: "apply principles of alignment across these three otherwise separate
components, see if we can compute where they meet visually or over time, and
allow this to be the serving hypothesis for limits and range of expression", all
movement eased. Distilled: an instrument's notes are not chosen but found, where
it lines up with the others. Those places are its limits and its range; moving
between them is tension, and arriving together is harmony. (Sethares computes a
scale from a sound's own partials in the same way.)

`docs/mockups/where-they-meet.html` lays the three of the score over one another.
How much two line up is how long their outlines run along each other, within
about two pixels and in the same direction. That is worked out for every pair of
positions, and each instrument's stops are the tops of its curve with the others
where they are. With the others at home, home among them: the edge has five (0,
0.75, 1.3, 2.75, 3.3 of 4), the bars five (0, 0.95, 1.85, 2.8, 3.75), the rings
three (0, 2, 3). They are unevenly spaced, and the bars' and the rings' move as
the other moves, so what one can play depends on the rest, as in a chord. The edge
and the rings hardly meet at all. The bars and the rings always line up somewhat,
arcs along flat sides, and their tops are low over that.

One phrase is played two ways, A and B, eased throughout: stopping at meetings
(1.05 to 1.17 on the measure) and each instrument stopping 0.35 to one side
(0.54 to 0.69), with the same order and times. Whether the eye tells them apart,
and likes one, is what is asked. The measure is ours and counts outlines only: not
fit, centers, weight or negative space.

## Ways to mix (step 512)

`docs/mockups/mixed.html`, for statement 16 of the definitions: the same instruments playing the same score can feel harmonious under one mixing model and not under another. An instrument is now a tool that transforms the state of a canvas by a rule it never breaks; each in an ensemble has a canvas of its own, and mixing makes them one picture. **Discs** allows only circles, each touching another at one point; **Bars** only bars of one lean, each gap as wide as a bar. They play one instant, a chord, twice: with every disc's edges on a bar's, and with the places transposed (x for y), the same sizes, every edge missing by about a quarter of a bar (47% of the discs over bars against 51%). Each is covered, blended, cut and joined: eight stills, one of each chord again to see if the answer holds, in a random order, called Harmony, Some or None. Meet, where the mix moves shapes until they line up, is left out, since it only turns the second chord into the first.

The owner's answers, before Reveal:

| Mix | Lined up | Just missing |
|---|---|---|
| Cover | Harmony | None |
| Blend | Harmony | Some |
| Cut | Harmony | Some, Some |
| Join | Some, Some | Harmony |

Where edges can be seen, lining up decides; the overlap showing softens a miss from None to Some; joined, the order turns round. Both repeats agreed. One person, each picture once or twice, and they knew lining up was in question.

Five agents (two Opus, two Sonnet, one Haiku) then judged the same ten, each in its own order, told what harmony means but not the statement or the owner's answers. How many said Harmony:

| Mix | Lined up | Just missing |
|---|---|---|
| Cover | 4 of 5 | 1 |
| Blend | 5 | 1 |
| Cut | 4 | 0 |
| Join | 1 | 0 |

Four of the five said by themselves that the discs' edges landing on the bars' decided it. Both answers of Harmony for the chord that misses are Haiku's, which took it for the other. The turn-round under Join is the owner's alone. Agents are not people, and may prize an exact fit more.

## Tuning (step 513)

`docs/mockups/tuning.html`, for statement 17: instruments tuned to one another feel more harmonious than untuned ones, even when played loosely. The owner's idea: an instrument's settings shaped before playing so that several play well together, each keeping its rule. Discs and Bars again, always blended, in two chords. Tuned, the discs are 4, 3 and 2 bars across; untuned, a tenth smaller (one chord) or larger (the other), so they keep to each other but not to the bars. Careful, as many edges as can be are on a bar's: six of six tuned, three of six untuned. Loose, none is, and each misses by the same 0.3, 0.35 and 0.4 of a bar tuned or untuned, so only the sizes differ. The bars run past the discs, so their ends are not part of it. The owner puts the turn-round under Join in Ways to mix down to natural variance: one odd answer counts only if it comes back across studies.

The owner's answers, before Reveal:

| | Careful | Loose |
|---|---|---|
| Tuned | Harmony, Harmony | Some, Some, Some |
| Untuned | Harmony, Harmony | Some, Some, None (one picture was given both) |

How they are played decides it, and tuning hardly counts by itself, against statement 17 (sizes only, a tenth out). Untuned and careful was Harmony with one edge of each disc on a bar and the other 0.2 to 0.4 of a bar off: one place each may be enough (statement 18, not yet tested by itself).

## Fit and balance (step 514)

The owner found that in Tuning the way the discs travel mattered, and that some had balance in how they "clipped out and produced more shapes", and asked for finer answers over principles rather than all or nothing. `docs/mockups/fit-and-balance.html` changes three things, each by itself, over the same three discs and four bars, blended: **anchored** (each disc one edge on a bar's and 0.4 of a bar off at the other) or not (0.2 off at both, as much in all); **balanced** (past the bars by as much on the left as on the right) or lopsided (the same discs moved by one bar, so the fit is the same); **climbing** or falling (upside down). Eight pictures and one of them again, each rated in five steps for Harmony, Fit, Balance and Flow. Statements 18, 19 and 20.

What the owner said, Harmony out of 5 on average: balanced 3.5, lopsided 2.0; climbing 3.0, falling 2.5; anchored 2.5, not anchored 3.0. The picture seen twice was rated the same but for one step of Flow. The comparison of anchored with not is not a fair one: the anchored discs also stood out past the bars by twice as much (0.4 of a bar a side, against 0.2), so one edge a disc is not ruled out. Seen afterwards, over the three studies: all the discs together reached exactly as far as the bars, left and right, in every picture called Harmony but the joined one, and here the less they stood out the higher the rating. Balance and span changed together here, so which it is is not known. The owner added that the bars never varied with the discs, so some imbalance was built in: a poor pair of instruments, not to be read as a rule for all; and that the same instruments in motion may answer differently.

## One span (step 515)

The first of these to be played rather than judged: `docs/mockups/span.html`. Two instruments, each with a rule of its own that can be turned off to compare. **Discs fit bars**: the discs together reach exactly from the bars' left edge to their right. The finger always has its way with the disc it holds; the disc nearest an end left empty goes to it, a disc pushed to an end shrinks, and one alone fills the span. **Bars fit discs**, from the owner's remark: each bar ends, up and down, where the discs over it end, and is whole where there are none. A tap puts a disc, a drag moves one, a drag of its edge sizes it. What would count against it: compositions made with the rules on are liked no more than those made with them off, or playing does not get better with practice.

The owner found "some harmony when these two visual instruments are tuned together", and argued that it is one instrument all the same: one input, and a rule that is a composite of the two. So its harmony is what its rule guarantees, and says nothing yet of an ensemble.

## One score, two players (step 516)

The owner: what would happen if they both play the score? `docs/mockups/duet.html`: eight steps of three notes, each note roughly where across, how high and how large. The discs give each note a disc, and the outermost two reach the ends; the bars never move, and each reaches over the notes it is under. Each has the score, the span and the beat before it plays, and nothing of the other; they move differently between steps (the discs glide, the bars wait and then go) and are blended. Beside it, by letter until revealed: bars that follow the discs (one instrument, as in One span), and bars that play another score of the same notes, upside down and four steps on. Rated for harmony in five steps, and for whether one or two are playing.

The statement (22): two instruments that never see each other are in harmony when they play one score in one tuning. Against it: the same score is rated no higher than different ones, or well below the bars that follow. On the beat the same score puts the bars' ends 0.15 of a bar from where following would, and different ones 1.6, so the two that play one score differ from the composite mostly in how they move. That they fit is partly the score's doing, since both read its sizes in the same way: it is a duet in unison, the easiest case.

## Chords (step 517)

The owner: that the discs and bars "actually can harmonize is proof that something is working. And that's composition. You're finding the right notes to play in the order in which to play them." Tuning bears it out: the same two instruments, with nothing correcting them, were Harmony in every picture placed with care and in none placed loosely. So an instrument makes harmony possible, and need not guarantee it.

`docs/mockups/chords.html`, a page to compose on: discs and bars placed by hand, free or on half steps, up to ten chords kept in an order, played round and round, or played shuffled to compare. **Align** is the aligner, asked for and never by itself. It takes the chord there is and gives the nearest its model allows: each disc's sides on the nearest sides of bars, its size to the nearest step, and each bar ending where the discs over it end. Done again it changes nothing.

It is where the owner's two philosophies meet. "A model and computation fed into the virtual canvas to produce shape": either way a state goes in, a model computes, shape comes out. A made canvas is played by a person putting in the next state; a seeded one is given its own output until nothing changes. Here the hand draws the seed, one step of the aligner reaches the state it seeks, and the hand goes on from there.

Statement 23, order matters: the same chords feel different in another order. Against it: Shuffled is liked as much as Play. Statement 24: harmonies can be found by hand. Against it: the chords kept are mostly those that were aligned.

## Brush to mandala (step 518)

The owner: a brush is a visual instrument, "it takes coordinates and applies a pixel arrangement at that position"; meaning comes from the principles of design, features that can be identified, to be listed and used to say what a picture offers and by how much, never how good it is (the list, 18 of them, is in the running document); and do instruments help to make meaningful designs? "If you can solve a brush, you can solve a mandala."

`docs/mockups/brush-to-mandala.html`. **Compare**: two sets of strokes drawn with care, and two random ones of as many strokes, as long, as wide and of the same colors, each by a plain brush and by a mandala tool of eight copies, mirrored; rated by letter for how meaningful, in five steps. The random ones are the first two seeds tried, not chosen. **Draw**: one brush, and how many times it is copied round the middle, from 1, the brush, to 12, the same strokes drawn again as it changes.

Statement 25: a mandala tool makes strokes more meaningful, whoever made them. Against it: the mandalas are rated no higher than the brush. Statement 26: meaning needs the player too. Against it: random strokes in the mandala tool are rated as high as careful ones there. The careful strokes were made to grow from the middle, so they are careful for the mandala first.

On the app, the owner: a scene has a base state to be upheld, and a touch changes it in meaningful ways, but its notes do not carry from scene to scene. The gestures do; what they draw does not. A mandala has a defined set of outputs, and gestures varied enough to say much with it.

## One principle each (step 519)

The owner: "when an instrument solves for a specific quality, it seems to produce a visually esteemed outcome"; so make instruments that each go toward one principle of design, see what they give, and how they composite and are arranged against one another.

`docs/mockups/one-principle.html`. Six instruments, each a brush and one rule:

- Symmetry: a stroke copied eight times round the middle, each mirrored.
- Balance: answered by a disc of as much paint, as far the other side of the middle.
- Proportion: said again smaller, each the golden section of the last, toward the middle.
- Rhythm: said again at even steps across.
- Alignment: moved, turned and sized to begin and end where the lines of one grid cross.
- Direction: its length and bends kept, but never far from the way one current goes.

**Compare**: one random hand through each, and through none, stopped at about 48 marks to see, so no picture wins by having more; rated by letter. **Play**: two players on one canvas, each with up to two of the instruments, one after the other.

Statement 27: an instrument that solves any one principle makes a random hand feel better than none does. Against it: only symmetry is rated above none, so it was symmetry and not solving a principle. Statement 28: two instruments keep both their principles only where they share a middle or a step. Against it: a pair that shares neither and keeps both.

Worked out on six random strokes, each pair both ways round: the instrument played last always keeps its principle (proportion only down to its smallest copies, which have none smaller). The one before it keeps its own only in some pairs. Symmetry, balance and proportion share the middle and leave one another whole; rhythm then alignment keeps both, as a step of the one is two of the other. Direction shares neither and breaks what came before it, balance nearly apart. The measure is loose where a picture is crowded, so symmetry with rhythm is not settled by it.

Seen in the stills, one person's eye (Claude's): balance is exact by the numbers and hardly seen. Symmetry, rhythm and direction are each about how every mark stands to the next; balance is one sum over the whole picture.

## Pulled toward a principle (step 520)

The owner, having played One principle each: brush strokes do not mesh well with several of these instruments, and it is hard to create anything with them, where Stimmy has shapes and paths that are interesting in themselves. So, instead of creating: to what extent can an instrument modify what already exists? And: the brush is the standard, as what can be drawn with it is where expression, technique and mastery are; how much each instrument builds on the brush is where the design work is.

`docs/mockups/pulled.html`. Four pictures already there, Scattered, Landscape, Plant and Mandala, and the six instruments as dials, each from nothing to all the way. An instrument here adds and removes nothing: it moves, sizes and turns the shapes there toward the nearest arrangement that keeps its principle (in Symmetry, like shapes in a ring; in Balance and Proportion, sizes only; in Direction, turns only). They pull in the order they are taken up. A press on the picture shows it as it was.

Statement 29: pulling a picture toward a principle makes it better up to a point, past which it is no longer that picture. Against it: the best place for a dial is always nothing or always all the way.

Seen in the stills, all the way (Claude's eye): Scattered gains most, from Symmetry above all. Landscape and Plant stop being a landscape and a plant under Symmetry, Rhythm and Direction, and stay themselves under Balance and Proportion. Mandala is left as it was by Symmetry and Balance, and Rhythm makes it a square.

Statement 30, proposed: an instrument either **answers** a stroke, leaving it as drawn and adding to it, or **corrects** it, changing the stroke itself. One that answers keeps all that a brush can say; one that corrects gives some of it up. In One principle each, Symmetry, Balance, Proportion and Rhythm answer; Alignment and Direction correct. Against it: the instruments that do not mesh with the brush are not the ones that correct.

`docs/mockups/shapes-by-principle.html`, made between the owner's two messages and set aside: a page to compose on, shapes in place of strokes, any copy dragged.

## The canvas is the instrument (step 521)

What the owner drew from Pulled toward a principle: a principle can only act on a well-formed composition, "garbage in, garbage out" (statement 31); symmetry, which did improve the scatter, is then not a principle but a type of design, resting on balance, rhythm and to some extent direction (32; by geometry, copies spaced evenly round a middle always have all three); and a shape that enters a scene should have to meet an interface, a direction, a part in a rhythm, a weight, so that any principle works on it (33). Then: there always has to be a shape already, as a real instrument's body dictates what it gives; so the starting state of the canvas may itself be the shape of the instrument. "Just a working idea."

`docs/mockups/canvas-instrument.html`. The same 24 shapes, of the same sizes, put four ways: Ring, Rows, Stream and Scattered. One law for all, with nothing in it about any of them: a touch pushes what is near it, the push goes on through each shape to the nearest four, and all come back to rest. Every touch plays all four at once; Play gives all four the same touches; each is rated for how good it feels.

Statement 34: the starting canvas is the instrument: with one law and the same touch, what comes out is dictated by how the shapes are placed at rest. Against it: the four feel the same to play. With it, 33 has a first test: against that one, Scattered feels as good to play as the others.

Seen in the stills (Claude's eye): a tap near the top goes round Ring both ways, down through Rows as a lean, along Stream as a wave, and in Scattered to whatever happens to be near. Not matched: the four are not equally spread, so a push goes further in some.

The owner, before trying it: uncompelling, as after the first transformation the starting state no longer decides what comes out; "at best, it's like a seed", where a physical object's shape is consistent. So a switch, **Returns**: on, every shape goes back to its own place, and each touch plays the same body; off, wherever it was left is its new rest, and the start is only a seed. Tried by the same twelve pushes on all four with it off: each ends as much the same heap. With it on, all four are back as they were. So statement 34 is put more narrowly: not the starting state but the shape a canvas always comes back to is the instrument's body. The body stays, the state is how far from it the canvas is now. The definition of an instrument is left as it is. A brush has no body of this kind: what it draws stays, and what is consistent is its rule.

The owner's ratings, Returns on, of 5: Ring 3, Rows 3, Stream 1, Scattered 1. The four do not feel the same with one law and one touch, which is for statement 34. Scattered is at the bottom, which is for 33; so is Stream, which has a direction and a rhythm, which is against it, or says that those two are not enough. A push is not cut short in Stream (a tap moves 23 of its 24 shapes, 24 in Ring and Rows, 20 in Scattered), so it is not that. Balance alone does not say it either: how far the weight is from the middle, measured, is 0.00 in Ring, 0.07 in Rows, 0.10 in Stream and 0.20 in Scattered, in order but with Rows and Stream close. What Ring and Rows have and Stream has not is a repeat of the whole: Ring turned an eighth, or Rows moved three columns, falls on itself, where Stream bends as it goes, is a strand of each kind, and has shapes that overlap. That is symmetry in the wide sense, which fits statement 32, and is a guess. One person, once; none was rated above 3.

## Made for a stream (step 522)

The owner on why Stream was a 1 (read as: the composition was not made for a stream): a stream is a wave, and moons have a sense of direction of their own, which conflicts with it; and the petals clipped one another in a way that made shapes, and empty space, that do not belong with the rest. So it is not enough that a shape has a direction: it has to go with the direction of the arrangement it enters. The same moons and petals fit in Ring.

`docs/mockups/made-for-a-stream.html`: that stream four ways, one law, every touch playing all four, each rated: as it was; the same moons turned a quarter, to lead along the flow; the petals smaller, so that they no longer overlap; and both. Nothing else differs, though smaller petals are also less paint.

Statement 35: a shape fits an arrangement when its own direction goes with the arrangement's, and it makes no shapes by accident with its neighbours. Against it: both together are rated no higher than as it was. Not settled by it: a touch turns and grows shapes, so as it is played even the one with both leaves the flow and overlaps for a moment.

The owner's ratings: petals apart 5, both 5, moons along 2, as it was 2. So the overlapping petals were the whole of it: apart, the stream is as good as with both; the moons turned along the flow change nothing. The half of statement 35 about accidental shapes is supported, more strongly than any other here; the half about direction is counted against, for these moons.

## Set up, then play (step 523)

The owner: part of the skill and mastery of a visual instrument is setting up the canvas for success, whether as a state it starts from or one developed over time, and what changes it is a gesture or a rule. No study had let one hand do both: set a canvas up, and then play what was set up. Asked for with strokes that look good by themselves, "a stroke of particles that have glow effects", so that no shape has to be placed.

`docs/mockups/set-up-and-play.html`. **Draw**: a brush of glowing particles, four colors, each running between two hues; a faster hand scatters them wider. **Play**: the drawing is the body. Each stroke is a string, joined to another where they pass close; a tap is light that runs along it, a hold gathers what is near into a ring about the finger, a drag takes it along, and all come back to how it was drawn. So how the strokes are laid, near or apart, crossing or not, decides where a touch goes. The ＋ begins another setup from the one in view, up to five, each rated.

Statement 36: setting up is a skill: a second or third setup, made after playing the first, plays better. Against it: the ratings do not rise. Not told apart by it: a brush that flatters may make every setup good, and later setups have more in them.

The owner on it: playing did not transform the canvas, which always came back to rest, so the only change was what was added by drawing. It was calming, from symmetry and color, and "it's hard to make glow particles look bad". What an instrument leaves has to be what is played next, by one instrument or by an ensemble; and a rule that acts by itself may be another instrument playing alongside. (By the definition, a tool that transforms the state of a canvas, Play there was not an instrument: only the brush was.)

## Two players (step 524)

`docs/mockups/two-players.html`. The same glowing brush, and three things changed.

- **What is played stays.** Each gesture is a bend of the whole plane: a drag pushes, a hold turns what is round it, a tap opens it. A bend never cuts a stroke or lays one place on another, which is why it may be kept: when pushes were kept in the study of step 521, every canvas ended as the same heap. A stroke that is stretched is filled in.
- **Another player.** A rule as a player: it hears one principle, balance (the middle of the light on the middle of the canvas) or symmetry (as in a mirror), and nothing else. It takes the phrase just played, a stroke or a gesture, tries it at 48 places round the canvas, and plays it where the canvas gains most, or stays quiet. So neither sees the other: they share only the canvas and the phrase.
- **Alone** is the same without it, to compare.

Computed on one run of two strokes, a hold and seven random drags: symmetry (0 is a perfect mirror) ends at 0.92 alone and 0.22 with the player that hears it; balance (0 is centered) ends at 0.46 alone and 0.03. The first two strokes give most of that, and the player mostly keeps it. It says nothing of how it feels.

Statement 38: what is played can be what is played next, for as long as one likes, where each change keeps strokes whole. Against it: the canvas gets worse the longer it is played, and is cleared rather than gone on with. Statement 39: a second player that hears one principle keeps a canvas well formed while the first plays freely. Against it: playing alone is rated as high.

The owner on Two players: it did feel answered, but as call and response, one instrument played by two people, and nothing leaned into a score. So cooperation is possible; harmony was not shown. The reading taken: the second player had the same rule, the same phrase, and waited its turn. And the owner's question: particles and gestures may be two instruments, one rule each, so what is the harmony between them, and what does it look like in a score?

## Brush and bend (step 525)

`docs/mockups/brush-and-bend.html`. Two instruments that play at the same time.

| | Brush | Bend |
|---|---|---|
| Rule | adds light, never moves any | moves light, never adds any |
| Shape | its tip, a scatter of glowing particles | a round, soft push |
| Input | where the hand goes, how fast | where the hand goes |
| Range | every line, wide or narrow | every direction and length |
| By itself | seen | nothing, on an empty canvas: it needs another before it, as an effect does |

The brush's part is one stroke a bar for four bars. The bend's is three notes a bar, on the beats the brush is still sounding. A note of the bend is written against the brush, as an interval is: flat, it goes along the stroke it touches; upright, straight across it. Four pieces with the same brush, the same number of notes at the same times: Along, Across, Return (along, slanting, across, along again) and Loose (as many of each, in no order). Either part can be taken by hand; what is bent by hand is written into the score as it is played.

Computed: how far particles end from the stroke as it was drawn, Along 0.019, Return 0.036, Loose 0.038, Across 0.060. So going along keeps a stroke's shape and going across changes it, and Return and Loose change it as much, which leaves only the order between them.

Statement 40: two unlike instruments harmonize by how one's movement meets the other's mark, and a piece that goes across and comes back along is better than the same notes in no order. Against it: Loose is rated as high as Return. A reason for doubt: in the stream (step 522) turning the moons along the flow changed nothing for the owner.

The owner then: what is the simplest transformation that gives the widest variety, and what are the classes of instruments, since the brush is the standard of expression but is not congruent with musical thinking. Proposed classes, by what they do to a canvas: add (the brush), turn, move, size, bend, copy, color. Turning is the one with something like notes: one number, the same turn always giving the same result, going back to where it began after a full turn as a scale does after an octave, sooner for a shape that repeats round its middle. Statement 41, not tested.

## Three tools in time (step 526)

The owner on Brush and bend: more in line, since each has a range and changes the canvas in one consistent way. The one rule, said better: for every input, the same output (read with the canvas as part of it: the same input on the same canvas). Whether what comes of it is pleasing is up to the player's ability. And these instruments converge on image editing tools: how many are enough to make expressive compositions, in predictable ways, by automation or by hand?

`docs/mockups/three-tools.html`. Three tools: **Add** lays light; **Turn** turns the stroke that is held, or the whole canvas where none is, and comes to rest on twelfths of a turn (a tap is one); **Bend** moves light. Everything is kept with its time, and time runs only while something is played, a pause of up to a second and a half included. **Replay** plays it over and over, and what is played over it joins the piece. Not replaying, the finished picture is there. Each way is rated: Picture, Performance. Under the canvas is what was played, a line a tool: how long each note is, and how far it goes by its thickness.

The owner, as it was being built: one can time the degree, length and target of each edit. So a note is an edit: a target, a degree, a length, and when it begins.

The canvas is worked out from the list of what was played and nothing else. Checked: played by hand, worked out at once and replayed, the same canvas to six decimals; a stroke laid over the replay joins it, and undone leaves the canvas as it was.

Statement 42: an instrument is an editing tool played in time. Against it: the finished picture is rated as high as the performance. Not told apart by it: anything that moves may hold the eye more than a still, so a next one would play the same edits with their timing shuffled.

## Drawn on a moving canvas (step 527)

The owner on Three tools: each does one transformation with no degree of freedom, and one after another, which does not appeal; better to see how what is added is shaped over time while two players play turn and move. And, as it was being built: an instrument has to have a range, a scale within it, and be consistent in what it does.

`docs/mockups/moving-canvas.html`. The hand adds light where the finger is. Under it, all the while, one player turns the canvas and another moves it. So a line is the hand's way as seen from a canvas on its own way: a finger held still draws, a straight line comes out as loops. Twelve faint marks show the canvas moving before anything is on it.

| | Turn | Move |
|---|---|---|
| How far (up the pad) | none to a whole turn a note, in twelfths | none to three tenths of the canvas either way, in twelve steps |
| How long (across it) | 1, 2, 3, 4, 6 or 8 beats | the same |
| On / Back | adds up / swings and returns | goes round / to and fro |
| All / Each | the canvas about its middle / each stroke about where it began | the canvas / each stroke out from the middle |
| Same / Varies | one part / four parts of eight beats | the same, in another order |

Range is from the least to the most, the scale is the steps between that can be told apart. A turn has a scale of its own, set by the shape: one that repeats five times round comes home at a fifth. Move, and a smudge, have none: theirs has to be chosen, or measured against something, such as the width of the tip. The steps of Move here are chosen.

Computed: the light laid is under the finger to within rounding, whatever the players do, over fifteen seconds in five settings. Turn alone gives rings, Move alone gives back the line, thicker; together, a finger held still gives a rosette. As every length is a whole number of beats and every turn a twelfth, every figure closes sooner or later.

Statement 43: two players who each do one simple thing, at once, give a simple stroke more than either alone. Against it: with one of them at none it is rated as high; or the figure is felt to be the players' and not the hand's.

The owner, having played it: it gave things none of the tools gave by itself, so there is some harmony in it (some support for 43; the one drawing sent had Move at none, and no rating). But turn and move need time, so neither is there on frame 1, and there are no chords: a turn on a turn is only a further turn. They make nothing, they change what is there, which puts the model of an instrument in question.

Two answers of mine to that were tried and withdrawn the same night: that a turn is an **effect** and no instrument, and that every note draws and erases, with how much is kept a setting. The second took for a definition what the owner meant as a test of whether the definitions are consistent. And it was not true of a turn: a turn erases nothing. It redraws the whole canvas, each point taking what was so many degrees back round the middle.

So the definition stands as it was, a rule that gives the next canvas from the one before. A brush gives the old canvas and a mark, a turn the old canvas read from elsewhere. Nothing has to be added for both to be instruments. That tools differ is found by asking the same three things of each:

| | On a blank canvas | Can its own next note undo it | Two notes of it |
|---|---|---|---|
| Brush | makes a mark | no | stay two |
| Turn, Move | nothing | yes, turned back as far | become one, 3 and 4 are 7 |

What it is for in design: something in an ensemble has to work on a blank canvas; and a tool whose notes become one has its expression in time, as a melody, not in a stack. To lay the turned canvas over the unturned one is a third tool, Copy, and not a setting of Turn. Statement 44: turning and moving have chords once each note leaves a mark of its own beside those already there. Against it: in a still, one stack of turns cannot be told from another, or none is more settled than the rest.

The owner was not satisfied: every musical instrument can be played by itself, and turn and move cannot; the leeway is that a paintbrush does nothing without ink. So an eighth thing an instrument must have: it can be played by itself, given ink. Turn and Move are then ways of playing, as bowing is: Move with ink is a brush, Turn with ink a compass. Ink is put down in more than one way: drawn (a tip along a path), struck (a whole shape at once), spread (placed, then it goes on by itself).

The owner, further: every such change reduces to adding, since erasing is adding negative pixels. That alone lets a turn back in, as any change is the old canvas plus a difference. What tells them apart is where the difference comes from: a brush's from its player, a turn's from what is already on the canvas. Sound is like the first. Statement 45 (its first half since taken out, see below): an instrument adds light or takes it away, and what it adds depends on its player and not on what is there. Against it: something people feel is an instrument, and can play alone, has to read the canvas.

## Compass and drop (step 528)

`docs/mockups/compass-and-drop.html`. Two instruments, each of which plays by itself on a blank canvas. The **compass** has a point, moved by a tap or a drag from it; a line begun anywhere else goes round the point, at the distance it was begun at. The **drop** swells while it is held and, let go, opens into rings by itself. One is drawn, the other spread.

| | Compass | Drop |
|---|---|---|
| The player gives | the point, how wide, from where, how far round | where, and how large, by how long it is held |
| The instrument decides | that every line curves round a point | all that comes after it is let go |
| Range | up to the edge, any part of a turn and past a whole one | one ring to six |
| Scale | an eighth of half the canvas wide, a twelfth of a turn | the same eighth a ring |

The scales are shared, and points keep to a lattice three of those steps apart, so an arc round a drop's middle lies on its rings; with Scale off nothing keeps to anything. Dark light takes away what light adds, and on black does nothing until light comes there. Compass, Drop or Both are shown, and rated, apart.

Computed on the example, before it is shown: the picture is the sum of the two instruments' pictures, and the same in the reverse order, to within the rounding of the numbers it is kept in (under a thousandth), with its darkest place less than nothing. So statement 45 is true of these two by how they are made; whether that is what makes a thing feel like an instrument is what is being asked.

Statement 46: two instruments, each good alone, are better together. Against it: Both is rated no higher than the better of the two alone, or as high with Scale off.

The owner, having played it: forward, in the right direction, and there is range. What it achieves on its own is perhaps not powerful enough, or that is a want of mastery; and a compass can be reduced to a brush, by never drawing the whole arc. One picture was sent, the compass alone rated 4 of 5, the drop and both together not rated, so 46 is not answered. It is pale blue circles with dark orange ones laid close to them, nearly all with Scale off: orange taken from pale blue leaves a deep blue that was never picked. And the drop had been tapped along in rows, some thirty small ones, as a brush of dots. One thing in the tool, not the player: a note has no touch. How fast or how hard an arc is drawn changes nothing of it.

## Chords for compass and drop (step 529)

The owner: consider chords; write a score for two players, one on the drop and one on the compass. And: simple instruments are fine, as there are musical ones with little skill to them, tuned tubes that are only hit, maracas. (With those the music is in who plays what when, so in the score.)

First the compass was given a **touch**, in both pages: a slow hand leaves a heavy, bright line and a fast one a thin, faint one, as it was drawn along the arc.

`docs/mockups/compass-and-drop-chords.html`: eight bars, each player with a part and neither reading the other's. A chord is several notes at once. For one to follow another a note has to end, so each has a length, and the canvas then lets it go. The score is written as a guitar's chords are, a small picture a bar, the compass above and the drop below.

| Chord | Bars | Written as |
|---|---|---|
| Home | 2 | both on one point, one spacing, even in three round it |
| Away | 2 | the point goes to three places, evenly; the same spacing, so all still fits |
| Tense | 2 | two points that do not meet, a spacing half a step off, all to one side |
| Breath | 1 | the least of home: its point, and one thin line where it will be |
| Whole | 1 | home, all of it at once |

**First** plays them so. **Second** plays the same chords in another order and stops on the tense one.

Statement 47: order gives chords a direction: the same ones are better where the tense one is resolved. Against it: Second is rated as high as First. Statement 48: touch gives a simple instrument more to say. Against it: with Touch off, the same score is rated as high.

Seen in the stills (Claude's eye): Home, Away and Whole each read as one figure made by two, and Tense as unsettled. Two weaknesses. Tense is off in three ways at once, its points, its spacing and its balance, so it does not say which of them makes tension. And one chord replaces another: nothing is held over from one to the next, as a common tone is in music, so it may feel as slides changing more than as a progression.

The owner's answer: "Both feels the same." That is against 47: one order resolves the tense chord and the other stops on it. First, with both players and touch, was rated 4 of 5; Second was not rated. And: "there's a distinct preference for radial symmetry. We need to see this developed across different types of compositions." The preference is the study's, not the owner's taste, as they said afterwards: the study leaned on radial symmetry. Symmetry settles several principles of design at once, so it is hard to make it look bad; and it limits what these tools can put out, which are not confined to it.

## Beyond radial (step 530)

`docs/mockups/beyond-radial.html`: the same two players, colors and form in six types of composition. The drop lays a ground and holds it to the end; the compass plays a chord on it, changes one thing about that chord, and comes back with more. Both are answers to the last study: something is held over, and one thing changes at a time.

Radial has several things at once, which the others take apart:

| Type | A middle | Repeats | Equal sides |
|---|---|---|---|
| Radial | yes | by turning | yes |
| Mirror | an upright line | once, reflected | two |
| Field | no | both ways | two |
| Wave | no | along a way | no |
| Spiral | yes | each larger than the last | no |
| Off center | no | no | no, it leans on weight |

Statement 49: these instruments can make a picture in harmony with no symmetry to lean on. Against it: only the types with a symmetry (Radial, Mirror, Field, Wave) are rated high. By this the study is only partly beyond what it set out to leave: four of its six repeat a figure exactly, and only Spiral and Off center do not.

Seen in the stills (Claude's eye): Radial, Field and Wave hold best. Mirror reads as a creature, a moth, which may be liked for that. Spiral holds at home, and away its arcs cut through the drops. Off center is the weakest, near to a part of Radial with the rest missing. So the best by eye all have a symmetry and the two that do not are the weaker ones: the harmony seen so far may be the symmetry's and not the instruments'.

The owner's one rating so far: Spiral, both players, 4 of 5. It has no symmetry, so it is for 49, and against Claude's eye. The others are not rated. The amount of light and the number of notes differ (11 to 46), so a high rating of Field may be for how full it is.

An independent review of all of this, and what it would do: `docs/grammar-review.md`.

## Play a picture (step 531)

The owner: how do the reviewer's suggestions become a case study? `docs/mockups/play-a-picture.html`: the compass and the drop compose a picture, and then it is played. Two of them, finished: Spiral, which has no symmetry and was rated 4, and Field, which repeats.

- **Touch.** A tap does a third of what a long hold does; a hold gathers for some two seconds; a drag leaves a wake.
- **Answer.** It begins at the notes nearest the finger and goes on through their neighbors, weaker as it goes. Each moves by its own instrument's rule: an arc slides along its circle, a drop swells and its rings open.
- **Ending.** A and B are the two ways back. They go as far, take as long (2.8 s) and have the same speeds in the opposite order: one quick and then ever slower, the other slow and then ever quicker, stopping dead. Which is which is drawn by lot and sent with the answers. They do not spend the same time far from rest: the one that stops stays out longer.

Asked of each of the four: how tense before, how tense after, and whether more is wanted, with the time played and the number of touches kept.

Statement 50: an answer that settles calms more than one that stops short. Against it: the two leave one as tense. Statement 51: a picture with no symmetry is as good to play as one that repeats. Against it: Field is wanted more, whatever the ending.

Left for after: the trace, what stays of a touch, so that one thing changes at a time; the same again on other days; and other people.

The owner, before rating it: "I feel like we just reinvented Stimmy." It is so: how a picture answers a touch is what the app's scenes do already. It is set aside, unrated. The purpose, in the owner's words: visual instruments that "transform a canvas to produce visually pleasing output", tools that "when played along its range of expression, can help produce visually pleasing aesthetics", and that "work together in unison". That a compass can be used as a brush does not count against it: it makes some outcomes easy that a brush makes hard.

## Meeting (step 532)

The owner: a compass only draws points a set distance from its anchor, so why not move the anchor while it draws? The rule is kept, and its range grows: with a pen that swings at an even pace, an anchor held still gives a circle, slow loops, as fast as the pen points, faster waves. Does that freedom lend itself to harmony with other instruments? And then: to be in harmony the score has to play them so that they do meet, as the discs and bars did when they were placed with care (Ways to mix, Tuning).

`docs/mockups/meeting.html`. The compass draws one line, its anchor going in along a coil, from loops to points to wide arches and to rest on a circle. Eight drops, each larger than the one before but the last. Each opens so that its edge comes to the line where the pen is, as the pen gets there; the last opens round the circle, one of its rings on it. So they meet in place and in time. Neither player sees the other; whoever wrote the score knew both.

The other version has the same line, and the same drops, sizes and moments, each off by one small distance (0.065 of half the canvas), too near and too far by turns. A and B, drawn by lot. Compass, Drop and Both are rated each by itself.

Statement 52: two instruments are in harmony when their score has them meet. Against it: the version that misses is rated as high. It is a test of 46 too: Both against the better of the two alone. Not tested here: whether the anchor's freedom is what helps, for there is no part with a still anchor.

The owner's next thought: where instruments line up was computed once ("Where they meet"), so work out which notes, as a chord or in order, reach those states. In part it is done here: each drop's place was computed from the compass's line.

The owner on it, without ratings: "okay", and that several instruments harmonize over what they put out; what they take from it is alignment, shape and a sense of movement. Then: how would a sound effect be transcribed for these instruments, a coin's for one? (The golden ratio, which they guessed was behind the placing, sized the arcs of Spiral. Here the anchor's way is a coil drawn in evenly and each drop is put where it touches.)

## Coin (step 533)

The owner: to transcribe a sound effect for these instruments, what notes are taken from it, and how are the instruments tuned so that they answer it and still harmonize? `docs/mockups/coin.html`, with three sounds made there: Coin (two notes a fourth apart, the first short), Climb (three short, then one that rings) and Fall (a short one, then a long slide down).

1. **Listen.** The notes are read from the samples alone, a look every 5 ms: where each starts, how long it lasts, and its pitch and loudness as they go. Coin gives 880.1 Hz for 0.095 s and 1174.5 Hz for 0.945 s; it was made with 880 for 0.09 s and 1174.66.
2. **Arrange.** A short note is struck, so the drop has it. One that rings or slides is held, so the compass has it.
3. **Tune.** One table for both players. A note half as high is twice as large, as a string is, so a fourth is sizes of 4 to 3. Higher is higher up. Louder is heavier and faster, so as a note dies away the line goes from an arch to loops and nearly to rest. Where notes meet is the score's, as in "Meeting": a drop's edge arrives as its note ends, and the next note starts there and then.

The other version has the same notes, times and meetings, but the compass has a table of its own, in which higher is lower and larger. A and B, by lot, rated for how well each fits the sound.

Statement 53: a sound's picture fits it better when all its instruments read one table. Against it: the two are rated alike. The test is not clean: the compass's own table also puts high notes low, which feels wrong whoever else is playing. If the shared one wins, a table that is upside down for both would tell which it was.

What it needs of the app: the note itself as an input ("Missing", 4, in `docs/heard-plan.md`), a player for each kind of note, and a table that several read. Not known: real sounds, which have noise, chords and several things at once; this listener takes one clear tone at a time.

The owner, of the first version: it follows the sound for the most part, but is not quite aesthetic, and the compass does not show the sound dying away; a taper was expected. The line's weight did follow loudness, but never went below a tenth and thinned too little to see. Since step 534 the line is as wide and as bright as its note is loud, down to nothing. The size of the swing still stays with the pitch.

### The grammar so far, proposed

- **Words.** A note is a drop (struck) or a stroke of the compass (held).
- **How a word is said.** Louder is thicker, brighter and faster; higher is smaller and higher up; longer travels further; dying away tapers.
- **How words join.** The next note starts at the last one's edge, as that edge arrives.
- **Missing: the sentence.** Nothing says how the whole picture is shaped: how it fills the canvas, which part is the largest, how it ends. These rules make a picture true to its sound, which is not the same as pleasing. Of the owner's three (alignment, shape, movement), joining gives alignment and the compass gives movement; the shape of the whole is left to chance.

## Endings (step 535)

The owner asked whether a grammar is a map or a prescription. A map: it says what each choice does to a picture, and the player decides. Read so, the list under "Coin" mixes three things. Louder is thicker and higher is smaller are a tuning, and another could do. "The next note starts at the last one's edge" was written as a rule and should be entries: touching reads as one phrase, a gap as two, a near miss perhaps as a mistake. One main shape and an ending that comes home is a recipe for one kind of picture, and is taken back as the missing sentence.

The owner also found that as the compass curves upward the sound is expected to go up with it, and that the coin asks for a line, as level as its pitch and dying away as it does. **A shape makes a promise about the sound.** So a player is chosen by how a note moves and not by how long it is: struck, a drop; steady or sliding, a line; wobbling, a compass.

`docs/mockups/endings.html` has two tests, told by letter.

- **Endings.** The coin's drop and a level, tapering line, the same in all three, while the drop's last ring goes on spreading. The line meets that ring as the sound ends, stops before it, or crosses it and leaves the canvas. For each: finished, waiting, gone or none. The line does not bend back to the start, as first proposed, because that would promise a falling pitch; the start's ring comes out to it.
- **Line or compass.** A steady, a sliding and a wobbling note, each drawn by both; which fits better, or the same. For the wobble the compass goes round once a wobble, a rate the listener reads from the sound. The strip shows the wave only, since the notes drawn there are lines already.

Statement 54: how a line ends says finished, waiting or gone. Against it: the three are felt alike, or each is given a different word each time. Statement 55: a shape promises a movement of the sound, so the compass fits a wobble and a line fits a steady or sliding note. Against it: the line is chosen for the wobble as well, which would say that a picture need only follow the pitch, or the compass is chosen for the steady one.

The owner asked whether the stroke is part of the grammar, or how each instrument realizes it. What a stroke says to the eye is in the grammar: going up reads as rising, whoever draws it. How a note is drawn is the instrument's. Both the line and the compass keep the table (louder is wider), and the compass adds a movement of its own, up and round, that a steady note did not ask for. So a player can read a note correctly and still not fit the sound: it fits when what it adds does not contradict the note. Choosing the player for a note is a third thing, as orchestration is in music.

Not known: the sound dies away in all three endings, which may itself say finished; Silent plays the picture alone.

**Answers (one person, once).** The ending that meets the ring is finished, the one that stops short is waiting and the one that leaves is gone, as statement 54 has it; but the three words were on the page and the idea had been told beforehand. The line fits the steady note better. For the slide and the wobble the two fit alike. So statement 55 is half right: the line suits the steady note, and the compass is no worse where the sound moves too. A reading that fits all three: a movement in the picture wants something in the sound that moves with it. The compass's rounds have the wobble, its way down has the slide, and in the steady note its rounds have nothing.

The owner, of the wobble: it felt in tune, perhaps by the peaks as it changes direction or the swing about a point, and what satisfied was that it went one way in the end, evenly.

## Pace (step 536)

The owner: the compass might fit better if it drew quicker as the sound reaches its peak and slower as it dies away. And what holds for one instrument may not hold in a whole composition, as one physics is not the other's.

`docs/mockups/pace.html`. The compass draws one path, evenly or as fast as the note is loud (to the power 0.7), so the two end as nearly the same picture and only the going differs. Alone: a note struck, one that swells and one that wobbles. Together: a phrase of four chords with a drop before each note of the compass and a line below, all by one clock; only the compass's pace differs there. Which fits better, or the same, by lot for each.

Statement 56: a line drawn at the pace of its loudness fits its sound better than one drawn evenly. Against it: the even one is chosen, or they are alike. The wobble is the hard case, since rounds that slow down no longer keep the wobble's time. Statement 57: what is chosen alone is chosen in the phrase. Against it: the choice changes there.

**Answers (one person, once).** As fast as it is loud for the struck note, the swell and the phrase; evenly for the wobble, whose time the even rounds keep. So 56 has some support but not for a wobble, and 57 has some. The letter picked was B all four times, so a liking for the second one shown is not ruled out.

The owner, after watching with the sound off: the grammar seems to emerge from structure, build-ups, attacks, easing in and out, with the visuals mapped to it; and there was a rhythm whatever the sound. So the sound and the picture may be two performances of one structure of energy. Not known: whether that is seen by one who has not heard the sound first.

Thinking aloud, not a rule (the owner's words for it): long tails ease out, short sustains are pulses of high energy, short build-ups snap; and harmony may be how instruments work together to bring about each of these.

## Energy (step 537)

The owner: the grammar seems to be structure, build-ups, attacks and easing, and it had a rhythm with the sound off. Then: change the look and feel of the tools, and have chords and melodic progressions.

`docs/mockups/energy.html`. Three phrases of 6.5 seconds, each with chords and a melody: one builds and lets go, one is four pulses with small answers, one is struck, rests and snaps. A drop, a line and a compass each draw each of them, so there are nine, in an order drawn by lot and with no sound. A finger goes up and down with the energy seen. The curves of one phrase by different instruments are then compared with those of different phrases by one instrument, and only then can the sound be heard. The phrases' own curves are unlike one another (0.14, -0.20 and 0.21, where 1 is alike).

The tools are ink on paper now, in washes: a chord is a note each of blue, ochre and rose, the melody indigo, and inks darken where they overlap, which they do more the louder the chord is. All three read only how loud a note is as it goes: the line and the compass are as wide and as quick, the drop as large as all it has been given.

Statement 58: a structure of energy is felt from the picture alone, and the same whichever instrument draws it. Against it: the curves of one phrase are no more alike across instruments than those of different phrases by one instrument.

What the test cannot say: a finger may be following how wide the ink is, and not a feeling; and by the third time a phrase may be known by its melody's outline and followed from memory. The order is sent with the answers, so the first time each phrase was seen can be read by itself.

**Answers (one person, once).** The curves of one phrase are alike at 0.71 across instruments, and those of one instrument at 0.28 across phrases. (Both are the best of eleven shifts in time, allowed because a finger is sometimes late. With none, they are 0.54 and 0.07.) That does not support statement 58 as it looks to. The owner noticed that where things were placed told how much energy there was, and the curves agree: they are nearer to the melody's height (0.59 on average) than to the loudness (0.35), and in the third phrase 0.83 to 0.86 against 0.28 to 0.37. All three instruments put the melody in the same places, so that alone could make their curves alike; and a pad on which up is more invites a finger to copy height. The first showing of each phrase cannot be compared across instruments, since each was one instrument's.

The owner: imagine a composition in which place does not stand for energy one to one. Proposed: one phrase placed three ways (louder higher, louder lower, and free, for the picture's sake), followed on a round pad where outward is more.

The owner, of that: it is a finding and not a fault. Space can show energy and how it goes on, and that is one way of achieving the grammar, "different words that satisfy the same structure". So the structure is the grammar, and height, thickness, speed and crowding are words for it, which can be said together, shared among instruments or set against each other. Proposed in place of the three placements: a silent phrase said by height alone, then two said by thickness or speed alone, and which of them says the same. Against it: the picks are no better than guesses.

## Synonyms (step 538)

`docs/mockups/synonyms.html`. The same three brush marks say a structure of energy, 3.4 seconds long and silent, in one way at a time: how high they are, how thick, how fast they turn, or how many there are. One is shown, then two said another way, and the person picks the one that says the same as the first. The two are said alike, so only the structure tells them apart, and the wrong one is of the same family: swells that peak early, midway or late, or three pulses that come quicker, evenly or slower. Those of a family have the same energy in all. Every way is matched with every other, both ways round: twelve, of which guessing gets six.

Statement 59: height, thickness, speed and crowding are words for one structure, and it is recognised from one to another. Against it: about six of twelve. Ten or more would come by guessing about one time in fifty.

What it cannot say: a person may match when things happen, as one would two rhythms, without feeling them as energy. A pair of ways that fails while the others do not would say which words are not synonyms, but each is tried once each way, so it would only be a hint.

**What came of it.** No picks were recorded. The owner: "what I got from them was peak alignment". When the peak lands is what carries from one word to another. The study leant that way, since the timing of the peaks was the main thing that told the two choices apart: it shows peaks are enough to match by, not that they are all that matters. Open: whether the way into a peak and out of it (a snap, a long tail) is part of the structure too, with the peak held at the same moment.

## Around the peak (step 539)

`docs/mockups/around-the-peak.html`. The owner wants the grammar so that harmony can be worked out as shapes coordinate towards one structure. For that, how far two structures are from each other has to be a number, and this asks what goes into it. A structure here is one peak that snaps up (0.12 s) and eases out (1.6 s), or the same in reverse; both have the same energy. It is said in one of the four ways of Synonyms, then two are said in another way, and the person picks the one more like the first.

- In six of twelve both peak at the same moment as the first and only one has its shape. Guessing gets three.
- In six the two pull apart: one keeps the moment and has the other shape, one keeps the shape and peaks 0.3, 0.6 or 1 second away. These have no right answer. Where picks turn from shape to moment is what the shape is worth, in seconds.

Statement 60: the way into a peak and out of it is part of the structure, not only when it lands. Against it: about three of six with the peaks together, and the moment picked whenever the two pull apart.

What it cannot say: two picks at each distance are a first guess at the number, not a measure of it. A shape is also when things begin and end, so a person may go by the start and not the peak. And it is one shape at a time: whether two at once feel in harmony when that number is small is still to be tried.

**First try.** The owner could not answer: the two picks were locked until all three clips had been shown to the end, and pressing a clip early stopped the others from being shown, so they stayed locked and said nothing of it. Synonyms had the same fault. In both the picks are now open from the start, and a clip pressed early is followed by those not yet seen.

The owner also found that where the marks come into view it "feels very discrete and not continuous like the other motions". That is taken to be crowding: height, thickness and speed slide, and a crowd was counted in, a mark at a time. Each mark now grows in while the ones before it still do, some 26 at once. Worth keeping as a note: a word that counts says steps as well as energy, so it may suit a beat better than a swell. Not tried.

The owner, of the crowd as it was before: "there is definitely a felt difference between the discrete removal of those shapes versus a continuous fading over time. It's almost as if each discrete step is itself a mini peak." A thought, not a rule. If it holds, energy is not only how much there is, which is how every study so far has reckoned it, but also how suddenly it changes, less as well as more; and it is on two levels, the long shape and the small peaks inside it. Two instruments could then agree on one level and not on the other. Proposed, not built: one fade, smooth, in even steps, and in steps that come further apart.

**Answers (one person, once, after the fixes).** The shape was picked twelve times of twelve: six of six with the peaks together, and six of six with the peak moved, by 0.3, 0.6 and 1 second alike. By guessing that would come about once in four thousand. Statement 60 has support, and "peak alignment", which Synonyms seemed to say, was not what carried here. No distance tried was worth a change of shape, so the number looked for was not found: it is over a second, or there is none. The clips are seen one after another, where a second's shift is hard to notice; side by side it may count for much. So shape may be how a structure is known, and the moment how two are felt to be together. The second half is not tested. Clips were shown again 48 times in twelve rounds, most often in the first.

## Falling into place (step 540)

`docs/mockups/falling-into-place.html`. The owner, after Around the peak: "we're applying this over simple transforms and over simple objects. I have yet to see a complex composition arise and feel coherent over time", and the way things are arranged on the canvas "is still just as important". So a piece and not a test: 32 seconds, silent, ink on paper, no radial symmetry. The finished picture was composed first: a sun off to one side, sizes that go down from it, hills whose bands cross under a stone, stems that lean to the sun, seeds along one line that runs through everything and ends on the sun's rim, and empty paper.

The guess, statement 61: a peak in time is the moment things fall into place in space. How unsettled the picture is rises through each of three phrases and is gone at its arrival, and everything reads it: the bands come apart, the stems lean away, the rounds stand off. The arrivals are at 8 s (hills and a stone), 16.5 s (stems and an ochre round beside a place left empty) and 26 s (the sun in that place, the line met with its rim, the seeds settling after).

Any moment can be paused and marked Works or Doesn't. Against it: marks that say Doesn't at the arrivals and rests, or it feeling like parts and not one thing. What it cannot say: whether the arrivals matter, since there is no version without them. The next step, if this one holds, is the same piece with things landing on the peaks, off them, and at random.

**Answers (one person, once).** Three marks, all Works, all made while it played: 8.5, 17 and 26.4 s, each about half a second after an arrival. The owner had been told when the arrivals were, so this fits statement 61 and does not test it. Nothing was marked while paused, and nothing Doesn't.

## Score for four (step 546)

`docs/mockups/score-for-four.html`. The owner found Falling into place "like three good moments. This is choreographed which make sense", and asked how it would be "if you had to write a score for which visual instruments played"; then to build it "with a choreography, a score, and see how it feels first". So one piece of 44 seconds to be watched, with no questions on it.

- **The score** says who plays, when, at which degree, in which shape of energy and how strongly. Nothing in it is a place on the canvas.
- **The key** is one spiral that closes on home. A degree is a place on it, a sixth of a turn from the last and a quarter further out, and sizes go with it. It is what arranges the picture, in place of placing by hand.
- **The instruments**: a compass (an arc about home at its degree), a brush (a line along the spiral), a drop (a round at its degree), stems (a leafy stem from its degree). Each can be left out or played alone.
- **The motif** is a slow build, a snap and a long tail, since shapes of energy were known from one way of saying to another (Around the peak). The compass gives it out, the brush answers, it comes faster, turned round and cut short, then a breath, and all four play it at once at home, where the rounds that were cut short are given their places.
- **What joins it**: a build begins while the last tail is still going, every snap runs through the paper as a wave that moves what is already there, and the whole picture turns slowly away from home and is turned back at the end.

Statement 66: a piece made from a score, with a motif passed between instruments, a shared key and overlap, feels like one thing where a choreographed one felt like moments. Against it: it feels like parts again, or like a pattern filling in. What it cannot say: which of the motif, the key, the overlap or the turning does it, as all came at once. And the choreography is still there: the key and the turn were chosen by eye, for this piece.

**Answer (one person, once).** "One piece it felt like." The first whole composition here that has, where Falling into place, in the same ink and with much the same shapes, felt like three good moments. Statement 66 has support, from one piece that was tuned by eye: whether the grammar holds it together or the tuning does is not known. Proposed, not built: scores written by the rules alone, a new one at each press, none touched up.

## Six scores (step 547)

`docs/mockups/six-scores.html`. Is it the grammar that held Score for four together, or the tuning by eye? The same instruments and key, with scores written from a number by the rules alone and touched up by nobody:

- one instrument gives the motif out twice, another answers it twice, with softer notes and pulses between; the motif is a snap with a long tail or a slow build that drops;
- a build begins inside the tail before it;
- then quicker, turned round and cut short, each nearer to the last and stronger;
- a breath of 1 to 1.7 seconds, and all four at once at home, where what was cut short is given its place.

Six are shown, 30 to 40 seconds each, and each is said to be one piece or separate moments. Four are by the rules. In two they are broken: the same instruments, degrees, inks, length and turning, and the sun still lands at home, but every other note comes at a moment and in a shape by lot. All end in much the same picture, so only the way there can tell them apart. Which is which is shown after the sixth.

Statement 67: the rules alone, with nobody's eye on the result, make a piece feel like one thing. Against it: those by the rules are called one piece no more often than the broken ones. To get all six right by guessing is one in 64. What it cannot say: whether they are good, or whether six pieces in one key tire. If the broken ones feel whole too, the key and the turning do the work, and not the score.

What was said of it, with none of the six picked: "I didn't get a sense of chords, progressions, melodies, or motifs", and "They felt sequential". The rules agree. What repeats is a timing, each time at a new place and often on another instrument; the notes go from instrument to instrument, so there is no line to follow; until the ending each note waits for the one before it to fade; and all four play together by design once, at home, so there is one chord and nothing for it to come from. These are rules for energy, and the musical words were used of them too freely.

## Figure and chords (step 548)

`docs/mockups/figure-and-chords.html`. Two layers at once, in place of one thing after another. Seven places round a circle stay on the paper, as a staff does.

- The figure: four notes at places of its own, 3 4 3 1, the last held, drawn by one brush. It is the same all four times.
- The chord: three rounds about every other place, each open in the middle by a note's width. It holds, then all three go together to the next chord, each by a short way.
- What one is to the other: a note on a place the chord holds fills an opening, and its round sounds with it. A note between two rounds is cut by an edge.

The chords are home (1 3 5), away (4 6 1), tense (5 7 2) and home, and hold 3, 2, none and 3 of the figure's four notes. The last note is still there as the tense chord goes home, and an opening closes round it. It is seen as the figure alone, the chords alone and both, 26 seconds each.

Statement 68: one figure feels settled over one chord and unsettled over another, and the two together are one thing. Against it: both together still feel like one after another, or like two separate things, or the bar picked as least settled is not the third. What it cannot say: whether a figure is known again when it is moved or turned over; and the third bar is also the one before the end, so its place in the order may help it.

What was said of it, with nothing picked: they did not feel what it was meant to do, there was no range of expression in it, "it still feels like stimmy", and nothing felt new. So statement 68 is counted against. They asked for a drum beat, and instruments that play melodic phrases on top of it.

They were also thinking aloud: a well-formed canvas changed live, and the passage from one canvas to another (a lotus that becomes a scene of nature), with what is in each still subject to the instruments. It bridges a picture designed by hand and a player who changes it in ways that can be foretold. That is an idea, and not a rule.

## Beat and phrases (step 549)

`docs/mockups/beat-and-phrases.html`. A silent piece of 56 seconds, played on a picture that is whole before anything is played: a lotus on a pond at dusk. Each of five instruments has a part of it and one rule.

| Instrument | What it does |
| --- | --- |
| Kick | pushes the water down under the flower; a ring goes out, and the pads ride it as it passes |
| Snare | is a gust from one side and then the other; reeds and petals whip over and swing back |
| Hats | are glints on the far water, each at its sixteenth's place across the bar |
| Petals | play phrases, a petal a pitch from left to right; a note lifts and lights its petal for as long as it is held |
| Line | plays phrases as one stroke across the sky, its height the pitch, so the whole phrase is still there as it ends |

The beat is 92 a minute, with a little swing. The form: the kick alone, the beat, a phrase over it left open and then brought home, the phrase again answered by the line, quiet with no drums, a build that closes the flower, an empty beat, and everything at once with the flower open and the sky lit. The range is in the notes (how hard a note is struck, from 0.3 to 1.4, moves how far, how bright and how long a tail) and in the form. Each instrument can be left out, and the score is drawn and can be gone through by hand.

Statement 69: a beat that repeats, in one part of a picture, lets a phrase in another part be followed as a melody. Against it: the drums and the phrase are one busy thing, the phrase is as easily followed with the drums left out, or nothing is felt at the return of everything. What it cannot say: whether it is the picture that pleases and not the playing; to leave all five out leaves the picture, still beautiful, to compare. Nothing in it is played by hand, and there is one canvas and no passage to another.

What was said of it: "Again, this just feels like stimmy"; each frame must be complete and satisfying to look at, driven by a narrative and by knowing the scenery as something seen in real life. To change a property of a component is not an instrument.

## Weather (step 550, stopped)

`docs/mockups/weather.html`, unfinished. A lake that looks real, in one shader, with two instruments that are causes (wind, light) and six states that can only follow one another as they would. The owner stopped it before it was shown: wind and light over a lake do not carry over to another scene, so they are not instruments, and do not follow a clear visual grammar. What is asked of an instrument is now three things: it works on any canvas; it does more than set a property of a component; and each frame it leaves is whole. The lake can still be one of the canvases. Its rules for what follows what are the lake's, and no grammar.

## Light (step 551)

`docs/mockups/light/`. One instrument that carries over to any picture, because it reads the picture and is told nothing of what is in it. The owner put it so: compute is fed into the instruments, and they work on the canvas; the rule of a light is that it brightens where the picture is brightest; most visual instruments are very simple, akin to tools.

- Its notes are the seven brightest places of the picture, in order, none beside another. 1 is the brightest, and home.
- A note lets light out from its place. It goes easily over what is bright, and slowly into the dark and across an edge, so it takes the shape of what is there.
- How hard a note is says how large a share of the picture it reaches, the same share of every picture.
- Its colour is that of the place it comes from. What is dim takes little of it, until a note is hard enough for the whole.

It is played on three photographs with nothing in common: a boat on a lake, a lily, a city at dusk. At rest each is itself, in low light. One phrase of 19 seconds, the same numbers for all, is left open, answered, gathers, and comes home with everything lit; the picture can be changed as it plays. A finger plays the bright place nearest to it, a longer hold reaches further, and more fingers are more notes.

Statement 70: an instrument that reads the picture is known as the same instrument on pictures with nothing in common. Against it: it feels like a filter or a slider of brightness, or the phrase is not known again on another picture. What it cannot say: anything of harmony, for there is one instrument; or of a way from one scene to another, for the change is a plain fade. The photographs are finished and beautiful before anything is played, so to like them is no evidence.

On it the owner said it was not what they expected, and to try it "maybe not on a real photograph". They did not say whether it was one instrument on all three.

## Crossings (step 552)

`docs/mockups/crossings.html`, the owner's idea: shapes that overlap from time to time, their light added, so that a crossing is a source of light; and Light, to see what it does with it. Then, as it was being made: a canvas is a medium, and with nothing in it there is nothing to play on, as there is no sound in space; an instrument can play its notes all the same, and be heard only when the canvas comes to be such that it can.

- **The canvas**: see-through shapes, each on a path of its own that repeats a whole number of times in 36 seconds. They meet in passing, and all together twice (discs, bars) or line up (petals). They know nothing of the light.
- **Light** reads the finished picture for what is brighter than one shape alone. Light comes out there, goes every way, and is coloured and held back by the shapes it goes through. More shapes at one place are a harder note.
- **It plays quarter notes**, 80 a minute, from first to last. Where nothing crosses, nothing is seen. The beat does not wait, so it is found again where it would have been.
- Light can be put out, and its notes changed for a steady light, to compare. A shape can be dragged, so a crossing can be made.

As first made, light went out from a crossing over the shapes round it. The owner asked for it to be plainer (step 553): only the crossings light, never the circles, and the light plays only from a threshold up, which is part of its tuning, or is the note itself. So now:

- Every shape is flat and as bright as any other, so how bright a place is says how many shapes cross there.
- Light has a threshold: two shapes or more, three, or four. Below it a crossing is only the two colours added, and nothing goes out from one that is lit.
- The threshold is held as a tuning here. As a note, a phrase would be thresholds in turn (two, two, three, four), and is not made yet.

Statement 71: an instrument that plays all the time, and is seen only when the canvas lets it be, is felt as keeping time through the gaps. Against it: each crossing seems to blink by itself, with no beat that goes on between them. What it cannot say: whether designs emerge in general, for the paths were chosen so that everything meets.

## Light's part (step 554)

`docs/mockups/light-score.html`. The owner found Crossings much better, and arranging the canvas so that light comes out a technique; and asked where rules and triggers, setting and looping them, and playing a score over a scene fit, and whether a light builds up, swells, sustains, releases or attacks.

Proposed: four jobs. Building an instrument, where rules and triggers belong; arranging the canvas, which decides what can be heard; playing a note, where attack, swell, sustain and release are; and writing the score, where a build-up is, since it takes many notes.

So Light has a part of eight beats that loops, changed by touch as it plays. A beat is a strike, a swell, a hold or a rest, with a threshold. The same way twice running is one longer note: three swells are one swell of three beats, its threshold falling from four to two as it opens. The shapes can be set still, and each then stays where it is put.

Statement 72: a part that loops can be written while the canvas is arranged, and the two are felt as one performance. Against it: it takes the eyes off the canvas, or the part is not seen in what happens there.

### Instruments by their shape

The owner then asked to define the instruments, their range of expression and their shape. Proposed, with only Light built; a shape is how the effect rises, stays and fades. Each works on any canvas and is silent where there is nothing for it.

| Instrument | Does | Needs | Notes | Shape | Cannot |
|---|---|---|---|---|---|
| Light | brightens where it is brightest | shapes that cross | how many must cross | any: quick or slow to rise, stays while held, fades | move anything |
| Ripple | one ring out from a point; what it passes is pushed and settles | something to pass through | how wide the ring is | rises at once, never stays, fades as it travels | hold |
| Current | carries what is there the way it already runs | shapes with a direction | how far it carries | slow to rise, stays while held, coasts | strike |
| Trace | leaves the outline of what moves | something moving | how long an outline is kept | builds up by itself, stays, let go at once | start loud |

The owner: the four "feel right as a proof of concept", but as a performance the composition is lacking; to try particles, and see what feelings they bring. And that part of the interactivity is "aligning the composition to produce these effects that are on a schedule or on a beat or on a score".

## Swarm (step 555)

`docs/mockups/swarm.html`. All four instruments, on a canvas of 52,000 particles, playing one part of 32 beats (24 seconds) that loops: calm, a build, two beats of quiet, an arrival on beat 25, and letting go. The hand plays no instrument. It arranges the canvas, and what comes of the arrival is in where things are when it falls.

- **The canvas** is three bodies of particles: three folded ribbons (Silk), or three wreaths that fit inside one another as one flower (Bloom). Each is moved by a finger, two or three at once, and trails behind it. They stay where they are put until the part ends, and then drift apart.
- **Light** brightens particles only where two bodies or more cross, most where all three do. Unlike in Crossings it reads which bodies are where, not only how bright the picture is, since a ribbon folded on itself is as bright as two that cross.
- **Ripple** strikes from the middle of the three bodies, closer together through the build, hardest at the arrival.
- **Current** carries the particles along their ribbons and petals, and stirs them.
- **Trace** draws the paths they take, and is let go at once before the quiet.
- The part is shown as a lane for each instrument, with the beat going over them; a lane pressed leaves that instrument out.

Two seconds after the arrival, with the bodies in one place the picture was some twice as bright as with them apart, in one form that opens from its middle; apart, three pieces blown outward and hardly any light.

Statement 73: getting the canvas ready for a moment that is coming on a score is felt as playing. Against it: it is felt as a task or a game with a right answer, or the arrival is as good whatever was done. What it cannot say: which instrument a feeling comes from, unless lanes are left out in turn; and there is one best place for the three bodies, all in the middle, so it says little yet of a range of good arrangements.

The owner found it "like completing a task" (against statement 73): their hand moves naturally while all else follows a computed path; there are no guardrails, no transformation of the gesture; and nothing emerges from what they do, since "the scene can play itself, and there's no real expression". Two faults, then. The hand goes in raw, as it would on a guitar with no frets. And how a thing is moved changes nothing, only where it is on the beat; for expression, how has to change what comes of it. Proposed next: a stroke becomes the body's orbit, its shape and speed kept and its time drawn to a whole number of beats, nothing plays by itself, and the instruments play where orbits cross.

## Orbits (step 556)

`docs/mockups/orbits.html`. Swarm's particles, four bodies of them at rest, and nothing plays by itself. A stroke throws a body, and becomes its orbit: the stroke's shape and where it was quick or slow are kept, smoothed to three waves, and the time it takes is drawn to 2, 3, 4, 6 or 8 beats. That is the guardrail, a fret in time: the shape is the hand's, the return is on the beat. A stroke that comes round is gone round; one that doesn't goes on the way it was going and comes back to where it began. Held still before it is let go, a body is put down there.

The instruments play what comes of it. Ripple strikes where two bodies pass closest, as hard as they were quick and near. Light brightens where bodies cross. Current runs as fast as they go. Trace draws each orbit's line, growing the longer it is left to run, and gone at once when its body is caught.

Statement 74: how a gesture is made can be heard in what it sets going, so that two ways of moving give two results, neither the right one. Against it: whatever is thrown looks and feels alike; it is still a toy, with nothing to get better at; or it feels like Stimmy's loops. Not tested.

The owner: "the interactivity is a step forward", but "the composition itself is not arising quite": what there is is of the moment, "experienced through a payoff and anticipation that's built up over time, but freeze framing won't necessarily produce a pretty picture or a transition to a well-formed composition". Time has frets here and space has none, so the orbits have nothing to do with one another. Proposed next: a stroke keeps its shape while its size, tilt and place ease into a relation with the orbits already there, so that their lines are a picture at any instant, and the moment all return together, at most every 24 beats, is an arrival in the picture too.

## Woven (step 557)

The owner, on terms: the genre is particle effects; what were called instruments are tools; so "one instrument with a variety of parameters", and "the notes are then what?", "or is this more aligned to a drum kit?". Offered, not agreed: the instrument is the particle field, and Light, Ripple, Current and Trace are parts of its sound. A note is one gesture that puts the field into a state that can be recognised and come back to; its pitch the one thing with steps (the beats its path takes), its dynamics the stroke's speed and size, its colour the shape, its length how long it is left to run. Orbits is a drum kit: its hits are gone as they land, related only in time. A composition needs notes that last and stack, as strings do: paths held together are a chord, and the chord is the picture.

`docs/mockups/woven.html`: Orbits on a canvas that turns once every 24 beats, which every length goes into. A path of 3 beats goes round 8 times in that turn, and weaves eight petals: the rhythm is the symmetry, and nothing is copied. The whole flower is there faintly at once and brightens as it is gone over; when all come home, 24 beats after the last throw, a wave of light goes out through it. A path's reach is drawn to one already there where it is near it, so that flowers touch or nest. Those already there do not move to make room, as first proposed. A button freezes it.

Statement 75: a picture whose symmetry comes from its rhythm is worth looking at whenever it is frozen, and different throws give different ones. Against it: the stills are not worth looking at; they all look the same whoever threw them; or it is only a mandala tool again. Not tested.

Asked whether they would keep any of the frozen pictures, and whether those felt like theirs, the owner said "No not at all": against statement 75. A guess at why, not theirs: the rule makes a neat figure of almost any stroke, so the picture is the rule's and looks like a diagram. What is beautiful to the owner has been guessed at throughout; next is an image or clip they would keep, to work back from, before another rule.

## Slash (step 558)

The owner named what inspired the app to begin with: the effects of video games. Asked what the instruments are there, and "what is playing over time that transforms the canvas", heat was offered, and refused: "visual instruments produce pixels. Heat seems very abstract"; at best "the visual grammar must produce heat as meaning" (their dictated message has "he as meaning"). So two jobs: instruments make pixels, and the grammar, how marks are put together, makes them mean something. Offered, not agreed: the instruments are the layers such an effect is built of, each drawing one kind of mark.

`docs/mockups/slash.html`: one stroke played by five. Blade, a crescent; Lines, thin strokes that go with it; Sparks, shards that fly off; Flash, a star where it lands; Smoke, wisps left behind, which the next slash pushes about. Each can be switched off, and a level behind its button shows it come and go. The stroke is drawn again: its way is kept, its tremble taken out, a crescent put on its hollow side; fast is long and sharp, slow is soft and broad, a pause before it is weight; turned back on itself, it is another slash. A button freezes it.

Statement 76: an effect built of a few instruments that each draw one kind of mark, played by one stroke, is worth looking at when it is frozen, and the stroke can be told from it. Against it: a frozen slash is not worth keeping, every swing looks the same, or no instrument is worth playing alone. Not tested.

Next, from the owner's words: the same five and the same stroke made to say hot, then cold, to see whether it is known which without being told.

The owner: "we have an instrument with limited range of expression". One instrument, then, whose five layers are parts of its sound. Its range is narrow because all five always play, in the same balance: the hand changes the crescent's size, curve and edge, never its character. Proposed next: how the hand moves decides which parts lead, a flick Blade and Lines, a slow drag Smoke, a pause then a strike Flash and a thick Blade, a jagged stroke Sparks, and everything between a blend of them, timing too.

## Slash, widened (step 559)

The owner: "either this instrument exists within a class of instruments, which is VFX, or this instrument is VFX, and we just haven't exposed the right parameters to really bring out the expressiveness". Taken as the second, offered and not agreed: VFX is the instrument, as a synthesizer is one, and Slash a sound it is set to. Its rule: a gesture becomes a shape that arrives, lands and breaks apart. Its parameters: form, arrival, weight, edge, ending.

`docs/mockups/slash-widened.html`: all but form under the hand. Four things are read of a stroke: how fast it was, how soft (slow), how heavy (a pause before it), how jagged (how far it turns beyond what a hand does by itself). They say how loud each part is, how long it takes to come, how long to go, its edge and its colour. A flick is Blade and Lines, thin and gone; a slow drag is Smoke, laid under the finger as it goes and then blooming all along at once, blue; a pause then a strike is Flash and a thick Blade; a jagged stroke shatters into Sparks. What is between is a blend of these. A long drag back and forth is still a slash each way; short teeth are one jagged stroke.

Statement 77: one instrument whose parts are led by how the hand moves has a range that can be played on purpose. Against it: the four cannot be reached on purpose, a soft stroke is only a weak slash, or the four seem four presets and not one instrument. Not tested.

Next, if VFX is the instrument: form, a stroke an arc, a tap a burst, a circle drawn a ring, to see whether they are still one instrument.

## Combining shapes (step 560)

The owner: "Make it so that I'm able to combine these shapes with gestures. I think that will open up possibilities."

`docs/mockups/combining-shapes.html`: Slash, widened, with form unlocked. A stroke is an arc, a tap a burst (heavier for a hold first), a circle drawn a ring, made as soon as it meets itself. Speed, softness, weight and jaggedness still say how each looks.

No pair has an effect of its own. Each form pushes whatever is there in its one way: an arc carries it along, a burst drives it out, a ring draws it in and round for as long as it lasts. The push is the same on other shapes, sparks and smoke. A new shape is stronger for what it lands on and takes some of its colour, and what it touches stays alight longer, so that a third can follow. What comes of it was not written anywhere: a burst inside a ring opens the ring and curls into it; an arc through a ring drags it into a heart and then a loop; an arc through a burst combs it into a comet; a ring round an arc winds it up. Order matters: an arc and a burst push only what was there before them.

Statement 78: three forms that each push in one way combine into more than the three, and can be combined on purpose. Against it: two shapes only seem to lie on each other, the outcome cannot be foreseen well enough to aim at, or every chain ends in the same tangle. Not tested.

The owner's answer: "The shared combinations is a cool interaction. However, I don't see it transferable beyond just the instrument itself [...] it's very self-contained, which may just be instrument design. That being said, I still feel like the instrument is lacking expression because it's just the same color, the same sorts of shapes, with no variation and no obvious scale." So steps 559 and 560 widened how it is struck and never which note is. Offered, not agreed: a scale of five steps, low large, few, slow and deep in colour, high small, many, quick and bright, picked by one thumb while the other hand strikes; then a second instrument that answers the note.

## Five notes (step 561)

`docs/mockups/five-notes.html`: Combining shapes with a scale of five steps, picked by a thumb at the foot while the other hand strikes. Low is few, large, slow, heavy and deep in colour (3 blades, one band, one sweep, red); high is many, small, quick, light and pale (26 needles, nine threads, a fan of ten slivers, near white). The hand still says how each is struck; colour now says only which note.

While it was being made the owner said what a scale is: "a way to measure degrees of change between one note and the other in a harmonic way"; notes on it "can perform consonance or dissonance", and the progression "should be perceived as uniform". By that these five are in order and no more: their steps were set by eye, never measured as even, and nothing says which two go together.

And what they are working towards: an instrument that uses the canvas "as the medium", as a wind instrument needs air, producing or transforming; a VFX instrument and a mandala instrument, "that's the ensemble".

Offered, not agreed: VFX produces light and pushes whatever is on the canvas; the mandala transforms, folding whatever light is on the canvas round its middle, and draws a figure of its own when it plays alone. Neither knows of the other. Then a VFX note and a fold have an interval, by whether their counts share a divisor: 3, 6 and 12 on a fold of 6 land on themselves, 4 does not. Known already: counts that do not divide (7 on 12) looked lopsided, not a clash.

Statement 79: five steps that change number, size, colour and time together are told apart and put in order without being told. Against it: they are taken for five presets with no order, or a step cannot be aimed for. Not tested.

## VFX and mandala (step 562)

The owner: "imagine a VFX instrument and a [m]andala instrument [...] that's the ensemble", the canvas being "the medium through which the instrument realizes its desired state".

`docs/mockups/vfx-and-mandala.html`: two instruments that share only the canvas. The canvas holds the light left on it for a few seconds, fading, and is moved by the air. **VFX**, played by hand, is Five notes: it makes light and pushes what is there, the mandala's lines too. **The mandala** plays by itself, a breath of 3.4 seconds going out from its middle: where the breath passes, whatever light is there is found again at each turn of its count, whoever made it, and a thin green line of its own is laid. Its part is 6, 6, 8, 8, 12, 12 repeats and round again. Neither has a line of code that asks after the other. A button leaves VFX alone; touching nothing leaves the mandala alone.

Seen in stills: a stroke becomes a six-pointed star at the next breath; a ring off the middle a wheel of combs; a second stroke bends the star, and the breath after that makes the bend itself regular. What the mandala finds again is what is brightest, never a sum, so a figure already regular stays as it is.

An interval between a burst's count and the mandala's shows only where the burst is made at the middle: 3 blades on 6 fall on six, 4 on 6 make twelve. Bursts have even blades here for that reason, and the highest note 24 of them and not 26.

Statement 80: two instruments that share only the canvas make pictures neither would make alone, and most moments of it are worth freezing. Against it: it is a kaleidoscope laid over a brush; the mandala does the work whatever is played; or the two seem to take turns and not to answer each other. Not tested.

## VFX synth (step 563)

The owner: "the shapes can't alter, the colors can't alter, the stroke can't alter [...] imagine you brought out a synthesizer and had knobs [...] how do we go from a slash to a laser beam, from a laser beam to an explosion within the same instrument?"; "how can gestures interact with these knobs so that notes can drive the production of these VFX?"; and of the smoke, that it is hard on performance.

`docs/mockups/vfx-synth.html`: one engine. A strike throws blades from where the gesture was: how many (Count), how far round (Spread), how long, how wide, straight or bent (Bend), thin at the ends or an even bar lit along its middle (Taper), Soft, Rough, how long it is held (Hold), Sparks, Smoke, Color. Slash, Laser beam and Explosion are three settings of those twelve and share all their code: a slash is one tapering blade as drawn, a beam one even blade, straight, across everything and held, an explosion many short broad ones every way. A strip goes between the three, every knob moving at once; between beam and explosion there is a fan of beams, which nobody asked for. While a knob is turned the last gesture is struck again and again.

Gestures turn knobs. **Speed**, **Press** (how long the finger was still first), **Curve** and **Height** each have an amount for each knob, as a synthesizer's velocity or wheel has: one is chosen, and the knobs then show and set how far it turns them. As it opens, Press opens Count and Spread, so that a slash pressed for longer first becomes a fan and then an explosion.

The air is no longer evened out, which took sixteen passes a frame; it is stirred by a field that only turns, at fewer points, and the pixels are brought down where a device does not keep up. A frame took 410 ms here in software against 620 for Slash, widened and 650 for Five notes; no phone was timed.

Statement 81: slash, beam and explosion are places in one instrument, and what lies between them is of use. Against it: it feels like three effects with a crossfade, or the between is never where one stops. Not tested.

**How it and the mandala meet.** The owner: "Don't put the synth over the mandala. They're two separate instruments"; "how does the mandala and the synth meet over the canvas? That's the visual harmony that we needed to develop through an established visual grammar." So the synth is alone here. Offered, not agreed: harmony belongs to the medium, as in air. The canvas has one law: where two lights cross, those that agree strengthen each other and stay, those that do not shimmer and fade. To agree is to share a direction, a count, a place or a time; the more of them, the more consonant. Direction first. In VFX and mandala nothing could clash, since the mandala repeated all it found, so nothing there could be harmony either.

The owner, of VFX and mandala: "the artifact you produce is one approach of mixing that feels appropriate. I like the fact that these VFX produce effectively ink that the mandala uses and constructs itself with. That's one strategy." So **ink**, one makes light and the other builds itself of it, is a way of mixing they like, and one of several; the law of agreement above is offered as another beside it, not in its place.

## Ink (step 564)

`docs/mockups/ink.html`: the way of mixing the owner liked, with both instruments whole. **VFX** is the synth of step 563 as it is. **Mandala** is now an instrument too, with ten knobs of its own (Repeats, Turn, Mirror, Nest, Reach, Petals, Line, Color, Breath, Memory), and played by touch: with its side chosen, a touch is where its middle goes, and a breath from there. One hand plays one at a time; the other goes on, the mandala breathing by itself. They meet only on the canvas: neither reads the other's settings.

The mandala builds itself of the ink: what it finds is repeated, and its own line is drawn in the colour of the ink it stands on, faintly in its own where there is none. Where two inks meet the brighter is kept whole, so that colours stay themselves and do not wash to white.

In stills, one stroke of each and the same mandala: a slash gives a soft rosette, a beam a woven star, a fan of beams a dense wheel, an explosion a coral of torn petals. With Mirror and Nest up, a slash halfway to a beam gives a figure with a figure inside it.

Statement 82: the ink decides what kind of mandala it becomes, and the mandala's settings what is made of the ink, so that a player plays both. Against it: every mandala looks alike whatever the ink, or the mandala's knobs do all the work. Not tested.

## Harmonics (step 565)

`docs/mockups/harmonics.html`: the mandala alone. **One petal is drawn, and as many as fit go round**: its width gives the count, so a petal drawn wider under the finger runs down through the counts. Only a whole count closes a circle, as only whole waves fit a string, so the notes are not chosen but come with the shape. A tap rings a ring; a hold takes it, to pull, turn and let go. Up to five sound at once, each a number at the top, pressed to take it away.

- **A note** is a petal count. Twice the count is the same colour, as an octave is the same note.
- **An interval** is a ratio of counts, and how well two fit is how many places their petals share: 6 with 12 share six, 6 with 9 three, 6 with 8 two, 6 with 7 one (their greatest common divisor).
- **In time** each ring breathes as many times in 24 seconds as it has petals, so rings that share many places also reach out together often.
- **In tune** allows only counts that share three places or more with all that sounds (or all of its places, where it has fewer); **Free** allows any.

Light gathers where petals of two rings line up as both reach out. That glow is a rule written here, not a finding: what is to be found is whether the shapes feel related.

Statement 83: rings whose counts share places feel as if they belong, and the others feel apart. Against it: In tune and Free feel the same, or In tune only feels tidier. Not tested.

### Loops for the mandala (step 566)

In the same page, asked for by the owner: a gesture that keeps changing a ring by itself. **A finger pulls down from a ring's number and, without lifting, moves**: down is out, up is in, across turns it. Lifted, what it did repeats, its place shown round the number. Pulled down again it is recorded afresh; a tap on the number stops the loop, and a tap on a ring without one takes it away. The hand is then free to draw petals over it.

- Two rules make any gesture a loop. Its length goes to the nearest of 1, 2, 3, 4, 6, 8 and 12 seconds, all of which divide the 24 the rings breathe in, so the whole comes home together. Its ends are joined: a turn of about a whole petal goes on turning, a smaller one comes back.
- Turned, two rings line up at one place after another, so the light where they meet travels round. The light is now worked out petal by petal, wherever two stand together.
- What repeats is a movement of pull and turn, never a ring by name, so the same loop could be put on another ring or another scene: a first piece of a score that carries.

Not made: a loop of the count itself, which would be a melody.

### Playing any scene

The owner: gestures, scores and effects should carry from one scene to another, as a DJ's do; an effect could look for circles, or for overlaps as Light did, and be applied across scenes as a patch. Distilled, not agreed: a **scene** is arranged as it likes; a **patch** is an effect and the kind of feature it listens for, never a shape by name; a **score** is gestures over time that play the patch. They meet in a short list of features any scene can be read for (circles, crossings, edges, tips, a centre, a beat). Where a scene lacks the feature the patch is silent. To try next: one patch and one score, unchanged, over two unlike scenes.

## Over a track (step 567)

`docs/mockups/over-a-track.html`: the mandala of steps 565 and 566 performed over a soundtrack, as the owner asked: build-ups, sustains, releases, beats and pulses, all of them played. **Nothing follows the sound by itself but the beat**, so what fits the music is what the person does; a picture that moved to the audio would be a visualiser. Each kind of moment has one touch:

| In the music | The touch | What the mandala does |
| --- | --- | --- |
| Beat | tap a ring (the middle or outside: all) | it swells and leaves its outline going out |
| Pulse | swipe down from a ring's number and move | the movement repeats, 1, 2, 4, 8 or 16 beats long |
| Sustain | hold a ring | it stays open and lit, and can be pulled and turned |
| Build-up | hold the middle | all draws in, winds round and quivers faster, over two bars; sliding out hurries it |
| Release | let go of the middle | all opens at once, on the next half beat, as far as it was wound |
| Note | draw a petal | a new ring |

Rings breathe on the beat, and twice as many petals breathe twice as often. The track is made in the page: 28 bars at 100, air, groove, a build-up with a held breath at its end, a drop, a release. A track of one's own can be opened, which never leaves the page; its tempo is guessed from where its rises in level fall, and tapping the number along sets it.

Statement 84: a hand can make the picture and the sound feel like one thing, given a touch for each kind of moment and a shared beat. Against it: it feels no better in time than touching at random, or the loops do all of it. Not tested. Not made: keeping a performance to watch again, or to play over another track or scene.

## What research says

Two independent readings of this record against established research were made on the same day: `docs/grammar-research.md`, in this repository, and "Visual grammar: findings and research", a Claude Doc made in a thread of its own (https://claude.ai/artifact/HkEgU5Kwt4hMYdh763s94E). Neither has changed a definition here; that is the owner's to decide.

## Every instrument so far, against the two tests

The owner asked for all of them to be held to the refined definition: it can be played by itself, given ink; and what it puts on the canvas comes from its player and not from what is there (statement 45). Judged from their rules as written here, not by playing them again.

| Instrument | Plays alone | From its player only | Verdict |
|---|---|---|---|
| Reed | Yes | Yes | An instrument, one note at a time like a flute. Its range is small |
| Ripples and Threads, in Weave | Yes | Yes, neither knows of the other | Two instruments, the clearest pair so far |
| Bands and Thread | Yes | Yes | Instruments, with too little range |
| The nested form, and the mandala | Yes | Yes | Instruments, one voice each |
| Edge, bars and rings, in the score study | Yes | Yes | Instruments with five notes each |
| Discs and bars, in the duet | Yes | Yes, neither sees the other | Two instruments |
| Brush, and the mandala tool | Yes | Yes, a copy comes from the stroke, not the canvas | Instruments |
| Brushes with one principle each | Yes | Yes, each changes only its own stroke | Instruments |
| Compass and drop | Yes | Yes | Instruments |
| Sculpt | Yes | No, petals join the ones beside them | One instrument that can’t be split up or joined |
| Overtone | Yes | No, its bodies read each other | One instrument, closed to any other |
| Discs and bars, in One span | Together | No, each changes to fit the other | One instrument, as Miguel said |
| Shapes that spring back when pushed | Yes, if the shapes are part of it | Yes | An instrument with a body, like a string |
| Turn, Move and Bend | No | No, they rearrange what’s there | Ways of playing |
| Aligner, and the six principles as dials | No | No | Effects |
| The second player that hears balance or symmetry | No | No, it listens and then chooses | A player, not an instrument |

Not judged: the flower, ring and braid of the mixes, and the leaves and their ring, which nobody plays.

- **It agrees with what the owner had already found** of One span (one instrument), Overtone (cannot be layered with others), and turn, move and bend.
- **It does not say what is good.** Bands and Thread pass, and lacked range; the brushes with a principle pass, and it was hard to make anything with them. Range is a test of its own.
- **Chords are not required.** Reed has one note at a time and passes.
- **Players may look at the canvas; instruments may not.**
- **"Adds light" was too narrow, and is taken out of 45.** Bands, Thread and the mandala were mixed by turns of light and dark, and in Weave adding alone did not show a fifth from a tritone: it took the canvas keeping the crossings. So an instrument gives its part, and how the parts mix is a rule of the canvas. Compass and drop is mixed by plain adding, so its harmony may be faint for the same reason.

## How to try the six

1. Sound off, half a minute each. Tap a finger on the table with it. Is there one beat to tap?
2. Still without sound: point at when it comes home. The bar line where the hue returns is every eighth bar.
3. Sound on. Do they seem to be one thing?
4. Play it. Does what is touched feel like a part of the piece?

A guess that holds for 1 but not 2 has rhythm and no harmony, and the other way round; two that hold for different things can be put together.

## Measured, roughly

Each was filmed for sixteen beats, 30 pictures a second, and how much of the picture changed from one to the next compared with a steady pulse: 1 is all of it starting on that pulse, 0 is chance. Of the beat, its half and two beats, the best was: Strands 0.86, Canon 0.80, Arms 0.65, Measure 0.63, Chase 0.56, Rings 0.42; Crossing 0.27 and Pursuit 0.18, which keep no beat. Some other tempo fits Crossing and Pursuit better (0.44 and 0.34), and comes near for Measure (0.50) and Rings (0.32), so of the six those two show their beat least plainly. It says that movement is in time, not that it is felt to be. Chase had trails when it was filmed, since taken out as they hid its figures.

## Flashing

Measured on the safe side of WCAG's limit: the share of any 341 by 256 pixels that flashes more than three times in some second, together or not; past 0.25 is past it. Measure at one pixel to a pixel of the page or finer: at half that, thin edges shimmer between pixels, which first made Crossing look past the limit when it is not (0.01 left alone, 0.02 played, at twice).

- **Left alone, no scene in the app is past it** (six seconds each, 78 scenes; Rings was, at 0.39, and is made calmer: its lines dimmer, and its pools drawn by a hold and no longer shaken by a tap).
- **Tapped five times a second**, these are: Circle, Saw blade, Current, Pelt, Tissue, Fault, Lace, Warp, Moiré, Resonance, Arms, Strands, Canon, Ripples, Hum and Kaleidoscope. Tissue, Saw blade and Campfire have much red too. Each flash is then a tap's own answer. Not changed.
- Overtone 0 and 0.10, Sculpt 0 and 0.02, Weave 0 with all six patterns on, 0 tapped fast and 0.02 (red) as it plays itself, Reed 0.15 tapped five times a second and 0.09 as it plays itself (its bands were past the limit, at 0.39, until they were made dimmer than their edges).

## How it is made

The piece is lines of formulas (`web/scenes/lines.ts`) that any formula in the scene may read: `hue`, `tense`, `go`, `groundHit`, `middleGo`, `leadN`. Nothing was added to the engine or the library: chords, places and the figure are these scenes' own. A crowd (`web/scenes/crowd.ts`) may now say where it is seen apart from where it is moved to (`at`), which is how a chase that never stops can land on a beat.

`test/sculpt.test.ts` holds Sculpt to its table. `test/score.test.ts` holds the six to the same notes on the same beats, the chords to their bar lines, and the chase to its figure on the first beat of a bar.

## Not known

Whether any of it is felt: that is what they are for. The owner has played the six; Sculpt nobody has yet, and it was not heard as it was made. The piece is 32 beats round and says nothing new after that. A touch adds a note and is not remembered; a scene that takes up what is played, as Downbeat does, comes after a guess has held.
