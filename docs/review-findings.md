# Review findings: the deferred fix

One review agent read each scene-plan step after it was built, for UI, UX, performance, coding practice and code quality. The full reports are in `reviews/`. This page collected their findings for one sweeping fix. The owner asked for it after step 51 so the app could be played with; it is step 52, and what it left is under "Still open".

**From step 50 on, the owner's rule:** each new review's Highs and Mediums are fixed as it lands, then the deferred Highs and Mediums of the sounds (steps 45 to 48). The Lows, and the older editor backlog (steps 28 to 42), stay listed here for the sweeping fix. What has been fixed moves to "Already settled".

References are `step.finding`, for example `28.1` is finding 1 of `reviews/step-28-editor-ui.md`. File and line numbers are as of the reviewed commit.

| Step | Commit | Report |
|---|---|---|
| 28, the editor UI | fd8e387 | `reviews/step-28-editor-ui.md` |
| 29, routes | 5e7d935 | `reviews/step-29-routes.md` |
| 30, positions | c67e863 | `reviews/step-30-positions.md` |
| 31, rendering per entity | e502c19 | `reviews/step-31-rendering.md` |
| 32, the second circle | 6d1addf | `reviews/step-32-second-circle.md` |
| 33, sources wired to one entity | 0a360f0 | `reviews/step-33-sources.md` |
| 34, the patch view | 1d2c30f | `reviews/step-34-patch-view.md` |
| 36, the shell | 836d6ce | `reviews/step-36-shell.md` |
| 37, the Hierarchy | d3b235d | `reviews/step-37-hierarchy.md` |
| 38, the Inspector | 8c0e2dc | `reviews/step-38-inspector.md` |
| 39, the device chain | 8628edf | `reviews/step-39-device-chain.md` |
| 40, the transport | 6a91bdc | `reviews/step-40-transport.md` |
| 41, the bottom dock | dc03086 | `reviews/step-41-bottom-dock.md` |
| 42, the Graph | 25ad4a0 | `reviews/step-42-graph.md` |
| 45, the Sounds panel | 8d18d60 | `reviews/step-45-sounds.md` |
| 46, the clip editor | bad128a | `reviews/step-46-clip-editor.md` |
| 47, a sound drives an entity | 0ce3653 | `reviews/step-47-sound-drives.md` |
| 48, the soundboard | 387d480 | `reviews/step-48-soundboard.md` |
| 50, automation | d757348 | `reviews/step-50-automation.md` |

Every finding below is named by its step and number; the reports hold the detail.

## Already settled by later steps

- **The Highs of steps 45 to 48**, fixed in one pass at the owner's request, before slice 6 (step 49):
  - **45.H1:** decoded audio is cut to the sound's length, and only the 3 sounds used last are kept, none after the page is put away;
  - **45.H2:** a sound deleted while it decodes does not play;
  - **46.H1:** choosing another sound while recording ends the recording, without recursion;
  - **46.H2:** the recording ends however its sound stops, keeping a held press up to the last moment heard;
  - **46.H3:** N held while recording ends its hold on key up, or when the lanes lose focus;
  - **46.H4:** times are clamped after rounding, so marks reach a sound's end and stay inside; a recording is checked before it is kept;
  - **47.H1:** a play from partway gives nothing marked before its start;
  - **48.H1:** the soundboard counts its room from its content width with gaps, and keeps a place for "+N";
  - **48.M1**, with it: the board is measured and woken on entering Play.
- **The Mediums of steps 45 to 48 and 50**, fixed as the owner's rule asks (step 51):
  - **45.M1:** Import and the example wait while an import asks its question;
  - **45.M2:** the playhead runs again after choosing the playing sound or returning to the tab;
  - **45.M3:** rows are kept by sound and changed in place; Undo after a delete takes focus, and stays while it has it;
  - **45.M4:** writes settle when their transaction commits; a failed one says the device's storage may be full;
  - **45.M5:** the audio context is made and resumed inside the tap (Import, ▶), which also wakes an `"interrupted"` one;
  - **45.M6:** the wand counts the time before the start as silence;
  - **46.M1:** the detail is refreshed in place while its mark or point stays chosen; Delete gives focus back to the lanes;
  - **46.M2:** an emptied or unreadable field changes nothing and shows the value again;
  - **46.M3:** the status line's Undo is bound to its sound, and says so if another is shown;
  - **46.M4:** a newly chosen mark's or point's detail is scrolled into view;
  - **46.M5:** the lanes are `role="application"`, described as a clip editor;
  - **47.M1:** a sound starting or ending changes the on/off in place; panels are rebuilt only when names, targets or words change;
  - **47.M2:** a sound's generators are keyed by its id, not its name;
  - **48.M2:** pads are kept by sound and changed in place; ■ gives focus back to its pad; a resize that keeps the size does nothing;
  - **48.M3:** repeated names are numbered ("knocks 2"), and a pad's name shrinks to fit;
  - **50.M1:** the follower's last point is at the sound's end, not a hop past it;
  - **50.M2:** the follower and the wand find the peak with a loop, so a long sound doesn't overflow the stack;
  - **50.M3:** a stroke lets go of the chosen point;
  - **50.M4:** a change of levels refreshes the chain and the Inspector;
  - **50.M5:** a point is picked up only within 9 px of its dot, and a sideways drag from a point in a crowded line redraws it;
  - **50.M6:** the lane names are a scroll gutter (`touch-action: pan-y`) beside the lanes.

- **28.2** and **34.H2**, the toolbar overflowing a phone: step 36 replaced the toolbar with the editor's shell.
- **30.1** and **32.1**, the selection hidden under a panel: step 36 centres the scene in the part no drawer covers, and moves it so the selection stays in view.
- **38.H1**, an edit landing on the next selected entity: fixed in step 39, which makes `rebuild` and moves name their entity.
- **33.M1** and **33.L2 to L5**, about the Sources panel: step 39 replaces it with generators in the device chain, and the Inspector names each beside its input ("tap ← metronome on").
- **37.L4**, the label shown only in the top bar: step 38 shows it in the Inspector and the Racks panel.
- **28.1**, partly: step 38's Inspector keeps focus, open rows and scroll across a rebuild. The racks panel and the Hierarchy (36.M3) still lose it.
- **32.5**, entities need a display label: step 37 adds `label` to placements and templates ("small circle").
- **34.H1**, wires from nodes with phases always lit: fixed ahead of the sweep, at the owner's request. Wires light from the number; the box shows the phase beside it.
- **33.M2**, the source's target kept only in its `<select>`: step 34 keeps it as data.
- **32.3**, the sources following the selection: step 33 wires each source to an entity chosen in its panel.
- **31.1**, the black box around each shape: fixed ahead of the sweep, at the owner's request. The renderer is opaque and clears to black, as the old full-screen shader was.
- **29.9**, the shader's four fixed ring slots: step 31 removed the shader. Each instance has its own mesh.
- **28.20**, "circle" hard-coded next to `selected`: step 32 made the page act on the selected entity.
- **28.22**, partly: `onTouch` is now used, to select. The doc mismatch it names still stands.

- **34.H3**, **34.M3** and **34.M4**, the Graph: step 42 lets tap and press be held from their boxes and a source box switch its source; a chosen box lights its wires and dims the rest, unlit wires are brighter; the parts drawer has a close button, short part names, links named "from pulse × 28", and stays open across a rebuild.
- **40.L1**, screenshots committed to the repo root: removed in step 41, and `/*.png` ignored.
- **36.L5**, `#graph` naming the Console's chart: step 41 removed that chart; the Timeline replaces it.

- **The sweeping fix (step 52)**, in five parts worked side by side and merged:
  - **The shell, Hierarchy, Inspector and device chain:** 28.1 (the Hierarchy and chain keep focus and scroll), 28.3 to 28.7, 28.14, 28.15, 30.2, 30.3, 32.2, 32.4 (the selection mark; selecting without tapping waits on the press question), 32.6, 36.H1, 36.M1 to M4, 36.L2, 36.L4, 37.M1, 37.M2, 37.L1 to L3, 37.L5, 38.M1, 38.M2, 38.L4, 39.M1 to M3, 39.L1 to L5. 39.L6 no longer applies.
  - **The engine:** 29.1 to 29.7, 29.11 to 29.15, 29.18 (the scene read back from JSON steps the same), 29.19, 30.4, 30.6, 30.7, 30.11, 28.24, 34.M5. Recorded as decisions in `scene-plan.md`: 29.17 (decision 17: the scene's clock and pool bookkeeping sit outside State) and 31.11 (decision 18: `shape` is a name the engine never reads). 30.5 is kept as designed, with a test.
  - **The Graph:** 42.H1, 42.M1 to M4, 42.L2 to L6, 36.M5, 34.M1, 34.M6, 34.L1, 34.L2, 34.L4 to L6, 34.L8. 34.L3 stays as the owner settled it in 34.H1.
  - **The dock and transport:** 40.M1 to M3, 40.L2 to L5, 41.M1 to M5, 41.L1 to L8 (41.L6 with 36.M4).
  - **The sounds' Lows:** 45.L1 to L7, 46.L1 to L8, 47.L1 to L9 (47.L6 documented as intended; 47.L8 without the Graph), 48.L1 to L5, 50.L3 to L5. 50.L1 and L2 were fixed in step 51.

## Still open

**For the owner to decide**
- **Tap and hold (raised by the owner), with 32.4's selecting without tapping:** `interaction-plan.md`, "when one press could mean two things".
- **34.M2** Fold chains such as flurry into one box in the Graph. It changes what a box is.
- **42.L1** Which wire in the Graph should be long: from `note` to the late envelopes, or the gate's.

**The scene view**
- **28.8** The canvas can't be reached by keyboard or screen reader (F and J work, and are now shown beside the pads).
- **28.11, 28.12, 36.L1** The scene jumps when a drawer opens or the selection changes; easing the move is open.
- **32.9** The hit test picks the nearest centre, not the disc drawn on top.

**Rendering (step 31)**
- **31.2** Overdraw: five or six blended passes with four rings live.
- **31.3** The ring's glow is cut off at radius + 60.
- **31.4** A bad shape name or missing property throws every frame; check once when the scene is set up.
- **31.5** Shapes are never removed or disposed (latent while entities never end).
- **31.6 to 31.9** One map for entity and instance keys; per-frame allocation and colour conversion; one material per mesh; the ring's hue range.

**Code quality and performance**
- **28.9** The Inspector and the hit test read an entity's state, not its surface.
- **28.10, 28.23, 32.10** The page allocates and writes the DOM on frames where nothing shows it changing.
- **28.21, 34.L9, 32.7** `main.ts` is too large and mixes concerns: the Graph's wiring, the selection's five variables.
- **28.22** Docs that disagree with gestures.
- **29.8** The ring's life is written in five places.
- **29.10, 29.20** `ended` events crowd the debug log; rings start a frame late.
- **32.8** The cast on `SCENE.entities[selected]` (now also for the position's Reset): keep a map of the originals.
- **32.11 to 32.13** Stale `inputs` and `given` after a rebuild changes inputs; the debug panel shows only the selection; the test gaps listed.
- **34.L7** Placement in the Graph as one pure layout function.
- **36.L3** Splits are measured from the window, not the layout.
- **38.L1 to L3** Chip text rewritten every frame; a bar past the range; a row's accessible name includes every chip.
- **45.L2** IndexedDB's blocked and version handlers are written but not provoked in a browser.

**From step 28, to check again:** 28.13, 28.16 to 28.19 describe the toolbar and the sheet that step 36 replaced; each needs checking against the editor's shell before it is fixed or closed.
