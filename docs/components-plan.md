# Components: compositions as functions (plan)

Built in steps 160 to 162, folded (see As built). The mockup is `docs/mockups/components.html` (and `components.png`); every picture in it is drawn by a small version of the model below.

## The owner's words, distilled

The owner asked for "a component creation system, something to quickly make aesthetically pleasing concepts", in two parts: "how do we define shapes, and what sort of shapes you can define", and "what can we afford to the user to create nice, laid out, complex components", for example "layouts, and you assign components to each, or generators like spirals, waves, or tessellators that create an amount of components", "applied recursively", with recipes that carry "tried and true techniques".

Then, on the questions asked:

1. **It lives in the Inspector, as Components.** It is not a separate tool.
2. **Counts are fixed for now.** "Pooling has to be designed for", and today there is no clear way to tell which component structures need a pool or how that is decided.
3. **Shapes are parametric for now.** No drawn or imported paths.
4. **"Taste is functional expression."** The aim is "the extent to which we can create compositions expressed as functions or a series of expressions. Symmetry falls under that, and so do scatters, waves, etc., but ultimately it allows any placement of x, y. We just have tools to make that easier."
5. **Recipes are not hard-coded.** "Recipes are just pre-built expressions or formulas" that "generate components or arrangements"; they "should just be a part of a larger library and specification."

## How it lines up

| Here | Cavalry | After Effects | Blender Geometry Nodes | Figma |
|---|---|---|---|---|
| An arrangement: a count of copies of what it holds | Duplicator | Repeater | Instance on Points | (a frame's children) |
| Place: a function of a copy's numbers to x, y | Distribution (circle, grid, path, random) | the repeater's offset transform | a points generator | Auto layout |
| Vary: a property along a curve over the copies | Behaviours (Stagger, Falloff) | the repeater's start and end opacity | a field (Index, a curve) | (none) |
| Nesting | a Duplicator in a Duplicator | repeaters in groups | instances on instances | nested frames |
| Library entries (ring, spiral, Sunflower …) | presets | Animation Presets | node-group assets | Community files |

All of them keep *where copies go* apart from *what a copy is*, and treat the first as a function you can swap. Cavalry is the closest, and its Behaviours are the part that makes things look designed. The synth's presets, dice and mutate (`docs/synth-plan.md`) are the model for knobs on a library entry, and people already know them from the Sounds panel.

## The model

**A component is a shape or an arrangement.**

- **Shapes** are the drawn kinds: disc, ring, glow, line, polygon and the new **form**.
- **An arrangement** has a fixed `count`, a chain of `steps`, and the components each copy holds (`each`). Those can be arrangements again, which is the recursion.

```
Component   = Shape | Arrangement | Use
Shape       { kind: "disc" | "ring" | "glow" | "line" | "polygon" | "form", properties: { [name]: Formula } }
Arrangement {
  count: Formula                   // must come out a whole number, 1 or more, when the scene is built
  steps: Step[]                    // read in order, each a function of the copy's numbers
  each:  { [name]: Component }     // what every copy holds: shapes, arrangements or uses
}
Step        = { set: { [property]: Formula } } | Use     // x, y, angle, scale, hue, any property
Use         { use: "<library name>", knobs: { [name]: Formula } }
Formula     = number | text such as "radius * cos(t * tau + start)", parsed to plain data
```

There are only two things built in: **a formula** (arithmetic over the copy's numbers and knobs) and **its expansion**. Everything with a name, from Ring to Sunflower, is a library entry written in them (next section).

**A copy's numbers** are what every step reads:

| Name | Meaning |
|---|---|
| `i` | its index, from 0 |
| `n` | the count |
| `t` | `i / n`, a share of a turn, for closed shapes |
| `u` | `i / (n - 1)`, 0 to 1 with both ends, for lines |
| `depth` | how deep the arrangement is nested |
| `hash` | a deterministic scatter of `i`, 0 to 1 |
| `parent.i`, `parent.t`, … | the enclosing copy's numbers |

`hash` is a pure function of the index, so scatter needs no randomness and the core stays pure.

**A step is a function.** The simplest step is `set`: formulas for some properties. Everything else is a library entry that writes one, so the editor's three verbs are just how entries are filed:

- **Place** entries set x and y. Ring is `x = radius·cos(t·tau + start)`, `y = radius·sin(t·tau + start)`. Spiral is `angle = i·137.5°` at a distance `spread·√i`.
- **Turn** entries set the angle: face out (`angle = atan2(y, x)`), face along, or a formula.
- **Vary** entries set any property along a curve over one copy number: a ramp of size, a step of hue, an alternation, or a wave across the copies.

Opening any of them shows the formulas inside it.

A copy's frame is composed with its parent's exactly as nested components are today: turned and scaled by it (`layout`, step 102). Symmetry, scatter and waves are not special constructs. They are steps.

**Fixed counts settle pooling.** A count is structure, a knob is a value:

- A count is a whole number set when the scene is built. It is never linked.
- Every other knob (a radius, a spread, a formula's `k`) can be held still or linked, like any property.

So the rule is: a structure needs a pool only if a count changes while it plays, and nothing here does. Pools stay their own design.

**What doesn't move is folded.** When every knob in a chain is held still, each copy's place and varied properties are constants, worked out once when the definition is expanded. That costs no nodes per copy, only the shapes. A linked knob keeps its step as nodes, shared by every copy as lanes of one program (`docs/performance-plan.md`, step 113).

**It expands to what exists.** An arrangement expands into today's `repeats` blocks (`expandRepeats`, `src/scene/entity.ts`) before the entity is built: copies named `petals 3`, `petals 3 petal`, with constants or links on `x`, `y`, `angle`, `scale` and the varied properties. The engine, the renderer and the lanes need nothing new for the folded case.

## The library: one specification for everything with a name

Ring, Spiral and Sunflower are not three kinds of thing. Each is a **library entry**: a name, a line saying what it does, its knobs, and what it makes, written as formulas. This is the same shape as an expression in `docs/expressions-plan.md` ("a named box with a few exposed knobs and an inside you can open"), so they share one library. Built-in entries are data shipped with the app, not code; an entry a person saves is the same data, kept with the project.

```
LibraryEntry {
  name, about, tags                                // "spiral", "golden-angle seeds", ["place"]
  knobs:  { [name]: { default, min, max, whole?: true, about } }
  makes:  Step | Component                          // what a use of it becomes, written in formulas over its knobs
}
```

An entry is filed by what it makes:

| It makes | Examples | Where it appears |
|---|---|---|
| a step: properties set | ring, spiral, seeds, grid, hex, line, wave, scatter (Place); face out, face along (Turn); ramp, alternate, wave across (Vary) | + step in an arrangement's chain |
| a shape with its properties | flower, star, petal, squircle (a form's presets) | + Add, Shapes |
| a component tree | Mandala, Sunflower, Tunnel, Constellation, Rose, Tiles | + Add, Compositions |

Ring, as data:

```
{ name: "ring", about: "copies evenly round a circle", tags: ["place"],
  knobs: { radius: { default: 80, min: 0, max: 400 }, start: { default: 0, min: 0, max: 1 } },
  makes: { set: { x: "radius * cos((t + start) * tau)", y: "radius * sin((t + start) * tau)" } } }
```

Sunflower uses spiral:

```
{ name: "sunflower", about: "seeds at the golden angle", tags: ["composition"],
  knobs: { seeds: { default: 360, min: 12, max: 1000, whole: true }, spread: { default: 7.4, min: 2, max: 20 }, grow: { default: 0.8, min: 0, max: 2 } },
  makes: { count: "seeds", steps: [ { use: "spiral", knobs: { spread: "spread" } },
                                    { set: { scale: "0.5 + grow * u" } } ],
           each: { seed: { kind: "form", properties: { radius: 3.4 } } } } }
```

What follows from this:

- **A use is shared, as an expression's is.** A use keeps the entry's name and only the knobs it changes. Opening it shows the inside. *Open as components* writes the inside out in place (Blender's ungroup), and the copy is then plain and free to edit.
- **Making an entry is the reverse.** Select an arrangement or a chain and keep it as an entry, choosing which numbers become knobs (Unreal's Collapse to Function). There is no separate recipe editor.
- **Dice and mutate come from the specification.** They roll or nudge knobs within their declared ranges, so they work for every entry, built in or saved.
- **A count can be a knob** (`seeds`), declared `whole`. It is still fixed: it is read once when the scene is built and cannot be linked.
- **Nothing grows in code.** A new Place tool, Turn or composition is a new entry. Code changes only when the formula language needs a new function.

## Form: one parametric shape

One new kind, `form`, is drawn from the superformula (Gielis): a radius at each angle,

```
r(θ) = ( |cos(mθ/4)|^n2 + |sin(mθ/4)|^n3 )^(−1/n1)
```

normalised so its widest point is `radius`. Its properties are shown as friendly knobs:

| Knob | Parameter | Effect |
|---|---|---|
| `points` | m | how many lobes or corners; 0 is a circle |
| `pinch` | n1 | low is spiky, high is full |
| `round` | n2, n3 | how round each lobe is |

It also has the usual `radius`, `fill`, `alpha` and `angle`.

One kind gives circle, flower, star, petal, squircle, gear, blob and drop, and everything between them, so a driven `pinch` turns a petal into a star. The presets are library entries that make a form with its numbers, and appear in + Add as shapes of their own.

The shader evaluates `r(θ)` at each fragment's angle and uses `|p| − r(θ)` as an approximate distance. Sharp tips (a low `pinch`) are where that approximation is weakest, so `pinch` gets a floor in its range.

## In the Inspector: Components

- **The section.** An entity's components are shown as a tree. Shapes are rows; arrangements are folder rows with their count (`ring ×12`). A foot meter counts the copies drawn against a budget.
- **An arrangement opened** shows its count, marked *fixed*, then its steps as a chain of cards (like a DAW's effects chain), with + between them, and what each copy holds. A Place card previews its points. A Vary card shows its values across the copies as bars. A knob is a number control that can be linked like any property.
- **+ Add** reads the library: shapes (the kinds, and entries that make a shape), arrangements (a Place entry, or *formula*) and compositions (entries that make a tree). One search covers them all.
- **Formula** has two fields, x and y. The copy numbers, the knobs and a few functions (`cos`, `sin`, `sqrt`, `mix`, `wave`, `hash`) are chips to tap in. The text is parsed into plain data, never evaluated as code.
- **A composition in use** shows its knobs, with dice and mutate, and its inside. *Open as components* writes the inside out. *Keep as entry* does the reverse for any arrangement.

This sits with the drill-down Inspector (`docs/mockups/inspector-drill.html`) and, if it is built, the lanes (`docs/mockups/lanes.html`), where an arrangement would be a folder track.

## Steps, least first

1. **Form.** The kind in `src/library/components.ts`, its shape in the renderer, and its presets. Test: the eight presets drawn, and a petal driven into a star.
2. **Formulas and arrangements, folded.** The formula parser (to plain data), arrangements with `set` steps, nesting with `parent.*`, `hash`, the budget, and expansion to `repeats` with every formula worked out to a constant. Test: a mandala written with only formulas gives the same copies as the study.
3. **The library specification.** `LibraryEntry`, uses with knobs, and the built-in entries as data: the Place, Turn and Vary entries, form's presets, and the six compositions. Rewrite the mandala study as a use of Mandala. Test: every built-in entry expands, and no tool name appears in code.
4. **The Components section.** The tree, + Add from the library, an arrangement's chain, the count, formula fields, dice and mutate.
5. **Entries made by people.** Keep as entry, Open as components, and saved entries kept with the project.
6. **Linked knobs.** A step whose knob is linked compiles to nodes per copy (as lanes). This needs the core operations `docs/visuals-gaps.md` already ranks third: sine and cosine, a power or square root, and `hash`.
7. **Later:** the same Place step for a scene's placement repeat (entities); counts that change while playing, which is the pooling design.

## Open questions, with a recommendation each

1. **The new kind's name.** Recommended: *form*, so it doesn't collide with the renderer's "shape".
2. **Picking a copy in the scene.** Recommended: a touch picks the arrangement, a second touch the copy. An edit there changes every copy, because it is one definition, and the Inspector says so.
3. **The budget.** Recommended: 2,000 copies per entity, the bench's largest measured scene. Adding past it is refused, with the count it would make.
4. **Placements.** Recommended: leave a scene's placement repeat as it is for now, then give it the same Place step (step 7).
5. **One library or two.** Recommended: one, shared with expressions, filtered by what an entry makes; the docked library (`docs/expressions-plan.md`) shows compositions as well.
6. **The formula's language.** Recommended: arithmetic, the copy numbers, the knobs, and `cos`, `sin`, `sqrt`, `mix`, `wave`, `hash`; nothing else until something asks for it.

## As built (steps 160 to 163)

- **Form** (step 160): `form` in `src/library/components.ts`, its presets `FORMS` in `src/library/forms.ts`, drawn in `web/render/shapes.ts`. One `round` for both exponents, as the row has four floats; `points` carries the turn as its fraction.
- **Formulas and arrangements** (step 161): `src/scene/formula.ts` and `src/scene/arrange.ts`, `EntityDefinition.arrangements`, made into components marked `made` by `expandRepeats` (given the registry). Steps are `{ let?, set }` or `{ use, knobs }`: a step's `let` values are its own, the way an entry names what it works out on the way (the honeycomb's ring and side). Everything is folded: every formula is worked out once; knobs cannot be linked yet (step 6 of the plan).
- **The library** (step 161): `LibraryEntry` with a `group` (place, turn, vary, shape, composition), `LIBRARY.entries` in `src/library/entries.ts`. It is the registry's own field beside `expressions`, not the expressions' list itself; the editor shows it in Components.
- **Components** (step 162): `web/ui/components.ts` and its pure edits `web/ui/compose.ts`: an arrangement a folder in the lanes, its knobs, steps and what each copy holds; Dice, Mutate, Open as components, Remove; Add from the library. Keeping an arrangement as an entry of one's own (plan step 5) is not built.
- **Add in sight** (step 163): an Add button in the Inspector's bar opens the library and brings it into view; what is added opens. In a formula an entry's knobs win over a copy's values of the same name (spiral's `angle`), the copy's numbers over all.
- **The Garden scene** (`web/scenes/garden.ts`) uses Mandala and Constellation from the library; the mandala study keeps its hand-written repeats, since its petals' links need linked knobs.

**As built (step 167):** spiral is one curve winding out (a turn and a step out a copy); the golden-angle layout Sunflower uses is **seeds**, with `guide: false`, since its copies sit on arms winding both ways rather than on one path.

**As built (step 196):** linked knobs. A layout's knobs and a made shape's look can be driven by links; formulas that read them compile to nodes (docs/path-plan.md, stage 2). Counts stay fixed.

**As built (step 226):** straight shapes in the library beside the form's presets: straight line, triangle, square, rectangle, polygon and sharp star. All but the line and the star are one kind, `free`: 3 to 8 corners, each kept as how far it is moved from where an even shape has it (`src/library/corners.ts`), so any corner can be moved and any count is sensible.

**As built (step 420):** square and rectangle are one, **box**: either could be made the other by a side or a corner, so the names told nothing. It is added square and fills the room it is put in. The two are kept for scenes that use them (`former`), and offered no more.

**As built (step 230):** a `free` shape's sides follow a curve from corner to corner: an arc, or one of the core's curves (`CURVES`, `src/core`) drawn as a graph over the straight side, scaled by a bend. One choice for every side, and each side's own.

**As built (step 233):** each side has a handle on the canvas that bends it, and a straight side bent becomes an arc without a curve picked first.

**As built** (step 487): a component, and a formula of one's own, is the scene's it was made in, and is offered in others only once published (`docs/scene-local-plan.md`).
