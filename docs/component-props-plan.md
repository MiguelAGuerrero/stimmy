# Components in slots

A template's slots hold components as they hold shapes: what the template says by a formula of which slot it is, the component in it reads. The smallest of it is built (step 466): one Singer, held six times by a layout, is Choir.

## The owner's words

- "You see 6 choirs. It would have been easier and helpful to just have a single abstract concept of a choir man or woman, whatever, and you just vary it enough, like a component type."
- "This might be a further enriching of templates, which are supposed to pass down props into their child components, but this might just be a more encapsulated idea of a template."
- "I want to lean into an outcome of emerging complexity, whereas a single instance of an abstract structure, varied enough, they interact in pleasing ways without having to overly specify any which one."

- "How much of this is solved by just allowing a component to be instanced and you can arbitrarily change the properties therein as overrides? … to see the simplest allowance that covers most of the requirements, so that we don't over-engineer."
- "In the case of one change that moves several things, I go back to like templates with the slots feature, where you can again use an expression to define the properties of an element based on its index. For them to inherit. … I think it would just be unifying templates with effectively filling them with components rather than basic shapes."

These last two replaced a larger plan, of props declared with kinds and ranges and a journey of ten steps to make one: `docs/mockups/component-props.html` and `docs/mockups/component-journey.html` are of that plan, and set aside. What they found still holds: identical singers all fall silent soon after a touch, and ones a little different go on.

## What the voice scenes repeat

| Scene | The one thing | Made | What differs |
|---|---|---|---|
| Choir | Singer | 6 times, 102 of 123 components | place, size, hue, tune, lean |
| Fireflies | Firefly | 8 times, 56 of 70 | place, hue, note, how often it flashes |
| Wind bells | Bell | 5 times, an entity each | place, cord, note, hue |
| Drums | Drum | 4 times, an entity each | place, size, hue, sound, note, rhythm, petals |
| Whales | Whale | twice, 30 of 34 | place, size, hue, note, facing, pace |

## The model

- **A component has a value of its own for all it reads** (`knobs`: a Singer's hue, part, sway and flicker), so it works by itself.
- **What holds it gives another**: a use says one by a formula of which copy it is (`knobs: { hue: "pick(i + 1, 330, 25, …)", part: "i" }`), or it is handed down by name from the layout. In that order: said by the use, handed down, its own.
- **A name it does not take is refused**, by name. Only a name it takes can be handed down, so nothing else set round it reaches in.
- **It comes with its motions, its states and its voices.** Each copy has them for itself, and what a state reads as `nearest` is the copy beside it, whoever that is.

## What was there already

Layouts of any count, each copy placed and valued by a formula; components as what fills a slot, with their motions; a group's copies each with states of their own, reading the one before, after or nearest.

## What was missing, and is built (step 466)

1. Values of its own, given by its use or handed down (`ownValues`, `src/scene/arrange.ts`). `knobs` on a component were ignored without a word.
2. States brought by a component (`charts` on an entry, `src/scene/component.ts`).
3. Voices in copies played by touch (`plays` and `hears` on a shape held). They were dropped, and the copy was silent.
4. What a copy's own voice sounds, read by its motions and states (`thingOf`, `src/scene/reach.ts`).
5. A tune a copy: a voice knows several (`tunes`) and a number says which it plays (`part`).

## Choir, before and after

| | Before | Now |
|---|---|---|
| Written | six singers in a loop of code, with their racks and charts, each naming the two beside it | one Singer (`web/scenes/singer.ts`), and a layout of six |
| Rows in the editor's list | six, each its own seventeen things | one, `singers ×6`, over one Singer |
| A seventh | a new entry, and its neighbours told | the count, and a place, a hue and a part for it |

Left alone, touched, and in all six singing, each starts and stops at the same tenth of a second as before. One thing differs: led higher, all lean the same way, where every other one leaned the other.

## In the editor

**As built** (step 467). A component in a slot has a **Values** view: a chip for each copy and one for All, and a row a value.

- **Whose a value is** is said on its row: `from Singer`, `from the layout`, or `copy 3`. One set at this level has ↺, back to what it was given. A copy with a value of its own has a dot on its chip.
- **One copy alone** is an override of the use, `over: [{ name: "copy 3", where: "i == 2", set: { hue: 120 } }]`, the form a layout's groups have. The nearest wins: the copy's, then the slot's, then what is handed down by name, then the component's own (`valuesTaken`).
- **Touching a copy** in the scene, with Values open, is choosing it: it is lit and the others dulled. With All, every one is lit.
- **Its states** are in States as anything's are. A value changed in one is a motion of the scene's; a change to the diagram is kept on the scene, whole, in place of the component's (`chartsOf`).

**As built** (step 488): the Singer is Choir's own and no longer in the library; it can be published from there (`docs/scene-local-plan.md`).

**As built** (step 519): a component with states goes inside a pattern (a component with a slot: an orbit, a mirror, a picture inside itself), however deep. Each place it is put in is a copy of its own (`instances`, `src/scene/arrange.ts`), numbered as they are made, so each has its states, its motions and its voice, and all of them are beside each other: the nearest to one in an orbit may be in the next orbit out. A touch, `touching` and `near` go by where they have got to. States shows them all as one diagram, a dot each.

## Not built

1. A component of one's own is not given values it takes in the editor; its states and voices are kept, since step 482. The Singer cannot be opened to edit.
2. One copy's own is of the values the component takes. A shape inside one copy, or its states, cannot be changed for that copy alone.
3. In a component inside copies of others: states inside its states, or states on one of the groups in it. Refused.
4. A shape's index formulas when it is put in a group of its own inside a copy: `i` is then the inner group's, as for any shape.
5. Bells, drums, fireflies and whales made this way.
