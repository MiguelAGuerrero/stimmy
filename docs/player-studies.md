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
