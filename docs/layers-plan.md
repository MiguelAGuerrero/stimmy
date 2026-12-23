# Layers and blend modes (plan)

Steps 1 to 3 are built (step 240); the live mockup is `docs/mockups/layers.html`.

The owner: "we should have a robust layering system, so composition and blending techniques can be applied, like contrast, exclusion, like the stuff you would see in digital drawing software or any photo editing software … and how do we incorporate that with the current component hierarchy."

**As built**

- **Order** is `EntityDefinition.order`, the names of an entity's components and groups, back to front; without it, the order they are written in, and what it does not name is in front. `layersOf` (`src/scene/layers.ts`) makes the tree. A component listed before the one it is nested in is drawn behind it. The kinds' `layer` is gone.
- **Opacity** is a property of every component's place (`PLACE`), so links, mappings and copies need nothing new. **Blend** is a plain field, `blend`, on a component, on a shape a group holds, and on a path (`path.blend`). A nested path that is faded or blended gets a pivot on each copy, so each is one picture. Groups of copies laid over a shape (`over`) take an opacity, no blend.
- **Drawing** (`web/render/draw.ts`, `layers.ts`, `blends.ts`): the shapes stay one mesh. A scene with nothing to read beneath it is that one mesh in one call, straight to the screen; otherwise the mesh is drawn in runs, with pictures between. Shapes that do not touch and blend alike share one read. At most 64 reads a frame, past which the rest cover: a guess until a phone is measured.
- **Previews** (`web/render/previews.ts`) are the scene itself with the choice made, one tile a frame.
- **In the editor**, an entity's components and groups, and what a group's copies all hold, are one column, front first, with a grip. The cards of things a rule deals out to different copies are not: none is over another.
- **A component of one's own** keeps its groups in their order; the place, opacity and blend of a group saved as one stay with its use.
- **One list** (mockup `docs/mockups/one-list.html`; it replaced the Layers panel of step 250): what a level of the drawer holds is its layers, a row each, front first, with an eye, its picture, how it is laid on, a bin and a grip (`web/ui/layers-panel.ts`, rows made in `layered`, `web/ui/focus.ts`). A list is one level only (step 270): a shape with shapes or groups nested in it is one row, `›`, and they are a list of their own inside it, with the trail as the path back (`contentsOf`, `nestedIn`). A row is gone into by a touch; there its blend, its opacity and Clip, Mask and Group are its first view, Layer (step 271). Dragged onto a group it goes in, onto the trail it comes out. Nothing about layers is in the column on the canvas. The edits are plain functions in `web/ui/layer-edits.ts`.
- **Looks** (step 250): beside `blend`, a component, a held shape and a path have `clip` (`"inside"` or `"outside"` the one beneath), `mask` (drawn only to cut) and `hidden`. What a layer is clipped to is the nearest unclipped one beneath it in its list, none with a filter between (`baseAt`).
- **A mask** is a layer of its own just behind its owner, which is clipped to it; the list shows it as a row under what it cuts. So a mask is any shape or group, moves by any link, and needs nothing new in the engine.
- **Filters are layers** (step 250): each effect kind is a component kind too (`FILTERS`), done to everything beneath it in the picture it is in: in a group with a blend or an opacity, that group's alone. `adjust` is one kind with presets (Contrast, Brighten, Vivid, Hue shift). Opacity is how much of it there is; clipped or masked, it is only there.
- **A whole entity** has `EntityDefinition.blend` and, once set, a property `opacity` of its own, so it can be linked.
- **Not built:** moving one entity in front of another by hand; painting a mask; a layer in an entity's own shapes dragged into another list.

## Today (before step 240)

- **Order.** `web/render/draw.ts` sorts every component of every entity by its kind's fixed `layer` (rings and lines 1, bodies 2, glows 3), then by the scene's order. So the list does not say what is in front: a line listed over a disc is drawn under it, and one entity's parts are interleaved with another's. A component may set `layer` in data; nothing in the editor does.
- **Blending.** Two, fixed by kind: bodies cover, lights add.
- **Groups.** Never a picture of their own. `docs/effects-plan.md`, step 3 (effects on part of a scene), needs the same thing and is not built.

## The model

**Everything in the hierarchy is a layer.** No new kind of thing: an entity, a component with what is nested in it, a path of copies, a slot's content. Each gains three things.

| | What | Kind |
|---|---|---|
| **Place in the list** | what is listed in front is drawn in front, and a thing is drawn whole, nothing from outside between its parts | the order of the data; `layer` goes |
| **Blend** | how it meets what is beneath it | a choice, `blend` on its use. Unset: a body Normal, a light Add, as now |
| **Opacity** | how much of it shows, with all it holds | a property, 0 to 1, so links, inputs and mappings move it like a radius |

**Where a blend is set is what it does.**

- **On a group or a path:** it is finished as one picture, then blended once.
- **On what a path holds:** each copy blends with the copies before it.
- **Pass through** (groups only, after Photoshop): the group is only a folder; its parts blend with whatever is beneath it. Any other choice keeps its parts' blends inside it, so a saved component looks the same wherever it is used.

**Within one thing, in this order:** its parts are drawn, its effects are done to that picture, its opacity, its blend. So bloom on a ring glows first and then blends. The scene's own effects come last, on everything.

**The modes**, in photo editors' families:

| | |
|---|---|
| Cover | Normal |
| Darker | Darken, Multiply, Colour burn |
| Lighter | Lighten, Screen, Add, Colour dodge |
| Contrast | Overlay, Soft light, Hard light |
| Inverting | Difference, Exclusion, Subtract |
| Colour | Hue, Saturation, Colour, Luminosity |

Rules:

- **Worked out in the screen's own (sRGB) values**, as Photoshop does by default, so Overlay turns at the grey the eye calls middle. Covering and adding stay in linear light, as now.
- **Clamped** to the screen's range: Exclusion of light above 1 goes negative. Normal and Add are not, so bloom still sees light above 1.
- **Over nothing, a layer shows its own colours**, as on a transparent canvas; otherwise Multiply on an empty scene would vanish. A background layer gives a blend something to act on.
- **Light counts as there by how bright it is**, since it has no cover of its own.
- **Order matters** for most modes, so spawned instances need a place: just behind what spawned them.

## In the editor

- A level's cards become one column, front to back, with a grip to drag, the blend's name, and the eye. Built with the hierarchy's owner, "Make scene navigation consistent".
- **Blend** is one of the quick actions on what is chosen. It opens a strip of small live previews of the scene in each mode, and opacity with its link button.
- Alone shows a part with nothing beneath, so opening Blend switches to In scene.

## Slots (`docs/slots-plan.md`)

What fills a slot is a layer like any other, and its blend and opacity are properties the use can set. A template can carry them, so a "Stencil" template is a layout whose front slot is Exclusion. The slots' order in the list is their order in front.

## Cost

- **Nothing blended: nothing changes.** A group whose parts only cover and add needs no picture of its own, because laying it down whole gives the same picture. The one draw call stays.
- **A blended shape:** the call is split around it, and what is beneath its box is copied and read.
- **A blended group, or one with something blended inside:** a picture of its own, then the same.
- **Copies that blend with each other cost one read each.** In the mockup, Lattice's 12 petals and its heart are 13 reads; the same ring blended whole is 1. For modes where order does not matter (Multiply, Screen, Exclusion, Darken, Lighten), the copies could be done in one call by the chip's own blending, in a picture of their own. To be tried in step 4; until then, a limit on copies.
- **Not known: a real phone's time.** The mockup's *Measure this device* times full-screen blended layers at 780 × 1688. This container has no GPU, so its own numbers say nothing.

## Existing scenes

Measured by drawing one frame of each built-in scene both ways (listed order against today's), at 390 × 844 after a tap. Pixels that differ by more than 4 of 255, as a share of those lit:

| Scene | Changed | Most |
|---|---|---|
| Mandala | 22.6% | 37 |
| Light show | 22.4% | 32 |
| Kaleidoscope (effect off) | 2.5% | 20 |
| Orbitals | 1.3% | 35 |
| Particles | 0.1% | 34 |
| Circle, Tessellation, Ripples, Hum, Garden, Comets | 0% | 1 |

So the five are listed again in the order they are drawn in today, where one list can say it. A scene of one's own is converted when opened, by the same rule; one that mixes two entities' parts cannot be said exactly and may shift a little.

## Steps, least first

1. **Order.** The list is the order, spawned things behind what spawned them, scenes converted, a grip in the list. *Test: every built-in scene against today's picture.*
2. **A thing as one picture**, with opacity. It is also what effects on part of a scene wait for. *Test: a group at full opacity is the same picture as without one.*
3. **Blends**, the strip of previews, pass through. *Test: each mode against its formula on known colours.*
4. **Copies in one call** where order does not matter; a limit elsewhere, set from a phone's measured time.
5. **Built (step 250), but for the last.** Clip to the layer beneath, a mask, an effect in the list acting on all beneath it (an adjustment layer, where a plain **Contrast** or grade would live), a blend that changes with a state.

## Settled here unless the owner says otherwise

- The mode itself is not linked: there is nothing halfway between two modes. Its opacity is.
- A component's own `alpha` and `strength` stay, for that shape's own look; opacity takes what is nested in it too.
- Touch ignores blending: a touch acts on the front shape where it is.
