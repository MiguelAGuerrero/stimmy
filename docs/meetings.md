# Case studies: states taken as shapes meet

The owner, of the five ways shapes can interact (`docs/mockups/interactions.html`, `docs/mingling.md`): "create case studies from these, and implement state."

Merge had become Confluence. The other four are made into scenes here, each with a state taken by where shapes are: touching, near, or in a part of the scene (step 464). In each, the state changes how a shape moves, and how the shapes move changes their states, and the rest is what comes of it.

## The four

| Study | Scene | What a shape is in | What takes it there | What comes of it |
|---|---|---|---|---|
| Spread | **Kindling** (`web/scenes/kindling.ts`) | asleep, alight, spent | touching one that is alight; too many near for too long | fires that run through a crowd, leap where two brush, go out at a gap, and break up what they ran through |
| Chase | **Pursuit** (`web/scenes/pursuit.ts`) | thorn, leaf, ring | which side it began on; touching the kind that catches it; the thick of a pack | packs, chases that close into spirals, a kind nearly gone that comes back |
| Flow | **Wells** (`web/scenes/wells.ts`) | draws, sends, spent | a drawing one and a sending one touching; above or below the middle | a field of needles always drawn afresh, by wells that seek what puts them out |
| Interfere | **Crossing** (`web/scenes/crossing.ts`) | alone, stirred, together, parting | one near; one touching; long enough together | rings that fall into step, with beads and lattices where they cross |

A tap changes the state of the one touched, a hold draws or drives them all. Each has voices struck as a state is entered, so what is heard is what is seen.

Kindling's group has a state of the whole too: each copy alight adds to its heat, and past a line everything is ablaze until it drains.

## What the states can read now

In a chart on a group (`src/scene/chart.ts`), worked out as its copies move rather than from where the layout put them:

- **Two selectors.** `touching`: those whose edges meet its own. `near`: those closer, edge to edge, than their two sizes. Where there are several, the most, the average or the least of them, as with any selector; where there are none, the arrow is not taken.
- **Five readings of its own** (`MEETING`): the gap to the closest, how many it touches, how many are near, how far across and how far down it is.

In the editor they are where any other reading is: an arrow's Whose has touching and near, and a view beside Input and Transform, Near, has the five, each with its value now.

A motion may read through them too, wherever it reads a selector.

## What the engine needed

- **`among` may keep one of its outcomes** (`fold`: the most or the least) as well as add them, and **pass over** those that do not count (`only`), before working the rest out for them.
- **`src/core/among.ts`**: the inside of an `among` as one loop over an array of numbers. Kindling's step came down from 4.3 ms to 1.4.
- **`crowd`** (`web/scenes/crowd.ts`): copies that go where they will, as lines: a force between two, what each does by itself, a room they keep to. The group's chart decides their states from where they have got to.

## What it does not do

- **The states are in the editor; the forces are not.** Drawn to, driven off, hunts and swirls are lines in a scene's file. A thing moved by the editor's own motions can still be read by touching and near.
- Only copies of one group see one another. Two groups, or two entities, do not.
- What touches is a circle round each, whatever its outline: a star's points do not reach further than its radius, unlike in Confluence.
- The biggest, and the nearest as it moves, are not selectors yet.
- It costs by the square of how many there are: 34 is comfortable, 100 would need a grid of who is near.

## Measured

In a container, not on a phone:

| | Kindling | Pursuit | Wells | Crossing |
|---|---|---|---|---|
| copies that meet | 34 | 27 | 6 | 5 |
| a step, ms | 1.4 | 1.4 | 1.7 | 0.2 |

- Wells' cost is its 209 needles, each a formula of seven pulls, not its meetings.
- Left alone, each still does all it does late on, and stays on a phone's screen (`test/meetings.test.ts`, 40 s).
- Flashing, over blocks a tenth of a phone's width, with ten taps a second for 9 s: no part of the screen brightened and dimmed three times in a second in any of the four.
- Not seen on a real phone, and not listened to.
