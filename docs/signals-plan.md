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

The six words are the defaults, **with no shaping**, so everything feels as it does today. The circle's `adsr` and `transition` nodes stay where they are: they are its behaviours (a 2.5 s build, a spring), not the signal's shape.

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
- The **Project panel** gets an Inputs list: each input's name, shape and shaping, with *+ New input*.
- The **Inspector** lists what the entity listens to (its inputs), as now, with a way to add one from the list.
- The **sound editor** (the mockup, next): a sound opens on its waveform; Trim is a tool; one lane at a time, chosen from the inputs, with *+ New input*; **Heard by** replaces Drives and is worked out, not chosen.
- The **soundboard** and the Inspector's source switches no longer pick a target.

## Steps

1. **Input definitions as data**, the six as defaults with no shaping; `wordOf` and the editor read the list. Tests: the defaults match today's vocabulary.
2. **Signals and delivery**: every means gives signals; sounds, pads and sources lose their target; touches and keys carry their computed selector. Tests: a broadcast reaches every listener and only listeners; an aimed one reaches only its target; merging as before.
3. **Shaping**: shaped streams per signal and destination. Tests: a shaped `hit` rises and falls as its shaping says; unshaped inputs are unchanged.
4. **Defining inputs in the editor**: the Project panel's Inputs, *+ New input*, an entity listening to a new one.
5. **The sound editor on phones**, from the mockup: waveform first, Trim as a tool, one lane at a time over any input, Heard by.

## For the owner

1. **The metronome and the holder** would tap and hold every entity that listens to `hit` and `note`, not only the circle. Is that right, as with sounds? *Recommended:* yes, one rule for every means without a selector.
2. **Defaults with no shaping**, so nothing changes until an input is given some. *Recommended*, so step 3 changes nothing you can feel until you choose to.
3. **Where new inputs are made:** the Project panel, and *+ New input* in the sound editor's lane picker. Anywhere else?
