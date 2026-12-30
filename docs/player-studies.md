# With a player

Can the visual grammar handle a player? The studies before these were scores or clips: they knew when each peak would come. A player does not say. `docs/mockups/with-a-player.html` asks four things a player raises, each played by touch in three unnamed versions in an order by lot. The owner asked for case studies with "stimmy like gestures to see if we can handle a player" (step 541).

The gestures are the app's (`web/ui/gestures.ts`): a touch acts at once, is a hold after 0.25 s, each finger is its own, and sliding up is stronger.

| Study | What a player raises | The three versions | Statement on trial |
|---|---|---|---|
| Touch | Is the hand's own shape the motif? | Takes the touch's shape; takes only its moment; its shape, 0.4 s late | 62. A gesture is a motif: a tap is a snap and a tail, a hold a build and a drop |
| Landing | When does the picture fall into place, if nobody wrote when? | On letting go; easing back over 2.4 s; at a moment of its own | 63. Letting go is the arrival |
| Company | How does a second instrument play with someone it can't predict? | Its own part; along with the player; listens, then answers with the player's phrase | 64. An instrument may answer in the player's tail |
| Tapping | What does tapping over and over add up to? | Each tap a small peak; taps add up to a swell; both | 65. Energy is on two levels, the small peak and the long shape |

These are guesses, not findings. 62 leans on Around the peak, where the owner picked the shape 12 times of 12, with clips one after another; here the hand and the picture are together, so the late version tests timing too. 65 leans on the owner's thought that each discrete step is itself a mini peak.

## Simulated players

`test/player-studies.test.ts` plays all twelve versions as someone who taps twice a second, taps eight times a second, holds for twenty seconds, puts ten fingers down at once, is erratic with two fingers, touches once, and never touches. Every value stays in reach, moves without a jump and comes to rest; a touch is answered within a tenth of a second; the answering instrument answers even one who never pauses; and energy never falls and rises deeply more than three times a second. That last is of the model's values, not a measure of flashing on the screen.

**What they showed: a tap's tail does not leave room for fast tapping.** With a 1.6 s tail, energy swings between 0.16 and 0.67 at one tap a second, 0.52 and 0.77 at two, and 0.85 and 0.90 at four. By then the taps have melted into one held level, and the motif is gone. So a motif made for a score fails a fast player unless the tail shortens or a second level takes over; Tapping tries the second.

## Not known

Whether any version feels right, whether any of it calms, and whether it holds for anyone but the owner. What was played (how many taps and holds, how long) is sent with the picks, so what is said can be set beside what was done.

## What the owner found

"This feels like something Stimmy already does": a touch that is answered confirms the direction and is no discovery. Not found yet is "a system for emergent complexity for which the interactions between instruments are producing a feel-good sensation through visual harmonics". One instrument alone can have a wide range; "the way we composite and arrange them is something we still have to really hammer out".

## Bent by each other (step 542)

`docs/mockups/bent-by-each-other.html`. The gap, read from the record: **Weave had harmonics and no interaction** (neither instrument is changed by the other), **Confluence had interaction and no harmonics** (shapes act on each other, by no ratio), and the ensemble shared a beat, colours and proportions, which the owner called matching. Nothing had both.

Three ways to combine rings, rows and a swirl were tried as stills:

| Way | What came of it |
|---|---|
| Added, grains settling where the sum is still | Two make a clean net; three make worms, in tune or not |
| Only the lines where two agree | A diagram |
| **Each moves the ground the others are drawn on** | One picture, with forms none of them has. Kept |

The third is what frequency modulation is to sound, where one oscillator moves another instead of being mixed with it (Chowning 1973, https://web.eecs.umich.edu/%7Efessler/course/100/misc/chowning-73-tso.pdf). So, on trial, statement 63a: **instruments are arranged by what each does to the ground of the others, not by where they are put or how they are laid over**.

Each instrument is a standing wave with one number for how close its lines are and how fast it breathes. As it passes the middle of its breath it bends nothing. When all pass it together the picture comes clear, and how often that can happen is the ratio of their paces. Statement 64a: **consonance, to the eye, is how often the picture comes clear.** Listening, they also pull each other's pace toward simple ratios, the simpler the harder. That two coupled oscillators hold simple ratios most firmly, in about the order of consonance, is a model of hearing (Shapira Lots and Stone 2008, https://pmc.ncbi.nlm.nih.gov/articles/PMC2607353; Large and others 2016); that it does anything for the eye is our guess. A rest held some seconds goes stale and lets go, as fullness does in Confluence.

(63a and 64a, so as not to take the numbers given to the player studies above.)

**Measured, left alone, 12 starts of 4 minutes** (`test/bent-by-each-other.test.ts`): the picture comes clear about 13 times a minute listening and 2 apart; in even time 73% against 12%; in a chord 53% of the time against 2%. Four or so chords follow one another in four minutes, in an order that differs from start to start and is written nowhere. How long a rest lasts was set by hand, for about half the time in tune: longer, it hardly changes; shorter, it seldom rests. "Clear" is the model's own number, not what an eye says.

**Where it is weak.** A ratio is seen over time and not in a still: one frame in tune looks like one out of it. The rows, the rings and the swirl are all waves, so whether an instrument of another kind (a brush, a drop) can bend and be bent is not known. The whole is one look. And it fails if Listening feels no different from Bending.

Flashing: with the pitches shaken hard for 20 s, the worst block of a 16 by 20 grid brightened and dimmed 1.4 times a second. Not tried on a real phone, and its sound was not listened to.

## Ways through (step 543)

`docs/mockups/ways-through.html`. The owner's principle: scenes change through what they share, and the player sets the scene up for it. Reaching the alignment is the trigger, and different setups lead to different scenes. In film this is a graphic match, in music a pivot chord; here the player makes the match. The theory is in the Claude Doc "Grammars within and between scenes".

- **What is shared** is one line of light. Level it is home in the first scene, closed into a ring in the second, upright in the third. Every scene is drawn in the line's own measure (along it, away from it), so all of it bends as the line does.
- **What differs** is the material and how it moves: cloth sliding along the line, strands of light standing out from it, liquid running down it. No particles: the owner asked for visual effects of other kinds.
- **The way through.** Near another scene's shape, that scene shows round the line, more the nearer. Kept there a third of a second it is taken, and on the next bar it opens outward from the line. The line goes on unchanged. Anywhere else, letting go sends the line home with a release as large as the pull.
- **In sound** each scene has a chord and a way of playing it; one note, E, is in all three chords and never stops. It is the line, heard.
- **Another way on**: untouched for 24 seconds, it goes to a scene by itself.

"Shows through" and "On the bar" can be switched off, to feel what each is worth.

**Checked** (`test/ways-through.test.ts`): all six crossings go where they should, within a fiftieth of a second of a bar; a shape passed through goes nowhere; the line never jumps as it crosses; a restless hand breaks nothing. Two crossings were made by touch on an emulated phone. **Not known**: how it feels, how it runs on a real phone, how it sounds, and whether anyone finds a way without being told. The three scenes were made for one line by one hand, so it doesn't show that scenes made apart could share one.

### What the owner found

The trigger worked: "it felt like I caused it". The range of expression was "very low": no score could be played over it, the visual grammar was not in it, and "none of these three scenes are individual voices. They seem like completely separate contexts."

## Voices on one line (step 544)

`docs/mockups/voices-on-one-line.html`. Cloth, light and liquid stop being three places and become three voices in one picture. What were the three scenes are contexts: level, ring and upright now change the colours, the layout and the part of the score, and the voices go on through.

- **One way to play, three voices.** Along the line is pitch, away from it is strength, the far side is another tone, and how long is how long. Cloth (bass) gathers its folds. Light (tune) lifts the line, with strands standing out from it. Liquid (rhythm) lets fall drops, which roll when held.
- **They change one another in the picture**: the light moves the folds and lights them, the liquid bends both, the cloth is what both are seen on.
- **A score** of 24 bars, played by the same moves a hand makes. Level sets out, the ring builds and leaves a breath, upright lands. A hand takes one voice from it and leaves the others.
- **Knobs**, three a voice, for what it is like, apart from how it is played.
- **A rule**: enough drops in one place, and on the next beat the light leaps up there, then rests eight beats. How many is a knob.
- **Keep** repeats what was played every four bars, in whichever context comes.
- **Two fingers** are the line's ends, and bend it to another context as in Ways through.

Against the grammar's rules, from stills: **one lead** holds (the line is brightest; the voice in hand comes forward), least surely in the upright part's loudest bars, where lit folds stand beside it; **one direction** holds, everything measured from the line; **room**: the cloth dims for the others and steps back inside a ring; **one material** in colour and light; **one pulse** by the score, though what a hand plays is not moved to the beat; **one clear difference** is each voice's own kind of motion.

**Checked** (`test/voices-on-one-line.test.ts`): every note of the score is one a hand can play; left alone it plays whole and changes on its bars; a hand stills its own voice only; takes come round through two changes of context; the rule fires for gathered drops and not for spread ones. By touch on an emulated phone: all three voices, a slide, Keep, the rule, a pinch to the ring and a turn to upright. **Not known**: how it feels and sounds, how it runs on a real phone, whether two fingers are found, and whether more than three voices would hold.

### What the owner found

"A step in the right direction", a little short of complexity, which montage can make up. But "the voices don't cohere compositionally. They composite okay, but there's really no rhyme or reason on how and where they interact." The player should tune the parameters so that where voices meet feels more fulfilling, or so that the scene is set up for a transition. Rules of thumb to use: foreground, background and focal point; the rule of thirds; and a camera whose work is to set up the view in which the composition is met.

## Where voices meet (step 545)

`docs/mockups/where-voices-meet.html`. The same three voices, now with a reason to be where they are.

- **Where.** One scale lies along the line for all three, so the same note is the same place, an octave or two apart. Each voice has a **seat**. A phrase is four bars worked out from the seats: the light sets out, lands with the cloth on its beat, then with the liquid, and comes home, and the others wind up to be there. So a meeting is prepared. Notes passed on the way meet nothing.
- **How.** Each pair has its own meeting: light on cloth runs along the folds, light in liquid fans out in colour, liquid on cloth runs down the crease. All three together is the strongest.
- **Three depths.** Cloth is the background, dimmer and softer away from the meeting. The meeting is the focal point. Liquid is the foreground: besides its drops, a veil close to the eye in the corner across from the focal point.
- **The camera** frames the next meeting and arrives as it lands, on a crossing of the thirds, leaving the light its room and the phrase room ahead. While it travels the depths slide apart; as it arrives they line up. It holds still under a hand.
- **The player tunes the meetings.** A drag plays a voice and leaves its seat where it ends; a tap only plays. Each voice's Reach and Tail decide how near and how late still counts as meeting.
- **And sets up the transition.** Two points on the line lead on, each to another scene. All three voices brought to one fill it, the scene beyond shows there, and it opens from that point on a bar. At the middle point they meet as fully and stay.

**Checked** (`test/where-voices-meet.test.ts`): the light lands with each voice at its seat on the beat; moving a seat moves the meeting; both leading points open their scene on a bar and home opens none; more reach and tail make more meetings; every framed meeting is on a crossing of the thirds with the layers lined up, at three window shapes. By touch on an emulated phone, three drags brought the voices together and opened the ring. **Not known**: how it feels and sounds, its speed on a real phone, whether a player finds that a drag moves a seat, and whether four bars is too long to wait to see what a move did. Inside the ring, the folds draw to a point at the centre, which pulls the eye from the focal point.

### What the owner found

The only felt difference was autoplay. Composition means the placement of the things in the picture: a focal point the voices interact round, or one of them takes the role of, with rules that hold at every transition. And no voice gave a build-up, a sustain or a drop. The owner's example: particles, a textured background and a lens. The particles' radius and velocity are the degrees; arranging them round the lens is the build-up; the explosion is not something the particles know, but something the scene finds in the state of the whole and lays over it. "Any circular arrangement of anything produces an explosive transition", the next scene has a circle at that point already, perhaps of a new instrument, and each voice answers the parts of the music.

## Round the lens (step 591)

`docs/mockups/round-the-lens.html`. The owner's example, built. The picture does nothing by itself.

- **Three voices, by degrees.** Everything is said about the focal point: a finger's distance is how far out, going round it is how far round and how fast. The matter (dust, then cloud, then light) goes from a loose heap to an arc to a turning ring. The ground winds up and raises a ridge. The lens is moved and sized. Let go, things stay as they were put, turning at the nearest speed that fits the beat, and slacken over many bars.
- **Placement.** One focal point, on a crossing of the thirds, with what is not there yet across from it as counterweight; the ground's grain leads to it. The lens has the role in the first scene, the cloud in the second, the ground's whorl in the third. As it builds, the camera brings it toward the middle and the frame darkens round it.
- **The scene reads the arrangement**, never a voice's name: how much of a circle borders the lens. Closed, it bursts on the bar. All of the matter in the lens's middle, it falls in, and leads to the other scene. How fast it turned, how long it was held and whether two circles were there at once set how strongly.
- **The next scene opens on a circle at the same place**, of something new: a ring of swelling cloud, to which the lens has to be brought; then a whorl in the ground.
- **One thing sets off another**: a ground wound and turning draws the loose matter round with it.
- **The music has parts**: verse, build, a held breath, chorus, bridge. Each quickens, hangs, widens or thins what the player has made, in proportion. The drop waits for the circle: without one the build comes round again. A circle closed early brings the breath early.

**Checked** (`test/round-the-lens.test.ts`): left alone, nothing goes off; a ring off the rim holds ten seconds and does not; closed by dust, by the lens or by the ground, it goes off, always on a bar; opened during the breath it does not; the next scene's focal point is where the last one closed. By touch on an emulated phone: circled with the dust, then the lens dragged and pinched to the cloud, through two scenes. **Not known**: how it feels and sounds, how fast it draws on a real phone (the cloud costs most), whether a player finds the circling, and whether the third scene's light reads as an instrument before it is played.

## Laws of arrangement (step 592)

`docs/mockups/laws-of-arrangement.html`. A baseline: unlike materials (dust, smoke, a current, and light, which comes in after a drop) under laws that name none of them.

- **One report.** Every component says where its parts are, how much is there and how each moves. The current has no parts; it reports what its formula moves.
- **One reader** finds turning (about a centre it works out), closing, streaming and gathering in any report.
- **Tendencies**, always on: what turns keeps its circle and settles to the beat, what is loose goes with what turns, what leads is at the focal point and the rest balances it.
- **Tension.** Order stores it, more for being fast, close and shared, and for being kept up by a hand. Two against each other hold it down. Let go, it leaks, and nothing goes off by itself.
- **Transitions.** Full, it is spent on the bar by the pattern that filled it: a hollow ring bursts, a filled whirl or a gathering falls in, a stream sweeps across.
- **Anticipation.** A copy of the scene runs 1.6 s ahead twice a second, with the hand going on and with it gone.
- **The hand** says how, never where: round turns, up gathers, down opens, sideways streams.
- **The picture** is one: smoke casts shade and takes the light of the dust, the ground is pressed and lit by both, all in one range of colour.

**Checked** (`test/laws-of-arrangement.test.ts`): each of three components turned and gathered goes off on a bar, in about 17 to 19 s; so does a rope written in the test, which the page has never met; left alone, nothing goes off, also after a drop. By touch on an emulated phone, to a drop. **Not known**: how it feels and sounds, how fast it draws on a real phone. **Lacking**: the scene after a drop is not rebuilt from the one before; new colour spreads and one component gives its place to another.

**The owner, while it was made**: one primitive a scene, a genre being what can be built of it; what a meeting makes can set off more of its kind; two scenes of different primitives joined by what the primitives have in common, the scene rebuilt, not faded. That is built separately, from research, to be compared with this.

**The owner on Laws of arrangement**: "This is visual coherence." The voices still lack a range of expression, and the score is not there to be seen: circling is a gesture and not a note. They asked what notes and chords fed to it would look like, and for rules that bring new primitives in. (The square blocks they met, where two voices turn against each other, were noise on a grid cut hard; mended.)

## Notes and chords (step 593)

`docs/mockups/notes-and-chords.html`. A note is its ratio to home and nothing else; each material shows the ratio in its own way, so the grammar is shared and the look is not.

- **Dust** draws the note against home, as Lissajous compared tuning forks by light. Home is a circle, the octave an eight, the fifth closes after two turns, the seventh after eight. A figure that does not close soon keeps turning; one that does comes to rest.
- **Smoke** folds by it; **the current** runs in waves of it. Both are home's wave and the note's together, so they repeat soon or late as the ratio does.
- **The score** is four chords, two bars each, fed by pressing them. A voice left alone or held still is the nearest note in the chord, so a chord changing redraws them all.
- **The hand** carries it: round is the bow, up and down the note (through the notes between), sideways fine or broad.
- **A third from two.** Two notes sounding make their difference, once a bar, drawn by light as one against the other. In the chord it joins the figure; out of it, it strays. It is a note too, and makes others, each weaker, at most six at once.
- **Tension** is stored while carried away from home, faster the rougher the chord, and spent on coming home.

**Checked** (`test/notes-and-chords.test.ts`): each figure closes after as many turns as its ratio says and not before; every voice is in the chord whichever is fed; a drop only on arriving home, only when carried; none without a home in the score. By touch on an emulated phone, to a drop, and a chord changed. **Not known**: how it sounds, how fast it draws on a real phone, whether the notes can be told apart while playing. **Lacking**: the next scene is still the same materials in new colour.

**The owner on this**: a chord belongs to the voices, and none of them were playing (it sounded behind them, and each lay still until touched); and the scene was not composed. So, step 594, the same page:

- **Only the voices play the chord**, each its own note, low one first, softly, from the start, in sound and in picture. Nothing plays behind them. The hand makes one of them the lead. Each button says the note its voice is on.
- **The view is always composed.** What leads (dust or smoke) is on a crossing of the thirds, the other across from it and smaller, smoke lying along the line of the thirds, the current leading to the focal point. The camera measures what is there, not what was meant, and comes as near as it can with none of the lead cut off. Each drop takes another crossing.

**Checked**: over 45 s of playing, phone and wide, dust or smoke leading, outside the 3.5 s after a drop: the lead within 4% of its crossing, about 1% of the dust off the edge, the other across from it all the time. Without a hand the voices sing and nothing builds, is made or goes off.

**The owner on this** (30 December): "As a cinematic, this is getting closer", but nothing is produced. Their proposal: "Rules define interactions between components on the scene that produce more components in interesting ways. The rules should be basic enough where they can be applied across a wide variety of compositing conditions." And to bring what the other experiments found together; the production work is here from now on.

## Rules that produce (step 595)

`docs/mockups/rules-that-produce.html`. What the three experiments agreed on: the material, the rules and the starting state are three things kept apart; rules of time carry over to any material, rules of space do once "touches" and "room" are worked out for it; and each stopped at the same place, where what an interaction made could not interact again.

So a material says one thing: where a thing of it is, as a few discs. Every rule is worked out from that, and none names a material.

- **Meet**: two that touch make a third that touches both, as large as there is room for, with something of each. The third touches both, so there are two new meetings: this is the chain.
- **Close**: what others stand all the way round holds all of them, small, turned by its step.
- **Grow**: with room beside it, a thing makes its next, by its step.
- **Split**: with more energy than it can place, a thing is two, mirrored.
- **What limits them**: energy comes only from a hand; making costs; what is large is slow; nothing is made where there is no room.
- **The hand**: held, it gives energy; dragged from a thing, it says the step (which way the next turns, larger or smaller), and that travels with the energy. The turn is in the colour too.

**Checked** (`test/rules-that-produce.test.ts`): circles, strokes, sheets, the three together, and a cross written in the test that the page never met, all make more by the same rules, most of it by Meet; nothing is made without a hand; one press ends in 3 to 5 s with about 30 things; the same play gives the same picture; one drag changed at the start leaves 1 to 9% in the same places over three minutes; the view keeps all of it in the frame. By touch on an emulated phone. **Not known**: how it sounds, how fast it draws on a real phone, whether what grew is felt to come from what was played. **Lacking**: anything that takes away, so after a minute or so strokes and sheets are nearly full and change slowly; one light and one way of drawing, no blending; no build-up and drop.

**The owner on this**: they could not tell what was going on; a touch did not do the same sort of thing twice; and it was not generative: "This structure is recursive... nothing novel is going on. It's the same thing, just repeated." Generative is "allowing the system to produce conditions for which other forms of composition can be achieved": two circles cross and make something else, light, which sets off something else again, dust, which gathers at a focal point. And then: "light, dust, and shapes all have to be composed of a primitive that allows for those interactions to occur organically rather than hard-coded in."

## One grain (step 596)

`docs/mockups/one-grain.html`. There is one kind of thing, a grain: a place, a speed, some heat and two hands. There is one law, of what happens when two are near:

- too near, they push apart, and the speed they lose is heat;
- warm, with a hand free, they take hold; one that joins a line goes on with that line's turn;
- too hot, one lets go, and its heat is speed. Everything cools.

Held it is a shape, loose it is dust, fast it is light. None of the three is named in the model, and no line says that one makes another. What was seen to follow from it, and was not written: light from where two outlines are forced across each other; two circles healing into one closed outline with pieces of both inside it; a square and a triangle joined into one figure; spirals where a finger winds dust; light turning to warm dust as it slows. Grains are never made or lost, so a shape that gives light has less of itself.

**Two things found on the way.** With light given more speed than it had heat, the whole scene caught fire and never went out: what a chain costs has to be exact, so heat and speed are now one quantity (`K`). And whether things are warm enough to take hold is what decides if a scene builds: cold it only lies there, hot it only comes apart.

**The scene adds**: a focal point, a crossing of the thirds with room, that loose warm grains are drawn to; where the first shapes stand. **The hand**: on something held, it carries it; on nothing, it warms what is there and draws it in.

**Checked** (`test/one-grain.test.ts`): circles, triangles, squares, a mix, and pentagons the page never offers; nothing happens untouched; crossing gives light and then new things held together; no grain made or lost; with no hand, heat and speed go down and it ends; the same touch does the same. By touch on an emulated phone. 1.3 ms a frame for the model here. **Not known**: sound, and speed on a real phone. **Lacking**: a zoom in where a shape is made inside another; fill, only outlines; the camera; a form in time.

**The owner on One grain** (30 December): they could tell what came of what, but "there's a level of unpredictability that is a bit too chaotic"; mastery is "knowing how to set up the environment for which I will get my desired outcome". The hit when a configuration is met is what to lean into. What is produced should be an effect: a pulsar on the beat, its note being how far it pulses over attack, sustain and release, sending out a contour that other things in the scene take up, turn and answer, and contours that make something else of each other. Then: self-replication is "just one of many production rules", to be paired with rules that transform; the rules work on things that are fundamentally the same, so that each is predictable, and are tuned to give what emerges. **For later, not now**: layouts within layouts, which Stimmy has, whose slots these shapes fill, so that a template (the thirds, say) keeps the composition.

## Contours (step 597)

`docs/mockups/contours.html`. A note is sent out at one speed, so what is seen at a distance is the note as it was that long ago: attack, hold and release become the front, the body and the tail of a contour, in the shape of what sent it. There is one kind of thing travelling, whatever sent it, so rules on it can be put together. Each is on a dial, and does nothing at none:

- **Answer**: what a contour comes to sends out its own, weaker, on the next quarter of a beat. A distance is a time: 0.8 is a beat.
- **Cross**: two contours in one place leave light there.
- **Turn**: a contour turns what it comes to, and so what that one sends.
- **Copy**: a component reached by two at once leaves a smaller copy one beat's way on. It lives four bars and all the rules act on it.
- **Hit**: three at one component within an eighth of a second, none of them faint, and it goes off, and has the beat from then on.

**The hand**: what is touched sounds for as long as it is held and goes where it is taken; an empty place sounds too, and can be the third.

**The cloth**: the ground is folded, and seen only by the contours that cross it, so a contour uncovers what is there.

**Checked** (`test/contours.test.ts`): the note is found again at a distance; arrival by distance alone; a chain ends by itself; left alone it keeps time, copies nothing and never goes off; three together is a hit and two is not; each rule does its own and nothing at none; the same playing gives the same. Tapping at random for a minute gave 1 to 7 hits, by how fast; before the rule was tightened it was 12, the most there could be. By touch on an emulated phone. **Not known**: sound, and speed on a real phone. **Lacking**: a crossing is seen but does not set anything off yet; the hit changes who has the beat and the colours, not the scene.

**The owner on Contours** (30 December): "This is a step in the right direction. Now we just have to remove some of the opinionation on the look and feel and make it bare bones. So let's focus on simple fills and simple outlines. And then let's introduce some basic layouts."

## Contours in layouts (step 598)

`docs/mockups/contours-in-layouts.html`. The rules of Contours with nothing on them, in layouts.

**The look** is two tones and one more. At rest a shape is an outline; it is filled from the middle as far as it sounds. A contour is two outlines, its front and its release, and a faint flat fill between. Where two lie over each other the place is filled in the third colour. A hit changes figure and ground about, outward from where it was. The cloth, the glow, the haze and the colours are gone.

**The layouts** are Stimmy's own model (`docs/slots-plan.md`): rows and columns of slots, each a share of the room, filled by a shape or by another layout, a shape fitted to its room. Thirds, Row, Column, Cells and Nested, each a line of data. In Thirds the largest shape's slot is two thirds of each way, so its middle is where the thirds cross.

**The rules act through the layout**, so the arrangement holds whatever they do:

- **Push** (new; Stimmy has it, step 245): what is reached takes room, and its neighbours give it.
- **Copy** divides the slot: it becomes a layout of two, the shape and its copy, for four bars, then is whole again. This is how a layout comes to be within a layout by itself.
- **Turn** keeps a long shape as long as its room allows at that angle.
- Carried to another slot, two shapes change places. A shape no longer stands just anywhere: when things meet is now set by the layout, who is in which slot, and Push.

**Checked** (`test/contours-in-layouts.test.ts`): with every rule at its most, in all five layouts, tall and wide, no two rooms ever lie over each other and each shape ends in its own; Thirds; Push gives and gives back; Copy divides and heals; changing places; quiet when left alone. About 5 to 8 hits in a minute of playing all over. By touch on an emulated phone. **Not known**: sound, and speed on a real phone. **Lacking**: layouts are chosen, not made; a hit does not change the layout.

**The owner, of what it is for**: Stimmy offering "transformative triggers": "a nice preset of basic transformations and primitives to perform those transformations on". Paths and shapes may be the primitives, "because they are defined by an expression".

### The rules as a trigger and a transformation, and what the app can say of them (read, not changed)

| Rule | Trigger | Transformation | The app today |
|---|---|---|---|
| Answer | a contour arrives | it sounds, and sends its own | From a tap, yes: `tap.far` and `tap.ago` in a formula (`src/scene/senses.ts`). From another shape in its group, yes, worked out ahead (below) |
| Cross | two contours over each other | the place is filled | The look by blend modes. When two outlines first meet can be worked out the same way; filling only the overlap cannot |
| Push | a contour arrives | more of the layout's room | The transformation, yes: `grow`, driven live (`src/scene/arrange.ts`) |
| Turn | a contour arrives | its angle | The transformation, yes: a property like any other |
| Copy | two at once | its slot divided | No: a count is fixed when the scene is made. A pool or an emitter makes new things, but not in a slot |
| Hit | three at once | figure and ground change | Yes, as a sum of arrivals (below) |

**Corrected (step 599).** This first said that one trigger was missing: what is reaching this now, from the others, by how far they are. The owner doubted it: "if everything is a formula, you can calculate ahead of time whether something will intersect another". They are right. A contour's arrival is when it left plus distance over speed, and `test/arrival.test.ts` runs it in the engine with formulas as they are: four discs in one group, a tap's contour reaching each, each sending its own, and every one arriving at every other when it is due. All the shapes share one line, with a term for each of the others (`from(0) + from(1) + ...`, a function of the group's own). Added up, the terms count what is arriving at once, so Hit is a formula too. A shape moved by a formula is met where it is.

Where working it out ahead stops:

- **A second tap.** Formulas know the last tap only. A contour still on its way from the one before is lost.
- **What was not planned.** A shape dragged, or sounded by its own history (tired, resting, answering an answer), has no formula for where it was or when it sounded. Something has to remember that as it happens. A formula cannot read when another shape last sounded.
- **Reach.** A formula names its own group's shapes, by functions that place them, and reads live only `previous`, `next` and `nearest`. Shapes in other groups would need their places written out again.
- **Answers to answers** are a term for every route between shapes: 8 shapes, 7 terms for the first, 49 for the second, 343 for the third.

So nothing is missing for one touch and a planned arrangement. What would be worth adding is memory, not a trigger: **when, and where, each shape last sounded**, as values a formula may read. Copy still needs a slot that can divide.

## One shape (step 600)

**The owner, of Contours in layouts**: there is promise, and now it is design work. "We're working with a bunch of shapes that don't connect to each other in any way, and they're occupying space in a way that's not uniform or evenly distributed based on their shape. So let's work with a single shape and see how far we can take it", to find how a shape's form relates to its look, and its look to "rules of production, transformation, and removal".

`docs/mockups/one-shape.html`. Read as one kind of shape at many sizes, not one on the screen. The shape is a right triangle, for one property: cut from its right angle square to its long side, it is two more of the same shape. So no layout is needed to hold the pieces; the form fills the sheet by itself, and always.

| What the form has | What it decides in the look | The rule |
|---|---|---|
| The sheet cut corner to corner is two of it | The proportions of the sheet are those of every piece | None has to be fitted |
| One cut makes two of itself | Large and small of one family, edge to edge | **Produce**: a strong contour through the long side cuts it. Held, it is cut on each beat |
| The two are not equal, unless the sheet is square | The smaller takes the other tone: a figure on a ground | |
| The foot of a cut stands on a line, and can slide on it | A piece grows and its twin gives way, with no gap | **Transform**: a contour through a short side |
| A cut undone is the shape it came from | Rest, and large quiet ground | **Remove**: a faint contour through the cut closes it |
| Its middle is as far from each side | Its own shape grows in it and meets all three sides at once | How it sounds |
| Its short sides meet at a right angle | Two fronts crossing square | **Hit**: two contours in together by both. The tones change places and each pair passed closes |

- **Proportions are character.** 1 : 1 is even and still, a pattern. 1 : √2 is one third to two at every cut, and the first lands where the thirds cross. 1 : 2 is one fifth to four: long, leaning, with a tight knot at one end.
- **Loud makes detail, faint takes it away**, so the point of interest is where it is played.
- Tested: the pieces always fill the sheet exactly, whatever is played; all are the one shape at rest; left alone nothing changes. Not heard, and not on a real phone.
- Not known yet: whether another shape gives as much. What it needs is the same three things: to fill its room, to divide into itself, and to have sides that differ.

## One score, any shape (step 601)

**The owner, of One shape**: "It's more so what sort of VFX we can offer and interactions that feel alive. And in this case, it's getting there... I like the way how the interaction between the components transfers energy." What do attacks, sustains, pulses, build-ups, drops and riffs look like, and how does a score play into it; over "a video game-esque drum line"; and "what abstractions does this suggest? How do we transfer this over to any arbitrary shape?... What is [the layout] passing down?"

`docs/mockups/one-shape-score.html`.

| Element | How energy goes in | What is seen |
|---|---|---|
| Attack | One strong strike | A contour leaves it and cuts what it meets by the long side. Soft, it only passes |
| Sustain | A piece held | It stays lit, takes room, and feeds those beside it on each beat |
| Pulse | A soft strike of the largest, each beat | A contour over most of the sheet, that changes nothing |
| Riff | A soft path through the same few pieces | The same line of light, again. A drag is one, and Riff plays the last one dragged |
| Build | Strikes so close that a piece is struck while it sounds | It breaks, finer and finer, and contours crowd over each other in the third colour |
| Drop | After a build and a breath, two contours of one hand meet by two sides at a right angle | The tones change places and the cuts close until it is large |

- **A score is touches and no more**: when, how strong, how long, and to which piece by what it is (the largest, the one last touched, where two will meet). It never says what is to be seen. The test plays its touches by hand and gets the same sheet. So it plays whatever sheet the person has made, and they play over it.
- The drop had to be earned to land on its bar: before "a build and a breath" it went off by accident in the build.

### What the layout owns, and what a shape does

The rules were moved from the triangle to the slot. The triangle's own results did not change by a single cut. Then two layouts (Triangles, Halves) and four shapes (Whole, Circle, Square, Star), any in any, took the same score: it builds and drops on the same bar in both layouts, and the rules never ask what the shape is.

- **The layout owns** the slots, which are beside which, what each side is (long, short, the cut), and cutting, giving room and closing. A star does not divide into stars; its slot divides, and each half is given a star.
- **It passes down** the room, the tone, and each contour: by which side it came, how strong, since when, for how long.
- **The shape owns** its outline, and how it shows a contour: a triangle is swept from the side, a circle is entered from where it touches.
- **What a layout must have** to take the rules: slots with no gap, that divide into slots of the same kind, with sides that differ.
- What changes with the layout is the character: Triangles gives large against small and a leaning line; Halves is even and upright, and builds to fewer pieces (16 against 29). An Attack there cuts nothing at first, as no two of its pieces meet by a long side with room to divide: it only gives room.

### What Stimmy's layouts pass down today (read, not changed)

| | Today |
|---|---|
| Room | Yes: a cell's width and height (`cell.w`, `room.w`), worked out by Yoga. Rectangles only |
| Look, by where the slot is | Yes: height, width, turn, scale, hue, opacity (`src/scene/given.ts`). Tone as figure and ground would be a formula of these |
| When and how strongly it hears a touch | Yes: a delay and a strength by its place (`src/scene/reach.ts`) |
| Room taken from its neighbours | Yes: `grow`, live |
| Which slots are beside it, and by which side | No: only `previous`, `next` and `nearest` |
| By which side a contour came | No |
| A contour that comes from another slot, not from the touch | No: it is what "Let formulas remember past sounds" is about |
| A slot that divides and closes as it is played | No: a count is fixed when the scene is made |

From the case studies thread, which ran One shape's model: a contour's arrival has nothing to do with the beat, so over drums its notes sound loose. Here the picture is left as it was and the echoes' notes wait for the next sixteenth, the three loudest of each. And the cut gives the pitch: at 1 : √2 the two pieces are a third and two thirds of what was cut, so with a note as high as its piece is small, each cut goes up a fifth, with an octave between twins. Used in Triangles. Not taken up: one piece per sixteenth for the picture itself, which would make a drop easier to set up.

## The rules as a module, in a scene (step 602)

**The owner**: "Imagine this as a module, and I have something like a radial design, and I wanted to select parts of the radial design to apply this module over. What would that look like?... the whole point is to apply these VFX and set up scenes for which they make sense and provide a sense of satisfaction in composition. This is the instrumentality in choreography."

`docs/mockups/radial-module.html`: a core of 6, 12 petals and a rim of 24.

- **What a module asks of its host**: which parts, how large each is, which lie side by side, and where a point of a part is drawn. The rules are as they were; only their edges are bent round.
- **What it gives back**: the tones in each part, and one event, the drop. The design answers that by swinging its rings.
- **The design keeps rules of its own**: a part not chosen turns its ring when dragged, and the module rides along.
- **How several parts take one module**: Together (a touch in one is the same touch in all), In turn (once round in a bar), Joined (one module over all; a contour goes from part to part). Together looks the most composed on a radial design, as whatever is done is done by the whole of it; Joined the most local.
- **Choreography is casting**: each ring has a part to play, by where it stands. The innermost keeps the pulse, the middle has the riff and the held note, the outermost builds, and the drop is everyone's. So the whole has a lead, an answer and a ground at every moment, whichever parts are chosen.
- Stimmy has the choosing (a group's `where`) and the together and in turn (`reach`). It has no module put over what is chosen, and none of the joining.

## Two rule sets, one scene (step 603)

**The owner**: "The stackability of it is what I'm interested in. Imagine completely different rule sets that target features of the shape different than this. How do they cooperate?... a rule set where intersections light up. And my layout is a radial design. And I want to apply both these rule sets together and see if they unify. And also set up the scene, whether by tweaking parameters, where these two rule sets can harmonize... in a way that transforms the canvas towards a state of potential."

`docs/mockups/two-rule-sets.html`: a rosette of two rings of petals over each other.

| | Contours | Crossings |
|---|---|---|
| Lives in | the inside of a petal | the points where two outlines cross |
| Moves | across an area | along the lines, crossing to crossing |
| Keeps | cuts | light |
| Writes | the tones, and how far a petal swells | the light at a crossing and on the lines |
| Cannot do alone | leave its petal | move, or make more of itself |

- **They cooperate through the design and never name each other.** Three things pass: energy (a touch, a sound), shape (a petal that sounds swells, which moves its crossings), and a drop, which either may call.
- **They unify because each does what the other cannot.** With one petal touched and the crossings loaded, contours alone stay in 1 petal of 16; with both, more than 8 are reached.
- **One owner for each thing seen**: tone belongs to one, light at the crossings to the other, so they are never at odds. The case studies thread came to the same rule.
- **A state of potential** is light kept. A crossing fills with strong touches; past a mark it is ripe, in the third colour; then light along either line sets it off, and it sets off the next. Loaded, the whole rosette waits for one touch. It is the sandpile of Bak, Tang and Wiesenfeld (1987) on a net the petals draw.
- **It cannot run away**: a crossing gives less than it held, whatever way it goes. Every run tested ends.
- **The bar joins them.** A run through most of the crossings asks for a drop, which waits for a short rest and lands on the bar. The contours' own drop does not wait: it comes as two pieces meet. Before that, the build of the score set it off early.
- **The scene is what is tuned**: Spread (how wide the petals are: from no crossings to 128), Turn (one ring against the other), Keep (how long light is kept: the potential), Light (how much of it goes into the petals rather than along the lines).

What Stimmy has today: racks stack on an entity and their links are added up, so two may move one property. It has no reading of where two outlines cross, and nothing kept there. What one shape sends and another hears is on the formula memory branch, not in `main`.

## Masking, felt as pressure (step 604)

**The owner**: "It looks incomplete because we're not utilizing the features of each shape to its fullest potential as a build-up... there's usually a compression, a shake, or some other physical movement, and color doesn't quite communicate that the most effectively." Then: "Let's try mask and let's define what its rule sets are, and what properties are targets, as well as its rate of change and the conditions for trigger", "and how it cooperates with different rule sets."

`docs/mockups/masking.html`: two pictures, one behind the other; openings in the front one show parts of the one behind. The openings move and the pictures never do.

**The scale**: how wide an opening is, in five steps. Shut 1/8, Narrow 1/2, Open 1, Wide 3/2, Whole.

| Rule | When | What it moves | How fast |
|---|---|---|---|
| Peek | touched, or given energy | size, up to Wide | 0.05 s out, 0.45 s back |
| Squeeze | held still past 0.25 s | size, down to Shut | one beat to eight, easing in and out (`charges`) |
| Strain | squeezed past half | place, side to side | six shakes a second, wider the tighter (`trembles`) |
| Burst | let go | size, past Open | 0.05 s out, 0.8 s back, as far as it had built |
| Pass | while squeezed, and let go | the openings beside it | the area at once; the energy as a Peek half as strong at each step |
| Slide | dragged | place | after the finger with a little lag, and springs home |
| Close | a bar with no energy | size, down to Narrow | over a bar |
| Whole | let go when full | size, over everything | 0.42 s; new openings then come, one each half beat |

- **Production** is Whole (a new picture, new openings), **transformation** Squeeze, Strain, Burst, Pass and Slide, **erasure** Close, and Whole again, which removes the picture in front.
- **Four rules write one size**, so they are joined in one place: Close says where it rests, Squeeze takes a share of that, and the greater of Peek and Burst is added, less the tighter it is. Added up freely they would fight.
- **What a squeeze takes is not lost**: half goes to the openings beside it, which swell, and half gathers round it as its rim. All held, none can swell, and all of it is rim: the tightest the scene can be.
- **Musical parts**: Peek is an attack, Peeks along the layout a riff, a hold on a full squeeze a sustain, one squeeze after another a build, all let go a drop, Close a rest.
- The squeeze, peek and shake are held in the tests to the engine's own `charges`, `pulse` and `trembles`.
- Changed from the first draft: the shake keeps its pace and grows wider, as `trembles` does; Burst comes as the finger lifts and not on the bar, so its cause is read.

**With other rule sets.** Every set says what it owns, takes and gives, and none names another:

| | Owns | Takes | Gives |
|---|---|---|---|
| Contours | tone inside a shape | touches, a drop | sounds, a swell, a drop |
| Crossings | light where outlines cross | touches, sounds | soft touches, a drop |
| Masking | what is seen | touches, energy at a place | the energy it lets go, a drop |

Joined, the others would be the picture behind. What sounds there would make the opening over it Peek; a Burst would play what lies under it; Whole is how a drop looks, and one of them calls it for all. The one conflict is the finger: a touch goes to the mask, and what it lets go to the rest. Defined and its two ends tested (`give`, `tell`); not yet stacked.
