# Signals: defined inputs, broadcast unless scoped

The owner's direction after step 53, distilled into a plan. It replaces "a sound drives one entity" with signals that every listener hears, and makes the vocabulary's six words the defaults of a list a person can add to. The sound editor's phone redesign (`docs/mockups/sound-focus.html`) is built on it.

Status: **proposed**, for the owner to approve. Nothing built.

## The owner's model, distilled

1. **An input is defined once:** a name, a shape (moment, span, level, direction), and its **shaping** (attack, decay, sustain, release; or smoothing for a level). Shaping lives on the input only: every listener gets the same shaped signal. Beats, holds and the rest are just the defaults.
2. **A signal is an input given a value, with or without a selector.** The selector says which entities it is for.
   - **No selector: broadcast.** Every entity that listens to the input hears it. A sound effect has none, so a sound is heard by everyone listening to its inputs.
   - **A computed selector: aimed.** A touch is a scoped signal: its selector is worked out for it, from what the finger is on.
   - **Authored selectors later** (by name, tag, parent, nearness) scope a broadcast to some entities. Not now: for now, everything without a computed selector broadcasts.
   - So aiming and broadcasting are **one mechanism**: deliver to the entities that listen to the input *and* that the selector picks, where no selector picks everyone.
3. **Entities are told apart by what they listen to.** An entity declares the inputs it hears. To reach only the storm, use an input only the storm listens to (until selectors can name it).
4. **Behaviours stay each entity's own.** A rack or preset is a reusable node structure; an entity that uses one owns its instance and its tweaks, which are not broadcast. "Release" or "spring" is an abstract structure, and each entity that uses it is an implementation. Racks already work this way: nothing new is needed.

| | Shared by every listener | Owned by each entity |
|---|---|---|
| What | the **input**: name, shape, shaping | its **behaviours**: racks and devices, with its own settings |
| Example | `hit`: attack 0.01 s, decay 0.3 s | the circle swells 40 px and springs back; the small circle 18 px |
| Where | the project's input definitions | the entity's definition, as now |

## How it lines up with Unity and Unreal

The model is close to what both engines do; each part has a counterpart.

| stimmy | Unreal | Unity | Notes |
|---|---|---|---|
| **Input definitions** with a shape | **Enhanced Input**: an *Input Action* asset with a value type (bool, axis 1D/2D/3D) | **Input System**: an *Action* with a type (Button, Value, Pass-through) | Both define an input once, as data, apart from the device that makes it and the code that reads it. |
| **Shaping on the input** | *Modifiers* on the action (dead zone, scale, smooth, negate) | *Processors* on the action or binding (normalize, scale, deadzone) | Same place: shaping belongs to the input, so every reader gets it shaped. Theirs shape a device's raw value; ours also shape it over time (an envelope), which is more like a synth's. |
| **When a press counts** (the press recogniser, tap vs hold) | *Triggers*: Pressed, Hold, Tap, Pulse, Chorded | *Interactions*: Tap, Hold, SlowTap, MultiTap, Press | Settles the open tap-and-hold question in the same layer. |
| **Broadcast to listeners by name** | **Gameplay Message Subsystem** (in Lyra): broadcast on a Gameplay Tag *channel*; listeners register for a channel, exactly or by its parent tag. Also *event dispatchers*, one to many. | No built-in bus. Unity's own guidance is **ScriptableObject event channels**: an asset per channel that senders raise and listeners subscribe to. | The input's name is the channel. The sender doesn't know who listens. |
| **A touch's computed selector** | Hit result under the finger or cursor; the actor hit gets *OnInputTouchBegin* / *OnClicked* | **EventSystem** raycasts the pointer and sends the event to the object hit (`IPointerDownHandler`) | Both aim pointer input by hit-testing, which is what our touch already does. |
| **Authored selectors** (later) | *Gameplay Tag queries*, actor tags, collision channels | *Tags* and *Layers* (`LayerMask`) | How both scope "which things respond" without naming each. |
| **Behaviours, owned per entity** | *Actor Components* and Blueprint classes, with per-instance editable values | *Components* on prefabs, with per-instance overrides | A reusable structure, instanced and tuned by each owner. |

Where stimmy differs: in both engines input arrives at a *player* (a controller, a `PlayerInput`) and gameplay code passes it on. Here inputs go straight to entities by name, like MIDI in *omni* mode, where every instrument hears every channel. A MIDI channel is a selector too, which is one way authored selectors could look later.

## What changes

**Input definitions** (`web/inputs.ts`, growing from `web/vocabulary.ts`): a list kept with the project, as plain data.

```ts
interface InputDefinition {
  readonly shape: Shape;            // moment, span, level, direction
  readonly label: string;           // "beat"
  readonly meaning: string;         // "a beat"
  readonly shaping?: Shaping;       // none: the raw value, as today
}
type Shaping =
  | { attack?: number; decay?: number; sustain?: number; release?: number } // moment, span
  | { smooth?: number };                                                     // level, direction
```

The six words are the defaults, **with no shaping**, so everything feels as it does today. (Since step 218 a drag is a default too, and where it is has shaping: it slides.) The circle's `adsr` and `transition` nodes stay where they are: they are its behaviours (a 2.5 s build, a spring), not the signal's shape.

**Signals** (`web/signals.ts`): what every means gives each frame.

```ts
interface Signal {
  readonly input: string;
  readonly value: number;
  readonly to?: readonly string[];  // the selector, worked out; none: everyone listening
}
```

Each frame, `deliver(signals, scene)` gives every entity that listens to an input (its `exposes.inputs`) the signals for it that are not aimed elsewhere, merged as now (the largest; for a direction, the largest lean). It replaces the per-entity `inputs` filling in `main.ts`.

| Means | Today | With signals |
|---|---|---|
| A sound, a soundboard pad | drives its one target | **broadcast** |
| The metronome, the holder | feed one target | **broadcast** |
| A touch on an entity | that entity | **aimed**: the entity under the finger |
| F and J keys, the Inspector's pads, the Graph's pads | the selected entity | **aimed**: the selected entity |
| Routes (`excited → small circle.hit`) | aimed by the route | unchanged: a route names its target |

**Shaping** is applied on the way: each shaped signal is stepped through a small patch built from the input's shaping (the library's `adsr` for moments and spans, a smoother for levels), like the metronome's patch. One shaped stream per signal and destination, so a touch on the circle and one on the small circle each get their own envelope. The engine stays pure and receives values by name, as now.

**The editor:**
- **No panel for making inputs yet** (the owner). New inputs are added as data for now. What matters is that **nothing is written for the six**: every part of the app reads the definitions, so a seventh works everywhere the day it is added.
- The **sound editor** (the mockup): a sound opens on its waveform; Trim is a tool; one lane at a time, chosen from the defined inputs; **Heard by** replaces Drives and is worked out, not chosen.
- The **soundboard** and the Inspector's source switches no longer pick a target.

## Nothing hard-coded to the six

Where the app names a default input today, and what replaces it:

| Today | Replaced by |
|---|---|
| A touch gives `hit`, then `note` after 0.25 s (`web/ui/gestures.ts`); `GESTURES = ["hit", "note"]` and the F and J keys in `main.ts`; the Inspector's and the Graph's pads | **Bindings** (below): a touch's tap and hold, and each key, are bound to inputs as data |
| The metronome drives `hit`, the holder `note` (`web/sources/index.ts`, `main.ts`) | each source's input is a setting, from the definitions |
| The clip editor's lanes: `MOMENT = "hit"`, `SPAN = "note"`, `LEVELS = [expression, mod, bend]`; shapes told by name (`word === "bend"`) | one lane per input the sound uses, any input; the shape is always read from the definition |
| The wand gives `hit` and `note`; recording gives `hit` and `note`; the follower draws `expression` (`analyse.ts`, `marks.ts`) | they give **a moment, a span, a level**: the caller says which inputs (the lane in hand, or a default named in the definitions) |
| `VOCABULARY` is a constant with a closed type (`WordName`) | a list read at run time; types speak of `string` and `Shape` |

The six stay as the defaults, and the circle and the example sound still use them by name: an entity or a sound naming the inputs it uses is data, which is the point.

## Core design: what to take from Unity and Unreal

Proposals for the engine (`src/`), each with the idea it comes from. All keep the core pure: data in, data out, memory only in `State`.

1. **Input definitions belong to the scene, as data** (Unreal's Input Action assets, Unity's Actions). `SceneDefinition.inputs` holds them; `createScene` checks every entity's inputs against them. An entity lists the inputs it listens to by name; their shape and range come from the definition, once, instead of each entity repeating a range.
2. **Delivery moves into the engine** (Unreal's message router and Unity's EventSystem are engine services). `stepScene(scene, signals, dt)` takes a list of signals, `{input, value, to?}`, instead of a map of inputs per entity; it works out the listeners, applies the selector, and merges by the input's shape. `web/` only says what happened.
3. **Routes become signals the scene makes.** A route (`excited → small circle.hit`) is an aimed signal whose sender is an event. One path for everything that reaches an entity, whether from a finger, a sound or another entity, so selectors and shaping apply to routes too.
4. **Shaping is a patch the engine keeps** (Unreal's Modifiers, Unity's Processors). Each input's shaping is built into a small patch from the library's responses (`adsr`, `transition`, `limitRate`, which the compiler already uses for link shorthand), with one shaped stream per input and destination, its memory in the scene's state.
5. **Bindings as data, outside the engine** (Unity's bindings and interactions, Unreal's mapping contexts and triggers). In `web/`: `{means: "touch", interaction: "tap", input: "hit"}`, `{means: "touch", interaction: "hold", input: "note"}`, `{means: "key f", input: "note"}`. The press recogniser reads the interactions, which is where the tap-and-hold question is settled. Sets of bindings can differ by mode later (Unreal's mapping contexts, with priorities), such as Edit and Play.
6. **Names that can nest** (Unreal's Gameplay Tags). Allow dotted names now (`weather.thunder`), matched exactly. Later, listening to `weather` can hear all of it, and the same matching serves selectors over entity tags. Deciding the form now costs nothing and avoids renaming later.
7. **Selectors as one field that grows** (Unreal's tag queries, Unity's tags and layers). `to` is a list of entity names now, worked out by hit-testing or selection; later it can also be a query (`{tag}`, `{parent}`, `{near}`), with the engine resolving it in the same place.
8. **Already right, keep it** (prefabs and their overrides): a rack use names the library rack and only the settings it changes, so an improvement to the library reaches every entity, and an entity's tweaks stay its own.

## Steps

1. **Input definitions as data**, the six as defaults with no shaping; `wordOf` and the editor read the list. Tests: the defaults match today's vocabulary.
2. **Signals and delivery**: every means gives signals; sounds, pads and sources lose their target; touches and keys carry their computed selector. Tests: a broadcast reaches every listener and only listeners; an aimed one reaches only its target; merging as before.
3. **Shaping**: shaped streams per signal and destination. Tests: a shaped `hit` rises and falls as its shaping says; unshaped inputs are unchanged.
4. **Bindings and roles**: nothing names a default input in code (the table above). Test: a seventh input, added as data only, can be bound to a key, marked on a sound and heard by an entity.
5. **The sound editor on phones**, from the mockup: waveform first, Trim as a tool, one lane at a time over any input, Heard by.

With the core design adopted, steps 1 to 3 are in `src/scene` (definitions, delivery with routes folded in, shaping), and step 4 in `web/`.

**As built (steps 1 to 4, step 54 in `docs/implementation-steps.md`):**

- `src/scene/inputs.ts` holds `InputDefinition` (`shape`, `label`, `meaning`, `shaping`), `Signal` (`{input, value, to?}`), the merge by shape and `reaches`. `SceneDefinition.inputs` holds the definitions; `createScene` checks each shape, that each shaping builds, and that every listener's range for a defined input is its shape's range. An input an entity listens to that the scene does not define stays private to it, as before.
- `stepScene(scene, signals, dt)` delivers: `gather` gives each entity the signals it listens to and that reach it, merged by shape (a direction by the larger lean, the rest by the larger). Routes push aimed signals into `scene.pending`, delivered next step with the rest.
- Shaping is a small patch per entity and input, built from the preset the definition names, whose input is `signal` and whose output is `value`; its state is in `scene.shaped`, and `isSceneSettled` waits for it. A moment's shaping must open its gate on the signal and close it at 0 (`trigger: {on: "signal", off: 0}`) with no sustain: a moment lasts one step, so a plain gate would close at once.
- `web/vocabulary.ts` holds the six as `DEFAULT_INPUTS`, `SceneDefinition.inputs` in `web/scene.ts`; the page calls `useInputs(world.inputs)` and reads only `wordOf` and `inputNames(shape)`. Pressure moved after build-up, so the first level, which the loudness follower draws onto, is still `expression`: an order in data, not a name in code.
- `web/bindings.ts` binds a touch's tap and hold and each key to an input; `played(bindings)` gives the pads. The metronome and holder give `out`, and which input that is, is their setting (the tap and hold bindings by default). The wand, recording and the example sound mark the scene's first moment and first span (`markWords`); the clip editor's level lanes are every level and direction, their shape read from the definition.
- Sources and sounds lose their target and are broadcast: a sound shows **Heard by** (every entity listening to its marks) where Drives was, and its row says who hears it. A sound kept before this step still has `target`, ignored. Touches, keys and the Inspector's sliders are aimed at their entity.
- The test that a seventh input, given as data only, is bound, marked and heard is `test/seventh-input.test.ts`.
- Bindings are one set, not per mode.

**As built (step 5, step 55):** on a phone, choosing a sound opens it on its own (‹ Sounds goes back), on its wave with every lane previewed on it: beats as lines, holds as a band along the bottom, levels as a line. Under it, one row per input it uses; a row opens that lane. Three jobs along the bottom: **Trim** (the handles and the Start and End fields appear only here; Trim and Trim silence), **Lanes** (chips over every defined input; only the chosen one's lane shows, the others faint on the wave; Wand, Record, and Follow loudness for a level, which follows onto the chosen level) and **Heard by** (who hears each input). A chosen mark or point draws a dashed guide with its time through the wave and the lane. The toolbar shows only the job's buttons. A larger screen keeps every lane and the full toolbar, and gains the chips, which choose the input the beat and hold lanes edit. Since step 56 an open sound fills the phone's screen, instead of sharing it with the scene as the mock had it; **Preview** plays it over the whole scene (the owner's change). Not built from the mock: the input's shaping under its lane, and ＋ for a new input (the owner: no panel for new inputs yet).

## For the owner

1. **The metronome and the holder** would tap and hold every entity that listens to `hit` and `note`, not only the circle. Is that right, as with sounds? *Recommended:* yes, one rule for every means without a selector.
2. **Defaults with no shaping**, so nothing changes until an input is given some. *Recommended*, so step 3 changes nothing you can feel until you choose to.
3. **The core design** above: adopt it, or some of it? *Recommended:* 1 to 5 now, as they are what the steps need; 6 and 7 as decisions about form, built later.

**As built (step 97): mappings.** Besides a feed, an input can now reach a component's properties directly through a mapping: a rack that hears one input word and sets its targets, each over its own range, in a mode (set, nudge, toggle, hold). It hears a broadcast as a feed does, once assigned. See `docs/mappings-plan.md`.

**As built (step 455): overlapping taps.** Merging hid a tap that began while another was on. `createLandings` (`web/landings.ts`), run on a step's signals, gives each landing a step of nothing and then its own strength and place: a signal says for whom it is not merged (`Signal.aside`), and `gather` counts it as 0 there. Whose a signal is (`by`) is untouched, so copies and played voices hear every finger as they did. Only a tap is told apart so: a hold begun during another's was a tap first.
