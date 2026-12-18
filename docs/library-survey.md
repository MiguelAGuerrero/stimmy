# Established libraries versus hand-rolling the scene system

A read-only survey made before the scene system was built (see [scene-plan.md](scene-plan.md)). It asks whether a maintained JS/TS library already does what the plan describes, and what adopting one would cost. Versions and dates come from npm registry queries on 2026-12-18. Some sites were unreachable from the research session, so star counts and bundle sizes are partial; where something could not be verified, it says so.

## Verdict

**Hand-roll the scene system in `src/`.** No maintained library covers it without breaking the engine's rules:
- no dependencies in `src/`;
- all memory in one JSON-safe `State`;
- no hidden clock;
- fixed-order, exactly repeatable steps.

Three libraries are worth borrowing **ideas** from, not code:

1. **States as data: XState's and SCXML's vocabulary, compiled to `group`.** The JSON for an entity's states uses familiar words: `states`, `initial`, `on: {event: target}`, `after`. The engine compiles it into a `group` node's phases and switches, so `group` stays the one runtime. Reconsider XState itself only if states ever need hierarchy, parallel regions or history, which `group` cannot express.
2. **Hierarchy: koota's and bitECS's `ChildOf(parent)` relation.** The parent is stored on the child. Children end when their parent ends. World positions are found by walking up the parents. Do not use three.js `Object3D` for this: its mutable 3D matrices conflict with JSON `State` and with positions-only transforms. The renderer may copy resolved positions into `Object3D`s.
3. **Event routes: glTF KHR_interactivity and behave-graph, as a reference only.** They show how a JSON node graph names events, sockets and flow. Do not depend on behave-graph: it has had no release since 2022.

What would change the verdict: thousands of entities (then look at bitECS), or a move to a full 3D engine with physics (then PlayCanvas or Babylon.js). Neither is planned.

## Candidates

| Library | Latest (date) | License | Covers | State and order | Fit |
|---|---|---|---|---|---|
| bitECS | 0.4.0 (2025-12-06) | MPL-2.0 | entities, components, queries, relations, serialization | your data, your order; no scheduler | an id and world layer not needed at a few dozen entities; README claims about 5 kB |
| miniplex | 2.0.0 (2023-07-16) | MIT | entities as plain objects, queries | plain objects, your order | close in spirit, but little more than an indexed array; no release in over 3 years |
| koota (pmndrs) | 0.6.6 (2026-04-09) | ISC | traits, queries, `ChildOf` relations, orphan cleanup | its own world store, your order | React-oriented, pre-1.0, docs described as notes |
| becsy | 0.16.1 (2026-10-02) | MIT | ECS with a scheduler and threads | typed arrays, its own scheduler | heavy for a handful of entities |
| ecsy | 0.4.3 | MIT | ECS | | archived 2025-04-13: ruled out |
| Thyseus | 0.18.0 (2024-04-27) | MIT | Bevy-style ECS | | no release since April 2024 |
| XState | 5.33.5 (2026-12-06) | MIT | data-defined hierarchical state machines | persistable snapshots; a simulated clock option; pure `transition()` | would replace `group` rather than host it; its timing is its own; bundle size not verified |
| robot3 | 1.4.0 (2026-10-05) | BSD-2-Clause | small functional state machines | not checked | same overlap with `group` |
| three.js Object3D | three 0.187.0 (in use) | MIT | parent/child transforms, `toJSON` | mutable 3D matrices | may mirror resolved positions; must not own them |
| PlayCanvas 2.25.0, Babylon.js 9.40.0, Phaser 4.3.0, Excalibur 1.0.1 | Nov to Dec 2026 | MIT, Apache-2.0, MIT, BSD-2-Clause | full engines | engine-owned objects, clock and loop | would replace three.js and the loop; patches would become scripts inside them |
| A-Frame | 1.8.0 (2026-06-23) | MIT | declarative entity-component in HTML | state in the DOM | bound to the DOM: ruled out |
| behave-graph | 0.9.13 (2022-12-25) | ISC | JSON behaviour graphs; precursor of glTF KHR_interactivity | JSON | stale; KHR_interactivity submitted for ratification, current status not verified |

Also found, none better: geotic, ape-ecs, harmony-ecs, @javelin/ecs, tick-knock (no releases since 2022 to 2024), objecs (2026, small).

No library found implements patches as plain-data nodes stepped purely, with memory in one value.

## The trade-offs, applied to stimmy

| For adopting | For hand-rolling |
|---|---|
| proven code and edge cases | every engine or ECS needs glue between its types and yours (ECS FAQ) |
| performance at scale: an ECS "can typically support larger numbers of game objects" (ECS FAQ) | you inherit its clock, scheduler and mutable objects |
| shared vocabulary and outside documentation | a custom one can "include only what you need" (ECS FAQ); build what the project needs, not an engine |

For stimmy:
- **Scale:** a handful of entities and pools of 4 to 20 remove the main reason for an ECS.
- **The pure core is the asset:** exact repeats, JSON-safe `State` and `carryState` patch swaps would all need adapters, or would be lost.
- **Plain-data definitions:** ECS libraries define components in code. XState names its guards, actions and delays in code too.
- **Order never matters**, because events arrive on the next step. That is the problem schedulers and prerequisites exist to solve.
- **Phones and a solo developer:** a large dependency for a few dozen objects, upgrade churn from pre-1.0 or stale libraries, against a few hundred lines on top of a step function that already exists. Bundle sizes were not measured.

## Sources

- bitECS https://github.com/NateTheGreatt/bitECS · miniplex https://github.com/hmans/miniplex · koota https://github.com/pmndrs/koota · becsy https://github.com/lastolivegames/becsy · ecsy https://github.com/ecsyjs/ecsy · Thyseus https://github.com/JaimeGensler/thyseus · robot3 https://github.com/matthewp/robot
- XState: https://raw.githubusercontent.com/statelyai/xstate/main/packages/core/src/types.ts , https://raw.githubusercontent.com/statelyai/xstate/main/packages/core/src/index.ts , https://raw.githubusercontent.com/statelyai/xstate/main/packages/core/CHANGELOG.md
- three.js Object3D: https://raw.githubusercontent.com/mrdoob/three.js/dev/src/core/Object3D.js
- behave-graph: https://www.npmjs.com/package/behave-graph , https://benhouston3d.com/blog/behavior-graphs-overview
- KHR_interactivity: https://github.com/KhronosGroup/glTF/blob/interactivity/extensions/2.0/Khronos/KHR_interactivity/Specification.adoc , https://www.khronos.org/news/press/gltf-interactivity-extension-submitted-for-ratification
- ECS FAQ: https://github.com/SanderMertens/ecs-faq
- Write games, not engines: https://geometrian.com/projects/blog/write_games_not_engines.html , https://rubenwardy.com/2023/07/14/make-games-not-game-engines/
- Versions, dates and licenses: npm registry (`bitecs`, `miniplex`, `koota`, `@lastolivegames/becsy`, `ecsy`, `thyseus`, `xstate`, `robot3`, `three`, `playcanvas`, `@babylonjs/core`, `phaser`, `excalibur`, `aframe`, `@behave-graph/core`)
