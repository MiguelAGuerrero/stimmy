# Paths: a group's layout as a thing of its own

The owner: "the components are the relationship. There is a computed relationship between these abstract generated paths to components that are arranged in them … I have a path that I fill with subcomponents, and the path operates as a natural interface or a point of transformation over the rest of the subcomponents." Decided: copies keep their place along the path (`u`) with a fixed count; build stage 1, the path as a handle, with no new engine model.

## The model

An arrangement's layout is a function of a copy's place along it: `u` from 0 at the first copy to 1 at the last (and `i`, `t`). The guide (step 165) draws that function. Each copy is bound to the path only by its `u`, so whatever happens to the path happens to every copy.

## What others do

| | The path | What fills it | How a copy is bound |
|---|---|---|---|
| Unreal | a Spline component, an actor's, with its own transform and points | Spline Mesh, PCG's spline sampler and spawner | distance along the spline |
| Houdini, Blender geometry nodes | a curve object | copy to points, instance on points | the point's attributes: its place along, tangent, curve |
| Unity | the Splines package's spline | Spline Instantiate, on the spline's own object | its place along |
| DAWs | a drawn LFO or automation shape, a device with knobs (Bitwig, Ableton) | what it modulates | phase |

## Stage 1 (built, step 168)

- **The path is a component** (`src/scene/arrange.ts`): every group of copies (an arrangement, or an entry that makes one) has an unseen component of kind `path`, named `<arrangement> (path)`, nested where the arrangement is; its copies are nested in it. One shape alone has none.
- **Its settings are kept on the arrangement**: `path: { x, y, angle, scale, along }` (`PathSettings`). The path component is made afresh from them; an edit of its place, turn or scale in its lanes is written back there (`withProperty`, `src/scene/entity.ts`).
- **Linked like any property**: the path's lanes (across, down, scale, turn) are a folder in the Scene panel with link buttons. A link on the path's turn turns every copy live; links survive the group being made afresh.
- **Along**: every copy moved on along the path by a share of it, the count kept, wrapping round; a copy takes the numbers of where it lands (`i`, `t`, `u`), its own `hash` kept. A slider in the group's folder.
- **Touched in the scene**: the guide, and each copy's centre on it, is what a touch finds (`drawGuides` in `web/main.ts`). A tap selects the path, its group's folder opened; a drag moves the path, live for up to 60 copies, the move undone through the parent's turn and scale. Pick and an aimed driver from the tray take the touch first.

## Filling a path (built, step 174)

The owner: "paths or arrangements automatically infer a dot when that's not the intended design. A path serves as a model for how to lay out other components, which themselves may also be paths." Their choices: a new layout is an empty path, filled later; a group already in the scene, filled in, moves into the path.

- **A layout added is an empty path** (`rootFor` in `web/ui/compose.ts`): twelve copies holding nothing (`each: {}`). It draws nothing in Play; in Edit its guide shows with a hollow **slot** at each copy (`slotsOf` in `src/scene/arrange.ts`), always, since it is all there is to touch.
- **Fill** (the focus bar's `filling` level, `web/ui/focus.ts`) puts one thing on every copy of the group's innermost path (`filled`): a shape, a composition, another layout as an empty path of six (`emptyPath`), nesting, or a group of the scene, moved in (`movedInto`): no longer a group of its own, held by each copy, edited once.
- The group's chain reads as levels under its chips: `holds spiral ×6 › star` (`holdings`); Fill goes to the deepest, and what ends the chain is a chip to change it.
- **Fitted to its slots** (`fitted`): a shape's size a third of the way to the next slot; a nested path or a moved group drawn in by a last step (`set x * k, y * k`) to reach under half way. Only ever smaller.
- A nested path's guide is drawn inside each copy, fainter (`slotsOf(...).lines`).

**As built, step 175** (the owner: a path already holding a path had no Fill for its own copies): every path in a group is a level of its own. The holds row lists what each copy holds: a nested path a chip (`spiral ×6 ›`, "· empty" while it is) that opens it, with its own count, steps, ＋ Apply and holds row, its copies ringed in the scene (`slotsOf(root, registry, at)`), its bin taking it off every copy; a shape a chip to change or take off. ＋ Fill puts something *more* on each copy, beside what it holds (`addedAt`; `pathAt`, `withPathAt`, `takenOffAt` in `web/ui/compose.ts`), no longer the deepest path's only thing. A group's guide and slots are cleared from the scene when it is taken away (they stayed drawn: the clearing read the drawn key, which a rebuild had forgotten).

What a copy holds (step 180): a held shape is a level of its own, its base edited once for every copy, with groups of copies over it (`over`: a `where` and what it sets, later over earlier, as CSS), and a touched copy shows the cascade that gives its values (docs/mockups/fill-groups.html).

Widened and heightened (step 232): a path has the same box of handles as a shape, and `wide` and `tall` beside its scale, which stretch where its copies are and not the copies; both can be linked.

Dragged live (step 178): a path dragged by its handles or line is shown as it goes at any size, its place written over the running values until it is let go.

Going back up (step 176): the bar's head is a trail of crumbs, the entity, the group and each nested path, any of them a tap away.

Not yet: a moved group's shapes are not resized, only its places; the fitting step reads "set" on its chip.

## Stage 2 (built, step 196)

**As built:** as below, for every nested path as well as the group's own. A formula is worked out to a number unless something it reads moves; then only that part becomes nodes (`src/scene/live.ts`), and a control becomes a property when it is first linked (`controlsOf`, `withControl` in `src/scene/arrange.ts`). How many copies there are stays fixed. The editor's side is `docs/mockups/nested-links.html`. The links by which copies follow a control are made afresh with the group, never kept (`isMadeLink`, step 214).

Live path shape and live along: the layout's knobs (spread, turn, radius) and `along` as properties links can drive, so a hum breathes a spiral or a motion makes copies flow along it. The layout formulas are worked out once when the scene is built today; this needs them compiled to nodes ("a formula compiled to primitives", docs/components-plan.md).

Also open: a path with nothing on it (drawn first, filled later); guides and paths for nested groups and compositions' inner arrangements; spacing kept rather than `u` (a growing ring gaining copies).

## One path for shapes and layouts (proposed, not built)

The owner: "is there a better model to have paths represent a series of points that drive behavior"; "a path is the graph of a formula"; "mock it up, and unify. The goal is simplicity and expressiveness." Mockup: `docs/mockups/paths.html`.

- **A path is two formulas of `along`** (0 at its start, 1 at its end), in the language every value uses, graphed around a middle (`distance`, `turns`) or left to right (`height`, `across`). A ring is `100`; a flower `78 + 34 * wave(along * 6)`; a hold or the time in it moves the path.
- **What is done with it is apart from it**, any at once: *drawn* (a stroke whose width and colour may be formulas of `along`, where it starts and ends, a fill if its ends meet), *placed on* (copies, each itself any path, where each sits a formula, so `position + time / 30` travels), *read* (its name called in any value: `flower(along)`, `flower(time / 4)`, 0 at its lowest and 1 at its highest).
- **As revised** (the owner: "usually you would expect like a slider for stroke width"; "read as a panel didn't make sense"): the mockup opens on a ring; Draw is a stroke's thickness as a slider, its colour, and fill as a switch; Place is copies, size, colour and a speed; no Read panel and no trim. A value still has its expression, behind the value as everywhere else, where a path is read by its name.
- **By index, points only:** a formula that reads `index` (seeds, grid, hex, scatter) has points and no line, so it is only placed on.
- **Where the two are today** (step 379): a shape is a kind with a distance field in the shader; a layout is steps run per copy, with an unseen `path`. Drawing one needs a stroke through sampled points that follows live formulas (`src/scene/live.ts`), which `free` (few corners) does not give.
- **As built** (step 381; the owner: "take the current implementation and tweak it just enough"): none of the above replaced shapes or layouts. A layout's `path` has a stroke and a colour of its own, in the group's Appearance view, each a value with its expression; it is drawn along the layout's guide and follows its knobs as they move. A fill, nested paths, and a stroke by `along` are not built.
- **As built** (step 388): a fill where its ends meet, a stroke or fill a motion raises from nothing, and both on a nested path, a path on each copy. A stroke by `along` is not built.

**As built (step 416):** a path is a curve first: added, it is its line drawn, with no slots, and things go along it only from its Place view. A free curve goes through points of one's own; `face along` turns what is on a path the way it goes.

**As built (step 516):** Curve and Place are one view, **Layout**, on everything: a shape by itself has it too, set to none, and picking a ring there makes copies of it. A shape is still drawn by its kind, not as a path; the two meet only in this view.
