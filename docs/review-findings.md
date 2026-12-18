# Review findings: the deferred fix

One review agent read each scene-plan step after it was built, for UI, UX, performance, coding practice and code quality. The full reports are in `reviews/`. This page collects their findings for one sweeping fix, which waits until the owner has tried the app.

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

## High

- **28.1** Every edit in the inspector or the behaviours panel rebuilds the panel, which loses focus and scroll. Fix: update the panel in place, and rebuild only when its structure changes.
- **32.2** A held F or J key gets stuck on the old entity when the selection changes: key up releases whatever is selected then. Fix: remember the entity each key went to, or release key holds in `select`.
- **31.1** Each shape's square shows as a black box on the page background. The renderer clears to transparent, and additive blending writes opaque black inside each square. This is the "strip at the bottom" step 31 noted, and it shows whenever the halo's square is smaller than the screen (a 660 px box on a desktop). Fix: one line, `alpha: false` on the renderer or an opaque clear colour.
- **36.H1** Landscape phones get the desktop layout: at 844 × 390 the scene view is 304 × 74 px. Fix: the phone layout also below 500 px high.

- **42.H1** A Graph pad lets go as soon as the finger drifts on a phone: the pads sit in a panning container, so a moving hold becomes a scroll. Fix: the Inspector pad's `touch-action: none` and `user-select: none`.


## Medium

**The editor's shell (step 36)**
- **36.M1** Dragged splits can make the scene zero wide and push the Inspector off screen. Fix: clamp each split against the window and the other split; re-clamp on resize.
- **36.M2** The scene is rendered every frame while the Graph covers it. Fix: skip drawing while the scene is hidden.
- **36.M3** Choosing an entity in the Hierarchy drops keyboard focus (28.1 again). Fix: update rows in place.
- **36.M4** The tabs have tab roles without tab behaviour; the phone tab bar is a disclosure. Fix: proper tabs on the desktop, `aria-expanded` on the phone, focus into and out of drawers.
- **36.M5** Switching the dock's tab rebuilds the Graph and loses the chosen box. Fix: rebuild on the Graph's showing alone.

**The Inspector (step 38)**
- **38.M1** Editing a field and then holding a pad lets go of the pad. Fix: keep pads held across a rebuild of the same entity.
- **38.M2** After an edit, Tab onto a row's summary loses focus to the page. Fix: restore focus by a stable key.

**The device chain (step 39)**
- **39.M1** An edit to an unassigned rack is never checked, and assigning it afterwards throws uncaught, leaving the switch on. Fix: catch in `assign` and put the switch back, or check against every offered rack.
- **39.M2** A refusal shows only as a red border and a `title`: invisible on a phone, not announced, and the bad value stays. Fix: a visible status line and the last good value back.
- **39.M3** An edit resets each frame's inner scroll. Fix: keep `.cards` scroll too.

**The Graph (step 42)**
- **42.M1** A source box shows and lights a source that drives another entity, and tapping it silently takes it. Fix: show it as elsewhere.
- **42.M2** Every rebuild scrolls the device chain to the Graph's chosen card. Fix: reveal only on a click.
- **42.M3** Switching a source from the keyboard loses focus and rebuilds every panel. Fix: update in place.
- **42.M4** On a phone the pads start off screen, and Fit does not fit. Fix: Fit on, inputs first, a shorter hint.

**The bottom dock (step 41)**
- **41.M1** The Project panel is drawn once from the scene's data and goes stale after a rack is assigned. Fix: build it from the running scene, and mark the selection.
- **41.M2** The Timeline canvas is missing from the accessibility tree. Fix: `role="img"` and a text summary.
- **41.M3** A phase's colour changes as the window scrolls. Fix: keep colours from first sight.
- **41.M4** On a phone the Timeline and Console share one cramped scroller. Fix: the Console as its own scroller, or a switch.
- **41.M5** The Timeline is clipped when the dock is small. Fix: let the lanes shrink.

**The transport (step 40)**
- **40.M1** The tempo field keeps a value the metronome was clamped away from. Fix: always rewrite it after a change.
- **40.M2** At 320 px "Play mode" wraps and overflows the top bar. Fix: `nowrap`, and a shorter bar below 360 px.
- **40.M3** The pause button has a changing name and `aria-pressed`, so it is announced wrongly. Fix: one pattern.

**The Hierarchy (step 37)**
- **37.M1** A child hidden through its parent still looks shown in the tree. Fix: dim rows under a hidden entity and say so.
- **37.M2** A template spawned by another template's route is missing from the tree. Fix: collect spawned templates transitively.

**The view and the sheet**
- **28.11, 28.12** The scene jumps when a drawer opens or the selection changes. Step 36 keeps the selection in view (30.1, 32.1 settled); easing the move is still open.

**Editing on a phone**
- **28.3** Touching the circle does not commit a half-typed field.
- **28.4** An invalid edit is shown only by a red border.
- **28.5** A rest outside its range is accepted silently.
- **28.6** Touch targets are below 44 px.
- **28.7** iOS zooms in on fields under 16 px.
- **30.2** The iOS decimal keypad has no minus key, so a position cannot be made negative.
- **30.3** A position has no bounds and no reset: an entity can be lost off screen.

**Selection and the second circle**
- **32.3** The sources follow the selection: selecting the small circle moves the metronome onto it, so the circle calms and the route stops. Fix: give each source its own target.
- **32.4** No mark on the canvas shows what is selected, and every touch that selects also taps.
- **32.5** The hint reads "touch the small": entities need a display label.
- **32.6** The small circle copies the circle's link sizes in pixels, so a pulse swells it by 78 % and steady taps hold it flat at its maximum. It also carries the unused `excitement` behaviour. Fix: scale its links, or give it its own.

**Sources (step 33)**
- **33.L1 to L5** Stale comments that say sources follow the selection; target options built once; the label "small"; the select is 29 px tall with a 14 px font; the hint reads backwards ("whichever is selected").

**The patch view (step 34)**
- **34.M1** Loops are found by comparing each box's first part in evaluation order, so some ordinary wires are drawn as loops (reproduced with a transition). Fix: a proper loop search over the box graph, with the reproduction as a test.
- **34.M2**, partly: step 42 places each box beside its nearest reader, turns the picture top to bottom on a phone, raises Fit's floor to 0.6 and refits on resize. Still open: fold chains such as flurry into one box; the phone picture is still about three screens wide (1202 px), to pan.
- **34.M5** Wire colours rely on copying the order `instantiate` and `compose` give links. Fix: `compose` records where each link came from.
- **34.M6** The header takes too much room in landscape, and the canvas has no bottom safe-area padding.

**Accessibility**
- **28.8** The canvas cannot be reached by keyboard or screen reader, and the F and J keys are only mentioned in Debug.

**The engine's checks and semantics**
- **29.1** An instance's events on its last step are dropped.
- **29.2** A recycled instance never announces `ended`.
- **29.3** Negative given values are floored at 0.
- **29.4** A route's carried value is not checked, though the comment says it is.
- **29.5** A route that is neither spawn nor give crashes.
- **29.6** `replaceEntity` does not re-check routes.
- **29.7** Given values ignore the input's declared range.
- **30.4** Positions are never checked: a missing position gives a TypeError, and NaN hides the entity.

**Code quality and performance**
- **28.9** The inspector and the hit test read an entity's state, not its surface.
- **28.10** The DOM is written every active frame, even when nothing shows it.
- **29.8** The ring's life is written in five places.
- **31.2** Overdraw: from one full-screen pass to five or six blended ones with four rings live. Fix: annulus geometry, or one instanced mesh for rings.
- **31.4** A bad shape name or a missing property throws in every frame. Fix: check shapes once, when the scene is set up.
- **31.5** Shapes are never removed, rebuilt or disposed. This is latent while entities never end.

## Low

**Automation (step 50)**
- **50.L1** A one-hop curve gave one point, not at 0 (fixed with 50.M1).
- **50.L2** Following a silent sound emptied the amount lane (fixed: it now says the sound is too quiet).
- **50.L3** Six full canvases are redrawn each playing frame; a playhead overlay would do.
- **50.L4** Level points can't be reached from the keyboard; the hidden list gives counts and ranges, not points; the fields lack units.
- **50.L5** A level snaps back to rest when its sound stops.

- **47.L1 to L9** Colliding numbered labels; one value per sound in the chain; Step does not move a sound; a missing target; a beat dragged past the playhead fires twice; releases hidden between two sounds; a failed play un-pauses; the list doesn't say what a sound drives; per-frame lookups.
- **48.L1 to L5** The playing state visual only; the landscape wake zone; double safe-area padding; no reduced motion; small code points.
- **46.L1 to L8** The cursor and playhead leave a zoomed view; Shift+Tab into the lanes; undo steps past the cap, and editing while recording; a wand race; a second finger on the record pad; no flush on close; full redraws; the lanes blocking the drawer's scroll.
- **45.L1 to L7** A misleading storage notice; IndexedDB's blocked and version handlers; small touch targets at 320 px; a status line that moves the list; a buffer leak on two deletes; drops outside the panel; no `role="img"`, the silent-switch hint, empty names, and duplicate imports.

- **42.L1 to L6** Long wires from inputs after late placement; Fit only on window resize; Escape closes the Graph past the parts drawer; the chosen state not exposed; pads with one pointer only; small code issues.
- **41.L1 to L8** Per-frame layout reads and allocation in the Timeline; ticks over labels; an unlabelled time axis on scene time; a rack change wipes the history; the Console keeps evicted rows under a filter; dock tabs without tab keys; the J and F hint hidden in Debug; a needless Graph rebuild and five copies of `el()`.
- **40.L2 to L5** The clock's label is not read; a typed tempo off the period field's step; each spinner click rebuilds the panels; the meter's step figure has no unit.
- **39.L1 to L6** Typed generator values ignore limits; a hidden rebuild resets the strip; four decimals hide true values; a cancelled scrub commits; tapping a name opens the phone keyboard; an orphaned doc comment on `Entry`.
- **38.L1 to L4** Chip text rewritten every frame; a rest outside the range breaks the bar; the row's accessible name includes every chip; pads have no `aria-pressed` and let go when one of two fingers lifts.
- **37.L1 to L3, L5** Per-frame allocations in the Hierarchy; touch targets under 44 px; the hidden eye nearly invisible; the template row's explanation reachable only by mouse.
- **36.L1 to L5** Moving the selection does not keep it in view; split handles not usable by keyboard; splits measured from the window, not the layout; Play's Edit button too faint and small; `#graph` names the Console's chart.

- **UX:**
  - 28.13 the toolbar's empty strip blocks touches;
  - 28.16 Escape applies a pending edit;
  - 28.18 the inspector can leave the circle red for good;
  - 28.19 the properties table is too wide;
  - 29.10 `ended` events crowd the debug log;
  - 29.20 rings start a frame late;
  - 31.3 the ring's glow is cut off at radius + 60, a faint square on OLED once 31.1 is fixed.
- **Practice:**
  - 28.14 the right and middle mouse buttons tap;
  - 28.15 `releaseAll` does not know about the gesture timers;
  - 28.17 the toolbar's toggle semantics;
  - 28.24 `replaceEntity` builds a State only to throw it away;
  - 29.14 `Routed` has no tag;
  - 29.15 `ended` can clash with an entity's own event;
  - 29.17 `pending` and `time` are memory outside State;
  - 29.19 the check order gives a misleading clash error;
  - 30.5 an instance spawned by an instance is placed at its parent;
  - 30.6 a cycle is reported against the wrong entity;
  - 31.6 entity and instance keys share one map;
  - 31.9 the ring's hue input range (0 to 360) is narrower than the hues it is given (up to about 449);
  - 32.8 the cast on `SCENE.entities[selected]`: keep a map of original definitions;
  - 32.9 the hit test picks the nearest centre, not the disc drawn on top;
  - 32.11 `inputs` and `given` go stale if a rebuild changes an entity's inputs;
  - 31.11 `shape` and `LiveTemplate.definition` put a renderer concern in the engine's types: record it as a decision, or move it to `web/`.
- **Performance:**
  - 28.23, 29.11, 29.12 and 30.7 allocations every step, and on idle frames;
  - 29.13 `possibleEvents` instantiates once per route;
  - 30.7 `place` runs every step even when nothing moved;
  - 31.7 the renderer allocates every frame and converts each colour every frame;
  - 32.10 the frame loop allocates per entity every frame, idle frames included;
  - 31.8 one material per mesh: a small hitch on each of the first rings.
- **Code quality:**
  - 28.21 main.ts is too large and mixes concerns;
  - 28.22 docs that disagree with gestures;
  - 29.16 stale docs about event times;
  - 30.8 placement state is split, and partly stale;
  - 30.9 `Template` repeats `Placement`;
  - 30.10 a stale doc on `stepScene`;
  - 30.11 a misplaced doc comment in the tests;
  - 30.12 `position` is declared after its use;
  - 31.10 a doc comment is on the wrong declaration;
  - 32.7 `select` and `rebuild` each reassign the same five variables;
  - 32.12 the debug panel shows nothing about the entities that aren't selected;
  - 34.L the patch view's small touch targets and faint band labels; a source that is off looks like one at 0; "lit" means not zero rather than changing; redraw hooks that cannot fire while it is open; two compiles per redraw; every value rewritten every frame; layout split between graph and view; `Box.what`; main.ts at 534 lines.
- **Tests:** 29.18, 30.13 and 32.13 list the gaps.

## Suggested order for the fix

0. The black box (31.1): one line, and the most visible fault.
1. The engine's semantics and checks (29.1 to 29.7, 30.4): small, tested, and nothing visible depends on how they are fixed.
2. The view and the sheet (28.11, 28.12, 30.1, 32.1), the stuck key (32.2) and the sources' target (32.3), then the panels' focus (28.1) and the toolbar (28.2): these are what the owner will notice first.
3. Editing on a phone (28.3 to 28.7, 30.2, 30.3) and accessibility (28.8).
4. Split main.ts (28.21) while fixing the per-frame DOM writes and allocations.
5. The lows, then the test gaps.
