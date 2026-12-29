# Components with slots (plan)

Proposed, not built. The live mockup, with twenty example designs, is `docs/mockups/slots.html`.

## The owner's words

- "we need a component builder so that I can reuse different types of components as named references that I can effectively use as any shape."
- "Compositions were supposed to be templates to fill in with slots, but they're hard-coded preset geometries, which was not my intent. So think like layouts, like a tri-column composition would take in 3 components, and it would operate as like a layout manager. And passes on its properties or props to them."
- Editing a saved component updates every place that uses it: "Yes."
- "they're recursive, so you can have templates reference templates."
- "In a way, they're no different from components. They just have this slot aspect to them."
- "how can you leverage paths as they're designed right now to be templates? ... paths have a fill option, and similarly, a template ... would have inputs that take in components."

## The model

One kind of thing, a **component**: properties, contents, and slots. A template is a component that has slots. There is no second concept.

- **A slot is what was left empty.** Anything empty in a component when it is saved is a slot, named, to fill where the component is used. Two places may be the same slot (a triptych's two sides).
- **A path is a template.** It places its copies; its **rule** says which slot each copy is: all (today's fill), every other, ends, one each. A line of three, one each, is a tri-column. A grid, every other, is a checkerboard.
- **A slot is a room.** It has a width and a height, and what goes in it is fitted, again whenever the layout changes.
- **Properties pass down.** Colour, light and what plays it go from a component to what is in its slots. A slot's content may set its own, and hand it back.
- **Used by name.** A use keeps the component's name, what fills its slots, and the properties it changes.

## Behaviour

The owner: "how do we make these template systems more expressive besides just laying out shapes? What can we do about defining behaviors and expressions?" Shown in the mockup, not built:

- **A component carries its motions.** An Eye is saved with its pupil's swell; strength and length pass down like colour.
- **A motion fills a slot**, as a shape does. Set on a template it plays whatever is inside; left out, whoever uses the template chooses.
- **A template says who answers and when**: all or the one touched; together, in turn, from the middle, from the touch, scattered; on a tap, a hold or always. This is a group's `reach` (step 208) with named slots.
- **Slots affect each other**: a slot plays in answer to the one beside it (a late link, step 231), or takes room from its neighbours, which the layout then places again (new: it needs rooms, step 2 below, worked out as it runs).
- **Swap**: a layout of two slots, one shown at rest and one while played, for states.

A motion set on a thing with slots moves what is in each; on a thing without, the thing. A slot's own motion takes the place of the one passed down.

### Touches, today and with templates

Five designs built from an empty scene, each played and seen to work, on an emulated iPhone 13: in the app at step 233, by the shortest way found, and in the mockup. A tap, a drag or a number typed is one touch.

| Design | Today | Templates |
|---|---|---|
| Pond: 49 circles and flowers, a wave from the touch | 12 | 9 |
| Domino: five shapes jump in turn | 25 | 10 |
| Three winks: three Eyes, the one touched answers | 31 | 6 |
| Bloom calls, Eye answers, 0.4 s later | 61 | 9 (3 from the saved template) |
| Give and take: a held Eye pushes two pillars apart | 69 | 7 |
| All five | 198 | 41, and 45 once for Eye (27), Pillar (11) and Bloom (7) |

- Where one group does it all (Pond) the app is already nearly as short. The saving is in what is made of parts (an Eye) and used again.
- Not like for like: the app's versions have no colours, a swell for the wink, and pillars slid by links rather than given less room. The mockup is not the finished app.
- Some of the saving is not templates as such: slots size what fills them, and filling one goes on to the next empty one. Both could come first.

## What exists, and what does not (`src/scene/arrange.ts`)

| | Today | Needed |
|---|---|---|
| Named, used by reference | `LibraryEntry` and `EntryUse`, built in only | entries of one's own, kept on the device beside one's own expressions (`web/library.ts`) |
| Slots | one, unnamed: `each`, held by every copy; empty until filled | `each` keyed by slot, a slot's `where` saying which copies hold it; a use's `fill` |
| Which copy gets what | select entries (`where`), used by steps and by a held shape's groups (`Override`) | the same `where` on what is held |
| Room | none: a placement is x, y, turn and scale; `fitted` guesses a size once, when filled | each place step gives `w` and `h` too, and what is held is fitted as it is expanded |
| Passing down | values a step sets reach the shapes held (`handed`) | a component's properties, by name, through every level |
| Nesting | any depth | the same |
| A component in itself | refused after 64 levels, as an error | never offered; refused when saved, naming the loop |

```
Arrangement { count, steps, each: { [slot]: Held } }
Held        = Made & { where?: Formula | EntryUse }      // absent: every copy
Hole        { slot: "<name>" }                           // a Made left empty, filled by the use
EntryUse    { use, knobs, fill?: { [slot]: Made } }
```

A layout that is not one path (something in the middle and others around it, a frame) is two paths in one component.

## Compositions

Each becomes a template whose slots are filled, by default, with what it holds today: Sunflower's `seed`, Mandala's `spokes`, `petals`, `stars` and heart. Scenes that use one look the same, and its slots can now be swapped.

**As built** (step 241): the slots are named for one of what they hold (`seed`, `spoke`, `petal`, `star`, `heart`, `ring`, `dot`, `tile`, a tunnel's `shape`). What fills one is fitted to the size of what was there; emptied, the slot draws its own shape again.

## Steps, least first

1. **Slots on a path.** `where` on what is held; the rule in the focus bar, a chip per slot. Tests: a rule of all gives today's copies exactly.
2. **Rooms.** `w` and `h` from the place steps, and fitting as it is expanded. Kept scenes keep the sizes they have.
3. **Holes and fill.** An entry with holes, a use that fills them, properties through it; loops refused. Columns, Rows, Frame, Orbit, Mirror and Layers as entries.
4. **One's own components.** Save as component, Edit (alone, then everywhere it is used), the count of uses, kept on the device; offered wherever a shape is.
5. **Behaviour**: a component's own motions kept with it, motions as slots, who and when over named slots, then answers and room.
6. **Compositions as templates**, with their defaults, and the example designs as scenes to open.

**As built** (step 237: steps 1 to 5 but for motions as slots, one slot answering another, and room given and taken live). `src/scene/arrange.ts` holds `where`, `fit`, `share`, `align`, `grow`, `Hole` and `fill`; `src/scene/component.ts` puts components in place; `web/parts.ts` keeps one's own. The focus bar (`web/ui/focus.ts`) shows a path's slots as cards, its rule as chips, and how each thing sits in its slot in a Slot section.

**As built** (step 274): the scene is the first room: a layout added to it fills it (`fit: "fill"` on a group of the scene, `Registry.room`), laid out again as the scene's size changes, or is its own size.

**As built** (step 277): what fills a slot is picked a kind at a time, where it was asked for: a card by the slot touched on the scene, or the drawer's own picker for a row pressed there, the slot ringed on the scene either way (`picker`, `web/ui/focus.ts`; mockup `docs/mockups/slot-picker.html`).

**As built** (step 280): a layout hands a colour, a stroke and a shadow down to all it holds, as steps (`colour`, `outline`, `shadow` in `src/library/entries.ts`), what has its own keeping it.

**As built** (step 510): a plain group says the same in its Appearance, with no step: `Arrangement.hands`, over what a shape only started with (`ShapeMade.starts`).

**As built** (step 282): several slots are changed together by a step with a selector: `size` and `same size` say how large what is in the rooms comes out, and a copy touched while a step is open goes into or out of those it acts on (`stepTouched`).

**As built** (step 292): several copies are picked first, by a press held on one and a touch on each other, and what is then applied is one step on those alone (`FocusBar.pick`, `only`).

**As built** (step 267): Add opens on layouts to start from, each a picture of its rooms; every empty room on the scene has a plus that fills it, the choices opening by it.

**As built** (step 249): a slot that nothing fills is gone into as anything else is, showing what the template draws there; replacing it is an action on the canvas. A number set there fills the slot with what was drawn, marked `template`, so it reads the template's numbers still.

**As built** (step 318): the looks may follow the touch too, each slot changing as it hears it (`src/scene/touched.ts`).

**As built** (step 317): a layout gives each of its slots its values, as a path does its copies: height, width, turn, scale, hue and opacity (`gives`), and how late and how strongly each hears what plays the group (`reach`), each one number for all or a curve along a reading of where the slot is (its order, across, down, from the middle, from the touch, by chance). What fills a slot inherits them until it has its own (`own`). The Slots view replaced Played; mockup `docs/mockups/slots-view.html`.

**As built** (step 419): the Slots view is two pictures in place of a wall of tiles, mockup `docs/mockups/slots-pictures.html`. **At rest** draws the slots, each look a handle on them or on a strip beside them; **Touched** draws when each slot answers and how strongly, with the motions that play them. A value the same in every slot may be a formula of which slot it is (`index`, `count`, `position`), and a motion typed in it is linked.

**As built** (step 335), for radial designs: a reading `around`, once round the layout's own middle, clockwise from the top and closing on itself, so a turn of 360° along it faces outward, with how far each is tilted from that and how many times it goes round; and a curve `wave`, a sine between a point's value and the next's, so many times over. On a ring a curve starts along `around`. A stroke takes a slot's width as its length and its height as its thickness. `sunburst` is a composition of the same, written in formulas. The engine's formulas (`t * 360`) say these in a line; a slot's value typed as a formula of its index, these being ways to fill it in, is proposed, not built.

**Proposed, with the formulas** (`docs/mockups/formula-values.html`; the owner): what a formula reads is named in words and offered only where it is there to read, as keys and as completions while typing.

**As built** (step 342): a formula on any value of a shape a group's copies hold, reading `index`, `count`, `position` (the mockup's `around`), the shape's other values and the group's own functions; ƒ on the value's view with chips, suggestions, keys and a graph (`web/ui/expression-view.ts`, `web/ui/formula-edits.ts`). Step 343: one shape's own values (no copy words) and a layout's knobs (each copy's own: a radius by `index` is a spiral) too. Step 344: `previous` and `next` read a neighbour's value as written, wrapping in every layout, refused where there is no neighbour or no such value. Step 346: read as it moves where something moves that value on the copies. Step 349: a group's place (kept as its number, worked out again by `settled`) and `parent.index`, `parent.count`, `parent.position` for a shape in a nested group. Step 400: `nearest`, the copies closest by at rest, for the outermost group's copies. `first` and `last` are not built.

| Context | What it offers | In the engine |
|---|---|---|
| A layout | `index`, `count`, `around`, a share from first to last | `i`, `n`, `t`, `u` |
| A grid or cells | the copy's cell: its column and row, its width and height | `cell.x`, `cell.y`, `cell.w`, `cell.h` |
| A path | how far along it, its direction there, its length | `along`; direction and length not yet |
| A layout in a layout | the parent copy's own numbers, and how deep | `parent.*`, `depth` |
| A template's slot | the room it gives, which slot it is | `box.w`, `box.h` |
| A touch | how far from the finger, and where | readings (`touched`), not variables |
| Chance | one steady number a copy | `hash` |

A value in no layout has none of these. A selector read in a formula (`previous`, `next`, `parent`, `nearest`, `others`, `copies`, as in a chart's arrows) is checked against what it would resolve to where it is written: siblings need a group, `parent` something to be inside, `nearest` another thing, and one that resolves to nothing is refused with the reason, as a value that reads itself is. At the ends `previous` and `next` wrap in a ring and give the copy's own value in a row. The designs to start from are compositions under Add, with the library's others.

**As built** (step 243): motions fill slots. A template's motion plays whatever its slots hold (`(held)`), what fills one keeps its own motion for the same input, and a use may have a motion in place of the component's (`motion`), reset to go back. Room given and taken is built (step 245): `grow` is a property of what a row or a column holds, and Push in Played moves it, the one played taking room from its neighbours. One slot playing when another is, later, and contents resized with their rooms, are next.

### Layouts and relative sizes (the owner: "think CSS, where you can position its elements with a strategy")

- **A layout is a path that gives rooms.** `row`, `column`, `cells` and `stack` (entries with `container: true`) set `slot.w` and `slot.h` for each copy. Inside another's slot they take its room in place of their own width and height, so nesting works to any depth. Other paths (a ring, a spiral) give each copy a square as wide as the way to its nearest neighbour.
- **Yoga lays them out** (the owner: "ensure we pull in any established libraries that can perform layout management in the way I'm asking before we handle our own implementation"). `src/library/flex.ts` is the one file that knows it; the engine asks through `LayOut` (`src/scene/flex.ts`), given in the registry. Compared on 23 December 2026, 1,000 nodes laid out again and read, in Node:

  | | size, gzipped | laid out again | has | use |
  |---|---|---|---|---|
  | **yoga-layout 3.2.1** (chosen) | 50 KB | 1.4 ms | flexbox; CSS grid written, not yet on npm | 26 million downloads a week; React Native, PixiJS |
  | taffy-layout 4.1.1 | 250 KB | 0.9 ms | flexbox, grid, block | 13,000 a week for its JavaScript build |
  | flexily 0.8.5 | 15 KB | 1.4 ms | flexbox, no WebAssembly | 1,800 a week |

  Taffy has grid today at five times the size, half as much again as the whole app. `cells` needs only equal cells, which are flex rows in a column. Tracks of their own widths wait for Yoga's grid. Rings, spirals and the other paths are no library's: they stay formulas.
- **Laid out once, moved without it.** Yoga runs when a scene is put together, not per frame. Where a width, a gap or a padding is linked, how far each room goes for one more of it is found once, and the patch does the sums (`roomsOf`). What is in a room keeps the size it had at rest.
- **What is in a room says how it takes it**: `fit` (as large as goes in, its shape kept), `fill` (stretched to it, both ways) or `own` (its own size), a `share` of it, where in it (`align`), and in a row or a column how much of the length it has (`grow`, after flex: 0 is only as long as it is). All are ratios, so they hold when the layout is resized. A formula in a component can read its room (`room.w`, `room.h`).
- A component of loose parts set to fill is fitted: only a single shape or a layout can stretch without distorting.
- The rooms are drawn, dashed, while the layout is edited.

## Settled here unless the owner says otherwise

- One's own components are shared by all scenes on the device, as one's own expressions are. A scene keeping a copy of those it uses, so it still opens elsewhere, is not built.
- Deleting a component in use is refused, saying where it is used (as built; the plan was to write its contents out there).
- Links inside a component (a pulse on an Eye's pupil) travel with it.
- The budget of 2,000 copies an entity stays, counted through every level.

**As built** (step 488): a component, and a formula of one's own, is the scene's it was made in, and is offered in others only once published (`docs/scene-local-plan.md`).
