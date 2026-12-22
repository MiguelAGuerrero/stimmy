# The interaction plan: a vocabulary of inputs, and sounds that speak it

The premise of stimmy is that many kinds of media can stand for the interactions that drive the scene: humming, pressing, tapping, a soundboard. Until now the scene's inputs were named after gestures (`tap`, `press`), which makes one means of interaction look like the interaction itself. This plan does two things.

1. **A vocabulary:** a small, sharp set of virtual inputs that any means produces and any entity listens to. Fingers, keys, sounds, generators and later a microphone become means that speak it. Because it is shared, anything that produces input fits anything that reads it.
2. **Sounds that speak it:** an imported sound is a clip, with notes and moments marked on it in the vocabulary's words. One click plays it and drives the entity in step with what is heard.

**Mockup:** [mockups/sound.html](mockups/sound.html). Open it with `#desktop`, `#phone-sounds` or `#phone-play`. Screenshots:
- [desktop](mockups/sound-desktop.png)
- [phone, Sounds](mockups/sound-phone-sounds.png)
- [phone, Play](mockups/sound-phone-play.png)

The mockup is not the app: its waveform and times are invented.

The vocabulary is modelled on a DAW's. A DAW names its controls by what they carry, not by the hand that makes them. A *note* can come from a key, a pad or a sequencer, and a synth cannot tell which.

## Decisions (the owner, after step 42)

| Decision | Chosen | Instead of |
|---|---|---|
| Inputs | **Virtual inputs in a shared vocabulary**: gestures are only one means of producing them | Gestures as the inputs |
| Signal shapes | **Four: moment, span, level and direction** | Three, without direction; words with no fixed shape |
| The words | **After a DAW's controls** | Words chosen by feeling alone |
| Where the vocabulary lives | **A convention in the app** (`web/`). The engine keeps arbitrary input names; an input outside the vocabulary is allowed, and the editor shows it as private | Enforced by the engine |
| A click on a sound | **Plays it, and drives inputs in step with it** | Driving inputs silently; each region a button of its own |
| Sounds' marks, at first | **The vocabulary's moments and spans** (the owner's "tap, hold and release", put into the vocabulary's words) | Every word from the start |
| Where sounds are kept | **On this device** (IndexedDB): they survive a reload and work offline | This session only; an exportable project file |
| Order | **One plan, the vocabulary first**; a mockup once the vocabulary was agreed | Two plans; building at once |
| The open questions below | **Approved as recommended** | |
| Marking by playing along (after the UI/UX review) | **Record marks** in the clip editor slice: play the sound and hit and hold along with it, on the circle, a pad or J and F; the waveform lanes refine what was recorded | Later; the waveform only |
| Labels where people mark and play | **Feeling first, with a glyph per shape**: "beat (hit)", "hold (note)", "build-up (mod)", and ▲ ▬ ◢ ⇆ in place of the "moment" and "span" tags. The Inspector and the device chain keep the DAW words | DAW words everywhere |
| A new sound | **The magic wand:** analysis of the sound suggests marks: hits at sharp rises in its volume, notes over its sustained stretches, and later `mod` drawn from its volume. It marks a sound once when it is imported, so a new sound moves the circle at once, and a ✨ button runs it again (undoable) | A sound that drives nothing until marked; one default note |
| The soundboard in Play mode | **Shown only when a sound exists, and fading** to about 25 % after 5 s without a touch, back at a touch near the bottom | Always shown |

## The four shapes

Every word in the vocabulary has one shape. The shape says what values it takes and when, so anything that reads a word knows what it will get.

| Shape | Values | At rest | In a DAW |
|---|---|---|---|
| **moment** | its strength (0–1) for one step, else 0 | 0 | a trigger, a drum hit |
| **span** | its strength (0–1) while on, else 0. It has a start and an end: the end is the *release* | 0 | a note: on with a velocity, then off |
| **level** | 0 to 1, moving | where it was left, or 0 | a controller, automation |
| **direction** | −1 to 1 | 0 (a direction springs back to 0 when let go) | pitch bend, pan |

**Release** is not a word of its own: it is the end of a span. A response that wants to act on release reads the span's fall, as the circle's `buildAndSpring` already does with `press`.

## The vocabulary

The starting words. The DAW name is the word, because it describes the signal and not the gesture. The feeling column says what it is for in stimmy.

| Word | Shape | From the DAW | What it carries here | Means that produce it | The circle today |
|---|---|---|---|---|---|
| **hit** | moment | a drum hit, a one-shot trigger | a single beat or touch, with its strength | a tap; a marker in a sound; the metronome | `tap` |
| **note** | span | note on → note off, with velocity | sustained contact or engagement; letting go is its release | holding a finger or key; a span in a sound; the holder | `press` |
| **pressure** | level | aftertouch | how hard, while a note is on | pointer pressure where the device reports it | — |
| **expression** | level | the expression pedal, volume (CC 11) | how much: energy, loudness | a slider; later, a sound's or the microphone's volume | `loudness` |
| **mod** | level | the mod wheel (CC 1) | build-up: tension that can be let go | a slider; a ramp in a sound (the winding of a wind-up) | `charge` |
| **bend** | direction | pitch bend, which springs back | a lean: toward or away, rising or falling | a sideways drag; later, a sound's pitch | — |

The small circle's `tap` and the routes that give it (`excited → small circle.tap = 1`) become `hit`. An entity may still declare an input outside the vocabulary, and the editor marks it as private. Private inputs are fine for something only that entity needs, but no generator or sound will offer to drive one.

Words left for later, each one more DAW control: **tempo**, a level for pace, from the transport's clock or a rhythm of hits; **pan**, a direction that stays where it is put.

### The wind-up, in these words

The owner's example of a wind-up sound effect, marked in the vocabulary instead of as gestures:

| Part of the sound | Mark | What the circle gets |
|---|---|---|
| the winding, 0–1.2 s | a **note** span, and a **mod** ramp from 0 to 1 | `note` held (it grows, as with a press); `mod` rising (tension builds) |
| the spring, at 1.2 s | the note's end (its **release**), and a **hit** | `note` let go (it springs back); one `hit` (a pulse) |
| the tail, 1.2–2 s | **mod** falling to 0 | tension let go |

The first version marks notes and hits, which covers the owner's tap, hold and release. Drawn levels and directions, such as the `mod` ramp, come in a later slice (slice 6).

## How it works

- **The vocabulary is data in `web/vocabulary.ts`:**
  - each word with its shape, its range, its DAW origin and its meaning;
  - for each shape, how a value is checked and what rest means.
  - The editor reads it to label inputs, to say which means can drive which input, and to mark private inputs. The engine does not read it.
- **A sound is a clip:** an audio file, plus marks in the vocabulary.
  - A **moment mark** is a time and a word: `hit` at 1.2 s, strength 1.
  - A **span mark** is a start, an end and a word: `note` from 0 to 1.2 s, strength 0.8.
  - Later, an **automation mark**: a level or direction word drawn as breakpoints over a stretch, like a DAW's clip automation.
  - Marks of the same word may not overlap.
- **The mapping is pure:** `clipInputs(marks, from, to)` gives each word's value for the stretch of playback between two frames. A moment counts if its time falls in `(from, to]`, so a short frame never misses one. It lives in `web/sources/clip.ts`, with tests.
- **Playback** goes through Web Audio, one `AudioBufferSourceNode` per click. Each frame reads the playhead from the audio clock, so the inputs follow the sound, not the frame rate. A sound's inputs merge with the hand's and the generators' by taking the larger (for a direction, the one furthest from 0).
- **The transport:** pausing the scene pauses the sound (`AudioContext.suspend`). Step plays no sound. A click while a sound plays starts it again.
  - **As built (the sounds' Lows):**
    - Step lets a paused sound play on by one step and holds it again, so its marks move with the scene (47.L3). Resuming and suspending each take a moment, so a step plays a little more than asked; the excess is owed back by later steps.
    - Each beat is given at most once a play: one already heard and dragged ahead of the playhead does not fire again (47.L5).
    - Merging by the larger means that where two sounds drive one entity, one's release (a frame of 0) is hidden while the other holds that word (47.L6). Accepted: one sound per entity is the common case.
    - When a sound stops, its levels ease back to rest over 0.3 s rather than snap; its marks stop at once, so a note's release is still sharp (50.L5).
- **Storage:** IndexedDB, one record per sound: the file's bytes, its name, type, duration, a waveform summary for drawing, its marks and its target. The page asks for persistent storage. A file is refused above 10 MB or 60 s, with the reason shown.
- **Phones:**
  - Audio starts only from a touch, which a click on a sound always is.
  - On an iPhone, the silent switch mutes Web Audio. The Sounds panel says so once.

## The magic wand

`web/sources/analyse.ts`, pure: from a sound's samples to suggested marks.
1. **A volume curve:** the RMS of every 10 ms of the sound.
2. **Hits:** where the volume rises sharply, by more than a threshold above its recent average (an energy onset), at most one in any 80 ms. The strength is the size of the rise.
3. **Notes:** stretches where the volume stays above a fraction of its peak for at least 0.25 s, each ending where it falls away. Notes that would touch keep a gap, so each release is seen.
4. **Later, with automation (slice 6):** `mod` or `expression` drawn from the smoothed volume curve.

Hand-rolled rather than from a library. Essentia.js is AGPL and 10 MB. Meyda gives frame features, but the peak picking would still be ours. The wand needs only the volume curve, and it can be tested with made-up sounds. A small FFT for spectral flux can come later if percussive sounds are missed.

## The Sounds panel

A new tab in the bottom dock on a desktop. On a phone it is a sixth tab.
1. **The list:** each sound with its name, length, ▶, and target. **Import** opens the file picker (`accept="audio/*"`); on a desktop, a file can also be dropped on the panel.
2. **The clip editor**, after a DAW's clip view:
   - the waveform, with lanes under it: one for moments, one for spans, and later one per automated level or direction;
   - a word picker, offering only the words of the lane's shape;
   - drag in the span lane to make a span; touch the moment lane to drop a marker;
   - drag edges to move them;
   - a chosen mark shows its times and strength as numbers to type, and a delete button;
   - zoom with a pinch or + and −.
3. **What it drives:** the target entity (only entities that read at least one of the clip's words are offered), and a line per word ("note 0.00–1.20 s → circle").

**As built (step 53):** the clip editor's bar became a traditional editor's toolbar in groups (play; Select and Hand tools; undo and redo; trim to selection and trim silence; the marks' tools; zoom), with a selection bar under it. A sound is trimmed for good, by dragging the handles at the wave's ends or selecting a part, then ✂ Trim; its marks and levels move with it. Undo brings the audio back until another sound is chosen.

**As built (step 210):** a trimmed sound opens on the part it plays, and the lanes hold nothing else; Trim brings the whole sound back, until Done.

In Play mode, the sounds are a row of pads along the bottom of the scene: **the soundboard**. *(Since step 128, each sound is a zone of the performance pad instead: docs/loops-plan.md, "A performance pad".)*

## Build slices

0. **Done (step 43).** **The vocabulary.**
   - Write `web/vocabulary.ts`.
   - Rename the circle's and small circle's inputs to its words: `tap` → `hit`, `press` → `note`, `loudness` → `expression`, `charge` → `mod`. The routes, the metronome and holder, the keys, the pads and the tests follow.
   - The Inspector, device chain and Graph show each input's word and shape, and mark private ones.
   - Tests: every input in the scene is a word or marked private, and values keep to their shape's range.
1. **Done (step 44).** **The clip mapping.** `clipInputs`, with tests:
   - a hit between frames;
   - a note across frames, and its release;
   - overlapping marks refused.
2. **Done (step 45).** **Import, keep, play, and the wand.** `analyse.ts`, with tests. The Sounds tab: the list, Import, decode, the waveform, ▶ and ■, delete. The wand marks a sound when it is imported. Sounds are kept in IndexedDB and come back after a reload.
3. **Done (step 46).** **The clip editor, and recording marks.** Record marks by playing along; ✨ runs the wand again; hits and notes marked, moved, deleted and typed; zoom; feeling-first labels with shape glyphs. Marks are kept with the sound.
4. **Done (step 47).** **A sound drives an entity:**
   - a click plays it and drives in step;
   - its target;
   - shown as a generator in the device chain and named beside the input in the Inspector ("note ← wind-up");
   - visible in the Timeline and Console;
   - pause pauses it.
5. **Done (step 48).** **The soundboard in Play mode,** shown only when a sound exists, fading when untouched.
6. **Done (step 50).** **Automation:** drawn `mod`, `expression` and `bend` over a clip, and `expression` that follows the sound's own volume (a DAW's envelope follower).

   **As built (step 63):** a level lane is a few points with a curve between each, not a drawn line (the owner: "a simple add/delete interface by default where I can assign different curves"; mockup in `docs/mockups/levels.html`). Touch to add a point, drag one to move it, Delete to remove it; each segment's diamond chooses its curve: linear, ease in, ease out, smooth or step. Freehand drawing is gone. Follow loudness gives a few points with curves fitted, with Few, Some or Many; lanes drawn or followed before are simplified the same way when their sound is opened.

After each slice: an **As built** note in `modulation-core-concepts.md`, a step in `implementation-steps.md`, and a review agent.

## Amendments after the UI/UX review

A fresh agent reviewed this plan and its mockup for UI and UX ([reviews/interaction-plan-ux.md](reviews/interaction-plan-ux.md)). The plan takes these from it, since they change nothing the owner decided:
- **A release is always seen** (S.M4): in a frame whose stretch holds a span's end, that word gives 0, so two notes that touch read as two. A restart gives one frame of 0 before playing again. Built in slice 1.
- **Stop** (S.H1): a click on a pad restarts it. A separate ■, on the playing pad and its row, stops it with a short fade. ■ replaces ❚❚.
- **A hidden page** (S.M5): the sound and the scene are suspended while the page is hidden, so there is no burst of hits on return.
- **Auditioning** (S.M6): ▶ while the scene is paused resumes it and says so. Touching the ruler plays from there.
- **The iPhone silent switch** (S.M7): `navigator.audioSession.type = "playback"` where it exists. A hint "No sound? Check the silent switch" shows on older iOS only.
- **The clip editor's gestures** (S.H3):
  - lanes are at least 44 px, and edge zones at least 24 px;
  - a touch near a mark selects it and never adds one;
  - a hit is placed on lift, with under 8 px of movement;
  - a span needs a drag of at least 8 px from empty space;
  - two fingers pan and zoom;
  - the drawer closes from its handle only.
- **The phone drawer** (S.H4, S.L1 to S.L4):
  - the drawer is 50 %, with a one-line sound picker;
  - the detail row shows only while a mark is selected, and includes its strength;
  - "Drives: circle ▾" sits at the end of the Mark bar;
  - the tab labels are short and checked at 320 px;
  - the ghost `mod` lane is left out until slice 6.
- **Pads** (S.M8): no sideways scroll, at most two rows; they fire on pointerdown and capture the pointer. In landscape they form a side column.
- **Overlaps** (S.L5): a dragged edge stops at its neighbour, rather than being refused.
- **Keyboard and screen reader** (S.M10):
  - the lanes are a focusable region: arrows move the playhead, H adds a hit, N starts or ends a note, Tab cycles marks, Delete removes, Space plays or stops;
  - marks are listed by name and times;
  - a polite live region announces playing, adding and errors.
- **Undo** (S.M11): a toast with Undo after any delete, and Ctrl/Cmd+Z in the clip editor.
- **Errors and empty states** (S.M12): one plain line and one action each. A file over 60 s offers to use its first 60 s.

The owner then decided the rest (in the decisions table above): recording marks by playing along (S.H2), feeling labels with glyphs (S.M1, S.M2), the magic wand for a new sound (S.M3), and the fading soundboard (S.M9).

## Test of success

On a phone, import a wind-up sound effect. Mark a note over the winding and a hit where it springs. In Play mode, touch its pad. The circle grows while it winds and springs with the sound, in time with what is heard. Reload and go offline: the sound and its marks are still there. Then hold a finger on the circle: the same `note`, from another means, does the same thing.

## Open questions

**Approved as recommended** by the owner, with the vocabulary.

1. **DAW names or feeling names for the words?** The DAW names (`note`, `mod`) describe the signal and are neutral about the means, which is the point of the vocabulary. Feeling names (`hold`, `tension`) say what they are for, but slide back towards gestures. *Recommended:* the DAW names as the words, with the feeling shown beside each in the editor ("mod: build-up").
2. **`mod` or `tension`?** "Mod" is the least self-explanatory word in the table. *Recommended:* keep `mod`, as a DAW user would expect, and show "build-up" beside it.
3. **Strength from the hand:** a tap gives `hit` at strength 1 today. *Recommended:* keep 1, and use pointer pressure for strength where the device reports it, as part of `pressure`'s slice.
4. **The phone tab bar:** *Recommended:* Sounds as a sixth tab, with shorter labels.
5. **An example sound:** *Recommended:* a wind-up generated in the page with an `OfflineAudioContext` the first time the Sounds panel opens, already marked, so the feature can be tried without a file or a licence.

## Open: when one press could mean two things

**Raised by the owner after step 51.** Holding the circle taps it and then holds it: the two meanings of one press are both acted on. A hold should take precedence over a tap. No fix yet; this section sets out what deciding it involves.

### Why it happens

`web/ui/gestures.ts` gives `hit` the moment a finger comes down, and after 0.25 s still down, `note` as well. That was decision 14 of the scene plan: the tap is felt with no delay, and every hold starts with a tap that counts toward the rhythm. So a hold is a hit *and* a note, by design. A live press cannot be judged before it ends: at touch-down, a tap and the start of a hold look the same.

The same doubling appears elsewhere:
- **Selecting and tapping (finding 32.4):** in Edit, a touch on another entity both selects it and taps it.
- **Recording marks:** here it is already settled the other way. `recordedMarks` judges each press after it ends: under 0.25 s it is a beat, otherwise a hold, never both. A recording can wait; a live touch can't.
- **Words to come:** a drag could become `bend` and pressure `pressure`. Each new reading of a press adds a pair that can clash: a hold that drifts, a drag that starts slowly.

### How others settle it

- **Unity's Input System** gives one action several *interactions* (Tap, Hold, SlowTap, MultiTap). A Tap is performed on release if the press was shorter than its time; a Hold is performed once the press lasts that long. One press performs one of them: the tap waits for the release.
- **iOS gesture recognisers** state precedence directly: a tap recogniser can *require* the long-press recogniser to fail first, at the cost of waiting.
- **Drum pads and DAWs** never wait: a pad fires on contact, and its length is read only by what listens (a sampler in one-shot or gate mode). The instrument, not the pad, decides whether length matters.

### The choices

1. **Wait (the hold wins; exclusive).** A press is a tap if it lifts before 0.25 s, firing on the lift; it is a hold once it lasts 0.25 s, and then no tap is given. Simple and unambiguous. Cost: every tap arrives as late as the finger is down, typically 80 to 150 ms. The rhythm reads lift times, slightly later and less even than touch-downs.
2. **Fire at once, and let the hold take over.** The tap fires on contact, as now. If the press becomes a hold, the hold continues from the tap rather than adding to it: the note's attack starts where the hit's left off, and the rhythm drops that hit. No delay, but a hit that is later withdrawn needs the entity's patch to know the two belong together (the hold carries the press it came from), which is new machinery in the engine.
3. **Decide by what the entity listens to.** An entity that hears only `hit` gets its tap at once; one that hears only `note` gets its hold at once; only an entity that hears both has to settle the doubt, by choice 1 or 2. Most of the time there is then no delay at all. The policy would be plain data on the entity (or the rack), such as `press: "hold wins"`, so it can be changed per entity in the Inspector.

Whichever is chosen, it belongs in one place: a **press recogniser** in `web/` between the means (fingers, pads, keys) and the vocabulary. It turns raw presses into words with a stated precedence (hold over tap; later, drag over hold), the way Unity's interactions do. The engine stays as it is and still receives words. Selecting in Edit (32.4) fits there too: in Edit, a first touch on an entity that isn't selected could only select it.

### Recommendation

Choice 3 with choice 1 for an entity that hears both: hold wins, the tap waits for the lift, and the rhythm counts the touch-down time. For the circle, which hears both, a tap would be felt about a tenth of a second later than today. Decision 14 changes: a hold no longer starts with a tap.

### For the owner

1. For an entity that hears both: should a tap wait for the lift (choice 1), or fire at once and be taken back by a hold (choice 2)?
2. Should a hold still count toward the rhythm, as decision 14 has it?
3. In Edit, should the first touch on another entity only select it, not tap it?

## Open: inputs as defined signals, heard by everyone

**Raised by the owner after step 53**, while redesigning the sound editor for phones (`docs/mockups/sound-focus.html`). Being discussed; nothing built.

### What the owner said

- Beats, holds and the rest are only **the defaults**. Inputs can be defined arbitrarily, each with its own shape and its own **shaping**: attack, decay, sustain, or whatever else serves modulation.
- **Shaping is on the input only.** Every listener gets the same shaped signal.
- **A sound shouldn't drive one entity.** It gives off signals, and every entity that listens to them responds. Entities tell themselves apart by the inputs they listen to; new interactions, sounds or signals carry those inputs.
- **Behaviours** (racks) are reusable node structures. An entity that uses one owns its own instance, and tweaks to it are its own, not broadcast. A behaviour is how one entity responds to a change; "release" or "spring" is an abstract structure, and each entity that uses it is an implementation of it. No new model is needed: racks already work this way.

### So the line is

| | Shared by every listener | Owned by each entity |
|---|---|---|
| What | the **input**: its name, shape and shaping | its **behaviours**: racks and devices, with its own settings |
| Example | `hit`: attack 0.01 s, decay 0.3 s | the circle swells by 40 px and springs back; the small circle by 18 px |
| Defined in | the project's input definitions (the six defaults, plus any added) | the entity's definition, as now |

### The model being proposed

1. **Input definitions** kept with the project, as plain data: name, shape (moment, span, level, direction), shaping. The six words are the defaults.
2. **Signals are broadcast.** A sound's lanes are its inputs, one per input it uses. The sound editor's Drives job becomes **Heard by**: for each lane, which entities listen, worked out rather than chosen.
3. **Entities choose what they hear.** An entity lists the inputs it listens to and what each drives. To reach only one entity, use an input only it listens to.
4. **Shaping is applied in `web/`**, between whatever produces an input and the scene, alongside the press recogniser above. The engine stays pure and still receives values by name.

### Settled, and planned

The owner: broadcast for now; selectors later, to scope which entities respond. A touch is a scoped signal, its selector computed; a sound has none, so it is broadcast. One mechanism for both. The plan, and how it lines up with Unity and Unreal, is `docs/signals-plan.md`.

**As built (step 54):** the vocabulary is the scene's input definitions, the six as defaults; a sound no longer has a target and is heard by every entity that listens to its marks (the clip editor shows **Heard by**); the metronome and holder are broadcast too; a touch and a key are aimed. See the signals plan's As built note.
