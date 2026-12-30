# What was sent, remembered

A formula could read the last tap and nothing before it, so touches could not build on one another: a second tap ended what the first had begun. Now any shape may **send**, everything sent is **remembered** for a while, and any shape's formula reads **all of it at once**. Built, step 518; scene **Answers** (`web/scenes/answers.ts`).

The words are *sends* and *sent*, not *sounds*, because a sound here is something heard (`voice`), and what a shape sends may be silent.

## To send

`sends`, 0 to 1, is a property of a shape as its size is, found under All. Each time it comes on, that is kept: when, from where, how strongly, by whom and from which group. In it `tap` is only the step a tap lands on, and `tap.far` is from where the shape is by then.

    tap * (tap.far < radius)                               it is touched
    0.6 * sum(sent.strength * arrives(200))                 it answers all that reaches it, going 200 pixels a second
    0.6 * most(sent.strength * arrives(200)) * (sum(sent.mine * (sent.ago < 0.3)) == 0)
                                                            it answers the strongest, then rests for 0.3 s

## To read what was sent

`sum`, `most` and `least` are worked out for each thing sent. Inside them, and nowhere else:

| | |
| --- | --- |
| `sent.ago` | seconds since it was sent |
| `sent.strength` | how strongly, 0 to 1 |
| `sent.far`, `sent.dx`, `sent.dy` | how far this shape is now from where it was sent, in the scene's pixels |
| `sent.mine`, `sent.kin` | 1 where this very shape, or one of its group, sent it |
| `arrives(speed)` | 1 on the one step it gets here, never for what this shape sent |

So a contour needs no shape of its own: `most(sent.strength * max(0, 1 - abs(200 * sent.ago - sent.far) / 30))` is how much of one is passing, and where two cross both are seen.

## What it answers

| What failed | Now |
| --- | --- |
| a second tap before the first is done | each is kept, and arrives by itself |
| a shape dragged, or sending because of what happened to it | where it stood as it sent is kept; where it stands now is what is reached |
| answers to answers: 7, 49, 343 terms for eight shapes | one formula, whatever the round: it reads the round before from the list |
| a shape in another group | one list for the entity, places in the scene's pixels whatever a group is moved, turned or scaled by |

## How it is made

- **`log`**, a primitive (`src/core/log.ts`): what happened to several things, one list, oldest let go. It takes in at the end of a step, so it is read as of the step before, and a loop may go through it.
- **`among`** goes through a log as it goes through other shapes (`log`).
- **`src/scene/sent.ts`** makes both from the formulas, and where each shape stands. A scene that has none of it gets no node.

## What it costs, and where it ends

Milliseconds a step on the machine it was built on, of the 8.3 there are at 120 steps a second:

| shapes | nothing sent | sent by a tap | every one answering |
| --- | --- | --- | --- |
| 8 | 0.02 | 0.04 | 0.2 |
| 24 | 0.03 | 0.04 | 0.8 |
| 60 | 0.05 | 0.13 | 2.2 |
| 150 | 0.31 | 0.45 | 6 |

Answers, with 61 tiles that each read it twice and five that answer, takes about 1.7 with sixty under way, 0.7 played as a hand would. So: many may read, some two dozen may answer.

- **128 are kept, for 12 seconds.** Eight that never stop answering fill that in 5 seconds and 24 in 1.5, and what was sent before is forgotten, on its way or not.
- **Adding up can go on for ever.** With n shapes, an answer of 1 / (n - 1) of what arrives or more never dies out. `most`, and a rest, always do. What is under 0.02 is not sent.
- **An entity hears itself.** Two entities of a scene do not hear each other.
- **A shape is its middle.** Something arrives as it gets to the centre, whatever the outline.
- A layout has no one place, so only a shape or a copy reads how far; a curve along a shape reads none of it.
