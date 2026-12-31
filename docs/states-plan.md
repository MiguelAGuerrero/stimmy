# States as one diagram

Simple rules that make complex behaviour, with states as the vehicle: the owner's direction, worked out over several mockups (the approved one is `docs/mockups/group-states.html`) and built in step 334. The engine's half is `src/scene/chart.ts`; the editor's is `web/ui/state-chart.ts`, with its edits in `web/ui/chart-edits.ts`.

## The model

- A thing has at most one **chart** (`charts` in its definition), by what it is on: a component, a group (its path), or the whole entity. A chart is states, the arrows between them, and values of its own.
- A state may be **inside** another, one deep. In a group, the outermost states are the group's and each copy is in one of those inside them by itself. The group is the shared store the copies read and write; nothing else is shared.
- An arrow is taken when what it **reads** is over or under a line: any of its readings, or all. It never names an event. A tap is an input that rises; *let be a while* is a tap's memory (`tapRecent`) falling under a line; a size, a turn, a state, the time in this state and a value are read the same way.
- A **selector** says whose value is read: this one, its group, the previous, the next, the nearest, the others, or (for the group) its copies. Where it finds several, the most, the average or the least of theirs. It may be read as it was up to two seconds ago, which is what makes a wave travel.
- A **value** of the chart, from 0 to 1, is filled or drained by the states that say so, by so much a second. In a group it is the group's (every copy adds to it) or each copy's own.
- What a state **moves** is a motion like any other, `follows` played by how far on the state is (`shareRef`). It is listed under Motions. Its amount may be by a reading too: size, by the nearest one's size.
- An arrow **takes** so many seconds: the states it joins cross over at that pace, from wherever they are, so an interrupted change turns round without a jump.

Everything is read as it was a step ago, or longer, so charts that read one another have no order and no loops.

## In the editor

The States view of whatever is chosen (changed in step 345, below). At rest it is the diagram alone, with a pad for each copy to play it. An arrow is drawn by dragging the plus on a state to another, or to nowhere for a new one; a state dragged into another is inside it. An arrow opens on its last ten seconds: what it reads against its line, the states it was in under it, and where the arrow was taken; the line is dragged, the strip looks back. A low drawer shows what is open alone, the trail saying which.

Nothing in it is a new sort of link: the picker is the same for an arrow and for what a state's amount is by.

States made before (the library's `state`, and machines written in an entity's nodes) stay as cards under the diagram, and work as they did. Since step 407 only Vigil, and copies kept from before, have such machines.

## What it costs

A step with a chart on a group: 7 copies 0.03 ms, 60 copies 0.17 ms, 300 copies 1.8 ms, measured in Node on a server, not on a phone.

## Not built

- The biggest, or the nearest where copies move, as selectors. Nearest is by where the layout puts them. Those touching and those near are worked out as it runs (step 464).
- Reading a separate entity. Entities still see each other through events only.
- A curve per arrow (an overshoot, a bounce). Every change eases.
- Changes that are not numbers do not cross over: how many copies, which layout, a swapped shape, a blend.
- A chart saved with a component of one's own: Save as component leaves it behind.
- A copy of a shape (Duplicate) follows the states of the one it was made from, rather than having its own.
- Groups nested in a group: the copies of the outermost are the ones with states.

**As built (steps 336 and 337).** A first state is one state, opened to be named, with nothing joined to it. Machines ready made (Excite, Toggle, Hold, Charge, Cycle, Sleep) are data, `RECIPES` in `web/ui/chart-edits.ts`, chosen from chips beside ＋ State while the diagram is empty and then changed as any diagram.

**As built (steps 338 and 339).** A machine is added beside what a diagram has (`joined`) and joined to it by arrows or put inside a state; a diagram is kept as a machine of one's own (Save, `web/kept-machines.ts`), the diagram alone, not yet what its states move. A state opened lists what leads from it and to it.

**As built (step 340).** A state is a view of the component (`docs/mockups/state-view.html`, `docs/mockups/nested-states.html`): a state pressed marks the drawer with it (`web/ui/state-band.ts`), the component's own views show and change what that state says (`web/ui/state-lens.ts`: `lensed`, `unlensed`), and the scene is held in it (`heldIn`) until it is left, by ×, by going elsewhere or by Play. Try plays it by touching the scene, in place of the numbered pads. A state added from what a group holds while a state of the group is open is the copies' own inside it. A handle dragged on the scene in that view is the state's too. Not yet: a single thing's nested shapes having states of their own.

**As built (step 345).** After an audit of the States view for space and progressive disclosure, and the owner's answers to it.

- **A state is the whole thing in that state.** A state pressed opens the thing as it is opened anywhere, its list or its first values, held in that state; what it is there is changed where it always is. The whole entity's states too: its band stays through every shape in it. What the state says is marked in the state's colour, on the row, the tab and the value; Reset beside a value takes it back, and All's Changed is what the state changes. The States tab has no values in it, only where the state goes, what it fills, and what goes by another value.
- **One header row.** While a state is open its band stands in place of the trail: ‹, what is open in it, the states, Try, and in States ⋯ (name, by a value, duplicate, remove).
- **A transition is a line from one state to the next**, what takes it written on it. The line fills as that nears and flashes as it is taken. At the usual height these rows are the view; pulled up, the diagram. An arrow is added from a state's own rows, to another or to a new one.
- **A condition is any value, a side and a number**: any property of anything in the entity, a colour's three, a state or a value of any chart in it, the time in the state, any input and what is remembered of a tap or a hold. Several are taken with any or all. What is remembered is counted as people count it (`countedOf`: *since tap*, over 1.6 s, kept as `tapRecent` under 0.6).
- **Ready made machines** are behind a fold, a state first.
- On a larger screen States has the whole side panel.

Still not read: a separate entity, and one value against another.

**As built (step 407).** The built-in scenes made before charts (Pebble, Locket, Seasons) have them. A memory may say how far back it looks (`tapCount(hit) in 0.75`). States of another part, or of the whole, are a row in the States view that goes there.

**As built (step 464).** Two selectors go by where copies are as they move, `touching` and `near`, and a copy reads five things of its own: the gap to the closest, how many it touches, how many are near, how far across and how far down it is (`MEETING`, `src/scene/chart.ts`). What touches is a circle round each. In the editor, Whose has the two, and the view Near the five. Four scenes are made of them: `docs/meetings.md`.

**As built (step 522).** An arrow with nothing set opens on When: what it may wait for as it is said (*all lit*, *3 taps*, *2 beats*), one touch each. `times(hit)` counts an input since the state came on; the fold `total` counts copies; `orNone` is so where a selector finds nobody. A state added has a look at once, its colour in the diagram. What is asked of copies' states starts at *all*. Ready made for a group: Fill and Spread.

**As built (step 524).** An arrow may read a rule: a line of formula on the entity (`rules`, `src/scene/rules.ts`). Its view, Rules, shows the line and what it reads, live, and goes into those that are rules themselves. A rule each of many has (`shots.far`, step 525) is reached the same way, with how many of them it is so of.
