# Mappings: an input straight to properties

A **mapping** takes one of the scene's inputs straight to a component's properties, each over a range of its own, in a mode. It is how a DAW's MIDI learn or a DJ controller's mapping works: a control (a knob, a fader, a pad) is mapped to a parameter, with a range and a behaviour. You can see it, change it and remove it where the property is, in the Inspector.

Mockup: `docs/mockups/mappings.html` (and `.png`). It walks through the example the owner asked for: a sound changing the disc's size and colour at once.

## Why

The owner asked for signals that edit a component's properties directly, without going through an input. Set against DAW and DJ practice, the model stimmy already has, where inputs drive changes, is the right one: every controller sends a message (a note, a CC) and a mapping decides what it does. What was missing were four things, and mappings add them:

1. **Any property, directly.** Before, an input reached a property only through a feed, then a parameter, then the entity's own link. Now a mapping targets `disc.radius` or `disc.fill` itself.
2. **Seen and removable.** A mapping is a card in the Inspector, under Mappings, and a tag on each property it sets.
3. **A mode**: set, nudge, toggle or hold.
4. **Snap to the beat**: not built yet (below).

## Decisions (the owner: "Proceed with your defaults")

- **The name**: *mapping*, as in a DAW's MIDI mapping.
- **What it listens to**: an input word (`mod`, build-up; `hit`, beat; ...), from any sound or gesture that speaks it. Narrowing it to one sound is not built, so the card says "any sound".
- **Several sets on one property**: the last one written wins, as when two controllers are mapped to one parameter.
- **Set follows the input back to rest**: when the input falls, the property goes back with it (the glide eases it). A *hold* or a *toggle* keeps a value instead.

## The modes

The input's strength is clamped to 0 to 1 (a direction, −1 to 1, is read as (x + 1) / 2). The mapping's own value, its position, runs from 0 to 1. Each target turns that position into its own range, `from` to `at`.

| Mode | On a level or a direction | On a moment or a span (a tap) |
|---|---|---|
| set | follows the strength | latches the strength at each tap |
| nudge | moves by `amount` × strength each second | moves by `amount` × strength at each tap |
| toggle | flips between the ends each time it rises past half | flips at each tap |
| hold | at the far end while the input is above half (a level) or on | at the far end for `glide` seconds (at least 0.25), then back |

`glide` eases each target into its new value (an ease-out over that many seconds), except a hold on a tap, which already has a shape of its own.

## As built (step 97)

- **The engine** (`src/core/link.ts`, `graph.ts`): a new blend, **set**. A set link replaces the property's rest with its `offset` plus its scaled value. Sets come before adds, multiplies and mixes, so breathing and shake still move a property that a mapping has set. Where two sets reach one property, the later link wins. Only a set may carry an `offset`.
- **A mapping is a form of rack** (`src/scene/entity.ts`): `MappingUse {map, shape, mode, amount, glide, targets: [{to, from, at}]}`. It is assigned and removed like any rack, by name, and `buildMapping` writes it as primitives: clamp, compare, previous, latch, age, mix. Its node, named after the rack, is the mapping's position. Each target is a set link from that node, `scale = at − from`, `offset = from`. The scene hears a mapping's input when the rack is assigned (`hearsOf`), so a broadcast reaches it like a feed.
- **The example** (`web/entities/circle.ts`): the circle's **rise** mapping. Build-up (`mod`) sets the disc's size from 80 to 135 and its colour from its light blue to red, with a 0.1 s glide. It replaces the old `smaller` feed node that made build-up shrink the disc. To try it with a sound: open the wind-up in the clip editor and draw a build-up lane. At build-up 0, ½ and 1, the disc is 86, 112 and 135 across (breathing adds a little), and goes from light blue through violet to red.
- **The Inspector** (`web/ui/mappings.ts`, `inspector.ts`): a Mappings section after Position.
  - Each mapping is a card: the input's shape badge, its name, "any sound › targets", its mode, and a switch to assign or remove it. Open, it shows From (the input), Mode (a segmented switch), glide (and amount for a nudge), To (each target's range: two numbers, or two colours with the gradient between), + Target, Learn, Now (where the mapping is), and Remove.
  - **+ Mapping** shows the inputs as chips. One picked makes a mapping named "<word> map" and starts Learn.
  - **Learn** outlines every property; tapping one adds it as a target, or removes it, as MIDI learn does. A banner at the top says which mapping is learning, with Done.
  - A property a mapping sets shows a tag in the mapping's colour, with the value it sets; a tap on the tag opens the card.
  - Feeds stay, shown read-only under the mappings as **FEED** rows, so everything that reaches the entity is in one list.
- **Devices and the patch graph** (`web/ui/devices.ts`, `patch-graph.ts`): a mapping is one device of a new kind, *mapping*, and its targets are its links.

## Not built

- **Snap to the beat**: a mapping that waits for the next beat or bar before it moves. It needs the tempo grid (`web/sources/tempo.ts`), which lives in the page, not the engine.
- **Feeds as mappings, and parameters as macros**: feeds are still their own form, shown read-only. Moving them into mappings, and making a parameter (energy, heat) a macro that several mappings can target, is the next step if wanted.
- **One sound only**: a mapping listens to an input word from any sound or gesture.
- **Set links in the Graph's drawings**: the Graph and the modulation view draw a set link as they draw an add.
