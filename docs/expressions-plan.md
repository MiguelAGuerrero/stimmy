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
- **An entity is itself an expression.** Its inputs are what it hears (the signals it listens to), and its outputs are what it shows (its properties). Its graph is the expressions it uses, wired between those two edges. That makes the top level and every level below it look and work the same.
- **The Graph is the editor.** It already draws the patch. It becomes the place to add, wire, open and tune expressions. **Devices** and its cards are retired; the Inspector shows the selected expression: its sentence, its curve, its interface, its knobs.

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
```

An expression used inside another is instantiated by name through the registry, its node ids prefixed by its id (as racks and presets are now). Wires are checked at `createScene`: an output connects to an input of the same shape, or a level to a level's range. User-made expressions are data, kept with the project; the built-in ones are named in `LIBRARY`.

## Steps

1. **Expressions in the engine.** `ExpressionDefinition` and `ExpressionUse`, instantiated by name with prefixed ids; interfaces checked when the scene is made; the presets declared as built-in expressions with their interfaces and meanings. Test: Pulse written as data from Shrink and Expand (the *done* → *start* wire) gives the curve of the circle's pulse today.
2. **The circle rewritten in expressions**, with no change to what it does: Pulse, Swell, Excitement, Breathe, wired from what it hears to what it shows. Test: the circle's property traces are unchanged over a scripted minute of taps and holds.
3. **The Graph as the editor (desktop).** Expressions drawn as nodes with name, meaning, curve and ports; the entity's edges as *Hears* and *Shows*; double-click opens one, with a crumb back; the Inspector shows the selected expression. Devices retired.
4. **Editing.** The library docked on the left: search, sections, drag one in. Wire an output to an input that fits; a wire's amount edited on the wire. Knobs at the use. Ctrl+G makes an expression from a selection, choosing which inputs, outputs and knobs it shows.
5. **The phone.** The entity as a list of cause → expression → effect rows, each opening to its sentence, knobs and parts. Wiring stays on the desktop at first.
6. **The library's own page**: every expression, its documentation, where it is used, and managing your own.

## For the owner

1. **Is an entity itself an expression?** What it hears are its inputs, and what it shows are its outputs. *Recommended*: yes, so every level works alike, and "rack" stops being a separate idea in the editor.
2. **Changing an expression's inside changes it for everyone who uses it**, while the knobs at a use stay that use's own (Blender's node groups). Or should opening one from an entity make a copy of its own? *Recommended*: shared, with a "make a copy of its own" button for when you want to diverge.
3. **Devices retired**, the Graph becoming the editor and the Inspector showing the selected expression? *Recommended*: yes.
