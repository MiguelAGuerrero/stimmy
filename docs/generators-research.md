# Generators: an audit, and the patterns DAWs and game engines use

The owner, after step 151: Roll and Echo "generate signals"; this "could just be generalized ... a generator ... akin to an arpeggiator that produces signals over time, and you can visualize that". The mockup is [mockups/generators.html](mockups/generators.html). This note audits how the code does Roll and Echo today, sets it beside the way DAWs and game engines build the same behaviour, and recommends a shape for generators before any of it is built.

Claims about other products are the writer's own knowledge, not checked again for this note. The behaviour each one names is long-standing and well known, but check the names and versions before relying on one.

## 1. What the code does today

Two kinds of stream run through stimmy:

- **Acts** (`web/acts.ts`): what the person does. An act is a target (an entity's input, or a source such as a sound), down or up, a strength, and an owner (`"pointer 1"`, `"loop 2 pointer 1"`, `"... echo 3"`). Every act goes through one door, `createActs().apply`, which has listeners and one gate. **An act is a MIDI note in all but name:** note on and off, velocity, and a channel-like owner.
- **Signals** (the engine, `src/`): continuous values the scene steps 120 times a second. Its generators (`src/library/presets/generators.ts`: `oscillator`, `cycle`) take time and give a value. They are a DAW's modulators (an LFO), not its note generators.

Roll and Echo work on acts, in `web/sources/fx.ts`, wired up by the looper (`web/ui/looper.ts`, around line 1195):

| | How it works | Where |
|---|---|---|
| Echo | Each act heard is scheduled again `ECHO_GAP` (½ beat) later, ×`ECHO_FEEDBACK` (0.55) as strong, until it fades below `FADED`. Each echo sounds darker and wetter (`echoColour`). | `hear` → `queue`, given back by `due` |
| Roll, live | A hold started while rolling toggles off and on every `ROLL/2` beats until it is let go; the original's changes of strength are held back by the gate while it is off. | `hear` → `repeats`, `due`, `passes` (gate) |
| Roll, on a loop | The loop's next `ROLL` beats played over and over, then back to where it would have been (a DJ's loop roll with slip). | `rollOf` + `reshape` in `web/sources/loop.ts` |
| Echo Out | A stopped loop's last acts echoed once a beat as a fade. | `echoOut` |
| Per zone (step 151) | Closures `echoOnly` and `rollOnly`, set by the looper from the zones picked; `endRepeat` when a finger lifts. | `fx.ts`, `looper.ts` |
| Feedback guard | What an effect makes is marked `effect: true`: no effect hears it, and no loop records it. Loops record causes. | `acts.ts`, `fx.ts`, `loop.ts` |
| Clock | Beats counted in `looper.step(dt / period)`, called from the 120 Hz stepper; acts done in the step whose time passes them. | `looper.ts` `step` |

What is good, and matches established practice:

- **One door for acts, and listeners on it.** This is a DAW track's MIDI input, and the only place a note processor needs to sit.
- **Loops record causes, not effects.** Ableton Live records a track's MIDI *before* its MIDI effects, and the arpeggio plays again on playback. stimmy does the same.
- **A loop roll is not a note repeat.** DJ software and Ableton's Beat Repeat repeat a *slice of what is playing*; a pad's note repeat repeats *what is held*. The code already keeps the two apart.
- **Strength is velocity throughout**, and conditional trigs (`playsOn`) are Elektron's, with a seeded "50%" so that a given pass always gives the same answer.

What does not scale to generators:

1. **Effects are hard-coded, not devices.** `Fx` is one global record: a boolean for echo, a number for roll, constants for gap, feedback and rate. Two echoes with different settings are impossible, and their order cannot be chosen. Adding an arpeggiator means adding a third mode by hand.
2. **Three ways to make acts over time** for one idea: a timed queue (Echo), toggling repeats (Roll), and a reshaped loop (loop roll, Echo Out). Each has its own state, keys and edge cases (`endRepeat`, `passes`, `setRoll` handing holds back).
3. **Scope is a predicate, not placement.** Step 151 picks zones by setting `rollOnly` and `echoOnly` closures. In a DAW, an effect is on a track because it sits in that track's chain. Here "on Bubble" is a filter on a global effect.
4. **Nothing can ask "what will this make?"** The queue and the repeats are internal and change as time goes on. The mockup's ticks, step lane and dashed hits need a pure question: *given these inputs, what acts fall between beat a and beat b?*
5. **Timing is one step coarse.** Acts are dispatched in the 120 Hz step whose time passes them, and sounds start "now" in Web Audio, so a hit can land up to ~8 ms late, plus however late the frame runs. That is fine at a ½-beat echo. A 1/32 arpeggio at 160 bpm is 47 ms between hits, where ±8 ms of jitter starts to be heard as flamming. `docs/live-events-assessment.md` already says to measure timing first.
6. **Owners are strings with meaning in their prefixes** (`"loop "`, `" echo k"`). They work, but a chain of processors would make them longer and easier to get wrong.

## 2. The established patterns

### DAWs: the note effect (MIDI effect) chain

This is the pattern the owner described, and every major DAW has it:

| Product | What it is called | Members (abridged) |
|---|---|---|
| Ableton Live | MIDI Effects, a chain before the instrument on a track | Arpeggiator, Chord, Note Length, Random, Scale, Velocity; Note Echo (a Max for Live device) |
| Bitwig Studio | Note FX; and Note Grid (modular) | Arpeggiator, Echo, Note Repeats, Multi-Note, Randomize; Note Grid patches notes and CV together |
| Logic Pro | MIDI FX slots | Arpeggiator, Note Repeater, Chord Trigger, Randomizer, Modulator, Scripter |
| Reason | Player devices, stacked above an instrument | Dual Arpeggio, Note Echo, Scales & Chords |
| Maschine, MPC, Push | Note Repeat on the pads | Maschine puts **Note Repeat and Arp in one mode**, with the same Rate, Gate and Swing |

What they share:

- **A note processor is a function of notes in, transport time and its own state → notes out.** In plug-in APIs (VST3, AU MIDI effects, CLAP note ports, JUCE's `processBlock` with a `MidiBuffer`), each event has an offset in samples within the block, and the processor reads the tempo and the beat position from the host.
- **They are devices in an ordered chain on a track**, with bypass and presets. Echo, Repeat and Arp are siblings of one kind. Maschine merging Note Repeat with Arp is the clearest precedent for "Roll is an Arp preset".
- **The arpeggiator's settings are nearly universal:** order (up, down, up-down, as played, random), rate in note values with triplets and dotted, gate, swing, steps or a pattern with a velocity each, octaves or transposition, and retrigger (restart on a new note, or keep its place on the bar).
- **Recording takes the input, and Print takes the output.** Ableton captures an arp's output only by routing one track's MIDI into another; Logic and Bitwig bounce in place. Print is a separate act, which matches the mockup.
- **Seeing the output is not common.** Most show it only once printed. FL Studio's ghost notes and Bitwig's Note Grid are the nearest to a live view. Dashed hits before Print would be a step past the usual, and need finding 4's pure query.
- **Step generators that drive parameters are a separate family:** Bitwig's Steps modulator, Elektron's per-step parameter locks and LFOs, Ableton's Max for Live LFO and Shaper. The mockup's "level out" is this.

### Game engines: triggers, a quantized clock, and spawners

| Engine | Pattern | Nearest to |
|---|---|---|
| Unreal MetaSounds | **Triggers are a type of their own**, apart from floats, and accurate to the sample. Small trigger nodes compose: Trigger Repeat (a period), Trigger Delay, Trigger Sequence, Trigger Counter, Trigger Route, Trigger Accumulate | A generator built from parts: Roll = Repeat; Echo = Delay with a counter and a gain |
| Unreal Quartz | A **quantized clock as a service**: the game asks it to do something "on the next beat or bar", and it is scheduled to the sample on the audio thread | The shared clock, and snap to the beat (still open in `docs/mappings-plan.md`) |
| FMOD Studio | Scatterer instrument (spawns sounds at an interval and a spread, with randomness); Multi instrument (playlist: in order, shuffle, random); quantized transitions | A generator with an order; Echo as a scatter with a fade |
| Wwise | Interactive music: stingers and transitions quantized to the beat; music callbacks per beat and bar | The clock and quantize |
| Unity | `AudioSource.PlayScheduled(dspTime)`: schedule ahead on the audio clock; Timeline and Playables for authored sequences | Lookahead scheduling |
| Niagara, VFX Graph | Spawn modules: Spawn Rate, Spawn Burst, events between emitters | The visual twin: a rate making events, each with a strength and a life |

What they share:

- **Discrete triggers and continuous values are kept apart.** This is the act and signal split stimmy already has.
- **Scheduling goes on the audio clock, ahead of time**, never "do it on the frame it is due". For the web this is the "two clocks" pattern (Chris Wilson's Web Audio article): a timer looks about 100 ms ahead and schedules each note with `start(when)`. Tone.js builds its Transport and `Tone.Pattern` this way, and `Tone.Pattern` uses the arpeggiator's names: up, down, upDown, downUp, random, randomOnce, randomWalk.
- **Generators are graphs of small timed parts** (MetaSounds) or **one device with presets** (DAWs). For a phone, the DAW device is the right face, and MetaSounds' small parts are the right inside.

## 3. What stimmy should take

One recommendation, least first. Each step keeps today's Roll and Echo working.

1. **A pure generator over acts** (`web/sources/generate.ts`), shaped like a note effect: settings as data (the mockup's `Generator`: order, rate, steps, gate, swing, runs while held or after each hit with repeats and a fade). Its core is one pure question, `generate(gen, input, from, to)`: given what is held (or a loop's hits) with their times, the acts it makes between two beats. A small state record carries only what a stream needs between steps. Any randomness is seeded from the pass and the step, as `playsOn`'s "50%" is, so a preview and playback always agree. That answers findings 1, 2 and 4.
2. **Roll and Echo become presets, held to today's.** As `referenceStep` held the compiled engine to the old one (step 112), tests drive the old `fx.ts` and the new generator with the same acts, and the acts that come out must match. Then `hear` and `due` call the generator, and the three mechanisms become one. Loop roll (`rollOf`) stays as it is: it is a Beat Repeat, a different pattern (§1).
3. **A chain per zone, not a predicate.** Each pad zone (a sound or a shape) is a track and holds its generators in order. Step 151's "keep Roll on Bubble" becomes "Roll is in Bubble's chain". Holding a modifier puts a temporary generator on what is played meanwhile, as Push's Repeat button does. That answers finding 3.
4. **Schedule sounds ahead.** Measure first (`docs/live-events-assessment.md`, §E.1): how late a pad hit and a generated 1/32 land against the audio clock on a phone. If it is audible, the looper asks `generate` for the next ~100 ms each step and starts sounds with `AudioBufferSourceNode.start(when)`. Entities still take their acts in the step, since the picture is stepped anyway. That answers finding 5.
5. **Draw what it makes.** The ticks on a zone, the sheet's "what it plays" and the loop editor's dashed hits all call `generate` over the window in view. **Print** writes those acts into the loop as its own (`web/sources/edit.ts`) and takes the generator off, with Undo.
6. **The level out, through the engine's door.** A generator's step strength as a signal belongs with modulators (Bitwig's Steps), not with notes. It enters the engine as an input, as the metronome's patch does, and reaches a property by a mapping in *set* mode (`docs/mappings-plan.md`). The core stays pure: it never sees a generator, only a value by name, as MetaSounds keeps triggers and floats apart.
7. **Later, if wanted:** owners as structured records rather than prefixed strings (finding 6); pitch, once sounds can be played at a pitch; generators inside the Graph as small trigger parts (MetaSounds), for those who want to build their own.

**As built (step 158):** steps 1 and 2 above, in `web/sources/generate.ts` and `web/sources/fx.ts`, held to the old effects (`web/sources/fx-reference.ts`) by `test/generate.test.ts`. The measurement for step 4 is in the Inspector's Debug section ("effects late"). Arp is in the library (`ARP`) but not yet on the pad. Not yet built: the chain per zone (step 3), lookahead scheduling (step 4, waiting on the measurement), drawing and Print (step 5), and the level out (step 6).

## 4. Open, for the owner

The owner took the defaults (step 158): generators on a pad zone first, Print wanted, and timing measured in the first step.


- **Where generators live first:** a pad zone's chain (live) or a loop's row (kept). Recommended: the zone, since a loop played back goes through its zones' chains as a DAW clip goes through its track's.
- **Print:** wanted, or only the live view.
- **Lookahead scheduling:** only if the measurement says the jitter is heard.

## 5. Sequences from one asset (the owner: "any way of generating a sequence of events from a base asset"; a sound's phases "chopped up and then remixed")

Heard side by side on one sound: `docs/mockups/sequences.html`. Sources were read for this section, except where it says otherwise.

### What others do

| Where | What it makes from one sound | What to take |
|---|---|---|
| [Simpler's Slice mode](https://musicradar.com/tuition/tech/how-to-chop-beats-with-ableton-simplers-new-slice-mode-632939) (Live) | Cut at its transients, each slice a note | Parts are notes, so any note effect works on them |
| [Live's Arpeggiator](https://www.ableton.com/en/live-manual/12/live-midi-effect-reference/) | Order, rate, gate (above 100% overlaps), the pattern transposed by a distance each step | Pitch belongs to the step; gate above 1 |
| [Beat Repeat](https://www.soundonsound.com/techniques/ableton-beat-repeat-plugin) (Live) | A piece caught and repeated: how much, how long, pitch and volume falling, a chance | Stutter |
| [Bitwig's Repeats](https://www.bitwig.com/userguide/latest/operators/) | One event cut into many, bunched to one end by a curve, strength moving to an end value; Slice At Repeats makes them separate | Nearest to our fills: one object, curves over it, broken apart on request |
| [RVRSE](https://bedroomproducersblog.com/2026/04/13/rvrse-reverb-riser/) | A one-shot reversed, reverbed and stretched to a length in beats, leading into the hit itself | A riser is made from the sound it leads to, its length in beats |
| [Granular synthesis](https://ircam-ismm.github.io/webaudio-tutorials/scheduling/granular-synthesis.html) | Many short overlapping grains; where they read moves apart from time | Freeze and stretch; an oscillator can move where it reads |
| [Euclidean rhythms](https://cgm.cs.mcgill.ca/~godfried/publications/banff.pdf) | k hits spread as evenly as can be over n steps | A rhythm from two numbers |

Finding the phases by itself is only a suggestion: in [one study](https://mural.maynoothuniversity.ie/4098/1/ASA2012.pdf) of 36 samples, attacks' starts were found 97% of the time, the release's start 31 to 39%. So Find phases, then edges a finger can move (`docs/mockups/phases.html`).

### One system, and presets

The owner: "ensure that these are just presets to an overall system that can produce these sequences"; playing them live comes after, as part of the pad. The mockup is an editor of this system, and its eleven presets are data loaded into it (`PRESETS`), with no code of their own (`made`).

- **A sequence** is up to three rows that play together. **A row** is blocks, one after another. **A block** plays one part of the asset (wind-up, attack, release, all) in a number of steps, over a number of beats or for as long as the part is.
- **Six things are true of each step**, and each is a lane of the same shape: strength, pitch, place (where in the part it starts), gap (to the next), length (of its gap; above 1 it overlaps) and reverse (how likely).
- **A lane is a slope and a variation.** The slope is its value at the first step, at the last, and how it bends between, as a fill's curve is (step 220). The variation is none, a **pattern** (values taken in turn), a **wave** (an oscillator, its rate from one number to another) or **chance** (by a kept seed, so it plays the same each time). It scales strength, gap and length, and moves pitch, place and reverse.

| Preset | Part | Lanes that are not at rest |
|---|---|---|
| Riser | wind-up | strength, pitch and place climb; gap closes |
| Swell | release | place runs backwards, reversed, steps overlapping |
| Stutter | attack | gap closes, pitch bends up at the end |
| Arp | release | pitch in a pattern, strength in a pattern |
| Bounce | attack | gap and strength fall |
| Euclid | attack over wind-up | strength in a pattern on each of two rows, 0 a rest |
| Shuffle | all | place by chance, a third reversed |
| Freeze | release | place still, on a slow wave, steps overlapping |
| Pulse | release | strength on a wave that quickens |
| Remix | all three | six blocks in a row |

**Not yet:** pitch in a scale the person picks (chance keeps to a minor pentatonic); filter and echo as lanes; a block repeated while held, which is what playing live needs of it.

**Other assets.** The steps carry over; only what a part and a pitch mean changes. For a group, a part is a copy and the pitch its size, distance or colour. A recorded loop's parts are its hits. The mockup's petals play the sound's own events. Nearest built: the wave from a finger (step 208).

### Set beside what is built

- `web/sources/fill.ts` has when, strength and length, on curves, but its events are marks: they move the picture and are not heard.
- `web/sources/generate.ts` has order, rate, strengths, gate and swing, heard, but over whole sounds, with no part or pitch.
- `web/sources/slices.ts` has parts, one pad each, with nothing that plays them in turn.
- The player takes a part, a strength and a speed (`start` in `web/audio/player.ts`), but not a direction, an end with a fade, or a time ahead; it keeps 6 voices a sound, 24 in all, too few for grains.

### Recommended

1. **Phases on a sound** (`docs/mockups/phases.html`), kept with it: every sequence reads them.
2. **The system, not the presets**: one pure function from a sequence to its steps, in `web/sources/`, tested by the presets, and the editor in the sound editor. A sequence is made into a new sound, as the synthesizer's phrases are: rendered ahead, its settings kept so it can be changed, its marks written from its own steps, so shapes follow it with nothing more to set. Rendering ahead also avoids the player's voices and late starts.
3. **The same sequence over a group's copies.**
4. **Live, on the pad** (the owner wants this next, once the rest is right): the same sequence held, its lanes under the fingers. It needs sounds started ahead on the audio clock (§3, step 4) and a player with more voices.

**As built (step 310):** 1 and 2, as a sequence editor of any sound in the Sounds panel, whose phases are found and their edges dragged there. Not yet: 3, 4, and presets of one's own.
