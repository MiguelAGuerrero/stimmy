# The editor plan: a conventional scene editor

The editor grew one panel at a time: a toolbar of chips, a bottom sheet, a full-screen patch view. The owner asked to move to a traditional scene editor, adapting Unity's and Unreal's panels, with ideas from DAWs. This is the plan, with a static mockup to agree on before any code changes.

**Mockup:** [mockups/editor.html](mockups/editor.html). Open it with `#desktop`, `#phone-inspector`, `#phone-graph` or `#phone-play`. Screenshots:
- [desktop](mockups/editor-desktop.png)
- [phone, Inspector](mockups/editor-phone-inspector.png)
- [phone, Graph](mockups/editor-phone-graph.png)
- [phone, Play](mockups/editor-phone-play.png)

The mockup is not the app, and its values are invented.

## Decisions (the owner, after step 34)

| Decision | Chosen | Instead of |
|---|---|---|
| Screen | **Desktop docked panels, phone tabs**: Unity's layout on a wide screen. On a phone the same panels are tabs in a bottom tab bar, each opening over the scene | Phone-first; desktop only |
| Modes | **Edit and Play**: Play hides the editor for the full-screen experience. Edit shows the panels while the scene keeps running, as Unity's Inspector works during play. Pause and Step for debugging | Always editing |
| Behaviours, sources, routes | **Components in the Inspector**: a section per behaviour and per source, with Add Component; routes as event fields. The Behaviours and Sources panels go away | Separate panels, restyled |
| First step | **Plan and mockup** (this page) | Build the shell at once |
| Inspiration | Unity and Unreal for the panels; **DAWs** for transport, modulation, lanes and meters | |

## The layout

**Desktop:**
- **Top bar:** Edit/Play, then the transport (play, pause, step), the clock, the tempo, and a frame-time meter.
- **Left:** the Hierarchy.
- **Centre:** the Scene view, with the Graph as a second tab.
- **Right:** the Inspector.
- **Bottom dock:** tabs for Timeline, Console and Project.
- The splits between panels can be resized; a Layout menu can come later.

**Phone:**
- **Top bar:** Edit/Play and the transport, compact.
- **Below it:** the Scene view.
- **Bottom tab bar:** Hierarchy, Inspector, Graph, Timeline, Console.
- **Panels:** a tab opens its panel as a drawer over the lower half of the scene, which stays visible and touchable above it. The Graph opens full screen and flows top to bottom.

**Play mode:** only the scene, with a faint Edit button in a corner. This is the app as someone uses it to feel better.

## Each panel, and where it comes from

| Panel | From | What it holds | Replaces |
|---|---|---|---|
| **Top bar** | Unity's Play/Pause/Step; every DAW's transport, tempo and CPU meter | Edit/Play, transport, the scene clock, the metronome's tempo (with what it drives), frame time | The toolbar chips |
| **Hierarchy** | Unity's Hierarchy, Unreal's Outliner; a DAW's track list with level meters | The scene's tree: circle › small circle; a template's live instances under their spawner ("ring 2 of 4 live"). Per row: the shape, an activity meter, show/hide. Selecting a row selects in the scene and the reverse | The selected-name chip; touch-only selection |
| **Scene view** | Unity's Scene view, Unreal's Viewport | The scene, with a selection outline and a move gizmo. The camera keeps the selection in view. Touching an entity selects it; touch gestures and keys still tap and press | The full-page canvas |
| **Graph** (tab beside Scene) | Unreal's Blueprint editor, Unity's Shader Graph; the cables of a modular rack (VCV Rack, Bitwig's Grid) | The patch view of step 34, moved into a tab. On a phone it flows top to bottom. Touching a node shows its settings and live state | The full-screen patch overlay |
| **Inspector** | Unity's Inspector, Unreal's Details; Bitwig's modulation display | See below | The Inspector, Behaviours and Sources sheets |
| **Timeline** (bottom) | A DAW's automation lanes; Unity's Animation window and Profiler | The selected entity's properties as lanes over the last seconds, a lane of event markers (tap, excited, ring), and a lane for its mood | The debug panel's graph |
| **Console** (bottom) | Unity's Console, Unreal's Output Log | The event log, with who announced each event and what its routes did, filterable by entity | The debug panel's event list |
| **Project** (bottom) | Unity's Project panel, Unreal's Content Browser; a DAW's browser | The definitions: entities, templates (as prefabs), library behaviours and presets. Read-only at first | Nothing: not shown today |

The debug panel's remaining text (the nodes, links and timing) moves to a **Debug** section at the foot of the Inspector, folded by default, and to the Graph.

### The Inspector, top to bottom

1. **Header:** an enable box, the entity's name, its shape and its parent.
2. **Transform:** the position. On the desktop, dragging the gizmo in the Scene view edits it too.
3. **Properties:** one row per property, as a **modulation bar** (after Bitwig):
   - the range;
   - a mark at rest;
   - a coloured segment for what each modulator adds now (breathing in its colour, the circle's own links in theirs);
   - the value, with its number at the end.
   Touching a row opens its rest and range for editing. This shows at a glance what is moving a property and by how much, which is today's "unintuitive" gap. The numbers come from each link's contribution, which `State` already keeps.
4. **Inputs:** the sliders, with **pads** for tap and press (J and F on a keyboard). Pads let you drive an entity while you watch its Graph or Timeline.
5. **Components:** one collapsible section per behaviour, in its group colour, with an on/off switch (assign and unassign) and its settings.
   - A **source** is a component too: the metronome on the circle is a section on the circle, and its target is the entity it sits on.
   - A component's live state shows in its header, such as "excited" on Excitement.
6. **Events:** the routes this entity starts, as event fields: "excited tap → spawn ring", "excited → small circle.tap = 1". Read-only at first.
7. **Add Component:** the behaviours the definition offers that are not assigned, and the sources.

## Build slices

Each slice is the least that works, checked on a phone and a desktop, and reviewed as before.

1. **The shell.**
   - The docked layout on a desktop, the tab bar and drawer on a phone.
   - Edit/Play, and the scene view in its own panel.
   - The existing Inspector moves to the right, Debug to the Console tab, and the patch view to the Graph tab.
   - The toolbar chips and the sheet go.
2. **The Hierarchy.** The tree, two-way selection, show/hide, meters, and template instances under their spawner.
3. **The Inspector as components.**
   - Header, Transform, modulation bars, and pads.
   - Behaviours and sources as components, routes as event fields, and Add Component.
   - The Behaviours and Sources panels go.
4. **The transport.** Play, pause and step; the clock and tempo.
5. **The bottom dock.** Timeline lanes with event markers, the Console with filters, and the Project panel.
6. **The Graph in its tab.** Top-to-bottom on phones, nodes that select, and the step 34 review's fixes.

### The deferred findings

Many findings in [review-findings.md](review-findings.md) are about code these slices replace. Recommendation: fix those in the slice that replaces the code, and keep the sweep for the rest. For example:
- the toolbar overflow (28.2, 34.H2);
- the camera hiding the selection (30.1, 32.1);
- panels losing focus on every edit (28.1);
- the sources' display (33.M1);
- the patch view's driving and reading (34.H3, 34.M2 to 34.M4).

## Test of success

- **Everything is reachable in its conventional place.** Every control of today's page sits where a Unity or Unreal user would look for it, and no chip or ad hoc overlay is left.
- **Play is the experience.** Play mode shows nothing but the scene.
- **A tap can be watched.** On a phone, a tap can be driven from the Inspector's pad and watched in the Graph or the Timeline.
- **Modulation is visible.** Selecting an entity shows, in its Inspector, what modulates each property and by how much.

## Open questions

1. **Labels.** Should entities get a display label ("small circle") separate from their scene name ("small")? Recommended: yes, a `label` on the placement (finding 32.5).
2. **Opening mode.** Should the installed app open in Play, and the site in Edit? Recommended: open in Play when installed, and in Edit otherwise.
3. **Editing component settings.** Should a component's settings be editable in the Inspector, such as breathing's period? That changes the definition and rebuilds with `carryState`, as property edits do. Recommended: read-only in slice 3, editable in a later slice.
4. **Docking.** Are fixed docks with resizable splits enough, or should tabs be draggable between docks? Recommended: fixed docks first.
