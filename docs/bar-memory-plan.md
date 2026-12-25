# Remembered bars, and states that read them

Proposed, not built. Mockup, playable: `docs/mockups/remembered-bars.html`, which is Downbeat (`docs/downbeat.md`) as a chart. From the owner: "I'm surprised we don't handle rhythm and pattern detection, since don't we keep a history of events?"; "how do we interface between this enriched history and state management?"; and, asked whether a scene has one memory or each shape its own, "Both".

**What was played is history. What it means is a state. When it changes is the beat.**

## What there is

- **A thing's memory of its taps and holds** (`TAP_MEMORY`, `HOLD_MEMORY`): when the last eight were, how strong and where the last was. A chart's arrows read it (`tapCount(hit) in 2`). It knows seconds, not the beat.
- **A second memory, in the page** (`web/sources/catch.ts`, step 459): the last 16 beats of all that was played, on the shared clock, with what each act was on. It is there to be kept as a loop. The engine cannot see it, and nothing reads it as a rhythm.
- **The beat** (`src/scene/beat.ts`). `onBar` and `onBeat` are inputs, so an arrow can wait for a bar line already, with All: it is two conditions rather than one choice. The time in a state is in seconds only.
- **A chart's values**, filled and drained by its states at a steady rate.

## What the mockup adds

**A bar remembered**: the last sixteen steps and the sixteen before, each hit with its step, what it was on, and its note. A shape has its own; the scene has all.

**Four readings of it**, each 0 to 1, read by an arrow, a link or a formula as `tapCount` is:

| | |
|---|---|
| Like the last bar | the share of hits that fall where the last bar's did, on the same things, less what chance gives |
| Busy | how many steps of it are struck |
| Off the beat | the share struck off a beat with nothing on the beat before |
| Rising | busier than the bar before (over a half) or less |

**Whose**: this shape, the scene, or the kept bar. The last was found in the making: which drop it is goes by the bar that was kept, since the live one is empty after a bar of quiet.

**An arrow** is taken at once, on the beat or on the bar, and can read bars in this state.

**A state** can keep the last bar as it comes in, play the kept bar while it is on (four bars, each as played, higher, backwards, twice as fast or a rest), and forget it as it goes out. What it fills can go by a reading: Building fills energy by how like the last bar it is.

With these Downbeat's phases are six states and nine arrows, with no formulas. What it does not cover: the parts of its kit that come in with energy (`docs/component-props-plan.md` and a pattern for a kit are nearer to that), and leaning to the player's own time.

## To build, in order

1. **The bar in the engine**: a buffer of steps on the scene's beat, per entity and for the scene, fed by the inputs and by routes, in `State`. It is what `recall` is for times. `catch.ts` then can be read from it, or feed it; one memory, not two.
2. **The four readings** as motions beside the taps' (`barLike`, `barBusy`, `barOff`, `barRising`), with the scene as a selector (`of: "scene"`). They show up in links, formulas and arrows with no editor work.
3. **Arrows**: `on: "beat" | "bar"`, and `bars` read as `time` is.
4. **States keep, play and forget**: a kept bar on the chart, played by a voice as a tune is (`web/sources/tune.ts`), with the variations.
5. **Downbeat made again** from these, held to today's by `test/downbeat.test.ts`: the test that it is enough.

## Not known

- Whether 16 steps are enough. Triplets, swing and three to a bar do not fit.
- How far back: one bar against the last finds a rhythm kept, not a phrase of four bars.
- The lines (0.6 alike, 0.35 off the beat) are guesses, to be set by watching people.
- What a phrase played back does to memory: heard by the shapes it plays on, it would be remembered as if tapped. It should be marked, as a loop's acts are.
