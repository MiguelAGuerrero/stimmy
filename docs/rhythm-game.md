# Bud, a rhythm game made of what there is

The owner: "create a rhythm game. With the current feature set", "Think Pebble but gamified", "You can add extra gaming elements to really enhance the experience, rather than it just be a state machine", "Again, working with the current system".

`web/scenes/bud.ts`. Nothing in the engine or the app was changed for it. As every scene, it does not explain itself on screen.

## How it plays

A face is asleep in a closed flower. A tap wakes it, four beats are counted in, and rings close on its rim, one for each note of its tune. A touch anywhere, as a ring meets the rim, plays the note and opens part of a petal.

| Element | What it is |
| --- | --- |
| Goal | All 32 petals open: eight to each part of the song |
| Rising difficulty | Four parts, 84 to 126 beats a minute, each with more notes; then all of it 6% quicker for each win, five times |
| Rings | Thin, a tap. Thick, a hold for as long as it is thick. Gold, a tap worth three |
| Timing | Within 0.05 s, a burst and most of a petal; past 0.105 s, a little, and the run does not grow |
| Combo | Ten beads on the rim, one for each in a row. All ten and it glows: half as much again for each, and a chime over the tune |
| Losing ground | A ring missed folds half a petal, a touch where there is none a quarter. Enough of them and the song falls back a part |
| Climax | A storm: rain, lightning on the beat, the fastest part |
| Ending | Morning, and one to three stars: at most 3 slips for three, 10 for two |
| Worth replaying | Stars won stay in the night sky, twelve at most, while the scene is open |
| Lost | No petals and four missed in a row: it falls asleep |

Played by a script: every ring in time wins in about 43 s; one in twelve missed, 58 s and two stars; one in four, 110 s and one star; tapping all the time wins nothing. These say it can be won and lost, not that it is fun: that is for hands.

## How it is made

One chart holds the parts of the song. The song is one table, looked up at two places: three beats ahead, where a ring is thrown (a template's instance that follows the beat), and at the present, where a touch is judged. The rules are some fifty lines of formulas, made nodes by `web/scenes/lines.ts`, a helper for scenes written in code.

## What the current system could not do

1. **A tune, and a beat, for a scene.** As the voices' case studies found: both are written out by hand, some 370 of the scene's nodes to look up 62 notes twice. No song can be changed in the editor. (Both are there since step 453, `docs/beat-plan.md`; Bud is still as it was made.)
2. **Rules as formulas.** An entity's nodes cannot be written as formulas, only values can, and a chart cannot count or add at a moment ("a petal more for a tap in time"). A chart's values only fill and drain with time. The game's rules are seen in the editor only as nodes.
3. **Exact time.** A touch is judged on the frame that hears it, and a struck note sounds when a frame gets to it, not on the audio clock, so both are up to a frame out, plus the device's own delay. The game allows 0.03 s for that; it should be measured on each device, as rhythm games do.
4. **Two fingers.** Touches by two fingers are one input, the larger: a second finger that lands before the first has lifted is not heard as a tap. Fast parts must be played with one, or without overlap.
5. **Keeping anything.** A scene forgets all when it is closed: no best score, no stars from yesterday.
6. **Words and numbers.** There is no text shape, so a score cannot be shown as a number. Beads, petals and stars say it instead.
7. **A vibration** as a ring is hit: scenes have no such output.
8. **A stroke wider than 40**: a hold's ring is a ring of light and two outlines.

**First to build, if the game is to go on: 3 and 1**, since it is felt in every touch, and a song that can be written in the editor makes it many games.
