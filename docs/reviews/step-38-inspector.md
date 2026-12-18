# Review: step 38, the Inspector (8c0e2dc)

A read-only review by a background agent after slice 3 of the editor plan. Its findings are collected in [../review-findings.md](../review-findings.md).

**Summary.** The bars and pads mostly work: segments stack correctly both ways, `fraction()` clamps values past the range, and pads let go on leaving (pointer capture), `pointercancel`, `blur` and a rebuild. The deferred `setDefinition` brings two bugs: an edit can land on the wrong entity, and a pad hold can be cut short.

## High

**38.H1 An edit to one entity's property lands on the next selected entity.** `web/ui/inspector.ts:168`, `web/main.ts:215,271`. The deferred call carries the old entity's whole definition, and `rebuild` applies it to whatever is selected when it fires. Type 200 in the circle's radius rest, then click "small circle" in the Hierarchy: the small circle gets the circle's whole definition. The same happens when pressing the small circle in the scene. `setPosition` targets `selected` too. Fix: pass the entity to `rebuild`. (**Fixed in step 39**, where the device chain uses the same path.)

## Medium

**38.M1 Editing a field and then holding a pad lets go of the pad.** Pressing the pad blurs the field, the deferred rebuild fires, and `showPanels` lets go of every pad and replaces it, while the user is still holding. Fix: keep pads held across a rebuild of the same entity, or flush the pending edit on blur.

**38.M2 After an edit, Tab to the next row loses focus to `<body>`.** Focus is restored by `aria-label`, and `<summary>` has none. Fix: a stable key per control (`data-focus="radius:max"`), or an `aria-label` on each summary.

## Low

- **38.L1** Chip text is rebuilt and assigned every frame for every link: about 1150 DOM mutations a second and a layout each frame while breathing. Fix: cache each chip's last text.
- **38.L2** A rest outside the range is accepted (rest 200, range 20–160): the rest mark is placed at 128% and clipped, and the segments vanish. Fix: refuse or clamp it.
- **38.L3** The row's accessible name includes "▸" and every chip, and changes every frame; groups are told apart only by colour; the chip's `title` is unreachable by touch. Fix: legend after the summary or `aria-label` on it; the group's name in the chip's label.
- **38.L4** Pads have no `aria-pressed`; with two fingers on a pad, lifting one lets go. Fix: `aria-pressed`, and count pointers.
