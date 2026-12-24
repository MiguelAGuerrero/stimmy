# Visual studies: what the core can draw, and what to design for

> **As built, step 344:** all six studies have been made again with what the core has since been given. What follows describes them as they were.

The owner asked for a variety of scenes (orbitals, particles, light shows, tessellations and more) to play with visual relationships, built only from today's three component kinds (disc, ring, glow), to find out what the core needs for rich audio-visual experiences. Six study scenes were built (step 100). Pick them in the Project panel on a desktop, or with the Scene menu at the top of the Hierarchy on a phone. Each answers a tap, a hold, build-up and any sound.

Code: `web/scenes/` (one file a scene, `index.ts` lists them, `build.ts` holds the stand-ins described below).

## The scenes

| Scene | What it is | A tap | A hold | Build-up |
|---|---|---|---|---|
| Orbitals | a sun, three planets on orbit lines, three moons round two of them; one entity | turns the system up to 4× faster, the sun flares | the orbits draw in, the sun reddens; let go and they spring out | orbits widen by half |
| Particles | a fountain; each spark a template instance carrying its direction, speed and hue | a burst (up to 80 sparks a second) | a pour (up to 50 a second) | sparks fly faster and higher |
| Light show | five coloured lights on Lissajous paths, adding where they cross, round a mirror ball with turning glints | every light flares, the colours step a fifth of the wheel | the lights gather to the centre, the glints spin up | the sweeps go faster |
| Tessellation | 61 hexagonal tiles, each its own entity, a wave spiralling out across them | on one tile: it alone swells | on one tile: it shrinks and warms | the wave rolls faster, the colours spread |
| Ripples | a pond; each drop a template instance placed where it fell, a ring with a trailing echo | a ripple from the middle | rain: up to 8 scattered drops a second | ripples spread wider |
| Mandala | three rings of petals (8, 12, 16) turning against each other round a glowing heart, breathing | it blooms open | it closes and warms; let go and it opens past rest | the rings turn faster |

Each scene is an honest attempt: where the core could not do something, the scene does without it, or fakes it, and says so in its file.

## What worked

- **Composition holds up.** Everything above is links, waves, ages and latches. A phase turned into x and y gives orbits; one turning clock times different rates gives counter-rotation; one factor on every radius makes a whole system breathe or close.
- **Nesting.** A moon nested in its planet rides along with no extra work (`parent`, step 63).
- **Spawning with carried values.** A spark keeps the direction and hue it was born with; a drop keeps where it fell. Templates and routes (step 29) are the right model for particles.
- **Additive light.** Glows add where they overlap, so the light show mixes colour for free.
- **Local and global.** A tap reaches one tile, a sound reaches every tile: the input model (aimed or broadcast) gives this distinction without design.
- **Safety.** The glows' rate limits (`maxRate`) keep a burst of taps from flashing.
- **Cost.** In the engine alone, the heaviest scene (61 tiles, 3416 nodes) takes 0.63 ms a step, 8% of the 120 Hz budget; particles (90 instances) 0.46 ms. On a phone the editor's panels, not the engine, are the limit with 61 entities.

## Written by hand: what the scenes needed code for

The scenes hold data, as entity files must, but six helpers in `web/scenes/build.ts` write nodes for them, as presets do. Each marks a missing piece of the core:

| Helper | What it stands in for | Nodes it costs |
|---|---|---|
| `turning` | an **integrator**: a phase whose rate can change without jumping. Built from an age reset every step (the step's length) and `previous` | 4 |
| `around` | **polar placement**: a point at an angle and a radius. Built from two waves (the core has a 0-to-1 wave, not sine and cosine) | 9 a point |
| `scatter` | **noise**: values that look random. A fast phase at an odd rate, read at the moment of spawning (the core has no randomness, by design) | 5 |
| `every` | **emission at a rate**: a stream of moments. A turning phase whose saw falls | 7 |
| (loops in the scene files) | **arrays**: n copies a share of a turn apart (petals, glints, planets), or a grid of tiles. A definition cannot repeat a block, number its copies or name an expression of its own | the mandala: 36 petals, about 1200 nodes. *Gone in step 102: repeats* |
| (placement feeds) | **an index per instance**: each tile is told its distance and angle by a constant in its placement's feeds, the only way one copy can differ | 2 a tile. *Gone in step 102: a placement's repeat tells each copy* |

## Faked, or impossible

| Wanted | What happened |
|---|---|
| Lines, beams, polygons, petals, stars, hexagons | Only circles. The tessellation's hexagons are circles on a hex grid; the light show has no beams; the mandala's petals are dots. *Built in step 102: line and polygon kinds* |
| Rotation | No component has an angle, so nothing can spin in place; rotation only moves things round a centre. *Built in step 102: every component has a turn* |
| Opacity of a disc | A disc has no alpha: a spark fades by shrinking. Only a ring has `alpha` |
| Draw order | The renderer layers by kind (rings, then discs, then glows), whatever the scene's order. A dark disc for the pond hid every ripple, so the pond is a faint glow |
| A background | The canvas is black; a scene cannot set its colour or a gradient |
| Trails and afterimages | No feedback buffer: a moving light leaves nothing behind. Light shows and particles want this most |
| Interference | Ripples cross but do not interfere: each ring is drawn alone. Wanted: fields that add (a shader over the scene, or a component that samples others) |
| Where a tap lands | A tap is an input, not a place: a ripple can start only from the middle. The touch's x and y are not inputs |
| Waves across entities | A wave rolling from a tapped tile to its neighbours needs a route per neighbour (366 for 61 tiles) and a delay; routes have no delay and reach one named entity each |
| Bursts | A route spawns one instance per event; a burst of 20 sparks needs 20 events. The fountain emits a fast stream instead |
| Events carrying a parameter | An event carries nodes only: the pond passes energy through a node to carry it |
| Size to the screen | Scenes are in CSS pixels from the centre; the orbitals had to shrink to fit a phone |

## What to design for, ranked

Ranked by how much they would open up, against how much they cost the core's rules (pure, data only, no randomness).

1. **Built (step 102).** **Arrays: a component or a placement repeated n times, each told its index.** The mandala, the tessellation, the glints, the planets and the lights are all "n of these, each a little different". One feature: a `repeat: { count, as: "i" }` on a component (or a placement), with `i` and `i / count` readable by its links. It would remove most of the loops and the per-tile feeds, and the 9-node `around` per copy.
2. **Built (step 102).** **Shape kinds: a line (from, to, width) and a polygon (sides, radius, angle), with an angle on every component.** Beams, hexagons, petals, stars, spokes, and spinning in place. Each is a kind in `src/library/components.ts` and a shape in the renderer; the engine needs nothing new.
3. **A few core operations.** An integrator (accumulate a rate: phases, drifting values), sine and cosine (or polar placement as a place: angle and distance besides x and y), and a hash of a number to a scattered value (deterministic, so the core stays pure: noise from the instance's index and time). Each replaces a helper above.
4. **Rendering of the scene, not only of shapes.** Draw order by the scene (a `layer` per component), opacity on every kind, a background, and trails (a fading feedback buffer as a scene setting). Trails alone would change the light show and the particles most of all.
5. **Places as inputs.** A touch's x and y (and its pressure, already an input) given to the entity it lands on, so a ripple starts where the finger is and a light follows it.
6. **Spatial propagation.** A route with a delay, and routes to a group (every tile, the tiles near this one), so a wave can travel from what was touched across the field. Routes with a delay also give echoes, which the loops plan wants (`docs/loops-plan.md`).
7. **Bursts.** A spawn route that wakes n instances at once, each told its index (with arrays and a hash, a spray of sparks with a direction each).
8. **Fields.** Interference, metaballs, light falling on shapes: a component that reads the others, or a shader pass over the scene. The largest change, and the one furthest from the core today; worth a mockup before any design.

Smaller: events carrying parameters; a scene's size in units of the screen; the editor's panels for scenes of many entities (61 rows in the Hierarchy, and 61 Inspectors to look through).

## As built (step 100)

Six scenes in `web/scenes/`, listed in `web/scenes/index.ts`. The page runs the scene named in the address (`?scene=mandala`), else the last one picked (kept in local storage), else the circle. Picking one reloads the page on it, so every panel starts afresh. On a desktop the scenes are the first list of the Project panel; on a phone, which has no Project panel, a Scene menu at the top of the Hierarchy drawer. The circle scene is unchanged. No change to the engine.

## As built (step 102): repeats, lines, polygons and a turn

The first two of the ranked list, as the owner chose: repeats of both kinds (components first), a line with a length and a width, a polygon with sides and a radius (and a star inset), and a turn on every component that nested components follow, as in Unity and Unreal.

- **A turn on every component** (`PLACE.angle`, `src/library/components.ts`): degrees, clockwise on the screen. `layout` (`src/scene/entity.ts`) composes the parent's frame: a child's offset is turned by its parent's angle and scaled by its parent's scale, and the angles add. A component nested in a turning one is carried round with it.
- **Line** (`line`): `length`, `width`, `alpha` and a `fill`. Drawn as light (it adds, like a glow), with round ends and a soft halo; at a turn of 0 it points right, from its place.
- **Polygon** (`polygon`): `radius`, `sides` (3 to 12, rounded), `star` (0 is a plain polygon, towards 1 a sharp star), `alpha` and a `fill`. Drawn solid; at a turn of 0 a corner points up.
- **A component block repeated** (`EntityDefinition.repeats`): `{count, components, nodes, links}` per block, expanded to plain data before the entity is built (`expandRepeats`). A copy's names take the block's name and its number (`petal 3`, `petal 3 arm`, and their properties `petal 3.x`); inside the block, `@index`, `@share` and `@count` read as that copy's numbers wherever a node or link writes one. A block's components may nest in the entity's own (a wheel) or in each other.
- **A placement repeated** (`Placement.repeat`): a hex of `rings`, a ring of `count` at a `radius`, or a grid of `columns` and `rows`, each a `gap` apart. The copies are entities named `tile 1`, `tile 2` ...; each is told its `index`, `share`, `out` (its distance from the middle, 0 to 1) and `around` (its direction, a share of a turn), but only those of them its definition exposes as parameters. `expandScene` expands both kinds before a scene is built; the editor reads the expanded scene.
- **The studies, rewritten where it helped.** The mandala: 12 spokes and three wheels of triangles, five-point stars spinning in place, and diamonds, each wheel one turning invisible disc its petals nest in. Orbitals: one `planet` block of three, its orbit, arm, planet and moon from the copy's index. The light show: five lights and eight beams from the mirror ball, the beams turning with the ball. Tessellation: 61 hexagons from one placement's hex repeat, each turning as the wave passes. Particles: each spark trails a streak along its heading. Ripples is unchanged.
- **The Inspector's header** groups an entity's components by kind with a count (`○ ×40`), so an entity of 76 components still reads.

Cost: the mandala now draws 76 components (1927 nodes, 0.35 ms a step); the tessellation 0.73 ms, 9% of a step's budget.

Still open, in order: an integrator, sine and cosine and a hash (`turning`, `around`, `scatter` and `every` remain in `build.ts`); draw order (*step 105: a component may set its `layer`; by default still by kind, and within a layer in the scene's order*); opacity on a disc; trails; places as inputs; delayed and group routes; bursts; fields. The editor still lists 61 tiles as 61 entities.

## As built (step 111): the audit's fixes to repeats and shapes

Repeats rename references only: a block's node may be called like an op, a phase or a curve, and a state machine's triggers are renamed with their nodes. Every copy of a repeated placement shares one expanded definition. A parent or a route may not name a repeated placement, only one of its copies; a count of 0 is refused. A polygon at radius or scale 0 draws nothing; its edge is the distance to its side, so a sharp star's spikes stay smooth.
