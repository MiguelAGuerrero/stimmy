# Expressions: composing behaviour as functions (plan)

Proposed. The mockup is `docs/mockups/expressions.html` (and `expressions.png`).

## The owner's words, distilled

The owner, on the editor as it is: "it's kind of hard to digest how to really engage with the expression system, because everything is these blocks of text that have no notion of causality or linkage"; in Devices they "expected a viewer of the nodes and a summary of what each does", and got cards that "don't guide me enough to really engage with it". "Right now, we have a very weak editing experience."

What they want:

1. **An expression is a function.** It groups operations into one unit, "defines its own inputs and its outputs", and "you can chain them together, provided they interface". Shrink and expand are expressions; so is a pulse made of them.
2. **No composing grammar.** "Then, with, and when aren't really constructs." Order lives in the structure: a phase that ends, a state machine, a wire from one expression's *done* to another's *start*. "Both at once" is two wires into one input. "When" is a trigger input. Composing is wiring, and nothing else.
3. **You drill down.** Each expression opens to show what it is made of, down to the primitive nodes.
4. **The library sits beside the editor** on a desktop, "the way Blender or any of the game engines have their libraries readily available". What is used while editing is surfaced there (drag one in); detail that is not (documentation, browsing, managing) goes to its own page.

## How it lines up

| Here | Blender | Unreal | Unity | Max/MSP |
|---|---|---|---|---|
| An expression: nodes with an interface | node group (Group Input, Group Output, its interface) | Blueprint function or macro | sub-state machine; Shader Graph sub-graph | abstraction |
| Open one, a crumb back | Tab into the group | double-click; the breadcrumb | the breadcrumb in the Animator | open the patch |
| The library, docked | Asset Browser | Content Browser | Project window | the file browser |
| Knobs exposed at the use, the inside shared | a group's inputs; the group itself shared | the function's parameters | sub-graph properties | arguments |
| Make one from a selection | Ctrl+G | Collapse to Function | (none) | encapsulate |

Every one is the same idea: a named box with a few exposed knobs and an inside you can open. Blender's node groups are the closest, and the model to follow.

## What exists, and what it becomes

- **Presets** (`src/library/presets/`) are functions in code that write primitive nodes: generators, detectors, responses. They become the built-in expressions. Each gets a declared interface (its inputs and outputs, by shape) and a one-line meaning; its inside is the primitives it writes, viewable and not editable.
- **Racks** are named bundles of nodes plus the links to an entity's properties. They become expressions too: Breathe gives an amount, and the wires from it to radius and glow (with how much) are the use, not part of the expression. A rack use already keeps only the settings it changes; that becomes the knobs at the use.
- **An entity is data and visuals together** (see the next section). Its behaviour is an expression: its inputs are what it hears, its outputs are its properties, and its graph is the expressions it uses, wired between those two edges. Its visuals are expressions too, from its properties to what is drawn. Every level looks and works the same.
- **The Graph is the editor.** It already draws the patch. It becomes the place to add, wire, open and tune expressions. **Devices** and its cards are retired; the Inspector shows the selected expression: its sentence, its curve, its interface, its knobs.

## An entity: data and visuals

The owner: "an entity was supposed to aggregate data and visuals together. It seems like circles are rendered through data and not something that interprets that data."

That is how it is today. The circle's properties (`radius` in pixels, `glow`, `fill.l`, `fill.c`, `fill.h`) are the disc's drawing parameters, and `web/render/` draws them as they are. Behaviour and look are one list: `big` tests the radius against 115 px, and the redness links carry colour arithmetic. Change the look and you rewrite the behaviour.

The owner's answers: an entity **exposes properties that the engine works on**; it has **several visuals**; and a visual's interpretation **opens in the Graph**, like any expression. So an entity is two halves, joined at its properties:

```
hears ──▶ behaviour (expressions) ──▶ properties (its data) ──▶ visuals (each an expression) ──▶ drawn
          what it does                 what it is                how it looks
```

- **Properties are the entity's data**, named for what they mean, not for how they are drawn. The circle's become something like `size` (−1 to 1 around rest), `energy` (0 to 1), `heat` (0 to 1, today's redness) and `swing` (−1 to 1, today's mood). The engine computes them; events carry them; other entities hear about them. Nothing about pixels or colours.
- **A visual interprets the data.** It names a drawable the renderer knows (`disc`, `ring`, …), whose parameters are its interface (a disc's radius, glow and fill), and an interpretation: an expression from the entity's properties to those parameters. The circle's disc: radius = 80 + size × 80; glow = energy; fill = blue to red by heat, its hue turned by swing × 60°. A second visual, say a halo ring, reads the same properties its own way.
- **Several per entity.** Each visual is drawn on its own, in the order listed. Add one, remove one, or swap a disc for a ring, and the behaviour is untouched. The same behaviour can wear different visuals in different scenes.
- **A drawable is anything the renderer can draw with parameters**: a disc or a ring now; later a model with its own shader, whose uniforms are its parameters. This is how game engines split an object: a Unity GameObject or an Unreal Actor keeps its data and scripts in components, and its look in separate renderer components (a mesh, and a material whose shader reads parameters), several per object, swapped without touching behaviour. Since the data says nothing about looks, the same entity can be drawn any way at all.
- **The renderer stays dumb.** It is given each visual's drawable parameters and draws them; it reads no entity property. The interpretation runs in the engine, a pure expression like any other, so it is tested without a browser and opens in the Graph like the rest.
- **In the editor**, the entity's graph ends at *Properties*; under it, its visuals, each openable: inside, the properties on the left, the drawable's parameters on the right, the interpretation between.

## The model, as data

```
ExpressionDefinition {
  about: string                      // one line: what it does
  inputs:  { [name]: Shape }         // moment, span, level, direction
  outputs: { [name]: Shape }
  knobs:   { [name]: { default, min, max, about } }
  nodes:   { [id]: NodeDefinition | ExpressionUse }
  links:   [...]                     // as now, between ports and nodes
}
ExpressionUse { expression: name, in: { [port]: ref }, knobs: { [name]: value } }

EntityDefinition {
  properties: { [name]: { rest, range?, maxRate? } }   // its data
  behaviour:  ExpressionDefinition                      // hears → properties
  visuals:    [{ drawable: name, interpret: ExpressionDefinition }]  // properties → the drawable's parameters
  exposes:    ...                                       // as now
}
```

A drawable's parameters are declared with it in `web/render/shapes.ts` (as `ShapeKind.properties` is now). The engine computes each visual's parameters and puts them on the entity's surface, under the visual, for the renderer to read.

An expression used inside another is instantiated by name through the registry, its node ids prefixed by its id (as racks and presets are now). Wires are checked at `createScene`: an output connects to an input of the same shape, or a level to a level's range. User-made expressions are data, kept with the project; the built-in ones are named in `LIBRARY`.

## Steps

1. **Expressions in the engine.** `ExpressionDefinition` and `ExpressionUse`, instantiated by name with prefixed ids; interfaces checked when the scene is made; the presets declared as built-in expressions with their interfaces and meanings. Test: Pulse written as data from Shrink and Expand (the *done* → *start* wire) gives the curve of the circle's pulse today.
2. **The circle rewritten in expressions**, with no change to what it does: Pulse, Swell, Excitement, Breathe, wired from what it hears to its properties. Test: the circle's property traces are unchanged over a scripted minute of taps and holds.
3. **Data and visuals.** The circle's properties renamed for their meaning (size, energy, heat, swing); its disc a visual, interpreting them; the renderer reading visuals only. Test: the disc's drawn parameters over the same scripted minute match step 2's radius, glow and fill. Then a second visual (a halo ring) added as data alone.
4. **The Graph as the editor (desktop).** Expressions drawn as nodes with name, meaning, curve and ports; the entity's edges as *Hears* and *Properties*; double-click opens one, with a crumb back; the Inspector shows the selected expression. Properties as the right-hand edge, with its visuals under it, each opening. Devices retired.
5. **Editing.** The library docked on the left: search, sections, drag one in. Wire an output to an input that fits; a wire's amount edited on the wire. Knobs at the use. Ctrl+G makes an expression from a selection, choosing which inputs, outputs and knobs it shows.
6. **The phone.** The entity as a list of cause → expression → effect rows, each opening to its sentence, knobs and parts. Wiring stays on the desktop at first.
7. **The library's own page**: every expression, its documentation, where it is used, and managing your own.

## For the owner

1. **Decided:** an entity is data and visuals. Its behaviour is an expression (hears → properties), and each of its several visuals is an expression (properties → a drawable), opened in the Graph. "Rack" stops being a separate idea in the editor.
2. **Changing an expression's inside changes it for everyone who uses it**, while the knobs at a use stay that use's own (Blender's node groups). Or should opening one from an entity make a copy of its own? *Recommended*: shared, with a "make a copy of its own" button for when you want to diverge.
3. **Devices retired**, the Graph becoming the editor and the Inspector showing the selected expression? *Recommended*: yes.
4. **Where a visual's interpretation runs.** *Recommended*: in the engine, as an expression, so the renderer draws parameters it is given and nothing else. The other way, the renderer evaluating it, keeps the engine free of drawables but puts expressions in two places.
5. **The circle's property names**: size, energy, heat, swing? *Recommended*: these, each with a one-line meaning in its definition.
