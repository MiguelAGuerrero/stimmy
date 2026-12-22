# The editor plan: a conventional scene editor

The editor grew one panel at a time: a toolbar of chips, a bottom sheet, a full-screen patch view. The owner asked to move to a traditional scene editor, adapting Unity's and Unreal's panels, with ideas from DAWs. This is the plan, with a static mockup to agree on before any code changes.

**Mockup:** [mockups/editor.html](mockups/editor.html). Open it with `#desktop`, `#phone-inspector`, `#phone-devices`, `#phone-graph` or `#phone-play`. Screenshots:
- [desktop](mockups/editor-desktop.png)
- [phone, Inspector](mockups/editor-phone-inspector.png)
- [phone, Devices](mockups/editor-phone-devices.png)
- [phone, Graph](mockups/editor-phone-graph.png)
- [phone, Play](mockups/editor-phone-play.png)

The mockup is not the app. Its settings and link amounts are the circle's real ones; its live values are invented.

## Decisions (the owner, after step 34)

| Decision | Chosen | Instead of |
|---|---|---|
| Screen | **Desktop docked panels, phone tabs**: Unity's layout on a wide screen. On a phone the same panels are tabs in a bottom tab bar, each opening over the scene | Phone-first; desktop only |
| Modes | **Edit and Play**: Play hides the editor for the full-screen experience. Edit shows the panels while the scene keeps running, as Unity's Inspector works during play. Pause and Step for debugging | Always editing |
| First step | **Plan and mockup** (this page) | Build the shell at once |
| Inspiration | Unity and Unreal for the panels; **DAWs** for the device chain, transport, modulation, lanes and meters | |
| The main unit | **Preset instances, shown as devices**: each with its kind, preset, settings, what it reads and where its output goes. Breathing, excitement and the metronome are not things of their own: they are presets plus links | Behaviours as Unity-style components (the first mockup); a flat list; behaviours with presets inside |
| Behaviours | **Renamed racks**: a named bundle of devices and their links, switched on and off as one, like an Ableton rack or a Bitwig preset. Renamed in the code too (slice 0) | "Behaviour", which reads as a thing of its own |
| Where presets are configured | **A device chain dock**, after Ableton's and Bitwig's device view: the selected entity's devices left to right, framed by rack. On a phone it is a tab, a rack at a time | Inside the Inspector; the Graph only |
| Sources | **Generators on an input**: the metronome is a generator (a `cycle`) attached to the input it drives, shown like any device. The engine does not change: it still runs outside the entity | Presets inside the entity; scene-level generators reached by routes |
| Editing | **Numbers and choices are editable**: a setting or a link amount. An edit changes the definition and rebuilds the entity, keeping the memory of what did not change, as property edits already do. Adding and removing devices and links comes later | Read-only first |

## What things are

Everything an entity does is a preset instance or a primitive, wired by links. Sorted by its place in the flow from what the entity reads to what it draws:

1. **Inputs:** what comes from outside, `tap`, `press`, `loudness` and `charge`. The hand and the sliders give them. A **generator on an input** (the metronome, the holder) can give one too.
2. **Devices:** preset instances, each of one kind, by what it takes in and gives out. These are the library's categories (`src/library/presets/`).

   | Kind | Takes → gives | DAW equivalent | In the circle |
   |---|---|---|---|
   | **Generator** | time → a moving value | LFO | `breath` (oscillator); metronome and holder (cycle), on inputs |
   | **Detector** | values → a flag | trigger, envelope follower | `tapGate`, `pressGate` (gate), `mood.rhythm` (steadyBeat), `flurry` (countWithin), `big` (compare) |
   | **Response** | a flag → a value over time | envelope, slew | `pulse`, `buildAndSpring`, `buildAndFade` (adsr), `redness` (transition) |
   | **State machine** | events → a mode and its value | — | `mood` (calm, excited, settle) |

   **Utilities** are primitives (`add`, `multiply`, `latch`, `age`). One named in a definition is a small device; one a preset builds stays inside that device, visible in the Graph.
3. **Links:** a device's output into a property, with an amount: `pulse → radius ×28`, `breath → glow ×0.12`. In a DAW, modulation routing.
4. **Properties:** what the renderer draws: `radius`, `glow`, `fill.l`, `fill.c`, `fill.h`.

A **rack** groups devices and their links under a name, and is switched on and off as one.
- **Library racks** can go on any entity, such as breathing: one generator and two links.
- **An entity's own racks** are written with it. Excitement is the circle's own: a detector, a state machine, utilities and a link to the hue.
- The devices and links in an entity's definition outside any rack form its **own rack**, named after it.

**Events and routes** stay at the scene's level, between entities ("excited → small circle.tap"). They are shown in the Inspector of the entity that announces them.

## The layout

**Desktop:**
- **Top bar:** Edit/Play, then the transport (play, pause, step), the clock, the tempo (and what the metronome drives), and a frame-time meter.
- **Left:** the Hierarchy.
- **Centre:** the Scene view, with the Graph as a second tab.
- **Right:** the Inspector.
- **Bottom dock:** tabs for Devices, Timeline, Console and Project.
- The splits between panels can be resized; a Layout menu can come later.

**Phone:**
- **Top bar:** Edit/Play and the transport, compact.
- **Below it:** the Scene view.
- **Bottom tab bar:** Hierarchy, Inspector, Devices, Graph, Timeline. The Console is a second view inside Timeline, and Project is desktop only at first.
- A tab opens its panel as a drawer over the lower half of the scene, which stays visible and touchable above it.
- The Graph opens full screen and flows top to bottom.

**Play mode:** only the scene, with a faint Edit button in a corner. This is the app as someone uses it to feel better.

## Each panel, and where it comes from

| Panel | From | What it holds | Replaces |
|---|---|---|---|
| **Top bar** | Unity's Play/Pause/Step; every DAW's transport, tempo and CPU meter | Edit/Play, transport, the scene clock, the metronome's tempo and target, frame time | The toolbar chips |
| **Hierarchy** | Unity's Hierarchy, Unreal's Outliner; a DAW's track list with level meters | The scene's tree: circle › small circle. A template's live instances sit under their spawner ("ring 2 of 4 live"). Per row: the shape, an activity meter, show/hide. Selecting a row selects in the scene and the reverse | The selected-name chip; touch-only selection |
| **Scene view** | Unity's Scene view, Unreal's Viewport | The scene, with a selection outline and a move gizmo. The camera keeps the selection in view. Touching an entity selects it; touch gestures and keys still tap and press | The full-page canvas |
| **Inspector** | Unity's Inspector, Unreal's Details; Bitwig's modulation display | The entity: see below | The Inspector sheet |
| **Devices** (bottom) | Ableton's and Bitwig's device view; Ableton's racks | How the presets are configured: see below | The Behaviours and Sources sheets |
| **Graph** (tab beside Scene) | Unreal's Blueprint editor, Unity's Shader Graph; the cables of a modular rack | The same devices as nodes, wired: step 34's patch view in a tab. On a phone it flows top to bottom. Touching a node opens its device | The full-screen patch overlay |
| **Timeline** (bottom) | A DAW's automation lanes; Unity's Animation window and Profiler | The selected entity's properties as lanes over the last seconds, a lane of event markers (tap, excited, ring), and a lane for each state machine | The debug panel's graph |
| **Console** (bottom) | Unity's Console, Unreal's Output Log | The event log, with who announced each event and what its routes did, filterable by entity | The debug panel's event list |
| **Project** (bottom) | Unity's Project panel, Unreal's Content Browser; a DAW's browser | The definitions: entities, templates (as prefabs), library racks and presets by kind. Read-only at first | Nothing: not shown today |

The debug panel's remaining text (timing, and node values that the Graph does not show) moves to a **Debug** section at the foot of the Inspector, folded by default.

**As built (step 206): the Graph and the Timeline open from the Debug section.** The owner found no everyday use for them, so neither has a tab of its own: a tab shows only while one is open (desktop), and a phone's tab bar is Scene and Sounds.

**As built (step 142): the Hierarchy is part of the Inspector.** The owner found the two redundant: with a handful of entities, the Hierarchy was mostly a way to pick what the Inspector shows, and on a phone that took two drawers. It is now a strip pinned at the top of the Inspector, the scene's tree, at most two fifths of the panel, with the selected entity's Inspector scrolling below it; with a single entity the strip hides, as the header already names it. The desktop has no left column: the scene takes its width, and the Inspector, on the right, is the one side panel. The phone's tab bar is Inspector, Graph, Timeline and Sounds. Rows keep the shape in its colour, the label, the eye and `tile ×61`; the activity meter is gone (the Inspector's bars show the selected entity moving), and a template is no longer a row: its live count ("0 / 4") is on the spawn route in the spawner's Events.

**Built (step 143): [mockups/inspector-drill.html](mockups/inspector-drill.html).** On a phone the circle's Inspector is 2,764 px seen through a window of about 190. The mockup shows the drawer one level at a time (entity tiles, a component, a property) under a crumb bar whose crumbs are menus of their neighbours (the strip folds into the entity crumb). A pick mode goes from a touch in the scene to the component under it. Every number gets one control: a typed value on a slider between its min and max. Its open questions are listed at its foot.

**As built (step 143):** as the mockup, with its recommended answers: pick is a button (the crosshair at the end of the crumb bar), a property is its own level, the drill-down is on the phone only while the sliders are everywhere, and the library's duration knobs got a max. Added: a search over the tiles and the component menu when an entity has more than 12 components. Not built: the swipe between components, one undo step for a drag, pick on the desktop.

**As built (step 154): [mockups/links.html](mockups/links.html), link in two touches.** A tray of drivers under the scene in Edit (motions, inputs, sounds), then a touch on a shape (its usual properties) or a property row. Behaviours are tags on what they move: dragged for how much, tapped to open; their cards show only when opened, and + Behaviour is gone. Step 155 added the rest: a tag swiped up or down unlinks, a tag held switches between moving by an amount and setting the value (a mapping), every such edit has Undo, and the tray puts the chips used most first.

**As built (step 157): [mockups/lanes.html](mockups/lanes.html), the Inspector as lanes in sections.** The Inspector is a list of lanes, like MIDI tracks: the entity's Transform first, folded; a folder a component, its lanes inside under Transform, Shape, Appearance and Sound (each property's `section` in its kind, rare ones under Advanced, after Unity's components and Unreal's Details categories); Mappings, Inputs and Events at the foot. A lane is a folded row (name, dots of what moves it, value, trace, arm); a tap opens it to its rest and its links, each with an amount slider and ✕. Arming lanes then tapping a driver links them all on one behaviour; a folder's arm, the whole shape. Filters All, Moving, Changed and a search. It replaces the phone's drill-down tiles and levels; the crumb keeps the entity and pick.

### The Inspector: the entity

1. **Header:** an enable box, the entity's name, its shape and its parent.
2. **Transform:** the position. On the desktop, dragging the gizmo in the Scene view edits it too.
3. **Properties:** one row per property, as a **modulation bar** (after Bitwig):
   - the range;
   - a mark at rest;
   - a coloured segment for what each device adds now, in its rack's colour, with a legend naming the devices;
   - the value, with its number at the end.
   Touching a row opens its rest and range for editing. The numbers come from each link's contribution, which `State` already keeps.
4. **Inputs:** the sliders, with **pads** for tap and press (J and F on a keyboard), so an entity can be driven while its devices, Graph or Timeline are watched. A generator on an input is named under it ("tap ← metronome").
5. **Events:** the routes this entity starts, as event fields: "excited tap → spawn ring", "excited → small circle.tap = 1". Read-only at first.

### The device chain: how the presets are configured

The selected entity's devices, left to right in the order a signal flows:
- **First, its inputs:** each input with any generator attached to it. A generator has its own on/off switch and settings (the metronome's period).
- **Then its racks,** in a frame each: its own rack first, then each assigned rack. A rack's header has its name, where it comes from (its own, or the library) and an on/off switch, which assigns or unassigns it.
- **Each device is a card:**
  - its name;
  - its **kind** (generator, detector, response, state machine), as a coloured tag;
  - its preset (adsr, oscillator);
  - what it reads;
  - a **dial per setting**: attack, decay, sustain and release; period, low and high; tolerance;
  - **its outputs:** the links it feeds, with their amounts (`radius ×28`). Feeds to other devices show as `→ pulse`.
- **A state machine's card** shows its states, with the current one lit.

Dials and amounts are edited by dragging, or by touching the number to type it. A rack with many devices folds the rest into "+ 6 more". On a phone the Devices tab shows one rack at a time, picked from chips at the top, with its devices scrolling sideways.

The Graph and the device chain show the same devices. Touching a node in the Graph opens its card in the chain.

## Build slices

Each slice is the least that works, checked on a phone and a desktop, and reviewed as before.

0. **Done (step 35).** **Rename behaviour to rack in the code.**
   - Covers `src/scene/behaviour.ts`, the registry's `behaviours`, the `behaviours` key of entity definitions and placements, `assignBehaviours`, the docs and CLAUDE.md.
   - A rename only: no change in what anything does. Tests pass unchanged apart from names.
1. **Done (step 36).** **The shell.**
   - The docked layout on a desktop, the tab bar and drawer on a phone.
   - Edit/Play, and the scene view in its own panel.
   - The existing Inspector moves to the right, Debug to the Console tab, and the patch view to the Graph tab.
   - The toolbar chips and the sheet go.
2. **Done (step 37).** **The Hierarchy.** The tree, two-way selection, show/hide, meters, and template instances under their spawner. **As built (step 115):** a repeated placement whose copies run as lanes is one row, `tile ×61`, selecting the copy being watched; edits and moves go to every copy (docs/performance-plan.md, B).
3. **Done (step 38).** **The Inspector.** Header, Transform, modulation bars, inputs with pads, and events.
4. **Done (step 39).** **The device chain.**
   - Inputs with their generators, racks with their switches, and device cards with their kind, preset, reads, settings and outputs.
   - Then editing numbers: a setting or a link amount changes the definition and rebuilds the entity.
   - The Behaviours and Sources sheets go.
5. **Done (step 40).** **The transport.** Play, pause and step; the clock and tempo.
6. **Done (step 41).** **The rest of the bottom dock.** Timeline lanes with event markers, the Console with filters, and the Project panel.
7. **Done (step 42).** **The Graph in its tab.**
   - Top to bottom on phones.
   - Nodes that open their device.
   - Kinds as in the chain.
   - The step 34 review's fixes.

### The deferred findings

Many findings in [review-findings.md](review-findings.md) are about code these slices replace. Recommendation: fix those in the slice that replaces the code, and keep the sweep for the rest. For example:
- the toolbar overflow (28.2, 34.H2);
- the camera hiding the selection (30.1, 32.1);
- panels losing focus on every edit (28.1);
- the sources' display (33.M1);
- the patch view's driving and reading (34.H3, 34.M2 to 34.M4).

### As built: the cleanup (step 92)

After the slices, the editor was cleaned up as one pass (mockup `docs/mockups/ui-cleanup.html`): one 4/8 px grid with a 44 px row, four type sizes, and stimmy's own icon set (`web/ui/icons.ts`) in place of explanatory sentences. Panels keep their places; what changed is how each row reads: an icon for what kind of thing it is, a word, and a live drawing.

## Test of success

- **Everything is reachable in its conventional place.** Every control of today's page sits where a Unity, Unreal or DAW user would look for it, and no chip or ad hoc overlay is left.
- **Play is the experience.** Play mode shows nothing but the scene.
- **Configuration is visible.** Selecting an entity shows every device it runs, with its kind, preset, settings and outputs, and the rack each belongs to. Breathing and the metronome read as what they are: a generator in a rack, and a generator on an input.
- **Modulation is visible.** Each property's bar shows what moves it and by how much.
- **A tap can be watched.** On a phone, a tap can be driven from the Inspector's pad and watched in the Devices, Graph or Timeline.

## Open questions

1. **Labels.** Should entities get a display label ("small circle") separate from their scene name ("small")? Recommended: yes, a `label` on the placement (finding 32.5). **Built as recommended (step 37).**
2. **Opening mode.** Should the installed app open in Play, and the site in Edit? Recommended: open in Play when installed, and in Edit otherwise. **Built as recommended (step 36).**
3. **Docking.** Are fixed docks with resizable splits enough, or should tabs be draggable between docks? Recommended: fixed docks first.
4. **Library racks.** Is a library rack's setting edited on this entity only (the definition's copy), or in the library for every entity that uses it? Recommended: this entity only. The rack's settings live in the entity's definition today, so that is the natural edit. **Built as recommended (step 39).**
