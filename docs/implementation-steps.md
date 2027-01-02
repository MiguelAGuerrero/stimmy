# Build log: each step compared with the reference design

This is the record of how stimmy was built, one small step at a time, and how each step compared with the reference design in [modulation-core-concepts.md](modulation-core-concepts.md). The reference describes intent; this describes what exists, what was learned, and why it differs. Where the two disagree about what the code does, this file and the code win.

It is long, and nobody reads it through. Read this page, then find a step by its number or a word: `grep -n "^### Step"`. What is known of a subject is in the document [index.md](index.md) names for it.

## Where things stand

As of step 532.

- **The engine** (`src/`, TypeScript, no rendering, no dependency but Yoga): a patch of plain-data nodes, compiled, and stepped 120 times a second, with all memory in `State`. Over it, scenes as data: entities, arrangements of copies by formulas, motions, states as charts, rules, components with slots, emitters, and a beat.
- **The app** (`web/`, three.js with WebGPU or WebGL2, Vite; an installable page that works offline): it opens in a session, which leads through 84 built-in scenes. `?studio` opens the launcher, with the person's own scenes, and the editor: layers, one drawer of values, and sounds made, imported, marked and looped.
- **What the person makes** is kept on their device only: scenes, components, motions, formulas, state machines, drafts and settings in the browser's storage (`web/kept.ts`), sounds in IndexedDB. There is no account and no copy elsewhere but a scene exported as a file.
- **Not built**: channels (`channels-plan.md`), the phases editor (`docs/mockups/phases.html`), states that keep and play a bar (`bar-memory-plan.md`), and snapping a mapping to the beat (`mappings-plan.md`). Each step ends with what it left out.
- **Not tried**: most steps were checked on an emulated phone, not a real one; each says so.
- **Known to be too large**: `web/main.ts`, `attachFocus` in `web/ui/focus.ts` and `createClipEditor` in `web/ui/clip-editor.ts`, being taken apart a piece at a time under the browser tests (step 531).

## Decisions

| Decision | Chosen | Instead of | When |
|---|---|---|---|
| Rendering library | three.js (WebGPU, falling back to WebGL2) | Others surveyed | Step 2 |
| A change that arrives mid-transition | **Cut**: restart one ramp from the current value | Blend overlapping ramps, which needs a pool of tasks | Primitives rebuild |
| How behaviour is expressed | Plain-data primitive nodes; presets write them | Functions as nodes | Primitives rebuild |
| Breathing during a press | Keeps going | Fading out | Breathing (owner did not answer; revisit if it feels wrong) |
| Rate limiting | A node (`limitRate`); a property's `maxRate` compiles to it | A special stage after the graph | limitRate |
| Properties | Nodes, readable by name | A stage after the graph | Properties as nodes |
| Shape rendering model | Signed distance fields first; paths converted into distance functions | Paths first | Colour and units |
| Compound shapes (many shapes acting as one) | Deferred until needed | | Colour and units |
| Colour | OKLCH channels (`l`, `c`, `h`) plus alpha when needed; named colours converted from CSS hex | RGB channels | Colour and units |
| Units | CSS pixels | Device pixels, normalised 0 to 1 | Colour and units |
| Memory | Kept explicit, minimal and inside `State`; never in the environment | Replay from an input log | Self-contained state |
| History | Of **events** first: the last N event times; a payload per event later. A time series of states would be the same primitive triggered by a clock | Storing state over time first | Step 12 |
| First step toward spawning | A **pool** of separate, pre-made components (rings), woken by an event | Rings as parts of the circle's patch, which would be a composite component (still deferred) | Step 15 |
| Reading a component's state | A reference form, `"group=phase"`, that reads what `State` already holds | A new `phase` primitive; or copying the group's rule into a `compare` | Step 17 |
| Sources of input | A **patch** whose properties are named after the inputs it drives, stepped beside the main patch; merged with the hand by the larger value; open loop (does not read the engine); settings are its inputs, set by sliders | Sources built into the main patch; sources that react to the engine | Step 19 |
| How presets are organised | A library in `src/presets/`, by **how each works**: generators (time → value), detectors (values → flag), responses (flag → value over time); plus the phases groups are built from | By purpose (calming, discharge, energising); purpose may come later as tags on behaviours | Step 20 |
| A component's states (moods such as calm, excited) | **Described with the component**, not in the library: they say what this component is, not a general tool | A "states" category in the library | Step 21 |
| Behaviours | A **behaviour** is nodes plus the links that drive a component's properties (`src/behaviour.ts`), assigned with `compose`. Library behaviours (breathing) live in `src/`; a behaviour built on a component's own states (excitement) lives with the component | Typing a behaviour's links into the component's patch by hand | Step 22 |
| Changing a running component's patch | `carryState`: a node defined exactly the same in both patches keeps its memory; new nodes start fresh; removed ones are dropped | Restarting the component from scratch | Step 22 |
| Installable, offline app | A **PWA** written by hand: a manifest, icons and a small service worker in `web/public/`; no plugin | A Vite PWA plugin (a dependency and generated code to maintain) | Step 23 |
| How a component is seen by the scene | A declared **surface** (`exposes`): the properties a renderer reads and the events it announces. Components see each other **through events only**; a state change that matters outside is announced as an event | Other components reading its states and properties directly | Step 24 |
| Entities (step 26) | **Plain data**: a definition names its presets, phases, states and behaviours with their settings; `instantiate` builds it through a registry passed in (`LIBRARY`); *component* renamed *entity* | Functions that build the patch, as `circleWith` did | Step 26 |
| States as data | XState's and SCXML's words (`initial`, `states`, `on`), compiled into `group` | Writing `group` switches by hand; adopting XState (see [library-survey.md](library-survey.md)) | Step 26 |
| The scene (step 27) | **Plain data**: entities by name with their behaviours; stepped together, each on its own inputs; events tagged with their entity | The page holding one circle's patch and state | Step 27 |
| The UI (step 27) | A **scene editor**: gestures on the circle (a touch taps at once; held past about 0.25 s it also holds), an inspector for inputs and properties, a top toolbar opening bottom sheets | Buttons and sliders in a fixed panel | Step 27, owner |
| Sources and the selection (step 33) | **Wired to one entity**: each source drives the entity chosen in its panel, whatever is selected | Sources following the selection (step 32); sources as entities reached by routes, which act a step late | Step 33, owner |
| The patch view (step 34) | **Read-only and live first**, full screen from the toolbar: one box per named node, grouped under the behaviour that brought it, lines into properties, sources drawn as wires into inputs; a box opens to show its primitives. Editing later | Editing from the start; every primitive at once; a panel in the sheet | Step 33, owner |
| The editor's layout (after step 34) | **A conventional scene editor** after Unity and Unreal, with DAW ideas: docked panels on a desktop, tabs on a phone; Edit and Play modes; behaviours, sources and routes as components in the Inspector. Planned in [editor-plan.md](editor-plan.md) | Toolbar chips, a bottom sheet and a full-screen overlay | After step 34, owner |
| What the editor shows (after step 34) | **Preset instances as devices**, by kind (generator, detector, response, state machine), configured in a **device chain** dock; behaviours **renamed racks** (bundles of devices and links, in the code too); sources shown as **generators on an input**; numbers editable. See [editor-plan.md](editor-plan.md) | Behaviours and sources as Unity-style components | After step 34, owner |
| Branches | As `CLAUDE.md` says | | Deploy |

## The steps

Each entry lists what was built, then how it compared with the reference: **agrees**, **contradicts**, **unanticipated**, and the **correction** made to the reference.

### Step 1: link inputs to properties (`61be7f8`)

Built: a patch of properties (`rest`) and links (`from`, `to`, `scale`); `resolve` sums each property's links over its rest. No time.

- **Agrees:** properties as named numbers with a rest value; influences summed (the reference's *offset* input); the core has no idea what the numbers mean.
- **Contradicts:** the reference has signals as nodes with declared range and polarity. Inputs are just names looked up in a plain object, and a missing input counts as 0.
- **Correction:** signals are noted as plain named inputs; normalisation is not assumed.

### Step 2: draw one circle (`e04883f`, `410bdcd`)

Built: a page outside the library reads sliders, resolves the patch and draws a circle with three.js. Properties gained an optional `range`, clamped once after summing. A hold button feeds a `press` input.

- **Agrees:** the core does not render; the page is a consumer; range is a property's legal limits.
- **Contradicts:** the reference allows ranges that wrap around. Only clamping exists.
- **Unanticipated:** a tap was invisible, because without time a press shorter than a resolve shows nothing. This motivated time.

### Step 3: transitions over time, and a debug panel (`64a9ac6`, `3c3a9e4`)

Built: `step(patch, state, inputs, dt)`. A link could declare a transition (duration and curve); each change became a task whose delta arrived over time, overlapping tasks added. Properties gained `maxRate`, which no link can exceed. The page stepped once per frame, showed a debug panel, and later skipped idle frames.

- **Agrees:** steps in seconds, never frames; a generic rate limit assigned from outside (the reference's *limit*).
- **Contradicts:** the reference has a *smooth* operator as a node. Transitions lived on links as tasks.
- **Unanticipated:** overlapping tasks needed a pool and a cap per link; the page needed to know when it could stop drawing.

### Step 4: envelopes, anticipation and drop (`07999d1`)

Built: a link could declare an envelope (attack, decay, sustain, release) triggered by its own input; each phase starts from the current level, so a release cuts an attack (the drop). Overshooting curves (`backOut`, `elasticOut`). `isSettled`. The page's hold compresses and springs back; a tap button pulses. Taps shorter than a frame are latched for one step.

- **Agrees:** the reference's *change* operator (turning on and off) and *latch*.
- **Unanticipated:** the reference had no notion of **phases**, a value that is a function of time between events, with a sustain that holds. Tasks could not express sustain. This led to nodes.
- **Correction:** the deferred "discrete states or modes" turned out to be needed early, in the form of envelope phases.

### Step 5: the patch as a graph of nodes (`5db7043`)

Built: named nodes that links and other nodes read. An envelope became a **group** of phase nodes with switches (on, off, done); the group holds the state and hands its value to the next phase. `adsr` became a preset. Link shorthand still worked; all earlier tests passed unchanged.

- **Agrees:** the reference's core idea, a small graph of connected values where each node reads what it needs.
- **Unanticipated:** groups, a structural node whose phases are memoryless and whose state is held once by the group.

### Step 6: every kind rebuilt from primitives; transitions cut (`ed31924`)

Built: the primitive vocabulary (no memory, memory, structure). Gate, scale, transition and adsr became presets that write primitives. Loops became legal through `previous` only. A transition changed from blending overlapping tasks to **cutting**: one ramp, restarted from the current value on each change, which needs fixed memory and behaves like a follower under constant change. `resolve` now steps with unlimited time until settled.

- **Agrees:** open decision 1 (loops only through a delay) is answered the way the reference suggested. *Latch*, *compare*, *delay* (as `previous`) exist.
- **Contradicts:** the reference's three node kinds (signal, operator, property) collapse into one vocabulary of primitives. Its operator list is replaced: *smooth* is `transition` or `limitRate`; *clock* is `age`; *change* is `gate`.
- **Correction:** node kinds and operators are annotated with the primitives that replaced them.

### Step 7: breathing (`cfb0810`)

Built: the `wave` primitive (sine, triangle, square, saw); `oscillator`, a free-running cycle on the component's own lifetime clock; `wobble`, a phase that trembles on the phase's own age. The page breathes (radius and glow every 4.5 s) with no input, and trembles while held. `resolve` treats a wave with unlimited time as its average.

- **Agrees:** the reference's *clock* operator.
- **Unanticipated:** **three clocks** are distinct and all needed: the component's lifetime (free-running, like a synth LFO), a phase's age (restarted each time the phase is entered), and external events. Liveliness inherent to a component needs no input at all.

### Deploy (`b213516`)

Built: `main` branch; GitHub Pages workflow (type check, tests, build, publish) on every push to `main`. The build uses relative paths.

### Step 8: rate limiting as a node (`204496e`)

Built: `limitRate(id, x, rate, initial)`, a `previous` loop that moves at most `rate × dt` per step, reading `dt` from an `age` reset every step. It matches a property's `maxRate` value for value, and can limit a single link. An `age` reset every step now counts as settled. The node version reports settled one step after the property version, never earlier.

- **Unanticipated:** a rate limit needs no special stage; it is a loop of primitives.

### Step 9: properties are nodes (`7050a0b`)

Built: `compile` turns each property into nodes: rest plus each link's output (`add`), its range (`clamp`), its maximum rate (`limitRate`), ending in a node with the property's name. Other nodes and links read a property by name and see its final value in the same step. A property that drives itself must go through `previous`. Properties and nodes share one namespace. `maxRate` must be above 0.

- **Contradicts:** the reference's step order computes properties after all nodes, and its property is "a node that is a destination" that nothing reads. Properties are now ordinary nodes in dependency order, readable by anything.
- **Agrees:** the reference's guarantee that limits are declared on the property and nothing linked to it can exceed them; the declaration stays on the property, only its execution moved into the graph.
- **Unanticipated:** **derived states** (a state that depends on a configuration of properties) and **computed values** (one property depending on another) need nothing more than this. A property reading itself is the only loop risk, and it is caught at compile time.

### Step 10: CSS pixels, OKLCH colour, red when big (`84b98d8`)

Built: radius in CSS pixels (rest 80, range 20 to 160); one camera unit per CSS pixel; the shader as an explicit signed distance field. The fill colour is three properties in OKLCH, converted to linear RGB on the page, with chroma reduced when a colour is too vivid for the screen. `big = compare(radius > 115)` and a 0.3 s `transition` drive the three colour channels toward red, hue the short way (through purple).

- **Agrees:** "meaning-dependent mapping lives outside the core": colour conversion is in `web/colour.ts`, and the core sees three numbers.
- **Unanticipated:** colour is several properties; hue is circular, so a straight mix can go the long way round (solved by computing the short-way change, not by a new primitive); the set of properties a renderer accepts is enforced by nothing. A **schema** derived from the renderer's shape description is proposed, not built.

### Step 11: self-contained state (`b2b59a2`)

Built: a test that stepping depends only on its arguments, and that a state saved as JSON at any point continues exactly. Fixed a flaw: an `age` with no limit stored `Infinity`, which JSON turns into `null`.

- **Agrees:** the reference's patch as plain data; instances own their memory.
- **Correction:** the reference now states that all memory lives in `State`, which is plain data owned by the caller, and that the environment enters only as inputs and `dt`.

### Step 12: event history (this step)

Built: `history`, a memory node that keeps the times of the last `size` events (steps on which its trigger is non-zero), newest first, on the patch's own clock; its value is how many it holds. `recall` reads the seconds since one of them, counted like `age`, with an optional limit; an event that has not happened reads as the limit, or `NEVER` (a large finite number, so state still saves as JSON). `countWithin(id, history, size, seconds)` is a preset: how many recent events fall inside a span. On the page, taps less than 1.2 s apart build on each other: each recent tap beyond the first makes the pulse bigger, so a flurry turns the circle red.

- **Agrees:** the independent review ([live-events-assessment.md](live-events-assessment.md)) found that patterns over occurrences, such as tap rhythm, were not expressible in the core. They now are, as compositions: intervals are differences of recalls, a rate is a count within a span.
- **Contradicts:** the reference keeps the core to fixed per-node memory. History is a list, but a bounded one: its size is fixed in the patch, so memory stays explicit and finite.
- **Unanticipated:** the distinction between a history of **events** (causes, sparse) and a history of **states** (effects, a time series). Events come first because, when an effect follows reliably from its cause, the cause's history implies the effect's. A time series is needed when outcomes depend on many interacting influences. It would be the same primitive with a clock as its trigger.
- **Limits:** an event is stamped with its step's start time, so timing is quantised to the step (about 16 ms at 60 frames a second). Events carry no payload yet.

### Step 13: a simpler core (`f86e15a`)

An independent review aimed at fewer code lines from real operations, with every test passing unchanged. `src/` went from 738 to 728 code lines: one dependency sort shared by the patch's nodes and a phase's local nodes, shared helpers for repeated loops, dead code removed (an unused `clamp`, an unused alias, a group field never read). The core was already lean; the remaining readability cost is `compile` being one long function with group compilation nested in it.

### Step 14: an excited state from rhythm

Built, as a proof that event history can derive a state from a pattern: `steadyBeat` (in `web/rhythm.ts`, built only from primitives) is 1 while the last four taps are evenly spaced (each gap within 20% of their average, the beat between 0.2 and 1.5 s), and gives the average beat. `excitedState` is a group with phases calm, excited and settle. A **detection** is a tap that completes a steady bar of four; it enters `excited`, whose hue swings 60 degrees either way, one swing every two beats of the detected tempo. Excited ends **3 seconds after the last detection** (the owner's rule), and settle eases the hue back over 0.4 s. A tap that breaks the pattern does not extend it. `wobble`'s period may now be a reference, so a phase can oscillate at a tempo found at run time. The debug panel shows the component's state first: phase, whether the last four taps are steady, the beat, and seconds since the last detection.

- **Agrees:** the reference's division of work: the core computes the condition (a flag from compares over recalled ages); nothing in the core interprets it.
- **Unanticipated:** the first real **component state** (proposed earlier as "resting and engaged") arrived as a group whose switches are driven by a pattern over event history, with an absence timeout made from `age`. Rhythm stays out of the core: it is a page-level composition, so the core's vocabulary did not grow.
- **Limits:** taps are timed to the frame (about 16 ms at 60 frames a second), which is well inside the 20% tolerance at normal tempos. "4/4" here means four evenly spaced taps; accents and meter are not detected.

### Step 15: a pool of ring components

Built: `src/pool.ts`, the reference's pool in its simplest form. A pool holds a fixed number of instances of one patch, each its own `State`, made up front. `wake(pool, start)` claims a free instance, or recycles the one woken longest ago; it hands over starting values, which hold steady as inputs for the instance's whole life, and a `wake` input that is 1 on its first step only. Instances live for the pool's fixed lifetime, and only live ones are stepped. Waking reuses the instance's state, so the patch must restart itself on `wake`. `web/rings.ts` is the ring patch: on `wake` it latches its starting radius, then grows 120 px and fades over 1 s, then rests invisible. On the page, every tap (the circle's `tapGate.on`) wakes the next ring with the circle's radius; the shader draws all four ring slots as distance fields in the circle's colour; the debug panel lists the pool.

- **Agrees:** the reference's instances and pools: fixed capacity reserved up front, fixed lifetime set at waking, recycle the oldest when full, starting values that hold steady, stepping only live instances, and the core never deciding that something should appear (the page wakes a ring on an event).
- **Contradicts:** the reference's pool hands an instance built-in `age` and `progress` values. Here an instance measures its own life with a group's phase age, and the pool only counts lifetime to know when a slot is free.
- **Unanticipated:** with state reused, waking is an input the patch must respond to, not a reset by the pool. A ring reading the circle's value is done by the consumer passing it as a starting value, not by instances reading each other.
- **Limits:** the page reads the circle's `tapGate.on` directly; there is no events module yet. Ring slots are fixed at four in the shader. Every component is still centred: no position properties.

### Step 16: the events module

Built: `src/events.ts`. An **event rule** `{ name, when, carry }` names a node of the patch; after each step, every rule whose node is non-zero produces an event with its time and the carried values as they were at the end of that step (the event payload deferred in step 12). A **reaction** `{ on, wake }` wakes an instance of a named pool, with the event's values as its starting values. `checkEvents` checks every node and pool named, when the page loads. On the page, the hard-coded "if the tap flag is on, wake a ring" became data: `tap` (on `tapGate.on`, carrying the radius) wakes `rings`; `beat` (on `mood.detected`, carrying the tempo) has no reaction and is only reported. The debug panel lists the latest events and what each woke.

- **Agrees:** the reference's division of work: the core computes the condition, a rule declares that it matters, a reaction (the consumer's business) decides what it causes. Events are delivered at the step their flag is on, and can carry values from the core.
- **Contradicts:** the reference's rules fire on a value turning on or off. Here a rule fires on every step its node is non-zero; turning on and off are already flags in the graph (`gate`'s `.on` and `.off`), so the module needs no edge detection of its own. Rules live beside the patch as data, which answers open decision 3 for now.
- **Not yet:** passed-through events from streams (no sampling module); events feeding back into the core (open decision 4); reactions other than waking a pool.

### Step 17: a component's state as a reference; rings only while excited

Built: the reference `"group=phase"`, resolved when compiled to a new source kind that reads 1 while the group is in that phase, else 0. A misspelled group or phase is a compile error; anything that reads it is ordered after the group, so in the step a phase changes, readers already see the new phase. A name with `=` that names no node is still an input. On the page, `excitedTap = tapGate.on × "mood=excited"` is the event `excited tap`, and only that event wakes a ring. The tap that completes a steady bar wakes one, since the group has entered excited in that same step.

- **Agrees:** the core computes the condition (an AND as `multiply`), the event rule names it, the reaction acts. No logic moved into reactions.
- **Unanticipated:** reading state needed no new node and no new state, only a way to address what `State` already holds, the way `@age` and `@from` already read a group's state inside its phases. This closes the open item "a group's phase is not readable as a flag".

### Step 18: keyboard keys for the two buttons; diagram brought up to date

Built: on the page only, **F** holds "Hold to build" and **J** is "Tap to pulse". A key acts exactly like holding its button (a press shorter than a frame still counts for one step), key repeat is ignored, and both can be held at once, so simultaneous interactions can be tried on a desktop. Leaving the window lets go of both. The key letters show on the buttons except on touch screens. `docs/core-architecture-diagram.svg` now shows the events and pools layer, `history` and `recall`, `countWithin`, the `"group=phase"` reference, and the page's rhythm, rings and event rules.

- **Agrees:** inputs stay the consumer's business; the core sees the same `press` and `tap` inputs whatever produced them.

### Step 19: sources: a metronome and a holder

Built: the preset `cycle(id, {on, off})` in `src/graph.ts`: a level that is 1 for the first `on` seconds of every `on + off`, starting at 1, from a clock, a saw wave and two compares, so both lengths can be references (inputs) and change while it runs. It is never missed: `id.wrapped` is 1 on the step a new cycle begins, even when a step is longer than `on`, and the first step counts as one. Two source patches in `web/sources.ts`: the **metronome** (input `period`, a 0.08 s tap each period, property `tap`) and the **holder** (inputs `hold` and `release`, property `press`). On the page, a collapsible Sources section switches each on (starting it afresh) and sets its lengths. Each frame the page steps the sources that are on with the same `dt`, then gives the main patch the larger of hand and source for each input. The debug panel's SOURCES section shows each source's state, whether it is down or up and when that changes next; INPUTS shows the hand's and each source's share.

Checked on an emulated phone: the metronome alone at 1 s reached a steady 60 BPM, entered excited and woke rings; the holder held 2 s and let go 3 s, repeating.

- **Agrees:** the reference's sources are outside the core and the core never knows what a source is. A generated source is a patch, so its memory is in its own `State` and it repeats exactly for the same `dt`s.
- **Contradicts:** the reference puts every source behind streams and a sampling module. Sources here write input values directly; a stream shape is only needed once sources arrive at their own pace (the microphone).
- **Found:** since breathing was added (an oscillator whose clock never stops), the page never rests: `isSettled` is never true, so frames are never skipped. Not caused by sources; open below.

### Step 20: the preset library, filed by category

Built: every preset moved out of `src/graph.ts` and `web/rhythm.ts` into `src/presets/`, one file per category, with `index.ts` exporting them all:

| File | Takes in → gives out | Presets |
|---|---|---|
| `generators.ts` | only time → a moving value | `oscillator`, `cycle` |
| `detectors.ts` | values, inputs, history → a flag | `gate`, `countWithin`, `steadyBeat` |
| `responses.ts` | a flag or level → a value over time | `transition`, `limitRate`, `adsr` |
| `states.ts` | flags → a phase, read as `"group=phase"` | `excitedState`; the phases groups are made of: `hold`, `ramp`, `wobble` |

No behaviour changed: the same nodes with the same names, and all 111 tests pass. `web/rhythm.ts` is gone; rhythm detection and the excited state are library presets now. `scale` was a single `multiply` used only by the compiler and fitted no category, so the compiler writes that node itself. Presets import only types from `graph.ts`, so the compiler can use responses without an import loop. `graph.ts` is now the node types and the compiler (699 to 496 lines).

- **Agrees:** the reference's operators are a small fixed set, and everything familiar is a composition of them.
- **Unanticipated:** a source is a generator assigned to an input rather than a property. The categories say what a piece can connect to: a detector's flag can trigger a response or switch a state; a state can be read by anything.
- **Next:** behaviours: presets that return nodes *and* links, so breathing and excitement can be assigned to a component, with targets and amounts, rather than typed into the page's patch.

### Step 21: a component's states belong to the component

The owner's correction to step 20: states describe a component, so they are not part of the library. The circle's description moved out of the page into `web/circle.ts`: its properties, its behaviour nodes, its links and its own states (`excitedState`: calm, excited, settle). `web/main.ts` keeps the drawing and the wiring and imports `circlePatch`. The library keeps three categories (generators, detectors, responses) plus `phases.ts`: `hold`, `ramp` and `wobble`, the pieces any group is built from, which `adsr` uses and a component's states use too. No behaviour changed; all 111 tests pass.

- **Clarifies:** the library holds *how things work*; a component file holds *what this component is*. A detector such as `steadyBeat` is a tool; "excited when the beat is steady" is a fact about the circle.

### Step 22: behaviours: breathing and excitement, assignable

Built:

- `src/behaviour.ts`: a `Behaviour` is `{nodes, links}`; `drive(from, {property: amount})` writes its links; `compose(component, behaviours)` assigns them, and refuses a name used twice. The library's first behaviour, `breathing(id, {period, drives})`, is an oscillator plus its links.
- `carryState(from, state, to)` in `src/step.ts`: the state for a changed patch, continuing from the old one. A node whose definition is identical in both keeps its memory (compared as JSON); any other starts as in `createState`; time and property values carry over; the old state is untouched.
- `web/circle.ts`: `circleBase` (the circle with no behaviours), `CIRCLE_BEHAVIOURS` (`breathing`: radius 6.4, glow 0.12, every 4.5 s; `excitement`: the circle's mood driving `fill.h`, plus `excitedTap`), and `circleWith(names)`. Excitement stays with the circle because it is built on the circle's own states (step 21).
- The page assigns both at start. Checkboxes under "Behaviours assigned to the circle" switch each while it runs: the patch is rebuilt, state carried over, the events that depend on excitement (`beat`, `excited tap` and the rings' reaction) added or removed. The debug panel says when excitement is not assigned.

Checked on an emulated phone: with breathing off the radius holds at 80 and the page rests (no frames drawn); breathing back on while excited keeps the circle excited; with excitement off, taps still arrive but no ring wakes; on again, the metronome re-excites it within 5 s. 8 new tests.

- **Agrees:** the reference's patch is "a set of nodes and connections"; a behaviour is a smaller one, and composing them gives an ordinary patch.
- **Unanticipated:** a running component's patch can change. Memory is matched by node name and definition, which follows from memory living only in `State`, by name.
- **Not yet:** a behaviour's settings (breathing's period, excitement's depth) on the page; behaviours for press and tap; purpose tags on behaviours.

### Step 23: a progressive web app

Built, on the page only (the core is untouched):

- `web/public/manifest.webmanifest`: name, standalone display, portrait, dark theme, icons. `web/public/icons/`: the glowing blue disc on the dark background as SVG and 180, 192 and 512 px PNGs (the 512 also as the maskable icon; the disc sits well inside the safe zone).
- `web/public/sw.js`: on install it stores the page, the icons and every built file, read from Vite's build manifest (`npm run build` now writes `dist/asset-manifest.json`). The page comes from the network first, so a new deploy arrives whenever there is a connection, and from the store offline. Built files come from the store first: their names change with their content. After each page load from the network, built files that are no longer in the build are removed.
- `web/index.html`: the manifest, icons, theme colour and Apple's home-screen tags; `viewport-fit=cover`, with the panel and debug button kept clear of the notch and home bar by the safe-area insets.
- `web/main.ts` registers the worker in the built site only, not under `npm run dev`.

Checked with the build served under `/stimmy/` as on GitHub Pages: Chromium reports no installability errors and parses the manifest cleanly; the first visit stores all seven files; with the network off a reload renders and runs. A simulated new deploy (the bundle renamed) arrived on the next online visit, the old bundle was removed from the store, and the new one then ran offline.

- **Not yet:** an install prompt or button of our own (browsers offer their own); a notice that a new version has loaded; checked on a real iPhone and Android phone.

### Step 24: a component's surface, events only

Built:

- `src/component.ts`: a `Component` is `{patch, exposes}`, where `exposes` lists the **properties** a renderer reads and the **events** it announces (`{when, carry}`, by name). `assemble(component, behaviours)` composes the patch and adds the events each behaviour announces (a `Behaviour` may now carry `events`); an event announced twice is an error. `checkComponent` checks every exposed property and event against the patch. `eventRules` turns the surface into rules for the events module; `exposedValues` gives only the exposed properties.
- The circle (`web/circle.ts`) exposes `radius`, `glow`, `fill.l/c/h` and the event `tap`. Excitement announces `beat`, `excited tap`, and two new events for its mood: `excited` (on entering excited, carrying the tempo) and `calming` (on starting to settle), each a gate on `"mood=excited"` / `"mood=settle"`. `circleWith` returns a component.
- The page reads only the surface: the renderer draws from `exposedValues`, event rules come from `eventRules`, and the scene's reactions (`excited tap` wakes a ring) apply while the circle announces that event. The debug panel shows the surface, and labels its view of the mood as inside the circle, for debugging only.

Checked on an emulated phone, with the metronome: `excited` once, `calming` 3 s after the last steady tap, rings still woken by excited taps; with excitement unassigned the surface is `tap` alone. 7 new tests.

- **Agrees:** the reference's events module ("watches the core's state and emits named events") and its split: the component declares significance, the consumer decides what it causes.
- **Contradicts:** the reference lets instances read each other's values. Here nothing crosses between components but events and the values they carry, by the owner's choice.
- **Not yet:** a scene that holds several components and routes one's events to another's inputs; the rings with a surface of their own.

### Step 25: a standard directory structure

The owner asked for the engine to follow a standard directory structure before the scene system is built. Moves only; no behaviour changed and all 126 tests pass.

| Was | Now |
|---|---|
| `src/graph.ts`, `src/step.ts`, `src/link.ts` | `src/core/` |
| `src/presets/` | `src/library/presets/` |
| `breathing` in `src/behaviour.ts` | `src/library/behaviours/breathing.ts` |
| `src/behaviour.ts`, `src/component.ts`, `src/events.ts`, `src/pool.ts` | `src/scene/` |
| `web/circle.ts`, `web/rings.ts` | `web/entities/circle.ts`, `web/entities/ring.ts` |
| `web/sources.ts` | `web/sources/index.ts` |
| `web/colour.ts` | `web/render/colour.ts` |

Each folder of `src/` has an `index.ts` as its public entry. Code outside a folder imports only from that entry; `web/` and `test/` import from `src/core`, `src/library` and `src/scene`. One dependency runs against the layering, and is documented: the core's compiler expands link envelopes, transitions and `maxRate` with three library responses, while presets import only the core's types, so there is no loop at run time. Earlier steps name files by their old paths.

The scene system's plan, with the owner's decisions and the test of success, is in [scene-plan.md](scene-plan.md).

### Step 26: entities as plain data (scene plan step 1)

The first step of the [scene plan](scene-plan.md). Its test of success: the circle is an instance of the scene module's model and holds no code of its own.

Built:

- **`src/scene/entity.ts`** (was `component.ts`; *component* is renamed **entity**). An `EntityDefinition` is plain data: properties, nodes, links, the behaviours that can be assigned to it, and its surface. A node is written one of three ways:
  - a primitive (`{op: ...}`);
  - a named preset with its settings (`{preset: "gate", input: "press"}`);
  - states, in XState's words (`{initial, states: {calm: {phase: {phase: "hold", value: 0}, on: {"mood.detected": "excited"}}}}`), compiled into a `group`.
- **Behaviours** are named with their settings (`{behaviour: "breathing", id: "breath", ...}`) or written out with the entity (nodes, links, events).
- **`instantiate(definition, assigned, registry)`** builds an `Entity` (patch plus surface) with the chosen behaviours, in the order the definition lists them, and checks it.
  - An unknown name or setting is an error.
  - The scene module knows no preset by name; the registry is passed in.
- **`src/library/registry.ts`**: `LIBRARY`, the library's registry. It gives every preset, phase and behaviour a name, with the settings each accepts. `adsr` takes the envelope's fields, plus `sustainPhase` for a moving sustain.
- **`web/entities/circle.ts`** exports one object, `CIRCLE`, and a type. It has no functions and no imports beyond a type. `excitedState` and `circleWith` are gone. The red the circle turns is written as three numbers; a test checks that they still equal `colourChange(blue, #ff0000)`.
- **The page** instantiates `CIRCLE` with `LIBRARY` and rebuilds it the same way when a behaviour is switched.

Checks:
- 7 new tests (133 in all): the definition survives a JSON round trip, and the circle built from the JSON copy equals the one built from the definition; `circle.ts` has no `function`, `=>` or `class`; the colour numbers; names and settings refused; states compiled to a group.
- The new circle and the old one were stepped side by side for 3000 steps of taps, holds and loudness: every value matched exactly. Only the mood's definition differs: its switches are now written one per state.
- On an emulated phone: breathing, the metronome reaching excited, behaviours switched on and off while running, rings and events as before, no errors.

- **Agrees:** the reference design's "behaviour as plain data", now true of a whole entity and not only its patch.
- **Contradicts:** nothing. States add a vocabulary over `group`; the core is unchanged.
- **Not yet:**
  - the ring and the sources are still patches written in code (the ring becomes a template in plan step 3);
  - XState's `after` (a timed switch) is not supported: the mood still measures its own lapse with an `age` and a gate;
  - settings are checked by name, not by type; a wrong kind of value is caught when the patch compiles.

### Step 27: the scene as data, stepping (scene plan step 2)

Built:

- **`src/scene/scene.ts`.** A `SceneDefinition` is plain data: entities by name, each with its definition and the behaviours it starts with. `createScene(definition, registry)` instantiates each entity with its own state.
- **`stepScene(scene, inputs, dt)`** steps every entity on its own inputs (`inputs[name]`), in the order listed, then collects every entity's events, each tagged with the entity that announced it. No entity reads another during a step, so the order never changes the result (tested).
- **`assignBehaviours(scene, name, behaviours)`** rebuilds one entity with `carryState`.
- **`isSceneSettled`** is true when every entity rests.
- **A frame's phases are fixed and written down** in scene.ts: sources (the page), step, events, react (the page), render (the page).
- **`web/scene.ts`** holds the page's scene, with the circle its one entity.
- **The page runs the scene.** The hand and the sources feed the circle's inputs; the rings' pool and its reaction are still the page's. three.js's own scene object is renamed `stage` in main.ts, to keep the names apart.

Checks:
- 6 new tests (139 in all): the scene survives a JSON round trip; an entity in a scene runs exactly as it does alone; two circles each step on their own inputs, and events name their entity; listing order changes nothing; behaviours change while running; rest.
- On an emulated phone the page is unchanged: breathing, the metronome reaching excited, behaviours switched while running, excited taps waking rings, no errors.

- **Agrees:** the plan's decisions 2 and 5. Events are collected after every entity has stepped, and sources stay at the scene's edge.
- **Not yet:**
  - routes: an event's reaction acting on another entity's inputs, delivered next step; pools as templates in the scene;
  - the tree of entities and their positions.

The owner set where the UI is going: a scene editor. Gestures on the circle replace the buttons, an inspector holds the sliders and the circle's properties, and a top toolbar opens bottom sheets. This is now step 3 of the [scene plan](scene-plan.md), decisions 12 to 16.

### Step 28: the editor UI (scene plan step 3)

Built, as the owner chose (decisions 12 to 16 in the [scene plan](scene-plan.md)):

- **Gestures** (`web/ui/gestures.ts`) replace the two buttons. A touch on the circle taps it at once; still down after 0.25 s, the tap ends and a hold begins. Each finger is separate, so one can hold while another taps. The circle can be touched up to 12 px past its edge, and is never smaller than a 44 px target.
- **The hand** (`web/ui/hand.ts`) records what fingers and keys hold, per entity and input. Each finger or key is an owner, and a hold too short to span a frame still reads once. F and J hold and tap the selected entity, but not while a number field has focus.
- **The toolbar** (`web/ui/toolbar.ts`) is a slim top bar: the selected entity's name, then Inspector, Behaviours, Sources and Debug. Each opens its panel in one sheet at the bottom; the same button, the close button or Escape closes it.
- **The scene stays visible.** While a sheet is open, its centre moves to the middle of the space above the sheet, and the sheet is at most half the screen. The touch test moves with it.
- **The inspector** (`web/ui/inspector.ts`) shows two things:
  - a slider for every input on the selected entity's surface that is not a gesture, over its declared range;
  - every property's value now, with its rest value and range as fields. A change edits the definition, which the scene rebuilds while it runs (`replaceEntity`, with `carryState`); a range whose minimum is not below its maximum is refused and marked. A reset button returns to the original definition.
- **The behaviours panel** (`web/ui/behaviours.ts`) is built from the definition: each behaviour with its `about` line and a switch.
- **The engine:**
  - a surface may declare `inputs` (name to range), checked not to clash with a node;
  - a behaviour may carry `about`, which is not a setting;
  - `replaceEntity(scene, name, {definition?, behaviours?})`, with `assignBehaviours` now built on it.
- The circle declares its inputs, `loudness`, `charge`, `tap` and `press`, each 0 to 1.

Checks:
- 5 new tests (144 in all): the hand's owners and its one-frame latch; a definition edited while running keeps the mood and rests at the new value; declared inputs.
- On an emulated phone, with real touch events:
  - a quick touch taps, a long touch holds (press 1, tap 0), and a touch away from the circle does nothing;
  - setting rest radius to 110 grows the circle, a minimum of 500 is refused, and reset restores 80;
  - loudness 0.8 swells it; switching off breathing works; the metronome excites it;
  - Escape closes the sheet; no errors.

- **Agrees:** the plan's decisions 12 to 16, with one judgment of mine. Touching the circle does not open the inspector, because every tap would then cover the scene. A touch selects the entity, and the Inspector button opens the panel for whatever is selected. With one entity, the selection is always the circle.
- **Not yet:**
  - edits are lost on reload (nothing is saved);
  - colour is edited as three OKLCH numbers, not with a colour picker;
  - the sources still feed the circle alone.

### Step 29: routes, templates and `ended` (scene plan step 4)

Built:

- **`src/scene/routes.ts`.** A route is plain data: it listens for one event of one entity, or of any instance of one template, and does one thing:
  - `spawn`: wake an instance of a template, with the event's carried values as its starting inputs, held for its life;
  - `give`: give an entity an input (a number, or a value the event carries) for one step.
  Both take effect on the **next** step (decision 2). A spawned instance first steps then, and a given input is read then, with the larger of it and the entity's own input winning.
- **Templates.** A scene definition may hold `templates` (an entity definition with its pool `size` and `life`) and `routes`. Every live instance announces **`ended`** on the step its life is up (decision 9), and a route can listen for it.
- **`stepScene`** returns `{events, routed}`. The scene keeps its own clock and stamps every event with it. It is at rest only when no input is waiting and no instance is live.
- **Checked when the scene is made:** a route's source exists, it could announce that event (with any of its behaviours assigned), the template exists, and the entity it gives to exists and takes that input.
- **Reactions are gone.** `Reaction` and `react` are replaced by routes, and `checkEvents` checks rules only.
- **The ring** (`web/entities/ring.ts`) is now a plain-data entity, `RING`, used as the scene's `ring` template (4 instances, 1 s). `web/scene.ts` routes the circle's `excited tap` to spawn a ring.
- **The page** reads rings through their surface. The debug log shows who announced each event (`circle`, `ring 2`) and what its routes did.
- **A resize that changes nothing** (same size, same centre) no longer asks for a redraw.

Checks:
- 6 new tests (147 in all): a spawn carries values and steps next; `ended`, with a route on it closing a loop through the circle; a give route for one step only, with a carried value; route errors; no rest while an instance is live.
- On an emulated phone: the metronome excites the circle, excited taps spawn rings, rings end about a second later, and with everything off the page stops drawing; no errors.

- **Agrees:** decisions 2 and 9, and the reference design's events module, which watches state and emits events for consumers.
- **Not yet:** a route that changes an entity's behaviours or definition; routes edited from the editor.

### Step 30: hierarchy and positions (scene plan step 5)

Built:

- **Every entity has a `position`** (`x`, `y`, CSS pixels, y down; decision 8) and may name a **`parent`**, written on the child (decision 1). It is placed relative to its parent, or to the scene's origin.
- **When a scene is made,** every parent is checked to be an entity, and no entity may be its own ancestor.
- **A template has a position too,** relative to the entity whose event spawned each instance: an instance's parent is its spawner (or, for an event of another instance, that instance's parent). Rings follow the circle.
- **A new phase, *place*,** runs after routing in every step: `scene.placed` holds every entity's position in the scene, and each template's `placed` holds its instances'. **`moveEntity(scene, name, position)`** moves an entity, and its children with it, at once.
- **The page:**
  - the shader draws the circle and each ring at their placed positions (the scene's y down, the camera's up);
  - the touch test uses the circle's placed position;
  - the inspector edits x and y.

Checks:
- 3 new tests (150 in all): parents and grandparents, moving with children; parent errors and cycles; a spawned ring placed and following its spawner.
- On an emulated phone: the circle moved to (-80, -60) through the inspector draws there, its rings spread from there, a touch on it taps, and a touch on its old place does not; no errors.

- **Agrees:** decisions 1, 3 and 8; the survey's `ChildOf` idea of storing the parent on the child.
- **Not yet:**
  - positions are not properties, so links cannot move an entity;
  - children ending with their parent does not apply yet, because entities never end;
  - the shader still draws one circle and four ring slots (scene plan step 6).

### Step 31: rendering per entity (scene plan step 6)

Built:

- **`web/render/shapes.ts`**, a shape registry. Each shape lists the properties it draws from and makes the three.js meshes for one entity:
  - `disc`: a filled circle with a soft edge, and a halo of glow;
  - `ring`: a 2 px glowing outline faded by alpha.
  Each is a signed distance field on a square just large enough for it, moved to where its entity is placed.
- **Layers keep the old single shader's look.** Glows and rings add light, and a disc's body is laid over them with its edge's coverage, which is the same sum the old shader computed.
- **`web/render/draw.ts`, `drawScene(stage)`,** keeps one shape per entity and per template instance, made the first time it is drawn. Each frame it gives every shape its entity's exposed values and placed position, and shows an instance only while it is live. The renderer no longer limits the number of rings: the template's size does.
- **An entity's definition names its shape** (`shape: "disc"`). The engine does not read it, and the renderer checks the entity exposes every property the shape draws.
- **A ring's colour now comes from the event that spawns it.** The circle's `excited tap` carries `l`, `c` and `h`, and the ring takes them as inputs that drive its own `fill.*` properties, so a ring keeps the colour the circle had when it was sent out. The old shader drew rings in the circle's live colour.
- **`main.ts` loses its shader** (the one 8000 px square, the uniforms and the four fixed ring slots) and calls `drawing.sync(world)`.

Checks:
- 150 tests pass.
- On an emulated phone: the circle at rest, moved, excited by the metronome with rings spreading from it in its colour; gestures, the inspector, Escape; no errors.
- One screenshot taken just after a sheet closed showed a strip in the page's background colour along the bottom, and it did not recur. It may be a frame drawn between the sheet closing and the redraw; it is listed for the fix pass. *Later:* the step 31 review found the cause. The canvas was transparent outside each shape's square, and black inside it, so the squares showed against the page's background. Fixed after step 32: the renderer is opaque and clears to black.

- **Agrees:** the plan's per-entity rendering, and the research's mesh-per-actor model.
- **Not yet:** shapes are not data (a renderer registry in code); no draw order between entities beyond the three layers.

### Step 32: the second circle (scene plan step 7)

Built:

- **`web/entities/small.ts`, the small circle:** the circle's definition with a radius of 36 px (range 10 to 80). It is plain data: a spread of `CIRCLE` with one property replaced.
- **In the scene (`web/scene.ts`)** it is a child of the circle, placed at (110, -150) from it, with breathing only. A second route gives it a tap when the circle announces `excited`: `{ from: "circle", on: "excited", give: { to: "small", input: "tap", value: 1 } }`. The two circles see each other only through that route.
- **The page acts on whichever entity is selected.** A touch selects the entity it lands on (the nearest centre wins where they overlap) and taps it. The inspector, the behaviours panel, the keys, the sources and the debug panel follow the selection, and the toolbar shows its name. Every entity's sliders and gestures are read each frame; `stepScene` gets every entity's inputs.

Checks:
- 151 tests pass. A new one shows four steady taps on the circle make the small one pulse (more than 15 px), and the same taps without the route leave it breathing only.
- On an emulated phone: both circles drawn, the small one breathing; the metronome excites the circle; touching the small circle selects it, and its inspector shows its own values (rest 36); touching the circle selects it back; touching empty space changes nothing; no errors.

- **Agrees:** the plan's test of success: two entities that see each other only through events, and a definition that is data built on another.
- **Not yet:** no mark on screen shows which entity is selected, except its name in the toolbar. The sources drive the selected entity, so they move with the selection. With a sheet open the scene still centres on its origin, so the small circle can sit under the toolbar (found by the step 30 review).

### Step 33: sources wired to one entity

The owner found that the sources followed the selection: selecting the small circle moved the metronome onto it, with nothing to say so (review finding 32.3). A source is a patch like an entity's, so it should be wired to one, as the patch view (step 34) will draw it.

Built:

- **Each source has a target**, chosen under it in the Sources panel from the entities that read the input it drives. It drives that entity whatever is selected, and the choice can change while it runs: the source keeps its state and the old entity stops receiving.
- The debug panel names each source's target (`metronome  circle.tap`), and lists a source under INPUTS only for the entity it drives.

Checks:
- 151 tests pass.
- On an emulated phone: with the metronome on the circle, selecting the small circle leaves the metronome on the circle, which stays excited. Choosing the small circle as its target moves the taps to it. No errors.

- **Agrees:** a source is a patch beside the entities (step 19), now wired to one entity's input.
- **Not yet:** sources are not part of the scene's data; their targets live in the page.

### Step 34: the patch view

The owner asked for a patch editor view: behaviours and sources are patches, and the editor gave no picture of what feeds what. They chose (step 33's decisions) a read-only, live view first, full screen, with one box per named node grouped by behaviour.

Built:

- **`web/ui/patch-graph.ts`, `patchGraph(name, live, registry, sources)`:** a pure function from a running entity to boxes and wires, laid out in columns.
  - **Boxes:**
    - sources wired to the entity;
    - its inputs;
    - one box per *named* node: a key of the definition's `nodes`, or of an own behaviour's, or the top-level names a library behaviour builds;
    - its properties.
  - **Parts:** every compiled node is a part of exactly one box. The primitives a preset or state machine expands into belong to the node box with the longest matching dotted name. The nodes that sum a property's links, clamp it to its range and limit its rate belong to the property's box, along with the link shorthand's `link N` nodes.
  - **Groups:** each node box belongs to the entity or to the behaviour that brought it, read from the definition. Each link is grouped the same way, by its position in the composed patch.
  - **Wires:** a wire runs from what a node reads to the box it is part of, read from the compiled program (each node's sources, and a group's phases and switches). A wire that reads a property, goes through `previous`, or runs against evaluation order is a loop.
  - **Columns:** sources, then inputs, then node boxes by their longest forward path from the inputs, then properties.
- **`web/ui/patch-view.ts`, `renderPatchView`:** draws the graph as HTML boxes over an SVG of wires.
  - Each group is a dashed band in its colour.
  - Each box shows its name, what it is (its preset, `states`, or its op) and its value now; a state machine shows its phase.
  - A wire lights while it carries a value that is not zero; a loop is dashed. (Review finding 34.H1 found that a node with phases, such as an adsr or a mood, reported its phase name in place of its number, so its wires were always lit. Fixed after step 34: wires light from the number, and the box shows its phase beside it, as in `0.00 idle`.)
  - Touching a box lists its parts with their ops and live values.
  - **Fit** scales the picture down to the screen's width, but no smaller than 35%.
- **In the page:**
  - A **Patch** button in the toolbar opens the view for the selected entity. It covers the scene, which keeps running underneath; × or Escape closes it.
  - Opening a sheet closes it. Selecting another entity, rebuilding one, or rewiring a source redraws it.
  - The toolbar now scrolls sideways to reach the fifth button on a phone (part of finding 28.2). Nothing shows that it scrolls, so on a 390 px phone the Patch button starts off screen (review finding 34.H2).
- **Sources keep their target as data** (`target`, review finding 33.M2), not only in their `<select>`; the patch view reads it.

Checks:
- 156 tests pass. The 5 new ones check that every compiled node is in one box, the groups, the wires and their groups, the loops, the column order, and the small circle's patch.
- On an emulated phone and a desktop: the circle's patch shows 34 boxes in three bands; with the metronome on, the wires from tap through tapGate, pulse and the mood light up; touching pulse lists its one primitive, an adsr group in its current phase. The small circle's patch shows its own nodes and breathing. No errors.

- **Agrees:** the reference design's patch is a graph of nodes and links; this draws it.
- **Not yet:** read-only. The fit is a zoom of the whole page, not pan and pinch. Group nodes show their phase, but not the phases' own nodes. Wires do not say how much a link scales. Templates' patches (the ring) cannot be opened.

### Step 35: behaviours renamed racks (editor plan, slice 0)

The owner found the editor treated breathing, excitement and the metronome as things of their own, when each is presets plus links (see [editor-plan.md](editor-plan.md), "What things are"). A behaviour is now called a **rack**, a bundle of devices and links assigned and removed as one, in the code as in the editor.

Built: a rename only.
- `src/scene/behaviour.ts` is `rack.ts`; `Behaviour`, `BehaviourUse` and `BehaviourDefinition` are `Rack`, `RackUse` and `RackDefinition`.
- `src/library/behaviours/` is `racks/`, and the registry's `behaviours` is `racks`.
- An entity definition's `behaviours` is `racks`, and a library rack is used as `{ rack: "breathing", ... }`.
- A placement's and a live entity's `behaviours` are `racks`; `assignBehaviours` is `assignRacks`.
- The page's Behaviours panel is the Racks panel (`web/ui/racks.ts`), until the device chain replaces it.
- The steps above keep the word they were written with.

Checks: 156 tests pass unchanged apart from names; typecheck and build pass; on an emulated phone the Racks panel switches breathing off and on. No errors.

### Step 36: the editor's shell (editor plan, slice 1)

The first slice of [editor-plan.md](editor-plan.md): panels where a Unity, Unreal or DAW user looks for them, in place of the toolbar's chips and the sheet.

Built:
- **`web/ui/shell.ts`, `attachShell(root, mode, onChange)`:** shows and hides the panels and tells the page when what shows changes. `showing(panel)` says whether a panel is on screen; `covering()` gives the part of the scene a drawer covers.
  - **Desktop (800 px and wider):** a top bar; the Hierarchy on the left; the Scene view in the centre with the Graph as a second tab; the Inspector on the right, full height; a bottom dock with Devices and Console tabs. Dragging the edge of the Hierarchy, the Inspector or the dock resizes it.
  - **Phone:** a top bar, the Scene view, and a tab bar of Hierarchy, Inspector, Devices, Graph and Console. A tab opens its panel as a drawer over the lower half of the scene; the same tab or Escape closes it. The Graph covers the whole scene view, with a × to close it.
  - **Edit and Play:** the top bar's button switches. Play shows the scene alone, with a faint Edit button in the top right. The installed app opens in Play; the site opens in Edit (the plan's open question 2, as recommended).
- **The panels, for now:**
  - **Hierarchy** (`web/ui/hierarchy.ts`): one row per entity, the selected one marked; a touch on a row selects it. The tree, meters and template instances are slice 2.
  - **Inspector:** the existing inspector, unchanged.
  - **Devices:** the Racks panel and the Sources panel side by side, until the device chain (slice 4) replaces both.
  - **Console:** the debug panel, until the Timeline and the Console proper (slice 6).
  - **Graph:** step 34's patch view, unchanged apart from where it sits.
- **The scene view is its own panel.** The canvas fills it, not the window, and the scene's origin is the middle of the part no drawer covers, moved if need be so the selected entity stays in view (findings 30.1 and 32.1). The camera's left and right edges are no longer symmetric about the origin.
- **The toolbar (`web/ui/toolbar.ts`) and the sheet are gone,** and with them the toolbar's overflow (findings 28.2 and 34.H2).
- Every panel is built when the selection changes, whether it shows or not; only the ones showing are kept live each frame. The Graph is drawn only while it shows.

Checks: typecheck, 156 tests and the build pass. On an emulated phone: each tab opens its drawer with the scene above it; selecting the small circle from the Hierarchy moves the camera so it shows above the drawer; touching the circle above an open drawer selects it; the Graph and the Console fill and update; Play shows only the scene and a faint Edit. On a 1280 × 800 desktop: the docked layout, the Graph tab with the Console below it, and a dragged split widens the Inspector. No errors.

- **Agrees:** the plan's layout, in both forms, and Play as the experience.
- **Not yet:** the transport, clock, tempo and frame meter in the top bar (slice 5); the Timeline and Project tabs (slice 6); a selection outline and move gizmo in the scene view. Split sizes are not remembered between visits. With the circle selected and a drawer open, the small circle can be above the visible part.

### Step 37: the Hierarchy (editor plan, slice 2)

Built:
- **`web/ui/hierarchy.ts`, `renderHierarchy`:** the scene's entities as a tree, each child under the entity it belongs to (circle › small circle).
  - **A row:** the entity's shape as a glyph (● a disc, ○ a ring) in its fill colour now; its label; a **meter** of how far it is from rest; and an **eye**.
  - **The meter** (`activity`): the largest distance from rest among its ranged exposed properties, each over its range, 0 to 1. Read from its surface and its definition, as the renderer reads it.
  - **Templates under their spawner:** under an entity, each template its routes spawn has a row, with how many of its instances that entity has live, of how many it can have ("ring 1 of 4"), and a meter of the same. A template row is not selectable.
  - **Selection both ways:** a touch on a row selects the entity, and selecting one in the scene marks its row.
  - **The eye** hides an entity, and everything under it, from the scene view while editing. It still runs and still announces events; it cannot be touched in the scene; Play shows it.
  - Its meters and colours are kept live each frame only while it shows, and only write to the page when a bar would visibly move.
- **Labels** (the plan's open question 1, finding 32.5): a placement and a template can carry a `label`, what the editor calls them; the small circle's is "small circle". A live entity and a live template keep it, through rebuilds and moves. The Hierarchy and the top bar show it; the scene's names are unchanged.
- **`drawScene(...).sync(scene, shown)`:** an entity `shown` refuses is not drawn, nor are the template instances it spawned.

Checks: typecheck, 158 tests and the build pass. The 2 new tests check that a label survives a rebuild and a move, and that the meter is 0 at rest and between 0 and 1 after a tap. On a 1280 × 800 desktop, after nine steady taps on J: the circle's row turns pink with it, "ring 1 of 4" under it, and the eye hides the circle and the small circle together. On an emulated phone, selecting the small circle from the Hierarchy names it "small circle" in the top bar. No errors.

- **Agrees:** the plan's Hierarchy, apart from what is below.
- **Not yet:** rows cannot be dragged to change a parent, and nothing can be added or removed. The Inspector still shows the scene's name, not the label (slice 3).

### Step 38: the Inspector (editor plan, slice 3)

Built: `web/ui/inspector.ts`, rewritten.
- **Header:** the entity's label, its shape, its name in the scene when that differs, and what it belongs to ("disc · “small” in the scene · in circle").
- **Transform:** the position fields, as before.
- **Properties as modulation bars** (after Bitwig). One row per property:
  - the property's range as a track, a mark at rest, and the value as a white marker;
  - a coloured segment for what each link adds now, in its group's colour (the entity's own, or a rack's, the same colours as the Graph). Positive contributions stack rightwards from rest, negative ones leftwards;
  - a legend: a chip per link naming what drives it and its contribution now ("pulse +12.0", "breath +2.75"), faint while it adds nothing;
  - a property with no range (hue) gets the legend but no bar.
  - Opening a row shows its rest, min and max as fields; an edit rebuilds the entity from its definition, as before.
  - The contributions come from `State.links`. **`modulations(name, live, registry)`** in `web/ui/patch-graph.ts` says which group brought each link; the Graph and the Inspector share it, and the group colours (`GROUP_COLOURS`).
- **Inputs:** a slider for each input not given by gesture, and a **pad** for tap and press. Holding a pad holds the input, by pointer or by Space or Enter, so an entity can be driven from the Inspector while its bars are watched. A generator on an input is named beside it ("tap ← metronome on").
- **Events:** the routes this entity starts, read-only: "excited tap → spawn ring", "excited → small circle.tap = 1".
- **The editor keeps its place** (part of finding 28.1). A rebuild of the same entity keeps the focused field, the open rows and the scroll position, and an edit rebuilds only after Tab has moved focus. Selecting another entity starts at the top.
- The Inspector and the Racks panel use the entity's label (finding 37.L4). Switching a source or its target refreshes the panels, so the generator beside an input stays true. A pad held while the panels rebuild is let go.

Checks: typecheck, 158 tests and the build pass. On a 1280 × 800 desktop: five taps on the tap pad excite the circle; the radius legend lists loudness, charge, buildAndSpring, pulse, burst and breath, with breath lit; the hue lists redness and mood; editing radius's rest and pressing Tab leaves focus on its min field with the row still open; the events list both routes; turning the metronome on reads "tap ← metronome on". On an emulated phone, holding the press pad of the small circle shrinks it. No errors.

- **Agrees:** the plan's Inspector, apart from what is below.
- **Not yet:** the header's enable box (the engine has no way to switch an entity off). The bar's segments are where each link's contribution would put the value before clamping and rate limiting, so they can run past the marker. Events are read-only.

### Step 39: the device chain (editor plan, slice 4)

The owner's point (step 35): breathing and the metronome are presets, not things of their own, and there was no view of how the presets are configured. The Devices tab is now that view.

Built:
- **The registry says what kind each preset is** (`kind` on a registry entry: generator, detector or response, the folder it is filed in). A library rack built of one preset says the same (breathing is a generator).
- **`web/ui/devices.ts`, `deviceChain(name, definition, assigned, registry)`:** pure, from the definition (data) alone.
  - **Frames:** the entity's own devices, then each rack its definition offers, assigned or not, marked its own or the library's.
  - **A device per node the definition names:** its kind (generator, detector, response, state machine, or a plain primitive such as `history` or `multiply`); its preset, op or `states`; what it reads; every number written in it, as a setting (`attack.duration`, `excited.depth`); its outputs, the links it feeds with their amounts; and the devices that read it. A state machine lists its states. A library rack is one device, with the rack's settings (breathing's period) and its drives as outputs.
  - **The inputs**, each with what it drives and what reads it.
  - **Every number carries its path in the definition.** `setAt(definition, path, value)` gives a new definition, sharing the rest.
- **`web/ui/device-chain.ts`, `renderDeviceChain`:** the Devices tab.
  - Chips at the top jump to a frame; the frames run left to right and scroll sideways, a frame to the width of a phone.
  - **The Inputs frame:** each input, its outputs and its value now, with the generators that can drive it: the metronome under tap, the holder under press, each with a switch and its settings. Switching one on wires it to the selected entity. One on elsewhere says so ("on, driving small circle").
  - **A rack's frame** has a switch that assigns or unassigns it; an unassigned rack's devices are shown dimmed, and can still be edited.
  - **A card:** the device's name, its kind as a coloured tag, its value now, its preset and what it reads, a field per setting, its outputs with their amounts, and what reads it. A state machine lights its current state.
  - **Editing:** a number is typed, or dragged sideways on its name. A setting or an amount goes to the page as a path; the page sets it in the definition and rebuilds the entity, as the Inspector's edits do. An edit the entity cannot be built with is refused, and the field says why (a flurry asking 5 taps of a history of 4). A generator's settings apply at once.
  - Like the Inspector, a rebuild keeps the focused field and the scroll (`web/ui/place.ts`, `keepPlace`).
- **The Racks and Sources panels are gone** (`web/ui/racks.ts` and the sliders in the page). A source is now plain data in the page: its settings with their limits, its target and its state.
- **`rebuild(name, change)`** names the entity it rebuilds, and the Inspector moves the entity it was built for. An edit committed as the selection moves goes to the entity it was made on (review finding 38.H1, found in step 38's Inspector, and the same path the chain uses).
- An edit to a library rack's setting changes this entity's definition only (the plan's open question 4, as recommended).

Checks: typecheck, 162 tests and the build pass. The 4 new tests check the frames, the kinds, reads, settings and states of the circle's devices, their outputs and readers, and that every path sets its number (one edit of all of them is refused when built). On a 1280 × 800 desktop: four frames and 27 cards; the metronome's switch wires it to the circle and the Inspector reads "tap ← metronome on"; pulse's radius amount set to 60 holds, with focus moved on by Tab; flurry's size set to 5 is refused with its reason; breathing's switch dims its frame; dragging breathing's period 40 px sets it to 6.3. Typing a rest for the circle and then choosing the small circle leaves the small circle unchanged. On an emulated phone, the excitement chip brings its frame into view. No errors.

- **Agrees:** the plan's device chain.
- **Not yet:** a preset's defaults are not shown, only what the definition writes (steadyBeat's tolerance). Dials are fields with a drag, not knobs. "+ N more" folding. A setting's own limits (a preset says none). Devices cannot be added, removed or rewired. The steps above keep the panels they were written with.

### Step 40: the transport (editor plan, slice 5)

Built: `web/ui/transport.ts`, in the top bar.
- **Pause and play.** Paused, the scene's time stops: nothing steps, and the hand is not read, so a touch or key waits until play. The picture is still redrawn when something else changes it (a hide, a resize).
- **Step.** While paused, each press runs one step of a sixtieth of a second (`STEP`), with the inputs as they are.
- **The clock:** the scene's time, as minutes, seconds and tenths (`clock`).
- **The tempo:** the metronome's tempo in beats a minute, and what it drives ("→ circle", or "metronome off"). Typing a tempo sets the metronome's period, within its limits; the device chain's period and the tempo follow each other.
- **The frame-time meter:** the time between frames, and the time spent stepping, written four times a second at most.
- **Play mode is never paused:** entering it plays. The mode button now reads "Play mode", so it is not taken for the transport's ▶.
- On a phone the top bar keeps pause, step and the clock; the tempo and the meter are desktop only.

Checks: typecheck, 163 tests and the build pass; the new test checks the clock's format. On a 1280 × 800 desktop: the clock runs; paused, it holds for 0.8 s; six steps move it by a tenth of a second; a tempo of 120 sets the metronome's period to 0.5 in the device chain; switching the metronome on reads "→ circle"; entering Play mode unpauses. On an emulated phone the top bar fits Play mode, the name, pause, step and the clock. No errors.

- **Agrees:** the plan's transport.
- **Not yet:** keys for pause and step; a tap tempo. The meter does not show the time spent drawing.

### Step 41: the rest of the bottom dock (editor plan, slice 6)

Built: the bottom dock's tabs are now Devices, Timeline, Console and Project. The debug text moves into a folded Debug section at the foot of the Inspector, and is written only while that is open.
- **Timeline** (`web/ui/timeline.ts`): the last 8 seconds of the selected entity, drawn on a canvas. One lane per exposed property, scaled to its range, or to what it has shown when it has none; an events lane with a tick for each of the entity's own events and each give that reached it; and a lane per assigned state machine, its phases as coloured spans. A label that would run into the one before is left out; the tick stays. Changing the selection, or a rack, starts the lanes again.
- **Console** (`web/ui/console.ts`): every event in the scene, newest first: when, who, the event, what it carried, and what its route did ("→ ring 1"). A filter shows one entity's events; Clear empties it. It keeps the last 200.
- **Project** (`web/ui/project.ts`): what the scene is built from, read only: its entities (a button selects one), templates, the library's racks, its presets grouped by kind, and its phases.
- On a phone the Timeline tab shows the Timeline with the Console under it. Project is desktop only. The old events chart and its legend are gone.

Checks: typecheck, 165 tests and the build pass; the new tests check phase spans and lane scaling. On a 1280 × 800 desktop, after nine J taps: the radius and glow lanes rise at each tap, the events lane ticks each one, and the mood lane goes from calm to excited. The Console lists 29 events, 1 when filtered to the small circle. Project's "small circle" selects it. The Debug fold shows 70 lines. On an emulated phone, five touches show in the Timeline drawer with the Console beneath. No errors.

- **Agrees:** the plan's bottom dock.
- **Not yet:** scrubbing the timeline, zoom, lanes for other entities, recording to a file; the Console's events cannot be replayed.

### Step 42: the Graph in its tab (editor plan, slice 7)

Built: the step 34 patch view, finished as the Graph tab (`web/ui/patch-view.ts`).
- **Top to bottom on a phone**, left to right on a desktop: the same columns, turned. Turning the phone redraws it.
- **Each node beside what reads it** (`patchGraph`): a node box goes in the column just before its nearest reader, not at its longest distance from the inputs, so wires are short. Breath now sits beside the properties it drives.
- **Kinds as in the chain:** a node box's border is its device kind's colour (generator, detector, response, state machine, primitive), and its line names the kind; the bands still show which rack brought it.
- **Nodes that open their device:** choosing a node box shows its parts, with "Open its device", which brings the Devices panel to the front (on a phone, its drawer) and focuses the card, marked for a moment. On a desktop, where both show, choosing a node also scrolls the chain to its card.
- **Driving it from the Graph** (34.H3): tap and press are held from their boxes, as the Inspector's pads; a source box switches its source.
- **The step 34 review's fixes:** a chosen box lights its wires and dims the rest, and unlit wires are brighter (34.M3); the parts drawer has a close button and "Open its device", names parts without the box's name, names a link's parts by what the link reads and its scale ("from loudness × 40"), and stays open across a rebuild (34.M4); Fit shrinks no further than 0.6 and refits on resize (34.M2).

Checks: typecheck, 166 tests and the build pass; the new test checks that every node box sits just before its nearest reader. On a 1280 × 800 desktop: choosing pulse lights its 4 wires and marks its card in the chain; holding tap from its box gives tap 1, and letting go releases it; the metronome's box switches it on; radius's parts read "from loudness × 40.0: scale"; "Open its device" focuses mood.rhythm's card; the close button closes the parts. On an emulated phone the Graph runs top to bottom, 1202 × 1014 px; "Open its device" on pulse opens the Devices drawer with pulse's card focused. No errors.

- **Agrees:** the plan's Graph.
- **Not yet:** folding chains such as flurry into one box (34.M2); on a phone the picture is about three screens wide and is panned. Loops are still found by evaluation order (34.M1).

### Step 43: the vocabulary (interaction plan, slice 0)

Built: `web/vocabulary.ts`, the virtual inputs that every means of interaction speaks: `hit` (moment), `note` (span), `pressure`, `expression` and `mod` (levels) and `bend` (direction), each with its shape, the DAW control it is modelled on, and what it is for. A convention of the app: the engine still takes any input name.
- **Renamed to the vocabulary:**
  - The circle's and small circle's inputs: `tap` → `hit`, `press` → `note`, `loudness` → `expression`, `charge` → `mod`.
  - Their nodes and events: `hitGate`, `noteGate`, `hits`, `excitedHit`, and the events `hit` and `excited hit`.
  - The route that gives the small circle a `hit`, and the generators: the metronome drives `hit`, the holder `note`.
  - The gestures: a tap gives `hit`, and a hold a `note`. The keys follow: J gives `hit`, F holds a `note`.
- **The editor shows each input's word:**
  - The Inspector shows its name, its shape tagged in the shape's colour, and its meaning ("mod: level, build-up").
  - The device chain tags input cards by shape, and the Graph's input boxes name their shape.
  - An input outside the vocabulary shows as "private".
- The ring's `from`, the radius its spawn route gives, stays private: a template's settings are its own.

Checks: typecheck, 169 tests and the build pass. The new tests check that the scene's entities' inputs are words with their shape's range, that the generators drive words, and that a name outside the vocabulary is private. In the tests that use the scene, the old names were changed to the new ones. On a 1280 × 800 desktop: the Inspector reads expression (level, how much), mod (level, build-up), hit (moment, a beat) and note (span, contact; its end is the release). Five J presses log "excited hit → ring 1" in the Console. Holding F pulls the radius down by 30 through buildAndSpring. The chain's input cards read level, level, moment and span. On an emulated phone the Inspector's inputs fit. No errors.

- **Agrees:** the plan's vocabulary.
- **Not yet:** `pressure` and `bend` have no means that produce them, and no entity reads them. The earlier steps above, and the diagrams, use the old names.

### Step 44: the clip mapping (interaction plan, slice 1)

Built: `web/sources/clip.ts`, what a sound's marks give as it plays. Pure, like the engine.
- **A moment mark** (a word at a time, with a strength) is given once, in the frame whose stretch of playback holds its time.
- **A span mark** (a word from a start to an end) is given while the playhead is inside it.
- **A release is always seen:** in a frame whose stretch holds a span's end, that word gives 0, even if another span of it starts at that moment. So two notes that touch read as two, and the circle springs for each. This is the UI/UX review's S.M4.
- **`checkMarks`** refuses:
  - a word outside the vocabulary, or a mark of the wrong shape;
  - a time outside the clip, or a span that does not end after it starts;
  - a strength outside 0 to 1;
  - spans of one word that overlap, and moments of one word at the same time.

Checks: typecheck, 174 tests and the build pass. The new tests:
- the wind-up holds its note through 1.2 s, releases it, and hits once at 1.2 s;
- no hit is missed or given twice at frame lengths from 1/120 to 0.3 s;
- two notes that touch fall twice;
- a hit at 0 is given on starting;
- each refusal.

- **Agrees:** the plan's mapping, with the review's guarantee of the release.
- **Not yet:** nothing plays a clip; slice 2 imports and plays sounds.

Also filed: the fresh UI/UX review of the interaction plan (`docs/reviews/interaction-plan-ux.md`), and an amendments section in the plan.

### Step 45: import, keep, play, and the wand (interaction plan, slice 2)

Built: the Sounds tab, a sixth tab in the bottom dock and on the phone's tab bar.
- **Import** (`web/ui/sounds.ts`): a button that opens a file picker for audio, or, on a desktop, a file dropped on the panel.
  - A file over 10 MB is refused.
  - A file the browser cannot decode gets "Couldn't read this file. Try an MP3, M4A or WAV."
  - A sound over 60 s asks "This is m:ss long. Use the first 60 s?", with Use first 60 s and Cancel.
- **The wand** (`web/sources/analyse.ts`) marks a sound on import:
  - its volume curve is RMS over 10 ms hops;
  - a hit goes where the volume jumps by a quarter of its peak over the last 0.1 s, at the jump's top, at least 0.08 s apart. Before the sound is silence, so a sound that starts with a knock starts with a hit, placed at 0.01 s so a frame hears it;
  - a note covers a stretch above 30% of the peak for at least 0.25 s, ending 0.05 s before the next one, so its release is seen.
  - The list says "auto-marked" until the marks are changed (slice 3).
- **The example wind-up** (`web/audio/example.ts`): made in code (a ratchet speeding up over a rising hum, then a spring's twang), encoded as a WAV, so the panel can be tried without a file. The empty panel offers "Try the wind-up". It comes marked as the plan describes it: a hold while it winds, and a beat where it springs. The wand alone finds only the spring, since the winding is quiet.
- **Keeping** (`web/audio/store.ts`): IndexedDB, one record per sound: the file, its length, a 600-point waveform, its marks, its target (the circle, unused until slice 4). Persistent storage is asked for once a sound is kept, not on opening the page. Until the browser grants it, the panel says sounds are kept for this visit only. Where IndexedDB cannot be opened, the sounds are kept in memory.
- **Playing** (`web/audio/player.ts`): Web Audio, one source node per play.
  - The playhead is read from the audio clock.
  - Stopping fades over 20 ms.
  - The audio context starts on the first touch, plays through an iPhone's silent switch, and is suspended while the page is hidden.
- **The list**: ▶ or ■, the name, ✕ delete, and "2.0 s · 1 hold (note), 1 beat (hit)": feeling first, the word after.
  - Delete says "deleted" with Undo for 6 s.
- **The wave**: the chosen sound's waveform, notes as blue bands (one lane per word), hits as pink lines with a ▲, and a white playhead while it plays. A legend under it names the marks with their glyphs.

Checks: typecheck, 180 tests and the build pass. The new tests: the volume curve; hits at onsets; notes over sustained stretches, with their gap; a sound that starts with a knock; the example wind-up's spring is found and its WAV has the right size.

In a headless browser, on a desktop and an iPhone 13:
- the wind-up is kept and plays, its button reading Stop, then Play when it ends;
- a WAV of three knocks and a tone is marked with 3 beats and 1 hold;
- a text file named .mp3 is refused with the message;
- a 2:20 sound asks, and keeps its first minute;
- delete and Undo work;
- after a reload all three sounds are back;
- at 320 px the six tabs fit.

No errors.

- **Agrees:** the plan's slice 2, and the review's amendments for it: the empty state, the 60 s question, Undo on delete, and feeling-first names with glyphs.
- **Not yet:** marks cannot be edited, and the ✨ button to run the wand again comes with the clip editor (slice 3). A sound does not drive the circle yet (slice 4).

### Step 46: the clip editor, and recording marks (interaction plan, slice 3)

Built: the chosen sound in the Sounds panel is now a clip editor (`web/ui/clip-editor.ts`).
- **The wave**, with a ruler in seconds. A touch plays from there; a drag scrolls (the browser's own pan, `touch-action: pan-x`).
- **Two lanes**, each 44 px, named with their feeling and glyph: ▲ beat (hit) and ▬ hold (note). The vocabulary has one word of each shape, so there is no word picker yet.
  - **The beat lane:** a touch on empty space adds a beat when the finger lifts, so a touch that became a scroll adds none. A touch within 14 px of a beat chooses it, and a drag moves it.
  - **The hold lane:** a drag of at least 8 px across empty space draws a hold. It stops at its neighbours, so holds never overlap. A touch within 12 px of an edge takes the edge, which stops at its neighbour and keeps the hold at least 0.05 s. A touch inside a hold chooses it. A drag elsewhere scrolls.
- **The bar:** ✨ Wand marks the sound again from its loudness; ● Record; Undo; zoom − and + (1×, 2×, 4×, 8×, keeping the middle).
- **Recording by playing along:** ● Record plays the sound from the start and shows a large pad, scrolled into view.
  - A press on the pad shorter than 0.25 s is a beat; a longer one is a hold, without a beat at its start. The recording knows how long a press was, which a live touch cannot.
  - H adds a beat and N, held, a hold.
  - When the sound ends or ■ Stop recording is pressed, what was played replaces the marks. Holds that overlap join. If nothing was played, the marks stay.
- **The detail row**, shown only while a mark is chosen: its glyph and name, its times and strength as numbers to type, and Delete. A typed value that breaks a rule is refused with the reason.
- **The keyboard:** the lanes are one focusable region with a dashed cursor.
  - ← → move the cursor (Shift: by a tenth of a second);
  - H adds a beat; N starts and then ends a hold;
  - Tab and Shift+Tab move between marks in time order, leaving at either end;
  - Delete removes; Space plays from the cursor or stops; Escape lets go; Ctrl/Cmd+Z undoes.
  - The marks are listed, hidden, for a screen reader, and every change is announced in the status line.
- **Undo:** 50 steps per sound. A drag is one step, and a delete, the wand and a recording each offer Undo in the status line.
- **Keeping:** each change is saved, written at most every 0.3 s while a mark is dragged. The sound's "auto-marked" goes once the marks are changed, and comes back with the wand.
- `Player.play` takes a time to start from.

Pure editing (`web/sources/marks.ts`), each edit checked by `checkMarks`: add a moment or span, move a moment, move an edge (stopping at its neighbour), set times or strength, remove, order in time, and the marks a recording made.

Checks: typecheck, 185 tests and the build pass. The new tests:
- adding moments and spans, with refusals;
- edges stopping at neighbours and at the shortest length;
- typed values out of range refused;
- a recording's short and long presses, joined holds, and merged beats.

In a headless browser on a desktop and an iPhone 13, with the wind-up:
- a beat added at 0.5 s and dragged to 0.8 s;
- a hold drawn back from 1.8 s over the note, stopping at 1.2 s;
- the note's end dragged to 0.9 s;
- strength typed;
- a typed end over the next hold refused;
- Undo;
- H at the cursor, then Tab, Delete and Ctrl+Z;
- the wand marking the sound again;
- a recording of one long press and one short one giving 1 hold and 1 beat;
- zoom 4× widening the track;
- the marks kept after a reload;
- a tap on a phone adding a beat.

No errors.

- **Agrees:** the plan's slice 3 and the review's gesture grammar (S.H3): 44 px lanes, at least 24 px edge zones, a touch near a mark never adds one, a beat placed on lift, a hold needing 8 px. Also the keyboard (S.M10) and Undo (S.M11).
- **Differs:**
  - Two fingers scroll the wave, but there is no pinch zoom: zoom is − and +.
  - The phone drawer is not yet resized to 50%.
  - Tab cycles marks only while the lanes have focus.
- **Not yet:** a sound driving the circle (slice 4).

Also filed: the step 45 review (`docs/reviews/step-45-sounds.md`): two Highs (the memory held by decoded audio, a race when deleting while decoding), six Mediums, seven Lows, collected in `docs/review-findings.md` for the sweep.

### Step 47: a sound drives an entity (interaction plan, slice 4)

Built: while a sound plays, its marks drive the entity it targets.
- **Each frame** (`main.ts`), each playing sound gives what its marks say for the stretch of the sound since the last frame, read from the audio clock. A word the target reads takes the larger of that and its hand, keys and sources, as a source does.
- **Following a play** (`followClip` in `web/sources/clip.ts`):
  - a new play starts from before 0, so a beat at 0 is given;
  - a play that restarts one still going gives one frame of 0 for every word first, so a held note is seen to let go;
  - a sound that stops gives nothing, and its words fall back to the other means.
- **The target:** "Drives ▾" in the clip editor's bar offers the entities that read at least one of the sound's words. It is kept with the sound.
- **As a generator:**
  - the Inspector's inputs show it beside the others ("← metronome off, wind-up on");
  - the device chain lists it on each word it marks, with a switch that plays or stops it and its value as it plays.
  - Sounds with the same name are numbered ("knock 2"). The panels rebuild only when the sounds' names, targets, words or playing change.
- **The transport:**
  - pausing the scene suspends the audio, so a sound's marks stay in step with the scene;
  - a hidden page shown again stays quiet while the scene is paused;
  - ▶ on a sound while the scene is paused resumes the scene and says so.

Checks: typecheck, 186 tests and the build pass. The new test: following a sound, with its zero frame on restart.

In a headless browser on a desktop, with the wind-up driving the circle:
- the circle's build (`buildAndSpring`) goes −14, −22, −29, −34 through the hold, then springs back after the beat;
- the Inspector reads "wind-up on" while it plays;
- the chain lists wind-up on note and hit;
- ▶ while paused resumes the scene with its message;
- a pause during the sound holds it, and it ends after play resumes;
- Drives offers circle and small circle.

On an iPhone 13 the bar wraps Drives onto its own line. No errors.

- **Agrees:** the plan's slice 4, and the review's amendments on pausing and auditioning (S.M6) and on the release (S.M4).
- **Differs:**
  - The chain's switch for a sound plays it for the entity it targets. A sound is listed only on that entity, not on others as "elsewhere".
  - The plan's line per word ("note 0.00–1.20 s → circle") is the hidden list of marks, not shown.
- **Not yet:** the soundboard in Play mode (slice 5).

### Step 48: the soundboard (interaction plan, slice 5)

Built: `web/ui/soundboard.ts`, the sounds as pads in Play mode.
- **Shown** only in Play mode, and only when a sound exists. It is on top of the scene, but only its pads take touches: the gaps between them reach the circles.
- **A pad:**
  - fires as the finger comes down (pointer captured), so the sound and the circle answer at once;
  - a touch on a playing pad starts it again, and the restart's frame of 0 lets a held note go;
  - a playing pad is lit and carries ■, which stops it;
  - Enter or Space on a focused pad plays it.
- **Layout:**
  - at most two rows of pads at least 84 px wide, never a sideways scroll; sounds that do not fit are counted ("+3 in Edit");
  - on a phone in landscape, one column at the right, below the Edit button.
- **Fading:** after 5 s without a touch the board fades to a quarter. A touch on it, or in the lowest quarter of the screen, brings it back.

Checks: typecheck, 186 tests and the build pass. In a headless iPhone 13 in Play mode:
- no board without sounds;
- two pads with the wind-up and an imported sound;
- a tap plays the wind-up, and its pad shows ■;
- a second tap restarts it;
- ■ stops it;
- faded after 5.6 s, and back at a touch near the bottom;
- in landscape (844 × 390), a column under Edit.

No errors.

- **Agrees:** the plan's slice 5 and the owner's fading board, and the review's pads (S.M8) and stop (S.H1).
- **Differs:** the fade wakes on touches only; a mouse moving near the bottom does not bring it back.
- **Not yet:** automation (slice 6).

### Step 49: the Highs of steps 45 to 48, fixed

The owner chose to fix the reviews' Highs before slice 6, rather than wait for the sweep (`docs/review-findings.md`, settled). Mediums and Lows still wait.
- **Decoded audio** (45.H1): cut to the sound's length on import and on decoding, so a minute taken from a long file keeps a minute. Only the three sounds used last stay decoded, and those not playing are let go when the page is put away.
- **A sound deleted while it decodes** (45.H2) does not play.
- **Recording** (46.H1 to H3):
  - the recording ends however its sound stops: from the list, by choosing another sound, by deleting it, or because it could not play. A press still held ends at the last moment heard;
  - ending it no longer re-enters the panel;
  - N held while recording ends its hold on key up, or when the lanes lose focus.
- **The end of a sound** (46.H4): times are clamped after rounding, so a beat or an edge reaches the end of a sound whose length is not a round number, and stays inside it. A recording is checked before it is kept.
- **Playing from a point** (47.H1): `followClip` takes the play's start (`Playing.from`), so a touch on the wave or Space from the cursor gives only what is heard. A beat right at the start still fires.
- **The soundboard's room** (48.H1, and 48.M1): counted from the board's content width with its gaps, keeping a place for "+N in Edit". The board is measured and woken on entering Play.

Checks: typecheck, 188 tests and the build pass. New tests: a play from partway; marks at the end of a 2.3456 s sound.

In a headless browser:
- choosing another sound mid-recording ends it, with no error;
- ■ in the list mid-recording keeps a hold up to that moment;
- N held 0.4 s, H, then N held 0.3 s record two holds and a beat;
- ▶ then ✕ in one task leaves nothing playing, and Undo brings it back silent;
- ten sounds on the soundboard at 430, 390 and 320 px and in landscape: no pad clipped, the rest counted, and not faded on entering Play.

### Step 50: automation (interaction plan, slice 6)

The owner chose both kinds at once: levels drawn over a sound, and a level that follows its loudness.

Built: `web/sources/levels.ts`, pure, and level lanes in the clip editor.
- **A lane** holds one word of the level or direction shape as points in time, joined by straight lines. While the sound plays, the word takes the value under the playhead; before the first point it is the first's value, after the last the last's. A sound keeps its lanes in `levels` beside its marks; sounds kept before this step have none.
- **The lanes offered:**
  - ◢ amount (`expression`), 0 to 1;
  - ◢ build-up (`mod`), 0 to 1;
  - ⇆ lean (`bend`), −1 to 1, resting in the middle.
  - `pressure` is a level too, but it belongs to a held note, so it is left for later.
- **◢ Levels** in the bar shows or hides the three lanes (56 px each). They show by themselves for a sound that has levels.
- **Drawing:**
  - a touch on empty space adds a point at that time and height;
  - a touch within reach of a point chooses it, and a drag moves it between its neighbours;
  - a drag across the lane draws: the stroke, thinned to a point every 0.04 s, replaces the points under it.
  - A chosen point shows its time and value to type, and Delete; the Delete key removes it too.
  - A drag or a stroke is one Undo step. Undo now restores marks and levels together.
- **✨ Follow loudness**, the envelope follower: the sound's volume (the wand's curve), averaged over 0.05 s, from 0 to 1 at its loudest, then thinned where a straight line would do within 0.03. It fills the amount lane, which can then be edited like any other.
- **Driving:**
  - each frame, a playing sound gives its lanes' values with its marks;
  - a level merges with the other means by the larger value, like the rest;
  - a direction merges by the larger lean, either way.
  - A sound's level words make it a generator of them in the device chain.
- **The list** names a sound's levels ("levels: amount (expression), build-up (mod)"), and the hidden list for screen readers gives each lane's points and range.

Checks: typecheck, 193 tests and the build pass. New tests (`test/levels.test.ts`):
- the value between and beyond points;
- checks of shape, range, time and order;
- adding, moving and removing points;
- a stroke replacing what it covers;
- the follower rising and falling with a sound's volume, thinned.

In a headless browser with the wind-up:
- Follow loudness gave 6 amount points (0.02 to 0.89);
- a drawn rise gave build-up 17 points;
- a touch added a lean point at −0.50, which was dragged to 0.75, deleted, and brought back with Ctrl+Z;
- while playing, the circle's radius took `expression` +4 to +13 and `mod` down to −18, both 0 after the sound;
- the lanes came back after a reload.

On an iPhone 13 the six lanes fit the drawer, scrolled. No errors.

- **Agrees:** the plan's slice 6, with drawn `mod`, `expression` and `bend`, and `expression` following the sound's volume.
- **Differs:**
  - The follower draws points rather than following live, so what it gives can be seen and changed. This is the owner-facing difference from a DAW's envelope follower.
  - The keyboard does not reach level points yet (Tab moves between marks only).

### Step 51: the Mediums of the sounds and of automation, fixed

The owner's rule from here on: each review's Highs and Mediums are fixed as it lands, then the deferred Mediums of steps 45 to 48; Lows and the older editor backlog wait (`review-findings.md`). This step fixed all twenty-one; each is listed under "Already settled" there. The ones that change what a person meets:

- **Nothing is rebuilt under a finger or the keyboard.** Sounds' rows, the soundboard's pads and the clip editor's detail are kept and changed in place; a sound starting or stopping changes its on/off text in the Inspector and the chain without rebuilding them. Panels rebuild only when a sound's name, target or words change.
- **A sound is known by its id.** Its generators are keyed `sound:<id>:<word>`, so a sound named "metronome" no longer switches the metronome; repeated names are numbered ("knocks 2").
- **Storage tells the truth.** A write settles when its transaction commits; one that fails says the device's storage may be full. A delete is stored first, and its Undo takes focus.
- **The follower stays inside the sound**, copes with any length, and leaves a silent sound's lane alone ("too quiet to follow").
- **Drawing over a line works on a phone.** A point is picked up only within 9 px of its dot; a sideways drag from a point in a crowded line redraws it; a stroke lets go of the chosen point. The lane names are a scroll gutter.
- **Fields:** an emptied field changes nothing; the status line's Undo acts only on its own sound.

Checked: 197 tests (three new for the follower: a length that is not round, a 200,000-hop curve, one hop). In Chromium, on a desktop page and an iPhone-sized one:
- focus stayed on ▶ after Enter and on a soundboard pad after it fired; ■ gave focus back to its pad;
- the Inspector read "wind-up on" while it played and "off" after, without a rebuild;
- Import was disabled during the 60 s question;
- an emptied field kept 0.50; focus stayed in a field after a change; Delete focused the lanes;
- Undo pressed for another sound left it alone and said why;
- a stroke cleared the chosen point; a sideways drag from the amount line's first point redrew it;
- the soundboard fit at 430, 390, 320 and 844 × 390 with ten numbered sounds.

No errors.

### Step 52: the sweeping fix, and MP3s on iPhone

The owner asked for the deferred fixes so the app could be played with. Five parts were worked side by side and merged: the shell, Hierarchy, Inspector and device chain; the engine's checks and semantics; the Graph; the dock and transport; the sounds' Lows. What each settled, and what is still open, is in `review-findings.md`. What a person meets:

- **A phone on its side gets the phone layout.** Before, 844 × 390 got the desktop's, with a scene 74 px tall.
- **Nothing lets go or loses its place on a rebuild.** Pads in the Inspector and the Graph stay held through an edit, each finger on its own; the Hierarchy, the Inspector, the device chain and the Project panel keep focus and scroll. F and J let go of the entity they went to.
- **A refused edit says why**, in a line a phone shows, and the last good value comes back. A rest must lie in its range; a rack that can't be assigned puts its switch back.
- **Fields on a phone:** 16 px, so iOS doesn't zoom; a position takes a minus (with a ± button), is kept within 2000 px, and can be reset. Touching the scene commits a half-typed field.
- **The selection is marked** in Edit with a dashed outline.
- **The small circle is sized to itself:** a tap swells it by the same share as the circle.
- **Keyboard:** the desktop's tabs take arrow keys; the splits are separators the arrows move, and can't squeeze the scene below 240 px; the phone's tab bar opens drawers as disclosure buttons.
- **The engine:** an instance's last-step events are heard; a recycled one announces `ended`; given values keep to the input's range; routes, positions and replaced definitions are checked; the Graph reads which rack each link came from.
- **The Graph** finds loops properly, fits a phone, and shows a source driving another entity as elsewhere.
- **The dock:** the Timeline keeps its colours and its history across a rack change, shrinks its lanes, and is described for screen readers; the Console has its own scroller on a phone; the transport fits 320 px.
- **The sounds:** the editor redraws only the playhead while playing; level points are reachable by Tab; a stopped sound's levels ease to rest over 0.3 s; Step moves a sound; a duplicate import offers the kept one.
- **MP3s on iPhone.** iOS Safari greyed out MP3s under `accept="audio/*"` (WebKit bugs 34442, 242110). The picker now names each audio type and extension. Files up to 40 MB are read; one longer than a minute keeps its first minute, stored as a WAV of it, not the whole file.

- **The page stays fitted to the screen on iPhone.** The owner found the scene off-centre and the soundboard cut off. iOS zooms in on a field whose text is under 16 px and stays zoomed: the device chain's fields were 12 px and the clip editor's 13 px, more specific than the 16 px rule. Every field on a touch screen is now 16 px by one rule nothing overrides, and the viewport has `maximum-scale=1`, which stops the zoom on focus (iOS still lets a person pinch to zoom). A soundboard pad's name is cut with an ellipsis in its own span, as Safari doesn't cut text in a button.
- **The page doesn't zoom at all** (the owner: "easy to zoom and hard to zoom out"). The scene is played with fingers, and two fingers on it are a pinch to the browser. iOS Safari ignores `user-scalable=no` for pinches, so its gesture events and two-finger moves are refused, and `touch-action: manipulation` stops double-tap zoom. The cost: a person can't zoom in to read small text. If that matters, the answer is a text size setting in the app, not page zoom.
- **A merge slip, caught in checking:** the sounds' numbered names were cached by the list itself, which is changed in place, so a new sound's pad read "undefined". They are now cached by the sounds' ids and names.

Also: `docs/interaction-plan.md` sets out the owner's tap-and-hold question, with choices and a recommendation.

Checked: 217 tests; the build; in Chromium on an iPhone 13 (upright and on its side), 320 × 640 and a desktop, each part by its own checks and then again together after the merge. No errors. Not checked on a real iPhone: the picker's types, which need the owner's phone.

### Step 53: trimming a sound, from a traditional editor's toolbar

The owner couldn't cut the silence off a sound ("New Project": 18 s, the sound in its last 3). They chose: trim the start and end, and trim silence in one tap; cut the audio for good; handles on the wave *and* selecting a part; and a toolbar like a traditional audio editor's.

- **The toolbar** is in groups split by rules, as in Audacity or Audition: ▶ play; the **Select** and **Hand** tools; ↶ undo, ↷ redo; ✂ **Trim** (to the selection) and **Trim silence**; the marks' wand, record, levels and follower; zoom out, in and to fit. Icons first, each with a tooltip and a name; a pressed tool is lit. It is one Tab stop, and ← → Home End move along it. On a phone the labels go but for the two trims, and it takes three short rows.
- **The selection bar** under it: the selection's start and end, to type, and its length ("all of it" with none); then what the sound drives.
- **Selecting:** with the Select tool, drag across the wave. A yellow **handle** at each end of the selection (at the sound's ends when there is none) drags inward, iOS-trim style; what a trim would cut is dimmed. A touch on the wave plays from there, and outside the selection lets it go. With the Hand tool, a drag scrolls. ▶ plays the selection and stops at its end.
- **Trim** keeps the selection and cuts the rest: the kept part is stored as a 16-bit mono WAV (as the 60 s cut at import is), with a 4 ms fade at a cut edge so it doesn't click. The marks and level lanes move with it: what lay outside goes, a hold across an edge is cut at it, a level keeps its value at both new ends (`web/sources/trim.ts`, pure and tested).
- **Trim silence** keeps from the first sound louder than 1 % of the peak (about -40 dB) to the last, with 0.05 s of room either side.
- **Undo and Redo** take audio too: an undone trim brings the cut audio back and shows what was kept as the selection, to adjust and trim again. As the owner chose, the cut audio goes for good when another sound is chosen. Ctrl/Cmd+Shift+Z or Ctrl+Y redoes.

Checked: 221 tests; the build; in Chromium on an iPhone 13, a 5 s sound with 3 s of silence: the start handle dragged to 2.8 s, trimmed to 2.2 s, undone, redone, undone, then Trim silence kept 2.95 to 4.25 s, stored as a 115 kB WAV; the toolbar's arrow keys; a desktop. No errors.

Not built: fades, volume and normalising, cutting out a middle part, keeping stereo when trimming.

Then, from the owner on a real iPhone: the phone's toolbar was too busy (three ragged rows of bare icons). They chose **a grid of labelled tiles**: four a row, each an icon with its name under it (Play, Undo, Redo, Trim; Trim silence, Wand, Record, Levels), Follow loudness as a full-width tile while the levels show, and a last line with Select | Hand as a two-way switch and − + Fit. It fits 320 px with nothing cut. The desktop keeps the toolbar row.

Also: a **blank strip under the tab bar**, seen sometimes. iOS scrolls the page to show a field above the keyboard and can leave it scrolled when the keyboard goes; the page is never meant to scroll, so once no field has the keyboard it goes back to the top. Checked by scrolling the page while a field had focus: it returned to 0 on blur. Not checked on a real iPhone, and the owner saw no pattern, so it may have another cause.

### Step 54: signals: inputs as data, broadcast unless aimed (signals plan, steps 1 to 4)

The owner: inputs are defined arbitrarily, as data, with their own shaping; a signal reaches every entity that listens unless a selector scopes it; a touch's selector is worked out (the entity under the finger), a sound has none, so it is broadcast; and "the architecture shouldn't be explicitly hard-coded for the ones we have already". The plan, with how it lines up with Unity and Unreal, is `docs/signals-plan.md`; its **As built** note has the detail.

- **The engine** (`src/scene/inputs.ts`, `scene.ts`): input definitions in the scene, checked when it is made; `stepScene` takes signals, `{input, value, to?}`, and delivers them to listeners, merged by shape; routes are aimed signals; shaping is a patch per entity and input, from a library preset.
- **The page**: the six defaults are data (`DEFAULT_INPUTS`); bindings say what a tap, a hold and each key give (`web/bindings.ts`); the metronome, the holder and sounds are broadcast, so the small circle now hears them too, as the owner chose; a sound's Drives menu is now **Heard by**. The wand, recording, the follower and the lanes take their inputs from the definitions.

Checked: 229 tests, among them a seventh input given only as data, bound, marked and heard; the build; in Chromium on an iPhone 13, a tap, the example sound (heard by both circles, the circle swelling), the metronome switched on from the device chain, the pads. No errors.

### Step 55: the sound editor on phones, one job at a time (signals plan, step 5)

From the owner: too much at once when editing a sound on a phone; a sound should open on its waveform, like the preview, then a tool; one lane at a time; every mark previewed on the wave to see where things line up; the scene stays in view. Built from `docs/mockups/sound-focus.html`, frames 1 to 4:

- A sound chosen opens on its own, with ‹ Sounds back to the list.
- **View**: the wave, tall, with every lane drawn on it, and a row per input it uses; touching the wave plays from there.
- **Trim**, **Lanes** and **Heard by** along the bottom; each shows only what it needs, its buttons included. Lanes edits one input, chosen from chips over every defined input; marks of other inputs are faint, to line up with. A chosen mark or level point draws a dashed guide, with its time, through the wave and the lane.
- On a larger screen nothing is taken away; the chips are added and choose which input the beat and hold lanes edit.

Checked: 229 tests; the build; in Chromium on an iPhone 13, the example sound through View, Trim, Lanes (a beat chosen, the guide at 1.20 s; then amount), Heard by and back; a desktop. No errors.

Not built: the input's shaping shown under its lane, and a new input from ＋ (frame 5), which the owner put off.

### Step 56: an open sound fills the phone's screen, with Preview

From the owner, on a real iPhone: scrolling the sound editor in the drawer was awkward, Import a sound still showed, and the editor wants more room: "if I wanted to see the interaction between that sound and the scene, that's what the preview is for." They chose a Preview button, and that only the editor goes full-screen; the list stays in the drawer.

- On a phone, choosing a sound opens its editor over the whole screen: ‹ Sounds, its name and **▶ Preview** along the top, the jobs (Trim, Lanes, Heard by) at the foot, and the wave and the lane larger in the room between. The drawer holds only the list.
- **Preview** puts the editor and the drawers away and plays the sound from the start over the whole scene; when it ends, or at a touch anywhere (‹ Edit), the editor comes back as it was.
- Fixed: the drawer could scroll sideways. The playhead canvas kept the larger screen's grid column and stood 380 px past the right edge.
- Fixed: a drawer put away (display none) read as covering the whole scene, so the scene was framed into nothing; it now covers nothing.

Checked: 229 tests; the build; in Chromium on an iPhone 13, the example sound full-screen through each job, no sideways overflow, Preview ending by itself and by a touch, ‹ Sounds back to the list; a desktop unchanged. No errors.

### Step 57: every sheet scrolls by one contract

From the owner, on a real iPhone: the same awkward scrolling across all the sheets, and a wish that any panel, drawer or sheet get it right without being fixed one by one.

A crawl in Chromium, on an iPhone 13, a 320 px phone and an iPhone 13 on its side, opened every tab in Edit and Play with content (an entity selected, the Inspector's sections open, racks assigned, the Graph's parts, the example sound through each job, Preview) and measured each box. It found:

- No drawer's scroll area kept its end to itself (`overscroll-behavior`), nor did the page: on iOS, scrolling past a drawer's end moves the page under it.
- The Inspector, on a 320 px phone, scrolled 2 px sideways: a property's slider would not shrink below its own width.
- `scrollIntoView` (a chosen sound, a chosen mark, the record pad) scrolls every box around the thing, sideways and the page too.
- The open sound scrolled as a whole, its title bar and jobs held by `position: sticky`; on iOS they bounce with the content.

The contract (`web/index.html`, "Sheets"; `ui/shell.ts`):

- `.sheet`: a flex column that never scrolls itself; a header and a footer keep their size.
- `.sheet-scroll`: its one scroll area, down only. It clips sideways, keeps its end to itself, and its media, fields and tables keep to its width. The page never scrolls (`overscroll-behavior: none`).
- `.scroll-x`: wide content (the wave, the device chain, the Debug text) scrolls sideways in its own box; `.scroll-pan` is the Graph, panned both ways.
- The shell puts back any scroll area that focus or a script moves sideways, and `reveal()` brings a thing into view in its own scroll area only. `sheet()` makes a sheet that is one only on a phone.

The Hierarchy, the Inspector and the dock are sheets; the open sound is a sheet whose editor is a sheet too: its title bar and its jobs stay put and the body between them scrolls. The Timeline's drawer is the one that splits: the Console is its scroll area. The one-off overflow rules these replace are gone; the playhead's fix from step 56 stays, as it is about layout.

Checked: the crawl passes on the three phones (no box wider than its sheet, no sideways shift after focusing every control, no scroll area chaining, the page never scrolling); by touch, the Inspector, Devices and the Console scroll down, the device cards and the wave sideways, the Graph pans, a trim edge and a selection drag, a beat added on the lane; a desktop at 1400 by 900 lays out as before, every box in the same place at the same size. 229 tests; the build. Not checked: iOS Safari itself, its momentum and bounce.

### Step 58: expressions in the engine (expressions plan, step 1)

An expression is a group of nodes with its own inputs, outputs and knobs, used as one unit, like a function (`src/scene/expression.ts`). It is plain data, an `ExpressionDefinition` (`about`, `inputs` and `outputs` by shape, `knobs` with defaults and ranges, `nodes`), named in the registry's new `expressions`. Wherever nodes are written (an entity, a rack, another expression) it is used as `{ expression: "pulse", in: { beat: "hitGate.on" }, knobs: { fall: 0.6 } }`.

- A use builds into ordinary nodes, placed under its name: `pulse.amount`, `pulse.up.done`. Every reference is renamed to match by `renameRefs`, new in the core, which knows each primitive's fields, a group's phases and switches, and "group=phase".
- An expression is closed: its nodes read only each other and its inputs. One that reads anything else is refused, as are a missing or unknown input, an unknown knob, and a knob outside its range.
- A knob is written `"$fall"` in the nodes and replaced by its value at the use before they are built, so it reaches preset and phase settings as well as refs.
- Where one use's output feeds another's input, the shapes must match: a level cannot start a ramp, which takes a moment.
- "Then" is structure: `ramp`'s `done` feeds the next one's `start`. The phase `ramp` gained an optional `from`, so a ramp can start from a value latched as it begins rather than from where its own group was.

Two built-in expressions, in `src/library/expressions/`: **Ramp** (a building block: on start, from a given value to `to` over a time, then `done`) and **Pulse** (on a beat, a ramp up whose `done` starts a ramp down; a beat while it moves starts again from where it is).

Checked against the circle's pulse today (an envelope with no sustain): with presses held past the whole pulse, Pulse follows it to within one step at 120 steps a second. The fall starts on the step the rise ends rather than part way through it, so it can run up to a step ahead. One difference: today's envelope also hears the lift, and a lift mid-fall restarts its fall over 0.45 s, so a short tap lingers a little (about 0.02 higher a third of a second in). Pulse hears only the beat. Nothing in the page uses expressions yet. 237 tests.

### Step 59: the engine steps at a fixed rate (model review, point 1)

The page steps the scene 120 times a second, whatever the screen's rate (`web/stepper.ts`). Each frame takes as many whole steps as the time since the last frame covers, and carries the remainder to the next. A 60 Hz screen takes two steps a frame, a 120 Hz one one, and a 90 or 144 Hz one alternates, always 120 a second. After a long gap (a tab shown again) a frame takes at most 0.1 s of steps and drops the rest, as the old cap on one step did. The owner's choices:

- **120 a second**, so a step divides 60 and 120 Hz frames exactly.
- **The latest step is drawn**, with no blending between steps. On a 90 or 144 Hz screen motion may judder very slightly; blending can come later if it shows.
- **Taps are heard on the frame's first step**, as before: every step in a frame sees the same hand.
- **Sounds are read once per step**, at the step's own time: `Sounds.frame(behind)` reads each playhead `behind` seconds before now, so a mark shorter than a frame still lands.

The Step button, while paused, takes one engine step (a 120th of a second, not a 60th). Sources, events, the Console and the Timeline go step by step; the shapes are drawn once a frame. Nothing in the engine changed. Checked: 120 steps a second at 30, 50, 60, 90, 120 and 144 Hz (`test/stepper.test.ts`); on a phone and a desktop, a tap pulses and the meter shows the frame's steps; the sound editor's Preview plays, ends and returns. 241 tests.

### Step 60: the playhead moves on a phone

Reported by the owner: on a phone, an open sound played (its button showed Stop) but the playhead stood still. The playhead's own frames stopped after the first: they ran only while the Sounds panel showed, judged by `offsetParent`, and an open sound on a phone is a fixed sheet, whose `offsetParent` is always null. The panel now counts as showing while it has boxes (`getClientRects()`), which a fixed sheet has and a hidden drawer does not (`web/ui/sounds.ts`, `animate`). Checked on an emulated iPhone: the playhead stood still before and moves across the wave after. 241 tests.
### Step 61: parameters and feeds; the circle's tap reactions leave it (expressions plan, step 2, first half)

An entity's inputs are now its **parameters** (`exposes.parameters`, model review point 5): the named values it reacts to, each with a range and an `about`. Its nodes read them by name, as before.

What turns the scene's inputs into an entity's parameters is its **feeds** (`Feeds` in `src/scene/entity.ts`, model review point 6): nodes that read the scene's inputs, and the node that gives each parameter. They are stepped before the entity each step, with their own memory, and what they give is merged with any signal for the same parameter (as a direction's if it can go below 0, else as a level's). A definition carries default feeds; a placement may replace them (`feeds`), or remove them (`null`). A scene entity now hears (`LiveEntity.hears`) its parameters and the inputs its feeds read, and signals, shaping, routes and the page all go by that. A rebuild carries the feeds' memory as it does the entity's.

The circle is rewritten on these terms:

- **Parameters**: `energy` (it swells and glows), `heat` (it shrinks, trembles and glows; below 0 it springs out), `size`, and `beat` (a beat landed, counted for its mood).
- **What they look like**, in the circle: energy moves the radius 40 and the glow 1; heat moves the radius −40 and the glow 0.9, and makes it tremble (2 px either way at full heat, its clock resting while calm); size moves the radius 20. Red when big, breathing and the mood are its own, as before; the mood now counts beats.
- **Its default feeds**: a tap gives a Pulse (step 58), and taps in a flurry build on it, as energy; the expression slider adds to energy; a hold builds heat and, on release, springs it back past calm; the mod slider makes it smaller; a tap is also a beat.

The look moves a little: a tap's glow follows the pulse at 0.7 rather than 0.4; the hold's glow and its shrink are one curve; the tremble follows heat rather than starting at full compression; and a quick tap falls along Pulse's single curve (step 58). The small circle takes the same feeds, its links scaled as before.

In the page, the Inspector lists what an entity hears: its parameters, tagged "parameter" with what each means, then the scene's inputs its feeds read (pads for a tap and a hold, sliders for the rest). Sources, sounds and "Heard by" go by what it hears. The Graph and Devices still show the entity's own patch only; its feeds will show when the Graph becomes the editor (plan step 4). Templates do not have feeds yet.

Checked: on a phone, a hold shrinks the circle and brightens it, a steady four taps excite it and a fifth sends a ring, the Inspector lists its four parameters and four heard inputs; the sound editor's Preview still plays through. 247 tests.

### Step 62: components, with a place and typed properties (expressions plan, step 2, second half)

An entity is now made of **components** (model review point 7). A component kind is data (`src/library/components.ts`, named in the registry as `components`): what it is, and each property it can render with a type (length, amount, angle or number), a rest and a range. There are two kinds, the two shapes the renderer draws: a **disc** (radius, glow, fill) and a **ring** (radius, alpha, fill). Every component also has a **place**: `x` and `y` from the entity's centre and a `scale` on its lengths, properties like any other, so a link can move them.

An entity names its components (`components: {disc: {kind: "disc", properties: {radius: {rest: 80, ...}}}}`) and writes only the rests and ranges that differ from its kind. `instantiate` gives it a property per component property, named under the component (`disc.radius`, `disc.fill.h`, `halo.x`), and exposes them all. A property of an unknown kind, an unknown property, or one named both by a component and by the entity itself, is refused. An entity may still name a single `shape` and properties of its own (the ring template does).

The renderer (`web/render/draw.ts`) draws one shape per component, from that component's properties, at the entity's place moved by the component's `x` and `y`, its lengths times its `scale`.

The circle is now a **disc** and a **halo**: a ring 24 px outside the disc's edge that follows it and its colour, unseen at rest and showing with energy (up to 0.6). Its links name the component they move (`energy → disc.radius`); breathing drives `disc.radius` and `disc.glow`; its events carry `disc.radius` and the disc's colour. The small circle is the same at 0.45 of the size.

In the page: the Inspector lists the component properties and writes an edit into the component it belongs to (`withProperty`); it names an entity by what it is made of ("disc + ring", `lookOf`). The Hierarchy's colour, the scene view's framing, the selection mark and the hit test read the entity's first component (`bodyOf`).

Checked: on a phone, taps grow and light the circle with its halo, a steady four excites it and the hold still shrinks it; the sound editor's Preview still plays; no errors. 251 tests.
### Step 63: level lanes as a few points with curves (the owner's ask)

The owner found a level lane hard to use: drawing or Follow loudness left a dot every few hundredths of a second, and they expected "a simple add/delete interface by default where I can assign different curves". The mockup, `docs/mockups/levels.html`, came first; the owner's choices after it: thin the lanes kept before. Where I chose: freehand drawing is gone rather than kept behind a tool, and the curves are five shapes with no tension knob.

- **A curve per segment.** A point carries `curve`, the curve of the segment after it: `linear`, `in`, `out`, `smooth` or `step` (`web/sources/levels.ts`). `levelAt` eases between points by it; a point without one is linear, so lanes kept before read as they did. A point added by hand starts smooth; a moved point keeps its curve, and trimming keeps them too.
- **Editing.** Touch empty lane to add a point; touch a dot to choose it, drag it to move it, Delete to remove it. Each segment has a diamond half way along; touching it chooses the segment, and the detail offers its five curves as pictures. A drag across empty lane does nothing. **Add point** in the toolbar adds one at the cursor or playhead, at the lane's value there. On a phone, a level lane's toolbar no longer shows the Wand and Record, which make beats and holds.
- **Simplifying.** `simplify` turns a dense lane into a few points: from each kept point, the farthest point (within 256) that one of the five curves follows to within a share of the range, then a kept point that one curve over both its segments makes unneeded is dropped. Follow loudness simplifies the sound's loudness this way, to **Few**, **Some** (the first) or **Many** (12%, 6% or 3% of the range), chosen in the detail after it follows; a choice there replaces the lane in the same Undo step.
- **Lanes kept before.** When the sounds are opened, a lane of more than 16 points is simplified to Some and kept so (`thinLanes`, in `web/ui/sounds.ts`). A seeded 80-point lane became 4 points with curves.

Found, not changed: on a phone, an open sound fills the screen and hides the Sounds panel's status line, so its messages and their Undo buttons do not show there. The follower's detail therefore lives in the clip editor's own detail card. Checked: on a phone, Follow loudness on the wind-up gives 5 points (6 with Many); a diamond chooses Step and the lane holds then jumps; a touch adds a smooth point; on a desktop the toolbar and lanes work as before. 252 tests, with steps 60 to 62 merged in.

### Step 64: inputs with a default, and link blend modes (expressions plan, step 3)

**Inputs with a default** (model review point 2). An expression's input may be written with a default, `{shape: "level", default: 1, about}`. Left unfed, it holds the default; fed by a node, an input of the scene or a number, it moves with it while the expression runs. An input written as a bare shape must still be fed. Ramp's `to` and `rest` and Pulse's `height` are now inputs, so, for example, a tap's pulse can rise as high as energy says. What fixes an expression's structure (a duration, a curve) stays a knob, substituted before it is built: knobs are now settings only.

**Link blend modes** (model review point 8). A link says how it combines with the others on its property (`blend` in `src/core/link.ts`):

- `add`, the default: its amount (value × scale) is added to the rest.
- `multiply`: the sum so far times 1 + amount, so 0 changes nothing, −1 takes it to 0 and 1 doubles it.
- `mix`: the value so far moved toward `toward` by the amount, held to 0 to 1.

On a property, adds come first, then multiplies, then mixes, each in the order written, then the range and the rate limit. A mix must say what it moves toward, and only a mix may.

The circle's red is now three mixes toward pure red (#ff0000: l 0.628, c 0.258, hue 389.2 so it turns the short way), one per colour channel of the disc and of the halo, instead of offsets computed from its blue. At full redness it is exactly red, whatever the mood has done to its hue; before, the mood's swing was added on top.

In the Inspector, a chip shows what its link does: `+0.12` for an add, `×1.12` for a multiply, `→389 40%` for a mix. Only adds are drawn as segments on the property's bar; the marker shows where the rest have taken it.

Checked: in the engine, a flurry of taps turns the circle exactly #ff0000; on a phone, taps, a hold and a steady four behave as before and the Inspector shows the mix chips; no errors. 255 tests with step 63 merged.

### Step 65: the Graph as the editor (expressions plan, step 4)

The Graph is now where an entity is read and changed, after the mockup (`docs/mockups/graph-editor.html`) and the owner's three choices: the modulation matrix, the phone list built alongside the desktop Graph, and cells and settings editable at this step. Devices is retired: its dock tab, its phone drawer and its view (`device-chain.ts`) are gone, and the old patch drawing (`patch-view.ts`) with them. The Timeline still reads its lanes from `web/ui/devices.ts`.

- **The model** (`web/ui/entity-graph.ts`, pure): an entity's **feed rows** (each parameter with the scene inputs it reads and the expressions or presets it goes through; a gate is quiet; a feed that uses none shows its step, "× −1"), and its **modulation matrix**: drivers as rows (parameters, own nodes, racks), driven properties as columns (a colour's three channels as one), a link in each cell with its amount, blend and where it is written. Editing writes at that path (`writeAt`, `editCell`) and returns a new definition; the page replaces the entity with it, as the Inspector does.
- **Three levels, by crumbs** (`web/ui/graph-view.ts`): the scene (its inputs with their sources and settings; a card per entity with parameter meters, its feeds and its routes), an entity (feed rows, then the matrix), and an expression (what it takes, wired or a default; its settings; what it gives; its inside). An expression's user count shows wherever it appears ("◆ used 2×").
- **Detail:** a column at the side on a desktop, a sheet from the bottom on a phone. A cell edits its amount and blend (and, for a mix, what it moves toward); a rack's drives only add. A driver edits its numbers; a rack switches on and off; a feed's part opens its expression.
- **The phone:** the entity is a list: feed rows (cause → part → parameter), then a card per driver with its effects as chips. Live values throughout: meters, cells lit while they contribute, and an expression's outputs.

Not yet: the "make a copy of its own" button (it needs expressions a project keeps), wiring and adding (plan step 5), and the Inspector showing the Graph's selection (it still shows the entity).

Checked: on a desktop and a phone, the three levels open and close; setting energy → disc radius to 60 shows +60; switching breathing off; changing the halo's alpha to a mix; no errors. 263 tests.

### Step 66: a component kind is the one source; nothing else names one

The owner found code written toward the disc and the halo, which are only components of a general structure. Knowledge of the two kinds had leaked out of `src/library/components.ts`:
- the renderer kept its own list of each kind's properties;
- the page and the Hierarchy read `radius` and `fill.l/c/h` of the first component (`bodyOf`), to hit a touch, keep the selection in view and tint a row;
- the Hierarchy had a table of glyphs by kind;
- the Graph found a colour by matching `.l/.c/.h` in names;
- the ring template was still drawn by the old `shape` field;
- the debug panel listed the ring template by name.

Now a kind says, besides its properties, what code outside it may ask about (`ComponentKind` in `src/scene/entity.ts`):
- **its reach**, the length that says how far it extends from its centre;
- **its colours**, each three of its properties;
- **its glyph**.

Pure helpers read those and nothing else:
- `layout` gives where each component is (its offset, its scale, how far it reaches);
- `reachOf` gives how far the entity reaches;
- `colourOf` and `coloursOf` give its colours;
- `glyphOf` gives its glyph.

The page hits and frames an entity by its reach; the Hierarchy tints and marks it by its colour and glyph; the Graph groups a colour's channels as its kind names them; the renderer draws a kind by its name alone, checking the entity exposes every property the kind has. The ring template is made of a ring component, and `shape` is gone: every look is components. `bodyOf` is gone. The debug panel lists every template.

A touch now reaches to the farthest component, the circle's halo at 104 px rather than its disc at 80; the two circles still do not overlap.

Checked: a test holds each kind's reach to one of its lengths and each colour to three of its properties; layout, reach and colour are read from kinds. On a phone and a desktop: taps, holds, a steady four, the Graph's edits, no errors. 265 tests.

### Step 67: components nest, and anchor at their parent's edge

A component may name a `parent`, an earlier component of the same entity: its place is then its parent's, its x and y moved and scaled with the parent's, its scale multiplied by the parent's (Unity's transform hierarchy, in two dimensions). Anchored at the parent's `edge`, its reach is measured from the parent's reach rather than its centre. `layout` resolves both; the renderer, a touch and a frame read it, so the values an entity exposes stay its components' own (as Unity's local position is).

The circle's halo is a ring nested in the disc and anchored at its edge, its radius 24 px (the small circle's, 16 px): it keeps that far outside the disc however the disc grows. The node `halo.follow` (the disc's radius less its rest) and its link are gone, from the circle and the small circle.

A component nested in one not before it, or anchored without a parent, is refused.

Checked: a test of a body with a moon (moved and scaled with it) and a rim (5 px beyond its edge); the circle's halo keeps 24 px outside its disc through a tap. On a desktop, the amount slider at full swells the disc to about 120 px, red, with the halo just outside it. On a phone: taps, holds, a steady four, no errors. 266 tests.

### Step 68: the glow is its own component kind

The disc drew two things: its body and a soft glow around it, driven by its own `glow` property. Now the disc draws only its body, and the glow is a kind of its own (`glow`: radius, strength, spread and a fill colour; glyph ✺). The circle and the small circle each nest a `glow` in the disc, anchored at its edge, so it grows with the disc as the halo does. Energy, heat and breathing drive `glow.strength`; the redness mixes and the excited mood's hue drive `glow.fill` as they drive `disc.fill`.

Checked: with the amount slider at full the circle looks as it did before the split (body whitened, red glow outward, halo just outside). On a phone and a desktop: taps, holds, the Graph, no errors. 266 tests.

Open: a nested component cannot yet take its parent's colour, so the glow repeats the disc's three colour links.
### Step 69: a pad pressed first after startup plays (the owner's bug)

The owner, on an iPhone: after the app starts, a touch on a soundboard pad showed it playing and the scene reacted, but no sound came and it never ended. A pad plays on touch-down (`pointerdown`, so it answers at once), and the player makes its audio on first use. iOS lets audio start only as a finger lifts (`touchend`, `pointerup`), or on a click or a key, so audio made on touch-down stayed off: the sound was started on a clock that did not move, its marks at 0 s fired, and it never reached its end. Any later click (the ■, or the editor's Play) switched the audio on, which is why only the first press after startup failed.

The player now listens, from when it makes its audio, for every finger-lift, click and key, and switches the audio on there if it is off and the transport does not hold it, playing one silent sample for older iOS (`web/audio/player.ts`). A pad pressed first after startup now sounds as the finger lifts. Checked: type check, 266 tests (steps 66 to 68 merged in), build; on an emulated phone a pad plays and ends as before. Chromium does not hold audio back as iOS does, so the fix itself is checked on an iPhone.

### Step 70: the Graph as a DAW does modulation, phone first; plain words for the library

The entity level of the Graph follows `docs/mockups/graph-daw.html` (`web/ui/modulation-view.ts`):

- **What moves it:** a strip of tiles, one per driver (a parameter, an own node, a rack), each in its colour, with what feeds it in plain words and its value over the last few seconds.
- **One editor, always open,** showing the selection. Opening the Graph selects what was selected last, else what is moving most now. A tile shows its value over time, what feeds it (a feed's expression opens with a tap), its settings and a depth for each knob it moves. A knob shows its rest (a number, or a colour), its range and value now, a depth for each thing that moves it, and the drivers that could.
- **What you see:** a page of knobs per component. Each knob holds its rest, with a ring per thing that moves it in that thing's colour (three at most, then "+n"); a colour is a swatch, a mix toward a colour a dashed ring ending in that colour, a hue swing a band of hues.
- **Connecting is arm-then-tap:** with a tile selected, each knob it can move and does not shows a +. A depth is a slider (committed when let go; a double-click sets it to 0), with how it blends and, for a colour, the colour it mixes toward; ✕ takes it away.
- **The desktop:** the strip and editor beside the knobs (every page at once), the matrix below; a cell or a row selects its tile and knob. The detail column and the phone's driver cards are gone.

The model is pure and tested (`web/ui/entity-graph.ts`): `knobPages`, `cellsOn`, `canConnect`, `connect` (a link added where the driver's links are written: the entity's own, a rack's links, or a rack's `drives`; a colour gets three mixes toward the colour opposite its rest) and `disconnect`.

**Plain words.** The owner found names like "countWithin" read as internals. What the library offers now carries a `label`, and the editor shows it: presets and phases ("quick taps add up", "a steady beat", "eases"), expressions ("a pulse"), a kind's properties ("size" for a radius, "brightness", "shows" for a ring's alpha) and colours ("colour"). The scene's inputs show by their vocabulary labels ("beat" for hit, "hold" for note, "amount", "build-up"), a feed's step in words ("reversed" for × −1), and a setting by the preset it sets ("a steady beat · tolerance"). Names stay the identifiers in definitions.

Not yet, from the mockup: editing a curve on the curve, the + tile that builds something new, saying where an edit goes (circle default or this scene), undo, durations in beats. The expression level, the Inspector and the Timeline still show names.

Checked: 269 tests (knobs, connect and disconnect, labels); on a phone, the tiles, the editor, a + that connects and a ✕ that takes away; on a desktop, a depth, a blend and a rack switch edited, and no internal name in the energy tile's editor.

### Step 71: sounds that never end, after iOS took the audio (the owner's bug)

The owner, on an iPhone, after a while in the editor (with a screen recording running): every sound showed as playing, moved nothing on, made no sound and never ended. The audio was stopped and would not start again. Nothing in the app stops it while the scene plays, so iOS did: when a call, Siri or a screen recording takes the audio, Safari's can stay stopped or "interrupted" however often it is asked to start, and every sound played on it waits on a clock that does not move. Step 69's fix asks it to start at each finger-lift, which is not enough here.

The player now makes the audio anew when asking is not enough (`web/audio/player.ts`): audio a gesture asked to start that has not started 0.4 s later, or that is interrupted, is closed at the next finger-lift, click or key, and a new one made there; each sound that was playing plays on from where it was, and ends as it should. So a stuck sound costs one more touch. Checked: type check, 269 tests, build; on an emulated phone, with the audio forced off and asking it to start doing nothing (as iOS does), a pad played forever as the owner saw, and the next touch made the audio anew, the sound played on and ended. The fix itself is checked on an iPhone.

### Step 72: each sound's summary is a picture of it over time (the owner's ask)

The owner, of the Sounds list's lines of words ("2.6 s · 1 hold (note), 2 beats (hit) · → circle, small circle"): "a phase diagram would be a better summary". Each row now shows the sound as a strip over its length (`summaryStrip` in `web/ui/sounds.ts`), as the clip editor previews it on the wave: the waveform faint, each hold a band along the bottom, each beat a line, each level a line at its height through its curves, each in its shape's colour. Under it stay its length and who hears it; the full words are kept for a screen reader. A strip is drawn again only when its words or waveform change. Not done: a playhead along the strip while the sound plays. Checked: type check, 269 tests, build; on an emulated phone, the wind-up's row shows its hold, its beat and its followed amount.

### Step 73: Undo brings a deleted sound back on an iPhone (the owner's bug)

The owner, on an iPhone: deleting a sound and pressing Undo said "Couldn't bring Ice barrage sound back: this device's storage may be full", though nothing had changed. A sound's audio read from the store is, on an iPhone, a reference to a file the store keeps, and deleting the sound deletes that file: the copy kept for Undo could no longer be read, so putting it back failed, and the message blamed storage. Trimming keeps the audio before it for Undo the same way, and the store replaces that file when it writes the trimmed audio, so undoing a trim would have failed too.

Both now copy the audio into memory first (`inMemory`, `web/audio/store.ts`): a sound's audio before it is deleted, and before it is trimmed. If putting a sound back still fails, it is held while the page is open and the message offers Try again. Checked: type check, 269 tests, build; on an emulated phone, delete then Undo brings the wind-up back, and a trim to 1 s then Undo brings back all 2 s. Chromium keeps audio read from the store in memory, so the iPhone's case is checked on one.

### Step 74: loops in Play (the owner's ask)

The owner wanted a remixing surface: interactions that make events over time, from a few basic operations on signals (docs/loops-plan.md). Loops come first. In Play, a Loop button arms a recording that starts with the first act; pressed again, the loop closes there and plays straight away, over and over, while the person plays live on top. Loops stack, each its own length, each a ring with a playhead and a mark per act (a tick for a moment, an arc for a hold, a dot for a sound started). A tap on a ring mutes it; held, it offers Mute and Remove. Live only.

A loop records the person's **acts**, not what they cause (`web/acts.ts`): a hold of an entity's input started or stopped, and a source started or stopped. Gestures, keys, the Inspector's pads and the soundboard all act through it. Played back, an act does what the person did, under the loop's own owner in the Hand, so a pad in a loop starts its sound again and the sound gives its own signals to everyone listening. Nothing is written for sounds: a sound is a source a loop can start. Loops' own acts and sounds' signals are never recorded, which is the feedback guard. The loop model is pure (`web/sources/loop.ts`: record, close, advance with wrapping, let go); the button and rings are `web/ui/looper.ts`. Loops step with the scene, so pausing pauses them.

The plan gained the next stage, from DJ tools and loopers: momentary or latched, loop roll with slip, halve and double, Echo Out, decay per pass, a shared clock with quantize and tap tempo, an XY pad, slices, conditional trigs, mute per input.

Checked: type check, 279 tests (10 new for acts and loops), build; on an emulated phone in Play, four taps recorded and replayed (the circle turns excited without a touch), a second loop stacked, a tap muting the first; a pad recorded in a 3 s loop starts the 2 s wind-up again each pass; a held ring's Remove takes it away. Mockup and plan: `docs/mockups/loops.html`, `docs/loops-plan.md`.

**Then: acts carry a strength.** The owner's direction: signals carry values, and in Play the person changes their strength, so complex behaviour comes from outside the circle. An act has a `value` (1 unless said); the Hand holds a value per owner and reads the strongest, latched at its own strength; a loop replays each act at the value it was recorded with. Nothing gives a value other than 1 yet: the gestures that set it are the next choice. 280 tests.

### Step 75: one simple expression per input; intensity carried by the signal (the owner's simplification)

The owner: an expression is a behaviour, a response, and the circle should read as one per input: a tap, a pulse, energy. Rich behaviour comes from how the inputs are played over time, their timing and intensity (the signal surface built alongside, `docs/loops-plan.md`), not from wiring inside the circle. The core is unchanged.

- **The circle's feeds** (`web/entities/circle.ts`) are now one library expression per input: a tap (`hit`) → **a pulse** → energy; the amount slider (`expression`) adds to energy as it is; a hold (`note`) → **builds while held** (`swell`) → heat; the build-up slider (`mod`) → reversed → size. The quick-taps wiring that was there (a history, `countWithin`, ×0.7 and ×0.35, five steps) is gone: quick taps now give overlapping pulses, each from where the last one is, rather than bigger ones.
- **A pulse is as high as its beat is hard.** `PULSE` takes its `height` as the beat lands (a `latch`), and the circle feeds it the hit's own value: a hit of 0.4 gives a pulse 0.4 high. A finger tap gives 1, so a single tap now swells the disc 40 px rather than 28.
- **A new library expression, `swell`** ("builds while held"): an envelope with its build and release as knobs; the hold's `adsr` moves into it.

The Graph shows each line plainly: "fed by beat, amount, a pulse", and "builds while held" for heat.

Checked: 280 tests, among them one where a beat of 0.4 gives a pulse 0.4 high and a beat of 1 a full one, and the feed rows of energy and heat each being a single expression; on a phone and a desktop, taps, holds and the Graph, no errors.

### Step 76: a touch's strength, from its properties (the owner's ask)

The owner: in Play the person changes the strength of a signal with gestures, so complex behaviour comes from outside the circle; and the strength should not be coded for any gesture, but come from properties. So the gestures measure **touch properties**, and the bindings say, as data, how they make a strength:

- **Touch properties** (`TOUCH_PROPERTIES`, `web/ui/gestures.ts`), each measured from where the touch landed, where it is now and the entity's centre and reach: `centre` (1 at the entity's centre, 0 at its edge, where it landed) and `rise` (how far it has slid up since, −1 to 1 over 160 px). A new property is one entry there; nothing else reads them.
- **A strength is data** (`Strength`, `web/bindings.ts`): terms, each a property mapped in a line (`{of, from, to}`), added and kept within 0 and 1. None: always 1. The default binding is strongest at the centre and softer toward the edge (0.4 to 1), and sliding up adds up to 0.6, down takes it away. Dropping either is deleting its line. (Sliding no longer does since step 218: a finger that moves drags.)
- The tap and the hold carry the strength as their value (step 74's acts); a finger that moves gives its hold again at the new strength when it changes by 0.02 or more. A loop records those changes and replays them; a ring shows a hold whose strength changed as one arc.

What a strength does is the listener's own: the circle's pulse is as high as its beat (step 75), so a soft tap gives a small pulse with no change to the circle.

Checked: type check, 283 tests (a strength from properties; a changing hold recorded and replayed as one mark), build; on an emulated phone a tap at the circle's centre swells it more than one near its edge, and on a desktop a hold landing near the edge reads 0.73, 1.0 after sliding up 120 px and 0.13 after sliding down; loops record and replay as before.

### Step 77: a hold builds toward how hard it is held, from primitives only (the owner's ask)

The owner: signals carry values, and those values decide what an expression calculates; built from the primitives we have, with no new construct unless there is a gap. There is none: following a value over time is what the library's `transition` and `limitRate` already do with `previous`, `latch`, `age`, `compare`, `divide`, `curve` and `mix`; a rate of change (a velocity) is the change since `previous` over the step's `age`.

- **`swell`** ("builds while held", `src/library/expressions/index.ts`) is now made of those primitives rather than an envelope. Each time what it is given changes, it starts again from where it is, and eases toward the new value: over `build` seconds, easing out, when higher; over `release` seconds, springing a little past, when lower. Each direction's `age` is limited to its own time, so it comes to rest.
- So a hold's strength (step 76: from where it lands and how far the finger slides) decides the heat: half as hard builds half as much, sliding changes it as it goes, and let go it springs back from wherever it got to. A full hold behaves as before.
- **Knobs anywhere a number goes.** An expression may write "$build" in any numeric field of its inside (here an `age`'s limit); the type says so now (`Knobbed`, `src/scene/expression.ts`), as the code already allowed.

Checked: type check, 284 tests, among them: a full hold eases out over 2.5 s, a hold half as hard builds half as much and stays there, and let go it springs past calm and comes to rest; the scene still rests. On a phone and a desktop, taps, holds and the Graph, no errors.

### Step 78: a sound played again fades out under itself (the owner's ask)

The owner: playing the same sound again cut the old play off abruptly. Playing a sound stops that sound's earlier play first; that stop faded over 20 ms, short enough to sound like a cut. A sound played again over itself now lets the old play fade out over 150 ms (`RETRIGGER_FADE`, `web/audio/player.ts`) while the new one starts at full volume beneath it. Stopping a sound outright (a toggle, deleting, trimming) keeps the 20 ms fade.

Checked: type check, 284 tests, build; on a phone, the page loads with no errors.

### Step 79: the Graph opens on what the entity responds to (the owner's ask)

The owner: at a glance, an entity's inputs, the expression that answers each and what it targets; drilling into an expression is where the detail, and a rich graph, belong. The top of an entity's Graph is now **What it responds to** (`web/ui/responses-view.ts`): one line per parameter its feeds give, in plain words, *beat + amount › a pulse › energy → size, brightness, shows*, with a small graph of the answer.

- **Worked out, not recorded.** `exampleOf` (`web/ui/entity-graph.ts`) runs the entity's own feeds alone on an example of what the line reads, two beats, the second half as hard, or a hold held, then held lighter, then let go. The engine is pure, so the picture is the same calculation the scene does, and it shows what strength changes.
- **Tapping a line opens it in place:** the graph larger, the input faint behind the answer; the expression's settings as sliders, in its own words ("seconds to fall back"); and **inside ›** to the expression itself. A scene that gives the entity its own feeds keeps the sliders still, as the editor below does.
- The step-70 view (tiles, knob pages, depths) follows under **How it looks**. A feed step that multiplies by 1 reads "as it is".

Checked: type check, 285 tests, among them: the energy line's example peaks at 1 then 0.5; the heat line builds, eases toward half when held lighter, and springs past calm when let go. On a phone and a desktop: the lines, opening one, a slider changing the circle, and inside › to the expression, with no errors.

### Step 80: several points of a level lane, chosen with a box (the owner's ask)

The owner: "multi selection of points would be nice". Their choices: a box, and delete, drag together and one curve for all. A drag across empty level lane (which did nothing since step 63) draws a box; let go, the points inside are chosen: one as one, several together. Several chosen are lit; dragging any of them moves them all by the finger's move in time and value (`moveGroup` in `web/sources/levels.ts`: the time is held back so none passes a point left behind or the sound's ends, each value kept in range); the detail names how many and their span, sets one curve for every segment after them (`setCurves`), and deletes them (`removePoints`, and the Delete key). Each is one Undo step. Touching one of them without dragging chooses just it; touching empty lane still adds a point. The choice lets go when anything else is chosen or the lane's points change otherwise (Undo, a point added). Checked: type check, 286 tests (steps 74 to 79 merged in), build; on an emulated phone, a box chose 4 of the wind-up's 6 followed points, a drag moved all 4 by 0.16 s and down (one held at 0), Step set their curves, Delete 4 removed them, and Undo brought them back.

### Step 81: loops land on a 1/16 grid, on a shared tempo (the owner's ask)

The owner: taps should land on a beat or a note, thinking in tempo and measures, at 1/16 for now; tempo, because it lets loops agree with each other. Mockup: `docs/mockups/tempo.html`.

- **Loops are timed in beats** on one shared clock (the looper's, moved on each step by `dt / period`, the period being the metronome's). Changing the tempo speeds every loop together.
- **With the grid on** (the default), what a loop records lands on the nearest sixteenth of that clock, and its length rounds to whole beats (at least one). A loop plays in step with the clock from where it began (its `origin`), so stacked loops agree, and one closed a little late still lands on the one. A live tap is never held back: only what the loop keeps moves. `close(recording, now, {grid, beat})` and `play(loop, n, now)` in `web/sources/loop.ts`; an act played after a length rounded down comes round to the start.
- **The tempo bar**, in Play above the loops (`web/ui/looper.ts`): the tempo in BPM, which tapped three times or more sets the tempo from the gaps (`tapTempo`, `web/sources/tempo.ts`, the last four gaps, a gap over 2 s starting again); one 4/4 measure in sixteenths with the current one lit; and the grid, 1/16 or off. Off, loops keep the timing as played, still in beats. The tempo is the metronome's, shared with the top bar (`setTempoPeriod` in `main.ts`), now on a step of 0.01 s.
- A ring shows its length in beats ("4♩") and a dot for each beat.

Not done: the metronome's own beat is not yet in phase with the loops' clock; the clock pauses while the page rests with nothing playing (armed, it runs). Other grids (1/8, triplets) and quantize strength are for later.

Checked: type check, 289 tests (alignment, wrapping, the measure's sixteenths, tap tempo), build; on an emulated phone the tempo bar shows and lights its sixteenths in turn, tap tempo sets the tempo, a recorded loop's length is whole beats, the grid turns off; loops record and replay as before.

### Step 82: an adaptive grid: each beat chooses eighths, sixteenths or triplets (the owner's ask)

The owner: a fixed 1/16 grid snaps, but will not hold syncopation or threes; use several grids and whichever fits. Choosing the nearest line tap by tap would always pick the finest grid (every eighth is a sixteenth), and the union of 1/16 and triplet lines is only 1/12 beat apart at its closest (42 ms at 120 BPM), within a finger's wobble. So **each beat chooses**, over all its taps together (`alignAdaptive`, `web/sources/tempo.ts`):

- The grids, plainest first: eighths, sixteenths, eighth triplets (`GRIDS`). Each tap costs its distance squared to the grid's nearest line, or the whole tolerance squared if it is farther than the tolerance; a finer grid carries a cost (a quarter of the tolerance squared for sixteenths, 0.35 for triplets), so it wins only where the taps clearly need it.
- The tolerance is 60 ms in beats at the tempo, at most a tenth of a beat (`toleranceAt`). A tap farther than that from every line of its beat's grid stays as played, so a deliberate push or lag survives.
- Lines are counted in whole **ticks**, 12 a beat (eighths 6, sixteenths 3, triplets 4), so every line is exact and nothing drifts.
- Only a tap's start chooses its beat's grid; a release and a change of strength follow it, and a release never lands before its start. A tap just before a beat counts as that beat's, early.
- `close` takes the placing rule from the caller (`Align.place`), so the loop model knows no grid; the loop keeps the grid each of its beats chose, and a ring's beat dot shows it (green for sixteenths, amber for triplets).
- The grid button reads **grid auto** or **grid off**.

Checked: type check, 290 tests (eighths, a sixteenth in one beat only, triplets exactly a third apart, a far tap kept, an early tap, a release following), build; on an emulated phone a recorded loop shows a sixteenth beat in green, the grid turns off, loops record and replay as before.

### Step 83: sounds overlap themselves, in a pool of voices (the owner's ask)

The owner: a sound played again cut itself off, as one source; sounds should overlap, with some pooling. Each play is now a **voice** (`web/audio/player.ts`):

- **Played with overlap** (a pad, and so a loop, through `sounds.restart`), a sound plays over itself, each voice to its own end. Played without (the Sounds panel's play, the clip editor), it starts again as before, the old voices fading out under the new over 150 ms (step 78).
- **The pool:** at most 6 voices of one sound (`VOICES_PER_SOUND`) and 24 in all (`VOICES`); past either, the oldest fades out over 150 ms to make room. A Web Audio source node plays once and cannot be reused, so the pool limits voices rather than reusing nodes, as game audio engines cap and steal voices.
- **Each voice follows its own marks** (a follower per voice, `web/ui/sounds.ts`), and what a sound gives is the voices' largest of each word (a direction, the larger lean), as two sounds' already are. A sound's levels ease back to rest only when its last voice ends.
- `playing(id)` is the newest voice, whose playhead the panels show; `voices(id)` all of them; the ■ and `stop` stop every voice.
- Made anew after iOS took the audio (step 71), every voice plays on.

Checked: type check, 293 tests (three new, on a stand-in for Web Audio: voices overlap and end on their own, a play without overlap starts again, the pool's limits and the stopping of every voice), build; on an emulated phone three quick presses of a pad start three voices and stop none, the pad shows playing until the last ends 2 s after it began, and the ■ stops them all.

### Step 84: a line opens to one big phase diagram, its settings as handles (the owner's ask)

The owner, after step 79: the settings it showed ("seconds to build up") read as written for that one expression, and a list of the expression's parts was too verbose; what they wanted was "a giant phase diagram that tracks input values", with handles on it (mockups `docs/mockups/expression-parts.html`, then `docs/mockups/expression-phase.html`).

- **One diagram** (`web/ui/responses-view.ts`): time across, what comes in (a band for a hold, a stroke per tap, as tall as its value) and what the expression answers; nothing else.
- **Live, else an example.** Each line records, every frame, its inputs, its parameter and what starts its handles, for the last 4.5 s. While an input it reads has moved in the last 3 s, the diagram draws that, with a "now" mark; otherwise it shows the example, the entity's own feeds run alone (a hold at full, lighter, let go; two beats, the second half as hard).
- **Handles from the expression's data, not the view.** A knob may say where it acts (`Knob.starts`: what starts a time; `Knob.bends`: the time a curve bends, `src/scene/expression.ts`). A time is a span from there, its end dragged; a curve is a point on the middle of its span, dragged up or down through the curves. Where a span starts is found by changing the time a little and seeing where the answer first moves (`startOf`), so a build and a spring back, both started when the hold changes, each sit on the change they shape. Live, a span starts at the latest firing or the latest change in what comes in, as a firing one step long can fall between two frames.
- **Swell's curves are knobs** (`easing`, `springing`), and a named choice such as a curve may be written as a knob (`Knobbed`).
- **Editing.** Dragging redraws the example as it moves, the expression's own dashed behind; letting go writes the knob on this entity's use of the expression. The line then says "changed here", and ↺ takes every change back. A scene that gives the entity its own feeds shows the handles still. The step-79 sliders are gone; "inside ›" still opens the expression.

Checked: type check, 294 tests, among them: the heat line's handles are build, release and their two curves, the build starting as the hold lands and the spring back where it is held lighter; the pulse's rise starts where its beat is fed from; a shorter build is higher sooner. In a browser emulating a phone: four handles, dragging the build to 1.18 s marks the line changed, a curve steps easeOut → elasticOut, ↺ restores 2.50 s. On a desktop, the keys for a tap and a hold turn the energy and heat lines live, with handles, and they settle back to the example. No errors.

### Step 85: a segment can wobble: a damped oscillation, with knobs (the owner's ask)

The owner, of a build-up lane: a helper "that allows me to generate sine waves or oscillations between 2 points, but they trend downwards", with knobs to tweak it. A level lane's segment has a sixth curve, **Wobble** (`web/sources/levels.ts`): a damped oscillation riding the smooth line from one point to the next, `smooth(a, b, f) + depth · e^(−damping · f) · (1 − f⁶) · sin(2π · cycles · f)`. The last factor brings the swing to nothing at the far point, so the segment lands exactly on it, whatever the knobs. A wobbling point keeps its knobs (`wobble: {cycles, depth, damping}`, defaults 4, 0.15, 2; `WOBBLE_KNOBS` gives their ranges); `setWobble` keeps them in range, `checkLevels` checks them, and a value that swings past the word's range is held inside it as it plays. Following loudness never guesses a wobble. In the clip editor the curve picker shows six (three across on a phone), and a wobbling segment's detail shows a slider per knob, the lane redrawn as it moves, one Undo step per drag. Not done: a formula of one's own for a segment (proposed next: a small pure parser in `src/`, each free name a knob, Wobble becoming a built-in formula). Checked: type check, 296 tests, build; on an emulated phone, the wind-up's amount lane given two points, the segment between them set to Wobble, Cycles moved from 4 to 8, the lane redrawn with eight swings dying into the second point, no page errors.

### Step 86: a beat can be added on a phone: a hint, an Add beat button, and the lane keeps the touch (the owner's report)

The owner, on an iPhone, with an imported sound's beat lane open: "I can't seem to add a beat". The lane was empty and silent about what it was for, while a touch on the wave above it only moves the cursor; and the beat lane, alone of the lanes, let the browser take a finger's vertical wander as the sheet's scroll, which cancels the touch before it can place a beat. Now: an empty beat lane says "touch here to add a beat", an empty hold lane "drag here to add a hold", a level lane "touch here to add a point" (larger and brighter than before); on a phone the beat lane keeps its touches (`touch-action: none`, as a level lane's), a horizontal drag still scrolling it; and the add button, shown with a beat lane as **Add beat**, puts one at the playhead or the cursor (as H does). The lane, the button and H share one `addBeat`. Not reproduced in an emulated phone (Chromium placed the beat on a touch before and after); the cause on iOS is inferred. Checked: type check, 296 tests, build; on an emulated phone, the wind-up's beat lane: Add beat and a touch each added a beat, and with its beats removed the lane showed its hint.

### Step 87: the phase diagram's handles, exact live, grabbable, on one phone screen (the owner's ask)

The rough edges of step 84, each fixed:

- **Live handles sit where they act.** The Graph now records at every engine step, not every frame (`GraphView.step`, called by `web/main.ts` after each step while the Graph shows), so a firing one step long is never missed. Where a time acts is found the same way live and in the example (`actsAt`, `web/ui/entity-graph.ts`): the run is kept just before each firing of what starts it, then carried on with the time changed a little, and the time acts there if the answer moves before the next firing. Live, the recorded inputs are run again (`runOn`) whenever a new firing comes in, and the last firing it acts at is used: a hold's build sits where it was pressed, its spring back where it was let go, though both start when the hold changes.
- **A short time is a point.** A span narrower than 24 px (the pulse's 0.06 s rise) is drawn as a point where it ends, on the answer (the peak), dragged sideways. Every handle has a circle 44 px across around it to find with a finger.
- **One phone screen.** On a phone the diagram is 340 × 250; opening a line brings it into view (`reveal`), and the line, the diagram and its legend fit above the tab bar.

Checked: type check, 294 tests, among them: in the example the build acts only as the hold lands (0.2 s) and the spring back where it is held lighter and where it is let go (2 s, 3.2 s). In a browser emulating a phone: the heat line and its legend end at 582 px of 664, above the tabs; the pulse's rise is a point on its peak, dragged from 0.06 to 0.20 s and taken back with ↺. On a desktop, a held key shows the build from the press and the spring back from the let-go. No errors.

### Step 88: behaviours, assignable to any component and explained in the Inspector (the owner's ask)

The owner: redness and breathing "have no clear interface that tells you how they work and where they come from and what's feeding into them. They seem intrinsic to the circle rather than something that could be assigned to any component." Decided with the owner: mockup first (`docs/mockups/inspector-behaviours.html`), a behaviour as a card under its component as in Unity's component stack, and what drives one picked when it is added.

- **A behaviour is a form of rack** (`BehaviourUse`, `src/scene/entity.ts`): one library expression, `on` one of the entity's components, with what drives each of its inputs (`in`), its knobs, the properties it `moves` (each a link from one of its outputs, the first if none is named, with `scale`, `blend` and `toward`), and any events. It is assigned and removed as any rack is; `buildRack` builds it as the expression's nodes under the rack's name. `instantiate` refuses one on a component the entity has not got, or one that moves something outside its component and what hangs off it (`isWithin`).
- **Four library behaviours** (`src/library/expressions/index.ts`, named in the registry): **breathes** (an oscillator, knob `period`), **tints past a line** (`tint`: a compare against `$line`, eased by a transition), **trembles** (`tremble`: the old shake), **swings on a steady beat** (`swing`: the old mood, its states node now `amount`, with `detected`, `tempo`, `excited`, `calming` and `excitedBeat` as outputs for events).
- **The circle** (`web/entities/circle.ts`) keeps only its gate on the beat (announced as "hit") and the links that show its parameters. Breathing, redness, shake and excitement are behaviours on its disc, all four assigned by the scene; the small circle's breathing is one too. Its mood is read as `excitement.amount` (`"excitement.amount=excited"`).
- **The Inspector** (`web/ui/inspector.ts`, `web/ui/behaviours.ts`) groups the properties under their components, nested as they hang off each other, each named by its kind's label. A property's tags name what moves it: a parameter, or a behaviour, whose card a tap on the tag opens. Each behaviour is a card under its component: closed, its name, what drives it → what it moves, a trace of its last seconds and an on/off switch; opened, **what drives it** (a pick per input from the entity's parameters and properties, and its knobs as fields and a curve picker), **how it works** (the expression run alone on an example of what drives it, swept over the source's range, drawn as a band and the answer), **what it moves** (each target with how far or the colour it mixes toward, ✕, and "+ also move…"), and Remove. Every component has **+ Add behaviour**: the library, what drives it, what it moves.
- The Devices chain, the Graph's matrix (a behaviour's moves are its cells; connecting writes a move) and the Timeline's state lanes read behaviours too.

Not done: a scene input (a tap, a hold) cannot drive a behaviour directly; it reaches one through a parameter its feeds give, since a scene's inputs go into the feeds, not the entity's patch. The diagram's handles are not draggable here (the Graph's are); the knobs are fields. Adding opens in place under the component, not as a bottom sheet.

Checked: type check, 302 tests, among them: a behaviour on a component the entity has not got, or moving outside it, is refused; tremble added to the glow builds and taken away leaves the circle as it was; redness's example is untinted below the line, fully tinted past it and back. In a browser emulating a phone and on a desktop: the disc shows its four behaviours; the redness tag opens its card in view; its line changed to 100 rebuilds; shake switched off; trembles added to the glow, driven by energy, opens there. No errors.

### Step 89: a trim handle holds through a drag, zoomed in, and nothing in the editor is selected (the owner's report)

The owner, on an iPhone: "the handles on the trim drops mid drag", "when I zoomed in", "and there's selection happening over the component". The wave allowed the browser vertical panning (`pan-y`); zoomed in, the wave scrolls sideways too, and iOS, which does not reliably keep to one direction, took the finger's wander as a scroll and cancelled the drag. On a phone, while trimming, the wave now keeps its touches (`touch-action: none`, as the beat and hold lanes since step 86, whose hold edges dropped the same way). Zoomed in, a handle held within 32 px of either side of the lane scrolls the sound along under it, each frame, faster the nearer the side, so it can be taken past what shows (`edgeScroll` in `web/ui/clip-editor.ts`). The lanes, chips and toolbars are never selected: no highlight and no image callout on a long press. Not reproduced exactly (no iOS browser here). Checked: type check, 296 tests, build; on an emulated phone zoomed in three times, the start handle dragged with a vertical wobble to the lane's right side and held there followed the sound as it scrolled, and the editor reports no selection.

### Step 90: a sound can loop its own wave, its marks with it (the owner's ask)

The owner: "the ability to loop a sound itself outside of a beat, it just loops the wave form itself when it ends". Their choices: set per sound; its pad starts and stops it; its marks repeat every pass. A sound has a **Loop** switch (`loop` on `SoundRecord`, `web/audio/store.ts`), beside Play in the clip editor. A looping sound plays round its length without a seam (Web Audio's own loop, `web/audio/player.ts`: round the part played, not a long file's whole buffer) wherever it plays: its pad, the Sounds list, the clip editor, a loop in Play; it ends only when stopped. A voice tells whether it loops and how far it has `travelled()`, its `position()` wrapping to 0. Its marks follow each pass (`web/ui/sounds.ts`): each time round, what lay between the last step and the end is given, then a new follower starts the pass from 0, so a beat fires every pass and a hold starts again; its levels play from the wrapped position. Its pad, marked ⟳, starts it and, playing, stops it (`restart`), so loops do not pile up, as one-shots' voices do; a loop in Play that replays the pad starts and stops it in turn. Switched while playing, a sound goes on from where it is, looping now or not. Recording along plays it once. The toolbar's switches now show they are on on a phone, where a tap's lingering hover had hidden it. Checked: type check, 303 tests, build; on an emulated phone, the wind-up set to loop, its pad tapped in Play: still playing after 35 s, the circle swelling every 2 s (the sound's length) throughout, its pad saying "playing: stop"; a second tap stopped it.

### Step 91: a looping sound sets no loop points (the owner's report, resolved)

The owner, on an iPhone: a sound set to loop is silent when played or previewed in the sound editor, though its pad in Play loops it. Not reproduced in an emulated phone (Chromium plays both). The one part of the loop that iOS Safari is known to mishandle, a source's `loopStart` and `loopEnd`, is no longer set: a looping source goes round its whole buffer, and a file longer than what is played loops a buffer of that part alone (`web/audio/player.ts`). Whether this is the cause is not known: the pad's loop played with them set. Resolved: the owner restarted the app and the editor's Play and Preview of a looping sound sounded; the silence was the running app (an old version kept by the installed app, or its audio session), not the loop. Checked: type check, 303 tests, build; on an emulated phone, the editor's Play and Preview of a looping sound sounded and kept going.

### Step 92: the editor cleaned up: one grid, one type scale, icons in place of explanations (the owner's ask)

The owner: the hierarchy and the spacing were not clean, especially the explanatory texts; use icons and pictures, and a proper grid. Built as the mockup `docs/mockups/ui-cleanup.html` showed, every panel at once:

- **One grid and scale** (`web/index.html`, `:root`): spacing 4/8/12/16/24 px, a 44 px row for anything a finger taps, two radii, four type sizes (11 label, 13 body, 15 title, 20 head).
- **Icons** (`web/ui/icons.ts`, new): stimmy's own small line icons, no dependency: each component kind, property, input shape, library expression, action and panel. `decorateIcons` puts them on the panel heads, tabs and the phone's tab bar; the transport and the Play/Edit switch are icons.
- **Hierarchy**: each row is the entity's icon in its colour, its name, its activity and the eye; a template shows as a pool with "lit / size".
- **Inspector**: the entity's icon, name and its components' icons; Position on one line, the sign inside each field, reset an icon; each component a card; a colour is one row with its swatch; tags are 20 px pills (icon, name, amount); a component's place shows only while something moves it; behaviours are rows of badge, name, "source › targets", trace and switch, opened into Driven by, How it works and Moves; Inputs' pads in a grid with what drives each beneath.
- **Graph**: each line one row: the input as a chip with its shape's icon › the expression's short name or the step as an operator (× −1, =) › the parameter, and its trace; the long words ("builds while held") are a tooltip. "How it looks" and "What moves it" become one heading, Moves.
- **Timeline**: lanes grouped under their component and named by its words; a colour is one lane drawn in the colour it was; a place that does not move is left out; "N lanes hidden" goes.
- **Console**: the filter is a segmented switch (all, or one entity); Clear an icon.
- **Sounds**: empty, one drawing, one line and Import and Wind-up side by side; Import an icon in the bar; play, stop and delete as icons. The clip editor is left as it is.
- **Fewer words**: sentences under headings, hints and the Project's intro go; what they said is carried by an icon, a label, a tooltip or the drawing beside it.

Checked: type check, 303 tests, build; every panel on an emulated phone and on a desktop, with no page errors.

### Step 93: a trim keeps the rest; Apply cuts it (the owner's ask, reverting step 46's cut)

The owner: "when trimming audio, you throw away the rest of the data, but I want to revert that. I want to just scope it to the trimmed region, but if I want to go back and expand it or edit it later, I can. But there should be an option to apply". Their choices: Trim silence narrows too, waiting for Apply; marks and levels outside are kept, unheard; the whole wave stays shown, the outside dimmed. A sound has a **part** (`part` on `SoundRecord`, in the file's seconds; missing, all of it; `Part`, `partOf`, `setPart`, `marksIn` in `web/sources/trim.ts`). **Trim** sets the part to the selection and **Trim silence** narrows it to the sound within its quiet ends, each one Undo step, nothing cut; the handles start on the part's edges, so dragging one out and Trim widens it, and selecting all of it and Trim makes it all again. **✓ Apply** cuts the audio, marks and levels outside the part for good (the old trim), and Undo brings them back while the sound stays chosen. A voice plays a part of its buffer (`web/audio/player.ts`: `start`, `end`, a position within them); a looping part loops a buffer of that part alone, with no loop points. Its follower hears only the marks within its part (`marksIn`, kept per marks and part). Everywhere a sound plays, it plays its part; in the editor, Play with a selection plays the selection, even outside the part, to hear what widening would bring. The editor dims the outside over every lane; the Sounds list gives a trimmed sound's length as "1.00 s of 2.00 s". Checked: type check, 306 tests, build; on an emulated phone, the wind-up trimmed to 0.60 to 1.60 s (dimmed outside, Apply offered), played for its 1 s, widened to 0.20 s, made all again, trimmed again and applied (1.00 s long, the rest gone), and Undo brought the rest back with the part.

### Step 94: loops fade and halve: decay per pass, and ½ and ×2 on a ring (the owner's ask, from DJ tools)

The owner: "proceed to implementing the rest of the rich interactive environment that drew inspiration across domains such as DJing and DAW software"; their choice for this pass, the plan's next two (docs/loops-plan.md): decay per pass, and halve and double. Both are operations on a loop, pure, in `web/sources/loop.ts`. **Decay**: a playing loop has a `decay`, the share of strength each pass loses; its acts start at (1 − decay)^pass of their strength (`levelOf`), and once that is below `FADED` (5%) it lets go of what it holds and ends (`faded`); setting it again (`setDecay`) makes it whole again. A source started by a fading loop starts quieter: an act's strength now reaches its source (`createActs`), and a sound plays at it (`restart(id, strength)`, a voice's gain). **Halve and double**: a loop keeps what it was made from (`made`); `resize` gives it at half or twice its length (`windowOf`): halved, its first part, a hold cut at the end let go there; doubled, back towards the whole, and past it the recording again; never shorter than a quarter beat nor longer than four times what it was made from; `reshape` plays it in place on the same clock, letting go of what it held. A ring's menu (held, or a right click) offers Mute, **½**, **×2**, **Fade off / slow / fast** (10% or 30% a pass) and Remove; a ring draws its marks and length again when resized, and fades on screen as it fades. Checked: type check, 308 tests, build; on an emulated phone, a 5-beat loop halved to 2.5 and 1.25 beats and doubled back to 5 and 10, its marks following; at 1.25 beats with Fade fast it fell 70%, 49%, 34% ... 6% and removed itself after 9.7 s.

### Step 95: time markers in the sound editor, and snapping to them (the owner's ask, a quick pass)

The owner: "let's add time markers in the sound editor so that you can see where, just for reference, and allow snapping". A sound keeps its **time markers** (`markers` on `SoundRecord`, in the file's seconds, in order; `toggleMarker`, `snapTo` in `web/sources/markers.ts`). **⚑ Marker** (and the M key) adds one at the playhead or the cursor, or takes away the one there; each is one Undo step. They are drawn over every lane as a dashed yellow line with a flag at the top. **Snap** (on by default) lands what is dragged within 12 px of a marker on it: a beat placed or moved, a hold drawn or its edges, a level point, a trim handle. Not yet: dragging a marker, naming one, or snapping to beats of the tempo. Checked: type check, 309 tests, build; on an emulated phone, markers at 0.50 and 1.00 s, and a touch on the beat lane just past 1.00 s placed the beat at 1.00 s.

### Step 96: playback speed in the sound editor, for placing marks precisely (the owner's ask)

The owner: "also have playback speed for precise mark placement". The sound editor's **Speed** button goes 1×, ½×, ¼× (and is lit when slowed). The editor's own playback plays at it: Play, a touch on the wave, Record along, and switching Loop while playing; switched while playing, the sound goes on from where it is at the new speed. Pads, Preview and loops in Play stay at 1×. A voice has a `rate` (`web/audio/player.ts`: the source's playback rate, and its position moving at that speed), so the playhead, the marks it gives the scene, and Record along, which times presses by the sound's position, all follow the slowed sound: a beat tapped at ¼× lands where it was heard. Web Audio slows as tape does, so slower is lower. Checked: type check, 310 tests, build; on an emulated phone, the 2 s wind-up played for 2.0 s at 1× and 8.0 s at ¼×.

### Step 97: mappings: an input straight to properties, in a mode (the owner's ask, from DAW and DJ practice)

The owner asked for signals that edit a component's properties directly. Set against DAWs and DJ controllers, inputs driving changes was already the right model; four things were missing, and this step adds three of them: a mapping can target any property directly, it is seen and removed in the Inspector, and it has a mode. Built as the mockup `docs/mockups/mappings.html` showed, with the owner's defaults; the decisions, the mode table and what is not built are in `docs/mappings-plan.md`.

- **A new blend, set** (`src/core/link.ts`, `graph.ts`): a link that replaces a property's rest with its offset plus its value, before adds, multiplies and mixes. The last set wins.
- **A mapping is a form of rack** (`src/scene/entity.ts`): an input word, a mode (set, nudge, toggle, hold), a glide, an amount, and targets each with its own range. Built from primitives; assigned and removed like a rack. The scene hears its input once it is assigned.
- **The example**: the circle's **rise** mapping: build-up sets the disc's size from 80 to 135 and its colour from light blue to red at once. It replaces the feed node that made build-up shrink the disc.
- **The Inspector** (`web/ui/mappings.ts`): a Mappings section of cards (From, Mode, glide, To with ranges or colour ends, + Target, Learn, Now, Remove); + Mapping from the inputs as chips; Learn, which outlines every property to tap; a tag in the mapping's colour on each property it sets. Feeds are listed read-only beside them.
- **Devices** (`web/ui/devices.ts`): a mapping is one device of its own kind.

Not built: snap to the beat (needs the tempo grid, which lives in the page), feeds as mappings and parameters as macros, a mapping narrowed to one sound, and the Graph drawing a set apart from an add.

Checked: type check, 318 tests (8 new in `test/mappings.test.ts`), build; the Inspector on an emulated phone (open a card, + Mapping, Learn, Done) and on a desktop, with no page errors; on the page's scene, build-up 0, ½ and 1 give the disc size 86, 112 and 135 and a colour from light blue through violet to red.

### Step 98: Clear all in the sound editor (the owner's ask)

The owner asked for one button that removes every edit of a sound. **⌫ Clear all**, next to Undo and Redo in the sound editor, empties the marks, the levels and the time markers, and plays the whole sound again (the part kept is dropped). It is one Undo step: ↶ or the status line's Undo brings everything back. It keeps the sound's Loop setting, which is a setting rather than an edit, and it cannot bring back audio already cut with ✓ Apply. It is greyed when there is nothing to clear, and while recording.

- `hasEdits` (`web/sources/trim.ts`) says whether there is anything to clear.

Checked: type check, 319 tests (1 new in `test/trim.test.ts`), build; on an emulated iPhone, two markers and three marks set, Clear all left none (and greyed itself), Undo brought all three marks back, no page errors.

### Step 99: momentary or latched, the gesture rule for every effect (the plan's next stage, (4); mockup docs/mockups/dj.html, 1)

Every effect on a loop now follows one rule, after Pioneer's Pad FX and the Kaoss Pad's Hold. Pressing an effect turns it on at once. A quick tap keeps it on (latched), as a tap always did. Held for 300 ms or more, it lasts only until the finger lifts, and then the ring is exactly as it was. A held button is lit, and a line above the ring's menu says "tap keeps · hold: only while held". Enter or Space latches.

- `momentary(button, apply)` (`web/ui/momentary.ts`) is the rule, written once. `apply` acts and returns how to undo itself, or nothing when it could not act. Any later effect (roll, echo, the XY pad) uses the same helper.
- In the ring's menu, Mute, ½, ×2 and Fade are momentary or latched; Remove is not.
  - A held ½ or ×2 puts the loop it played back, in step with the clock.
  - A held Fade puts back its decay and how far it had faded.
  - A held Mute plays the loop again.
  - Mute no longer closes the menu.

Differs from the mockup: a quick tap latches, rather than a double tap or a slide onto 🔒, because a tap already latched and a momentary tap would be too short to hear.

Checked: type check, 321 tests (2 new in `test/momentary.test.ts`), build; on an emulated iPhone, a loop of 5 beats, a tap on ½ gave 2.5 and kept it; ×2 held gave 5, lit, and gave 2.5 again on lifting; Mute and Fade held came back on lifting; Enter on Fade latched it to slow; no page errors.

### Step 100: six visual studies from disc, ring and glow, and what the core needs (the owner's ask)

The owner: scenes of different kinds (orbitals, particles, light shows, tessellations) to play with visual relationships, made only from today's components, to find what the core needs for rich audio-visual experiences. Six studies (orbitals, particles, a light show, a tessellation, ripples, a mandala), each answering a tap, a hold, build-up and sounds; the findings and a ranked design list in `docs/visuals-gaps.md`.

- **The scenes** (`web/scenes/`): data, with six helpers in `build.ts` that write nodes for what the core lacks (an integrator, polar placement, scatter, emission at a rate) and loops for copies (the core has no arrays). No change to the engine.
- **Picking a scene**: the Project panel's first list on a desktop; a Scene menu at the top of the Hierarchy on a phone. The page runs the scene in the address (`?scene=`), else the last picked, else the circle, and reloads on a pick.
- **Found**: composition, nesting, spawning with carried values and additive light hold up; the engine runs the heaviest study (61 entities) at 8% of a step's budget. Missing, ranked: arrays with an index, line and polygon kinds with an angle, an integrator, sine and cosine and a hash, draw order and opacity and trails, touch places as inputs, delayed and group routes, bursts, fields.

Checked: type check, 328 tests (7 new in `test/scenes.test.ts`: each scene builds and runs), build; each scene on an emulated phone at rest, held and tapped, and the picker on a phone and a desktop, with no page errors.

### Step 101: no browser selection or callout on the app's controls (the owner's report)

The owner reported that pressing the loop's controls offered the browser's text selection and lost the focus. A long press is the app's own (a ring's menu, a held effect, drags), but iOS read it as selecting text: the selection and its callout took the focus away mid-gesture. Earlier fixes covered only some controls (the sound editor, the pads, the loop menu).

- `web/index.html`: one rule at the root. No text selection, no long-press callout and no tap flash anywhere in the app. Typing fields, `contenteditable`, the Console's text and anything marked `.selectable` opt back in; buttons inside those stay unselectable.
- `web/main.ts`: a long press or right click shows no browser menu, except on those same opt-ins. A ring's own menu still opens on a right click.

Checked: type check, tests, build; on an emulated iPhone in Play, the Loop button, a ring, its length, the tempo bar, the grid button, a pad and Edit all read `user-select: none`, inputs read `text`; a drag from the tempo bar across a ring selected nothing; the browser menu was blocked on the tempo bar while a ring's right click still opened its menu; no page errors. Not checked: a real iPhone's long press (the emulator has no callout).

### Step 102: repeats with an index; line and polygon kinds; a turn on every component (the owner's ask: the first two of docs/visuals-gaps.md)

The owner chose: repeats of both kinds, components first; a line with a length and a width and a polygon with sides and a radius; a turn on every component that nested ones follow, as in Unity and Unreal; and the studies rewritten where it helps.

- **A turn** (`PLACE.angle`): degrees, clockwise on the screen. `layout` turns a child's offset by its parent's angle and scale, and adds the angles, so a nested component is carried round.
- **Kinds** (`src/library/components.ts`, `web/render/shapes.ts`): `line` (length, width, alpha, fill; drawn as light, round ends) and `polygon` (radius, sides 3 to 12, a star inset, alpha, fill; drawn solid, a corner up at rest). Icons for both and for a turn.
- **Repeats in a definition** (`EntityDefinition.repeats`, `expandRepeats` in `src/scene/entity.ts`): a block of components, nodes and links copied `count` times before the entity is built; copies named `<block> <n>` and `<block> <n> <name>`; `@index`, `@share` and `@count` read as numbers in the copy's nodes and links. Plain data in, plain data out.
- **Repeats of a placement** (`Placement.repeat`, `expandPlacements` and `expandScene` in `src/scene/scene.ts`): hex, ring or grid; each copy told its `index`, `share`, `out` and `around` as constant feeds, if its definition exposes them. `createScene` expands first; the editor reads the expanded scene.
- **Studies** (`web/scenes/`): the mandala (spokes, triangles, spinning stars, diamonds on three turning wheels), orbitals (one block of three planets), the light show (lights and beams from the ball), tessellation (61 hexagons from one hex repeat, turning with the wave) and particles (streaks) rewritten; the loops and per-tile feeds are gone.
- **Inspector**: the header groups components by kind with a count.

Checked: type check, tests (7 new in `test/repeats.test.ts`: a nested turn, the new kinds, naming, placing by turns, refusals, hex, ring and grid, a scene of repeated tiles), build; in Node every study builds and runs (the heaviest at 9% of a step); on an emulated phone each study at rest, held and tapped, and the Inspector, Graph, Timeline and Hierarchy on every scene, with no page errors. Open: draw order is still by kind, not by the scene.

### Step 103: the FX row in Play: effects on the loops and on what you play now (the owner's ask)

The owner found the effects hidden: they sat in a ring's menu, opened by a hold, and only acted on loops. They asked for effects you engage with while you play. Choices: **an FX toggle, then a surface**; effects act on **loops and live input**.

- **FX** on the tempo bar shows a row of effect pads above it. FX lights while Roll or Echo is on. Every pad is momentary or latched (step 99): a tap keeps it, a hold lasts until you lift.
  - **Roll**:
    - Every loop repeats its next quarter beat (DJ software's loop roll). Turned off, each loop slips back to where it would have been, so it stays in time.
    - A hold you start while rolling repeats on and off every quarter beat until you let go; a pad repeats until the roll ends (an MPC's note repeat).
  - **Echo**: every tap and hold, yours and the loops', comes again half a beat later at 0.55 of the strength, until it is too weak to hear (5 echoes). A sound echoes quieter, over what plays.
  - **½, ×2, Fade, Mute**: the ring menu's effects, on every loop at once.
- **Pure** (`web/sources/fx.ts`): `hear`, `due`, `setRoll`, `passes`. An effect hears every act and gives its own back on the loops' shared clock. Loops roll with `rollOf` (`web/sources/loop.ts`), played by `reshape`, whose kept origin gives the slip for free.
- **Acts** (`web/acts.ts`):
  - An act an effect made is marked `effect`. No loop records it and no effect hears it: a loop records what the person did, and the effects act on it again only if still on.
  - A `gate` holds a hold's change of strength back while a roll has it let go, so a moving finger does not cancel the roll's off beats.
  - An effect's start on a sound plays it once more (`sounds.hit`), never stopping a looping sound.

Differs from the choice's sketch: the pads stay beside the FX row rather than being swapped for it, since live input includes the pads. Echo is half a beat apart rather than the mockup's beat, to sit with Roll's quarter. Not built yet: the XY pad, Echo Out on one loop, slices, conditional trigs, stems.

Checked: type check, 344 tests (9 new in `test/fx.test.ts`), build. On an emulated iPhone, with sound starts counted:
- With Echo on, one pad press gave 5 more starts about 0.5 s apart (60 BPM).
- With Roll latched, a pad started every 0.25 s, and stopped when Roll was turned off.
- A 3-beat loop read .25 beats while Roll was held and 3 again on lifting; ½ made it 1.5; Mute muted it.
- No page errors.

### Step 104: Echo Out and stems (the rest of docs/mockups/dj.html, 3 and 7)

- **Echo Out**, in a ring's menu: the loop stops at once, and its last beat carries on as echoes a beat apart, each 0.55 as strong, until too weak to hear. The ring pulses dimly meanwhile and removes itself when the last echo has sounded. Stopping becomes a fade, never a cut.
  - `lastActs` (`web/sources/loop.ts`): a loop's acts in its last beat, with when each was done on the shared clock.
  - `echoOut` and `pending` (`web/sources/fx.ts`) schedule the echoes and say when none are left.
- **Stems**: a chip per input or sound a loop acts on, in its ring's menu. Tapped, that part is muted (dashed, struck through) and the rest plays on.
  - In the FX row, the same chips act on every loop at once: a mute group.
  - `stemsOf`, `silence` and `targetKey` (`web/sources/loop.ts`); `LoopPlay.silenced`. Muting a stem lets go of what it held.
  - A sound's chip carries its name, through the looper's new `sourceName` hook.
- The ring's menu became a panel above the FX row, so with FX open it no longer opens underneath the row.

Checked: type check, 346 tests (2 new in `test/fx.test.ts`), build. On an emulated iPhone, a loop of a tap and the wind-up pad:
- The menu showed "▲ beat (hit)" and "● wind-up".
- With the wind-up's stem on, the sound started once in 2.5 s; with it muted, none.
- The FX row's mute group showed the wind-up as off.
- After Echo out the ring pulsed, and 7 s later it was gone.
- No page errors.

### Step 105: a bench, and every shape in one draw call (docs/performance-plan.md, steps 1 and C)

The owner, after the performance plan: defer spread; make the architecture performant and maintainable, aligned with best practice in graphics; the bench and the drawing first, then the engine.

- **The bench** (`npm run bench`, `bench/bench.ts`): for each scene and for the tessellation's tile in fields of 469, 1,027 and 1,951 copies, the build, a step, its share of the budget, a frame's drawing on the CPU (`sync`) and the draw calls. Runs in Node.
- **One instanced mesh draws everything** (`web/render/draw.ts`): each component is a row of an instance buffer (place, colour, four numbers of its kind's own), written in draw order each frame, hidden ones left out; the square is placed by its row in the vertex shader and shaded by its kind in one shader every kind shares. One draw call, whatever the scene (89 in the mandala and 1,951 for 1,951 tiles before).
- **Premultiplied colour** (`web/render/shapes.ts`): a body gives its colour times its cover and its cover as alpha; light gives its colour and no alpha. One blend, premultiplied "over", does both, so kinds no longer need meshes of their own. Three blends in linear light before converting to sRGB, so it is exact.
- **Draw order**: by layer, then the scene's order. A kind has a layer (rings and lines 1, discs and polygons 2, glows 3, as before); a component may set its own (`layer` on its use, which the engine does not read).
- **Colour on the GPU** (`web/render/colour-node.ts`): OKLCH to linear RGB in the vertex shader, with the same gamut rule as `colour.ts`, which stays as the reference. It was a third of the drawing's CPU time.
- **Less work a frame**: each component's property names worked out once, not scanned every frame (the mandala's drawing was quadratic in its components); `componentProperties` kept per use (`src/scene/entity.ts`), as compiled patches are.
- **Shape kinds as data**: a kind is `{ layer, pack, shade }`; adding one is one entry in `SHAPES`.

Measured (bench, desktop CPU): drawing 1,951 tiles 12.5 ms → 3.6 ms; the mandala 3.8 ms → 0.5 ms; draw calls 1 in every scene; submitting 1,951 tiles to the GPU 0.6 ms (1,027 took 9.7 ms before). The engine's step is unchanged; it is the next step (the plan's A).

Checked: type check, tests (3 new in `test/draw.test.ts`: order by layer and a component's own layer, hidden entities left out, growth past the first buffer), build; in a browser, the same scenes read back from an offscreen target give the same pixels on WebGPU and WebGL2, and the same as the old renderer to within 4 edge pixels in 90,000 (this caught `where`, a reserved word in WGSL, as an attribute name); each scene on an emulated phone at rest, held and tapped, and the panels, with no page errors.

### Step 106: conditional trigs and Fill (the rest of docs/mockups/dj.html, 6)

A loop can vary from pass to pass, the same way every time (after Elektron's conditional trigs).

- **Trigs**, in a ring's menu, opens the loop drawn large with a dot for each mark. Touch a mark, then choose when it plays:
  - always
  - 1 of 2
  - every 4th
  - not 1st
  - fill
  - 50%, seeded, so the same passes every time
- A mark with a condition is drawn hollow and dashed, with its condition beside it. The middle shows "pass n of 4".
- **Fill**, in the FX row, is momentary or latched: while it is on, marks set to "fill" play.
- **Pure** (`web/sources/loop.ts`):
  - `close` gives each act a `mark`: a hold's start, its changes of strength and its stop share one, so halving, doubling and rolling keep it.
  - `playsOn(condition, pass, mark, fill)` decides.
  - `LoopPlay` keeps `conditions`, `count` (passes from 0, whatever the decay) and `fill`.
  - A condition gates starts only: a stop always plays, so a hold never stays down.

Differs from the mockup: Trigs opens in the ring's menu, not by opening the ring itself, so that a tap on a ring still mutes it.

Checked: type check, 347 tests (1 new), build. On an emulated iPhone, a 2-beat loop of a tap and the wind-up pad:
- Trigs showed 3 marks; the wind-up's mark set to 1 of 2 read "1 of 2", and it started 2 times in 8 s (4 passes).
- Set to fill, it played none in 4 s; with Fill latched in the FX row, 2.
- No page errors.

### Step 107: slices, a sound's beats as cue points (the rest of docs/mockups/dj.html, 5)

- **Slices**, in the FX row, shows a pad for each beat of each sound that has beats, grouped under the sound's name. A pad plays from its beat to the next beat (the last to the end of the part that plays), with the marks in that stretch, over whatever plays. A sound with no beats says to mark some in Edit.
- A slice is a source of its own, `sound:<id>#<n>`. So a loop records and replays it, Echo and Roll repeat it, and stems name it ("wind-up 1").
- **Pure** (`web/sources/slices.ts`): `slicesOf(marks, part)`, `sliceSource` and `parseSoundSource`.
- **Sounds** (`web/ui/sounds.ts`): `slices` and `playSlice` play a slice as a part (step 93), so its marks follow it. The page's sound source reads slices with `parseSoundSource`.

Differs from the mockup: slices open from the FX row, rather than by holding a sound's pad, because a pad plays as the finger comes down.

Checked: type check, 351 tests (1 new), build. On an emulated iPhone with the example wind-up (one beat, at 1.20 s):
- Slices showed one pad, "1, 1.20 s", which started the sound at 1.2 s for 0.8 s.
- A loop of it replayed it, and its stem read "wind-up 1".
- No page errors.

### Step 108: the XY pad (the rest of docs/mockups/dj.html, 4)

- **✛ XY**, in the FX row, turns the scene above the controls into a pad for every loop, as on a Kaoss Pad:
  - **Across** sets the speed, in steps of ½, ¾, 1, 1.5 and 2.
  - **Up** sets how fast the loops fade, up to 30% a pass; the bottom fifth is steady.
  - A readout shows "speed ×2 · fade 16%", and a puck follows the finger.
- **Lifting** puts each loop back as it was: its fade, and its place in step with the shared clock.
- **🔒 Keep** leaves the loops where the pad put them. Turning Keep off puts them back as they were before.
- Hiding the FX row hides the pad. Leaving Play hides it too.
- **Pure** (`web/sources/loop.ts`): `LoopPlay.rate` (advance moves `dt × rate`), `RATES` and `rateAt`. A loop at another rate drifts until `reshape` puts it back in step.
- The pad is drawn in the scene's own layer, under the controls, and ends where they begin, so all of it can be reached.

Differs from the mockup: the pad acts on every loop, not on chosen rings.

Checked: type check, 352 tests (1 new), build. On an emulated iPhone, a 3-beat loop:
- The top right read "speed ×2 · fade 16%" and the ring read "fading"; the bottom left read "speed ×0.5 · fade 0%".
- Lifting read "×1 · 0%". Kept, ×2 stayed after lifting; unkept, ×1 again.
- The FX toggle stayed reachable, and hiding the row hid the pad.
- No page errors.

That completes docs/mockups/dj.html: momentary or latched (99), roll (103), Echo Out (104), the XY pad (108), slices (107), conditional trigs (106) and stems (104).

### Step 109: Mix, the loops and the effects in a view of their own (docs/mockups/mix.html)

The owner found Play cluttered once every effect was in, and asked for a view of its own with a simpler look.
- **Play keeps** the scene, the pads, ● Loop with small rings, and one **Mix** button. A dot on Mix glows while an effect is on.
  - A ring tap mutes it, as before.
  - A ring hold (or a right-click) opens Mix with that loop chosen.
- **Mix** is a sheet over the lower two thirds of the screen (a side panel in landscape). The scene stays live above it. Its head holds the tempo (tap it), the grid, and ✕. The strip is hidden while Mix is open.
- **Its four tabs:**
  - **Loops:** a card per loop, with its ring, length, what it plays, and a mute.
    - Choosing a card opens its tools under it: ½, ×2, Fade, Echo out, remove, its stems, and a link to Trigs.
    - Trigs shows the chosen loop large: touch a mark, then choose when it plays.
  - **Effects:** three big pads (Roll, Echo, Fill), then ½, ×2, Fade and Mute for the loops, then the mute groups.
  - **XY:** the tab is the pad; Keep sits in the head.
  - **Slices:** each sound's waveform, cut at its beats; each piece is a pad.
- **Choosing scopes:** with a card chosen, Roll, the loop tools, XY and Fade act on that loop alone, and the label says "Loop 1 (chosen in Loops)". With none chosen, they act on every loop. Live input is always rolled and echoed.
- Every control keeps the momentary or latched rule (step 99).
- The ring menu, the FX row, the tempo bar and the overlaid XY pad are gone. Their parts moved into Mix unchanged (`web/ui/looper.ts`; styles in `web/index.html`). `sounds.waveOf` gives Slices its waveform.

Checked: type check, 352 tests, build. On an emulated iPhone, with the example sound and a loop of two slice taps:
- Play showed only Loop, the ring and Mix; Mix opened with its tabs, and ✕ brought the strip back.
- Choosing the card showed its tools.
- The loop played 2 starts in 4 s, and 11 with Echo on. One live tap with Echo on gave 6; a pad held under Roll gave 6 in 1.5 s.
- With the card chosen, Effects read "Loop 1 (chosen in Loops)", and Mute silenced it (0 starts).
- XY read "speed ×2 · fade 26%" at the top right; Slices showed the waveform with its pad; Trigs opened from the card.
- Holding the ring opened Mix with the loop chosen. No page errors.

### Step 110: echoes with a little reverb

The owner found the echoes choppy: each was the sound struck again, dry and as bright as the first. Now each echo sounds a little further away than the one before.
- **Which echo:** an echo's act says which it is (`Act.echo`, 1 the first; web/acts.ts). The acts pass it to the sound as it starts.
- **Its colour:** `echoColour(k)` (pure, `web/sources/fx.ts`) gives each echo's reverb send and low-pass.
  - The send: 35% for the first echo, 12% more for each further one, at most 85%.
  - The low-pass: 9 kHz for the first, 0.7 lower each time (6.3, 4.4, 3.1, 2.2 kHz).
- **The reverb** (`web/audio/player.ts`): a voice with a `Space` runs through its low-pass, then splits. One path goes straight out, a little quieter the wetter it is; the other goes to one shared convolver.
  - The convolver's impulse is `impulse()`: 1.8 s of noise dying away, two channels that differ for width, 12 ms before the room answers.
  - The noise is seeded, so the room is the same every time.
- **What stays dry:** what the person plays, loops, and Roll's repeats. Echo Out's echoes get the reverb too.

Checked: type check, 354 tests (2 new), build. On an emulated iPhone, with the example sound:
- A slice pad tapped with Echo off made 1 voice, no filter and no reverb.
- With Echo on, it made 6 voices: one convolver, and low-passes at 9000, 6300, 4410, 3087 and 2161 Hz.
- No page errors. A headless browser cannot listen, so how it sounds is for the owner to judge.

### Step 111: the audit of steps 102 and 105, fixed (the owner's ask)

The owner asked for one audit review of the latest two steps (repeats, turns, lines and polygons; the bench and the one-call renderer), then for every finding to be fixed. The reviewer read the code fresh, proved most findings with scripts, and found the rest sound (parent frames, placement patterns, the shapes' geometry, premultiplied blending, the GPU colour conversion). Fixed, each with a test:

- **"Reset changes" on a fresh load** (orbitals, the light show, the mandala): repeats were expanded twice, into two objects, and the Inspector saw a change. `expandRepeats` now keeps each definition's expansion (by identity, as compiled patches are kept), so every caller and **every copy of a placement shares one expanded definition** (50 copies made 50 before).
- **Repeats renamed names, not only references**: a block's node called `add` renamed the op `add` of another node, and a state machine's triggers (the keys of `on`) were never renamed. Now ops, presets, phases, expressions, curves, wave shapes, tests, blends and a machine's first state keep their names; triggers are renamed (but `done`), the states they lead to are not.
- **A template's instances and a repeated placement's copies shared keys in the renderer** ("spark 1" and instance 1 of "spark"): one hid the other and both were rebuilt every frame. Keys now say which they are.
- **`feeds: null` on a repeated placement was lost**, and the copies stopped following the definition's own feeds. Copies told nothing keep their feeds as written.
- **A repeated placement's own name** is gone once its copies are made: a parent or a route that names it is now refused with a clear error ("name one of its copies"), as the owner chose; naming every copy waits for copies as lanes. A count, columns or rows of 0 are refused (rings 0 is the middle alone).
- **A polygon shrunk to nothing** divided nothing by nothing in the shader: guarded, and faded out below a pixel, so at radius or scale 0 it covers nothing (checked on the GPU: a glow beneath is left exactly as it was).
- **Hue and turn reach the GPU wrapped into one turn**: clocks only grow, and 32-bit sine and cosine are exact only near zero.
- **Star spikes**: a polygon's edge was measured along the ray from its centre, which along a spike shrank the soft edge below a pixel. It is now the distance to the side (the ray's distance times the cosine to the side's normal), worked out without derivatives, which WGSL refuses in a shader that branches by kind.
- **Draw order within a layer follows the scene's order** each frame (it followed the order first seen); a change of order puts the rows in order again.
- **The renderer reads the scene's own registry**, not the library's; the kind list is exported from `shapes.ts` for the renderer and the test.
- **Only the rows drawn are uploaded**, not the whole buffer.
- **The bench says what it measures**: `pack` is the CPU's packing of rows only (not three's `render`, the upload or the GPU); `meshes` counts meshes that draw. The before-and-after figures of step 105 compare that packing; the "submitting to the GPU" figure came from a browser.

Approved as it is: the cache of component properties (a memo of a pure function on data never changed, as `compiled` in `src/core/graph.ts`); the reviewer suggests resolving properties once when an entity is built, in the compiled engine.

Checked: type check, tests (7 new: 4 in `test/repeats.test.ts`, 3 in `test/draw.test.ts`), build; the reviewer's proof scripts now show the fixed behaviour; in a browser, every scene read back from an offscreen target gives the same pixels on WebGPU and WebGL2 (polygons light about 0.1% more pixels, the new edge); on an emulated phone, no "Reset changes" in the Inspector on a fresh load of any study (the build before showed it in three), each scene at rest, held and tapped, and the panels, with no page errors. Not measured: the bench's step times vary by about 30% between runs on this container, so this step reports no speed change (it changes no step).

### Step 112: the compiled engine (docs/performance-plan.md, A)

The owner said proceed with the plan's next step: the engine, which the bench showed was the limit (469 tiles took more than a step's budget). `step` now compiles a patch for the state it steps (`src/core/bind.ts`): each node a function bound to the objects it reads and writes, each source a cell, so a step looks nothing up by name and makes nothing. The plan said arrays; `State` keeps its shape instead, because about 40 places outside the core read it by name, and arrays come with lanes (B), where `State` must change anyway. Its node entries must be updated in place and never replaced (as before, now relied on); a new `nodes` object is bound again.

The old step stays as `referenceStep`, and the new is held to it bit for bit: every patch of every scene, and one with every kind of node, stepped through both with held, pulsed and changing inputs and changing step lengths (`test/compiled.test.ts`); a deliberate change to one op fails it.

Measured (`npm run bench`): 469 tiles from 8.8 to 2.6 ms a step (within the 8.3 ms budget), 1,027 from 19.5 to 8.9 ms, 1,951 from 45 to 26 ms; the studies about twice as fast. The plan's test (2,000 copies in 1.5 ms) is not met: a profile puts a third of what is left in the scene's work for each copy, and the rest in 100,000 node objects outgrowing the caches; lanes (B) are next for both (As built in the plan).

Checked: type check, tests (3 new tests plus one for each scene), build, bench before and after; on an emulated phone, every scene at rest, held and tapped, and the panels, with no page errors.

### Step 113: copies as lanes, the engine (docs/performance-plan.md, B)

The owner said proceed, and chose: **editing a copy edits them all** (the picked copy is only watched), **the engine first, then the editor** (the Hierarchy's `tile ×61` row and moving the group come next), and **template pools later**. A repeated placement's copies now run as lanes of one program (`src/core/lanes.ts`): each node a column of numbers, one a copy, in typed arrays, run as one loop; a node that reads nothing that differs between copies is shared, worked out once (13 of the tile's 52). The scene keeps each copy as an entity by name, whose state is a read-only view of its lane, so taps on one tile, routes and every panel work as before; changing one copy rebuilds them all and each carries its memory on. Copies that differ in more than constants run alone, as before.

Held to the reference, copy by copy and step by step (`test/lanes.test.ts`), and a scene with lanes to the same scene without (`createScene(definition, registry, { lanes: false })`): identical steps, events and states. A deliberate break of the shared-node rule fails it.

Measured (`npm run bench`): 1,951 tiles step in 2.3 ms (26 ms after step 112, 45 ms before it), 469 in 0.6 ms. The plan's 1.5 ms is close; the rest is the scene's per-copy bookkeeping (what each copy hears). The drawing is unchanged (about 5 ms for 1,951 tiles, laying out each copy).

Checked: type check, tests (7 new), build, bench before and after; on an emulated phone, every scene at rest, held and tapped, the panels, and an edit to one tile's radius in the Inspector shrinking every tile, with no page errors.

### Step 114: loops in the scene, always listening (docs/mockups/loop-objects.html)

The owner found the loops unintuitive: "a config rather than something that exists in the play environment". Their answers: always listening, a mockup first, then "proceed" with the orbs. Two defaults I proposed went in with that: only an orb's rim takes touches, and where it sits sets how loud it is.
- **Always listening** (`web/sources/listen.ts`, pure):
  - `hear` keeps the person's acts for 16 beats; loops' acts and effects' are not kept.
  - `phraseStart` is the start after the last silence of 2 beats or more.
  - `keep` turns that phrase into a loop, aligned as before. Pressed in time (¾ to 1½ of the phrase's pulse after its last start), the loop ends there. Pressed earlier or later, it ends one pulse after the last start, so a pause before pressing is not kept as silence. What was kept is forgotten.
- **Play:** the ● Loop button, its armed and recording states and the strip's rings are gone.
  - **A ribbon** above the pads shows the last 8 beats heard. The phrase Keep would take is brighter, and "Play, then Keep to loop what you just did" shows while it is empty.
  - **Keep** sits in the middle and Mix at the right. Keep lights when there is something to keep.
- **An orb per loop**, in a layer over the scene and under the controls. It is placed where the scene was touched during the phrase, or at the nearest clear spot.
  - Its rim carries the marks and a playhead. Only the rim (a 22-unit stroke) takes touches; a tap in its middle reaches the scene.
  - **Tap** mutes it. **Hold** opens Mix with it chosen. **Drag** places it: full strength within 45% of the way to the edge, then down to 15% (`levelAt`; `LoopPlay.gain` scales its starts and never fades it out).
  - **Pinch**, with a second finger anywhere, doubles or halves it. Let go within a second it stays; held longer, it goes back.
  - **Flick it away**, or drag it off the scene, and it echoes out. "Loop n gone · Undo" is offered for 6 s, and brings it back with its fade, trigs and stems.
  - A wheel, + and −, Enter and Delete do the same from a mouse or keys.
  - It grows with its length and fades with its gain and decay.
- The finger on an orb is followed at the window, not by pointer capture: capture on an SVG circle did not hold for touch, and the orb stopped moving once the finger left the rim. The orb carries `touch-action: none` for the same reason.
- Mix is unchanged; its cards still list the loops.
- Not built: the mockup's two-finger tap to Keep.

Checked: type check, 382 tests (5 new), build. On an emulated iPhone, with touches sent through CDP:
- Keep started disabled with the hint shown, and was ready after four taps on the circle.
- Keep made a 5-beat orb (the taps were slow) where the taps were, and cleared the ribbon.
- A rim tap muted it; a tap in its middle reached the scene (the ribbon heard it), and the orb stayed unmuted.
- Dragged to the edge, it read "at 15%".
- A quick pinch out doubled it and stayed. A pinch in halved it, and held for 2 s it went back on lifting.
- Holding opened Mix with it chosen.
- A flick showed "Loop 1 gone · Undo", and Undo brought it back.
- No page errors.

### Step 115: copies as lanes, the editor (docs/performance-plan.md, B)

The editor's half of B, as the owner chose (editing a copy edits them all). The Hierarchy shows a repeated placement as **one row, `tile ×61`**, after Niagara's emitter and a prefab, with the copy being watched beside it: a touch selects it, and a tap on a tile in the scene changes which. The meter and colour are the watched copy's; the eye hides the whole group. The Inspector heads a copy as `tile ×61`, "watching tile 33", and moving it (position, or reset) moves every copy by the same amount (`moveEntity` on a copy), keeping the pattern. A group carries its placement's label.

Checked: type check, tests (1 new: moving a copy moves the group), build; on an emulated phone, the tessellation's Hierarchy shows one row, a tap on a tile watches it, the Inspector moves the whole field 80 px, and the eye hides it; every scene at rest, held and tapped, and the panels, with no page errors.

### Step 116: the sound editor's tools as a toolbar, the wand on the lane in view, and the scene strip back (docs/mockups/sound-toolbar.html)

The owner, of the phone sound editor's grid of tiles: "some of these should be traditional editor toolbar tools". They chose, from the mockup: Undo and Redo in the title bar and Clear all behind ⋯; the tools as icons only, named by a long press; Add point stays a button. Then: "merge Follow loudness into the wand, and call it something more descriptive", the wand to work on the lane in view only; and "restore the small preview panel": the strip of the scene over the editor (step 55, given up in step 56).

- **Title bar** (phone): ‹, the sound's name, Undo, Redo, ⋯ and Preview. ⋯ holds **Clear all edits** (red, "Undo restores"). Under 430 px the back button is the chevron alone. The clip editor owns the buttons (`titleTools`) and moves Undo and Redo between the title bar and its toolbar as the screen crosses the phone's width; the sounds panel places them.
- **Toolbar** (phone): one row of 34 px icons in groups split by rules, under the lanes: Play, Speed (its setting, 1× ½× ¼×), Loop | Select and Hand as one switch (Trim) | Add point or Add beat, Marker, Snap (a magnet) | zoom at the right end. A group with nothing for the job is put away (`:has`). Under 360 px the icons are 28 px, so Trim's ten still fit on one line at 320 px.
- **Actions**, in words, a row of their own: Trim, Silence, Apply (Trim); Find beats and Record (a beat lane); Find holds and Record (a hold lane); Trace loudness (a level lane, Few/Some/Many after it, as before). A direction lane has none.
- **A long press names a tool** (a light chip above it, "Snap · on"), and the click it would have made is let go. A mouse keeps the tooltip; a screen reader the label.
- **The wand**: one button for the lane in focus, phone and desktop. On a beat lane it puts in the beats `suggestMarks` finds and leaves the holds; on a hold lane the other way round, renamed to the lane's input; on a level lane it is the follower. Finding nothing changes nothing and says so. **Follow loudness is gone** as a button.
- **Icons**: the toolbar's are line drawings in `web/ui/icons.ts` (undo, redo, more, flag, magnet, zoom, fit, select, hand, trim, silence, apply, wand, record, clear), with `iconMarkup` for templates; the glyphs (↶ ⌫ ⌖ …) are gone.
- **The scene strip**: an open sound starts below a strip of the scene (17% of the height, 88 to 150 px); the app's top bar steps aside while it is open. The sheet says it covers the rest (`data-covers`), and the shell's `covering()` reads that, so the scene is framed into the strip. On a phone on its side the sound takes the screen, as before. Preview is unchanged.
- The desktop keeps its slim toolbar: the groups are re-sorted (Transport, Tools, Edit, Place, Zoom, Actions) and the wand is named for the chosen lane.

Checked: type check, 382 tests, build. In Chromium as an iPhone 13: View, Trim, a beat lane, a level lane and ⋯ (screens as the mockup); three beats added then Find beats left one beat and the hold; Find holds on the example found none and changed nothing; a long press on Snap showed "Snap · on" without switching it; Preview hid the strip and came back. At 320 px the toolbar fits on one line; on an iPhone 13 on its side, no strip and no sideways overflow; a desktop. No page errors.

### Step 117: drawing read from the lanes (docs/performance-plan.md)

The owner said proceed with the recommendation: the drawing, the tessellation's largest cost after lanes. Each thing drawn now keeps its values and its components' places and has them written over each frame, instead of making new ones: `exposedInto` (src/scene/scene.ts) reads a copy's exposed values straight from its group's columns, and `layout` writes into kept places. `pack` for 1,951 tiles went from 5.2 to 2.7 ms; the rows are the same to the bit (a new test draws a field with lanes and without and compares every row).

Checked: type check, tests (1 new), build, bench before and after; on an emulated phone, every scene at rest, held and tapped, the panels, and the tessellation's group row, Inspector and move, with no page errors.

### Step 118: pools as lanes (docs/performance-plan.md)

The owner said go ahead with pools. A template's pool keeps its instances as lanes of one program, each instance's state a read-only view of its lane. The lanes gained a mask (only live instances step; the rest keep everything) and a time a lane (an instance's clock moves only while it lives); a pool's lanes share nothing. The scene steps all of a pool's live instances at once and reads their events from the columns, in order. The bench gained a row, 2,000 sparks all live: from 7.9 to 1.6 ms a step.

Held to the reference: every template in the scenes, instances woken at random, each lane equal to the same instance stepped alone while it lives, at every step (`test/lanes.test.ts`); ignoring the mask fails it.

Checked: type check, tests (1 new), build, bench before and after; on an emulated phone, every scene at rest, held and tapped (the particles pour and burst), and the panels, with no page errors.

### Step 119: keep by gesture, with a rehearsal (docs/mockups/rehearse.html)

The owner asked for keeping a loop to be "gesture based with a rehearsal view". Their choices: an audition before keeping, and a swipe up from the ribbon as the gesture.
- **No Keep button.** The ribbon is the control. With something to keep it glows, and an arrow at its right rises.
  - **Swipe up** from it (24 px) to lift the phrase: the finger carries a ghost orb into the scene.
  - Let go in the scene and the ghost rests there. Let go back over the ribbon and nothing is lifted.
  - A tap on the ribbon nudges it, saying swipe. Enter lifts the phrase to where it was played.
- **The ghost** has a dashed rim and plays the phrase in step and heard, under a loop's owner (`loop 0`), so nothing listens to it as the person's. It is not kept.
- **The lane** replaces the ribbon while rehearsing. It shows the phrase's marks with two handles, start and end, a quarter beat at a time (arrow keys too); what is cut off is shaded.
  - Chips: ½, the length, ×2, and the grid.
  - A pinch on the ghost halves or doubles it, and always stays.
  - Moving a handle rebuilds the loop from the phrase (`loopOf` in `web/sources/listen.ts`), resized by the pinches since.
- **Keep or throw away:**
  - Drag the ghost and let go in the scene, or flick it up (it carries on a little), and it is kept there as an orb, playing on in step.
  - Drag it back down over the lane, or flick it down, and it is gone.
  - Enter keeps it; Escape or Delete throws it away.
  - Leaving Play throws it away.
- **Pure** (`web/sources/listen.ts`): `phraseOf` reads the phrase without forgetting it. `loopOf(phrase, start, end, align)` cuts it between two beats: it begins at the first start inside, and a start on the end itself is left for the next pass. `keep` is the two together.

Checked: type check, 386 tests (1 new), build. On an emulated iPhone, after four taps:
- The ribbon read ready. A swipe up gave a ghost and the lane ("Rehearsing · 4♩"); its playhead moved, and the scene reacted to the ghost's taps.
- Dragging the end handle in made it 3 beats, and ×2 made 6.
- A tap on the ghost kept nothing. A flick up kept it (one orb) and closed the lane.
- A second rehearsal, dragged down over the lane, was thrown away. A tap on the ribbon lifted nothing.
- Enter on the ribbon rehearsed, and Enter on the ghost kept it. No page errors.

### Step 120: the synthesizer, a shot (docs/synth-plan.md, mockup docs/mockups/synth.html)

The owner wanted to try kinds of sound without importing files: a small studio in Sounds whose results are kept in the project. Their answers: shots and phrases both, baked for now with the recipe kept for live later, phone first, effects after, no library needed (my recommendation, taken), and a mockup first; then "Shot, then Phrase; push to main".
- **The voice** (`web/audio/synth.ts`): a recipe of plain numbers (wave or noise, bright and edge of a low-pass filter, start note, slide, wobble and its speed, attack, decay, sustain, hold, release, level), each knob with its range, scale and reading; nine presets; `dice` and `mutate`, given their randomness (the tests seed it); `envelopeAt`, which `voice` schedules exactly; `bake`, offline, with a gentle limiter.
- **A note's strength** scales its loudness and its brightness, and is the strength of its marks: the owner's parity of sound and picture (docs/synth-plan.md).
- **The editor** (`web/ui/synth.ts`): a sheet over everything on a phone, at the right on a desktop. A pad to hear it, the clip Keep would bake drawn under it, presets, Dice and Mutate, then Tone, Pitch and Shape, the envelope drawn above its sliders.
- **Keep** names it and adds it to Sounds as a WAV, marked a beat at its start (and a hold if it is held), with `made` (its recipe) on the record. **Remake** (✎) in the clip editor's title bar opens it again; Keep then replaces its audio and marks.
- The player gives its audio (`Player.audio`) so the synthesizer sounds through the same context, unlocked by the same touch.

### Step 121: the synthesizer, a phrase (docs/synth-plan.md)

- **The phrase** (`web/sources/phrase.ts`, pure): 8 rows of a scale (pentatonic, major, minor, dreamy) from a key and octave, 16 sixteenths a bar over 1, 2 or 4 bars, at the project's tempo. Each note has a step, a row, a length and a strength. Placing, stretching up to the next note on the row, a column's strength, and changing the bars are functions, tested.
- **Its marks come from its notes**, as the owner asked: a beat at each start, at the strongest note there, and a hold over each note longer than a step, overlapping holds merged (spans of one word may not overlap). Checked with `checkMarks`.
- **The grid**: 8 steps a page (cells about 40 px on a phone), ‹ › through the pages; tap to place (heard at once), drag right to hold, tap a note to remove it. A **strength lane** under it; a softer note is drawn fainter. ▶ loops it with a playhead, scheduled ahead on the audio clock and reading the tempo each time. The voice is a preset or **My shot**, which follows the shot as it changes.
- **Keep** offers Loop when played: the phrase is then cut on the bar, without its tail.
- Built differently from the mockup: Make beside Import instead of a New sheet of three (As built in the plan).

Checked: type check, 396 tests (13 new), build; on an emulated iPhone, Make opens the shot, a preset and the dice, Phrase, a note drawn and stretched, a strength set, 2 bars, ▶ with the playhead, Keep as "pluck phrase", marked (7 beats, 2 holds) and listed, Remake reopening it as the phrase; on a desktop, a shot kept from the side sheet; no page errors. The sound itself was not listened to in the headless browser: it was heard in the mockup, whose voice is the same code.

### Step 122: sound as a component (docs/sound-component-plan.md)

The owner's aim: a relationship between audio and visual, not audio only feeding the engine. A sound becomes a component, rendered by an audio renderer as a disc is drawn.

- **`voice`**, a component kind heard rather than seen (`heard: true`, no reach): loudness (silent at rest), pitch as a MIDI note, brightness and edge (a low-pass filter), a wobble and its speed, and its wave. The engine knows nothing of sound; the drawing leaves heard kinds out.
- **The audio renderer** (`web/audio/voices.ts`), synced each frame beside the drawing: an oscillator or fixed noise, filter and gain a voice, every value gliding over 30 ms; hidden or removed entities fade out; at most 8 voices, each at most a quarter of full scale; held with the transport's pause.
- **Hum**, a scene: the circle with a voice nested in its disc, moved by the same links and behaviours as the disc: breathing swells both, a tap brightens and louds it, a hold drops it a fifth, darker and wobbling, as the disc shrinks; excitement swings pitch with hue.
- The Inspector lists the voice's properties with what moves them; no new UI.

Checked: type check, 404 tests (3 new: the kind, what properties sound like, a hold lowering pitch as it shrinks the disc), build, bench (no change; Hum 0.01 ms a step); on an emulated iPhone, Hum plays 147 Hz (D3) after a tap and 98 Hz while held, the Inspector shows the voice; no page errors.

### Step 123: the scene menu in the top bar

The owner: switching scenes is a project-level act, and finding it in the Hierarchy or the Project panel was not intuitive. The top bar's "stimmy" gives way to the running scene's name with a caret, beside Play mode and the transport; a tap opens the phone's own picker (a native menu lies unseen over the name), and picking reloads on that scene as the Project panel's list does. Edit only: Play hides the bar but its mode button. The Hierarchy's phone-only scene menu is gone; the Project panel's list stays.

Checked: type check, 404 tests, build; on an emulated iPhone 13, a 340 px phone and a desktop, the name and caret fit beside the transport, picking Hum reloads on it, hidden in Play; no page errors.

### Step 124: Hum heard (docs/sound-component-plan.md)

The owner heard no hum, and a tap changed nothing. The voices asked for the audio on the first frame, outside a touch; the browser refused, the player made the audio anew on the next touch (its fix for stuck audio, step 71), and the voices stayed on the closed one. Now the player tells the audio only if a gesture made it (`current()`), the voices wait for it, the page unlocks it on the first touch, lift or key while a scene's voices wait, and "Tap anywhere to hear the scene" shows until then. Hum is retuned for a phone's speaker: a sawtooth on D4, louder at rest (0.5), a tap opening the filter to about 4.7 kHz and lifting it two semitones, the breath moving its loudness more.

Checked: type check, 404 tests, build; in headless Chromium with the browser's gesture rule, the hint shows at open, the first touch starts the hum (RMS about 0.047, from 0), a tap on the circle sets the filter's target to 4.7 kHz, a hold moves it; no page errors (before: "AudioContext is closed" and silence).

### Step 125: voices in Play only

The owner, hearing Hum after a reload: the hum did not stop on leaving Play. Asked when it should stop, they chose leaving Play mode and pausing. An entity's voices now sound only in Play, while the transport runs, and the entity shown; out of Play they fade and are let go, and come back on entering Play again. Entering Play by a touch also unlocks the audio, so the hum starts with no second tap (not when the installed app opens in Play, before any touch).

Checked: type check, 404 tests, build; in headless Chromium with the browser's gesture rule: silent in Edit even after a touch, no hint there; entering Play sounds at once (RMS 0.043); back in Edit 0; Play again 0.059; no page errors.

### Step 126: plucked notes on a voice (docs/sound-component-plan.md)

The owner chose plucked notes next (the clip as a component deferred). A voice's use names the events of its entity that strike it (`strikes`); the audio renderer plucks a note at each: the voice's wave at its pitch and brightness then, through its own filter, 5 ms up and fading over `ring` seconds, as loud as `strike` and the event's strength. Two properties join the kind: `strike` (how loud a pluck is) and `ring` (how long it fades). Events reach the renderer from the page's step loop, beside the Console; only in Play, as the held tone. Hum gains a chime an octave above the hum, silent until each tap plucks it, lowered and darkened by a hold and swung by excitement.

Checked: type check, 405 tests (1 new: the chime is struck by the circle's hit, which a tap announces), build; in headless Chromium in Play, a tap on the circle plucks a 587 Hz (D5) note, the output's peak rising from 0.10 to 0.42; the hum still silent in Edit; no page errors.

### Step 127: the first loop follows the phrase's tempo (the owner's report)

The owner's report, with a screenshot of a rehearsal: "It will loop, the head will progress and play nothing, then loop back and then start." Four pad taps played at their own pace, not on the app's beat, came out as a 2-beat loop with a silent stretch at its end.
- **The cause:** with the grid on, a loop's length rounds to whole beats. A phrase whose pulse is not the app's beat rounds up, leaving a gap, or down, with its last tap on its first. At a beat a second, four taps a third of a beat apart made 1 beat, the fourth on the first.
- **The fix, as Ableton's Capture does:** with nothing else looping and the grid on, lifting a phrase sets the tempo from its pulse, and the beat moves so the phrase begins on one.
  - The pulse is the middle of the gaps between its starts (`pulseOf`). Outside 75 to 150 BPM it is taken as half or twice a beat (`periodFor`).
  - What was heard, and where the scene was touched, is re-timed to the new beat and moved onto it (`retime`, `ontoBeat`, all in `web/sources/listen.ts`).
  - Once a loop is kept, the tempo is set; later phrases fit to it.
  - The lane's playhead now shows the loop as it plays, rather than going round between the handles.

Checked: type check, 406 tests (1 new: the report's taps now loop as 4 starts half a beat apart in 2 beats), build. On an emulated iPhone, the example sound's pad was pressed four times 0.4 s apart at 60 BPM and lifted:
- The tempo became 113 BPM. The headless clock runs slow, so not the 150 its own timing would give.
- The loop played 10 starts in 5 s, one about every beat, with no gap.
- No page errors.

### Step 128: the performance pad replaces the looper (docs/loops-plan.md, "A performance pad")

The owner, after the review in `docs/mockups/perform-pad-review.html`: "the pad should replace the looper. Half and double can be in the mix. Also, the mix is awkwardly chipped in the UI, just taking up a line space unnecessarily." Their answers: the pad sits in the lower half with the scene above it; a loop's Mix opens from a small button on its zone.
- **Play is now the scene above the pad.** The ribbon, the rehearsal, the orbs and the soundboard are gone (`web/ui/soundboard.ts` deleted); sounds are zones.
- **Three rules:**
  - A finger on a zone plays it.
  - Hold a modifier (● Loop, Roll, Echo) and play zones.
  - Drag a loop's ring.
- **● Loop catches** what is played while held, and each zone played loops on its own (`web/sources/catch.ts`, replacing `listen.ts`). The first loop sets the tempo as in step 127.
- **Roll and Echo act on the zones played while they are held,** or on everything (`rollOnly`, `echoOnly` in `web/sources/fx.ts`).
- **A ring dragged** across bends speed, up and down strength, and down off its zone lets the loop go, with Undo in the zone. Tapped, it mutes.
- **Mix opens from a zone's ⋯,** chosen on that loop, or from the ⋯ beside the modifiers. Its cards and tools name loops by their zone ("circle's loop").

Checked: type check, 406 tests (6 for catching replace 7 for listening; 1 new for zone-scoped echo and roll), build. On an emulated iPhone:
- Two zones (circle, small circle) and the modifiers showed under the scene.
- Holding ● Loop while tapping the circle's zone four times marked it as caught. On letting go, it looped.
- Dragging its ring right and down read ×2 · 71%. A tap on the ring muted it.
- Its ⋯ opened Mix with its card chosen.
- Dragging the ring below the zone let the loop go, and Undo brought it back.
- Echo held while playing the small circle scoped the echo to that zone. A tap latched Echo; a second tap turned it off.
- On its side, the pad took the right of the screen.
- No page errors.

### Step 129: Even out, loudness (docs/mockups/even-out.html)

The owner: imported sound effects are not normalized to one another, some very loud and others very soft. Asked to distill it first, the owner chose loudness first and pitch second, imported sounds only, on request, keeping each sound's character: small tunings (a gain, a gentle dip over a part, a slight pitch nudge), never crushing or heavy processing. The mockup's defaults were approved as they stood: the target is the set's middle, marks keep their strength, all suggestions apply at once with one Undo, pitch later tape-style.
- **Measured as heard** (`web/sources/loudness.ts`, pure): integrated loudness after ITU-R BS.1770 (LUFS). Each channel is K-weighted, with the filters drawn from the standard's analog prototypes so any sample rate matches it. Mean squares are taken over 400 ms blocks every 100 ms and gated at −70 LUFS and 10 LU under the rest. A sound shorter than a block is one block. The peak is the loudest sample of any channel. Only the part that plays (a trim's) is measured.
- **One gain each toward the middle** (`suggest`): the middle is the median of the set; each gain is within ±12 dB, on half-dB steps, and never takes the peak past −1 dBFS. A sound its peak held under what it needed says so. A sound with nothing to hear is left at 0.
- **Kept, not rewritten**: `SoundRecord.gain` (dB, missing 0). The panel's one `play` multiplies a voice's strength by it, so the pad's zones, loops, echoes and the clip editor all hear it. The player's ceiling on a voice's strength rises from 1 to `LOUDEST` (4, +12 dB). Marks are untouched: what the scene feels is unchanged.
- **The sheet** (`web/ui/even-out.ts`, styled as the synthesizer's): **Even out** in the panel's head, shown once there are two imported sounds (made sounds are left out). Measuring runs one sound at a time and is kept while a sound's audio and part are the same. A chart shows a lane per sound: hollow as it plays now, filled as it will, the middle dashed, the spread before → after. Each row has ▶, where it sits as imported, its peak, and a gain slider capped at its headroom; letting go plays it at the new gain. Before/After picks what ▶ and **Play the set** (each sound up to 1.8 s, one after another) play. **Suggested** puts the suggestions back; **Apply to n sounds** keeps the changed gains, with Undo in the panel's status. Each list row then says its gain (`2.5 s · +12.0 dB`).

Not yet: taming loud parts (screen 3) and pitch (screen 4). Note: the cap of ±12 dB can leave a very quiet sound short of the middle (the test's chime, 21 dB under, lifted 12); taming or a larger cap would go further.

Checked: type check, 416 tests (10 new: the K-weighting's coefficients at 48 kHz, EBU Tech 3341's −23 LUFS sine at 48 and 44.1 kHz, gating, short sounds, the median, caps and headroom), build. On an emulated iPhone 13, three WAVs imported (a knock near full scale, a chime at −28 dB, a hum):
- Even out showed spread 23 dB → 9.0 dB, knock −2.0 dB, chime +12.0 dB, hum 0.
- Apply set 2 sounds. A knock at −11.5 dB played at a gain of 0.266, and a chime at +11.5 dB at 3.758: the record's gain reaches the voice.
- The gains survived a reload, and opening Even out again offered nothing to change.
- On a desktop, the sheet stands at the right. No page errors.

### Step 130: the synthesizer's layers and unison (docs/synth-plan.md)

The owner asked what the synthesizer lacked for production sounds (808s, claps, leads, pads), chose layers first, and chose the stacked layers of workstations (Omnisphere, Phase Plant) and drum synths' tone and noise parts over a shared filter with a mod matrix, with unison alongside.
- **A sound** (`Recipe`, `web/audio/synth.ts`) is now a starting note and 1 to 3 **layers**. Each layer is the whole voice it was before: wave, filter, slide, wobble, envelope, level. It adds:
  - **Offset** (semitones) and **Fine** (cents) from the note.
  - **Voices** (1 to 7 copies) and **Spread** (cents): unison. The copies are evenly detuned, at 1/√n each, and start out of phase by the golden ratio of a cycle, so a stack does not spike at its start (`unisonCents`, `unisonPhase`).
- **Each layer keeps its own length.** In a shot, each layer is let go after its own attack, decay and hold: `Voicing.hold` is now optional, and a shot's note leaves it out. A shot lasts until its longest layer fades. Its hold mark ends where the last held layer is let go. A phrase's tail is its longest release.
- **Old sounds:** a recipe kept before layers (one voice's knobs and a note) reads back through `clampRecipe` as one layer, at offset 0 with one voice. All nine old presets bake sample-for-sample the same as before (checked in Chromium against the previous `synth.ts`).
- **Presets** are in families: **Soft** (the first nine), **Drums** (Kick, 808, Snare, Clap, Hat) and **Synths** (Supersaw, Wide pad, Sub, Reese). The dice roll 1 to 3 layers, later ones at an octave, a fifth or two octaves, sometimes in unison. Mutate nudges the note and every layer.
- **The editor:** Start stands above the layers. Under it are the layer tabs (`1 · Saw`), + and −:
  - A new layer copies the one shown, an octave up, at half its level.
  - The knobs (Tone, Pitch, Unison, Shape) are the shown layer's.
  - The envelope draws the other layers dashed behind, on the same time.
  - Noise hides Offset, Fine and Unison, and one voice hides Spread.
- **A bake no longer goes through a compressor.** Chrome's compressor flattened a kick's first milliseconds to a third of their height (0.9 to 0.25). A bake now renders clean and is turned down as a whole only if it passes the ceiling, 0.9 (`ceilingScale`). Short sounds kept before keep their audio, but a Remake bakes them louder and punchier than before. The live audition's limiter now acts only near full scale.
- **Fixed in passing:** the Hierarchy's `.shape` badge style also caught the synthesizer's Shape sliders (`knobs shape`), boxing them in a white border. The slider groups are now `data-group`.

Checked: type check, 409 tests (4 new: layers made safe, the old recipe read back as one layer, unison's spread and phases, the ceiling; 3 reworked for layers), build. On an emulated iPhone:
- Picked Supersaw: 3 layer tabs, with unison on the first.
- Picked Kick: on its noise layer the click's envelope shows over the body's, dashed.
- Kept the Supersaw and opened it again with Remake: its 3 layers came back.
- No page errors.
- In Chromium, every new preset bakes with no NaN, peaks 0.4 to 0.9 (the Kick at 0.87).

### Step 131: Even out, taming loud parts (docs/mockups/even-out.html, screen 3)

The owner: "it doesn't have to be applied across the entire audio itself. It could just be certain sections that would benefit from a tuning." Rain with a thunder clap is the case: one gain leaves the rain too quiet or the thunder too loud.
- **Found** (`web/sources/tame.ts`, pure): short-term loudness, K-weighted as in step 129, over 100 ms blocks every 25 ms. These are shorter than loudness's 400 ms, so a dip begins about a tenth of a second before its part instead of ducking what comes before it. The sound's **body** is the median of its audible blocks. A part more than `above` dB (6) over the body is brought down by `amount` (75%) of the excess, at most −18 dB. The dip is held and smoothed so it ramps, then thinned to a few points (`DipPoint`: seconds into the file, dB).
- **What is never tamed**, so character stays:
  - a sound shorter than 1 s;
  - a sound's start until it first settles to its body (a chime's ring, a knock's decay);
  - a later part no louder than that start (knock, knock, knock: the knocks are the sound).
  - Quiet parts are never raised. These rules came from the check: a decaying chime and a 3-knock knock were offered Tame until they were added.
- **Kept, not rewritten**: `SoundRecord.dip`, made safe on load (`checkDip`). The panel's `play` applies it to the decoded audio, cached while the audio and dip are the same, so pad zones, loops, slices and the clip editor all hear it. A trim's Apply moves it with the audio (`trimDip`), and Undo puts it back.
- **The sheet's second page**: a row with a loud part offers **1 loud part · Tame**.
  - Tame opens the sound on its own page: waveform faint as imported and bright as tamed, the dip in amber along the top, a playhead, Before/After and ▶.
  - Two sliders: **Louder than the rest by** and **Bring it down**. Each stretch is listed with how far down it goes; letting go of a slider plays it.
  - **Keep** measures the sound again with its dip. The set's middle moves with it, and every gain not set by hand is suggested again, so opening Even out again offers nothing new. **Leave it** removes a dip.
  - The row then says **Tamed: 1 part · Change**. Apply keeps gains and dips together, with one Undo; the list says "tamed".

Checked: type check, 427 tests (8 new: the clap found and brought down with the rain untouched, the settings' effect, an even sound, silence and short ones, a chime's decay, a knock's knocks and a clap at the start left alone, the deepest, file seconds, trimming, reading back), build. On an emulated iPhone 13, with a knock, a chime and 6 s of rain with a clap at 3.2 s:
- Only rain offered Tame: 3.0 to 4.4 s, down 14.3 dB.
- ▶ played the rain peaking at 0.167 tamed and 0.849 before.
- At 50%, the part went down 9.4 dB. Kept, rain read "at the middle once tamed", and the spread was 28 → 4.0 dB.
- After Apply, the rain played with the dip in its audio (peak 0.297). The list said "tamed".
- After a reload, it was the same, and Even out offered nothing to change.

### Step 132: the synthesizer's filter types and sweep (docs/synth-plan.md)

The owner deployed step 130 and asked for the next feature: the filter envelope, first on the list.
- **Each layer's filter** has a kind: **Low-pass**, **High-pass** or **Band**. The cutoff knob is named for the kind: Bright, Cutoff or Centre.
- **Sweep** (±4 octaves) is where the cutoff starts; **Settle** is about how long it takes to come back to the cutoff.
  - Above the cutoff, a note starts bright and closes, as a pluck or an acid line does. Below it, a note opens, as a pad does.
  - It is an attack-free AD filter envelope with its depth as one knob: the least of a synth's filter envelope that makes those sounds.
- **It moves the filter's `detune`, not its frequency.** So it adds to a noise layer's slide and wobble, which already move the frequency, rather than fighting them for the same control.
- **Strength:** a softer note sweeps less, from half the sweep at nothing to all of it at full strength: velocity to filter envelope, as on most synths. A high-pass no longer drops its cutoff for a soft note, since a lower cutoff makes a sound fuller, not darker.
- **Presets:**
  - The drums use the kinds: the Kick's click, the Snare's noise and the Hat's noise are high-passed; the Clap is a band at 1.2 kHz with a high snap.
  - The Wide pad opens from two octaves under over 1.5 s.
  - New synths: **Acid** (a resonant saw snapping open on every note) and **Stab** (spread saws, bright and closing fast).
  - The dice give a high-pass or band now and then, and a sweep a third of the time.
- **Old sounds:** a recipe without a kind or a sweep reads back as a low-pass that stays put. The nine first presets still sound sample-for-sample as at step 120 (checked in Chromium, voice against voice).

Checked: type check, 420 tests (1 new: the dice pick every kind and sometimes a sweep; others extended: old recipes read back unswept, kinds and sweeps clamped, mutate keeps the kind), build. In Chromium:
- Acid's first 60 ms are about 10 times brighter than with no sweep, and by 250 ms they match.
- Every new preset bakes with no NaN, peaks 0.39 to 0.9.

On an emulated iPhone:
- The Clap shows Band and Centre 1.2 k; Acid shows Low-pass, Sweep +4.0 oct and Settle 250 ms.
- Settle hides while Sweep is off, and High-pass renames the knob Cutoff.
- No page errors.

### Step 133: Even out matches, every sound, before and after side by side (the owner's report)

The owner, after trying steps 129 and 131: "I didn't really perceive a difference with the first application, and it only considered 2 samples out of 4 that I had. ... a before and after that are side by side rather than viewed off from each other." The other two were made with Make; asked, the owner chose to include them, and said lowering the volume, or a normalization technique, is fine.
- **Why there was little to hear:** sound effects usually come as loud as a file goes, with peaks at about −0.1 dB. A gain may not lift a peak past −1 dB, so the quiet-sounding ones (a click, a knock) could not be lifted, and the loud ones (a pad, a whoosh) came down only to the middle. Four such sounds, 14 dB apart, ended 9 dB apart.
- **They now meet where every one can reach** (`meetingOf`): the middle, unless a sound's peak allows it no lift that far. Then it is the loudest level all can reach, so they truly match and the set plays quieter, never more than 12 dB under the middle. A gain may lower a sound up to 24 dB (`LEAST`), and still lift it 12 at most. The four sounds end 0.2 dB apart: the pad −15.5 dB, the click −1. The sheet says where they meet and why the set plays quieter.
- **Every sound**: made sounds join imported ones, each row saying which. A sound remade in the synthesizer drops its gain and dip, as its audio is new.
- **Side by side** (the Before/After switch is gone):
  - The overview is two columns, **Before** and **After**, a bar per sound on one scale, the meeting level dashed in both.
  - **Play the set before** and **Play the set after** sit side by side.
  - Each row is two halves, each its own ▶, level and bar, so a sound is heard as it is and then as it will be with two taps. Its gain slider is below.
  - **Tame** shows the waveform as it is above the waveform as it will be, each with its own ▶ and playhead.
- Gains not set by hand are suggested again whenever a dip is kept, from the meeting level found again.

Checked: type check, 428 tests (1 new: four sounds as loud as a file goes meet at −19.6 LUFS within 2.5 dB; with room they meet at the middle; one that cannot be lifted takes the set at most 12 dB under), build. On an emulated iPhone 13, with a click, a pad (both peaking at −0.1 dB), rain with a clap, and a chime made with Make:
- Even out measured 4 sounds: 14 dB apart → 0.2 dB, meeting at −19.6 LUFS.
- The pad's Before played at a gain of 1.000, its After at 0.168.
- Play the set after showed as playing.
- Rain tamed (down 14.3 dB) was lifted +7.0 dB to meet the rest. After Apply, opening again offered nothing to change.
- No page errors.

### Step 134: the synthesizer's slide has its own time and a snap (docs/synth-plan.md)

The owner deployed step 132 and asked for the next feature: the pitch envelope.
- **Before**, a layer's slide always ran over its attack and decay, so a long decay meant a slow slide: no 808 drop under a long tail.
- **Each layer's slide** now has a **Time** of its own (5 ms to 3 s) and a **Snap**, 0 to 1:
  - At 0 it is the even glide it was, an exponential ramp, straight in pitch.
  - Towards 1, most of the slide happens at once and the rest eases in (`slideShape`, a mix of straight and 1 − e^(−8x)), played as a curve of 64 points (`slideCurve`, `setValueCurveAtTime`).
  - Time and Snap hide while Slide is 0.
- **Old sounds:** a layer kept before reads back with its slide over its attack and decay (`envelopeSlideTime`), unsnapped. The presets that do not say otherwise get the same, so the Soft presets are unchanged.
- **Presets:**
  - The **808**'s body starts an octave up and drops onto its note in 50 ms (snap 0.6) under its 1.4 s decay; its click drops in 30 ms (snap 1).
  - The **Kick** drops two octaves in 120 ms (snap 0.7), and the **Snare**'s tone in 50 ms.
  - The dice snap 40% of slides.
- **Caught in checking:** moving the pitch's starting value into the slide's loop briefly dropped every oscillator layer's cutoff setting, leaving them at Web Audio's 350 Hz default. The voice-against-voice comparison with the step 120 presets found it before it was kept.

Checked: type check, 430 tests (2 new: a slide's shape and curve, the 808's fast drop with presets' slide over their envelope otherwise; old recipes now also read back with their slide's time and no snap), build. In Chromium:
- The nine Soft presets sound sample-for-sample as at step 120.
- The 808's body is near its note within 5 to 20 ms snapped, against about 100 Hz on the way down unsnapped.
- Kick, 808 and Snare bake with no NaN.

On an emulated iPhone:
- The 808 shows Offset +12, Slide −12, Time 50 ms and Snap 60%.
- Chime, which has no slide, hides Time and Snap.
- Keep and Remake still work. No page errors.

### Step 135: audio whose clock stands still is made anew (the owner's report)

The owner: with a freshly imported sound, playback "would work once, and then when trying to press play, it doesn't have any audio playback." Their screenshot shows the clip editor with Stop showing and the playhead at 0: the player thought the sound was playing, but the audio clock was not moving. Not reproduced on a device; the likely cause is iOS leaving the audio saying it is running while its clock stands still (after the file picker, which can take the audio for its own preview). Step 71 made the audio anew only when it was `interrupted`, or asked to start and had not, so audio that said it was running was never mended.
- **Each gesture reads the audio clock** (`wake`, `web/audio/player.ts`): if the audio is running and its clock has not moved at all since a gesture more than 0.4 s before (`STALLED_FOR`), it is stuck, and it is made anew there, as step 71 does. Every voice plays on from where it was heard (its start, if nothing was heard).
- The clock is read afresh whenever the audio starts or stops, or the page is shown or hidden, so audio just resumed is not taken as stuck.
- In practice, the first tap after the audio sticks (Stop, or Play again) mends it, and the sound plays.

Checked: type check, 429 tests, build. In Chromium, with an audio clock made to stand still while saying it ran: the play stayed at 0; the next tap made the audio anew, and the sound went on, 0.51 s in after half a second; taps while the clock ran made nothing anew. On an emulated iPhone 13 the page loads with no errors.

### Step 136: the synthesizer's drive (docs/synth-plan.md)

The owner asked for every remaining slice of production sounds, each deployed as it is done: drive first, then stereo, delay, reverb and chorus.
- **Each layer has Drive** (0 to 1, in Tone): saturation after its envelope. A tanh curve, the wave pushed into it up to ten times (`driveGain`, `driveAt`), on a `WaveShaperNode` oversampled 4×, so the overtones it adds do not fold back as harsh ones.
- **After the envelope, not before:** a note's loud start is rounded into overtones and its quiet tail is left nearly clean, as a driven amplifier does. A harder note is driven harder.
- **About as loud:** the curve is turned down by the square root of how much it lifts a quiet wave. The 808's body measures 0.36 RMS clean and 0.36 at half drive; full drive is a little quieter (0.29).
- **What it is for on a phone:** at half drive the 808's body (65 Hz) gains a third overtone at 22% of its fundamental, at 196 Hz, which a phone's speaker can play, and a fifth at 7%. The tanh is symmetric, so the overtones are odd ones.
- **Presets:** the 808 at 50%, Reese 40%, Acid 35%, Sub's saws 30%, Kick 25%. The dice drive a quarter of layers.
- **Old sounds:** a layer kept before reads back with no drive and no shaper in its path; the nine Soft presets are still sample-for-sample as at step 120.

Checked: type check, 432 tests (1 new: the curve keeps its sign, stays within full scale, lifts a quiet wave and squeezes a loud one; old recipes read back undriven), build. In Chromium: overtones and loudness as above; the driven presets bake with no NaN. On an emulated iPhone:
- The 808 shows Drive 50% on its body and off on its click.
- Moving it to 60% marks the sound changed.
- Keep and Remake still work. No page errors.

### Step 137: the synthesizer bakes in stereo, with a width for each layer (docs/synth-plan.md)

The second slice of production sounds.
- **A bake renders in stereo** (two channels, `bake`). It is turned down past the ceiling by its loudest sample on either side.
- **Each layer has Width** (in Unison, beside Voices and Spread), 0 to 1. It spreads the layer's unison copies evenly from left to right, lowest copy left (`unisonPan`).
  - A copy is placed with a gain for each side into a channel merger (`panGains`). In the middle it is full on both sides, as a mono copy is; towards one side it fades out of the other. So width 0 is exactly the sound as it was.
  - Width hides, like Spread, with one voice or on noise: a single copy has nothing to spread.
- **Kept as small as it was:** a bake whose two sides are the same (no width anywhere) is kept as a mono WAV (`channelsToKeep`). `wavFile` writes one channel or several, interleaved.
- **Presets:** Supersaw (80% and 60%), Wide pad (90% and 70%) and Stab (60%). The dice give width to most thick layers.
- **Still on a phone's one speaker:** the wide presets' two sides stay 0.86 to 0.92 alike, and their middle (left and right averaged) is within a tenth of the same sound with no width. They widen in headphones and do not thin out in mono.
- **Not changed:** Apply in the clip editor (trimming for good) still writes one channel, as it does for an imported stereo sound. A wide made sound trimmed for good becomes mono.

Checked: type check, 435 tests (3 new: how copies are placed and their gains on each side; one channel or two kept; a two-channel WAV's header and interleaving), build. In Chromium:
- The nine Soft presets are still sample-for-sample as at step 120.
- Supersaw, Wide pad and Stab bake in two channels; Chime and Kick bake identical sides.

On an emulated iPhone:
- The Supersaw shows Width 80%.
- Kept, it is stored as a two-channel WAV, and a kept Chime as one channel.
- No page errors.

### Step 138: the synthesizer's delay, the first effect on the whole sound (docs/synth-plan.md)

The third slice of production sounds.
- **A sound has effects** (`Recipe.fx`), after its layers are mixed: the delay first. Each effect's mix at 0 is no effect at all; the sound is not routed through it.
- **The delay** (`effects` in `web/audio/synth.ts`):
  - **Time** is in beats of the project's tempo (1/16, 1/8, dotted 1/8, 1/4, dotted 1/4, 1/2), so echoes land on the grid the loops and phrases use.
  - **Mix** sets how loud the echoes are; **Repeats** sets how much of each echo comes back as the next, up to 90%.
  - It is a **ping-pong**: both sides go in as one, the first echo is on the left, and the rest alternate, each darker (a low-pass at 4 kHz in the loop, as tape and analogue delays lose highs).
  - It is a **send**, as on a mixing desk: the dry sound passes unchanged, and the echoes are added.
- **The tail:** a bake rings on until its echoes fall below a thousandth (−60 dB), at most 8 s (`effectsTail`).
  - A shot's clip, and a phrase kept to play once, end there.
  - A phrase kept to loop stays its bars long, and everything past the bar (its echoes, its last notes' release) is folded back onto its start (`foldTail`), so it is heard as the loop comes round, as a DAW's "wrap the tail" does, rather than cut. A phrase with no effects is cut on the bar as before.
- **One Effects section for both kinds**, below a rule, marked as on the whole sound:
  - A shot's effects are the shot's.
  - A phrase's are those of the voice playing it, a preset's or the shot's (then the shot's change with it).
  - Choosing a preset brings its effects.
- **Live:** the pad and the phrase's play go through the same effects. They are made again only when the effects or the tempo change, so the echoes ring on between notes.
- **Presets:** Stab (dotted 1/8, 30%, repeats 40%) and Acid (dotted 1/8, 20%, 30%). Neither mutate nor the dice change effects.
- **Old sounds:** a recipe kept before reads back dry. Dry sounds bake as they did before this step (to within one rounding step).

Checked: type check, 438 tests (3 new: the echoes' gap and tail; a loop's tail folded round; effects made safe, a preset's kept, mutate leaving them; old recipes read back dry), build. In Chromium:
- A click through the delay at 1/4 of a half-second beat, mix 60%, repeats 50%, echoes on the left at 0.5 s, the right at 1 s, then alternating, each half the last.
- Stab looped over 2 s stays 2 s, its start louder for the wrapped echoes, against 5.05 s played once.

On an emulated iPhone:
- Stab shows Mix 30%, Time 1/8 · and Repeats 40%, and Chime shows the delay off.
- The phrase with Stab as its voice shows Stab's delay; it plays, and is kept looped.
- No page errors.

### Step 139: the synthesizer's reverb (docs/synth-plan.md)

The fourth slice of production sounds.
- **Reverb** on the whole sound, a send like the delay: **Mix** (0, off) and **Size**, the seconds the room rings until it falls 60 dB (0.3 to 6 s).
- **The room is made, not recorded** (`reverbImpulse`), for a `ConvolverNode`:
  - Noise, different on each side, so the room is wide.
  - From fixed seeds, so a bake is the same every time.
  - Falling 60 dB over the size, after a 15 ms gap that tells the ear how far the walls are.
  - Darker as it fades: each sample leans more on the last, as air and walls soak up highs first.
  - Scaled to the energy of a click, so at full mix the room is about as loud as the sound.
  - Made once per size and context: a 6 s room takes 14 ms.
- **The room hears the echoes too**, as a reverb after a delay on a desk does. The tail is the echoes, then the room, at most 8 s.
- **An effect that is off shows only its Mix:** Time and Repeats hide while the delay is off, and Size while the reverb is off, as Settle hides while Sweep is off.
- **Presets:** Clap (25%, 0.8 s), Snare (15%, 0.9 s), Supersaw (25%, 2 s), Wide pad (40%, 3.5 s), Stab (15%, 1.5 s, with its delay).

Checked: type check, 440 tests (2 new: the room rings its size, wide, darkening, the same each time, at a click's energy; the tail holds the echoes then the room), build. In Chromium:
- Sounds without reverb bake as before.
- The Clap's room is −30 dB at 0.3 s, −54 at 0.6 and gone by 0.9, and fully wide (its sides' correlation −0.02).
- The reverb presets bake with no NaN.

On an emulated iPhone:
- Wide pad shows Mix 40% and Size 3.50 s, Clap 25% and 800 ms, Chime off.
- Size hides with the reverb off, and Time and Repeats with the delay off, for a shot and for a phrase's voice.
- Wide pad plays and is kept. No page errors.

### Step 140: the synthesizer's chorus (docs/synth-plan.md)

The fifth and last slice of production sounds.
- **Chorus** on the whole sound: **Mix** (0, off) and **Depth**.
- **How it works:** two copies of the sound, each about 15 ms late, with their delay swayed up to ±6 ms × depth at 0.8 Hz.
  - One copy goes to each side, swaying in opposite directions.
  - The pitch wavers apart left and right, so the sound grows wider and thicker.
- **First in the chain:** the chorus comes before the sends, so the delay echoes it and the room hears it, as on a desk.
- **Live, its swaying keeps running:** when a sound is replaced or the editor is closed, the swaying is stopped once the longest tail (8 s) has rung out.
- **Depth hides while the chorus is off**, as the other effects' knobs do.
- **Presets:**
  - Keys, new: a triangle with a sine an octave up, chorus 60% and depth 60%, a room of 2.5 s.
  - Wide pad: chorus 50% and depth 50%, as well as its reverb.

Checked: type check, 441 tests (1 new: the chorus's tail and its presets), build. In Chromium:
- Sounds without chorus bake as before (largest difference 1.5e-7).
- With the chorus alone, Keys' sides correlate 0.69, down from 1; the preset as a whole correlates 0.58. No NaN.
- The difference between the sides changes over time, as the copies sway.

On an emulated iPhone:
- Keys shows chorus 60% and depth 60%, and Chime shows the chorus off with Depth hidden.
- A phrase played with the shot's voice shows the shot's effects.
- The sound plays and is kept. No page errors.

### Step 141: a level lane's controls on the lane, so it never scrolls away (the owner's report)

The owner, shaping a wobble on a phone: "I can't see the diagram when trying to control it ... I would prefer if we can optimize the UI, whereas we can co-locate the interactions to the controls." Choosing a segment opened a 3×2 curve picker and three full-width sliders under the toolbar, and a full-width Trace loudness button sat above them. The sheet scrolled, and the lane being shaped left the screen. Mockup: `docs/mockups/lane-controls.html`. The owner said "Build and deploy" without answering its three choices. Built with the mockup's own answers: handles and chips both, the other segments dimmed, and level lanes only.
- **A wobble's handles on its curve** (`wobbleAt`, `drawWobble` in `web/ui/clip-editor.ts`; `wobbleHandles`, `wobbleFromCrest`, `nudgeKnob` in `web/sources/levels.ts`):
  - The chosen wobble shows its envelope, dashed either side of its centre line, and two handles: the first crest (◆) and the tail (●, at 0.7 of the way).
  - Dragging the crest up or down sets the depth that reaches the finger. Sideways, it steps cycles, a step each 8 px, more toward the start.
  - Dragging the tail down steps damping up, a step each 3 px.
  - Sideways and on the tail the drag is stepped, not under the finger: a crest a few pixels from the segment's start, followed exactly, jumped from 4 cycles to 16 in 15 px.
  - While a handle is dragged, its numbers float above it, the old line shows faint and dashed, and the chips it changes light up. One drag is one Undo.
  - A handle within reach of a point is left out; its chip is the way in.
- **The chosen segment stands out:** the rest of the line is dimmed to 40%.
- **One row of six curve icons**, 40 px, on a phone. Their names are kept for a screen reader, hidden from sight.
- **The wobble's knobs are a row of three chips** (Cycles, Depth, Damping) in place of three sliders. Each is dragged sideways, typed after a tap, or stepped with the arrow keys, and is a `slider` to a screen reader.
- **A point's callout:** a chosen level point's value (with − and +, a twentieth of the range each), time and Delete float over the lane by the point, above it or below near the top. This is so on desktop too. Enter at a chosen point goes to its value.
- **The wand joins the toolbar** on a level lane on a phone, an icon, in place of its full-width row.
- **The lane and toolbar are pinned:** in Lanes on a phone, the lane is sticky at the top of the sheet, with the toolbar under it (`--grid-h`, from a ResizeObserver), and anything taller scrolls under them. This works inside the sheet's one scroll area, by the sheet contract.

Checked: type check, 442 tests (1 new: the crest sits on the curve a quarter swing in; left where it is, it gives the same knobs; two steps toward the start add a cycle, higher is deeper; each knob stays in its range), build. On an emulated iPhone 13, with the wind-up's amount lane:
- A wobble chosen: the lane, the toolbar with the wand, the six icons and the three chips all fit, with nothing to scroll (the sheet's scroll height is its height).
- The crest dragged left and up: 4 cycles at 0.15 became 5 at 0.20, with the bubble and the ghost line showing.
- The tail dragged down 18 px: damping 2 became 2.6. The Cycles chip dragged left 48 px: 5 became 2.
- Trace loudness from the toolbar: Few, Some and Many under the lane.
- On an iPhone SE, the sheet scrolls 133 px: the chips go, and the lane and toolbar stay put.
- On a desktop, a point's callout sits above its point.
- No page errors.

### Step 142: the Hierarchy merged into the Inspector (the owner's report)

The owner: "The hierarchy and inspector seem redundant. They feel like they can be merged into one view." Asked how, they chose: on both the phone and the desktop; a strip of the scene's entities pinned above the selected entity's Inspector; without the meters, and without template rows.
- **One panel** (`web/index.html`, `#inspectorDock`): the tree (`#hierarchyRows`, still `renderHierarchy`, `web/ui/hierarchy.ts`) sits between the panel's title and its scroll area. It keeps its size, up to two fifths of the panel, and scrolls on its own past that. With one row it hides: the header below already names the entity.
- **The desktop** has two columns: the scene and the dock, and the Inspector on the right. The left split is gone (`web/ui/shell.ts`).
- **The phone's tab bar** is Inspector, Graph, Timeline, Sounds.
- **Rows** keep the shape in its colour, the label, the eye, hiding with a parent, and a group as one row (`tile ×61`). The activity meter is gone, with `activity` and its test.
- **Templates** are no longer rows. A spawn route in the spawner's Events shows how many of its instances that entity has live, of how many it can have ("excited hit → spawn ring 0 / 4"), read each frame (`liveCount`, `web/main.ts`). A template spawned only by another template's routes is not shown anywhere now; none of the scenes has one in use.
- **Caught in checking:** the strip first shrank to nothing on a phone, squeezed by the long Inspector below it; it no longer shrinks.

Checked: type check, 430 tests, build. On an emulated iPhone 13: the Inspector drawer shows circle › small circle above the circle's Inspector, a row selects, and Orbitals and Tessellation (one row each, `tile ×61`) show no strip. On a 1280 × 800 desktop: the scene fills the left, the strip and the Inspector on the right, and the circle's Events show "0 / 4" on its spawn. No page errors.

### Step 143: a slider on every number, and the phone Inspector a level at a time

After `docs/mockups/inspector-drill.html`. Typing a number to see what it does was slow, and on a phone the Inspector was one long list seen through a small window.

- **One number control** (`web/ui/number.ts`): a typed field and a slider between the number's min and max, with the ends shown. Where a property's range is the component kind's, the ends are fields too: typing past an end widens it, and a rest typed past the range widens the range. A number with no range gets one around its value (`fallbackScale`), or a time scale for durations. Dragging moves relatively, finer as the finger moves away from the rail (¼ past 44 px, ⅒ past 88 px); arrows step 1% (Shift 10%); a double tap goes home. A property's slider also shows its segments and where its value is now. A two-thumb form (`pairControl`) sets a mapping's from → to.
- **Live while dragging:** the entity is rebuilt under the finger, and the panels wait (`dragging()`, `whenSettled()`) until the thumb is let go, so the control stays under the finger.
- **Everywhere:** position (ends at the scene's extent), properties and colour channels, inputs, behaviour knobs and the move's scale, mapping glide, amount and target ends, and the Graph's numbers and source settings. Library expression knobs that are durations got a `max` (`src/library/expressions/index.ts`), so their sliders have a sensible end.
- **The phone Inspector drills** (`web/ui/drill.ts`): a crumb bar, entity › component › property, replaces the strip and the heading. At the entity level the drawer shows tiles (Position, each component with two live values, Mappings, Inputs, Events); a tile goes a level down. Tapping a crumb goes up; the crumb you are on opens a menu of its neighbours (the entity crumb's menu is the Hierarchy). ‹ › step between components. The desktop keeps the full Inspector.
- **Search:** with more than 12 components (the Mandala has 93) the tiles and the component menu get a search that narrows them as it is typed.
- **Pick** (`web/ui/pick.ts`): the crosshair at the end of the crumb bar turns the scene into a picker. A touch selects the entity and component under it; where several overlap, they are outlined and listed by the finger. The component in view is outlined in the scene.
- **Not built:** a swipe between components, one undo step for a whole drag, pick on the desktop.

Checked: type check, 446 tests, build. On an emulated iPhone 13, every scene: the tiles, a component level and the crumb menus work (the Mandala 93 tiles; "petal" leaves 40, "arm" 36 in the menu); a slider drag changes a glow's spread live and keeps it on release; pick on overlapping glow and disc lists both above the drawer. On a 1280 × 800 desktop: no crumbs, the strip and the full Inspector with sliders, and the Graph's numbers. No page errors.

### Step 144: kits, a session in one tap (the owner's request)

The owner: "As I add more sounds to the sound library, there's no notion of sound sets or groups. This is moving towards like a sound kit or presets that load assets into the play session." Asked, they chose a kit as a full preset (scene, sounds, pad and tempo), kits that point at sounds, one kit loaded at a time, and starter kits. Mockup: `docs/mockups/kits.html`. The owner said "Build and push" without answering its table of choices: built with the mockup's own answers.
- **A kit** (`web/sources/kits.ts`, pure): a name, a scene, a tempo and a pad, its sounds by id in order, each perhaps marked to start playing. A starter is a scene, a tempo and four of the synthesizer's presets by name. Changing a starter saves a copy, "Soft (yours)"; the starter stays as it came.
- **Kept** in IndexedDB beside the sounds: the database's version 2 adds a `kits` store (`web/audio/store.ts`), and a store in memory has kits too. The loaded kit's id is kept in local storage (`stimmy.kit`; empty: no kit).
- **The Sounds panel** (`web/ui/kits.ts`, `web/ui/sounds.ts`) opens on **Kits**, beside **All sounds**: your kits, the three starters (Soft, Drums, Synths) and All sounds (no kit), each a card with its pad in miniature and Load. **+ Kit** keeps what plays now (this scene, the pad's sounds and the tempo) as a new kit, loaded. A card opens its kit: its name, scene and tempo, and its pad as Play shows it, the scene's shapes first, dashed. Tap a sound, then Earlier, Later, Starts playing or Take out; + ticks sounds from the library in or out. Delete kit has Undo, and its sounds stay.
- **All sounds** shows each sound's kits as dots, and filters by kit or by In no kit.
- **The pad** plays the scene's shapes, then the loaded kit's sounds in its order (`padSounds`); with no kit, every sound, as before. Its chip, first in the row of modifiers, names the kit; tapped, it opens a sheet of kits, which warns first if loops are playing.
- **Loading** stops the loops and the sounds playing, sets the kit's tempo and plays the sounds marked to start. A kit on another scene moves the page there (the scene menu already reloads the page) and carries across the reload, in session storage, the mode it was loaded in and what Undo needs. A toast says what loaded and how many loops stopped, with Undo.
- **A starter is made the first time it is loaded**: each preset baked as the synthesizer bakes a shot, at the starter's tempo, and kept quietly in the library. A starter whose sound was deleted makes it again when loaded.
- **A new person**, with no sound, no kit and nothing chosen, starts with Soft loaded, so the pad is never empty.
- **What follows the loaded kit:** the tempo set from the top bar or by tap tempo, and a scene picked from the menu, are kept in it (not in a starter). A sound imported or made joins it (a starter is copied first). Even out hears the loaded kit's sounds together, not the whole library.
- **A sound deleted** leaves your kits at once, and its Undo puts it back where it was. The status names the kits it left.

**As built**, against the mockup:
- The pad's order is changed by **Earlier and Later** on a chosen sound, not by dragging: the buttons work the same by finger and by keyboard. Dragging is not built.
- A sound starts **playing** with its kit (and loops if it is set to loop); the mockup's **latched** is not built.
- **Undo brings the kit back, not its loops**, and the warning says so.
- **Choosing several sounds in All sounds and Add to kit…** is not built: a kit's + does this from the kit.
- A sound a kit names that is not on this device is **left off the pad**, not shown as a grey zone; the kit's own pad shows it as "not on this device".
- Starter sounds made across a reload (a kit on another scene) start at the first touch, as browsers start audio only in one.

Checked: type check, 453 tests (6 new: the pad plays a kit's sounds in its order, only those on this device, every sound with no kit; one sound in two kits, moved, set to start, taken out; a starter copied under a free name; kits listed yours first; every starter's scene and presets exist; a stored kit made safe), build. In Chromium on an emulated iPhone 13, from an empty library:
- Soft is loaded at the first visit: its four sounds are made, and the tempo is 70.
- Bubble moved earlier and set to start: the change is kept as Soft (yours), loaded, and the pad's zones follow its order.
- In Play, the chip opens the kits; Drums loads Ripples in Play, its four sounds made, with the toast; Undo goes back to Circle and Soft (yours).
- With no kit and a wind-up kept, + Kit makes Kit 1 with it; a sound made then joins Kit 1; deleting the wind-up takes it out of Kit 1, and Undo puts it back in its place.
- No page errors. On a desktop the tempo shows 70 and the Sounds tab shows the kit.

### Step 145: kits as a toolbar on the sound list (the owner's report)

The owner, on a phone, after step 144: "I lost the ability to assign signals to sounds. Previously, there was a list with these phase diagrams for each, but now it's opaque." The Sounds panel opened on Kits, which hid the list of sounds with their marks, and a kit's pad showed only names. Asked, the owner said a kit should be "just a group of sounds to be played in a session" that "scopes what I see in the sounds panel ... just a toolbar, not its own separate view", with a toolbar in place of the chips.
- **No Kits view, no Kits | All sounds switch, no filter chips.** The Sounds panel is the list again, each sound with its marks over its waveform, as before kits.
- **The kit is in the toolbar** (`web/ui/kits.ts`): a picker before Even out, Make and Import. Choosing a kit loads it, as the pad's chip does, and the list shows its sounds in its pad's order; All sounds shows every sound. The picker also holds the starters and "+ New kit from what plays".
- **⋯ beside it opens the kit's settings** under the toolbar: name, scene, tempo, its sounds ticked from the library, and Delete kit. With no kit, it offers a new kit from what plays.
- **The chosen sound's place in the kit is a toolbar over the list:** ↑ and ↓ (earlier, later on the pad), Starts, and Take out. They replace the kit editor's pad grid and its buttons.
- A sound imported or made while a kit is loaded still joins it, so the kit is the context the list is edited in.
- The Play chip and picker, loading, starters, the toast and Undo are as in step 144.

Checked: type check, 453 tests, build. On an emulated iPhone 13: Soft is loaded at the first visit and the list shows its four sounds with their marks; Bubble chosen, then ↑, moves it first (kept as Soft (yours)); Pop unticked under ⋯ leaves the list; All sounds shows all four again, and the Play chip says All sounds. No page errors.

### Step 146: the Sounds panel's toolbar in one row (the owner's report)

The owner: the Make button "seems out of place or not polished". It was a bordered text button beside a bare Import icon, and with Even out, the status and the kit picker the bar wrapped, leaving Make alone on a second row.
- **One row** on a phone, a small phone and a desktop: the kit picker and ⋯ on the left; Even out, Make and Import on the right, one height, border and radius, ⋯ matched to them.
- **Make is the main action:** the accent's border and fill, its label kept. Even out is an icon on a phone, labelled on a desktop. Each keeps its name for a screen reader.
- **What the panel says** ("blip kept ...", Undo) is on a row of its own under the toolbar, and takes no room when there is nothing to say.

Checked: build; on an emulated iPhone 13, iPhone SE and a 1280 px desktop, every control of the toolbar sits on one row, 44 px high. No page errors.

### Step 147: loops land strictly on the grid and last whole bars (the owner's request)

The owner: "Sometimes when using the looper, my beats don't come out in sync of what I want them to." Asked, they said hits land a bit early or late and the loop's length is off. A plan for a loop editor was drawn first (`docs/loop-editor-plan.md`, mockup `docs/mockups/loop-editor.html`); of its two open questions the owner decided: "Recording should be strict to grid alignment and loop lengths should be whole bars."
- **Strict** (`alignAdaptive(…, strict)`, `web/sources/tempo.ts`): with the grid on, every hit's start lands on the nearest line of its beat's grid however far off it was played. Before, a hit further than the tolerance stayed as played. Each beat still chooses eighths, sixteenths or triplets; strict, a far tap counts by its real distance, so the grid nearest it wins rather than the plainest pulling it onto the hit before it. A release or a change of strength still moves only when close to a line, so a hold keeps about the length it was played.
- **Whole bars** (`fitBars`, `web/sources/loop.ts`, through `Align.bar`): a loop's length, already rounded to whole beats, is fitted to bars of 4. A loop of 1 or 2 beats repeats to fill a bar, keeping what it was made from, so ½ brings the short one back. Any other length goes to the nearest whole bar, at least one: made longer, the end is silent; made shorter, a hit that starts past the new end is the pattern played again and goes with the rest of its mark, and a hold still down there is let go at the end.
- **Mix's grid** reads grid on or grid off (was grid auto). Off, a loop keeps the timing and length as played, as before.

Checked: type check, 457 tests (4 new: strict starts and loose releases; 5 beats to 4, the fifth hit dropped, 7 to 8; a hold past a shortened end; 2 beats repeated to a bar and halved back, 3 to 4), build. In Chromium on an emulated iPhone 13 (Circle, Soft): five taps on small circle, a little off, ● Loop let go late, gave a 4-beat loop; two taps a beat apart gave a 4-beat loop with a hit on each beat. No page errors.

### Step 148: Apply becomes Done; cutting for good moves behind ⋯ (the owner's report)

The owner: Apply "seems to be very confusing because I notice I reach for it when I start trimming. So in my head, I apply the trim. I don't flatten all my results." Their choices: the Trim row's last button confirms rather than cuts, and the cut gets another name, out of the row.

- **✓ Done** (`done-trim`, in place of `apply-trim`) confirms the trim: a selection drawn but not yet trimmed to is trimmed to (as Trim does: nothing cut, one Undo step; a selection the same as the part changes nothing), then, on a phone, the Trim tool closes back to the view. It is offered whenever the editor is not recording.
- **Cut away the rest** is the old Apply, unchanged in what it does (the audio, marks, levels and dip outside the part deleted for good; Undo brings them back while the sound stays chosen). It is the first item of the sound's ⋯ menu, above Clear all edits, in the menu's red, greyed while the whole sound plays. The status after a trim points there ("⋯ Cut away the rest to delete it for good").

Checked: type check, 453 tests, build. On an emulated iPhone 13: Chime, Trim, a selection drawn from 0.46 to 0.93 s, Done: "Trimmed: plays 0.46 s to 0.93 s", the Trim tool closed to the view. ⋯ showed Cut away the rest and Clear all edits; Cut away the rest left it 0.47 s long with Undo offered. No page errors.

### Step 149: a sound says what it gives, not who hears it (the owner's report)

The owner, on Tessellation: "I'm not a fan of these really long lists. A sound should just tell what it outputs." Under its waveform each sound listed every entity that hears it: "→ tile 1, tile 2, … tile 61".
- **Each row now says what the sound gives** (`web/ui/sounds.ts`): its length, its gain if evened out, then its marks counted by word and its level lanes: "2.0 s · 1 hold (note), 1 beat (hit)".
- **Who hears it is no longer listed.** Only "heard by nothing" is said, when nothing in the scene listens to its marks.

Checked: type check, 457 tests, build. On an emulated iPhone 13 in Tessellation, the wind-up's row reads "2.0 s · 1 hold (note), 1 beat (hit)". No page errors.

### Step 150: the loop editor, a piano roll of the loops playing (the owner's request)

The owner, after step 147's plan (`docs/loop-editor-plan.md`, mockup `docs/mockups/loop-editor.html`): "Proceed."
- **Opening it:** a ring on the pad held still for 450 ms (`LONG_PRESS`), or **Edit** in Mix's tools for the chosen loop. It is a sheet as Mix is, a little taller, the pad hidden under it and the scene live above; Done closes it. A ring's tap, its drags and Mix are as they were.
- **Every playing loop is a row** (`web/ui/loop-editor.ts`), not one loop's stems: each zone loops on its own, so lining a kick up with a snare means seeing both. Each row is drawn where it plays on the shared clock, round its own length, so loops line up; a loop shorter than the longest shows again, faintly, after itself, past a hatched line. The row held long opens in hand: the length, slide and strength act on it, and tapping a row's name takes another in hand. A rolling loop is shown and not edited.
- **A hit** (`hitsOf`, `web/sources/edit.ts`) is what one press made: a group's copies together, and a tap that became a hold as one, so it moves as one. A tap is a short block, a hold as long as held, a sound a dot.
- **On a lane:** a hit dragged moves on the snap grid, the clock's grid, and its stop follows; a hold's right edge dragged stretches it (at least a sixteenth, never past the loop's end); a tap chooses a hit; an empty step tapped makes a copy of the row's nearest hit there. The drag shows as it goes and applies on lifting.
- **The toolbar:** Snap 1/8, 1/16 (first), 1/3 or off; Quantize the chosen hit, or every hit of every loop, by 50, 75 or 100%; the row's length − and + a bar (`cut`, `web/sources/loop.ts`: what starts past a new end goes, a hold there is let go at it); ◂ ▸ slide the row's loop a snap step earlier or later (its origin moves: nothing wraps).
- **The chosen hit:** Delete, Duplicate (to the next free step) and its Trig, the conditions Mix already has, stepped through. Strength: the row in hand's hits as bars under the lanes, dragged up and down; a hold's changes of strength keep their share.
- **Applied at once** (`reshape`, as halving does), so the loop is heard changed on its next pass. Undo in the sheet steps back through every change made since it opened. Keys: ← and → move the chosen hit a snap step, Delete removes it.
- **Made editable on opening** (`editable`): a loop repeated to fill a bar (step 147) gets a mark for each copy, so each copy moves on its own, and its trigs are carried across; what it was made from is forgotten, so ½ and ×2 work from the edit.
- **The first loop's first hit is a bar's 1:** when the first loop sets the tempo, the clock now moves onto a bar line (`ontoBar`, `web/sources/catch.ts`), not only a beat, so the editor's ruler starts where the person started.

**As built**, against the mockup:
- Rows are loops, not one loop's stems (above).
- **Ghosts** (where each hit was played) are not built: a loop does not keep its times as played.
- The length is changed a bar at a time by − and +; dragging the end handle is not built. What falls past a shortened end goes at once, with Undo, rather than being greyed until Done.
- Slide is ◂ ▸, not a drag of the ruler. The pad's Undo after Done is not built; Undo is in the sheet.
- Automation lanes are the next stage.

Checked: type check, 464 tests (7 new: editable marks and their trigs; hits of a tap become a hold, a group and a sound; move wrapping and stopping at the end; stretch, remove, copy and strength; quantize by an amount on the clock's grid, snap, slide; cut; the first loop onto a bar line), build. In Chromium on an emulated iPhone 13: a loop of small circle and one of Chime recorded; a long press on small circle's ring opens the editor with both as rows, the first hit at the bar's 1; a hit dragged moves a snap step and is chosen; an empty step tapped adds a copy; + makes it 2 bars and Undo 1 again; Delete, Quantize all and Done work, and the pad comes back. On a 1280 × 800 desktop the editor opens from Mix's Edit. No page errors.

### Step 151: Roll and Echo kept on single sounds, and the pad's scroll bar off the zones (the owner's report)

The owner: "the effects are a little bit awkward to use ... they apply universally across all the sounds, where sometimes I just want to have it applied to a specific sound. Also, scrolling on large lists like this is awkward because the virtual scroll bar overlaps with the cards themselves." Asked, they chose: tap the effect, then tap the sounds; and an effect stays on a sound until removed.
- **A tap on Roll or Echo arms it** (`web/ui/looper.ts`): the button glows and says "pick", the zones turn dashed, and a hint bar over them says "Tap sounds to roll them; tap again to stop", with All and Done. A zone tapped while armed takes the effect, or loses it, and plays nothing. Done, or the button tapped again, ends choosing.
- **Kept on a zone until removed:** the zone shows ⟳ (roll) or ◌ (echo) and a brighter border; the button says "on 2". Its live acts and its loop roll or echo, and a loop made on it later rolls too. A sound kept rolling rolls while its zone is pressed and stops when the finger lifts (`endRepeat` in `web/sources/fx.ts`): a sound gives no release, so before it would have repeated until Roll was let go.
- **Held, Roll and Echo work as before:** on the zones played meanwhile, or with none played, on everything; together with what is kept.
- Loading another kit drops what was kept: its zones are other sounds.
- **The scroll bar:** the zones leave 10 px on the right, with a stable gutter, so the bar never lies over them. The modifiers' small labels are shorter ("tap/hold", "hold, play") and cut with an ellipsis rather than spilling into the next button.

Checked: type check, 465 tests (1 new: a roll kept on one zone repeats only it, and its repeat ends when the finger lifts), build. On an emulated iPhone 13 in Play: a tap on Roll shows the hint and "pick"; Bubble tapped shows ⟳; Done leaves Roll saying "on 1"; Echo held is momentary as before; the zones end 10 px before the scroll area's edge. No page errors.

### Step 152: a mark's callout over it, in place of the boxes under the lane (the owner's report)

The owner, of a chosen hold's detail (from, to and strength as big boxes under the lane, then Delete): "the note length is already visually seen in the diagram, so having it such that the input fields surface when you are operating on the edges makes more sense. And that you can just offer a quick summary view rather than these big bulky blocks that are not even laid out properly. Same with strength. And delete is awkward too." Asked, a callout over the mark (`web/ui/clip-editor.ts`), as a level point's (step 141):
- **One line:** `▬ hold  0.00–1.15 s  strength 1  🗑`, above the mark's lane, over the wave, centred on the part of the mark in view. Nothing opens under the lane.
- **A field only for the edge worked on:** a touch on a hold's edge, or a drag of it, shows that edge's time as a field (`to [1.41] s`), and the callout follows the edge; a beat dragged shows `at`. A new hold being drawn shows the edge being drawn. A touch on the body goes back to the one line. The times tapped, or Enter on a chosen mark, make them both fields; Escape goes back.
- **Strength as a chip**, dragged sideways, tapped to type, or stepped with the arrows, one Undo step a change, and said ("hold (note)'s strength 0.75"). The chip is the wobble knobs' (step 141), now one helper for both, `slideChip`.
- **A bin** in place of the Delete button (a new `trash` icon); Delete and Backspace still remove the chosen mark.
- On a narrow phone the name gives its room to a field, and with both times as fields the strength chip hides; the callout stays within the lane on an iPhone SE.

Checked: type check, 465 tests, build. On an emulated iPhone 13 and iPhone SE: Pad's hold touched shows the one line; the times tapped show from and to; the strength chip dragged left gives 0.75 and says so with Undo; the end edge dragged shows only `to`, following it; the body touched gives the one line back; Chime's beat shows `0.00 s`, Enter gives the `at` field, the bin removes it. No page errors.

### Step 153: the loop editor nudges the selection, or everything (the owner's report)

The owner: "Dragging the notes is very hard and inconsistent. Also, if we can just use nudgers for that. However, the current nudging does it for all the notes rather than the selection. So there should just be some behavior where you nudge the current selection or nudge them all if nothing is selected or all of them are selected."
- **A selection** (`web/ui/loop-editor.ts`): a tap on a hit adds it to the selection or takes it out, across loops; **Select all** and **Select none** in the toolbar; an empty step tapped with something selected clears it (with nothing selected it still makes a copy of the row's nearest hit, so a near miss no longer adds a hit while working on a selection).
- **◂ ▸ nudge**, first in the toolbar: the selection a snap step (a 24th of a beat with Snap off), or every hit of every loop when nothing or everything is selected. A loop whose every hit moves moves on the clock (its origin), so nothing wraps or is cut; a part of one moves its hits (`move`). ← and → do the same. One press is one Undo, however many loops it moved (Undo holds a change across loops as one).
- **Quantize, Delete and Trig** act on the selection, Quantize on everything when nothing is selected; Duplicate on one hit.
- **Dragging is easier to start:** a finger within 22 px of a hit takes it (a tap is a thin block), and a hold's end within 16 px of its right side.
- **A sound pressed again in the same loop is a hit of its own** (`close`, `web/sources/loop.ts`): it was taken as a change of strength on the first press, since a sound has no stop, so it shared that mark and was not put on the grid strictly. It now lands on the grid like any other hit.
- The toolbar is two rows on a phone: ◂ ▸, Select, the length; Snap, Quantize, its amount.

Checked: type check, 466 tests (1 new: a sound pressed twice is two marks, both on the grid), build. On an emulated iPhone 13 with a loop of small circle and one of Chime: a tap 10 px beside a hit selects it ("Quantize hit"); ▸ moves only it a sixteenth; an empty tap clears the selection; ▸ then moves every hit of both loops; one Undo puts both back; Select all then ◂ moves everything; Chime's second press lands on a sixteenth. No page errors.

### Step 154: link in two touches, a driver then a target (the owner's report)

The owner: the editing is "awkward and all over the place"; "a couple of interactions" should assign a behaviour to a property or a whole component. Built after `docs/mockups/links.html`, with its recommended answers.

- **The tray** (`web/ui/tray.ts`): in Edit, a strip under the scene, kept above any drawer. Its chips: the selected entity's motions (to share one), the library's motions (breathes, trembles, pulse, swell, swing, tint), the scene's inputs by their labels (beat, hold, build-up ...), and the sounds. A search at its start narrows them. A tap arms a chip; a tap on it again, or Cancel, puts it down. An input then a motion arms the motion played by that input ("trembles, played by hold").
- **Touch 2:** while a chip is armed, pick mode is aimed (`Pick.aim`, `web/ui/pick.ts`): the banner says what is armed, every shape is outlined, and a touch links it; where shapes overlap, the list by the finger chooses. In the Inspector every property row is a target too (`linking` hook).
- **What a pair writes** (`web/ui/links.ts`, pure, tested): a behaviour, the rack the engine has. On a whole shape a motion moves what it usually moves (`usualProperties`: a size, a glow's brightness, a line's width for a tremble, a colour for swing and tint; breathing also lifts a glow hung on it), at a starting amount (`startingAmount`: breathing 8% of a length's rest, as the circle's 6.4 px). An input becomes a pulse (a beat), a swell (a hold) or `follows` (a level). A motion already on the entity gains a move rather than a second rack; touched onto another entity, it is copied. A toast says what was made, with Change to open it.
- **Sounds as drivers:** each playing sound also gives its words on inputs of its own (`soundInput`: "hit of sound <id>", `web/ui/sounds.ts`), so a link hears that sound alone. Nothing else listens to them.
- **Tags:** a behaviour's tag on a property shows its amount and is dragged sideways to set it (160 px a span; `grab()` in `web/ui/number.ts` keeps the panels while it moves); a tap opens the behaviour's card. The cards show only when opened, and **+ Behaviour** is gone.
- **The engine:** an entity now hears the scene inputs its assigned behaviours read (`hearsOf`, `src/scene/scene.ts`), as it did for mappings; a behaviour may move any property of its entity, so one motion is shared (`checkBehaviour`, `src/scene/entity.ts`); a `follows` expression, the plainest motion (`src/library/expressions/index.ts`).
- **Not built:** swiping a tag away to unlink (the card's ✕ does it), a long press switching a tag to a mapping's set, Undo on the toast, a tray order by use. All built in step 155.

Checked: type check, 474 tests (8 new: links, and behaviours played by inputs), build. On an emulated iPhone 13: breathes then the small circle made "breathing 2 → disc size, glow brightness"; hold then trembles armed "trembles, played by hold"; hold then the size row made "hold swell"; the breathing tag dragged 80 px went from ±6.4 to ±46.4; a tag opened its card. On a 1280 × 800 desktop, breathes on the circle, Mandala, Tessellation (every tile, one link) and Hum, and a sound's pulse with the Graph open. No page errors.

### Step 155: the rest of two-touch links: swipe to unlink, hold to set, Undo, the tray by use

The owner: "Build all" of what step 154 left out.

- **Swipe a tag away:** a behaviour's tag dragged up or down past 36 px turns red and says "unlink"; let go, and that motion no longer moves the property (`unlink`, `web/ui/links.ts`); with no move left, the motion goes. A press decides its way at 6 px: sideways sets how much, as before; up or down unlinks.
- **Hold to set:** a tag held still for 0.55 s switches. A pulse, a swell or a follow played by an input becomes a mapping that sets the property, from its rest to its rest plus the amount (`toSet`: "hold swell" → "hold swell sets", 80 → 120); the mapping's tag held switches back (`toMove`, named by the input's label). A motion that plays on its own, and a colour, say why they cannot.
- **Undo:** every link made from the tray, every swipe and every switch says what it did along the scene's top, with Undo, which puts the entity's definition and running racks back (`undo`, `web/main.ts`; the Inspector's `announce` hook). A link's toast also keeps Change.
- **The tray by use:** each link made counts its chip on this device (`localStorage`, `stimmy.tray.uses`); the tray shows the entity's own motions first, then up to six chips used most, then the rest in their groups (`byUse`).

Checked: type check, 477 tests (3 new: hold to set and back, what cannot set, the tray's order), build. On an emulated iPhone 13: hold linked to the disc's size and undone; linked again, held to "hold = 80.0", held back to "hold swell ±40.0", swiped away and undone; breathing held said why it cannot; after a reload, hold came first after the circle's own motions. The earlier checks of every scene, phone and desktop, again. No page errors.

### Step 156: no Undo for loading a kit (the owner's report)

The owner: undo messages were obtrusive; switching kits should not offer one. Undo is for deleting or changing something, not for changing what the UI shows.

- **Loading a kit** (`web/ui/kits.ts`) no longer shows a toast with Undo. The chip and the list already say which kit is loaded, and the picker is the way back. A note shows only when loading stopped loops ("Drums loaded · 2 loops stopped"), with no button; the picker's warning no longer promises Undo. A kit on another scene no longer carries the kit it replaced across the reload.
- **Undo stays** where something is taken away or changed: a kit or a sound deleted, a link removed (step 155), Even out's levels, a sound's edits in the clip editor, the loop editor, and a loop let go from its ring.

Checked: type check, 465 tests, build. On an emulated iPhone 13 in Play: loading a kit from the chip shows no toast and no Undo; no page errors. The note when loops stop was not tried in the browser.

### Step 157: the Inspector as lanes, in sections

The owner: every editable attribute shown "out from the get-go is overwhelming" when the point is "to quickly find a property and then edit it"; "almost like MIDI tracks, collapsible in the list", linked "from one button". Then: "sections for scannability. Like 'transform.' Borrow from unity or unreal", inside each component ("the most mobile friendly"), favourites later. Built after [mockups/lanes.html](mockups/lanes.html), its recommendations taken.

- **Sections are data.** Each property of a kind says its `section` (Transform, Shape, Appearance, Sound; Shape when not said) and whether it is `advanced` (`PropertyKind`, `src/scene/entity.ts`; `src/library/components.ts`). Place is Transform, colour and "shows" are Appearance, a glow's "starts at" and a voice's edge, wobble, wobble speed, wave, pluck and ring fold under Advanced. A kind heard, not seen, has no Transform. The engine drops both fields from what it compiles.
- **Lanes** (`web/ui/inspector.ts`, the pure part in `web/ui/lanes.ts`): the entity's own Transform first, folded to one line (`x 0 · y 0 · from the centre`); then a folder a component, nested after what it hangs off, the first open; inside each, its sections, each folded to a line of what it holds (Transform folded until something moves or changed it); then Mappings, Inputs and Events as folders at the foot. A lane is one row of 44 px: icon, name, a dot for each thing that moves it, its value (a colour, its swatch), a trace of its last two seconds (a still lane, a dashed line) and its arm button. What is folded and open is kept by entity across rebuilds.
- **A tap opens a lane in place:** its rest on a slider between its ends, then each link a row. A behaviour's row is its name (a tap opens its card; held 0.55 s, it switches to setting, as a tag did in step 155), its amount on a slider either way of zero with what it adds now as a tick, and ✕, with Undo. A mapping's or a parameter's row is its tag. On a phone one lane is open at a time. A lane's body is built only when opened, so a folded lane costs a row.
- **Arm, then a driver** (`web/main.ts`, `armLanes`): a lane's button arms it, as a track is armed to record, and the banner says "disc size: pick what moves it"; the tray's chips are ringed, and the one tapped links every lane armed on one behaviour, its toast with Undo and Change. A folder's button arms the whole shape (what the driver usually moves on it); a touch on a shape in the scene arms it too. A driver armed in the tray first still works the other way round: a touch on a lane, or a folder's head, links it. `linkTo` takes a list of targets; `knobPages(…, true)` gives every place property a knob, so a Transform lane can be linked. Pick lets a touch through to the tray (`through`).
- **Filters:** All, Moving (something links to it), Changed (written otherwise than the entity started), with their counts, and a search by the lane's or its component's name. A filter opens what matches and hides the rest, sections and folders included, and the foot. Only lanes in view draw their trace.
- **The phone's drill-down goes** (question 1): the crumb bar names the entity alone, its menu the scene's tree, with pick; the tiles and levels are gone. Pick opens the component's folder and brings it into view below the filter bar (`focusComponent`; `reveal` honours `scroll-margin-top`), and an opened folder is the component the scene's outline rings. The desktop shows the same lanes (question 2).

Differs from the mockup: the Mappings stay a folder at the foot rather than going (question 4), because adding a mapping, learning one and the feeds need a home; a mapping still shows as a dot and a row in each lane it sets, and its tag opens its card there. "Changed" is against what the entity started as, not the kind's rest, which answers "what did I change?".

Checked: type check, 484 tests (7 new: every kind's sections, folders in order and sections in order, a voice with no Transform, Changed, the filters, folded lines, the trace), build. On an emulated iPhone 13: the circle's lanes; disc size opened, its breathing amount typed to 20, ✕ and Undo; its rest typed to 90 and Changed counted 1; the search "bright" found glow brightness; size armed then pulse linked ("pulse → disc size"); halo armed whole then trembles ("trembling → halo size"); pulse armed in the tray then glow's folder touched ("pulse → glow brightness"); hold linked to glow spread, its name held to "hold = 27.0"; a link's name opened its card; pick opened halo's folder; Hum's voice shows Sound and its Advanced fold, no Transform. On a desktop the same lanes, a trace in each. The Mandala builds 92 folders and 674 lanes at the same frame rate as the drill-down did. No page errors.

### Step 158: generators, with Roll and Echo as two of them (the owner: "proceed with your defaults")

After the audit (`docs/generators-research.md`), the owner took its defaults: generators on a pad zone first, Print wanted, timing measured in the first step. This is §3, steps 1 and 2, plus the measurement:
- **`web/sources/generate.ts`, pure:** a `Generator` is data (order, rate, steps each with a strength, gate, swing, runs while held or after each hit with repeats and a fade), and one question, `generate(gen, input, from, to)`: the acts it makes between two beats. Order "repeat" repeats each held note from its own press (Roll); any other order is one stream through the notes held, from the first press of the run, up, down, up and down, as played, or random seeded by the step (an arpeggiator; `consumes` says its presses are its input). "after" repeats each act heard, weaker each time (Echo). Also `notesOf` (acts into notes, for drawing and printing), `offAt` (a roll's off beats) and `makesAfter`. Presets: `rollGenerator`, `echoGenerator`, `ARP`.
- **`web/sources/fx.ts` rebuilt on it.** Echo, Roll and Echo Out are each a generator asked since the last step (`dueTimed`), so the timed queue and the toggling repeats are gone. The API the looper uses is unchanged. The old file is kept as `web/sources/fx-reference.ts`, used only by tests, as `referenceStep` was for the compiled engine (step 112).
- **Held to the old:** `test/generate.test.ts` plays 20 random sessions through both (presses, changes of strength, lifts, Echo and Roll turned on and off at three lengths, rolls ended by a lift, loops echoing out), stepped as the looper steps. Every step must give the same acts, and every act must pass or wait the same, with `busy` and `pending` agreeing. With Roll's gate changed from ½ to 0.4 the test fails at beat 2.29, so it does bite. Six more tests cover notes, Arp's orders and rests, gate and swing, Roll's off beats, and Echo asked in two halves giving what it gives at once.
- **How late the effects land, measured:** the looper records, for each act a generator makes, how long after it was due it was done: the step's own rounding plus how far behind the frame its step ran (`behind`, from `main.ts`). The Inspector's Debug section shows `effects late avg … worst … spread … ms`. In a headless browser, with frames about 67 ms apart, it read 43 ms on average and 92 at worst. On the owner's phone it says whether sounds need scheduling ahead (§3.4; `docs/architecture-audit.md` also expects 0 to 17 ms at 60 Hz).
- **Found while checking, fixed:** step 151's hint ("Tap sounds to echo them") took room above the zones, so every zone moved down 42 px as Roll or Echo was armed, and a tap aimed at a zone could land on the one above it. The hint now floats just above the pad, over the scene, and the zones stay put.

Checked: type check, tests (7 new), build. On an emulated iPhone 13 in Play: Echo armed, Bubble kept (◌, "on 1"), Bubble tapped four times; the Debug section then showed the effects' lateness from 20 echoes. Step 151's check passed again (arming, ⟳ on Bubble, Echo held momentary, no label overflow). Zones do not move while arming. No page errors.

### Step 159: robustness, the audit's first five fixes

The owner asked to build the first of the next steps in `docs/architecture-audit.md`: fixes 1 to 4 and 11, each one that stops a freeze, a stuck shape or a clipped burst.

- **A refused edit to a copy leaves its group as it was** (finding 1, `replaceEntity` in `src/scene/scene.ts`). Every copy is built aside first; the group is swapped only when all are built, and put back if making the lanes fails. Before, the group was deleted first, and a refused edit to one tile of a study left every later step throwing.
- **No non-finite value is read in or kept** (finding 2, `src/core/finite.ts`). A step reads an input that is NaN or ±Infinity as 0 (`finiteInput`), in the bound step, the reference step and every column a scene or pool writes into lanes; `gather` does not hear a signal that is not a finite number, so it cannot spoil another merged with it. `previous` and `latch` keep their last finite value (`keepFinite`), the same in all three steps, so a property limited in rate, or any loop through `previous`, recovers on the next good step.
- **A master bus with a limiter** (finding 3, `web/audio/master.ts`). Every live sound, the reverb, the scene's voices and the synthesizer's audition go out through one gain at about −3 dB and a limiter at −2 dB (ratio 20, 1 ms attack), one per audio context, in place of `ctx.destination`. Offline bakes keep their own ceiling.
- **The scene comes back after the GPU is lost** (finding 4, `makeRenderer` in `web/main.ts`). On a lost device or context, a new renderer is made on the same canvas (for WebGL once the browser restores the context) and draws the scene as it was; the scene lives in the engine, so nothing is lost. `document.body.dataset.gpuRecovered` counts recoveries.
- **Plucks capped** (finding 11, `web/audio/voices.ts`). At most 4 struck notes of one voice and 16 in all ring at once, the oldest fading out in 12 ms to make room; two strikes of one voice within 8 ms are one; and once 16 started together (a ripple through many copies) the rest are not made at all. A NaN strength no longer reaches the envelope.

Not done here: scheduling plucks at the step's time belongs with musical time on the audio clock (finding 7).

Checked: type check, 497 tests after merging step 158 (6 new here: a refused group edit leaves the group stepping and a good edit after it works; NaN and Infinity in the bound and reference steps, a latch and a loop through `previous` recovering; the same in lanes, one lane's NaN leaving the other alone; a NaN signal not spoiling another; every voice reaching the speakers through the master gain and limiter), build. The bench is unchanged within its noise. On an emulated iPhone 13: the circle, Hum and the tessellation run and take taps with no page errors; the circle's WebGL context lost with `WEBGL_lose_context` shows the browser's lost face, and once restored the circle and its halo are drawn again and go on moving.

### Step 160: form, one parametric shape

The owner, on making "aesthetically pleasing concepts" quickly: shapes are parametric for now (docs/components-plan.md, question 3). Built after the plan's "Form".

- **A kind, `form`** (`src/library/components.ts`): the superformula's shape, its edge's distance at each angle, with `radius` (its farthest point), `points` (0 a circle, rounded to whole), `pinch`, `round`, `alpha` and a fill. A point is up at turn 0. Its presets are data (`FORMS`, `src/library/forms.ts`): circle, flower, star, petal, squircle, gear, blob, drop.
- **Drawn as a distance field** (`web/render/shapes.ts`): the radius along the ray, divided by how steeply the edge runs across it there, so sharp points keep a soft edge of about a pixel. Its farthest radius over a turn (`formPeak`) is worked out on the CPU and kept, so the radius means the same for every form. Its numbers do not fit the row's four floats with its turn, so `points`, a whole number, carries the turn as its fraction.
- **Differs from the plan:** the superformula's two exponents are one, `round`, for the same reason; every preset was chosen with them equal.

Checked with step 161.

### Step 161: formulas, arrangements, and the library's entries

The owner: "taste is functional expression … ultimately it allows any placement of x, y. We just have tools to make that easier"; counts fixed for now; and recipes "are just pre-built expressions or formulas … part of a larger library and specification". Built after the plan's "The model" and "The library", folded (every formula worked out once).

- **Formulas** (`src/scene/formula.ts`): text such as `radius * cos(t * tau)` parsed into plain data (never run as code) and worked out against named numbers: + − * / % ^, parentheses, the constants `pi`, `tau`, `e`, `golden`, and twenty functions (`cos`, `sqrt`, `mix`, `wave`, `atan2`, `deg` …). `hash` is a pure integer scatter, so the core stays without randomness.
- **Arrangements** (`src/scene/arrange.ts`; `EntityDefinition.arrangements`): a `count`, a chain of `steps` and what each copy holds (`each`: shapes, arrangements or entries' uses), nested to any depth. A step sets values in order; `x`, `y`, `angle` and `scale` place the copy in its parent copy's frame, any other value is handed down, and a shape takes one named like its property ("fill.h"). Every formula reads the copy's numbers (`i`, `n`, `t`, `u`, `depth`, `hash`, `parent.*`), the knobs of the entry it is in and the values set before it. `expandRepeats` (now given the registry) makes them into plain components after the repeats', each marked `made` by its arrangement, so the engine, renderer and lanes need nothing new; an arrangement may nest in one of the entity's own components (`parent`), which moves or turns it whole. At most 2,000 components an entity.
- **Library entries** (`src/library/entries.ts`, `LIBRARY.entries`): one specification, `LibraryEntry` (a line, a group, knobs with ranges, and what it makes), for everything with a name: Place (ring, spiral, grid, hex, line, wave, scatter, rose curve, jitter), Turn (face out, spin), Vary (grow, swell, alternate, hues, fade), a form's presets as shapes, and compositions (sunflower, mandala, bloom, tunnel, constellation, rose, tiles). No tool name is in code. A use gives knobs as formulas read where it is used, whole ones rounded, each kept within its range.
- **The Garden scene** (`web/scenes/garden.ts`): a mandala used from the library on a turning wheel (the wheel's turn and size are links, so the whole mandala turns and swells), over a constellation; about 170 components, 0.07 ms a step.

Differs from the plan: knobs are not yet linkable; a count of 1 still numbers its copy ("mandala 1 petals 3 petal").

Checked: type check, 502 tests (18 new: the formula's precedence and refusals, hash, frames composed and values handed down, knobs kept in range, an entry using itself, the budget, every entry expanding, the honeycomb, expanding again after a change, Garden; four for form), build, bench. On an emulated iPhone 13: Garden draws its forms, the mandala turns.

### Step 162: Components in the Inspector

Built after the plan's "In the Inspector" and the owner's "add it to the Inspector and call it Components".

- **An arrangement is a folder** in the lanes (`web/ui/components.ts`), its line what it uses and how many it made (`flower mandala · 53 shapes`); what it made is not a folder each (`planLanes` leaves it out), and a touch on one of them in the scene opens its arrangement.
- **Inside:** a use's knobs, each a number on a slider (a count marked *fixed*), changed when the thumb is let go, since every copy is made again; an arrangement's count, its steps (an entry's knobs, or a `set`'s formulas as fields refused until they read) with ✕ and "+ step" from the library's Place, Turn and Vary; what each copy holds, nested. **Dice** rolls a use's knobs within their ranges, **Mutate** nudges them; **Open as components** writes what it made out as plain components (Blender's ungroup); **Remove**. Adding, opening and removing say so, with Undo.
- **Add from the library:** a folder of chips, by group: Shapes (a form's presets), Arrangements (twelve dots placed by a Place entry), Compositions.
- The pure edits are `web/ui/compose.ts`: add, change, remove, open, dice and mutate.

Not yet: keeping an arrangement as an entry of one's own, linked knobs, and a mockup's previews (a Place card's points, a Vary card's bars).

Checked: type check, 508 tests (6 new), build. On an emulated iPhone 13 in Garden: the flower's folder, its knobs; Dice; petals typed to 6 made 29 shapes; tunnel added from the library, with Undo; the circle's lanes unchanged; no page errors.

### Step 163: Add in sight, and an entry's knobs over a copy's values (the owner: "I don't see how to create anything")

- **Add** in the Inspector's bar, beside All, Moving and Changed (`web/ui/inspector.ts`): it opens "Add from the library" and brings it into view. Before, the library was a closed folder at the foot of every component, out of sight on a phone.
- **What was added is shown:** its folder is opened and brought into view, marked before the change, since the change draws the Inspector again at once.
- **A knob wins over a value of the same name** (`src/scene/arrange.ts`): spiral's `angle` knob had been read as the copy's angle, 0, so a sunflower added from the library lay along one line. Now a formula reads values handed down, then the entry's knobs over them, its lets, and the copy's numbers over all. Garden was unchanged, since its compositions name no such knob.

Checked: type check, 522 tests (1 new), build. On an emulated iPhone 13 in the circle scene: Add, then sunflower, drew its spiral and opened its folder; no page errors.

### Step 164: scenes of one's own, and a stack of steps on what is selected (the owner: "in a new scene, add component, then apply effects and generators on top of it iteratively, selecting by touch or a selector query, viewing them live")

Built after `docs/stack-plan.md`, with the owner's four answers: an editable stack (Blender's modifiers), a touch selecting a whole group and a selector on any step, edits shown at once and steps that move, and scenes made new, kept on the device and reopened, with an undo history.

- **New scene** in the scene menu (`web/scenes/mine.ts`): a blank canvas, "Scene 1", kept in localStorage as plain data like the built-in scenes, listed under Yours; Rename and Delete in the same menu. Every edit is kept (`edited` in `web/main.ts`: the scene written back, what arrangements made left out, `unmade`), and **↶ ↷** in the top bar step through its history, edits close together (a drag) one step.
- **Apply** at the top of a group's folder (`web/ui/components.ts`): rows of chips, Layout, Turn, Vary, Motion, and Group's repeat ×6. A step goes on the end of the group's chain; a lone shape or composition is wrapped first (twelve copies for a layout, one otherwise; `applyEntry` in `web/ui/compose.ts`); repeat nests the group in six copies round a ring (`repeatGroup`).
- **The stack:** each step a card folded under its head (the newest open): on/off, ↑ ↓, ✕, its knobs, and **only**, which copies it acts on: every copy, one of the library's selectors with its knobs, or a formula. A slider follows the drag for a group of up to 60 shapes, else changes when let go (making 300 copies again takes about 90 ms on a laptop).
- **The engine** (`src/scene/arrange.ts`): a step's `off` and `where` (a formula or a select entry's use); formulas compare (`< <= > >= == !=`) and join (`and or not`) (`src/scene/formula.ts`); a **move** step (`{ move: { property: { by, amount, period, phase, shape } } }`) worked out per copy into primitive nodes: one clock an arrangement, and `multiply`, `add`, `wave`, `mix` shared by copies that move alike, linked into the property (a scale multiplied, else added), named `~<arrangement>/…` and made afresh with it. A copy whose place moves and holds more than one shape, or one off its middle, gets an unseen `pivot` component (a kind neither drawn nor heard) that what it holds nests in; a copy holding one shape at its middle hands the moves to the shape, turned into its frame.
- **The library:** `motion` (rotate, sway, pulse, ripple, bob, orbit, twinkle, colour cycle) and `select` (every other, first part, last part, range, random part, outside, inside) in `src/library/entries.ts`.
- **Touch:** pick (⌖) on a made shape opens its group's folder and brings it into view.

Not yet: saving to a file and importing, a selector made by touching copies one by one, moves driven by a tap or a hum rather than time, and adding a group beside another rather than around it.

Checked: type check, 532 tests (11 new: comparisons, selectors and off, pivots and shared nodes, moves running, a lone shape's moves turned into its frame, the stack's edits, kept scenes), build, bench (the built-in scenes unchanged). On an emulated iPhone 13: New scene; Add star; Apply ring, sway, hues; hues only on every other; ↶ and ↷; reloaded, the scene as left; ring's radius dragged, the stars following; face out switched off; pick on a star opened its group; no page errors.

### Step 165: guides, and the pad as Play's toolbar (the owner: "the layouts should have guide lines generated from the path representing the function")

Asked: "The layouts should have guide lines generated from the path representing the function. It's hard to see how spiral to example works because it lays it out discretely." And: rename the Inspector to Scene, Edit as part of the Play toolbar that opens and closes, a new scene in Edit not Play, the clipped top bar and Apply rows, and Play as an accent.

- **Guides** (`guideOf` in `src/scene/arrange.ts`): an arrangement's steps worked out at fractional copy numbers (`i`, `t`, `u` continuous, `hash` held at 0.5, moves and switched-off steps left out), sixteen samples a copy, closed when the next copy lands back on the first, broken where a step jumps (a grid's next row). `evaluate` takes the functions it calls, so the guide's `hash` is steady. Drawn in Edit with the Scene panel showing, for the selected entity's arrangements, as a faint dashed path with a dot at the first copy, in an SVG over the scene (`drawGuides` in `web/main.ts`), turned and scaled with the component it is anchored on. Each Layout chip in Apply carries the path in little (`pathPreview` in `web/ui/components.ts`), so a spiral reads as a spiral before it is applied. A composition (Garden's) has no guide yet: its arrangements are inside an entry.
- **Apply's rows wrap**, each group's name above its chips, rather than running off the right edge.
- **The Inspector is the Scene panel** (tab, title, labels); the desktop centre tab once called Scene is **View**.
- **Play's toolbar is the pad's row**: Edit is its last button (`trail` in `LooperHooks`), the top bar is gone in Play, and a grip above the pad folds its zones away and back (`stimmy.padFolded`), the scene re-centring in the room left.
- **A new scene opens in Edit**, the Scene panel open on the library (`sceneArriving` in `web/scenes/index.ts`, through `sessionStorage`); any switch of scene keeps the mode it was made in, so the installed app no longer drops into Play.
- **The top bar fits a phone**: Play is the accent; Step once shows only while paused; undo and redo narrower; the clock gives way under 360 px.

Checked: type check, tests (3 new for guides), build. On an emulated iPhone 13: the top bar 390 of 390 px; New scene landed in Edit with the library open; circle added, spiral applied, its guide drawn; Play, the pad's grip folding and opening, Edit back from the pad; Garden with no errors.

### Step 166: each copy's centre marked on its guide (the owner: "ensure that the center of each component is shown where it lies on the guide line")

- `copyCentres` (`src/scene/arrange.ts`): where each copy of an arrangement sits at rest, worked out as the copies are (its real `hash`, moves left out), sharing `layoutPath` with `guideOf`. On a path layout the marks lie on the guide; jitter moves them off it by as much as it moves the copies.
- `drawGuides` (`web/main.ts`) marks each centre as a small dot (1.5 px, the first 2.25 px) with a thin dark edge, seen over light shapes; up to 400 marks a guide. The guide itself is a thin continuous line, not dashed (the owner: the dots were too big beside the shapes, and the line should be continuous).

Checked: type check, tests (1 new: the marks are where the copies are made, and on the spiral's line), build. On an emulated iPhone 13: star with spiral, then jitter, 12 marks each on a star's centre; no page errors.

### Step 167: a true spiral, and seeds (the owner: "the spiral doesn't even look right … the placement of the stars don't look like they follow a nice continuous path along the curve")

The library's spiral had been a sunflower's seeds: each copy turned the golden angle (137.5°) from the last, so neighbours by index sit across the middle from each other, and the guide through them looped wildly.

- **spiral** (`src/library/entries.ts`) is now one curve winding out: copy `i` turned `i × turn` (40°) and `start + spread × i` out (20, then 7 a copy), so each copy is next to the one before, along the guide.
- **seeds** is the golden-angle layout, unchanged; Sunflower uses it and looks as it did. It carries `guide: false` (`LibraryEntry.guide`): its seeds sit on arms that wind both ways, not on one path, so no line is drawn, only the dots at their centres.
- A scene of one's own that used spiral now shows the new curve.

Checked: type check, tests (1 new: spiral's copies each farther out and next to the last; seeds with no guide and its twelve centres), build. On an emulated iPhone 13: circle and star with spiral, each copy on the line; Garden unchanged; no page errors.

### Step 168: a group's path as a thing of its own (the owner: "I have a path that I fill with subcomponents, and the path operates as a natural interface or a point of transformation over the rest"; keep `u` with a fixed count; stage 1)

- **The path component** (`src/scene/arrange.ts`, `src/library/components.ts`): every group of copies has an unseen `path` component, `<arrangement> (path)`, its copies nested in it; its place, turn, scale and `along` kept on the arrangement (`PathSettings`) and written back from its lanes (`withProperty`).
- **Along**: copies moved on along the path, the count kept (`make`, `copyCentres`).
- **The Scene panel**: the path's lanes as a folder of their own, linkable (`web/ui/lanes.ts`); an along slider in the group's folder (`web/ui/components.ts`); `madeCount` leaves the path out.
- **The scene**: a tap on the guide or a copy's centre selects the path; a drag moves it (`web/main.ts`).

See docs/path-plan.md. Not yet (stage 2): the layout's knobs and along driven live.

Checked: type check, 540 tests (path nesting, its place turning and scaling the copies, along, a link on its turn kept and live, an edit in its lane kept on the arrangement), build, bench (Garden's step 0.13 ms, 0.10 before). On an emulated iPhone 13: spiral of circles; dragged by its line, saved as x 48, y −24; tapped, its folder with along; its lanes with link buttons; no page errors.

### Step 169: what was done said small (the owner: "the undo button is taking valuable preview space")

In a scene of one's own, where ↶ and ↷ are in the top bar, an edit's message ("circle repeated") no longer repeats Undo in a bar across the top of the scene: it is a small pill in the corner, touches passing through it, gone in under two seconds (`say` in `web/main.ts`, `.link-toast.quiet`). Built-in scenes, with no top-bar undo, keep the bar and its Undo.

Checked: type check, tests, build; on an emulated iPhone 13, Apply showed the pill and the spiral stayed in view; no page errors.

### Step 170: the focus bar (the owner: "Touch always selects, bar replaces the drawer, build it")

The mockup `docs/mockups/focus-edit.html` built. In Edit, under the scene, a bar shows only what is on what was touched (`web/ui/focus.ts`), a level at a time:

| Level | The bar | On the scene |
|---|---|---|
| nothing | ＋ Add, a chip per group and per other entity | every group's guide |
| a group | its count, its steps as chips coloured by verb (off ones struck), its entry, along, ＋ to apply, All properties ›, Remove | its guide, and handles to move, turn and scale its path |
| a step | that step's card, opened: knobs, on, order, selector | the guide bright, the copies it acts on ringed (`copiesActedOn` in `src/scene/arrange.ts`) |
| a part | what moves it (motions and links), All N properties › | a ring on it |

A touch in Edit always selects, never plays: on nothing, back to nothing; on a copy, its group, then the copy itself; on a component of the entity's own, that part. The Scene drawer is behind All properties ›. A new scene lands on ＋ Add. The handles write the path's x, y, angle and scale (`root.path`), live for groups of 60 copies or fewer. `web/ui/components.ts` exports its rows (`stepRow`, `madeBody`, `applyStrip`, `uiFor`) for the bar, and its step-card styles cover both.

Not yet: part rows are read once when opened, not live; a link's driver is named only as a motion or by its source's prefix; the path's knobs live and copies flowing along it (path stage 2).

Checked: type check, 541 tests (`copiesActedOn`), build, bench (Garden's step 0.08 ms). On an emulated iPhone 13: circle scene; New scene → Add → circle → ＋ → spiral → its card → back → a copy touched → the turn handle dragged, saved as angle 45 → empty space; Garden's flower chosen by a touch on a phone and at 1400 px; no page errors.

### Step 171: components taken away (the owner: "There's no way to delete components")

A group had Remove; a component of the entity's own had none, and a group whose shape had a link refused its Remove (the link's behaviour was on what had gone).

- **A bin on the header** (the owner: "Add the delete button to the header itself like a quick action"; not a swipe, which is hidden and competes with scrolling and sliders): in the focus bar for a group or a part, and on each component's and arrangement's folder in the Inspector, replacing the Remove buttons in their bodies. What is nested goes too, and the message says how many. One of several copies is made by its group, so there the button is in words, "Remove circle ×12". Undo as for any edit.
- **What hung on it** (`withoutComponent` in `web/ui/compose.ts`): links, moves and mapping targets on it go. A behaviour or mapping left with nothing to move goes too, unless it announces events or something reads it. A shared motion stays on what is left.
- **What read it** reads its rest instead (a node `was disc.radius`), so events still carry what routes need: the circle's disc can go and its rings still spawn.

Not yet: removing a whole entity; removing one copy of a group.

Checked: type check, 544 tests (every group and up to four components of each entity in every built-in scene taken away with all its racks running), build. On an emulated iPhone 13 and at 1400 px: the disc removed and undone, the halo removed in the Inspector; in a new scene on the phone, a linked circle removed and undone; no page errors.

### Step 172: a scene deleted from beside its name (the owner: "scenes can be deleted too. It should be a quick option. So we'll see it with the scene")

A bin beside the scene's name in the top bar, in Edit, for a scene of one's own; it was the last line of the scene menu, behind a question. It deletes at once and opens the circle, where "Scene 1 deleted" offers Undo, which brings the scene back and opens it (`stashDeleted`, `restoreMine` in `web/scenes/mine.ts`: kept over the page's reload). The menu's Delete does the same. Where the browser refuses to keep it for Undo, it asks first. The built-in scenes have no bin. On a phone, a scene of one's own shows no clock, to make room, and a long name shortens.

Checked: type check, tests, build; on emulated phones 390 and 320 px wide and at 1400 px: made, deleted, brought back with what was in it; no page errors.

### Step 173: a kept scene can no longer blank the app (the owner: "The app opens to a blank. I think something broke")

Step 167 made `spiral` a new curve and took its `angle` knob away; a scene of one's own kept with that knob changed could not be opened, and as the last scene is opened again each time, the app would stay blank.

- **Brought forward** (`broughtForward` in `web/scenes/mine.ts`): a spiral with an angle opens as `seeds`, the layout it was made with. `test/kept-names.json` lists every entry, knob and property a kept scene may use; a test fails if one goes from the library.
- **One bad scene**: if a scene cannot be opened, the circle opens and says which and why, with Delete it; the scene is kept as it was.
- **Could not start**: an inline script in `web/index.html` shows what went wrong, with Try again and Open the circle, if the page's script does not arrive or stops before the end.

Checked: type check, tests, build; on an emulated iPhone 13: the old spiral opened, a damaged scene fell back to the circle and was deleted from there, the script missing showed the panel.

### Step 174: paths filled, not dotted (the owner: "a path serves as a model for how to lay out other components, which themselves may also be paths")

Adding a layout made twelve dots on it; it now makes an empty path, its slots hollow in Edit, and the focus bar's ＋ Fill puts a shape, a composition, another path (nested, to fill in turn) or a group of the scene (moved in) on each copy of its innermost path, sized to the slots. The owner chose an empty path filled later, and a group filled in moving rather than copied. `src/scene/arrange.ts`: `slotsOf` (slots and nested guides), `linesThrough` shared with `guideOf`; `web/ui/compose.ts`: `emptyPath`, `holdings`, `filled`, `emptied`, `movedInto`, `spacing`, `fitted`; `web/ui/focus.ts`: the `filling` level and the holds row; the Add panel's Arrangements now Paths. See `docs/path-plan.md`, "Filling a path".

Checked: type check, 543 tests (an empty path's slots, filling, nesting, moving in, fitting), build. On an emulated iPhone 13: a ring added, 12 slots; filled with a spiral, 72 slots and twelve small spirals; filled with a star; a line added and the ring moved into it, line ×864, holds ring ×12 › spiral ×6 › star; no page errors.

### Step 175: every nested path a level, filled beside what it holds; a removed group's guide cleared (the owner: "Nested paths don't have the ability to be filled", a path already holding a path; "when deleting a path, it doesn't update the preview")

The focus bar's levels take a path inside a group (`inner`, the names down to it): its chips (count, steps, ＋ Apply), its holds row, its Fill, its bin, its copies ringed. Fill adds beside what each copy holds, so a ring's copies can hold a spiral and a star; a shape held opens Change, with Take it off. A deleted group's guide stayed drawn: the overlay was cleared only when its key said something was drawn, and a rebuild forgets the key; it now clears what is there. See `docs/path-plan.md`, "Filling a path".

Checked: type check, 549 tests, build. On an emulated iPhone 13: a ring of empty rings; a star added beside each; the inner ring opened, its 72 copies ringed, filled with circles, its count opened; back to the group, ring ×84; its bin took it away and the scene was clear; no page errors.

### Step 176: crumbs to go back up (the owner: "There's no clean way to navigate up a component structure")

The focus bar's head is a trail of crumbs, after Unity's and Unreal's hierarchy breadcrumbs: the entity, the group, each path nested in it, then what is open (`canvas › ring ×72 › spiral ×6 › Fill`); every crumb but the last goes back up to it in one tap, and the trail scrolls sideways to keep the last in view. It replaces the back arrow, which went up one level, and the ✕, now the first crumb. A copy touched in the scene shows the paths it sits in, read from its name (`located` in `web/ui/focus.ts`): `canvas › ring ×72 › spiral ×6 › star · copy 12.4`.

Checked: type check, 549 tests, build. On an emulated iPhone 13: Add, a ring, Fill, a nested spiral and its step, back up to the group by its crumb; a star touched, its trail through the spiral, up to the spiral and to nothing chosen; no page errors.

### Step 177: the scene's name in the crumbs; a group one folder in the Scene drawer, what it holds a tree (the owner: "Show the scene name instead of canvas in the crumbs"; "There's also no sense of hierarchy here. Notice that the ring is a sub-component of the above, but they seem flat")

- **Crumbs** start with the scene's name (`Scene 1 › ring ×72 › ring ×6`), and the chosen thing's after it when the scene holds more than one (`Garden › flower ×53` has one; the circle's scene names the circle too). Renaming the scene redraws them.
- **One folder a group**: a group's path and its arrangement were two folders side by side, "ring (path)" and "ring"; they are one, named for the group, its place first as a section called Path, then its copies and what they hold (`web/ui/inspector.ts`).
- **What each copy holds is a tree**: each held thing a folder of its own under a line from the one holding it, a nested path open, a shape folded, kept as left (`arrangementBody` in `web/ui/components.ts`).
- **Apply last, folded**: what is on the group comes first; ＋ Apply a step opens the library of steps.
- A `node_modules` symlink committed by mistake in step 176 is taken out of the repository, and `.gitignore` now ignores `node_modules` whatever it is.

Checked: type check, 549 tests, build. On an emulated iPhone 13: crumbs `Scene 1 › ring ×72 › ring ×6`; the drawer for a ring of rings of circles, one folder, Path, then the tree ring › ring (6 copies) › circle; Garden's crumbs; no page errors.

### Step 178: a path dragged in the scene follows the finger at any size (the owner: "Drag transformations on the preview aren't live. They only drop once you release")

Moving, turning or scaling a group by its handles or its line made the group again on every move only up to 60 copies; past that it waited for the release. Now, while dragging, the path's place is written over the running values each frame (`dragPreview` in `web/main.ts`), so every copy nested in it, and its guide and handles, follow at once whatever the group's size; on release the group is made once with the place kept.

Checked: type check, tests, build. On an emulated iPhone 13: a ring of 12 rings of 6 circles (72 copies) moved and turned, each shown mid-drag, kept as x 60, y −40, angle 67; no page errors.

### Step 179: a group's steps as a stack of thumbnails, its knobs as handles on the scene (the owner, on the Steps list: "These steps aren't useful. I don't know what they do"; then, of two mockups, "A stack + C handles")

Two mockups came first: `docs/mockups/group-changes.html` said every step in words, which the owner found too much to read; `docs/mockups/group-scoped.html` showed three ways of showing one thing at a time, after Blender's modifier stack, Figma's panel and Unity's handles. Built, A with C's handles:

- **The stack** (`web/ui/focus.ts`, `web/ui/thumbs.ts`): in the focus bar, a group is a row of tiles: how many, then each step as a thumbnail of the group *after* that step (`copiesAfter` in `src/scene/arrange.ts`: the copies at rest, their turn drawn as a tick, their size, a hue and a fade if a step set them; one scale for all, so a fit shows smaller; a motion an arrow over it), then along and ＋. A step switched off is dimmed and struck.
- **One step at a time**: a tile touched shows only its knobs below, with on and a bin in the bar's head; ON, ↑ ↓ ✕ and the step's head are gone. A tile dragged sideways moves its step in the order.
- **Handles on the scene**: an opened step's knobs that move copies are handles on the copies they move most (`knobHandles` in `web/main.ts`: a ring's radius on one copy, its start on another, labelled with their values); dragging one sets the knob to the value that puts that copy under the finger (`knobFor`: tries across the range, then a golden-section search). An opened count is a pill, ◂ ×12 ▸, dragged sideways. Made afresh once a frame up to 150 copies (about 25 ms a make for 72 in a headless phone); past that the guide follows and the group is made on letting go.

Checked: type check, 550 tests, build. On an emulated iPhone 13: a ring with face out and grow, its stack drawn and grow dragged to the front; a ring of 12 rings of 6, its radius handle dragged from 80 to 130 with every copy following, and its count from 12 to 8; no page errors.

### Step 180: what a path holds, a level of its own: its base, groups of copies over it, and a copy's cascade (the owner: "if I fill a ring path with a petal, I can't actually edit the petal itself … I almost expected it to follow a breadcrumb"; then "the fill may have alternating strategies … every other petal configured as something different"; agreed on a base and CSS-like groups over it, mockup `docs/mockups/fill-groups.html`; "Build the base, groups and copy cascade first")

- **Groups in the data** (`src/scene/arrange.ts`): a held shape (a `ShapeMade` or a shape entry's use) may carry `over`, a list of groups, each a `name`, a `where` (a select entry's use or a formula of the copy's numbers, as a step's) and what it `set`s: the shape's own properties or its place's turn and scale. `make` works out, for each copy, the groups that pick it, in order, later over earlier, and their values win over the shape's own. A property the shape does not have is refused. `slotsOf` with a path now also lists that path's copies with the numbers what they hold is made with (`copies`), and `groupsPicking` says which groups pick one: what the scene's rings and a copy's cascade read.
- **The held level** (`web/ui/focus.ts`, "held"): a shape chip in a path's holds row (`petal ›`) opens it, crumbs `Scene 1 › ring ×12 › petal`. Its **base**: every property of its kind a slider (size, points, pinch, round, shows, colour), one edit for every copy (`shapeBody` in `web/ui/components.ts`): a library shape keeps its name while only a knob changes (its size), and becomes a shape of its own, its values written out, when anything else does. Change and a bin in the head.
- **Groups**: chips after the base, ＋ adds *every 2nd*. A group's crumbs `… › petal › every 2nd`; its pattern as chips (1:2, 2:2, 1:3, first, half, 25%: the select entries set, after a drum machine's conditions), renaming a group still named for its pattern; its copies as cells, tapped in or out (written as `i == 0 or i == 2 …`); every property's slider, those it sets marked ● with ↺ to give them back, the rest dimmed, showing the base, and moving one makes the group set it (`groupBody`); on/off and a bin in the head; ⤒ Apply to base. The scene rings the copies it picks (`heldPicked` in `web/main.ts`).
- **A copy's cascade**: a copy touched reads `Scene 1 › ring ×12 › petal › copy 1`, and, when its shape has groups, the layers that give its values (DevTools' Computed): the base with what some group sets, struck when a group that picks the copy sets it too, then each group, its values or "not this copy"; each layer opens its level.
- The Scene drawer's tree shows a held shape's base sliders too; its groups are edited in the focus bar.

Not yet (the mockup's 3 and 5, and its asides): weighted groups, a group made by touching copies, a shape swapped for some copies (holds instead), hold-to-lock, groups shared with steps' "only", renaming a group by hand.

Checked: type check, 551 tests, build. On an emulated iPhone 13: a ring of 12 filled with a petal, its base opened from the holds row, *every 2nd* added with hue 20 and size 22, the odd copies so and ringed, a cell tapped in; copy 1 touched, its cascade the base's hue and size struck under *every 2nd*'s; no page errors.

### Step 181: the rest of a fill's groups: weighted, made by touch, holding another shape, one copy's own (docs/mockups/fill-groups.html, 3 and 5, and its asides)

- **Weighted groups** (`weighted` on an `Override`): its `where` a formula from 0 to 1, each copy taking what the group sets by its weight, mixed from what it had, a hue or a turn the short way round (258 to 20 through 0). The patterns' second set, dashed: first → last, middle out, wave, random; the cells shaded by weight; a copy's cascade shows its weight (`fading on ×0.5`), and a weighted layer overrules nothing.
- **Holds instead** (`holds` on an `Override`): the copies a group picks (a weighted one from a half) hold another shape, at the base's size, what the group sets applied to it. ⇄ Holds instead… opens the shapes; ⇄ holds star ✕ gives the base back.
- **A group by touch**: while a group is open, a copy touched in the scene goes in or out of it, as its cell does (`touched` on the focus bar, before `chooseAt` chooses). Copies picked by hand, evenly spaced, suggest their pattern: the 1st and 3rd, "every 2nd? Use it", which names the group for it.
- **A group from one copy** (the mockup's hold-to-lock, as a button: a hold and a drag at once is two hands on a phone): ＋ Group from this copy, under a touched copy's cascade, makes a group of its place in its path (`i == 3`, named "copy 4") and opens it, so what is set there is that copy's.
- A touch on a copy while a held shape or one of its groups is open goes straight to the copy.

Checked: type check, 553 tests, build. On an emulated iPhone 13: a ring of petals with *fading on* (size 30, hue 20) shaded across the cells and the ring; *the first*, a copy touched in the scene put in, two cells tapped, "every 2nd? Use it" taken and the group renamed; its copies swapped for stars; copy 1 touched, its cascade, and a group made from it; no page errors.

### Step 182: a scene's root, and the kaleidoscope (docs/effects-plan.md, step 1; the owner: "take a basic shape, a basic output, and then perform a final kaleidoscope effect", live, and Edit plain by default)

- **Effect kinds** are data in the library (`src/library/effects.ts`), as component kinds are: the kaleidoscope's folds, turn, zoom, centre and mix. An entity's `effects` give it a property a knob (`mirror.angle`), so links, mappings and lanes move them.
- **The root**: a scene names one of its entities as `root`; it has no components, and its effects act on the finished picture. Only a root may have effects so far. What a hand does to any entity reaches it.
- **Drawn** by `web/render/effects.ts`: nothing to do, the scene is drawn as before; else into a picture off screen, a pass an effect. The wedge repeated is shown in its own place.
- **Edit shows the scene plain**, with an Effects button in the scene's corner; Play always shows them. The root is a chip in the focus bar, its knobs lanes in the Scene drawer.
- **Scene Kaleidoscope**: eleven petals and a circle; a hold turns the wedge over them, a tap draws the picture nearer.

Not yet: adding an effect in the editor, so scenes of one's own have none; the tray's drivers do not offer an effect's knobs as targets of a touch in the scene.

Checked: type check, tests, build. In a browser (WebGL): one, two and three passes that change nothing are the plain picture to the pixel; the fold the same each sixth of a turn; the wedge in its own place. On an emulated iPhone 13: Edit plain, the button, the root's lanes, a hold and its release in Play, no page errors. Not checked: WebGPU, which this machine's software GPU cannot run, and speed on a phone.

### Step 183: a kaleidoscope on scenes of one's own (docs/effects-plan.md, step 4 for the whole scene; built before trails and bloom, so effects are tried on one's own shapes first)

- **Every scene of one's own has a root** (`rooted`, `web/scenes/mine.ts`): a new one is made with it, and one kept before is given it as it is read.
- **In the focus bar**: ＋ Effect (or *Effects · 1*) goes to the whole scene; ＋ kaleidoscope adds one and opens it: its knobs as sliders, on and off, a bin, and ◂ ▸ from two. *shapes* goes back. All of it is undone and kept as any edit.
- **It arrives played**: "hold turns it" and "tap zooms it", links a chip each switches (`web/ui/effect-edits.ts`). The clock that turns it is there only while a link reads it, so a scene with none can rest.
- **Shown while worked on**: choosing the whole scene shows the effects, choosing a shape hides them, unless the eye was used.
- Effects' names and knobs are in the list a kept scene may use (`test/kept-names.json`).

Checked: type check, tests, build. On an emulated iPhone 13 (WebGL): a scene kept with no root opened, a kaleidoscope added, 10 folds typed, a link switched off and undone, a hold in Play, back to its shapes with the effects hidden, kept over a reload, taken off; no page errors. Not checked: WebGPU, and speed on a phone.

### Step 184: trails and bloom (docs/effects-plan.md, step 2)

- **Trails**: length (seconds to half their light), drift (out or in), mix. They fade by the scene's seconds, stand while it is paused, and keep the page awake only until they cannot be seen.
- **Bloom**: amount, spread, only above, mix; three's `BloomNode`.
- **Each arrives played**: a hold lengthens trails, a tap throws them out; a hold brightens bloom, a tap flares it. Offered in the focus bar beside the kaleidoscope with nothing new there.
- **Scene Comets**: seven discs circling, trails then bloom.
- `web/render/effects.ts`: a kind may remember (`kept`), its memory kept by the effect's name.

Checked: type check, tests, build. Pixels in WebGL: trails at a quarter of their light after two halves, the same at 30, 60 and 120 a second; unmoved by 50 paused pictures; kept while a kaleidoscope is added and removed; the two orders of trails and a turning kaleidoscope differ; bloom as wide at 1 and 2 pixels a point. On an emulated iPhone 13: Comets tapped and held; all three added to a scene of one's own and reordered; nothing drawn once the trails had gone. Not checked: WebGPU, and speed on a phone.

### Step 185: the sound editor only edits sound (the owner: "the user journey here is editing sound, yet I see it making properties"; "trim, heard by, and lanes don't necessarily need to be their own main action buttons"; the preview "being cropped out")

On a phone, with a sound open:

- **The strip is a preview, not a place to edit.** The drivers' tray, the Effects button, the selection's outline and the guides are put away, and a touch on the strip chooses nothing.
- **The whole scene fits in it** (`framing` in `web/main.ts`): the camera draws everything the scene places, at rest with a tenth to spare or as far as it has been seen to go (lights that circle, petals that fly out), small enough for what shows below the notch, never larger than it is. Preview over the whole screen is fitted the same way, with the focus bar put away. The strip is a little taller (22% of the height, 17% before).
- **One row of chips says what is edited**: Wave, then each lane with how many marks it has. It replaces the Trim, Lanes and Heard by buttons along the bottom, the rows that repeated the lanes, and the view that did nothing but play.
- **Trimming is the wave's own**: its handles are always there; Start, End and Trim show only once a part is selected. Trim silence is behind ⋯. Done is gone: there is no mode to leave.
- **Heard by** is a line under the tools, for the lane in hand or the whole sound; copies are one name, "tile ×61".
- Escape closes an open sound back to the list; before, it closed the drawer under it and left the top bar hidden.

A larger screen keeps its toolbar, less Done.

Checked: type check, tests, build. On an emulated phone of 402 × 874 with a notch: Garden, the circle, Comets, Kaleidoscope, Tessellation, Light show and Orbitals fitted; a handle dragged, trimmed, a lane opened, Preview and back, the list again; also at 320 × 568, on its side, and at 1280 px; no page errors. Not checked: a real iPhone.

### Step 186: drives, a motion with momentum (the owner: "there isn't any clear notions of physics. So think decays, accelerations, and velocities"; "a wheel that accelerates based on the sustain of an input then decays after the input is gone")

- **`accumulates`**, a building block (`src/library/expressions/index.ts`): the first expression that adds up. It gains `by` a second and `add` at once, and `drag` leaks it away: at 0 it sustains, above 0 it decays. A thousandth or less with nothing given is 0, so the page can rest. Primitives only; no new node.
- **`drives`**, a motion made of two: speed, from what pushes it, then place, from speed. Held, it speeds up toward push over drag; let go, it coasts and stays where it stops. A tap is a shove, worth half a second of holding, so quick taps build. Its speed stays within 10 either way.
- **Two outputs.** An angle moves by `place`, as it may go round for ever; anything with limits (a size, a glow, a colour) by `speed`, so it charges up and settles back (`outputFor`, `web/ui/links.ts`).
- **In the tray**: played by a hold and a tap unless an input is armed first. On a line, polygon, form or path it turns it; on the rest, its usual property.
- **Its push and drag are inputs with a default and a range** (`InputWithDefault.min`, `max`), so the card gives each a slider, and a parameter or property may drive it instead.
- **Fixed on the way, for every motion**: a link to a turn started at a share of 1 degree, unseen, and now of a whole turn; a card says which scene input plays it rather than "nothing"; the motions on a library shape have their cards in its folder (Change led nowhere); the focus bar names a motion on a property that is at rest.

Not yet (mockup `docs/mockups/drives.html`; the first three built, step 201): amounts on a link to an expression's input; an expression's outputs as drivers; the choice of a shove or a bump; stopping or bouncing at a limit; a spring back to rest.

Checked: type check, 574 tests, build. On an emulated iPhone 13 and at 1400 px, in a new scene: a gear added, drives linked, held and let go (coasts, then rests), kept over a reload, drag set to 0 and tapped (still turning 6 s later); no page errors.

### Step 187: a motion on a whole group turns it (the owner: "It always targets the same property"; "I almost expected ... an expression linked to the parent path's rotation so that all of the inner rings rotate uniformly")

- **The fault**: a path had no usual property (`PRIMARY`, `web/ui/links.ts`), so a motion put on a whole group from its folder's link button fell to its first number, across, and slid it sideways. Only `drives` turned it.
- **Now every motion turns it**: `path: "angle"`. Every copy goes round together, and so do the rings inside. A link on a row of its own (across, down, scale, turn) still moves that row.

Still open: inside a nested ring no row can be linked, and a touch on the scene with a motion armed links one copy's shape, never its ring. The proposal, to be agreed before it is built, is `docs/mockups/nested-links.html`: one panel for every level, a link on every row, stepping in by touch, and a steady `spins`.

Checked: type check, 575 tests, build. On an emulated iPhone 13, in a new scene with a ring of 12 rings: pulse and breathes linked from the ring's own button land on turn, and from each of its four rows on that row; no page errors.

### Step 188: the empty band at the bottom of the installed app

On an iPhone the installed app stopped short of the bottom of the screen: a band under the tab bar, 62 px on the owner's phone, just the height of the status bar. iOS 26 lays out an app with a see-through status bar one status bar short while its document is no taller than that (WebKit bug 301108), and clips everything to it, so no panel could be moved down into the band. The document is now as tall as the screen in the installed app (`web/index.html`, one rule), which makes iOS give the app the whole screen; the panels follow, as they are placed from its edges. This is not the strip of step 53, left by a page scrolled for the keyboard: that guard stays.

Checked: type check, tests, build; on an emulated phone of 402 × 874 with a notch, the rule applied as if installed (a headless browser cannot be), the document as tall as the screen, nothing to scroll and the tab bar at the bottom. The band itself shows only on a real iPhone, so whether it is gone is to be seen there.

### Step 189: a link on a whole group asks what to move (the owner: "I don't want the outer link to be hard coded to anything")

- **Nothing is preset**: step 187 had every motion turn a group. A group's path now has no usual property at all, `drives` included (`usualProperties`, `web/ui/links.ts`).
- **It asks**: with a motion and a group both picked, in either order, a question stands over the scene, "pulse → ring", with across, down, scale and turn as its answers and Cancel (`ask`, `linkTo`, `web/main.ts`). It stays until answered. A row's own link still moves that row without asking, and a touch on a single shape still moves its usual property.
- **The mockup** (`docs/mockups/nested-links.html`) likewise: a tap on the ring's handle asks which property, then what moves it, in chips with no text to explain them (the owner: "Remove the explanatory text. The UI should make it self evident").

Checked: type check, 575 tests, build. On an emulated iPhone 13: pulse, breathes and drives each linked to across and to turn from the ring's own button; swell picked first, then the ring, then scale; Cancel links nothing; no page errors.

### Step 190: linking and paths without explanatory text (the owner: "Remove the explanatory text. The UI should make it self evident")

Gone: the notes under a path, `along`, tapping copies in and out, and groups on a composition. The banner while linking names only what is picked and what is wanted: "pulse → …", "… → turn". Errors stay.

Checked: type check, 575 tests, build, and linking from both ends on an emulated iPhone 13.

### Step 191: no explanatory text (the owner: "Remove the explanatory text. The UI should make it self evident")

Hints, instructions and descriptions are gone from the sounds, the sound editor, the synthesizer, Even out, kits, the Inspector, the Graph and the focus bar. Names, values, refusals and warnings that something may be lost stay, and so do the names screen readers hear; what an entry or a mode does is now its `ariaDescription`, not a tooltip. A tooltip is a short name, with its key where it has one. **From here on, a new control is made clear by its shape, not by a line under it.**

Where a control leaned on its text, the control changed:

- **The scene, nothing chosen**: the shapes on it are chips beside ＋ Add, so what can be edited is there to tap (`web/ui/focus.ts`).
- **An empty lane** in the sound editor shows, dashed, what goes in it, a beat, a hold with its handles or a line through points, with a plus on it (`ghost`, `web/ui/clip-editor.ts`). The recording pad shows the marks for a beat and a hold.
- **A note** in the synthesizer has a grip at its end; the shot's pad is a play button.
- **A kit with no sounds** offers Import, Make one and Library in place of a sentence.
- **Sound waiting for a touch** is a crossed-out speaker in Play.
- **Cut away the rest** is now Delete outside trim.

Loop, Roll, Echo, Mix and the loop editor are done with their own rework.

Checked: type check, tests, build; every panel above on an emulated iPhone 13, with no page errors.

### Step 192: Roll and Echo on the zone in hand, heard as they are set; a loop drawn as it is caught (the owner: "Rework the loop, roll, echo sfx. The user flow has too much friction"; what slows them: "Setting them up and getting feedback"; "Remove the explanatory text. The UI should make it self evident")

Before, Roll took a tap to arm it, taps on zones that played nothing while they were picked, then Done, then a press to hear it, with no rate to set. A loop said only "caught" until it closed. Replaces step 151's arming.

- **In hand** (`web/ui/looper.ts`): the zone played last is outlined, and Roll and Echo act on it. Tapped, an effect stays on that zone until tapped again; held, only while held, on zones played meanwhile too.
- **Heard at once** (`audition`): with nothing playing on the zone, it is played for it, a beat of a roll or one hit and its echoes. Its loop, if it has one, takes the effect from its last hit on.
- **Settings, new, per zone:** a roll every 1/2, 1/3, 1/4 or 1/8 beat; an echo 1/4, 1/2, 3/4 or 1 beat apart, with a short, medium or long tail. They float over the pad as pictures drawn to scale, and each touched is heard. The same pictures are on the buttons and on the zone, where they light at each repeat.
- **The engine** (`web/sources/fx.ts`): `Fx.given` says what each thing is given, in place of `rollOnly` and `echoOnly`; `retune` applies a change as it plays. A zone's roll repeats each of its loop's hits until the next, where before the loop became its next quarter beat over and over, which was silence if that quarter was empty. Mix's Roll is still that beat repeat, on everything.
- **● Loop:** a red dot, a square while it catches: tap, play, tap (holding works as before). Each zone played draws its ring as it would close now, with its hits, length and playhead, at the tempo the first loop would set (`wouldLoop`).
- **Rings:** a sound's loop marks every hit, where only the first was drawn (`marksOf`); a ring fits its zone's height, with its length in its middle.
- **Text gone** from the pad, Mix and the loop editor: hints, instructions, small print. Names, values and labels for screen readers stay. A zone's own ⋯ went too: the row's ⋯ opens Mix on the loop in hand.

Checked: type check, tests (4 new, and the 20 random sessions held to the old effects), build. On an emulated iPhone 13, counting the sounds started: a roll tried, its rate changed, a rolled zone pressed and lifted, an echo and its long tail, Roll held, a loop caught and rolled; Roll and ● Loop held by one finger with another playing; a ring dragged off, with Undo. Looked at on an iPhone SE and on its side. Not tried on a real phone.

### Step 193: drives pushes smoothly from one hold to the next (the owner: "Drives is abrupt between hold events")

- **The fault**: a finger gives a tap as it lands and a hold a quarter of a second later. The tap's whole shove landed in one step, then nothing pushed until the hold did, so each new hold was a jump in speed, a sag, then a push.
- **`eases`**, a building block: goes after what it is given, a share of the way each step, and sums to the same. `drives` eases its push twice, a tap's shove with it, so the shove's force dies away as the hold's comes on: one steady push. Same speeds reached as before, about a quarter of a second later.
- Measured over three touches in a row at full strength: the most the speed changes in one step (1/120 s) went from 0.50 to 0.01.

Checked: type check, 579 tests (one new: held, let go and held again), build; on an emulated iPhone 13, a gear linked to drives and held three times in a row, no page errors.

### Step 194: drives winds up gradually (the owner: "It's still there ... there's no gradual acceleration at the start")

- **The fault**: step 193 smoothed the shove, but every hold still began with one, as a finger taps when it lands: most of the speed came in the first fifth of a second.
- **A tap that becomes a hold is no shove.** The shove comes as a tap ends, and not when a hold begins on that step.
- **`rise`**, an input beside push and drag (1.5 s, 0 to 4, a slider): the seconds a hold takes to push fully, from no force, each time. At 0 it pushes fully at once.
- Measured from rest, seconds after a finger lands, speed in turns a second: 0.00 at 0.5 s (about 0.5 before), 0.09 at 1 s, 0.58 at 2 s, still gaining.

Checked: type check, 580 tests (one new), build; on an emulated iPhone 13, a drop linked to drives, one press held and its turn watched frame by frame.

### Step 195: an imported sound comes without its silence (the owner: "Auto trim silence on import")

- An imported file's quiet ends are trimmed as Trim silence in ⋯ does (`withoutQuiet` in `web/sources/trim.ts`, now shared by both): it opens with its handles round the sound, and plays from its first one.
- It is a part, not a cut: the silence is kept, back by dragging a handle out. A file silent all through, or with no silence at its ends, comes as it is; so do the example and sounds made here.
- Sounds imported before are left as they are.

Checked: type check, tests, build. On an emulated phone: a WAV with a second of silence either side imported, opened trimmed, played from its first sound, and its silence brought back by a handle; one with none imported whole; no page errors.

### Step 196: rings inside rings, one view at every level, a link on every row (the owner: "I can't target any of this", "the view isn't consistent either", then "Build" on `docs/mockups/nested-links.html`)

- **Every knob inside a group can be linked.** A nested path's place, turn, scale, radius, start and `along`, a layout's knobs, and what a shape in a group looks like, for all copies or for each. `controlsOf` lists them, `withControl` opens one as a property when it is first linked. A formula that reads a moving value is written as nodes (`src/scene/live.ts`), only the part that moves, shared by the copies that work out the same thing; the rest stays numbers.
- **`math`**, a primitive node (sine, cosine, atan2, root, power, floor, hash): no composition of the others gives these, and the layouts need them live.
- **`spins`**, an expression: a steady rate added up, round and round. In the tray, for what goes round (a turn, a hue, a ring's start).
- **One view** (`web/ui/focus.ts`): a group, a path in it or a step in either reads the same: Transform, Layout (or Look, for a shape), Holds with ＋ Fill. The crumbs show the whole chain down, each a touch away.
- **A link on every row** (`web/ui/link-rows.ts`): touched, the motions come up under the row as chips; linked, the row is the motion's, with its amount as a slider and ✕. Nothing is chosen for you: a motion in hand touched to a shape or ring opens its rows with Link on each, where before it took a usual property.
- **Stepping in by touch**: each touch on the scene goes one level in toward what is under it, one outside comes back out (`steppedInto`, `steppedOut`). ↻ on the chosen path: dragged it turns it, touched it asks what should turn it.
- Unlinked or removed parts take their links with them (`pruned`). All properties shows a nested path as a folder of its own.
- Fixed on the way: a touch near an inner ring's centre jumped out two levels, as the outer ring's line runs through it; the handles could leave the scene; the "x → y" message stayed after Undo; All properties failed on a link that starts from a fixed value (Comets' lights).

Cost: the bench is as before within its noise (tiles ×1,951: 4.4 to 5.2 ms a step after, 4.9 to 5.3 before).

Checked: type check, tests (ten new: `test/nested-links.test.ts`), build; on an emulated iPhone 13, ring in ring in shape built by touch, linked at each level, held in Play, undone, kept over a reload, and the Garden, Comets, Hum, Circle and Kaleidoscope scenes opened; no page errors.

### Step 197: a full device no longer brings an old page back

The owner, after importing a sound, was on the page as it was on 18 December (loudness and charge sliders). Today's app holds no such page and no import leads to one. Its sliders stood at 1.00, and that build starts them at 0, so it had been played by hand: most likely a second, older copy of the app on the phone, which keeps its own storage.

Found while looking: the service worker stored each new page before showing it, and fell back to its stored copy if storing failed. A phone with no room left was shown an old version while online. The page is now shown first and stored beside (`web/public/sw.js`).

Checked, with the build of 18 December installed and today's put in its place: opened online, the new page, and the new one offline after; online with storing refused, the old page before this fix and the new one after; never opened online since, the old page, as it must be. An import ends in the sound editor, its sound kept over a reload.

### Step 198: going back no longer opens an old page (the owner: "When importing a sound I landed into this"; one icon on the phone, so not a second copy, as step 197 guessed)

Going back in an app's history, as a swipe from the screen's edge does, a browser takes its own stored copy of the page, however old, and puts its sliders back where they were left. The service worker passed that on. It now asks the server on every page load (`web/public/sw.js`); a page that has not changed is still not downloaded again. The page also asks for a newer worker each time it opens (`web/main.ts`), as a browser may put that off.

Reproduced in Chromium with the build of 18 December: its sliders set to 1.00, today's app opened after it, then back: the old page, sliders at 1.00, as in the owner's screenshot. With this fix, today's app; offline, the stored page. Not known: what went back on the owner's iPhone during the import, and it was not tried on Safari.

### Step 199: a lane is safe to touch until Edit; drags follow the finger (the owner: "the dragging isn't smooth and the tooltips get in the way and open when I don't want them to", "there's also no way to really stop editing", "clear all was removed, not sure why")

On a phone, with a sound open:

- **A lane opens to be looked at.** A drag on it scrolls, a tap moves the cursor (and the sound, if it plays); nothing is added, chosen or opened. **Edit** makes touches change it, as before; **Done**, in its place, ends that. Choosing another lane, the wave or another sound ends it too. A larger screen's lanes are edited as before.
- **Clear beats / Clear holds / Clear** stands beside Done and empties the lane in hand, the others kept, as one Undo step. Clear all edits had been behind ⋯ since step 116 and still is. A level lane has the same row; its wand moves there from the toolbar.
- **The callout opens on a tap only**, on a mark or a point, and closes on a second tap, a tap elsewhere (which then adds nothing) or a scroll. Dragging or adding opens none: the time in hand shows at the top of the guide line (a hold's dragged edge, not always its start; a point's height too).
- **Drags**: a mark, a point or a trim handle moves from where it is rather than jumping to the finger; marks land on thousandths of a second, as a hundredth is a visible jump when zoomed into a short sound; held near a side, the lane scrolls along. A scroll glides on when let go.
- **What made it rough**: every report of the finger redrew each lane at its whole zoomed width, rebuilt the panel's rows and the hidden list of marks, and a pause of 0.3 s wrote the whole sound to storage mid-drag. Now a drag works once a frame (`onFrame`), redraws only what shows (`fitLane`: a canvas as wide as the view, sticky), and is saved in full as the finger lifts (`settle`, `showLive`).

Measured in a headless browser with the processor slowed four times, one hold's edge dragged in a 58 s sound at 8×: the editor's own work fell from 15.1 to 2.5 ms a frame.

Checked: type check, tests (one new), build; on an emulated iPhone 13, each of the above by touch, with Undo; at 1280 px, a beat added by mouse; no page errors. Not checked: a real iPhone.

### Step 200: a sound links without an error; breathing shows, and links on a size follow it

From a test of the app as a newcomer would use it, on an emulated iPhone: eight effects tried through the screen alone. Two of the causes found, fixed:

- **Linking a sound to a shape** showed "Cannot read properties of undefined (reading 'toFixed')" and left the sound in hand, though the link was made. The Inspector's Inputs asked what a slider gave the sound's own input, heard only since the link, and had no answer; now it is 0. Inputs names it after the sound, not by its id.
- **Breathing was too faint to see**, for two reasons. It started at 8% of a size: now a fifth (what is not a size keeps 8%). And an amount stayed as it was when the shape was made bigger, so breathing set on a small shape vanished on a large one: a link on a size or a scale now changes as much as the size does (`followSizes`, `web/ui/links.ts`), by slider, handle or step. An amount changed by hand in the same edit is left alone, and Undo puts back both.

Checked: type check, tests (one new), build; on an emulated iPhone 13, a sound linked with no error, and a circle of 12 made 60, its breathing going from 2.4 to 12, seen in Play, and undone.

### Step 201: links between expressions (the owner: "How would this compose with other expressions? I'm designing for the influence of expressions with each other"; "I don't want the outer link to be hard coded to anything"; "The UI should make it self evident")

- **`BehaviourUse.adds`** (`src/scene/entity.ts`): what is added to a motion's inputs, each source by an amount: another motion's output, or one of the scene's inputs. An input is its own value plus the sum, kept to its range. Built of primitives (`previous`, `multiply`, `add`, `clamp`).
- **Read a step late**, 1/120 s, always. So a drive's speed may change its own drag, and two motions each other, with nothing for the person to know about loops. A motion that is off or gone adds nothing.
- **A motion may move nothing** and only play another; it goes when what it played goes (`tidied`, `web/ui/motion-links.ts`), and what it gave goes with it.
- **In a motion's card, each control is a row like a property's** (`linkedRow`): its slider, its link button, and under it each thing that changes it, with how far and ✕. Nothing is chosen for the person: the button offers the motions already here, the library's, the inputs and the sounds. An entity's own properties and parameters are in a list beside them. What fed an input before shows the same way, as an amount of 1.
- **A drive gives its speed**, not its place, to what has limits. Left out as sources: spins, swing and tint, which go round for ever, or work in degrees or colours.
- **A shove or a bump** is which row takes the link: with a driver in hand, the property has its Link (it moves the property) and the drive under it one of its own (it plays the drive: a beat shoves, a hold or a level pushes). The same for any motion that is played.

Not yet: stopping or bouncing at a limit; a spring back to rest; a control's rows in the focus bar itself, rather than in the card its name opens.

Checked: type check, tests (eleven new: `test/motion-links.test.ts`), build. On an emulated iPhone 13, in a new scene with a gear that drives: breathes linked to push and its amount set, the drive's speed to its own drag, both kept over a reload; pressure and breathes linked onto the drive, unlinked, undone; the drive shared with the size; the breathing removed from its card; turning while held. The first of these at 1400 px too, and every scene opened with its cards; no page errors. Not tried on a real phone.

### Step 202: tap ripple and burst, steps a tap plays

From the same test: a ripple from a tap could not be made. The `ripple` step runs on its own clock and takes no notice of taps, and nothing threw copies outward. The owner chose both, as a small part of the deferred spread (docs/performance-plan.md, D).

- **A move that plays once** (`by: "once"`, `src/scene/arrange.ts`): each beat of the input `on` plays it over `period` seconds, starting `phase` seconds later, and it is still between. `way` says how it goes: `swell` (up and back; the last three beats overlap), `leave` (out, then home at once), `fade` (gone as a `leave` goes, then eased back). It is made of the core's own nodes, one `history` an arrangement and a `recall` read with each copy's delay, so no primitive is new, a swell costs one history whatever the number of copies, and the scene still settles between taps.
- **tap ripple** (amount, seconds, speed in pixels a second): a swell out from the group's middle, each copy as late as it is far. **burst** (distance, seconds): copies thrown away from the middle, one at the middle some scattered way, fading, then back. Both are library entries, on Apply's Motion chips; their knobs link like any other.
- An entity **hears** an input its histories read (`hearsOf`), so its zone on the pad appears and a tap reaches it with no feed or mapping made.

Not in it: a ripple from where the finger lands, steps played by another input than a tap, how hard the tap was, and a plain `disc` fading in a burst (it has no transparency; the library's shapes are forms, which do).

Checked: type check, tests (three new), build, bench (the same nodes in every scene as before); on an emulated iPhone 13, a hex of 12 with each step, made and tapped through the screen: still, playing once a tap, again on a second tap, and still again; a ripple's speed linked to breathing.

### Step 203: the desktop layout (the owner: "the desktop UI is not polished. the component is not centered")

- **Centred.** `origin()` (`web/main.ts`) took any pad starting past 30% of the width for one at the side, as on a phone on its side. In a window wider than about 1,800 px the pad centred under the scene does too, so the scene sat in the left part. Now a pad is at the side only past the middle (`playRoom`).
- **As large as the room.** In Play on a desktop the scene is drawn up to twice as large, by the shorter side of its room over the 480 px scenes are made for (`viewScale`); touches follow. The canvas's size and pixel ratio are as they were, and Edit and phones stay at 1.
- **The pad** floats centred under the scene, at most 300 px tall, its zones side by side (`--zone-columns-wide`), even on both sides, the kit's name whole.
- **Mix and the loop editor** are cards over the pad, not sheets as wide as the window.
- **The dock** uses its width: the timeline, console and an open sound fill it, sounds sit in columns. An open sound makes the dock taller, unless it was sized by hand.
- **The Scene panel** starts at 360 px, so its search button is no longer squeezed to a sliver.

Checked: type check, tests, build. In a headless browser at 1024, 1440, 2576 and 3716 px wide: Play, Mix, the loop editor, the folded pad, every dock tab, an open sound, and touches landing on the enlarged shapes; on an emulated iPhone 13, upright and on its side, Play as before; no page errors.

### Step 204: large windows drawn for less (the owner: "The performance is really bad on desktop", "playing with the comets scene")

A frame's drawing goes with the pixels it covers, and the owner's window, 2576 × 987 at 1.3 pixels a point, has over three times a phone's. The page's own work was small (under 2 ms a frame on the owner's PC); the effects' pictures were not.

- **The glow is blurred at half a pixel a point** (`GLOW_PIXELS`, `web/render/effects.ts`), each blur reaching half as many pixels, so it is as wide on the screen as before. No channel of the picture differs by more than 5 of 255.
- **No multisampling**: every shape softens its own edge, so four samples a pixel gave the same picture (within 1 of 255).
- **Pace** (`web/render/pace.ts`): under 45 frames a second for about 0.75 s, the picture is drawn at 75%, then 50%, of the resolution. A smaller scale is kept only if it helped, so a screen of 30 a second stays sharp; it is asked again after 30 s, then less and less often. Smooth for 30 s, the larger one is tried again. A window resized starts again at full. The Debug section says the scale. A change of scale clears the trails once.

Measured with no graphics card (software drawing, 4 cores), Comets in Play in the owner's window: 1.4 frames a second before, 3.3 now at full resolution, 7.8 once paced. The owner's browser, Edge, turned out to be drawing in software too, with its graphics acceleration off. The sound editor with 60 s of sound, 120 beats and 7 holds, and Edit, take 1 to 5 ms of script a frame at that window size.

Checked: type check, tests, build; Comets in Play on an emulated iPhone 13 and in the owner's window; Comets and the circle compared with the build before, frame for frame.

### Step 205: the person's sounds apart from the presets (the owner: "My imported sounds should be differentiated from the presets. They shouldn't be included in the All Sounds tab.")

- **Your sounds** is a choice of its own in the kit picker, in the Sounds panel and on the pad: every sound imported or made in the synthesizer. **All sounds** has the presets only, those made by loading a starter.
- **Told apart without a mark on the sound** (`presetSounds`, `web/sources/kits.ts`): a preset is a sound a starter kit was baked into, anything else is the person's. So sounds kept before this step are sorted too, nothing is rewritten, and their ids, kits and links stay as they were.
- **In a kit**, where the two sit together, a preset's row has a `preset` badge, and the kit's settings list Your sounds, then Presets.
- A sound imported or made with All sounds loaded loads Your sounds, where it is; with a kit loaded it joins the kit, as before. A library with no presets opens on Your sounds.
- Even out, and New kit from what plays, take what the list shows.

All sounds was then renamed **Presets** (the owner), as that is what it holds.

Not in it: a starter's sound changed with Remake stays a preset, as the starter still plays it.

Checked: type check, tests (one new), build. On an emulated iPhone 13: imports with All sounds, Your sounds and Soft loaded, the same file twice, a library kept from before, each choice after a reload, and the pad's zones; no page errors.

### Step 206: the Graph and the Timeline under Debug (the owner: "graph and timeline view, because I haven't really found a good use case for them. We can roll that under the debugger")

Neither has a tab of its own any more. The Inspector's Debug section has a button for each, at its top (`data-debug`, `web/ui/shell.ts`).

- **Phone**: the tab bar is Scene and Sounds. The Graph still covers the scene and the Timeline is still a drawer with the Console under it; closing either (×, ‹ Debug, Escape) goes back to Debug.
- **Desktop**: each has a tab only while it is open, the Graph beside View, the Timeline in the dock; its button, or another tab, closes it. The dock starts on Sounds. With the Graph closed the centre has no tabs, so the scene is taller by their height.

Both work as before. Two things are still done only in the Graph: retuning a feed (how a tap or a hold becomes energy or heat), and switching the metronome and the holder on.

Checked: type check, tests, build; on an emulated iPhone 13 and at 1400 px, both opened and closed, the Debug section where it was left; no page errors.

### Step 207: a link's amount can be linked (the owner, on "let a wire's amount take a wire of its own": "Perfect. Proceed")

Two expressions on one property add up; they did not influence each other, and one with no controls of its own, such as breathes, could not be influenced at all.

- **`by`** on a behaviour's move and on an add (`BehaviourWire`, `src/scene/entity.ts`): the amount is its own value plus each source by an amount, read a step late as `adds` is. A hold can deepen a breath, a pulse can quicken how much another motion does. For a mix toward a colour the sum stays from 0 to 1. One level: the amount of a wire on an amount is a number.
- **What goes on for ever changes pace** (`grows`, an expression's outputs that do: the place of spins and of drives). The amount applies to what it has gone since the last step, so a wheel turns faster or slower rather than jumping to where it would have been.
- **In the app**, every amount row has the link button a property has, with what changes it set in under it, by how much and ✕ (`amountRows`, `web/ui/link-rows.ts`): in the focus bar, on a motion's controls, and on a lane in the Inspector. It starts at the amount itself, so it is twice as much at its fullest. A beat comes in as a pulse and a hold as a swell, as on a property, so an amount does not jump. A tick on the slider shows the amount now.
- **With a driver in hand**, the button at a row's end links its amount, and the motion's own name, filled in, plays the motion (the shove of step 201).
- Making a shape bigger scales what changes a link on its size with the link.

Checked: type check, tests (seven new, `test/motion-links.test.ts`), build. On an emulated iPhone 13: a gear that breathes, a hold linked to how much (the breath measured in Play: 26 to 30 px at rest, 26 to 50 px held), a pulse added, undone, redone, unlinked, a driver in hand linked, kept over a reload; a drive's own push. At 1400 px, from a lane. No page errors. Not tried on a real phone.

### Step 208: who answers a touch, and in what order: a wave from the finger (the owner: "if I touch the middle, components closest to the point of interaction will respond, and then over time the rest of the components from a growing radius would respond")

`tap ripple` had its order written into it: always from the group's middle, whatever was touched. Now a group says, for each input, **who** answers it and in what **order**, and what the copies do is ordinary expressions, which cannot tell they were picked or delayed. Mockup `docs/mockups/who-and-order.html`.

- **In the engine** (`src/scene/reach.ts`): `reach` on an arrangement, by input: `{ who, order, over }`. Each is a library entry (`touched`, `near`, `next`, `random`, any selector such as `every other`; `touch wave`, `from middle`, `inward`, `around`, `in turn`, `scattered`) or a formula of the copy and the touch. Each copy hears the input for itself, late by its place in the order, and plays each expression that hears it for itself (`Spread`). What a touch gives is kept from its landing, so a hold travels whole. Everyone, together, is as no reach and costs nothing more.
- **Where the finger lands** goes with a tap and a hold (`Signal.place`, `by`): from the scene, from the pad, and in a loop, an echo or a roll, as it is part of what an act acts on (`Target.place`, `web/acts.ts`). Two fingers send two waves (`web/ui/hand.ts` gives each owner's hold).
- **In Edit**, a group has a **Played** section (`web/ui/reach.ts`): tap or hold; Who, Order and Does (swell, flash, colour, jump, leave), each choice a tile that plays it on the group's own copies; and how long it takes to cross. The first thing the copies do answers as a wave from the finger. A choice made plays once. Touching a group that has this plays it from there rather than going into what it holds, which the crumbs and Holds still do. `near` has a ring in the scene to drag.
- **Apply's tap ripple and burst** put these on (`PLAYED_MOTIONS`), a wave from the finger. The steps of step 202 stay in the library, for scenes that have them.
- **On the pad**, the zone of a group that answers this way is a small map of its copies: where it is touched is where the touch lands, and every touch shows where it did, a loop's too.

Checked: type check, tests (`test/reach.test.ts`, `test/played.test.ts`, places through hand and loop), build, bench (node counts unchanged). On an emulated iPhone 13: a wave from the middle and from an edge, by tap and by hold, from the scene and from the pad; the ring dragged; a loop of two taps in two places; tap ripple, burst, undo. No page errors. Not tried on a real phone. Not yet: waves across separate shapes or a repeated entity's copies, over a library composition such as Sunflower, or in a path nested in a group.

### Step 209: only what is lit is drawn (the owner: "Investigate other sources of optimizations", then "publish")

- **Only the lit part of the picture.** Every pass was drawn over the whole window, and most of a wide one is black. The drawing says the box its shapes are in (`SceneDrawing.lit`), and each pass is kept to it (a scissor): trails to where they were in the time one takes to fade, carried by their drift; bloom to 420 points past that. The kaleidoscope still covers the window.
- **A full trail needs no pass to copy it**: at mix 1 the next effect reads what the trails remember.
- **`gather` goes by signal**, not by entity searching every signal: a hand's signal is aimed at one entity, so a field of copies cost its square. 469 tiles: 12.1 ms a call to 0.5.

Measured with software drawing, 4 cores, 2576 × 987 at 1.3 pixels a point, in Play: Comets 5 frames a second to 10, the circle 32 to 49, the tessellation 30 to 45. Compared frame for frame with the build before: the circle, ripples and the kaleidoscope the same, Comets within 1 of 255.

The canvas is black behind (`canvas#view`): what is not drawn is clear, and in Edit the page's own background showed round the lit box until this was set.

Found and not built: a rebuild (any edit) of a group of 400 copies takes 30 to 40 ms, most of it compiling and comparing every node again (`carryState`, `compile`). Made less in step 211.

### Step 210: a trimmed sound shows only its part (the owner: "the default view should just be that clipped region. The regions that were clipped out shouldn't be scrollable. You only access it when you're ready to retrim the audio")

A song trimmed to 11 s showed all of itself, the rest dimmed, in every lane.

- **The lanes span the part** (`view`, `web/ui/clip-editor.ts`): the wave, beats, holds and levels start and end with what plays, and nothing scrolls, zooms, drags or steps past it. The wave is read again from the part's samples, as a few of a song's 600 peaks would be coarse. Times stay the file's own, so no mark moves.
- **Trim** is always there. With nothing selected it brings the whole sound back, a handle at each end of the part, zoomed so they are apart; **Done** keeps what is between them. A touch then plays from anywhere, and the handles stay. Leaving another way (another lane, another sound, Escape) changes nothing. With a part selected, Trim still keeps just that, in one touch.
- The yellow handles show only while trimming, or on a selection.
- **On a phone Trim is in the row of tools**, after Select and Hand (the owner: "I don't like trim being on its own line. That's taking up valuable space"). It took the place of Fit, which zooming out reaches; the times show only while trimming, or on a selection.
- **What is out of sight is left alone**: Clear and Record change only the marks that show, or were played along to. Chips and the sound list count, and the list's strip draws, only the part.

Checked: type check, tests (one new), build. On an emulated iPhone 13 and at 1400 px: trimmed by handles and by times, scrolled and zoomed, trimmed again, undone and redone, the outside deleted and brought back, a level lane across the edges; no page errors. Not tried on a real phone.

### Step 211: a big group is edited sooner, and costs nothing at rest (the owner, on the pause at each edit of a big group: "Proceed")

A ring of 20 rings of 20 dots, its radius typed, timed from the edit to the frame that shows it. The same things were worked out again for every copy, or several times in one edit.

- **A nested path's guide is traced once** (`slotsOf`, `src/scene/arrange.ts`). Copies that hold the same path hold the same line: it is traced about its own centre and put where each copy is. It is traced again only where a name its steps read (`parent.i`, a knob, a value handed down) differs. 10.7 ms to 0.7. Copies that hold only shapes are not worked out for it at all.
- **Compiling goes by link** (`compile`, `src/core/graph.ts`): each property finds its links in a map rather than reading them all.
- **Memory carried over is compared as it is** (`carryState`, `src/core/step.ts`), not written out as text first, and copied by hand.
- **A definition's component properties are kept** (`propertiesOfComponents`), as its expansion is, and the renderer looks a property up in a set.
- **A settled scene is not looked over again each frame** (`resting`, `web/main.ts`) until something changes it.

Measured, headless, before and after: an edit shown in 86 to 97 ms, now 71 to 76; at a quarter of the speed, about a phone's, 376 to 389 ms, now 280. The same scene at rest in Edit: 11 to 15% of a core, now 2 to 3; at a quarter of the speed 60% or more, now 6.

What is left is spread thin: the Inspector made afresh is about half of an edit, and the entity's rebuild a third. Keeping the Inspector's rows and changing only their values would be the next thing worth doing.

### Step 212: energy and heat are expressions like any other, and expressions of one's own (the owner: "I just want them removed, and their intent is made more explicit through the UI")

Every entity had values built in between what a person does and what it shows: energy (a tap), heat (a hold), build, size, beat. They were a pulse and a swell under other names, and the editor showed them as something more.

- **The words** (the owner's): an **event** (a tap, a hold) is the boundary for interaction; it provides signals, from which an **input** is given or derived; an **expression** turns inputs into output, which moves a **property**. A component responds to events. This was the design already (docs/signals-plan.md, `web/bindings.ts`). The hit is labelled tap, not beat, also in scenes kept before; the Inspector's folders are Responds to and Announces.
- **The sound editor lists tap, hold and the inputs the sound already gives**, rather than all six (the owner: "only surfacing inputs that have been defined, not necessarily those hard-coded ones"); ＋ brings out the rest. The same in every scene: a sound's settings are its own and travel with it (the owner: "if I reuse the same sound effect or other media in different scenes, then I would want my configuration to carry with it"). A pane under the wave with each event's own attributes is to replace it: `docs/mockups/control-pane.html`.
- **Removed** from every scene and from new ones. A tap plays a behaviour called what it does there (the circle's `pulse`, the orbitals' `flare`), a hold another (`squeeze`, `gather`); each moves properties itself, or the entity's nodes read it. The circle's `shake` is played by its `squeeze`. The engine keeps `parameters` and `feeds`: templates and copies are given values by name.
- **`pulse`** has an input for where it rests (`base`: the amount slider, as energy had), and a beat that lasts counts once.
- **An entity hears** what its built nodes, links and racks read, rather than a list of places to look (`hearsOf`). A route is always checked against that.
- **An effect's usual links** (hold turns it, tap zooms it) are behaviours on the root, one pulse and one swell between them.
- **Scenes kept before** are brought forward as they are read (`web/scenes/plain.ts`): links from energy and heat become the moves of a pulse and a swell, with the settings they had.
- **In the Graph**, Responds to is grouped by event, with each expression it feeds under it, what that moves, and what it plays in turn, further in: hold, then squeeze › size, then shake › size (`byEvent`). What it moves through the entity's own nodes is worked out (`reachedBy`). The Inspector's Mappings no longer list feeds.
- **Expressions of one's own** (`web/library.ts`): Save expression on a behaviour's card, and a name. Its controls and settings start as they were set; behaviours that play it, by an input or an amount, are folded in; what a person does to play it stays an input, and what it moves is left out. It is a chip in the tray from then on, in every scene, linked like the rest; in hand, it can be renamed, or deleted unless something uses it.
- Taking a component away takes the motions that were left playing nothing.

Checked: every built-in scene run beside the old for 40 s of taps, holds, amount and build-up: the same values and the same events, but for the Kaleidoscope's angle, up to 0.42° behind, as the hold's push on its turn is read a step late. A scene kept by step 204 opens and moves as it did (`test/kept-scene-204.json`). Type check, tests, build; the bench as before. On an emulated iPhone 13: all eleven scenes and the kept one, an expression saved, linked in a new scene, refused deletion while used, kept over a reload, an effect added, the Graph; at 1280 px, two of them. No page errors. Not tried on a real phone. Not yet: opening a saved expression to change it for everything that uses it; release, drag and pinch as events.

### Step 213: how strong each tap and hold is, in a pane under the wave (the owner: "much how in Fruity Loop Studio, the velocity and pitch of notes are configured in its own separate control pane")

A tap's strength was a chip in its callout, one at a time.

- **The wave says when, the pane says how**: under the lanes, a stem for each tap of the input in view, as tall as it is strong; a hold's as long as it lasts. On a phone, taps and holds are now marked on the wave itself, which has the room the lane had.
- **Drawn as velocities are**: a finger across the pane sets every one it passes; one touched follows it up and down. One Undo step a stroke. On a phone only between Edit and Done, as the lanes.
- **Only the event in view, and only what it has**: strength. No build-up on a hold: the owner is weighing that as an event of its own.
- **Defaults** (`strengthThere`, `web/sources/marks.ts`): a tap or hold placed, or recorded, starts as strong as the sound is loud there. With none marked there is no pane.
- On a larger screen each level lane has a row of its own by name: with some left out (step 212), those after them were squeezed to nothing.

Checked: type check, tests (two new), build; on an emulated iPhone 13 and at 1280 px, taps added, strengths drawn across and undone, a hold's changed; no page errors. Not tried on a real phone.

### Step 214: an edit to a linked group leaves nothing behind (the owner: "The app crashed when I was changing the colors mid-preview")

Where something moves a group's control (what its copies hold, a nested path), each copy follows it by a link. Those links were not known as made by the arrangement, so expanding the group again kept the old ones and added them afresh: one more set for every edit. Nothing looked wrong, since each set says the same, but every step and edit took longer, and the scene was kept on the device with all of them. The person's own scene was not at hand, so this is the likeliest cause of the crash, not one seen on the phone.

- **Made links are known as made** (`isMadeLink`, `src/scene/arrange.ts`): from a node of the arrangement's moves, or from a control to a copy that follows it. They are dropped when the group is made afresh, taken away or kept. A scene already kept with them opens without them, and is kept without them at its next edit.
- **A group opened as components keeps them**, as its own.
- **The Timeline records what has lanes in the Inspector** (`hasLanes`, `web/ui/lanes.ts`): a group's path and what its copies hold, not every copy's every property at each step.

Measured on a ring of 20 rings of 20 with three links: after 30 edits, 37,200 links, now 1,200; a step 24 ms, now 1; an edit about 600 ms, now 60; kept in 3.7 MB, now 1 kB. In the page, headless, with two links, after 12 drags of the lightness: 138 MB of memory, now 23.

Checked: type check, tests (three new), build. On an emulated iPhone 13: the drags above with effects on, and the Timeline opened; no page errors. Not tried on a real phone.

### Step 215: two kinds of event, and build-up as one of its own (the owner: taps and holds are "structurally analogous to discrete and continuous events, but those two things aren't quite modeled explicitly")

- **Two kinds** (`eventOf`, `web/vocabulary.ts`): a discrete event happens at a moment (a tap); a continuous one has a start and an end and may change in between (a hold, a build-up). Each names its attributes, and the pane under the wave shows those and no others: strength for a tap and a hold, a rise for a build-up.
- **A build-up is marked on the wave**, as a hold is, with a rise from nothing at its start, dropping at its end. Kept as a span mark with a `rise` (`web/sources/clip.ts`), its points a share of the way along, so it stretches with its edges. It gives the same input as before, `mod`, so what listens to it is unchanged.
- **Its rise is drawn in the pane** with the level lanes' own tools: points, curves, wobbles, Trace loudness (over its length). Several in a sound, the others faint; a touch on one takes it in hand.
- **Curves drawn before become build-ups** as the sounds are read, giving the same values (`asBuildUps`, `web/sources/rise.ts`).
- Marked in sounds only, by the owner's choice: a long hold gives none.

Checked: type check, tests (seven new), build; on an emulated iPhone 13 and at 1280 px, an old curve brought forward, a second build-up drawn, its rise shaped, undone and traced; played, `mod` rises and drops with it. Not tried on a real phone.

### Step 216: every expression takes its inputs on one scale (the owner: "Ensure that our expressions are normalized in terms of their inputs", so one can be swapped for another without retuning)

Each expression was played by a tap, a hold and a build-up at full, half and a quarter strength, and how far it went measured. All went half as far for half the strength but one:

- **A pulse did not hear how strong its beat was**: a soft tap pulsed as high as a hard one, unless its height was fed the tap a second time, which linking did not do. It now takes the beat's strength, 0 to 1, itself; `height` is how high a full one goes.
- Scenes and expressions kept with the old wiring are brought forward and move as they did (`heardOnce`, `web/scenes/mine.ts`). A pulse linked by hand, which ignored strength, now hears it: a tap near a shape's edge pulses less than one at its centre.
- `test/normalized.test.ts` holds every motion to it, as each is linked.

Not on that scale, on purpose: a lean goes from -1 to 1, as it has two sides, and a drag's place will too; `swings` hears only when beats come, and `tints` only whether a line is passed. Open: a pulse is struck as its beat lands, so a build-up, which starts from nothing, barely plays one; and a tap, one step long, barely moves what builds while held, so linking gives it a pulse.

### Step 217: leaving Play fades out what plays (the owner: "returning back to edit, the loop continues instead of fading out")

Loops had kept playing in Edit by design (step 74), with nothing there to stop them. Now, on leaving Play:

- **Everything fades over 1.5 s** (`LEAVE_FADE`, `web/ui/looper.ts`): what sounds, a looping sound too (`fadeOut`, `web/ui/sounds.ts`), and each hit loops and effects still start, softer as it goes (`asPlayFades`, `web/sources/loop.ts`). Then what loops hold is let go.
- **The loops are kept**: they wait on their zones, and play again on the way back to Play, where the clock says they are. Back before the fade ends, they never stopped. A looping sound started by hand does not start again.
- While they wait, they no longer keep the page awake. A sound played from Edit is not touched.

Checked: type check, tests (two new), build; on an emulated iPhone 13 and at 1400 px, two loops made on the pad: before, sounds kept starting in Edit; now none do after the fade, and both play again back in Play; no page errors. Not tried on a real phone.

### Step 218: a drag, one event from a finger or a sound (the owner: "a drag event has a beginning and end and placement coordinates, and that should all be representable in a sound"; "a drag can be drawn or expressed explicitly in terms of relative coordinates"; and of a finger's, "both, the same event")

- **A drag is a continuous event with a path** (`drag` in `web/vocabulary.ts`): it gives `drag` while it is on, where it is as `dragAcross` and `dragUp` (-1 to 1, the shape's edges, 0 its middle, up positive) and `dragSpeed` (0 to 1, full at four radii a second). They are inputs like any other, linked from the tray.
- **In a sound** it is marked on the wave as a hold is, and its attribute, a path, is drawn in the pane under it, as fast and as slowly as the finger goes, or typed as points: across, up and when (`web/sources/path.ts`). A new one goes straight across, evenly, so nothing has to be set. Only its points are kept, each a share of the way through and relative to the shape, so it stretches with its edges and fits any shape.
- **From a finger**: a touch that moves 8 px gives the same event, on the shape in the scene or on its zone of the pad, which stands for the shape edge to edge (`startDrag`, `web/ui/gestures.ts`). It drags beside its tap and hold. **Sliding up no longer strengthens a hold** (step 76): a strength is where the finger landed.
- **One act carries it whole** (`way`, `web/acts.ts`), so a loop records one drag, drawn inside its hold on the ring, echoes follow it, a fading loop's drag shrinks, and it is no press of its own to the tempo.
- **Where it is slides** at up to six radii a second, the two inputs' own shaping, so a shape goes to the finger and back when it lifts rather than jumps.
- Scenes kept before are given the new inputs as they are read (`plainly`, `web/scenes/mine.ts`).

Checked: type check, tests (fourteen new), build; on an emulated iPhone 13 at 390 and 320 px and at 1280 px, a drag marked, drawn, typed, undone and played; at 390 px, a circle linked to it moved by a finger in the scene and on the pad, and by a loop of one. Not tried on a real phone. Not built: a tap's place in a sound; gestures of more than one finger.

### Step 219: switching effects off and on leaves nothing behind (the owner: "Toggling on and off the effects mid-preview causes some glitches")

With the effects switched off in Edit, pieces of the kaleidoscope stayed at the sides of the scene, cut off in straight lines. Since step 209 each pass draws, and clears, only the lit box: what an effect had drawn outside it stayed on the canvas wherever the browser gives a canvas back uncleared, and in the pictures off screen, which the next effect in a stack reads.

- **A pass also covers where its target was drawn before** (`covering`, `web/render/effects.ts`): the last time for a picture off screen, the last four for the screen, as a browser shows two or three pictures in turn. A wide window still draws little else.
- **How long a trail may still be seen is counted as it fades**, so one cut short by a link is not left standing.
- **The Effects button is seen at once**, paused or at rest.

Checked: type check, tests (one new), build. Drawn in Chromium (WebGL), on a canvas kept between frames and one that is not, and compared with the same scene on a fresh canvas: effects off, on, stacked and cut short left up to 59,000 of 60,000 pixels wrong before, none after. On an emulated iPhone 13, Kaleidoscope and Comets, switched running and paused. Not tried on a real phone, nor on WebGPU.

### Step 220: a span of one event (the owner: "If I can just use like a span and configure that span to represent so many events in an order with intensity"; of its mockup, "I approve but there's no delete friendly ui")

Many events are put on a sound at once: Span, then a drag across a lane, and the stretch is filled with that lane's event. It stays one thing (`Fill`, `web/sources/fill.ts`), kept with the sound beside its marks.

- **What it makes are ordinary marks**, tagged with the span they came from (`fill`) and made again at each change, so playing, looping and the scene know nothing new.
- **One event a span**: taps, holds or build-ups. Laid over events of its kind marked by hand or found, it takes their place; it stops at another span of its kind.
- **Attributes across it**: strength is a curve, a level lane's points and bends, drawn in the pane under the wave, from a preset, flipped, or traced from the sound's loudness. Spacing is even, on a curve, or on the sound's hits. A hold's or build-up's size is the same for all, fitted to the gap, or read off the curve.
- **Stretched**, it keeps its spacing (more or fewer events) or its count.
- **A build-up is whole or in steps**: Steps cuts one drawn build-up into a span of them, Whole puts it back.
- **Deleting**: a bin on the span's own callout, over the wave, and the Delete key; the whole span goes at once, and Undo brings it back. Break apart leaves its events as single marks.
- On a phone the lane stays pinned over the span's settings and the toolbar scrolls away with them (`web/ui/fill-editor.ts`).

Checked: type check, tests (15 new), build. In Chromium at an emulated iPhone 13, at 320 by 600 and on a desktop: a span of each kind made, made denser, stretched both ways, moved, put on hits, let go, picked again, deleted and undone, broken apart, and kept after a reload. Not tried on a real phone.

### Step 221: Record counts in, and shows what is played as it is played (the owner: "There should at least be a little bit of a countdown timer so I can prepare myself"; "it doesn't put the taps or any of the indicators live")

- **3, 2, 1 on the pad**, a beat each at the project's tempo, kept between half a second and a second; then the sound starts. The audio is readied and decoded as Record is pressed. Stop, or leaving the editor, before it starts changes nothing.
- **Marks as they land** (`showTaken`, `web/ui/clip-editor.ts`): a tap at the touch, a hold growing to the playhead, with the lanes' counts and strengths. The first one takes the place of the marks that were there, as a finished recording always has; a recording that keeps nothing puts them back, and Undo is one step.
- The lanes keep their height while recording, so the pad does not move under a finger. On a short screen the strength pane gives its room to the pad, which the pinned toolbar used to cover.

Checked: type check, tests, build. In Chromium at an emulated iPhone 13, at 320 by 600 and on a desktop: counted in, two taps and a hold seen as they were made, stopped, undone and redone, stopped during the count, and run out with nothing played. Not tried on a real phone.

### Step 222: the scene as one hierarchy, a level at a time (the owner: "There's no way to distinguish where you are. And you can't navigate back"; "Just be one consistent hierarchy"; "you don't expand the listing, you just scope into it"; "a UI to quickly navigate between siblings. Maybe like a card panel")

The focus bar and the phone's Scene drawer were two views of the same things, each with its own idea of where one was. They are one hierarchy now, shown a level at a time (`web/ui/focus.ts`), and every level has the same parts in the same order:

| Part | What it is |
|---|---|
| The trail | the scene, the entity, the group, each path in it, down to here; ‹ goes up one, a crumb straight to its level |
| The siblings | a strip of cards, what is beside it, a touch going across without going up first |
| What it holds | cards again, a touch going in; nothing opens in place |
| Its sections | Transform, Layout or Look, Played: closed until touched, a line saying what is in each, and kept open by level |

- **The scene is a level**: its effects and entities as cards, with ＋ Effect; a scene with one entity shows what that holds there too, with ＋ Add. Every scene has a root as it is opened (`rooted`), so an effect can be added to the built-in ones.
- **All properties is the last step of the trail**, not another place: the drawer has the same trail and siblings over it, and on a phone the lanes of what is chosen alone, their sections closed. Its entity menu and its pick button went (`web/ui/drill.ts`): the trail and a touch in the scene do both.
- **The Scene tab** goes back to the scene from Sounds, to where one was; pressed there, up to the scene's top.
- On a desktop the entities' tree stays over the Inspector, and the Inspector's folders and sections start closed.
- **Fixed on the way**: taking off an effect whose motions went with it was refused ("the entity has no rack").

Checked: type check, tests, build. In Chromium at an emulated iPhone 13 and on a desktop: rings in a ring gone into and back out of, siblings gone across in the bar and in All properties, an effect added, reached and taken off, a step opened, Sounds and back, a touch outside. Not tried on a real phone.

### Step 223: the part being edited, by itself (the owner: "if I'm working on a fill, I want to just focus on the individual shape and then have a button or like a switch to see how that shape looks like in the broader canvas"; the switch "going back" to the part each time)

In Edit, what is chosen is drawn alone and framed large, with one switch in the scene's corner, **Alone** or **In scene**. Another part chosen is alone again. What shows follows the focus (`web/ui/alone.ts`, tested in `test/alone.test.ts`):

| Chosen | Shown alone |
|---|---|
| A part | that component; with what it holds, if it draws nothing itself |
| What a path holds (a fill) | one copy, the one touched last |
| A path inside another | one copy of it, with its guide |
| A group | the group; its steps too |
| A group of the copies (`over`) | every copy on that path, since which are in it is what is being chosen |
| An entity of several | the entity, with what belongs to it |
| The scene, or an effect | the whole scene, with no switch |

- **The frame holds still**: it is set as the part is chosen, goes along with what holds the part (a star on a turning ring stays in the middle), and only ever widens, so a change of size or a motion is seen rather than cancelled by the framing. It is measured anew on the next choice, or with the switch.
- **Edit has a scale now**: `origin()` and `viewScale()` say where the scene is and how large, and everything touched or drawn over it (guides, handles, spots, drags) goes through `onScreen()`. The scene's own extent, which motions read, is that of the whole scene still.
- Edges stay sharp enlarged (`softness`, `web/render/shapes.ts`). Effects are not drawn on a part alone.
- The page opens on the whole scene; a touch outside a part goes up a level, as before.

Checked: type check, tests, build. In Chromium at an emulated iPhone 13 and on a desktop: a fill, a ring in a ring, a group moved, scaled and turned by its handles, a link made, a turning ring's star, entities and copies of one, All properties, Play and back, paused. Not tried on a real phone.

### Step 224: every expression offered alike (the owner: "there's still concepts of beats and other presets being hard afforded by the user interface when they really are just expressions")

What was left after step 212: the tray knew six expressions by name and hid the rest, each with wiring written for it; an effect had ready-made switches ("hold turns it"); the Debug panel knew the circle's excitement.

- **The tray offers the whole library** (`MOTIONS` in `web/ui/links.ts` is the registry's own list), with `adds up`, `eases`, `goes there` and `follows` among them, and any expression added later. Colours, icons and names fall back to what the definition says.
- **An expression says what plays it**: `takes` (`src/scene/expression.ts`) names the inputs a link fills, each by the shape of what it hears or a number. `useOf` reads it; there is no case per expression.
- **A link's expression can be changed** on its card, by a picker of the ones that suit what it moves: `swapped` keeps what plays it, what it moves, by how much, and what listens to it. Its name follows if it was the one it was given.
- **An effect's usual links are ordinary links**: it still starts with them, shown as rows on its knobs with an amount, a link of their own and a cross, and as cards in All properties. The switches are gone.
- **Words**: an expression is named by what it does (`pulse`, `swell`, `adds up`), its input is `played by`, not a beat; Find beats is Find taps. The ports keep their names inside (`beat`, `hold`), so kept scenes open as they were.
- **Debug** lists the states of any entity.
- **Fixed on the way**: a card asked for was opened, then scrolled past, to the top of its folder.

Left as they are: the tempo and the metronome (a clock, not an expression), and the tiles for what a group does when played (swell, flash, colour, jump, leave), which are library entries. What `suits` a property and a motion's usual share of it are still kept by name for the built-in ones, with a fallback for the rest. Memory and state as expressions are designed on their own.

Checked: type check, tests (7 new, `test/swapped.test.ts`), build. In Chromium at 390 and 320 points and on a desktop: a tap linked to the disc's size, made a swell, an adds up and a drives; an effect's links and their cards; every scene opened. Not tried on a real phone.

### Step 225: an event history (the owner: "Right now, there really is no way to use memory-based expressions, and there should be, and ideas of state"; "at the very least, an event history"; of its mockup, "History, states, then any past value")

The first of three: what a thing remembers of its taps and holds, as drivers. Mockup `docs/mockups/event-history.html`.

- **Eleven expressions** in the library (`src/library/expressions/index.ts`, "memory"), each with one output, so each is linked, named, swapped, saved and set as any other: tap count, pace, recent, strength, steady, across and up; hold length, count, recent and strength. Counts are full at eight, pace at six a second, a hold's length at four seconds. Those that look back a while have a knob, `within` (0.5 to 8 seconds). Written with the primitives there were (`history`, `recall`, `latch`, `age`): the core is unchanged.
- **Where a tap lands** is two inputs its event gives with it, `hitAcross` and `hitUp` (`lands` on the word, `web/vocabulary.ts`). They are 0 between taps, so they are not offered on their own; tap across and tap up hold the last.
- **History**, a section of the focus bar at an entity's own level, a part's and a group's (`web/ui/history.ts`): its last eight seconds on a strip, a pad to tap or hold, how far back it looks as a line dragged on the strip (for every link of that event on the entity), and a row for each thing remembered with its value now and a link button, which picks it up as a chip of the tray does. It shows what happened whether or not anything is linked.
- `test/normalized.test.ts`: of the memories only strength goes half as far for half as strong a tap; the rest say how many, when, how long or where.
- **Fixed on the way**: a tap that started and ended between two frames was lost, to the scene as well. The page looks at the hand once a frame to know whether anything changed, and that look cleared it before a step had read it (`read(..., peek)`, `web/ui/hand.ts`).

States came next (step 227), then links that read a value of up to two seconds ago (step 231). A sound's or a loop's taps count too, but have no place unless they were touched somewhere.

Checked: type check, tests (`test/memory.test.ts`), build. In Chromium as an iPhone 13: taps and holds on the pad, in Play on the scene and on its zones; tap count linked to the disc's size from its row; the line dragged. Not tried on a real phone.

### Step 226: lines and polygons to pick, with corners that move (the owner: "right now we don't have support for things like polygons and lines")

The `line` and `polygon` kinds had been drawn since step 102, by scenes written in code; nothing in the editor offered them. Now Add, Fill and Holds instead list, before the rounded shapes:

| Shape | Kind |
|---|---|
| straight line ("line" is a layout's name) | `line` |
| triangle, square, rectangle, polygon | `free` |
| sharp star | `polygon`, drawn in |

- **`free`**, a new kind: 3 to 8 corners, each its own to move. A corner is kept as how far it is from where an even shape has it (`src/library/corners.ts`), so regular and free polygons are one shape, a change of `corners` always gives something sensible, and a corner can be linked like any property. Dented and crossed shapes draw too.
- **Its corners are too many for a row**, so they are in a second instance buffer (`web/render/draw.ts`), made, with the shader that reads it, only for a scene that has the kind.
- A line's glow is no longer cut at the edge of its square.
- Holds instead keeps a line's length as the new shape's size, as it did a radius.

Dragging the corners on the canvas came with the handles for every shape (step 232).

Checked: type check, tests, build, bench (no steady difference beyond its noise). In Chromium at an emulated iPhone 13: a polygon and a line added to a new scene, a ring filled with rectangles, nine free shapes even, turned, dented and crossed, in Edit and in Play. Not tried on a real phone.

### Step 227: states (the owner: "Part of me wants to use state as a general reference"; "Our original model had something like the excited state, which triggers when a steady rhythm was detected and dissipates after 3 seconds")

The second of three. An entity's state is on or off, has a name, and is linked as anything else.

- **`state`**, an expression (`src/library/expressions/index.ts`), of the primitives there were: a machine of two states over the history of step 225. On: steady taps, a tap count, a pace, or a hold's length; off: quiet for a while, the next tap, or a hold's length. Each is a knob, 0 not asked; on needs every one asked, off any one. Its `amount` goes from 0 to 1 and back over `ease`. As it comes it is the original: four steady taps, then three quiet seconds.
- **What turned it is spent**: only what came since it turned counts, so one tap on, one tap off is a switch, and a hold that turned it off does not turn it back on.
- **States**, a section of the focus bar after History (`web/ui/states.ts`): a card each, lit while it is on, with its name (typed over to change it), what turns it on and off, a bin and a link button. How far back it looks is the line on the history's strip. A state is a rack, so its name is read anywhere: `"excited.amount"`, `"excited.amount=on"`. Linked to a motion's control or a link's amount (steps 201 and 207), it makes a thing answer differently while it is on.
- A state stays when it moves nothing (`isState`), where another motion goes with its last link. `renamed` (`web/ui/links.ts`) gives a rack another name wherever it is read.

The circle and Hum are as they were: their "excitement" is still a swing, which finds its own beat. Not yet: a state of the whole scene, read by several entities, and more than two states in one.

Checked: type check, tests (`test/state.test.ts`), build. In Chromium as an iPhone 13: added, turned on by four steady taps and off after three seconds, set to a count and the next tap, renamed, linked to the disc's size, removed. Not tried on a real phone.

### Step 228: an expression's card says its chain (the owner: "the driven by thing could just be better expressed within the expression summary. Much like we discussed before, that event, input, expression, output")

A card said what drives it twice, and the two could disagree: "nothing › turn" over a "Driven by" section.

- **The chain** (`chainOf`, `web/ui/behaviours.ts`), in place of the summary's line, Driven by, Moves and the expression's picker: `tap › pulse › size`. An input is named only when there is more than one: `pushed by hold`, `shoved by tap › drives › size`. Closed, it is one line of words.
- **Each part is pressed to change it**: what plays it, with its amounts and what else could; the expression, by its picker; what it moves, and how far. One is open at a time, under the chain. An input nothing plays is a dashed part with a link; with a driver in hand, the parts it can play say Link.
- **What is only set stays a number below.** Once something changes it, it joins the chain (`rests at amount`).
- **Where a tap lands** is not said beside the tap that gives it.
- `height`, and where a `goes there` goes and rests, have ranges, so they have sliders; `adds up` is `fed by` and `bumped by`.
- After a link, the card is brought back to its top. The form that added a behaviour by hand, no longer opened from anywhere, is gone.

Checked: type check, tests, build. In Chromium at 390 and 320 points and on a desktop: a pulse's tap taken off and linked again, from its part and from the tray; made a drives, a hold added; six other expressions. Not tried on a real phone.

### Step 229: a state as a diagram (the owner: "In making state more digestible, it might be nice to have a state diagram")

Each card in States (`web/ui/states.ts`) is a small state diagram: off and on as nodes, on called by the state's name (typed over to change it) and filled as far as it is on; an arrow each way that says what turns it ("steady", "4 taps", "quiet 3 s"). The node it is in is lit, and the arrow just taken lights and fades. An arrow touched opens what it waits for under the diagram, one at a time.

An entity's states are apart from each other, each on or off, so each has its own diagram. Not yet: one machine of several states, with arrows drawn between any two.

Also in, with nothing in the editor yet: **`delay`**, a primitive (`src/core/delay.ts`), a value as it was some seconds ago. No composition gave this: `history` keeps times, not values. It keeps a value only as it changes, so a still one costs nothing and the page can rest; a loop may pass through it, as through `previous`.

Checked: type check, tests (`test/delay.test.ts`; the compiled engine and lanes held to the reference on it), build, bench. In Chromium at 390 and 320 points: two states, their arrows opened and changed, turned on by taps and off by quiet. Not tried on a real phone.

### Step 230: sides that follow a curve (the owner: "we can use our curve functions to find the path thing between any 2 points on the polygon", and a bend as "a nice quality of life")

- **`curve`** on the `free` kind says what every side follows from one corner to the next: straight, round (an arc), or a curve a value takes over a phase (ease in, ease out, ease in out, back out, elastic out; `CURVES` in `src/core/graph.ts`, no copies of them). **`bend`** says how much: a square with round sides at 0.41 is a circle, at 0 it is a square again, and it links as any property does. Each side may have a curve of its own and add to the bend (`curve1`, `bend1` ... under All properties, Shape, Advanced).
- **How it is drawn** (`free` in `web/render/shapes.ts`): the piece between a side and its curve is turned inside out, which adds what is outside and takes away what is inside, so sides that cross still draw. A side is one float beside its corners, two more attributes in the buffer only such scenes have.
- **`choices`** on a property kind: it is one of a few things rather than an amount, and the editor shows them to pick from, a curve as its picture (`choiceControl`, `web/ui/number.ts`).

A handle on each side to bend it on the canvas: step 233.

Checked: type check, tests, build. In Chromium at an emulated iPhone 13: every curve bent both ways, sides of their own, turned and crossed, in Play at full resolution; a curve picked for all sides in Look and for one side in All properties. Not tried on a real phone.

### Step 231: a value from a moment ago, and a property that moves another (the owner, of three steps: "History, states, then any past value")

The last of the three, on the `delay` of step 229.

- **A link reads what drives it as it was**, up to 2 seconds ago (`ago` on a behaviour's move, `src/scene/entity.ts`; `withAgo`, `web/ui/links.ts`): a motion, a memory or a state. Its row, *sec ago*, is under the link while it is late, and while the link's amount is being linked.
- **A property that moves is a driver** for the others of its entity: "disc size", among the chips of a property's link button after the entity's own motions (`valuesFor`). It is a `follows`, which says how far the property is from its rest as a share of its range (its new knobs `middle` and `range`), so it drives like any input, and goes on from the new rest when that is changed (`followSizes`). It starts 0.3 seconds late: it is seen to follow, and two properties may follow each other. Two that do so with neither late are refused: "they move each other".
- Only what a link looks back at is kept: recording every value for ten seconds would take up to 26 MB in a large scene; this takes nothing for a still value, and a few kilobytes for a moving one.
- **Fixed on the way**: a state is kept when the shape it was made on is taken away.

Not offered: what goes round (an angle has no end to be a share of) and colours. Not yet: a value of another entity, which entities do not share; a late input to a motion or to a link's amount.

Checked: type check, tests (`test/ago.test.ts`), build. In Chromium at 390 and 320 points: the glow and the halo made to follow the disc's size, set to 1.2 seconds, set to now, and the disc taken away. Not tried on a real phone.

### Step 232: a shape moved, stretched, turned and coloured where it is (the owner: "you can just expand the width, move them, drag them, scale them, turn them in place without having to go through a form"; "This also includes color"; "ensure that we can quickly link based on the handles that the canvas gives to the user")

What is chosen in Edit has a box with handles, as in a photo editor:

| Handle | Dragged | Tapped |
|---|---|---|
| ✛ and the shape itself | moves it | asks: across or down |
| a side | width or height alone | the size or the width |
| a corner of the box | scales it, its proportions kept | the size |
| ↻ | turns it, catching at each eighth | the turn |
| the drop in its colour (a dot until step 236) | | opens a colour pad under the scene, with a link button |
| two fingers | scale, turn and move at once | |

- **A tap links.** It opens that property's motions; with a driver in hand from the tray, it links it at once. A handle whose property something moves takes that motion's colour. A rare property (a corner's) has a row at its level only while it is linked or being linked.
- **Any kind says its own handles**, as data: `box` and `handles` on a component kind, formulas of its properties, and of `x` and `y` where the finger is (`src/library/components.ts`; `ShapeBox`, `ShapeHandle` in `src/scene/entity.ts`). The page names no kind. A line has its two ends and its thickness; a free polygon, a round handle on each corner (`own`: drawn right on the shape, clear of the box).
- **Width is a property**, `stretch`, on every shape but the line, linkable like the rest. A row of the instance buffer grew from 12 floats to 16 for its frame: stretch, and the turn, now undone once in the vertex stage for every kind rather than in each. Edges and outlines stay as thick all round (`apart`, `web/render/shapes.ts`).
- **A path has the same box** (`wide` and `tall` beside its scale, `PathSettings`): its copies' places stretch, the copies do not. It replaces the group's own turn and scale handles. Its layout's knobs keep theirs, over the box.
- **Nothing is made again while a finger is down.** What a drag asks for is written over the running values (`previewed`) and the edit made once, on letting go (`written`, `web/ui/shape-box.ts`). A colour dragged over 800 linked copies stays at about 25 MB.
- Where the scene is too short for ↻ and the colour above and below, they go to the sides.

Not yet: drawing a path freehand (the owner: "Just reshaping for now").

Checked: type check, tests (`test/shape-box.test.ts` new), build, bench (tiles ×1,951: a step 3.0 to 3.4 ms, packing 2.2 to 3.0 ms; the circle no different). In Chromium at an emulated iPhone 13 and at a desktop's size: a disc, a star, a line and a free polygon shaped; a ring, and a ring inside a ring, widened and turned; taps and the tray linking a turn, a width and a corner; a pinch; colour on a star and on 800 linked copies. Not tried on a real phone.

### Step 233: a side bent where it is (the owner: a bend "would be a nice quality of life")

- **A small handle on each side** of a `free` shape, between its corners' own, on the curve where it goes furthest out (`SIDE_HOLDS`, `src/library/corners.ts`: halfway for an arc and the even curves, a quarter along for those that overshoot). Dragged out or in, the side follows the finger and only its own bend changes; brought nearly back, it is straight again. Tapped, it links the bend, as any handle does (step 232).
- **A straight side bent is an arc.** A side with no curve of its own, on a shape whose sides are straight, needs no curve picked first: a bend of its own rounds it.
- **As data:** the handles are formulas on the kind (`CORNERED`, `src/library/components.ts`), marked `between` so the page draws them smaller than a corner's. The box is still measured from the corners, so a side bent far out can cross its line.
- Working the handles out costs about 0.5 ms a frame for a square and 1 ms for eight corners, measured on a server, and only while the shape is the one chosen in Edit.

Checked: type check, 763 tests (a side held on its curve, bent to the finger), build, and the bench, no slower than before. On an emulated iPhone 13: a square's and a hexagon's sides bent in, one linked by a tap, and a square held by a ring bent on all six copies at once.

### Step 234: more room for the scene on a phone (the owner: "The preview window is a little bit smaller, so we need to lower the drawer just a bit")

- The focus bar is at most 42% of a phone's height, from 48%; what does not fit scrolls, as before.
- **Fixed on the way**: a part shown alone was framed as if the notch reached into the view, though the bar over the scene is clear of it already, so on a phone with a notch it lost 59 px of height, most of what it had. The room under the switch is a little larger too, ↻ standing beside it.
- **A level's sections are one row of buttons** (the owner: "have that be progressively disclosed ... At best, it can be like a row of quick actions to save more drawer space"): Transform, Layout or Look, Played, History, States and All (All properties), in place of a line each. One is open at a time, under the row, which stays in reach as it scrolls. With none open, a group's bar is 167 px of an 852 px phone, from 390. A driver in hand lights the buttons of the sections it can go into.
- What is put on a path frames it anew, so a ring of spirals fits as a ring did.
- A small part fills the room as a large one does: enlarged up to 32 times, from 8.

Checked: type check, tests, build. In Chromium at an emulated phone of 393 × 852 with a notch's insets, and on a desktop: rings, a spiral in a ring, a small star, before and after; every section opened, a step, a link by a driver and by the turn handle, All properties. Not tried on a real phone.

### Step 235: Alone is the canvas (the owner: "trying to scale it up doesn't actually reflect. It goes back to its original state"; "the alone view by default is just the canvas, but everything else is hidden. And we can have a selection strategy to scope the view to fit that component. But you always see it in context of the canvas")

The size was kept; the view framed itself anew round the larger part, which hid it. This replaces step 223's framing:

- **Alone** shows the canvas as In scene does, the part where it is and as large as it is, with everything else hidden.
- **Fit**, a button under the switch, zooms to the part. The view is framed as it is pressed and stays, whatever is done to the part; pressed again, the canvas as it is. Another part starts unfitted.
- **While fitted, the whole canvas is in a corner in small**, live, with the part ringed: what Play shows of the scene (`web/render/inset.ts`, a drawing of its own into a picture laid on the stage).

Checked: type check, tests, build. In Chromium at an emulated iPhone 13 and on a desktop: a shape made larger and smaller by its corner, as large after letting go as before, alone, in the scene and in Play; one star of a ring fitted, scaled and let go of; a group. Not tried on a real phone.

### Step 236: the shape in sight under its handles (the owner: "this is very confusing. I click circle, but it's selecting something that isn't the circle")

A new circle was 12 across from its middle, all of it under the ✛ at the box's middle, and the round dot of its colour below looked like the circle.

- **Nothing sits over a shape**: ✛ is beside ↻, out of the box. Dragging the shape itself still moves it. A path's ✛ stays at its middle, where it turns about.
- **The colour is a drop on a button**, as ↻ is one, in place of a dot.
- **A shape added by itself starts at 60** (`byItself`, `web/ui/compose.ts`), in place of 12, which is a copy's size. Laid out or repeated, it is made smaller if its copies would run together.

Checked: type check, tests (`test/compose.test.ts`), build. In Chromium at an emulated iPhone 13 and at a desktop's size: a circle of 12 and a star of 9 in sight in their boxes, moved, linked and coloured by the new handles; a circle added. Not tried on a real phone.

### Step 237: components of one's own, with slots, and layouts (the owner: "a component builder so that I can reuse different types of components as named references that I can effectively use as any shape"; "like think CSS, where you can position its elements with a strategy")

Designed in `docs/slots-plan.md`, built from it:

- **Save as component** keeps a group under a name, with the motions that are its alone. It is offered under Yours wherever a shape is, is used by reference, and **Edit** opens it as a scene of its own: a change there is a change everywhere it is used. New component starts an empty one. One in use is not deleted; the page says where it is used.
- **Slots.** A path's copies hold the same thing, every other, the ends and the middle, or one each. What is left empty in a component is a slot, filled where it is used, with another component too, at any depth.
- **Layouts**: row, column, cells and stack give each copy a room, drawn dashed in Edit, laid out by Yoga. What is in a room fits it, fills it or keeps its own size, in a share of it, to a side, and grows.

Found while trying it: slots named by numbers alone came out of order (JavaScript puts such keys first); an empty layout inside another was shown by itself, so nothing was.

Checked: type check, 782 tests, build, bench (no scene slower). In Chromium on an emulated iPhone 13: a row filled with a ring, a circle and a star, saved, used, its slot filled with itself, edited with a swell and back, played; rules and layouts changed; a row's padding linked and played on the built site; undo; rename and delete. A glance on a desktop. Not tried on a real phone.

### Step 238: a finished design put inside another, and what stopped three designs (the owner, agreeing to "fix wrapping and fixed colors first")

A fresh tester made 13 designs in the slots mockup and failed at three: a parting curtain, a striped bee and a meadow with green stems. A second look found why.

- **Put inside**, beside Save as component and in the Slot section: what is chosen, the whole group or a thing in it, goes into a row, any layout, a path or a component with a slot, where it is, and the next empty slot is offered (`wrappedIn`, `web/ui/compose.ts`). Its motions follow it, renamed by where it now is, and so does who answers it and in what order: any group nested in another may say (`withComponents`), as only a component's could.
- **A set colour stays.** It did in the app already, inside a component too; a test holds it. A motion put on colour itself, `colour cycle`, still turns it.
- **One shape fills a room of any size.** It was fitted by its scale, which stops at 10, so a tall panel came out half as high. It is now made that large itself, its scale left for what moves it.
- **A stroke set to fill** lies along its room's longer side, as thick as the other.
- **Oval**, a step for layouts: their rooms cut down to an oval, the tallest in the middle. A step that needs rooms is offered only where there are some.

Checked: type check, tests, build. In Chromium on an emulated iPhone 13, by touch: the bee (a stack of a circle and a row cut to an oval), put inside a column; the curtain (a row of two rows, a swell on its gap), held; the meadow (a flower over a stem, put inside a row with hues); a ring rippling in turn, put inside a row, still rippling. Not tried on a real phone.

Still open: what is in a room keeps its size as the room is moved by a link, so the curtain's halves slide apart rather than bunch up; who answers a group nested in another is set before it is put there.

### Step 239: each scene's own sounds (the owner: "scenes define their own sound assets, so that way I can work with a set of sounds that I want to be a part of the experience, but I can just import from the library of sounds that I already have")

- **This scene**, first in the kit picker, in the Sounds panel and on the pad: the sounds that are part of the scene, in the pad's order (`web/scenes/sounds.ts`). A scene that was given any opens with them. A new scene starts with none; a scene never given any keeps what was loaded, as before.
- **Library**, beside it: every sound of the person's and all twelve presets, each to hear and to tick into the scene; a preset not made yet is made then, with its starter. A kit's settings list them the same way.
- A sound imported or made while This scene is loaded joins it. ✕ there takes a sound out of the scene, with Undo, and leaves it in the library; ✕ in Your sounds deletes it, and says which scenes it goes from.
- While This scene is loaded, the tray under the scene and the slices in Mix offer its sounds only. A link to another sound goes on working.
- **By reference**, as a kit's: one sound can be in many scenes, and an edit to it is heard in all. A scene of one's own keeps its set with it, through Delete and Undo; a built-in one's is kept by its name.
- A kit or a view of the library can still be loaded over a scene's sounds, and stays over a reload; picking the scene again brings its own back. A kit no longer follows to a scene with sounds of its own.

Not yet: a scene's tempo, and sounds that start as it opens (kits have both); a component being edited has no sounds of its own.

Checked: type check, 787 tests (four new), build. In Chromium on an emulated iPhone 13: a new scene filled from the library, with a preset made on the way, and by an import; reordered, taken out and undone, played; away and back; a kit and Your sounds loaded over it, a reload, a sound deleted; the same on Circle. A glance on a desktop. Not tried on a real phone.

### Step 240: layers and blend modes (the owner: "we should have a robust layering system, so composition and blending techniques can be applied, like contrast, exclusion, like the stuff you would see like in digital drawing software"; "Build it, on any component")

`docs/layers-plan.md`, steps 1 to 3.

- **What is listed in front is in front.** Shapes were drawn by kind, lines behind bodies behind glows, whatever the list said. Now an entity's list is the order (`order`, `src/scene/layers.ts`), and a thing is drawn whole with what is nested in it. Its cards are one column, front first, each dragged by a grip or moved with the arrow keys (`web/ui/stacking.ts`). The built-in scenes were listed again to look as they did: drawn both ways, at most 0.6% of lit pixels differ, seven of eleven not at all. Scenes and components kept on the device are converted as they are read (`web/scenes/listed.ts`), once.
- **Opacity**, on every shape, group and path, linked like any property. A group fades as one picture, so its copies do not show through each other.
- **Blend**, 18 modes in photo editors' families (`src/library/blends.ts`), and Pass through for what holds others. Checked in a browser against each mode's formula, on WebGL and WebGPU: within 0.7 of 255.
- **The Blend section**: the scene in each mode, live, in small, and opacity. Opening it shows the part in its scene.
- **Nothing blended costs what it did:** one mesh in one call.
- **A group saved as a component was moved by its own offset twice**; its place now stays with its use alone.

### Step 241: compositions as templates (the owner: "Compositions were supposed to be templates to fill in with slots, but they're hard-coded preset geometries, which was not my intent")

Each composition (sunflower, mandala, bloom, tunnel, constellation, rose, tiles) names what it holds as slots, drawn as before until they are filled: a mandala's spoke, petal, star and heart. What fills one, a shape, a layout, a component or another composition, is as large as what was there, and takes the colour it is handed unless it has its own. Emptied, a slot shows its own shape again. Put inside offers them too. A slot not yet filled is a dashed card with the shape it draws (`standsIn`).

In `src/library/entries.ts` a slot is `slot(name, otherwise)`: a hole with an `else`. A hole's own `fit` is for what is put there; what it holds until then is as written. Where copies are not spaced by their neighbours, a step gives the slot's size (`slot.w`, `slot.h`).

Checked: every composition makes exactly what it made before, component by component; type check, tests, build. In Chromium on an emulated iPhone 13: a mandala, its heart a star, its petals tunnels, emptied again, put inside a row; a star put inside bloom and rose. A mandala inside rose is refused, as it would make more than 2,000 components. Not tried on a real phone.

### Step 242: each of a level's sections a view of its own (the owner: "It should just be part of the breadcrumbs. Think of the breadcrumbs as just pathing within the data model representing that component, and states are just one of them")

- **Gone into, not opened in place.** Transform, Look, Layout, Played, History, States and the rest are buttons on their level still, and each is now a level below it: `Scene 1 › ring › States`, with only that in it. ‹, the crumb above and a touch outside in the scene go back up to the level (`opened`, `out`, in `web/ui/focus.ts`).
- **A step is in its layout**: `Scene 1 › ring › Layout › spiral`, and removing it, or leaving Apply, goes back to Layout.
- **The drawer is one size** (the owner: "design in such a way where the drawers just stays the same amount of size"): the focus bar, All properties and Sounds take the same height on a phone whatever is in them, and what does not fit scrolls, so the scene never moves as things are chosen. A new row goes in a view, never adds to the height.
- **What goes to a property goes to its view**: a handle tapped, a driver put on it or a motion applied opens the section it is in. An edit keeps the view; another entity or level starts at its own top. All properties is as it was, the last of the trail.

Checked: type check, 802 tests, build. In Chromium on an emulated iPhone 13 and a desktop: the drawer measured on every view, every section in and back, a step added to and removed, undo, a scale typed, a motion put on the turn, the turn handle, a sibling, and a touch outside. Not tried on a real phone.

### Step 243: motions fill slots (the owner: "how do we make these template systems more expressive besides just laying out shapes? What can we do about defining behaviors and expressions?")

- **A template's motion plays whatever fills it.** A path can be played before it holds anything: what it does is put on "whatever it holds" (`row (held).scale`), and worked out as the entity is expanded (`resolveHeld`, `src/scene/component.ts`). A thing of many moves whole; its colour changes in every shape of it. Who answers, and in what order, are the template's.
- **What is put in a slot keeps its own motion**: one that already answers the same input does that, and the template says when.
- **Each use may do otherwise.** A use of a component has the Played section too: it shows the component's motion, and a change there is that use's own (`EntryUse.motion`, `playedIn` and `withMotion` in `web/parts.ts`). Reset goes back to the component's. A use inside another is changed the same way.
- The Graph no longer fails on an entity whose components bring motions: it shows those written in the entity itself.

Checked: type check, tests, build. In Chromium on an emulated iPhone 13: an empty row made to swell in turn, kept as Trio, filled with a star, a petal and a circle, made to jump in one use, reset, put in another Trio, reloaded; the drawer the same height throughout. Not tried on a real phone. Not yet: compositions (a mandala's petals), which keep no motions; a component with no path of copies has no Played section where it is used; one slot answering another.

### Step 244: one value at a time, and actions on the canvas (the owner, choosing "One value at a time" and "Edge column" from `docs/mockups/fixed-drawer.html`: "leverage the canvas as a means to disclose operations and have the drawer be specific, data-driven interactions")

- **Values are tiles** (`web/ui/value-tiles.ts`). Transform, Look, Sound, Layout and a step's knobs show each number as a tile: its name, its value, how far along it is and what moves it. One touched has the drawer to itself, the last of the trail: a large slider and field, its links under it (or, unlinked, the motions to pick from), its last seconds drawn while it moves, and ‹ › to the values beside it. A driver in hand goes straight onto a tile. A handle tapped, or a link made, opens that value.
- **Actions are a column at the canvas's left edge** (`web/ui/canvas-actions.ts`): Fill or Change, Put inside, Order, Blend, Save as component and Remove, only those that apply to what is chosen. Each level says its own (`actions`, in `web/ui/focus.ts`). Their choices open in a strip over the scene, where the tray is, and the drawer stays where it was. The column hides while a driver is in hand, and handles keep clear of it.
- Order is one step back or forward in the strip; a card's grip still moves it any distance. Opacity, a value, is with the look, or with Transform where there is none.
- On a wide window the drawer is shorter than it was, so the scene keeps more room.

Not yet: Played, History, States and Slot keep their own layouts; adding to the scene and applying a step still list in the drawer.

Checked: type check, tests, build. In Chromium on an emulated iPhone 13 and a desktop: every action, a value typed, linked and stepped through, a driver put on a tile, and the drawer the same height throughout. Not tried on a real phone.

### Step 245: a played slot takes room from its neighbours (the owner: "Proceed", to slots answering each other)

- **Push**, a sixth thing a group's copies can do, in Played beside swell and jump, offered on a row and a column: the copy that answers takes as much room again as it has, and the others give way. With who set to the one touched, a touch pushes its neighbours aside; in an order, the push travels along the row. All answering alike, nothing moves, as each takes what the others give.
- **How much a thing grows is a property** (`grow`, on what a row or a column holds), linked as any other. The layout is still worked out once: how far every room goes for one more of a copy's share is found then, by Yoga, and the patch does the sums (`roomsOf`, `LiveItem.more`). What is in a room keeps the size it had at rest.
- In a template it is `(held).grow`, so it pushes whatever fills the slots.
- Fixed: removing the only group of a scene, when it was a component with a motion, was refused (what the component brought outlived it; `withArrangement`).

Checked: type check, tests, build, bench. In Chromium on an emulated iPhone 13: a row of a star, a petal and a circle, Push with who touched, each touched in Play. Not tried on a real phone. Not yet: what is in a room resized as the room grows; one slot playing when another is played, later.

### Step 246: a component with a state, added (the owner: "A bug")

Adding a saved component was refused where one of its motions moved nothing in it, as a state does: `the behaviour "Column › excited" is on "Column › column › constellation (path)", which is not one of its components`. A use keeps only the insides its motions move, so what such a motion was on was not there. It is now on the group it came with (`expandArrangements`). Checked: type check, tests, build; the owner's Column, added on an emulated iPhone 13.

### Step 247: a smaller drawer, All as values, and the tray only when linking (the owner: "The drawer feels too big"; of All properties, "This wasn't what I expected by one value at a time"; of a value's motions, "This is very messy"; "move the expression tray out for now and only surface it when interacting with a component towards that intent")

- The drawer is 224 px whatever the screen, what three rows of values or one value with its motion take (it was 45% of the window's height, 299 to 380 px on a phone). The scene has the rest. Tiles are smaller, four to a row on a phone.
- **All** is a view of the drawer like the others: every value of what is chosen in one grid, the rare ones included, the one touched by itself. It no longer opens the list of lanes.
- **The tray is away until something is to be linked.** A value's link button brings it up over the scene, with the other values that could move it; a touch on one links it, and the tray goes again. The drawer no longer lists motions under a value. It also shows while lanes are armed or a driver is in hand.
- The whole scene chosen (an effect of it) is framed from the middle, as a thing in it is, so the picture no longer jumps between an effect and a shape on a short screen. The drawer's head is one height at every level.
- The list of lanes is the **Inspector**, opened from a whole entity's row, for its behaviours, inputs and Debug. It and Sounds keep their height.

Checked: type check, tests, build; on an emulated phone 664 and 844 px tall and a desktop. Not tried on a real phone.

### Step 248: the canvas fitted into Edit, with its edge (the owner: "ensure that the preview panel is to scale and to fit ... I don't know if I'm seeing the entire canvas in view or I'm zoomed into a section of the canvas")

- The canvas is what Play shows (`playedRoom`). Edit draws all of it, fitted into the view above the drawer and never larger than Play draws it (`editScale`), its middle the view's; a part by itself is on the same canvas, and Fit still frames the part.
- Its edge is drawn, and what lies beyond it dimmed (`#sceneEdge`), so a shape cut off is past the canvas, not past the view. A readout in the corner says how large the view is beside Play's: 100% is as it plays (`#sceneZoom`).
- The mark round what is chosen goes by the same scale.

Checked: type check, tests, build; on emulated phones 604 and 844 px tall, one on its side, and a desktop. Not tried on a real phone.

### Step 249: a slot gone into (the owner: "clicking on dot ... usually indicates scoping, but what it does is change the tray. That's not intuitive")

A template's slot that nothing fills yet showed what the template draws there, and a touch on its card opened the choices to replace it, where a touch on any other card goes into it.

- **Gone into as any other.** The card goes to the slot, a level of its own with its crumb and what the template draws there: its Look, or its Layout. Replacing it is an action at the canvas's edge, `Change dot`, its choices in the strip as before. A slot with nothing drawn in it is still filled by a touch: its card is a plus.
- **Changed there.** The first number set fills the slot with what was drawn, changed. It is marked `template` (`Held`, `EntryUse`): it reads the template's numbers still, as it did (a mandala's spoke is `radius * 1.7` long, and `radius` is the mandala's), and is no more fitted to its room than it was (`filling`). Without the mark a filler reads what whoever fills it reads, as before.

Checked: type check, tests (one more, in `test/slots.test.ts`), build; on an emulated iPhone 13: a rose's dot gone into and made larger, a mandala's spoke widened with its length kept, its heart gone into, the spoke changed for a petal.

### Step 250: the Layers panel (the owner: "The current layering system doesn't feel like a traditional one. I expected something akin to photoshop and in the pill of the canvas"; mocked up first, and "In the drawer" chosen)

- **The panel** opens from the first button of the column and fills the drawer, which keeps its size: blend and opacity of the layer chosen, then the rows, front first, dragged to reorder and in and out of groups (`web/ui/layers-panel.ts`, `web/ui/layer-edits.ts`). While it is open the canvas shows the whole scene. The column holds what is done to a layer: add, adjustment, clip, mask, group, remove; Order and Blend left it.
- **Clip, masks, hidden layers** are looks of a layer (`clip`, `mask`, `hidden`); a mask is a shape of its own behind what it cuts.
- **Filters are layers**: adjustments, bloom, trails and the kaleidoscope act on what is beneath them in their list, or only on the layer they are clipped to (`FILTERS` in `src/library/effects.ts`, `web/render/passes.ts`).
- **A whole entity** blends and fades as one picture.
- Mended: a shape added by itself ignored its blend and opacity since step 240; every edit failed in a scene whose repeat links from `@index` (Kaleidoscope).

Checked: type check, tests (`test/layers-panel.test.ts`), build, bench as before; colours read back pixel by pixel in WebGL 2 and WebGPU; on an emulated iPhone 13, every action of the panel in a scene of one's own, and blend and opacity in Kaleidoscope, Garden and Circle. Not tried on a real phone.

### Step 251: sounds are imported into a scene (the owner: "You have to import the sounds, whether from the library or from file. If you import from file, it enters the library. Presets are just named groups, so think folders, that you can import as a whole"; of an empty pad in Play, "It can start here. This should either be import a sound or make your own")

- **The Sounds panel is the scene's sounds**, and so is the pad. The kit picker, with Your sounds and Presets as things to load, is gone (steps 144, 145, 205 and 239's This scene). A scene starts with none; one linked to sounds before it had any of its own has those.
- **Import** opens in the panel's place, a level at a time (`web/ui/sound-library.ts`): From a file, which goes into the library and the scene; then the library's folders, Your sounds, the person's own, and the presets' (Soft, Drums, Synths), each imported whole or opened to hear and import one. What is in the scene already has a tick.
- **Folders** (`web/sources/folders.ts`) are names on groups of sounds, no more. Folder from this scene makes one; it is renamed and deleted where it is open. Kits kept before are folders of their sounds; their scene, their tempo and which sounds started on their own are no longer used.
- **Play**: an empty pad offers Import a sound and Make your own, and ＋ Sound is first in the row otherwise. Either goes back to Play once a sound is in, or with ‹.
- A sound is deleted from the library in Import › Your sounds; ✕ in the scene's list only takes it out.
- **A scene keeps its tempo**, which only kits did.

Not yet: adding a sound to a folder that is made already; sounds that start as a scene opens.

Checked: type check, tests, build. In Chromium on an emulated iPhone 13: from an empty pad, a folder imported whole, one preset, a file, one made in the synthesizer, each back to Play; reordered, taken out and undone; a folder made, renamed, deleted and undone; a sound deleted from the library and undone; a reload. The same start on a desktop. Not tried on a real phone.

### Step 252: a workspace round the canvas (the owner: "the handles can sometimes get way too close to the border ... in apps like Procreate where you are working outside the bounded region, it offers an outline, and when you play back it just crops out the remainder")

- In Edit the canvas is fitted with 48 px of workspace on every side (`WORKSPACE`, `editScale`): what reaches the canvas's edge keeps its handles in reach, and what is past the edge shows, dimmed, outside the outline. Play draws the canvas alone, so the rest is cropped there. The canvas keeps its size in pixels; only the view of it in Edit is smaller.

Checked: type check, tests, build; on emulated phones 604 and 844 px tall, one on its side, and a desktop. Not tried on a real phone.

### Step 253: the view's tools, a pill at the scene's foot (the owner: "allow panning as a tool ... So it differentiates between selecting a component and moving around the canvas"; "a view reset"; "its own special pill on the bottom of the canvas that hovers. That could be zoom, move, or any other positioning tool")

- One pill at the foot of the scene (`#sceneTools`): Pan, zoom out, the zoom, zoom in, and Fit, which moved there. With Pan on, a drag moves the view, two fingers zoom it about where they are, and nothing is chosen or dragged; off, a touch chooses as before. The wheel zooms about the pointer. The zoom, pressed, is the view's reset: the whole canvas in its workspace again.
- The view is the page's (`viewZoom`, `viewPan`), over the fitted canvas; from a part fitted, a zoom or a pan goes on from where the fit had it.

Checked: type check, tests, build; on an emulated phone a pan, a pinch, the buttons, the reset and a touch with Pan on and off; a desktop. Not tried on a real phone.

### Step 254: the empty pad as two pictures (the owner: "Make this prettier, at least centered. Use images or icons, and maybe like a subscript")

- Import a sound and Make your own are two cards in the middle of the pad, side by side: a picture drawn for each (a sound in a tray, a wave with handles), its own colour, its name, and under it what it is from or of ("File or library", "Notes and beats"), a name rather than a hint (`bringCard` in `web/main.ts`). The pictures were then made half as large, the cards smaller with them (the owner: "The icons seem too big").

Checked: type check, tests, build; on emulated phones 568 and 664 px tall, one on its side, and a desktop: both cards open what they say. Not tried on a real phone.

### Step 255: an edit to a built-in scene is kept, and fixes from the UI audit (the owner, of the audit's findings: "Keep edits, then quick fixes")

- **Kept.** The first edit to a built-in scene makes a copy of the person's own, "Circle 2", with the scene's sounds and tempo, running on as it was: no reload, and the built-in one stays as made (`ownCopy` in `web/main.ts`, `copyBuiltIn` in `web/scenes/mine.ts`). Its history starts with the scene before the edit, so Undo takes the first one back. Playing, or opening, copies nothing. A copy is marked with what it is `of`, so it is not read as a scene kept before step 212.
- **Written down.** `web/scenes/written.ts` writes a running scene as data. A repeated placement (`tile ×61`) stays one, with the edits and the move of its first copy; before, it would have been lost.
- **Keys.** Ctrl or Cmd+Z, with Shift or Y to redo, in Edit; a field being typed in, and the Sounds panel, keep their own.
- **Dim text.** `--faint` is `#7c83a3`, 4.4 to 5.2 to 1 on the panels, from 2.7 to 3.2. The tab bar's labels are 11 px.
- **One meaning a symbol.** ✕ closes; a bin deletes; a broken link unlinks; a plain magnifier finds, one with a plus zooms; faders are Mix, ⋯ is a menu; ▶ plays a sound, and two arrows outward show only the scene (Play, Preview); Import is an arrow into a box.
- **Duplicate.** In the column on the canvas, for a shape, a group and what a group's copies hold (`web/ui/duplicate.ts`). All that is in it is made again, a little to the side and just in front. A motion that is on it alone is made again too, to be changed by itself; one that moves other things as well, or a state, moves both. Where copies take turns, it goes to the next empty slot, or one more. Not offered in a component's slots, for a mask or for a filter.

Not yet: undo for the sounds and tempo of a scene.

Checked: type check, tests (each built-in scene copied, read back and played the same; everything in each duplicated), build; on an emulated phone and a desktop: an edit, undo, redo, the keys, a reload, the built-in scene unchanged, Duplicate in Circle and Garden, and all 11 scenes touched and played with nothing copied. Not tried on a real phone.

### Step 256: one drawer for every tab, and a phone on its side (from the UI audit)

- **One size.** Every drawer on a phone is `--drawer` tall, the focus bar's 224 px: the Sounds, the Inspector and the Timeline were 45% of the screen, so the edge jumped 76 px between Scene and Sounds. The scene ends where the drawer begins whichever is open, so the canvas, its zoom and its tools stay as they are.
- **On its side.** The drawer and its tabs are a column at the right (`--side`), and the scene has the height beside it: 420 by 294 on an iPhone 13, from 750 by 84; 268 by 272 on an iPhone SE, from 568 by 72. A drawer beside the scene covers none of it (`covering` in `web/ui/shell.ts`). Play is as it was.
- The canvas's column no longer stands over the Graph on a phone.

Checked: type check, tests, build; on emulated phones upright and on their side (390 and 320 px wide): Scene, a part, All, Layers, Sounds, an open sound, Timeline, Graph and Play, and turned with a part chosen; a desktop. Not tried on a real phone, so not with a real notch.

### Step 257: a colour picked as a colour, Shape and Appearance, and swipes through the trail (the owner: "for looks, it should just not have the LHC that we decided before, but an actual color picker"; "let's standardize look as a term into adjacent composition editing apps ... much like transform is in alignment"; "swiping to the right pushes me up the hierarchy", and to the left "puts you back to the previous view")

- **A colour is one value**: a tile with its swatch, and gone into, a picker in the drawer (hue across, lightness down, how vivid under it; `colourAreas`, shared with the pad on the scene). Its lightness, chroma and hue are three tiles under the picker, each still opened, typed and linked.
- **Look is now Shape and Appearance**, the names design tools use beside Transform and the ones the Inspector's lanes already had: each row goes by its property's own `section` (`looked`). An effect's knobs are under Effect.
- **A swipe to the right in the drawer goes up a level**, as ‹ does; **to the left goes back** to the view the swipe came from, until something else is gone to. Not on a slider, a picker, or a row scrolled sideways.

Checked: type check, tests, build; on an emulated phone the picker, the swipes both ways and each section. Not tried on a real phone.

### Step 258: small things from the UI audit (the owner: "Proceed with rest of the audit")

- A scene or component is renamed in a field along the scene's top, as the app asks everything else, not in the browser's own dialog (`askName` in `web/main.ts`); deleting one that cannot be brought back is asked there too.
- The top bar no longer names what is selected beside the scene: the trail under the scene says it.
- Roll and Echo are outlined as the zone in hand is, whose they are.
- The pad's grip is 28 px tall to a touch, from 18; the sound editor's back arrow 40 px wide, from 16.

Left as they are: the room at the pad's right is for its scroll bar (step 151), a slider is dragged by its whole rail, not its thumb, and the note that sounds may be cleared already shows only with sounds to lose, after the browser was asked to keep them. Kits, whose loading changed the scene, are gone (step 251). Not done, for the owner to choose: Reduce Motion in the scene, Mix beside the pads, one hierarchy on a desktop, the site opening in Play, larger buttons in the sound editor's toolbar.

Checked: type check, tests, build; on an emulated phone and a desktop: rename by Enter and by OK, Cancel, delete with its Undo, the pad.

### Step 259: the view's tools on every tab (the owner: "In the sound view the pill to move around shoukd still be there")

The pill (Pan, zoom, reset, Fit) was covered on the Sounds tab while its drawer was taller than the Scene's; since step 256 every tab's drawer is one size, so it shows there. To hold that whatever drawer lies over the scene, `placeTray` hands the scene view how far the drawer covers it (`--lift`), and the pill and the column of actions keep clear of it by that much, as the tray already did. With a sound open the pill stays hidden: the strip there is a preview with nothing to move.

### Step 260: the larger things from the UI audit (the owner: "All. Align with how adjacent apps size, layout, and present")

Five things the audit had set aside as larger, each settled by how adjacent apps do it.

- **The site opens in Play.** A first visit is the thing itself, as the installed app already was; after that the page reopens in the mode it was left in (`stimmy.mode`, kept on the device). A link to a scene with a mode of its own still wins.
- **Reduce Motion softens the scene, in Play.** After Apple's guidance (stop spinning and scaling, keep meaning by colour and brightness): with the system setting on, every angle holds at its rest, and lengths and scales go half as far from rest; colour, brightness and opacity move in full. It is done to the values as they are drawn (`web/render/calm.ts`: `stillsOf`, `calmed`; `drawing.calm`), so the engine, the sound and Edit are untouched. `test/calm.test.ts`.
- **The sound editor's toolbar, a thumb wide.** On a phone its tools were 34 px; they are 44 (38 on a 320 px phone). To make room, Speed, Marker and Snap moved behind the title's ⋯, each pressing its own tool, Speed showing its rate and Snap a tick.
- **Mix stands above the pad.** It covered the pad, so nothing could be played while a loop was muted or the XY pad held. Now it stands over the scene, which shows through it, and the pad stays in hand (GarageBand's Remix FX, Koala's Perform); beside the pad in landscape, above it on a desktop. The loop editor still takes the pad's place.
- **One hierarchy on a desktop.** The focus bar, which stood under the canvas and squeezed it to a strip, sits at the head of the Scene panel where the tree was (`seatFocus` in `web/main.ts`), so the canvas has the whole height and the scene is walked one way on every screen. The tree's markup stays, unseen.

### Step 261: stroke, corner radius and shadow (the owner, asked whether to add them: "Add")

- **On every body** (disc, polygon, free polygon, form), in Appearance: `strokeWidth`, `shadowAmount`, and a colour, a place and a blur for them; `rounding`, the corner radius, on the two kinds with corners. Light (ring, line, glow) has none: it has no edge and casts none. Each is a property like any other: a tile, a link, a lane.
- **The stroke is just inside the edge**, so a shape's size, its box and where it is touched stay. It is in the shape's own row, so it costs no more to draw.
- **The shadow is the shape drawn once more** behind itself, moved, blurred and coloured: a second row, only while there is one (`packShadow`). It falls the same way however the shape is turned. A shape fades with its shadow as one picture (up to 64 a frame), and what is clipped inside a shape is not on its shadow. It starts as a deep violet, as the canvas is black.
- **Corners.** A polygon's and a star's are circles that touch both sides, the inner ones too. A free polygon is drawn in and let out again (`roundedCorners`, src/library/corners.ts): corners that point in stay sharp, as does one with sides that ease or that crosses itself. A radius larger than there is room for is as large as there is.
- **What only goes with another** (`with` on a property's kind) is shown once that one is above 0 or linked: Appearance has a stroke's colour once there is a stroke.
- **The engine.** A property nothing moves is held to its range when compiled, not on every step, and a copy's is read once rather than on every frame (`moving`), which makes room for the nine to thirteen more a body has. 1,951 tiles: a step 2.8 to 4.1 ms, now 2.8 to 3.4; drawing 2.3 to 3.0 ms, now 2.5 to 4.4 (runs vary by as much).

Checked: type check, tests, build; every kind drawn in a headless browser with each, turned, stretched, faded and clipped; on an emulated phone, a stroke and a shadow set in Circle, a corner radius set and linked in Tessellation, and five scenes played as before. Not tried on a real phone, nor on WebGPU (headless draws with WebGL).

### Step 262: the scene holds still between Scene and Sounds (the owner: "Switching between sounds and scene causes a layout shift")

On a phone the focus bar stood in the scene's own column and a drawer stood over it, and the two changed places a frame apart: for that frame the scene was a third of its height, or half as tall again, and was drawn so. The scene's box now ends where the drawer begins whichever stands there, or neither, and the focus bar is placed as a drawer is, with a drawer's edge (`web/index.html`). Held by watching the canvas frame by frame through four switches: one size throughout.

### Step 263: that nothing hears a sound, said only where it is edited (the owner: "I don't want that shown. That could be something that's shown when you actually scope in to edit the sound")

Playing a sound no longer says "Nothing in the scene listens to …", and its row in the Sounds list no longer says "heard by nothing". The sound's editor says who hears it: "Heard by nothing", or by whom. On a desktop it left out that nothing did, and now says it.

Checked: type check, tests, build; on an emulated phone and a desktop, a sound nothing hears played from the list, then opened. Not tried on a real phone.

### Step 264: the tab bar never past the screen's edge (the owner: "The sounds have disappeared")

On the owner's iPhone the bar showed Scene alone. Its icon stood at 213 of 393 px, the middle of half of 852, the phone's height: the bar was still as wide as on its side, so Sounds was past the right edge. This is read from the screenshot; it does not happen in Chromium, turned there and back in Edit, in Sounds and in Play. The bar is now never wider than the screen, and is laid out afresh when the screen turns and when the page comes back.

Checked: type check, tests, build; on an emulated phone, turned both ways, and with the bar made 852 px wide by hand. Not tried on a real phone.

### Step 265: a phone on its side, the scene first (the owner: "the panels are taking up more space than the preview itself")

On an iPhone on its side the panel took half the screen and the canvas was fitted with a workspace above and below it, where there is least room, while the switch and the view's tools stood on it.

- **The panel is a third.** `--side` is `clamp(240px, 32vw, 300px)` and the safe area, from 44vw and 380: on a 956 px phone the scene has 532 px and the panel 362, where they had 452 and 442.
- **The canvas is as tall as the screen allows.** `editScale` keeps 16 px above and below there, and 60 at each side (`SIDE_ROOM`), which is where what stands on the scene now is: the actions down the left, Alone and In scene stacked at the top right, the view's tools a column at the bottom right. Nothing stands on the canvas. Garden's is 412 by 339 where it was 343 by 283.

Checked with an iPhone's landscape safe areas written into a copy of the build, since Chromium has none. The strip beside the notch stays empty: which side the notch is on cannot be told, and a control under it could not be reached.

### Step 266: the scene's list and the layers, one list (the owner: "This hierarchy view is competing for functionality with the layers view"; "the layers should have a delete button next to it with the drag instead of it being located in the pill"; "the pills shouldn't have layering capability. That should be co-located with the layer panel")

- **One list.** The Layers button and its panel are gone. Every level's list has what they had: an eye, a picture, the blend and opacity said under the name, a clip's mark, a mask as a row of its own, and a bin and a grip on each row (`web/ui/layers-panel.ts`). A row dragged onto a group goes in; onto the trail above, out.
- **At a layer's own level** its blend, opacity, Clip, Mask and Group are one line under the trail, in the place of the strip of what is beside it, which is the list a step up.
- **＋ Add and ＋ Effect** head the scene's list and a group's; an effect is picked from previews, and is a row like any other. A scene of several entities still takes one on the whole picture.
- **The column on the canvas** keeps what is done to a thing itself: Put inside, Duplicate, Save as component, and Fill for a layout that deals out what it holds. Nothing in it is about layers, nor deletes.
- A removal, and each edit said in words, is one step of Undo however quickly the next follows; before, two within 0.7 s were one.

Checked: type check, tests (one more, where a dragged row goes), build; on an emulated iPhone 13 every action of the list in a scene of one's own; blend and opacity in Kaleidoscope, Garden and Circle, Garden also 320 px wide and on a desktop. Not tried on a real phone.

### Step 267: layouts to start from, a plus in every empty room, and choices beside what was pressed (the owner: "I kind of expected some basic templates like grids, columns, and rows ... quickly add boxes in each of the slots"; "you click add, but the interaction is nowhere near where you clicked"; "you should be able to click the slot to add a component")

The layouts were in Add, under fourteen shapes, each with the same icon; an empty room was drawn but could not be touched; and whatever was pressed, the choices opened along the foot of the scene.

- **Layouts first, as pictures.** Add opens on Layouts: row ×2, row ×3, column ×2, column ×3, cells 2×2, cells 3×3, stack ×2, each chip a small picture of its rooms (`STARTERS`, `starterRoot` in `web/ui/compose.ts`; `addPanel`). They are the layouts' entries with a count, a slot each where the rooms are few.
- **A plus in every empty room.** Each empty slot on the scene is a ring with a plus, touched to fill it: the choices open by it (shapes, layouts, one's own components), and once one is picked the next empty room is asked for, so a row of three boxes is four touches. A layout's knob that sits on an empty slot waits until it is filled.
- **Choices beside what was pressed.** An action in the column opens its choices beside it, a slot's by the slot (`CanvasActions.at`, `FocusBar.choicesAt`); a card in the drawer still opens them along the scene's foot, which is beside the drawer. By what was touched last, not by which action is open: Fill pressed in the drawer opened its choices at the top, beside the column's Fill (the owner: "you have to add it on the top of the canvas, which is not intuitive"); now at the foot, by the drawer.

Checked: type check, tests (one more, in `test/slots.test.ts`), build; on an emulated iPhone 13: row ×3 and column ×3 filled from their rooms, cells 3×3 filled at once from the column's plus, Put inside opened beside its action.

### Step 268: the picture cards in the Sounds panel too (the owner, of the Sounds panel with no sounds: "We lost the images")

A scene with no sounds shows the same two cards in the Sounds panel as on the pad in Play (step 254), where it had an icon over two plain buttons. They are one thing now, `web/ui/bring-cards.ts`. Wind-up, the example, stays under them while the library is empty.

Checked: type check, tests, build; on emulated phones upright and on their side, and a desktop: both cards open what they say from the panel and from Play. Not tried on a real phone.

### Step 269: the tools over the scene hidden, and the scene a preview on the Sounds tab (the owner: "we should be able to hide the pills too"; "we have to disable inspect or selection in sound view because I was able to click on a component and it brought me out of the preview")

- **An eye in the scene's corner** (`#sceneBare`, `setBare` in `web/main.ts`): pressed, the view's pill, the column of actions, Alone and In scene and the Effects switch are gone, and the eye stays, fainter and struck through, to bring them back. What is chosen keeps its handles, and a touch still chooses. Kept on the device, as the mode is.
- **On a phone's Sounds tab the scene is a preview** (`listening`): a touch chooses nothing, the whole scene is drawn rather than the part chosen alone, and the handles, the column and the switch are away until the Scene tab is back, with what was chosen still chosen. The view's pill stays: the view is still panned and zoomed.

### Step 270: the layer list one level at a time (the owner, of the layer list: "view shouldn't be a long list. It should still follow the scoped view.")

An entity's list showed every shape of its own, those nested in another indented under it: 20 rows in Orbitals, 89 in Mandala. It shows only its own level now, 7 and 4. A shape with shapes or groups nested in it has a `›`, and gone into it lists them front first, each with its eye, bin and grip, over its own values. The trail names every shape on the way (`Orbitals › planet 3 arm › planet 3`), and back, a swipe, a touch on the scene and a bin all follow it (`nestedIn`, `downTo` and `contentsOf` in `web/ui/focus.ts`). A mask is still a row under what it cuts.

Not yet: a nested shape dragged out of the shape it is in.

Checked: type check, tests (one more, in `test/layers-panel.test.ts`), build; on an emulated iPhone 13: Orbitals, Mandala, Garden and Circle gone into and back, a nested row dragged, deleted and undone, a nested shape touched in the scene. Not tried on a real phone.

### Step 271: a level is what it holds and its views, no more (the owner, of a group nothing fills yet: "the fill view is getting a little bit hard to digest. There's a lot of wasteful")

A group's level stacked four unrelated rows: its blend, opacity and tools, a yellow Fill, its rule, and its views. Every level is two things now: the list of what it holds, and one row of views.

- **Layer, the first view**: blend and opacity, with Clip, Mask and Group under them, by name (`laidOn` in `web/ui/focus.ts`).
- **A group nothing fills** has one empty row, Fill, in its list, as an empty slot has; the column's Fill and the pluses on the canvas stay.
- **The rule** (all, every other, ends, one each) is in Layout, under the layouts to pick from.

Checked: type check, tests, build; on an emulated iPhone 13: a new ring's level, its Layer and Layout, a rule picked and its two empty rows filled from, a blend picked in Garden, a mask in Circle; the drawer the same height throughout. Not tried on a real phone.

### Step 272: the picture cards flat, and in the middle (the owner: "the buttons here should be centered aligned"; "I'm not sure if I like the use of the gradients here because nothing else in the app uses it")

The cards for a scene with no sounds have the app's own surface and border, no gradient, glow or tinted edge; only the drawings keep their colours. In the Sounds panel they stand in the middle, the same room above as below, as they did on the pad in Play. The note that sounds may be cleared stands over the panel there, so it does not push them down.

Checked: type check, tests, build; on emulated phones upright and on their side, and a desktop, the room round them measured. Not tried on a real phone.

### Step 273: the list a scrub (the owner, of `docs/mockups/scrub.html`: "let's bring back standard just scrolling and dragging and just auto select"; "dragging right should be the same interaction as clicking on the thing"; "build it so I can feel it out")

The drawer's list of what a level holds is scrolled under a band in its middle (`scrubbed`, `web/ui/layers-panel.ts`): its rows follow the finger, carry a little when let go of and come to rest on one, and the row in the band is pointed at there and then, a dashed box drawn round it in the scene (`markPointed`, `web/main.ts`: one round each of its copies up to 24, round them all past that). A drag to the right goes into the row in the band and one to the left back out, the level following the finger and going off to that side once it is 24 px across, the next arriving from the other; a touch on a row brings it to the band and makes the same move. The row each level was on is kept while the drawer is. The bar's own swipes go the same ways now: left is back, right the view left (they were the other way round, step 257).

- The mockup tried the drag as a stick first (how far from where it began, how fast), then a wheel of cards; the owner chose plain scrolling in the list.
- Not as the mockup: the two levels are not side by side under the finger; the one left goes off, then the other comes in. What a template draws in a slot nothing fills is found in the scene by the slot's name. A repeated entity's row marks the one copy watched. On a wide screen the list is the same three rows high.
- The eye that hides the scene's tools goes to the left corner on a phone on its side, where the view's tools stand at the right (it covered the hand).

### Step 274: a layout that fills the scene (the owner: "there's no way to create a layout that fills the container ... I don't want to drag each handle. I want it to actually be responsive, much like CSS and HTML"; asked whether one added to the scene starts filling it: "Let's make it a fill")

A row, a column, cells or a stack added to the scene was a box of its own width and height in the middle, however large the scene.

- **The scene is the first room.** The registry may say how large the scene is (`Registry.room`), and a group of the scene with `fit: "fill"` is laid out in it, its layout's own width and height set aside, as a path in a slot already is in its room (`sceneRoom` in `src/scene/arrange.ts`). The engine learns nothing of screens: the page says the size, what Play draws (`ROOM` in `web/library.ts`, `fitRoom` in `web/main.ts`), and lays what fills it out again when the window changes.
- **Layouts start filling.** Those in Add are added so (`starterRoot`). In the Layout view, `size`: fill or own; own starts from the scene's size, and width and height are values again. Dragging a layout's width or height on the scene makes it its own size too (`fixedSize`).
- Not yet: one side filling and the other not, a size that fits what is held, and a part of the scene's size (half of it).

Checked: type check, tests (one more, in `test/slots.test.ts`), build; on an emulated iPhone 13: column ×3 added and filled, across the whole canvas in Edit and the whole scene in Play, made its own size and back.

### Step 275: a level's views on the canvas, by the shape (the owner: "the component pills that are in the drawer should actually just become part of the pills that are in the canvas. Much like how edit tools are co-located next to the component itself"; of `docs/mockups/views-on-canvas.html`, "By the shape"; "clean up the pill. It's a little tight with the text")

The row of views under the list (Layer, Transform, Shape, Appearance, History, States, All) is a pill in the scene (`views` of the focus bar, `showViews` in `web/ui/focus.ts`; `placeViews` in `web/main.ts`): under the box and handles of what is chosen, over them where there is no room under, at the scene's foot over the view's tools when nothing in it is chosen. Each is its icon over its name. It stays while a view is open, that one pressed, so one view is gone to from another in a touch, and pressed again it is the level's list once more. The drawer holds the list, or the view opened, and nothing else. What Add offers (Shapes, Paths, Layouts ...) is not a view of anything and stays a row in the drawer. The eye that hides the scene's tools hides it; it is away on the Sounds tab and while a link or a choice is being made.

- Figma, as far as recalled (its pages could not be opened from here): properties in sections in the panel, the selection's actions apart from them, and in FigJam a toolbar that floats by the selection, which this follows.
- Not done: the pill does not step aside while a handle is dragged; on a wide screen it is by the shape too.

### Step 276: a colour on a shape in a slot (the owner: "When editing a square in a layout, the color fill makes it disappear")

A library shape given a property it has no knob for (a square's colour) is written out in its place, and what was written lost where it was held: which copy, and how it takes its room. The square was then its own small size on every copy. It keeps them now (`placeOf` in `src/scene/arrange.ts`). One written out before this is put right by setting its size in the Slot view, or by Undo.

Checked: type check, tests (one more, in `test/slots.test.ts`), build; on an emulated iPhone 13: cells 2×2 of squares, one's colour changed, all four as they were.

### Step 277: what fills a slot, picked a kind at a time, where it was asked for (the owner: "a really long list that's not intuitive. At most, it should afford at least the basic options of shape, path, or layout"; of `docs/mockups/slot-picker.html`, "We can have both by the slot and picker in the drawer, depending on the user interaction"; "when clicking on the slot in the navigation drawer, the selected slot still appears on the canvas")

- The long strip of everything is gone. What may fill a place is in kinds (Yours, Shapes, Layouts, Paths, Compositions, In the scene), one shown at a time: `picker` in `web/ui/focus.ts`, made from `fillChoices`' families.
- A slot touched on the scene, or Fill pressed in the column: a card by it (`card` on `canvas.show`, `web/ui/canvas-actions.ts`), the kinds first, then that kind's as a grid with a way back. It opens under what was touched, or over it where there is more room, as tall as fits (`--room`), and never on it. The next slot opens on the kind last picked.
- A slot's row or Fill pressed in the drawer (`canvas.asked` is `"drawer"`): the picker is in the drawer in place of the list, the kinds as tabs, a close beside them, the drawer its one size (224 px before, in and after on the phone). Nothing covers the scene.
- The slot being filled is ringed on the scene either way (`FocusBar.filling`, `.slot.on` in `drawGuides`): the one named, or all where every copy holds the same.
- Checked on an emulated iPhone 13: cells 2×2 and column ×3 filled from the scene and from the drawer's rows, a row put in a slot from the card.
- Not yet: shapes and compositions are names in their tiles, without pictures (layouts and paths have theirs); the crumb does not name the slot.

### Step 278: the views one bar with the view's tools, and the list's drags the other way (the owner: "The ribbon isn't looking very well"; "the ribbon is following the component. It isn't static"; "join the ribbon with the navigation and just have navigation itself be its own little separate compartment"; "Navigation, I mean the zoom and moving tools"; "the drags are backwards. When dragging from right to left, I expect to go down a level. When dragging from left to right, I expect to go up a level")

- The views of step 275 went by the shape, placed from its handles: with a turn on it they followed it round, and with no room under or over they ran off the scene's edge and over the column and the switch. They are no longer placed at all: the pill is the first compartment of the bar at the scene's foot, `#sceneTools`, over the view's own tools (`.scene-nav`: pan, zoom, fit), a line between the two. `placeViews` is gone from `web/main.ts`.
- On a phone held upright the bar is as wide as the scene whatever is in it, with the eye in its corner, and the canvas is fitted over its two rows always (`FOOT_ROOM` in `editRoom`), so nothing shifts as views come and go. The column of actions ends over it, and a handle is kept clear of it. On a phone on its side the views are a row along the foot beside the tools' column; on a wide screen the bar is as wide as what it holds, in the middle.
- The list's drags and the drawer's swipes are the other way, as pages are pushed and popped: to the left goes into the row in the band, the level arriving from the right; to the right goes back out (`scrubbed` in `web/ui/layers-panel.ts`, the swipes in `web/ui/focus.ts`). The mockups (`docs/mockups/scrub.html`, `docs/mockups/views-on-canvas.html`) are as they were proposed.
- Checked in a headless browser emulating a phone, upright and on its side: a new scene, cells 2×2 and a square in a slot, Garden and Orbitals; nothing off the scene, nothing over the column or the switch. Not tried on a real phone.

### Step 279: the views and the view's tools in one line (the owner: "It seems like the pills aren't joined. They should be just one line. They're stacked on top of each other. That's not what I meant")

- Step 278 put the views over the view's tools, two rows of one bar. They are one row now: the views, a line, then the tools (`.scene-nav`), in `#sceneTools`.
- To fit across a phone held upright, the views there are their pictures alone (each still named for a screen reader and by the crumb of the view opened), and the zoom is its readout, pressed to reset, with two fingers to zoom: − and + are there only where no views are (adding, and the Sounds tab) and on wider screens. The bar is as wide as the scene whatever it holds, the tools at its right end and the eye in its corner. The room step 278 kept under the canvas (`FOOT_ROOM`) is gone with the second row.
- Checked in a headless browser emulating a phone, upright and on its side. Not tried on a real phone.

### Step 280: a layout hands its colour, stroke and shadow down (the owner: "the layouts don't have the ability to pass down their properties")

- The engine already hands down whatever a group's steps set (a shape takes a value named as one of its properties, however deeply it is nested, unless it has its own), but the library had only `hues` and `fade` to set any: nothing gave one colour to all a layout holds.
- Three vary entries, as data (`src/library/entries.ts`): `colour` (lightness, chroma, hue), `outline` (width and the stroke's colour) and `shadow` (amount, across, down). Added in a group's Layout view as any step; their knobs are values, linked as any other, so a motion on a layout's hue moves everything in it.
- Checked on an emulated iPhone 13: cells 2×2 of two squares, a circle and a triangle, `colour` added, all four take it.
- Not yet: a slot's own tiles show the kind's rest, not what was handed down; these are steps under Layout, not an Appearance view of the layout with a colour picker; motions and effects handed down by a layout are as they were (a template's motion plays what fills it, step 243; an effect on a group covers it whole).
### Step 281: a level's views as tabs under the trail, with the values they switch (the owner: "I'm not sure if I like the ribbon being so far away from the controls that interact with that tool"; "the fact that you have to go to the canvas to edit the properties, which are then in the drawer"; "I'm moving in favor to be underneath the breadcrumbs, because at least that shows that you're modifying your place in the hierarchy"; of `docs/mockups/views-by-values.html`, "Under the trail")

- How others do it, read from their own pages (Figma's UI3, Keynote on iPhone, Illustrator's contextual task bar, Balsamiq's selection toolbar, img.ly's mobile editor): the switch between groups of properties is on the panel it switches; what floats by the selection is actions on the thing. The views of steps 275 to 279 were on the canvas, and the values they opened in the drawer.
- The views are a row of tabs in the drawer, under the trail and over the list or the values (`views` after `head` in `web/ui/focus.ts`; `.canvas-views` in `web/index.html`), each its picture and its name, the one open underlined. The drawer is one size still, 48px taller for the row (`--drawer`). The view's tools are their own pill at the scene's foot again, with the eye beside it.
- "the drawer is very empty, and that would have been the perfect opportunity to present the handles on editing its properties": a level that holds nothing to list opens on its values, Transform first (`leaf` in `gathered`); its trail ends at the level, its tab says which view. "What am I adding?": the plus beside a shape in a path, which added a group of copies over the base, is an action in the column, Vary some copies; the row of the base and its groups shows once there is a group.
- "layers are on the same level as the tools themselves, and that seems a bit not intuitive, because the layering system is how we navigate": there is no Layer view. Its blend and opacity, with Clip, Mask and Group, are under Appearance (`layerPart`), and are the Appearance of a level that has no other (a group, a whole entity). The eye, the order and the bin are on its row in the list, as they were. Differs from the mockup, where Clip and Mask were on the row.
- "we can get rid of the history because history only makes sense for making expressions": no History view, for now; `web/ui/history.ts` is unused by the focus bar. States stays. "if we're going to have an all view, at least delineate and divide between the categories": All is each view's values under its name (`gatheredAll`, `.tiles-head`).
- Checked in a headless browser emulating a phone: a new scene, cells 2×2, a square in a slot, its tabs, All, back, Vary some copies; Garden. Not tried on a real phone.

### Step 282: several slots changed together: a size step, and a step's copies picked by touch (the owner: "if I'm working within a layout and I want all the circles or whatever components to be roughly the same size ... a multi-selection, select all, and then apply the transform"; "build that")

- A selection is a step with a selector, not an edit to each shape: it stays live, what is put in a slot later takes it, and what has its own value keeps it.
- Size was not handed down (a room's fit overrode it). Two vary entries, as data, for layouts that give rooms (`src/library/entries.ts`): `size` (the share of its room each takes) and `same size` (one size for all, whatever their rooms). They set `slot.w` and `slot.h`, as `oval` does.
- A copy touched on the scene while a step is open goes into or out of those it acts on (`stepTouched`, `web/ui/focus.ts`), kept as the step's `where` ("i == 0 or i == 3"); the first touch starts with that copy alone, the last one out and it acts on all again. The scene already rings the copies a step acts on.
- Checked on an emulated iPhone 13: cells 2×2, `size` added, on all four; slots 1 and 4 touched, only they shrink; both touched again, all four.
- Not yet: choosing several first and then what to do to them; a selection in a nested layout from the level above; a slot's own tiles showing what was handed down.
### Step 283: the list fills the drawer, and a level with no list goes aside with the finger too (the owner: "the hierarchy or the layering system isn't utilizing all the space. And there is a navigation quirk where if you're at the leaf level, it's not a smooth drag transition")

- The list's band was in its middle, so the first row began halfway down and what was over it was empty. The band is at the list's top (`band` in `scrubbed`, `.layer-band`): the row pointed at first, those after it under it, and the list as tall as the drawer has room for (`.layer-rows.scrub`).
- A level that shows values and no list (a shape, a view gone into) had only the drawer's swipe, which did nothing until the finger lifted. The drawer's body follows the finger there as the list does (`aside` in `web/ui/focus.ts`), less far where there is nowhere to go, goes off the way it was dragged past 24px, and what is next comes in from the other side.
- Checked in a headless browser emulating a phone: Garden, into wheel, flower and spoke, dragged back out and in again. Not tried on a real phone.

### Step 284: what is chosen in the scene with the rest dulled, and alone while its values are worked on (the owner: "when you select a component, every other component on the canvas is dulled out, and I like that as a default view. And the alone view can be something that is performed when you are editing the properties")

- Choosing a thing showed it alone, everything else gone, until In scene was pressed. Going through the list now shows it where it is, the rest of the scene behind it at a quarter of its light: the scene drawn whole, off screen, and laid under what is chosen as one picture (`createInset(stage, { dim })` in `web/render/inset.ts`, `drawBackdrop` in `web/main.ts`). What is dulled is still touched to choose it (`spots`).
- With a view of its values open (a tab: `FocusBar.viewing`) it is alone, as before. The switch says otherwise, Alone or In scene (the whole scene, nothing dulled), until something else is chosen (`scopeChoice`, `dulled` in `watchAlone`).
- The dulled picture is the scene as drawn without the scene's own effects on it, and a light (a glow, which adds) is dulled less to the eye than a body.
- Checked in a headless browser emulating a phone: Garden, the wheel's flower in the list (the sky dulled), Transform opened (alone), In scene (whole), a touch on the dulled sky (chosen). Not tried on a real phone.

### Step 285: a level goes aside and the next comes in as one move (the owner: "the swipe navigation isn't smooth. It springs then transitions rather then it swiping")

Between levels the drawer's body slid off for 180 ms, was drawn again, then slid in for 180 ms more, fading both ways: two moves with a stop between, and a jump of 8 px as the drag was told from a scroll.

- **One move** (`carriedOff` and `arrive` in `web/ui/layers-panel.ts`): let go, the level is kept as a picture of itself where the finger left it and sent the rest of the way off, while the next, drawn at once, comes in beside it from the other side, the two edge to edge, in 220 ms. The list's drag (`leave`), a touch on a row and the bar's own swipe (`web/ui/focus.ts`) all go this way.
- **Under the finger from where it began**: the 8 px that tell a drag across from a scroll are taken off, so the level does not jump as it starts; and it no longer fades as it goes.
- **Checked** in a headless browser as a phone, on Garden: dragged 120 px to the left on the list and let go, the level left sits at -100 px with the next at 266 px, edge to edge, and both arrive together; back out to the right the same. Not tried on a real phone. What is next is not shown beside the level while it is still held: it is drawn only once let go.

### Step 286: the drawer's three heights, the scene fitted to the room left (the owner: "when you move up the drawer, the canvas shrinks, and let's have another level of the drawer itself to be nearly full screen ... just enough to see the component scoped. And in this view, we can afford the more visual sliders and diagrams for each control in a list fashion"; "Build the three heights"; "The rich feature elements pop in making it jarring")

Mocked first in `docs/mockups/canvas-first.html`, with handles on the canvas by view, linking from a handle or a row, and a compact list after a design tool's inspector beside the visual one (the owner chose the visual one).

- **Three heights** (`web/ui/focus.ts`: `height`, `settle`; `web/index.html`: `body[data-drawer]`): low, the trail and the tabs alone (118 px); mid, as it was, its values as tiles; high, all but 150 px of the scene. A grip at the bar's top is dragged, the bar under the finger (`--drawer-live`), and comes to rest on the nearest, or the next the way it went; a touch on it steps through them. Kept on the device (`stimmy.drawer`). Only the focus bar's: Sounds and the other drawers keep the one size. On a phone upright only.
- **The scene fitted** to what room is left: `--drawer` is what the scene ends at already, so it is drawn again at each size as the bar moves.
- **At its highest, each value a control** (`rich`, `byValue`): the view's own rows, a slider, its number and its link each, one under another, scrolled; a colour one square and its strip (`colourAreas`); All the same under each view's name. What is chosen is shown as large as fits the room (`FocusBar.tall`, `aloneFrame`), with the scene's tools, the actions' column and the Alone switch put away.
- **Changed into, not at a stroke**: the tiles become the list as the bar passes halfway between the two heights, under the finger, fading up into place over 200 ms.
- **This changes a rule**: the drawer kept one size whatever was chosen. It still never changes by what is chosen, opened or added; it has three sizes the person picks between.
- **Checked** in a headless browser as a phone: Garden's spoke and a new scene's square, dragged to high (rows, the scene 150 px), to low (118 px, the scene 442 px), stepped by a touch, kept over a reload. Not tried on a real phone. Not built from the mockup: handles by view on the canvas, linking from a handle, a dial and a pad for turn and place, blend as a row of choices. A copy in a group is not shown alone at the highest, as it is not at mid.

### Step 287: the column of actions at the scene's edge retired (the owner: "We can retire the pill in the left of the canvas. It feels redundant now, or we can repurpose it"; asked, chose "Remove it and its actions")

- The column at the scene's left edge (`web/ui/canvas-actions.ts`, step 244) is no longer put in the page (`web/main.ts`). With it go what it alone opened: Change shape, Put inside, Duplicate, Vary some copies, Save as component and a group's Fill. They are still made (`actions` in `web/ui/focus.ts`) and have no place until given one; an empty room is still filled by its plus, and a layer removed, hidden and reordered in the list.
- Checked in a headless browser as a phone: no column on Garden or a new scene, the list, the tabs and the three heights as before.

### Step 288: each view's handles on the scene, and a dial, a pad and the blends in the list (the owner: "Build them with the transitions between heights")

What was still only in `docs/mockups/canvas-first.html`, built.

- **Handles by view.** The box round what is chosen shows the handles of the view open and no others (`handlesNow` in `web/main.ts`, from `FocusBar.view`): Transform its ↻ and ✛, Shape the kind's sides, corners and points, Appearance the drop of its colour; a view with nothing to hold (All, States, Slot) the outline alone. With no view open, or a driver in hand from the tray, all of them, as before. A tap on one still links what it changes (step 232).
- **They fade.** A change of view, or of the drawer to or from its highest, takes the handles there out in 100 ms and brings the next in over 160 ms, drawn frame by frame whether or not the scene runs: none appears or goes at once.
- **A dial and a pad.** In the list at the drawer's highest a turn has a dial over its row and a place a pad over its two (`web/ui/visual-controls.ts`). Each moves the number's own control (`heldIn`, `web/ui/number.ts`), so the field, the slider and the link beside it are as they were, and the drawer is not made again under the finger (`grab`). The dial snaps to eighths of a turn as the scene's ↻ does; the pad moves the dot from where it is, never jumping to the finger.
- **Blend as choices.** At the highest, Appearance shows the blend modes in a row, each in small, in place of the button that opened them over the scene.

Checked at phone size in a headless browser: the handles at each tab and mid-fade, the dial to 90, the pad, Multiply chosen. Not tried on a phone. Not built: a group's Layout and Played controls in the list, and the fill square on the scene.

### Step 289: a thing emptied is gone from the list (the owner: "That circle is removed and yet I can navigate to it and I get nothing to target")

The small circle is an entity the circle holds. Its disc removed, the entity stayed: a row in the circle's list, a level with an empty band, and nothing on the scene to touch. A scene's entities cannot be removed while it runs, so one held by another with no shape, no group and nothing under it is no longer listed (`holdsNothing`, `cardsUnder` in `web/main.ts`), and removing the last shape of one goes up to what holds it (`web/ui/focus.ts`). It is kept in the scene's data, so Undo brings it back, listed again at once. Checked at phone size in a headless browser on the Circle scene; not tried on a phone. Not built: removing an entity from the scene's data, and a bin on an entity's row.

### Step 290: the row before the one pointed at shows over the band (the owner: "The component tree broke. I can no longer navigate to the columns I have"; "I added this column to the root and yet it assigned it improperly")

Nothing was misplaced: a row added to the circle is listed first, in front of the disc, and with the disc in the band at the list's top the row had gone by above it, out of sight with no sign. Removing the disc brought it back to the band, which read as the tree changing. Past the first row the band is now 24 px lower and the row before shows over it (`PEEK`, `scrubbed` in `web/ui/layers-panel.ts`). Checked at phone size in a headless browser on Garden; not tried on a phone.

### Step 291: Add at the scene's top (the owner, asked "Do you want Add at the scene's top level too?": "Yes."; "Add always targets the selection is the issue")

Add was offered only inside a thing the scene holds, so what was added was always that thing's. At the scene's own level there is now ＋ Add beside ＋ Effect (`web/ui/focus.ts`). A scene's entities are fixed while it runs, so `addAtTop` (`web/main.ts`) keeps the scene with one more entity, an empty holder named `layer` in the middle, and opens it again on that holder with the library open (`SceneArriving.entity`). A built-in scene becomes the person's copy first, as with any edit. A holder left empty is not listed (`holdsNothing`, step 289) and is used again by the next Add. Checked at phone size in a headless browser on the Circle scene; not tried on a phone. The page is opened again, so Undo does not reach back past it. Not built: what is added at the top shown without its holder as a level between, and holders removed from the scene's data.

### Step 292: several copies picked first, then changed together (the owner: "multi select doesn't seem implemented")

- Step 282 had the step first and its copies touched after; this is the other way round, as the owner described it.
- A copy of a group pressed and held in the scene (450 ms, `web/main.ts`) is the first picked (`FocusBar.pick`); each touch after it puts another in or takes it out, the picked ringed, the trail naming them (`copy 1, 4`). The focus is `applying` with `only`, the copies' numbers.
- The drawer then offers what changes each copy (Turn and Vary; `applyStrip`'s `some`), and the one chosen is added as a step on those copies alone (`where: "i == 0 or i == 3"`), opened, its copies still changed by touch (`stepTouched`).
- Checked on an emulated iPhone 13: cells 2×2 of four shapes, the first held, the fourth touched, `size` chosen: those two shrink.
- Not yet: picked from the drawer's list; a value changed directly (a colour, a turn) with several picked, without a step chosen first; across nested layouts.
### Step 293: the row in the band lit, the rest dulled (the owner: "we didn't fold the feature of dimming the unselected components"; "Add the dimming")

Going through a level's list, the scene dulled what was outside the level, so everything the level held stayed bright whatever row was in the band. Now the row in the band is what is lit (`pointed` read in `watchAlone`, `web/main.ts`): a shape or a group by its components, a thing held by its entity (`aloneEntity`, `shownInScene`), the rest of the level dulled with everything else. So too at the top of a scene that is one entity, and from the moment the page opens, where before the whole scene showed bright until something was chosen. The switch still says otherwise until another level is gone to.

Inside a shape that holds others (the disc, with its halo and glow) the shape is what is worked on: it stays lit with what it holds, whatever row is in the band (the owner: "I can't edit the disc").

The dulled picture was upside down: a thing off the middle (the small circle) showed dulled a second time, mirrored below. It is turned over as it is laid on (`web/render/inset.ts`), which rights the canvas in small too.

Checked at phone size in a headless browser on Circle and Garden; not tried on a phone.

### Step 294: a shape that holds others is a group, its own shape a row in it (the owner: "A group shouldn't have a shape associated at its top level. So that disc would be then a group with the circle, halo, and glow"; "ensure we have properly controls surfaces for group components")

The disc held a halo and a glow, and its level listed those two with the disc's own Shape and Appearance as tabs over them: nothing in the list was the circle. Now such a level is a group (`web/ui/focus.ts`, the `part` level): its list is its own shape, named for its kind (`SHAPE_NAMES`, a disc a circle), then what it holds. The group's views are Transform (turn, scale, across, down: where all of it is), Appearance (opacity and blend of all of it, Clip, Mask, Group), States and All. The shape's row goes into a level of its own (`own` on a `part` focus) with Shape and Appearance (colour, stroke, shadow), no Transform and no blend, those being the group's. A touch on the scene goes to the group, and a second to its shape (`chooseTouched`). On the scene the group shows ↻ and ✛ and no others; the shape's handles are in its own level (`handlesNow`). One of no size that only holds others (Garden's wheel) lists no shape.

Nothing is changed in what a scene keeps: what is nested is still nested in the shape, so every scene and preset draws as before.

The first edit to a built-in scene made the copy and drew the drawer again under the finger, ending a drag at its first move: the drawer is drawn again once the drag is over (`ownCopy`, `web/main.ts`). At the highest, Appearance names its opacity.

Checked at phone size in a headless browser on Circle and Garden, the group's views at mid and at the highest, the dial dragged to 90; not tried on a phone. Not built: a shape with nothing nested is as it was, one level with all its views; the group lit by its row while dulled (it stays lit whole).

### Step 295: the tabs are the highlighted row's, and deselect gives the level's (the owner: "Tabs follow the highlighted row"; "when you deselect, you reference the component that you're in"; "For them to lose anything that's general to their status as a component doesn't make sense. We only add more controls for special types.")

- The tabs under the trail are those of the row in the band, and a tap on one opens that view of that row (`showRowViews` in `web/ui/focus.ts`). What a row's level shows is not kept in a table: the level is drawn aside, its views read, and what was there put back (`peeked`), so a row says exactly what its level will. Another entity's row is known by what it is (a whole entity's views are always the same).
- Deselect: a tap on the last crumb (where one is), or on the scene outside everything, lets go of the row in the band (`deselect`; `NONE` in `web/ui/layers-panel.ts`): no row is lit, the tabs are the level's own, and the whole level is lit in the scene. A second tap outside goes up a level, as before. Scrolling the list, or a touch on a row, brings one back to the band. A level still opens with its first row in the band.
- A whole entity (circle, small circle) has the general views too: Transform (its place, `SceneTree.position` and `move`) and All, beside Appearance and States; Inspector, the Scene drawer, is one more after them.
- Checked: a crawl of Garden, Circle, Kaleidoscope, Hum and Orbitals at phone size (`/tmp` script): at every level gone into, what the row said its views were is what the level shows (51 levels, none differing).
- Not built: the shape of a group itself (the circle in disc) has no Transform, opacity or blend of its own, since in the data it is the group; and what a layout holds (a flower's spoke) shows Shape or Layout and All only. Both need the owner's word on the data.

### Step 296: a shape that holds others is a real group in the data (the owner chose "Make it a real group in the data")

Step 294 showed a shape with others nested in it as a group, but in the data the shape was still the group: its place, opacity and blend were the group's, and the circle in it had none of its own. Now the two are two things.

- `apart` (`web/ui/layer-edits.ts`): the shape `disc` and what was nested in it become an unseen point, `disc group` (the `pivot` kind), with the shape's place (x, y, angle, scale), opacity and blend; in it the shape, at rest, and beside it what the shape held. What was anchored at the shape's edge still is, by a new field, `around` (`ComponentUse`, read by `layout` in `src/scene/entity.ts`): a halo beside the disc stays 24 px outside it however it grows. The order of layers is kept: the shape behind what it held.
- Nothing is renamed, so every link, expression and mapping on the shape's radius or colour is as it was. A shape whose place or opacity something moves by name (`separable` reads the definition as written), or that is clipped, a mask, or made by an arrangement, is left as it was, shown as in step 294: what moves its place must go on moving all it holds.
- When: as a scene is read (`allApart`, `web/main.ts`, built-in and the person's own; templates, spawned in pools, are left), and after every edit. Nothing is saved by it until the person changes something.
- In the drawer the group is called by the shape's name and the shape by what it is (`partLabel`: disc holds circle, halo, glow). The circle has Transform, Shape, Appearance with its own opacity and blend, States and All; moved by itself it leaves the halo and glow where they were. The group has Transform, Appearance, States and All, and on the scene ✛ and ↻ round all it holds (`boxNow`). A touch on the scene goes to the group first, then the circle (`chooseTouched`).
- Tests (`test/apart.test.ts`): laid out and stacked the same before and after, on the circle with its place set and on every entity of every built-in scene; the circle moved by itself leaves the halo at the group's centre, still at the circle's edge; one whose place is linked is left alone. Checked at phone size in a headless browser: Circle (circle moved alone, group dragged by ✛, circle removed and undone, kept over a reload), and the crawl of step 295 on seven scenes. Not tried on a phone.
- Not built: what a layout holds (a flower's spoke) still shows Shape or Layout and All only; a shape whose place is linked stays as in step 294; the group's corners do not scale it on the scene (its scale is in the drawer).

### Step 297: what a layout holds has the general views too (the owner: "For them to lose anything that's general to their status as a component doesn't make sense. We only add more controls for special types.")

A shape held by a layout's copies (a flower's spoke, the sky's star) showed Shape and All only. It now has Transform (turn, scale, across, down: its place in each copy, over where the layout puts it), Shape, Appearance (its colours and its opacity), States and All (`shapeSections` in `web/ui/components.ts`, the `held` level in `web/ui/focus.ts`). The engine already read a held shape's place and opacity (`shape` in `src/scene/arrange.ts`); only the drawer did not offer them. As with any of its values, changing one of a library shape's writes it out as a shape of its own.

Checked at phone size in a headless browser on Garden: the star of sky ×113 and the spoke of flower ×53 moved, turned and faded, kept over a reload; the crawl of step 295 on five scenes. Not tried on a phone.

### Step 298: the same for a layout held by another, and a held shape's place kept where its handles write it

Step 297 left three gaps. Looked at, only what a composition draws by itself (a slot of its template, not yet the person's) lacked anything: a shape the person placed in a layout already had its blend, Clip, Mask and Group under Appearance and ✛ and ↻ on the scene, since it has a control to link and drag by (`controlsOf`).

- A layout held by another that a template draws (a flower's petal) has Transform (its path's place on each copy), Layout, Appearance (its opacity), States and All (`placeRows`, `web/ui/components.ts`).
- Step 297 wrote a library shape's place among its properties, writing the shape out; the engine keeps it in the use's `path`, where the handles write it, so the tiles did not show what a drag had done. `placeRows` writes where `controlsOf` reads, and is used only for what has no control yet; what has one is edited as before (`transform`).
- A row with no views of its own (a slot nothing fills) leaves the level's views, so the tabs never go and nothing shifts.

Checked at phone size in a headless browser: in a new scene, a square in cells 2×2 dragged by ✛ and turned by ↻, its tiles following; on Garden, the star, the spoke and the petal moved, turned and faded, kept over a reload; the crawl on five scenes. Not tried on a phone. Not built: what a template draws has no blend and no handles on the scene until one of its values is changed (it then is the person's, with both); a line and a ring have no box to drag by (`box` in their kinds).

### Step 299: the Inspector's trail ends at the level, not at the value that was open (the owner: "I have an inspector on the scale, but I see things that a scale wouldn't aggregate")

Opened while a value was open, the Scene drawer's trail read circle › scale › Inspector, though what it shows is the whole component. Its trail is now the level's, then Inspector (`trail` in `web/ui/focus.ts`): the view and the value that were open are left out. Checked at phone size in a headless browser on Circle, with scale open. Whether the Inspector stays at all is the owner's to say.

### Step 300: a mockup of the phone's drawer with the Inspector retired (proposed, not built)

`docs/mockups/inspector-retired.html`: what only the Inspector does, each given a place. The Inspector tab goes; a Motions tab lists what moves the component, each a level of its own under the trail (what plays it › the expression › what it moves, its knobs, its mappings, Keep as expression); All gains the Moving and Changed filters, Find, a live trace on each row and the advanced values folded; Graph and Timeline open from Project. Open: where Keep as expression and Remove go, since operations are not buttons in the drawer.

### Step 301: what could move a value, under its row (the owner: "it makes more sense to have the expressions be co-located next to the link itself. It being in the canvas is a bit jarring")

- **The tray is under the row whose link is pressed**, one line that swipes, no longer over the scene (step 247 had put it there). The same strip goes under a link's amount, and in the Inspector under the lane armed last (`under` in `web/ui/tray.ts`, `strip` in `web/ui/link-rows.ts` and `web/ui/inspector.ts`). It keeps its place when the row is edited, and offers only what does something to that value.
- With the drawer at its highest, a list of values, a link opens in the list; it no longer goes to the value by itself. With the drawer at its lowest, asking for a link (a handle on the scene too) raises it to the middle.
- A driver picked up from History or States is named in the banner over the scene, with no strip.
- **A bug found on the way**: with the drawer left at its highest, the page did not start again ("Cannot access 'rowLinks' before initialization"): the drawer drew its list before the page had made what it reads. The list is now drawn once the page runs (`begun` in `web/ui/focus.ts`).

Checked: type check, 874 tests, build. On an emulated iPhone 13 at the three heights of the drawer, and at 1400 px: a value linked, searched for, edited with the strip open, its amount linked; a handle on the scene; the Inspector's folders and lanes; a state in hand; the page started with the drawer at each height. Not tried on a phone.

### Step 302: the drawer stays put under a pad or a dial (the owner: "the grid pad above is dragging the entire drawer around instead of locking in place")

- **What drags itself is not a swipe.** The drawer's swipe between levels (step 285) left out sliders, colours and grips by name, and the pad and the dial of step 288 were not in the list: the drawer went aside with the finger that moved the dot, and stayed there. A touch on anything that takes every way a finger goes (`touch-action: none`) is now left to it (`dragsItself`, `web/ui/focus.ts`), so the next such control needs no name added.
- **Checked** with touches in a headless browser as a phone: before, the pad and the dial moved the drawer 72 px and left it there; after, it does not move while the dot and the needle do; a swipe on a row still goes. Not tried on a real phone.
### Step 303: Add in a group of shapes (the owner: "There's no more add button")

A shape that holds others (the circle's disc, with its halo and glow) had no Add at its level: only the entity's and a layout's did. It has one now, beside the trail: what is added there is nested in the group (`into` on the focus bar's `adding`, the new arrangement's `parent`), listed with what the group holds, and opened. Checked at phone size in a headless browser on Circle: row ×2 added to disc, listed there, kept.

### Step 304: what is chosen fills the room over the drawer at its highest, its handles light (the owner: "the preview doesn't scale well in this instance"; "the handles themselves are bigger than the actual content ... maybe just dots. Or using edges instead")

A rectangle filling a row's slot was 27 px tall in the 150 px over the drawer at its highest, under handles larger than it.

- **The room.** The fit kept clear of the scene's tools and the Alone switch, which are put away at that height. It no longer does there (`compact`, `aloneFrame` in `web/main.ts`).
- **The shape's own size.** The fit measured a circle through a shape's corners, so a tall one was taken for wider and taller than it is. It is now the shape's box as turned (`boundsOf`, `web/ui/shape-box.ts`), an oval's its own. This is also what Fit and the small pictures go by.
- **Light handles at that height.** The box sits on the shape. Its edges are dragged themselves, anywhere along them, with a short mark at the middle; its corners are dots. A line, with no corners, has dots at its ends. Turn, move and colour are as they were, beside it.
- **A shape's own points** (each corner of a free polygon, each side's bend) are not on the scene there, nor at any height on a shape under 44 px across: they covered it. They are on the scene at the other heights, and their values in the list.
- **Checked**: type check, 875 tests, build; in a headless browser as a phone, a rectangle (110 px tall now), circle, line, triangle, wide oval and turned polygon in a row, an edge and a corner of each dragged; the Circle and Garden scenes, on its side and on a desktop too. Not tried on a real phone.
### Step 305: the Inspector retired on a phone, and a row's tab comes back to its list (the owner: "let's move forward with the inspector as drafted"; "When clicking states, it nests me in the child component")

After `docs/mockups/inspector-retired.html` (step 300). What only the Inspector did on a phone, each given a place in the focus bar:

- **Motions**, a view every level of an entity has, between Appearance and States: a card for each motion on what is chosen (all of the entity's at its own level), and one gone into is a level of its own under the trail (circle › Motions › pulse) with its chain, its knobs, Keep as expression and Remove (`motions` hook, `behaviourCard`; `showMotion`). A link's name on a value opens it there, no longer in the Scene drawer. The entity's mappings and + Mapping are under its motions; Learn is not offered there, since it outlines the Inspector's lanes: targets are picked on the card.
- **All** has the Inspector's filters over its values: All, Moving, Changed, each with its count, and Find (`filter`, `find`, the `changed` hook).
- **Graph and Timeline** open from the scene's menu at the top, under Debug, and close back to the scene (`debugFrom` in `web/ui/shell.ts`). There is no Project sheet on a phone, which the mockup drew.
- **The Inspector tab is gone** from an entity's views. The docked Scene panel on a larger screen is as it was.

And a fault of step 295: a tab pressed for the row in the band opened that view in the row's own level, and ‹ then went to that level's list, a level deeper than where the tab was pressed. ‹ (and the swipe) now goes back to the list the row is in, the row still in the band, from any of its views (`peek`); a value gone into still goes back to its view first.

Checked: type check, 874 tests, build. On an emulated iPhone 13: Circle's motions listed and pulse opened and left; All filtered to what moves and by name; Graph and Timeline opened from the menu and closed to the scene; every tab of the row in the band on Circle and Orbitals opened and ‹ back to the list; the crawl of every level's tabs on Circle. Not tried on a real phone. Not built: a + in Motions (a motion is still made from a value's link), a count on the tab, and the trace on each row of All beyond what its tiles show.

### Step 306: a level named for its one value says it once

A layout's count gone into, then its value, read row ×69 › Layout › how many › how many: the step's crumb and the value's had the same name. Where they do, the value adds no crumb (`same` in `byValue`, `web/ui/focus.ts`); ‹ goes to Layout. Checked at phone size in a headless browser on a row added to Circle.

### Step 307: counts are whole numbers (the owner: "for discrete properties, such as the number of columns provided by a template, it provides decimals ... It should just be natural numbers")

A count was rounded where it was used, but its control was any number's: columns, how many, sides and points showed decimals as they were dragged, and snapped after. A scale may now say it is a count (`whole`, `counted` in `web/ui/number.ts`): its field, thumb, ends and arrows go from one whole number to the next, a typed 7.6 is 8, and a phone gives digits alone. A library knob already said `whole`; a property's kind says it too now (`PropertyKind.whole`: a polygon's sides, a free shape's corners, a form's points, a voice's wave, a kaleidoscope's folds), and an expression's knob (a state's taps). Every panel that sets one reads it: the drawer, a template's knobs, the Inspector's lanes, the Graph and a mapping's ends.

Checked: type check, 878 tests, build. On an emulated iPhone 13: a grid's columns and how many and a polygon's corners dragged, typed as 7.6 and moved by an arrow key, whole all the way; a grid's gap still takes decimals. Not tried on a real phone.

Not counts, and left as they were: how far a motion moves a count (an amount), and a rose's petals, whose halves draw curves of their own.

### Step 308: a state gone into, with what it turns on (the owner: "There's no way to inspect state ... if I was to click into that state, I should see the behaviors associated with it. Or the expressions that are active")

- **Every state is listed.** States showed only those made with ＋ State. One inside another expression is there too: the circle's excited, in its swing (`statesIn`, `web/ui/states.ts`). An expression says which state it has inside (`state` on `ExpressionDefinition`: its node, the phase that is it, and what turns it in words), and one kept as the person's own still does.
- **A state is a level** (circle › States › excited), opened by its node or by the line under its diagram, which says what it turns on. In it, the diagram, then **While excited**: a row for each property it moves, each motion it plays or changes with the amount (`turnedOnBy`), and what the scene does on its events (a ring appears, the small circle gets a tap). Rows are lit while the state is on. One switched off says so.
- **A row opens its motion**, under the state in the trail, so ‹ comes back to it.
- **Tap here** plays the entity from the drawer, as a touch on the scene chooses in Edit: the state can be seen to turn.
- A state's name is changed in its level; in the list it is the way in. A motion on another component than the level's now opens too.

Not yet: a state inside another expression is set in its motion, not on its arrows; what a state sends is read, not edited.

Checked: type check, tests, build. On an emulated iPhone 13 and at 320 px: the circle's excited opened, turned on by steady taps and off by itself, its motion opened and back; a state added, renamed, linked to a scale, opened while on, removed. A state changing another motion is held by a test only. Not tried on a real phone.

### Step 309: the tabs scroll sideways where they do not fit (the owner: "We should start allowing scrolling"; "Notice the chips")

With seven tabs (a layout's: Transform, Layout, Played, Appearance, Motions, States, All) each was squeezed narrower than its name, and Appearance ran into Motions. A tab is now as wide as its name and the row scrolls (`.canvas-views > .level-action` in `web/index.html`); the view open is brought into the row (`inView` in `web/ui/focus.ts`). Fewer tabs still share the width. Checked at phone size in a headless browser: seven tabs 437 px in a 366 px row, none cut; five fill the row as before.

### Step 310: a sound made into a sequence (the owner: "any way of generating a sequence of events from a base asset"; "ensure that these are just presets to an overall system"; "Build as a start")

- **Sequence**, in the title bar of a sound (beside it, on a larger screen), opens an editor (`web/ui/sequencer.ts`, after the synthesizer's) of `docs/mockups/sequences.html`. Any sound, imported or made, is the source: the part of it that plays, its loud parts tamed if they are.
- **Phases** (`web/sources/phases.ts`): a sound's wind-up, attack and release are found from its loudness (`findPhases`), and their edges dragged on its wave. They are kept with it (`SoundRecord.phases`), and found again once its audio is replaced. A sound that starts at its attack has no wind-up: a block of steps then winds up the attack.
- **The system** (`web/sources/sequence.ts`): rows of blocks, each a phase in steps with six lanes; `stepsOf` turns one into steps, and the eleven presets are data it knows nothing of. No sequences of one's own as presets yet: a sound made is opened and kept under another name.
- **Kept as a sound** (`web/audio/sequence.ts` bakes it offline): with its recipe (`Made`, kind `sequence`), so Remake opens it again, and its marks from its own steps (`sequenceMarks`): a tap at each, as strong as it is, and a hold under a wind-up or a held tone. As a loop it lasts whole beats, its tail folded onto its start. It keeps to the project's tempo when it is baked. Its source deleted, it plays on but cannot be opened.

### Step 311: a shape's width and height, in pixels (the owner: "There's size and there's width, but size almost confers width. More traditional component system use width and height")

A shape had a size, from its centre to its edge or a corner, and a width that multiplied it: 0.44 beside 1. The owner chose width and height with a lock.

- **Width and height are the box's, in pixels**, as on the scene (`web/ui/measures.ts`): a square's are its sides, a glow's are where it has faded to a third, a halo's go from the edge it is anchored to. A line keeps its length, and its width is called thickness.
- **Locked together until told otherwise** (the tile after them): one set, the other follows, and a link on either moves both. Free, each is set and linked alone; a size that something moves keeps a row of its own beside them. A link on one side alone frees them. The lock is not kept when the page is loaded again.
- **The size stays one property in the engine**, so scenes kept, presets and links on a size are as they were, and one link grows a shape evenly. What is new is `tall`, beside `stretch`: a height alone, in the reach (`layout`), the box, and the row drawn (`partValues`). The shader is as it was.
- **A side dragged changes that side alone**, whatever the lock; a tap on the top or bottom handle links the height, where it linked the size.
- **An amount on either is in pixels** (`measuredLinks` in `web/ui/focus.ts`), and starts as a share of what it moves, as a scale's does.
- **Sizes in a layout's room**, two faults. A drag there wrote the size as drawn, which the room multiplied again (5 px at a corner made a circle five times as large): each copy now says what its room made it larger by (`fitted`), and an edit is divided by it. And a library shape written out in a room (given a colour) took its room's size whatever its own: it now keeps the values that fit (`fits`, `sizedAsBefore` in `src/scene/arrange.ts`), so half of them is half the room. Those written out before are as they were until they are changed.

Checked: type check, tests (6 new), build, bench (the step and the packing as before, within their noise). On an emulated iPhone 13: a tile's height typed, locked and free; a square in a row dragged by a corner and two sides, its height linked to a breath; Circle's halo, Light show and Garden opened. Not tried on a real phone.

Not yet: the second list under the docked Scene panel on a larger screen shows the size and, as "width ×" and "height ×", what multiplies it.

### Step 312: a voice on a shape, played by touch (the owner: "attach a voice to a shape"; "Build and ensure imported sounds work as fine"; "Ensure the component system allows adding and manipulation of voice")

Steps 1 to 4 of `docs/voices-plan.md`, after its mockup.

- **A voice is a component.** Added from a shape's or a group's **Voice** view (a sound chosen there is one added; None takes it away) or from Add, under Sounds, for the whole entity. It has a row in the list, a level of its own (Voice, Sound, Motions, States, All), a bin and undo, and is kept with the scene. It names what it is on (`plays.on`) and does not nest in it: that would make the shape a group. What it is on taken away, so is it.
- **What it plays is data** (`web/sources/voice.ts`): a sound, or a tone of its own; a block of the sequence system (step 310) for each of Rest, Touch, Hold and Let go; and what time held, across, up, speed and strength bend, by how much. The sixteen behaviours are entries of that and no more. The engine carries it and does not read it: it knows only `hears`, the inputs that make its entity listen.
- **Any sound the person has**, imported or made, by its phases, its trim, its gain from Even out and its tamed loud parts. Import in the view brings one in and gives it to the voice.
- **Steps are made 50 ms ahead on the audio's clock** (`web/audio/played.ts`), in nodes of their own rather than the player's 24, at most 40 at once.
- **Who plays it** (`web/voice-touch.ts`): in Play a finger, a pad zone or a loop plays the voice of the shape nearest where it lands, and stays with it; what says no place (a key, a sound's marks) plays them all. In Edit only the pad in its view does, and Rest is silent.
- **The shape moves by it through links like any other.** A voice gives its entity its loudness and its pitch now, in the tray beside the sounds. A new one comes with one, `voice moves`, on the scale of what it is on: changed, switched off or removed in Motions.
- **Its loudness, pitch, brightness, wobble, place, tempo and length** are properties, linked as any other.
- A phone lets a page sound only as a finger lifts, so the first tap after a load was lost. It is played as soon as sound is allowed.

Checked: type check, tests (14 new), build, bench. On an emulated iPhone 13 and a wide screen: all sixteen behaviours heard from an imported file (the level at the speakers read), two shapes each playing its own voice, the pad's zone, after a reload, on a first tap, linked, undone and removed. Not heard on a real phone.

Not yet: the bends as links in Motions; behaviours of one's own kept in the library; a step for each of a group's copies; blocks' lanes edited on a voice as in the sequence editor.

### Step 313: a bin on a row that is an entity (the owner: "A delete is missing")

A row that is an entity (the circle's small circle, a planet of Orbitals) had an eye and no bin: only shapes and groups did. It has one now. A scene's entities stay while it runs (step 289), so it is taken away by removing all it holds, and all that those under it hold, each as its own bin would (`rowsOf` in `web/ui/focus.ts`); one that holds nothing is not listed. Undo on the toast brings back the last thing removed from it. Checked at phone size in a headless browser: the small circle removed, kept over a reload, and undone; the sun removed from Orbitals. An entity's row still has no grip to reorder it.

### Step 314: a voice tried by gestures and by its parts, and assigned (the owner: "we need a way to preview the voice"; "It should just be an assignment"; "I was able to add 2 voices and I wasn't able to remove any of them")

- **Tries**, a bar always in view at the foot of the Voice view: Tap, Hold, Across, Up and Flick play a made touch (`GESTURES`, `web/sources/voice.ts`), then each part by itself, Rest, Touch, Held and Let go (`PART_GESTURES`, `slotAlone`). Pressed again, one stops. A behaviour or a sound chosen is heard at once, by the gesture last tried.
- **The shape is the pad.** While its Voice view is open a finger on it in the scene plays its voice, held, dragged or flicked, rather than choosing or dragging the shape (`playVoiceAt`, `web/main.ts`). The pad in the drawer stays, and shows where the touch is.
- **One voice on each thing, its sound a field**: None, Tone, the scene's sounds, the library's; with Import and a bin beside it. It was a row of chips with None the first, out of sight once a sound further along was chosen.
- **Why none could be removed**: Add put another voice on the whole scene each time, the view showed the first of them, and None took that one, leaving another just like it. Add now goes to the one there is. A scene kept with more loses them all by None, or one by one by their bins.
- **A voice is called by what it is on** (`circle voice`), and is kept with it: a shape made again brings a voice of its own and what it moves; put in a group or taken out, it keeps its voice, whose `on` names it by the way down to it (`row › circle`), so a shape in a layout can have one too; taken away, however, its voice goes (`strayVoices`, in `pruned`).

Checked: type check, tests (6 new), build. By real taps on an emulated iPhone 13 and on a wide screen: made, assigned, imported, removed by None, by the bin in the view, by its row's and from its own level, each undone, and read again after a reload; on a shape, on a whole scene and on two shapes in a row; and every try heard. Not heard on a real phone.

### Step 315: the drawer stays put where a drag has nowhere to go (the owner: "You should lock the drag for only when there is something next")

A sideways drag with no level that way (to the left at a leaf, with no view left to go back to; to the right at the top) still moved the drawer a third as far, which read as a move about to happen. It does not move now, in the drawer (`web/ui/focus.ts`) and in the list (`web/ui/layers-panel.ts`). Checked with touches in a headless browser as a phone: at a shape's values a drag to the left moves nothing, one to the right goes up, and one to the left then goes back in.

### Step 316: a voice that never falls silent, and holds that never select (the owner: "A component's voice will randomly stops playing. I notice it when using with imported sounds"; "holds produce a select event. Ensure that other gesture surfaces don't have this bug")

- **Why it fell silent**: at most forty steps sound together, and past that a new one was not made. A step cut off by the next touch was turned down but went on playing, unheard, to its own end; and one that rings out counts for as long as its sound lasts. On a short tone neither shows; on an import of 14 seconds, 21 to 31 of 70 quick touches were silent.
- **Now** (`web/audio/played.ts`): a step cut off is stopped, and past forty the oldest makes room, so what is played now is always heard. The count is by the clock, not by each step telling it ended, which audio made anew never does.
- A sound that could not be read is tried again after two seconds, where the voice stayed silent until the page was opened again; a tap while its sound is still being read is heard once it is. A voice's loudness, brightness and wobble are given to the audio only as they change, not every frame.
- **Holds** (`web/ui/surfaces.ts`): a phone's long press selects the nearest text that may be, however far off, and the sound field and the bends' sliders were such text. They are not any more, only fields that are typed in and the Console; and a touch on any surface that takes a finger's drag (`touch-action: none`) is refused to the browser, as the guides in the scene already did. The rows of the list and Mix's buttons, which live by the click, are left out, and have nothing to select.
- Tests: a hundred touches on a sound half a minute long, by three behaviours; the settings; a tap while reading; a second try (`test/played-voices.test.ts`).

### Step 317: what a layout gives each of its slots (the owner: "the parent provides properties for each slot, and it does that through formulas and expressions"; "using the ones like ease in, ease out"; "ensure it's generalizable to any layout, regardless of its configuration")

A bar visualizer from a row meant a rectangle put in each slot by hand, and nothing to say that their heights follow a curve. Design: `docs/mockups/slots-view.html`.

- **`gives`** on an arrangement, and on a composition's use (`src/scene/given.ts`): height, width, turn, scale, hue and opacity, each a number for every slot or a curve `along` a reading. The curves are the sound lanes' own, moved into the engine (`src/scene/curves.ts`; `web/sources/levels.ts` uses them).
- **A reading is worked out from where the slots are**, never from what laid them out: order, across, down, from the middle, every other, chance, from the touch. So a row, a column, cells, a ring, a spiral, a composition and a layout inside another all read alike. Across and down are offered only where they differ from the order.
- **Inherited, unless its own.** What a slot holds takes each value until it is made its own (`own`). A shape made higher or wider stands where it stood, by the edge it is aligned to, whatever moves it. A layout inside a slot has a room that much higher and wider, and its own `gives` come after.
- **Who and order are curves too**: `reach.strength` and `reach.delay`, over the same readings. A who and an order from the library still run, and are shown as the curves they come to.
- **Motions by slot**: a rack's `slots`, a formula, says which copies play it. A height or width a motion moves is what the curve gives at the motion's most (`fills`), so the curve is a ceiling.
- **The Slots view** (`web/ui/slots.ts`) replaced Played: a tile a value, its number or its picture over the slots; opened, a slider, or the readings and a lane with points and the six curves; motion by a rule (all, every other, ends). A held shape's inherited values are marked with the parent they are from, and switched to its own where they are opened.
- **On the scene**, height and width along the order draw their curve over the ends of what fills the slots, its points dragged there (`web/ui/slot-tops.ts`).
- **Filling**: an empty slot's choices ask every slot or that one, every slot first, and go on to Slots. A rectangle fills its room, standing on its foot in a row.
- The Vary steps these replace (oval, grow, swell, alternate, hues, fade) are no longer offered on a group; those a group has are kept.

Not yet: a look (height, hue ...) that follows the touch (built, step 318). A value follows one reading at a time.

Checked: type check, tests (20 new), build, the bench beside main's (the same nodes, times within its noise). On an emulated iPhone 13: a row, a column, cells, a ring, a spiral, a sunflower and a column in a row given curves; the curve dragged on the scene; a tap's wave across twelve bars; a value made the shape's own; every built-in scene run.

### Step 318: looks that follow the touch (step 317's gap; the owner: "Proceed")

- **From the touch is a reading for every value now**: height, width, turn, scale, hue and opacity, as delay and strength had it. As a touch lands each slot takes the curve's value by how near it is, and keeps it until the next (`src/scene/touched.ts`). Until one does, a layout is as if touched at its middle, so it looks like something at rest, and its pictures show that.
- **When a slot changes is the group's own delay and strength**, not a time of its own: the looks spread as the touch does. A value glides to its next in under a tenth of a second, so none jumps.
- **In any layout**: worked out from the copies' places, in the frame each layout is in, so one inside another's slot takes the touch where it is itself.
- A copy's value is its rest, plus how far off it the running scene says (`offBy`), read by the patch as an input; memory is the scene's (`Scene.leaning`). Nothing is added to an entity with no such curve.
- A curve never changed starts afresh along another reading: the most where it is touched, or in the middle, and falling away.
- The pad shows such a group's slots as a map, and in Edit a touch on the chosen group plays it.

Not yet: a finger dragged does not carry the looks with it (a touch is where it landed); and a layout in a slot made higher or wider by the touch has its copies moved apart, its rooms as they were.

Checked: type check, tests (8 new), build, bench (the same nodes). On an emulated iPhone 13: a row's height, hue and opacity by taps on the scene and on the pad, with a pulse on top; cells by scale and hue; a spiral.

### Step 319: example scenes, and the circle's beads (the owner: "with the recently built features, I want you to create some nice presets or scenes, example scenes that demonstrate voices, that demonstrate slots, that demonstrate the full expressiveness of the engine. Also rework the circle. That's orbital second circle doesn't really mean much.")

- **The circle** has lost its small circle. Round it are four beads instead: a tap lights the next (`along: "next"`), slowly fading, so the bar of four even beats that excites it is seen as it is counted. They keep outside the disc as it grows and shrinks, and turn with its swing while it is excited. Hum has them too. It has no voice, so that a person's own sounds are heard on it alone. The second circle lives on in `test/small.ts`, for the tests of what goes between entities.
- **Six scenes**, after Circle in the list, each a few dozen lines of data:

| Scene | Shows |
|---|---|
| Choir | a voice on each of six shapes, six behaviours of one tone; each shape moves by its own voice's loudness and pitch |
| Bars | a row as an instrument: height from the touch, hue across, a wave by delay and strength; Arp up and down a scale |
| Lotus | one breath read three times (`ago`) by three rings of petals and a hum; a hold closes them in turn; a state, gold after three seconds held |
| Quilt | a layout inside a layout, by turns with tiles; size, turn, hue and opacity all follow the touch |
| Flywheel | one motion that plays the rest: the speed of `drives` moves light, trails, bloom, colour, and how loud, high and fast the voice clicks |
| Ribbon | a drag heard by each of thirty beads a little later than the last, and a bowed voice |

- They are drawn for the room a phone leaves over the pad, about 390 by 360 px. `played` (`web/scenes/build.ts`) writes a voice as the editor does.
- A fault found: taking a component away kept motions left with nothing to move, if another motion used an expression of the same name (`isRead`, `web/ui/compose.ts`).
- Found, and left: a held shape's own `x` and `y` are multiplied by the scale its layout gives it, so a motion moves smaller copies less far; and a `mix` toward a hue is over what a layout gives, not to that hue.

Checked: type check, tests (7 new, each scene doing what it is there to show), build, bench. On an emulated iPhone 13: each scene tapped, held and dragged, its voice's level read at the speakers, and opened in Edit. Not tried on a real phone.

### 320. The pad keeps one layout

The owner: the pad in Play should be divided to include the effects in use, "so that we have a consistent surface and we don't shift layouts". Until now Roll's and Echo's settings came up over the scene as each was turned on (step 192), covering up to 98 px of it.

- The pad has three parts, each always in its place: the zones, the effects (a row for Roll and one for Echo: its button, then its settings), and the foot (Sound, Loop, Mix, Edit). Nothing appears, leaves or moves as an effect comes on or another zone is played (`.pad-fx`, `web/ui/looper.ts`).
- The rows are those of the zone in hand. A setting is lit when it is on, underlined when it is what the effect would come on with. Touched while the effect is off, it turns it on, so set.
- The pad's size is as it was, so the zones gave up the room: two rows of them show on a phone, and more than six things scroll. A row of zones is at least 48 px tall, from 64.
- Folded, the pad is still one row of buttons, Roll and Echo among them (at first they lay over each other in Safari, the owner's report: their widths are now said outright).
- On a phone on its side, the room kept at the pad's top for the settings goes to the zones.

Checked: type check, tests, build. In a headless browser, as an iPhone 13 upright and on its side and as a desktop: the pad's parts measured with nothing, Roll, and Roll and Echo on, the same each time; a setting, a tap and a hold on the effects. Four and eight zones by layout only. Not tried on a real phone.

### 321. Import goes back to the scene's sounds

The owner: back in Import "closes out the sound panel"; its name and ‹ should stay in view as it scrolls, and a swipe go back "the same way we navigate on the other drawers".

- The cause: opened from the pad (`+ Sound`), ‹ went back to Play, so the panel closed. It now goes to the scene's sounds, wherever Import was begun. A file imported from the pad still goes straight back to Play. Begun in a voice, ‹ still goes back to the voice, since that is how it is given what was brought (`Begun`, `web/ui/sounds.ts`).
- Import's name, ‹ and Import all stay at the top as the list scrolls.
- A swipe to the right goes up a level and one to the left back to the folder left, the list going aside with the finger. It is the focus bar's own swipe, taken out of it into `web/ui/swipe.ts` and used by both.

Checked: type check, tests, build. On an emulated iPhone 13: Import opened from the pad, scrolled, gone back by ‹ and by swipes both ways, a file imported from the pad, and the focus bar's own swipes. Not tried on a real phone.

### Step 322: a launcher (the owner: "a standard launcher ... to open up a preset project or create your own rather than landing straight into the app")

The app's own address, and its icon on a home screen, open a launcher (`web/ui/launcher.ts`) instead of the last scene:

- **Last opened**, one touch from where one was; **Your scenes**, New scene first, then the last changed first; **Presets**, the built-in scenes. New scene opens in Edit on its library, as before.
- **A card's picture** is the scene itself: run for a moment, touched once, drawn off the page as its card comes into view (`web/render/stills.ts`), so a preset or a scene of one's own that changes needs no picture kept.
- **What opens** is the address's to say (`web/start.ts`): `?scene=lotus` opens the scene, so a reload stays in it and a link still works; none, or one there is not, the launcher. Each is loaded only when it is what opens.
- **The way back**: ‹ in the top bar in Edit and in the scene's corner in Play. A scene deleted goes to the launcher too, where Undo is.

Not yet: renaming or deleting from a card (both are in the scene's menu; built in step 332); kits and one's own components in the launcher.

Checked: type check, tests, build. On an emulated iPhone 13 and at 1280 px: every still drawn, New scene, back, a scene of one's own opened, deleted and undone, a preset opened and left from Play, the browser's back, an address of no scene; the built site opened offline. Not tried on a real phone.

### Step 323: what shows while a scene opens (the owner: "there's no loading indicator when switching between screens")

The mockup `docs/mockups/loading.html`, built (`web/opening.ts`, `showOpening` in `web/index.html`):

- **From the launcher** a scene's picture grows from its card to where the scene will be, with a ring and "Opening Lotus" under it; the scene takes its place once its first frame is drawn. The scene's menu, New scene and the way back to the launcher show the same, with a picture where the launcher has drawn one this visit and the scene has not been edited since.
- **Across two pages.** Opening a scene loads the page again, so the page left shows it, hands it on, and the next draws it before any script of its own has arrived. The growing adds 0.24 s before the page is left; with Reduce Motion there is none. A reload, or the app started, shows the ring only if it takes over 0.4 s.
- **Slow:** after four seconds, "Still opening Lotus" and All scenes. **Not arrived, or stopped on an error:** "Lotus could not be opened", Try again and All scenes, over its picture dimmed (it was "stimmy could not start", and Open the circle).

Not as the mockup: a scene kept but damaged still opens the circle with a message and Delete it, as before.

Checked: type check, tests, build. On an emulated iPhone 13 and at 1280 px, with the app's script held back or refused: opened from the launcher and from the menu, slow, failed, New scene, back to the launcher and the browser's back. Not tried on a real phone.

### Step 324: example scenes for layers and for states

The owner: "several examples of layering and expressiveness through that", and "examples of complex state management too". Eight more scenes, each made to show one idea, and all of them touched, held and dragged.

| Scene | Shows |
|---|---|
| Eclipse | Multiply: three inks over a sun make every colour, and gathered by a hold, night; a flower in Difference is dark by day and lit by the eclipse |
| Dawn | Order, clipping and two washes (Soft light, Overlay): one landscape, night to day by a hold, its ridges sliding past each other |
| Lens | A mask and two filters: a kaleidoscope and a change of colour, only where a glass is |
| Moiré | A whole group blended once: two sets of rings in Difference |
| Lattice | Each copy blended with those before it: petals that cancel where they cross |
| Pebble | One machine of nine moods: the same touch does another thing in each |
| Locket | A sequence with a machine inside it that counts, wrong turns, and a way back |
| Seasons | Three machines side by side (season, weather, light), and what is seen where they meet |

- The machines are states written in the entity's `nodes`, which say only where they are; what a state looks like is a motion of its own, `whileIn` (`web/scenes/build.ts`), `eases` driven by `"mood=asleep"`. So states blend as they change, and each look is written once.
- The States view listed the library's `state` alone, so these machines were not in it (they are since step 326).
- A finger's hold lands as a tap first. A machine that tells them apart takes a tap as it is let go, unless a hold began then.
- A machine told by something that reads where it is must read where it was (`previous`).
- **A fault found:** a group with something blended first in it was blended over what it drew the frame before, on WebGL: three's `renderer.clear()` clears only the last box drawn in. Its pictures are now emptied by drawing nothing on them (`empties`, `web/render/layers.ts`).
- **Two smaller ones:** a part clipped to the very shape that holds it stopped the drawing when a scene was not first set apart (`allApart`), as the bench reads it; and a layout's `angle` knob counted as a length, so Reduce Motion let it turn half way rather than holding it still.

Checked: type check, tests (7 new, each machine walked through its states), build, bench. On an emulated iPhone 13: each scene's touches in screenshots, its sound's level, and opened in Edit. Not tried on a real phone.

### Step 325: the Voice view made compact (the owner: "make this view more compact and simplified"; "if I'm defining my hold phase, it should then propose a sequence"; "Proceed", on `docs/mockups/voice-simple.html`)

- **At rest** the view is its sound, its behaviour, a touch as one picture in four parts, and five gestures, each with what it bends under it. It fits the drawer at its middle height with nothing to scroll.
- **What is chosen from shows only for the part pressed**, a level of the trail (`VoiceAt`; the focus bar keeps it as it does a motion's or a state's). Pressing it is hearing it. A part proposes every sequence, those that suit it first (`proposed`), drawn on the sound chosen; the stretch it reads is touched or dragged on the sound's own wave, and one chosen by hand stays as sequences are tried. A gesture shows what it bends, by how much: the tries and the bends are one control, so a tap is now made twice, soft then hard, for strength to be heard.
- The sounds are a grid, None and Import among them, so the bin went. The view's own pad went too: the shape in the scene plays while the view is open.
- With the drawer lower than its highest, a part gone into hides the two fields, and a gesture, the sounds and the behaviours the picture too.

### Step 326: state machines in the States view

The states of Pebble, Locket and Seasons were not in States: it read an entity's racks, and these machines are written in its `nodes`.

- **A machine is a card** (`web/ui/machines.ts`, `web/ui/states.ts`): its name and all its states, the one it is in lit. A state pressed is a level, as excited is (step 308): what takes it on from there and to which state, each pressed to go to it, then what it turns on, lit while it is in it, each opening its motion.
- **What a state turns on** is found from what each motion reads, followed back through the nodes. One that asks for the state by name (`"mood=asleep"`) is on in it. One that reads the machine's value (Locket's rings, Seasons' wind) is on where it is given something that it is not given in every state: those nodes alone are run with the machine held in each state. The entity's own links are found the same way, and copies of a block say what they do once (`flake opacity`).
- The line of instructions in a state that turns on nothing is gone (step 191's rule).

Not yet: a machine is read, not edited; what takes a state on is called by its node's name ("landed", "loose"); a machine inside a repeat's copies would be a card each.

Checked: type check, tests (`test/machines.test.ts`), build. On an emulated iPhone 13, each of the three scenes: its machines listed, a state opened and reached by Tap here (a tap, a hold, three taps), its motion opened and back, and the next state gone to. Not tried on a real phone.

### Step 327: Vigil, a scene of three trials, and what particles lack (the owner: "use the current system and those possibility of states to model something like a spell card battle ... phases have elaborate backgrounds, tessellations, and particles"; "see where the gaps are in creating particle systems or particle pools")

`web/scenes/vigil.ts`, a preset, built with nothing new in the engine. After the form of a shooting game's boss fight; its shapes, colours and names are its own.

| Trial | Its sparks | Its ground |
|---|---|---|
| first | five orbs a volley, 15 volleys a second | hexagons, rippling |
| second | eight leaves, each volley mirroring the last | tumbling blocks |
| third | nine stars, quick and slow by turns, bending | triangles that turn on their hinges |

- **The pattern is one rule**: the turn from one volley to the next is itself a little more each time, so arms form, scatter and form again. It is added up a volley at a time, so it does not depend on when in a step one falls.
- **One machine** (`trial`) is the fight: its value is the time left in a trial, and in a break the ring filling again. Eight strikes or 26 seconds end one. A break is 2.4 seconds, and after the third it rests and starts again.
- **A volley is one instance** of a template, its sparks a ring whose radius grows: up to 324 sparks are 36 instances.
- A tap strikes, a hold slows what is thrown from then on (all that is in the air, since step 328), a drag leads the caster.
- Two entities, as what one throws is drawn just behind it: `ground` hears the touches and passes them on, `caster` throws. Routes keep them in step.
- **What it lacked** is in `docs/particles-plan.md`, with a proposal: an emitter as a layout whose copies have a time instead of a place, each value by age, as thrown, or following. Mockup to play with: `docs/mockups/emitter.html`. Not built.

Checked: type check, tests (2 new: the three trials by strikes and by time, and the rule of the turn), build, bench (its step 0.8 ms and its drawing 1.7 ms, the most of any scene here). On an emulated iPhone 13 and at 1400 px: played, struck through to the second trial, opened in Edit, and its card in the launcher; no page errors. Not tried on a real phone.

### Step 328: particles that follow and clear (the owner, on the proposal's first step: "yes, proceed")

A route's two new words, for today's pools (`docs/particles-plan.md`):

- **`follows`** on a spawn: of the values the event carries, those the instance goes on having as its spawner has them now, a step late as with all a route does. The rest it keeps as they were when it was thrown. So the choice is one word a value.
- **`clear`**: an event brings the live instances its entity spawned to their end, at once or `over` a while. Each is given `cleared`, 1 from then on, to go in its own way, and announces "ended" as ever. Another entity's instances of the same template stay.
- In Vigil a hold slows everything in the air (`flow`), added up in each volley so that slowing never draws one back, and a break sweeps the air clean in 0.6 seconds.
- The console, the Graph, the Inspector and the States view say when a route clears.

Checked: type check, tests (3 new, and Vigil's two widened), build, bench (Vigil's step and drawing cost what they did). On an emulated iPhone 13: held, let go, and struck to a break; no page errors.

### Step 329: expressions for what took many nodes, and Vigil made of them (the owner: "follows your finger as an expression"; "build these expressions and rework [Vigil] to use them and see how much easier it was to achieve the same output")

Five expressions, each data as the others are (`src/library/expressions/index.ts`), offered wherever a motion is linked:

- **follows finger**: goes to the finger with weight (`quick`, `bounce`), springs home when it lifts, stays where it was let go (`stays`), or flies on and turns back at an edge (`glide`, `edge`). It rests exactly.
- **looks at finger**: turns to face it, the short way round. Offered only on a turn. Each copy of a group faces it from where it is.
- **drifts**: moves about by itself, from no path at all to a circle or a figure of eight. Each copy of a group begins elsewhere on its way.
- **charges**: builds while held and bursts as far as it built; `charge` and `burst` can be linked alone.
- **leads**: breathes at the pace it is tapped, then slows to a calm breath over a minute.

What an expression can now say of itself, so nothing knows one by name: `place` (two outputs that are a place: linking across or down links both), `turns`, `each` (each copy plays its own), `measured` (a place it is given is from the middle of what it moves, not of the entity), and in `takes` one of the scene's inputs by name.

**Where a finger is** is an input of its own, `finger` with `fingerAcross` and `fingerUp`: heard by whatever follows it wherever the drag began, past the edge of what was touched (1 is 400 pixels), or beside everything. `dragAcross` and `dragUp` are as they were. A sound's drag gives it too. Scenes kept from before hear it.

**An input heard anywhere** (`anywhere` on an input's definition): a touch on one entity is heard by every one that listens.

**Vigil** goes with the finger by `follows finger` and slows time by `charges`, and hears taps and holds anywhere. Following, slowing and passing the ground's touches on took 20 nodes, 2 states, 4 links, 4 events, 6 parameters and 6 routes; now two motions, one node and `anywhere` on two inputs. The whole file: 127 nodes to 108, 16 routes to 10, 426 lines to 379. Played side by side with the old, the caster is never more than 2.3 pixels from where it was, and time slows within a step or two of when it did. The trials, the volleys and the backgrounds are as they were: no expression here is about those. Looks, drifts and leads have no part in it.

In a new scene, a shape that follows the finger is three touches: its across, the link, follows finger.

Checked: type check, tests (12 new in `test/finger.test.ts`), build, bench (Vigil's step costs the same within the noise). On an emulated iPhone 13: Vigil led and let go; a star in a new scene following and facing the finger, dragged on it and from beside it; no page errors.

### Step 330: Lens, Eclipse and Moiré led by follows finger

Each had two motions for a drag, one for each side of a place (`eases` of `dragAcross` and of `dragUp`); now one, `follows finger` (`LED` in `web/scenes/build.ts`). It is played by the drag that begins on them, not by a finger anywhere, so they are led only from themselves and no farther than before. Played beside the old with the same drag, each stays within 6 pixels of where it was, of 109 to 200 pixels gone, and comes to rest at the same place.

Checked: type check, tests, build; each dragged and let go on an emulated iPhone 13, with no page errors.

### Step 331: a long list scrolls to its last row (the owner: "when looking at Vigil, I can't scroll down after a certain point. Like light, I can't select it")

The list under the band counts its rows as 44 px each (`high` in `scrubbed`, `web/ui/layers-panel.ts`), but each was 45, a line under it left there unseen. The list fell behind by a pixel a row: in Vigil's seat, 45 rows, a whole row by the end, so the band stood on shock when light was the one pointed at, and nothing brought light up to it. The rows of a scrubbed list have no line now, so they are the 44 px they are counted as.

Checked: type check, tests, build; on an emulated iPhone in Vigil's seat, scrolled to its end: light at 648 px with the band at 604 before, both at 604 after, and a tap on light opening it. Not tried on a real phone.

### Step 332: one's own scenes managed from the launcher (the owner: "we should be able to delete and edit scenes from the homepage")

Each card under Your scenes has a ⋯ beside its name (`own` in `web/ui/launcher.ts`):

- **Edit** opens the scene in Edit, whatever mode the app was last in; a touch on the card still opens it in that mode.
- **Rename** types the name where it is shown: Enter or a touch elsewhere keeps it, Escape leaves it.
- **Delete** takes the card away at once, and Last opened if it was that one, with Undo in a line that stays at the top as the page scrolls. Undo is there until another scene is deleted or the page is left.

The presets have no ⋯: they cannot be deleted, and one edited is kept as a scene of one's own already.

Checked: type check, tests, build. On an emulated iPhone 13: renamed by Enter and left by Escape, deleted, undone, deleted and reloaded, the menu closed by a touch elsewhere, Edit from Play; the menu at 1280 px; no page errors. Not tried on a real phone.

### Step 333: back to the launcher without loading the page again

The owner: "opening scenes when exiting out a scene always loads ... are we showing loading indicators for the merriment of it?" Profiled (built site, an emulated iPhone 13 with the processor slowed 4x and 100 ms to the server): going back took about 1.0 s, of which building the launcher was 50 ms; the rest was loading the page again and the indicator's own fade. The built-in scenes are 190 KB in all.

Now (`web/behind.ts`) the launcher is laid over the scene, in the same page, with no indicator:

- **The scene is held as it was:** nothing steps, draws or sounds, and what was pressed is let go of. Its card, or the browser's back, goes on from there, loops included. It is no longer a fresh start: a reload is.
- **The address** says which shows, as when they were two pages.
- **Presets' stills** are drawn once a page (`web/ui/launcher.ts`); one's own scenes are read and drawn again each time, as they may have been edited. A still's GPU context is now given back when done with (`web/render/stills.ts`).
- **Its card** (step 332): renamed there, it goes on under its new name; deleted there, it is gone for the browser's back too, and goes on if that is undone.
- **Still another page:** a different scene, one deleted from its own menu, Edit on a card, and a scene opened from its launcher for the first time. A new version of the app arrives with the next of these, not on going back.

By the same measure going back takes about 0.1 s and the same scene again about 0.07 s, to the second frame after the touch.

Not yet: opening a different scene in the same page, which needs the editor to swap its scene.

Checked: type check, tests, build. On an emulated iPhone 13: out of Hum and in again with its sound stopped and on again, the clock still while away, twenty times over with no GPU context left behind, the browser's back and forward, another scene, a new scene, one deleted and undone; no page errors. Not tried on a real phone.

### Step 334: states as one diagram that reads any value, through selectors (the owner: "build the state diagram")

The owner wanted simple rules that create complex interactions, with states as the vehicle: state diagrams and transitions, an inspector for each transition, transitions that read inputs and current values rather than events, and selectors that resolve to a component whose values can be read. Built as `docs/mockups/group-states.html` showed; the model, its limits and its cost are in `docs/states-plan.md`.

- **The engine** (`src/scene/chart.ts`): `charts` in a definition, compiled to nodes there were before (group nodes, comparisons, sums, delays), so no new primitive. States one inside another, a group's and each copy's own; arrows read any property, input, memory, state, time or value of the chart, of this copy, its group, the previous, next, nearest, others or all copies, now or up to two seconds ago. Each arrow takes its own time, and what states move crosses over at that pace.
- **The States view** (`web/ui/state-chart.ts`): the diagram drawn on by dragging, a pad for each copy, an arrow's last ten seconds with its line and the states under it, one picker for whose value and which, and what each state moves and fills. ＋ State there now starts a diagram; states made before stay as cards under it.
- **Kept whole** (`web/ui/chart-edits.ts`): a shape renamed is renamed in the charts, and one removed takes its states and what others read of it.
- Not done: see the end of `docs/states-plan.md`. The main ones are a selector for the biggest, a curve per arrow, and a chart kept by Save as component.

Checked: type check, tests (`test/chart.test.ts`, `test/chart-edits.test.ts`), build, bench; on an emulated phone (390 by 780 and 320 by 568) a diagram made from nothing by dragging, an arrow read, its line dragged and looked back on, a size moved and moved by the nearest one's, undo; and in Play one tap sent through a row of seven as a wave that dies out. Not tried on a real phone.

### Step 335: radial designs: a turn that goes round, and a sine over the slots (the owner: "I'm not able to really clearly achieve a radial design")

On a ring, a slot's turn stopped at half a circle either way, no reading closed on itself, so the last ray and the first came to the same angle, and no curve repeated. Added: the reading `around` (`src/scene/given.ts`), the curve `wave` (`src/scene/curves.ts`), a turn's range past one turn, with tilt and times round under its lane (`web/ui/slots.ts`), a stroke's length and thickness given by its slot, and the composition `sunburst` (`src/library/entries.ts`). See `docs/slots-plan.md`.

The owner: that it took so long means there is a lack of elegant expression. The engine has formulas; the Slots view offers only readings and curves from a list. A slot's value as a formula of its index is proposed next.

Checked: type check, tests (`test/sunburst.test.ts`), build, and on an emulated phone (390 by 780 and 320 by 568) a ring of lines turned outward, tilted to a pinwheel, their lengths waved, and a sunburst added.

### Step 336: a first state is one state (the owner: "I have no idea how they got there, what they mean, and how to make them")

＋ State on a thing with none dropped in two, calm and excited, with an arrow each way, and nothing said where they came from. It now adds one state with nothing joined to it, opened to be named (`addState`, `web/ui/state-chart.ts`); `FIRST` is gone. The owner: ready-made machines such as idle to excited are useful, chosen on purpose and then changed, never the default; those are next, as data.

Checked: type check, tests, build, and on an emulated phone (390 by 780) a row's first state added: one state, no arrows, its name in the field.

### Step 337: machines ready made (the owner: "recipes or like state machines that are just out of the box, that are customizable and configurable ... but that shouldn't be the default")

Six, as data (`RECIPES`, `web/ui/chart-edits.ts`), each a useful structure by what it models: **Excite** (idle, excited at a tap, back once left: energy), **Toggle** (off and on, a tap each way), **Hold** (held for as long as it is pressed), **Charge** (idle, charging while held, released, settled: anticipation and follow-through), **Cycle** (three, a tap the next) and **Sleep** (awake at a tap, drowsy and then asleep as it is left). A recipe is its states in order and its arrows, reading `tap` and `hold`; `chartOf` writes it for what the scene calls those, inside one state on a group so each copy has its own, and `recipeFits` leaves out one whose input the scene lacks. They are chips beside ＋ State while the diagram is empty (the coordinator's choice, easily moved to Add); one chosen is a diagram like any other. A new one is an entry in `RECIPES`.

Checked: type check, tests (`test/chart.test.ts`: each does what it is called; `test/chart-edits.test.ts`), build, and on an emulated phone (390 by 780 and 320 by 568) the chips in one row that scrolls, Charge and Sleep made on a row of seven, a held pad taking its copy to charging. Not built: recipes of one's own, and the parts they are made of offered singly (a timed return, a counter).

### Step 338: the diagram arrives, and a state says what leads from it (the owner: "the viewer bugged out. Also there's no way to inspect each state for what they define")

- **The diagram stopped half way.** Its view and its states glide to where they are going as the page draws, and the page rests once its scene has settled: with a state closed again while nothing moved, the diagram stayed where it had got to, cut off at an edge. It now goes on by itself until it has arrived (`arrived`, `web/ui/state-chart.ts`), and is drawn once it is shown whether the scene runs or not.
- **A touch whose end never came** (taken by the system) left the board deaf to the next: it is over when its capture is lost or another begins (`dropAll`).
- **A state opened** (a tap on it) showed its name alone when it moved nothing. It lists what leads from it and to it too, each row opening its arrow.

Checked: type check, tests, build, and on an emulated phone (402 by 874) a state opened and closed with the scene settled, the view back to the whole diagram within a quarter of a unit.

### Step 339: machines put together, and kept (the owner: "Ensure there's composability. Model a complex system by chaining these primitive states together, and then we should have the ability to save our state machines")

- **A machine added to a diagram that has states** goes beside what is there (`joined`, `web/ui/chart-edits.ts`): its states, arrows and values get ids of their own, what it read of itself reads those, and a name taken gets a number. The two are joined by an arrow drawn from one to the other, or one is dragged inside a state of the other, as any state is. On a group each is a state that holds its own, so an arrow between two machines is the group's and what is inside each copy's.
- **＋ Machine**, beside ＋ State once there are states, shows the machines in place of the pads, with × to go back; with none yet they are there from the start.
- **Save** keeps the diagram as a machine of one's own, on the device (`web/kept-machines.ts`, `stimmy.machines`), named by its one outer state or its first and how many more (`calledOf`). It is offered with the others, in every scene, with a bin to forget it. Used on another thing it reads only what every thing has: inputs, what is remembered of them, the time and itself (`portable`).

Checked: type check, tests (`test/chart-edits.test.ts`), build, and on an emulated phone (390 by 780 and 320 by 568) Sleep, then Toggle beside it, saved, used again and forgotten. Not built: what a kept machine's states move is not kept with it; a kept machine renamed; an arrow's words can run past its box.

### Step 340: a state as a view of the component (the owner: "all they are is just a description of the properties while that state is active. So in a way, we have to afford the same UI that we have for editing components")

Built from `docs/mockups/state-view.html` and `docs/mockups/nested-states.html`, the first iteration.

- **A state pressed is a view.** Pressing a state in the diagram puts the drawer in it: a band over the trail in the state's colour, with the states beside it as chips, Try and × (`web/ui/state-band.ts`). The component's own views (Transform, Shape, Appearance, All) then show the values as they are in that state, and a value changed there is that state's: `lensed` and `unlensed` in `web/ui/state-lens.ts` turn the edit into the state's `follows` motion (made if it had none, removed once it says nothing), the thing's own value left as it was. Inside a group's state, a state of the copies says the difference from it, so the deepest state open takes the edit.
- **The scene is held in it.** While the view is open the entity runs with its chart starting in that state and no arrows (`heldIn`); what is kept, saved and undone is the thing as it is (`rebuild` in `web/main.ts`). Try runs it as kept and a touch on the scene plays it where it lands, the handles gone.
- **Scoped.** The view is of where it was opened: anywhere in the group it stays, and gone from there (another thing, the scene's top, Play) it is left (`checkHold`).
- **Nesting.** ＋ State pressed from something a group holds, while one of the group's states is open, adds the state inside that one (`in`), the copies' own while the group is in it.
- **The numbered pads are gone.** Try and the scene replace them.

A handle dragged on the scene in a state's view shapes what the state says too (`keptOf`, `dragBox`). A shape from the library, a group of one, has its values as its own (`ownKnobs`): the first cut left them out as a group's copies, so a state's view changed the shape itself (found by an audit, fixed the same day). Not yet: the larger screens' Inspector writes the thing's own value, not the state's; a single thing's nested shapes have no states of their own inside its state; two states that both move one value still add.

Checked: type check, 1079 tests, build; at 390×780, 320×568 and 402×874 a group's `on` state given a width of 60 keeps the copies' own 36 and reads 60 in `on`, 36 in `off` and after leaving; a state added from a copy lands inside the group's state; undo and redo keep the view; Try toggles the copy touched.

### Step 341: a sound brought in without leaving Play (the owner: "tapping sounds exits the play session")

- The cause: ＋ Sound on the pad, and an empty pad's two cards, switched to Edit to show the Sounds panel, so loops faded out; and since step 321 ‹ in Import left one there.
- **Import stands over the pad** (`overPad`, `web/ui/shell.ts`), a sheet where the pad is: the mode stays Play, the scene keeps its place, and loops keep looping. The synthesizer, which covers the screen, opens over Play as it is.
- ‹ from Import's folders, a swipe back, Escape, or a file brought in goes back to the pad. Begun in Edit, ‹ still goes to the scene's sounds (step 321).

Checked: type check, 1079 tests, build; at 390×664, 320×568, 750×342 and 1400×900 with a loop playing: a folder and a file brought in from the pad, ‹ and Escape, the loop still on its zone and the mode never leaving Play; on the phone a sound made in the synthesizer; Import from Edit going back to the scene's sounds. Not tried on a real phone.

### Step 342: a value as a formula (the owner: "They should just be emergent from a set of properties that we offer to any component"; "Let's build this and iterate from that")

- **Any value of a shape that a group's copies hold is a number or a formula** (`docs/mockups/formula-values.html`). The engine already worked a formula out a copy at a time; now it reads words, `index` (from 0), `count` and `position` (how far round or along, 0 to 1; it was `around` in the mockup, which the owner could not place), the shape's other values by name (`width`, or the kind's rest where none is written) and functions of one's own. One that reads itself, or a name not there, is refused with the reason (`ownFormula`, `COPY_WORDS`, `controlWritten` in `src/scene/arrange.ts`).
- **Functions of one's own** are the group's, data on its arrangement (`functions`), written `gap(r) = 2 * r * tan(pi / count)` and written out where they are called (`readFunction`, `withOwn` in `src/scene/formula.ts`); one may call another, never itself. `tri`, `saw` and `pulse` join `wave` as curves over turns.
- **ƒ on the value's own view** (then `web/ui/formula-view.ts`, `web/ui/expression-view.ts` since step 365; its edits, pure, `web/ui/formula-edits.ts`): the field in place of the slider, known names drawn as chips (backspace takes one whole: a press selects it, the next removes it), suggestions under the field as a name is typed, return finishes, keys for everything known there (a key leaves the formula whole: it multiplies what is before it, a function comes filled, its first place selected), a graph of what each copy gets, ƒ+ to keep what is written as a function, and the group's functions as rows. What is typed is tidied (`tidied`: a keyboard's odd spaces, spaces inside brackets, × ÷ and long dashes), so a space never makes a formula unreadable. A formula that cannot be read leaves the scene as it was and says why.
- A formula's tile shows it, and while its view is open the scene shows every copy, not one alone (`asFormula`).
- Not built: formulas on a single shape or on a group's own values (nothing there to read yet), selectors in formulas (`previous.length`), functions kept in the library across scenes, and a taper for a line (a `free` shape's corners can be formulas, by hand).

Checked: type check, 1088 tests, build, bench; at 390×780 and 320×568 on a ring of 16 lines: ƒ, a suggestion taken, a trailing space, return, ƒ+, a function typed and used, a name not known, the tile, and back to a number.

### Step 343: formulas on one shape and on a layout's knobs; the designs among the layouts (the owner: "Let's remove compositions too. From the add tool"; "Those should have been layouts. As in pre-filled templates that already will shape their fills to fit that design. You just have to slot in the shapes that you want")

- **Compositions is no longer a section of Add.** Sunflower, sunburst, mandala and the rest are listed under **Layouts**, in the scene's Add and in a slot's: each was already a layout with slots that fit what is put in them (step 241), so one added shows its slot (`ray`) with its ＋ to fill. Their definitions are unchanged; Put inside still names them Compositions.
- **ƒ on one shape's values** (a library shape or one written out): arithmetic, the functions, the shape's other values, and nothing of copies, for it is not one. `index` there is refused as not known. The graph is one number, `= 30`.
- **ƒ on a layout's knobs** (a ring's radius, its start): every copy works the knob out for itself, so `20 + 6 * index` on a radius is a spiral. A knob may now call the group's functions and read the layout's other knobs (`knobVals` in `src/scene/arrange.ts`; one that reads itself is refused). A knob written as a formula is no property of the group's path (nothing can drive it), so the editor finds it as it would a number (`numbered` in `web/ui/formula-edits.ts`).
- `FormulaAt` says which of the three it is (`context`: copies, layout, one) and which words are there (`words`); keys, suggestions and ƒ+ follow from that.
- Not built: a group's place, turn, scale and opacity as formulas (no copy reads them; nested groups reading their parent's index is the case for it), and a circle's ƒ is in the engine's size (its radius) while its row shows width in pixels.

Checked: type check, 1090 tests, build; at 390×780: a circle's size as `15 * sqrt(4)`, `index` refused there, a ring's radius as a spiral and by `tri(position * 4) + start`, return and the value's view kept, Add's Layouts with the designs, sunburst added and its slot gone into.

### Step 344: selectors in a formula, `previous` and `next` (the owner: "Ensure that the selector expressions also are validated against what they reference")

- **`previous.length` is the value the copy before has, as it is written there**: its number, or its formula worked out for that copy; `next` the one after. The first's previous is the last, round and round, in every layout (a row's ends giving their own value, as proposed, is not built). `neighbour` in `shape`, `NEIGHBOUR` and `NEIGHBOURS` in `src/scene/arrange.ts`.
- **Accepted only where there is something to read**, with the reason where not: a shape that is not one of several copies ("not one of several copies"), a value the kind does not have ("a line has no radius"), and a value that itself reads a neighbour, since neither could be worked out first.
- **Offered only there too** (`namesAt`, `of: "selector"`): to a shape among several copies, for the shape's other values, never its place (the layout gives that) and never to one shape or a layout's knob. One key each (`previous.length`, `next.length`), the rest found by typing; a chip of its own colour.
- As written, not as it moves: a neighbour's value while something drives it is not read (live selectors next). `parent`, `first`, `last` and `nearest` are not built.

Checked: type check, tests, build; at 390×780 on a ring of 16: `2 + previous.length / 8` from a suggestion, its chip, and the two refusals.

### Step 345: a simpler States view, and a state as the whole thing in it (the owner: "Build all of it"; "there's really no sense of editing the entire composition"; "how and where state transitions happen is not clear"; conditions "seemed very hard-coded and not expressible for any arbitrary condition"; primitives "shouldn't be first class")

- **A state pressed opens the whole thing in that state**: its list or its first values, held in it, for a component, a group and the whole entity (whose band used to be left at once). What the state says is marked in its colour on rows, tabs and values, with Reset by the value; the States tab has no values in it.
- **One header row** (`web/ui/state-band.ts`): the band stands in place of the trail, with ‹, Try and ⋯. ＋ and ⋯ of the view are in the header too.
- **Transitions are lines between two states** (`wayOf`, `web/ui/state-chart.ts`), what takes them written on them, filling as that nears and flashing as they are taken. Rows at the usual height, the diagram pulled up.
- **A condition is a value, a side and a number**, on one row: any property in the entity, a colour's three, any chart's states and values, time, every input and all that is remembered. Picked from groups or found by name. Counted as people count (`countedOf`, `web/ui/chart-edits.ts`).
- Ready made machines are behind a fold. A state can be duplicated (`withCopied`). On a larger screen States has the whole side panel.
- A formula (step 342) stays one when a state changes the value (`unlensed`); in a state the value is a number.
- Not built: one value against another, a separate entity's values, an arrow from any state.

Checked: type check, 1096 tests, build; on an emulated phone at 402×874 and 320×640, and at 1280×800: a circle, two shapes with states of the whole, a sunflower of 300; a condition on scale typed, a second with any; a value changed in a state and reset; Try. Picking from 300 copies went from 2 s to under 0.2 s. Not tried on a real phone.

### Step 346: a neighbour read as it moves

- **`previous.length` follows the neighbour while the scene runs**, where something moves that value on the copies: a link on the shape for every copy, a group's, or a step's move. It is then the neighbour's own property, read a step late (`{ ref: "ring 3 bar.length" }`, a `Live`; `beside` in `Env` names the copy), so whatever moves the neighbour is in it: its link, its delay, its group. A formula round it (`2 + previous.length / 10`) is nodes for the part that moves, as any live formula (step 196).
- Nothing moving it, it stays a number worked out once, and no node or link is made.
- Not read live: a link the person made to one copy alone, and copies of a group whose `along` is shifted (`on`), which read as written. A value that itself reads a neighbour is still refused, live or not, so a change is not yet passed down a row from copy to copy.

Checked: type check, 1093 tests (a ring of four, length linked to a level, width reading it plainly and inside a formula), build. Engine only: nothing in the editor changed.

### Step 347: the older scenes made again (the owner: "revamp some of the older scenes to use our current implementations ... to see how much more polished and developed they could be with the current feature set")

Made in place, under the same names, so what was kept of one's own from them stays as it was. Each now has a voice played by touch, a drag that does something, and a touch that travels.

- **Circle.** The disc has light and shade clipped to it, and a corona of 36 petals behind it: a tap goes round them from where it lands, a drag leads it, and four even beats open it. Its data is still only data (`web/entities/circle.ts`). **Hum** inherits all of it; its petals show how loud it is.
- **Mandala.** Seven rings that breathe one after another (`ago`); a hold rounds its petals into circles, a drag twists the rings against each other.
- **Garden.** Five flowers, each an entity with a state of its own: a bud until tapped, awake about nine seconds. A sky with a clipped crescent, hills and fireflies.
- **Particles.** A fountain, fireworks where the tap lands, a shell let go by a hold, trails and bloom on the scene.
- **Orbitals.** Worlds with day and night (a clipped disc set off from the sun), rings, moons and a belt; a drag tips the whole system.
- **Light show.** A ball of clipped mirrors and beams that add (Screen); it takes up the beat. A build-up throbs twice a second: a faster strobe, tried first, was over the three flashes a second that can harm.
- **Tessellation.** One entity of 91 tiles rather than a repeated one: a tiling that goes between stars, hexagons and triangles by the numbers its copies share.
- **Ripples.** Lilies that rock as the rings reach them, and a koi made of thirty discs, each where the first was a little earlier.
- **Kaleidoscope** and **Comets**, a lighter hand: more for the folds to work on, bloom, a shoal and stars, and a drag.

What it cost: a step takes up to about 1.4 ms on the container for Garden, Orbitals and Tessellation, near Vigil's 1.0 (they were at 0.1), most of it motions played once for each copy because each hears the touch at its own time. A motion with a detector in it (`opens`, 151 nodes) is worth keeping off copies.

What they showed is missing: `clip` is to the layer beneath and not to a shape by name, a layout's values cannot be a formula of a turning place, and rings of a pond still do not interfere.

The circle, the garden and the tiles as they were are kept for the tests that hold the engine by them (`test/circle.ts`, `test/wheel.ts`, `test/field.ts`). The comparison with the reference step runs fewer steps over a patch of thousands of nodes, which repeats the same few for each copy.

Checked: type check, tests, build; each scene at rest, tapped, held, dragged and tapped in time, and opened in Edit, on an emulated iPhone 13. Not tried on a real phone, where the frame rate of the heaviest is still to be seen.

### Step 348: six radial scenes written as formulas (the owner: "There were supposed to be scenes added to show the expressive power of the functions feature")

`web/scenes/radial.ts`: the designs of `docs/mockups/formula-values.html` as scenes to play, after Circle in the launcher. Each is one shape held by a group (Rose, two groups of a line and a bead), its values formulas of `index`, `count` and `position`. The mockup's tapered line is a `free` shape here, its corners written as formulas.

| Scene | Its formulas | Played |
|---|---|---|
| Sunburst | length, thickness, lightness and hue all by `wave(position * 8)` | a tap leaps from where it lands; a hold runs the wave faster |
| Tapered | `gap(r) = 2 * r * tan(pi / count)` cuts each blade to fit, long and short by `wave(index / 2)` | a tap and they trade places; a hold and they go on trading |
| Iris | blades hung from a ring, each at `position * 360 + 200` | a hold closes them, a tap blinks round, a drag turns them |
| Rose | `petal(x, k) = abs(cos(k * x * pi))`, a rose of five and one of eight | a hold opens one through the other; a tap lights the beads; a drag turns them |
| Shell | each `index * golden` round and `3 * pow(1.044, index)` out | it grows for ever; a hold sends it back; a tap lights it from there |
| Saw blade | teeth `tri(position * 6)` high, their roots `gap(72)` wide | a hold pushes it, and it coasts |

- **A design that moves while its shapes stay** (`flows`): moving a group `along` makes `index` and `position` go on, so every formula that reads them is worked out as the scene runs; the group turned back by as much keeps each copy where it is. So Sunburst's wave goes round still rays, and Shell's seeds go straight out. Nothing new in the engine.
- **A function's name was drawn over the rest of the formula** in the ƒ field: a chip for one of one's own took the style of the list of functions below (both `fx-own`). The list is `fx-functions` now.
- Found, and left: a formula cannot read what a motion moves on its own shape, nor a number of the scene's own, so nothing can yet play how many petals a rose has.

Checked: type check, 1121 tests (`test/radial.test.ts`: each design as its formulas say, at rest and played), build. On an emulated iPhone 13: each scene at rest, tapped and held, and in Edit a value of Sunburst, Rose and Shell opened as its formula. A step costs under 0.6 ms for the largest, Rose; Vigil is 0.9 in the same run. Not tried on a real phone.

### Step 349: formulas in a row's own measure, on a place, and `parent`

- **Put inside lists the designs under Layouts**, as Add does (step 343): no Compositions heading is left.
- **A formula is typed in the measure its row shows.** A circle's row is its width in pixels over a radius in the engine: `40 * 2` typed there is kept as `(40 * 2) / 2`, and read back as it was typed (`keptAs`, `shownAs` in `web/ui/formula-edits.ts`; the row's measure and name handed on by `measured` in `Ui`). The field is named as the row is, `width =`, and the graph is in pixels.
- **A group's place, turn, scale and opacity, and one shape's, take a formula** of the group's count and its other numbers. No copy reads a place, so it is kept as the number it gives, the formula beside it (`path.formulas`, `{ is, gave }`), and worked out again after every edit (`settled`): more copies, and `-10 * count` follows. Dragged on the scene, the number no longer what the formula gave, it is a number again.
- **`parent.index`, `parent.count`, `parent.position`**: a shape in a group that is itself one of several copies (a ring of rings) reads which copy its group is (`PARENT_WORDS`, over the `parent.i` the engine had). ƒ is offered on such nested shapes now, the graph across every copy of every copy; at the top `parent.index` is refused as not known.
- A change passed from copy to copy is not a chain of neighbours reading each other (it would feed back on itself, a step a copy, with no time to set): it is the delay a layout gives each slot and the wave from the finger (steps 208 and 317), as the owner first put it, an event spread over area and time.
- Not built: `nearest`, `first` and `last`; a place's keys are the engine's names (`y`, `angle`) beside rows named down and turn; a nested group's own place reading its parent's index.

Checked: type check, tests, build; at 390×780: a circle's width as `40 * 2`, a ring's across as `-10 * count` following its count to 12, and a ring of rings' dots by `4 + 3 * parent.index + index`.

### Step 350: the drawer laid out by its height, and Add in columns (the owner: "a mock-up of using vertical columns instead of horizontal columns. So that way I have access to all of the shapes or components in view without having to scroll down"; "the height of the drawer determines the layout. For the standard height, we can use chips. For the collapsed view, we can show something like the toolbar"; "Build")

Mockups: `docs/mockups/add-columns.html`, `docs/mockups/drawer-heights.html`. On an upright phone only; larger screens and a phone on its side keep their layout.

- **Low, a toolbar**: a level's views, its values, its motions, its states and what it holds are each one row of pictures that scrolls sideways (`lowered`, `web/ui/focus.ts`). A value pressed opens there, in the same row.
- **Usual, chips**: a view's values are chips that wrap, each with its picture and its number (`valueIcon`, `web/ui/icons.ts`). A plain number opens under them, and its chip pressed again closes it. One with a motion, a formula or given by a layout still opens on a page of its own.
- **High**: each value as a control, as before.
- **Add in columns** (`web/ui/add-columns.ts`): layouts, shapes, paths, sounds and one's own side by side, the rows sized so that all of it is in view where it fits; at low, a kind at a time. Every entry's picture is worked out from what the entry makes (`pictureLines`), not drawn by hand.
- The layout changes as the grip is dragged, not only when it is let go. A view with no row of its own (Voice, Slots, a motion's settings, a formula) raises a low drawer to its usual height.
- Kept: the list of what a level holds stays the list gone through by scrolling, with its eye, bin and grip, at the usual height and the highest. A state's view at low is as it was. Blend, Clip, Mask and Group are not in the low toolbar.

Checked: type check, tests, build; on an emulated phone at 402×778, 390×664 and 320×568, every view at the three heights, and at 1400×900 and 750×342. At 320×568 Add scrolls a little when the drawer is at its highest. Not tried on a real phone.

### Five textures made the long way (before step 358; made again in step 364), and how far the look goes (the owner: "some scenes with abstract geometries that feel wavy, synthetic, lots of curves, lines, harshness, interweaving and blending in a way that kind of models like living texture. And see to what extent that sort of aesthetic is achievable with our expression system")

`web/scenes/textures.ts`, after Saw blade in the launcher. Each fills the screen, has no middle, and is one or two shapes repeated, their values formulas of where the copy is. Nothing in the engine or the renderer was changed.

| Scene | Its formulas | Played |
|---|---|---|
| Current | black and white bands; every edge is one `line(x, v)`, a wave folded by a wave, read where two pieces meet so they meet | a tap sends waves along the bands from where it lands; a hold deepens the folds and splits off a red edge; a finger parts them |
| Pelt | hairs that lie by `lie()`, a wave bent by a wave; hue and sheen read the hair's own `angle` | a tap turns them over in a ring; a hold bristles and warms them; a finger combs them |
| Tissue | six-cornered cells whose corners go by `goesX`, `goesY` of the corner's place, so cells share their walls | a tap swells it like a lens; a hold rounds the cells and lights their cores; the cores look to the finger |
| Loom | cords bent by `sags` and `lifts`, over and under by `(column + row) % 2` | a tap plucks them; a hold draws them thin; a finger snags them |
| Fault | pleats that slip in slabs, `hash(floor(time))`; shards in a group whose blend is difference | a tap jolts it; a hold grinds the pleats through each other; a finger shears and flattens them |

Held, a step here (the container, one scene a run, the mean of three), beside two scenes there were:

| | Step, ms | Handing to the drawing, ms | Shapes | Draws | Times the visible screen is painted |
|---|---|---|---|---|---|
| Vigil | 1.00 | 2.6 | 393 | 1 | 5 |
| Orbitals | 1.22 | 2.2 | 488 | 27 | 3 |
| Current | 1.00 | 2.3 | 162 (81 at rest) | 1 | 21 |
| Pelt | 1.07 | 1.1 | 360 | 1 | 16 |
| Tissue | 1.09 | 1.9 | 160 | 1 | 3 |
| Loom | 1.16 | 2.0 | 252 | 1 | 6 |
| Fault | 0.76 | 1.8 | 152 | 3 | 14 |

**What the system does well** (tried): fields of waves bent by waves, over hundreds of copies; shapes that share an edge, by reading one function at the same place; a value that reads the shape's own, as sheen does angle; where and how long ago a tap was, in any formula; stripes, hard edges and inversion. A part of a formula that only a column or a row reads is worked out once for it.

**By a workaround:**

- **A formula cannot read a clock, a motion, or a number of the scene's own** (`src/scene/arrange.ts`). Every one these need, eight or ten a scene, is a step `colour` whose hue a motion plays, handed on by `set` under a name. It costs little, and nobody would find it. A second group needs its own again.
- **There is no curve to draw** (`src/library/components.ts`: `line` is straight). Bands and cords are chains of `free` shapes with arcs for sides. That is 100 or so numbers a piece, most of them still, and most of what the step costs.
- **Over and under** is every crossing twice, a layer for each (`where`). What is over is settled when the scene is made: no cord can go from under to over.
- **Where a touch is** comes as a share of how far the scene reaches, which moves as the scene does. A disc nobody sees, 440 out, holds it still.

**What it could not do** (the first two met while making these, the rest read in the code):

- **One flat colour a shape**: no gradient, and nothing across or along a shape. A cord lit by a tap lights in blocks, and Loom's fibres, tried as thin shapes laid over, looked like staples and went.
- **Long thin shapes are painted as squares** (`web/render/draw.ts`), so bands and hairs paint the screen 16 to 21 times over. This is the most likely thing to be slow on a real phone.
- **Nothing bends or feeds back the whole picture** (`src/library/effects.ts`: adjust, kaleidoscope, trails, bloom): no displacement, grain, or reaction and diffusion.
- **Shapes do not melt together**, and there is no noise but `hash`, which jumps; smooth scatter is made of sines.
- **A hold does not say where it is** (`web/vocabulary.ts`), so only a tap and a drag answer in place.

**What would open the look most**, in order: numbers of the scene's own in a formula (small); a ribbon, a stroke along points or a formula, painted no wider than it is (medium to large; it would replace the chains and most of their cost); a colour along or across a shape (medium); a displacement effect on the whole picture (medium); still numbers of a shape left out of the step (medium); `noise(x, y)` and a hold's place (small).

Checked: type check, 1163 tests (`test/textures.test.ts`), build, bench. On an emulated iPhone 13: each scene in Play and opened in Edit with no errors; each at rest, tapped, held and dragged, drawn frame by frame from the same engine and renderer. Flashing, over four seconds of taps and a drag: at most 8% of the screen (Current) changes light and back more than three times in a second, and the light of the whole moves by under 5% from one fifteenth of a second to the next. With the pad folded away, Pelt, Tissue and Loom leave a dark edge above and below. Not tried on a real phone.
### Step 351: a scene's picture in the middle while it opens (the owner: "Preview open. Weird when loading.")

The picture that stands for a scene while it opens (step 323) was put where the scene before had been drawn. Play moves a scene aside to keep what is chosen in it in view, so after one with something chosen off to a side, the next one's picture stood off to that side, cut by the screen's edge. It now goes to the middle of the scene's room (`keepSceneAt` in `web/main.ts`), and an open sound's preview, framed its own way, is no longer kept as that place.

Not yet: a scene that itself opens moved aside still has its picture in the middle, and moves as it arrives.

Checked: type check, tests, build. On an emulated iPhone 13, from a scene of one's own with its shape 160 px right of the middle, opening Orbitals in Play with its script held back: the picture's middle at 96 of 390 px before, 195 after; the same from Edit, in the middle.

### Step 352: a camera for scenes, and Garden's goes to the flower touched (the owner: "when I click the orange flower, it actually zoomed in on it, like in a videographic way. And I'm curious to what extent we should implement something like a camera"; "Proceed. Build as drafted.")

What was seen was an accident: the view kept the chosen entity within it, a rule of the editor's that held in Play too, so a touch on the orange or the white flower moved the whole scene some 150 px in one frame as the flower opened.

- **Nothing chosen or touched moves the view any more**: it is the middle of what shows (`sceneOrigin`; `keptIn` is gone).
- **`camera`**, an effect of the whole scene, added with ＋ Effect: across, down, zoom, turn and mix, moved by motions and states as any value is (docs/effects-plan.md, "The camera"; `web/render/view.ts`).
- **`goes to touch`**, a motion: to what is touched, softly, and home once left alone. It is how a camera is played when it is added, and is offered for shapes too. What there is to go to is found in `web/found.ts`.
- **Garden**: the view eases to the flower touched, half as near again, and comes home after nine seconds, or as something too large to go to is touched.
- **Trails keep their place in the scene** as the view moves, where a moved view used to wipe them.
- Reduce Motion: the view is still.
- A scene of one thing has its camera in the strip ＋ Effect opens, first, as it has no list of the whole scene to add to.
- Not built: depth, cuts, a second camera, 3D.

Checked: type check, tests (`test/view.test.ts`), build. On an emulated iPhone 13: Garden's orange and pink flowers tapped, one flower to the next, and with Reduce Motion; Comets and Lens with a camera moving and turned; the camera's knobs in Edit, and one added to Pebble and played. Garden at rest at 1280 px. Not tried on a real phone.

### Step 353: a drag that keeps its frames (the owner: "investigate the orbital, I'm getting performance drops"; "use it as a case study for seeing where our rendering pipeline is weak"; "Also tesselation has frame rate issues when being dragged")

- While something was touched, the page laid out the whole entity up to three times an engine step to know what the finger was on. It is laid out **once a frame, for all that ask** (`web/surfaces.ts`), and `layout` keeps the names it reads (`layingOf`, `src/scene/entity.ts`).
- **A plain shape clipped inside another is drawn straight onto it**, with no picture of its own and no copy (`insideOf`, `isPlainInside`, `web/render/draw.ts`). The same picture in every scene.
- A frame of a drag in Orbitals: 55 ms of the page's work to 9, and in Tessellation 31 to 9, in the container. The scene is as it was. The rest of what it showed, ranked, is in `docs/performance-plan.md`, Case study.

Checked: type check, tests, build, bench; the pictures of the 16 built-in scenes that blend or clip, before and after, pixel by pixel; a drag in four scenes on an emulated iPhone 13. Not measured on a real phone.

### Step 354: a layout's handle that shows the copy under it (the owner: "one of the circles in the fill being dark, despite it not even being selected or having any modifications to it")

- The dark circle was the handle of the ring's radius (step 179): a dark disc as large as the copy it sat on, with no name when the group itself is chosen. It is now **small and white, as the box's handles are**, with the copy showing round it, for every layout's knobs. What a finger finds is as large as it was, and in an opened step a little larger.

Checked: type check, tests, build; a ring of 12 circles on an emulated iPhone 13, before and after, and its radius dragged.

### Step 355: the launcher's missing pictures (the owner: "Also vigil and some other scenes have no thumbnail")

Circle, Flywheel, Vigil, Light show, Hum and Mandala had no picture on their cards where the page draws by WebGPU, as an iPhone's Safari can. A picture of layers is emptied by drawing nothing on it (`empties` in `web/render/layers.ts`), by a bare `THREE.Camera`, which three cannot make ready for WebGPU: the first time threw, and a still makes its layers anew for each scene, so any that began by emptying one had none. The scene itself lost only a frame. The camera is now an orthographic one. One's own scenes are drawn the same way, so those with such layers were missing theirs too.

The checks before this ran on WebGL alone. Headless Chromium draws by WebGPU with `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan --use-angle=vulkan --use-vulkan=swiftshader --disable-vulkan-surface`.

Checked: type check, tests (`test/layers-first-draw.test.ts`, which fails with the old camera), build. On an emulated iPhone 13 by WebGPU: the stills of 26 of the 32 presets were made before, all 32 after; Vigil opened with no page error. That browser shows any WebGPU canvas as black, so the six were looked at by reading back the picture of layers itself. Not tried on a real phone.

### Step 356: a loading picture fills the scene's room (the owner: "The thumbnail previews when you're loading up a scene are sometimes inconsistent in size and how they fill the preview window. So just scale it to fill")

The picture shown while a scene opens was as large as the scene would be: 400 of its pixels across, which on a tall phone left black above and below in Play, and in Edit, where the scene is drawn smaller, all round. It is now never smaller than the room the scene has, cut to that room, with no fade but at its foot (`placeOf` in `web/opening.ts`). As the scene takes its place it settles to the scene's own size, over the same 0.28 s; with Reduce Motion it only fades.

Checked: type check, tests, build. On an emulated iPhone at 393 by 852 and by 664, in Play and in Edit, Orbitals opened from the launcher with its script held back.

### Step 357: fewer pictures for blends (next in the case study of step 353)

- Blended scenes make a picture only for what needs one: groups that cover whole are drawn straight on, a blended shape by itself is met with the copy of what is beneath it, layers side by side share a picture, and what follows one another is one pass (`flatOf`, `isSimple`, `web/render/layers.ts`; `meeting`, `Laid.sole`, `web/render/draw.ts`). Light show 51 passes a frame to 6, Orbitals 21 to 6, Mandala 66 to 44.
- The blends themselves are as they were: worked out as the screen holds colours, which the graphics chip cannot do by itself. The case study said it could; it is put right.

Checked: type check, tests, build; the pictures of 16 built-in scenes before and after, pixel by pixel, straight and turned, on WebGL and WebGPU. Not measured on a real phone.

### Step 358: three living textures, made simply (the owner: "abstract geometries that feel wavy, synthetic, lots of curves, lines, harshness, interweaving and blending ... like living texture. And see to what extent that sort of aesthetic is achievable with our expression system"; "I'm aiming for simplicity and ease of achievement, not complexity")

`web/scenes/simple-textures.ts`, after Saw blade in the launcher. Each is a layout or a formula, one shape and steps and motions of the library; no functions of its own and nothing new in the engine.

| Scene | Made of | Played |
|---|---|---|
| Fur | 238 stretched circles: Grid, Jitter, Sway; turn, hue and lightness by `wave(position * 3)` and `wave(index * 0.382)` | a tap turns them over from where it lands, a hold bristles, a drag leans them |
| Lace | two groups of 48 forms: Grid, Sway, Pulse; one laid over the other as Difference, half a cell off; no formulas | a tap spins them, a hold swells them through each other, a drag slides one over the other |
| Warp | 24 seven-pointed forms, `21 * (count - index)` large, light by `index % 2`; Sway | a tap twists outward, a hold sharpens, a drag leads the middle |

- **What makes them live is one step: Sway with a ripple.** Each copy rocks a little after the one before, and a pattern becomes a texture.
- **Five more were made first by the longer way**, on `claude/project-thread-oakvep`: Current, Pelt, Tissue, Loom and Fault, whose copies share a field of waves, about 390 lines with 6 to 11 numbers each passed through a colour's hue because a formula cannot read a clock, a motion or a number of the scene's own. They go further (cords truly over and under, cells that keep their shared walls) and nobody would make them in Edit.
- **What would bring that within reach**, in order: a formula reading a number of the scene's own; a ribbon shape with a curve; colour along a shape; a displacement effect on the whole picture; `noise(x, y)`.
- **Tried and dropped**: sheets of long straight lines. A line glows, so forty of them are a haze; and a long thin shape is painted as a square as wide as it is long, a whole screen each. Warp has 24 forms and not 34 for the same reason.

Checked: type check, tests (`test/simple-textures.test.ts`), build, bench (a step 0.9 to 1.1 ms for Fur, 0.3 to 0.4 for Lace, 0.1 to 0.2 for Warp; Vigil 1.0 to 1.1 in the same runs); on an emulated iPhone 13, each at rest, tapped, held, dragged and opened in Edit, no page errors. Not tried on a real phone. The voices were not listened to.

### Step 359: a new sound from parts marked anywhere, templates with slots (the owner: "I didn't know what I was editing. I didn't know what wind-up, release, attack, referred to. And how the presets shape the output"; "its wind up, attack, and release aren't naturally in order in the waveform itself"; "the presets might have to be thought of as templates where you can slot in what you want"; "Build it")

The sequence editor (step 310) made again, from the mockup `docs/mockups/sound-parts.html` (made before the slots and Plays, which are only in the app).

- **Two sounds, named.** The original is above and the new sound below, with a ribbon from each piece up to the stretch it reads. A piece is named for what it does (Rise, Repeat, Melody), in the colour of what it plays. The panel shows only what is chosen, a level at a time: the templates, a slot, a part, a piece, and its six lanes under Fine tune.
- **Parts, not phases** (`web/sources/parts.ts`): a sound's build-ups, hits and tails (wind-up, attack and release until now) are stretches of it marked anywhere, up to nine, in any order, several of a kind, over one another or with gaps. They are found from its loudness at first (`findPhases`), then dragged out on the wave, slid, their ends moved, called something else, copied or deleted. They are kept with the sound (`SoundRecord.parts`) and in a sequence's recipe; phases kept before are read as parts (`partsFrom`, `checkRecipe`). Voices read them too (`stretchOf`, `web/sources/voice.ts`).
- **Templates with slots.** A preset asks for kinds of part, and each kind is a slot filled with any part or all of the sound (`Sequence.slots`, `sourcesOf`). Another template keeps them filled. A slot not filled plays the parts of its kind in turn. One piece may have a part of its own (`Block.part`), picked under Plays or on the wave.
- **Moves** (`web/sources/moves.ts`): what a piece does, by name, with the two or three controls that matter for it. A block with no name is named by its lanes (`moveOf`), so the presets are the data they were. "As it is" is now In order, Arp is Melody and Euclid is Rhythm.

Checked: type check, tests (`test/sequence.test.ts`), build. On an emulated iPhone 13, a spliced sample imported: its found parts deleted and three marked by dragging, out of order; Remix with its Hit slot filled with the tail, then Stutter, then Remix again; a piece's part, controls, lanes and tools; undo and redo; kept, and still there after a reload. A sequence kept with phases opened with its parts. Also a phone on its side and a 1280 px window. A voice given a sound whose parts are out of order picks from them where they are. Not tried on a real phone. Not built: parts of other sounds in one sequence.

### Step 360: a formula reads the scene as it runs (the owner: "Investigate whether we lack a feature or is just complicated design work"; "Proceed with 2 and 3. And 1")

The five detailed textures (step 358) each passed 9 to 11 numbers through a colour's hue, because a formula could read nothing that moves but a neighbour.

- **Ten words**, read in any formula of a shape or a layout's knob: `time` in seconds; `hold`, 0 to 1, eased; `tap.ago` in seconds (60 before any), `tap.x`, `tap.y`; `finger.on`, `finger.x`, `finger.y`; and of a copy, `tap.far` and `finger.far`, how far it is from them. Pixels, in the group's own frame, wherever the group is moved, turned or scaled.
- **What they are is data**: nodes in `src/library/senses.ts` (`Registry.senses`), brought in by `src/scene/senses.ts` only for the words a group reads, so a scene that reads none costs nothing and still rests.
- **`x` and `y` of what a copy holds are where its layout put it**, which nothing could read before.
- **A tap tells where it landed in pixels** (`tapAcross`, `tapUp`, the word's `spot`), as a finger does: `hitAcross` is a share of a reach that moves as the scene does.
- **Offered only where they apply** (`scene` in `FormulaAt`, keys of their own colour): not to a place, worked out once, nor to a layout that gives rooms; `far` only among copies. The graph is as at rest.
- In a group within a group, a place is in the outer group's frame.

Checked: type check, tests (`test/senses.test.ts`), and in Edit on an emulated iPhone 13, a size written with `hold` and `time`.

### Step 361: ready-made pieces for textures ("Proceed with 2 and 3")

What the five detailed textures had in common, each now one step in the library, written with step 360's words (`src/library/entries.ts`):

- **Motions**: `flow` (copies turned along slow waves that bend one another, as hair does), `billow` (carried by them, as cloth is), `tap push` and `finger push` (parted from the touch, or drawn in), `tap turn` (a ring that goes out from a tap, turning what it passes) and `slip` (slabs that jump sideways, each at its own time).
- **A vary**: `sheen`, each copy lit by the way it lies, as silk is.
- **They read where a copy is as the steps before left it**, so they stack in any order: a grid, `flow`, `sheen` is a coat of fur with a light passing over it.
- **An entry's words are found as a shape's are**: `senses.ts` looks through the entries a group uses.

Checked: type check, tests (`test/pieces.test.ts`), build, bench, and each played on an emulated iPhone 13 over a grid of 300 hairs: at rest, tapped, held and dragged.

### Step 362: a loading picture is the scene, where it will be (the owner: "the preview window and the canvas window sometimes misalign, and it creates a jarring jump. So ensure that whatever the preview window size is the same size as the canvas expected"; or "a smooth transition ... to ease the jump")

Three things made it jump, and each is gone:

- **Size.** Step 356 scaled a square picture up to fill the room, and it shrank to the scene's size as that arrived. The picture now shows as much of the scene as the window does (`stillArea` in `web/opening.ts`), so it fills the room at the scene's own scale: all that is clear of the pad in Play, and under its edge as far as its fade; the canvas, inside its edge, in Edit.
- **Place.** The first scene opened in a window had its place guessed, 43 px too low on an iPhone. In Play it is now worked out by the same rule as the editor's canvas (`web/room.ts`), and what the last scene had is kept from visit to visit, a folded pad or a tall drawer included.
- **What it shows.** The card's still is of the scene a second in and just tapped, so Garden's flowers shrank as it opened. The loading picture is now the scene's first frame, from where its camera rests; the card is as it was.

The scene comes through its picture over 0.4 s, and where the picture was put anywhere else (Edit in a new window, its drawer changed since) it glides to the scene as it goes.

Checked: type check, tests, build. The picture's middle and scale against the scene's, for Orbitals and Garden: within 0.02 px and the same scale on an emulated iPhone, upright and on its side, in Play with nothing known of the window, in Edit after one scene, and at 1280 by 800; the same with the pad folded. Edit with nothing known: put 53 px high, and glided there. All 35 presets' opening frames looked at. Not tried on a real phone.

### Step 363: a ribbon, and long thin shapes drawn in a box as thin as they are ("Proceed with 2 and 3")

- **A `ribbon` kind**: a band `size` either side of its place, whose `rise` (its height) and `width` (its thickness) are each a number or a formula of `along`, 0 at its left end and 1 at its right: `18 * sin(along * 7 + time)`. One formula and a count is a field of folding bands, which took eight corners, six arcs and three pieces a band before.
- **How a curve is kept** (`src/scene/curved.ts`, the kind's `curves`): the formula worked out at a few points (14 of its height, 6 of its thickness), each a property of its own that no view lists (`inner`), so links, copies as lanes and the drawing needed nothing new. As many as fit where a free polygon's corners go: a phone passes the shader no more.
- **How it is drawn**: a smooth curve through the points, and the distance straight up or down to it by how steep it is there. Two or three waves along it come out smooth; many more do not.
- **In Edit** `along` is a key on those two values, and the view draws the curve from end to end. `ribbon` and `strand` (a hair drawn to a point) are in Add's Shapes.
- **A shape is drawn in a box, turned with it, and not a square of its length** (`within` in `web/render/shapes.ts`): lines, stretched discs, polygons and forms, and ribbons. Fur paints 1.0 phone screens a frame where it painted 5.5; Sunburst 8.2 where it painted 12.3. A free polygon, a ring and a glow keep their square.

- **Fixed**: a formula that called a function of the group's own did not hear the time, the hold, the tap or the finger it read beside it (step 360).

Checked: type check, tests (`test/ribbon.test.ts`), build, bench, and on an emulated iPhone 13: a field of 24 ribbons in Play, one with a stroke and a shadow, stretched discs and a line, and a ribbon's formula typed in Edit. Not tried on a real phone.

### Step 364: the five detailed textures made again with steps 360 to 363

Current, Pelt, Tissue, Loom and Fault, 394 lines before and about 145 now, each a layout, library steps, a shape or two and formulas; no nodes, links or numbers passed through a hue. Pelt is six library steps and one shape. Tissue's cells are hexagons that jostle, and no longer share their corners; Loom is two sets of ribbons and the pieces of one laid back over the other. Painted each frame, in phone screens: Pelt 1.1 (10.2 before), Current 4.4 (7.6), Tissue 1.4 (2.2), Loom 6.0 (6.7), Fault 6.5 (7.0).

### Step 365: one expression per value (the owner: "Please unify them. That was the intent."; "Build it as mocked up"; docs/mockups/one-expression.html)

A value had two things that were one idea: a formula, worked out from which copy it is, and the motions linked to it, which reshape what is played. Now it has one expression: `40 + 24 * wave(position * 6) + 45 * swell(hold)`.

- **In the engine** (`src/scene/motions.ts`): a formula calls the library's expressions, what plays it first and its settings by name, `swell(hold, build: 2)`, `drives(hold).speed`. A call builds the nodes a link does and moves a value exactly alike (`test/called.test.ts`); copies that call it alike share it, copies that give it numbers of their own each have theirs. A motion linked on the entity is read by its name, a step late. `hold` by itself is still eased; given to a motion it is as played, and the motion says how it comes and goes. `tap`, `drag` and `near` (how near the finger is, 1 under it) are new words. `pulse` of something played is the motion; of anything else, the square wave.
- **Kept as it was** (`web/ui/expression-edits.ts`): an amount times one motion is a link, a rack as ever; the rest is the formula. One text is read from both and written back to both, so no scene is converted: every value of every built-in scene reads as one expression, and writing it back changes nothing (a test holds it to that).
- **In the drawer** (`web/ui/expression-view.ts`): the number, then a row a part with its amount; a part's name opens what plays it, its settings, `× by…` and a name of its own, shared by whatever reads it; what each copy has now, drawn as it plays; and the whole as one line, touched to type in it. The strip under a value offers what a copy reads (wave, along, every other, scatter) beside the motions. ƒ is gone.
- A motion with a name is written by it (`45 * squeeze`), one nobody named as its call. Renamed, it is renamed where it is read; taken off a value while an expression still reads it, it stays.
- While typing, every change is applied to the value as it was when the field opened, so a motion typed away and back keeps its settings; what cannot be kept is said, and Done waits for it to be put right (Escape puts back what was there).

Not built: a place, turn, scale or opacity of a group, and a value of a shape in no group, take a number and motions by an amount, not products or readings, and say so. A setting cannot itself read what moves. What goes by where a thing is (follows finger) is linked, not multiplied. Sounds are linked from the strip, and written by the name of the motion they play.

### Step 366: centre guides (the owner: "the ability to know where the center is relative to a container or a component. Vertically and horizontally"; "Build")

The mockup `docs/mockups/centre-guides.html` built, without its two Centre buttons (an operation is never a button in the drawer).

- **While something is dragged**, by its middle, ✛ or a path's line, the middle of what holds it shows as a line across and one down, faint; one beside it shows when near (26 px). Within 7 px it is caught, each way by itself: the line is whole and says "middle of card", and what it met is outlined, so it is seen with the part alone too. The handles are gone until it is let go.
- **What holds it**: the canvas, a group (as large as its own shape), or a copy's slot. The lines turn with it.
- **The middle of a thing is its place**, where it turns and what across and down at 0 say; a line, laid from its end, has its box's.
- **The magnet**, last in the view's tools, turns the catching off and on, as the sound editor's does; the lines still show. Kept on the device. A later grid's size would be a value of the scene, in the drawer, and the magnet still only a switch.
- `web/ui/middles.ts` is the arithmetic (`test/middles.test.ts`); `middlesOf`, `metMiddles` and `drawMiddles` in `web/main.ts` find, catch and draw.

Not yet: edges, equal gaps, a layout grid, middles of other entities (the built-in scenes of several), and the drawer's place pad.

Checked: type check, tests, build; on an emulated iPhone 13 by touch and by pointer, and at 1280 by 800: a shape on the canvas's middle and on another shape's, alone and in the scene, inside a group turned 20°, in a ring's slot, a line, a ring by its ✛ and by its line, and the magnet off. Not tried on a real phone.

### Step 367: a card with another scene on it, and Pelt frozen as it opened (the owner: "opening two scenes join them"; "opening pelt after froze the app")

- **A card's picture is wiped each time it is copied** (`wipe` in `web/render/stills.ts`). Scene 1's card had its ring in a black box, and Current's bands round it. A picture is drawn only where its scene is lit, on a canvas all the cards share; it was wiped once a scene, but since step 362 it is copied twice, and Safari appears to go on to another of the canvas's buffers after a copy, with an earlier scene still on it. The scenes themselves were never joined, nor what is kept of them.
- **The device chain is looked up, not searched** (`web/ui/devices.ts`). For each node it looked through all the others for who reads it. The page does this for the chosen entity as a scene opens, in Play too, and Pelt's 324 hairs are 27,000 nodes: the page stood still for 14 seconds, on a container's processor. What each node gives and who reads it are now indexed once: 0.06 s for the same answer.

Checked: type check, tests (`test/devices.test.ts`), build; the chain the same as before for 44 entities of the built-in scenes. On an emulated iPhone 13: a canvas made to change buffers after a copy, which gave Scene 1's card the leftovers before and none after; Pelt opened, its longest stall 0.5 s; Current, then the launcher, then Scene 1, with only its ring on it and what is kept of it unchanged. Not tried on a real phone, and headless Chromium does not change buffers so by itself.

### Step 368: the pad's map where the shapes are (the owner: "In shell scene the gesture pad for it is spazzing out"; "Extrapolate from it potential other edge cases to look at")

- **The cause.** The map drew each copy where it was made, turned with its group's path. Shell's seeds flow along their path while the path turns back by as much, so they go straight out; the map had the turn without the flow, and whirled more than once round a second. It was also fitted anew to its dots at each drawing, ten times a second.
- **Where a copy is now** (`copiesNow`, `src/scene/where.ts`), from where its component is. The map reads it, and so does the engine as a touch lands: who answers, in what order and which copy is nearest go by the copies as they are seen. A copy's `x` and `y` in a reach's formulas are therefore where it is then, not at rest; the same for one that has not moved. Before, a touch reached the wrong copies in Shell, Sunburst, Lights, Ripples (koi), Garden (fireflies), Ribbon, and Tessellation as it is dragged.
- **The map's room** (`web/ui/zone-map.ts`): out at once to hold every dot, in over twelve seconds, so one going from the edge to the middle does not move the rest. Drawn some thirty times a second.
- **Reduce Motion.** It held Shell's turn and not its flow, so the scene itself whirled, twelve times the motion it has in full. A group whose path both flows and turns is now drawn as it is (`flowing`, `web/render/calm.ts`).

Checked: every built-in scene at rest, held and dragged, its map against its shapes; tests (`test/zone-map.test.ts`, `test/calm.test.ts`), type check, build, bench (no difference). On an emulated iPhone 13, a dot of Shell's map moved 8 px a drawing before and 0.1 px after. Not tried on a real phone.

### Step 369: the pictures in a group's Add, and a row's picture of one copy (the owner: "We lost the preview"; "And they became dark"; "For some reason a circle shape shows a filled ring path")

- **Add inside a group shows the same pictures as Add in the scene.** Step 350 gave pictures to the scene's Add only. Inside a group shapes and designs had none, and paths had their old outlines, which that list had no style for, so they were filled black, or blank where there was nothing to fill. Every list that offers an entry now asks one function for its picture (`entryFace`, `web/ui/components.ts`): Add in a group, the card on the scene, and Put inside. An outline is a line wherever it is shown (`.path-preview`, said once in `web/index.html`).
- **What a group holds is pictured as one copy of it, close up.** A circle on a ring of twelve was pictured as the twelve, the same picture as the ring. The copy is the one Alone would show (`aloneOf`), and each picture may have a frame of its own (`Preview.frame`, `web/render/previews.ts`). Where the group has only one of it, it is pictured where it stands, as before.

Checked: type check, tests, build; on an emulated iPhone 13, a ring of twelve: every entry of Shapes, Layouts and Paths has a picture in the drawer and on the card, and a circle, a petal and a ring of stars in it each have their own. Put inside was not looked at. Not tried on a real phone.
### Step 370: voices in a room, scenes that play themselves, and a harmony (the owner, of an assessment against Bloom, Endel and six others: "Build")

Compared with apps near it, Stimmy's sound was the weaker half: dry, and silent between touches in 28 of 40 scenes. Three things, tried in Lotus, Ripples and Comets; no other scene is changed.

- **A room and an echo** (`web/audio/space.ts`): one of each per audio context, through the master. A voice has two new properties, `space` and `echo`, 0 at rest, so every voice there was is as dry as it was; they are properties, so a hold can open the room as it moves a radius. Sustained voices, struck notes and voices played by touch all send to them. A scene whose voices are dry makes neither.
- **Left alone, a note now and then** (`Muse` in `web/sources/voice.ts`): a way for a voice's rest slot to play, data as the others are: 16 steps of which 7 sound, none for the first two, one to two seconds apart, its pitch by chance. The shape moves by the same steps, so the scene is seen to play itself: Lotus's heart glints, Comets' middle lights, and in Ripples each note is a drop with its rings (an event, `plink`, not while it is touched nor for three seconds after). Ripples and Comets have a low drone under them, a `voice` that sounds by itself, breathing.
- **A harmony** (`web/sources/harmony.ts`): a key and chords that follow one another, as data on an input of the scene (`chords` on a word, `HARMONY` in `web/vocabulary.ts`). A scene has one only if its inputs say so. Two renderings of it: every step a played voice makes is at the note of the chord of the moment nearest its own (`tunedStep`, `web/audio/played.ts`), so a hum finds its way from chord to chord by the nearest note; and the chord's lean, -1 to 1, is given as that input, slowly, for links to take to a hue. The calm one is four chords of 32 beats in one scale, so a note left ringing fits the next. It goes by the scene's beats, so it stops with the transport and keeps the tempo.

Checked: type check, tests (`test/harmony.test.ts`), build, bench (no difference). On an emulated iPhone 13 with the sound measured: each of the three tapped, then left for 17 seconds, sound in every 0.7 s of it where there was none before, the loudest peak 0.16 of full scale; a ring seen in Ripples for a note nobody played. Not listened to: how the room, the notes and the drones sound is the owner's ear to judge. Not tried on a real phone.

Not built: richer tones for a scene's voice (it is one wave through one filter); a harmony chosen or edited in the app; a sustained voice (`voice` without `plays`) and a struck one drawn to the chord; the echo in time with the tempo; the other 37 scenes.

### Step 371: a voice and the parts it plays (the owner: "every time I clicked it, it selected that region … so I understand more explicitly that I'm pulling in from parts"; "The drawer becomes more rich when given more space")

The Voice view built from `docs/mockups/voice-parts.html`. The four moments of a touch stand over the sound's wave, a ribbon from each to the part it plays, all named and in the part's colour.

- A moment opens two rows laid out alike: Plays, one of the sound's marked parts, a hit and its tail, or all of it; and Does, what is done to it. What it does changes without changing what it plays.
- A tap on the wave opens the part there and never changes what a moment plays. A part is heard, slid, its ends dragged, its kind changed, copied, deleted, undone, and given to the moments that play it (Played by). It belongs to the sound: changed here, it is changed wherever that sound is. A tone's parts are its own, heard and chosen but not marked.
- In the data a slot has an optional `part`, the id of the one picked, beside `spot`, its kind (`partsPlayed`). Scenes kept before play as they did, but for one thing: a hit and tail that are apart in the sound now both sound, laid together after its end (`joinedOf`, `laidTogether`), where before the hit was alone. An edit that would change which part is the first of its kind keeps each moment on the one it played.
- By the drawer's height: low, one row; middle, rows that swipe; high, grids, sliders for the gestures used and for a part's ends, and the behaviours. On a large screen the view has the whole Scene panel while it is open, as states do.
- Next, elsewhere: how the parts meet (Blend).
### Step 372: Blend, how a voice's moments meet (the owner: "If across the voice there's sudden jumps it might be jarring. Like touch ups so each part coheres"; "offer some transitioning so that the suddenness in volume isn't too hard"; "each part overlaps if they're longer than their signal, so a hit and a tail might overlap"; of the mockup `docs/mockups/voice-blend.html`: "Build it, new voices start Smooth")

A voice's moments could jump: a loud hit, then a held tail 9 dB under it; and letting go cut whatever still rang. `docs/voice-blend-plan.md`.

- **A blend is data on what a voice plays** (`Play.blend`, `web/sources/blend.ts`): `match` (loudness brought together), `fade` (seconds one moment runs on under the next), `over` (how loud a part that outlasts its moment stays under the next), `pitch`, `tone`, `room`, and a fade of its own for a join (`joins`). Even, Smooth and Melt are such values. A voice with none plays exactly as before; a voice made now starts Smooth (`withVoice`). The sound and its parts are never rewritten.
- **Moments are measured as played, not by their part** (`web/sources/blended.ts`): each moment's own steps, made by the performer under an ordinary touch, mixed into samples, weighted as ears weigh them (the K-weighting of `loudness.ts`), read every 20 ms. From that: a gain a moment toward their mean (no peak past -1 dB), a pitch shift toward the held one's key when within 3 semitones, a treble shelf. `whole` is a touch as it will sound, a tap or a hold, with how far it jumps at each join; `remixes` draws other parts and behaviours for the same sound and keeps those that jump least.
- **Handing over** (`createPerformer`, `web/audio/played.ts`): under a blend, what is held goes on playing as it fades (`left`, steps marked `leaving`); a hit played once rings on under the next moment, by `over` (`Hush.under`); a moment that follows another comes in at the loudness heard then (an analyser on the voice) and goes to its own over the fade, never more than 14 dB under, so a touch is answered at once. `room` sends to the scene's room (step 370).
- **The view**: Blend, a button beside Hear with the count of jumps of 6 dB or more, is a level of the Voice view: the touch drawn by loudness under the four moments, a white line for how it was, a tag at each join (tapped it is heard, dragged its fade is set), Tap and Hold, the touch-ups, Remixes with More, and at the drawer's highest a slider for each value.

Not built: what the owner asked next, better detection of hits and of a sound's qualities, and a more polished mix (being researched). A rest that breathes is still met at its quietest.

Checked: type check, 1,276 tests (`test/blend.test.ts`; `test/played-voices.test.ts` with each touch-up), build. On an emulated iPhone 13 with an imported sound of a build-up, a loud hit and a quiet tail, Arp, and the page's output recorded: a tap's hit cut, the tail then 14 dB under it, as it is; within 3 dB with Even and Smooth, 6 with Melt. A join dragged to 0.44 s, a remix taken, the sliders; the view at 320 px and on its side loaded with no page errors. Not listened to, and not tried on a real phone.

### Step 373: a loading picture is large, and eases into the canvas (the owner: "it's a little jarring to be that small. I liked it how it filled ... a decent part of the loading window, and then it transitioned into the canvas size rather than jumping straight into the canvas view")

Opened in Edit, the picture was put where the canvas would be, which with a high drawer is a quarter of the window's width. While it loads it is now as large as in Play, whichever it opens in (`loadingPlace` in `web/opening.ts`). Once the scene has drawn, the editor comes up round it as it eases down into the canvas over 0.42 s, cut to the room the scene has there, and then the scene comes through it over 0.3 s (`easeIn`). It goes to where the scene really is, asked of the page then (`sceneHere` in `web/main.ts`), a shape fitted to under a high drawer included, so the kept place of Edit is gone. In Play it is there already, and only fades; with Reduce Motion it only fades in both.

Checked: type check, tests, build. On an emulated iPhone at 393 by 852, Pebble opened in Edit with the drawer high and at its middle, and in Play, the ease stopped part way and at its end: its middle and scale are the scene's. Not tried on a real phone.

### Step 374: pictures on their way (the owner: "if a thumbnail isn't loaded in time, it will just be a black square. There should be some more graceful skeletal loading"; "align it with ... industry patterns")

- **A skeleton where a picture will be.** A launcher card, a row of the list of layers and a tile of the blend strip (`.loads` in `web/index.html`) are a lighter block, not black, with a light passing over it until their picture is drawn, which then fades in over 0.22 s (`web/render/arrived.ts`). The light is moved by `transform` alone, so it goes on while the page is busy drawing the pictures, and those shown together move together. With Reduce Motion there is no light passing. A picture there already does not fade in again.
- **None to come:** the light stops, and a launcher card shows the scene icon.
- **What is in view first.** The launcher drew cards in the order they were scrolled past, so a quick scroll down waited for all those above. It now draws the first in view, then the nearest (`firstToDraw`), and leaves one scrolled past until it is near again.

Checked: type check, tests, build. On an emulated iPhone 13: the launcher as it loads, after a jump far down it, with no graphics to draw by, and with Reduce Motion; the layer rows and blend tiles of Eclipse. Not tried on a real phone.

### Step 375: the guides stay with what is dragged, upright on the canvas (the owner, of step 366 in Mandala: "This wasn't what I had in mind")

- **The scene holds still while something is moved by hand** (`moving` in `web/main.ts`), and goes on when it is let go. A ring that turned carried its petal off from under the finger and left the lines where the drag began.
- **The lines are upright, always**: straight across and down on the screen, not turned with what holds the thing.
- **What they are the middle of is what is seen**: the canvas, for everything; a group or a layout, where its middle is not the canvas's; a room, for what is in a layout that gives rooms. A ring's slot, a point nobody sees, is gone.

Checked: type check, tests, build; on an emulated iPhone 13, a petal of Mandala's turning lotus dragged for three seconds, under the finger throughout, and caught on the canvas's middle; what step 366 checked, again. Not tried on a real phone.

### Step 376: a scene opens whole with the drawer at its highest (the owner: "Scoping gets weird in load")

With the drawer at its highest the view is fitted to what is chosen (step 304), and a scene opens on its list with the first row in the band: Sunburst opened on its heart alone, twice as large as in Play, its rays past every edge. Going on to another row kept the first one's frame.

- **The level is what is framed** while its list is gone through, whichever row is lit (`levelOf` in `web/main.ts`): the view holds still, and the scene is seen whole as it opens. Among the scene's own things, all of them are. Measured anew once something is added or taken away.
- **No wider than the canvas** (`onCanvas`): a glow that reaches past it would have the rest tiny.
- A row's values opened, that row fills the room, as before; gone back, the level again. Fit, while the list is gone through, goes to each row in turn.
- **Checked**: type check, tests, build; on an emulated phone at 393×852, the list gone through row by row in Sunburst and Choir, a value opened and closed again, into a group, and Lotus, Quilt and Garden as they open; on its side, and with the drawer at its middle. Not tried on a real phone.

### Step 400: `nearest` in a formula (the owner: "proceed with work with formulas")

- **`nearest.length` is the value of the copies closest by**, where the layout puts them at rest: all those as near as the nearest, give or take a twentieth, as a state's arrow finds them (`foundFrom`, `src/scene/chart.ts`), their values evened out. Round a ring that is the two beside a copy; in a scatter, usually one. `nearestTo` in `shape`, over the places `copyCentres` gives, worked out once for each making of the group (`centresOf`, `src/scene/arrange.ts`).
- Read as written, and as it moves where something moves the value on the copies, like `previous` and `next` (steps 344 and 346).
- **Accepted and offered only where the others' places are known**: the copies of the outermost group. In a group that is itself a copy it is refused with the reason, and not among the names offered there; one shape has no copies to read.
- Not built: `nearest` inside a nested group, among the things of a scene rather than a group's copies, and by where copies are once they move.

Checked: type check, 1366 tests, build; at 390×780, twelve lines scattered, a thickness of `2 + nearest.length / 6` from the suggestions.

### Step 457: Downbeat, a rhythm answered with a drop (the owner: "if the scene detects a rhythm, it might then react and produce a variation of some sort of a drop"; "I would have to trigger it myself by interacting with the scene in a way where high energy is developed through my interactions")

- **The scene** (`web/scenes/downbeat.ts`, `docs/downbeat.md`): taps stand on a wheel of sixteen where in the bar they fell. A bar like the one before it brings energy, and with it a kick, hats, a bass, a roll; full, all goes quiet for a bar, and the next tap is the drop. Its tune is the bar that was played, its beat one of three by how it was played, eight bars, then a release of four.
- **`barBy`** on a scene's beat (`src/scene/beat.ts`): an input that begins a bar, so the scene's beat begins again on the drop. It and `setBy` hear what a route gives.
- **What it showed**, strong, lacking and unseen, is listed there: a memory of a pattern, a detector of rhythm and phases counted in bars first.

Checked: type check, tests (`test/downbeat.test.ts`, `test/beat.test.ts`), build, bench (a step about 1 ms on the container, near Choir and Drums), the scene check, each phase photographed on a phone and a desktop; played in real time in an emulated iPhone 13 with its loudness measured: the breath some 20 dB under the build, the drop the loudest thing in it. Not listened to, not played by hand, not tried on a real phone.

### Step 469: Play and Edit on each scene's card (the owner: "On the scenes list, offer both a quick play and edit mode")

Every scene opened in the editor (step 423), so playing one took a second touch on Play once it had loaded.

- **Each picture in the launcher has two buttons at its foot**, Play and Edit (`ways`, `web/ui/launcher.ts`), and so has the row of the scene last opened, in place of its chevron. The card itself still opens the editor. New scene has neither: there is nothing to play.
- **Play opens straight into Play**, with nothing of the editor seen first: a scene in the launcher's own page, one on another page (`SceneArriving.play`), and the one held behind the launcher (`uncoverAt`, `web/behind.ts`).
- **The mode is still kept nowhere**: a reload, or the browser's back, is in the editor, as step 423 has it.

Checked: type check, tests, build; on an emulated iPhone 13 and at 1400 px, each way in for a preset, the one last opened, the one held, another page and one of one's own; no page errors. Not tried on a real phone, and its sound was not listened to.

### Step 498: every empty view laid out alike (the owner: "the empty states UI isn't consistent")

Step 396 gave the empty views one layout, words over one button, but a shape's States kept its own: an outlined ＋ State, with the words under it, or far above it in a tall drawer. Motions and Voice had their words at the left, and the Console its button beside them.

- **States**: "No states yet" over Add a state, as every other, with Ready made beside it (`other` of `emptyView`); what is ready made comes in a row under them, and neither button moves. In the lowest drawer, the words and the button side by side, as elsewhere. With a state there, ＋ State and Ready made are as they were.
- **Motions, Voice and an empty path**, whose choices are already there: the same words in the same place, centred (`emptyLine`), so they stay put from one view to the next.
- **The Console**: its button under its words.

Checked: type check, tests, build, and Chromium on an emulated iPhone 13 at the drawer's three heights and on its side, and at 1280 by 800; Add a state and a ready made one pressed. Not tried on a real phone.

### Step 502: Add beside its button, on a desktop (the owner: "the adding of components and the panel to add them are so far apart. They should really be co-located next to each other")

＋ is over the layers, at the left, and what it offered opened in the panel at the right, a whole window away.

- **The library is a card by the button that asked for it** (`web/ui/add-pop.ts`; `spotBy`): right beside Layers' ＋, or under a button elsewhere, over it where there is more room. Its kinds, its pictures and Voice are the drawer's own (`library`, `web/ui/focus.ts`), and all of a kind is in view, the images too. It says what is added to: "Add to disc".
- **What is chosen stays in its panel** while the card is open: `adding` is no longer a place gone to there. Something added is chosen, and the card goes.
- **On a path or a layout**, ＋ fills its places: that picker is in the card too when Layers' ＋ asked, and stays in the right panel when asked for there.
- **Put away** by a press anywhere else, which does what it does; by Escape, ×, or ＋ again.
- On a tablet on its side, Add had opened in the tab that was not showing: nothing was seen to happen. It is the same card there. On a phone Add is the drawer's, as it was.

Checked: type check, tests (`test/add-pop.test.ts`), build; in a headless browser at 1440×900, 1280×720 and 1000×760: shapes, images, effects, a path's places, a new scene, each way to put it away; a window made narrow and wide with it open; and Add on an emulated phone. Not tried on a real desktop.

## Not built yet, or open

| Item | Status |
|---|---|
| A span of drags; a span kept as a pattern of its own and used on other sounds | Not started (spans of taps, holds and build-ups are step 220) |
| Picture effects: kaleidoscope, trails, bloom, on a component, a group, an entity or the scene (docs/effects-plan.md) | The kaleidoscope on a whole scene built (step 182), and added to scenes of one's own (step 183). Trails and bloom (step 184). On less than the scene, as layers (step 250) |
| Layers (docs/layers-plan.md): one entity moved in front of another by hand, painted masks, a blend that changes with a state, copies blended in one call | Clip, masks, adjustment layers and a whole entity's blend built (step 250). The 64 reads a frame wait for a phone's measured time |
| Sampling module (streams, windows, features) | Not built. Inputs are raw slider and button values |
| Events module | Built: rules over flags with carried values (`src/scene/events.ts`); routes that spawn template instances or give inputs on the next step (`src/scene/routes.ts`, step 29). Not yet: passed-through events from streams |
| Instances and pools | Templates with pools, spawned by routes (step 29), placed under their spawner (step 30), drawn one shape each (step 31) |
| Property *set* and *push* inputs; spring response; wrapping ranges | *Set* is a link that mixes toward a value at full weight (step 64), and a blend of its own that mappings use (step 97); a mapping's *nudge* pushes. Spring and wrapping are not built |
| Mappings: snap to the beat, feeds as mappings, parameters as macros, one sound only (docs/mappings-plan.md) | Mappings with set, nudge, toggle and hold built (step 97); these are not |
| Operators: accumulate with decay and cap (built as the expression `accumulates`, step 186), rate of change, maximum and minimum, compare with separate on and off levels (hysteresis) | The rest not built. Hysteresis would steady the red derivation near its threshold |
| Component states | First one built (the swing behaviour's `amount`: calm, excited, settle), readable anywhere as `"excitement.amount=excited"` (step 88). Drawn as a diagram of one's own (step 334). Open: docs/states-plan.md, Not built |
| A formula node: text such as `radius / 80 - 1` that compiles to primitives | Formulas are parsed and worked out once for arrangements (step 161, `src/scene/formula.ts`); those that read a linked knob compile to primitives (step 196). Not yet: one typed in by hand as a node |
| A property schema derived from the renderer's shapes | Built as component kinds (step 62): each kind lists its typed properties. Not yet: the engine refusing a link between types that do not fit |
| Compound shapes | Several components per entity, each drawn (step 62). A smooth union of shapes is still deferred |
| Event payloads inside the core's `history` node | Events from the events module carry values; the core's `history` still records times only |
| Time series of states: history triggered by a clock | Proposed; same primitive |
| Event times finer than a step | Sounds are read at each step's own time (step 59); taps still land on a frame's first step. Needs gestures to carry their own timestamps |
| Tap trigger mode: a tap could use a one-shot attack instead of the cut-able one | Open |
| Debug panel layout on phones | A folded Debug section in the Inspector (step 41) |
| Operations on signals over time: echo, propagation, a shared clock, decay, halve and double (docs/loops-plan.md) | Loops of the person's acts (step 74), a shared clock (81), decay and halve/double (94), momentary or latched (99), the FX row with Roll and Echo on loops and live input (103), Echo Out and stems (104), conditional trigs (105), slices (106) and the XY pad (107) built: all of docs/mockups/dj.html (docs/mockups/dj.html) |
| Sources that read the engine (closed loop), more source kinds, sources saved with a patch | Not built. Sources are open loop and defined in the page; the Graph shows them on the scene's inputs (step 65) |
| The page never rests while breathing | The breath oscillator's clock never stops, so `isSettled` is never true while breathing is assigned. With breathing unassigned the page rests (step 22) |

### Step 377: hits found by how the spectrum changes, and a moment known for what it is (the owner, of Blend: "there still feels like a lack of polish in the way the parts coordinate and mix into each other. Especially when detecting things like hits, detecting sound qualities themselves"; of the research: "Detection first")

Blend was told one hit per sound, found by a jump in loudness, and nothing else of a part. On nine made-up sounds whose hits are known, the default parts found 8 of 42 hits and the wand 12; a detector on the spectrum found 40.

- **Hits** (`web/sources/hits.ts`, `findHits`): after Böck, Krebs and Schedl (2012) and SuperFlux (Böck and Widmer, 2013). The sound in quarter-octave bands every 10 ms on a log scale; how much each band grew over the largest of its neighbours two frames back; the peaks of that sum that stand over the middle of the ten frames before. Of two under 30 ms apart the sharper is kept. Hand-written, a 1,024-point transform; no library, since it is 100 lines and the app has no other use for one.
- **The wand marks them** (`suggestMarks`, its fourth argument): each as strong as the sound got louder there, or as sharply as it changed. A sound imported now has a tap on a hat under a bass and on a new note in a held line.
- **A sound's own hit** (`findPhases`, its third argument): still the largest jump in loudness, put on the change beside it; a sound that never jumps has its hit on its sharpest change after its start (a pluck over a pad), where it was put at 80% of the peak. No rule tried could choose the main hit of several (right for 4 of 8 sounds), so that stays as it was and the person's to move.
- **What a moment is** (`Measured` in `web/sources/blended.ts`): `attack` (seconds from a tenth to nine tenths of its peak), `falls` (dB down a fifth of a second after its first peak), `noisy` (how flat its spectrum is, `flatness`), `sure` (how well it repeats at its pitch) and `begins` (the sound is under half as loud just before where it starts).
- **A hit comes in whole** (`isHit`, `enters`): a moment that begins a hit, up in under 30 ms and 6 dB down again, is never eased up from the loudness heard. A tail cut from the ringing starts at once too, and is still eased: that is what `begins` tells apart.
- **Pitch matched as far as it is sure** (`trusted`, `dressed`): the shift is times the lesser trust of the two pitches, none under the least that counts as a pitch, all of it where the sound repeats nearly exactly, and none for a noisy moment. The key is the first moment whose pitch is trusted at all.

Not built: the moment leaving giving way faster to a hit; decay deciding how long a part goes under; several hits offered as several parts; fades shaped by how alike two sounds are, a hit's loudness by its peak, tails that follow the hold (the research's 4, 5 and 7). Not listened to: counted on made-up sounds and checked on an emulated phone.

### Step 378: a place's pad catches on the middles too (the owner: "the move pad in the expanded drawer for transform should also have the ability to snap")

- **The pad finds the same middles as a drag on the scene** (`placing` in `web/main.ts`, handed to `placePad` in `web/ui/visual-controls.ts`): `middlesOf` and `metMiddles` as they are, the reach 7 px of the finger on the pad, its own across and down, for the pad is wider than it is high. The scene is held still, its view stays as the drag began, and the shape moves as the finger does, where it waited for the drag's end before.
- **The lines show in both**: on the scene as ever, and on the pad, dashed where a middle is and whole once caught. Where what holds it is turned, the pad's numbers do not run as the lines do, so the scene alone shows them.
- **A touch that does not move changes nothing**, however near a middle.
- **The magnet by itself on the scene** while the pad shows, across from the eye: the drawer at its highest hides the view's tools. On the middle of one thing both ways, its name is said once.
- **Checked**: type check, tests, build; on an emulated phone, a circle caught and let go with the magnet on and off, a turned petal in Mandala, and its middle (`heart`). Not tried on a real phone.

### Step 379: a shape with no fill, and a ring's thickness (the owner: "there are certain features afforded to our polygons, like stroke, width ... Can we see where the gap is and offer it?"; "one thing I was trying to accomplish was like a ring")

| | Stroke and shadow | Fill taken away | Thickness |
|---|---|---|---|
| Circle, polygon and star, free polygon, ribbon, form | had (step 261) | **now** | the stroke's; the ribbon's own besides |
| Ring (light) | none: it is a line | is one | fixed at 2.5 px, **now its own** |
| Line (light) | none: it is a stroke | is one | had |
| Glow | none: it has no edge | | |
| Paths | none: unseen but for a guide in Edit | | with the unifying of shapes and paths |

- **`fillAmount`** ("fill") on every body: 1 filled, 0 only its stroke, between the fill fainter and the stroke whole. A hollow shape's shadow is its stroke's. With no fill its own colour is not read, nor offered (`with`), and the drop on the canvas holds the stroke's colour. What is clipped inside a hollow shape shows only on its stroke. It is in the row's one spare float, so it costs no more to draw.
- **`width`** ("thickness") on a ring: it grows inward from where the line was, so the size, the box and a touch stay. A length, so it is scaled with the ring, as a line's and a stroke's are.
- **"solid ring"** under Shapes, beside the circle: a circle with no fill and a stroke a quarter of its size. "ring" is a path's name.

Checked: type check, tests, build, bench; seven built-in scenes and every kind with a stroke and a shadow drawn pixel for pixel as before; every body drawn hollow, stretched and shadowed; on an emulated iPhone 13, a circle given a stroke and its fill taken away, and a solid ring added. Not tried on a real phone, nor on WebGPU (headless draws with WebGL).

### Step 380: the first touch is heard (the owner, of a product review: "stage these incrementally and let's work through them ... I'm not sure to what extent that's a limitation of the web browser")

Part of it is the browser's. An iPhone lets a page sound only from a touch that has lifted, a click or a key, and every page starts again with none. So a page that has just loaded cannot sound a finger that is still down. The rest was ours:

- **The first scene opens in the launcher's own page** (`openHere` in `web/scenes/index.ts`, `web/start.ts`), where opening one to play was always another page. The touch on its card is one that allows sound: where the scene has a voice (`web/scenes/heard.ts`) the audio is started in it (`web/audio/early.ts`) and the player takes it, so the first tap and the first hold sound as they land. A scene with a hum is heard as it opens. Edit, and every scene after the first, is still another page.
- **A tap that comes before sound is allowed is heard as the finger lifts.** Voices played by touch had this, but lost it where the audio started before the step that told of the lift, which is nearly always (`owed` in `web/audio/played.ts`). A scene's own struck voices did not have it (`early` in `web/audio/voices.ts`).

Still the browser's: a scene gone to from another, reloaded or opened from a link is a new page, and a hold there is silent until its first lift.

Checked: type check, tests, build; on an emulated iPhone with audio refused except from a lifted touch, a click or a key: the first tap in Mandala, Bars and Sunburst and the first hold in Lotus sound from the launcher, the first taps of a page opened at Mandala and Bars sound as they lift, and the browser's back, forward and reload go where they did. Measured, not listened to. Not tried on a real phone.

### Step 381: a path with a stroke (the owner, of one model for shapes and paths: "take the current implementation and tweak it just enough for which we can afford the features of a unified model"; "I do like the simplicity in editing the shape and path. We can keep those controls, but just ensure the look and feel is current to the design of the app")
- Shapes and layouts stay as they are. What a layout lacked to be a shape was being drawn, so the unseen **`path`** kind has a **stroke** (`strokeWidth`, 0 at rest) and its colour, properties like any other: a slider, a number, a link, one expression. A ring layout with a stroke and nothing in its slots is a ring; a spiral, a wave or a rose curve the same.
- A kind may be **`seenBy`** a property: unseen until that rests above 0 (`isSeen`, `src/scene/layers.ts`). The stroke is kept with the group's own settings (`root.path`), offered among its controls (`controlsOf`), and shown in the group's **Appearance** view with its opacity and blend (`strokeOf`, `web/ui/focus.ts`).
- Drawn as the layout's guide (`guideOf`), thinned to the points that matter, a short round-ended line from each to the next, in the same one mesh (`path` in `web/render/shapes.ts`, `traced` in `web/render/draw.ts`). Where something moves a knob of the layout, the line is made again from the knob as it is now, so it stays under its copies.
- Not yet: a fill for a path whose ends meet; a stroke on a path nested in another; a stroke that starts from nothing by a link alone (it is seen only where its rest is above 0); layouts with no line (seeds, grid points, scatter) draw none.

Checked: type check, tests, build, bench; on an emulated iPhone 13, a ring and a spiral given a stroke, its colour changed, its opacity halved, `breathes` linked to the stroke and to the ring's radius, the line following in Play. Not tried on a real phone, nor on WebGPU (headless draws with WebGL).

### Step 382: a session, apart from the studio (the owner: "make a distinction between those presets just being things you can view for study, or an actual session the user goes into without having to press anything ... having those guides feels out of place outside of a dedicated session")

The app as it was is the **studio**: the launcher and its scenes, to study and to build from, unchanged. A **session** (`web/session.ts`) is the app to experience. Of a session that leads and can be skipped, one moved through by hand, and a fixed journey with an end, the owner chose the first. The app opens in a session (the owner, asked): its own address and its icon are one, and the studio is `?studio`, behind the session's Studio button, with a way back beside its name.

- **One scene fills the window**, already moving: no pad, no Edit, nothing to choose. Two faint buttons, the studio and the next scene.
- **Ten scenes in order, and round again** (`JOURNEY`): Lotus, Ripples, Mandala, Dawn, Comets, Garden, Shell, Rose, Kaleidoscope, Lens. Each has a minute, then melts into the next over three seconds, its sound with it. One that is touched stays until half a minute after the last touch, and never goes from under a finger (`due`).
- **A flick across goes on sooner, or back** (`flicked`): over 70 px in under 350 ms, mostly sideways, by one finger. Slower, it is the scene's drag. An arrow key does the same.
- **A soft finger shows what a touch does**, once, in the first scene, if nobody has touched it yet (`web/ui/first-gesture.ts`, mockup `docs/mockups/first-gesture.html`): two taps and a hold, which the scene answers unheard. It plays the hand under an owner of its own, past `web/acts.ts`, so no loop records it, and the scene's voices are hushed until it has settled (`hush`). It goes at the first touch or key. With Reduce Motion nothing of it grows or shrinks.
- **Each scene is its own page in a frame** (`web/session-host.ts`), as main.ts runs one scene for the life of a page. The next is loaded and held behind the one showing, so two are there at once and no more than two draw, only while one melts into the other.
- **One audio for them all**, the session's: a page on an iPhone may not sound until touched, and each new scene would have been silent until then. What tells a node by its class cannot, as they are another page's classes (`pluck` in `web/audio/voices.ts`).

Checked: type check, tests, build; on an emulated iPhone 13: the finger and its silence, the first tap heard, flicks on and back, melting by itself after a minute, and a tap sounding in Ripples, Mandala, Dawn and Comets with no touch needed first. Measured, not listened to. Not tried on a real phone, where that the shared audio plays on from frame to frame is still to be seen, and two scenes at once may be heavy.

### Step 383: a session runs one scene at a time, in one page (the owner: "when opening up Stimmy and transitioning between scenes, there's some performance issues")

Measured on an emulated iPhone 13, its processor slowed four times and drawing in software, so by the ratios:

| | Each scene a page in a frame (step 382) | One page, one scene at a time |
|---|---|---|
| The page loads | two copies of the whole editor | no editor |
| First scene in view (not slowed) | 1.1 to 2 s | 0.9 s |
| While the next was made ready | stalls of 0.6 to 1.1 s in the scene on show | nothing is made then |
| A frame during a change | 167 ms | 33 ms |
| A frame in between | 50 to 117 ms | 33 to 50 ms |

- **`web/play.ts`: a scene played, and no more**: run, drawn, touched and heard, with nothing of the editor. A session makes one for each scene and lets go of the last. They share one renderer, one drawing (so its shaders are made once) and one audio. The frames and `session-host.ts` are gone.
- **A change**: the last picture is kept over the canvas, the next scene is made and drawn once under it, and only then does the picture fade, by CSS. The one leaving stands still as it fades and is heard going. What there is to wait is under the picture: 60 to 230 ms not slowed, and up to half a second the first time a scene needs a shader no other has (Mandala's corners).
- **`web/scene-touch.ts`**: what a touch is on and what the hand gives, taken out of main.ts, which reads it from there, so the studio and a session cannot part ways.
- How loud a scene is is its voices' own (`loud` in `web/audio/voices.ts` and `web/audio/played.ts`), for a change and for the finger that shows a touch.

Richer changes (an ending and a beginning of a scene's own, or one scene's parts becoming the next's) are being looked at apart from this.

Checked: type check, tests, build; on an emulated iPhone 13, all ten scenes, flicks on and back, a change by itself after a minute, the finger and its silence, sound going on from scene to scene, and the studio as it was. Not tried on a real phone.

### Step 384: nothing waited for (the owner: "Load times got worse. Also I'm not sure why we still have load times when we're not handling assets")

No picture or sound is fetched, but there was still work. Of an opening: the app's own code to download (about 480 KB, all of it again after every version), then a scene written as data to be made into several thousand nodes tied together (Lotus has 5,800), then the shaders to be compiled by the graphics chip, a tone to be worked out, and last a fade from black of 1.2 s, all of it before the scene was seen. Step 383 had moved the making of the next scene from while the last was played to the moment it was asked for, so a flick waited for it.

- **The next scene is made ahead, a little a frame.** Making a scene can be left and gone on with (`Pieces`, `src/core/pieces.ts`; `creatingScene`, `compiling`): the same work, as a generator, and `createScene` is all of it at once. A session gives it 4 ms a frame from two seconds into a scene, for the next and then for the one before (`prepare`, `web/session.ts`). Gone on from sooner, what is left is done then.
- **Its shaders are compiled ahead too**, by three, off to the side, a pass after another (`ready`, `web/render/effects.ts`): what each pass would draw is asked for, and compiled in place of being drawn.
- **The app opens with its picture.** The first scene as it was first drawn the last time is kept (17 KB, `keepFirst`) and shown by the page itself before any script has come; the scene, which starts from that very picture, comes through it. With none kept, the first time or in a window of another size, it comes out of the dark in 0.3 s, not 1.2.
- **Less to download**: three is a file of its own, which stays the same from version to version (`web/vite.config.ts`), and a session's files are asked for as the page arrives, not after its first script.
- **A slow network is waited for one second**, then the stored version opens and the newer one is kept for the next time (`web/public/sw.js`).
- A tone's overtones are each worked out from their last two samples, not by a sine each (`toneSamples`): 45 ms less as a scene comes.
- The pace (step 204's fewer pixels for a slow device) does not judge frames in which another scene was being made.

On an emulated iPhone 13, not slowed, drawing in software:

| | Step 383 | Step 384 |
|---|---|---|
| Something to see, opened again | 0.6 s, then a fade of 1.2 s | 0.06 s |
| First scene running, first visit on a slow network | 2.3 s | 2.0 s |
| From asking for the next scene to having it | 62 to 183 ms | 27 to 37 ms, Ripples 85 |
| Shaders compiled in a change | up to 7 | none |

The first change to Mandala, Dawn and Comets still holds a frame or two for longer (170 to 280 ms, from 150 to 450) under the still picture, as this machine first draws with their shaders; a phone's chip does that otherwise.

Checked: type check, tests, build; on an emulated iPhone 13: all of a journey, six quick flicks on and three back, the picture and the scene matching as one gives way to the other, and the service worker with a new version on a fast network, on a slow one, and offline. Not tried on a real phone, whose own times are not known.


### Step 385: scenes close and open in ways of their own (the owner, of what a change could be: "a smart way of closing out each component as like a wrap-up, like ceremony, and each scene can offer itself to have an intro and a closeout")

Three ways were tried on the ten scenes, in a mockup, drawn in software; the owner chose the second, with a quick fade on a swipe:

| | A frame during a change, against one scene playing | |
|---|---|---|
| Two scenes at once | 1.9 | what step 382 did |
| The old one a still that fades | 1.0 | step 383 |
| **A closeout, then an opening** | **0.75** | works between any two scenes |
| Parts of one becoming parts of the next | 1.6 | fine between scenes alike (Shell and Rose), a muddle between others (Comets and Garden) |

- **`web/ceremony.ts`**: each scene's closeout as data (`CEREMONIES`): which parts go first, how far from the middle they end, how far round they go, how large they end, how far they sink. Lotus folds its petals, Dawn sets, Garden closes flower by flower, Rose goes out thread by thread. A scene with none gathers in the middle (`GATHERS`).
- **All end in one point of light**, and the next opens from it, by its own closeout backwards. So no pair of scenes needs writing.
- **Done to the rows a scene is drawn from** (`perform`), after `drawing.sync` and before they are drawn: one scene is run and drawn at a time, it goes on breathing as it closes, and no shader or pass is added.
- **The light breathes by CSS**, off the page's thread, and the next scene is taken, or finished if it was not made ahead, while there is nothing else to see.
- **A touch while a scene closes brings it back**, and it stays. A flick, the button and an arrow key give the fade of step 383; so does everything with Reduce Motion.

Checked: type check, tests, build; on an emulated iPhone 13: Lotus closing and Ripples opening by themselves, a touch bringing a closing scene back, the button in the middle of a closeout, and Reduce Motion's fade. Not tried on a real phone.

### Step 386: a state named where its name is, and what takes an arrow offered plainly (the owner: "The state editor regressed"; "This isn't an intuitive UI"; "And you can't rename states")

What had been lost: step 345 moved a state's name from the first thing in its panel to a ⋯ shown only on its States tab, and put the properties before the inputs in the picker of an arrow's condition; steps since then (width and height, fill, stroke, shadow) made those properties a wall of some 24 clipped tiles, with no word of what was asked.

- **A state's name is changed where it is shown**: the open state's chip in the band (`web/ui/state-band.ts`) has a pencil; pressed, it is a field. Enter or a touch elsewhere keeps it, Escape does not. From any view of the state. ⋯ still has it too (`withCalled`).
- **The picker says what it is for** ("Goes to state 2 when", "Or when", "Read instead"), and opens on the inputs, as it did before step 345; then states, values and each thing's own.
- **What can be read is a chip with its whole name and what it is now**, as a view's values are, a thing's own under Transform, Shape and Appearance.
- **Two things called the same are told apart** (`distinct`): a circle, and "ring › circle". They had one name and lit together, both their lists shown.
- States left after a state is added shows the states, not the Add menu it was added from.

Checked: type check, tests, build; on an emulated phone at 402×778 and at 1280×800: a state renamed, one added and gone to, a condition picked and a second, the picker with a circle beside a ring of circles. Not tried on a real phone.

### Step 387: any region of a sound played by a moment, called anything, and a moment cleared by pressing what is chosen (the owner: "I should be able to mark any regions that I like", "quickly assign none")

A moment of the Voice view could play only what was marked as a build-up, a hit or a tail, and clearing it meant scrolling to a None card at the end of Does.

- **Marked where it is used**: with a moment open, a drag on the wave marks a region, over other parts or not, and that moment plays it at once. ＋ Region, first under Plays, marks one in the widest stretch with nothing on it. With no moment open, a drag marks one and opens it.
- **A region is no kind of part** (`region`, a role in `web/sources/parts.ts` and a spot in `web/sources/voice.ts`), so no template's slot takes it for a hit. Up to 16 parts a sound.
- **Any part may have a name of its own** (`name`, `named`), typed in its Name row, where Kind was: Build-up, Hit and Tail are names to press there. It is the sound's, so the sequence editor says it too.
- **Shaped where it is used**: a part that only the moment open plays has its ends and slides there; one that others play too is opened first, so none is changed unseen.
- **Undo** in a moment too, taking back the mark and what it changed of the moments. A region deleted leaves the moments that played it empty, until undone.
- **Cleared by a press**: what is chosen under Plays and under Does has a small ×. Chosen for again, the moment does the rest as before. None is gone from Does.
- **Checked**: type check, tests, build; on emulated phones at 390×844, 320×568 and on its side. Not tried on a real phone.

### Step 388: a path's fill, a stroke raised from nothing, and a stroke on a nested path (the owner, of what step 381 left out: "If they make changing the style of path easier and more expressive then please build")
- **Fill** (`fillAmount`, 0 at rest) and its colour on a path whose ends meet (a ring, a rose curve), offered only there: what it goes round, under its line. Drawn as slices from its middle to each piece of the line, soft at the line and cut hard where two meet (`wedge`, `web/render/shapes.ts`); fainter than whole, they are one picture. Its colour is `inside`, not `fill`, so what leans a thing's colours leaves a path alone.
- **Raised from nothing**: a path draws itself when its stroke or fill is above 0 or something moves it. The engine says so as it makes the path (`traces` on the component, `drawsItself` in `src/scene/arrange.ts`), and `isSeen` reads that; `seenBy` is the kind's list of such properties.
- **Nested**: a path in another's slots has the same rows in its Appearance view. With a stroke or a fill it is a path on each copy, in place of the pivot, each drawn where it is; a motion linked to the stroke moves every copy's. Its line is as its layout was made: it does not follow the nested layout's own knobs as they move, as the group's own does.

Checked: type check, tests, build, bench; on an emulated iPhone 13, a ring and a rose curve filled, the fill's colour and amount changed, `breathes` linked to a stroke of 0, and a spiral in each slot of a ring given a stroke and a motion on it. Not tried on a real phone, nor on WebGPU (headless draws with WebGL).

### Step 389: the scene goes straight to its new size as the drawer is moved (the owner: "responsiveness bug with the preview window when changing the size of the drawer. It will grow and scale and then shrink back from larger drawer heights to smaller ones")

With the drawer past halfway to its highest, the scene was fitted to what is chosen, in the room there was: brought down, the room grew and it grew with it, to more than twice its size, and at halfway it changed in one frame to the whole canvas, smaller than it began.

- **Between two views.** Between the middle height and the highest, the view is as far between the view at rest at each as the drawer is between the heights (`raisedView` in `web/main.ts`, `between` in `web/ui/alone.ts`, `raised` in `web/ui/focus.ts`): what is framed goes straight from one place to the other, its size changing by as many times each step, never past either. The margins kept for the tools go the same way for a view that is Fit.
- **A touch on the grip** moved the drawer the wrong way for a frame first, where the frame's time was earlier than the touch's. No longer.
- **Checked**: type check, tests, build; in a headless browser as a phone, the canvas's size read at every frame, the drawer dragged and stepped between all its heights both ways, going through Circle's list and with a part of Circle and of Garden open: nearly three times its size on the way before, never past it after. Not tried on a real phone.

### Step 390: the motions in an empty Motions (the owner: "The motions empty state is ambiguous")

With nothing moving a thing yet its Motions view was blank, with no way to add one: a motion was made only from a value's link (left open at step 305).

- **Empty, the view is the motions themselves** (`web/ui/motion-picker.ts`): a picture each under what plays them, By itself, Tap, Hold and Finger, the person's own first. No sentence says what to do. Those that only work a number out for others (eases, tap count, state ...) are left to a value's link, and one with nothing to move here is not shown.
- **One touched is on the thing at once**, on what it usually moves, and its own level opens to change it. A path is not asked about, as the tray does: it is moved by its scale, its turn or its place, and tinted only if it has a line or a fill (`movedOnWhole`, `web/ui/links.ts`).
- **With some, ＋ Add** beside the title opens the same tiles, a level under Motions. In the lowest drawer both are in its one row. The last one removed, the tiles are back.

Checked: type check, tests, build. In Chromium on an emulated iPhone 13: every motion shown added to a ring and undone, several on a circle held in a ring, one removed and undone, the drawer at its lowest and tallest; and at 1280 by 800. No page errors. Not tried on a real phone.

### Step 391: a ceremony of its own for every built-in scene (the owner: "make all the presets work in the session")

- **The other thirty have a closeout each** (`CEREMONIES`, `web/ceremony.ts`): the singers of Choir leave one at a time, Orbitals' worlds fall into their sun, Loom's cords are drawn out of one another, Lace is unpicked from its edge, Particles' last sparks fall. A scene of one's own still gathers in the middle (`GATHERS`).
- **No dark spot where a lit body was**: a wide light that stays as a scene's ground lightens what is inside its radius, meant for the body over it. That goes with the first parts now (Choir showed it).

Checked: type check, tests (every built-in scene begins to close from where it is and leaves nothing), build; the thirty new ones drawn at five moments of closing and looked at. Not tried on a real phone.

### Step 392: a hold that holds, and a tap that is only a tap (the owner, listening on a phone: "Held is choppy and not continuous like a real sustain"; "bug occurs at higher pitches, so there might be some speed up going on and an assumption that the playback marker will always stay the same for every variation of that part"; "A tap shouldn't trigger a release in the voice")

- **The cause, as the owner guessed.** A step lasts its gap's worth of time, but reads `lasts * rate` seconds of its stretch, and was cut where the stretch ran out. An Arp's own pattern goes two octaves up, four times as fast: on the example's tail, 42% of a held Arp two octaves up was silence, 27% a twelfth up, none at pitch.
- **A step that runs out goes round** (`Step.round`, `voiceStep`): where a step of many would stop before the next begins, it lasts its time and goes round the later part of its stretch (from 40% in to its end), on the audio node's own loop, from one upward crossing of zero to another so the turn does not click (`playStep`); `mixed` in `web/sources/blended.ts` measures it the same way. Grains and a part played once are as they were.
- **Sustain, a way to hold** (`HOWS.Sustain`, first of those that suit a hold; a behaviour of that name): the stretch read on at its own speed in steps 80 ms apart, each two gaps long and starting where the last was a gap on, so where two overlap they read the same sound and add up to it unbroken; once through, then round its later part, one join a round, each step lifted to the same loudness. On a decaying tone its loudness wavers 0.2 dB over a second and a half, where Freeze wavers 15 and Arp 7. Whatever the tempo, and at any pitch.
- **A tap plays its touch alone** (`lifted` in `createPerformer`): Let go is heard only after a hold, a touch of `HOLD_AFTER` (a fifth of a second) or more; what a tap struck rings out. A voice with nothing on Touch holds from the first instant, so the shortest touch of it is still a hold let go (a beat on Roll or Wind up plays as before). Blend's picture of a tap is the touch alone.

Not listened to here: measured, tested, and run on an emulated phone.

### Step 393: every preset in the session (the owner: "The session should, for now, pull in all of our presets, not just a specified few ... make all the presets work in the session")

- **All 40 built-in scenes** are gone through (`JOURNEY`, `web/session.ts`): the ten there were, in their order, then the rest with those alike kept apart, black and white after colour, a whole screen after a small thing. One added to the studio later joins at the end by itself. The person's own scenes are not in it.
- **Nothing was missing for them to play**: a scene in a session is run, drawn, heard and touched as the studio's are (`web/play.ts`).
- **A scene combed is not flicked away.** Pelt, Fur and the other textures are played by stroking them, which is what a flick is. A quick stroke within a second and a half of one that was no flick is the scene's (`PLAYING`). The first quick stroke across still goes on.
- Each closes in a way of its own (step 391).

Where this goes (the owner): sets of scenes designed for a session, and people publishing their own scenes into a set when they are ready. Not built.

Checked: type check, tests, build; on an emulated iPhone 13, each of the 40 seen, tapped and held, and the next asked for: each answers, and the next is there within 50 ms (90 after Fault). All sound but the Circle, which has no voice; Pelt and Fur sound as they are stroked, as in the studio. Warp and Fault, which cover the whole screen, are drawn at 20 and 15 frames a second by this machine's software; not tried on a real phone.

### Step 394: the loading ring stays where it is (the owner: "the loading indicator might jump up for like a frame and resolve itself back")

The ring and its name stood a fixed way up from the window's foot, on the page left and on the one that opens. Installed on an iPhone, a new page can start a status bar short until its layout is known (WebKit bug 301108, `web/index.html`), so for that long they stood that much higher.

- The page left hands on where they stand, from the top (`foot` in `web/opening.ts`), as it does the picture; the next puts them there, kept inside the window if that is turned meanwhile.
- **Checked**: type check, tests, build; on an emulated phone with the new page's window made 59 px short as it arrives, the ring was 59 px higher before and does not move now, in Play and in Edit; opened from the studio in the same page and in another, and from the studio reached from a session, it never moves. The cause is worked out from that, not seen on a real iPhone.

### Step 395: a colour is one dot, and the scene follows it (the owner: "The color chooser is awkward", "And it has two dots")

- **One dot.** In the lowest drawer the strip for how vivid was hidden but its handle was not: half a second dot showed under the field. It is gone, and at the other heights the strip's handle is a bar, a slider's, so the dot is the colour's alone.
- **Room.** The field is the whole of the lowest drawer's row (34 px in a pill before, 48 now), and 200 px at the highest. Its dot stays inside it: the ends are 12 px in, and the field is painted as a touch reads it (`alongField`, `web/ui/colour-pad.ts`).
- **Seen as the finger goes**: the scene takes the colour while a finger is on the drawer's field or strip, as it did from the pad on the scene (`tinting`, `web/main.ts`); before, only on letting go. One edit still, on letting go.
- **A grey has somewhere to go**: its field was grey all over. It shows colours, and gives them (`fieldChroma`); how vivid at 0 makes it grey again.
- Not in the lowest drawer: how vivid. The drawer raised, or the drop on the scene, has it.

Checked: type check, tests, build; on an emulated iPhone 13 a circle at the three heights and one held in a row, a colour dragged, made grey and coloured again; at 1280 by 800, and the pad on the scene. Not tried on a real phone.

### Step 396: what an empty view says, and what to press (the owner: "Extrapolate from the motions tab other potential empty views and provision a reasonable message and CTA")

Every view that can hold nothing was opened in a blank scene. Several were blank, some said a word or two ("No loops", "nothing") and none but the sounds' cards had a way on. Each now says in a few words what is not there yet, over one button that puts it there (`emptyView`, `web/ui/empty-view.ts`). This is the one place the UI has a sentence: elsewhere still no explanatory text (step 191).

| Where | It says | Its button |
|---|---|---|
| The scene's list, and a component's | This scene is empty | Add a shape |
| Motions and States of an empty scene | No shape to move yet; No shape to give states yet | Add a shape |
| Play, with nothing in the scene | This scene is empty | Add a shape |
| Motions, States and Voice of a thing | Nothing moves this yet; No states yet; This makes no sound yet | the tiles and buttons already there |
| All, and the docked Inspector, filtered | Nothing moves here yet; Nothing changed yet; No value named "…" | Add a motion; Show all; Clear |
| Mix: Loops and XY | No loops yet; with nothing on the pad, Nothing to loop yet | Record a loop; Import a sound |
| Mix: Slices | No sound with beats to slice | Import a sound |
| The loop editor | No loops yet | Record a loop |
| A folder of sounds | No sounds of your own yet; The sounds in this folder were deleted | Import from a file; Import others |
| A sound's lane | No drag in this sound yet | Edit, already there |
| The Graph | Nothing plays this yet; This expression was removed | Add a motion or a shape; Back |
| The Timeline, the Console | Nothing here to follow over time yet; No events yet | Add a shape; Play the scene, or Show all |
| What can move a value, searched | Nothing named "…" | Clear |

In the lowest drawer the words and the button are side by side. Found on the way: Mix's Slices drew nothing at all, not even its "No beats", as what it had drawn last was marked the same as nothing.

Checked: type check, tests, build. In Chromium on an emulated iPhone 13, nearly all of the table on screen and its buttons pressed; the Inspector at 1280 by 800. Not tried on a real phone; the loop editor's and the removed expression's were not opened.

### Step 397: grains in step with one another (the owner: "Held is choppy and not continuous like a real sustain"; "Proceed with next action items")

The research's next items were checked against the code before anything was built, and two fell away. A moment's loudness is already its loudest fifth of a second, not its average, so a hit is not read low as the research supposed. And where two moments meet is not known ahead (what is held is wherever it is when the finger lifts), so how alike they are there cannot be measured: by chance they add as powers, which is what the fades already assume. A rise shaped to that was tried and changed no join in the model, so it was left out.

What measuring did find: a held Freeze of a plain tone wavered 15 dB from one 20 ms to the next. Its grains are read from places a little apart, so their waves met by chance, adding here and cancelling there, 48 times a second.

- **A part's cycle** (`Ground.cycle`, `groundOf`): how long one cycle of the sound lasts in each part that has a pitch (`pitched`, the measure Blend already uses), worked out when first asked; none for noise.
- **Each grain is read from the nearest place in step with the rest** (`voiceStep`, its `turned`): where the wave is as a grain starts is how far the grains before it have read, each at its own speed, kept by the performer for each run; the grain's place is moved by less than a cycle to match. So they stay in step as the pitch glides. Freeze on a decaying tone: 14.7 dB of waver to 0.2; Hum's hold, whose pitch falls as it is held: 17.8 to 0.4. A sound with no pitch plays as before. Sustain reads on unbroken and needs none of this.

Not built: a tail whose level follows how long the hold lasted (a moment let go already comes in at the loudness heard then), room made by band. Not listened to.

### Step 398: a touch finds only what is drawn (the owner: "it's possible to click a component that isn't visible because it exists in the tree, but it's just being hidden because of the scoping we provide when editing a component")

- **The cause.** Going through the list, the rest of the scene shows dulled and can be touched (step 284). With Fit on, the dulled scene is not drawn, but a touch still found everything in it: on the circle, 39 shapes that were not on the screen.
- What is drawn and what a touch finds now go by one answer, `restShows` (`web/main.ts`): dulled, the rest is touched to choose it; gone, it is not. Nor is the path of a thing that is not drawn itself.
- **A touch where something hidden is** is a touch on empty space: what is chosen is let go of, or a level up, as anywhere outside.

Checked: type check, tests, build; on an emulated iPhone 13, Circle and Garden, every view (the list, Alone, Fit, Transform open) with a shape, a group and a copy chosen, the whole view touched on a grid: nothing found that is not drawn. Not tried on a real phone.

### Step 399: a whole thing has its handle on the scene (the owner: "When selecting the move tool, I don't see like a handle to move the thing anymore ... it's in an inconsistent state")

Transform open on a whole entity (a scene's one holder of several shapes, or a thing in it) gave its x and y in the drawer and nothing on the scene: only a shape, a copy or a group had a box. It has one now (`Boxed.whole`, `sidesOfWhole` and `dragWhole` in `web/main.ts`; `placingWhole` in `web/ui/focus.ts`): round all that is seen of it and of what belongs to it, with ✛ at its place. Dragged by ✛ or anywhere in the box, it goes with the finger, catches on the canvas's middle where Snap is on, and is one edit on letting go; tapped, the shape there is chosen. Only while Transform is open, as nothing else of it is shaped on the scene. No ↻ or corners: an entity has a place, and no turn or scale.

Not yet: caught on the middles of the things beside it; its numbers in the drawer change on letting go, not on the way.

Checked: type check, tests, build; on an emulated iPhone 13 with the drawer at its lowest, a scene of one thing and one of two: dragged by ✛ and by the box, caught on the middle, undone, and with the tools hidden. Not tried on a real phone.

### Step 401: a motion picked for any value (the owner: "There's a lot of presets, but there's nothing to target them at ... you can assign an expression on individual properties"; "we just have to allow targeting from an empty state")

The motions of an empty Motions view (step 390) each went on what they usually move, chosen for the person and not said.

- **Move**, a row over the motions, holds every value the thing has, its place first: touched, the next motion goes on it; several, on them all, as one motion. Only the motions that can move all that is picked are offered. In a view of several things, **On** picks which one first. The same row is in ＋ Add.
- **None picked, as before**, and each motion's tile now says what it will move.
- **Once added, what it moves is open** in its own level, with how far, unlink and + Target. + Target offers a thing's place, turn, scale and opacity too (it did not), leaves out what the motion cannot move, and starts at the amount a link on that value does.
- **Downward from the top.** A motion put on a value already at the top of its range, as an opacity of 1, starts at an amount below 0: above, nothing showed. A link made from the value's own row does the same.
- In the lowest drawer it is one control at the head of the row, for one value.

Checked: type check, tests, build; on an emulated iPhone 13 and at 320 by 568, a circle breathing by its opacity and spun by its turn, a pulse on a star's turn and opacity from the whole scene's view and then its place, the lowest drawer, undo; a tint on a colour at 1280 by 800. Not tried on a real phone.

### Step 402: formula, motion and value (the owner: "I might have to rename expressions to be formulas, because if expressions map input to output, then by definition they're formulas"; "Go ahead with formula")

"Expression" meant two things: a piece of the library, and the one line on a value (step 365). Now each has its own word, and "expression" is neither.

- A **formula** is the line on a property that turns what it reads into its output. A **motion** is a named, ready-made piece it can call (pulse, breathes, one of the person's own). A **value** is anything resolved that a formula can read: a component's position now, a tap's strength, time.
- **In the UI**: Save motion, "This motion was removed", "back to the motion's own", "a formula …" among a step's selectors. The rest said motion already.
- Messages, comments and `CLAUDE.md` say the same. Step 365's rule, say "expression" and never "formula", is taken back.
- **Not renamed**: the code's names (`ExpressionDefinition`, `web/ui/expression-view.ts`), and `expression` in a scene as it is kept, so everything saved on a device still opens. The input called expression (the pedal) keeps its name. Older steps, plans and mockups are left as they were written.

Checked: type check, tests, build; on an emulated iPhone 13, a motion opened and its button read. Not tried on a real phone.

### Step 403: Try, what is being edited played as it is edited (the owner: "editing mode, there should still be a way to interact with the canvas in order to test out behaviors and responses in a quick iterative fashion ... play plays the entire scene, whereas the interaction is scoped to the component under edit")

Edit's touches choose; only an entity's States had a way to play it. **Try**, a button in the scene's corner across from the eye (`#sceneTry`; `triedNow` in `web/main.ts`), makes a touch on the scene play instead, and stays on while values, tabs and rows are changed, until it is pressed again.

- **As in Play**: a tap, a hold, a drag and several fingers go through the same gestures (`web/ui/gestures.ts`), as strong as where they land; F and J too. The finger may land anywhere on the scene.
- **For what is edited alone**: the entity chosen, or the one lit in the scene's own list (`triedAlone`); the rest of the scene, its camera and what follows a finger elsewhere hear nothing of it. What shows is that by itself: a shape with all it holds (`wholeOf` in `web/ui/alone.ts`), or with a value open that shape alone; In scene still shows the rest. With the scene's effects chosen, it is the whole scene.
- **Heard**: voices sound for what is tried, and of a part only those on it, in it or on the whole entity by touch (`triedHere`, `tried` in `web/voice-touch.ts`). A loop records none of it.
- **Nothing drawn over it** to drag. Pan and Try put each other off; a driver in hand still takes the touch, to be linked. It is there with the drawer at its highest, where values are tuned.
- States' own Try is the same switch.

Known: a motion is an entity's, so where one part is tried the others answer too, unseen. What an entity announces still reaches others by the scene's routes.

Checked: type check, tests (`test/alone.test.ts`), build; on an emulated iPhone 13, Circle, Hum, Mandala, Comets and Garden, whole and by a part: who hears a hold, in Try and in Play, and the sound measured; a width changed with Try on and held again; a state held and tried; 320 px wide, on its side, and at 1280 by 800. Not listened to, and not tried on a real phone.

### Step 404: the views at the drawer's foot, and no tab bar (the owner: "my thumb doesn't like to go up where the ribbon is"; "let's get rid of the scenes and sounds and have sounds be something that's surfaced when we're interacting with voices instead ... we take back the bottom space")

On a phone, upright or on its side:

- **The views** (Transform, Shape, Voice ...) are a tray of their own at the drawer's foot at every height, under what they switch, the one open a filled tile (`.canvas-views` in `web/index.html`; before and after in `docs/mockups/drawer-tools.png`). At its lowest the toolbar is over the tray, and ‹ beside it. On a larger screen they stay under the trail.
- **No tab bar**: Scene and Sounds are gone, and the scene has their 56 px. The drawer ends at the screen's foot, over the home indicator's strip (`--inset`).
- **Sounds from a voice**: what a voice plays is chosen among None, Tone, Import, Make, All sounds and the sounds themselves; All sounds opens the scene's list, with Even out, Make and Import, and its ‹ goes back to the voice. A pencil in a voice's head opens the sound it plays to edit, its ‹ back to the voice too (`bring`, `manage` in `web/ui/voice-view.ts` and `web/ui/sounds.ts`). In Play, + Sound on the pad is as it was. On a larger screen the dock keeps its Sounds tab.

Not yet: from the drawer at its lowest, the pencil is not shown (the head has no room).

Checked: type check, 1,369 tests, build. On an emulated iPhone 13 at the three heights, on its side, and at 1300 px: a tone added, drums imported from a voice and played by it, that sound opened and left, the list opened and left, Make opened, a state held, Play and back; no page errors.

### Step 405: what can be removed has its bin on its own row (the owner: "the delete button should be right next to it. I shouldn't have to go down and scroll to find it", "Extrapolate from that for similar instances")

Shapes, groups, effects and sounds had a bin on their row already. These did not:

| Where | Before | Now |
|---|---|---|
| A motion's row (the Motions tab, and the Inspector's cards) | Remove at the foot of its card, opened and scrolled | a bin at the end of its row, open or closed, with Undo (`rowBin`, `web/ui/behaviours.ts`) |
| A mapping's row | the same | the same bin |
| States, listed | under ⋯, once opened | each state a row with its bin, its arrows under it each with theirs; an arrow opened has the bin over it in place of ⋯ |
| A machine of one's own | Forget, under ⋯ | a bin beside it, where it is added from |
| A motion on a slot's value (Slots) | on another page | a bin at the end of its row |
| A loop in Mix | in the tools of the one chosen | a bin on its card, its zone offering Undo as when it is let go |

Left as they are: a layout's step and a group of copies (chips; the one pressed has its bin beside its name), and a state in its own view, still under that view's ⋯.

Checked: type check, tests, build; on an emulated iPhone 13, a motion removed and undone, a state, an arrow and a saved machine removed, a loop removed in Mix, a motion on a slot's height removed; at 1280 by 800 the Motions tab. Mappings' bin is the same code, not pressed. Not tried on a real phone.

### Step 406: the emitter, a group whose copies are thrown (the owner: "Let's go ahead with the particle generator")

`docs/particles-plan.md`, steps 2 and 3, "As built". Proposed as a group over a pool; built as an arrangement whose copies are used again (`emits`, `src/scene/emit.ts`), as formulas now read what moves, so everything a group has (its layouts, slots, layers, levels, links) is an emitter's too.

- **`emits: {life, rate, on, pace}`** on an arrangement: `count` the most at once. Its copies' formulas read `age`, `life` and `throw`; `t` is how far through its life each is, so any layout lays it out by time; `thrown(x)` is what `x` was at the throw.
- **`pace` slows all of it, lives included**, so a long hold no longer ends sparks close to where they began.
- **Library steps** `flies`, `winds`, `falls`, `comes and goes`, offered only on an emitter.
- **In Edit**: Emitters in Add, six to start from; `throws` under Layout, with rate, life and pace to link; the copies a rate, or a link on it, needs are made (`roomed`).
- **Particles**' fountain is one, in place of a template and a route.
- A link on a layout's knob, written again as the same formula, stays a link (`write` in `web/ui/expression-edits.ts`): it became a formula.

Not built: an emitter's copies as lanes, so past some 200 sparks a pool is cheaper, and Vigil keeps its own.

Checked: type check, tests, build; on an emulated iPhone 13, Particles in Play, a fountain added to a new scene, its rate dragged and linked to a hold, and a tap burst added and tapped. Not tried on a real phone.

### Step 407: one kind of state, and Pebble's moods made of it (the owner: "There seems to have been drift in the state management system. Pebble is showing mood")

States became charts in step 334, but the scenes made before kept state machines in their nodes. The States view listed those as cards that could only be read, under "No states yet".

- **Pebble, Locket and Seasons have charts** (`chartBy` and `looks`, `web/scenes/build.ts`): each state opened, changed, renamed and joined by arrows as any. Pebble's moods and Locket's rings are the whole entity's, Locket's count of taps inside its first; Seasons has three, on the leaves, the trunk and the sky. They play as before to a tenth or so of a second, with these differences: a hold soothes Pebble as it begins, not half a second in; dusk falls faster at first; a ring opens faster at first.
- **What is remembered says how far back it looks**: `tapCount(hit) in 0.75` (`memoryOf`, `src/scene/chart.ts`), "looks back" on an arrow's condition. Three quick taps are a count over 2 in 0.75 s.
- **`rises` at the start**: a condition that is so from the beginning has not become so. "Not tapped" took its arrow as a scene opened.
- **The States view** (`web/ui/states.ts`): where the states are another part's or the whole's, a row says whose and which is on, and goes there (`elsewhere`). "No states yet" is said only where there are none. A state inside a motion (a swing's excited) says which motion it is in.

Not done: Vigil keeps its machines, as its phases count strikes and time a pattern, which a chart cannot say yet; its cards, and those of copies of these scenes kept from before, are read only. A chart's states cross over by an ease, never by a curve.

Checked: type check, tests, build; the three scenes run through the same touches before and after, side by side; on an emulated phone, body's States, the way to Pebble's, a mood opened and a condition changed, and Seasons; at 1300 px the diagrams. Not tried on a real phone.

### Step 408: one box round a group (the owner: "the border boxes on all of the components is a bit hard on the eyes. Just show the bounding box over the entire group")

A row in the list's band is boxed in the scene (step 273); a group of up to 24 copies had a box on each, which buried it. Now whatever the row holds has one box round all of it (`markPointed` in `web/main.ts`), measured from its shapes' own boxes (`filled`) rather than from how far each reaches, so it sits close round what is drawn.

Checked: type check, tests, build; on an emulated iPhone 13, Tapered, Bars, Lotus and Garden, groups and single shapes. Not tried on a real phone.

### Step 409: a strand and a ribbon can be edited (the owner: "I didn't even touch a formula")

The first colour picked on a strand or a ribbon was refused: `the formula "size * 0.2 * sin(pi * (0 / 13))" reads "size", which is not known here`. A library shape edited is written out as a plain shape, its knobs worked out to numbers; a formula that reads `along` cannot be one number, and was left as written, reading a `size` that is only known inside the entry.

- **Its knobs put in**: such a formula stays one, with the knobs it reads written as their numbers, `60 * 0.2 * sin(pi * along)` (`withNumbers` in `src/scene/formula.ts`, used by `openShape`). `shapeOf` in `web/ui/components.ts` was a second copy of the same code and now uses `openShape`.
- Nothing kept was harmed: the refused edit was never saved.

Known, as for every library shape written out: what was a share of its size is then a number of its own, so a size changed later does not carry the thickness and rise with it.

Checked: type check, tests (`test/ribbon.test.ts`: six library shapes written out are the shapes they were), build; on an emulated iPhone 13, a strand and a ribbon added to a new scene and a colour picked, refused before and taken after, and the scene reopened.

### Step 410: an empty scene offers no effect (the owner: "Special case for an empty scene, the add an effect shouldn't be there")

With nothing in a scene, or in a component, there is nothing for an effect to change: ＋ Effect is not in the header until something is added, and goes again if the last thing is taken out.

Checked: type check, tests, build; on an emulated iPhone 13, a blank scene, a circle added, and undone with the effects open.

### Step 411: an emitter works with any formula (the owner: "Iterate on the particle generator. So that it works with any expression, or formula, rather")

Every value of an emitter was tried with every kind of formula. What refused one, or lost it:

- **Places** (across, down, turn, scale, opacity, along, width, height), of any group and not only an emitter, read numbers alone. They now read the scene, motions, and what they are held by: a particle fades by `1 - t`, an emitter follows `finger.x` (`writtenIn`, `movedPath` in `src/scene/arrange.ts`). A link on one goes on from its formula; dragged by hand, it is a number again.
- **A layout inside a particle** (a burst's ring) had no formula on its settings: each is now a value like any other, with its copies' words and its holder's (`heldIn` in `web/ui/formula-edits.ts`).
- **A library shape's values**: its colour, stretch and the like could not take a formula until one had been changed to a number, and a formula on its size took the shape's values out of the drawer (`openShape`).
- **When it throws** was steadily or each tap. **when** is any formula: one is thrown each time it comes on, `hold`, `wave(time) > 0.5` (`on`). A tenth is on, so a spring settling is not a second throw, and a second hold is.
- **Rate and life as formulas** throw as many as they say: the copies are made for the most they may come to (`rangeOf`, `roomed`).

Following the finger, looking at it and going to a touch are still linked, not written in a formula: they go by where a thing is.

Checked: type check, tests (each value of each emitter offered takes a formula, keeps it and runs), build; on an emulated iPhone 13, a fountain thrown by `wave(time) > 0.5`, placed by `0.5 * finger.x + 80 * wave(time)`, its sparks sized by `t` and a swell. Not tried on a real phone.

### Step 412: a formula's keys in named rows, its field kept in view, and its units (the owner: "not very obvious in terms of what the difference between the top row and the bottom row is", "you lose the input field when scrolling down", "there is no notion of units on any of these")

The formula editor had two rows that looked alike: the shape's other values as pills, then everything there is in one long row, those values among them.

- **A row for each kind of thing**, named at its left in its colour: Properties, Inputs, Copies (only where there are some), Motions, Maths. Nothing is in two of them. While a word is typed, one row of Matches takes their place. Properties are white, as they were too near the inputs' orange.
- **The field stays**: it, what it comes to or why it is refused, and Done (now a tick in the field) are stuck to the top of the drawer; the rows scroll under them.
- **Units**: each key says under its name what it gives: `time` seconds, `hold` 0 to 1, `tap.x` px, a property what it is now ("60 px"), a motion what plays it. Once a formula reads `time`, its key counts. `web/ui/formula-units.ts` has them, a property's told from its kind (`unitOf`).
- **What it comes to, live**: `= 12.4°` and `+1° each second`, so what `time` alone does is read rather than guessed; under the line when it is not being typed too. It was worked out at rest before, and stood still at `= 60` as the shape grew. Copies are told from the least to the most, with a speed where they share one. The speed is told over half a second of the scene's own clock, so a pause keeps it (`Pace`).

Known: a layout's knob, a place that each copy works out, and a curve along a shape are shown nowhere in the scene as one number, so they are told at rest and say so. Properties go by the names a formula reads them by (`fill.l`), not their labels.

Checked: type check, tests (`test/formula-units.test.ts`), build; on an emulated iPhone 13 and at 320 px wide, a line's turn and length and a ring's circles, typed with `time`, scrolled and finished. Not tried on a real phone, nor with its keyboard up.

### Step 413: every formula well formed (the owner: "that formula area is a case study for other potential points of failure. So just ensure that all of our functions are well formed")

Step 409's fault was a formula nobody wrote, refused once something beside it was changed. Everything that brings a formula was tried the same way: every shape, layout, step, selector, composition and emitter, every group of the page's scenes, each kind's box and handles, each value at rest and at both its ends, and every word the formula editor offers, written where it offers it. What that found, mended:

- **A shape whose size is a formula lost its controls** (`10 + 2 * index` on a circle in a ring): nothing of it could be changed again. Found in step 411 too, and mended there.
- **A shape by itself lost its group's functions** when it was written out.
- **Tapered, Iris and Saw blade** divided by a blade's size, refused at 0: now by no less than 1.
- **Words offered, then refused**: `near`, `tap.far` and `finger.far` in a library shape's size are now worked out; `scale`, `angle` and `opacity` (and `x` and `y` of one shape) are what they are at rest where none is written; a circle's size no longer offers its other values, a group's place its line and fill where none is set, nor an emitter's rate a pace that is not written; motions that go by where a thing is (follows finger, looks at finger, goes to touch) are linked, so no longer offered as a call.
- **An emitter's life by a formula** that comes to 0 when nobody plays (`hold`) is kept from 0.1 to 20 seconds, not refused.
- **What moves by a formula left its group unreadable to the editor**: an emitter's life, and a composition's settings, written with `time` or a motion could not be read for the guide, the marks and the thumbnails. They are now read as with nobody playing (`lifeOf`, `resolveArrangement` in `src/scene/arrange.ts`).

`test/well-formed.test.ts` keeps all of it: a new entry, scene or word that breaks one of these fails there.

Not covered: what a person writes may still divide by nothing and is then refused with why, as they write it.

Checked: type check, tests, build; on an emulated iPhone 13, a ring of strands sized by a formula opened, its size there to change, and a colour picked.

### Step 414: an arrow's views are the drawer's (the owner: "the transition editor is a bit verbose. It should be laid out in a way where categories align with the toolbar. And the controls found in each of their views")

An arrow between two states said what it waits for in rows of fields, and picked it from one long list with chips of its own over it. Now, while an arrow is open, the drawer's views are its own (`views` in `web/ui/state-chart.ts`, shown by `gathered` in `web/ui/focus.ts`):

- **Input, Transform, Shape, Appearance, Voice, States, Time**, in the toolbar's place, with its names, icons and order; only those there is something in. A dot marks each that the arrow waits for something in. Motions and All are not there: an arrow cannot read a motion.
- **Each has the tiles its view has**: the same values under the same names, a width and height in pixels, a colour one swatch (`valuesShown`, one list for both). Of several things, whose they are is a menu at the head of the tiles; of a group's copies, which copy (this, nearest ...) is another.
- **A tile touched is what is waited for**, and its slider under it sets the line, over or under, with where the value is now marked on it. What is played or a state is on or off. What is remembered of a tap (count, pace, since ...) and a colour's three numbers are a menu beside the slider.
- **Time** has how long the state has been on, and how long the crossing takes.
- **On top, what it waits for**, a chip each, lit while so; ＋ for one more, any or all, and the chosen one's bin. The row that drew the arrow again under its own name is gone, as are Find and the ten seconds' picture of what is only on or off.

Not changed: what a state itself goes by ("By a value", under a state's ⋯) is still picked from the list.

Checked: type check, tests, build; on an emulated iPhone 13, Pebble (each view, a line dragged, turned under and undone, several conditions), a group's copies in Bars, at the drawer's middle and highest; 320 by 568; and 1280 by 800. Not tried on a real phone.

### Step 415: a place has no ends, Back in words, and the move pad is the canvas in small (the owner: "there's an arbitrary cap to the position tool"; "there's no way to go back"; "the middle of the pad of the scene isn't the middle of the move pad"; "there has to be some way of telling the user that you're moving it relative to something else")

- **No ends to a place** (`open` on a `Scale`, `placeScale`, `web/ui/number.ts`): across and down had a track of 100 either way, and a whole entity's never grew. Its track is now 200 either way; dragged past its end it goes on, and let go of, the track doubles until the value is clear of its ends. Everywhere a place is set: a part, a group's path, what a copy holds, a whole entity, and the Inspector. A whole entity's x and y are called across and down, as a part's are.
- **The way out of a value**, with the drawer at its lowest: ‹ alone beside the views was not read as it. The tray holds **Back**, in words, then the values beside the one open, its own pressed (`besides` in `web/ui/focus.ts`); pressed again it is let go of too. The views come back with the level. No tick or Done: changes are live.
- **The pad is the canvas in small** (`placePad`, `web/ui/visual-controls.ts`): it was drawn about 0, 0 of the numbers, each way at its own scale. Now the canvas's middle is the pad's, both ways at one scale, and the dot is the thing's own middle on the canvas, in a turned group too; what is off the canvas has the pad drawn smaller. While it is held the whole canvas shows above, not the close view the thing would leave.
- **What a place is measured from** (`standing` in `web/main.ts`): said under the pad ("Measured from Scene 1's own middle, 99 to the left of the canvas's middle"), and where it is not the canvas's middle, a ring there tethered to the thing, on the pad, and on the scene while across or down is open or the pad is held (`drawOrigin`). The centre guide of the canvas is called "canvas", as the scene's name is also that of what it holds.

Known: on the pad a finger's px is some 2 units; the sliders are finer. A copy's own place in a layout that drifts is said as it was when the pad was last laid out.

Checked: type check, tests (`test/number.test.ts`, `test/place-pad.test.ts`), build; on an emulated iPhone 13, a line moved past 1,200 by its slider, Back and the pressed value, a line in a scene moved aside, a row turned 90 degrees, Garden's fireflies and one of them; at 1300 px, Circle's beads. Not tried on a real phone.

### Step 416: a path is a curve first (the owner: "sometimes I just want to create a curve. The placement of components within a path has to be opt-in by default")

A path added came with twelve empty slots to fill, though a curve was often all that was wanted. The owner chose the journey as mocked up (`docs/mockups/plain-curves.html`): a line, and things on it only from Place.

- **A path arrives drawn** (`curveOf`, `web/ui/compose.ts`): a stroke of 6, nothing in `each`, no slots, no ×12, open on its **Curve** view, which has its line's kind and knobs. Nothing marks it as a curve: a layout that is a line (`line` on its library entry) with nothing along it is one (`isCurve`, `src/scene/arrange.ts`), so an older scene's empty path becomes one too, and what already holds something is as it was.
- **Place** is a view of its own, empty until a shape is picked in it: then how many, along, its size and colour, **face along**, the line on or off, and **Take off**, which leaves the line, drawn. The Slots view is there only once there is something along it.
- **A free curve** (`curve`, `src/library/entries.ts`): two to eight points, dragged on the scene, one put in by a tap on the line, one tapped to be removed; `bend`, and ends that meet. Its copies are about evenly apart along it, found by formulas alone, so its points can be linked. `pick(n, a, b ...)` is new in formulas for it.
- **face along**, a turn step: each copy the way the line goes there, for any path, from a little before it to a little after (`headingOf`).
- **spiral** is a new one (`coil`): as long however many go on it, by its turns and its radius. The one before grew with its count; scenes that use it keep it, and it is offered no more (`former`).
- **Grid, hex, seeds, scatter and jitter** are among Add's Layouts: they are no line. Paths in Add are drawn as their lines.

Known: a nested path's points are numbers in its Curve view, not handles, as they are on every copy. A free curve's middle pieces cost more to trace than the others'.

Checked: type check, tests (`test/curve.test.ts`), build, bench; on an emulated iPhone 13, a curve added, a point dragged, added and removed, its ends joined, lines put along it, faced along, its line hidden, all taken off and undone. Not tried on a real phone.

### Step 417: what is chosen keeps the rest of the scene round it, dulled, in every view (the owner: "it should still dim the other components in order to suggest to the user that, hey, this is relative to the actual scene itself. Because when you select a component, the rest disappears")

Since step 284 a view of a thing's values showed it alone, but at its place in the scene: neither a view of it by itself nor of the scene. A rectangle filling every slot of a row lost its other two copies.

- **Dulled in every view** (`want` in `watchAlone`, `web/main.ts`): Transform, Shape, Appearance and the rest, as while the list is gone through; the other copies of the same fill are dulled where they are, and move with it. A value written as a formula still shows the whole scene, and Try still plays the thing by itself.
- Alone in the switch, and Fit, are as they were: a view of it by itself is asked for. One clear way into that is being built apart from this.
- What the list last pointed at no longer lights a row while a view is open.

Checked: type check, tests, build; on an emulated iPhone 13, a rectangle in every slot of a row, its Transform, Shape and Appearance, at the usual height and the highest, across changed and the pad dragged, Alone pressed. Not tried on a real phone.

### Step 418: a component editor, apart from the scene (the owner: "there has to be an obvious component editor that works with editing the component in isolation of everything else. So that way it's very clear that you're working relative to the scene or you're working relative to the component itself")

The switch over the scene (Alone, In scene) and Fit were three half-ways between the two, put away with the other tools by the eye, and nothing on screen said which one was on. There are two places now.

- **In the scene**, always: what is chosen where it is, the rest dulled (step 417). The switch and Fit, with its canvas in small, are gone.
- **Edit alone**, a button in the scene's corner while something is chosen, there with the tools hidden too, opens the component editor on it, or on the row lit in the list (`isolate` in `web/main.ts`). A bar across the top names it, says how many copies change with it, and has **Done**; it is in the middle, as large as fits, on dots with a frame round them, with no canvas's edge and nothing else drawn.
- **Nothing of its place there**: the Transform and Slot views, ✛, ↻ and dragging it are the scene's (`IN_SCENE` in `web/ui/focus.ts`, `handlesNow`). A turn and a scale go with them, being in what holds it; its own size is in Shape.
- **It stays on what it holds** (`isWithin` in `web/ui/alone.ts`): gone into, added to, tried, zoomed. A touch beside it does not leave; Done, or going above it by the trail or ‹, does, and the scene's view is as it was left.

Known: the scene with something chosen and nothing dulled is seen in Play, or with a layer's blend or a formula open. On a desktop the Inspector under the list still has every property, Transform too.

Checked: type check, tests (`test/alone.test.ts`), build; on an emulated iPhone 13, a bar of Bars from its Transform, zoomed, dragged, tried, with the drawer at its highest, Done, and out by the trail; Garden, Mandala, Circle and Hum, with Add opened inside; 320 by 568, 844 by 390 and 1280 by 800. Not tried on a real phone.

### Step 419: Slots, two pictures

The Slots view was a wall of tiles, eight values and a motion, with nothing to say which mattered. The owner chose two pictures (`docs/mockups/slots-pictures.html`), and asked where formulas are linked.

- **At rest** (`web/ui/slot-pictures.ts`): the slots drawn as they are given, with a handle for height, width, turn and scale, and strips for hue and opacity. What is touched is the value in the line above.
- **Touched**: a line a slot, the motion drawn on it as it answers (`motionShape`, the motion stepped by itself), dragged sideways to be later and by its top to be stronger. What plays it, the motion and what it moves are beside it; several motions, and all, every other or the ends, are under it.
- **The same or varied**, a switch by the value: varied, its handles are on several slots, and its curve, unchanged, is under the picture.
- **A formula on that line**: `40 + 60 * position` for any of the eight, worked out for each slot (`Given` may be a string, `givenEach`), a handle then moving its own number. `40 + 60 * swell(tap)` keeps 40 and links the motion (`withCall`), its name then on the line, opening it in Touched. The group's own functions are read by the looks, not by delay and strength.

Known: a formula and a curve are one or the other for a value; past five slots, five are drawn. A motion that needs more than a tap or a hold to be tried is drawn without its shape.

Checked: type check, tests (`test/slot-pictures.test.ts`), build, bench; on an emulated iPhone 13, a row, a column, cells and a hex dragged, typed, varied and linked, and a row at 1280 wide. Not tried on a real phone.

### Step 420: one box, not a square and a rectangle (the owner: "squares and rectangles can be manipulated such that the square loses its invariance of having all its sides equal. So you might as well just have one box type of component")

- **`box`** (`src/library/entries.ts`) is the shape offered in Add, in a slot and in "Holds instead": four corners, added square, as wide and as tall as it is dragged or typed, each corner still its own to move. Put in a layout's slot it fills it, as the rectangle did.
- **Square and rectangle are kept, and offered no more** (`former`, left out by `shapesIn` in `web/ui/compose.ts`): a scene that uses one opens and looks as it did, under the name it had.

Not changed: the squircle, a form with round corners of its own.

Checked: type check, tests (`test/compose.test.ts`), build; on an emulated iPhone 13, a box added, a side dragged wide, one put in a row's slots, and a scene with a square and a rectangle opened. Not tried on a real phone.

### Step 421: going on and back, off the scene (the owner: "explicit next and previous could be like a gesture in a specifically dedicated gesture panel outside the scene canvas")

In a session a quick stroke across went to another scene, and the textures are played by just that stroke. There was a way on and none back.

- **A strip under the scene** (`.session-strip`, `web/session.ts`): Previous, the scene's name, Next. A swipe along it goes on or back too, from anywhere on it and at any speed (`swiped`), the name going with the finger.
- **Every touch on the scene is the scene's**: the flick and its rule for combed scenes (`flicked`, `PLAYING`, steps 382 and 393) are gone.
- **Pressed quickly, each press counts**: those made while a scene is changing are added up, and gone by at once.
- Going on by itself is as it was: a scene closes in its own way after a minute, and a touched one stays. The arrow keys are as they were.
- The scene has the room above the strip (56 px, 48 on a phone on its side); the picture of the first scene is kept at that size, under a new name (`stimmy.first.2`).

Checked: type check, tests (`test/session.test.ts`), build; on an emulated iPhone 13, upright and on its side: quick strokes on the scene, one ending on the strip, swipes quick, slow and too short, both buttons, pressed fast, and a scene closing by itself; on a desktop, the mouse and keys. Not tried on a real phone.

### Step 422: work is not lost, and four controls do what they say (the owner: "ensure they're all addressed")

From a review by two agents who used the app without having read about it: the four findings where work was lost or a control did the wrong thing.

- **Select all, then Delete, in the loop editor took one hit away.** The looper makes a loop's row afresh each time it is asked, and what was selected was gathered by row. Hits of one loop now have the same row (`picks`, `web/ui/loop-editor.ts`), so Delete, and a trig's condition, act on them all.
- **Keep on the XY pad ended the loop** once it had faded. A loop the pad fades now `lasts` (`web/sources/loop.ts`): silent, it lets go of what it holds and goes on, and is as it was when Keep is let go of. The puck stays where the pad was kept.
- **What is being made is kept as it is left** (`web/ui/drafts.ts`): a sound in the synthesizer and a sequence in its editor, by any way out, a reload included; the last eight of each, on the device. The browser's back closes the sheet rather than leaving the scene (`web/ui/sheet-back.ts`: an entry of its own while it is open). The synthesizer has Undo and Redo, so Clear, Dice and Mutate can be gone back on. Its way out, and the sequence editor's, say Back: neither always went to Sounds.
- **An effect in the list opens on its values** (Appearance), with nothing that lays it out in copies. The error behind it is gone too: a path of effects was taken for an effect itself (`componentKind`, `src/scene/entity.ts`).

Checked: type check, tests (`test/drafts.test.ts`, `test/loop.test.ts`, `test/layers.test.ts`), build; on an emulated iPhone 13, each of the four as the review had it, a sound left by Back and by a reload, and one kept in a built-in scene. Not tried on a real phone.

### Step 423: a scene opens in the editor, loops end with Play, and the drawer's controls hold still

More of the review of step 422, with the owner's rulings on what had been decided without him.

- **A scene always opens in the editor** (the owner: "It should always land in the editor"): from its card, last opened, a reload, or back to the one behind the launcher, which is put in Edit as it is left. The mode is no longer kept anywhere (`stimmy.mode` is gone), and a card's menu has no Edit of its own.
- **A loop ends with the time in Play it was made in**, faded as Play is left; the pad is empty in the next. It used to wait on its zone.
- **A slider with no top of its own keeps its track** (`steady`, `web/ui/number.ts`): the thumb stays where it is let go of and the same drag gives as much again, where each made a new track with the thumb back in its middle. Past its end there is further to go.
- **A value's tile is dragged** (`slides`, `web/ui/value-tiles.ts`): its level follows the finger, finer further down, and a touch that stays opens it. It read as a swipe out of the shape before. In the collapsed drawer's row a drag still scrolls.
- **The open value is over the tiles beside it**, which showed through it and took its touches where they wrapped onto a second row.
- **Two states show how to join them**: each in the list has its dashed "goes to", as a state opened has. A state given another's name is numbered.
- **What was just added is the row in the band** when its list is gone back to, and so is whatever was gone up from (`beginAt`, `web/ui/focus.ts`). A group gone into has no row in the band until one is brought to it, so the tabs are of what the title names (step 295's own rule for none).
- **A shape added over others is in a hue of its own** (`hued`, `web/ui/compose.ts`), each as far round the wheel from those before as can be. The first is as it was. The emitter called wave, like a path, is pinwheel.

Checked: type check, tests (`test/number.test.ts`, `test/chart-edits.test.ts`), build; on an emulated iPhone 13, each of these. Not tried on a real phone.

### Step 424: a layout, told from what it holds (the owner: "How do you distinguish between editing the entire layout versus editing its components?", then "Let's do layout row")

In a layout's list only its components had rows, so the first was lit and the views were its own, while the scene drew the layout's box and handles.

- **A Layout row** (`LayerRow.whole`, `web/ui/layers-panel.ts`; Path on a curve) stands over the components, which are set in under it. It is lit as the layout is come to.
- **A touch on a row lights it, and goes nowhere**: the views are its own there and then. Touched again, or swiped, a component is gone into. Only in a layout's list; the others go in on a touch as before.
- **The scene follows the row** (`aimed`, `web/ui/focus.ts`): on the layout, every copy lit, with its box and rooms; on a component, one copy lit and its own box and handles, dragged without going in.
- **A touch on the scene chooses the same way**: a copy lights its component, another copy is shown instead, beside them is the layout. So a group that answers touches plays them in Edit only with a view of it open, or with Try (`playTouched`).
- **Over the views, what they are of**: "Editing the layout", "Editing bar, all 13 change". With a view open, the layout and its components are side by side over the values (`showPair`), and going between them keeps the view where both have it. Two whole rows would have left no room for the values.
- Not in the component editor (Edit alone), where there is no layout, nor with the drawer at its lowest, a toolbar.

Checked: type check, tests, build; on an emulated iPhone 13 (Bars, Garden, Mandala), at 320×568, on its side and at 1280×800: rows and copies touched, the views opened and gone between, a handle dragged from the list, back, and Edit alone. Not tried on a real phone.

### Step 425: a way off, a way back, and names (the owner: "the rest ensure they're all addressed")

From the same review, what was left of it: sounds, presets, sheets, keys, and the small things.

- **A sound's zone has a ×** on the pad: off this scene, with Put back; it stays in the library. In the Sounds list too it is ×, and a bin only where it is deleted for good. The sounds are managed from a row at the end of a voice's own, not from a choice among them.
- **Find taps and Find holds add what is missing** (`unmarked`, `web/sources/marks.ts`); what is marked already stays.
- **A built-in scene, edited, says what it became** ("Saved as Sunburst 2"), and undoing everything drops the copy. Back to how it opened (once Reset changes) says so, with Undo. New scene opens the empty one there is. A scene is never called what another is: it is numbered.
- **One way out of every sheet**: ‹ first in its head, the browser's Back, and Escape (`backCloses`, `backButton`, `web/ui/sheet-back.ts`; `putAway`, `web/ui/shell.ts`).
- **The usual keys on a chosen shape**: Delete, the arrows (ten with Shift), Ctrl or ⌘ D, Escape. A press on the scene takes the keys from the tab last used.
- **Add's pictures say their names** under a finger, which slides to another and adds where it lifts (`named`, `web/ui/add-columns.ts`).
- **A value stays where it is as it is linked**: its slider and field in place, what could move it under it.
- **Every zone shows its thing**: one without a map has a picture of where its parts are (`picture`, `web/ui/looper.ts`).
- **Paused, one button is Play**: the other is a sign for going on, and the scene keeps its name on a phone. Roll and Echo are outlined only when they are on. A loop that sets the tempo says so. A lane's Clear is no longer where Record was. A group's stretch is called that, a width being in pixels. "canvas" is called what the scene is. What is put in is new, not changed.
- On a phone on its side, the view's tools and the layers' names are in sight.

Not done: the line on how to play each scene, which a phone never shows (step 191: no explanatory text; the owner's to decide). A second motion of a kind is "spins 2" in Motions and `spins()` in a formula, which names what it calls.

Checked: type check, tests (`test/marks.test.ts`, `test/mine.test.ts`), build; on an emulated iPhone 13, upright and on its side, and on a desktop for the keys. Not tried on a real phone.


### Step 426: Edit alone beside Add, and effects among what is added (the owner: "We can move the 'exit alone' to the same row as add. Also, effect should go under add")

- **One button in the drawer's first row** (`#isolate`, kept at the end of the focus bar's head by `draw`): Edit alone, and in the component editor Exit alone, in the same place and lit. The scene's corner is clear, and the bar over the scene only says what is edited. With the drawer at its lowest it is its icon.
- **Effects is a kind in Add**, and ＋ Effect is gone (`effectsToAdd`, `web/ui/focus.ts`; `effects` in `addPanel`): on the scene or a thing in it, in front of all it holds; from a group's Add, on each copy. Each is seen as it would make what is there. Added to a scene of several things, they are those on the finished picture.
- **One just added is the row in the band**, with what is beneath it shown as it is.
- Nothing in the scene, no effects offered (the owner's rule for ＋ Effect, kept).

Checked: type check, tests, build; on an emulated iPhone 13 (Bars, Garden, a blank scene), the drawer at its lowest and usual heights, at 320×568, on its side and at 1280×800. Not tried on a real phone.

### Step 427: a swipe is the change itself, and nothing cut off on its side (the owner: "The swipe gesture on the scene selector isn't a full transition. It's a drag and release"; "There's some clipping in landscape")

The strip of step 421 moved only a name, and changed the scene once let go. On a phone on its side the strip took room from scenes made for a phone's width: Seasons' globe touched the top, and its glow ended in a straight line where the strip began.

- **The scenes go with the finger** (`follow`, `lay`, `web/session.ts`): the one showing goes aside as a picture, soft at its edge, and the next, running, comes in from the other side; their sound crosses over with them. Taken back past where it began, it is the scene the other way that comes.
- **Let go**, it carries on as it was thrown: on past a third of the way (`goesOn`), else back to the scene as it was left (`settled`, critically damped). Only one scene is ever run: the one going aside waits.
- **A button or a key** is the same change made by itself, hurried where another was asked for. With Reduce Motion one fades into the other, under the finger too.
- **Whole, and to the edge**: the canvas is the whole window again, the strip over its foot. A scene is centred in the room above it and drawn smaller where that is less than a phone's width (`sessionScale`, `web/room.ts`), and what glows goes on under the strip. Every touch on the strip is still the strip's.
- **Patterns lie on their side** in a window wider than it is high (`PATTERNS`, `lyingScale`): Current, Loom, Fur, Pelt, Lace, Fault, Warp and Tissue stopped short of the sides there, and now reach them. Upright they are as they were.

Checked: type check, tests (`test/session.test.ts`), build; on an emulated iPhone 13, upright, on its side and with Reduce Motion: a swipe held, taken back, crossed over, let go and thrown, and presses made fast; all 40 scenes upright, on their side and at 1280 by 720; touches on patterns lying on their side; Fault closing by itself there. Not tried on a real phone.

### Step 428: States' buttons by name, and adding that hides nothing (the owner: "These buttons are very confusing ... even the add button toggled off the state I was trying to develop")

The list of states had a finger, a ＋ and a ⋯ in the drawer's header, none named. ＋ put what may be added in place of the states, so the one being made was gone.

- **What may be added is under the states, always there**: ＋ State and Ready made, with Save these inside it (it was "Save as a machine" behind ⋯). The diagram leaves room for them.
- **A state added beside others is a row among them**; only the first is opened. In the drawer at its lowest ＋ State is beside the states.
- **What is done to a state is under it by name** (Change by a value, State inside, Duplicate, Remove), in place of ⋯. Its name is changed on its chip in the band (step 386).
- **Try is in one place**, on the scene, with its word (a sign alone under 370 px); the drawer's copies of it are gone, from the header and the band.
- **The dashed line to add an arrow says "goes to".**

Checked: type check, tests, build; on an emulated phone at 402×778 and 320×568 and at 1280×800: a first state, a second and a third added, joined, a state's own buttons. Not tried on a real phone.

### Step 429: undo outlasts a reload (the owner: "the rest ensure they're all addressed")

The last of the same review.

- **↶ and ↷ are as they were after a reload** (`web/undo-kept.ts`): each scene's history is kept on the device, a hundred steps of the last twelve scenes, in a database of its own so it never takes the scenes' room. It is read back only for the scene as it is; an edit made while it is read comes after it.
- **One icon each**: the faders are Mix's; Studio is a pencil, and All a list.
- **Mix's effects are Roll all and Echo all**, since they act on everything; the pad's, under them, on the zone in hand.
- **The frame's timings are in Debug**, no longer in a desktop's top bar.

Not done, by the owner's word: a line on how to play each scene. "I'm not a fan of explaining how to interact"; finding out is the novelty of it, and that a scene is touched and swiped is enough to know. No guide to a scene, on its card or as it opens.

Checked: type check, tests (`test/undo-kept.test.ts`), build; on an emulated iPhone 13, undo and redo each side of a reload, in a scene of one's own and in the copy an edit makes of a built-in one; the top bar on a desktop. Not tried on a real phone.

### Step 430: no scene explains itself (the owner: "There shouldn't necessarily be a guide to solve each scene")

A scene's card on a desktop said how to play it, in a tooltip. It is gone (`web/ui/launcher.ts`), so no scene is explained anywhere. The lines stay in `web/scenes/index.ts`, for whoever works on a scene.

Checked: type check, tests, build; on a desktop, no card in the launcher has a tooltip.

### Step 431: a value's tile goes no faster than the finger, and never moves (the owner: "The sensitivities on these pills are a bit too high. I just nearly swiped it and got into the incredibly absurd ranges"; "there's layout shifting. If some of the values get large, the pills will shift in rows")

Steps 415 and 423 together: a place's track grew with its value, and a tile's own width, about 90 px, was the whole of that track, so each swipe of a tile went about twice as far as the last. Eight of 50 px took "down" from 0 to -36,882.

- **A place's track is always as long** (`placeScale`, `web/ui/number.ts`): 400 units, moved along to where the place is rather than made longer. There is still no cap, and a slider goes as far for as much wherever the place is.
- **A tile's track is 400 px of finger, whatever its width** (`TRAVEL`, `web/ui/value-tiles.ts`): a unit a px for a place, under a degree a px for a turn. The same eight swipes give -336.
- **Tiles in columns** at the drawer's usual height: one size, the name over the number, so a longer number moves none of them; one too long for its tile is cut short there and whole in its formula.

Checked: type check, tests (`test/number.test.ts`), build; on an emulated iPhone 13, the eight swipes before and after, every tile in the same place with "down" at -381160, and Shape and Appearance.

### Step 432: values as pictures (the owner: "I'm not sure if pills are the most effective control to communicate the quality of the property"; mockup `docs/mockups/value-pictures.html`)

- **At the drawer's usual height on a phone each value is a small drawing of the shape doing what the value does** (`web/ui/value-pictures.ts`): a dial for its turn, the shape on its own outline for its scale, where it is on the canvas for its place, its size, corners, fill, stroke, shadow and opacity on the shape itself, a colour on its field. The drawer lower and higher, and a wide screen, are as they were: the sliders are for scanning.
- **One row, swiped along** ("there's going to be a lot of properties"). Where it goes on past the drawer a sideways stroke swipes it, and one that starts up or down takes hold of the picture and then goes any way; a tap opens it large, with its number, its links and Put back.
- **The same shape in every picture, in the middle and at one size** (`sizeIn`); only a place has it elsewhere, since that is what a place is. A group is drawn as its first shape, a layout as its copies and its line.
- **Across and down are one picture, and so are width and height.** Apart where one of them is a formula, the layout's, or being linked.
- What moves a value shows on its picture in the motion's colour, live. A picture moves its numbers by their own controls (`Held`), so a drag does what the slider does.
- Fixed on the way: **a library shape given a colour of its own doubled its place** (`withControl`, `src/scene/arrange.ts`): written out, it had its place in its properties and its path's as well.

Checked: type check, tests (`test/value-pictures.test.ts`), build; on an emulated iPhone 13 by touch: every kind of picture dragged, the row swiped with nothing changed, a shape, a group, a layout, a path, All, and a phone on its side.

### Step 433: smoke made of images, one scene of it, timed (the owner: "whole PNGs like smoke or sky material that I can emit and blend"; "Time it on iPhone, then build")

The first of `docs/images-plan.md`: enough to learn whether a phone keeps up with large soft pictures laid over one another, before the rest is built on them.

- **An `image` kind** (`src/library/components.ts`): a picture that holds only light and cover, in two colours of the component's own, with four versions and a dissolve. Emitters throw it with no change to them.
- **One texture, a layer an image** (`web/render/images.ts`), two bytes a point, so smoke, wisps and light are still one draw call. Only a scene that has an image makes the shader that reads them, or fetches the files (63 KB for the two).
- **Breath** (`web/scenes/breath.ts`): an ember that smoulders; a tap blows on it, a hold burns it up, a drag leans the smoke. Last in a session until it is known how it runs.
- **`?fps=breath`** (`web/ui/frame-rate.ts`): a session opened at that scene, with its frames a second, the fewest there have been, and the share of the screen's resolution drawn at.

As built: the wisps are added as light rather than screened, as the mockup has them, since a screen reads what is beneath from a copy of it.

Checked: type check, tests (`test/images.test.ts`), build, bench; on an emulated iPhone 13, at rest, after a tap and in a hold. Not yet on a phone, which is what it is for.

### Step 434: the layouts on tablets and desktops (the owner: "perform a comprehensive audit of responsiveness and layouts and user experiences across the tablet, mobile, and desktop views"; "ensure that we have parity with adjacent apps, especially designer apps, Unity, Unreal, Figma")

Every main view looked at in 16 windows, 320 to 2560 px wide, both ways up. What was plainly wrong is put right; the rest is in the audit.

- **What is chosen shows its values on a desktop.** The focus bar in the Scene panel was squeezed by the Inspector under it (`.sheet` shrinks): 32 px of its list showed at 1280 × 720. It has over half the panel now and does not shrink.
- **A tablet upright has the phone's layout**, up to 899 px (it was 799): the scene over a drawer, with 73% of an 820 × 1180 window where it had 42%. `PHONE` in `web/room.ts`, and every media query with it.
- **A small tablet draws the scene as large as a big one.** `playScale` went by the layout, so an iPad mini drew a session's scene at a phone's size. It goes by the room alone; a phone is still 1.
- **The view is moved as in Illustrator and Figma.** The wheel, or two fingers on a trackpad, move it; with Ctrl, ⌘ or Alt, or a pinch, they zoom about the pointer. Space held, or the middle button, drags it: both had moved the shape under them. Shift 1 or Ctrl 0 shows all of it, Shift 2 what is chosen (`zoomToChosen`), + and − zoom. F and J stay a note and a hit.
- **44 px to a finger** for the top bar's buttons, Try, Hide tools and Back, past their edges.
- **The launcher** has two columns at 320 px and fills up to 1760 px.

Checked: type check, 1,442 tests, build; in Chromium at 390, 820, 1180 and 1280 to 1920 px, by touch and by mouse: every view of the circle's disc, the wheel, Space, the middle button and the keys, a session, Play and the launcher. Not tried on a real tablet. Not yet: a desktop still has none of the drawer's pictures, sliders, dials or pads, and shows the old Inspector under the focus bar.

### Step 435: a free particle pack, and five simple scenes made of it (the owner: "Pull in the other libraries and make simple scenes out of them using the variety of state, blending, motion, and voice"; "The particle packs that we could use freely I mean")

- **Kenney's Particle Pack** (CC0, checked at its page): 60 odd of its 80 pictures as 19 images of four (`web/render/images/`, where `CREDITS.md` says whose they are and `kenney.py` makes the sheets again). What is all white in the pack is lit by how solid it is, so its core takes the light colour and its edge the dark one.
- **Offered in Add**, under Images, each by its own picture (`imagesOffered`, `web/ui/compose.ts`): a shape like any other, in a layout, thrown or alone.
- **Eight layers of texture, not one an image** (`layerOf`, `web/render/images.ts`): an image takes one as it is first drawn, and one left undrawn for two seconds gives its up, so the library may grow and a phone's memory does not.
- **Five scenes** (`web/scenes/pictured.ts`): Storm (what is thrown changes with its state), Candles (three of one thing, each with its states and its voice), Sigil (line work turning through itself, added, screened and by difference), Afternoon (light by dodge and screen, cloud's shadow by multiply, four hours as four states) and Heart (a pulse, its voice Heartbeat).

As built: the pack was read from a public copy of it on GitHub with its licence, as its own site cannot be reached from here.

Checked: type check, tests (`test/images.test.ts`), build, bench; on an emulated iPhone 13, each scene in each of its states, and Add.

### Step 436: what a picture drags, dragged on the canvas (the owner: "ensure for parity that the canvas affords those same controls")

- **In Transform a shape's corners are its scale**, and a layout has its corners and sides there too (they were there only with no view open).
- **Values with no edge of their own are buttons in a row past the box**, beside its colour (`web/ui/canvas-values.ts`): points, pinch, round, a line's thickness in Shape; fill, stroke, shadow, brightness and opacity in Appearance. Dragged up or right for more, by the picture's own arithmetic (`pulled`), so the same drag gives the same number. Tapped, or with a driver in hand, each is linked as any handle is.
- **Where a shadow falls is dragged on the shadow**, once there is one.
- A layout has its stroke, fill and opacity, a group its opacity. A value that is a formula has no button: it is changed where it is written.
- Only in the drawer: a shadow's blur, which has no edge to hold; `shows`, which looks just as opacity does; and the stroke's and the shadow's own colours, the drop on the canvas being the shape's.

Checked: type check, tests (`test/canvas-values.test.ts`), build; on an emulated iPhone 13 by touch: each button on a star, a path's and a group's, a glow, a ring, and a phone on its side.

Built in step 442: the pictures small at the left of each slider in the drawer at its highest, in place of the dial and the pad: `docs/mockups/pictures-beside-sliders.html`.

### Step 437: a voice is more than a tone (the owner: "extend voice to include a richer set of potential sounds besides just tone")

A voice had five plain waves of its own; anything else had to be imported or made. It has twenty-five more.

- **Notes**: hum, choir, strings, organ, flute, glass, bowl, bell, kalimba, marimba, harp, keys. **Nature**: wind, sea, rain, water, fire, purr, crickets, birds, chimes. **Hits**: drum, wood, shaker, pop. The waves are last, as they were (`src/library/sounds.ts`). In a scene, `wave: soundNumber("choir")`; a kept scene's numbers mean what they did.
- **Made in code** (`web/audio/timbres.ts`): overtones, struck tones that die at their own speeds, and filtered noise, from a fixed seed. Nothing is recorded, downloaded or licensed. Each is made when a scene first asks for it, one at a time between frames, 15 to 150 ms each here, and the voice sounds as it did until then.
- **Each is struck and held.** Held is a loop with no seam, laid after the sound's end (`Ground.loop`): Sustain goes round it at any pitch, on from where it really was, so it neither fades nor pulses. The plain waves have one too: theirs went round a tail that was dying away.
- **All as loud as each other**, by the measure Even out uses, and as the waves were.
- **In the Voice's Sound list by group**, in place of Tone, each heard as it is picked; and as `tone` among the voice's values, so a state or a motion may change it.
- Fixed on the way: a sound picked while the last was still heard could stay silent.

Checked: type check, tests (`test/timbres.test.ts`), build; in a browser emulating an iPhone 13, every sound picked in the list and its level measured, three held for three seconds and slid higher; voices that hum by themselves and are struck, measured in Web Audio. Measured, not listened to; not tried on a real phone.

### Step 438: films, and four simple scenes made of them (the same ask as step 435)

- **Eight of Unity's VFX image sequences** (CC0, checked at its page), made in Houdini: fire, torch, column, incense, fireball, explosion, cloud, fog. `web/render/images/unity.py` makes the sheets again; `CREDITS.md` says whose they are.
- **An image may be a film** (`FILMS`, `src/library/images.ts`), and `plays` is how far through it is: run by a formula, an age, a motion or a state. It is drawn between two frames, so it is smooth at 16 or 32 of them (`frameOf`, `framePacked`, `web/render/shapes.ts`). Added from Add, one plays by itself at the pace it was made.
- **Four scenes** (`web/scenes/filmed.ts`), with the new sounds of a voice: Campfire (fire and wood; it dies to embers when left), Blast (a drum; explosions under the finger, and one a state plays on and back), Incense (a bowl, wind; smoke bent by a drag, mist by a hold), Cloud (rain, birds, a kalimba; wrung until it rains, then a rainbow). Storm is given rain and wind of its own.
- **Images are kept as they are asked for** by the installed app (`web/public/sw.js`), not all at its first visit.

As built: Kenney's Smoke Particles and Splat Pack were not fetched: its site gives no file to a program.

Checked: type check, tests (`test/images.test.ts`), build, bench; on an emulated iPhone 13, each scene in each of its states, and Add. Not yet timed on a real phone.

### Step 439: the drawing checked against three's own advice (the owner: "do a deep investigation on 3.js specs and practices, and ensure we're in alignment")

All of it is in `docs/three-practices.md`: what was in line already, what was put right, what leans on three's insides, and how to upgrade. Put right:

- **three r188**, from r187.
- **No depth buffer**, which nothing used: four bytes a pixel less.
- **Dark glows no longer show bands** (`renderer.dithering`). Averaged over 6 by 6 pixels, dark parts of Dawn were 0.12 of a step from their true colour and are 0.03; Circle, 0.07 and 0.03.
- **The canvas comes back after a lost GPU** in the editor. Phones drop it while the app is away. On WebGL, Circle, Eclipse and Dawn stayed black 12 times of 12, and now come back 12 of 12: frames were still drawn with the lost renderer while the new one was made (`drawable`, `web/main.ts`).
- **The dulled scene behind a part is drawn again after the GPU was lost**, where it has something blended.
- **A still gives its buffers back** once drawn.

Checked: type check, tests (`test/three.test.ts`), build, bench as before. Every scene drawn in r187 and r188 before the changes to it: on WebGPU the same to the pixel in all 41; on WebGL in 39, the other two within 1 of 255 in a few pixels. Not tried on a real phone.

### Step 440: the desktop's layout, one editor on every screen (the owner, of `docs/mockups/desktop-layout.html`: "Build the mockup")

- **Layers on the left**: the whole scene as a tree, each row opened to what it holds, with its picture framed round itself (`drawTree`, `web/ui/focus.ts`; `LayerPicture.close`). Its eye, bin and grip are the drawer's own; a row is dragged among its own list only.
- **What is chosen on the right**: the phone's focus bar with no lists in it, each value with its slider, a place its pad and a turn its dial beside each other. Transform, Shape and Appearance are one view, Design; the scene shows the handles of the part of it last touched. The view stays as another layer is chosen.
- **The dock folds** to its tabs, and starts so; whether it is open is kept. Graph and Timeline open from the scene's menu.
- **Three widths** (`web/room.ts`): from 1200 px three panels; from 900 px, a tablet on its side, Layers a tab of the right panel, a touch on the scene showing what it chose; under that, or 500 px high, the phone's drawer, as it was.
- **The Inspector and the Hierarchy are gone** (`web/ui/inspector.ts`, `web/ui/hierarchy.ts`, the lanes' plan, their CSS). The mappings were in a whole entity's Motions already.
- The arrows, Delete, Escape and Ctrl D act on a layer chosen in the tree too, with no click on the scene first.

The pad in Play is never less than 204 px high (`#looper`, and `playedRoom` in `web/room.ts`): in a window 501 to 566 px high its last row stuck out past its edge.

Gone with the Inspector, and nowhere else yet: a slider for each input to try it by (Try plays the scene itself), the list of what an entity's events cause, a reset of the whole entity (Undo, and each value's own), and Dice, Mutate and Open as components for a group.

Checked: type check, 1,496 tests, build; in Chromium at 1920, 1440, 1280 and 1180 px and across 899, 900, 1199 and 1200: every view, and hiding, removing, dragging, adding, nudging and undoing from the tree; at 320, 390, 820 and 844 px the drawer as before. Not tried on a real tablet.

### Step 441: the image scenes finished (the owner: "some of the scenes, like afternoon, seem unpolished or unfinished", with a picture of it in a very wide window)

- **What is behind a scene is wider than any window** (`backdrop`, `ridge` in `web/scenes/pictured.ts`): Afternoon's wall and Cloud's sky ended at 877 pixels, and Afternoon's cloud, waiting beside the scene, showed where the wall did not reach. Now it fades in from nothing.
- **Afternoon made again**: only light on a wall, and in it the shadow of a vase of leaves, which sway and are blown by a tap. Shadows are laid by `darken` in the wall's own colour, so where two cross it is no darker. Each hour colours the wall, the light and the shadows, and has its sounds (birds, crickets).
- **Ground, and light on things**: hills under Storm and Cloud, a dish and lit wax for Candles, stones round Campfire, a shaded bowl in Incense, Heart lit from above in place of a second heart inside it.
- A scene is looked at in a wide window as well as on a phone before it is done.

### Step 442: room for fill, stroke and shadow (the owner: "we just have to afford more control over things like fill, stroke, and shadow, which can each have their own color"; "right now, there's a lot of empty, unused space in the expanded view")

The drawer at its highest, and a desktop's Design, after `docs/mockups/roomy-drawer.html`:

- **Appearance in parts** (`inParts`, `web/ui/focus.ts`): a tab for each colour a kind has, drawn as it is now, and Whole for what is of all of it (opacity, blend modes as a grid). A part open has its colour field, how vivid, its hue, lightness and vividness as numbers that link, and all that goes with it. The parts are read from the kind (`colours`, and each property's `with`), so a new kind has its own.
- **Nothing hidden while it is off**: a stroke's or a shadow's colour was shown only once it was above 0 (`wantsPart`). Choosing a colour for one that is off turns it on, in the same edit.
- **Where a shadow falls** is dragged on a pad beside its colour (the picture `falls`, `web/ui/value-pictures.ts`), which shows it off or on. The shadow's picture has its own colour.
- **Transform and Shape** have their pictures large (`roomed`): two values that are one thing beside their two sliders, the others a card each, as tall as there is room for. They stand in for the dial and the place pad, which are gone. A value something moves has the width to itself, with its links under it.
- **All** is a list still, a small picture beside each slider (`beside`, `docs/mockups/pictures-beside-sliders.html`).
- **− and + on a number** (`nudgeOf`, `web/ui/number.ts`; the owner: "should we have a nudger so we can increment easily by one?"): one at a time, or 0.1 or 0.01 where there are few units; held, it goes on, as one edit.
- **Two numbers moved by one finger are both kept** on a shape in a group: each was written onto the shape as it was drawn, so the second undid the first (`writing`, `web/ui/components.ts`).

As built: a colour's three numbers have no − and +, for want of width; a shadow's strength is a scroll away on the smallest phones.

Checked: type check, tests (`test/nudge.test.ts`, `test/value-pictures.test.ts`), build; by touch on an emulated iPhone 13, the same on its side, and at 1440 by 900.

### Step 443: images as places, surfaces and fills, in four scenes (the owner: "some of the scene proposals using fills and other interesting uses of image assets outside of being used as particles weren't included", with "a rich set of interactive states, demonstrating emergent complexity")

- **Eleven more images**, made for the app by a script, as in the mockup: moon, bubble, rays, ink, and seven surfaces with no seam. A surface repeats and slides inside its component; foil and opal answer the light (`docs/images-plan.md`). A surface clipped inside a group is its fill.
- **A rule, not a picture** (`spreads`, `web/scenes/build.ts`): a copy that is touched, or beside one that is lit, is lit in turn, then spent for a while. From that alone a touch goes out as a wave, waves that meet put each other out, and one round a ring dies where it meets itself. All that are lit add to a charge that leaks, and enough of it turns the whole scene: one touch never does.
- **Moonrise**: stars that light one another over a lake; a hold raises the moon, enough stars keep it up. **Ink**: drops stay put on dry paper; a hold wets it and they creep, until they cover it, flower and are washed off. **Tide**: small lights that pass it on; a hold brings the sun, enough of them the night. **Gilt**: petals of opal and gold foil on marble; a tap goes round them, a drag moves the light, a hold closes them.
- With the sounds of step 437: glass, crickets, choir, harp, water, strings, kalimba, sea, bowl, chimes. What is said of the rule is tested (`test/surfaces.test.ts`).
- Looked at in a browser emulating a phone, a desktop and a very wide window; not on a phone itself, and not listened to.

### Step 444: links back on the pictures, tracks that do not run away (the owner: "we lost the linking"; "and again with the absurd values. Also I'm not sure why we're showing that index column graph"; and of Blend, Clip, Mask and Group, "an awkward group")

- **Every picture has its link button**, at its corner, lit in the colour of what moves it (`linking`, `web/ui/focus.ts`). Pressed, the value opens with what could move it under it; of a colour, a place or a size, which of its numbers is chosen there (`whichOf`).
- **A track grows by as much each time** (`steady`, `web/ui/number.ts`). A slider with no end of its own was made again from its value after each drag, so each went half as far again as the last: a pulse on a radius came to 3010 in a few. Now a drag to the end adds as much as the track first had, and an amount stops at the property's range, or a frame's width (`amountScale`, `amountMost` in `web/ui/links.ts`). Typed, a number may be anything. The same for a scale, a count, how much a behaviour moves and how often a wave repeats.
- **A curve with nothing along it is one thing** (`formulaAt`, `web/ui/formula-edits.ts`): it is traced through 12 copies, and its radius was shown as 12 numbers by index. Only one bent by `index` or `position` has that graph. Its opacity is drawn on the curve, not on 12 dots.
- **Blend says its name, Clip and Mask are a pair, and Group is in the list of layers**, on the row in the band, or the one chosen in a desktop's tree.
- **A value by itself under its tiles** has its name, slider, −, number, + and link side by side: since step 442 the link was under the thumb.

Checked: type check, tests (`test/number.test.ts`, `test/formula-edits.test.ts`), build; by touch on an emulated iPhone 13, and at 1440 by 900.

### Step 445: the view with the drawer at its highest fits what is played, not what is there at first (the owner: "Responsiveness issue again with components switching drawer levels")

The owner found the canvas a flat block of colour with the drawer up. What the view frames was measured once, as it was first shown: a ring of radius 0 that a tap makes large was measured at 0, so the view was some 35 times too close, and stayed so.

- **How large it gets** (`atFullest`, `web/ui/alone.ts`): what is framed is the box round it as it is and with all that moves its lengths at its most, no more than three times its size at rest or half the canvas, so a very large amount does not make it tiny. A path's guide counts, in a level's list too.
- **What it lies on** (`onto`): a shape that holds the whole of it, and is no more than half the canvas, is framed with it, or its colour alone would fill the view.
- **Measured anew** each time the drawer goes up; and, with no finger down and the drawer at rest, where it is played past the edge of the view or an edit leaves it past the edge or lost in it (`outgrown`). The view eases there. Under a finger it holds still.
- Checked in a browser emulating a phone, at each height both ways, chosen in the scene and in Edit alone, with a tap: a ring, a layout of discs, a disc, a layout that stands still. Not on a phone itself.

### Step 446: Choir made again, and four more scenes that try the voice (the owner: "Revamp the choir scene to be more expressive and melodic. It should be a test of the voice feature, and create several more case studies to see what could be improved"; "The shapes can be more visually impressive or placed in a more appealing contezt")

- **Choir**: six singers by candlelight under a rose window, one song of 32 notes in six parts in a harmony of its own. Each singer has a chart (quiet, singing, breathing) that hears only the two beside it, so a song spreads, dies out and comes round; all six light the window.
- **Whales** answer what the other sang two seconds before, slide and all. **Fireflies** hurry one another by a flash and fall into time. **Wind bells** are pendulums that ring through the middle, and light a lantern. **Drums** keep a beat tapped four times evenly, at its pace, and call the others in by routes, a bar apart.
- **What they showed**, ranked: `docs/voices-case-studies.md`. First: a tune for a voice, and one beat for the scene.
- A voice's pitch stays where it was while its sound dies away (`given`, `web/audio/played.ts`).
- What each is there to show is tested (`test/examples.test.ts`). The test of a layout's sizes gives a group its entity's motions, which its formulas may read (`test/well-formed.test.ts`).

Checked: type check, tests, build; by touch on an emulated iPhone 13, in the editor, and at 1300 wide; the sound recorded and measured, not listened to. Not tried on a real phone.

### Step 447: Ink painted again, and something under the finger in its three companions (the owner: "ink feels unfinished", and of the look or how little a touch does: "Both")

- **Ink was a blank paper** with small pale marks, and a tap on dry paper left one. It is a painting before it is touched: three ranges in mist, one turn of the brush (an enso) that breathes, a seal. Its ink is new (`web/render/images/ink.py`): blooms that feather and dry darkest at their edge, spatter, a dry brush, mountains.
- **A tap** bursts, spreads and dries, its colour the next each time, stains what is beside it, and turns the brushed circle. **A finger held or dragged is a brush.** Wet, the ink creeps as it did; enough of it, by taps alone too, and the page takes colour with the circle vermilion, then is washed clean and the circle drawn again.
- **Moonrise, Tide and Gilt** answered a touch everywhere but where it was. Each now does there: rings (flat on the lake) and sparks and a star falling from it; rings and bubbles, for as long as it is held; flakes of gold, and all three rings of petals passing it on. Moonrise has mountains and Tide a sea floor.
- Looked at in a browser emulating a phone, a desktop and a very wide window; not on a phone itself, and not listened to.

### Step 448: each value its own name, a ring drawn smooth and pictured as it is (the owner: "Stroke is labeled twice")

- **Names** (`label`, `colourLabels` in `src/library/components.ts`): stroke width and stroke colour, fill opacity and fill colour, shadow opacity, colour and blur. A picture of a colour no longer drops the word. In the parts of the taller drawer the tab says whose they are, and the rows are width, opacity, blur.
- **A picture has the look of what it is of** (`asSet`, `coloursOf`, `web/ui/value-pictures.ts`): a curve's were white and pale blue whatever its colour. Its stroke and its fill are now its own, and as thick for its size; a shape with a stroke, or no fill, is pictured so.
- **A stroke along a path has no bumps** (`joinsOf`, `web/render/draw.ts`; `path`, `web/render/shapes.ts`): it is drawn in short straight pieces with round ends, and where two lay over each other their soft edges added up, so a ring looked like a polygon, in Play too. Where the path goes smoothly on, the two are cut along the line between them; only a corner or an end is round. The pieces are shorter also, about a hundred to a ring.

Checked: type check, tests (`test/joins.test.ts`), build; looked at on an emulated iPhone 13 and at 1440 pixels wide.

### Step 449: Light show made again (the owner: "Revamp light show"; "The lights look tacky and don't mesh well into the ball")

The beams were flat triangles laid over the ball, in every colour, and the spots went their own way. Now nothing in the room is lit but by the ball (`web/scenes/light-show.ts`).

- **A globe of 66 mirrors that turns**: each is cut to the ball's curve. Only the half that faces us is made; one that goes out of sight on the right comes in on the left.
- **A spot is its mirror's**: two lamps, gold and rose, shine on the ball, and which way a mirror faces gives both what it shows and where its light falls, the curtain or the floor. So the spots go round with the ball, in the lamps' colours, and none is placed by hand. 16 of the mirrors have a ray too, faint until there is haze.
- **A theatre**: velvet curtains, the same in the floor's polish, and a night behind. `velvet` is a new surface among the images (`web/render/images/velvet.py`).
- **What it does**: a tap lights a mirror, and light runs from it along the ball's winding row both ways, each mirror's spot with it; two runs that meet put each other out. A hold brings haze and spins it up. A drag turns it on its cord, and it unwinds. Four even taps and it dances: the lamps go to blue, it swings, a drum to each tap. Enough mirrors lit within a while and the curtain opens, the spots going farther out into the night; it closes by itself.
- **Sound**: glass to the touch, strings in the haze, a choir as the curtain opens.
- **A layout may be placed by a motion's name** (`wordsAtRest`, `src/scene/senses.ts`): "turn" in a step's formula was refused wherever a group's copies are laid out at rest, for its guide, its reach and its states.
- **A motion a formula reads stays** when what it moved is taken away (`withoutComponent`, `web/ui/compose.ts`): the ball's turn also slides the stars, and without them it went, and the ball could not be made.

A step costs about 1.2 ms here, a few times Moonrise's, most of it the mirrors' formulas.

Checked: type check, tests (`test/light-show.test.ts`), build; at phone size, 1440 and 2560 wide, and opened in the editor, in a headless browser. Not listened to, nor tried on a real phone.

### Step 450: an image pictured as itself (the owner: "be careful that the references of the component are in sync")

- **The heart, the moon, a fire** were a plain disc in every picture of the drawer. Each is now its image, the version or the moment of its film it is at, in its two colours, as far dissolved and as wide for its height as on the canvas (`imageFace`, `web/ui/image-face.ts`): an SVG filter on the file, whose tables are worked out as the shader works them out, so nothing is fetched twice or drawn off screen. A surface repeats and slides in it.
- Which image it is, its version, dissolve, shine and film each have the picture too; they were blank.
- **A size locked to its shape is pictured in proportion**: with one number to go by, a thing half as wide as it is tall was drawn square.

Checked: type check, tests (`test/image-face.test.ts`), build; heart, moon, opal and fire on an emulated iPhone 13, dragged by touch.

### Step 451: Bud, a rhythm game (the owner: "create a rhythm game. With the current feature set"; "Think Pebble but gamified"; "You can add extra gaming elements to really enhance the experience, rather than it just be a state machine")

- **The game** (`web/scenes/bud.ts`, `docs/rhythm-game.md`): a face asleep in a closed flower. Rings close on it in time with its song; touched as one meets the rim, the note sounds and petals open; missed, one folds. Four parts of eight petals each, quicker and denser, the last a storm; holds, gold rings, a run of ten that glows, one to three stars, and a quicker song each time it is won.
- **Nothing in the engine or the app changed.** The song is a table looked up at two places, where rings set out and where a touch is judged. The rules are lines of formulas made into nodes (`web/scenes/lines.ts`).
- **What was missing** is listed there: exact time, and a song and rules that can be written in the editor, first.

Checked: type check, tests (`test/bud.test.ts`: won in time, lost when left, a clumsy player told from a good one, tapping all the time wins nothing), build; a step costs about 1 ms on the container, as Vigil's; played through by touch events on an emulated iPhone 13 and with a mouse-sized window of 1300. Not played by hand or on a real phone, nor listened to.

### Step 452: a scene checked and photographed by a command (the owner: "Would it be easier for the agents to work with a standardized file format", and of a checker in its place: "Proceed")

Scenes are data already, and code writes them shorter; what let unfinished ones through was that nobody looked at them all ways. `npm run scene -- <name>` does (`docs/scene-check.md`).

- **Slips** (`web/scenes/slips.ts`): what making a scene lets through, such as a misspelt field, an input nobody gives, a layer that is gone or a value past its range. No built-in scene has any, and a test keeps it so.
- **A sheet of twelve pictures** (`check/scene.ts`, `web/check.ts`): a phone, a desktop and a very wide window, each left alone, tapped, held and dragged, with how much each touch changed near the finger and in all, against the same scene left alone.
- **It plays by a clock of its own**, voices included, unheard: what goes by how loud a voice is moves as it would.
- **Films had been standing still**: `plays` was held at the end of its range, so the fire of Campfire, the smoke of Incense and Blast stopped a few seconds in. A property that goes round (`wraps`) is no longer held by the engine (`propertyOf`, `src/scene/entity.ts`).
- Three widths written below what is drawn (Wind bells, Bud), and a mirror brighter than white (Light show), now say what is drawn.

### Step 453: a scene as a file, exported and imported (the owner: "Build the import/export")

In the launcher, a scene of one's own has **Export** in its ⋯, and **Import** is beside "Your scenes" (`web/ui/launcher.ts`). Exported, it goes to the share sheet on a phone that has one for files, or is downloaded, as `Dusk.stimmy.json`.

- **The file** (`web/scenes/file.ts`) is JSON: `stimmy: "scene"`, a `version` (1), the scene as it is kept, its tempo and pad, and what it uses that is not in the scene itself: components and motions of one's own, those they use in turn, and sounds, with their audio in base 64. State machines are copied into a scene as they are used, so need nothing.
- **Names** are by number ("part-1", "pulse#1"), so another device may have others of the same. Each thing brought takes a free name and what uses it follows, a formula that calls a motion by its label too. One that is there already is used as it is; a sound changed since is left alone and the file's comes beside it. So a file imported twice adds the scene twice and nothing else.
- **Checked first**: a file from an older app is brought forward as a kept scene is (`readEntry`); one from a newer version, one that is no scene, and one that cannot be made and run are refused, saying so, with nothing kept. Where not all of it can be kept, none is.
- **A number goes on**: a scene called "Garden 2" where there is one is "Garden 3", not "Garden 2 2" (`freeLabel`).
- **Mended on the way**: the words formulas call motions by were remembered from the first time they were read, so a motion of one's own kept since could not be called until the page was loaded again (`keep`, `web/library.ts`).

Not yet: exporting a built-in scene as it is (edited, it is one's own and can be); a file dropped on the launcher; a component by itself.

Checked: type check, tests (`test/scene-file.test.ts`: every built-in scene through a file and played the same; names that clash; refusals; storage full), build; on an emulated iPhone 13 and at 1440 wide, exported from one browser and imported in another with its sound, from the launcher alone and over a scene. The share sheet was stood in for, not tried on a real phone.

### Step 454: one beat for the scene, and a tune for a voice (the owner: "Build together.")

The two things the voice case studies asked for first. The whole of it: `docs/beat-plan.md`.

- **A scene has a beat** (`src/scene/beat.ts`): `beat: { bpm, bar, setBy }`, of a second where a scene says nothing, so every scene before runs as it did. It gives five inputs, data like the rest: every beat, every bar, a tap in time, how early or late the last tap was, and that the beat was set. A formula reads `beat`, the beats gone by. A harmony and every pattern of a voice go by it, in a session as in the studio.
- **Four even taps set it**, where a scene says so (`setBy`). Four at the pace there is, or twice or half it, play along and do not start it over.
- **The sound's clock keeps it** (`web/audio/played.ts`): the count frames carry on is put right by it.
- **A voice has a tune** (`web/sources/tune.ts`), played by a slot as `Tune` (all of it, joined where the song has got to) or `Note` (the one of the moment). Struck on a hit, sung on a tail.
- **Both set by a thumb**: a grid in the Voice view (`web/ui/tune-view.ts`), and the tempo in a phone's top bar, where the scene's clock was, and under the grid (`web/ui/tempo-control.ts`).
- **Choir and Drums** go by them: the choir's clock, comparisons and links are gone, and the window's eye marks each bar; the drums' counting too, and whoever taps along no longer sends the others back to wait. The choir's mezzo, baritone and bell never sounded by themselves: more voices were counted as resting than rest (`web/voice-touch.ts`).
- **An older fault put right**: a shape with no voice could not be given one of the built-in sounds: choosing it threw an error.

Checked: type check, tests (`test/beat.test.ts`, `test/tune.test.ts`), build, the bench before and after; by touch on an emulated iPhone 13, and at 1360 by 850. The drums' strokes, once going, start within a quarter of a millisecond of their grid, as the browser was asked to start them. Not listened to, and not tried on a real phone.

### Step 455: overlapping taps, and exact time (the owner, of what the rhythm game showed: "I think the more relevant ones is the timing and the overlapping tabs")

- **Each finger's tap is heard** (`web/landings.ts`): one that lands before another lifts was hidden by it, since an entity hears one value for a tap. The value now goes to 0 for one step and on again for the newcomer, as strong as it is and where it is; two that land together are heard one after the other. Copies of a group and voices played by touch told fingers apart already, and hear them as before.
- **A touch is heard at the step it landed** (`web/ui/hand.ts`): a finger and a key say when they came down and lifted, and of the steps a frame runs, the first after that hears it. It was the first of the frame, up to a frame early. A touch never waits for another frame.
- **What a scene strikes sounds evenly** (`web/audio/clock.ts`, `web/audio/voices.ts`): a note is started on the audio's clock 25 ms after its step, rather than whenever its frame ran. What a touch strikes still sounds at once.
- **`lag`**, for a scene that asks (`LAG`, `web/vocabulary.ts`): how long what it strikes takes to be heard. Bud judges its touches, and draws its rings, by the beat as heard.
- **What could be taken out of Bud** for any scene is listed in `docs/rhythm-game.md`.

- **The scene's beat** (step 454) judges each finger's tap by itself too, and counts it as one that sets the tempo.

Not yet: Bud on the scene's own beat; the same fixed delay for struck notes and a tune's; a device that reports no delay measured by hand.

Checked: type check, tests (`test/landings.test.ts`, `test/hand.test.ts`, `test/audio-clock.test.ts`, `test/early-audio.test.ts`: notes 100 ms apart, struck by uneven frames at 60 a second, start within 1 ms of that), build; Bud and Pebble by the scene check; two fingers overlapping on an emulated iPhone 13, in the studio and in a session. In the container's browser, which drew only 22 to 37 frames a second, Bud's notes were off even by 14 ms before and 7 after (one run of each). Not listened to, and not tried on a real phone.

### Step 456: scenes that answer a tap where it lands, and patterns to the edge of an upright phone

The scene checker (step 452), run over every scene, found taps that changed next to nothing and patterns with black above and below them. What answers now is made of what the scene is made of, thrown from where it is touched by an emitter on `tap`.

- **Cloud**: a puff of it comes off at the finger, opens and is gone; the cloud springs further and more drops fall.
- **Campfire**: fire goes up under the finger, and the sparks leave from there. They were held to 24 a second by how few there were (`count / life`); now 50.
- **Incense**: a ring of smoke opens from the finger, beside the ring on the bowl.
- **Dawn**: the land is lit where it is touched, and a star goes up from there over the hills.
- **Kaleidoscope**: a flower of three lines opens as far out as the finger and on. It is even all round, so the folds show it wherever the finger is. The draw nearer lasts longer.
- **Light show**: the ball sends a beam to where it is touched, and it lands as a pool of light, flatter on the floor.
- **Wind bells**: a tap on the air is a puff of wind with petals on it, and the bells swing away from it, the nearest furthest: the evening tells each bell, by a route, how much reaches it.
- **Patterns stand to the top and the bottom** (`standingScale`, `web/room.ts`): Current, Fault, Fur, Lace, Loom, Pelt, Tissue and Warp are drawn as much larger as an upright window asks in a session, as they already lay on their side in a wide one. No copies are added, so it costs no more to run.

### Step 458: scenes that see a sound for what it is (the owner: "Create several test cases covering broad classes of interactions and imagery. From abstract to something concrete")

What is heard as an input, two fingers as an input, and four scenes made to find where seeing a sound holds and where it does not. The whole of it, with the findings: `docs/heard-plan.md`.

- **An ear** (`web/sources/ear.ts`): how loud, how high and how rough what plays is, read from its audio as it plays, and when it lands. For a scene that asks (`HEARD`, `web/vocabulary.ts`); an echo lands as softly as it is played.
- **A pinch and a twist** (`TWO_FINGERS`, `web/two-fingers.ts`), from the places of the holds and drags there are, so a loop replays them.
- **A finger is a kind of sound** (`web/scenes/stimulus.ts`): up is high, right is rough, so the four play without a pad.
- **Resonance, Morph, Leap, Orchard**: in the session too. A roll and an echo look unlike each other in Resonance (a ring wound up, rings that walk round) and in Leap (a hover, bounces).
- **A scene may start with sounds** (`sounds` on a built-in one), and a folder of presets, Sweeps: a riser, a fall, a whoosh.
- **A formula reads its entity's own nodes** by name (`rackWords`), so what a scene has worked out shapes a layout's copies; and lines may call sin, cos, sqrt and hash.

Not yet, in the order it would matter: a pinch that reaches the person's own sound; a pad in a session; rules made in the editor.

Checked: type check, tests (`test/ear.test.ts`, `test/two-fingers.test.ts`, `test/heard-scenes.test.ts`), build; the four by the scene check; and in the studio on an emulated phone, with their real sounds from the pad, a roll, and two touches pinching and twisting. Not listened to, and not tried on a real phone.

### Step 459: a stick for the thumb, and what was just played kept (the owner: "It's very awkward. It's like I have to toggle on and off, whereas in my head, I would imagine there were gestures to activate that feature while I'm interacting with the [scene] elsewhere"; and "latching onto them and playing them back at a time I feel is necessary, so I can sustain a source of input while I develop another part")

Three gestures were sketched to be played (`docs/mockups/effect-gestures.html`: thumb rails at the edges, a stick, pulling the shape itself); the owner chose the stick. It takes the place of the pad's Roll, Echo and ● Loop.

- **The stick** (`web/sources/stick.ts`, `web/ui/stick.ts`): while a thumb pushes it, all that is played, on the scene or the pad, goes through what it gives. Up is a roll, faster the further; aside an echo, further apart the further; both at once in between, a roll's hits then echoing too. What is held already joins in, and what was struck within the last beat echoes. Let go, it gives nothing.
- **Any generator** (the owner: "echoes and rolls are just instances of generators"): each way holds a row of generators (`web/sources/generate.ts`), nearest first, and `Fx.given` takes generators, one that runs while held and one after. An arpeggio, whose notes play in turn, needs its presses held back from being heard (`consumes`) before a way can hold it.
- **Left going**: pushed past its rim, what sounds goes on by itself as a ring: a roll as a beat of its hits, an echo that never fades.
- **Kept with nothing pressed first** (`web/sources/catch.ts`): the last 16 beats the person played are always remembered, as heard, rolls and echoes included. Pulled down, the stick shows them and takes the last 1, 2, 4 or 8, lifted, as one loop of every shape and sound together. They are counted back from the end of the beat the last note is in, so the time the thumb takes to come is no part of them.
- **Rings over the scene's foot**, as many as there are, no longer one to a zone. A tap rests one; another brings it back from its start on the next beat. Dragged away it echoes out, with Undo. Held still, it opens the loop editor. Touched while the stick is pushed, it alone is bent.
- **On the beat**: rolls repeat on the beat's own lines, and strike as well as hold (a hold rolled gives the tap too). A scene that says its beat keeps it; any other takes the first loop's pulse, unless something was rolled or echoed to the beat there is.
- Gone: the zone in hand, the effects' rows and their settings a zone, dragging a ring for its speed (Mix has it) and its strength (now in Mix, under the chosen loop).

Known: a loop kept after its next hit was already due misses that one hit, and is in step from the next. A session has no stick or loops, since its strip is there.

Checked: type check, tests (`test/catch.test.ts`, `test/stick.test.ts`, `test/fx.test.ts`), build; on an emulated iPhone 13, two fingers at once: roll, both, left going, kept, rested, brought back, bent, dragged away and undone; four taps half a second apart came back 492 to 506 ms apart. Looked at on an iPhone SE, a phone on its side and a desktop. Not tried on a real phone.

### Step 460: Downbeat's light held under three flashes a second

The first version, measured frame by frame on a phone's screen, was over the usual limit: a quarter of the screen brightened together 4 times a second at 200 beats a minute.

- **One rule lights the whole window**, `lights` (`web/scenes/downbeat.ts`): a kick of the drop, 0.55 s or more after the last, so at a quick pace every other. The glow, the rays, the rings and the swell of the stage go by it (`floods`). Every kick is still heard, and moves the core.
- Claps no longer brighten the sky, the rings and the flash are fainter, and the wheels turn no quicker past 120 beats a minute.

Measured again at 108, 150, 170 and 200, with the three kinds of drop: together at most 2 in a second. No check does this for other scenes.

Checked: type check, tests (one new in `test/downbeat.test.ts`), build, the scene check. Not seen on a real phone.

### Step 461: a pinch and a twist bend the sound itself (the owner: "imagine me pinching, twisting the scene, and that already confers a quality of sound")

- **A `bend` component** (`src/library/components.ts`, `web/audio/bend.ts`): pitch, brightness and roughness of the person's own sounds as they play, properties like any other, so one value moves picture and sound. At rest nothing is changed.
- **The ear hears the sound as bent**, so the picture follows it by the rules it had.
- **Morph** has one, moved by two fingers: apart is higher and brighter, together lower and darker, round is rougher or smoother.

Checked: type check, tests (`test/bend.test.ts`, `test/heard-scenes.test.ts`), build; the kind's sound measured on a tone, a saw, a chord and noise; and Morph in the studio on an emulated phone, two touches over a sound playing from the pad, the output's spectrum read. Not listened to, and not tried on a real phone.

### Step 462: events that carry their sound, and a memory of them on the beat (the owner: "Why wouldn't a event carry the sound itself?", "Both", "build it with downbeat as the test")

- **An event carries what it sounded like** (`Signal.sound`, `src/scene/inputs.ts`): which sound, and how loud, high and rough as it landed (`web/ui/sounds.ts`, from the ear of step 458, as bent by step 461). What asks for none of it hears what it did.
- **What lands is remembered for two bars**, with its step of the beat, its place and what it was on (`src/scene/bars.ts`). One memory: a shape's own is what reached it, the scene's is all.
- **Four readings of it, as inputs** (`PLAYED_BAR`, `web/vocabulary.ts`): like the last bar, busy, off the beat, rising; on this thing or in the scene; and `barHeard`. Links, formulas, mappings and the arrows between states read them as they read a tap.
- **The beat can lean to who plays** (`leansTo`, `src/scene/beat.ts`), its place and its pace. Before, a rhythm kept a little slower than its count in never filled the ring: found by playing the old scene and the new the same rhythms at six tempos.
- **Downbeat made again from these** (`web/scenes/downbeat.ts`): the 34 rules that heard a rhythm are 14, held to its tests. A sound stands on the wheel as high as it is.

Next: states that keep a bar, play it back and forget it (`docs/bar-memory-plan.md`).

### Step 463: shapes that change one another (the owner: "focus on how different components within the scene interact with each other to produce striking visual effects on the basis of their own visual properties")

`docs/mingling.md`. Five ways to interact were sketched to be played (`docs/mockups/interactions.html`: Merge, Interfere, Flow, Spread, Chase), and Merge grown into a scene.

- **Confluence** (`web/scenes/confluence.ts`): twelve shapes under three rules, by hue, size and outline alone. Alike draw together and opposite push apart; where outlines touch they are one, sound and agree a little; company fills a shape until it turns to the far hue and throws off the rest. A finger or a sound is one more shape.
- **`among`, a primitive** (`src/core/graph.ts`): for each other thing, a small patch without memory, added up. In the three engines alike (`test/among.test.ts`), and as lines with `their.x` (`among`, `web/scenes/lines.ts`).
- **`contour`, an effect** (`src/library/effects.ts`): the picture as a map, near lights one body with one edge. In Add; a hold and a tap play it.
- **A glow's outline**: `lobes` and `wavy`.

Not yet: `among` in the editor; shapes of different entities knowing one another; more than some dozens.

Checked: type check, tests (`test/among.test.ts`, `test/confluence.test.ts`, `test/effects.test.ts`), build, the scene check, flashing measured, and on an emulated phone in the studio, played and edited. Not listened to, and not tried on a real phone.

### Step 464: states taken as shapes meet, and a case study of each way to interact (the owner: "create case studies from these, and implement state")

`docs/meetings.md`.

- **States by where copies are as they move** (`src/scene/chart.ts`): the selectors `touching` and `near`, and five readings of a copy's own, its gap to the closest, how many it touches, how many are near, how far across and down it is. In the States view, under Whose and in a view of their own, Near.
- **Four scenes**: Kindling (a state passed by touch), Pursuit (three kinds that catch one another), Wells (a field bent by what draws and what sends), Crossing (rings that fall into step). A crowd that moves by its states is `crowd` (`web/scenes/crowd.ts`).
- **`among`** keeps the most or the least where told, passes over those that do not count, and runs as one loop (`src/core/among.ts`).

Not yet: forces in the editor; copies of different groups knowing one another; an outline other than a circle for what touches.

Checked: type check, tests (`test/meeting.test.ts`, `test/meetings.test.ts`, `test/among.test.ts`), build, the bench, the scene check, flashing measured, and the States view on an emulated phone. Not listened to, and not tried on a real phone.

### Step 465: Downbeat on the beat, a second one to compare

From the design rules drawn from Golan Levin's thesis and Rez (rule 2: answer now, pay off on the beat). What is tapped in Downbeat clicks at once and its note and light land on the next sixteenth; Downbeat itself is as it was.

- **`DOWNBEAT_SNAPPED`** (`web/scenes/downbeat.ts`, `docs/downbeat.md`): the same definition but for a few lines of rules. A tap just after a step sounds at once; the count in and the drop never wait. What is judged goes by when the finger landed, as before.
- **Next after Downbeat** in a session, so a swipe goes between them.

Checked: type check, tests (`test/downbeat.test.ts`: the same energy, phases and tune as Downbeat, with sound on time and 60 ms late; every tap clicks in its own step; a note that waited lands with the kick), build, the scene check, both played for 24 s by touch on an emulated iPhone 13 with no errors. Not listened to, not played by hand: whether it feels better is what it is there to find out.

### Step 466: Choir from one Singer (the owner: "unifying templates with effectively filling them with components rather than basic shapes")

- **One Singer** (`src/library/singer.ts`), a component with its shapes, motions, states, two voices and the six parts of the song. By itself it is a soprano that begins after 13 seconds, and answers a touch.
- **One layout of six** (`web/scenes/choir.ts`) says by formulas where each stands, how tall it is, its hue and its part. No singer is named, but for which panes of the window are whose.
- **What the engine lacked** (`docs/component-props-plan.md`): a component's own values, given by its use or handed down; states a component brings; touch-played voices in copies; a copy's own voice as something it reads; a voice that knows several tunes. One of a component's states is each copy's, so `nearest` is whoever stands beside it.
- **In the editor** the singers are one row, `singers ×6`, where there were six, so what is changed is changed for all; one alone is not yet. Grouping what holds a voice took away the whole group (a copy's voice was taken for one left behind); it no longer does.
- **The scene check** made the sounds of voices written in the scene, not those a component brings, so Choir looked unanswered.

Not yet: what a component takes and its states are not shown in the editor.

Checked: type check, tests (`test/singer.test.ts`), build, the scene check. Each singer's start and stop over 75 seconds, left alone and with one led, is the same as before to a tenth of a second. Not listened to, and not tried on a real phone.

### Step 467: a component's values and states in the editor, and one copy changed alone

- **Values**, a view of a component in a slot (`takenView`, `web/ui/focus.ts`): every value it takes, whose each is (the component's, the layout's, the copy's own), and ↺ to put back what was given. A chip a copy, or a touch on it in the scene, shows and changes that one alone.
- **One copy's own value** is an override on the use, by which copy it is (`over`, `alone` in `src/scene/arrange.ts`), so a slot still gives all the rest, and goes on giving it.
- **A component's states** are shown and changed as anything's (`chartsOf`, `src/scene/entity.ts`). Its diagram changed is the scene's from then on; the component is as it was.
- **Found on the way**, in any scene. Where something in a scene is blended, what was chosen was never lit: the dulled scene was laid over it (`web/render/inset.ts`). On a larger screen a state pressed did not open.

Not yet: a shape inside one copy changed for it alone; a component of one's own that takes values or has states.

Checked: type check, tests, build, the scene check, and the editor on an emulated phone and at a desktop's size: a singer touched, its hue changed and put back, a state opened and a value changed in it. Not tried on a real phone.

### Step 468: what each state drives, and the scenes' rules held in states (the owner: "externalize the design rules into the UI so I can observe the rules that are driving audio responses through the visuals"; "If we can observe them through just the use of state, then that's okay")

A sound was made to play in two ways: moved or struck by a state (Kindling, Choir), or by a line of the scene's rules that nothing in the editor showed (Downbeat, Resonance, Morph, Leap, Orchard, Confluence).

- **What a state drives** (`web/ui/drives.ts`): worked out from what is there, never written by hand. With one state on and those beside it off, the most every sound and shape can come to; what can come to more there than in another is that state's. A sound no state has a say in is under *any state*.
- **In the States view** (`web/ui/state-chart.ts`): under each state its sounds, then its shapes, each lit as it sounds or is moved. The diagram takes only the height it needs, and they go under it.
- **Downbeat's form is its states**: building (start, kick, echo, hats, bass, roll, each at its own energy), breath, drop, release. Its rules read them, so moving an arrow's line moves when a sound joins. Before, five lines of formulas.
- **Resonance** (sowing, bursting) and **Morph** (gathering: still, sounding, climbing; opening) hold theirs in states too. **Leap**, **Orchard** and **Confluence** have states that say theirs: smooth or rough, rain, sun or wind, by the same lines.

Not yet: a sound that answers a touch at once (a tone or a knock, rain or wind) is still struck by its rule, as a state comes a step later, so moving that arrow's line does not change it; Resonance's rules for each seed, Confluence's meetings, the forces that move shapes, the kinds of drop, and Vigil have no states.

Checked: type check, tests (`test/drives.test.ts`: Choir's Singer among them, and six scenes played, and whatever is struck is struck in a state that lists it), Downbeat's sounds against the old ones for 60 s of three rhythms (the same but for one softer kick after the release), build, the scene check, and the States view on an emulated phone and a desktop. Not listened to, and not tried on a real phone.

### Step 470: the drawer stays put under a control's drag (the owner: "Ensure the drawer itself contains the anti drag behavior so that all views within don't suffer this bug"; "the controls don't get the drag event over the drawer")

Three things took the drawer aside with a finger that was not swiping between its views:

- **A picture beside its sliders** (a place, a size, a turn, a part's tab) was dragged and the drawer with it. What a swipe leaves be was a list of names in `web/ui/focus.ts`, and these were not in it. Now a control says so itself, by a `touch-action` without sideways (`none` or `pan-y`), which each had already for the browser: `takesSideways` in `web/ui/swipe.ts`, for every view and Import.
- **A scroll that drifted sideways** became a swipe partway, so the drawer scrolled and slid at once. Which way a finger goes is decided once, as it sets off, and a swipe does not scroll.
- **What was drawn again under a finger** never heard it let go, and the drawer was left aside. The end is heard where the finger began.

And every sheet has `touch-action: pan-y pinch-zoom` (`web/index.html`, "Sheets"), so the browser itself only scrolls it up and down. A swipe still takes the view aside with the finger where there is a level that way, as before.

Checked: type check, tests (`test/swipe.test.ts`), build, and by touch on an emulated iPhone 13 in Chromium: pictures, sliders and fields dragged in Transform, Appearance and All with the drawer still, and swipes back and forward between views and in Import. Not tried in Safari or on a real phone.

### Step 471: pinching, and what other gestures are missing (the owner: "There's some other gestures we haven't supported yet, like pinching"; "and find other gaps")

- **The view is pinched in Edit** without Pan. Before, a pinch chose whatever the first finger landed on, and then sized it. A finger now chooses as it lifts (`chooseOnLift`, `web/main.ts`), and a second one before that has the two move and zoom the view (`moveView`). A mouse chooses as it is pressed. Begun on the shape chosen, a pinch still sizes and turns that.
- **A sound's wave is pinched** in the clip editor, about the fingers and to any width between the buttons' steps (`zoomWide`, `web/ui/clip-editor.ts`). What the first finger had begun is given up, unless it was dragging something already.
- **`pinch`, `twist` and `two fingers` are among the default inputs**, so any property can be linked to them in any scene, one kept before included. Let go, they slide back as a drag does.
- **The gaps** are ranked in `docs/gestures.md`: a flick, a double tap and a two-finger tap to undo first.

Checked: type check, tests, build; on an emulated iPhone 13, the view pinched with nothing and with something chosen, taps after it, a wave pinched out and in, and a disc's scale linked to `pinch` and played. Not tried on a real phone.

### Step 472: the drawer put away on a phone on its side (the owner: "Landscape takes up canvas space as I can’t lower and hide the drawer")

On its side the pad is a column, 46% of the window. Folded, only its zones went: the stick stayed, and so did the whole column's room, black over it.

- **In Play** the grip is down the pad's edge there. Tapped or pulled to the right, all of the pad goes, and the scene has the window; the grip is left at the screen's edge, clear of the notch, with the loops' rings beside it. What fills a scene is laid out for the whole window (`fitRoom`), and a scene that is all pattern (`PATTERNS`, now in `web/room.ts`) lies on its side to reach every edge, as in a session.
- **In Edit** the column of what is chosen has the same grip. Put away, it comes back by the grip, or when something on the scene asks for it (a handle tapped, for what could move it). Edit's canvas is still what Play shows with its pad open.
- **Upright** the pad's grip can be pulled down and up, as well as tapped.

The pull is `web/ui/pull.ts`. Whether the pad is folded is kept on the device, one answer for both ways up; the column in Edit is open again on each visit.

Checked: type check, tests (`test/pull.test.ts`), build, and by touch on an emulated iPhone on its side in Chromium: Loom, Bars and Circle, pulled away, back and tapped, a drag on the turned Loom landing under the finger. Not tried in Safari or on a real phone.

### Step 473: a flick (the owner, of the gestures missing: "All three, in that order", a flick, a double tap and two fingers to undo)

- **A finger still going as it lifts is a flick**: `flick`, as strong as it was fast (from 300 CSS pixels a second to 2,000, the finger's own pace whatever the size of what it is on), with `flickAcross` and `flickUp`, which way. Come to rest first, or taken away, it is none (`end` of `startDrag`, `web/ui/gestures.ts`). Given on the scene and on the pad's zones, in every scene, one kept before included, and kept by a loop as any act is.
- **`flies off`** is a motion made for it (`FLIES_OFF`, `src/library/expressions/index.ts`): a shape goes the way it is flicked, as far as the flick was fast, and springs home after a while, or stays. Linked to a shape's place it takes both its sides, as follows finger does. `flick` itself is in the tray for any other motion.
- No sound is marked with it, and a formula has no word for it yet.

Checked: type check, tests (`test/flick.test.ts`), build; on an emulated iPhone 13, the circle's disc linked to `flies off` and flicked up and to the right, there and back. Not tried on a real phone.

### Step 474: a Singer added by itself (the owner, of a scene that said it was empty beside its singer: "I added it and got an error again")

- **The cause.** Added to a scene by itself, a component shows how it plays (`playedIn`, `web/parts.ts`), which works its groups out alone. The Singer is the first component that takes values (step 466), and its formulas read them: `sway` was not known there. In Choir a layout holds it, and that view is not drawn, so it was not met.
- **What followed.** The scene had been changed by then, but the panels after the one that failed were left as they were: Play went on saying "This scene is empty", and Undo kept what it had undone without showing it.
- **Now** the groups know the values, what the use gives or the component's own (a formula of the copy it is in is not known there, so its own). And an edit is what runs, and the empty message right, before any panel is drawn (`rebuild`, `web/main.ts`).

Checked: type check, tests (`test/singer.test.ts`), build, and on an emulated iPhone 14 Pro in Chromium: a Singer added to a new scene and to a row of three, moved, undone, played, and each of its views opened. Not tried on a real phone.

### Step 475: a double tap

- **In Play** a second tap on the same thing, within 0.35 s and a thumb's width of the first, gives `doubleTap` as well as its own `hit`: a tap is still felt at once, and never waits to know whether another comes (`createDoubles`, `web/ui/gestures.ts`). On the scene and on the pad's zones, in every scene. A third tap begins again.
- **In Edit**, twice on nothing with the view moved or zoomed puts it back as it was. Where it had not been moved, a second tap goes out a level, as before.

Checked: type check, tests (`test/flick.test.ts`), build, and by touch on an emulated iPhone 13. Not tried on a real phone.

### Step 476: two fingers tapped to undo, three to redo

- **In Edit, on the scene**, after drawing apps: two fingers down and up within 0.35 s, neither moving more than a tremble, undo, and three redo (`createFingerTaps`, `web/ui/finger-taps.ts`; `taps` in `web/main.ts`). Wherever they land, on nothing, on the shape chosen or on its handles.
- What each finger would have done by itself is not done: nothing is chosen or linked, the view does not creep, and a pinch on the shape chosen sizes it only once a finger has gone six pixels.
- Not while the scene is tried, nor where a touch plays (a voice's view), nor with a finger on the drawer. Those of the Sounds have a history of their own, and it is still by its buttons.

Checked: type check, tests (`test/finger-taps.test.ts`), build, and by touch on an emulated iPhone 13: a disc moved twice, undone twice on it, redone, and the same beside it; two taps on nothing with the view zoomed. Not tried on a real phone.

### Step 477: Add in three tabs (the owner: "The add drawer is now too verbose with the vertical columns"; "The number of categories brings back the old issue of having to scroll to find what you want"; "A: three tabs")

Mockup: `docs/mockups/add-tabs.html`. The columns of step 350 had seven kinds side by side, and the 45 images, under the shapes and the emitters, were far out of view.

- **Three kinds, one shown at a time** (`addPanel`, `web/ui/components.ts`; `addTabs`, `web/ui/focus.ts`): Shapes, with one's own first; Layouts, with the paths; Images, with the emitters. Effects is a fourth once the scene holds something to change. The tabs are in the tray at the drawer's foot, as a level's views are, and it opens on Shapes.
- **All of a kind in view, with its names**: the rows share the height there is (`.add-grid`, `web/index.html`). The images are many, so at its usual height the drawer goes to its highest for them, and back after; the height the person chose is kept.
- **Voice** is a button beside the trail, not a kind of one thing.
- **Each layout once**: row, column, cells and stack (`STARTERS`); how many is set in its Layout view.
- The picker for a slot or a path has the same kinds, and tiles as close.
- At its lowest the drawer is still one row swiped along. On a phone on its side the images scroll, and so does the picker for a slot where it shares the drawer with a view.

Checked: type check, tests, build; on an emulated phone at 390×780, 360×640 and 844×390, and at 1000×760 and 1400×900. Not tried on a real phone.

### Step 478: what else could break as the Singer did (the owner: "extrapolate from this case similar potential errors and edge cases, especially with regards to using component groups and adding, deleting, and editing them into a scene"), and three small things on the way

Every shape, layout and image was added, looked at in every view, grouped, undone and removed on an emulated phone, and random edits were made to scenes and to components of one's own, each reopened after. What was wrong:

- **A component edited could stop what uses it from opening**: a Singer added inside a component that a scene held in a ring of rings was kept, and the scene then would not open and was offered for deletion. The edit is refused where it is made, and says what uses the component (`brokenBy`, `web/parts.ts`; `rebuild` in `web/main.ts`). What did not open before is not held against it.
- **A voice added inside a component stopped every later edit there from being kept**, and states added there were dropped without a word: a component keeps its groups and their motions. Neither was offered while one was edited, until step 482 kept them.
- **The Slots view** put its handles in a corner for a group that nothing places (Mandala, Constellation, a plain group): its copies are read as they are arranged (`copiesOf`, `web/ui/reach.ts`).
- **A component's value typed past its range** (a Singer's flicker at 0) was an error: held to its range, as its slider is.
- A size linked below nothing drew its picture with a width below nothing (`web/ui/value-pictures.ts`), and a refusal in Add was said twice.

And, asked for beside it:

- **offset** is what a group's and a slide's `along` is called where it is shown (the owner: "Would offset be a better term in this case?"). The data keeps `along`.
- **Nothing cut short in a view's rows**: names wrap, and a number has room for five figures and its sign (`.value-rows`, `web/index.html`); the scene's name fits the top bar on a phone.
- **The colour field goes from white to black** (the owner: "There's still a little bit of lightness that I can't achieve"): its lightness ran from 0.97 to 0.2 (`web/ui/colour-pad.ts`).

Still refused, with its reason: a Singer, or a component that holds one, inside a group of several that is itself inside a group, and two of them in one group.

Checked: type check, tests (`test/parts.test.ts`, `test/colour-pad.test.ts`, `test/slots-view.test.ts`), build, and on an emulated iPhone 13. Not tried on a real phone.

### Step 479: the box round a ring takes in its line (the owner, of a ring of three with a stroke: "The selection box is off")

The box was round the copies alone: three on a ring reach half as far to one side as to the other, so it cut through the line. A path with a stroke or a fill is something seen, and is now measured as one (`lineBox`, `web/main.ts`; `linedBounds`, `web/ui/shape-box.ts`), as thick as its stroke and as its knobs have it now. So is a path nested in another's copies. The box round the whole entity while it is moved, the framing of what is edited alone and the rows' pictures go by it too. A path that shows nothing is still boxed by its copies.

Checked: type check, tests (`test/shape-box.test.ts`), build, and on an emulated iPhone 13, before and after: a ring with a stroke, one without, one moved, turned and scaled, and three rings on a ring. Not tried on a real phone.

### Step 480: judging a tap, built and taken out again (the owner: "I didn't want missed to be in the editor because that was just a construct specific to that scene"; "derived states is just a computation")

- How far off the beat a tap was, as values, and a missed beat, as an input, were on `main` for under an hour (`a6b9cc5`) and are out, before it is settled whether anything has to be built for them: `docs/judging-plan.md`.

### Step 481: no folder on a group's row (the owner: "The folder here does nothing different the the chevron")

- **The folder puts a row in a group of its own**, to add others beside it; the chevron goes into it. On a group that is one already it only put a group in a group, which looked like nothing. A plain group, one copy laid out by nothing, no longer has it (`plainGroup`, `web/ui/layer-edits.ts`), in the phone's list and in a desktop's tree. Shapes and layouts (`ring ×3`) keep it.

### Step 482: a component of one's own keeps its voices and its states (the owner: "build that.")

- **A voice** in a component is held as its shapes are, and says which part of a copy it is on ("@ › row"): each copy has its own, played by a touch on that part of it (`playsOn`, `src/scene/arrange.ts`; `partFrom` and `definitionOf`, `web/parts.ts`). Its loudness and pitch play that copy's motions and states alone.
- **States** are kept by what has them: all of the component ("@") or anything in it ("@ › dot (each)"). Each copy of what uses it is in one of its own (`chartedOn`, `src/scene/component.ts`; `chartsOn`, `src/scene/entity.ts`). Those of a group's own copies inside a component (states inside a state) are shared by every copy that uses it.
- **Several things with states in one group**: a second Singer, or a second component, has its states where it is. They were refused.
- **Edited again as it was**: what is kept opens in the editor as the voices, states and motions it was made of. A scene's file brings them too.

Not yet: a component with states inside a group of several that is inside each copy of another is still refused; and the values it takes (`knobs`) are the Singer's only.

Checked: type check, tests (`test/parts.test.ts`), build, random edits inside components, and on an emulated iPhone 13: a voice and states added, reopened, used, and tapped in Play. Not tried on a real phone, and the sound itself was not listened to.

### Step 483: pressing a link moves nothing (the owner, of the Transform view at its highest: "Clicking link caused a layout shift")

What could move a value opened in the list under its row, so every row after it went down by as much; a turn's or a scale's card went to the drawer's full width as well, and a colour's number took a line to itself.

- **It opens over the rows** (`.row-pick`, `web/index.html`; `placePick`, `web/ui/focus.ts`), as wide as the list, right under the row whose link was pressed, or over what is above it where there is no room under it. A link's amount opens the same way, with its *sec ago*.
- **The list does not scroll** for a link button that is in sight as it is pressed; one asked for from the scene is still brought into view.
- Still so: once a motion is chosen, its own row is added under the value, and a turn's or a scale's card widens for it.

Checked: type check, tests, build; the place of every field, slider and link button before and after each link was pressed, the same to the pixel, in Bars (Transform, Appearance, Layout) on an emulated iPhone 13, at 320×568 (Transform) and on a desktop, and in Lotus (Transform). Not tried on a real phone.

### Step 484: the whole scene chosen over a scene of one thing

Adding a camera to a scene of one thing that holds a layout or a component (a row, a Singer) left the drawer empty: `Cannot read properties of undefined (reading 'Singer')`. The effect is the scene's, so the scene is chosen; its list then has the one thing's own rows, and they were read from the scene's definition, which has none. After the effect was removed, the eye and the bin of those rows were the scene's too.

A row is read from the thing it is of, and changed on it, whatever is chosen (`layered`, `actingOn`, `web/ui/focus.ts`), as the desktop's tree has it.

Checked: type check, tests, build, and on an emulated iPhone 13 with a Singer, a row, a circle and a fountain: the effect added and removed, then the thing hidden, removed and undone. Not tried on a real phone.

### Step 485: a path told from a group (the owner: "a path represents its fill shape the same as a group")

Mockup: `docs/mockups/group-or-path.html`. A ring with three discs and a group with a ring in it had the same row, and inside either what it holds was a row under its first one.

- **A row says what it is** (`pathSaid`, `web/ui/compose.ts`): a path what is on it (`Path · 3 discs on it`), its name without its ×3; a group how many it holds (`Group · 1 inside`), its picture a stack. A shape that holds others is a group too. Where one is blended or faint, that takes the place of the count.
- **Inside a path**, the path is a line and which, and what is on it is under words of their own, `On each of its 3 places` (`placesSaid`; `under` on a row, `web/ui/layers-panel.ts`), no longer set in as a group's would be. The same for a layout that is no line.
- **Inside a group** there is no Layout row: only what it holds, its name marked with a folder. With no row in the band the views are the group's own, Layout among them, as in a shape that holds others.
- **The folder that puts a row in a new group has a plus** (`groupAdd`).

Checked: type check, tests (`test/compose.test.ts`), build, and in a browser emulating a phone and a desktop: paths, a path on a path, a layout, a group and a shape that holds another, gone into, scrolled, and one dragged over another. Not tried on a real phone.

### Step 486: linking moves nothing, from the press to how far (after the step before on links: choosing a motion still moved the rows, and so did a link at the drawer's middle height)

- **How far each motion goes is over the rows too** (`float`, `web/ui/focus.ts`; `.row-pick`, `web/index.html`), in the list of a view's values: open once a motion is chosen, and again from the value's link button, with what else could move it under it. It used to be a row under the value, always there, and a turn's or a scale's card widened for it.
- **Closed, the link button is that of what moves the value**: its picture, in its colour. It puts what is open away, and so does a touch on nothing.
- **A value gone into stays laid out as it was** while its link is pressed and a motion chosen (`held`): its picture used to go, and the page to scroll. Left and come back to, it is as before, its motions as rows; so it is once a motion's settings are unfolded.
- **Which of two or three is linked** (across or down) is beside what could move it.
- It is under its row, or over what is above it; with little room either way it scrolls inside.
- On a desktop the list kept its place only from the second press: how a thing is placed, shaped and looks is one view there, by any of its names.

Checked: type check, tests, build; in Bars and Lotus, every link in Transform, Appearance and Layout pressed, a motion chosen, its amount typed and put away, with the place and size of everything else in the drawer the same to the pixel, on an emulated iPhone 13 at both heights, in Bars also at 320×568 and on a desktop. Not tried on a real phone.

### Step 487: no word cut short (the owner, of a group's Layout and Slots views: "Truncating is still happening. Crawl and perform a lean pass")

A crawl pressed its way through the editor, the launcher and Play on a phone (390 and 360 px, upright and on its side), a tablet and a desktop, and at every step listed each word that was wider than what shows it.

- **Where the drawer is** (`trailOf`, `web/ui/focus.ts`): the trail scrolled to its end, so its first level was cut mid-word ("oup › Slots"). The levels there is no room for are now behind "…", which shows them all in the place of the row's tools; ‹ is still one level up.
- **The views at the drawer's foot** are each as wide as their word, so all eight, or a path's nine, are in a phone's width.
- **Names go on to a second line**: a scene's in the top bar, a motion's in its row and in the list of motions (what it moves, past three, is the first two and how many more; opened, all of them), a state's effects, a value's tile.
- **The layouts to pick from**, and what a motion can move, wrap rather than run off the side. A row that does scroll sideways fades where more of it lies.
- **Numbers**: a motion's amount has room for five figures and its sign, and a formula's field has its row's width.
- **On a desktop** a layer's bin and grip take room only under the pointer; its blend is left out whole where it does not fit.
- **On a phone on its side** Edit alone is its picture, and the list's buttons are narrower.
- **Paused, with a scene of one's own, on a phone**, the Play button had neither its word nor its picture: it has its picture.

A name the owner types can still be longer than any place for it, and then ends in "…".

Checked: type check, tests, build, and the crawl again at each size. Not tried on a real phone.

### Step 488: components and formulas local to a scene (the owner: "the singer shouldn't be accessible throughout the app, but it's certainly reusable within the component, within the scene it was created"; "if we can't, then the system should be able to publish or add to the library")

`docs/scene-local-plan.md`. The owner chose that a scene keeps its own copy of what it takes from the library, and is offered the update.

- **A scene has components and formulas of its own** (`src/scene/named.ts`), laid over the library for that scene alone, and used inside its components too. A formula that takes nothing is read by a link or a state's arrow, as an input is.
- **Published by hand**, with what it needs (`web/named.ts`). Publish and Update are on a component's row and by a formula, only while there is something to do.
- **The Singer is Choir's** (`web/scenes/singer.ts`), out of the library. Scenes and components on the device that use it, or any component of the library's, have their own copies from the first time they are read.
- **A component made from a group with functions of its own** failed when used; it keeps them now.
- **A formula of one's own, pressed while the line over it was being typed in**, was drawn again under the finger, and the press lost. It is not, and what was refused stays on its line with why.

Checked: type check, tests (`test/named.test.ts`, `test/scene-names.test.ts`), build, bench, Choir's sheet, and on an emulated iPhone 13: a component made, published, used, updated and undone; Choir's Singer published; formulas made, published, put in from the library, refused where in use, linked, and read by an arrow. On a desktop, the list with Publish in it. Not tried on a real phone.

### Step 489: a formula reads the tempo (the owner, of the beat a tap landed on: "isn't that just tap.ago?"; "Read tempo")

- **`tempo`**, a word beside `beat`: the beats a minute the scene goes at now, followed as it is changed or tapped (`TEMPO`, `src/scene/beat.ts`; `src/library/senses.ts`). With it `beat - tap.ago * tempo / 60` is where in the beat the last tap fell, so what a scene calls early, or missed, is a formula of its own: `docs/judging-plan.md`.

Checked: type check, tests (`test/beat.test.ts`), build, and on an emulated iPhone 13: `tempo` offered in the formula line, and a disc sized by it growing as the tempo is turned up. Not tried on a real phone.

### Step 490: nothing moves under a press (the owner: "have an agent do an exhaustive crawl for any interactions that may also cause a layout shift", "and ensure we test each view of the drawer")

Every control was pressed, dragged and typed in by a crawler, in every view of the drawer at its three heights, on a phone on its side, a tablet and a desktop, in Play, Mix and the sounds: some 5,500 presses, each measured before and after. What moved that was not asked to:

- **The top bar.** Paused, Step once pushed Pause from under the finger and took Play's word. On a phone it now hangs under Pause, over the scene. The bin and the history are there in a built-in scene too, dimmed, so its first edit, which makes a copy, moves nothing.
- **Edit alone** is the last of the drawer's first row always: the values beside the one open go before it (`showBand`, `web/main.ts`).
- **The tabs of a layout and what it holds** stay in Slots as a handle is let go, and in a step of the layout, which keeps the layout's views too (`stepViews`, `web/ui/focus.ts`).
- **How many**: of one copy there is nothing to share out, so who has what is dimmed, not gone.
- **States**: with none yet, the room of the diagram is kept, and what adds one is a single row under it, swiped along; in the drawer's list, that row is over the states.
- **Import** has Your sounds from the start.
- **A row swiped along** stays where it was, and moves only if what was pressed is partly out of sight (`revealAcross`, `web/ui/shell.ts`).
- **A layout made a curve** stays in the view it was picked in, now called Place.
- **A refused number** says why over what is under it, never between the rows; and digits typed in a slot's field do not widen it.
- **What a motion is to move**: the motions that cannot are dimmed in their places.
- **The drawer at its highest** stays so as the sounds are opened from a voice.
- **The loop editor and Mix**: a button is as wide for every word it may say.

Left as they are: Images raising the drawer (step 477), a list one longer or shorter by what was added or removed, the views of another thing chosen being others, a search field opening along its row, and the lowest drawer coming up for a view that has no toolbar.

Checked: the crawl again on what was changed, and what it had left out: long presses (some 300 controls held, nothing moves), the loop editor, and fields with the keyboard up, which is told in the page's `viewport` to cover it and never resize it. Not tried on a real phone.

The same on every screen (the owner: "Ensure this is equal across desktop, tablet, and mobile"): each fix was pressed again on a phone upright and on its side, a tablet both ways and a desktop. Three things differed, and are put right: Images took a tablet's drawer nearly to the top, up 710, and now only as far as its rows need, 107 (`raisedFor`); in a step of a layout a desktop's Design tab came apart into a phone's Transform and Appearance (`stepViews`); and a step's knobs were squeezed beside which copies it is for, their sliders with no width, because a link's chain had the same class.

### Step 491: a tap in time, and early or late, out of what every scene is given (the owner: such things "shouldn't actually be in the preset library")

- **`inTime` and `offBeat`** are gone from the inputs a new scene starts with (`web/vocabulary.ts`): what counts as on the beat is a scene's to say, by a formula or an input it asks for itself, as Downbeat does. No built-in scene used them. The engine still gives them to a scene that asks, so one kept from before, whose inputs are written in it, plays as it did.

Checked: type check, tests (`test/mine.test.ts` opens and plays such a kept scene), build, and an emulated iPhone 13. Not tried on a real phone.

### Step 492: one main component, and its instances (the owner, of Publish and Update: "any scene that holds the component will broadcast changes to its own local instance rather than it being changes made on a template"; of what other scenes do: ask first)

- **A group is made a component from its row**, in place, and is its main: editing it changes every instance in the scene at once (`ArrangementRoot.main`, `fromMains` in `web/parts.ts`). What Add gives is an instance.
- **An instance has values of its own** over the main's (`sets`, `withSets` in `src/scene/component.ts`), each with a way back to the main's; a way to its main, in another scene too, and back; and Detach, which makes it shapes of the scene's own (`detachedAt`).
- **＋ Library once**, on the main's row. The library then follows the main (`shareMains`, `web/named.ts`), and the instances in other scenes show Update, and stay as they were until it is pressed.
- **Publish is gone** for components. A formula still has it.

Checked: type check, tests, build, and the whole journey across two scenes on an emulated iPhone 13 (made, added, a value of its own, the main edited, undone and redone, in the library, taken in the other scene, gone to its main and back, updated, detached), and a desktop window. Not tried on a real phone.

### Step 493: a component brings the inputs it reads

- **`Part.inputs`** (`web/parts.ts`, `web/named.ts`, `web/reads.ts`): what a component reads that not every scene has goes to the library with it, and into a scene that takes it, as its formulas do. Taking `tap in time` and `early or late` from what every scene is given (step 491) had left a component that used one unanswered in a new scene. `docs/scene-local-plan.md`, "The inputs a component reads".

Checked: type check, tests (`test/scene-names.test.ts`), build, and on an emulated iPhone 13: a component kept from before, played by a tap in time, added to a new scene, answers at once, and after undo, redo and a reload. Not tried on a real phone.

### Step 494: every shape starts as large as any other (the owner: "The circle shape was bigger than the solid ring by defaults which was so small in comparison. Ensure we have a normalized starting size for our shapes where they make sense")

- **In a group**: a shape added to the scene was 120 px across, but one put in a group beside it was the library's default, 24 px. A group lays nothing out, so there was no room to fit it to and it was left as it was (`fill` in `web/ui/focus.ts`). With no room to fit, it is now as large as one added to the scene.
- **By its box**: a size is from a circle's middle to its edge, to a square's corner, and a line's whole length, so the one number, 60, made a box 85 px wide, a triangle 104 and a line 60. `byItself` (`web/ui/compose.ts`) now measures the shape: the longer side of its box is 120 px, images too.
- **As before**: what goes on a path or in a layout's slots is fitted to its room, and what was added already keeps its size.

Checked: type check, tests (`test/compose.test.ts`: every shape and image offered), build, and on an emulated iPhone 13: a solid ring, a box and a line each added to a group with a circle in it. Not tried on a real phone.

### Step 495: the drawer's views chosen as the list's rows are (the owner: "Have the toolbar have the same selection strategy as the component list. Ensure it doesn't drag the drawer when it's being swiped")

- **The row of views at a phone drawer's foot follows the finger** (`web/ui/tab-scrub.ts`), and the view that comes to its middle is opened, there and then; let go moving, it carries a little and rests on one. A touch on a view brings it to the middle. With none open (a list), the row rests from its start, all of it in sight. The kinds in Add and the values beside one at the drawer's lowest are the same row, and go the same way.
- **It is never the drawer's swipe**: a finger that begins on the row does not take the drawer aside, up or down (`not` in `web/ui/focus.ts`, on every screen).
- A desktop's tabs, which wrap, are as they were.

Checked: type check, tests, build, and touches sent to an emulated iPhone 13 at the drawer's three heights and on its side: swipes both ways, a flick, a drag down, a tap; the drawer never moved. Not tried on a real phone.

### Step 496: a plain group has no Slots (the owner: "Group has slots when it shouldn't have, and this UI looks broken")

- **No Slots view on a plain group**, one copy laid out by nothing: slots are a layout's (`hasSlots`, `web/ui/layer-edits.ts`). One that was given something by its Slots before (a turn, a delay) keeps the view until that is taken away. A motion applied to a plain group opens Motions.
- **The Slots picture is whole** at the drawer's middle height on a phone: the row of the layout and what it holds, over it, pushed its lower half under the tray, on layouts too. That row is not shown there; it is at the highest.

Checked: type check, tests (`test/layers-panel.test.ts`), build, and on an emulated phone (390 and 360 wide, and on its side): a group, a ring and a row. Not tried on a real phone.

### Step 497: a shape in a group keeps its scale (the owner: "When modifying the stroke width it's scale reset")

A library shape held in a group has its place beside it (`path`). The first change to a value it has no knob for (its stroke, its fill, a colour) writes the shape out, and the drawer's writer left that place behind: its scale, turn, position, opacity and blend went back to rest.

- **One way to write a held shape out**, `withHeldValue` (`src/scene/arrange.ts`), now used by the drawer's rows (`writer`, `web/ui/components.ts`) and by Apply to base.
- **Put in a group or taken out of one** (`movedTo`, `web/ui/layer-edits.ts`), a shape written out is drawn as large and where it was; before, one taken out of a scaled group lost the group's scale.

Checked: type check, tests (`test/written-out.test.ts`), build, and on an emulated iPhone 13: a scaled ring in a group, its stroke width dragged. Not tried on a real phone.

### Step 499: a value's picture is whole while what could move it is open (the owner: "Notice the cropped out preview panel")

- **What could move a value** floats over its page (`float`, `web/ui/focus.ts`), and on a phone's drawer it lay over the lower half of the picture beside the numbers, in a state and out of one. The picture now takes the room left over or under it, smaller and whole (`clearOf`), and is as large as before once it is put away. The numbers do not move.
- **The link button** beside those numbers had its right edge cut off by 4 px: its column was narrower than it.

Checked: type check, tests, build, and on emulated phones (393 and 360 wide, the drawer at its middle and highest): scale, place, turn, size and opacity, in a state and out of one, with a motion on it and without. Not tried on a real phone.

### Step 500: what moves a value is under its page, never over its formula, where there is room (the owner's picture of a taller drawer, a motion linked)

- **At the drawer's highest**, and wherever there is room, what moves a value and what could go under all of its page, picture and formula, both whole and as large as before (`laid`, `web/ui/focus.ts`). At the middle height there is no such room: it is over the formula still, and the picture is smaller (step 499).

Checked: type check, tests, build, and on emulated phones (393 and 360 wide, the drawer at its middle and highest): scale with nothing on it, with one motion and with two, and place. Not tried on a real phone.

### Step 501: a linked motion's inputs, what it does over time, and found by name (the owner: "The inability to specify inputs of a curve"; "I don't really get a good sense of what the values mean ... and how it looks like over time ... like a timeline"; of the row of motions: "This could better be an autocomplete when clicking link")

Linked, a drive was played by a hold and a tap that nobody had chosen, and only one of the two was said. What an amount of 0.3 came to could not be seen without playing it. What could move a value was one line of forty chips to swipe along.

- **What plays each input** is under the motion's amount: "pushed by hold", "shoved by tap" (`inputsRow`, `web/ui/link-rows.ts`). Pressed, all that could is offered beside it, the scene's inputs, its sounds and the motions here, and nothing where the motion still goes without (`playPorts`, `canPlay`, `playedOnly`, `web/ui/links.ts`). The motion starts as before, so a pulse is still a tap's until it is changed. One called after its input by nobody ("hold swell") is called what it is ("swell") once another plays it.
- **Over time** (`web/ui/over-time.ts`): under that, the value in its own numbers, from where it rests to the furthest it goes, in seconds, with what plays it as bars and strokes under the line. It is the motion run by the engine on an example: a hold of two seconds, a tap after it, five even taps for what listens for a pace. It is drawn again as the amount is dragged, and when a setting or an input changes.
- **Link opens a field** and a list under it (`web/ui/tray.ts`): the six linked last first, then the motions already here, then the rest in groups, each motion with what it does. Typed in, what starts so comes first, and Enter takes it. On a phone the field is not focused by itself: the keyboard would cover what was linked last. Order by how often each was used is gone (`byRecent`, for `byUse`).
- **At the drawer's middle height** on a phone the list has the value's page while it is open. Once linked, what plays the motion is said under its name, which opens the rest: there is no room for the timeline beside the numbers.

Checked: type check, tests (`test/played-by.test.ts`, `test/over-time.test.ts`, `test/links.test.ts`), build; on an emulated phone (393×852 at both heights, 320×568) and at 1280×800: scale, turn, width, opacity and a colour linked by typing, inputs changed and taken away, undo, settings unfolded with the list open. Not tried on a real phone.

### Step 503: a shape's stroke width is in Shape, and stays when the shape is resized (the owner, of a solid ring: "there's no stroke control under the shape. I would have expected it to be with the shape and not necessarily the appearance"; "scale shouldn't be a substitute for changing the radius")

- **`strokeWidth` is in Shape** on every body (`section`, `src/library/components.ts`), and its button on the canvas goes with it (`web/ui/canvas-values.ts`). It had been in Appearance since step 261, with the fill and the shadow. The stroke's colour is there still, and choosing one where there is no stroke still brings it on. A layout's line, which has no Shape, keeps its width in Appearance.
- **A solid ring's stroke stays as thick** as its width or height is changed. Its entry says a quarter of its size, so a ring made twice as wide had a stroke twice as thick. A knob a stroke's width is worked out from no longer stands for a property (`openShape`, `src/scene/arrange.ts`), so the first change of size writes the ring out as it is. Rings already made look as they did until they are resized.
- **Scale is as it was**: it enlarges all of a shape, its stroke too.

Checked: type check, tests (`test/written-out.test.ts`, `test/canvas-values.test.ts`), build, and on an emulated phone (393×852, the drawer at its three heights) and at 1280×800: a ring in the scene and one in a group resized, and the stroke's colour in Appearance. Not tried on a real phone.

### Step 504: the same number is as far along each slider that measures the same thing (the owner: "some inconsistency with the sliders based on their actual values")

Width and height were both 170 with the lock open, their thumbs at a quarter and a sixth. Their ranges are the same. Each slider kept a track of its own (`steady`, as long from one drag to the next), so one that had once been dragged far stayed longer than the other.

- **A width and a height are on one track** (`sidesTrack`, `web/ui/components.ts`; `track` on a number, `web/ui/number.ts`), as far as the larger needs, and still as steady between drags: a shape's own, a held shape's, a group's over it.
- **Scale, wide and tall are on one** too, under Transform: each is how many times as large.
- A flat shape's height is now near its track's start, as it is beside its width: the − and +, the field, and a finger slid below the rail are for the fine end.

Checked: type check, tests (`test/measures.test.ts`), build; on an emulated iPhone 13 and at 1280×800, a circle's height dragged to its end and typed back to 170: both thumbs at 12%, where they had been at 24% and 12%. Not tried on a real phone.

### Step 505: a plain group is held by its box (the owner: "transforms on a group don't produce anything")

A plain group, one copy laid out by nothing, was treated as a layout of one point. Its across, down, turn and scale did move what it holds, but the first two values shown, width and height, only set a layout's copies farther apart, so on one copy they did nothing; and with no path to go round it had no box or handles on the scene, and its pictures were empty.

- **Its box is round all it holds** (`roundOf`, `boxNow` in `web/main.ts`), with ✛, ↻ and corners that scale, for a group in a group too. The place pad has it as well.
- **No width and height** on a plain group (`isPlain`, `web/ui/focus.ts`): scale makes all of it larger. A layout keeps them, and their handles. A width or height set before stays in the data and does nothing, as before.
- **Its pictures** are of the first shape in it, as another group's are.

Not yet: a group stretched one way only, which needs a frame that can be wider than it is tall.

Checked: type check, tests (`test/group-transform.test.ts`), build, and in a browser at 1440 by 900: a group, a group in a group and a ring, each moved, turned and scaled by its handles; a group's Transform on an emulated phone. Not tried on a real phone.

### Step 506: a voice is listed under what it is on (the owner: "the voice isn't properly grouped with it's parent")

A voice was at the end of the list, whatever it was on, and stayed there when that went into a group.

- **A row under its shape or group**, indented as a mask is, on a desktop and on a phone (`voicesUnder`, `web/ui/focus.ts`; `voicedLayer`, `web/ui/layer-edits.ts`). It goes where that goes: dragged, put in a group or taken out of one. Only the list changed: what a voice is on was kept rightly before.
- **The trail goes through it**: solid ring › solid ring voice, and ‹ goes back to the ring.
- The whole entity's own voice is still at the end, on nothing in the list.

Checked: type check, tests (`test/layers-panel.test.ts`), build, and at 1280×800 and on an emulated phone (390×844): voices on a shape, on a group and on a shape in one; the shape dragged, grouped and removed. Not tried on a real phone.

### Step 507: several layers chosen together on a desktop, and grouped (the owner: "There doesn't seem to be a way to multi-select on desktop to group things"; "hovering over the group button causes a layout shift and produces more buttons")

Only one layer could be chosen, and grouped by itself for others to be dragged in.

- **Shift-click in Layers** chooses all from the one chosen to the row pressed; **Ctrl- or ⌘-click** puts one more in or takes it out. In the scene any of the three puts what is touched in or out: the layer beside the one chosen, however deep in it the touch was (`also`, `web/ui/focus.ts`). Escape, or a plain press, lets go of them.
- **Several chosen** have a box each in the scene, and the panel at the right says which they are, with Group and Remove, in place of one's values and handles. Ctrl or ⌘ G groups, one or several; Delete removes them all; each is one undo.
- **The group** goes where the front one was, its layers in their order, each where it was seen (`groupedAll`, `web/ui/layer-edits.ts`; `grouped` is that of one). One clipped goes only with what it is clipped to; those of different entities, and a built-in scene's own components, cannot be grouped, and it says which.
- **Nothing on a row moves as it is pointed at.** Make a component, Group, Remove and the library's Update or Publish left the rows for a bar under the list, always there, greyed where they do not apply. The grip lies over the end of the name. A phone's list is as it was.
- Not built: several moved together without a group, by dragging or the arrows; several chosen by touch on a tablet.

Checked: type check, tests (`test/layers-panel.test.ts`), build, and in a browser at 1280×800: chosen by each key in the list and the scene, grouped, removed, undone, and every button's place compared before and while hovered; opened at 1024×768 and 390×844.

### Step 508: a component edited where it is used (the owner: "There doesn't appear to be a way to edit a component in place. For example, if I create a component and use it in a fill, I can't necessarily edit the component anymore")

In a layout's list nothing said what filled it was a component. The way to it was a small Main in its title, which went to another place in the scene, or to a page of its own where the main had been deleted.

- **Edit on the row of an instance**, and in its title. It opens the component there, the scene around it, and every copy follows. A band says "Editing Lantern · all 3 change". Done goes back to the list.
- **What changes is said for an instance too**: "only these 2 change".
- **`web/in-place.ts`**, and `docs/scene-local-plan.md`, "Edited where it is used".

Not yet: one with voices or states, or with something in its slots, is still changed at its main, which Edit goes to, with a way back.

Checked: type check, tests (`test/in-place.test.ts`), build; on an emulated iPhone 13, one in a row and one by itself opened, a shape and a motion added, undone, redone, reloaded, the main deleted, Edit alone inside it; and at 1400×850. Not tried on a real phone.

### Step 509: the plus under a shape says what it does (the owner: "The add button here is very ambiguous")

A shape's Shape section ended in a bare ＋ under the lock, which opened a page called Apply: layouts that make copies of the shape, turns, variations and motions.

- **Repeat or animate** is on the button, in words, on a line of its own under the size, and is the title of the page it opens (`REPEAT_OR_ANIMATE`, `web/ui/focus.ts`). On a phone's row of pictures it is a tile with its ＋ over its words. For one of a library's compositions, or a component, the same button is under Layout. What it does is as before.

Checked: type check, tests, build; at 1280×800 and on emulated phones (390×844 and 320×568, the drawer at its middle and highest): a solid ring added, the button pressed, a ring of twelve made from it. Not tried on a real phone.

### Step 510: what is set on a group is what all in it defaults to (the owner: "have it so group properties cascade if they're set. For example, if I make a group and I set the red property, all of the components will default to that property"; "But nothing is set by default")

- **A group's Appearance** has a fill, a stroke, a shadow and corners, those that something in it can have. None is set: each is dimmed, says "not set", and shows what the first shape has. Set, it is the group's (`Arrangement.hands`, `src/scene/arrange.ts`), and every shape in it, however deep, takes it unless it has its own. The nearest group that says wins. "Clear fill colour" takes it back. A motion may move it as any value. The line of a plain group's own path, which has nowhere to go, is no longer offered there.
- **What nobody chose gives way.** Each shape added is given a hue of its own (`hued`), and a solid ring comes with a stroke: those are kept beside the shape as what it started with (`ShapeMade.starts`), and count as its own only once changed. One added before this is known by its hue, among those `hued` gives, when its group is first given something. Only a group's word goes over them, never a layout's step, so no scene made before looks different until a group's value is set.
- **In a shape**, a value from its group says so ("from group"). Changed, it is the shape's own, a colour's hue, lightness and vividness each by itself; "Use group's fill colour" gives it back. A stroke, a fill or a shadow set to 0 is its own too: off, whatever the group says.
- A hollow ring is seen by its stroke, so a group's fill does not colour it: its stroke colour does.
- Not yet: size and shape are not handed down; the unseen points that hold things in some of the example scenes (`pivot`) hand nothing down; a layout still does it with steps (`colour`, `outline`, `shadow`), unless it was a group that said something first.

Checked: type check, tests (`test/hands.test.ts`), build, and on an emulated iPhone 13 (the drawer at its middle and highest) and at 1280×800: a group set red, a shape in it given its own colour and given back. Not tried on a real phone.

### Step 511: a component's pictures (the owner: "It seems like the preview is breaking for components")

- **Its Blend pictures**: to be blended as one, a copy of a group is held by a component of its own, and what it holds is placed in that. The pictures were drawn from the entity that runs, which has none, so where each copy is was counted twice: they were cut off, or black. Now each is the entity as it runs, blended otherwise (`reblended`, `web/ui/blend-section.ts`), and is cut round it as it is when drawn, so they are right just after a mode is chosen too (`inSmall`, `web/main.ts`).
- **Its shapes' values** have the pictures, the width and height in pixels, the lock and the colour's field that any shape's have. The shape chosen in an instance is no component of the entity's; it stands as one in the drawer (`standsFor`, `web/ui/focus.ts`), and a change goes to the instance's own values.
- **In its own turn, scale, place and size** a component is drawn as what it is made of (`madeOf`, `shapesFace`), where it was a blue square.
- **A voice in a component** is not among the shapes its Shape and Appearance are of: it has neither.
- At the drawer's middle height on a phone, the row of the layout and what it holds is not shown over an instance's values: it pushed them under the tray.

Checked: type check, tests (`test/reblended.test.ts`), build, and at 1280 wide and on an emulated phone (390 wide, the drawer at its three heights): a component of a ring, a circle and a voice in a row of five, its colour and size dragged, its lock, undo, and a blend chosen. Not tried on a real phone.

A picture in the Layers list could be cut to a band across its middle: one drawn in layers left the box it last drew in on the picture they share, and the next, drawn plainly, was cut to it (`scissorTest` in `web/render/previews.ts`; the same in `web/render/inset.ts`).


### Step 512: a fill, a stroke and a shadow can be taken away (the owner: "I can't take away appearance properties. I can't nullify them. For example, once it's filled, it's going to stay filled"; "the whole appearance makes less sense to me because once you click it, you see blend")

A touch on the fill's colour gave a hollow ring its fill, and only its opacity, far below the colour, took it off again.

- **Remove and Add** (`lookSwitch`, `web/ui/focus.ts`) stand over the colour of a fill, a stroke and a shadow, in the drawer's parts on a phone at its highest and on a desktop. At the middle height it is on the value's page: a ✕ on its picture, or Remove under its colour. The lowest has no room for it: its number goes to 0 there.
- **What is taken away is not set** (`withoutLook`, `web/ui/taken-away.ts`): a stroke's or a shadow's amount, colour and place are no longer written (`withoutControl`, `src/scene/arrange.ts`), and a motion that moved the amount no longer does. A fill is there unless said not to be, so its amount is written as 0. In a state, only that state has none. For some of the copies, and in a group that gives it one (step 510), it is written as 0 too. A group's own word is set or not, and cleared, as step 510 has it. An instance of a component says 0 for itself, its main as it was.
- **Which are there is on the tabs**: one that is not is dashed and called so, "no stroke". Picking a colour still adds its part, a fill now whole rather than 0.7.
- **"Whole" is called "blend"**, which is what it holds, with the opacity. The corner radius, which was in it, is with the shape, as the stroke width is (step 503).

Checked: type check, tests (`test/taken-away.test.ts`), build, and on an emulated phone (393 wide, the drawer at its three heights) and at 1280×800: a fill added to a solid ring by its colour and removed, undone and redone; a stroke removed in a group and out of one. Not tried on a real phone.

### Step 513: what could move a value, right on a phone again (the owner: "The phone view for functions are off")

- **Width or height** (hue, lightness or vivid) is asked beside the field that finds what moves it. The two stood beside the whole list, in the middle of its height: once the list was 1,400 px long or more they were far out of sight, and an empty column was left where they should be. They are beside the field alone, both stay as the list is scrolled, and the list has the whole width (`.link-which`, `web/index.html`).
- **At the drawer's middle height** the list has the room of the views' row too until one is chosen, and the drawer stays as tall: about three rows are seen, where there was one and a half. The views come back with the link made. The list is clear of Edit alone over it, and what scrolls by is not seen over the field.
- From the lowest height, where asking raises the drawer to its middle, it is the same list in the same place (`laid`, `web/ui/focus.ts`): one to choose from goes under a value's page only with room for a few of its rows.
- The field says "Motion or input", which fits beside the two.

It was not from the desktop's changes: the two have been beside the list since the links were first put over the rows. The room left of the views' row is as it was made: the one open is in the middle.

Checked: type check, tests, build, and in a headless browser at 393×800 at the drawer's three heights, at 360×560, on its side (800×393) and at 1280×800: width, points and a fill's opacity, typed in, scrolled, height chosen instead, a motion linked. Not tried on a real phone.

### Step 514: the canvas clear of the tools that stand on the scene (the owner: "For visual clarity, I wouldn't want the pills to cover the canvas, like this")

The canvas in Edit was fitted in the middle of the view, with the same room each side of it, less in a small one: over a phone's drawer at its middle height it ran under the view's tools and Try, by up to 19 px.

- **Fitted above them** (`keptClear`, `web/room.ts`): the canvas keeps clear of the row at the scene's foot (Try, the view's tools, the eye), with 8 px between, and is in the middle of what is left. The empty room was over it, so it is as large as it was, or nearly.
- **The other tools too**: a scene with effects keeps the room of their button at the top; the column of actions stands in the margin at the left. On a phone on its side Try is over the eye, its icon alone, and so is Effects, at the right.
- **At the drawer's highest** the view is close round what is chosen, not the whole canvas. That is fitted between Try and the eye, so Try is its icon alone there, and the magnet of a place's pad is over it.
- **Zoomed in or moved by hand**, the canvas does go under the tools: there is no room for all of it. The eye hides them, and a press on the percentage fits it again. The view is zoomed about the middle of the room the canvas has (`middleOf`, `web/main.ts`).

Checked: type check, tests (`test/room.test.ts`), build, and the canvas measured against every tool at fifteen sizes from 320×568 to 1600×1000, at the drawer's three heights where it has them, with effects and without; zoomed and fitted again, the drawer dragged up, and Edit alone. Not tried on a real phone.

### Step 515: the drawer stays as it is on Images (the owner: "The image tab auto expands the drawer")

Step 477 raised the drawer to its highest for the images, so that all of them were in view, and put it back after. A drawer that moves by itself is worse than a list that scrolls.

- **The height is the person's**: no tab of Add moves the drawer (`raisedFor` is gone from `web/ui/focus.ts`). At a phone's usual height the images scroll in it, their rows 56 px and the last one cut short, so it is seen that there are more (`.add-grid`, `web/index.html`). With the drawer pulled up they are all in view, as before; a tablet's fit at its usual height.
- **Pictures in their own proportions** (`imagePicture`, `web/ui/add-columns.ts`): each was stretched to the box it was given, and Safari's is as wide as the tile, so the moon was an oval and a film showed the frames beside it. It now fits in the box, whatever that is, in a window of its own that cuts off the rest of a film's sheet.

Checked: type check, tests, build; every tab of Add at the drawer's three heights on emulated phones, on its side and on a tablet, and the pictures with their box made as wide as the tile, as Safari's is. Not tried in Safari or on a real phone.

### Step 516: one Layout view (the owner: "this screen right now is confusing. It feels like it's mixing two different sets of controls"; then, of `docs/mockups/one-layout-view.html`, "Build")

A ring of circles had a Curve view and a Place view, and Place held the ring's numbers and the circles' size and colours on one screen. A lone shape had neither, and a plus among its Shape's values that made copies of it.

- **One view, Layout, on everything that can be laid out**: a tile a layout, with a picture (`layoutTiles`, `web/ui/components.ts`), then how many, the layout's own numbers, how far along it they start, and which way copies face. Curve and Place are gone, and so is the plus.
- **What it holds is not there.** Over the values are two tabs, the layout and the thing on it, with how many it is ("all 12", "just one"); the circles' size and colours are under theirs (`halfNow`, `showPair`, `web/ui/focus.ts`). A bare curve has ＋ Put on it for the second.
- **A shape by itself is set to none.** A ring picked lays out twelve (fewer of something large), and what moved the shape moves each copy; none gives back the one, as large as one added, where the layout was, with what moved it (`laidOut`, `notLaidOut`, `web/ui/compose.ts`). A group of several is a group again (`unplaced`). A slot of one each has no none.
- **Every other, ends and one each** only once more than one thing is on it. A ring's `start`, which only turns it, is shown once it is set or linked.
- **The line's own stroke and colour** are in Appearance alone. The last thing taken off a line leaves it drawn.
- **At a phone's usual height, and on a short screen**, the tiles are one row to swipe; at the lowest, pictures alone.

How a shape is drawn has not changed: a shape is a kind of its own, not a path with settings.

Checked: type check, tests (`test/layout-view.test.ts`), build; a ring, a circle, a curve, a grid, a row, a group and a sunflower on emulated phones at the drawer's three heights, on its side, at 320 px wide and on a desktop, laid out, taken back and undone. Not tried on a real phone.

### Step 517: curves that land on the beat (the owner: "mock up a UI so that we can align our curves with tempo"; then, of `docs/mockups/tempo-curves.html`, "Build")

A motion was played by a tap or a beat and began there, so its peak was always late by its own way up, and each was as long as it was whatever the tempo.

- **A motion called on the beat** (`BEAT_CURVE`, `src/library/expressions/index.ts`; `docs/beat-plan.md`, Curves on the beat): a way up and a way home, each of three shapes, one moment of which falls on chosen beats of the bar. It leaves ahead of them. Data only: no primitive was added, only three curves, `arc`, `snap` and `drop`.
- **Its view** (`web/ui/beat-curve.ts`): the curve over a bar, its moments dragged; the bar's halves or thirds under it to land on; the motions there were as starts; which moment lands; each way's shape and length; Natural speed, and Fit to tempo. At a phone's usual height the curve and its beats are in view and the rest a scroll away.
- **It is linked as any motion is**: added in Motions under By itself, moving what is picked, or put in another's place on its card.

In a scene of another bar than four, one is told in fours until it is first changed. No scene has one.

Checked: type check, tests (`test/beat-curve.test.ts`), build, and in a headless browser at 390×844 and 320×568 and on a desktop at 1280×800: added to the circle, every control pressed, points dragged, undone, and kept after a reload. Not tried on a real phone.

### Step 518: what shapes send, remembered (the owner: "several touches overlap", of contours that reach one another, "if everything is a formula, you can calculate ahead of time whether something will intersect another")

A formula knew the last tap only. `docs/memory-plan.md` has the words, what it costs and where it ends.

- **A shape may send** (`sends`, a property of any shape, under All), and all that was sent is kept, 128 of them for 12 seconds.
- **A formula reads all of it**: `sum`, `most` and `least`, and inside them `sent.ago`, `sent.strength`, `sent.far` and `arrives(speed)`. An answer to an answer is the same formula again.
- **A primitive, `log`**, and `among` going through one. Nothing there was did it: a graph has a node a thing, and what is under way has no number.
- **The editor** has them as a row of keys, Sent, each put in whole: `arrives` outside a sum brings the sum.
- **Scene Answers**: a field of hexagons where contours are seen passing, and five shapes that answer, one another too.

Checked: type check, tests (`test/log.test.ts`, `test/sent.test.ts`: overlapping taps, a shape moved meanwhile, answers to answers, another group), build, the scene's sheet, and in a headless browser at a phone's size, where a formula was written from its keys. Not heard, and not tried on a real phone.

### Step 519: components with states inside patterns (the owner: "ways in which we can compound these layouts … and have it interface with our components"; then "Fix")

A motion pattern can be a component with a slot, filled by a shape or by another pattern. One with states was refused there: states were the outermost group's copies' own, and a pattern has copies inside those.

- **Each place such a component is put in is a copy of its own**, however deep (`instances` on an arrangement, `src/scene/arrange.ts`, `src/scene/component.ts`): numbered as they are made, each named by where it is (`names`), in the frame of the outermost group's path. A component used by a group's copies straight, as in Choir, is as it was.
- **Where they are is worked out as they move** (`instanceBodies`, `src/scene/entity.ts`): what is nearest at rest, and a touch, `touching` and `near` now, through every layout they are in.
- **States** (`subjectOf`, `web/ui/state-chart.ts`) shows them all, a dot each.
- **A property both a state and a who-and-when move** is each instance's by the state; the motion that hears the touch plays it for all of them at once.

Still refused: states inside states, and states on a group inside the component.

Checked: type check, tests (`test/singer.test.ts`: singers in an orbit and in an orbit inside itself, a tap where one has moved to, who is near across depths), build, and in a headless browser the Singer in an orbit, a mirror and an orbit inside itself, touched and left alone, Choir, and States on a desktop. Not heard, and not tried on a real phone.

### Step 520: seven patterns in the library, and ten scenes made of them (the owner: "create some presets with this new architecture. I want you to push the limits of expression")

- **Patterns** (`PATTERNS`, `src/library/entries.ts`): orbits, droste, scroll, cascade, mirror, depth and strips, among Add's Layouts, each with a slot any other goes in. Each hands down `phase`, and is moved on by `along` (or `turned`), a place rather than a speed, so a motion may push it without a jump.
- **Ten scenes** (`web/scenes/patterned.ts`): Nest, Facets, Negative, Sliced, Bouquet, Rounds, Epicycle, Standpoint, Maze and Crystal, each one layout or two and one rule: contagion, cancelling, lateness, age, the beat, two speeds, a place to stand, a cycle of three, a count of what is touched.
- **One way of drawing** (`web/scenes/grammar.ts`): an outline waits, filled it plays; orange is what a touch began, blue what one of them began in answer. Flat.
- They are in a session, apart from one another, each with a closing of its own (`web/ceremony.ts`).
- Add's Layouts are 30 now: on a phone, from 25 on, they scroll as Images do rather than being too low to read.

What each scene is, and what was found on the way: `docs/patterns.md`.

Checked: type check, tests (`test/patterns.test.ts`: any pattern in any other), build, each scene's sheet, longer runs of six of them with several touches, what a step costs (0.1 to 1.5 ms, as others' do), and Add at a phone's size. Not heard, and not tried on a real phone.

### Step 521: three choreographed scenes, set off by triggers (the owner: "I don't want to reuse the same contour interaction rule set ... just to see how a trigger system works within a choreographed scene")

- **Carry, Breach and Corps** (`web/scenes/choreographed.ts`), each on a trigger of its own that is no outline and no neighbour: a count that is full, a way through that is clear, a move that is imitated.
- **One dance for the three**: playing, breath, drop, settles, as states of the scene (`PARTS`), so the States view shows them; the first ends when the scene's own rule says so, never by a clock.
- **One sign added to the grammar**: in the drop everything is turned over, by one disc laid on as a difference.
- Layouts in layouts throughout: fours of fours of threes, orbits in a droste, fours in fours, and a component with values of its own (the dancer) in both a group and a pattern.

What each is, how it plays and what was found: `docs/choreography.md`.

Checked: type check, tests (`test/choreographed.test.ts`: each comes to its drop by its rule and begins again), build, each scene's sheet, and each played through to its drop and back, alone and touched. Not heard, and not tried on a real phone.

### Step 522: triggers that read as sentences, states that show, and counting (the owner: "Use your best judgment to address the points of friction", of what Carry, Breach and Corps took to set up)

- **When** is the first view of an arrow with nothing set: what it may wait for, as it is said (`triggersFor`, `web/ui/chart-edits.ts`): *all lit*, *3 lit*, *tap*, *3 taps*, *tap, in turn*, *beside one lit*, *held*, *let go*, *2 beats*, *2 seconds*. One touch sets it whole; a count is then a whole number, at least or at most.
- **A state added looks different from the start**: its colour in the diagram on the fill, or the stroke of a hollow shape; larger where it has no colour (`withLooks`). The first of a level is the thing as it is. However it is added: ＋ State, the end of an arrow, a ready-made machine.
- **Counting**, in the engine: `times(hit)`, how often an input has come since the state came on, and `total`, how many of a group's copies are in a state, however many it has. *All lit* asks the group, so its number is in one place, its layout.
- **A condition may hold where there is nobody to ask** (`orNone`): the first of a row lights at a tap with nothing before it.
- **Two ready-made machines for a group**: Fill, a tap lighting the next until all are lit, and Spread, one lighting those closest to it.
- An arrow says its condition in the same words, *all lit* where it said *least states.s4 over 50%*, and what is asked of copies starts at all of them, not their average.

Checked: type check, tests (`test/chart.test.ts`, `test/chart-edits.test.ts`), build, and in a headless browser as a phone, on a ring of twelve: Fill, a tap at a time to full and back; Toggle, then an arrow to a new state set to 3 on, 3 taps and all on, played. Not tried on a real phone.

### Step 523: several layers chosen on a phone, and dragged in and out of groups (the owner: "it makes more sense to select and then create a group"; "I like the hold to select"; "let's align ourselves with how figma or photoshop perform a group action"; "ensure seamless drag in and drag out of groups")

Mockup: `docs/mockups/select-then-group.html`. Of the ways it starts there, a hold was chosen.

- **Held, a row is chosen** (`scrubbed`, `web/ui/layers-panel.ts`); then a touch on a row, or on a shape in the scene (`also`), is one more or one less. The trail says how many, with All and Cancel, and Group, Hide and Delete are in the views' place (`drawTicked`, `web/ui/focus.ts`). With the last let go of, it ends. On a tablet a hold adds a row to those chosen in the tree.
- **A group as in Figma and Photoshop**: of one layer or of several, it goes where the front one was, nothing moves in the scene, and it is what is chosen: on a phone the row in the band, no longer gone into (`putGroup`). A group can be put in a group.
- **One drag** (`pickUp`) for the phone's list and the desktop's tree, by the grip, or by a row held and then dragged. Let go of over a group, it goes in; over the trail, out. Held over either, that opens and the drag goes on in it. Where it would go is a gap, as far in as it would be; under the last of an open group, dragged aside it is in the group or beside it (`landing`). At an edge the list scrolls, which the phone's did not.
- **Those chosen are dragged together**, in their order (`movedAll`, `web/ui/layer-edits.ts`), one step to undo.
- **A group left empty goes**, as in Figma, unless a motion, a state or a voice names it.

Not built: Ungroup; a drag from the list onto the scene; what is in one entity dragged to another.

Checked: type check, tests (`test/layers-panel.test.ts`), build, and in a headless browser each of these by touch at a phone's size and by mouse at a desktop's, with a hold on a tablet. Not tried on a real phone.

### Step 524: rules, seen and written (the same request, its other half)

- **An entity has rules** (`rules` on a definition, `src/scene/rules.ts`): lines of formulas, each a value of its name, data as written and made nodes only as the entity is built. Its arrows, links and groups' formulas read them. The scenes' own lines (`web/scenes/lines.ts`) were turned into nodes before anything could show them; that file is now a few lines over the engine's.
- **A rule reads the running scene by the words a formula has** (`tap.lands`, `tap.x`, `beat`, `hold`), and three more: `state.drop`, how far on a state of the whole is, `state.beats`, beats since it changed, and `ring.count`, how many a group has, so its number is the layout's alone.
- **What every scene worked out again is a word**: `each(beat)`, `starts(state.drop)`, `count(tap.lands, state.beats == 0)`, `toward(held, 0.14)`, `ease(x)`.
- **Rules is a view of an arrow** (`ruleRows`, `web/ui/state-chart.ts`): the rule waited for as it is written, and under it what its line reads, each with what it is now; one that is a rule is gone into. A line is typed over, a rule named, taken away or made there (`web/ui/rule-edits.ts`): a name changed follows wherever it is read, one still read is not taken away, a word there is none of is refused by name.
- **Carry, Breach and Corps, and the ten made of patterns, are written so.** The three's parts end by beats counted, *2 beats*, *8 beats*, *4 beats*, set in their arrows rather than by rules; so the drop lands on a beat. Shared by the three: 20 lines, from 29.
- **A layout made of formulas says so** (*formulas*, not *none*) and its tile opens them.

Not yet: what is remembered of each of many (built, step 525), the other scenes written in lines (Bud, Downbeat, those of step 458 and 463), and one formula of a rule's looked up by its name while typing.

Checked: type check, tests (`test/rules.test.ts`, `test/choreographed.test.ts`), build, the thirteen scenes' sheets, and in a headless browser as a phone: Carry, *it is full* gone into down to `run3`, another rule waited for, one made, a word refused. Not heard, and not tried on a real phone.

### Step 525: a rule each of many has (what was left of the same request: remembering something about each of many)

- **A rule may be one that each of many has**: `"shots.far"` is written once and every shot has its own. How many is the group's of that name, or a rule's of its own where they are no group (`"doors.count": "60"`). In its line `i` is which one it is, and a plain name is another of its own first: `was(far) + 3.4`. (`eachOf`, `rulesWritten`, `src/scene/rules.ts`.)
- **All of them are asked at once**: `sum(shots.live)`, `most(…)`, `least(…)`, over a line worked out for each, where `shots.` is theirs and all else, `i` too, that of what asks: `sum(shots.stops and shots.door == i)`. **One of them**: `one(doors.open, k)`, in a rule or in a copy's own formula, `one(triangle.lit, i)`.
- They are `among` nodes (step 463), which has one thing more: `at`, the one at a place and no other gone through. Without it, 28 shots each looking up one door of 60 cost a quarter more a step.
- **In the editor** they are rules like the others, reached by what reads them, with what they come to in a few words: *34 of 60*, *700 466 231 900*. One that is read before it is there, of a group that is, is begun at 0, to be gone into and written. The keys of a value's formula offer them. A name changed follows everywhere, in its own set by its last word.
- **Breach is 67 rules, from 292**, and none is written by a loop: its rings, shots, those flung by a ring and its doors are four sets.
- A group taken away leaves the rules each of it had with none; the scene runs.

A step of Breach costs what it did (2.1 to 2.4 ms before and after, on this machine).

Not yet: a rule of each given to an arrow of the copies' own states, sets of two at once (a pair), and the other scenes written in lines (Bud, Downbeat, those of steps 458 and 463).

Checked: type check, tests (`test/rules.test.ts`, `test/among.test.ts`, `test/choreographed.test.ts`), build, Breach's sheet, and in a headless browser as a phone: on a ring of twelve, `sum(triangle.lit) >= 3` typed, `triangle.lit` gone into and written, three taps and the arrow is taken; Breach, *it is full* gone into down to a shot's `stops`. Not heard, and not tried on a real phone.

### Step 526: a layout's slots named, filled by a button or a drag (the owner, of a droste: "It wasn't very obvious how to fill in a layout. It came with this it shape that didn't make sense to me"; "if a layout has named slots, that you could drag components into those slots, or you can use the component selector"; then, of `docs/mockups/fill-layouts.html`, "Build both")

Since step 287 took away the canvas's column of actions, and Change shape with it, what stood in a library layout's slot could not be replaced at all: fifteen of the layouts in Add were as they came. The slot of six of them was listed by its name in the data, `it`.

- **A slot is called what it is** (`called` on a hole, `slotCalled` in `src/scene/component.ts`): orbiting, nested, passing, cell, mirrored, sliced. What fills it is still kept under `it`, so no scene kept changes. Its row says the slot and, under it, what is in it, before and after it is filled.
- **Fill, or Change, on its row** (`LayerRow.fill`), its picture dashed until then. The picker stays open while one thing after another is tried, the one in it lit; the template's other slots are chips over it; Done goes back to the list, on that slot.
- **Yours first** in the picker, for any slot: components, and, for a template's, one more of what is in the scene, which stays as it is.
- **Dragged in** (`LayerList.slot`, `slotWith` in `web/ui/focus.ts`, `putInSlot` in `web/ui/layer-edits.ts`): let go of on a layout of one slot it fills that; one of several opens as it is held over, and each slot takes it. It goes with what moves it, to the middle of its room, a library shape's own size dropped, as `wrappedIn` does. A component's main stays and an instance goes in. Rows, columns, cells and stacks take things the same way.
- **Which copies are in a template's slot** is told by their names (`madeInSlot`), so a filled one has its picture and says how many change.

Checked: type check, tests (`test/layers-panel.test.ts`), build; on an emulated iPhone-sized screen all fifteen filled from their buttons, a star dragged into droste, mandala, cells and a row, undone, and one more of the scene's star put in; at 1280 by 800 a star dragged into depth, and Change. Not tried on a real phone.

### Step 527: how a tap ends (the owner: "Look into motion graphics principles and see where we can improve", "I want to ensure we support all motion graphics patterns"; of the two designs in `docs/mockups/tap-endings.html`, "A, Pictures")

Tapped once each, most of the built-in scenes that came back to rest never swung past it, and everything in a shape that moved was at its most at the same moment. Four things motion design does there are now a motion's to have, and none does until it is asked to.

- **Settle and weight are knobs of a pulse.** Settle has it swing past rest before it is home; weight has a harder tap take longer to fall, up to 2.6 times as long, by the square of its strength. At 0, as every scene has them, its nodes are the ones it had: a motion may have another inside for where a knob is not 0 (`more`, `src/scene/expression.ts`), so what is not asked for costs nothing.
- **Trail and squash are what a motion does with what it moves**, written in what was there: trail is each move's own `ago`, one after another (a colour is one thing, so is a place); squash is a pair of moves, a width up and a height down.
- **A motion says that it ends** (`ends`): which knobs these are, and the endings ready made, Stop, Soft, Springy, Heavy and Jelly, as data. The editor knows none by name. Stop takes all four away.
- **In the editor** (`web/ui/endings.ts`) the five are first on a pulse's card, each drawn as the engine plays it; under them a picture each for trail, settle, weight, squash, height, rise and fall, dragged to change, touched to open its number (height's with its links); then a lane for each thing it moves, dragged along to start later. While one is dragged the scene is struck over and over, for weight hard and light in turn. Squash is offered only where there is a shape with a width and a height that nothing of the motion's moves already, and trail only where it moves more than one thing.

Not yet: the same for a hold's letting go (swell springs back already, in one way), for what flies off or goes to a touch, and a trail through a group's copies, which is the group's own order (`reach`).

Checked: type check, tests (`test/endings.test.ts`), build, and on an emulated phone in Lotus: each ending pressed, settle dragged, weight and height opened, a lane dragged, undone. Not tried on a real phone.

### Step 528: how the app itself moves (the owner: "Smooth animations", of what was offered after step 527: one set of speeds, motion for rows added or removed, and Reduce Motion respected everywhere)

The editor's own animations had a dozen speeds between 0.1 s and 0.35 s and several curves, a list's rows appeared and vanished, and some of it went on moving where the device asks for less.

- **Three speeds and one curve** (`web/ui/motion.ts`, and the same as `--quick`, `--steady`, `--slow` and `--ease` in `web/index.html`; a test holds the two together): quick, 120 ms, for what answers a touch; steady, 200 ms, for what goes from one place to another; slow, 300 ms, for what comes or goes as a whole. A session's crossings and how a scene opens keep their own, which are deliberate.
- **A list moves as one.** A row taken away fades where it was and the rest close up; one put back comes in and the rest make room; one dragged goes from the finger to its place, or home where nothing changed. Layers on a phone and in a desktop's tree, motions, a scene's sounds, the library's folders and the launcher's scenes. The focus bar empties itself before it makes its lists again, so it says so first (`note`), and where each row was is read then; the rest is found by the rows' ids (`redrawn`), or by the elements themselves where they stay (`watched`).
- **Less motion** is asked in one place (`calm`, `travels`, `comes`; `--go` and `--go-quick` in the styles are 0 then): what would travel or grow fades where it is, or is there at once. What a finger drags follows it either way.
- A note put up, Add's card and a menu come from what was pressed.

Not yet: the values of a level, the States diagram's own cards and the loop editor's rows.

Checked: type check, tests (`test/motion.test.ts`), build, and on an emulated phone, with and without Reduce Motion: a layer removed, undone and dragged, a motion removed and undone, a scene removed from the launcher; at 1280 by 800 a layer opened and removed in the tree, Add, and a sound taken out of a scene. Not tried on a real phone.

### Step 529: lines that draw themselves (the next of what step 527's audit found missing; of the two designs in `docs/mockups/draw-lines.html`, the owner chose "Both, pictures and on the line")

A stroke could be thicker, brighter or gone, never partly there: nothing could be drawn on, wiped away, or sent along an edge, which is most of what motion design does with lines.

- **A line has a start, an end, a shift and a taper** (`DRAWN` in `src/library/components.ts`): on every body's stroke, a ring, a line and a path. It starts at the top of a closed shape and goes clockwise; the shift moves both ends along, going round; the taper thins it toward its start.
- **What is not used costs next to nothing.** A property may be `spare` (`src/scene/entity.ts`): an entity has it only of a component that says it, or that something linked moves; a group has the four once, for all its copies together. A whole stroke is drawn by its shape as before. Only a part of one is drawn as pieces along its edge, worked out on the CPU (`web/render/along.ts`), with the fill under it; a ring's and a line's are in their shaders.
- **A motion, `draws`** (`src/library/expressions`): drawn by a tap, a hold, or a finger going round it, out along it or across it; then it goes back, or on and away, its start coming after its end; and it runs along, faster while it is drawn. A light tap draws all of it. Its simplest inside is a few nodes; the rest is there when it is asked for (`more`).
- **In the editor** (`web/ui/drawing.ts`), in Appearance, in place of those four values: Draw, Through, Middle, Pass, Run and Gaps to press; the line at rest and touched, a handle on each end; Tap, Hold or Drag; Goes back or Goes on, which there is only where nothing shows at rest; and a picture each for time, stay, trail, taper and run. At the drawer's usual height they are behind one picture, *drawn*; at its highest and on a desktop, under the stroke's colour.
- **On the shape in the scene** the same two ends, on its edge, with all of the edge as a thin line: the picture chosen in the drawer, at rest or touched, is how the scene holds it. They go while it plays.
- **Trail** is between a group's copies, and is the group's own order for what plays it (`reach`), so anything else in the group that hears the same input waits with it. Where the group has an order of another kind already, it is not offered.
- Every value has its row under All, with its formula and links, and `draws` can be linked like any motion.

Not yet: an image's or a glow's edge, which have no line; the handles for a formula's line; and a playing of Drag made up to show it in Edit, as a tap's and a hold's are (Try does).

Checked: type check, tests (`test/draws.test.ts`), build, the bench before and after, and on an emulated phone: every kind of shape with a whole stroke beside parts of it, a star, a ring of eight and a line, each way pressed, an end dragged on the shape, trail dragged, undone, and a line drawn by a finger in Play; at 1440 wide a path's stroke. Not tried on a real phone.

### Step 530: a curve lands on a sound's hits (the owner, of step 517: "A more complicated example would be something like a sound effect, where there is multiple parts to it"; of fitted and natural curves over sounds, "both work"; then "Yes land on sound hit but mock it up", and, of `docs/mockups/land-on-sound.html`, "Build")

- **On the beat is now lands on**, and the first row of its card is what: Beat, the scene's sounds, and ＋ Sound to bring one. What was made before lands as it did, and a formula that calls `onTheBeat()` still does (`was`, on a motion).
- **Over the sound's wave** (`web/ui/hit-curve.ts`), its build-ups and tails shaded, are the curve and its moments, to drag; under it the hits, each pressed on or off, with the places halfway between; Every hit, Natural speed and Fit to sound. What is changed is heard at once, with the scene moving to it.
- **How it works** is in `docs/beat-plan.md`, "On a sound's hits". The engine learnt one thing: that a registry may say when a motion lands (`landsOn`).
- **Hits found in a sound with none marked** are where it changes sharply or is suddenly louder, so a whoosh that swells has the one it ends in.

Checked: type check, tests (`test/on-sound.test.ts`: every curve by every moment, natural and fitted, on four sounds), build, and on an emulated phone (390 by 844, 320 by 568, and on its side): a whoosh and a bounce brought from files, hits turned off and on, ways lengthened, Beat and back, undone, opened again; in Play the pad's sound had the shape at its largest 0.9 s after the touch, where its hit is; a tapped shape's own voice moved it; and the hit moved in the voice's view moved the curve. Not heard, and not tried on a real phone.

### Step 531: what a review of the code found, put right (the owner: "Diagnose what's causing the slow tests, and let's resolve it. De-bloat the instructions, and let's fix the rest")

- **Nothing that cannot be read costs anything else** (`web/kept.ts`). One scene that could not be read made all of them look gone, and the next one made was then written over them. Each thing is now read by itself; one that cannot be is left as it is in what is written, its name is given to no other, and the launcher says it is still kept. A whole record that is none is put aside (`stimmy.mine.unread`) before another is begun. The same for components, motions, formulas, state machines, and the sounds and tempos of scenes.
- **Two tabs keep both their work.** Only what changed is written, into what is kept at that moment; and a tab hears of what another kept. The same scene changed in both is still the last one's.
- **The tests, from about 13 minutes in Pages.** The time went on checks made for every built-in scene, which are more each week: now 84. The worst compared two whole states at every step, or made a whole scene again for each part taken out of it. Two were slow in the app too: opening the Graph read every node for every link, and a formula checked as it is typed put every value of the thing at rest. Long checks are now named so and dealt out (`test/long.ts`, `test/run.ts`): side by side here, over four machines in Pages. `npm run test:quick` leaves them out.
- **A test of the compiled step tries fewer steps of a large patch** (90 to 600, from 240 to 900); the same faults planted in the engine are caught as before.
- **The editor is tested in a browser** (`browser/`, `npm run test:browser`): nine journeys on the built site, on a phone and a desktop, before anything is published. They found that Undo pressed within a moment of an edit, or an edit made just as the page opened, lost a step: put right, and the steps are a file of their own (`web/steps.ts`).
- **The instructions** are the rules, and rules for one part of the code are in `.claude/rules/`. What was a list of every document is `docs/index.md`.
- **Nothing unused**: the type check refuses it. What three files or more each had a copy of is one: a drawing's element, a button, the key of an act.
- **Six pieces out of the three largest files**: `web/steps.ts`, `web/handles.ts` and `web/called.ts` from `main.ts`, `web/ui/focus-places.ts` and `web/ui/focus-words.ts` from `focus.ts`, `web/ui/clip-parts.ts` from `clip-editor.ts`. Only what needs nothing of the file it was in was moved, and but for the steps nothing was changed in the moving.

Not yet: those three files are still large (about 7,000, 5,800 and 3,700 lines), and what is left in them shares its variables, so each next piece has to be given what it needs. A sound's change is written up to 0.3 s after it is made, and a page loaded again in that time loses it.

Checked: type check, all tests (6 min 52 s on four processors, from 10 min 39 s before the last of the scenes came), build, the bench and every built-in scene's patches and first states the same before and after, and the browser tests. Not tried on a real phone.

### Step 532: a sound's change is there after a quick reload (the owner, of what step 531 left open: "Close it")

- **What was lost:** a sound is written 0.3 s after its last change, and at once when the page is put away; but a page loaded again does not wait for that writing, so the change could be gone.
- **Kept beside the store** (`web/audio/unwritten.ts`): as the page is put away, what is not known to be written is kept at once in the browser's storage, all but its audio and waveform. It is the sound's when the sounds are next read, is written then, and is let go of once it is. One whose audio is another by then is left as it is stored.
- **New audio** (a trim applied, or undone) is too large to keep so: it is written without the 0.3 s wait.

Not covered: audio cut in the very moment the page goes; and a browser that is stopped with no warning, which loses what was done in the last 0.3 s.

Checked: type check, all tests (`test/unwritten.test.ts`), build, and the browser tests, where a sound's marks are cleared and the page loaded again at once. Not tried on a real phone.
