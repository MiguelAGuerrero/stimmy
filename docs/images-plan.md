# Images

Pictures as material: smoke, cloud, ink, paper, thrown, coloured, blended and dissolved like any shape, for what would take a thousand shapes to draw. The mockup, with twelve scenes and why each needs an image, is `docs/mockups/images.html`.

## What an image is

- **Light and cover, no colour.** A picture says how much light falls at each point and how much it covers. The component's two colours, its light side and its dark side, do the rest, so one smoke serves every scene and its colours are values like any other.
- **Four versions a picture**, two by two in one sheet of 512 points, so a cloud of copies is not one picture again and again.
- **One texture of eight layers**, an image in each while it is drawn, so whatever a scene mixes is still drawn in one call.
- **Free to ship.** Ours are made by a script; any from outside needs a licence that lets the app publish it, checked at its source and kept in `web/render/images/CREDITS.md`.

## Steps

1. **One smoke scene, timed on a phone** (built, step 433). Smoke is large soft pictures laid over one another, so what it costs is pixels, which no emulated phone can tell.
2. Free packs: Kenney's Particle Pack as 19 images in Add, and five scenes made of them (built, step 435); eight of Unity's filmed fires, smokes and a cloud, which play, and four scenes of them (built, step 438). Next, CC0 too: Kenney's Smoke Particles and Splat Pack, whose site does not give files to a program, so a person has to fetch them.
3. Whole images: a sky or a paper behind a scene.
4. Fills: an image inside a shape's outline.
5. The rest of the mockup's 17, and thrown ones among the Emitters.
6. One's own pictures.

## As built (step 433)

The `image` kind has a size, a picture, a version, how far it has dissolved, how much it shows, and two colours. An emitter throws it as it throws any shape. Its shader is made only for a scene that has an image, and each file is asked for by the first scene that needs it; until it comes, what is made of it is not seen. `?fps=breath` opens a session at a scene with its frames a second over it. Since step 435 it is offered in Add, under Images.

## As built (step 438): films

- A film is an image whose sheet is its frames in rows: `FILMS` (`src/library/images.ts`) says how many across and down, how long it lasts, and whether it ends or goes round. Which image it is says all of this: nothing else in a scene does.
- `plays` is how far through it is, 0 to 1: a value like any other, so a formula runs it (`time / 2.1`), an age (`t`, for one thrown), a motion (`spins`) or a state. A state leaving takes it back: Blast's explosion is drawn in again.
- It is drawn between two of its frames, so 16 or 32 are enough to look smooth, at the cost of a second reading of the picture.
- Light and cover as the others: a fire's brightness is its light, so its heart takes one colour and its smoke the other.
- Images that come close together go to the graphics card at once (`sendTogether`, `web/render/images.ts`): each sending is of all eight layers.
- The app keeps an image once a scene has asked for it, no longer all of them from the first visit: with films they are 1.1 MB.

## As built (step 443): surfaces and fills

- **A surface** is an image with no seam (`SURFACES`, `src/library/images.ts`: stars, high cloud, pool light, marble, paper, foil, opal, and velvet since step 448): the component is a window on it, `repeat` its size, `slideX` and `slideY` where it is, so a sky drifts and a sea's light moves while the window stays.
- **Foil and opal give light back** by where it comes from: `shine`, a turn, run by a motion or a drag.
- **A fill is a surface clipped inside** the shape or the group drawn just before it: `clip: "inside"`, as any layer. A ring of petals is filled as one leaf of foil. Nothing new was needed for it.
- Four scenes, `web/scenes/surfaces.ts`: Moonrise, Ink, Tide, Gilt. They are in the mockup too; the rest of its 17 are not made.
- A shadow under each petal of a clipped ring took some ten times the drawing here; one disc's under the whole ring looks the same.
- An `image` of eight kinds at most is drawn at a time in one scene, surfaces included.

Ink's own images since (`web/render/images/ink.py`): a bloom is where ink has got to by a time, let loose at one point in paper that lets it through faster here than there (the shortest way to every point), so it feathers and dries darkest at its edge. A landscape is a surface one repeat high (`range`, `mountains` in `web/scenes/surfaces.ts`).
