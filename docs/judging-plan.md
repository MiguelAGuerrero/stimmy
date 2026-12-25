# Judging a touch: is it a class of its own?

No. A touch that was too early, on the beat, or missed is a **derived state**, and a derived state is a computation (the owner). The engine gives general facts, formulas and states work out what they mean, and what one scene calls "too early" or "missed" is that scene's own, never the library's (the owner: "nothing that the library should afford").

`docs/mockups/judging.html` shows what it feels like. Values and an input named for judging were built and taken out within the hour (step 480).

## Why there is no fourth class

An operation that takes an input and passes it on with something extra would do one of two things:

- **attach a fact of the moment**: how strong, where, which sound. An event has these already, and they are read beside it (`tap.x`, `tap.far`, `tap strength`);
- **attach a meaning**: early, near, too long. That needs only the facts and a formula, and nothing has to travel with the input.

## Tried

On the engine as it is, with a tap at known times against a beat of 100 a minute, only `beat`, `tap.ago` and arithmetic, and a state whose arrow reads the value:

| | Written as | Came out |
| --- | --- | --- |
| how far off the beat | `2 * (b - round(b))`, `b` being `beat - tap.ago * 100 / 60` | -0.33 for a tap 0.1 s early, 0.33 for 0.1 s late, kept until the next |
| beats gone by unanswered | `floor(beat - 0.3) - round(b)` | 0 while there is still time, then 1, then 2; below 1 again with a tap |
| missed, as a state | an arrow where that is over 0.5, one back where it is under | on as the first is missed, off at the next tap |
| near a target, no beat at all | `clamp(1 - tap.far / 80, 0, 1)` | as expected |

So a miss is a computation too: nothing happened, but the time now and the last tap say so.

## The one fact missing: `tempo` (built)

`b`, the beat a tap landed on, is itself worked out, from now and how long ago the tap was (the owner: "isn't that just `tap.ago`?"), so it needs no value of its own. What it lacked was the tempo, which had to be typed in and was wrong once someone changed it. A formula now reads **`tempo`**, in beats a minute:

`beat - tap.ago * tempo / 60`

Then, in any scene's own formulas, `b` being that: too early is `b - round(b)` under -0.15; missed is `floor(beat - 0.3) - round(b)` over 0, while `beat - b` is under 4, so a scene left alone has missed nothing.

Two limits. If the tempo changes after a tap, that tap reads wrong until the next. And `beat` is the count, not when it is heard, so through a speaker that is late a tap reads late by as much.

## What is not a computation from now

What adds up over a whole session, such as Bud's petals, its run of good taps and which rings were taken, has to be remembered. That is memory, which motions and states are for, and still not a class of input.

## The two that were in the app

`tap in time` (`inTime`) and `early or late` (`offBeat`) are such meanings, given to every scene from step 454. By the same rule they were taken out, step 490:

- **No built-in scene used either.** Pebble, Locket, Heart and Light show are played by tapping in time, but read `tap steady`, whether the last four taps came evenly, which is a general memory.
- **Downbeat** has one like them of its own, `offStep`, how far a tap was from its quarter of a beat, asked for in its own inputs. It can stay, or become a formula.
- **Scenes a person kept** may link to them. Each keeps its own inputs, so those play as they did (`test/mine.test.ts`). A component or a motion linked to one and carried into a scene without it hears nothing there, as with any input of a scene's own.

`every beat`, `every bar` and `beat set` stay: they are facts of the scene's time.

## Written in a scene

A scene keeps formulas of its own by name, and links and arrows read them (`docs/scene-local-plan.md`, step 488), so "missed" can be written whole in a scene, with nothing of it in the library: `fell() = beat - tap.ago * tempo / 60` and `missed() = step(1, floor(beat - 0.3) - round(fell())) * step(beat - 4, fell())`, tried in `test/beat.test.ts`.
