# The loop editor: a piano roll for a loop, after FL Studio

The owner, after step 144: "Sometimes when using the looper, my beats don't come out in sync with what I want them to. A quick editor to move the notes where I want them to be would be very helpful. And we should evolve this editor to incorporate different sounds or components to drive signals." Mockup: [mockups/loop-editor.html](mockups/loop-editor.html) (screenshot `mockups/loop-editor.png`).

Status: **the first stage built** (step 150, below; screenshot `mockups/loop-editor-built.png`); automation lanes are next.

## What goes wrong today

Asked, the owner said a loop comes out wrong in two ways:

1. **Hits land a bit early or late.** The adaptive grid (`web/sources/tempo.ts`, `alignAdaptive`) moves a tap onto its beat's grid only if the tap is close enough to a line. A tap further away than that is left as played, on purpose, so a deliberate push survives. A tap that was simply sloppy is left there too, and so is one that the grid snapped to the wrong line.
2. **The loop's length is off.** `close` rounds the length to the nearest whole beat from the loop's first act. A Loop button let go half a beat late gives a loop one beat too long, say 5 beats, and from then on the pattern slides against the bar.

Neither can be fixed today without recording the loop again. The editor fixes both after the fact, and it is the owner's tool for any loop they want to shape by hand.

## Decisions (the owner)

1. **A piano roll of a loop**, not a step sequencer. It opens a recorded loop: one row for each thing it plays (a stem: a shape or a sound), each hit a block on the grid. A hold is a long block whose end can be stretched; a tap is a short one. Quantize has a strength setting. You fix what you played, rather than program from nothing.
2. **It opens with a long press on a loop's ring** on the performance pad, as a sheet over the pad, with the scene live above it. The loop keeps playing, so every change is heard on the next pass.
3. **The next stage is automation lanes**, as in FL Studio's automation clips: a curve under the notes, as long as the loop, that drives a component's property or an entity's parameter as the loop plays.

## The editor (first stage)

The sheet, from top to bottom:

| Part | What it does |
|---|---|
| Header | the loop's name and colour (as on its ring), Undo, Done |
| Toolbar | **Snap**: 1/8, 1/16, 1/3 (eighth triplets), Auto (each beat's own grid, as recorded) or Off. **Quantize**: its strength from 0 to 100%. **Length**: the loop's length in beats, with − and +. **Ghosts**: shows where each hit was played |
| Ruler | beats and bars across the loop's length, and the loop's end as a handle. Dragged sideways, the ruler **slides** every hit together by a snap step |
| Rows | one a stem: its glyph and name in its colour, then its blocks. The playhead goes across |
| Strength lane | under the rows, a bar for each hit's strength, after FL's velocity lane; dragged up and down |

What a finger does:

- **Drag a block** sideways: it moves, snapped to the grid. Its changes of strength and its stop move with it. A faint ghost stays where it was played.
- **Drag a hold's right edge**: it lasts longer or shorter, snapped.
- **Tap a block**: it is chosen, and a small bar offers Delete, Duplicate (to the next free step) and its Trig (the conditions Mix already has: always, 1 of 2, every 4th ...).
- **Tap an empty step** in a row: a new tap there, at the row's last strength.
- **Quantize**: chosen blocks, or every block when none is chosen, are moved toward the snap grid by the strength. 100% puts them on it; 50% halfway, so the feel is kept.
- **Length**: − and + change it by a beat. Dragging the end handle changes it by a snap step. Hits past the new end are greyed rather than lost, until Done.
- **A sound's start** (a sound plays out once started) is a fixed short block. It moves, but it has no edge to stretch.

The desktop shows the same sheet, wider. The mouse wheel zooms the grid, and a drag across empty space chooses several blocks.

### How it is built

- **Pure edits** in `web/sources/edit.ts`, on a `Loop`, by mark (a hold's start, its changes and its stop share one mark, and its conditions are keyed by it): `moveMark`, `stretchMark`, `addTap`, `removeMark`, `duplicateMark`, `setStrength`, `quantize(loop, grid, strength, marks?)`, `setLength`, `slide`. Each one returns a new `Loop` whose acts are still in order of time. Mark numbers are kept, so trigs stay on their hits. Tested as data, as `loop.ts` is.
- **Applied live**: the ring's `LoopPlay` takes the edited loop through `reshape`, which lets go of holds that are no longer down and keeps the loop's place on the shared clock. The edited loop becomes the loop's `made`, so ½ and ×2 work from it afterwards.
- **Undo** inside the sheet is a stack of loops. Done keeps the result; closing the sheet any other way keeps it too, since every change was already heard. The pad's Undo after Done puts the loop back as it was before the sheet opened.
- **The long press** on a ring: 450 ms with the finger still (inside the drag threshold the ring already uses). A ring's tap, drag and drag-off stay as they are. In Mix, a chosen loop's tools gain **Edit**, which opens the same sheet.

**As built (step 150):** in `web/sources/edit.ts` (the edits, pure) and `web/ui/loop-editor.ts` (the sheet). Where it differs from the above:
- **Every playing loop is a row**, not one loop's stems: each zone loops on its own (`web/ui/looper.ts`), so a loop is mostly one stem, and lining a kick up with a snare means seeing both. Rows are drawn where they play on the shared clock. The loop whose ring was held is the row in hand: length, slide and strength act on it.
- **No ghosts**: a loop does not keep the times as played.
- Length changes by − and + a bar (loops are whole bars, step 147); what starts past a shortened end goes at once, with Undo, rather than greyed until Done. Dragging the end is not built.
- Slide is ◂ ▸ a snap step, moving the loop's origin; dragging the ruler is not built.
- Undo is the sheet's own; the pad's Undo after Done is not built. Closing applies nothing more: every change was applied as it was made.
- Quantize with nothing chosen acts on every hit of every loop.
- The first loop's first hit is now a bar's 1 (`ontoBar`), so the ruler starts where the person started.

**As built (step 153):** the owner found dragging hard on a phone, so ◂ ▸ **nudge** comes first: the selection (taps add and remove hits, Select all, Select none), or every hit of every loop when nothing or everything is selected; a whole loop nudged moves on the clock. A finger within 22 px of a hit takes it.

## Automation lanes (next stage)

Under the strength lane, **+ Lane** adds a curve as long as the loop. A lane:

- **drives one target**: a component's property (a glow's spread, a ring's radius) or an entity's parameter (energy, heat), picked from the same short searchable list the Inspector's links use (`docs/mockups/links.html`);
- **is drawn and shaped as a level lane already is** in the clip editor (`docs/mockups/lane-controls.html`): points, a curve type between them, the wand that suggests points from the notes above;
- **plays as a mapping** (`docs/mappings-plan.md`) whose input is the loop's position, in the mode *set*, so the scene's own links still work around it;
- **lives with the loop**: muted, faded and removed with it, halved and doubled with it.

This is where "different sounds or components drive signals" comes in. A loop then holds both *when* things are hit and *how* the scene moves between the hits.

## Open

- **Generators** (proposed, [mockups/generators.html](mockups/generators.html)): Roll and Echo made general, after an arpeggiator, so a loop can carry one as a row whose hits show dashed until printed.

- **Recording is now strict, and lengths are whole bars** (decided by the owner, built in step 147): every hit's start lands on its beat's grid, and a loop is fitted to whole bars. The editor is still for what strict snapping gets wrong (a hit on the wrong line) and for shaping a loop by hand.
- Loops are live only (`docs/loops-plan.md`). An edited loop is lost on reload like any other. Keeping loops in a kit would be its own step.
