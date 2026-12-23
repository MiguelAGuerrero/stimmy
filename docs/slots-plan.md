# Components with slots (plan)

Proposed, not built. The live mockup, with twelve example designs, is `docs/mockups/slots.html`.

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
5. **Compositions as templates**, with their defaults, and the example designs as scenes to open.

## Settled here unless the owner says otherwise

- One's own components are shared by all scenes on the device, as one's own expressions are. A scene keeps a copy of those it uses, so it still opens elsewhere.
- Deleting a component in use writes its contents out where it was used.
- Links inside a component (a pulse on an Eye's pupil) travel with it.
- The budget of 2,000 copies an entity stays, counted through every level.
