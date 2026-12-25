# Images

Pictures as material: smoke, cloud, ink, paper, thrown, coloured, blended and dissolved like any shape, for what would take a thousand shapes to draw. The mockup, with twelve scenes and why each needs an image, is `docs/mockups/images.html`.

## What an image is

- **Light and cover, no colour.** A picture says how much light falls at each point and how much it covers. The component's two colours, its light side and its dark side, do the rest, so one smoke serves every scene and its colours are values like any other.
- **Four versions a picture**, two by two in one sheet of 512 points, so a cloud of copies is not one picture again and again.
- **One texture, a layer an image**, so whatever a scene mixes is still drawn in one call.
- **Ours to ship.** The pictures are made by a script of our own. Any brought in from outside needs a licence that lets the app publish it.

## Steps

1. **One smoke scene, timed on a phone** (built, step 432). Smoke is large soft pictures laid over one another, so what it costs is pixels, which no emulated phone can tell.
2. Whole images: a sky or a paper behind a scene.
3. Fills: an image inside a shape's outline.
4. The library: the mockup's 17 in Add, with thrown ones among the Emitters, each fetched when it is used.
5. One's own pictures.

## As built (step 432)

The `image` kind has a size, a picture, a version, how far it has dissolved, how much it shows, and two colours. An emitter throws it as it throws any shape. Its shader is made only for a scene that has an image, and each file is asked for by the first scene that needs it; until it comes, what is made of it is not seen. `?fps=breath` opens a session at a scene with its frames a second over it. It is not offered in Add yet.
