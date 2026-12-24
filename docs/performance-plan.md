# Many copies, and signals that travel: the plan

The owner's direction after step 102: before going further, align with best practice for scenes of **n items** (petals, tiles, particles), which the owner always wants, so that the architecture is set up for performance. And let a signal **travel** through them, not reach every copy at once: tap the middle of a particle field and the nearest particles answer first, the answer spreading outwards; or some other order decides who answers, and when.

Status: **being built**: the bench and the drawing (C) are in, step 105; the compiled engine (A), step 112; copies as lanes (B), steps 113 (the engine) and 115 (the editor); drawing read from the lanes, step 117; pools as lanes, step 118. The owner deferred spread (D) after reading the plan: "something to consider for later". The work now is A to C: performance and maintainability, aligned with best practice in graphics. Scale chosen: **thousands** of shapes on a phone (1,000 to 5,000), without simulating on the GPU.

## Where it stands: measured

Measured on this container's desktop CPU, the tessellation's tile repeated in a larger hex field (`expandScene`, then 120 steps), and its drawing in headless Chromium (WebGPU). A phone is roughly 3 to 5 times slower.

**The engine** (Node, one step at 120 Hz; the budget is 8.3 ms a step, and a frame at 60 Hz takes two):

| Copies | Nodes | Build | One step | Of the budget | Per copy | Memory |
|---:|---:|---:|---:|---:|---:|---:|
| 61 | 3,172 | 46 ms | 0.88 ms | 11% | 14 µs | 13 MB |
| 469 | 24,388 | 205 ms | 8.8 ms | 105% | 19 µs | 48 MB |
| 1,027 | 53,404 | 321 ms | 19 ms | 230% | 19 µs | 101 MB |
| 1,951 | 101,452 | 609 ms | 38 ms | 453% | 19 µs | 253 MB |
| 4,921 | 255,892 | 1.5 s | 114 ms | 1,368% | 23 µs | 1.1 GB |

So the engine fills a step at about **450 copies on a desktop, 100 to 150 on a phone**. Where the time goes (a profile of 469 copies): 32% walking the step's lists, 17% dispatching each node, 15% evaluating it, 6% looking up state by name, 6% collecting garbage. Almost none of it is the arithmetic itself. Each step makes a small function for every node (`get` in `stepNode`), looks every value up by a string, and keeps each node's memory in an object of its own.

**The drawing** (per frame, the CPU's share; the GPU's share is not measured headless):

| Scene | Meshes, and draw calls | Bringing shapes up to date | Submitting the frame |
|---|---:|---:|---:|
| Mandala, 76 components in one entity | 89 | 3.6 ms | 1.1 ms |
| 61 tiles | 61 | 0.6 ms | 0.8 ms |
| 469 tiles | 469 | 2.5 ms | 4.5 ms |
| 1,027 tiles | 1,027 | 6.5 ms | 9.7 ms |

Every component is a mesh with its own material and its own draw call. Bringing shapes up to date scans all of an entity's values once for each of its components, so it grows with the square of an entity's size: the mandala's 76 components cost more than 469 separate tiles.

**What is the same for every copy.** Of the tile's 14 own nodes, 8 come out the same in every tile (the clock, the pace, the hue's span); only 6 depend on where the tile is. Today all 14 are worked out 61 times.

**Already in line with best practice**, and kept: definitions as plain data, expanded before anything runs (as Unity's prefabs and Unreal's construction scripts are); a fixed step, its remainder carried, as game engines and DAWs do; pools reserved up front and recycled; the core pure and deterministic, so a scene replays exactly.

## How others do it

| | Many copies of one thing | Memory | Drawing | Order and time across copies |
|---|---|---|---|---|
| **Unity** (DOTS: Entities, Burst, Entities Graphics) | Entities of one *archetype*, processed by systems in chunks | One array per component type in each chunk (structure of arrays) | GPU instancing; the BatchRendererGroup draws thousands of entities in a few calls | Left to the system's code; the VFX Graph reads each particle's index and spawn time |
| **Unreal** (Mass, Niagara, instanced meshes) | Mass: entities as *fragments* in archetype chunks, run by processors. Niagara: an emitter's particles as one set | Niagara keeps each attribute in its own array and runs its script over all particles at once, in SIMD lanes on the CPU or on the GPU | Instanced Static Meshes (HISM): one draw for many copies | Niagara's particles read their index, age and spawn time; a delay is time read with an offset |
| **DAWs and synths** (polyphony, SuperCollider, Csound, Max `poly~`) | Voices: one instrument patch run for each note | Many plug-ins process several voices together in SIMD | | **Control rate**: modulation is worked out once per block (64 samples, say), the audio every sample. A delay line keeps a history and reads it later |
| **Lighting consoles** (grandMA, ETC) | A *selection* of fixtures runs one *effect* | | | **Phase spread** across the selection, in *selection order*; *wings* mirror it, *groups* and *blocks* repeat it. This is the owner's ripple, as a standard tool |
| **TouchDesigner** | Instancing: one geometry, one row of channels a copy | Channels as arrays | Instanced on the GPU | Each instance reads its row, and a time offset from it |

Three things everyone agrees on:

1. **One definition, many lanes.** Copies are not separate programs. The program runs once over arrays of values, one lane a copy. A value the copies share is worked out once (a shader's *uniform*); only what differs is worked out per lane (a shader's *varying*).
2. **Draw many copies in one call**, from arrays of per-copy values (centre, size, colour, turn).
3. **Travel is time read with an offset, not messages sent later.** A wave across a field gives each copy a delay worked out from its place (its distance, its index), and the copy reads the signal as it was that long ago. A lighting console's phase spread, a Niagara ripple and a DSP delay line all work this way. Nothing is queued per copy, so it costs one history per signal, not one message per copy.

## The plan

### A. The engine runs a compiled program over arrays

Compile a patch once into a flat program: each node gets a numbered slot, each op reads slots by number, and memory lives in typed arrays (`Float64Array`), not one object per node. No function is made during a step, and nothing is looked up by name. The core stays pure: the program is plain data, the state is still all its memory, and the same steps give the same numbers.

`State` keeps its meaning (all memory, nothing else) but changes its shape: arrays and a table from names to slots. The debug panel, the Graph and the Inspector read values through that table, by name, as now.

The present engine stays as the **reference**: tests run scenes through both and compare every value, step by step, so the new engine is proven to give the same results.

Expected: 5 to 10 times faster per node, with no change to any definition.

### B. Copies run as lanes of one program

A repeated placement (a hex, ring or grid) and a template's pool run as **one program over n lanes**: each slot holds n values, one a copy, and an op runs as a loop over them. Before the loop, the compiler sorts nodes into **shared** (reading nothing that differs between copies: worked out once) and **per lane**. In the tessellation, 8 of 14 nodes would be worked out once instead of 61 times.

What a copy is told (its index, its share, `out`, `around`) and what is aimed at one copy (a tap on one tile) are per-lane values; what is broadcast to all (a sound) is shared.

This is how Niagara, Unity's chunks and a synth's voices work. It also answers what an editor does with 61 tiles: the Hierarchy shows **one row, `tile ×61`**, and the Inspector shows the definition, with a copy picked to watch.

Expected: with A, 2,000 copies in about 1 ms a step on a desktop, so a few ms on a phone.

### C. Draw each kind in one call

One instanced mesh for each kind (disc, ring, glow, line, polygon), with per-copy values in GPU buffers: centre, size, colour, turn, and the kind's own (sides, star, width). Draw calls become the number of kinds, not the number of components. The values go straight from the engine's lanes into the buffers, with each property's place worked out once, not scanned for every frame.

The same pass can fix **draw order**, still by kind today: a `layer` per component, sorted once.

### D. Signals that travel: spread (deferred by the owner)

A **spread** says in what order a group of copies hears a signal, and how fast it travels. It is set where a group hears an input, on its feeds, as a lighting console sets phase spread on an effect for a selection. Feeds stay as they are (nodes, and the parameters they give); a spread is said per input they read:

```ts
feeds: {
  nodes: { hitGate: { preset: "gate", input: "hit" }, ... },
  gives: { energy: "lively", ... },
  spread: {
    hit:  { by: "distance", from: "touch", speed: 600 },   // px a second
    beat: { by: "index", step: 0.04 },                     // s between copies
  },
}
```

- **By** what it orders the copies:
  - `distance` from a point (where the finger landed, or the middle);
  - `index` (the order they were made);
  - `out` and `around` (rings outward, a sweep round);
  - `shuffle` (a fixed scattered order, from a hash of the index, so a scene still replays exactly);
  - any parameter of the copy.
- **How fast**: a speed (px a second) for distance, or a step (seconds a copy) for an order. A `reverse` (inward), and `wings` (outward from the middle of the order, mirrored), as consoles have.
- **How it works** (the standard way, from point 3 above): the scene keeps each spread input's recent history (2 seconds at 120 steps a second is 240 numbers). Each copy reads it as it was, delayed by its place in the order. A moment (a tap) then reaches each copy once, later for the far ones; a span (a hold) reaches them in turn and lets go in turn. The cost is one history per input, whatever the number of copies.

Spread needs **where the finger landed** as an input: item 5 of `docs/visuals-gaps.md`, built with this step.

**As built in part (step 202):** the step `tap ripple` travels out from a group's middle this way, for one arrangement: one history of taps, each copy reading it later by its distance (`by: "once"`, `src/scene/arrange.ts`). Spread itself, on feeds, in other orders or from the finger, stays deferred.

**As built further (step 208):** spread within one arrangement, set on the group by input (`reach`, `src/scene/reach.ts`): who answers, in what order, over how long, from where the finger lands. A touch's values are kept from its landing and each copy reads them late by its place; each copy plays the expressions that hear it as nodes of its own.

Not in this step: spread on a whole scene's entities by name, and routes with a delay (`docs/visuals-gaps.md`, 6). Both fall out of the same history later.

### E. Control rate: measured first, not built

DAWs work out slow modulation less often than audio. Here, after A to C, a scene of thousands of copies should already fit, so a control rate (some nodes worked out every 2nd or 4th step) is kept as a fallback. Build it only if the measures below say it is needed.

### F. Later, not now

- **A worker**: running the engine off the page's main thread. GitHub Pages cannot send the headers shared memory needs, so it would hand arrays across each frame. Worth it only if the page itself is busy.
- **The GPU**: tens of thousands of particles want a compute shader (Niagara's GPU emitters). Lanes over typed arrays are exactly what one would run, so B keeps that door open without walking through it.

## Steps

Each builds on the last and is shipped on its own, with the measures re-run:

1. **A bench, kept.** `npm run bench` runs the scenes above at 61, 469, 1,027 and 1,951 copies and prints a table, so every step reports its gain.
2. **A**: the compiled engine over arrays, proven against the present one.
3. **C**: instanced drawing, with draw order by layer. Done before B because it is independent of the engine, and draw calls are the phone's likely first wall.
4. **B**: lanes and shared nodes; the Hierarchy's `tile ×61`.
5. **D**, deferred: spread, with where the finger lands as an input.
6. **E**, only if the measures ask for it.

## Test of success

- **2,000 tiles at 60 frames a second on a mid-range phone**, playing a sound and answering taps.
- On this container's desktop CPU, as the measure each step reports: 2,000 copies step in **under 1.5 ms** (38 ms today), bringing shapes up to date takes **under 1 ms**, and a frame is **5 draw calls or fewer**, one per kind.
- Every scene gives **the same values** as today's engine, step by step (tests), and replays exactly.
- No change to how definitions are written: the studies and the circle run unchanged.

## Decided

After the plan, the owner chose: spread deferred; **the bench and the drawing first** (step 3 before step 2), then the engine; and **one Hierarchy row for a repeated placement** (`tile ×61`) when copies become lanes.

## For the owner (as first proposed)

Decisions, with my recommendation first:

1. **Where a spread is set.** On the feed, where a group hears an input (recommended: each group can hear one input in its own order). Or on the input, so every listener gets the same order.
2. **The order of the steps.** Drawing (C) before lanes (B), as above (recommended). Or the ripple (D) sooner, on today's engine, for scenes of up to about 100 copies, and the speed afterwards.
3. **The Hierarchy** shows a repeated placement as one row with a count (recommended), not a row a copy.

## As built (step 105): the bench and the drawing

- **Step 1, the bench**: `npm run bench` (`bench/bench.ts`), in Node: build, step, budget, drawing (`sync`) and draw calls, for each scene and for 469, 1,027 and 1,951 tiles.
- **C, drawing**: one instanced mesh and one shader for every kind (`web/render/draw.ts`, `shapes.ts`): a row a component, written in draw order, premultiplied colour so bodies and light share one blend, OKLCH converted in the vertex shader (`colour-node.ts`). Draw order by layer (the kind's, or the component's `layer`), then the scene's order.

| | Before | After |
|---|---:|---:|
| Draw calls, mandala | 89 | 1 |
| Draw calls, 1,951 tiles | 1,951 | 1 |
| Drawing on the CPU, mandala | 3.8 ms | 0.5 ms |
| Drawing on the CPU, 1,951 tiles | 12.5 ms | 3.6 ms |
| Submitting 1,951 tiles to the GPU | (9.7 ms for 1,027) | 0.6 ms |

The drawing figures are the bench's `pack` column: the CPU's packing of rows only, not three's own `render`, the upload or the GPU (step 111 labelled the column so); the submitting figure was measured in a browser. What is left of the drawing's cost is per entity (each entity's values gathered, its components laid out): lanes (B) remove it. The engine's step is unchanged: A is next.

## As built (step 111): the audit's fixes

An audit of steps 102 and 105, all its findings fixed. What bears on this plan: copies of a repeated placement now **share one expanded definition** (the first thing lanes need); entities and template instances are kept apart in the renderer; draw order follows the scene's order each frame; only the rows drawn are uploaded; and the bench's columns say what they measure (`pack`, `meshes`). A parent or route that names a repeated placement is refused until copies run as one group (B).

## As built (step 112): the compiled engine

A is in, in a first form: **closures bound to one State**, not typed arrays. `step` compiles a patch once more for each state it steps (`src/core/bind.ts`): every node becomes a small function holding the very objects it reads and writes, every source a cell with an `output` (a node's own entry, a constant, an input filled at the start of the step, a phase flag read live, and inside a group its age, `from` and local nodes). A step runs through an array of these functions: nothing is looked up by name, and nothing is made (the old step made a closure for every node, and two for every group's phase, on every step).

Why not arrays yet: `State`'s shape (`nodes` by name, each an object) is read in about 40 places outside the core (the Inspector, the Graph, the debug panel, events, feeds, tests). Arrays belong with lanes (B), where copies share one program and their memory becomes columns; changing `State` twice would ripple twice. So `State` is unchanged here, and the rule it already had now matters: its node entries are updated in place and never replaced. A state given a new `nodes` object (as `carryState` and loading make) is bound again.

The old engine stays, as `referenceStep`. `test/compiled.test.ts` steps every patch the page's scenes run, and one that uses every kind of node, through both, from the same start through the same held, pulsed and changing inputs and changing step lengths, and requires identical states at every step: the same floating-point operations in the same order, so identical to the bit.

| Measured (bench, this container) | Before | After |
|---|---|---|
| The engine's step, 469 tiles | 8.8 ms (105% of a step's budget) | 2.6 ms (31%) |
| 1,027 tiles | 19.5 ms | 8.9 ms |
| 1,951 tiles | 45 ms | 26 ms |
| The tessellation, the mandala | 0.56, 0.39 ms | 0.22, 0.19 ms |

Short of the plan's 5 to 10 times, and of its test (2,000 copies in 1.5 ms). A profile of 1,951 tiles says why, and where next: a third of the step is now the scene around the engine, done once a copy (what each copy hears, its feeds stepped and merged, its events gathered, each a new object every step), and the cost of a node grows with the field, from about 105 ns at 469 copies to about 260 ns at 1,951: 100,000 separate objects no longer fit the CPU's caches. Both are what B removes: copies as lanes of one program, their memory in columns, the scene's per-copy work done once for all of them.

## As built (step 113): copies as lanes, the engine

B in two halves, as the owner chose: the engine first (this step), then the editor (the Hierarchy's one row, `tile ×61`, and moving the group). The owner also chose that **editing a copy edits them all**, like a prefab or an emitter, and that template pools become lanes later, on their own.

`src/core/lanes.ts` steps n copies of a patch as one: each node a column, a number a copy, run as one loop over the copies. Copies must be alike but for their constant nodes' values (a repeated placement's copies are: they differ only in what they are told, through constants in their feeds); copies that differ in more throw `LanesDiffer`, and the scene runs them alone. A node that reads no input, no constant that differs and no node that does is **shared**: one number, worked out once. In the tessellation's tile, 13 of its 52 nodes are shared (the clock, the pace, the hue's span, and what follows from them alone); its feeds' 40 are all per copy, since they read the copy's own place and the finger. Memory is in typed arrays: an age's count, a group's phase, `from` and level, a history's events, each a column.

The scene runs each repeated placement's copies as a **group** (`scene.groups`, and `scene.copies` from a copy to its group and lane). Each copy is still an entity of the scene by name, so a tap on one tile, the routes, the Hierarchy and the panels work as before: its `state` is a **view of its lane**, a `State` read live by name (each node it gives is a fresh copy, so the views are read-only). A step shapes each copy's inputs as before, writes them into its lane, steps the feeds as lanes, merges what they give into the parameters as `fed` does, and steps the copies as lanes; events are read from the columns, copy by copy, in the order they always came. `replaceEntity` on a copy rebuilds every copy and carries each one's memory, so an edit in the Inspector changes all the tiles and they carry on where they were.

Held to the reference: `test/lanes.test.ts` steps the tessellation's copies as lanes and each alone with `referenceStep`, through inputs broadcast and aimed at single copies, and the patch with every kind of node with copies that differ in a constant or not, and requires every copy identical at every step; and a scene run with lanes and without (`createScene(..., { lanes: false })`) gives identical steps, events and states.

| Measured (bench, this container) | Step 112 | Step 113 |
|---|---|---|
| The engine's step, 469 tiles | 2.6 ms | 0.6 ms (7% of a step's budget) |
| 1,027 tiles | 8.9 ms | 1.3 ms |
| 1,951 tiles | 26 ms | 2.3 ms (45 ms before step 112: about 20 times faster) |

The plan's test was 2,000 copies in 1.5 ms: 2.3 ms, close. What is left is the scene's work done copy by copy outside the engine: what each copy hears from the signals (`gather`), its inputs shaped, an object of inputs a copy each step. **Not changed**: drawing, whose cost for 1,951 tiles (about 5 ms, the bench's `pack`) is laying out each copy's components from its values; reading the values straight from the columns into the rows, once a group, is the next gain there.

## As built (step 115): copies as lanes, the editor

The other half of B, as the owner chose. In the **Hierarchy** a group is **one row, `tile ×61`**, with the copy being watched beside it; a touch selects that copy (the one last picked in the scene, else the first). Its meter and colour are the watched copy's (reading all 1,951 copies each frame would cost what lanes saved); its eye hides every copy; what belongs to any copy is listed under the row. The **Inspector** heads a copy as the group (`tile ×61`, "watching tile 33") and its edits go to every copy (step 113). **Moving** a copy, by its position fields or reset, moves the whole group by the same amount (`moveEntity`), so the pattern keeps its shape.

Not changed: a route or a parent still names one copy ("tile 3"), not the group; naming the group waits until something needs it. Pools are the next lanes, on their own.

## As built (step 117): drawing read from the lanes

The drawing's time went on making things: every frame, every copy's values copied through its view into a new object, its components laid out into new objects, and the garbage collected. Now each thing drawn keeps its values and its places from frame to frame and has them written over: `exposedInto(scene, name, into)` (src/scene) fills a kept record with what an entity exposes, straight from its group's columns if it is a copy (a group keeps each exposed property's column), and `layout` takes places to write into. The renderer still names no kind and reads only surfaces.

| Measured (bench, `pack`) | Before | After |
|---|---|---|
| 1,951 tiles | 5.2 ms | 2.7 ms |
| 469 tiles | 1.2 ms | 0.7 ms |

The same rows to the bit: `test/draw.test.ts` draws a field with lanes and without and compares every row. Short of the plan's 1 ms: what is left is laying out each copy's components one by one on the CPU; laying a group out in one pass over its columns, or on the GPU, is the next gain if a phone asks for it.

## As built (step 118): pools as lanes

The owner chose pools next. A template's pool now keeps its instances as lanes of one program (`src/scene/pool.ts`), each instance's `state` a read-only view of its lane, as copies' are. Two things differ from a group of copies, and the lanes gained both:

- **Only live instances step.** `stepLanes` takes a mask of the lanes that step; the rest keep everything. The scene steps every live instance of a pool at once (`stepPool`), then reads each one's events from the columns, in order, as before.
- **Each instance keeps its own clock.** An instance's time moves only while it lives, so `LaneState` holds a time a lane (`times`), which copies stepped together keep equal.

Nothing is shared between a pool's lanes (`createLanes(..., { share: false })`): a node that reads nothing that differs between instances still remembers differently in each, since each moves only while it lives. Stepping with a mask refuses lanes that share.

Held to the reference: `test/lanes.test.ts` wakes instances of every template in the scenes at random, with random starting values, and requires each instance's lane to match the same instance stepped alone with `referenceStep` only while it lives, at every step; ignoring the mask fails it.

| Measured (bench) | Before | After |
|---|---|---|
| 2,000 sparks, every one live (`sparks ×2000`, a new row) | 7.9 ms | 1.6 ms |

The tiles are not slowed by the mask's check (within this container's noise, about 30%).


## Case study (step 353): Orbitals, and where the pipeline is weak

The owner saw Orbitals drop frames on a phone while dragging a finger up and down, then Tessellation. The motion itself was smooth (its tilt, worked out frame by frame under a moving finger, changes evenly), so it was frames. The scene was left as it was: it is only a large one, 1 entity of 524 components, and what it showed is the pipeline's.

A frame of a drag, the page's own work in a headless browser in the container, for the two steps a 60 Hz screen asks for (17 ms allowed). A phone differs, but the shares carry over:

| Scene | Before | After |
|---|---|---|
| Orbitals | 55 ms | 9 ms |
| Tessellation | 31 ms | 9 ms |
| Garden | 15 ms | 7 ms |
| Light show | 14 ms | 7 ms |

What was weak, the costliest first:

1. **The scene was laid out again for every question about it** (fixed). To know what the finger was on and how far a drag had gone, the page copied every property of the entity into a new object and laid out every component: up to three times an engine step, so six a frame or more, and only while something was touched. That was nine tenths of a step. It also fed itself: a late frame has more steps to catch up on (up to 12), and each did it again. Now it is worked out once a frame and shared (`web/surfaces.ts`): a finger moves no more often.
2. **Laying out built its names each time** (fixed). `layout` joined `"disc" + "." + "radius"` for six properties of each component, each frame, for the renderer too. They are kept by definition now: 0.84 ms to 0.06 for Orbitals, and the renderer's `pack` about half in the larger scenes.
3. **Each clipped shape took a picture, a copy and a pass** (fixed for plain shapes). A night on a world was drawn on a picture of its own, the world copied, and the two read and written back. The graphics chip can weigh what it draws by what is there, so a plain shape clipped inside another is drawn straight onto it (`insideOf`, `web/render/draw.ts`). Orbitals: 33 changes of picture a frame to 15, 4.3 million pixels filled to 2.0; Circle 14 to 8. The same picture in every scene, to 0.0005.
4. **A picture and passes for layers that needed none** (fixed, step 355; see below). Mandala changed picture 62 times a frame, Light show 33.
5. **A copy's motion is stepped 120 times a second whoever sees it** (not fixed). Now the largest part of a step: 18,520 nodes in Orbitals, 1.1 ms. A control rate (E, above) would cut it: a twinkle does not need 120 a second.
6. **Nothing says so on the phone** (not fixed). The debug panel is in the Inspector, which Play does not show. A reading in Play would have shown this at once.

`npm run bench` missed the first: it times the engine and the drawing, not what the page does between them with a finger down. `test/surfaces.test.ts` holds 1 and 3.

### As built (step 355): fewer pictures, the same blends

The blends are worked out on colours as the screen holds them (sRGB), as photo editors do; the pictures hold light. So the graphics chip cannot do Screen or Multiply by itself without changing how scenes look, and none of them is handed to it. What went was waste round them (`web/render/layers.ts`):

- **A layer that covers whole and reads nothing is drawn straight on** (`flatOf`). Each beam of Light show was a group of one shape: a picture in a picture, 18 in all.
- **A blended shape by itself is met with what is beneath where it goes** (`meeting`), reading the copy as it is drawn: no picture first.
- **Layers side by side share one picture** (`isSimple`, `reachOf`): Orbitals' worlds and Quilt's patches.
- **What follows one another is one pass**, shapes, shapes clipped inside and squares of the shared picture alike.

Passes a frame, counted on WebGPU (a software one, in the container), before and after: Light show 51 to 6, Orbitals 21 to 6, Mandala 66 to 44, Lattice 53 to 36, Eclipse 17 to 13, Circle 12 to 9. The colours of the 16 built-in scenes that blend, clip or filter are the same to 0.001, straight and with the view turned, on WebGL and WebGPU, but for up to 8 pixels of Lattice that differ by 0.012.

What is left costs what blending does: a copy and a pass for each layer over another blended one, as Mandala's petals are, 12 in a ring, each over the last. Fewer needs another way of drawing it, not a shortcut.
