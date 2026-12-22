# Copies as a table: arrangements kept as functions, their knobs linked (plan)

Being built: steps 1 to 3 are in (steps 170 to 172). This changes how an arrangement (`docs/components-plan.md`) runs, not how it is written or shown.

## The owner's words, distilled

The owner asked whether "we don't necessarily have to keep each and every component as its own separate entity. Rather, they're just computed and referenced computationally." On the questions asked:

1. **Cheap linked knobs first.** What matters most is that a layout's knobs (a spiral's spread, a ring's radius, `along`) can be driven live, by a hum or a clock, and cost little.
2. **Selectors are enough.** A single copy never needs to be addressed on its own. Some copies are reached through a step's `where` (`docs/stack-plan.md`).
3. **Entities only for now.** A scene's placement repeat (hex, ring, grid of entities) stays as it is: its copies are already lanes of one program (steps 113 and 115).

## Where it stands

An arrangement is already a function where it is kept and where it is edited:

- **Saving** keeps the arrangement as written: `unmade` (`web/ui/compose.ts`) drops what it made.
- **The Inspector** shows one folder for it (`ring ×12`), and the lanes hide the shapes it made (`web/ui/lanes.ts`).

But when it runs, `arrange` (`src/scene/arrange.ts`) writes every copy out as a component, with every property of its kind, each a constant. Measured on Garden (a mandala and a constellation, in this container):

| | Garden |
|---|---:|
| Components | 169, 168 of them made |
| The patch's properties, each exposed by name | 1,731 |
| The definition as written, then expanded | 1.6 KB, then 63 KB |
| Expanding, then building the entity | about 10 ms, then about 31 ms |

What follows from it:

1. **A knob cannot be linked.** It has been worked out into 168 constants. Linking one (plan step 6 of `docs/components-plan.md`, stage 2 of `docs/path-plan.md`) would mean nodes and links for every copy.
2. **A motion step costs every copy a link.** Its nodes are shared (`moveNode`), but each copy gets its own links, and a copy whose place moves gets a pivot.
3. **Every edit makes it all again.** A slider follows the drag only for groups of up to 60 shapes (step 164), since each value means expanding and building the entity again.
4. **Every frame reads every copy by name.** `exposedInto` and `layout` go through all 1,731 values and 169 places by keys like `"flower 3 petal.fill.h"`, nearly all of them constants.

## How others do it

| | What a copy is | Made separate only when asked |
|---|---|---|
| Blender, Geometry Nodes | an instance on a point: a transform and a reference to what it holds | *Realize Instances* |
| Cavalry | a Duplicator's copy: its index, worked through the Behaviours each frame | *Ungroup* |
| Unity, GPU instancing; Unreal, Niagara | a row in a buffer of per-instance values | (never) |
| Here, today | a component, with every property named | (always) |

All of them keep a copy as a row of numbers and the rule that made it. Here, **Open as components** is already Blender's Realize Instances.

## The model

**An arrangement runs as one table.** Expanding it no longer writes components. It writes one component use, the arrangement's, holding a **copy table**:

- **The rows** are the shapes drawn: one for each shape a copy holds (nesting flattened, in today's draw order), with the row of its parent copy for `parent.*`.
- **The columns** are the values that differ between rows: x, y, angle, scale and what a Vary step sets. A value the same in every row is one number, not a column.
- **The knobs** are the entity's properties: `<arrangement>.<knob>`, as the path's place and `along` are today (`<arrangement> (path)`). Their range is the entry's, their rest the value written. A count stays fixed and is not one of them.

**A column is held or live.** Each formula is read once for the names it uses (`namesIn`). A column whose formulas read only the copy's numbers and held knobs is **held**: worked out once, when the table is made. A column that reads a linked knob, or the clock, is **live**: its formula compiled once to a small program over the copies, and run again only in a frame when one of the knobs it reads has changed.

**A linked knob is one property.** A hum linked to a spiral's `spread` is one link, to `flower.spread`, the same as any property's. The engine steps it as usual and knows nothing of the copies. Every copy reads that one number when its live columns are worked out.

**A motion step is a live column.** A move today is nodes, then a link to each copy. In the table it is a formula of the arrangement's clock: `amount × wave(clock / period + phase)`, its `phase` a held column (`u × ripple`, `hash`). The clock is one node of the entity's, exposed as `<arrangement>.clock`. The pivots, the move nodes and their links go.

**What the engine runs stays what it is.** `src/core` is not touched: the table is worked out in `src/scene` (`src/scene/copies.ts`), pure, from the values an entity exposes and into arrays its caller keeps. `layout` places a table's rows as it places components, and the renderer packs a row from the columns as it packs a component today.

**What reads a copy reads the table:**

| Today | In the table |
|---|---|
| `made` components and their count (`madeCount`) | the table's rows |
| Pivots, move nodes, `isMadeNode` | the clock and live columns |
| Guides and copy centres (`guideOf`, `copyCentres`) | the same function, reading the knobs' live values: a guide follows its knob as it moves |
| Picking a shape that was made (⌖) | a hit test over the rows, selecting the group |
| `reachOf`, `coloursOf`, `glyphOf` | the table's widest row; its first row's colour and kind |
| `unmade` | nothing left to drop |

**Selectors reach some copies.** `{ set: { "fill.h": "hue" }, where: "i % 2 == 0" }` with `hue` linked moves every other copy's colour. That is the only way to reach a copy, as the owner chose.

**A voice is not drawn.** An arrangement whose copies hold a `voice` would be heard n times; it is refused in a table, as it is not built today.

## Steps, least first

1. **Formulas compiled.** `compileFormula`: a parsed formula to a function over numbered slots (each name found once, not looked up each time), giving the same numbers as `evaluate`. Test: every library entry's formulas, at every copy of its default count, compiled and evaluated give the same numbers, to the bit.
2. **The table, held.** `src/scene/copies.ts`: an arrangement made into a copy table, every column held; `layout` and the renderer reading it. The old expansion kept as `arrangeReference`, for tests only, as `referenceStep` was kept. Test: Garden and every composition give the same places and the same packed rows as the reference. Measured with the bench: Garden's properties, its build and its frame, before and after.
3. **Knobs linked.** Each knob an entity property; live columns, worked out in a frame only when a knob they read has changed. The knob rows in a group's folder get the lanes' link button (`docs/mockups/links.html`), and a slider changes only the knob's value: no making again, so the 60-shape limit goes. This is stage 2 of `docs/path-plan.md` for `along`. Test: the mandala study rewritten as a use of Mandala, its knobs linked to energy, heat and the breath as its petals' links are today; bench: a frame with 1,000 copies whose spread is linked.
4. **Motion as live columns.** Moves, pivots and their links retired. Test: every motion entry gives the same values, frame by frame, as the reference expansion stepped through the same times.
5. **The editor's readers.** Guides following a moving knob, the pick, and the Debug section reading the table. Checked on an emulated phone: Garden and a scene of one's own with a spiral whose spread is linked to the hum.

Later, each only when something asks: the formulas run in the shader, the knobs as uniforms, so a live column costs the CPU nothing; the same table for a scene's placement repeat; counts that change while playing (the pooling design).

## Open questions, with a recommendation each

1. **Should a knob being dragged be worked out as a live one, though it is held?** Recommended: yes. A drag changes the knob's value and its columns are worked out again; the table is made again only when the drag ends, if at all. Making again is then only for a count or a step added, removed or reordered.
2. **Where is a column worked out: the scene's step or the frame?** Recommended: the frame, in `layout`, as places are. The engine's step stays as cheap as it is, and nothing between frames needs the copies.
3. **Copies at a different `depth` reading a live knob of their parent's.** Recommended: the program works the levels out in order, outer first, as `make` does, so `parent.*` is always ready.
4. **The budget.** Recommended: keep 2,000 copies an entity until the bench says a phone can take more, then raise it.

## As built (step 170): formulas compiled

- **`compileFormula(formula, slots, functions?)`** (`src/scene/formula.ts`): a formula compiled once into a function of numbered slots. Each name is found once, when compiled; a slot's name wins over a constant's, the first slot of a name is the one read. The tree becomes nested functions, one per node, each doing what `walk` does with it in the same order (both sides of `and` and `or` worked out, the left first; calls of one, two or three arguments without spreading an array), so it gives what `evaluate` gives to the bit.
- **It refuses what `evaluate` refuses**: an unknown name, with the same message, but when compiled rather than at every copy; a result that is not a finite number, when run. Whether a live column (step 3) should throw in a frame, or hold its last value as `src/core/finite.ts` does for nodes, is decided there.
- **The functions are given**, as `evaluate`'s are, so a guide's (with `hash` held steady) compiles too.
- **Held to `evaluate`** (`test/compile-formula.test.ts`): every formula in every library entry, at every copy of its default count (24 where it has none), its knobs at their defaults and any other name it reads (x, y, `parent.t` ...) given a spread value, compiled and evaluated give the same number or the same refusal (`Object.is`); and each operation, constants, slots and refusals on their own.
- **Measured** (this container, a spiral's x, `spread * sqrt(i) * cos(rad(i * golden) + turn)`): about 50 ns a copy compiled, about 450 ns by name with `evaluate`. Nothing calls it yet: the table (step 2) is its first user.

## As built (step 171): the table, held

- **`arrangeTable`** (`src/scene/arrange.ts`) makes an arrangement as a **`CopyTable`**: its path, the one component it makes, and a row for each shape its copies hold, in the order components were made. Rows are made by the same code that made components (`make` and `shape`, writing a row instead), so every formula is worked out as before, with `evaluate`; compiling them is for live columns (step 3). A table has its kinds and each row's kind, a layer column (NaN for the kind's own), and a column for each value, or one number where every row has the same value.
- **Expanding** (`expandArrangements`, `src/scene/entity.ts`) gives `EntityDefinition.tables`, by arrangement. The rows are not components: they add no properties to the patch and are not exposed.
- **Copies stay components** where they must: a copy that a move moves (until step 4), a heard kind (a voice), or a copy that a link or a rack names directly ("a 2 d.radius", which aiming a motion at one copy could make before). Saved scenes with such links keep working. The other arrangements in the same entity are still tables.
- **Placing**: `layout` and the new `placeRow` share one routine (`placeIn`), so a row is placed in its anchor's place exactly as a component in its parent's. `rowPlaces` lists every row placed, and `reachOf` includes them.
- **Drawing** (`web/render/draw.ts`): a table's rows are parts drawn right after its anchor, as its components were, their values read from the columns (`rowValues`, as `partValues`) and their place worked out each frame into a kept place, so the path's links still move them all.
- **The editor**: in pick, a touch on a row is a touch on its group's path, and the pick list shows each component once (`spotsAt`). Aiming a motion at a copy now links the group's path, not that one copy (selectors are the way to reach some copies). `madeCount` counts rows; the Inspector's header counts rows by kind; `unmade` and `withArrangement` drop tables.
- **The old expansion is kept**, not for tests only as planned: `writtenOut(definition, registry)` makes every arrangement as components, as before. Tests hold tables to it, and **Open as components** writes it out.
- **Held to the components** (`test/copies.test.ts`): every composition, every place, turn and vary entry as Add makes it, Garden, and a mandala nested in a turned wheel with its path moved, turned, scaled and moved along. Each row's kind, place, reach and every property match its component's, and the packed rows drawn match float for float (`Object.is`), 1,000 rows and more.
- **Measured** (bench, this container): Garden's patch from 2,808 to 42 (the bench's nodes column counts its properties), its build 22 to 11 ms, its step 0.08 to under 0.01 ms, its packing 0.23 to 0.10 ms; its exposed properties 1,731 to 16. Other scenes, which have no arrangements (the mandala study's copies are hand-written repeats), are unchanged.
- **Not yet**: the 60-shape limit on a live drag stays until step 3, when a drag changes a knob's value rather than making the table again.

## As built (step 172): knobs linked

- **A knob is a property of the path** (`arrangementKnobs`, `src/scene/arrange.ts`): a composition's own knobs as they are named (`flower (path).radius`), a step's as "<entry> <knob>" (`a (path).spiral spread`), and the path's `along` (now a property of the path kind). Not shown: a whole knob (a count), a step switched off, a motion or select step's, and a knob given a formula that reads a copy's numbers. They show in the path's folder in the Scene panel, under Shape, each with its link button, so the two-touch link (`docs/mockups/links.html`) drives them with nothing new in the editor. An edit there is written where the arrangement gives the knob (`withProperty`, `withKnob`).
- **Live where linked**: the knobs a link or rack names are the table's inputs. Making the table works on values that are a number or a live cell (`Sym`): a formula that reads a live cell (`ev`) is compiled (`compileFormula`, unchecked) over the names it reads and becomes a step of the table's **program** (`TableProgram`), its value as made worked out too; a knob is kept in its range by a step (`min(hi, max(lo, v))`, as `knobValues` does), a frame composed by four (`composeAt`, the formulas doing what `compose` does), along by `(i + s) % n` (the language's `%` wraps as the code's did). Steps alike (the same formula of the same cells and numbers) are one cell, so a value every copy shares is worked out once.
- **Each entity its own values**: a table is shared by every entity of its definition, so its live values are a `TableState` (cells and live columns) each entity has: the renderer keeps one per table it draws, `rowPlaces` makes one for pick and reach. `updateTable` reads the knobs from the entity's values and, only when one has changed, runs every step in order.
- **The last good value is held** (the owner's choice): a step whose result is not a finite number keeps its cell's value, as `src/core/finite.ts` holds a node's; so does an input that is not a number.
- **Structure is refused**: a linked knob that reaches a count, a selector (`where`), a move or a whole knob throws, naming the knob and why ("…sets how many copies there are, which ones a step acts on, or how they move, so it cannot be linked"); so does linking a knob or `along` of copies that move (until step 4). No library knob is refused.
- **Held to the table made with the knob set** (`test/linked-knobs.test.ts`): every knob of every composition, every place, turn and vary entry, Garden, and a chain of two steps, linked and set to its value, its ends, a value between and values past both ends (kept in range), gives every row's values and place as the table made with that knob written in, to the bit: 324 knob values. And along, a step that divides by zero holding its last good value, nothing worked out while nothing changes, the table itself never written, and in a running scene a knob linked to a clock drawn as the table made at the knob's value then.
- **Measured** (bench, `seeds ×1000`: a sunflower of 1,000 seeds, its spread linked to a clock, a sync timed after each step so the knob has always moved): packing 1.8 ms linked, 0.85 ms held, so about 1 ms a frame for 7,000 steps (7 a copy: the seed's radius, x and y, and its two frames' place); building 89 ms against 38 ms. A frame where no linked knob moved costs nothing more.
- **Not done as planned**: the slider of a knob still makes the arrangement again while dragged, so the 60-shape limit on a live drag stays (a drag would set the knob's value live instead, when its knobs are always inputs); the mandala study keeps its hand-written repeats, since rewriting a visual study changes how it looks: linking the Mandala entry's knobs is tested instead.
