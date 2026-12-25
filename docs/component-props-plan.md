# Components with props (plan)

Proposed, not built. The mockups: `docs/mockups/component-props.html`, a Singer and a Choir already set up, and `docs/mockups/component-journey.html`, how a person makes and sets them up, step by step.

## The owner's words

- "You see 6 choirs. It would have been easier and helpful to just have a single abstract concept of a choir man or woman, whatever, and you just vary it enough, like a component type."
- "This might be a further enriching of templates, which are supposed to pass down props into their child components, but this might just be a more encapsulated idea of a template."
- "I want to lean into an outcome of emerging complexity, whereas a single instance of an abstract structure, varied enough, they interact in pleasing ways without having to overly specify any which one."

## What the voice scenes repeat

| Scene | The one thing | Made | What differs |
|---|---|---|---|
| Choir | Singer | 6 times, 102 of 123 components | place, size, hue, tune, lean |
| Fireflies | Firefly | 8 times, 56 of 70 | place, hue, note, how often it flashes |
| Wind bells | Bell | 5 times, an entity each | place, cord, note, hue |
| Drums | Drum | 4 times, an entity each | place, size, hue, sound, note, rhythm, petals |
| Whales | Whale | twice, 30 of 34 | place, size, hue, note, facing, pace |

## What a component cannot do today

Tried with a small singer, as a component and as a layout of six:

- `knobs` given to a use of a component are ignored without a word (`withComponents`, `src/scene/component.ts`). What it reads it takes from whatever happens to be set around it, so by itself it fails.
- A voice in a layout keeps its note and loses its `plays`: a touch does not sound it (`ShapeMade` has no such field).
- A tune is one voice's; a motion has one set of amounts for all copies.
- A component is kept with its motions, not its states (`Part`, `web/parts.ts`).

Copies with places, hues and states of their own, reading the one before and after, already work in a layout.

## The model

- **A component declares its props**: a name, a kind (number, colour, tune, sound, choice), a default and a range. Inside, it reads those and nothing round it.
- **A use gives them**: one value for all, a formula, or one copy's own. What is not given is the default; a name it does not have is refused.
- **A template hands its props to what it holds**, by a formula that names them (`glow`), never by a name that happens to match.
- **It says what it is doing** (singing, how loud), for what is near it and the rest of the scene.
- **One rule, varied**: its states read whoever is near, never one by name. In the mockup six to twenty-four identical singers fall silent within 9 seconds of a touch; with two props varied, how long each waits and sings, eight or more often go on for minutes.

## Making one

1. **Make component**, on a group drawn; or on copies already there, noticed as alike, where what differs becomes the props and each copy keeps its values.
2. **The diamond** beside any value in the design makes it a prop. Its value then is what is usual.
3. **Least, usual, most**: how far a prop goes, the three shown side by side in the scene. It is what lets a group vary it without being told numbers.
4. **How many, and the layout**, once back in the scene.
5. **A lane for each prop**, a bar a copy: Same, Spread or Shuffle, each a formula underneath, or a bar dragged for one copy's own. Variety is how far from the middle they all go.
6. **Reacts**: when touched, when someone near sings, when left alone, sing; its times are values with diamonds too.
7. **Make component** on the group: the same diamond gives it props of its own, passed down as the middle its copies vary about.

In the mockup six identical singers stop 6 seconds after a touch. With how long each waits (0.4 to 3 s) and sings (3 to 9 s) shuffled, eight shuffles gave 15 to 45 seconds, or past the two minutes timed; two choirs of six went past two minutes every time.

## Steps, least first

1. Props declared, given at a use, and refused where unknown.
2. States, voices played by touch, and a tune as a prop, kept with a component.
3. What a component announces, heard by neighbours and the scene.
4. Choir made again as six Singers, as it is now to see and hear.
5. Bells, drums, fireflies, whales.
