# The model, reviewed against engines, node editors and DAWs

A review of the design in `docs/expressions-plan.md` (entities as game objects, inputs as named concepts, expressions as functions, the Graph as the editor) and of step 58 as built. It compares the design with Unity, Unreal, Blender (and Houdini), and DAWs (Ableton, Bitwig). For each point: what they do, where stimmy stands, and a recommendation.

## Where the design already agrees

| stimmy | Unity | Unreal | Blender / Houdini | DAWs |
|---|---|---|---|---|
| An entity holds components | GameObject and its components | Actor and its components | an object and its modifiers and materials | a track and its devices |
| An entity's inputs (energy, heat, swing): named values it reacts to | Animator parameters (float, bool, trigger) | Niagara user parameters; Animation Blueprint variables | a node group's inputs | macro knobs on a rack |
| An input's shape (moment, span, level, direction) | trigger, bool, float | the same, as pin types | socket types | note on and off; gate; CV; bipolar CV |
| Expressions: a closed group with an interface, opened to see inside | Shader Graph sub-graphs | Blueprint functions and macros; Material Functions | node groups; digital assets | Max abstractions; Bitwig's Grid presets |
| A definition shared by every use, its settings kept per use | prefab, and the overrides on an instance | parent material and its material instances | a node group's datablock, its inputs per node | a device preset, its knobs per instance |
| A link adds a scaled amount to a property | Animator additive layers | additive animation | drivers | modulation: an amount per target, added to the knob's own value |
| The library docked beside the editor | Project window | Content Browser | Asset Browser | the browser |
| Order as structure ("then" is a wire) | state machine transitions | execution wires; latent nodes | (no time; geometry only) | chains, and follow actions |

These are sound, and every tool above converged on them. The rest of this review is about the places where they also learned something that this design has not yet taken in.

## What to change, most important first

### 1. Run the engine at a fixed step

**What they do.** Unity runs physics and logic at a fixed timestep (`FixedUpdate`) and interpolates for drawing. Unreal can sub-step. A DAW processes audio in blocks at a fixed sample rate, so a sound comes out the same on every machine.

**Here.** The page steps the engine by however long the last frame took (`web/main.ts`), capped at `MAX_STEP`. Step 58 showed that results depend on the step: when one expression's `done` starts another, the second begins on the step the first ends, so it can run up to one step ahead. A 120 Hz iPhone and a 60 Hz phone therefore draw slightly different pulses, and a test at one rate does not prove the other.

**Recommendation.** Step the engine at a fixed rate (120 per second), as many steps as the frame's time covers, and draw the latest state. The engine needs no change; only the loop in the page does. This makes every trace reproducible, which also makes step 2's test ("the circle draws the same") a fair one.

**As built (step 59):** 120 steps a second, `web/stepper.ts`; the latest step drawn, with no blending; taps heard on a frame's first step; sounds read at each step's own time.

### 2. Knobs that can be driven: an input with a default

**What they do.** In Blender, a node group's input is a socket with a default value: leave it unwired and the default is used, or wire something into it. In Unreal, a function's parameter is a pin that takes a literal or a wire. In Ableton and Bitwig, a macro knob can itself be modulated by an LFO or an envelope.

**Here.** A knob is a constant written into the expression's nodes as `"$height"` before they are built. Nothing can drive it at run time. You cannot, for example, let `energy` set how high a Pulse rises.

**Recommendation.** Separate two things that are now both called knobs:
- **Inputs with a default.** These are values the nodes read (a ramp's target, a wobble's depth). Leave one unwired and it holds its default; wire it and it moves. They look the same as other inputs, with a default value shown on the port.
- **Settings.** These fix the structure: a curve's kind, a phase's length, a history's size. They are chosen per use and are not wirable. Blender draws these as fields on the node rather than as sockets.

Today's `$` substitution stays, for settings only.

**As built (step 64):** an expression's input may have a default (`{shape: "level", default: 1}`): left unfed it holds that, fed (by a node, an input of the scene or a number) it moves. Ramp's `to` and `rest` and Pulse's `height` are now such inputs; durations and curves stay settings. Knobs are settings only.

### 3. Overrides and variants, not copies

**What they do.** A Unity prefab instance stores only what it changes (its overrides); the rest follows the prefab. A **prefab variant** is a new prefab that inherits from another and overrides some of it, so a fix to the base still reaches the variant. Unreal's material instances work the same way. Blender shows how many users a node group has ("3") and offers "make single user" only on request.

**Here.** Uses already keep only the settings they change, as racks did. The plan's answer to "I want this one different" is a button that makes a copy, which cuts the link to the original for good.

**Recommendation.** Keep overrides as they are, and make "make a copy of its own" a **variant** that keeps a link to its base and overrides some of it; offer a full copy only as a second choice. Show the user count wherever a shared definition is opened ("Pulse: used in 3 places"), as Blender does, so that editing a shared thing is a visible choice.

**As built (step 65):** the user count shows wherever a shared expression appears in the Graph ("◆ used 2×", and when it is opened). Variants and the copy button are not built.

### 4. Version the shared definitions

**What they do.** A Houdini digital asset carries a version, and a scene records which version it used. Unity reports prefab instances whose overrides no longer apply to anything in the prefab. Unreal's redirectors keep old names working after a rename.

**Here.** With shared definitions decided, changing Pulse's inside (renaming an output, removing a knob) silently changes, or breaks, every project that uses it. Projects are kept in the browser, so an old one can be opened long after the library has moved on.

**Recommendation.** Give each definition in the library a version, and record that version at each use. When a use's version is older, the editor says so and offers to update it. A use that names an output or knob the definition no longer has is reported, not dropped. This can wait until people make their own expressions, but the version field costs nothing to add now.

### 5. Two kinds of input need two names

**What they do.** Unity separates **actions** (from the Input System: "Jump", "Fire", the scene's input) from **Animator parameters** (one object's own "speed", "isGrounded"). A script, or a PlayerInput component, maps one to the other. Unreal separates input actions from a Blueprint's variables in the same way.

**Here.** The scene's inputs (hit, note, expression, mod, pressure, bend) and an entity's inputs (energy, heat, swing) are both called "inputs". Feeds map the first onto the second.

**Recommendation.** Keep the scene's as **inputs** (what a person gives: a tap, a hold, a sound). Call an entity's **parameters**, the word Unity's Animator, Niagara and material instances all use. The editor can then say "a tap feeds the circle's energy" without the same word meaning two things.

**As built (step 61):** `exposes.parameters`, each with a range and an `about`.

### 6. Where an entity's reactions live: on the prefab, changeable in the scene

**What they do.** A Unity prefab usually carries its own reaction to input: a component on it, such as PlayerInput or a script, that is placed in the scene along with it and can be overridden there. The scene adds only what is particular to it.

**Here.** Decided: the circle's tap reactions leave the circle and go into the scene. That is right for what belongs to this scene. But an entity taken from the entity library would arrive inert, and every instance would need its feeds wired again.

**Recommendation.** An entity definition may carry **default feeds** (a tap → Pulse → energy), placed with it and overridable per scene, like any other override. The circle's own definition then says only what energy, heat and swing look like. The scene's copy of the circle carries the feeds, so the owner's decision holds and an entity from the library still works when dropped in.

**As built (step 61):** `feeds` on a definition, replaced (or removed with `null`) by a placement; stepped before the entity with their own memory. A placement replaces them whole; overriding a single feed waits for overrides in general (point 3).

### 7. Components need a place, and properties need types

**What they do.** Every Unity and Unreal component that is drawn has a transform relative to its parent, and components nest. Properties are typed: a colour is one value, an angle wraps, a position has x and y. Blender's sockets are typed, and a link between types that do not fit is drawn red.

**Here.** Components are planned, but have no transform yet. A colour is three numbers (`fill.l`, `fill.c`, `fill.h`); only hue knows that it wraps, and the renderer knows it, the engine does not.

**Recommendation.** Give each component an offset, a rotation and a scale relative to its entity, so composite entities (a flower of six petals) can be built. Give properties a type, kept with the component kind: number (with a unit), angle (wraps), colour (one value, mixed in OKLCH), position. A link between types that do not fit is refused by the engine and drawn red in the editor rather than being impossible to draw.

**As built (step 62):** component kinds as data (`src/library/components.ts`): a disc and a ring, each listing its properties with a type (length, amount, angle, number), a rest and a range. An entity names its components (`components`) and changes only the rests and ranges it needs; a component `disc` gives it properties `disc.radius`, `disc.fill.h` .... Every component has a place, `x`, `y` and `scale`, which are properties like any other and so can be driven. The renderer draws one shape per component. Not yet: rotation (no kind draws anything that turns), nesting (step 67), a colour as one value (still three channels), and the engine refusing a link between types that do not fit.

**As built (step 66):** a kind is the one source: besides its properties it declares its reach, its colours and its glyph, and code outside it (the renderer, the page, the Hierarchy, the Graph) reads only those, through `layout`, `reachOf`, `colourOf` and `glyphOf`. The old `shape` field is gone; every look is made of components.

**As built (step 67):** components nest: one names a `parent` and moves and scales with it, and anchored at the parent's `edge` its reach is measured from there. The circle's halo is a ring 24 px beyond its disc's edge, with no node to keep it there.

**As built (step 68):** the glow is its own kind, nested in the disc at its edge; the disc draws only its body. Not yet: a nested component taking its parent's colour, so the glow repeats the disc's colour links.


**As built (step 122):** a kind may be heard rather than seen. `voice` is a component like a disc, with typed properties (loudness, pitch, brightness ...), played by an audio renderer (`web/audio/voices.ts`) as shapes are drawn, so what moves an entity can move its sound (docs/sound-component-plan.md).
### 8. How a link combines with others: blend modes

**What they do.** Unity's Animator layers are override or additive. Bitwig's modulation is added to the knob's value, and the target's range clips the sum. Photoshop and the shader editors offer blend modes. Each tool lets the author choose how two influences on one value combine.

**Here.** Every link adds to the property's rest value, and the sum is clamped to the range. That suits size and glow. It suits colour badly: turning the hue and reddening the circle are three hand-computed offsets on three channels. Setting a property outright is not possible (an existing open item).

**Recommendation.** A link chooses how it combines: **add** (as now), **multiply**, or **mix toward** a value by an amount (an override with a weight). Mix toward is how "redden by heat" should be written: mix the fill toward red by heat. This also closes the open item "property *set* inputs".

**As built (step 64):** `blend` on a link: `add` (the default), `multiply` (the sum so far times 1 + amount) or `mix` (moved toward `toward` by the amount, held to 0 to 1). On a property, adds come first, then multiplies, then mixes. The circle's red is three mixes toward #ff0000, one per colour channel, rather than three computed offsets; at full redness it is exactly red, whatever the mood has done to its hue. Colour as one value is still to come (point 7).

### 9. Show live values, as every one of them does

**What they do.** While a game runs, Unreal's Blueprint debugger lights the wires that fired and shows each pin's value. Blender shows a socket's value when you hover it. Bitwig draws a ring on a modulated knob showing where modulation has moved it, over the knob's own value. Ableton meters every device.

**Here.** The Graph draws the patch, and the Debug panel lists values as text.

**Recommendation.** In the Graph, a wire shows its current value (its brightness or thickness), a moment flashes when it fires, and each expression's curve has a playhead. In the Inspector, a driven property shows its rest value with a ring for where its links have moved it, as Bitwig does. This is most of what makes cause and effect readable, which is what the owner found missing.

**As built (step 65):** the Graph shows live values: parameter meters, matrix cells lit while their link contributes, a rack's contributions, and an expression's outputs, every frame. Not yet: wires (feeds are rows), a playhead on a curve, or the ring on an Inspector property.

### 10. Group locally first, publish to the library second

**What they do.** Unreal has **collapsed graphs** (grouped in place, only in this graph) separately from **functions and macros** (reusable assets). Blender's Ctrl+G makes a group that is local to the file until it is marked as an asset.

**Here.** The plan's Ctrl+G makes a library expression straight away.

**Recommendation.** Ctrl+G groups in place: the group belongs to this entity and has no library entry. "Add to library" publishes it, with a name, a meaning and a version. This keeps the library from filling with one-off groups.

## Smaller points

- **Pure and stateful expressions.** Unreal marks pure functions (no execution pin) apart from latent ones. Mark expressions that hold time (Ramp, Pulse) with a clock in the library, so it is clear which ones remember.
- **Snapshots of settings.** A DAW saves a device's knob settings as a preset of that device ("Pulse: soft", "Pulse: snappy"). The same is cheap here, as data: a named set of overrides for an expression.
- **Learn.** MIDI learn (touch the control, then the target) is how DAWs bind inputs. "Learn" on a parameter, then tap or play a sound, would bind a feed with no menus.
- **Units on every number shown.** Unity and Unreal show units in the inspector; stimmy's knobs mix seconds, pixels and fractions. A unit kept with each knob and property type (see 7) lets the editor show it.
- **Undo.** Everything is data, so undo can be a history of definitions. Plan it with step 5 (editing) rather than after it.

## Proposed changes to the plan

| Plan step | Change |
|---|---|
| Before step 2 | **Fixed step** in the page (1). |
| Step 2 (components and parameters) | Components with a transform; properties typed (7); entity inputs named **parameters** (5); default feeds on the definition, overridable in the scene (6). |
| Step 2 or 3 | Inputs with defaults alongside settings (2); link blend modes, with mix toward used for the circle's red (8). |
| Step 4 (the Graph) | Live values on wires, flashing moments, curve playheads; modulation rings in the Inspector (9); the user count on a shared expression (3). |
| Step 5 (editing) | Ctrl+G groups in place, publishing is separate (10); variants rather than copies (3); undo. |
| Step 7 (the library's page) | Versions and updating (4); snapshots. |
