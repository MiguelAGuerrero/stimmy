# Downbeat: a scene that answers a rhythm with a drop

A case study (step 457: `web/scenes/downbeat.ts`), from the owner: "if the scene detects a rhythm, it might then react and produce a variation of some sort of a drop"; "I would have to trigger it myself by interacting with the scene in a way where high energy is developed through my interactions"; and "in a way that aligns itself with standard musical structures". It is there to see how far the system goes, and what it lacks.

## How it goes

A wheel of sixteen places is a bar. What is tapped stands on it at the step it fell on, higher taps higher, larger and paler, and a light going round plays it back.

| | What is played | What answers |
|---|---|---|
| **Count in** | Four even taps | They are the pace, and the first bar |
| **Building** | A rhythm kept: a bar like the one before it | Energy, as beads that fill a ring. A kick at 0.12, an echo of the bar at 0.24, hats at 0.36, a bass at 0.5, a roll and a riser at 0.64. More wheels show, all of it winds in, warmer. Four bars at the least. Left, it drains |
| **Breath** | (the ring full, at the next bar) | A bar of quiet, all of it closed to a point. Taps only click. On the bar's last beat it opens a ring: now |
| **Drop** | The next tap, whenever it comes | It is the drop and its first beat, in the same step: eight bars |
| **Release** | | Four bars, the tune left alone; then building, half full |

Unanswered for four bars, the breath lets go.

## What makes one drop another

- **Its tune** is the bar that was kept: as played, up two steps of the scale, as played, backwards. Over four chords (A minor, F, C, G), which its scale of five notes suits whatever was tapped.
- **Its beat** is one of three. Two or more taps held over the beat: broken. Three taps or fewer: heavy, at half time. Any other: four on the floor. Each has its own turn of the petals, its own motion and its own colours.
- **Its second half** is fuller if it was played along with.
- **Each** is a tone up from the last, three times, and leaves its bar in the sky, the last three.

Nothing is random. The same playing is the same drop.

## Whether it is a rhythm

Each tap goes to the nearest sixteenth of what was heard. A bar is like the last by the share of its taps that fall where the last one's did, less what chance would give for as many: so sixteen taps to a bar are no more a rhythm than none. What a tap adds goes by that and by how near its step it was, and no more is added in a beat than fills it in four bars. The bars lean a tenth of the way to each tap, as a band does, and by and by to their pace.

Since step 462 none of this is written in the scene. The scene remembers what is played and tells it (`src/scene/bars.ts`, `docs/bar-memory-plan.md`): how like the last bar, how busy, how far off the beat. Thirty-four of its rules became fourteen, held to the same tests. And a sound now stands on the wheel for what it is, where every one stood in the middle: a kick low, small and dark, a hat high, large and pale, and the drop sings that.

## What the engine was given

`barBy`, on a scene's beat (`src/scene/beat.ts`): an input that begins a bar. A drop does not wait for the bar, the bar begins with it, for tunes, `onBar` and all else on the beat. What sets the beat or begins a bar may now be given by a route.

## On the beat: a second one, to compare

**Downbeat on the beat** (`DOWNBEAT_SNAPPED`, step 465), next after Downbeat: a tap clicks at once, with a small light under the finger, and its note, its ring and the beat of the heart land on the next step. Sounds put on the beat are what made Rez feel musical to anyone; a touch that waits feels late. This tries for both.

- **A tap up to 0.3 of a step after one**, as it is heard, sounds at once, so nothing waits more than 0.7 of a step: 0.1 s at 108.
- **At once always**: the taps before a pace is set, which are the player's own (eight of them at most, then they go on the scene's), and the drop.
- **What is judged is unchanged**: energy, likeness, the wheel and the pace go by when the finger landed. A test holds the two scenes to the same energy and phases.
- **Two taps before one step** are one note, the later's.
- **Where sound comes out late** (a wireless speaker) the step has gone by when it is heard, so most taps sound at once, as in Downbeat.

It is the same definition but for `SNAPS`, one emitter and three racks. Either it becomes Downbeat or it goes.

## What it showed

**Strong**

- A tap, its sound and all that is seen are one step (1/120 s): the drop needed nothing for that.
- One value drives everything: energy is a single node, and the kick, the roll, the riser, the colour and the winding in are links to it.
- Simple rules are enough for much variety: a bar laid over itself at four places is a flower, and no two rhythms make the same.

**Lacking**, the most useful first

1. **No memory of a pattern.** (Built since, step 462.) A node holds one number, so a bar is packed into one, eight levels to a step. Nobody could do that in the editor. Wanted: a recorder, a motion that keeps the last bar and can be read by step.
2. **No detector of a rhythm.** (Built since, step 462.) Four even taps is all there is (`tapSteady`, `setBy`); likeness, density and leaning off the beat are written out here. Wanted as motions for any shape: how like the last bar, how busy, how far off the beat, rising or falling.
3. **No song form.** (Built since for this scene, step 468: its phases and what joins at each energy are its states, in the States view with the sounds each drives. The kinds of drop are formulas still.) Bars counted, phases that change on a bar and what each plays are formulas in code. States can wait for seconds, not bars.
4. **No drum pattern or arrangement in the editor**: a tune is one voice's, so what a kit plays in each phase cannot be made or changed there.
5. **A voice's own effects only.** The hold's "under water" is a link to each of eleven voices, for want of a filter over a group of them; ducking under the kick the same.
6. **Little weight in the sound.** Voices are single waves or single hits, with no layers and no drive, and imported samples cannot be struck by a scene's events. A drop leans on exactly that.
7. **Eight voices held and sixteen struck notes at once.** This one is near both.

**Blind spots**

- Whether it feels good. It was played by simulated players and its loudness measured, never heard or played by hand.
- A pace is only learnt from four even taps. Whoever opens with a syncopated rhythm, or swings, or plays in three, is misread.
- The thresholds (what is kept, how fast it fills) are guesses, to be set by watching people.
- **Flashing.** The first version was over the three flashes a second that is the usual limit: measured frame by frame, a quarter of a phone's screen brightened together 4 times a second at 200 beats a minute, and kicks, claps, rays and rings between them flashed a quarter of it, not always together, 4 times a second at 120 and 5 at 200. Since step 460 what lights the whole window is one rule, `lights`: a kick of the drop, 0.55 s or more after the last, so at a quick pace every other. Claps no longer brighten the sky, and the rings are fainter. Measured again, never more than 2 in a second, at 108 to 200. Passing petals still make some places change up to 3 times a second at the quickest, not together. No check does this for other scenes.
