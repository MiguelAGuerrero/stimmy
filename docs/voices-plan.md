# A shape's voice, played by touch

The owner's question: how expressions apply to sounds interactively, and if a voice is attached to a shape, what range of behaviours can shape it with the sequences (`docs/generators-research.md`, §5). Built in step 312, except where **As built** says. Heard in `docs/mockups/voices.html`.

## The idea

A touch has the same parts as a sound: it lands, it is held, it lets go. So a behaviour gives each part of the touch a block of the sequence system, and lets the rest of the touch bend the steps as they are made.

1. **When**: four slots, each empty or holding one block: **Rest** (nobody touches), **Touch**, **Hold** and **Let go**. A block is the same as in a sequence: a part of the voice, in steps, with its lanes. Held, a block goes on past its last step: its slopes stay where they ended (a wind-up stays wound) or start again, and its patterns and waves carry on.
2. **What bends it**: time held, across, up, speed and strength, each linked by an amount to loudness, pitch, tempo, place, brightness, length or reverse. One may be linked to several. Speed keeps going after a flick and dies away, so a wheel spins on.
3. **The shape and the voice share the steps.** A step is made once. The voice plays it and the shape moves by it, so neither follows the other.

Every behaviour is these two tables filled in, as data. None has code of its own.

| Behaviour | Rest | Touch | Hold | Let go | Bent by |
|---|---|---|---|---|---|
| Wind up | | | rise, wind-up | hit | time held: louder; up: brighter |
| Pluck | | hit | | | strength: louder; across: pitch |
| Arp | | attack | arp, release | release | across: pitch; up: tempo |
| Roll | | | roll, attack | hit | up: tempo; across: pitch |
| Bounce | | attack | | fall, attack | time held: pitch; strength: louder |
| Echo | | hit | | echo, hit | across: pitch; time held: longer |
| Freeze | | attack | freeze, release | release | across: place; up: pitch |
| Scrub | | | freeze, all | | across: place; speed: louder; up: pitch |
| Bow | | | freeze, release | | speed: louder; across: pitch; up: brighter |
| Wheel | roll, attack | | roll, attack | | speed: louder and faster; up: pitch |
| Rewind | | | rewind, all | hit | up: tempo; time held: louder |
| Tremble | | attack | pulse, release | release | across: pitch; up: brighter |
| Skip | | | skip, hit | hit | across: pitch; up: tempo; time held: shorter |
| Sparkle | | attack | sparkle, release | release | up: tempo; across: pitch |
| Heartbeat | beat, attack | | beat, attack | | time held: tempo; up: pitch |
| Hum | breathe, release | | freeze, release | hit | time held: pitch; up: brighter |

The five things a touch bends are close to those of [expressive keyboards](https://midi.org/roli-keyboards-feature-five-dimensions-of-touch), with time held and speed in place of what a phone's screen cannot feel, pressure and the speed of letting go.

## Where it fits in the app

- **A slot is played by an event** the shape already hears (`hit`, `note`), so a sound's marks or a loop can play a voice as a finger does.
- **A sequence is an expression.** Its outputs are its steps' values (struck, strength, pitch, brightness, place), linked to the voice's properties and the shape's like any other. Its lanes' controls are inputs, so the links in step 2 are those a motion's controls have now (step 201), and breathing or momentum can bend a voice too.
- **`voice` today** has loudness, pitch, brightness, wobble and a pluck, one tone. It needs a sound of the person's as its source, and **place** and **length** as properties.
- **Timing.** The voice is brought up to date once a frame, too coarse for a roll. Steps have to be made a little ahead with their own times and started on [the audio clock](https://web.dev/articles/audio-scheduling); the mockup makes them 50 ms ahead, so a bend is heard up to 50 ms late, and the touch itself at once.
- **Voices at once.** Freeze keeps about four grains sounding. The player keeps 6 a sound and 24 in all, so grains need a pool of their own.

## Order

1. Phases on a sound, and the sequence function (`docs/generators-research.md`, recommended 1 and 2): both this and making new sounds read them.
2. A `voice` that plays one of the person's sounds, by its parts.
3. The four slots and the behaviours above, played by touch.
4. The bends as links in the Motions view.
5. The same on the pad.

**As built** (step 312): 1 to 3 and 5. A voice is a `voice` component with its play as data (`plays`), and a slot's block and the bends are in its own view rather than as expressions and links in Motions (4). What the shape does by the steps is an ordinary link from the voice's loudness or pitch, so it is turned off per property as any link is.

**As built** (step 314): one voice on each shape, group or scene, assigned a sound in a field; tried by made gestures, by each part alone, and by touching the shape while its Voice view is open; a shape a layout holds can have one.

**As built** (step 316): at most forty steps sound together, and the oldest makes room for a new one; a step cut off is stopped, not only turned down.

**As built** (step 325; the owner: "make this view more compact and simplified"; mockup `docs/mockups/voice-simple.html`): at rest the Voice view is its sound, its behaviour, one picture of a touch in four phases, and five gestures. What is chosen from shows only for the part pressed, a level of the trail: a phase plays and proposes sequences that suit it, on the sound chosen, over the sound's wave to say which part it reads; a gesture plays and shows what it changes, so a try and a bend are one control. The shape in the scene is the pad.

Not decided: whether a group's copies take a step each.

**As built** (step 370): a seventeenth way to play, `Muse`, for the rest slot: left alone, a note now and then. In a scene with a harmony (`web/sources/harmony.ts`) every step is made at the note of the chord of the moment nearest its own.

**As built** (step 371; mockup `docs/mockups/voice-parts.html`): the Voice view joins the four moments of a touch to the sound's parts by ribbons, each named. A slot keeps which part it plays (`part`, an id) beside the kind (`spot`): a scene kept before has only the kind, and plays the first of it, as does one whose part was deleted. A hit and its tail that are apart in the sound are laid together after its end and read as one. The parts are the sound's own, so marking one here marks it for every voice and sequence of that sound. The bends as links are still not built. What is chosen for a moment, pressed again, is cleared, and there is no None card; and a drag on the wave marks a region of any name, which the moment open plays (step 387).

**As built** (step 446): five scenes that lean on it, and what they showed it lacks, in order: `docs/voices-case-studies.md`.

**As built** (step 454): two more ways to play, `Tune` and `Note`, of notes the voice keeps (`tune`), on a beat the scene has: `docs/beat-plan.md`.
