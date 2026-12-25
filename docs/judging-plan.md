# Judging a touch: one computed value, and a miss

Built for a tap and the scene's beat, step 480 (the owner, of the mockup `docs/mockups/judging.html`: "It feels right"). Notes marked **As built** say where it differs. A list of notes and a moving value are not built.

Judging says what a touch meant: on the beat, early, late, too long. The owner's reading is the one used here: it is a **computed value**, not a category of its own.

## The model

- **One value, `off`**: how far a touch was from what was expected, from -1 (as early, or as much under, as still counts) through 0 (exactly) to 1. It is worked out as the tap lands and kept until the next.
- **One event, `missed`**: what was expected passed and nothing answered it.

Everything else is read from the value, in a formula or on an arrow between states:

| What is meant | How it is read |
| --- | --- |
| how well it was in time | `1 - abs(tap.off)` |
| perfect | `abs(tap.off) < 0.2` |
| early, late | `tap.off < 0`, `tap.off > 0` |
| a tap nobody asked for | `abs(tap.off) == 1` |

It belongs to the scene, so everything in it reads the same answer and moves in its own way. It sits beside an input's shaping. Shaping changes the input; judging leaves it as it is and adds a value. A tap is judged as it was given, since smoothing blurs when it came; a hold or a breath after shaping, as it is felt.

## As built: a tap and the beat

- **`tap.off` and `tap.timed`**, words a formula reads (`src/library/senses.ts`): how far the last tap on that thing was from the beat, -1 to 1, and how well on it, 1 to 0. Two words rather than one: before the first tap both are 0, neither early nor late and on nothing, which one number could not say.
- **Each thing keeps its own.** The scene gives only how far off *now* is (`OFF_NOW`, `src/scene/beat.ts`), and each keeps it as a tap lands on it. So nothing had to be put on the tap.
- **Memories too**: `tap early or late` and `tap on the beat`, motions linked and read by an arrow between states as tap count is, a copy's own where copies have states.
- **`missed beat`** (`beatMissed`), an input of the scene's: a beat that passed with no tap on it, up to a bar after the last tap, so a scene left alone is never told it missed. A tap answers only the beat it is on.
- **`room`** on the scene's `beat`: how much of half a beat is on it, 0.6 where it does not say, as `tap in time` always had. It is not in the editor yet.
- `early or late` (`offBeat`) stays as it was, one for the whole scene and a half beat to its end, so that scenes that use it do not change.

## What it is judged against

An input's definition would say, as data, what it is judged by and how much room there is:

```ts
hit: { shape: "moment", judged: { by: "beat", room: 0.16 } }
```

`by` is the scene's beat (or a part of it), a list of notes such as a voice's tune, or a value that moves, such as a guide for the breath. A place to touch and a strength to reach fit the same shape, later.

## What the engine did before

- **It already works this way for the beat.** `offBeat` is worked out as a tap lands and kept until the next, and `inTime` is worked out from it (`src/scene/beat.ts`).
- **An arrow can read it, a formula cannot.** `4 + offBeat` is refused; a formula's words are a fixed list, and `tap.off` would join `tap.ago` and `tap.x`.
- **Before the first tap it is 0, which means exactly on the beat.** It has to say there is none yet.

## Where a computed value is not enough

1. **It cannot start anything.** Two taps equally late give the same value, so nothing changes. What plays on each tap is played by the tap, as strong as the value says.
2. **It is one value for the whole scene.** A tap on one shape changes it for the others. Two fingers, or two players, need it on the tap itself, as what a sound is like already is (`Signal.sound`).
3. **A miss has to remember.** It must know which moments were answered, and one tap may answer only one. Between two notes close together, a value alone would count one tap for both.
4. **What goes on needs neither.** A breath is judged as it goes: nothing to keep, and no miss.

So the simpler version holds, with 3 the only part that is more than a computed value.

## Steps

1. `tap.off` as a word in formulas, with no value before the first tap (built).
2. `missed`, for the beat (built).
3. A list of notes as what is expected, and Bud's rules moved onto all three: its `good`, `perfect`, `wide`, `missed` and `stray` are written out by hand today.
4. A moving value as what is expected, for a breath.

## To decide

- Where its room is set in the editor. An input's shaping has no view either, so this could be the first thing in a view of an input.
