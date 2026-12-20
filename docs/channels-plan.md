# Channels

The owner's case: a drum loop's kick, snare and crash are all marked `hit`, so a scene cannot make the kick swell the tiles and the snare flash them. Mockup: `docs/mockups/channels.html` (not built).

## The model

- **Kinds** are the six words a person already knows, each of a shape: hit (a beat, moment), note (a hold, span), expression (an amount, level), mod (a build-up, level), pressure (level), bend (a lean, direction). A kind decides how marks are drawn and what they can drive.
- **Channels** are named streams, each of one kind: `kick`, `snare` and `crash` are beat channels, `bass` a hold channel. A sound's mark lanes send on channels; feeds and mappings listen to one channel.
- Each kind keeps a **default channel of its own name**, so every scene, sound and binding plays as today with no change.

This is after a DAW's drum rack (each pad its own chain) and General MIDI's drum map (each drum its own note). The engine needs little: a scene may already define its own inputs, each of a shape (docs/signals-plan.md); a channel is a scene input whose shape is its kind.

## Open questions, drawn at the recommended answers

The owner asked for the mockup before answering; it assumes:

1. **Channels live in the scene, shared.** Any sound can send on `snare`; anything in the scene can listen. Rename once, everything follows.
2. **A channel's kind is fixed.**
3. **A channel routed nowhere also counts as its kind's default** (`snare` is still a `hit`), so marking a loop in detail never makes a scene go quiet.
4. **Sounds only, for now.** Taps go to what they touch; keys, taps and loops sending on channels come later.

## What would be built, least first

1. A sound's marks keyed by channel, not word (today's marks read as the default channels); the clip gives values by channel, with the fallback.
2. The sound editor: a lane a channel, `+ Channel` (pick one of the scene's or name one with a kind), the wand on the lane in view.
3. Feeds and mappings pick a channel of their kind in the Inspector.
4. The scene's channel list (the patch bay): who sends, who listens, a meter, rename.
