# Modulation core: concept draft

Status: reference design, frozen on 2026-12-16, corrected on evidence through 2026-12-17. This describes ideas, not an API. Parts of it are now built; notes marked **As built** say where the implementation settled a point, and what is not built yet. The step-by-step evidence, the decisions and the current state are in [implementation-steps.md](implementation-steps.md), and the architecture as built is drawn in [core-architecture-diagram.svg](core-architecture-diagram.svg). Where this document and the code disagree about what exists, the code and the build log win.

This document is a guide, not a build plan. The library is developed in small working steps, starting from the least that works. After each step, what was built is compared with this guide: where they agree, where the working version contradicts it, and what the guide failed to anticipate. The guide is then corrected by what was learned. Known gaps at the time of freezing are numbered on the diagram and detailed in [live-events-assessment.md](live-events-assessment.md).

A diagram of an example rig, with the findings of an independent design review numbered on it, is in [modulation-core-diagram.svg](modulation-core-diagram.svg). It marks which findings the time and sampling terms below address and which are still open.

## Purpose

The modulation core processes and accumulates values over time.

"Accumulate" has two meanings in this library, and both matter:

- **Over time.** A value can build up, decay, lag behind, or react to how fast it is changing. A held press becomes a rising charge; a released charge fades.
- **Across sources.** Several influences can land on the same destination in the same moment, and the library decides what the destination's value is.

Everything else in the library exists to support those two things.

## Boundaries

The core is an engine with no knowledge of what its numbers mean. It is a modelling layer: something else interprets its results and produces the actual output, in the way a shader interprets the values it is handed.

- **It does not measure input.** It has no knowledge of microphones, touches, or media files. Something outside hands it numbers.
- **It does not render.** It has no knowledge of circles, rings, colour, sound, or vibration. A property is a named number; whether that number means a radius or a volume is decided by whatever reads it.
- **It does not interpret.** It never decides that a value is significant. It does not raise events, and it does not create or remove anything in response to what its values do. Deciding that a sudden change is a "drop", or that a ring should appear, belongs to whatever reads the core's values over time.
- **It does not know the vocabulary.** Anticipation, drop, crunch, and sustain are ways of judging the output, not things the core represents.

So the core is a box with numbers going in on one side and numbers coming out on the other, once per step. The set of properties is the contract between the core and a renderer.

> **As built:** nothing enforces that contract yet. The page reads the property names it knows and ignores the rest. Proposed: the renderer describes its shapes as data (signed distance field primitives first), each shape exposes its parameters as properties, and a patch is checked against that list. Colour is several properties, in OKLCH (`fill.l`, `fill.c`, `fill.h`); lengths are CSS pixels.

Consequences of this boundary:

- **Any renderer can sit on top.** Visuals come first, but sound and haptics are the same kind of consumer.
- **Deciding to spawn lives outside the core.** The events module reports that something happened; a consumer decides that it means "create a ring" and asks the core to run an instance of a patch for it. The core computes the ring's values; it never decides that a ring should exist or stop existing.
- **The core does not change its own structure.** While running, it never adds or removes nodes, connections, or instances on its own. Only something outside can.
- **Hierarchy lives outside the core.** The core sees a flat list of properties. A group-level channel is expressed above the core and arrives as contributions to each member's property.
- **Meaning-dependent mapping lives outside the core.** Turning a number into pixels, a colour, or a perceptual scale is the renderer's job.
- **Safety limits are generic in the core and assigned from outside.** The core can limit how far and how fast any property changes; the layer above knows which properties affect brightness and need it.

Implementation constraints agreed so far: TypeScript, no dependencies.

> **As built:** the core (`src/`) has no dependencies and reads no clock, globals or randomness: a step depends only on its arguments, and all memory is in a plain-data `State` the caller owns, which saves as JSON and continues exactly. The page (`web/`) uses three.js and Vite.

## The pieces around the core

| Piece | Role |
|---|---|
| Sources and adapters | A source is anything that produces data over time. An adapter, outside the library, puts it into the stream shape. The library never knows what the source is |
| **Sampling module** | A part of the library that reads streams by window: it reduces each window to the declared features, producing signals, and can pass individual readings through to the events module |
| **Core** | Processes values and their relationships over time |
| **Events module** | An optional part of the library that watches the core's state and emits named events when something significant happens |
| Consumers | React to values and events: draw, create and remove elements, play sound, vibrate |

Streams become signals in the sampling module; values and their relationships stay in the core; significance is declared in the events module; what to do about it is the consumer's business.

> **As built (surface, step 24):** a component declares what the scene may use (`src/component.ts`): the properties a renderer reads and the events it announces. Behaviours can announce events of their own. Components see each other through events only; the circle's mood is not readable from outside, and entering and leaving excitement are announced as the events `excited` and `calming`.

> **As built (entities as data, step 26):** a component is now called an entity and is defined as plain data (`src/scene/entity.ts`): properties, nodes, links, assignable behaviours and the surface. Presets, phases and behaviours are referred to by name with their settings; states use XState's words (`initial`, `states`, `on`) and compile into a `group`. `instantiate` builds the entity through a registry (`LIBRARY` in `src/library/registry.ts`). The circle (`web/entities/circle.ts`) is one JSON-safe object.

> **As built (repeats and a turn, step 102):** a definition may repeat a block of components, nodes and links (`repeats`), and a scene may repeat a placement in a hex, a ring or a grid (`repeat`); both are expanded to plain data before anything is built, each copy reading its number (`@index`, `@share`, or the parameters `index`, `share`, `out`, `around`). Every component has a turn (`angle`) that its nested components follow, as a transform's rotation does in Unity and Unreal. See `docs/visuals-gaps.md`.

> **As built (formulas that move, step 196):** a primitive was added, `math` (sine, cosine, atan2, root, power, floor, hash), as no composition of the others gives them. An arrangement's formulas become nodes where what they read is driven (`src/scene/live.ts`), and stay numbers everywhere else.

> **As built (each among the rest, step 463):** a primitive was added, `among`: for each of several others, a small patch without memory that reads what that one gives (`@x`), its outcomes added up. So one thing is drawn to, crowded by or touching the rest with no pair written out. It reads the others as nodes of its own entity, so entities still see each other through events only. See `docs/mingling.md`. Since step 464 it may keep the most or the least of its outcomes rather than add them (`fold`), and pass over those that do not count (`only`).
>
> **As built (what was sent, step 518):** a primitive was added, `log`: what happened to several things, kept as one list for a while, and `among` goes through one as it goes through others. It takes in at the end of a step, so a loop may pass through it. A shape's `sends` and the formula words `sum`, `most`, `least` and `sent.…` are made of the two (docs/memory-plan.md).

> **As built (the scene, step 27):** a scene is plain data too (`src/scene/scene.ts`): entities by name, each with its definition and assigned behaviours. `stepScene` steps every entity on its own inputs, then collects their events, tagged with the entity. Entities do not read each other during a step, so the order they step in does not matter.

> **As built (inputs on the surface, step 28):** an entity may declare the inputs it reads, each with its range, so an editor can offer them. Definitions are edited while running: the scene rebuilds the entity and carries over every unchanged node's memory.

> **As built (routes, step 29):** what an event causes is a route, plain data in the scene: spawn an instance of a template, or give an entity an input. Both act on the next step. Template instances announce `ended` when their life is up. Pools are now the mechanism behind templates. A spawned instance may also follow some of what it was given, and a route may clear what its entity spawned (step 328). An emitter (step 406) is the other way to have many short-lived things: an arrangement whose copies are thrown again and again, within one entity (`docs/particles-plan.md`).

> **As built (the engine's checks and semantics, review fix):** routes and positions are checked as data loaded from JSON would need. A route must either spawn or give; a give's value is a value the event carries, or a number in the input's declared range; a spawn's event carries every input of the template but `wake`. A carried value is held to the input's range as it is given, and a negative one is given as it is (where two set one input, the larger wins). A new definition for a running entity is checked against the routes that name it, and refused whole. A template may not announce `ended` itself. Every life of an instance ends with `ended`: one cut short by a spawn into a full pool announces it on the next step (one woken and cut on the same step never lived, and does not), and an instance's events on its last step are heard. Every entity and template needs a finite position, and a move is checked too. Positions are worked out again only when something moves or is spawned. An entity records which rack brought each of its links (`linkRacks`), so the editor reads rather than rederives it.

> **As built (positions, step 30):** every entity has a position, relative to an optional parent written on the child; the scene works out positions after each step. Spawned instances are children of their spawner. Positions are not yet properties, so modulation cannot move things.

> **As built (shapes, step 31):** the renderer draws each entity as the shape its definition names, from its exposed properties only, one mesh per entity and instance. This is the reference design's renderer contract: a shape declares the properties it reads, and the entity is checked to expose them.

> **As built (two entities, step 32):** a second entity, a small circle whose definition is the circle's with a smaller radius, is pulsed by the circle's `excited` event through a give route. Neither reads the other: the route is all they share. The page selects an entity by touch, and the editor acts on it.

> **As built (the patch view, step 34):** the patch is drawn as the reference design describes it, nodes and links, from the compiled program. It is drawn at the level of the definition's names (a preset is one box, its primitives are its parts), grouped by the behaviour that brought each node. Sources are wired to one entity's input (step 33) and drawn as wires into it.

> **As built (racks, step 35):** what the notes above call a behaviour is now a **rack**: a bundle of nodes and links, assigned and removed as one. The editor shows each preset instance as a device of a kind (generator, detector, response, state machine), and a rack as a frame around its devices.

> **As built (the editor's shell, step 36):** the page around the scene is now an editor's layout: docked panels on a desktop, tabbed drawers on a phone, and a Play mode that shows only the scene. The core is unchanged.

> **As built (labels, step 37):** a placement and a template can carry a `label`, the name the editor shows ("small circle"). Routes and code still use the scene's name; the label is for people.

> **As built (modulation shown, step 38):** each link's contribution, which `State` keeps, is drawn per property as a segment of a modulation bar, coloured by the rack that brought the link. The reference design's summed offset is now visible part by part.

> **As built (devices, step 39):** the library's presets now say what kind they are (generator, detector, response), as data in the registry, the same split as the folders they are filed in. The editor shows every node an entity's definition names as a device of that kind, and edits its numbers by their path in the definition; the scene rebuilds the entity as before.

> **As built (watching over time, steps 40 and 41):** the reference design's values and events can now be watched through time without touching the core. The transport pauses and steps the scene a sixtieth of a second at a time; the Timeline draws the selected entity's properties, events and state-machine phases over the last 8 seconds; the Console lists every event with what it carried and what its route did. All of it reads the entity's surface and `stepScene`'s result, except the state-machine lanes, which read the phase the debug panel reads.

> **As built (the Graph, step 42):** the patch, drawn as boxes per named node and wires per read, now shows each node as the device it is, beside what reads it, and lets the entity be driven while it is watched. The core is unchanged: the editor's three views of an entity (Inspector, devices, Graph) are all read from its definition, its compiled patch and its `State`.

> **As built (the vocabulary, step 43):** the reference design's inputs are now named from a shared vocabulary of virtual inputs (`web/vocabulary.ts`), each with a shape: moment, span, level or direction. The words come from a DAW's controls (`hit`, `note`, `expression`, `mod`), so the means that produces an input (a finger, a key, a generator, later a sound) is separate from what it says. The core is unchanged: it still takes any input name, and the vocabulary is the app's convention.

> **As built (imported sounds, step 45):** a sound is a new means. It is imported, kept on the device, and marked with words of the vocabulary, which the app suggests by finding volume onsets (hits) and loud stretches (notes) in it. Finding them is analysis in the app (`web/sources/analyse.ts`), not the core: it is pure, but it reads audio, which the core never sees. Marks do not drive an entity yet.

> **As built (editing marks, step 46):** marks are changed in a clip editor, by recording them while the sound plays, or by asking the wand again. The edits are pure functions over plain data (`web/sources/marks.ts`), checked by the same `checkMarks` as an import, so a sound's marks are always ones the mapping can play.

> **As built (a sound drives an entity, step 47):** a playing sound is one more means, beside a finger, a key and a generator. Each frame its marks give the words they mark for the stretch of the sound just heard, and the larger of that and the other means wins, as for a source. The core is unchanged: the entity cannot tell a sound's note from a held finger.

> **As built (the soundboard, step 48):** in Play mode a sound is one touch: a pad starts it, and its marks do the rest. This is the reference design's premise, a soundboard as one means of driving the scene, now built.

> **As built (automation, step 50):** the reference design's continuous inputs (levels and directions) can now be given by a sound too: points drawn over it, joined by straight lines, read under the playhead. Following a sound's loudness, the design's envelope, is not a separate feature but a way of drawing those points, which can then be edited. A direction merges with the other means by the larger lean, not the larger number.

> **As built (behaviours, step 22):** a behaviour is a piece of patch, nodes plus the links that drive a component's properties, assigned to a component with `compose` (`src/behaviour.ts`). Breathing is a library behaviour; excitement is the circle's own, built on its mood. A component's patch can change while it runs: `carryState` keeps the memory of every node whose definition did not change.

> **As built (preset library, step 20):** presets live in `src/presets/`, filed by how they work: generators (only time → a moving value), detectors (values or history → a flag) and responses (a flag or level → a value over time), plus the phases a group is built from. Rhythm detection (`steadyBeat`) is a library detector. A component's own states are not in the library: the circle's mood (calm, excited, settle) is written with the circle, in `web/circle.ts` (step 21).

> **As built (sources, step 19):** a source is anything that gives the core a value per input name each frame. Two kinds exist. The **hand** is outside the core: the page reads pointer and key events into flags and samples them once per frame as levels (see `docs/input-lifecycle-diagram.svg`). A **generated source** is a patch, stepped by the same `step()` with its settings as its inputs, whose property is named after the input it drives: a metronome drives `tap`, a holder drives `press`, both built on the `cycle` preset. The page merges hand and sources by taking the larger value per input, so the main patch cannot tell them apart. Sources run open loop: they do not read the main patch. There is no stream shape or sampling module yet; sources produce values directly.

## Streams

The library is not written for any particular source. Everything that enters it has one shape.

A **stream** is a time-ordered sequence of **readings**. Every reading has the same parts:

| Part | What it is |
|---|---|
| **Time** | When the reading applies, in seconds on one clock shared by all streams |
| **Fields** | One or more named numbers. Numbers that belong together (a position and whether there is contact) travel in one reading so they stay in step |
| **Key** (optional) | A label that separates parallel strands within one stream, such as one per finger |

A stream makes four declarations about itself. None says what kind of source it is:

| Declaration | The question it answers |
|---|---|
| **Fields** | Which named numbers does each reading carry? |
| **Pacing** | Do readings arrive at a regular rate, or whenever something changes? |
| **Persistence** | Does a reading stay true until the next one (persistent), or is it true only at its instant (momentary)? |
| **Foreknowledge** | Can readings be obtained ahead of the present, or only as they happen? |

Persistence answers what an empty window means. For a persistent stream the last reading still stands; for a momentary one, nothing happened.

Examples in this shape:

| | Fields | Pacing | Persistence | Foreknowledge | Key |
|---|---|---|---|---|---|
| Microphone | amplitude | Regular, about 48,000 a second | Momentary | No | None |
| Pointer | x, y, down | On change | Persistent | No | One per finger |
| Tagged curve of an imported clip | one field per tag | Any time asked | Persistent | Yes | None |

## Sampling module

Sampling is a supported module of the library that sits in front of the core, as the events module sits behind it.

It reads a stream in one way only: it asks for the stream's readings in a window. It then does either or both of two things with them.

- **Reduce the window to a feature**, producing a signal for the core. The library supplies reductions that assume nothing about the source: latest, count, sum, average, highest, lowest, and how long a field was on.
- **Pass individual readings through** to the events module, each with its time, key and fields intact.

A feature is any function from a window of readings to a number. Analyses that are specific to one kind of data, such as detecting pitch in sound, are supplied from outside and plugged in as features. The library contains nothing specific to audio, touch, or images.

The module holds each signal's declaration (which stream and field, which feature, how long a window, state or amount) and produces the snapshot for each step. The core receives a snapshot and nothing else.

> **As built:** not built. The core receives `inputs`, a plain object of named numbers, plus `dt`. A missing input counts as 0. The page supplies raw slider and button values, and latches a tap shorter than a frame for one step.

## Events module

Interpretation is not a separate layer of the system. It is a supported module of the library that sits beside the core and reads it.

The division of work is:

- **The core computes the condition.** Whether a value has crossed a level, or is changing fast, is a compare node producing a flag.
- **The events module declares that a condition matters.** A rule names a flag to watch and the event to emit.
- **A consumer decides what the event causes.**

An event has one of two origins, and both have the same shape when they reach a consumer:

| Origin | Triggered by | Example |
|---|---|---|
| **Passed through** | A reading from a stream that meets a stated condition on its fields | A pointer reading where contact turns off |
| **Derived** | A value in the graph newly turning on or off | Charge crossing a level |

A passed-through event fires once per reading, so two that fall in the same window are two events, and each keeps its time, key and fields. This is the route for things that are already occurrences at their source. Derived events are the route for everything that has to be worked out from values.

A rule consists of:

- **A trigger**: either a stream and a condition on its readings, or a named value in the graph and whether to fire when it turns on, turns off, or both.
- **What to carry**: the values of named nodes on that step, added to whatever the reading itself carried.
- **The event's name.**

Events are delivered at the step in which their trigger falls, so every event can carry values from the core.

The module runs after each step. It holds no opinions of its own: all the arithmetic is in the graph, and the module only notices changes and reports them.

> **As built:** `src/events.ts`. A rule is `{ name, when, carry }`: `when` names a node of the patch, and the rule fires on every step that node is non-zero (edges are already flags in the graph, such as `gate`'s `.on`, so the module does no edge detection). `carry` names nodes whose values travel with the event. Reactions (`{ on, wake }`) were removed in step 29: what an event causes is now a route in the scene (`src/scene/routes.ts`; see "routes, step 29" above). Rules are plain data beside the patch, checked when loaded. In a scene, an event's `time` is the scene's clock, not the state's. Passed-through events from streams are not built.

## Time and sampling: terms

These terms are borrowed from audio signal processing, where the same problem (turning an ongoing stream into numbers that mean something) is long settled.

| Term | Definition |
|---|---|
| **Stream** | A time-ordered sequence of readings from any source, arriving at the source's own pace. Defined fully under "Streams" below. |
| **Reading** | One entry in a stream: a time, one or more named numbers, and an optional key. |
| **Sample rate** | How many readings per second a stream has. A microphone gives about 48,000; a touch screen gives a reading whenever a finger changes, at most a few hundred; a media curve can be read at any moment. |
| **Window** | A span of a stream, with a start time and an end time. |
| **Feature** | One number extracted from a window by a stated method: the latest reading, the highest, the average, a total, a count, a detected pitch. The method is how meaning is taken from the raw stream. |
| **Signal** | A stream of features: one value per step, each describing a window. Signals are what enter the core. |
| **Step** | One advance of the core. The step rate is the core's own sample rate. |
| **Snapshot** | Everything the core is given for one step: each signal's value for its window. |
| **Frame** | One drawn image. Used only for rendering, never for the core, because the word means "window" in audio and "image" in graphics. |

Three rates are in play and they differ: the source's rate, the core's step rate, and the renderer's frame rate. Windows are what connect the first to the second.

Rules that follow:

- **A signal's value describes its whole window, not one instant.** Reading a fast stream at single instants loses or misreads anything shorter than the gap between readings. Summarising the window is what prevents that.
- **Each signal declares its feature.** The same stream can yield several signals: loudness as an average for holding the Oculus open, and loudness as a peak for catching a sharp onset.
- **A window may be longer than a step.** Pitch needs a window of tens of milliseconds to be measured at all, so its window overlaps several steps. A long window is more reliable and slower to respond; that trade cannot be avoided, only chosen.
- **The core cannot see timing finer than one step.** Two taps inside one window arrive as "two taps"; their order and spacing are gone.
- **Each signal declares whether its value is a state or an amount.** A state says how things stand (finger down, hum level). An amount says how much happened in the window (taps, distance moved). An operator that builds up over time scales a state by the time elapsed and adds an amount as it is, so the result is the same at any step rate.

### Continuous and discrete

Continuity and discreteness are not kinds of value. Every signal is one value per step. They describe how a value is used in relation to its neighbours in time, and that is a design choice made in the patch.

- A relationship is **continuous** when it reads a value's size at every step: hum level holding the Oculus open.
- A relationship is **discrete** when it reads only the steps at which something newly becomes true: the step where a finger lifts, or the step where a timer comes round.

The same signal can be used both ways at once, and a discrete relationship can be built on a continuous one. "While the phone is held, pulse the Oculus every 60 seconds" takes a state (held), runs a clock while it is on, and uses each tick as an occurrence. Nothing about the hold is discrete; the discreteness is authored.

Occurrences are produced inside the graph in three ways: by comparing a value with its value at the previous step, by comparing it with a level, or by a clock.

## Concepts

The core is a small graph of connected values. Each point in the graph is a function: it reads the values it needs and resolves to a single output. Relationships between values are the connections.

### Step

The core advances in steps. Each step is told how much time has passed, in seconds. Every time-based behaviour is defined in seconds, never in frames, so the result feels the same on a slow device and a fast one.

### Node

A node is one function in the graph. It has:

- **Inputs**: zero or more named places where values arrive.
- **One output**: a single value per step.
- **Memory**, if it needs any, carried from one step to the next.

Every node's output has a name and can be read from outside, in the same way as any other value. There are three kinds of node.

> **As built:** the three kinds below collapsed into one vocabulary of primitive nodes. Inputs are not nodes but names that a reference falls back to. Properties compile into nodes. Memory is confined to `age`, `latch`, `previous`, `history` and `group`:
>
> | Kind | Primitives |
> |---|---|
> | No memory | `constant`, `add`, `multiply`, `divide`, `clamp`, `compare`, `curve`, `mix`, `wave` |
> | Memory | `age`, `latch`, `previous`, `delay` (a value some seconds ago), `history` (the last N event times), `recall` (seconds since one of them) |
> | Structure | `group`: one phase at a time; phases are memoryless branches reading `@age` and `@from`; switches on a trigger or when a phase is done |
>
> Familiar behaviours are presets that write primitives: `gate`, `scale`, `transition`, `limitRate`, `oscillator`, `countWithin`, `adsr`, and the phase helpers `hold`, `ramp`, `wobble`.

### Signal (a node with no inputs)

A signal is a value supplied from outside: loudness, pitch, tap rate, hold duration, or a curve read from tagged media. It is where numbers enter the graph.

Each signal declares its shape so that everything downstream can rely on it:

- **Range.** Signals arrive normalised.
- **Polarity.** Either an amount away from zero (0 to 1, such as loudness) or a deviation around a centre (-1 to 1, such as pitch relative to a reference).

A signal also declares its feature (how its value summarises a window) and whether that value is a state or an amount, as defined under "Time and sampling" above. A tap signal is an amount: the number of taps, or their combined strength, in the window. It is a number like any other.

> **As built:** signals declare nothing. They are named inputs, not normalised; a slider gives 0 to 1 and a button 0 or 1 because the page makes them so.

### Operator (a node that computes)

An operator reads one or more inputs and computes an output.

| Operator | What it does |
|---|---|
| Scale and curve | Remaps a value: range, inversion, response curve |
| Smooth | Follows its input with separate speeds for rising and falling |
| Accumulate | Builds up its input, with decay and a cap. A state is built up in proportion to elapsed time; an amount is added as it is |
| Rate of change | Outputs how fast its input is moving |
| Delay | Outputs its input from a moment ago |
| Compare | Outputs a flag (1 or 0) for whether one value is above another, optionally with separate on and off levels |
| Change | Outputs an amount on the step where its input newly turns on, turns off, or moves by more than a set size, and zero otherwise |
| Latch | Holds the value its input had on the step when another value last changed |
| Clock | Outputs an occurrence at a set interval while it is running |
| Combine | Joins several values into one: sum, multiply, maximum, minimum |

Any setting of an operator (a level, a speed, a cap) is an input. It can be a fixed number or connected to another node's output.

> **As built:** how each operator is expressed today.
>
> | Operator | As built |
> |---|---|
> | Scale and curve | `multiply`, `curve`, `clamp`; inversion is a negative scale |
> | Smooth | `transition` (one ramp, cut and restarted from the current value on each change) or `limitRate`. No separate rising and falling speeds yet |
> | Accumulate | Not built |
> | Rate of change | Not built (expressible with `previous`, `add` and `divide`) |
> | Delay | `previous`, one step only |
> | History of occurrences (not in the original list) | `history` keeps the last N event times; `recall` reads seconds since one; `countWithin` counts events in a recent span. Intervals and rates are compositions of these |
> | Compare | `compare`. No separate on and off levels yet |
> | Change | `gate`: `.on` and `.off` are 1 on the step it turns on or off |
> | Latch | `latch` |
> | Clock | `age` (seconds since a reset) and `wave`; `oscillator` is a free-running cycle on the component's lifetime |
> | Combine | `add`, `multiply`, `mix`. No maximum or minimum yet |
>
> Not anticipated: **phases**. An envelope is a `group` whose phases (attack, decay, sustain, release) are functions of time between events, each starting from the value the last one handed over. And **three clocks**: the component's lifetime, a phase's age (restarted on entry), and external events.

A flag is a computed value like any other. The core offers it; it does not act on it or attach meaning to it.

Operators are the "process over time" half of the library.

### Property (a node that is a destination)

A property is a named destination, and the place where influences meet and resolve to one output. It declares:

- **Rest value**: what it is when nothing is connected or active.
- **Range**: its legal limits, and whether it stops at them or wraps around.
- **Response**: whether the final value is applied directly or through a spring.
- **Limit**: an optional limit on how far and how fast it may change.

It accepts three kinds of input, which are not interchangeable:

- **Offset.** "Move this far from rest." Any number of connections; they are summed.
- **Set.** "Be this value." At most one connection; it stands in for the rest value. This is where authored media curves fit.
- **Push.** "Kick it." A momentary shove that the property then recovers from. Any number of connections; they are summed.

A property is rebuilt from its rest value on every step. Nothing carries over unless a node upstream carries it on purpose.

> **As built:** a property declares `rest`, `range` (clamp only; no wrapping) and `maxRate` (units per second; must be above 0). Only the *offset* input exists: the sum of its links. *Set*, *push* and the spring *response* are not built. A property compiles into nodes: rest plus each link (`add`), then range (`clamp`), then maximum rate (`limitRate`), ending in a node named after the property. So a property is not only a destination: any node or link can read it by name and sees its final value in the same step. That is how derived states and computed values work (`big = compare(radius > 115)` turning the fill red). A property that drives itself must go through `previous`. Since step 64 a link may also multiply or mix toward a value (`blend`), applied after the adds and before the range: a mix at full weight sets the property, which covers *set*. Properties and nodes share one namespace. The rate limit carries the property's last value, so a property with `maxRate` keeps one value of memory. Since step 186, momentum is an expression rather than a property's response: `drives` holds a speed that inputs push and drag slows, and a tap is its *push*.

When influences should combine by a rule other than summing, they are joined by a combine node before they reach the property. The combination rule is visible in the graph as the kind of node where the paths join.

Properties are the "accumulate across sources" half of the library.

### Connection

A connection carries one node's output to one input of another node. One output can feed any number of inputs.

> **As built:** two forms. A node's input is a reference: a number, a node's name, `"group=phase"` (a group's state read as a flag), or else an input's name. A **link** (`from`, `to`, `scale`) connects anything to a property, with optional `transition` or `envelope` shorthand that compiles into nodes.

Connections are how relationships are encoded:

- **How strongly one value affects another** is a multiply on the path between them.
- **One signal controlling how much another matters** is that multiply's amount being connected instead of fixed.
- **Parts that move together but differently** (one lags, one opposes, one moves less) are one upstream value fanned out through a delay, an inversion, and a scale.

### Channel

A channel is a path through the graph from a signal to a property. It is a way of talking about and authoring the graph, not a separate thing the core stores.

> **As built:** the term is not used in code. Links play its authoring role.

### Patch

A patch is the complete description of the nodes and their connections. It is plain data, not code. A rig's behaviour is its patch.

### Instance

A patch is a description; an instance is a running copy of it, with its own memory and its own property values. The same patch can run as many instances at once.

> **As built:** a compiled patch is shared and read-only, and each `State` is one instance's memory, so two instances never interfere. Starting values are handed in as inputs that hold steady for the instance's life (see Pool). Reading a long-lived instance's values is done by the consumer passing them in; instances do not read each other yet.

This is how short-lived elements get their motion. A ring that expands and fades is an instance of a small ring patch, in the way a synthesizer gives each note its own copy of the per-note modulation.

- **Created from outside.** A consumer creates an instance, usually in response to an event. The core never decides that an instance should exist.
- **Given starting values.** Values captured at the moment of creation (for example, how much charge had built up) are handed to the instance as signals that hold steady for its whole life.
- **Independent.** Instances of the same patch do not affect one another. Overlapping rings never conflict, because each owns its own values.
- **Able to read shared values.** A rig has one long-lived instance of its main patch. A short-lived instance can connect to that instance's outputs, so a value shared by the whole rig reaches every ring and sums with the ring's own influences.
- **One-way by default.** Shared values flow down to instances. The reverse (many rings driving one shared value) has no single answer and needs a stated rule, such as the largest or the sum with a cap.

### Pool

Instances are managed the way a particle system manages particles, because creating and discarding things many times a second is where real-time systems lose smoothness.

> **As built:** `src/pool.ts`. Fixed capacity reserved up front; fixed lifetime set at waking; a full pool recycles the instance woken longest ago; only live instances are stepped. Differences: an instance is not given built-in `age` and `progress` values; instead it receives a `wake` input on its first step and measures its own life (the ring uses a group's phase age). Because state is reused, a patch must restart itself on `wake`. First use: four ring components woken by taps.

- **Fixed capacity, reserved up front.** Each patch that can be instanced has a pool with a set number of slots. All the memory those slots need is reserved once, when the rig loads.
- **Creating is claiming a slot; ending is releasing it.** Nothing is built or thrown away while the rig runs, so there are no pauses from memory being allocated and reclaimed.
- **One structure, many rows.** Every instance of a patch has the same nodes and connections, so the structure is worked out once. What differs per instance is only its values, held as rows of plain numbers in a shared table. A step walks the live rows.
- **Live instances are kept together.** A step touches only slots in use, and its cost grows with the number of live instances, not with the pool's capacity.
- **Lifetime is fixed at creation.** Each instance is given a lifetime when it is created, and it cannot be ended early or extended afterwards. It has two built-in values: its age in seconds and its progress from 0 to 1. A ring's patch shapes its size and fade from its progress. When progress reaches 1 the slot is released.
- **Capacity is the ceiling.** A pool cannot grow past its slots, so rapid input cannot create instances without bound.
- **A full pool recycles.** When a new instance is requested and no slot is free, the instance nearest the end of its life gives up its slot. When lifetimes are equal, that is the oldest. A new request is never dropped, so the latest input always gets a response.
- **Readable in bulk.** Because values sit in plain tables, a consumer can read all live instances of a patch at once, which suits drawing many similar elements in one pass.

The main patch of a rig is the same mechanism with a pool of one slot that never expires.

Releasing a slot when its lifetime is up is bookkeeping, not interpretation: the lifetime was decided outside the core, in advance. The core still never decides that something should exist.

## One step, start to finish

1. The sources write the current signal values, including any impulses.
2. Each node in each running instance is computed once, after the nodes it reads from. The main instance is computed before the short-lived instances that read from it.
3. Each property starts from its rest value (or its set input), adds its offsets, and is clamped or wrapped to its range.
4. Each property applies its limit and its response (direct or spring, including any pushes) to produce its final value.
5. The events module checks its rules and emits any events.
6. Slots whose lifetime is up are released.
7. Consumers read whichever node outputs they need, and request new instances for the next step.

> **As built:** one step today, `step(patch, state, inputs, dt)`:
>
> 1. Every node is evaluated once, in dependency order, properties included. Memoryless nodes compute from what they read; `age` and `latch` update their memory; a `group` switches phase on a trigger or when its phase is done, carries leftover time into the next phase, and evaluates the active phase.
> 2. Every `previous` node takes its new value, so during a step all of them read the step before.
> 3. Link contributions and property values (`wanted` before the rate limit, `values` after) are read into `State`.
>
> No events module or pools run. `isSettled(state)` tells a consumer when it can stop stepping; `resolve(patch, inputs)` steps with unlimited time to find where the patch comes to rest.

## Open decisions

1. **Are loops allowed?** A graph can connect back on itself. The usual answer is that a loop is only legal if it passes through a delay, so the node reads last step's value and the order of computation stays well defined.
   > **As built: decided.** Only through `previous`; any other loop is rejected when the patch is compiled.
2. **Does "channel" stay as a concept?** It is described above as a path, useful for authoring. It could also be dropped in favour of nodes and connections alone.
   > **As built:** unused so far; links do the authoring work.
3. **Where do event rules live?** They could be part of a rig's data alongside its patch, or registered in code by whoever uses the library.
   > **As built:** as plain data beside the patch, checked against it when loaded.
4. **May events feed back into the core?** An emitted event could re-enter the graph as an impulse on the next step.
5. **May instances drive shared values?** If so, each such connection needs a rule for reducing many values to one.
6. **Fixed or variable step?** Springs behave more predictably with a fixed step length; rendering happens at whatever rate the device manages.
   > **As built:** variable, one step per drawn frame, capped at 0.1 s. Groups, ramps and `limitRate` give the same result however time is sliced; loops through `previous` depend on the sequence of step lengths. No springs yet.

## Deferred

- **Ending an instance early, or extending its life.** A ring that lingers while input continues would need this. Fixed lifetimes come first.
- **Discrete states or modes** layered over continuous values. No rig needs them yet.
  > **As built:** needed earlier than expected. Envelope phases are discrete states, built as `group`. Component states (resting and engaged, returning to resting after absence) are the next proposed use, by exposing a group's phase as flags.
