# Architecture audit: stimmy against DAW and game-engine practice

The owner asked for an audit of the whole architecture against best practice in DAW and game-engine design: findings with a ranked list of fixes. This builds on [model-review.md](model-review.md), which reviews the modulation model against Unity, Unreal, Blender and DAWs, and on [engine-architecture-research.md](engine-architecture-research.md). It does not repeat them.

There are four areas: the engine and scene (`src/`), audio and timing, the editor and the app's state, and rendering, performance and storage. Each finding names the practice and where it comes from, where stimmy stands (with files and lines as of step 157), the risk, a fix, its effort (S, M, L) and its impact.

The worst engine claims were reproduced with small scripts against the real modules:
- a refused edit to one copy of a group leaves the scene throwing on every step;
- one NaN input is still NaN after 200 good steps;
- a typo in a node's input runs silently;
- a transition's duration changed by 1 % jumps to its end.

The costs marked *measured* were timed in Node on a desktop CPU; a phone is several times slower.

## In one paragraph

The core is built the way engines and DAWs build theirs:
- a fixed 120 Hz step with its remainder carried and a catch-up limit;
- pure, JSON-safe state;
- feedback only through a one-step delay;
- copies run as data-oriented lanes;
- one instanced draw call;
- every optimised path held value for value to a plain reference step.

What is missing is mostly around the core:
- **Robustness at its edges:** a failed group edit, non-finite input, definitions that are not checked.
- **A document:** nothing is saved, undo is a 6-second toast, and the running world is the only copy of an edit.
- **Musical time on the audio clock:** loops, Roll and Echo play on the frame, not scheduled ahead; the engine's clock can drop time; there is no master limiter.
- **The page's frame cost:** gathering inputs grows with entities × signals, runs five times a frame, and the bench never measures it.

## What it does well

1. **A fixed timestep, done carefully** (Glenn Fiedler, "Fix Your Timestep"):
   - 120 steps a second, the remainder carried, and catch-up limited to 12 steps (`web/stepper.ts:18-24`);
   - a phase ending inside a step hands its leftover time on (`src/core/step.ts:191-201`), the way a DAW's events are sample-accurate;
   - sounds' marks are read at each step's own time behind the frame (`web/main.ts:378-381`).
2. **Feedback only through a one-step delay** (the z⁻¹ rule of Max/MSP, Reaktor and Bitwig's Grid). Only `previous` may close a loop (`src/core/graph.ts:16, 499`), and any other loop is refused by name (`graph.ts:281-295`).
3. **Data-oriented copies held to a reference.**
   - Copies step as lanes in `Float64Array` columns, with shared nodes worked out once (`src/core/lanes.ts`), in the spirit of DOTS chunks and Mass fragments.
   - The bound step and the lanes must match `referenceStep` under seeded random inputs (`test/compiled.test.ts`). That is how compilers are tested against interpreters.
   - The step allocates almost nothing (*measured*).
4. **Entities talk only through events, delivered on the next step.**
   - Spawns happen between passes, from fixed-size pools that recycle in a set order (`src/scene/scene.ts:795-817`, `pool.ts:130-139`), as Mass's command buffers and Unity's ObjectPool do.
   - A cycle of routes cannot run away within one step.
5. **Hot rebuild that keeps memory.** `replaceEntity` rebuilds a running entity and carries every unchanged node's memory (`scene.ts:547-571`), much as Ableton edits while playing.
6. **One instanced draw call** for every kind.
   - An interleaved instance buffer, uploading only the rows drawn (`web/render/draw.ts:116-131`).
   - Colour converted in the vertex stage.
   - Each shape anti-aliased in its shader from its distance field.
7. **A metadata-driven Inspector.**
   - Each property's type, label, range, `section` and `advanced` live in its kind (`src/scene/entity.ts:210-226`), as Unreal's `UPROPERTY(Category, AdvancedDisplay)` does.
   - Lanes are planned from that data in a pure function (`web/ui/lanes.ts`).
8. **Audio done right in places.**
   - A sampler-style voice pool with stealing and fades (`web/audio/player.ts:83-91, 216-237`).
   - The synth's phrase preview is a true lookahead scheduler (`web/ui/synth.ts:606-640`).
   - Bakes render offline.
   - iOS unlock and interrupted-context recovery (`player.ts:115-233`).
   - Live pad hits play straight from `pointerdown`.
9. **Storage done properly for sounds and kits.**
   - Versioned IndexedDB upgrades (`web/audio/store.ts:112-119`).
   - Writes resolve on commit, so a full disk is reported.
   - `storage.persist()` asked after the first save.
   - Kits validated on read (`checkKit`).
   - The clip editor's real undo and redo stacks.
10. **Clean module boundaries.** No import reaches past a folder's `index.ts`. UI panels take their dependencies as hooks, never import `main.ts`, and form no import cycle.

## The fixes, ranked

Impact first, then effort. Findings that several areas raised are merged.

| # | Fix | Area | Effort | Impact |
|---|---|---|---|---|
| 1 | Commit a group's rebuild only once every copy builds | engine | S | high |
| 2 | Non-finite values turned to 0 at the boundary; `previous` and `latch` refuse them | engine | S | high |
| 3 | A master bus with headroom and a limiter | audio | S | high |
| 4 | Handle a lost GPU device or WebGL context | render | S | high |
| 5 | Gather inputs once a frame, indexed, with no stringify | page | M | high |
| 6 | A scene document with one undo history, saved and versioned | editor | M–L | high |
| 7 | Musical time on the audio clock; sound acts scheduled ahead | audio | M | high |
| 8 | Check definitions: declared names, typed settings, a `version` | engine | M | high |
| 9 | Restart: a clean run from the document, edits kept | editor | S | medium |
| 10 | Output latency compensated | audio | S | medium |
| 11 | Plucks capped and scheduled | audio | S | medium |
| 12 | Sleep when settled | page | S | medium |
| 13 | Fill rate: no MSAA, tighter glows, skip invisible rows | render | S | medium |
| 14 | Service worker: a timeout, versioned caches, a new worker per deploy | PWA | S | medium |
| 15 | Carry memory across an edit by node, not by identical settings | engine | S–M | medium |
| 16 | Draw interpolated between steps | render | M | medium |
| 17 | A bench of the page's frame, at percentiles | perf | M | medium |
| 18 | Pause the transport, not the AudioContext | audio | M | medium |
| 19 | `main.ts` split into a controller without DOM, with tests | editor | L | medium |
| 20 | Panels observe changes rather than rebuild | editor | L | medium |
| 21 | Events on the rising edge only | engine | S | medium-low |
| 22 | Templates with overrides per copy | editor | L | medium-low |
| 23 | Snapshot and restore a whole scene's running state | engine | M | medium-low |
| 24 | Per-frame allocation in the UI, drawing and sounds | perf | S | low |
| 25 | Scene voices: crossfade the wave, sleep when silent, rank by loudness | audio | S–M | low |
| 26 | The three link expanders moved into the core | engine | S | low |
| 27 | Freeze compiled-from data in tests; failure and NaN tests | engine | S | low |
| 28 | A schema version per stored record, migrated in one place | storage | S | low |

The next steps, in order:
1. **A robustness step:** fixes 1, 2, 3, 4 and 11. All small; each stops a freeze, a stuck entity or a clipped burst a person would notice. **Built, step 158.**
2. **The frame's cost:** fixes 5, 12 and 17.
3. **The document:** fixes 6 and 9, then 8 before anything is saved.
4. **Time:** fixes 7, 10 and 18.

## Findings

### 1. A refused edit to one copy of a group breaks the whole scene

- **Practice:** a hot reload is all or nothing. Unreal's Blueprint compile and Live Coding swap the new class in only if it built. A DAW builds its new audio graph aside and swaps one pointer.
- **Here:** `replaceEntity` on a copy deletes the group and its entries first (`src/scene/scene.ts:560-562`), then builds each copy (`:563`), which can throw. *Reproduced:*
  - a 3-copy ring, one copy given an unknown preset;
  - the edit is refused, but `groups` is now empty while `copies` still lists two tiles;
  - every `stepScene` after that throws "a copy's time is read-only".
- **Risk:** any refused Inspector or Graph edit on a tile of the six visual studies freezes the page until a reload, and the reload loses every edit (finding 6).
- **Fix:** build every copy and the new lanes into locals; swap them in only when all succeed. Add a test that a refused group edit leaves the scene stepping.

**As built (step 158):** every copy is built aside, and the group swapped only when all are built; a test holds it.

### 2. One non-finite value stays in memory for good

- **Practice:** guard against NaN at the boundary. JUCE's `ScopedNoDenormals`, plugin validators that fail on NaN output, and Unreal's `DiagnosticCheckNaN` all do this.
- **Here:**
  - Nothing between a signal and a node checks that it is finite (`scene.ts:633-649`, `inputs.ts:80-84`).
  - Memory nodes keep the bad value: `previous`, `latch`, and the `limitRate` every `maxRate` property compiles to (`src/library/presets/responses.ts:38-50`).
  - *Reproduced:* one NaN step leaves the property NaN after 200 good steps, and `isSettled` false for good.
- **Risk:** a silent clip, an empty analysis or a bad pressure reading blanks an entity, and the page never rests.
- **Fix:**
  - In `gather`, given route values and `fed`: a non-finite value becomes 0, clamped to the input's range.
  - `previous` and `latch` keep their last finite value, the same in the bound step, the lanes and the reference step.
  - A NaN test for each memory node.

**As built (step 158):** `finiteInput` and `keepFinite` (`src/core/finite.ts`) in the bound step, the reference step and the lanes; `gather` skips a non-finite signal. A phase group's `from` is not guarded: with its inputs finite, only an overflow inside a patch could reach it.

### 3. No master bus, headroom or limiter

- **Practice:** gain staging into a master bus with a limiter or safety clipper. That is DAW mixing practice, and the master bus of Wwise and FMOD. On the web, a `DynamicsCompressorNode` set as a limiter before `destination`.
- **Here:**
  - Every player voice, the reverb and the scene's voices connect straight to `ctx.destination` (`web/audio/player.ts:156, 165, 248, 258`; `web/audio/voices.ts:239`).
  - A voice's gain can reach `LOUDEST = 4` (+12 dB, `player.ts:83, 247`), across 24 voices.
  - Only the synth's audition has a limiter (`web/ui/synth.ts:73-87`).
- **Risk:** harsh digital clipping when a kit, Roll on several zones, echoes and a Hum voice sound together, more so after Even out has lifted quiet sounds. For an app meant to calm, a distorted spike is the worst failure.
- **Fix:**
  - One output chain per context: a master gain at about −6 dB, then a limiter (the synth's settings: threshold −1 to −3, ratio 20, attack 1 ms), then `destination`.
  - Everything routes through it.
  - Later, buses for sounds, scene voices and the effects return, each with a gain, after Wwise and FMOD.

**As built (step 158):** `web/audio/master.ts`, a gain of 0.7 (about −3 dB, gentler than the −6 dB proposed, so the app is not suddenly quieter) and a limiter at −2 dB; buses for sounds, voices and effects later.

### 4. A lost GPU device or WebGL context leaves the scene black

- **Practice:** handle `webglcontextlost`/`restored` and WebGPU's `device.lost`, then rebuild GPU resources. Sources: Khronos's "HandlingContextLost", the WebGPU spec, three.js `onDeviceLost`.
- **Here:**
  - The renderer is made once (`web/main.ts:83`), and nothing in `web/` handles a loss.
  - three's WebGL fallback does not `preventDefault` the loss, so the context is never restored.
- **Risk:** iOS and Android drop GPU contexts when a backgrounded PWA is under memory pressure. The person comes back to a black canvas while sound and panels still work.
- **Fix:** on `onDeviceLost`, dispose the renderer, make a new one and draw the scene again; the scene lives in the engine, so nothing is lost. At least, offer "Tap to restore". Test with `WEBGL_lose_context`.

**As built (step 158):** `makeRenderer` and `recoverRenderer` in `web/main.ts`; checked with `WEBGL_lose_context`. No "Tap to restore" fallback: if a browser never gives the context back, the canvas stays black.

### 5. Gathering the frame's inputs grows with entities × signals, runs five times a frame, and is never benched

- **Practice:** keep the per-frame path linear in the entity count and free of allocation, and benchmark the path the app actually runs. Sources: DOTS and Mass ("by chunk, never all pairs"), and Mike Acton on data-oriented design.
- **Here:**
  - `signalsNow` makes one signal, with a fresh `to` array, for every input every entity hears (`web/main.ts:263-277`).
  - `gather` loops every signal for every entity with `includes` (`scene.ts:633-648`).
  - It runs once in `frame` (`main.ts:352`), once in each step (`:426`) and again inside `stepScene` (`scene.ts:744`): five times a 60 Hz frame.
  - Every frame, idle or not, also stringifies every entity's inputs twice (`main.ts:353`).
  - The routes are matched as events × routes (`scene.ts:795`), and every event makes a `values` object.
- *Measured* (the tessellation tile hears 9 inputs):

  | Copies | One `gather` |
  |---|---|
  | 61 (the shipped scene) | 1.5 ms, about 7.5 ms a frame |
  | 469 | 20 ms |
  | 1,951 | 406 ms |

  The bench reports that scene's step as 0.10 ms, because it passes one broadcast signal (`bench/bench.ts:43-44`).
- **Risk:** tessellation probably misses 60 fps on a mid-range phone already. The performance plan's thousands of copies are blocked by the page, not by the engine.
- **Fix:**
  - Index signals by input and by target once a frame.
  - Gather once and hand the result to `stepScene`.
  - Use a dirty flag set by a slider, a hand or a source in place of the stringify.
  - Write copies' inputs straight into the lanes' input columns.
  - Index routes by entity and event at `createScene`.

### 6. No document: nothing is saved, and undo is a toast

- **Practice:**
  - Unity keeps the serialized scene apart from the live objects. The Inspector edits through `SerializedObject`, every edit is recorded with `Undo.RecordObject`, an unsaved scene is marked `*`, and leaving asks "Save changes?".
  - Unreal's `FScopedTransaction` puts every edit on one transaction buffer.
  - Ableton's and Logic's projects carry a format version, migrate on open, autosave and recover after a crash. Each has one linear history with Ctrl+Z and Ctrl+Shift+Z, and a drag is merged into one step.
- **Here:**
  - **Edits live only in the running world** (`world.entities[name].definition`, `moveEntity`). Other editor state is scattered across `main.ts` variables (`given`, `sources[].settings`, `hidden`).
  - **Nothing writes them anywhere.** Picking a scene reloads the page (`web/scenes/index.ts:50-55`), and nothing in `web/` guards against leaving. Step 28 already said "edits are lost on reload (nothing is saved)", and loops are lost too.
  - **Undo is one snapshot for 6 s** (`say` and `undo`, `main.ts:1146-1168`), with no redo. Restoring a whole definition also throws away anything edited after it.
  - **No keyboard undo:** the key handler drops anything with Ctrl or ⌘ held.
  - **Many edits skip undo altogether:**
    - a rest, set through `setDefinition`;
    - Reset changes, the most destructive;
    - moving an entity;
    - every Graph edit;
    - mapping learn.
  - **Four separate undo mechanisms exist:** the clip editor's real stacks (`web/ui/clip-editor.ts:448-535`), each looper zone's, deleting a sound's, and the scene's toast.
  - **The edit contracts differ.** `change` returns a message, `setDefinition` lets an error escape (one thrown from a `setTimeout` becomes uncaught, `web/ui/inspector.ts:418`), and `setPosition` does neither.
- **Risk:**
  - The editor's whole output (links, rests, mappings, positions, loops) is lost on a scene switch, a kit on another scene, or iOS evicting the PWA, with no warning.
  - Undo cannot be trusted.
  - Every feature that needs a saved scene (kits pointing at edited scenes, the loop editor's loops) has nothing to attach to.
- **Fix:**
  - **A document.** A `SceneDocument` `{format: 1, base, entities: {name: {definition, racks, position}}, given, sources}` is the one thing edits change.
  - **One commit.** Every edit goes through `commit(entity, next, label) → Result` into a pure `history` with undo and redo stacks. A drag is merged into one entry with `dragging()`/`whenSettled`. Ctrl+Z and Ctrl+Shift+Z work, and the toast becomes a view of the history's top entry. Definitions are immutable data, so the history's before and after snapshots are cheap and exact.
  - **The world is derived.** A reconciler diffs the document against the world and calls `replaceEntity` and `moveEntity`.
  - **Saving.** It is saved, debounced and flushed on `pagehide`, to a `scenes` store (IndexedDB version 3) with a `migrate(doc)`. `createScene` applies it over the scene in code.
  - **Leaving.** Revert to the scene, export and import as JSON, and a guard before leaving with unsaved work.
  - The clip editor's stacks move under the same history later.

### 7. Musical time is on the wrong clock, and sounds play on the frame

- **Practice:**
  - Schedule ahead on the audio clock. Chris Wilson's "A Tale of Two Clocks" uses a 25 ms timer placing notes about 100 ms ahead with `start(when)`, and a DAW's sequencer fills buffers ahead of playback.
  - Where sound and picture must agree, the audio clock is master: DAWs follow the device's sample clock, as do Wwise music callbacks and FMOD's timeline position.
  - Fiedler's clamp is right for a simulation, but a musical clock must never drop time.
- **Here:**
  - **Sounds start when the frame runs.** `looper.step` runs inside the frame and applies due acts at once. A sound act reaches `player.play`, which starts at `ctx.currentTime` with no `when` (`web/audio/player.ts:263-267`). The steps' `behind` is known (`main.ts:388-390`) but unused for playback.
  - **Time can be dropped.** The loop clock moves only with engine steps, whose clock drops anything past 12 steps (`carry: 0`, `web/stepper.ts:22`).
  - **Two clocks.** Looping sound files and baked phrases play round on the audio clock, and nothing reconciles the two.
- **Risk:**
  - Every looped hit, roll repeat and echo lands 0–17 ms late at random. Acts from both of a frame's steps start together, so the grid is really 60 Hz.
  - A dropped frame bunches hits into a flam. A 1/32 roll at 120 BPM (62.5 ms apart) sounds loose, and a loop sounds sloppier than it was played.
  - Any frame over 100 ms (a big rebuild, a GC pause) puts loops, Roll and Echo permanently behind looping sounds and baked phrases. The pad's rings drift from what is heard.
- **Fix:**
  - While audio runs, musical time is `beatsAtStart + (ctx.currentTime − audioAtStart) / period`, anchored again on a tempo change.
  - Sound acts from loops and effects are scheduled on a 25 ms timer about 100 ms ahead, as the synth preview already does, and played with `start(when)`.
  - The stepper keeps its fixed step for the simulation and takes its elapsed time from the audio clock when there is one. Only the simulation's catch-up is clamped.

### 8. Mistakes in a definition run instead of being refused

- **Practice:** validate data-driven content when it loads. Unreal's Blueprint compiler reports unbound pins; Unity checks serialized data; Godot names the resource and property that failed.
- **Here:**
  - **Unknown names become inputs that read 0** (`src/core/graph.ts:323-326`, `step.ts:144`). *Reproduced:* a node reading `tme` and a link from `wobb` compile and run, and the property sits still.
  - **Registry settings are cast, not checked** (`src/library/registry.ts:19-21`), though its header says a wrong type is caught when the patch compiles. *Reproduced:* `period: "fast"` builds and holds still.
  - **A malformed definition throws a bare `TypeError`** naming no entity (`expression.ts:186`).
  - **No `version` field yet**, though model-review #4 asked for one.
- **Risk:** once people write their own expressions and edits are saved (finding 6), a typo is a dead control with no message, the hardest bug to find from a phone.
- **Fix:** before anything is saved:
  - `instantiate` refuses a name that is none of the entity's parameters, the scene's inputs, the copy's values or `wake`, naming the node and field.
  - Registry entries get typed settings, checked in `lookup` (`entity.ts:366`).
  - One `validateDefinition` collects every problem with its path, as a list, and the Inspector greys out what it refuses.
  - A `version`.

### 9. No way back to a clean start that keeps edits

- **Practice:** Unity discards Play-mode changes on Stop. A DAW keeps edits made while playing, and Stop returns to the start. Stimmy chose the DAW model ([editor-plan.md](editor-plan.md), Modes).
- **Here:** the transport has Pause and Step only (`web/ui/transport.ts`). Resetting states, pools and loops needs a reload, which (finding 6) also throws the edits away.
- **Fix:** **Restart**: build the scene again from the current definitions, keeping the selection and the sounds. That is possible today from `world.entities`, and from the document once finding 6 is in.

### 10. What is shown runs ahead of what is heard

- **Practice:** compensate the output path with `AudioContext.outputLatency` and `baseLatency`, as a DAW compensates its plug-ins' delay and rhythm games offer an A/V offset.
- **Here:** marks are read at `ctx.currentTime` (`player.ts:269-273`, `web/ui/sounds.ts:1058-1060`), which is when audio is rendered, not when it leaves the speaker. Nothing reads either latency.
- **Risk:** on Bluetooth headphones (150–300 ms) the picture pulses visibly before its beat, which undercuts "one state shapes both picture and sound".
- **Fix:**
  - Read marks at `currentTime − (outputLatency || baseLatency || 0)`.
  - Offset loop recording the same way, since the person plays to what they hear.
  - A calibration nudge in settings.

### 11. Plucks have no limit and no time

- **Practice:** limit instances per sound and steal the oldest, as FMOD's Max Instances, Wwise's instance limits and a sampler's voice stealing do.
- **Here:** every struck voice of every event makes an oscillator, a filter and a gain with no cap, at `currentTime` (`web/audio/voices.ts:166-188, 204-221`). A placement's copies are entities, so a ripple through 61 tiles strikes 61 times in one step.
- **Risk:** a loud, clipped burst (finding 3) and a CPU spike on a phone.
- **Fix:** at most 4 live plucks per entity and event, and 16 in all, stealing the oldest; one per entity per step; scheduled at the step's time.

**As built (step 158):** 4 per voice, 16 in all, 8 ms apart; still at `currentTime`, not the step's time (finding 7).

### 12. The loop never sleeps

- **Practice:** render on demand, so a still scene costs nothing (three.js, "Rendering on Demand"; Apple's and Android's battery guidance).
- **Here:**
  - `frame` asks for the next frame first, unconditionally (`main.ts:329`).
  - Before checking whether the scene has settled, it gathers and stringifies (finding 5).
  - The skip itself works: a settled scene neither steps nor draws.
- **Risk:** a settled 61-tile scene costs milliseconds a frame for as long as it is open, which drains a phone left on a nightstand.
- **Fix:** when settled, stop asking for frames. One `wake()` restarts them on a touch, a key, a slider, a source or sound starting, a resize or a draw needed.

### 13. Fill rate on phones

- **Practice:** mobile GPUs are fill-rate bound. Keep quads tight, cull what is invisible, skip MSAA when shaders anti-alias themselves, and scale resolution to frame time. Sources: the Arm Mali and Adreno guides, Unity's Dynamic Resolution, Inigo Quilez on SDF anti-aliasing.
- **Here:**
  - `antialias: true` (`main.ts:83`) on shapes that already anti-alias in their shaders (`web/render/shapes.ts:74, 121`).
  - A glow's quad reaches 9.3 spreads (`shapes.ts:97-98`), while its light is under 1/255 by 5.5: about 2.5× the area shaded for nothing on the most-overlapped kind.
  - Rows at alpha 0 or off screen are still drawn (`draw.ts:256-263`).
  - The pixel ratio is capped at 2 but never adapts.
- **Fix:**
  - `antialias: false`.
  - Glows trimmed to about 5.5 spreads (and the ring's and line's glows checked the same way).
  - Invisible rows skipped.
  - The pixel ratio lowered by 0.25 while frames run over budget.

### 14. The service worker never updates itself, and can hang a launch

- **Practice:** a network-first navigation needs a timeout before falling back to the cache (Workbox's `networkTimeoutSeconds`, Jake Archibald's "Offline Cookbook"). Caches are versioned and old ones deleted on `activate`.
- **Here:**
  - The navigation fetch has no timeout (`web/public/sw.js:57-70`).
  - There is one cache, `stimmy`, never cleaned (`:11, 41-43`).
  - `sw.js` is copied unchanged on every build, so browsers never install a new worker. The manifest and icons are then served from the cache for good.
  - The hashed assets do update.
- **Risk:** a blank screen for tens of seconds on a weak signal; a changed icon or manifest never reaches existing installs; a fix to the worker has no way out.
- **Fix:**
  - Race the fetch against 3 s.
  - The build stamps a version into `sw.js`, and the cache is called `stimmy-<version>`, with the others deleted on activate.
  - The manifest and icons served stale-while-revalidate.

### 15. A small change to a setting resets that node's memory

- **Practice:** live edits keep runtime state. A DAW keeps an envelope running while its knob turns; Unity's hot reload keeps serialized fields.
- **Here:** `carryState` keeps a node's memory only if the node is identical (`JSON.stringify`, `src/core/step.ts:78-82`). *Reproduced:* halfway through a 1 s transition (value 5), changing its duration to 1.01 s jumps it to 10 on the next step. When copies' lanes cannot carry over, they start fresh silently (`scene.ts:507-512`).
- **Risk:** dragging a timing slider pops the shape mid-gesture, against the app's smooth feel. Not yet confirmed in the browser.
- **Fix:** keep memory by node id and op (and the same phases for a group), letting new settings act from the next step.

### 16. The picture is the last step, not interpolated

- **Practice:** draw the state blended between the last two steps by the remainder (Fiedler's "final touch"; Unity's Rigidbody interpolation).
- **Here:** "Only the latest step is drawn" (`web/stepper.ts:5`), a choice made in model-review #1. *Measured:*
  - at 60 Hz with ±0.3 ms of jitter, 5 % of frames take 1 or 3 steps;
  - at 90 Hz they take 1, 1, 2;
  - at 120 Hz some frames take none.
- **Risk:** judder in slow rotations, ripples and orbitals on 90 Hz Android phones, which matters in an app whose product is smoothness.
- **Fix:** keep the previous step's packed rows and blend in the vertex shader by `carry / STEP`, angles and hues the short way round.

### 17. The bench misses what costs on a phone

- **Practice:** profile the whole frame against its budget at percentiles, on target hardware or with CPU throttling, counting garbage collections (the Unity Profiler, Unreal Insights, Chrome's 4–6× throttling).
- **Here:**
  - The bench times one step's mean against 8.3 ms and leaves out the page's input gathering, the GPU, the Timeline, the Inspector and the voices (`bench/bench.ts:7-11, 62`). Finding 5 is invisible to it.
  - The page's own timing keeps only the average and worst of 60 frames.
- **Fix:**
  - A "page frame" case with per-copy signals and two steps.
  - p50, p95 and max, with GC counts.
  - A throttled Playwright run reading the page's timing in each scene.

### 18. Pause suspends the whole AudioContext

- **Practice:** a DAW's Stop halts the sequencer, not the device; tails ring out. Games pause buses (FMOD `setPaused`, Wwise pause actions).
- **Here:** Pause is `context.suspend()`, and Step resumes, waits on a timer and suspends again, with the overshoot owed (`player.ts:303-337`). The workarounds for stuck iOS contexts exist because of this.
- **Risk:**
  - Reverb and echo tails freeze in mid-air.
  - Step is imprecise.
  - Each pause risks the stuck states on iOS.
  - The synth's audition is silenced by the scene's pause.
- **Fix:** pause the musical clock (finding 7) and the players' positions, fading a transport bus over 20 ms. Keep `suspend` for a hidden page only.

### 19. `main.ts` is the editor's god object

- **Practice:** a thin composition root with logic in services: Unity's `Selection` and `Undo`, Unreal's editor subsystems.
- **Here:**
  - 1,408 lines, 25 top-level variables and 38 functions.
  - The selection is six variables reassigned by hand in three places (`main.ts:102-107, 466-471, 1316-1322`).
  - Real domain logic lives here, untested: `linkTo`, `undo`, the tray's counts.
  - Already raised as review finding 28.21 and still open.
- **Fix:** with finding 6, an `editor` controller without DOM (the document, the history, one selection object, linking, assigning racks), tested in Node against `createScene`. `main.ts` keeps the canvas, the frame loop and the wiring.

### 20. Panels rebuild wholesale, holding their state in module globals

- **Practice:** model-view separation; Unity's UI Toolkit bindings, Unreal's `IPropertyHandle` change delegates, a DAW's parameter observers.
- **Here:**
  - `showPanels()` is called from 15 places and replaces the whole Inspector.
  - To survive this, view state lives in module globals (`folds`, `openLanes`, `openCards`, `filter`, `traces`, the drill levels, mapping learn), and focus and scroll are put back by hand.
  - The per-frame updates do patch in place.
- **Fix:** the document emits `{entity, paths}`; lanes patch the rows whose paths changed. View state moves into an `InspectorView` the caller owns. A wholesale rebuild is kept for a change of selection.

### 21. An event fires on every step its flag is not zero

- **Practice:** triggers and gates are different types (Bitwig's Grid, Eurorack).
- **Here:** `collectEvents` emits whenever `when` is non-zero (`src/scene/events.ts:44-52`). The library keeps to rising edges by convention, and `checkEvents` only checks that the node exists.
- **Risk:** a rule on a level fires 120 times a second, and its spawn route recycles the whole pool every step.
- **Fix:** emit on the rising edge from 0 only, keeping a byte per rule per lane.

### 22. Copies are all or nothing, and there are no templates

- **Practice:** Unity prefabs with overrides shown bold, with Apply and Revert, and prefab variants; Unreal's Blueprint defaults against instance values.
- **Here:** editing a copy rewrites every copy (`scene.ts:554-566`). "Changed" compares with the placement's definition in code. Templates with overrides were recommended in engine-architecture-research and are not built.
- **Fix:** in the document, a placement is `{template, overrides}`, resolved with `writeAt`; overridden lanes are marked, each with Revert; a copy's override is keyed by its index.

### 23. A scene's running state cannot be saved or restored

- **Practice:** world snapshots for save games, rollback (GGPO) and Unity's serializable Worlds; a DAW restores a device's exact state.
- **Here:** `State` is JSON-safe, but a `Scene` holds lanes, pools, pending signals and time, and nothing exports them whole (`scene.ts:171-193`; `laneSnapshot` is per copy).
- **Fix:** `snapshotScene` and `restoreScene` as plain JSON, tested as `test/state.test.ts` tests one State. It would also let undo give back memory, and the loop editor replay from a point.

### 24. Per-frame allocation outside the core

- **Practice:** no allocation on the frame's path, so the GC's minor collections don't land mid-frame (V8's Orinoco notes; Unity's guidance for `Update`).
- **Here:**
  - **Drawing:** `sync` builds a key string and a closure per entity and per pool slot (`draw.ts:229-241`). *Measured:* it triggers more scavenges than the engine's step (Mandala 59 against 11 over 6,000 calls).
  - **The page's signals:** `signalsNow` builds new objects every frame.
  - **Sounds:** `sounds.frame` spreads and copies each frame. `sliced()` copies an `AudioBuffer` on each looping play of a trimmed part.
  - **The Timeline** records every step in Edit even when closed, with a colour string per step and a `splice`.
  - **The Inspector's traces:** each lane reads its canvas size after writing text, forcing a layout. `Trace.heights` allocates two arrays.
- **Fix:**
  - Cache what each entity and slot draws.
  - Reuse signal records.
  - Cache sliced buffers.
  - Record the Timeline into typed rings, and only while it shows.
  - A `ResizeObserver` for the trace canvases, and draw from the typed array.

### 25. Scene voices

- **Practice:** smooth every parameter (JUCE's `SmoothedValue`), crossfade a waveform change, and let unheard voices go virtual (Wwise, FMOD), keeping the loudest when over a limit.
- **Here:**
  - Pitch, cutoff and gain glide (`voices.ts:149-155`), which is good, but `osc.type` switches at once, which clicks (`:159`).
  - Six parameters are rescheduled every frame for every voice, changed or not.
  - Voices run at level 0.
  - Past 8, voices are dropped in map order, not by loudness (`:43, 262`).
- **Fix:**
  - Dip the output for 5 ms around a wave change.
  - Reschedule a parameter only when its target changes.
  - Stop a voice silent for a while, and make it again when it is heard.
  - Rank voices by gain before taking the top 8.

### 26. The core depends on the library

- **Practice:** layers that do not loop, as Unreal's module rules and Godot's core, servers and scene layers enforce.
- **Here:** `src/core/graph.ts:32` imports `adsr`, `limitRate` and `transition` from the library's presets. CLAUDE.md documents this, and there is no loop at run time.
- **Risk:** a change to a preset changes what the core does, and a preset that ever imports `compile` makes a real import cycle.
- **Fix:** move the three expanders into `src/core/shorthand.ts`; the library re-exports them.

### 27. Tests cover the paths that work, not the failures

- **Practice:** fuzz and property-based tests of compilers and loaders; immutable compiled data, such as DOTS BlobAssets.
- **Here:**
  - The core and scene tests are thorough on behaviour, with none for findings 1, 2, 15 or 21.
  - `compile`, `runnerFor` and `expandRepeats` cache by object and rely on it never changing. Nothing freezes those objects, and `readonly` vanishes at run time.
- **Fix:**
  - A random-definition test: each definition either throws a named error and leaves the scene stepping, or steps with finite values.
  - NaN and Infinity in the seeded comparison.
  - Deep-freeze definitions and patches in tests.

### 28. Stored records carry no schema version

- **Practice:** version the database and each record, migrating in one place (MDN on IndexedDB versioning; Unity's `FormerlySerializedAs`).
- **Here:**
  - The database's upgrade ladder is right, but sounds are cast on read (`store.ts:165`).
  - Their migrations are scattered through the Sounds panel (`checkDip`, `thinLanes`, optional fields "missing before step 50").
  - Kits, by contrast, are checked (`checkKit`).
- **Fix:** a `schema` on each record, and one `migrateSound(raw)` run on read and written back once. That is the pattern the scene document (finding 6) should start with.

## Not findings

- **The DAW model for editing while running.** Edits made while it runs are kept, which is right for an instrument. Restart (finding 9) is what it lacks, not Unity's discard on Stop.
- **The fixed step itself at 120 Hz.** It is right. Only the drawing (finding 16) and the musical clock (finding 7) need more.
- **A hand-rolled engine rather than an ECS library** ([library-survey.md](library-survey.md)). Nothing here argues otherwise: the lanes already give the data-oriented layout an ECS would.
