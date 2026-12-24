# Expressions: composing behaviour as functions (plan)

> **Renamed** (step 401): what this plan calls an expression is now a **motion**; the line written on a value is its **formula**. The plan is left as it was written.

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
- **An entity is a game object** (see the next section): components with physical properties, the named inputs it offers, and the expressions between them. Every level, the scene, an entity and an expression, opens and works the same.
- **The Graph is the editor.** It already draws the patch. It becomes the place to add, wire, open and tune expressions. **Devices** and its cards are retired; the Inspector shows the selected expression: its sentence, its curve, its interface, its knobs.

## An entity: a game object

The owner: "an entity was supposed to aggregate data and visuals together. It seems like circles are rendered through data and not something that interprets that data." And then: properties "should be more physical… the usual things you would edit in any circle SVG"; "inputs are just named concepts to interact with those properties"; "an entity is effectively a game object. It encapsulates as many subcomponents as it needs to." The SVG was an example, not a format: "insofar as we are able to render these specific properties, we should expose them (whether that be a circle, a square, a triangle, a line, a path, any conventional polygon, or other physical object that we can model and render appropriately). It doesn't have to be a shape… we could have composite shapes too, and that could be its own entity library."

Today the circle hears the scene's raw inputs (hit, note, expression, mod), and everything it does with them, pulses, moods, colour arithmetic, is mixed into one list beside its disc's parameters. There is no layer that says what the circle *is about*. The model:

```
anything ──▶ its inputs (concepts) ──▶ expressions ──▶ its components' properties (physical) ──▶ drawn
             energy, heat, swing       how it reacts    disc.radius, disc.fill, halo.width
             what you can do to it                      what you see
```

- **Components, with physical properties.** An entity holds as many components as it needs, like a Unity GameObject or an Unreal Actor. A component is anything the renderer can draw: a circle, a square, a triangle, a line, a path, a polygon, later a model with its own shader, or something that is not a shape at all (a particle spray, a light). Each kind **exposes every property it can render**, whatever that kind has: a circle its radius; a polygon its sides and corner rounding; a line its length and thickness; a path how much of it is drawn; most of them fill, stroke, opacity, glow, rotation and offset. Nothing is mapped one-for-one from any format; a kind's properties are simply what it can show. The circle is a disc plus a halo ring: `disc.radius`, `disc.fill`, `disc.glow`, `halo.radius`, `halo.width`. What you see is exactly what the properties say; the renderer draws them as they are and interprets nothing.
- **Composite entities, and a library of them.** An entity made of several components (a flower of six petals and a centre, a face, a lantern and its glow) is kept whole and reused, as a Unity prefab or an Unreal Blueprint class is: an **entity library**, beside the expression library. Dropping one into a scene places a copy that offers its inputs; opening it shows its components and the expressions inside.
- **Inputs are named concepts**: the entity's interface, what you can do to it. The circle offers `energy`, `heat`, `swing` (and could offer `size`). Each has a range and a one-line meaning, so the editor can say "energy: how lively it is".
- **Expressions connect the two, inside the entity.** Energy maps to the disc's radius and its glow; heat to a wobble of the radius; swing to the hue of the fill. Open the entity and that is what you see: its inputs on the left, its components' properties on the right, the expressions between.
- **Anything can feed an input.** A slider or a sound can set energy directly; a tap can, through an expression on the way in (hit → Pulse → energy); another entity's event can. What feeds an entity lives outside it, in the scene, so the same circle reacts the same way whoever drives it. By default a scene input of the same name reaches it, as signals are broadcast now (`docs/signals-plan.md`).
- **Swapping the look keeps the meaning.** Replace the disc with a model, and its own properties take the expressions' wires; energy still means energy, and nothing that feeds the circle changes.

So the circle's pulse moves out of the circle: the scene says a tap pulses its energy; the circle says what energy looks like.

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
  inputs:     { [name]: { range, about } }                   // its concepts: energy, heat, swing
  components: { [name]: { kind: "disc" | "ring" | …, properties: { [name]: { rest, range?, maxRate? } } } }
  graph:      ExpressionDefinition                            // inputs → components' properties
  exposes:    ...                                             // as now: properties, events, inputs
}
SceneDefinition.feeds: [{ to: "circle.energy", from: ref | ExpressionUse }]   // what drives each entity's inputs
```

A component kind's properties are declared with it in `web/render/shapes.ts` (as `ShapeKind.properties` is now), and an entity's components are checked against them when the scene is made. The renderer draws each component from its properties, by name.

An expression used inside another is instantiated by name through the registry, its node ids prefixed by its id (as racks and presets are now). Wires are checked at `createScene`: an output connects to an input of the same shape, or a level to a level's range. User-made expressions are data, kept with the project; the built-in ones are named in `LIBRARY`.

## Steps

1. **Expressions in the engine.** `ExpressionDefinition` and `ExpressionUse`, instantiated by name with prefixed ids; interfaces checked when the scene is made; the presets declared as built-in expressions with their interfaces and meanings. Test: Pulse written as data from Shrink and Expand (the *done* → *start* wire) gives the curve of the circle's pulse today.
   **As built (step 58):** `src/scene/expression.ts`; Ramp and Pulse in `src/library/expressions/`. Pulse is a rise then a fall (the circle's pulse today), not the mockup's shrink then expand. Knobs are substituted as `"$name"` before building. Presets are not yet declared with interfaces: that waits for the Graph, which needs them (step 4). Today's envelope also hears a lift, which restarts its fall; Pulse hears only the beat, so a short tap falls a little sooner.
   **As built (step 61), the first half of step 2:** parameters (the review's name for the concept inputs) and feeds, the circle's tap and hold reactions moved into its default feeds. Components follow.
   **As built (step 62), the second half:** components, with a place and typed properties (model review point 7). The circle is a disc and a ring around it, its halo; the renderer draws each. Its parameters' links now say which component they move (`disc.radius`).
   **As built (step 64):** inputs with a default beside settings (model review point 2), and link blend modes (point 8), the circle's red written as a mix toward red.
2. **Components and concept inputs.** An entity holds named components, each of a kind with physical properties; it declares its inputs as concepts; its graph runs from one to the other; the scene's feeds drive the inputs. The renderer draws components. Test: the circle as a disc component, with its old behaviour moved into feeds (hit → Pulse → energy), draws the same radius, glow and fill over a scripted minute of taps and holds.
3. **The circle redone in the new terms**: energy, heat and swing as its inputs; a halo ring added as a second component, by data alone. Then more kinds, one at a time, each exposing what it can render (square, triangle, polygon, line, path), and the entity library: composite entities kept and placed by name.
4. **The Graph as the editor (desktop).** The scene: what feeds each entity. Open an entity: its inputs on the left, its components' properties on the right, the expressions between. Open an expression: what it takes and gives. Expressions drawn with name, meaning, curve and ports; double-click opens, a crumb goes back; the Inspector shows the selection. Devices retired.
   **Mocked up, simplified** (`docs/mockups/graph-editor.html`, picture `graph-editor.png`), and the owner chose the matrix, the phone list built alongside the desktop Graph, and cells and settings editable at this step: three levels opened and closed by crumbs (scene, entity, expression). An entity opened is two halves: wires on the left (scene inputs → feeds → parameters), and a modulation matrix on the right (a row per parameter or behaviour, a column per component property, the link's amount and blend in a cell). One box per idea; racks and moods are rows; live values on meters, cells, curves and wires; the Inspector shows the selection, with a shared expression's user count and a copy button. On a phone, the entity is a list: feeds as rows (cause → expression → parameter), then a card per matrix row with its effects as chips; a row or chip opens a sheet.

   **As built (step 65):** as mocked up, in `web/ui/entity-graph.ts` (the model) and `web/ui/graph-view.ts`. The detail is a column at the Graph's side rather than the Inspector, which still shows the entity; there is no copy button yet; the matrix draws no wires on the left: feeds are rows.

   **Owner, after step 65:** the phone screen confused: engine words (hit, adsr, countWithin, × −1), the same parameters listed twice, and no saying what it is for. Three phone layouts in plain words, by what you do, by what you see and by feeling, are mocked up in `docs/mockups/graph-phone-options.html` for the owner to choose between. The owner turned down all three, wanting the screen to change how it reacts, explain it and build new behaviour, as a few big controls: mocked up in `docs/mockups/graph-controls.html` as one knob per reaction (cause → effect, lit while it acts) and a tile that adds one from a cause, an effect and a feel. The owner then asked for phase diagrams showing the expression over time: mocked up in `docs/mockups/graph-phases.html`, with the knobs grouped under their cause, which owns one expression, and that expression drawn as a curve with its phases shaded, named and timed and a live playhead. Opening a curve edits its phases (length by dragging an edge, and how each moves); adding a reaction picks how it moves from three small curves. Then, asked to follow DAWs' practice in UI and modulation: `docs/mockups/graph-daw.html`, after Bitwig, Vital and Serum. Causes become modulators (envelopes, LFOs, followers), each a colour, edited on their curve (points and bend handles; seconds or beats); what you see becomes a few target knobs holding their rest, with a bipolar ring per modulator; connecting is dragging a modulator onto a knob, depth is dragging its ring; modulators can modulate modulators (Hold sets Tremble's depth); a List view is the matrix; undo, double-tap to reset, two fingers for fine steps.
   **Decided, superseding the above:** the Graph follows `docs/mockups/graph-daw.html`, the DAW design; the matrix (`graph-editor.html`), the knobs per reaction (`graph-controls.html`) and the knobs under curves (`graph-phases.html`) are history. Opening to edit shows the editor on the first interaction, never two taps away: the Graph opens with a modulator selected and its editor open, and tapping a knob or a modulator opens its editor in place.

   **Reviewed once, and revised.** The review found: DAW words (envelope, LFO, retrigger) had replaced the engine's, so the screen says "What moves it" and "What you see", with plain subtitles and fields; a tile is the value the engine links (Tap is the circle's energy, so it says it is also the amount slider, and one tap reaches 70% of a depth); Big, the steady beat, the build-up slider and the tremble were misdescribed; colour is a swatch, a mix toward a colour a dashed arc and the hue swing a band of hues; rings are display only (three at most, then "+n") and depths are 44 px sliders; connecting is arm-then-tap rather than dragging from a scrolling strip; the + tile builds something new; one editor area, always open, follows the selection from every entry point; the knobs are paged by component; the List view is the desktop's third column, not a second list on the phone; where an edit goes (circle default or this scene) is said. Engine work it needs: durations in beats, a link switched off but kept, a modulator driving another where an expression has no input for it; a segment's shape steps through the six named curves, since a free bend cannot be stored.

   **As built (step 70):** the entity level, phone first: the strip, one editor always open, knob pages with rings, arm-then-tap connecting, depth sliders, the matrix below on a desktop; every label in plain words from the library's data. Not yet: curves edited on the curve, the + tile, where an edit goes, undo.

   **Proposed after step 70 (not decided):** the owner found the step-70 Graph "not a graph at all" and asked to understand what the circle does at a glance. `docs/mockups/graph-glance.html`: one chain per input, in › function › what you see, each a sentence over three small graphs on one time axis; the result worked out by running the circle offline on an example (a few quick taps, a hold, the slider pushed up); the function an expression from the library, drawn as its curve, dragged or swapped; how a target is moved a symbol (+, ×, →) rather than a dropdown.

   **Decided after it (step 75):** an expression is a behaviour, mapped one to an input: a tap → a pulse → energy, and that is all the top level shows; opening the pulse is where its curve and detail are. Rich behaviour comes from how inputs are played over time (their timing and intensity, `docs/loops-plan.md`), not from more wiring: the circle's feeds are now one simple expression per input, and a pulse is as high as the beat that plays it.

   **As built (step 79):** the Graph opens on that top level, one line per input: what comes in › the expression › the parameter → what it moves, each with a small graph worked out from the entity's own feeds on an example. A line opens in place to the graph larger and the expression's settings; inside › goes to the expression.

   **As built (step 84):** a line opens to one big phase diagram instead: what comes in and what the expression answers over time, live while you play and an example otherwise, with the expression's times and curves as handles on it, placed where its knobs say they act (`starts`, `bends`). Dragging one writes it on the entity's use of the expression; ↺ takes it back.

   **As built (step 88):** an expression can also be a **behaviour**: added to one of an entity's components, with what drives it and what it moves (`BehaviourUse`, a form of rack). The circle's redness, shake, breathing and mood are now four library behaviours on its disc (tints past a line, trembles, breathes, swings on a steady beat), shown in the Inspector as cards under the disc, each with the same phase diagram worked out alone on an example, and any component can be given one (`docs/mockups/inspector-behaviours.html`). **Since step 201** one behaviour can change another's inputs, by an amount (`BehaviourUse.adds`): the input's own value plus the sum, kept to its range. It is read a step late, so two may play each other, and one itself. **Since step 207** the amount of a link, on an input or on a property, is changed the same way (`by`).

5. **Editing.** The library docked on the left: search, sections, drag one in. Wire an output to an input that fits; a wire's amount edited on the wire. Knobs at the use. Ctrl+G makes an expression from a selection, choosing which inputs, outputs and knobs it shows.
6. **The phone.** The entity as a list of cause → expression → effect rows, each opening to its sentence, knobs and parts. Wiring stays on the desktop at first.
7. **The library's own page**: every expression, its documentation, where it is used, and managing your own.

**As built (step 365):** formulas and expressions are one thing. A value has one expression, its number, what each copy reads and the motions that play it in one line, `40 + 24 * wave(position) + 45 * swell(hold)`; the rows in the drawer and the line are the same (`docs/mockups/one-expression.html`, `src/scene/motions.ts`, `web/ui/expression-edits.ts`).

## For the owner

1. **Decided:** an entity is a game object: components with physical properties (what you see), inputs as named concepts (what you can do to it), expressions between them. Anything feeds its inputs, from outside. "Rack" stops being a separate idea in the editor.
2. **Decided:** changing an expression's inside changes it for everyone who uses it, while the knobs at a use stay that use's own (Blender's node groups); a "make a copy of its own" button lets one use diverge.
3. **Decided:** Devices is retired; the Graph becomes the editor and the Inspector shows the selected expression.
   **As built (step 212), replacing point 4:** the owner had energy, heat and the rest removed: "all they are is just variables that are slotted into expressions that consume them, which shouldn't be afforded any special treatment". A component responds to events; an event provides inputs, and an expression turns those into what moves a property. A tap plays the circle's `pulse`, a hold its `squeeze`, and the squeeze its `shake`: ordinary behaviours, by name. Any behaviour can be saved as an expression of one's own, with what plays it from inside the entity folded in ("make one from a selection").

   **As built (step 225):** expressions with memory of what was played: tap count, pace, recent, strength, steady, across and up; hold length, count, recent and strength. Each looks back over a history of its own, `within` seconds, and gives one output, so it is linked as any other.
4. **Decided, then replaced (step 212):** the circle's tap reactions (pulse, swell, mood) leave the circle and go into the scene: "those are signals that feed input". The circle only says what energy, heat and swing look like.
5. **Decided:** the Graph is designed as a DAW does modulation (Bitwig, Vital, Serum): modulators, each a colour with its curve editor, and a few target knobs with a ring per modulator (`docs/mockups/graph-daw.html`). It supersedes the earlier Graph mockups. The editor shows on the first interaction.
