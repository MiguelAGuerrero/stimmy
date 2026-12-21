# Components: compositions as functions (plan)

Proposed, not built. The mockup is `docs/mockups/components.html` (and `components.png`); every picture in it is drawn by a small version of the model below.

## The owner's words, distilled

The owner asked for "a component creation system, something to quickly make aesthetically pleasing concepts", in two parts: "how do we define shapes, and what sort of shapes you can define", and "what can we afford to the user to create nice, laid out, complex components", for example "layouts, and you assign components to each, or generators like spirals, waves, or tessellators that create an amount of components", "applied recursively", with recipes that carry "tried and true techniques".

Then, on the questions asked:

1. **It lives in the Inspector, as Components.** It is not a separate tool.
2. **Counts are fixed for now.** "Pooling has to be designed for", and today there is no clear way to tell which component structures need a pool or how that is decided.
3. **Shapes are parametric for now.** No drawn or imported paths.
4. **"Taste is functional expression."** The aim is "the extent to which we can create compositions expressed as functions or a series of expressions. Symmetry falls under that, and so do scatters, waves, etc., but ultimately it allows any placement of x, y. We just have tools to make that easier."

## How it lines up

| Here | Cavalry | After Effects | Blender Geometry Nodes | Figma |
|---|---|---|---|---|
| An arrangement: a count of copies of what it holds | Duplicator | Repeater | Instance on Points | (a frame's children) |
| Place: a function of a copy's numbers to x, y | Distribution (circle, grid, path, random) | the repeater's offset transform | a points generator | Auto layout |
| Vary: a property along a curve over the copies | Behaviours (Stagger, Falloff) | the repeater's start and end opacity | a field (Index, a curve) | (none) |
| Nesting | a Duplicator in a Duplicator | repeaters in groups | instances on instances | nested frames |
| Recipes | presets | Animation Presets | node-group assets | Community files |

All of them keep *where copies go* apart from *what a copy is*, and treat the first as a function you can swap. Cavalry is the closest, and its Behaviours are the part that makes things look designed. The synth's presets, dice and mutate (`docs/synth-plan.md`) are the model for recipes, and people already know them from the Sounds panel.

## The model

**A component is a shape or an arrangement.**

- **Shapes** are the drawn kinds: disc, ring, glow, line, polygon and the new **form**.
- **An arrangement** has a fixed `count`, a chain of `steps`, and the components each copy holds (`each`). Those can be arrangements again, which is the recursion.

```
Arrangement {
  count: number                    // whole, 1 or more; fixed when the scene is built
  steps: Step[]                    // read in order, each a function of the copy's numbers
  each:  { [name]: Component }     // what every copy holds: shapes or arrangements
}
Step =
  | { place: "ring" | "spiral" | "grid" | "hex" | "line" | "wave" | "scatter", ...knobs }
  | { place: "formula", x: Formula, y: Formula, knobs: { [name]: Knob } }
  | { turn: "out" | "along" | Formula }
  | { vary: property, by: CopyNumber | Formula, curve, from, to }
```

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

**Steps are functions, and the tools are names for them.**

- **Place** sets x and y. Ring is `x = r·cos(t·360° + start)`, `y = r·sin(…)`. Spiral is the golden angle `i·137.5°` at a distance `spread·√i`. *Formula* is the same thing written out, and every tool opens into the formula it stands for.
- **Turn** sets the angle (face out, face along the path, or a formula).
- **Vary** sets any property along a curve over one copy number: a ramp of size, a step of hue, an alternation, or a wave across the copies.

A copy's frame is composed with its parent's exactly as nested components are today: turned and scaled by it (`layout`, step 102). Symmetry, scatter and waves are not special constructs. They are steps.

**Fixed counts settle pooling.** A count is structure, a knob is a value:

- A count is a whole number set when the scene is built. It is never linked.
- Every other knob (a radius, a spread, a formula's `k`) can be held still or linked, like any property.

So the rule is: a structure needs a pool only if a count changes while it plays, and nothing here does. Pools stay their own design.

**What doesn't move is folded.** When every knob in a chain is held still, each copy's place and varied properties are constants, worked out once when the definition is expanded. That costs no nodes per copy, only the shapes. A linked knob keeps its step as nodes, shared by every copy as lanes of one program (`docs/performance-plan.md`, step 113).

**It expands to what exists.** An arrangement expands into today's `repeats` blocks (`expandRepeats`, `src/scene/entity.ts`) before the entity is built: copies named `petals 3`, `petals 3 petal`, with constants or links on `x`, `y`, `angle`, `scale` and the varied properties. The engine, the renderer and the lanes need nothing new for the folded case.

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

One kind gives circle, flower, star, petal, squircle, gear, blob and drop, and everything between them, so a driven `pinch` turns a petal into a star. The presets appear in + Add as shapes of their own.

The shader evaluates `r(θ)` at each fragment's angle and uses `|p| − r(θ)` as an approximate distance. Sharp tips (a low `pinch`) are where that approximation is weakest, so `pinch` gets a floor in its range.

## In the Inspector: Components

- **The section.** An entity's components are shown as a tree. Shapes are rows; arrangements are folder rows with their count (`ring ×12`). A foot meter counts the copies drawn against a budget.
- **An arrangement opened** shows its count, marked *fixed*, then its steps as a chain of cards (like a DAW's effects chain), with + between them, and what each copy holds. A Place card previews its points. A Vary card shows its values across the copies as bars. A knob is a number control that can be linked like any property.
- **+ Add** offers shapes (with form's presets), arrangements (the Place tools and *formula*) and recipes.
- **Formula** has two fields, x and y. The copy numbers, the knobs and a few functions (`cos`, `sin`, `sqrt`, `mix`, `wave`, `hash`) are chips to tap in. The text is parsed into plain data, never evaluated as code.
- **A recipe** is a tree kept whole with a few chosen knobs on top, plus dice and mutate. *Open as components* unlinks a copy so it can be edited freely.

This sits with the drill-down Inspector (`docs/mockups/inspector-drill.html`) and, if it is built, the lanes (`docs/mockups/lanes.html`), where an arrangement would be a folder track.

## Steps, least first

1. **Form.** The kind in `src/library/components.ts`, its shape in the renderer, and its presets. Test: the eight presets drawn, and a petal driven into a star.
2. **Arrangements, folded.** The data, the Place tools (ring, spiral, grid, hex, line, wave, scatter), Turn and Vary with the existing curves, nesting with `parent.*`, `hash`, the budget, and expansion to `repeats` with every knob held still. Rewrite the mandala study with it. Test: the same copies as the study, with fewer lines.
3. **The Components section.** The tree, + Add, an arrangement's chain, and the count control.
4. **Formula.** A small parser to plain data; folded when its knobs are still.
5. **Recipes.** Mandala, Sunflower, Tunnel, Constellation, Rose and Tiles, with knobs, dice and mutate; kept in the library beside expressions.
6. **Linked knobs.** A step whose knob is linked compiles to nodes per copy (as lanes). This needs the core operations `docs/visuals-gaps.md` already ranks third: sine and cosine, a power or square root, and `hash`.
7. **Later:** the same Place step for a scene's placement repeat (entities); counts that change while playing, which is the pooling design.

## Open questions, with a recommendation each

1. **The new kind's name.** Recommended: *form*, so it doesn't collide with the renderer's "shape".
2. **Picking a copy in the scene.** Recommended: a touch picks the arrangement, a second touch the copy. An edit there changes every copy, because it is one definition, and the Inspector says so.
3. **The budget.** Recommended: 2,000 copies per entity, the bench's largest measured scene. Adding past it is refused, with the count it would make.
4. **Placements.** Recommended: leave a scene's placement repeat as it is for now, then give it the same Place step (step 7).
5. **The formula's language.** Recommended: arithmetic, the copy numbers, the knobs, and `cos`, `sin`, `sqrt`, `mix`, `wave`, `hash`; nothing else until something asks for it.
