# Review: e502c19 "Rendering per entity" (scene plan step 6, implementation step 31)

Checked on a copy of the commit (`review6/tree`) against its parent (`review6/parent`). In the copy, 150 tests pass, and the typecheck and build are clean. Both builds were served and driven with Playwright (iPhone 13, SwiftShader WebGL2) at rest, while held, and with the metronome on. I also took a 390x844 phone view and a 1280x800 desktop view. Screenshots are in `/tmp/claude-0/s/353230526697/scratchpad/review6/` (`new-sheet.png` and `old-sheet.png` are contact sheets; `new-wide-boost.png` has its contrast boosted).

## Findings, most severe first

1. **UI, high. `web/main.ts:31` together with `web/render/shapes.ts:36-45`. Each shape's square shows as a black box on the page background.**
   - What is wrong: `WebGPURenderer` defaults to `alpha: true`, and in three r187 that sets the clear colour to `(0,0,0,0)` (`Renderer.js:559-567`). The canvas is therefore transparent and lets the page's `#07070c` through. Before this commit the 8000 px plane was opaque everywhere. Now only the squares write alpha 1: additive blending gives `srcA*srcA + dstA`, which is 1. The halo's square (radius+250) and each ring's square become black rectangles on `#07070c`.
   - Measured:
     - At 1280x800, a sharp 660 px black square around the circle (`new-wide.png`; pixel (250,400) is `(7,7,12)` and (320,400) is `(0,0,0)`).
     - On a 390x844 phone at rest, a 90 CSS px band at the bottom and a band at the top (`new-tall.png`).
     - In the 664 px iPhone 13 view, a band 12 to 34 px tall at the bottom while the circle is held. It changes height as the radius shrinks, and it moves with breathing.
   - This is the "strip along the bottom after a sheet closed" noted in step 31. It is not a stray frame: it shows whenever the halo square is smaller than the screen.
   - Fix: create the renderer with `alpha: false`, or call `renderer.setClearColor(0x000000, 1)`. Either restores the old opaque black. Alternatively, set the page background to the clear colour.

2. **Performance, medium. `web/render/shapes.ts:67, 76-78, 92, 99`. Overdraw grew from one full-screen pass to several, all blended.**
   - What is wrong: the halo square is 2·(r+250), about 660 CSS px, which is wider than a phone and nearly as tall. Each live ring adds a blended square of up to 2·(80+120+60), about 520 CSS px. All of it is blended into three's half-float framebuffer target before the output pass.
   - Failure scenario: with 4 rings live at DPR 2 on a 390x844 phone, about 5 to 6 screen-sized blended passes run per frame, against one in the old shader. Most of those pixels are the squares' empty corners and the parts under the disc. Fill-rate and bandwidth are what limit low-end phone GPUs. The draw-call count is fine: 2 + live rings + output.
   - Fix: draw rings, and the halo too, on an annulus (`RingGeometry` from r−60 to r+60, rebuilt only when the radius bucket changes, or a ring mesh scaled per frame). An alternative is one mesh with every ring as instances. Either drops the corners and the covered middle.

3. **UI, low to medium. `web/render/shapes.ts:92, 99`. The ring glow is cut off at radius+60.**
   - What is wrong: at the square's edge the glow term is `0.35·e^-6 ≈ 8.7e-4` × alpha × fill (linear). In sRGB that is about 0.011, so up to about 3/255.
   - Failure scenario: once finding 1 is fixed, a newly spawned ring (alpha near 1, bright fill) shows a faint square outline on a black OLED screen in a dark room. The halo is fine: its tail at +250 is `e^-9.26 ≈ 1e-4`, about 0.3/255, so there is no visible clip.
   - Fix: extend the square to radius+90, or window the glow with `smoothstep(60, 45, away)` so it reaches 0 at the edge.

4. **Coding practice, medium. `web/render/draw.ts:17-25, 31-37`. A wrong shape name or a missing property breaks the frame loop on every frame.**
   - What is wrong: `kindOf` throws inside `sync`, which runs in `frame()` after `requestAnimationFrame(frame)` has already been queued. Because `shapes.set` is never reached, the same throw repeats on every frame.
   - Failure scenario: an entity definition names `shape: "dsic"`, or exposes `radius` but not `alpha`. Nothing draws, the console gets one error per frame forever, and the debug panel and timing stop updating.
   - Fix: check every entity and template once in `drawScene(stage, scene)`, or when the scene is created, and fail at load with one clear message.

5. **Coding practice, low to medium. `web/render/draw.ts:28-39`. Shapes are never removed, rebuilt or disposed.**
   - What is wrong: shapes are cached forever by key.
   - Failure scenarios:
     - An entity that leaves `scene.entities` stays on screen, frozen at its last values.
     - A `replaceEntity` with a definition that names a different shape keeps drawing the old shape.
     - A rebuild that changes `exposes` is never checked again.
     - Materials are never disposed.

   None of this happens today, because entities never end and the inspector does not change `shape`. Step 7, the second circle, and children ending with their parent will reach it.
   - Fix: store the kind or definition with each shape, and rebuild it when that differs. After each sync, remove objects whose key was not seen, and call `material.dispose()` on them.

6. **Coding practice, low. `web/render/draw.ts:47`. Entity and instance keys share one namespace.**
   - What is wrong: shapes live in one map, keyed by entity name or by `` `${name} ${i}` ``.
   - Failure scenario: an entity named `"ring 0"` would get the first ring instance's shape, or the reverse.
   - Fix: keep separate maps for entities and templates (template name → array by instance index).

7. **Performance, low. `web/render/draw.ts:42-53`, `web/render/shapes.ts:54-56`. Allocations every active frame.**
   - What is wrong, each active frame:
     - two `Object.entries` arrays;
     - `exposedValues` (a `map` plus `Object.fromEntries`) for every entity and every live instance;
     - a template-literal key and a map lookup for every pool slot, live or not;
     - a `forEach` closure;
     - `oklchToLinear` for every shape, with tuple arrays and the gamut binary search (up to 20 iterations).

     A ring's colour is fixed for its whole life, yet it is converted every frame.
   - Failure scenario: steady garbage on a 60 to 120 Hz loop. That means small but avoidable GC pauses on low-end phones.
   - Fix: build the key and shape lists once per template, read `state.values` through the surface's property list into a reused object, and convert the colour only when `l`, `c` or `h` changes.

8. **Performance, low. `web/render/shapes.ts:36-45`. One material per mesh.**
   - What I measured: no shader is compiled per mesh. Counting `linkProgram` calls gave 3 at load and 4 in total once rings had appeared, so the GLSL is shared.
   - What is wrong: each material still gets its own node-graph build on the CPU (three's `NodeManager.getForRender`) the first time it is visible, and its own uniform binding.
   - Failure scenario: the first time each of the 4 ring instances appears, a small CPU hitch on a phone. It grows with template size.
   - Fix: share one material per shape kind and feed it per-object values with `uniform(...).onObjectUpdate(({ object }) => ...)` (values kept in `mesh.userData`). Rings could also become an `InstancedMesh`.

9. **Coding practice, low. `web/entities/ring.ts` (inputs `h: { min: 0, max: 360 }`). The declared hue range is wrong.**
   - What is wrong: the circle's hue goes past 360: rest 258.2, plus up to 131 from the `redness` link, plus 60 from the mood, about 449. `colour.ts` says hue is "any number, read around the circle".
   - Failure scenario: anything that later clamps or slides inputs by their declared range, such as an inspector on a ring or input sampling, would turn a red excited ring blue-purple.
   - Fix: give `h` no range, or a wider one with a comment saying hue wraps.

10. **Code quality, low. `web/render/shapes.ts:32-34`. A doc comment is on the wrong declaration.**
    - What is wrong: "A mesh on a unit square, scaled and moved each frame; transparent, not depth tested" sits above `type ColourNode`, not above `function layer`. Editors show it on the type alias.
    - Fix: move the two type aliases above the comment.

11. **Code quality, low. `src/scene/entity.ts:114` and `src/scene/scene.ts:90`. A renderer concern entered the engine's types.**
    - What is wrong: `shape?: string` names a renderer concept in an engine type. `LiveTemplate.definition` was added only so the renderer can read that name. It is opaque and commented, but CLAUDE.md says no rendering knowledge goes in `src/`.
    - Failure scenario: a second renderer, such as audio, would need its own field next to it.
    - Fix: either accept it and record it in the scene plan as a decision, or map entity and template names to shapes in `web/scene.ts`, the page's own data.

## What is done well

- **The look matches the old shader where nothing else interferes.** Halo and rings are additive under the body, and the body is laid over them with its edge coverage as alpha. That is algebraically the old `mix(halo + ring, disc, inside)`. Three r187 blends in linear in its half-float framebuffer target and encodes sRGB in the output pass, so additive overlaps are not double-gamma'd. Side-by-side contact sheets match: rings pass under the disc, there is no seam where a ring crosses the body edge, and the glow lightening and edge are the same.
- **The TSL is correct for scaled meshes.** `positionWorld.xy` on a unit square scaled by 2·extent and moved gives CSS pixels directly. The halo's +250 is a well-chosen cut-off: its tail there is about 1e-4.
- **The surface discipline holds.** Shapes read only `exposedValues`, and the renderer checks that each property a shape draws is exposed. The hit test now uses the surface too. Ring colour travels by the `excited tap` carry into the ring's own inputs, so entities stay decoupled. Rings now keep the colour they were sent with, as intended.
- **The fixed 4-ring limit is gone,** along with about 60 lines of uniform plumbing in `main.ts`. `drawScene` is small, and the split is clear: `shapes.ts` says how a shape is drawn, `draw.ts` decides which shapes exist and when they are shown.
- **The basics are clean,** and `src/` gained only an opaque name. In the copy, 150 tests, typecheck and build all pass, and the console shows no errors from the page.
