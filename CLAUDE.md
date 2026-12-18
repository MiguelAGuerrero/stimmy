# stimmy

A web-first app that gives a feel-good sensation for emotional regulation: humming, pressing, tapping or a soundboard drive a composable modulation system whose values drive a visual render. The modulation core is a library in `src/`; the page in `web/` is one consumer of it.

## Read first

1. `docs/implementation-steps.md`: where things stand, the owner's decisions, every step so far, and what is not built.
2. `docs/core-architecture-diagram.svg`: the core as built. `docs/input-lifecycle-diagram.svg`: how a tap and a hold travel from the browser through a step, frame by frame.
3. `docs/modulation-core-concepts.md`: the reference design (intent). Notes marked **As built** say where the implementation differs.
4. `docs/engine-architecture-research.md`: how Unity and Unreal organise a scene, and what the scene system should take from them.
5. `docs/scene-plan.md`: the scene system being built: decisions, steps, and the test of success. `docs/library-survey.md`: why it is hand-rolled rather than built on an ECS or engine library.

## Layout

```
src/                     the engine: pure TypeScript, no rendering, no dependencies
  core/                  primitive nodes, patches, compile, step, State
  library/presets/       presets by how they work: generators, detectors, responses, phases
  library/behaviours/    library behaviours (breathing)
  scene/                 behaviours and compose, components and their surface, events, pools
web/                     the app: one consumer of the engine
  entities/              the circle and the ring
  sources/               metronome and holder
  render/                colour conversion (the shader is still in main.ts)
  public/                PWA manifest, icons, service worker
  main.ts                the page: scene wiring, frame loop, debug panel
test/                    node --test, TypeScript run directly
```

Each folder of `src/` has an `index.ts`, its public entry. Code outside a folder imports from that `index.ts`, never from a file inside it. `web/` and `test/` import from `src/core`, `src/library` and `src/scene`. The core's compiler uses three library responses (`adsr`, `transition`, `limitRate`) for link shorthand; presets import only the core's types.

## Working method

- Build the least that works, then the next least. After each step, compare it with the reference design, add an **As built** note there, and add the step to `docs/implementation-steps.md`.
- Ask clarifying questions when a request is underspecified; give one recommendation rather than a survey.
- Keep the core pure: no dependencies, no clock, no globals, no randomness, no rendering knowledge in `src/`. Memory lives only in `State`.
- Express behaviour as plain-data primitive nodes. New behaviours are presets that write primitives; add a primitive only when no composition of existing ones will do.
- Presets live in `src/library/presets/`, one file per category by how they work: generators (time → value), detectors (values → flag), responses (flag → value over time), plus the phases groups are built from. File a new preset by what it takes in and gives out.
- A component's own states (its moods) describe the component, not the library: write them with the component (the circle is `web/entities/circle.ts`).
- A behaviour is nodes plus the links that drive a component's properties (`src/scene/behaviour.ts`), assigned with `compose`. Library behaviours are in `src/library/behaviours/`. Generic behaviours go in the library; one built on a component's own states goes with the component.
- A component (`src/scene/component.ts`) is a patch plus its surface, `exposes`: the properties a renderer reads and the events it announces. Components see each other through events only. Code outside a component reads only its surface; the debug panel is the one exception, and says so.

## Commands

- `npm test`: all tests (`node --test`, TypeScript run directly by Node 22)
- `npm run typecheck`
- `npm run dev`: the page with Vite
- `npm run build`: static site in `dist/`, relative paths

Before committing: type check, tests, build, and check the page in a headless browser emulating a phone.

## Branches and deploy

Work on `claude/friendly-heisenberg-c6wyxp` and push to both it and `main`. Every push to `main` runs `.github/workflows/pages.yml`, which tests, builds and publishes to https://miguelaguerrero.github.io/stimmy/.

The site is an installable app (PWA): `web/public/` holds the manifest, icons and service worker (`sw.js`), copied as they are into `dist/`. The worker reads `dist/asset-manifest.json`, which `npm run build` writes; keep that flag in the build script. It registers only in the built site, so test offline behaviour with `npm run build` and a static server, not `npm run dev`.
