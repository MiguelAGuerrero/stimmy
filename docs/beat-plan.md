# The scene's beat, and a voice's tune

Two things the voice case studies asked for first (`docs/voices-case-studies.md`), built together, step 454: the beat says when, a tune says what.

## The beat

A scene has one time for everything in it (`src/scene/beat.ts`): beats a minute, beats in a bar (4), and, if it says so, an input that sets it.

```ts
beat: { bpm: 100, bar: 4, setBy: "hit" }
```

A scene that says nothing has one all the same, of a second, as the metronome always had. The engine counts it, step by step; while sound runs, the sound's clock puts the count right a little each frame, so a slow frame does not pull the picture and the music apart.

What follows it:

| | How |
| --- | --- |
| A shape on every beat, or every fourth | A motion linked to the inputs `every beat` (`onBeat`) and `every bar` (`onBar`), in the tray with the others |
| A formula | `beat`, the beats gone by: `40 + 10 * wave(beat / 4)`; and `tempo`, how many a minute |
| A tap, judged | A formula of the scene's own: `beat - tap.ago * tempo / 60` is where in the beat the last tap fell (`docs/judging-plan.md`). `tap in time` (`inTime`) and `early or late` (`offBeat`), once inputs every scene was given, are not since step 491; a scene kept from before has them still |
| A node or a state | The same inputs, and the count itself as `BEATS` |
| A voice | A tune, below; and every pattern that goes by the tempo |
| A harmony | How long each chord lasts |

These inputs are data like any other: a definition with a `beat` is given by the scene (`{ every: 2 }`, `{ every: "bar" }`, `{ tells: "on", of: "hit" }`), so a scene may have one every second beat, or judge a tap or a drag, by asking for it in its own inputs.

A tap is judged by the beat it was heard with: what the page knows of how late its sound comes out is taken off (`late`). Some wireless speakers do not say. A tap is judged in the step it landed in, and each finger's by itself, though another is down (step 455). A note that is struck (a voice's `strikes`) is heard 25 ms after its step besides, so on a beat it is that much behind a tune played on it; `LAG` (`web/vocabulary.ts`) tells a scene the whole of it.

**Set by taps** (`setBy`): four, evenly, set the pace, and the last of them is the last beat of a bar. Four that keep to the pace there is, or to twice or half it, are taken as playing along: they lean on it and do not start it over. `beat set` (`beatSet`) says when.

**Begun by an input** (`barBy`, step 457): as it lands, now is a bar's first beat, at the pace there is, so a drop is on the one for tunes, `onBar` and all else that goes by the beat. It, and what `setBy` names, may be given by a route, a step after what gave it (`web/scenes/downbeat.ts`).

**Leaning to who plays** (`leansTo`, step 462): each time that input lands, the beat goes a tenth of the way to where it fell from its nearest sixteenth, and its pace a little the same way, as a band goes with whoever leads. Before, only its place moved: whoever played one part in a hundred slower than the four taps that set it was always a little late, for good.

**Its tempo by a thumb** (`web/ui/tempo-control.ts`): in the top bar of a phone, and in a tune's view: − and + (held, they go on), the number dragged sideways, or Tap. It is one tempo with the metronome's and the loops', kept with the scene.

## The tune

A voice has notes of its own (`tune` in its `plays`, `web/sources/tune.ts`): when each comes, in beats, how high, in semitones from the voice's own note, how long and how strong. A slot plays them in one of two ways:

- **Tune**: all of it, round and round. At rest, or held, it joins where the song has got to by the scene's beat, so voices with tunes of one length sing together whoever began; a touch or letting go plays it once, from its start. On a hit it is struck note by note; on a tail it is sung, each note running into the next.
- **Note**: one, the note of the moment, or the next where that is about to come: tapping along plays the melody.

Two behaviours to start from: Song and Music box.

**Written by a thumb** (`web/ui/tune-view.ts`): Tune, in the Voice view. A bar at a time, a scale up. A touch puts a note there, a drag makes it long; a touch on a note takes it off, a drag moves it, by its end changes its length. Heard as it is put. Bars, scale and how fine under it, how hard each note is with the drawer high, and which moments of a touch play it. Playing, it goes on through every change.

In a scene with a harmony, a tune's notes are drawn to the chord as every step of a voice is: written against it, some are heard elsewhere than they are drawn.

## Curves on the beat

A motion that leaves ahead of a beat so that a moment of it is on it (**lands on**, called *on the beat* until step 530, `BEAT_CURVE` in `src/library/expressions/index.ts`; mockup `docs/mockups/tempo-curves.html`). A curve is two ways:

- **Its way up**: quick, an arc, or a snap, which draws back and is then there at once. **Its way home**: a fade, an arc, or a hold and then a drop. `arc`, `snap` and `drop` are curves of the engine (`CURVES`, `src/core/graph.ts`), so any motion may take them.
- **What lands**: where it leaves, where it moves fastest, its peak, or home, on any halves or thirds of the bar.
- **How long each way is**: in beats, or at its natural speed, in seconds, the same at any tempo. Fit to tempo takes each to its nearest half beat (or third), but one too quick for that keeps its speed.

The motions there were are starts of it, by their own names: many are the same shape and differ in length. Trembles is a shake as strong as the curve is far, whole shakes to a beat.

**As built** (step 517): it reads the scene's count of its beat and its tempo and remembers nothing, so it follows a tempo tapped or dragged at once. Its landings are told over two bars, so one still on its way home as a bar ends goes on into the next; a way is a bar long at most. Where two are on at once the higher shows, less how far another draws back. A touch cannot play it: to land on a beat it has to leave before it. In the Motions view it is one curve over a bar with its moments as points to drag (`web/ui/beat-curve.ts`), shown for any motion whose definition has `lands`, one saved as the person's own included.

### On a sound's hits

The same curve may land on a sound of the scene instead (mockup `docs/mockups/land-on-sound.html`). Its shape, what lands and its two ways are as they are on the beat; where it lands is the sound's hits, each with a halfway place to the next where there is room, and how far it goes is how hard the hit is.

- **The hits are the sound's own**: those marked as hits in it (`web/sources/parts.ts`), with the build-up before and the tail after; where none are marked, those found in it. One moved in the sound is moved for every curve that lands on it.
- **Nothing knows of a sound before it is played**, so nothing leaves before it starts. Where the hit comes sooner than the way up is long, the way up is hurried, to a twentieth of a second at the least: a hit at the very start is met that late. What is hummed live has no hits known ahead, and is not landed on.
- **Fit to sound**: with the peak on the hit, the way up is the build-up and the way home the tail.

**As built** (step 530): the motion keeps only the sound's id, which hits, and each way's seconds. As it is built, the registry says when that is (`landsOn`, `Registry`; `web/sources/on-sound.ts`, `web/on-sound.ts`), so the landings are never kept and never stale, and it goes by two inputs the page gives while the sound plays: how far into it it is, and how much of it there is, which falls to nothing where it is stopped partway. What plays it does not matter: a pad, a key, a loop, or a shape's voice, whose steps count where they play a hit. Played again over itself, the last is followed. In a session, which has none of the person's sounds, such a motion is at rest.

## Not yet

- A curve on the sounds a voice has of its own (bell, drum), which are not among the scene's sounds.

- The metronome's taps and the loops' clock have the scene's tempo, not its place in the bar.
- A session does not judge by the delay of a screen, only of sound.
- A tune one voice hands to another; two notes at once from the grid (the data takes them); a tune played by the person and kept.
- How a played scene shows its beat, beyond what a scene links to it.
