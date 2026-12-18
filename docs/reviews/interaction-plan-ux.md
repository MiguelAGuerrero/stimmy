# Review: the interaction plan and its mockup, for UI and UX

A read-only review by a fresh agent of `docs/interaction-plan.md` and `docs/mockups/sound.html`, run in parallel with slice 0. What the plan takes from it is in the plan's section **Amendments after the UI/UX review**.

**Summary.** The plan is sound: a shared vocabulary of four shapes, with sounds as clips whose marks drive an entity, is clear for builders. Most of the risk is in what a person who is not a builder touches:
- there is no way to stop a sound;
- marking is precision drawing on a waveform, with no way to mark by acting along with the sound;
- on a phone the clip editor hides the circle, and at 320 px pushes the main lane out of view;
- a sound fresh from import drives nothing, so nobody learns that sounds move the circle.

## High

- **S.H1 No way to stop a sound, and the icon says otherwise.** A click restarts, Play mode has no pause, and sounds may run 60 s, yet the mockup shows ❚❚ on a playing sound. In a regulation app an unpleasant sound must stop at once. *Recommendation:* tap restarts; a separate ■ (or a long press) stops with a short fade; ■ in place of ❚❚.
- **S.H2 Marking needs drawing on a waveform; there is no tap-along.** A person who does not read waveforms cannot find "where it springs". *Recommendation:* **Record marks**: play the clip and capture the person's hits and holds (on the circle, a large pad, or J/F) as marks, timed by the audio clock; lane editing refines them. Build it with the editor.
- **S.H3 Phone gestures in the clip editor will fight each other.** Edges of 4 px, markers of 2 px, lanes of 30–34 px; "drag to create" against scrolling, the drawer's swipe and moving a mark; "touch to drop a hit" against selecting one. *Recommendation:* a stated gesture grammar:
  - lanes of at least 44 px;
  - edge zones of at least 24 px;
  - a touch near a mark selects it and never adds;
  - a hit is placed on lift with under 8 px of movement;
  - a span is created by a drag of at least 8 px that starts on empty space;
  - two fingers pan and zoom;
  - the drawer closes from its handle only.
- **S.H4 The phone Sounds drawer hides the circle and, at 320 px, the spans lane.** Marking needs the loop of play, watch, adjust. *Recommendation:* keep the 50 % drawer; a one-line sound picker; the detail row only while a mark is selected; the waveform and both lanes always fit at 320 × 568.

## Medium

- **S.M1 "note" and "expression" mislead outside a DAW; the feeling labels are missing where people mark and play.** *Recommendation:* the DAW words stay as ids in the Inspector and Devices; where people mark and play, lead with the feeling: "hold (note)", "beat (hit)", "build-up (mod)".
- **S.M2 Shape tags are noise in most places.** The lane already says the shape; the vocabulary legend card repeats itself. *Recommendation:* a small glyph per shape (▲ moment, ▬ span, ◢ level, ⇆ direction), spelled out in the accessible name; no tag in the Mark picker.
- **S.M3 A sound fresh from import drives nothing.** *Recommendation:*
  - give every import a default `note` over its audible part, found by a silence threshold;
  - make the example wind-up on first run, not on first opening the panel.
- **S.M4 A release can be lost between notes that touch, and on a restart.** The value never drops to 0, so the circle does not spring. *Recommendation:* guarantee a frame of 0 after every span's end, and on a restart.
- **S.M5 A hidden tab bursts every hit at once on return.** Frames stop while Web Audio plays on. *Recommendation:* suspend the audio and the scene while the page is hidden.
- **S.M6 Auditioning while the scene is paused is silent, and there is no scrubbing.** *Recommendation:* ▶ while paused resumes the scene, saying so; touching the ruler or waveform plays from there.
- **S.M7 The iPhone silent switch: a one-time note is the wrong fix.** *Recommendation:* set `navigator.audioSession.type = "playback"` where it exists (Safari 16.4 and later); a short hint only on older iOS.
- **S.M8 Soundboard pads: a scrolling row delays the press and clashes with the scene's gestures.** *Recommendation:*
  - no sideways scroll: at most two rows, or pages;
  - fire on pointerdown, with pointer capture;
  - a side column in landscape.
- **S.M9 A permanent soundboard in the calm Play mode.** *Recommendation:* show it only when a sound exists, and fade it after 5 s without a touch.
- **S.M10 No keyboard or screen-reader route for marking.** *Recommendation:*
  - **Keyboard:** a focusable lane region. Arrows move the playhead; H adds a hit and N starts or ends a note; Tab cycles marks, arrows nudge, Delete removes, Space plays.
  - **Screen reader:** marks listed by name and times, a polite live region for playing, adding and errors, and pads named with what they drive.
- **S.M11 Deleting has no undo.** *Recommendation:* a toast with Undo for 6 s; Ctrl/Cmd+Z in the clip editor.
- **S.M12 Errors and empty states are unspecified.** *Recommendation:* one plain line with one action each:
  - decode failure: "Couldn't read this file. Try an MP3, M4A or WAV."
  - over 60 s: "Use the first 60 s?"
  - storage that isn't persistent: "Saved for this visit only."
  - an empty list: "Import one, or try the wind-up."

## Low

- **S.L1** Six phone tabs clip "Sounds" at 320 px, and the mockup's icons don't match the app's text-only bar. *Recommendation:* short labels, tested at 320 px.
- **S.L2** The target picker moves between layouts. *Recommendation:* "Drives: circle ▾" as its own control at the end of the Mark bar on both.
- **S.L3** Strength is missing on the phone. *Recommendation:* show it on both layouts, as a small slider on touch.
- **S.L4** The ghost `mod` lane invites taps that do nothing. *Recommendation:* leave it out until slice 6.
- **S.L5** A refused overlap is harsh. *Recommendation:* clamp a dragged edge at its neighbour; a hit dropped on an existing one selects it.
- **S.L6** The pad does not show when a mark fires. *Recommendation:* briefly brighten its glyph as each hit fires and while each note is on, except under reduced motion.
- **S.L7** At 1024 × 700 the clip editor's detail row falls below the dock's fold. *Recommendation:* the Sounds tab opens the dock taller, or the detail row moves into the Inspector.

Contrast passes: dim text is about 5.8:1, and the moment and span colours pass on the dark lanes.
