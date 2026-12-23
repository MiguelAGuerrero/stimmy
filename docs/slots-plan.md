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

## Steps, least first

1. **Slots on a path.** `where` on what is held; the rule in the focus bar, a chip per slot. Tests: a rule of all gives today's copies exactly.
2. **Rooms.** `w` and `h` from the place steps, and fitting as it is expanded. Kept scenes keep the sizes they have.
3. **Holes and fill.** An entry with holes, a use that fills them, properties through it; loops refused. Columns, Rows, Frame, Orbit, Mirror and Layers as entries.
4. **One's own components.** Save as component, Edit (alone, then everywhere it is used), the count of uses, kept on the device; offered wherever a shape is.
5. **Behaviour**: a component's own motions kept with it, motions as slots, who and when over named slots, then answers and room.
6. **Compositions as templates**, with their defaults, and the example designs as scenes to open.

**As built** (step 236: steps 1 to 5 but for motions as slots, one slot answering another, and room given and taken live). `src/scene/arrange.ts` holds `where`, `fit`, `share`, `align`, `grow`, `Hole` and `fill`; `src/scene/component.ts` puts components in place; `web/parts.ts` keeps one's own. The focus bar (`web/ui/focus.ts`) shows a path's slots as cards, its rule as chips, and how each thing sits in its slot in a Slot section.

### Layouts and relative sizes (the owner: "think CSS, where you can position its elements with a strategy")

- **A layout is a path that gives rooms.** `row`, `column`, `cells` and `stack` (entries with `container: true`) set `slot.w` and `slot.h` for each copy. Inside another's slot they take its room in place of their own width and height, so nesting works to any depth. Other paths (a ring, a spiral) give each copy a square as wide as the way to its nearest neighbour.
- **What is in a room says how it takes it**: `fit` (as large as goes in, its shape kept), `fill` (stretched to it, both ways) or `own` (its own size), a `share` of it, where in it (`align`), and in a row or a column how much of the length it has (`grow`, after flex). All are ratios, so they hold when the layout is resized. A formula in a component can read its room (`room.w`, `room.h`).
- A component of loose parts set to fill is fitted: only a single shape or a layout can stretch without distorting.
- The rooms are drawn, dashed, while the layout is edited.

## Settled here unless the owner says otherwise

- One's own components are shared by all scenes on the device, as one's own expressions are. A scene keeping a copy of those it uses, so it still opens elsewhere, is not built.
- Deleting a component in use is refused, saying where it is used (as built; the plan was to write its contents out there).
- Links inside a component (a pulse on an Eye's pupil) travel with it.
- The budget of 2,000 copies an entity stays, counted through every level.
