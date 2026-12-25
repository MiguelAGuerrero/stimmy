# Shapes that change one another

The owner: "a abstract emergent complex system ... focus on how different components within the scene interact with each other to produce striking visual effects on the basis of their own visual properties. Whether that be blending modes, their silhouettes, contours when they merge together, or through state management that triggers on intersection or proximity or presence, position ... vector fields, gravity wells, attractors, repulsors. As guiding ideas, but not necessarily something to hard code for."

The other four became scenes of their own after it: `docs/meetings.md`.

Built as step 463: five ways to interact tried side by side, the best grown into a scene, **Confluence**, and what the engine lacked for it.

## Five ways, tried

`docs/mockups/interactions.html`, each to be played with a finger:

| Study | How shapes interact | Kept |
|---|---|---|
| Merge | outlines join as they come near, hues draw or push | the whole of Confluence's look, and its first rule |
| Interfere | the rings of each cross the rings of the rest | the lines, now of all their light together |
| Flow | each bends a field that carries dust | not here: Wells |
| Spread | a state passes to what is near | company, which fills a shape until it turns |
| Chase | each kind wants another and flees a third | not needed: hues give it, with no kinds |

## Confluence

Twelve shapes (`web/scenes/confluence.ts`). No pair is named and none has a part to play. A shape has a place, a size, a hue and an outline, and all it does comes of those:

1. **Hues alike draw together, hues opposite push apart**, the larger the harder. A shape is both a well and a hill, by who is asking.
2. **Where two outlines touch, they are one**: a note, high for the small, in a voice by its outline (smooth glass, two lobes a kalimba, a star a harp, a burr a bell), and while they touch each takes a little of the other's hue. It is the real outlines that touch, so a star's points meet first.
3. **Company fills a shape. Full, it turns**: its hue goes to the far side of the wheel and it throws off what is round it. What it was drawn to it now flees.

The first two alone settle into a few still clumps. The third undoes what they make, so groups gather, agree, and break up, and where and when is written nowhere.

A finger or a sound is one more shape by the same rules (`STIMULUS`: up is high and gold, right is rough and ragged). A hold grows it. Two fingers turned stir them all; drawn apart or together, they part or gather them.

## What the engine lacked, and now has

- **`among`** (`AmongNode`, `src/core/graph.ts`): what one thing has to do with every other, worked out for each and added up, reading what the others give. Before, twelve that each heed the rest were 132 pairs of nodes written out. Attraction, repulsion, crowding, touching and agreeing are lines of it, none of them built in. In a scene: `among` in `web/scenes/lines.ts`, `their.x` being the other's.
- **`contour`** (`src/library/effects.ts`, `web/render/passes.ts`): an effect that takes the picture as a map, its brightness the height. What is above a level is one body with one edge, so lights near each other join; lines run where it is as bright. It costs one pass whatever the scene holds, and is in Add for any scene.
- **A glow has an outline** (`lobes`, `wavy`), so lights that merge are not all round.

## What it does not do

- **`among` is written in code.** Nothing in the editor makes one. A state of a group's copies may be taken by what is near or touching there since step 464 (`docs/meetings.md`); "drawn to" is still to come.
- Only the shapes of one entity know one another this way; two entities still do not.
- `among` costs by the square: twelve and a guest are 156 pairs. A hundred would need a grid of who is near.
- Blend modes are not among what shapes act by. All their light is added, as the map needs.

## Measured

- Left alone for a minute: about 40 meetings in each of the four voices and 38 turnings; near ones are of more alike hue than far ones (`test/confluence.test.ts`).
- A step costs about 0.6 ms in a container, against about 1.2 for Light show.
- Flashing, over blocks a tenth of a phone's width, with ten taps a second for 20 s: at the worst moment 3% of the screen brightened and dimmed three times in a second.
- Not seen on a real phone, where thirteen large lights and a pass over the whole screen are what would slow it, and not listened to.
