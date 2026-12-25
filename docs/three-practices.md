# Drawing with three: what it recommends, and where the page stands

Checked in December 2026 against three r188 (21 December): its manual, API docs, migration guide and release notes, and its source where they say nothing. The page draws everything with three, on `WebGPURenderer` with shaders in TSL, on WebGPU or, where there is none, WebGL 2.

## In line

| three says | The page |
|---|---|
| Move to `WebGPURenderer` and TSL for shaders of one's own; no `ShaderMaterial`, no `onBeforeCompile`, no `EffectComposer` | Only TSL and node materials; effects end in a `RenderPipeline` (`web/render/effects.ts`) |
| `await renderer.init()` before drawing, if the loop is one's own `requestAnimationFrame` | So in `web/main.ts`, `web/session.ts`, `web/render/stills.ts` |
| Draw many alike as instances of one mesh | Every shape is a row of one instanced mesh (`web/render/draw.ts`) |
| Never resize a buffer: make room ahead, upload only what changed, dispose of the old one | Room doubles, `addUpdateRange` covers the rows drawn, the old geometry is disposed of |
| Draw only when something changes, for the battery | A scene at rest is not drawn |
| Cap the pixel ratio | At 2, and less where the device falls behind (`web/render/pace.ts`) |
| Compile shaders before they are needed (`compileAsync`) | The next scene of a session is (`ready`) |
| Recover from a lost device (`onDeviceLost`) | A new renderer on the same canvas, with nothing drawn until it is ready |
| Work in linear light, half floats between passes, sRGB at the end | So throughout; textures that hold numbers, not colours, have no colour space |
| No multisampling where it does nothing | Off: edges are softened in the shader |
| An opaque canvas unless it blends with the page (r185 changed how alpha is premultiplied) | `alpha: false`, cleared to black |

## Put right (step 435)

- **r188**, from r187. three advises the latest version for this renderer, which is still changing. Nothing in the migration guide's entry for r188 touches what the page uses.
- **No depth buffer** (`depth: false`). It is made unless refused, and no shape is tested against it: four bytes a pixel, about 5 MB on an iPhone 13.
- **Dithering** (`renderer.dithering`, new in r188). A glow fading into black has fewer steps on the screen than the eye can see between, so it showed as bands.
- **A lost GPU left the canvas black.** The editor went on drawing with the renderer that had lost it while another was made, which spoiled the canvas for the new one. It waits now (`drawable`, `web/main.ts`), as a session did.
- **The dulled scene behind a part** kept drawing with the renderer that was lost, after a phone dropped the GPU, if the scene had anything blended (`web/render/inset.ts`).
- **A still's meshes** are disposed of as each is done (`SceneDrawing.dispose`), as three asks; removing a mesh does not free it.

## Leaned on, though three does not promise it

Look at these first when three is upgraded; the first is held by `test/three.test.ts`.

- `BloomNode._getSeparableBlurMaterial` and `_highPassFilterMaterial`, private, so the glow can be blurred at half the pixels (`web/render/passes.ts`).
- `renderer.render` replaced for a moment by `ready`, to learn what each pass would draw. r188 rewrote `compileAsync`; its state is still taken as it is called, which is what this needs.
- `renderer.clear()` on WebGL clears only the last box drawn in, still so in r188, so pictures are emptied by drawing nothing on them (`web/render/layers.ts`).

## For what comes next

- **Many images** (`web/render/images.ts`). Each arrival uploads every layer again: nothing with two, 9 MB each time with seventeen. Wait for all of a scene's, then set `needsUpdate` once. `addLayerUpdate` uploads one layer alone, but the first renderer to draw clears the list for all, and the launcher's renderer and the page's may both be alive: the second would be missing layers. Use it only with a list kept for each renderer.
- r189 moves the progress callback of `compileAsync` into an options argument. The page passes none.
- Not taken up: three's compute shaders for particles. They pay on WebGPU, for far more particles than a scene here has, and the engine that moves them is meant to know nothing of drawing.

## Upgrading three

Read the migration guide's entry for each version between, `npm install three@latest @types/three@latest`, run the checks, then draw every scene in the old and the new on WebGL and WebGPU and compare the pixels (step 355 has the flags for WebGPU in a headless browser).
