# Remembered bars, and states that read them

**As built (step 462): one richer event, and one memory of it.** 1, 2 and most of 5 below; 3 and 4 not yet. It came out simpler than planned, after the owner asked "What part of this proposal requires we introduce anything new?" and "Why wouldn't a event carry the sound itself?":

- **An event carries its sound** (`Signal.sound`, `src/scene/inputs.ts`): which sound it was, by name, and how loud, high and rough as it landed. Not the audio, which stays where it is played. It already said how strong, whose, where and on what. A finger has no sound, so where in the scene it lands says it: up is high, right is rough. A scene that asks for none of it hears what it did.
- **One memory, not two** (`src/scene/bars.ts`): the scene keeps what landed, each with its step of the beat, for two bars. A shape's own memory is the part that reached it. Nothing is kept where nobody listens. When the beat is set again, what is remembered is counted again, so the four taps that set a pace are its first bar.
- **Read as inputs**, as the beat is, rather than as motions: `barLike`, `barBusy`, `barOff`, `barRising` for the thing that listens, `sceneLike` and the rest for the whole scene, and `barHeard` as a bar ends. So links, formulas, mappings and arrows have them with no work in the editor and nothing new in the engine's nodes. An arrow waits for a bar with `barHeard` and All.
- **For a scene that draws the bar** (`BAR_STEPS`): `barHighs`, how high each step was in one number (`stepOf` reads a step of it), and `lastLoud`, `lastHigh`, `lastRough`.
- **A build-up** is no event: it goes on, so it keeps its live signals (`heardLoud`, `heardHigh`, `heardRough`), beside this.

Off the beat was made stricter than the mockup's: the share of a bar's beats that are jumped over, with something struck just before and nothing on them. Hats between kicks are not off the beat; a rhythm pushed ahead of it is.

Not covered: the copies inside one group share its memory; sounds a scene strikes itself are not remembered, only what is played to it; what a loop plays is, as if by hand; bars of more than four beats show their first sixteen steps in `barHighs`; and `web/sources/catch.ts` still keeps its own 16 beats for the stick.

What follows is the plan as it was proposed. Mockup, playable: `docs/mockups/remembered-bars.html`, which is Downbeat (`docs/downbeat.md`) as a chart. From the owner: "I'm surprised we don't handle rhythm and pattern detection, since don't we keep a history of events?"; "how do we interface between this enriched history and state management?"; and, asked whether a scene has one memory or each shape its own, "Both".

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
