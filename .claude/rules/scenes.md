---
paths:
  - "web/scenes/**"
  - "web/entities/**"
  - "check/**"
---

# Scenes and entities

- An entity is plain data (`EntityDefinition` in `src/scene/entity.ts`): presets, phases, states and racks are named with their settings, never called, and its file holds no functions. The circle, `web/entities/circle.ts`, is the model.
- Write n copies of a block as a repeat (`repeats`, each copy reading `@index` and `@share`), copies placed by formulas as an arrangement (`arrangements`, using library entries), and n copies of an entity as a placement's `repeat` (hex, ring, grid). Never as a loop in code.
- An entity's moods are its own, not the library's: write them with it as a chart (`charts`; `chartBy` and `looks` in `web/scenes/build.ts`), which the States view shows and edits. A machine in its nodes (`{initial, states}`) is for the inside of a motion.
- What an entity works out (a count, a trigger, a score) is `rules`, a line of formula each, reading `state.x`, `state.beats`, `each(beat)`, `starts(…)`, `count(…)`: not nodes, nor a copy of another scene's lines. One that each of many has is `shots.far`, never a rule an item made by a loop. How long a part lasts is its arrow's, in beats.
- Write a reaction to a tap as a rack with a name of its own (`TAPPED`, `HELD` and `turnsBy` in `web/scenes/build.ts` say what plays it). It moves properties itself or is read by the entity's nodes (`"pulse.amount"`). Nothing is built into every entity between an input and a motion: two components answer the same hold differently because each has its own motion.
- A component responds to events; an event never produces a motion, it feeds one.
- Judging a touch (early, missed) is a computation a scene writes from general facts, never something the library offers.
- Scenes are drawn alike on phones, desktops and very wide windows: nothing ends short of a very wide one. They are finished before they are touched, and answer under the finger.
- A scene made or changed goes through `npm run scene -- <name>`, and its sheet is looked at, before it is shown to the owner.
