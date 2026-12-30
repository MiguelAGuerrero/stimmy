# Patterns: layouts that move, and ten scenes made of them

The owner, on a page of motion patterns (tessellate, scroll, kaleidoscope, droste, cascade, orbit, parallax): "I'm trying to figure out ways in which we can compound these layouts through Stimmy and have it interface with our components." Then: "create some presets with this new architecture. I want you to push the limits of expression in Stimmy so I can see what's possible."

## The patterns

Seven entries of the library (`PATTERNS`, `src/library/entries.ts`), listed among Add's Layouts, each written in formulas only.

| | what is in it | moved on by |
| --- | --- | --- |
| **orbits** | goes round a middle; `tilt` flattens the way round | `along`, in turns |
| **droste** | grows from the least to the largest, one in another without end; `twist`, `fade` | `along`, in times through |
| **scroll** | goes by in a line, any `heading`; the ends come and go | `along`, in how many |
| **cascade** | is in a grid, each later the further it is from the first | its speed |
| **mirror** | is seen in a ring of mirrors | `turned`, in degrees |
| **depth** | three slots, far, middle and close; `side`, `up`, `near`, `lens` | each of those |
| **strips** | is cut into strips, each a little later | its speed |

- **Each has a slot**, so any goes in any other, and what fills it may be a shape, a group, or a component with states: each place it is put in is then a copy of its own (step 519), beside all the others wherever they are.
- **Each hands down `phase`**, how late a copy is. A component with a value of that name takes it. That is all Sliced is.
- **`along` is where a motion goes in**: `along: "0.25 * drives(hold)"`. A speed that is changed would make what is `time * speed` jump, so what a touch adds is a place, not a speed.

What none can do: turn a copy over (a mirror image of one shape), squash a whole group one way, blur a layer. The mirror stands in for the first where the whole is to be mirrored.

## One way of drawing

All ten are drawn by `web/scenes/grammar.ts`, so what is read in one can be read in the next. Flat, on one dark ground: no light, no shading, no pictures.

- an **outline** waits; **filled**, it is playing
- **bone** is left alone; **orange** is what a touch began; **blue** is what one of them began in answer
- **larger** is stronger; **thinner** is older or farther off

And two sounds: a harp for what a touch began, higher the higher it lands, and a glass for what one of them did in answer.

## The ten

| scene | layout | rule |
| --- | --- | --- |
| Nest | orbits in a droste | one that plays sets off those near it, so a touch goes round and out while all of it comes toward you |
| Facets | a honeycomb with holes, in a mirror | the same, but a wave must find its way round what is missing |
| Negative | a droste and orbits | each disc turns over what is under it, so two on one place cancel |
| Sliced | strips of a droste | each strip shows what turns as it was a moment before |
| Bouquet | orbits in orbits, thrown | everything goes by its age, and a petal ends as a flower |
| Rounds | a bead on each of twelve rings | the scene's beat: the rings go round 16 down to 5 times in eight bars, and those that are on are heard at the top |
| Epicycle | wheels on a wheel | two speeds, and how they stand to one another is the figure |
| Standpoint | depth | the petals are one flower from one place only |
| Maze | a grid | three ways to lean, and each goes on to what the one beside it is |
| Crystal | none | they draw together and will not overlap; what each is, is how many it touches |

`test/patterns.test.ts` holds the patterns to: each slot filled at first, any in any other, moved on by a whole one the same as before, and what is close going by faster.

## Found on the way

- A group's own chart needs one state round the rest (`all`) for its copies to have states of their own, as a component's has without asking. Without it, the group is in one state as a whole, and `nearest` finds nothing.
- `line` shines, as light does, whatever it is drawn over. A flat stroke is a `free` shape stretched (`bar` in `web/scenes/patterned.ts`).
- What a pen leaves behind is drawn by formulas, a dot at a time, rather than by `trails`: it then changes as one with the figure, and is there from the first frame.
