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

## Stage 2 (not built)

Live path shape and live along: the layout's knobs (spread, turn, radius) and `along` as properties links can drive, so a hum breathes a spiral or a motion makes copies flow along it. The layout formulas are worked out once when the scene is built today; this needs them compiled to nodes ("a formula compiled to primitives", docs/components-plan.md). Planned instead in `docs/copies-plan.md` (step 3): the knobs and `along` as properties, the copies worked out from them in the frame.

Also open: a path with nothing on it (drawn first, filled later); guides and paths for nested groups and compositions' inner arrangements; spacing kept rather than `u` (a growing ring gaining copies).

**As built (step 172):** stage 2 in part: `along` is a property of the path, and the layout's knobs are properties of it too, each a link can drive (`docs/copies-plan.md`, step 3). Not yet: along or a knob of copies that move.
