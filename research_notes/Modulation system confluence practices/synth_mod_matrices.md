# Software synth and DAW modulation systems: how multiple sources converge on one destination

Evidence grades used below:
- **[code]** = read directly from source on GitHub in this session (strongest).
- **[manual-src]** = read directly from manual source text on GitHub.
- **[snippet]** = taken from a web-search result summary of the cited page; the page itself could not be opened (vendor sites bitwig.com, ableton.com, native-instruments.com, u-he.com, xferrecords.com, midi.org, web.archive.org are all blocked in this sandbox). Wording is paraphrase unless quoted.
- **UNVERIFIED** = from background knowledge only, no source retrieved. Treat as a lead, not a fact.

---

## 1. When several modulators target one parameter, how are they combined?

### Takeaway
In every system where the math could be verified (Vital, Surge XT, the CLAP plugin standard co-designed by Bitwig and u-he, JUCE's MPE implementation), the rule is the same: `effective = base value + sum of (depth_i x source_i)`. Multiplication is never the default way two routings to one destination combine; multiplication appears only as an explicit, separately named feature that scales one routing's depth (see section 4), or in Ableton's clip-volume special case.

### Cited Findings

**Vital (open source)**
- [code] Each destination owns a summing node. `createBaseModControl` builds `mono_total` (a `ModulationSum` if audio-rate, else `cr::VariableAdd`) and plugs the base knob value into it as just another addend (`mono_total->plugNext(base_val)`); every modulation connection is plugged into the same node. — [vital synth_module.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/framework/synth_module.cpp)
- [code] `ModulationSum::process` is a plain sum: control-rate inputs are accumulated (`control_value_ += input(i)->source->buffer[0]`), audio-rate inputs are added sample by sample (`dest[s] += value`). No weighting, averaging, max, or normalisation. — [vital operators.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/framework/operators.cpp)
- [code] One connection's contribution (linear path) is `dest[i] = (modulation_value + bipolar_offset) * current_amount`, where `modulation_amount_ = modulation_amount * (*destination_scale_)`. — [vital modulation_connection_processor.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/modules/modulation_connection_processor.cpp)
- [code] `destination_scale` is the destination parameter's full range: `change.destination_scale = vital::Parameters::getParameterRange(connection->destination_name)`. So amount = 1.0 means "one full parameter range of travel". — [vital synth_base.cpp](https://github.com/mtytel/vital/blob/main/src/common/synth_base.cpp)

**Surge XT (open source)**
- [code] Per-voice routings: `localcopy[dst_id].f += depth * modsources[src_id]->get_output(iter->source_index) * (1.0 - iter->muted);` looped over `scene->modulation_voice`. Pure accumulation into a per-voice copy of the parameter table. — [surge SurgeVoice.cpp, `applyModulationToLocalcopy`](https://github.com/surge-synthesizer/surge/blob/main/src/common/dsp/SurgeVoice.cpp)
- [code] Global routings use the identical form: `globaldata[dst_id].f += depth * ...modsources[src_id]->get_output(src_index) * (1 - ...muted)`. — [surge SurgeSynthesizer.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/SurgeSynthesizer.cpp)
- [code] Mute is implemented as a multiply by `(1 - muted)`, i.e. a muted routing stays in the list contributing zero rather than being removed. — [surge SurgeVoice.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/dsp/SurgeVoice.cpp)
- [manual-src] "Note that modulation range is always **relative** to the base value represented by the gray slider, meaning that moving its position will then shift the whole modulation range up or down." — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)
- [manual-src] The UI distinguishes three slider states including "Parameter is modulated by the currently selected modulation source (bright-blue)", and hovering a modulated slider lists the source(s) modulating it; the routing list can "mute or remove a modulation routing entirely". — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)

**CLAP (plugin standard authored by Bitwig and u-he; the host-to-plugin form of Bitwig's modulation)**
- [code] "PARAM_VALUE sets the parameter's value ... PARAM_MOD sets the parameter's modulation amount ... The value heard is: param_value + param_mod." The host pre-sums all of its modulators into one offset before sending it. — [clap events.h](https://github.com/free-audio/clap/blob/main/include/clap/events.h)

**Bitwig Studio**
- [snippet] One modulator can drive many destinations, "each with its own modulation amount". — [Bitwig user guide, Unified Modulation System](https://www.bitwig.com/userguide/latest/the_unified_modulation_system/)
- [snippet] "the modulation range is set relatively, the range displayed is also relative and does not directly correspond to the parameter's values." — [Bitwig user guide, Unified Modulation System](https://www.bitwig.com/userguide/latest/the_unified_modulation_system/)
- [snippet] Multiple modulators may be added to the same parameter; a KVR user notes "you can have many macros modulating the same parameter, as well as other modulation sources". — [audeobox Bitwig modulators guide](https://www.audeobox.com/learn/bitwig/modulators-system-guide/); [KVR thread](https://www.kvraudio.com/forum/viewtopic.php?p=5901416)
- [snippet] Positive amounts modulate upward from the parameter's set value, negative amounts downward. — [audeobox Bitwig modulators guide](https://www.audeobox.com/learn/bitwig/modulators-system-guide/)

**Ableton Live** (two different combination models; see section 8)
- [snippet] Live 12 modulator devices (LFO, Envelope Follower etc.) in Modulation mode add to the existing value: "the modulation range relative to the base value"; in Remote Control mode "parameter values are determined solely by Envelope Follower and cannot be changed manually". — [Live 12 manual, Max for Live Devices](https://www.ableton.com/en/live-manual/12/max-for-live-devices)

**NI Massive / Massive X**
- [snippet] Massive X: "Two modulation slots are available for each parameter (left and right slot beneath a control)"; dragging a slot up gives positive (non-inverted) modulation, down gives negative (inverted); amount shown as a colour-coded ring/line next to the control. — [Massive X manual, Modulation](https://native-instruments.com/ni-tech-manuals/massive-x-manual/en/modulation)
- [snippet] Classic Massive: modulation slots sit under each knob, the third is marked "SC" for sidechain, and a coloured ring around the knob shows the active modulation range. — [Massive manual, Interaction with the user interface](https://www.native-instruments.com/ni-tech-manuals/massive-manual/en/interaction-with-the-user-interface)

**u-he Hive 2**
- [snippet] 12-slot matrix (6 per page); each slot has a source, "optionally via a second modulation source", and "2 targets can be assigned per unit, each with its own modulatable depth control". — [Plugin Boutique Hive 2 product page](https://www.pluginboutique.com/products/5392)

### Inferences
- Additive offset around a user-set base is the industry default, and it is what users of these tools will expect by default when two things drive one property.
- In Vital the base value is literally one more input to the sum. Architecturally "the knob" and "a modulator" are the same kind of thing: a contribution. That is a clean model for a system where a property has a resting value plus N channels.
- Because the sum is commutative, none of these systems has an ordering concept between routings to the same destination. Order only matters where a multiplicative stage is introduced (aux/via/sidechain), and those are always scoped to a single routing, not to the destination.
- Slot-limited designs (Massive: 3 slots per knob, Massive X: 2 plus sidechain) and matrix designs (Serum, Hive, Zebra: N global rows) and unlimited designs (Bitwig, Vital, Surge) all share the same additive semantics; they differ only in how many addends are allowed and where the UI for each addend lives.

### Gaps
- **Bitwig**: no retrievable official sentence states "contributions are summed". Supported indirectly by the relative-range wording, by CLAP's `param_value + param_mod`, and by user reports. Exact math UNVERIFIED.
- **Serum / Serum 2**: Xfer's manual could not be opened and search surfaced no passage on combination. That multiple matrix rows to one destination sum additively is UNVERIFIED (background knowledge only).
- **Massive / Massive X**: that the two or three slots on one knob add is strongly implied by the ring display but the manual sentence was not retrieved. UNVERIFIED.
- **u-he Zebra2 / Zebra 3 / Hive**: manuals unreachable. Additive combination of several matrix slots on one target is UNVERIFIED. Zebra 3's manual has a section titled "Indirect Modulation — via the matrix" (seen only as a table-of-contents hit: [Zebra3 user guide](https://u-he.com/downloads/manuals/plugins/zebra3/Zebra3%20user%20guide.pdf)).

---

## 2. How is the result bounded? What happens when the sum exceeds the range?

### Takeaway
The dominant behaviour is "sum freely, then hard-clamp at the point of use"; nobody normalises or rescales the contributions so that they fit. Wrapping exists only for inherently circular parameters. Clamping is usually done late (by whatever consumes the value), not at each routing.

### Cited Findings
- [snippet] Bitwig 6.0 beta notes: "most parameters clip when modulated to their maximum (or minimum) values"; a few circular parameters such as phase and pitch class instead "wrap to the other side of the parameter range". — [KVR, Bitwig Studio 6.0 Beta 4 thread](https://www.kvraudio.com/forum/viewtopic.php?p=9142766)
- [snippet] Bitwig lets the user set a modulation range that extends "past the parameter's normal range" (the range indicator is relative, not a promise about reachable values). — [Bitwig user guide, Unified Modulation System](https://www.bitwig.com/userguide/latest/the_unified_modulation_system/)
- [code] Vital: the summing node itself has no clamp; consumers clamp in real units, e.g. the filter does `cutoff = utils::clamp(cutoff, kMinCutoff, min_nyquist)`, `resonance_percent = utils::clamp(..., 0.0f, 1.0f)`, `mix_ = utils::clamp(filter_mix_->buffer[0], 0.0f, 1.0f)`. — [vital digital_svf.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/filters/digital_svf.cpp); [vital filter_module.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/modules/filter_module.cpp)
- [code] Vital does clamp the per-routing *amount* (not the result): `utils::clamp(input(kModulationAmount)->at(0), -1.0f, 1.0f)`. A single routing can therefore never exceed one full parameter range, even when its amount is itself being modulated; but several routings together can. — [vital modulation_connection_processor.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/modules/modulation_connection_processor.cpp)
- [code] Surge XT: float accumulation (`localcopy[dst_id].f += ...`) is unclamped; clamping happens at use sites, e.g. `float pan1 = limit_range(localcopy[pan_id].f + state.voiceChannelState->pan + state.mainChannelState->pan + (noteExpressions[PAN] * 2 - 1), -1.f, 1.f);`. — [surge SurgeVoice.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/dsp/SurgeVoice.cpp)
- [code] Surge XT treats discrete parameters differently: integer destinations are rounded and clamped immediately (`std::clamp((int)(round)(localcopy[pc.param_id].i + pc.value), pc.imin, pc.imax)`), and booleans are thresholded at 0.5. — [surge SurgeVoice.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/dsp/SurgeVoice.cpp)
- [code] Surge XT clamps the *stored depth* when converting to normalised form for display/host (`get_modulation_f01` returns `limit_range(mod / (val_max - val_min), -1, 1)`), again a per-routing limit of one full range. — [surge Parameter.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/Parameter.cpp)
- [snippet] Ableton clip volume modulation is bounded by construction rather than by clamping: "The volume envelope's output is interpreted as a relative percentage of the Clip Gain slider's current value. The result of the clip envelope's modulation can therefore never exceed the absolute volume setting." — [Live manual, Clip Envelopes](https://www.ableton.com/en/manual/clip-envelopes/)
- [manual-src] Surge's Formula modulator exposes `clamp_output` ("Can be set to false to disable the output range limit"); output is "between -1 and 1 by default". So source outputs are normalised/limited by default, destinations are not. — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)

### Inferences
- The universal pattern is three layers of bounding: (a) sources are normalised (0..1 or -1..1), (b) each routing's depth is limited to at most one full range, (c) the summed result is hard-clamped where it is consumed. Nothing bounds the *sum* before the final clamp.
- Consequence users live with: when contributions saturate, the parameter "flat-tops" at its limit and additional modulation is inaudible/invisible until the sum comes back in range. No product reviewed applies soft-knee limiting or automatic headroom scaling to a parameter sum. Bitwig even draws the over-range indicator rather than preventing it.
- Late clamping (at the consumer) rather than early clamping (at each addend) matters: with late clamping a large positive and a large negative contribution can cancel; with per-routing clamping against the range they could not.
- Ableton's "percentage of current value" volume model is the only reviewed example of a combination rule chosen so the result is in-range by construction (multiplicative attenuation, 0..100% of base).

### Gaps
- No source found describing soft limiting / saturation of a modulation sum in any of the listed products. I found no evidence it exists; absence is not proof.
- Serum, Massive, u-he clamping behaviour: UNVERIFIED (expected: hard clamp at knob range).
- Whether Bitwig clamps once after summing or per modulator is not stated in any retrieved source (search explicitly came up empty). Given CLAP sends one pre-summed offset and "the value heard is param_value + param_mod", clamp-after-sum is the likely behaviour; UNVERIFIED.

---

## 3. Unipolar vs bipolar sources and depths

### Takeaway
Sources are normalised to either 0..1 (unipolar) or -1..1 (bipolar); polarity is a property of the source or of the individual routing, and depth is a separate signed number. Both exist because they answer different questions: unipolar means "the knob position is one end of the travel" (envelopes, pressure, macros: push away from rest), bipolar means "the knob position is the centre of the travel" (LFO vibrato: wobble around rest).

### Cited Findings
- [manual-src] Surge LFO: "**Unipolar** - If active, the modulation will be in the [0 .. 1] range (unipolar). If not, it will be in the [-1 .. 1] range (bipolar)." The manual shows different range-bar drawings for a bipolar vs unipolar source on the same control. — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)
- [code] Surge ships paired sources that differ only in polarity: `ms_random_bipolar` / `ms_random_unipolar`, `ms_alternate_bipolar` / `ms_alternate_unipolar`; controller sources carry a `bipolar` flag (`is_bipolar()` / `set_bipolar()`), so macros can be switched. — [surge SurgeSynthesizer.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/SurgeSynthesizer.cpp); [surge ModulationSource.h](https://github.com/surge-synthesizer/surge/blob/main/src/common/ModulationSource.h)
- [manual-src] Surge: depth sign is implicit in the gesture: "if a modulation slider's value is smaller than the base value, the modulation polarity will be inverted." — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)
- [code] Vital: polarity is a per-connection flag, not a source property. All sources are natively 0..1; bipolar subtracts 0.5: `bipolar_offset = -bipolar_->value() * 0.5f; dest = (modulation_value + bipolar_offset) * current_amount`. So a bipolar routing at amount A swings ±A/2 of the range around the base; a unipolar one swings 0..A from the base. Total span is A in both cases. — [vital modulation_connection_processor.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/modules/modulation_connection_processor.cpp)
- [code] Vital adds a third per-connection flag, stereo, that flips the sign of the amount for the right channel (`stereo_scale = 1 - kRightOne * 2 * stereo`). — [vital modulation_connection_processor.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/modules/modulation_connection_processor.cpp)
- [snippet] Bitwig modulators with a Bipolar toggle: it "maintains the curve's shape but rescales it, so that the minimum value is -1 and the middle value is now 0". — [Bitwig user guide, modulator reference](https://www.bitwig.com/userguide/latest/modulator)
- [snippet] Ableton Live 12 modulators: "In Bipolar mode, modulation occurs in both directions with the base value at the center. In Unipolar mode, modulation is applied in a single direction from the base value." — [Live 12 manual, Max for Live Devices](https://www.ableton.com/en/live-manual/12/max-for-live-devices)
- [snippet] Steinberg HALion's matrix states the generic definition: "Unipolar sources modulate between 0 and +1. Bipolar sources modulate between -1 and +1." — [Steinberg HALion modulation matrix](https://steinberg.help/halion/v6/en/halion/topics/included_instruments/skylab_modulation_matrix_parameters_r.html)
- [snippet] Ableton modulation-envelope breakpoints "are always calibrated in percent (usually ±50 percent or zero to 100 percent)" depending on parameter, "and it's also why you may need to adjust the underlying parameter value to get the modulation range you want". — [Sound On Sound, Live 10.1](https://www.soundonsound.com/techniques/ableton-live-whats-new-101)

### Inferences
- Two conventions exist for what "bipolar at depth A" means: Surge-style (source spans -1..1, so travel is ±A, total 2A) and Vital-style (source shifted to -0.5..0.5, so travel is ±A/2, total A). Vital's convention keeps the visual range bar the same length when toggling polarity; Surge's keeps the peak excursion the same. Either is defensible; mixing them up is a known source of confusion.
- Polarity can live in three places (source, routing, depth sign) and products differ: Surge puts it on the source, Vital on the routing, Bitwig and Ableton on the modulator device. Putting it on the routing (Vital) allows the same source to be unipolar for one destination and bipolar for another.
- For signals that have a natural zero/rest (loudness, tap rate, pressure) unipolar is the natural form; for signals that are deviations (pitch relative to a centre, rate of change) bipolar is natural. The synth world treats this as metadata on the signal, not as two different kinds of connection.

### Gaps
- Serum's per-row direction control (unidirectional vs bidirectional type) could not be sourced from the Xfer manual. UNVERIFIED.

---

## 4. Depth modulation / "modulating the modulator"

### Takeaway
Scaling one routing's depth by a second source is always multiplicative, and it is always expressed as something attached to a single routing (an aux/via/sidechain field on the row) or as "the depth is itself an ordinary modulatable parameter". This is the only place multiplication appears, and it is deliberately kept distinct from "two sources on one destination", which stays additive.

### Cited Findings
- [snippet] NI Massive X: the sidechain slot sits between the two normal slots; "Sidechain modulation controls the amount of modulation applied to the slots left and right", and the sidechain source's signal is multiplied with the neighbouring slot's signal scaled by the sidechain amount. "The sidechain modulation slot can also be used like a regular modulation slot." — [Massive X manual, Modulation](https://native-instruments.com/ni-tech-manuals/massive-x-manual/en/modulation)
- [snippet] Classic Massive: the third slot marked "SC" sets up sidechain modulation; a tutorial notes that clicking SC changes the slot's behaviour and its own modulation range ring disappears (it stops contributing an offset and becomes a scaler). — [Massive manual](https://www.native-instruments.com/ni-tech-manuals/massive-manual/en/interaction-with-the-user-interface); [ADSR Sounds tutorial](https://www.adsrsounds.com/ni-massive-tutorials/understanding-native-instruments/)
- [snippet] Serum 2 "What's New" lists "Source Curves — Editable source scale curves" and "Aux Source Curves — Editable aux source scale curves", confirming the matrix row structure source + aux source, each with its own curve. — [Serum 2 What's New PDF](https://static.xferrecords.com/Serum%202%20What's%20New.pdf)
- [snippet] A Serum-style matrix documented explicitly (Ultra): "If you choose an aux source, the value of the modulation is multiplied by that source"; example: a slow-attack envelope as aux makes the modulation "fade in from nothing, to full". — [Ultra synth help, Mod Matrix](https://ultra.audio/help/synth/modulation/matrix)
- [snippet] Vital has no dedicated aux field; instead modulation amounts are themselves modulation destinations, and this can nest ("the aux assignment can go on, unlike Serum"). — [Vital forum thread](https://forum.vital.audio/t/controlling-lfos-opacity-with-a-macro/7057)
- [code] Vital implementation: the amount arrives as a processor input (`input(kModulationAmount)`), i.e. it is a summed, modulatable control like any other, then multiplies the source: `(modulation_value + bipolar_offset) * current_amount`. Modulators on an amount therefore *add* to the amount, and the amount *multiplies* the source. — [vital modulation_connection_processor.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/modules/modulation_connection_processor.cpp)
- [manual-src] Surge XT has no per-routing aux/via. Its idiom is to modulate the modulator's own Amplitude parameter: "**Amplitude** – Controls the amplitude of the modulation. This is the parameter you should use if you want to control the depth of an LFO with a controller (like controlling vibrato depth with the modulation wheel, for instance)." This scales the source for *all* of its destinations at once. — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)
- [manual-src] Surge "Modulating a Modulator": any mod source can modulate the parameters of an LFO, with a scope restriction: "an S-LFO can modulate parameters of an LFO, but an LFO cannot modulate parameters of an S-LFO". — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)
- [snippet] Bitwig: "a Modulator can also be assigned to parameters of other Modulators". — [Bitwig, An Introduction to Modulators](https://www.bitwig.com/learnings/cross-modulation-76/)
- [snippet] u-he Hive 2: each matrix slot's source is "optionally via a second modulation source", and each of the slot's two targets has "its own modulatable depth control". — [Plugin Boutique Hive 2 page](https://www.pluginboutique.com/products/5392)
- [snippet] Apple Ultrabeat uses the same vocabulary: the depth of the first modulation ("mod") can be modulated by a separate independent source ("via"). — [Logic Pro Instruments, Mod and via modulations in Ultrabeat](https://help.apple.com/logicpro-instruments/mac/10.1/en.lproj/lgsifdc02e34.html)
- [snippet] HISE's matrix modulator documents an ordering rule when both kinds are present: "every connection that scales the modulation value is applied before any unipolar / bipolar offset connections." — [HISE docs, Matrix Modulator](https://docs.hise.audio/hise-modules/modulators/envelopes/list/matrixmodulator.html)

### Inferences
- Three expressions of the same idea, in increasing generality: (1) a fixed "aux/via/SC" field per routing (Serum, Massive, Hive, Ultrabeat): one multiplier, no nesting; (2) depth as a first-class modulation destination (Vital, Hive depth knobs, Bitwig): arbitrary nesting, and several sources on a depth *add* before multiplying; (3) modulate the source's own output level (Surge Amplitude): affects every destination of that source.
- The industry-wide mental model is therefore "add across routings, multiply within a routing". A user who wants "A gates B" expresses it as B's routing with A as its aux, never as two routings whose results multiply.
- An aux source at zero silences the routing entirely. That is the practical meaning of multiplicative gating and is why aux sources are nearly always used in unipolar form.
- HISE is the one found example of a system that puts both scale-type and offset-type connections on the *destination*, with a fixed evaluation order (all scales first, then offsets). This is the closest synth-world precedent for letting two channels on one property combine by multiplication, and it needed an explicit ordering rule to be well defined.

### Gaps
- Xfer's own description of AUX SOURCE (and whether a bipolar aux inverts) could not be retrieved; the multiply semantics are sourced only from a clone's manual plus the Serum 2 feature list. Treat Serum specifics as UNVERIFIED.
- How Bitwig lets one modulator scale another routing's amount (as opposed to another modulator's parameters) was not found in any retrievable source. UNVERIFIED.
- Zebra2/Zebra 3 "via" semantics: manual unreachable. UNVERIFIED.

---

## 5. Per-voice (polyphonic) vs global (monophonic) modulation and how they combine

### Takeaway
Global and per-voice modulation are two layers that sum: `voice value = base + sum(global mods) + sum(this voice's mods)`. Scope is one-directional: a global source can feed per-voice destinations, a per-voice source cannot feed a global destination, because there is no single answer to "which voice's value?".

### Cited Findings
- [code] Vital `createPolyModControl`: builds the mono control (base + mono mods) and a separate `poly_total` sum, then `modulation_total = new Add()` joins the two. Separate readouts are kept for each (`mono_modulation_readout`, `poly_modulation_readout`). — [vital synth_module.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/framework/synth_module.cpp)
- [code] Surge: each voice does `memcpy(localcopy, paramptr, sizeof(localcopy))` (a copy of the scene parameter table, already carrying scene-level modulation) and then adds its own voice routings on top. — [surge SurgeVoice.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/dsp/SurgeVoice.cpp)
- [manual-src] Surge: "a voice modulator has separate modulation paths for each voice, meaning it can control voice-level parameters (like filter cutoff) but cannot control scene-level parameters (like FX levels or scene pitch). ... a scene modulator has one identical modulation path for the whole scene, so it can control both scene level parameters and voice level parameters." — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)
- [manual-src] Surge technical reference: "voice modulation sources can't modulate scene parameters, global/effect parameters or parameters from scene LFOs, since these are two distinctly different modulation paths." — [Surge XT manual, technical-reference.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/technical-reference.mdx)
- [manual-src] Surge: macros "are considered global modulators, meaning they are shared between and act on both scenes A and B". — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)
- [code] CLAP: "In case of a concurrent global value/modulation versus a polyphonic one, the voice should only use the polyphonic one and the polyphonic modulation amount will already include the monophonic signal." (The host does the mono + poly addition and hands each voice a single total.) Parameters separately declare `CLAP_PARAM_IS_MODULATABLE` and `CLAP_PARAM_IS_MODULATABLE_PER_NOTE_ID` / `_PER_KEY` / `_PER_CHANNEL` / `_PER_PORT`. — [clap events.h](https://github.com/free-audio/clap/blob/main/include/clap/events.h); [clap params.h](https://github.com/free-audio/clap/blob/main/include/clap/ext/params.h)
- [snippet] Bitwig: a "Per-Voice" checkbox switches a modulator from monophonic (blue) to polyphonic (green). — [Bitwig, An Introduction to Modulators](https://www.bitwig.com/learnings/cross-modulation-76/)
- [snippet] KVR thread title documents the awkward direction: "Any way to smooth out polyphonic modulation input mapped to a single parameter?" (a per-voice source driving a non-per-voice destination). — [KVR Bitwig forum](https://www.kvraudio.com/forum/viewtopic.php?t=491346)
- [code] MPE as implemented by JUCE: a note's effective bend is "the sum of the per-note pitchbend value ... and the master pitchbend of the MPE zone, weighted with the per-note pitchbend range and master pitchbend range of the zone, respectively" (`totalPitchbendInSemitones`). — [JUCE juce_MPENote.h](https://github.com/juce-framework/JUCE/blob/master/modules/juce_audio_basics/mpe/juce_MPENote.h)
- [snippet] MPE defaults: per-note bend range ±48 semitones, master bend ±2 semitones, each settable 0..±96 via RPN 0; the master channel "conveys information common to all notes in that Zone, including pedal data and overall Pitch Bend". — [MIDI Association, MPE](https://www.midi.org/articles/midi-polyphonic-expression-mpe)
- [code] JUCE handles the legacy many-notes-on-one-channel case with an explicit resolution policy per dimension (pressure, pitchbend, timbre): `lastNotePlayedOnChannel` (default), `lowestNoteOnChannel`, `highestNoteOnChannel`, `allNotesOnChannel`. — [JUCE juce_MPEInstrument.h](https://github.com/juce-framework/JUCE/blob/master/modules/juce_audio_basics/mpe/juce_MPEInstrument.h)
- [code] Surge in MPE mode sums channel-level and note-level expression: `monoAftertouchSource.set_target(state.voiceChannelState->pressure + noteExpressions[PRESSURE])`, `timbreSource.set_target(state.voiceChannelState->timbre + noteExpressions[TIMBRE])`; pan sums base + voice-channel pan + main-channel pan + note-expression pan and then clamps to [-1, 1]. — [surge SurgeVoice.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/dsp/SurgeVoice.cpp)
- [code] CLAP note expressions are "a statement of value, not cumulative ... intended as an offset from the non-note-expression voice default. A voice which had a volume of -20db absent note expressions which received a +4db note expression would move the voice to -16db." — [clap events.h](https://github.com/free-audio/clap/blob/main/include/clap/events.h)
- [snippet] Why per-note data must not be merged into one stream: if pitch bend or CC data for several notes is summed into one channel "they will clash and the sound will be erratic". — [ROLI support, What is MPE](https://support.roli.com/support/solutions/articles/36000027933-what-is-mpe-)

### Inferences
- Pitch is the clearest worked example of layered additive combination across scopes: key pitch + master bend x master range + per-note bend x per-note range + LFO/envelope offsets, all in semitones. Each layer has its own range (depth) and they simply add.
- When a narrower-scope source must drive a wider-scope destination, systems need an explicit *reduction policy* (JUCE's last / lowest / highest / all; Bitwig users asking for smoothing). This is the one place in the synth world where combination is by selection (last-wins, max, min) instead of by sum.
- For a single-user interactive app with one "performer", most signals are effectively global. The per-voice concept only becomes relevant if discrete events (each tap) spawn independent instances, each with their own envelope, that then need to be reduced onto one shared visual property. In that case the synth precedent is: per-event contributions sum onto the global base (and the app must decide how overlapping events reduce).

### Gaps
- The MPE specification text itself (MIDI Association RP-053 / M1-100-UM; Appendix on pitch bend calculation) and the MIDI 2.0 MPE Profile (M2-120-UM) could not be opened. The additive rule is cited from JUCE's implementation and Surge's implementation, not from the spec. How the spec says master-channel pressure/CC74 should combine with member-channel values is UNVERIFIED (background recollection: the spec leaves the combination to the receiver and suggests options such as max or sum; not confirmed here).
- MIDI 2.0 registered/assignable per-note controllers and per-note pitch bend (absolute per-note values with 32-bit resolution, alongside channel-wide controllers): no source retrieved; UNVERIFIED.
- Bitwig's rule for a polyphonic modulator on a monophonic destination: not documented in any retrievable source.

---

## 6. Normalised parameter space vs real units, and where curves fit

### Takeaway
Modulation is summed in the parameter's own linear "knob" domain, and any perceptual mapping (exponential frequency, quadratic time, dB) is applied once, after the sum. Curves that shape an individual source are applied before depth scaling, inside the routing. So the pipeline is: source → per-routing curve/polarity → x depth → sum with base → parameter's value mapping → clamp → use.

### Cited Findings
- [code] Vital: after building the summed control, `createMonoModControl` / `createPolyModControl` append the parameter's value scaling to the *total*: `cr::Quadratic` / `cr::Square` for `kQuadratic`, `cr::Cubic` / `cr::Cube` for `kCubic`, plus exponential and square-root variants, each plugged with `scale->plug(control_rate_total)`. Base and all modulations go through one shared mapping. — [vital synth_module.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/framework/synth_module.cpp)
- [code] Vital per-routing shaping, in order: (1) optional remap through a user-drawn curve (`map_generator_`, a `LineGenerator`, cubic-interpolated lookup, result clamped to [-1, 1]); (2) polarity shift; (3) optional power curve on the absolute value with sign preserved (`futils::powerScale(modulation_abs, current_power)`, sign restored by `^ sign_mask`); (4) multiply by amount x destination range. The power amount is itself an input (`kModulationPower`) that is smoothed per block. — [vital modulation_connection_processor.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/modules/modulation_connection_processor.cpp)
- [code] Surge stores depth in the parameter's real units, not normalised: `set_modulation_f01(v)` returns `v * (val_max.f - val_min.f)`; routing depth is then added directly to the float value. Because Surge parameters are defined in perceptually linear units (semitones for pitch/cutoff, dB for levels; see `db_to_linear(localcopy[...])`, `amp_to_linear(...)` applied after modulation), adding in real units is equivalent to adding in knob space. — [surge Parameter.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/Parameter.cpp); [surge SurgeVoice.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/dsp/SurgeVoice.cpp)
- [code] Surge extended-range parameters rescale depth through the same mapping as the value (`if (p && p->extend_range) d = p->get_extended(d)`). — [surge SurgeSynthesizer.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/SurgeSynthesizer.cpp)
- [code] CLAP's advice to hosts: "store plain values in the document (automation)"; "store modulation amount in plain value delta, not in percentage". Modulation crosses the host/plugin boundary as a delta in the parameter's plain (real-unit) space. — [clap params.h](https://github.com/free-audio/clap/blob/main/include/clap/ext/params.h)
- [snippet] Serum 2 adds editable source scale curves and aux source scale curves per matrix row (Serum 1 had a simpler per-row curve; UNVERIFIED). — [Serum 2 What's New PDF](https://static.xferrecords.com/Serum%202%20What's%20New.pdf)
- [snippet] Minimal Audio's matrix: a row curve "biases it toward lower or higher values in unipolar mode, or toward inner or outer ranges in bipolar mode". — [Minimal Audio Evoke manual, Mod Matrix](https://manual.minimal.audio/evoke-manual/modulation/mod-matrix)
- [snippet] u-he Hive 2 matrix slots have per-slot modifiers "for curvature, rectification, quantization, sample & hold, slew rate". — [Plugin Boutique Hive 2 page](https://www.pluginboutique.com/products/5392)
- [snippet] Ableton macro mappings: each mapping has its own Min and Max; "the min and max ranges act as scaling". — [Ableton forum](https://forum.ableton.com/viewtopic.php?p=1825026); [Live manual, MIDI and Key Remote Control](https://www.ableton.com/en/manual/midi-and-key-remote-control/)
- [snippet] User complaint that Ableton macros show 0..127 instead of the target's real units ("Macros with proper units of measurement"). — [Ableton forum](https://forum.ableton.com/viewtopic.php?p=1825023)

### Inferences
- Summing before the perceptual mapping is what makes additive combination behave well: +0.1 of cutoff range is the same musical interval regardless of base value or of what other modulators are doing. Summing after the mapping (in Hz) would make each contribution's audible size depend on the others.
- The equivalent for visuals: sum in a perceptually uniform domain (log scale for size, perceptual lightness, hue angle) and map to CSS/GL units once at the end.
- Per-routing curve + polarity + rectify + quantize + slew (Vital, Hive, Serum 2) corresponds directly to "shaping inside the channel". The synth world keeps every one of these inside the routing, upstream of the sum; the destination only ever sees finished, depth-scaled offsets. No reviewed product applies a curve to the *sum* other than the parameter's own fixed value mapping.
- Vital's sign-preserving power curve (shape |x|, restore sign) is the standard way to make one curve control work for both unipolar and bipolar signals.

### Gaps
- Bitwig "transfer curves": no retrievable source describes a per-routing transfer curve on a modulation amount (search explicitly found none). Bitwig offers curve-type modulators and Grid modules, but whether each routing has its own curve is UNVERIFIED.
- Whether Bitwig sums in normalised or real space for its own devices is not documented in any retrieved source; CLAP's plain-value-delta rule is the only evidence.

---

## 7. Smoothing/slew on modulation and parameters; event-driven vs continuous sources

### Takeaway
Smoothing lives in three distinct places (on the input controller, on the modulation signal between control ticks, on the parameter), and event-driven sources are not a different kind of connection: a trigger starts a generator (envelope) whose continuous output is summed exactly like an LFO's. The one special affordance for events is a "reset" that bypasses interpolation so an onset is not smeared.

### Cited Findings
- [code] Vital interpolates control-rate modulation linearly across each audio block: `delta_control_value = (control_value_ - current_control_value) * (1.0f / num_samples)`, then ramps per sample. — [vital operators.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/framework/operators.cpp)
- [code] Vital has an explicit reset path for new events: `current_control_value = utils::maskLoad(current_control_value, control_value_, getResetMask(kReset))` — voices flagged as just-started load the new value directly instead of ramping from the previous voice's value. The same pattern is used for the modulation amount. — [vital operators.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/framework/operators.cpp); [vital modulation_connection_processor.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/modules/modulation_connection_processor.cpp)
- [code] Vital mixes rates per input: control-rate sources are summed once per block and ramped; audio-rate sources are added per sample to the same destination. — [vital operators.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/framework/operators.cpp)
- [code] Vital base knob values are optionally smoothed separately (`SmoothValue` / `cr::SmoothValue` chosen by a `smooth_value` flag), independent of modulation smoothing. — [vital synth_module.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/framework/synth_module.cpp)
- [code] Surge smooths at the source for human-input controllers: mod wheel, breath, expression, sustain, aftertouch, pitch bend and macros are `ControllerModulationSource` / `MacroModulationSource` objects constructed with `storage.smoothingMode`; `processSmoothing(mode, sigma)` chases a `target[]` with selectable modes (`LEGACY`, `FAST_EXP`, ...; sigma 0.005 vs 0.0025). — [surge SurgeSynthesizer.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/SurgeSynthesizer.cpp); [surge ModulationSource.h](https://github.com/surge-synthesizer/surge/blob/main/src/common/ModulationSource.h)
- [code] Surge event handling: note-on calls `attack()` on modulation sources and note-off calls `release()` on scene LFOs; the envelope/LFO then free-runs and is read with `get_output()` in the same accumulation loop as every other source. — [surge SurgeSynthesizer.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/SurgeSynthesizer.cpp)
- [manual-src] Surge LFO trigger modes define how event-driven restarts interact with scope: Freerun (phase follows host song position), Keytrigger ("each new voice gets its own LFO triggered with it when using a voice LFO. However, when using a scene LFO, the first voice sets the LFO's position, then the other ones will follow it"), Random. — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)
- [manual-src] Some destinations are sampled only at the event: Surge LFO Phase "can be modulated. However ... its modulated value will not change after the modulation is triggered ... Only starting phase is taken into account." — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)
- [snippet] Hive 2 puts slew rate and sample & hold in the matrix slot (per routing). — [Plugin Boutique Hive 2 page](https://www.pluginboutique.com/products/5392)
- [snippet] Bitwig Segments modulator: can be per-voice or monophonic; a monophonic instance can retrigger on every note-on or only trigger for a new note when none is already held. — [Sound On Sound, Bitwig Studio 5.1](https://www.soundonsound.com/reviews/bitwig-studio-5-1)
- [code] CLAP: parameter value/modulation and note-expression events are sample-accurate timestamped events ("should be applied at the sample when received"). — [clap events.h](https://github.com/free-audio/clap/blob/main/include/clap/events.h)

### Inferences
- Synths separate "de-zippering" (interpolating between control ticks, purely an implementation necessity) from "musical lag" (a user-facing slew/smoothing parameter on a source or routing). Only the second is a design feature; it sits on the source (Surge controller smoothing, an LFO's own smoothing) or on the routing (Hive slew), never on the summed destination.
- Because smoothing is upstream of the sum, each contribution can have its own time constant: a snappy envelope and a slow follower can share a destination without one's lag smearing the other. A single lag on the destination could not do that.
- Retrigger policy is the synth-world answer to "what happens when a new event arrives while the previous response is still running": restart from zero, restart from current level (legato), ignore while held, or spawn an independent per-voice instance. Accumulation across events (each tap adds to a running total that decays) is not a standard synth envelope behaviour; it is closer to an envelope follower / leaky integrator applied to an event stream.

### Gaps
- Bitwig's parameter and modulation smoothing behaviour: no retrievable documentation.
- Ableton's smoothing on Envelope Follower/LFO device outputs and the update rate of Max for Live modulation: not retrieved. UNVERIFIED.
- Serum's and Massive's internal modulation update rates and smoothing: no source.

---

## 8. Ableton: automation vs modulation, macro ranges, and exclusive ownership

### Takeaway
Ableton has two fundamentally different control relationships. Absolute/owning control (automation, macro mapping, MIDI mapping, Remote Control mode) sets the value, allows one owner per parameter, and locks out or is overridden by the hand. Relative control (clip modulation envelopes, Live 12 device Modulation mode) offsets or scales whatever the absolute layer produced and can coexist with it. The historic one-owner limitation is a well-documented pain point that Live 11/12 has been progressively relaxing.

### Cited Findings
**Automation vs modulation**
- [snippet] "automation envelopes define the absolute value of a control at any given point in time, modulation envelopes can only influence this defined value." — [Live manual, Clip Envelopes](https://www.ableton.com/en/manual/clip-envelopes/)
- [snippet] "the advantage of modulation is that it is subject to the parameter's manual setting or to concurrent automation, whereas automation takes full control of a parameter." And: "automation and clip modulation can coexist for the same parameter." — [Sound On Sound, Live 10.1](https://www.soundonsound.com/techniques/ableton-live-whats-new-101)
- [snippet] "With modulation, moving the control simply changes the modulation starting position. On the other hand, moving a control disables automation." — [Sound On Sound, Live 10.1](https://www.soundonsound.com/techniques/ableton-live-whats-new-101)
- [snippet] Manual override of automation is a visible state: "Once you adjust the parameter, the automation LED changes color to gray to indicate the parameter's automation is inactive, overridden by the current manual setting", until re-enabled. — [Live manual, Automation](https://www.ableton.com/en/manual/automation/)
- [snippet] The two are colour-coded: "automation envelopes are colored in red, whereas modulation envelopes are colored in blue". In Arrangement, clips carry only modulation envelopes while automation lives on the track lane. — [Live manual, Clip Envelopes](https://www.ableton.com/en/manual/clip-envelopes/)
- [snippet] Clip volume modulation is multiplicative attenuation: output "is interpreted as a relative percentage of the Clip Gain slider's current value. The result ... can therefore never exceed the absolute volume setting." — [Live manual, Clip Envelopes](https://www.ableton.com/en/manual/clip-envelopes/)
- [snippet] Modulation envelope breakpoints "are always calibrated in percent (usually ±50 percent or zero to 100 percent)", which is "why you may need to adjust the underlying parameter value to get the modulation range you want". — [Sound On Sound, Live 10.1](https://www.soundonsound.com/techniques/ableton-live-whats-new-101)
- [snippet] User report (Live 10 era, Operator): some parameters (filter frequency) accept up-and-down modulation, others (filter resonance) "can only be modulated as a percentage of the maximum absolute value". — [Gearspace thread](https://gearspace.com/threads/ableton-live-modulation-question.1328552/)
- [snippet] User confusion over the percentage model: forum thread "Volume automation on Clip is based on percentage? Why not dB!". — [Ableton forum](https://forum.ableton.com/viewtopic.php?t=226925)

**Modulator devices: Modulation vs Remote Control**
- [snippet] Live 12: "Envelope Follower can control mapped parameters in two different ways: Modulation and Remote Control. Modulation is selected by default, but you can use the Mod toggle to switch to Remote Control." "When Remote Control is enabled, parameter values are determined solely by Envelope Follower and cannot be changed manually." LFO has the same Mod button. — [Live 12 manual, Max for Live Devices](https://www.ableton.com/en/live-manual/12/max-for-live-devices)
- [snippet] In Modulation mode: Bipolar = both directions "with the base value at the center"; Unipolar = "a single direction from the base value"; "Use the Modulation Amount slider to set the modulation depth. This determines the modulation range relative to the base value." — [Live 12 manual, Max for Live Devices](https://www.ableton.com/en/live-manual/12/max-for-live-devices)
- [snippet] Commentary on the change: in Live 12 "we can modulate a mapped parameter and not just remote control it". — [The Lazy Producer, Live 12 Modulation](https://mikeksmith.github.io/The_Lazy_Producer/Chapter-032-Tools-Live12_Modulation.html)
- [snippet] The underlying Max objects encode the same split: `live.modulate~` "does not take over control of the parameter it is modulating, unlike live.remote~". — [Cycling '74 live.modulate~ reference](https://docs.cycling74.com/reference/live.modulate~)

**Macros and exclusivity**
- [snippet] Each macro mapping has its own Min and Max value range, listed in the Mapping Browser. — [Live manual, MIDI and Key Remote Control](https://www.ableton.com/en/manual/midi-and-key-remote-control/). (That one macro can map to many parameters each with its own range, and that Min > Max inverts the mapping, is UNVERIFIED background knowledge; no source text retrieved.)
- [snippet] User report: "Any parameter mapped to a macro in a rack is locked to and controlled absolutely by that macro knob's settings. It would be great if each parameter's individual setting was still adjustable." — [Ableton forum, relative macro controls request](https://forum.ableton.com/viewtopic.php?p=973213)
- [snippet] Users requesting what is not supported: "It's also important to be able to assign one parameter to several macros"; a thread titled "Workaround to map two controls to one parameter?". — [Ableton forum](https://forum.ableton.com/viewtopic.php?p=931142); [Ableton forum](https://forum.ableton.com/viewtopic.php?p=1805373)
- [snippet] Conflict between owners is a recurring forum topic: "live.remote~ controlling rack macro, macro mapping overridden?". — [Cycling '74 forum](https://cycling74.com/forums/live%C2%B7remote~-controlling-rack-macro-macro-mapping-overridden)
- [snippet] Recommended workaround for combining: put the devices in a rack and map a macro to the *Depth* of the LFO/modulation device rather than to the target parameter (i.e. turn ownership conflict into depth modulation). — [The Lazy Producer, Modulators](https://mikeksmith.github.io/The_Lazy_Producer/tools-modulators.html)
- [snippet] Comparison thread exists precisely on this gap: "Bitwig 2's new modulation system vs Ableton Live's modulation options". — [KVR](https://www.kvraudio.com/forum/viewtopic.php?p=6721567)

### Inferences
- Ableton's layering, top to bottom: one absolute owner (hand, or automation, or macro, or Remote Control device) sets the base → relative modulation (clip modulation envelopes, Modulation-mode devices) offsets/scales it. "Last absolute writer wins" with an explicit override indicator for the absolute layer; additive (or percentage) for the relative layer.
- The absolute layer needs exclusivity because two absolute setters have no defined combination; the relative layer does not, because offsets commute. Ableton's history (macros and `live.remote~` first, `live.modulate~` and the Mod toggle later) shows the product moving from the ownership model toward the offset model in response to user demand. Bitwig started from the offset model in version 2.
- Macro Min/Max is a per-mapping linear range map (affine transform of a 0..1 source into a sub-range, possibly inverted). It is the absolute-mode equivalent of "depth + polarity", and since it is absolute it leaves the mapped parameter with no independent base value. That loss of the base value is the specific thing users complain about.
- Ableton exposes two relative flavours depending on parameter type: bipolar additive offset (±50% of range around the base) and unipolar multiplicative attenuation (0..100% of the base). The second guarantees the result stays in range and that the base acts as a ceiling. Users find the type-dependent switch between them confusing.

### Gaps
- The official manual sentence stating "a parameter can be mapped to only one macro" was not retrieved; exclusivity is supported only by user requests/workaround threads. Treat as well-attested but not manual-verified.
- How two Modulation-mode devices (e.g. two LFOs in Mod mode) combine on one Live 12 parameter: presumably additive, UNVERIFIED.
- Exact per-parameter rules for when Live uses ±50% additive vs 0..100% multiplicative clip modulation: only the volume case is manual-sourced.

---

## 9. Documented design rationale and known user pain points

### Takeaway
Explicit vendor rationale is scarce; the strongest written rationale is in the CLAP headers (non-destructive offset separate from value, plain-unit deltas, host-summed poly + mono). Pain points cluster around four things: exclusive ownership, range displays that do not show the real result, scope mismatch (per-voice into global), and percentage-vs-units confusion.

### Cited Findings
- [code] CLAP rationale, value vs modulation as separate channels: `PARAM_VALUE` "sets the parameter's value", `PARAM_MOD` "sets the parameter's modulation amount", "The value heard is: param_value + param_mod". Keeping them separate means modulation never overwrites the stored/automated value (non-destructive). — [clap events.h](https://github.com/free-audio/clap/blob/main/include/clap/events.h)
- [code] CLAP rationale on units: "store modulation amount in plain value delta, not in percentage". — [clap params.h](https://github.com/free-audio/clap/blob/main/include/clap/ext/params.h)
- [code] Surge has a helper named `can_be_nondestructively_modulated()`, showing "non-destructive" is a named design property in that codebase too. — [surge Parameter.cpp](https://github.com/surge-synthesizer/surge/blob/main/src/common/Parameter.cpp)
- [snippet] Bitwig acknowledges that its range indicator is not the truth: the range "is set relatively, the range displayed is also relative and does not directly correspond to the parameter's values", and it can be dragged past the parameter's range. — [Bitwig user guide, Unified Modulation System](https://www.bitwig.com/userguide/latest/the_unified_modulation_system/)
- [snippet] Pain point, exclusive ownership (Ableton): requests for relative macros, for one parameter on several macros, and for workarounds to map two controls to one parameter (see section 8). — [Ableton forum](https://forum.ableton.com/viewtopic.php?p=973213); [Ableton forum](https://forum.ableton.com/viewtopic.php?p=1805373)
- [snippet] Pain point, units (Ableton): "Macros with proper units of measurement"; "Volume automation on Clip is based on percentage? Why not dB!". — [Ableton forum](https://forum.ableton.com/viewtopic.php?p=1825023); [Ableton forum](https://forum.ableton.com/viewtopic.php?t=226925)
- [snippet] Pain point, range depends on base (Ableton): "you may need to adjust the underlying parameter value to get the modulation range you want". — [Sound On Sound, Live 10.1](https://www.soundonsound.com/techniques/ableton-live-whats-new-101)
- [snippet] Pain point, scope mismatch (Bitwig): "Any way to smooth out polyphonic modulation input mapped to a single parameter?". — [KVR Bitwig forum](https://www.kvraudio.com/forum/viewtopic.php?t=491346)
- [manual-src] Pain point, scope restriction (Surge): the manual has to spell out that voice sources cannot reach scene/global/FX parameters and that an LFO cannot modulate an S-LFO. — [Surge XT manual, technical-reference.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/technical-reference.mdx)
- [snippet] Pain point, fixed aux depth (Serum vs Vital): Vital forum users contrast Serum's single AUX field with Vital's nestable amount modulation. — [Vital forum](https://forum.vital.audio/t/controlling-lfos-opacity-with-a-macro/7057)
- [snippet] Structural limit (Massive): the classic slots per knob (third doubling as SC) and Massive X's two plus sidechain cap how many sources can converge. (That users experience this as a pain point is my inference; no complaint source retrieved.) — [Massive manual](https://www.native-instruments.com/ni-tech-manuals/massive-manual/en/interaction-with-the-user-interface); [Massive X manual](https://native-instruments.com/ni-tech-manuals/massive-x-manual/en/modulation)
- [manual-src] Mitigation pattern (Surge): the UI shows, per slider, whether it is modulated at all, whether by the currently selected source, lists all sources on hover, and has a modulation list where each routing can be muted or removed and displayed as "Values, Depths and Ranges". — [Surge XT manual, modulation-routing.mdx](https://github.com/surge-synthesizer/surge-synth-team.org/blob/main/src/content/products/surge-xt/manual/modulation-routing.mdx)
- [code] Mitigation pattern (Vital): the engine keeps separate live readouts of total mono and total poly modulation per destination (`mono_modulation_readout`, `poly_modulation_readout`) so the UI can draw the actual modulated value next to the knob. — [vital synth_module.cpp](https://github.com/mtytel/vital/blob/main/src/synthesis/framework/synth_module.cpp)

### Inferences
- Summary of the convergent design across products:
  1. Destination has a user-owned base value that modulation never overwrites.
  2. Each routing = (source, optional shaping, signed depth as a fraction of the destination's range, polarity).
  3. Routings to the same destination sum with the base, in the destination's linear knob domain.
  4. The sum is hard-clamped (or wrapped for circular parameters) at the point of use; overshoot is allowed and silently clipped.
  5. Multiplication exists only as depth scaling inside one routing (aux / via / sidechain / modulatable amount).
  6. Scope layers (global, per-voice, per-note expression) add; narrower-to-wider requires an explicit reduction policy.
  7. Smoothing and curves belong to the source or routing, upstream of the sum.
- The products users describe as most flexible (Bitwig, Vital) are the ones with no ownership and no slot limit; the product with the most documented complaints on this topic (Ableton pre-12) is the one built on exclusive ownership. This is suggestive, but it is forum-sampled evidence, not a controlled comparison.
- The main cost of free additive summing, visible in every additive product, is legibility: users cannot easily predict the combined range, so the products that do it well invest in per-routing range rings, live modulated-value indicators, per-routing mute, and a list view of everything hitting a destination.
- Alternatives to summing that appear at all in this ecosystem, and where: last-writer-wins with override indicator (Ableton automation vs hand), exclusive ownership (Ableton macros, Remote Control), multiplicative attenuation of the base (Ableton clip volume), selection policy last/lowest/highest/all (JUCE MPE legacy mode), scale-then-offset ordering on the destination (HISE). None of the listed mainstream synths offers max/min/average as a user-selectable combine mode for a parameter.

### Gaps
- No first-party design essays from Bitwig, Xfer, Matt Tytel (Vital), u-he or NI on *why* additive was chosen were found. The rationale above is read from code comments and manuals, not from stated design intent.
- Sound On Sound's Bitwig 2 review (the release that introduced the unified modulation system) appeared in search results but its text was not retrievable.
- Access limitation: bitwig.com, ableton.com, native-instruments.com, u-he.com, xferrecords.com, vital.audio docs, midi.org, cycling74.com and web.archive.org were all blocked for direct fetch. Every Bitwig, Ableton, NI, u-he, Serum and MIDI Association item above rests on search-result summaries and should be re-verified against the original pages if it becomes load-bearing.
