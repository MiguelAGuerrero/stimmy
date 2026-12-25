# Loops: capturing what the person does, and playing it back

The owner's direction after step 73, distilled into a plan. It is the first, smallest piece of a wider idea: a surface on which a person changes how signals happen over time (echo, propagation, wind-ups, loops), built from a few basic operations rather than one feature each. Loops come first. Mockup: [mockups/loops.html](mockups/loops.html) (screenshot `mockups/loops.png`).

Status: **built** (step 74), as below; the next stage, from DJ tools, is proposed.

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
- **Transport:** loops run on the scene clock, so pausing pauses them and Step steps them. They play only in Play: leaving it fades them and every sound out over 1.5 s, and they wait on their zones, playing again on the way back (step 217; before it, they kept playing in Edit).

## Where it lives

All in `web/`, beside the other sources; the engine is untouched.

- `web/sources/loop.ts`, pure and tested: `record(act)`, `close(at)`, and `due(loop, from, to)`, the acts whose time falls in a stretch of the loop's clock, wrapping at its length.
- `web/acts.ts`: one place every act passes through. The gestures, the keys and the soundboard call it instead of the Hand and the player directly; it applies the act and tells the recorder. That seam is what makes loops generic.
- `web/ui/looper.ts`: the Loop button and the rings, in the scene panel's corner, above the pads.
- `main.ts`: each frame, each playing loop's due acts are applied before the signals are gathered.

This is the "buffer and repeat" of the wider idea done in the page. When occurrences become data in the engine (a queue of future occurrences in `State`), the loop moves there unchanged in meaning; `Act` is the seam.

**As built (step 74).** As planned, with these differences:
- Acts are timed when they are applied (`performance.now()`), not from the event's `timeStamp`: a hold that begins 0.25 s into a touch comes from a timer, not an event, and one clock serves both. The difference is well under a millisecond.
- Loops replay at each engine step (`looper.step`, 1/120 s), not each frame, so replayed timing is finer than the limit below feared.
- The Inspector's pads, the keys and the gestures all act through `acts.hand`, a Hand whose holds are acts; the soundboard takes an `act` hook. `showPanels` letting go of a pad key stays on the plain hand: it is not the person's act.
- Leaving Play while recording closes the loop there, and keeps it; while armed, cancels.
- A muted loop keeps the page awake, since its time must keep moving.
- Acts carry a `value`, their strength (1 unless said): the Hand holds a value per owner and reads the strongest, and a loop replays each act at its recorded value, so a soft tap replays soft.
- A touch's strength comes from its properties (step 76): the gestures measure `centre` and `rise`, and the binding's `strength` maps them, as data.
- The looper sits above the soundboard, following its height (`--board-height`); with the board at the side in landscape, at the bottom. *(Since step 128 the pad replaces both: see "A performance pad".)*

## Limits, known

- **Replayed timing is per step.** Recording keeps exact times, but a replayed act lands on the engine step it falls in: up to 1/120 s off, not drifting (the loop's clock is the scene's). Finer needs occurrences with their own times in the engine, already on the open list.
- A tap shorter than a frame still reads for one frame, as the Hand latches it.

## Steps

1. **Acts.** `web/acts.ts`; gestures, keys and pads go through it. Nothing changes for the person. Tests: an act given is the act applied.
2. **The loop model.** `web/sources/loop.ts`, tested: record, close, wrap, holds let go at the end, an orphan stop dropped.
3. **Playing loops.** The frame loop applies due acts under each loop's owner; mute and remove let go.
4. **The button and rings**, as the mockup: armed, recording, stacked, held for Mute and Remove.
5. Check on a phone: record four taps and a hold on the circle and a pad, and see the circle pulse and the sound play on each pass while playing live on top.

## Test of success

A person in Play taps the circle four times, holds it, presses wind-up, presses ■; the circle and the sound repeat that, pass after pass, in time, while they tap the small circle live; a second loop stacks on the first; muting and removing each stop exactly what that loop was doing.

## Alignment (step 81)

Mockup: [mockups/tempo.html](mockups/tempo.html). Loops are timed in beats on one shared clock at the metronome's tempo. With the grid on (1/16), what a loop records lands on the nearest sixteenth and its length on whole beats, and it plays in step with the clock from its origin, so loops agree. A live tap is never delayed: only what the loop keeps moves (Ableton's record quantize, not input quantize). The tempo bar in Play shows the tempo (tap tempo), one measure in sixteenths, and the grid.

**As built (step 82): the grid adapts.** Each beat chooses eighths, sixteenths or eighth triplets, whichever fits all its taps best with the plainest preferred; a tap far from every line stays as played; lines are whole ticks, 12 a beat. The button reads grid auto or grid off.

**As built (step 147): strict, and whole bars.** The owner chose both: every hit's start lands on its beat's grid however far off it was played (releases still only when close), and a loop's length is fitted to whole bars: 1 or 2 beats repeat to fill one, others go to the nearest bar, a hit past a shortened end dropped as the pattern played again. The button reads grid on or grid off.

## The next stage: what DJ tools and loopers teach

DJ software and live loopers have settled most of these questions. What they teach, each as the operations above:

| Idea | From | In stimmy | As operations |
|---|---|---|---|
| **Momentary or latched** | Pioneer's Beat FX and Pad FX, the SP-404, the Kaoss Pad's Hold | press and hold: an effect while held, gone on lifting; a double tap or a lock keeps it | a gate whose control is the finger |
| **Loop roll with slip** | Serato's and rekordbox's Slip, Traktor's Loop Roll | while held, the last moment repeats; on lifting, the scene carries on where it would have been | a momentary buffer and repeat |
| **Halve and double** | every DJ's build: 4, 2, 1, ½ beats, release | a wind-up is a loop halving, a wind-down a loop doubling | a repeat whose period is driven |
| **Echo Out (freeze)** | Pioneer's Echo, Ableton's Beat Repeat | stop, and what you just did fades in echoes | split, delay, scale below 1, feedback |
| **Decay per pass** | the Blooper's and Boss loopers' feedback | each pass a little weaker: a loop fades unless refreshed | a scale below 1 on each repeat |
| **A shared clock, quantize, tap tempo** | DJ sync, Ableton's global quantize, the MPC's swing, tap tempo | loops round to beats and agree; a few taps set the tempo | a clock every repeat reads |
| **An XY pad** | the Kaoss Pad, Pioneer's X-Pad, Traktor's macros | in Play, the empty space is a pad: across sets the rate, up the decay | knobs driven by a finger's place |
| **Slicer, hot cues** | Traktor's and Serato's Slicer | a loop's or a sound's marks are its slices, each replayable | a buffer read from a mark |
| **Conditional trigs** | Elektron's "1 of 2", "every 4th pass", Fill | loops that vary over passes, still deterministic | a gate on the pass count |
| **Stems, mute groups** | Serato Stems, djay's Neural Mix, Traktor's Remix Decks | mute one input in a loop (its taps), keep the rest | a gate per input |

**Mockup of the rest** (momentary or latched, roll with slip, Echo Out, the XY pad, slices, conditional trigs, stems): `docs/mockups/dj.html`, screenshot `docs/mockups/dj.png`.

The line they draw is ours: **material** (loops, sounds) and **how it is played** (roll, echo, halve, decay, sync), with **momentary or latched** as the gesture rule across all of it. For regulation, the ones that return to calm matter most: slip (let go and you are back), decay (things fade by themselves), Echo Out (stopping is a soft fade).

**Next, in order:** (1) a shared clock with quantize and tap tempo, so stacked loops agree (built, step 81); (2) decay per pass (built, step 94); (3) halve and double on a ring's hold menu, for wind-ups and wind-downs (built, step 94); (4) momentary or latched as the rule for every effect after.

**As built (step 94):** decay and resizing are operations on a loop (`web/sources/loop.ts`), not on what it plays: a loop of taps, a loop of holds and a loop of pads fade and halve alike. Decay scales each act's strength by (1 − decay)^pass, and a source takes that strength (a sound plays quieter), so nothing in the scene knows a loop is fading. A loop keeps what it was made from, so halving down to a sixteenth and doubling back loses nothing; doubling past it repeats the recording, as a looper's "multiply" does. The ring's menu holds both: ½ and ×2, and Fade off, slow (10% a pass) or fast (30%). A faded loop removes itself. A momentary halve (held, then back on lifting) came with (4), step 99.

**As built (step 99):** momentary or latched is one helper, `momentary(button, apply)` in `web/ui/momentary.ts`: the effect acts on the press and returns its own undo; a quick tap keeps it, a hold of 300 ms or more undoes it on lifting. Mute, ½, ×2 and Fade use it; Remove does not. Unlike the mockup, a tap latches (not a double tap or 🔒), since a tap already did.

## Open, for later

- Loops that agree on length (the second loop snapping to a multiple of the first) and a shared tempo.
- Overdub: adding acts to a loop that is playing.
- Keeping a loop: saving it as a sound without audio, which the Sounds list could show.
- Binding a gesture to Loop (a two-finger hold, say).
- The other operations: echo, propagation, ramps on a repeat's period.

**As built (step 103):** the effects left the ring's menu for a row of their own. **FX** on the tempo bar shows Roll, Echo, ½, ×2, Fade and Mute. Each is momentary or latched, and acts on every loop and on what the person plays now.

The effects are one pure module, `web/sources/fx.ts`. It hears every act and gives its own back on the shared clock.
- **Echo** repeats acts half a beat apart, each 0.55 as strong.
  - **As built (step 110):** each echo also sounds further away. It sends more of itself to a shared reverb (35% for the first, up to 85%), and loses more of its top (a low-pass from 9 kHz, 0.7 lower each time). The echoes melt into a tail instead of stabbing again at full brightness. Roll's repeats stay dry.
- **Roll** repeats a live hold every quarter beat, and rolls each loop with `rollOf`, which slips back on release.

An effect's acts are marked `effect`, so loops record only what the person did. The ring's menu keeps its per-loop effects.

**As built (steps 104 to 107):** the rest of the mockup.
- **Echo Out** (a ring's menu): a loop stops into echoes of its last beat, a beat apart.
- **Stems**: chips per input or sound. In a ring's menu they act on that loop; in the FX row, on every loop (a mute group).
- **Conditional trigs**: a ring's menu opens Trigs, where each mark can play always, 1 of 2, every 4th, not 1st, in a fill (FX row's Fill) or on a seeded 50%. Acts carry a `mark` from close.
- **Slices**: the FX row's Slices; each beat of a sound is a pad playing to the next beat, as a source `sound:<id>#<n>` that loops and effects can start.
- **The XY pad**: the FX row's ✛ XY. Across is speed in steps, up is fade; it snaps back on lifting unless 🔒 Keep.

The mockup's gestures changed where they would have taken a tap from something that already had one: Trigs and Slices open from menus rather than from holding a ring or a pad.

## Mix: the loops and the effects in a view of their own

The owner found Play cluttered once every effect was in. The proposal is to keep Play quiet and move the rest into a view of its own.
- **Play keeps:** the scene, the pads, Loop with small rings, and one **Mix** button.
- **Mix:** a sheet over the lower part of the screen. The scene stays live and touchable above it.
- **Its tabs:**
  - **Loops:** cards; a chosen one opens its tools, stems and Trigs.
  - **Effects:** Roll, Echo, Fill; every-loop tools; mute groups.
  - **XY:** the tab is the pad.
  - **Slices:** each sound's waveform, cut at its beats.

Mockup: `docs/mockups/mix.html`, screenshot `docs/mockups/mix.png`.

**As built (step 109):** as drawn. Choosing a loop card scopes Roll, the loop tools, XY and Fade to that loop; with none chosen, they act on every loop, and the Effects tab says which. Live input is always rolled and echoed. A ring hold opens Mix with that loop chosen. The strip hides while Mix is open, so ● Loop is reached by closing it. The ring menu, the FX row, the tempo bar and the overlaid XY pad are gone.

## Loops in the scene

The owner found the loops unintuitive: "a config rather than something that exists in the play environment". A loop was a ring in a strip, and everything done to it happened in Mix's cards and buttons. Their answers: always listening, rather than arming a button; a mockup first, with the forms a loop could take compared.

- **Always listening:** play freely. The last bar or two shows as a faint ribbon above the pads. **Keep** (or a two-finger tap) turns it into a loop, its length fitted to the beat.
- **A loop is an orb in the scene**, where it was played. Its marks ride its rim.
  - **Tap** mutes it.
  - **Drag** places it: full strength in the middle, quieter towards the edge.
  - **Pinch** doubles or halves it, momentary or latched.
  - **Flick it away** to echo it out.
  - **Hold** opens Mix with it chosen.
- The alternatives compared: the same gestures on the strip's rings, or a looper-pedal lane per loop.

Mockup: `docs/mockups/loop-objects.html`, screenshot `docs/mockups/loop-objects.png`.

**As built (step 114):** the orbs (A), always listening, as drawn, with two defaults:
- Only an orb's rim takes touches; its middle is the scene's.
- Where it sits sets how loud it is: full within 45% of the way to the edge, then down to 15%.

Two changes from the mockup:
- A pinch held over a second goes back, rather than over 300 ms: a pinch runs on after it crosses its threshold.
- The two-finger tap to Keep is not built.


## Keep by gesture, with a rehearsal

The owner asked for keeping a loop to be "gesture based with a rehearsal view". Their answers: the gesture is for keeping a loop, and the rehearsal is an audition before keeping. Which gesture is open.
- **A gesture lifts the phrase** into the scene; there is no Keep button. The flow is drawn with a swipe up from the ribbon. A two-finger tap and a long press on empty space are the alternatives.
- **Rehearsal:** the phrase loops back as a ghost orb (dashed), in step, and nothing is kept yet. The ribbon opens into a lane.
  - Drag a handle in the lane to nudge where the loop starts or ends.
  - Pinch the ghost to halve or double it.
- **Flick it up into the scene** to keep it where it lands, or **drag it back down** to throw it away.

Mockup: `docs/mockups/rehearse.html`, screenshot `docs/mockups/rehearse.png`.

**As built (step 119):** as drawn, with the swipe up from the ribbon. Where it differs or adds:
- The lane says "↑ keep · ↓ throw away" to fit a phone.
- A pinch on the ghost always stays.
- Enter and Escape keep it or throw it away.
- Leaving Play throws a rehearsal away.

**As built (step 127):** the first loop follows the phrase's tempo. A phrase played off the app's beat looped with a gap, because a loop's length rounds to whole beats. Now, with nothing else looping and the grid on, lifting a phrase sets the tempo from its pulse and moves the beat onto its start, as Ableton's Capture does.

## A performance pad (built, step 128)

The owner, after the rehearsal: "I kind of expected an interactive surface where gestures drive the looping and modification of each signal, but this just seems like an editor with extra steps." Their answers:
- **Where:** a performance pad.
- **What loops:** each signal on its own.
- **How a loop is made:** hold to loop.
- **What gestures change:** speed, halve and double, fade and mute, stutter and echo, strength and timing.

The pad:
- **A zone per signal** the scene listens to: each shape's tap and hold, and each sound. The scene plays dimmed behind it.
- **One finger plays** the signal.
- **Hold to loop:** a thumb resting in a zone, while another finger plays, catches that signal. Lifting the thumb loops it at once.
- **Two fingers change a looping zone:**
  - Pinch halves or doubles it; a twist sets its speed.
  - A drag up or down sets its strength; sideways nudges its timing.
  - Held still, it echoes; a tap mutes it.
- **Rubbing one finger** stutters it.
- **A swipe down out of the zone** fades it pass by pass.
- Every change is momentary or latched.
- It takes the place of the ribbon, the rehearsal and the orbs. Mix stays.

Mockup: `docs/mockups/perform-pad.html`, screenshot `docs/mockups/perform-pad.png`.

**Reviewed for ease of use:** `docs/mockups/perform-pad-review.html` cuts the first pad's ten gestures to three rules: a finger on a zone plays it (one zone per thing, a short press a tap, a long one a hold); a held modifier (● Loop, Roll, Echo) acts on the zones touched; a loop's ring is dragged across for speed, up and down for strength, down off the zone to fade it out (Undo), tapped to mute. Halve/double, timing, trigs and stems stay in Mix.

**As built (step 128):** the simplified pad from the review, in `web/ui/looper.ts`, replacing the ribbon, the rehearsal and the orbs. The owner chose:
- **Where:** in Play, the pad takes the lower part of the screen (the right side on a phone on its side), with the scene above it, still live and touchable. The scene centres itself in what is left (`origin` in `web/main.ts`).
- **The soundboard is gone.** Each sound is a zone of the pad.
- **Mix has no row of its own.** A looping zone's ⋯ opens Mix on that loop. A ⋯ at the end of the modifiers opens it on every loop, for the tempo, the grid, the effects and the slices.

How it works:
- **Zones:** one per shape that hears a tap or a hold (a group's copies, `tiles ×61`, are one zone, played all together) and one per sound, in a grid of two (three past six). A press gives a tap; held past a quarter second, a hold, as the scene does. A sound starts as its pad did.
- **● Loop:** what is played while it is held is caught (`web/sources/catch.ts`). Let go, each zone played becomes its own loop, from its first press to the moment of letting go (`caught`). A quick tap with nothing played latches it until the next tap. The first loop still sets the tempo from its pulse (`pulseOf` counts presses, so a tap turning into a hold, or a group's copies, count once). Catching a zone that already loops replaces its loop.
- **Roll and Echo:** held, they act on the zones played meanwhile: their live acts and their loops (`fx.rollOnly`, `fx.echoOnly` in `web/sources/fx.ts`). Held with nothing played, or latched by a tap, they act on everything.
  **As built (step 151):** a tap no longer latches them on everything. It arms them: each zone tapped then keeps Roll or Echo, on that zone only, until tapped again while armed (a hint bar has All and Done; the zone shows ⟳ or ◌; the button says "on 2"). Held, they act as before. A sound kept rolling rolls while its zone is pressed. Loading another kit drops what was kept.
  **As built (step 192):** no arming. They act on the zone in hand (the one played last), are heard as they are set, and each zone has its own rate, gap and tail, set on pictures over the pad. Held, they are on that zone and those played meanwhile; everything at once is Mix's. ● Loop draws each ring as it is caught.

  **As built (step 320):** the settings have rows of their own in the pad, always there, rather than coming up over the scene.
- **The ring:** a looping zone shows its loop as a ring at its right, the playhead going round. Dragged across, speed in steps from ½ to ×2; up and down, strength (10% to 100%, the loop's `gain`). Dragged down below the zone, its loop echoes out, and the zone offers Undo for 6 seconds. Tapped, it mutes. The badge says the length, or what is bent. Keys: arrows bend it, Enter mutes, Delete lets it go.
- Halving, doubling, fades, trigs and stems stay in Mix.

**As built (the review of step 422 on):** a loop lasts as long as the time in Play it was made in (the owner: "I don't want loops to last beyond just a play session"): leaving Play fades it out and ends it, where it used to wait on its zone.

## The stick (built, step 457)

One thumb under the scene bends what the other hand plays, only while it is pushed; mockup `docs/mockups/effect-gestures.html`. Up is a generator that runs while something is held (a roll), aside one that runs after it (an echo), down keeps the last beats played, and out past the rim leaves what sounds going by itself. A way holds a row of generators, so another musical structure is another row (`web/sources/stick.ts`).

Nothing is pressed before playing: what the person does is always remembered, and any of its last beats become a loop afterwards, of every shape at once. The rehearsal of step 119 tried this with a lane to manage and was "an editor with extra steps"; here it is one pull of the thumb. A loop is a ring over the scene's foot, not a part of a zone, so several run under what is played on top, each rested and brought back from its start.

It replaces ● Loop, and Roll and Echo on the zone in hand (steps 128, 192 and 320).

Next: an arpeggio as a way of the stick (its presses held back, `consumes`), choosing what each way holds, and whether a session has it.
