# Particles: an emitter beside a layout

Status: **the first step built** (step 328: `follows` and `clear` on routes, `src/scene/routes.ts`); **the emitter proposed, not built.** The owner, on the scene Vigil (step 327): "see where the gaps are in creating particle systems or particle pools. And what does that look like? Because particle generators could reasonably be thought of as layouts or paths, but this one seems particular because they are pooling a whole bunch of objects whose properties may not necessarily be inherited but be specified."

Mockup, to play with: `docs/mockups/emitter.html`.

## The answer

An emitter is a layout whose copies have a time instead of a place. The same steps lay both out, and either can hold anything, another layout included. Two things differ.

| | A layout's copy | An emitter's copy |
|---|---|---|
| is | a place | a moment |
| how many | a fixed count, all there always | as many as the rate and the life make, up to a most |
| goes along by | its index: `u = i / (n - 1)` | its age: `u = age / life` |
| starts and ends | with the scene | when it is thrown, when its life is over |
| takes a value | from its own numbers, or from its parent, now | the same two, or from its parent **as it was when it was thrown**, kept |

The last row is what is particular about it. A value has three places to come from:

1. **By its own numbers**: a formula of its age, its index, its scatter. Layouts and pools have this today.
2. **Follows**: what its parent has now. Layouts have this. Pools had not, until step 328.
3. **As thrown**: what its parent had when it was thrown. Pools have this. A layout has no use for it, as its copies were never thrown.

Neither of the last two is right for everything, so it is a choice for each value. In Vigil the turn must be kept, or the arms would swing round as one rigid wheel. The speed would be better followed, so that a hold slows what is already in the air.

## What Vigil ran into

The pattern itself fits today's engine: a volley is one instance holding a ring of 5, 8 or 9, and up to about 320 sparks fly at once. What did not fit:

| # | Gap | What it cost |
|---|---|---|
| 1 (closed, step 328) | **A spark heard nothing once thrown**, only what it was woken with (`src/scene/pool.ts`) | A break could not clear the air: it waited for the sparks to fly out. A hold slowed new sparks only |
| 2 | **There is no emitter.** A rate, a counter and "add this much each volley" are nodes by hand | About 30 nodes, and `every` in `web/scenes/build.ts`, which Particles also uses |
| 3 | **A value is handed over by name in three places**: a node, the event's carry, the template's parameter. A parameter shares its names with the scene's inputs | Six values, 18 mentions. `bend` was refused, being an input already |
| 4 | **Sparks are drawn behind the whole of what threw them**, never between two of its layers | The scene is two entities, background and caster, kept in step by routes, 10 of its 13 |
| 5 | **A pool has one life and a size set by hand** | Too small a size cuts the oldest short without a word. Vigil works its sizes out from rate and life |
| 6 | **The editor lists templates and cannot edit them** (`web/ui/project.ts`) | None of a spark's looks or motion can be changed in the app |

One more, not about particles: **a still tile costs more than a flying spark**. In an entity every property of every component is worked out each step, moved or not; a pool runs as lanes and does not repeat that. With 593 tiles in its three backgrounds, none of them moving on its own, the scene took 1.4 ms a step, so there are 246 now, and it takes 0.8 ms, of which all the sparks are 0.2. Drawing is the other way round: of 2.3 ms to bring a frame up to date, the sparks are 1.3. Measured in Node on the build machine, not on a phone.

## What it would look like

A group in an entity, as an arrangement is, with `emits` where an arrangement has `count`. The first of Vigil's patterns:

```ts
sparks: {
  emits: { rate: 15, life: 3.6, while: "trial=first" },   // or `on`: an event, for a burst
  counts: { step: 0.0008, turn: "step" },                 // added to at each throw
  keeps: { turn: "turn", hue: "hue" },                    // as thrown
  follows: { speed: "speed" },                            // as it is now
  steps: [{ use: "flies" }, { set: { angle: "turn * 360" } }],
  each: { volley: { count: 5, steps: [{ use: "ring" }, { use: "face out" }], each: { orb } } },
}
```

- **Steps, slots and `each` are the arrangement's own.** A step may also read `age`, `life` and `throw`, which one it is. Flies, falls and drifts are library entries in formulas, as ring and spiral are.
- **Speed that is followed has to be added up**, not multiplied by age, or slowing would pull every spark back. So `flies` adds up speed step by step, in each spark's own memory, which a lane already has.
- **The pool is worked out**: the most at once is rate times life, held to a budget the editor shows.
- **It is a layer** in its entity's order, so sparks go between two others, and a blend, a clip or an effect is done to all of them.
- **Clear** ends every live one early, by an event or a state.
- **Underneath it is today's pool**, stepped as lanes. Templates and routes stay for what one entity spawns because of another.

In the editor it is one more thing to Add beside a layout. Its level has Rate and Life where a layout has Count, and each value has a switch: By age, As thrown, Follows.

## In what order

1. **Follows, and clear, for today's pools.** The smallest step, and the one most felt: **As built (step 328):** a spawn route says which of the values its event carries are followed (`follows: ["flow"]`), the rest being as thrown; and a route may `clear` what its entity spawned, `over` a while, each told so (`cleared`). Vigil's hold slows everything in the air, and a break sweeps it clean. A value followed is read a step late, and an instance another instance spawned cannot follow. A life is still counted in seconds however slowly it flies, so under a long hold sparks go before they are far out.
2. **`emits` on a group**, with rate, counts, keeps and the layer. Vigil becomes one entity, and Particles and Ripples lose their hand-written emission.
3. **The editor**: Add, Rate, Life, the switch.

Left out on purpose: sparks that know of each other or bounce off things, which Vigil never needed; and particles worked out on the graphics chip, which would hold tens of thousands but could not be heard, linked or announce anything.
