# Choreography: three scenes set off by triggers

The owner: "create some complex scenes using these new layouts and motion patterns that interface with other rules and potentially sub-layouts as well ... I don't want to reuse the same contour interaction rule set. I want it to be something new and different, just to see how a trigger system works within a choreographed scene. Choreographed in this case means that the scene follows a visual grammar."

All three are in `web/scenes/choreographed.ts`, drawn by `web/scenes/grammar.ts` as the ten of `docs/patterns.md` are.

## The dance they share

| part | what is seen | what is heard | what ends it |
| --- | --- | --- | --- |
| playing | outlines fill, on the beat | a drum on the beat, a harp for you, a glass for them | **the scene's own rule says it is full** |
| breath | all of it draws in | nothing | two beats, on the second |
| drop | all of it is turned over, thrown open, and comes by without end | a bell and a deep drum, then the beat | eight beats |
| settles | it goes, and is turned back | the beat | four beats, and it is begun again |

They are the scene's states, so the States view shows them and each arrow says what sets it off. A scene left alone goes through all of it.

Added to the grammar: **turned over** is the drop. Dark is light, and orange is blue. What was yours is still told apart.

## The three triggers

| scene | layout | what sets things off | a tap | a hold |
| --- | --- | --- | --- | --- |
| **Carry** | threes, in fours, in fours; a droste behind | **a count**: three make one of the next ring out, four of those one of the next; 48 is full | adds one, from the finger | adds four a beat |
| **Breach** | orbits in a droste, each ring turning against the next | **a way through**: a shot goes as far as open doors let it, and opens the one that stops it; a ring all open goes off, six shots at once; the first shot out is the drop | aims a shot | a stream of them |
| **Corps** | fours in four figures: rows, rings, a cross, one ring | **imitation**: each does what the one who leads did, later the farther off it stands; the longer they dance the less late, and as one they drop | says who leads, and gives the move: high, low, a side, the middle | gathers them, and they are one at once |

What each keeps of you: Carry an orange triangle wherever you added one, so the outermost ring is a score of what you did; Breach the doors you opened; Corps your moves, in the phrase from then on.

## Found on the way

- **A trigger is a line that is 1 for one step** (`full`, `outs > 0`, `goesOff2`), and all that follows reads it: a count, a state, a sound, a thrown copy. Nothing new was needed in the engine.
- **Which of many** is a number whose bits are they: 48 triangles, or a ring of twelve doors, are one value each, read by a copy as `floor(mask / 2 ^ i) % 2`. A phrase of moves is the same in digits of eight.
- **What is in an `orbits` or a `droste` reads which copy it is in** by `i` and `parent.i`, so sixty doors are one shape in two layouts.
- A layout's `radius` goes no higher than 600, silently: farther out, give the group a scale (`path: { scale }`).
- What these needed and an editor could not make: the rules themselves. They are `rules` on the entity now (`src/scene/rules.ts`, step 524), seen and changed from the arrow that reads one; the parts end by beats counted in the arrows. Breach's doors, shots and rings each remember for themselves by rules written once for each of them (step 525).
