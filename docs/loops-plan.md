# Loops: capturing what the person does, and playing it back

The owner's direction after step 73, distilled into a plan. It is the first, smallest piece of a wider idea: a surface on which a person changes how signals happen over time (echo, propagation, wind-ups, loops), built from a few basic operations rather than one feature each. Loops come first. Mockup: [mockups/loops.html](mockups/loops.html) (screenshot `mockups/loops.png`).

Status: **proposed**, for the owner to approve. Nothing built.

## The wider idea, distilled

Today a signal lives for one frame: it is delivered and gone. To work on signals, a signal must be something that can be kept, delayed and sent again: an **occurrence**, with a time, a value, where it came from, and who it is for. A few operations on streams of occurrences then compose into everything the owner described:

| Operation | Does |
|---|---|
| Delay | moves an occurrence later |
| Scale | changes its value (dampen, accent) |
| Split, merge | one stream to many, many to one |
| Gate | lets occurrences through while a control signal is open |
| Buffer | records a stream, then replays it |
| Repeat | replays on a period |
| Deliver | the last step: the selector picks listeners; may set a delay and value per listener (by distance) |

Every operation's settings are knobs the modulation system can drive, and feedback is allowed only with a gain below 1, so it always dies away. Then: echo is split, delay, scale and feedback; propagation is a delivery whose delay is distance over speed; a metronome is a repeat of one tap; a wind-up is a repeat whose period is driven by a ramp; and **a loop is gate, buffer, repeat**, with the Loop button as the gate's control.

The analogues: Max and Pure Data's message domain (`delay`, `pipe`, `metro`, `gate`, `seq`, on logical timestamps), a DAW's MIDI effects and looper (Ableton's Note Echo, Capture MIDI, Looper; Bitwig's Note FX), TouchDesigner's CHOPs, and Cinema 4D's MoGraph falloff for propagation.

## Decisions (the owner)

1. **An on-screen button** arms and closes a loop, in Play mode. A gesture can be bound to it later; because the button is only a control signal into a gate, nothing underneath changes.
2. **A pad pressed in a loop plays its sound again** on every pass.
3. **Loops stack.** Several play at once, each its own length.
4. **Live only.** Loops are gone when the page reloads.
5. **Loops are not written for sounds.** A sound is one source of signals among others. A loop captures what the person does, whatever it acts on.

## The model: a loop records acts, not their consequences

What a loop captures is the person's **acts**, at the edge where the person meets the app:

- a finger or key starting or stopping a hold of an entity's input (what the Hand records: `hand.set(entity, input, owner, down)`);
- a source started or stopped (a pad pressed, its ■ pressed).

```ts
/** Something the person did, at a time. */
interface Act {
  readonly at: number;                       // seconds from the loop's start
  readonly target:
    | { readonly entity: string; readonly input: string }  // a hold on an entity's input
    | { readonly source: string };                         // a source, such as "sound:<id>"
  readonly down: boolean;                    // starts or stops
}

interface Loop {
  readonly acts: readonly Act[];
  readonly length: number;                   // seconds
  muted: boolean;
}
```

Replaying an act does what the person did: a hold goes back into the Hand under the owner `loop <n>` (the Hand already keeps owners apart, so a loop's hold and a finger's never cancel each other); a source is started or stopped. What follows is the same as when the person does it: a started sound plays and broadcasts its own marks to every listener. So:

- **Sounds are not special.** A sound is a source a loop can start, as a finger can. A source added later (a metronome in Play, a hum) is loopable the day it can be started.
- **Consequences are not recorded,** only causes. A sound's marks, the metronome's beats and other loops' acts are not the person's acts, so they are never captured: a loop playing while another records does not end up inside it, and nothing is heard twice. This is the feedback guard.

## Its life

| State | The button | What happens |
|---|---|---|
| Empty | ● Loop | nothing |
| Armed | dashed red | waits; the first act starts the recording at 0, so a loop never begins with silence. Pressed again: cancelled |
| Recording | red ■, counting | acts are kept with their times, from each event's own `timeStamp`, not the frame it landed on |
| Playing | back to ● Loop; a ring appears | pressing ■ closed it: its length runs from the first act to that press. It plays at once, from 0 |

- A hold still down when the loop closes is let go at the loop's end in the recording (the finger itself stays held, live). An act that stops something started before recording began is dropped.
- At the end of each pass, anything the loop holds is let go, so a hold never runs into the next pass by accident.
- **Mute** keeps a loop's time and gives nothing, letting go of what it holds. **Remove** lets go of what it holds; a sound it started plays out.
- **Transport:** loops run on the scene clock, so pausing pauses them and Step steps them. They keep playing in Edit, as the scene does; their controls show only in Play.

## Where it lives

All in `web/`, beside the other sources; the engine is untouched.

- `web/sources/loop.ts`, pure and tested: `record(act)`, `close(at)`, and `due(loop, from, to)`, the acts whose time falls in a stretch of the loop's clock, wrapping at its length.
- `web/acts.ts`: one place every act passes through. The gestures, the keys and the soundboard call it instead of the Hand and the player directly; it applies the act and tells the recorder. That seam is what makes loops generic.
- `web/ui/looper.ts`: the Loop button and the rings, in the scene panel's corner, above the pads.
- `main.ts`: each frame, each playing loop's due acts are applied before the signals are gathered.

This is the "buffer and repeat" of the wider idea done in the page. When occurrences become data in the engine (a queue of future occurrences in `State`), the loop moves there unchanged in meaning; `Act` is the seam.

## Limits, known

- **Replayed timing is per frame.** Recording keeps exact times, but a replayed act lands on the frame it falls in, as a finger's does: up to one frame early or late, not drifting (the loop's clock is the scene's). Finer needs gestures carrying timestamps into the engine, already on the open list.
- A tap shorter than a frame still reads for one frame, as the Hand latches it.

## Steps

1. **Acts.** `web/acts.ts`; gestures, keys and pads go through it. Nothing changes for the person. Tests: an act given is the act applied.
2. **The loop model.** `web/sources/loop.ts`, tested: record, close, wrap, holds let go at the end, an orphan stop dropped.
3. **Playing loops.** The frame loop applies due acts under each loop's owner; mute and remove let go.
4. **The button and rings**, as the mockup: armed, recording, stacked, held for Mute and Remove.
5. Check on a phone: record four taps and a hold on the circle and a pad, and see the circle pulse and the sound play on each pass while playing live on top.

## Test of success

A person in Play taps the circle four times, holds it, presses wind-up, presses ■; the circle and the sound repeat that, pass after pass, in time, while they tap the small circle live; a second loop stacks on the first; muting and removing each stop exactly what that loop was doing.

## Open, for later

- Loops that agree on length (the second loop snapping to a multiple of the first) and a shared tempo.
- Overdub: adding acts to a loop that is playing.
- Keeping a loop: saving it as a sound without audio, which the Sounds list could show.
- Binding a gesture to Loop (a two-finger hold, say).
- The other operations: echo, propagation, ramps on a repeat's period.
