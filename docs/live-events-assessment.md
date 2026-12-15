# Assessment: can the drafted system produce meaningful events live?

Status: an independent review of `modulation-core-concepts.md` and `modulation-core-diagram.svg`, by a reviewer who was not part of the design discussion. Nothing here has been folded into the concept draft yet.

Shorthand: S = one step, F = one frame interval, W = window length. Claims taken from the research report or notes carry their evidence grade. "Own knowledge" marks the reviewer's claims that should be verified before they are relied on.

## A. Direct answer

The draft is a sound engine for level-and-edge events: something crossed a level, turned on or off, or accumulated past a point, with values latched for the event to carry. Those are expressible today at a cost of one to two steps.

It is weak or silent on four things:

- **Occurrence-shaped events.** Several taps in one step, or taps in adjacent steps, collapse into one edge. Events carry no identity (which finger, which pad, where) and no time finer than a step.
- **Events needing structured history.** Rhythm regularity, peaks and "has been true for T" have no clean operator.
- **Robust detection.** There is no refractory time, no minimum duration, no confidence gating and no defined start-up state.
- **Foreknowledge.** Pre-authored media and app-triggered sounds can be known ahead of time; the draft reduces them to the same causal per-step number as live input, so real anticipation is impossible.

The hardest interpretive work (feature choice, window, normalisation, pitch reference) sits in the sampling module, which the draft describes in one short section and the sentence "signals arrive normalised".

| Case | Path in the draft's terms | Event carries | Minimum delay and cause | Verdict |
|---|---|---|---|---|
| Tap | Touch stream → window = step, feature count (amount) → change or compare > 0 → rule | Count; latched charge; position only if x/y are extra "latest" signals | 0–1 S waiting for the step, +1 S before a spawned instance exists (finding 6), +F and display. A direct push on a property skips the +1 S | **Expressible, with gaps.** Rules fire on turn-on/turn-off only, so taps in adjacent steps, or two in one step, give one event. No pointer identity. Strength has no source: pressure is a constant 0.5 on hardware without sensing (report, read in source) |
| Release after hold | Held (state, latest) → change: turns off → latch charge → rule | Charge at release | Same as tap | **Expressible**; this is the diagram's worked example. A press shorter than one step never shows held = 1 under "latest", so no release fires. Multi-touch "held" and cancelled touches are undefined |
| Hum onset | Mic → loudness (peak or average; W ≥ S) → smooth → compare with on/off levels → change → rule | Level; pitch is not yet valid at onset | Mic input latency + audio block + hand-off to main thread + 0–1 S + rise time of W | **Expressible as "sound got loud"**; as "a hum started" only with a voicing or pitch-clarity signal, which adds the pitch window |
| Hum stop | Same compare turning off | Duration only via accumulate | The above, plus a hold-off long enough to ignore breaths and wobble; that hold-off is the latency | **Awkward.** No "has been off for T" or timer-with-reset; faked with slow-fall smoothing |
| Loudness drop | Fast smooth vs slow smooth (scaled) → compare; or rate of change < level | Size of drop via latch | Confirmation time of the fast smoother; inherently tens of ms or more (judgement) | **Expressible.** Rate of change has no declared span, so its noise depends on step length. Device gain control fights it (see B) |
| Build crossing a level | Accumulate (state × time, decay, cap) → compare with hysteresis → rule | Latched values | 0–1 S | **Expressible, cleanly.** This is what the draft is built for |
| Build reaching its peak | Rate of change turns negative → change → latch a delayed copy | Approximate peak value | Cannot be known until after the fall begins | **Awkward.** No running maximum with reset |
| Tap rhythm becoming steady | Needs inter-tap intervals and their spread over several taps | Tempo, steadiness | At least 3 taps for any regularity, realistically 4–5; over a second | **Not expressible in the core.** No interval or time-since operator, no statistics, no occurrence-based history. Possible only as a bespoke sampling-module feature computed from event timestamps |
| Pitch moving up | Mic → pitch feature (long W) + clarity signal → smooth → rate of change → compare | Direction, rate | About two periods, roughly 25 ms at 80 Hz, and 21–46 ms for common windows (report: search extract plus researchers' arithmetic), plus smoothing and confirmation | **Awkward.** No "no value" state for unvoiced input, no track-and-hold while confident, no outlier rejection for octave errors; who sets the pitch reference is unstated |
| Pad attack (app plays the sound) | (a) analyse the output bus as a stream, like the mic; (b) pre-analysed envelope as a curve | Envelope values | (a) 0–1 S + W after the digital signal; (b) could be zero, since the tap is the cause and the attack offset is known | **(a) expressible but wasteful; (b) awkward.** Instance signals "hold steady for its whole life", so a per-playback instance can only follow the envelope if a curve over its own age is allowed. No lookahead |
| Tagged region boundary | Media curve → tag as state at the playhead → change → rule | Tag strength | 0–1 S; could be zero or negative but is not | **Expressible for simple cases.** Adjacent or overlapping regions of the same tag give no edge. No categorical values, so one signal per tag. Seek, loop and pause are undefined for windows. The label and exact time are lost by passing through the core |

## B. Limits that come from the model

**Confident**

1. **Sub-step information is gone unless a feature carries it.** Order, spacing, identity and position of occurrences within a window are lost (the draft says so). At a 60 Hz step that is 16.7 ms of quantisation on every interval. A fix that stays inside the model: features such as "age of the latest occurrence within the window", and intervals computed in the sampling module from source timestamps.
2. **Edge-triggered rules lose repeated occurrences.** The diagram's finding 4 says "taps arrive as a count, so none is lost". That holds for accumulation, not for events. A rule needs a third firing mode, "every step the amount is non-zero, with multiplicity".
3. **Window length is latency.** A feature describes its whole window, so it lags by about half of W (notes say the same of pitch, as inference), and the step adds 0–1 S. The draft names this trade correctly but offers no way to see or budget it per signal.
4. **Causality.** Live, the system cannot know:
   - a peak until it has passed;
   - a stop until silence outlasts natural gaps;
   - whether a press is a tap or a hold until release or timeout;
   - a drop before it happens.

   The only live route to zero or negative latency is prediction, such as a clock locked to a tapped tempo. That needs a clock whose interval is an input (the draft allows this) and whose phase can be reset (it does not).
5. **Live and pre-analysed are not the same thing behind one vocabulary.** The shared shape, a causal number per step, is the lowest common denominator. Pre-analysed media also offers centred (zero-lag) features, exact global normalisation, sample-accurate markers and foreknowledge. The draft uses none of these, so "anticipation" before an authored drop cannot be built. A patch tuned on exactly normalised file curves will also behave differently on adaptively normalised live input.
6. **History.** Long windows give running max, mean and count on raw streams only. On computed values (charge, a smoothed level) the operators give only leaky approximations: smooth, accumulate with decay, one fixed delay. There is no reset, no time-since, no median or variance, and nothing indexed by occurrence instead of by time. Feedback, which an adaptive threshold needs, depends on open decision 1.
7. **False triggers.** The draft offers hysteresis (compare with on/off levels), asymmetric smoothing, property limits and pool recycling to bound the damage. It lacks a refractory time, a minimum duration, confidence gating and a defined first-step state. The report recommends two thresholds plus a short lockout, citing VCV Rack's Schmitt trigger and its explicit uninitialised state against start-up triggers (read in source). The notes cite Hydra's 20 hold frames (read in source) and call hysteresis plus refractory "universal" (inference). A fast-versus-slow envelope comparison is expressible and largely independent of volume.
8. **Thresholds across devices.** Safari ignores the `autoGainControl` and `noiseSuppression` constraints silently (report, read in source). Voice processing reportedly reduces sustained tones, which is the humming case (search extract). Mobile behaviour is unverified (report). The recommended adaptive floor and ceiling has no tool precedent (report's own statement). MilkDrop-style ratio normalisation would let a steady hum drift back to neutral (notes, inference). So normalisation is a stateful, long-memory policy that the draft has not designed.

**Judgement**

- "Change: moves by more than a set size" is measured per step, not per second. That contradicts the draft's rule that time behaviour is defined in seconds, and makes detection depend on step rate.
- Windows presume one timeline, but there are three clocks: the audio clock, the page clock that stamps touches, and media time. The draft does not say how they are related.

## C. Where interpretation lives

It lives in four places, most heavily in the least described one.

1. **Sampling module.** Feature, window, normalisation and pitch reference. The draft concedes this: "The method is how meaning is taken from the raw stream."
2. **The patch.** A compare node with an authored level is a decision about significance, authored as data.
3. **The events module.** This is nearly empty: an edge detector, a capture and a name. It duplicates the Change and Latch operators already in the core.
4. **The consumer.**

The separation is real as a code boundary. The engine has no semantics and can be deterministic and testable. It is not real as the claim "the core never decides a value is significant". The honest line is mechanism (engine) versus policy (signal declarations, patch, rules, spawn mapping).

It matters in three practical ways:

- **Tuning is split.** Per-device adaptation is divided between normalisation in the sampling module and levels in the patch, so one felt behaviour is tuned in two places.
- **Robust detection wants feedback and state.** Refractory time, adaptive thresholds, armed/disarmed, tap-versus-hold all need them. That pushes on open decisions 1 and 4 and on the deferred "modes".
- **Some events are not detected at all.** A tag boundary, a pad trigger and a tap are already events at the source. Forcing them through signal → flag → rule strips their label, identity and exact time. Events should be allowed to originate at sources, with the core path reserved for derived events.

## D. Open findings measured against live events

| Finding | Effect on live event production | Severity |
|---|---|---|
| 12 Step length | Sets event time resolution, wait-for-step latency, window length, and whether detectors behave the same across devices. Replay testing needs a fixed step or recorded step lengths | High |
| 11 Unowned layer | Signal declarations, normalisation, rules and spawn mapping are exactly where "meaningful" is defined, and none has a home | High, structural |
| 6 One step of delay | Adds a full step to every spawned response, on the tap, which is the stated priority. Event feedback (decision 4) adds another | Medium-high; cheap to fix |
| 7 Fixed lifetimes | Paired events (press/release, hum start/stop) cannot bound an element. The product's core gestures are durational | Medium-high for use of events, not for detection |
| 10 Flash safety | Noisy detection is how flash storms arise. WCAG allows no more than three flashes in any second (report, read in source). A refractory time helps but the renderer must own the final check | High for the product, independent of detection |
| 8 Instance identity | Blocking only if rules may watch nodes inside pooled instances, which the draft does not say. The same gap exists for source identity | Medium |
| 9 No path back | Rules out density events ("many rings alive") | Low for now |
| 3 Property stages | Matters only if rules watch property outputs, where spring overshoot would create crossings | Low |

## E. Adjacent investigations, grouped and ranked

### 1. Timing and latency (measure first)

1. **What are tap-to-sound and tap-to-pixel latencies on target phones?** The top requirement has no data: the report found no mobile figures, only one author's dated desktop numbers of roughly 19–67 ms (search extract). Work: a bare prototype, measured with a high-speed camera and an external recorder. Useful answer: a per-device budget table. Blocks: step-rate choice and whether a fast path is needed.
2. **Should the tap's sound be triggered in the input handler, or after a step?** Waiting for a frame-aligned step adds up to one frame before audio is even scheduled. Work: a design decision informed by item 1. Blocks: the "consumer acts only on events" rule.
3. **What does the browser report for touch?** Timestamp precision, dispatch timing relative to frames, coalesced and raw events, contact size. The notes cover the spec (read in source); actual behaviour needs device tests. Blocks: the tap-strength signal and rhythm timing.
4. **How are the audio, page and media clocks related, and is reported output latency trustworthy, especially with Bluetooth headphones?** Own knowledge: Bluetooth adds large delays; verify. Blocks: audio-visual sync.

### 2. Microphone and hummed voice

1. **What do iOS and Android do to a sustained hum?** Gain control, noise suppression, and the effect of each constraint. Work: record the same hum on several devices. Blocks: normalisation and every loudness threshold.
2. **Which normalisation scheme works for humming?** Candidates: adaptive floor/ceiling versus a short calibration. Work: prototype against recordings. Useful answer: a rule that keeps a steady hum steady and transfers across devices.
3. **Which hum features are needed, at what window and cost?** Loudness, voicing/clarity, pitch, steadiness. Work: reading (pitch methods, hummed-note segmentation) plus measurement in an audio worklet on a low-end phone.
4. **Onset methods for soft-onset voice.** Energy methods suit percussive sounds; hums rise slowly (own knowledge; verify). Useful answer: a detector with stated delay and false-trigger rate on the recordings.

### 3. Detection operators (design decisions tested on recordings)

1. Add a refractory/one-shot, time-since with reset, hold-while and minimum-duration operator, or a small state machine? Blocks: decisions 1 and 4.
2. Should rules fire per occurrence with multiplicity, and may events originate at sources with identity and a timestamp?
3. Where does rhythm live: an occurrence-indexed history operator, or a tempo feature in the sampling module? The notes found no documentation on tap-tempo in the surveyed tools (gap). Work: reading on beat tracking and its causal limits.

### 4. Pre-authored media and the app's own sound

1. **Lookahead.** Should a stream declare that it is seekable, and a signal a lead time, so authored drops can be anticipated? Design decision. Blocks: the tagging feature's value.
2. **How tagged regions become signals.** State versus start/end markers, overlap, strength, loop, seek and pause semantics.
3. **Self-hearing.** With echo cancellation on, the hum is altered. With it off, pads re-trigger the mic. A sidechain is expressible in the draft: connect the compare level to the app's own output envelope. Work: device prototype. Own knowledge: opening the mic on iOS changes the audio session and may affect output; verify.
4. **Pad polyphony.** Per-playback instances reading an envelope as a curve over age, versus analysing the mixed output.

### 5. Images, GIFs and video as streams

1. **What is extractable without inference?** Frame-difference energy, mean brightness, dominant colour, motion centroid, cuts by histogram change (own knowledge). Work: small offline prototype at import.
2. **How to get a time base for GIFs.** An image element exposes no playback position, so the app must decode and drive frames itself. Own knowledge: a frame-decoding API exists; verify Safari support.
3. **Loop-aware analysis.** Periodicity in a GIF's motion as a "beat".

### 6. Perception and safety

1. **How tight must coupling be to feel self-caused?** For taps, for sound versus picture, and for hum. Work: reading (touch latency and audio-visual asynchrony literature), then informal tests with artificially added delay. Useful answer: target budgets per input type.
2. **Flash and motion safety at the renderer.** A cross-property luminance check, reduced-motion behaviour, and the app's own intensity ceiling for a regulation product.

### 7. Architecture

1. Fixed or variable step, step rate versus frame rate (including 120 Hz displays), and behaviour after a backgrounded tab.
2. Where each stage runs. Per-block loudness in an audio worklet is about 2.9 ms of data (report, read in source), but freshness on the main thread is bounded by the frame (notes, inference). The hand-off cost is unmeasured.

### 8. Testing

1. A record-and-replay format for touch logs and mic audio, and a deterministic offline run that marks emitted events against hand labels. This blocks honest tuning of everything in groups 2 and 3.

## F. The three things to do first

1. **A bare latency prototype on three or four real phones.** Measure tap to sound, tap to pixel, hum to pixel, with constraints on and off and with Bluetooth audio. Responsiveness is the stated priority and there are no mobile figures. The result decides step rate, the fast path for taps and how much window the hum can afford.
2. **A recorded corpus with a replay harness.** Collect hums, taps and holds from several devices and run the eleven cases above through a throwaway sampling module and patch at a fixed step. This settles the missing operators, normalisation and false-trigger rates with evidence instead of argument, and becomes the regression test.
3. **One design decision on the event path, taken with the first two results in hand.** Settle together: step length and when steps run; same-step spawning (finding 6); per-occurrence firing; source-originated events with identity and timestamps; lookahead for pre-authored media. These interlock, and step length is the costliest to change later.
