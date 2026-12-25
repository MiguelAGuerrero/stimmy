# Your own scenes, and a stack of steps on what is selected

The owner, after Components (steps 160 to 163): "I can't create my own scene, and there isn't a templating step-based system that I can quickly click and iterate on. In a new scene I expect add component, and then I can apply various effects and generators on top of that component in an iterative fashion, by always selecting, whether by touch or a selector query, applying transformations on top of them and viewing them live."

Their answers to four questions:

- **Editable stack**, after Blender's modifier stack: each step stays a card, changed, reordered, switched off or removed at any time; the picture follows. Baking is an explicit act (Open as components, built).
- **Selection:** a touch on the scene selects the whole group a shape belongs to, and its stack opens; and a **selector** on any step narrows which copies it acts on (every other, the outer ones, a random part, a range, or a formula).
- **Live:** edits show at once, and some steps **move** over time (spin, sway, pulse, ripple, orbit, twinkle).
- **Scenes of one's own:** New scene starts blank, is saved on the device as it is edited, listed beside the built-in scenes, renamed and deleted; one Undo and Redo for it.

## The model

Nothing new is invented: it is the arrangement (docs/components-plan.md) with three additions, each plain data written in formulas, and each named thing a library entry.

1. **A step may be switched off** (`off: true`) and **may carry `where`**: a formula, or a use of a `select` entry, read for each copy before the step; the step acts only on copies where it is not 0. Formulas gain comparisons (`<`, `<=`, `>`, `>=`, `==`, `!=`, giving 1 or 0) and `and`, `or`, `not`.
2. **A move** (`{ move: { property: { by, amount, period, phase, shape } } }`): a step that, rather than setting a number once, makes the property move while the scene runs. `by: "wave"` sways it either side of where it was by `amount` every `period` seconds, `phase` (a share of a period, often `t`, for a ripple) apart; `by: "turn"` keeps adding `amount` a second. Every field is a formula of the copy, worked out once; what runs is primitive nodes: one clock an arrangement, and for each copy a few `multiply`, `add`, `wave` and `mix` nodes (shared by copies with the same period and phase) linked into its property (a scale multiplied, everything else added). A copy whose place moves and holds other copies gets an unseen **pivot** component (a `pivot` kind, neither drawn nor heard) that what it holds is nested in, so a petal swaying carries its dots.
3. **Library groups `motion` and `select`** beside place, turn, vary, shape and composition.

## The workflow on a phone

- Scene menu → **New scene**: a blank canvas, named "Scene 1", saved.
- Inspector → **+ Add** → a shape (a flower) or a composition: a group, its folder open.
- **Apply** on the group, chips by kind: Layout (ring, spiral, grid, hex, wave, scatter ...), Turn, Vary, Motion, and Repeat. A layout applied to a single shape makes it twelve copies; any step applied to a single shape or a composition wraps it in a group of one, so it can be stacked on.
- Each step a card: its knobs (live while dragged when the group is small), **only** (a selector) with its knobs, ● on/off, ↑ ↓, ✕.
- Touch a shape in the scene: its group's folder opens.
- **↶ ↷** in the top bar: the scene's undo history. Every edit is saved.

## Not in this step

Saving to a file and importing, sharing between devices, a selector picked by touching copies one at a time, moves driven by inputs (a tap, a hum) rather than time, and a step that adds shapes beside a group (rather than around it).

## As built (step 164)

- As planned, with these choices made while building: a step's card is folded under its head except the newest; Apply sits at the top of the group's folder; a slider follows the drag only for a group of up to 60 shapes (making copies again is the cost, about half a millisecond a shape on a laptop); a copy holding one shape at its middle needs no pivot, the shape taking the moves turned into its copy's frame, which halves the components a moving group makes.
- The motion entry that turns for ever is **rotate**: Turn's **spin** (each copy turned a little more than the last) had the name.
- Pick (⌖, the Inspector's crumbs) is the touch that selects a group: a made shape opens its group's folder.
- Rename and Delete are in the scene menu, under New scene, for one's own scene.
- **As built** (step 453): one's own scene is exported to a file, with the sounds, components and motions it uses, from its ⋯ in the launcher, and imported there (`web/scenes/file.ts`).

## As built: moves a tap plays (step 202)

A move may also be `by: "once"`: still until the input `on` (a tap, `hit`) gives a beat, then played over `period` seconds, `phase` seconds after it, in one of three ways (`swell`, `leave`, `fade`). The entries `tap ripple` and `burst` use it.

## As built: guides (step 165)

An arrangement's copies are points; the function placing them is a path. `guideOf` (`src/scene/arrange.ts`) samples that path between copies (fractional `i`, `t`, `u`; `hash` steady; moves and steps switched off left out), closes it when it comes round, and breaks it at jumps. Edit draws it under the Scene panel's selection as a thin continuous line; each Layout chip shows it in little. Not yet: guides for compositions (an entry that makes several arrangements) and for nested groups' inner arrangements, and a guide that follows a knob while it is linked and moving.

Each copy's centre is marked on the guide (step 166, `copyCentres`): a small dot where the copy sits, the first a little larger, so where on the path each one lies is read at a glance.

## As built: who and order (step 208)

What a touch plays is no longer a step with its order inside it. A group's `reach` says who answers an input and in what order (`src/scene/reach.ts`), and expressions say what the copies do; `tap ripple` and `burst` in Apply make one of each. The first is a wave from where the finger lands.
