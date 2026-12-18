# Review: commit 1d2c30f "The patch view" (step 34)

## What I checked

- Read CLAUDE.md, the step 34 entry and the decisions in `docs/implementation-steps.md`, and `docs/review-findings.md`. I do not repeat findings that are already deferred there.
- Read the diff `0a360f0..1d2c30f` in full: `web/ui/patch-graph.ts`, `web/ui/patch-view.ts`, `test/patch-graph.test.ts`, `web/main.ts` and `web/index.html`.
- In an extracted tree, `npm run typecheck`, `npm test` (156 of 156 pass) and `npm run build` all pass.
- Ran `patchGraph` from scripts on these definitions:
  - the circle with both sources wired;
  - the small circle;
  - the ring, whose `life` node is a primitive group;
  - made-up definitions: a property named like a node prefix (`fill` / `fill.l` / `fill.l2`), a behaviour node named under the entity's (`g.mine` under `g`), a loop through `previous`, and nodes that read nodes defined later. The scripts are in `scripts/`.
- Drove the built page with Playwright (`vite preview` on port 5235, now stopped) on an emulated iPhone 13, iPhone 13 landscape and a 1280x800 desktop:
  - opened the view and turned on the metronome;
  - used Fit and opened the parts drawer;
  - pressed Escape;
  - timed rebuilds and the update work.
  - Screenshots are in `shots/`.
- Console: no page errors. The only warnings are the expected ones from the WebGPU fallback and swiftshader.

Measured on the circle:
- 34 boxes, 45 wires, 11 columns.
- The canvas is 1920 x 640 px. The SVG is about 3.5 KB, and the view adds about 200 DOM nodes.
- A rebuild (graph and DOM) takes about 2.3 ms (median) and 6 ms at most on desktop swiftshader.
- An update-equivalent (34 text writes, 45 class toggles, then a forced layout) takes about 0.3 ms.

## Findings

### High

**H1. Wires out of any group node are always lit, and the box shows the phase name instead of the value.**
- Where: `web/ui/patch-view.ts:193` and `:229`.
- Problem:
  - For a node box, `valueOf` returns `read.phase(name) ?? read.node(name)`. Every adsr, `states` and `group` node has a phase, so it returns a string.
  - `update` then lights the wire whenever the value is `!== undefined`, which is always.
  - At rest these wires all glow at full strength, though they carry 0: buildAndSpring and buildAndFade into radius and glow, pulse into burst, radius and glow, and mood into fill.h. The desktop screenshot shows `buildAndSpring adsr idle` with a bright wire into radius.
  - This breaks the view's main promise, stated in its hint: "a lit wire is carrying a value".
  - The box also hides the envelope's number, which is what the wire actually carries.
- Fix:
  - Light a wire from `read.node(from.name)`, the numeric output, every time.
  - Show the phase next to the number in group boxes, for example `adsr · release 0.42`.

**H2. On a phone, the Patch button is off screen and nothing shows it is there.**
- Where: `web/index.html:29` and `:110`.
- Problem:
  - At 390 px the toolbar is 462 px wide, and `#patchOpen` starts at x = 394. The button cannot be seen at all until the bar is scrolled sideways.
  - `scrollbar-width: none` removes the only hint that the bar scrolls.
  - The step entry says the toolbar scrolls "so the fifth button fits on a phone". The button does not fit; it is hidden. This makes 28.2 worse for the feature this step adds.
- Fix (any of these):
  - shorten the labels ("Inspect", "Behave", "Src") or use icons;
  - put Patch before Debug, which phone users rarely need;
  - add a fade mask on the right edge when `scrollWidth > clientWidth`.

**H3. On a phone you cannot drive the entity while watching its patch.**
- Where: `web/main.ts:252-254` and `:279-284`.
- Problem:
  - The view covers the canvas, so touching the circle is impossible.
  - Opening any sheet closes the view. That includes Sources, the only other way to make anything happen on a phone.
  - So the experiment that best explains "what's going on" cannot be done: tap the circle and watch tap → tapGate → pulse → radius light up. The owner has to set up the metronome first, then reopen the view, and cannot change it while watching.
  - F and J work only on a desktop keyboard.
- Fix (any of these), all of which keep the patch read-only:
  - Make the input and source boxes act like the entity. Pressing the `tap` or `press` box gives that input through `hand.set(selected, input, …)`, as the canvas touch does. A source box toggles its source.
  - Or offer a split mode: the scene in the top third, the patch below.

### Medium

**M1. Back-wire detection marks some forward wires as loops, and the layering then puts the box left of its input.**
- Where: `web/ui/patch-graph.ts:165-166` and `:188-189`.
- Problem:
  - A box's place is the position of its *first* part in evaluation order. A preset's first part can be evaluated before nodes it reads. For example, a `transition` starts with `t.previousInput`, a `previous` with no forward dependency.
  - Reproduced with `t: transition(input: "late2")`, where `late2` is defined after `t`. The wire `late2 → t` comes out as `back=true`. `t` lands in column 1 and `late2` in column 2, and the solid input is drawn dashed and backwards.
  - The circle happens not to trigger this, because `redness` reads `big`, which is evaluated first. Any entity that names its nodes in another order will.
  - Separately, any part with op `previous` makes its incoming wire `back`, even when the same box also reads that source directly. The dedupe at line 172 rescues only some cases.
- Fix:
  - Build the box-level graph from the forward reads only, leaving out reads through `previous`, and the property reads that the core already treats as one step late.
  - Mark as back only the wires that the core's own rules make loops: reads of properties, and reads through `previous` at box level.
  - Find cycles with an SCC pass over the box graph. Do not compare first-part positions.
  - Compute depth from a topological order of that box graph.
  - Add the reproduction as a test.

**M2. On a 390 px phone the view is either one fifth of the picture or unreadable.**
- Where: `web/ui/patch-view.ts:32-38` and `:180`.
- Problem:
  - The canvas is 1920 px wide, about 5 phone widths. At 100% the first screen shows only the sources and inputs, the least interesting columns.
  - Fit clamps at 35%. The canvas is then 672 px, still wider than the screen, with 4.2 px text and 45 x 15 px boxes. That is unreadable and too small to touch.
  - The Fit scale is computed only when drawn or clicked. It is not recomputed when the phone rotates.
- Fixes, which add up:
  - **(a) Place node boxes as late as possible.** Put each box just left of its nearest reader, not at its longest distance from the inputs. With the circle:
    - redness, buildAndSpring, buildAndFade and breath move from columns 2 and 3 to column 9, beside the properties;
    - big moves next to redness.
    - The longest wires shrink from 7–9 columns to 1–2.
    - This also answers the brief's example, "boxes far from what reads them".
  - **(b) Fold a named node's dotted children into one row.** The chain `flurry → flurry.extra → flurry.clamped` takes 3 columns for one add and one clamp. Drawing the children as a stacked sub-box, or as one box with an expander, would save 2 to 3 columns.
  - **(c) Start where the action is.** On opening, scroll the body to the first node column, or draw sources and inputs narrower (they are only a name and a value).
  - **(d) Raise the Fit floor.** Make it about 0.6, so the text stays at least 7 px, and let the user pan. Or make Fit "fit height" on a phone.
  - **(e) Recompute the scale on `resize`.**

**M3. Long wires cannot be followed. There is no way to trace one box's connections.**
- Where: `web/ui/patch-view.ts:140-151` and `:169-174`.
- Problem:
  - These wires run 7 to 9 columns, past and through other bands, often next to similar wires of the same colour:
    - input:loudness and input:charge into radius;
    - redness into fill.*;
    - breath into radius and glow;
    - tapGate into excitedTap.
  - Unlit wires are drawn at opacity 0.25 in grey (`#6a6f8a`), effectively about `#1f2028` on `#07070c`. They are nearly invisible, and the dashed loop `radius → big` is almost lost.
- Fix:
  - When a box is chosen, highlight its incoming and outgoing wires and their end boxes at full strength, and dim the rest. This is a small change in `update` and the click handler.
  - Raise unlit wires to an opacity of about 0.45.

**M4. The parts drawer is hard to read and hard to close on a phone.**
- Where: `web/ui/patch-view.ts:198-223` and `web/index.html:59`.
- Problem:
  - It has no close button. Closing it means tapping the same box again, and that box has often been covered by the drawer or scrolled away. In the mood.rhythm screenshot the box is no longer on screen.
  - Every row repeats the box's full prefix: `mood.rhythm.age 0`, 39 times.
  - Property boxes list `link 3 scale` and `radius.sum 3`. Link indices mean nothing to the user, and these rows are exactly where the link's scale could be shown (step 34's "Not yet" says wires do not show scale).
  - The drawer takes up to 38% of the height, and the graph behind it shrinks.
  - A rebuild while it is open (target change, rebuild) silently closes it.
- Fix:
  - add a close button;
  - remove the box's name from the start of each part id;
  - label the link parts as `from pulse × 28`, from `program.links[i]` and the link's scale;
  - keep `chosen` across rebuilds when the key still exists.

**M5. The link-to-group mapping relies on a copy of `instantiate`'s ordering.**
- Where: `web/ui/patch-graph.ts:107-126`.
- Problem:
  - `linkGroups` assumes the entity's links come first, then each assigned behaviour's links, in the definition's key order. This is true only because `instantiate` (`src/scene/entity.ts:213`) and `compose` do exactly that today.
  - It also calls `buildBehaviour` again on every draw.
  - If either function changes, the wires get the wrong colours, with no error.
- Fix:
  - Assert `linkGroups.length === patch.links.length`, at least in the test.
  - Better: have `assemble` and `compose` record each link's origin, or keep the built behaviours on `LiveEntity`, so the view reads the ownership instead of deriving it again.

**M6. In landscape, and with the header taking a fifth of a portrait screen, little room is left for the graph.**
- Where: `web/index.html:34-43` and `:119`.
- Problem:
  - In iPhone landscape the body is 200 px of 390. The toolbar, title row, legend and a two-line hint take 142 px.
  - In portrait they take 157 px of 844.
  - The canvas also has no bottom safe-area inset, so its last row sits under the home indicator.
- Fix:
  - Put the legend on the title row.
  - Collapse the hint into an "i" toggle, or show it only on the first opening.
  - Add `padding-bottom: env(safe-area-inset-bottom)` to `.patch-body`.

### Low

**L1. Touch targets and contrast.**
- Where: `web/index.html:39`, `:42`, `:49`, `:51`.
- Problem:
  - Fit is 41 x 30 px and × is 36 x 36 px, both below 44.
  - Band labels are drawn at opacity 0.45 on 11 px text, about 3.3:1.
  - Column headings are drawn at opacity 0.5, about 3.9:1.
  - These are the new view's share of 28.6.
- Fix:
  - use `min-height: 44px` on the header buttons;
  - put the opacity on the band's border only, not on its text.

**L2. A wired source that is off looks the same as one that is on and resting.**
- Where: `patch-view.ts:190`.
- Problem: both show `0.00`.
- Fix: show "off" in the source box, through a `sourceOn(name)` reader or by passing `state !== undefined`.

**L3. "Lit" means "not zero", not "active".**
- Where: `patch-view.ts:229`.
- Problem:
  - Values that rest above zero glow for good: mood.since 3.00, mood.lapsed 1, mood.beat 0.5, mood.swing 1, taps after any tap, and the loudness and charge sliders.
  - So the picture shows what is set, not what is happening now. For the owner's question, change is the better signal.
- Fix: light a wire while its value is changing (compare with the last frame's value), or fade the light out after a change.

**L4. Most of the redraw hooks never fire while the view is open.**
- Where: `web/main.ts` lines 107, 222 and 482, the calls to `showPatch()`.
- Problem:
  - Three paths call `showPatch()`: `rebuild`, `select` and the source target's `change`.
  - Each of them needs either a sheet, which closes the view, or a canvas touch, which the view blocks. So they are dead paths today.
  - The step entry says "Selecting another entity, rebuilding one, or rewiring a source redraws it", which suggests otherwise.
- Fix: keep the hooks for H3 and split modes, but say so in the entry, or drop them until something can trigger them while the view is open.

**L5. Each draw compiles the patch twice.**
- Where: `web/main.ts:269` and `patch-graph.ts:97`.
- Problem:
  - `showPatch` compiles the patch again to look up ops, and `patchGraph` compiles it once more.
  - `main.ts` already has `program` for the selected entity.
  - The cost is negligible (about 2 ms per draw), but the code repeats itself.
- Fix: have `PatchGraph` carry each part's op, or pass in `program`.

**L6. The update loop rewrites every value every frame.**
- Where: `patch-view.ts:226`.
- Problem:
  - It writes 34 `textContent` values and toggles 45 classes per active frame, even when the string has not changed. Each write is a DOM mutation and invalidates layout.
  - Measured at about 0.3 ms, so this is not urgent. It belongs with 28.10.
- Fix:
  - cache the last string and the last lit state, and write only what changed;
  - add `contain: strict` to `.patch-box`.

**L7. The layout is split across two files and partly done twice.**
- Where: `patch-graph.ts:216-221` and `patch-view.ts:53-86`.
- Problem:
  - The graph computes `row`, ranking by group times 1e6 plus place.
  - The view then stacks boxes into bands by group again, and uses `row` only to sort.
  - Band geometry, which needs pixels, is not tested.
- Fix: move all placement (columns, bands, rows) into one pure layout function in `patch-graph.ts`, or a new `patch-layout.ts`, that returns grid cells. Leave pixels to the view. This also makes M2(a) testable.

**L8. Names and comments.**
- `Box.what` is vague. `kindWhat` is awkward. A name like `about` or `type` would read better.
- `patch-graph.ts:12-14` says a loop is "a property, or `previous`". The code also counts evaluation order, as the step entry says. The comment should match.
- `main.ts:120` still says the sources feed only the selected entity. That is 33.L1, which is not new, but this step touched the lines around it.
- Every band, including breathing with its one box, spans all 8 node columns. The empty stretch hides how small the behaviour is. Size each band to its members' columns.

**L9. `main.ts` keeps growing.**
- Problem: the page grows by about 55 lines (now 534). The patch wiring needs:
  - the section;
  - the button;
  - open, close and redraw;
  - a reader built from `world`, `inputs` and `sources`.
- Fix: this fits an `attachPatchView(section, button, () => ({ selected, live, wired, reader }))` in `web/ui/`, which also moves the Escape handler there. This is 28.21 again.

### Not a problem (checked)

- **Grouping by the longest dotted prefix:**
  - property `fill.l` against node `fill`, or node `fill.l2`;
  - an own behaviour's `g.mine` under the entity's `g`;
  - `mood=excited` phase reads.
  - All of these land in the right box and group. A node cannot share a property's name, because `compose` rejects it.
- **The ring:**
  - `life` (a primitive `group`) is one box with its phase;
  - the colour inputs wire straight into the fill.* properties;
  - every part is in exactly one box.
- **Safe areas:** the view's top padding (52 px plus the inset) clears the 46 px toolbar. The drawer pads the bottom and right insets.
- **Escape:** it closes the view, and the toolbar's own Escape handler does not clash with it.

## Done well

- `patchGraph` is pure and tested, with useful invariants:
  - every compiled node is a part of exactly one box;
  - every forward wire runs left to right.
  - The ring and the made-up definitions all satisfied the first.
- Reading wires from the compiled program, including a group's phases and switches, rather than from the definition means the picture shows what actually runs.
- Taking the source's target out of the DOM (`target: string`) is a clean fix for 33.M2, and the view uses it straight away.
- The colour-per-group bands, and a box whose name, type and value sit on two lines, read well on a desktop. The bands, the legend and the parts drawer match the owner's choices.
- The cost is small: about 2 ms to rebuild, about 0.3 ms per frame to update, and a 3.5 KB SVG.
