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

## Before building: established libraries

A read-only survey ([library-survey.md](library-survey.md)) compared established libraries with hand-rolling: ECS libraries, scene graphs, data-defined state machines and declarative scene formats. **Verdict: hand-roll.** No maintained library keeps all memory in one JSON-safe `State` with fixed-order, clock-free steps, and the scale (a few dozen entities) removes the main reason for an ECS. Ideas taken, not code:

- **States as data** use XState's and SCXML's vocabulary (`states`, `initial`, `on`, `after`), compiled into a `group` node.
- **Hierarchy** stores the parent on the child (the `ChildOf` idea from koota and bitECS); children end with their parent.
- **Event routes** take glTF KHR_interactivity's JSON node graphs as a reference for naming.

## Steps

Each step leaves the page working and is checked on an emulated phone.

1. **Done (step 26).** **Entity definitions as data.** A registry in the engine that turns named presets, behaviours and states (with settings) into nodes. The circle is rewritten as one plain object; `component` is renamed `entity`. Check: the JSON round trip; the page behaves as before.
2. **The scene as data, stepping.** `src/scene/`: a scene of entities in a tree, each with its state; fixed phases each frame (sources, step all, route events, resolve transforms, render). The circle is its one entity. Check: no visible change.
3. **Routes.** Event routes as data: spawn from a template, or give an entity an input for one step, delivered on the next step. The rings become a template spawned by the circle's `excited tap`; pooled instances announce `ended`.
4. **Hierarchy and positions.** `x` and `y` on every entity, children relative to their parent.
5. **Rendering per entity.** One three.js mesh per entity, with a shape registry in `web/render/`. This removes the fixed 4-ring limit.
6. **The second circle.** A smaller circle, pulsed by the first one's `excited` event: two entities that see each other only through events.
