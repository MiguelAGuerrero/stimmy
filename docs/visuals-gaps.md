# Visual studies: what the core can draw, and what to design for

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
| (loops in the scene files) | **arrays**: n copies a share of a turn apart (petals, glints, planets), or a grid of tiles. A definition cannot repeat a block, number its copies or name an expression of its own | the mandala: 36 petals, about 1200 nodes |
| (placement feeds) | **an index per instance**: each tile is told its distance and angle by a constant in its placement's feeds, the only way one copy can differ | 2 a tile |

## Faked, or impossible

| Wanted | What happened |
|---|---|
| Lines, beams, polygons, petals, stars, hexagons | Only circles. The tessellation's hexagons are circles on a hex grid; the light show has no beams; the mandala's petals are dots |
| Rotation | No component has an angle, so nothing can spin in place; rotation only moves things round a centre |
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

1. **Arrays: a component or a placement repeated n times, each told its index.** The mandala, the tessellation, the glints, the planets and the lights are all "n of these, each a little different". One feature: a `repeat: { count, as: "i" }` on a component (or a placement), with `i` and `i / count` readable by its links. It would remove most of the loops and the per-tile feeds, and the 9-node `around` per copy.
2. **Shape kinds: a line (from, to, width) and a polygon (sides, radius, angle), with an angle on every component.** Beams, hexagons, petals, stars, spokes, and spinning in place. Each is a kind in `src/library/components.ts` and a shape in the renderer; the engine needs nothing new.
3. **A few core operations.** An integrator (accumulate a rate: phases, drifting values), sine and cosine (or polar placement as a place: angle and distance besides x and y), and a hash of a number to a scattered value (deterministic, so the core stays pure: noise from the instance's index and time). Each replaces a helper above.
4. **Rendering of the scene, not only of shapes.** Draw order by the scene (a `layer` per component), opacity on every kind, a background, and trails (a fading feedback buffer as a scene setting). Trails alone would change the light show and the particles most of all.
5. **Places as inputs.** A touch's x and y (and its pressure, already an input) given to the entity it lands on, so a ripple starts where the finger is and a light follows it.
6. **Spatial propagation.** A route with a delay, and routes to a group (every tile, the tiles near this one), so a wave can travel from what was touched across the field. Routes with a delay also give echoes, which the loops plan wants (`docs/loops-plan.md`).
7. **Bursts.** A spawn route that wakes n instances at once, each told its index (with arrays and a hash, a spray of sparks with a direction each).
8. **Fields.** Interference, metaballs, light falling on shapes: a component that reads the others, or a shader pass over the scene. The largest change, and the one furthest from the core today; worth a mockup before any design.

Smaller: events carrying parameters; a scene's size in units of the screen; the editor's panels for scenes of many entities (61 rows in the Hierarchy, and 61 Inspectors to look through).

## As built (step 100)

Six scenes in `web/scenes/`, listed in `web/scenes/index.ts`. The page runs the scene named in the address (`?scene=mandala`), else the last one picked (kept in local storage), else the circle. Picking one reloads the page on it, so every panel starts afresh. On a desktop the scenes are the first list of the Project panel; on a phone, which has no Project panel, a Scene menu at the top of the Hierarchy drawer. The circle scene is unchanged. No change to the engine.
