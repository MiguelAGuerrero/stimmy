# stimmy

A web-first app that gives a feel-good sensation for emotional regulation: humming, pressing, tapping or a pad drive a composable modulation system whose values drive a visual render. The modulation core is a library in `src/`; the page in `web/` is one consumer of it.

## Read first

1. `docs/implementation-steps.md`: where things stand, the owner's decisions, every step so far, and what is not built.
2. `docs/core-architecture-diagram.svg`: the core as built. `docs/input-lifecycle-diagram.svg`: how a tap and a hold travel from the browser through a step, frame by frame.
3. `docs/modulation-core-concepts.md`: the reference design (intent). Notes marked **As built** say where the implementation differs.
4. `docs/engine-architecture-research.md`: how Unity and Unreal organise a scene, and what the scene system should take from them.
5. `docs/scene-plan.md`: the scene system being built: decisions, steps, and the test of success. `docs/library-survey.md`: why it is hand-rolled rather than built on an ECS or engine library.
6. `docs/editor-plan.md`: the scene editor, after Unity, Unreal and DAWs (built in steps 35 to 42): panels, modes, slices, and a mockup in `docs/mockups/`. Behaviours (library expressions added to a component) as cards in the Inspector: `docs/mockups/inspector-behaviours.html` (built, step 88). The grid, type scale and icons every panel follows: `docs/mockups/ui-cleanup.html` (built, step 92; icons in `web/ui/icons.ts`). The Hierarchy is a strip at the top of the Inspector (step 142). The phone Inspector drilled into a level at a time (entity, component, property) under a crumb bar, picked by touching the scene, and a slider on every number: `docs/mockups/inspector-drill.html` (built, step 143: `web/ui/number.ts`, `web/ui/drill.ts`, `web/ui/pick.ts`). Linking in two touches: a driver from a tray under the scene (motions, inputs, sounds), then a shape (its usual properties) or a property row; amounts by dragging the tag; motions shared; cards removed: `docs/mockups/links.html` (built, steps 154 and 155: `web/ui/tray.ts`, `web/ui/links.ts`). The Inspector as lanes, like MIDI tracks: a property a folded row with its trace and a link button (arm), components as folder tracks, filters for what moves: `docs/mockups/lanes.html` (proposed, not built).
7. `docs/interaction-plan.md`: the vocabulary of virtual inputs, and imported sounds that speak it (being built), with a mockup in `docs/mockups/sound.html`.
8. `docs/signals-plan.md`: inputs defined with their own shaping, and signals broadcast unless a selector scopes them (built), with the phone sound editor's mockup in `docs/mockups/sound-focus.html`; its tools as an editor's toolbar, the wand on the lane in view and the scene strip in `docs/mockups/sound-toolbar.html` (built, step 116).
9. `docs/expressions-plan.md`: expressions as functions (nodes with their own inputs and outputs) that wire together and open to show their inside; the Graph as the editor, with the library docked (being built: steps 1 to 4 are in), with a mockup in `docs/mockups/expressions.html`; the Graph as the editor is designed after DAWs' modulation in `docs/mockups/graph-daw.html`, which supersedes the earlier Graph mockups. `docs/model-review.md` reviews that model against Unity, Unreal, Blender and DAWs.
10. `docs/loops-plan.md`: loops in Play (built, step 74; aligned to a tempo, step 81, mockup `docs/mockups/tempo.html`; decay per pass and halve/double, step 94; momentary or latched, step 99; the FX row with Roll and Echo, step 103; Echo Out, stems, conditional trigs, slices and the XY pad, steps 104 and 106 to 108: all of `docs/mockups/dj.html`; moved into a view of their own, Mix, step 109, mockup `docs/mockups/mix.html`; always listening, with each loop an orb in the scene, step 114, mockup `docs/mockups/loop-objects.html`; kept by a swipe up from the ribbon after a rehearsal, step 119, mockup `docs/mockups/rehearse.html`; all replaced by the performance pad under the scene, step 128, mockups `docs/mockups/perform-pad.html` and `docs/mockups/perform-pad-review.html`): the person's acts captured and played back as a source, the first of a set of operations on signals over time, with a mockup in `docs/mockups/loops.html`.
11. `docs/mappings-plan.md`: mappings, an input straight to a component's properties in a mode (set, nudge, toggle, hold), after DAWs' MIDI mapping (built, step 97; snap to the beat not yet), with a mockup in `docs/mockups/mappings.html`.
12. `docs/visuals-gaps.md`: six visual studies (orbitals, particles, light show, tessellation, ripples, mandala) made only from disc, ring and glow, and a ranked list of what the core needs for rich audio-visual scenes (step 100); the first two built: repeats, line and polygon kinds, and a turn on every component (step 102).
13. `docs/performance-plan.md`: scenes of thousands of copies on a phone, after Unity's DOTS, Unreal's Mass and Niagara, DAWs and lighting consoles: a compiled engine over arrays, copies as lanes with shared nodes, instanced drawing, and **spread** (a signal that travels through copies in an order, as a ripple from a tap), with today's costs measured (being built: the bench and one draw call for every shape, step 105; the compiled engine, step 112, held to the old as `referenceStep`; a repeated placement's copies as lanes of one program, step 113, and one Hierarchy row for them, `tile ×61`, editing and moving them all, step 115; drawing read from the lanes, step 117; pools as lanes, step 118; spread deferred).
14. `docs/synth-plan.md`: sounds made in the Sounds panel rather than imported: a shot (one voice, from presets, dice or mutate) or a phrase (notes on a step grid in a scale, at the project's tempo), baked into a clip marked from its notes, each note's strength both its loudness and its marks' strength, with its recipe kept (built, steps 120 and 121); a sound as 1 to 3 stacked layers with unison, and presets for drums and synths (built, step 130); filter types and a sweep (built, step 132); the slide's own time and snap, a pitch envelope (built, step 134); drive (built, step 136); stereo bakes and width (built, step 137); a tempo-synced ping-pong delay on the whole sound (built, step 138); a reverb (built, step 139); a chorus (built, step 140); a build-up lane next, mockup `docs/mockups/synth.html`.
15. `docs/channels-plan.md`: channels, named streams of one kind (kick, snare, crash as beats) that sounds send on and feeds and mappings listen to (proposed, not built), with a mockup in `docs/mockups/channels.html`.
16. `docs/sound-component-plan.md`: sound as a component: a `voice` kind heard rather than seen, played by an audio renderer from the entity's properties, so one state shapes both picture and sound (built, step 122, scene Hum); next, how imported and made sounds join the scene as entities (to discuss).
17. `docs/mockups/even-out.html`: Even out, every sound made to feel like one set on request: loudness toward where the set can meet as a gain per sound, before and after side by side (step 133), loud parts of a sound dipped gently, then a small pitch nudge toward a shared key; kept as settings, never rewritten (loudness built, step 129: `web/sources/loudness.ts`, `web/ui/even-out.ts`; taming loud parts, step 131: `web/sources/tame.ts`; pitch next).
18. `docs/mockups/lane-controls.html`: a level lane's controls on the lane, so it never scrolls away while it is shaped: a wobble's crest and tail as handles on its curve, the curves as one row of icons, its knobs as chips dragged sideways, a point's callout over the lane, the wand in the toolbar, and the lane pinned (built, step 141); a mark's callout too: one line, a field only for the edge worked on, strength as a chip, a bin (step 152).
19. `docs/mockups/kits.html`: kits, a named preset that loads a whole session into Play (its scene, its sounds, where each sits on the pad, its tempo); kits point at sounds, so one sound can be in many; one kit loaded at a time, the pad swapping; starter kits from the synthesizer's presets (built, step 144: `web/sources/kits.ts`, `web/ui/kits.ts`; loading offers no Undo since step 156; since step 145 a kit is a toolbar on the sound list, scoping it, not a view of its own; latched sounds not yet).
20. `docs/loop-editor-plan.md`: the loop editor, a piano roll of one recorded loop after FL Studio, opened by a long press on its ring: hits dragged onto the grid, holds stretched, Quantize with a strength, the loop's length and a slide; every playing loop a row on the shared clock, the selection or everything nudged ◂ ▸ (built, steps 150 and 153: `web/sources/edit.ts`, `web/ui/loop-editor.ts`; recording strict to the grid and whole-bar lengths, step 147); next, automation lanes that drive a component's property as the loop plays, mockup `docs/mockups/loop-editor.html`.
21. `docs/mockups/generators.html`: generators, Roll and Echo made general after an arpeggiator: what is held or looped played back as a pattern (order, rate, steps with a strength each, gate, while held or after each hit with a fade), Roll and Echo as two of its presets, drawn as ticks on its zones, a step lane in its sheet and dashed hits in the loop editor, Print to keep them, and a level its steps drive (proposed, not built).

## Layout

```
src/                     the engine: pure TypeScript, no rendering, no dependencies
  core/                  primitive nodes, patches, compile, step, State
  library/presets/       presets by how they work: generators, detectors, responses, phases
  library/racks/         library racks (breathing)
  library/expressions/   built-in expressions as data (ramp, pulse)
  library/components.ts  component kinds (disc, ring, glow, line, polygon, and voice, heard): each property with its type, rest and range; every component's place
  library/registry.ts    LIBRARY: the names entity definitions use
  scene/                 entities (definitions as data, instantiate, surface), expressions, the scene and its step, routes, racks, events, pools
web/                     the app: one consumer of the engine
  entities/              the circle, the small circle and the ring, as plain data
  vocabulary.ts          the inputs the scene defines, read at run time; the six defaults (hit, note, expression, ...) as data (docs/signals-plan.md)
  bindings.ts            what a tap, a hold and each key give, and how strong a touch is from its properties, as data
  acts.ts                what the person does (holds, sources started), in one place, so loops can record it
  sources/               metronome and holder; a loop of acts (loop), what ● Loop catches, each zone its own loop (catch), tempo and the adaptive grid (tempo), effects on acts live and looped: echo and roll (fx); a sound's marks (clip), editing them (marks), its levels (levels), trimming it: a part kept, Apply to cut (trim), time markers to snap to (markers), slices from its beats (slices), the wand that suggests marks (analyse), and a made phrase's notes and their marks (phrase), loudness as heard with Even out's gains (loudness), and loud parts tamed by a dip (tame), and kits: a scene, sounds in the pad's order and a tempo, with the starters (kits), and a loop edited by hand: hits moved, stretched, copied, quantized (edit)
  audio/                 imported sounds: kept in IndexedDB, played with Web Audio in a pool of voices, once or looping; the example wind-up; the synthesizer's voice and baking (synth); the scene's voice components played each frame (voices)
  render/                shapes (one entry a kind: layer, pack, shade), drawing a scene as one instanced mesh in one call, colour conversion (CPU reference, and in the shader)
  ui/                    the editor: shell (docked panels, drawers, Edit/Play), hand, gestures, hierarchy, inspector, transport, timeline, console, project, the Graph (graph-view, its model entity-graph), sounds, the clip editor, the synthesizer (synth), Even out (even-out), kits (the kit picker and tools in the Sounds panel's toolbar, the pad's kit chip and picker), and the looper (the performance pad in Play: a zone per shape and sound, the modifiers ● Loop, Roll and Echo, a ring per loop) with its Mix sheet (loops, effects, XY, slices) and the loop editor, a piano roll of the loops playing (loop-editor)
  public/                PWA manifest, icons, service worker
  scene.ts               the page's scene, as plain data
  scenes/                the scenes the page can run (index.ts) and picks between: the circle, six visual studies and Hum (the circle with a voice), with the helpers they need (build.ts)
  stepper.ts             the engine's clock: 120 fixed steps a second, the remainder carried
  main.ts                the page: runs the scene, frame loop, editor wiring, debug panel
test/                    node --test, TypeScript run directly
bench/                   npm run bench: what a step and a frame's drawing cost, by scene and at scale
```

Each folder of `src/` has an `index.ts`, its public entry. Code outside a folder imports from that `index.ts`, never from a file inside it. `web/` and `test/` import from `src/core`, `src/library` and `src/scene`. The core's compiler uses three library responses (`adsr`, `transition`, `limitRate`) for link shorthand; presets import only the core's types.

## Working method

- Build the least that works, then the next least. After each step, compare it with the reference design, add an **As built** note there, and add the step to `docs/implementation-steps.md`.
- Ask clarifying questions when a request is underspecified; give one recommendation rather than a survey.
- Keep the core pure: no dependencies, no clock, no globals, no randomness, no rendering knowledge in `src/`. Memory lives only in `State`.
- Express what entities do as plain-data primitive nodes. New ones are presets that write primitives; add a primitive only when no composition of existing ones will do.
- Presets live in `src/library/presets/`, one file per category by how they work: generators (time → value), detectors (values → flag), responses (flag → value over time), plus the phases groups are built from. File a new preset by what it takes in and gives out.
- An entity is defined as plain data (`EntityDefinition` in `src/scene/entity.ts`): presets, phases, states and racks are named with their settings, never called. `instantiate` builds it through a registry (`LIBRARY`). An entity file holds no functions; the circle, `web/entities/circle.ts`, is the model. A preset an entity needs gets a name in `src/library/registry.ts`. Write n copies of a block as a repeat (`repeats`, each copy reading `@index` and `@share`), and n copies of an entity as a placement's `repeat` (hex, ring, grid), never as a loop in code.
- An entity's own states (its moods) describe the entity, not the library: write them with the entity, as `{initial, states}`.
- A rack (called a behaviour before step 35) is a bundle of nodes plus the links that drive an entity's properties (`src/scene/rack.ts`), assigned and removed as one. Library racks are in `src/library/racks/` and named in the registry. Generic racks go in the library; one built on an entity's own states is written out in the entity's definition. In the editor, a preset instance is a device, of a kind: generator, detector, response or state machine.
- An entity reacts to its **parameters** (`exposes.parameters`: energy, heat ...), named for what they mean. Its **feeds** turn the scene's inputs (a tap, a hold, a sound) into those parameters: a definition carries default feeds, and a scene's placement may replace them. Write a reaction to a tap as a feed; write what a parameter looks like in the entity. An input that should set a property directly, with no parameter between, is a **mapping** (`docs/mappings-plan.md`), a form of rack.
- A running entity is a patch plus its surface, `exposes`: the properties a renderer reads, the events it announces and its parameters. Entities see each other through events only. Code outside an entity reads only its surface; the debug panel is the one exception, and says so.
- Every panel, drawer and sheet scrolls by the sheet contract (`web/index.html`, "Sheets"; `web/ui/shell.ts`): `.sheet` with one `.sheet-scroll`, wide content in its own `.scroll-x`, and `reveal()` rather than `scrollIntoView`. A new one opts in with the classes, never its own overflow rules.

## Commands

- `npm test`: all tests (`node --test`, TypeScript run directly by Node 22)
- `npm run typecheck`
- `npm run dev`: the page with Vite
- `npm run build`: static site in `dist/`, relative paths
- `npm run bench`: the engine's step and the drawing's cost, by scene, up to 1,951 copies and 2,000 pooled sparks (docs/performance-plan.md); run it before and after a change to the engine or the renderer

Before committing: type check, tests, build, and check the page in a headless browser emulating a phone.

## Branches and deploy

Work on `claude/friendly-heisenberg-c6wyxp` and push to both it and `main`. Every push to `main` runs `.github/workflows/pages.yml`, which tests, builds and publishes to https://miguelaguerrero.github.io/stimmy/.

The site is an installable app (PWA): `web/public/` holds the manifest, icons and service worker (`sw.js`), copied as they are into `dist/`. The worker reads `dist/asset-manifest.json`, which `npm run build` writes; keep that flag in the build script. It registers only in the built site, so test offline behaviour with `npm run build` and a static server, not `npm run dev`.
