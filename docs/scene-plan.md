# The scene system: plan

The plan for stimmy's scene system, informed by [engine-architecture-research.md](engine-architecture-research.md) (Unity and Unreal). The owner accepted the recommended answer to every decision below.

## Test of success

**The circle is an instance of the scene model, nothing more.** `web/entities/circle.ts` holds no code that the scene module does not represent. It exports one plain, JSON-safe object: its properties, its transform, its behaviours and states referenced by name with their settings, and its surface. The scene module turns names into nodes. Checks: the circle's definition survives a JSON round trip unchanged, and `circle.ts` defines no functions.

## Decisions

| # | Decision | Chosen |
|---|---|---|
| 1 | Tree or flat list of entities | A **tree**: one parent each, no cycles; rings are the circle's children and follow it |
| 2 | When an event reaches another entity | On the **next** step, so step order never changes the result and a scene replays exactly |
| 3 | Transform | **Position** (`x`, `y`) only, relative to the parent; size stays each shape's own property |
| 4 | Scene and entity definitions | **Plain data**: they can be saved, loaded and edited |
| 5 | Sources (hand, metronome, holder) | At the scene's **edge**, feeding a named entity's inputs; not entities |
| 6 | First proof | The circle and rings as a scene with no visible change, plus a second, smaller circle pulsed by the first one's `excited` event |
| 7 | Vocabulary | Rename *component* to **entity**, keeping *behaviour* (matching Unity's GameObject and Unreal's Actor) |
| 8 | Is the transform required | **Yes**, on every entity, as in Unity |
| 9 | End of life | A pooled instance announces **`ended`** when its life is up, like Unreal's EndPlay |
| 10 | Directory structure | Layered folders, each with an `index.ts`: `src/core`, `src/library`, `src/scene`; the app in `web/` by role (done in step 25) |
| 11 | Strictness of the test of success | **Plain data**: the circle exports a JSON-safe object; presets, behaviours and states are named, not called |
| 12 | Where the UI is going | A **scene editor**: taps and holds are gestures on the entity, an entity's controls are in its inspector, and behaviours are in a standard toolbar |
| 13 | Sliders | An **inspector** for the selected entity: its inputs (loudness, charge) as live sliders, and its properties' rest values and ranges as fields that edit its definition |
| 14 | Gestures | **On the circle itself.** A touch fires a tap at once; still down after about 0.25 s, a hold begins as well. So every hold starts with a tap, which counts toward the rhythm |
| 15 | Toolbar | A slim **top bar** (behaviours, sources, debug) whose buttons open a **bottom sheet**; tapping an entity opens its inspector in the same sheet. Nothing covers the circle until asked |
| 16 | When | **After step 2**, as step 3: selecting and inspecting an entity needs the scene to exist |
| 17 | The scene's own memory | Besides each entity's and instance's `State`, the running scene keeps its clock (`time`), the inputs routes gave for the next step (`pending`), the instances cut short last step (`cut`) and each pool's bookkeeping (age, starting values, wake count). This is a recorded exception to "memory lives only in State" (review finding 29.17): all of it is plain numbers and names, deterministic from the inputs and `dt`, so a scene still replays exactly. Gathering it into one serialisable `SceneState` waits until a scene must be saved or restored mid-run |
| 18 | Shape names in the engine's types | `EntityDefinition.shape` is an opaque name the engine never reads, and `LiveTemplate.definition` lets a renderer read it (review finding 31.11). Kept, as a decision: a definition is one piece of plain data, and splitting what it looks like into `web/` would make an entity two files. A second renderer (sound, say) would read its own field beside it, which the engine also ignores |

## Before building: established libraries

A read-only survey ([library-survey.md](library-survey.md)) compared established libraries with hand-rolling: ECS libraries, scene graphs, data-defined state machines and declarative scene formats. **Verdict: hand-roll.** No maintained library keeps all memory in one JSON-safe `State` with fixed-order, clock-free steps, and the scale (a few dozen entities) removes the main reason for an ECS. Ideas taken, not code:

- **States as data** use XState's and SCXML's vocabulary (`states`, `initial`, `on`, `after`), compiled into a `group` node.
- **Hierarchy** stores the parent on the child (the `ChildOf` idea from koota and bitECS); children end with their parent.
- **Event routes** take glTF KHR_interactivity's JSON node graphs as a reference for naming.

## Reviews

After each step a read-only review agent checks UI, UX, performance, best practices and code quality. Its reports are in [reviews/](reviews/). The owner chose one sweeping fix at the end, after trying the app, so findings are recorded, not fixed, as the steps go. [review-findings.md](review-findings.md) collects them all, by severity, with a suggested order for the fix.

## Steps

Each step leaves the page working and is checked on an emulated phone.

1. **Done (step 26).** **Entity definitions as data.** A registry in the engine that turns named presets, behaviours and states (with settings) into nodes. The circle is rewritten as one plain object; `component` is renamed `entity`. Check: the JSON round trip; the page behaves as before.
2. **Done (step 27).** **The scene as data, stepping.** `src/scene/`: a scene of entities in a tree, each with its state; fixed phases each frame (sources, step all, route events, resolve transforms, render). The circle is its one entity. Check: no visible change.
3. **Done (step 28).** **The editor UI.** Gestures on the circle in place of the two buttons (a touch taps at once; held past about 0.25 s it also holds). A top toolbar with behaviours, sources and debug, each opening a bottom sheet. Tapping the circle selects it and opens its inspector: inputs as live sliders, properties' rest values and ranges as fields that edit its definition (rebuilt with `carryState`, as behaviours are). The keys F and J stay. Check: every control of today's page is reachable, nothing covers the circle at rest, on an emulated phone.
4. **Done (step 29).** **Routes.** Event routes as data: spawn from a template, or give an entity an input for one step, delivered on the next step. The rings become a template spawned by the circle's `excited tap`; pooled instances announce `ended`.
5. **Done (step 30).** **Hierarchy and positions.** `x` and `y` on every entity, children relative to their parent.
6. **Done (step 31).** **Rendering per entity.** One three.js mesh per entity, with a shape registry in `web/render/`. This removes the fixed 4-ring limit.
7. **Done (step 32).** **The second circle.** A smaller circle, pulsed by the first one's `excited` event: two entities that see each other only through events.
