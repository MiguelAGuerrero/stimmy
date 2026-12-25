# Picture effects: transforming what was drawn

**Status: built: a scene's root and the kaleidoscope, scene Kaleidoscope (step 182); effects added to scenes of one's own, switched off, ordered and taken off in the focus bar (step 183); trails and bloom, scene Comets (step 184).** The rest is proposed. Mockup, live: `docs/mockups/effects.html`.

The owner: "a final stage in the rendering process where the output is then transformed … think a kaleidoscope. You can take a basic shape, a basic output, and then perform a final kaleidoscope effect. So this way we don't have to necessarily compute the components, you can just compute the result." And: "a post-processor on the scene means we can post-process any component. So let's lean into that architecture."

## Decided

1. **An effect takes a picture and gives a picture.** It sees pixels, never shapes. No copies, links or engine steps are made for what it adds.
2. **One mechanism at every level.** A component, a group, an entity and the whole scene each draw to a picture, so each can have effects.
3. **An effect belongs to what it is applied to**, and is saved with it. The scene is the outermost case.
4. **Live.** An effect's knobs are properties, moved by links, inputs and mappings like a radius.
5. **Touch ignores effects at first**: a touch acts on the shape where it really is. Later, for effects that only move pixels, a touch on a reflection counts as a touch on its source.

An arrangement and an effect can look alike. Use an arrangement when each copy must be a thing (chosen, coloured, moved or heard alone); an effect when only the look repeats.

## The model

**An effect kind** is data in the library, as a component kind is: what it says it does, and its properties with their types, rests and ranges. How it is drawn (its shader) is in `web/render/`, by the same name. The core never learns what an effect looks like.

**An effect in use** is one entry of an ordered list on what it transforms:

```ts
// On a component (what is nested in it included) or an entity
effects: {
  smear: { kind: "trails", properties: { length: { rest: 0.8 } } },
  mirror: { kind: "kaleidoscope", properties: { folds: { rest: 6 } } },
}
```

- Each knob is exposed as a property (`petals.mirror.angle`), so links, mappings and the Inspector's lanes need nothing new.
- The list runs top to bottom. **Order matters**: trails then kaleidoscope mirrors the trails; kaleidoscope then trails smears the mirrored picture.
- An effect with a place (a kaleidoscope's centre) is placed in the frame of what carries it, so it follows when that moves.
- It is a list, not a component others nest in: nested, turning the kaleidoscope would also turn the shapes in it.
- On a group, the list goes on its `path` component (`docs/path-plan.md`), so all its copies are one picture.

**The scene's root.** A scene is a flat list of entities today, with no properties of its own. It gains an optional `root`: an entity with parameters, feeds, nodes and effects, and no components. It steps with the others and hears the scene's inputs like them. Its effects transform the finished picture.

**As built (step 182).** Two things are simpler than planned:

- **The root is one of the scene's entities, named** (`root: "scene"` in the scene's data), not a separate thing. So it steps, listens, takes links and mappings, is saved and shows in the Hierarchy and the Inspector with nothing new. It may have no components, parent or repeat, and for now only a root may have effects (`checkRoot`, `src/scene/scene.ts`).
- **`effects` is a record by name**, in order, as `components` is, so an effect's name is its knobs' prefix and cannot be used twice.

A hand's tap or hold on any entity reaches the root too (`signalsNow`, `web/main.ts`): it stands for the whole scene.

## Drawing

Today every shape is one instance of one mesh, drawn in one call straight to the screen (`web/render/draw.ts`), ordered by layer across all entities.

- **No effects: nothing changes.** The same one call, at no extra cost.
- **Effects on the root:** the same call into a picture off screen, then one pass or more per effect, then the screen.
- **Effects inside the scene:** the carrier's shapes are drawn into a picture of their own, clear where nothing is drawn, transformed, then placed as **one item** at the carrier's layer. Nothing outside can sit between its parts, as with a group in Photoshop or a filter in CSS. The shapes before and after it become separate calls.
  - **As built (step 240):** components, groups and paths are drawn as pictures of their own where they are blended or faded (`docs/layers-plan.md`); effects on part of a scene can be done to those, and are not yet.

Rules this needs:

- **Colour.** Pictures between passes are linear and may go above 1 (half float), with premultiplied alpha as the shapes already are; converted to the screen's colours once, at the end. Bloom needs the light above 1.
- **Mix.** Every effect has `mix`, 0 to 1. At 0 its pass is skipped.
- **Beyond the edge** of the picture is black. A kaleidoscope on a tall phone can reach there; if it shows, draw with a margin.
- **Trails and rest.** Trails remember the last picture. They fade by scene time, not by frame, so 60 and 120 Hz look the same and a paused scene does not fade. The page rests when the scene is settled (`isSceneSettled`); it must stay awake until the trails have faded.
- **Memory is lost** when an effect is not done for a picture, a scene change or a lost GPU: trails start again, clear.

**As built (step 182, `web/render/effects.ts`).** With no effect to do, the same single draw as before. Otherwise the scene goes to a half-float picture, and each effect reads one of two pictures and draws the other, the last through three's `RenderPipeline`, which converts to the screen's colours. In WebGL, one, two and three passes that change nothing give the plain picture to the pixel. Beyond the picture's edge is black, with no margin yet.

**As built (step 184), trails and bloom.**

- **A kind may remember** (`kept` in `DRAWN`): a pass of its own, drawn from its last picture, before the pass that shows it. What it remembers is kept by the effect's name, so another effect coming or going leaves it. It starts clear when the effect was off, hidden or at mix 0, and when the view or its size changes.
- **Trails** keep the brighter of now and the last, faded by `0.5 ^ (dt / length)`. Paused (`dt` 0) they are shown and not remembered, so a shape dragged meanwhile leaves no smear.
- **The page stays awake** while a trail could still be seen (`Picture.fading`): only the picture is drawn again, the engine rests.
- **Bloom** is three's `BloomNode`, five blurs from half a pixel a point down, each reaching half as far in pixels as three's (step 204), so it is as wide on any screen.
- **Order**: trails and a still kaleidoscope give one picture either way round; it matters once the kaleidoscope turns or the trails drift.
- A trail is one stamp a frame: a fast shape on a phone that cannot keep 60 a second shows as beads.

## Cost

Each pass costs by the pixels it covers, whatever the scene holds. **As built** (step 209): it covers only where something may be lit.

- One on a group is cheap; one on **each** copy would be a picture per copy, so it is refused: a repeated placement or an arrangement carries effects as a whole.
- Blurs run at half size or smaller.
- The page is drawn at up to 2 pixels a point (`MAX_PIXEL_RATIO`). **As built** (step 204): where a device cannot keep up, the whole picture is drawn at 75% or 50% of that (`web/render/pace.ts`).
- To be measured on a phone before step 3. `npm run bench` times the processor's side only, so it will not show this.

## The first three

One of each family, chosen because they combine.

| Kind | Knobs | How |
|---|---|---|
| **Kaleidoscope** | folds (2 to 16, whole), angle, centre x and y, zoom, mix | Turns each pixel's angle back into one mirrored wedge. Ours, a few lines |
| **Trails** | length (seconds to half), drift (outward or inward, by time), mix | The last picture, faded, under this one. Ours: three's `AfterImageNode` fades by frame, not by time |
| **Bloom** | amount, spread, only above (threshold), mix | three's `BloomNode` |

three 0.187 also ships `RenderPipeline`, which chains passes; step 1 tries it before writing our own.

Folds are whole numbers: between them the pattern has a seam. Link the angle, the zoom or the mix, and let folds step.

A kaleidoscope repeats **one wedge** of the picture, and what lies outside the wedge is not seen (clear in the mockup: of five petals, two or three show). Turning its angle sweeps the wedge over the scene, so shapes come and go; that is much of its appeal, and the reason to link the angle first. So a scene made for one wants shapes all the way round: with five on one side, the wedge was often empty.

**As built (step 182).** The half wedge that is repeated is shown in its own place, clockwise from the angle, so a shape in it is still under the finger.

Later: mirror, tile, swirl, lens, hue shift, grade, colour fringing, grain, halftone. A **ripple from the finger** needs a touch's x and y as inputs, which do not exist yet (`docs/visuals-gaps.md`, point 5).

## In the editor

- The focus bar (`web/ui/focus.ts`) shows effects as chips after a thing's steps; ＋ offers them. One opened shows its knobs, on and off, order and ✕, as a step does.
- With nothing chosen, the bar shows the **scene's** effects.
- **Edit shows the scene plain**, since touches land on the real shapes, with an eye button to see the effects. Play always shows them. *Built (step 182): the button in the scene's corner is the root's eye in the Hierarchy; the root is chosen by its chip in the focus bar, and its knobs are lanes in the Scene drawer.*
- *Built (step 183), before trails and bloom, so it is tried on one's own shapes first: ＋ Effect in the focus bar goes to the whole scene; ＋ kaleidoscope adds one and opens it, with its knobs, on and off, order (◂ ▸, from two) and a bin. An effect arrives played, not only set: "hold turns it" and "tap zooms it" are links, a chip each (`USUAL_LINKS`, `web/ui/effect-edits.ts`). Choosing the whole scene shows the effects; choosing a shape hides them again, unless the eye was used.*
- **Name.** The performance pad's Mix already has "Effects" (Roll and Echo, `web/sources/fx.ts`), which act on what you do. These are **Picture effects** in full, and "effects" only where a picture is plainly meant.

## Steps

1. **Built (step 182).** **The root and the kaleidoscope.** `root` in a scene, effect kinds in the registry, properties exposed, one pass, one study scene: a hold turns it, a tap zooms it. *Test: with no effects, the picture is the same as today's; the knobs move by a link.*
2. **Built (step 184).** **Trails and bloom, and a stack**: order, on and off, mix, trails kept awake until they fade. *Test: the two orders of trails and kaleidoscope differ; pausing keeps the trails.*
3. **Built (step 250), as layers** (`docs/layers-plan.md`): an effect in the list acts on what is beneath it, clipped or masked on that alone. **Effects inside the scene**: entity, group, component. *Test: a kaleidoscope on the petals leaves the circle clean.*
4. **Built for the whole scene (step 183).** **The editor**: chips, knobs, reorder, the eye.
5. **Touching a reflection** acts on its source, for effects that only move pixels.

## Open

- Whether the performance pad can play picture effects (a momentary kaleidoscope, like Roll). Knobs being properties, a mapping already reaches them; a pad control would be a surface for it.
- Effects saved as library entries, with dice and mutate, as compositions are (`docs/components-plan.md`).

## The camera

**As built, step 462.** `contour` takes the picture as a map, its brightness the height: what is above `level` is one body with one edge, and lines run round it, so lights near each other join. One pass (`docs/mingling.md`).

**As built, step 352.** A `camera` is an effect of the root that is not done to the picture: it is where the scene is seen from (`view` on its kind, `web/render/view.ts`). Its knobs, across, down, zoom, turn and mix, are properties like any other, so motions, states and mappings move them. A scene has one, and it has no place in the order.

- **What is at a place in the scene moves with it**, a kaleidoscope's centre included. Trails, on the scene or on a layer, are carried with the view (`seeFrom` in `web/render/passes.ts`), so what stands still leaves none as the camera moves.
- **A touch lands on what is seen under it**, turned views included. A touch is measured in the view it began in, so a finger held still while the view moves is no drag.
- **Focus is a motion**, `goesToTouch`: it goes to what is touched and home once left alone (`quiet`), with `amount` for the zoom. It is offered for anything that has a place, so a moth can go to the flower touched. What a touch finds is `web/found.ts`: the shape, or as much of what holds it as fits a nearer view; what is larger is behind everything, and sends the camera home.
- **Seen in Play**, and in Edit while the root's effects show, within the canvas's edge, which stays. With Reduce Motion the view is still.
- **Not built:** depth (far things moving less than near ones), an edge the view keeps within, a camera that follows something as it moves (it goes to where that was when touched).
