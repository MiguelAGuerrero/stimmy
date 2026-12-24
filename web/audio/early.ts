// Audio started before there is a scene to play. A browser lets a page sound
// only from a touch that has lifted, a click or a key, and forgets it on the
// next page. The touch on a scene's card is one: the audio made in it is ready
// for the scene's own first touch, a hold included, which on an iPhone may not
// start any itself until the finger lifts.

let early: AudioContext | undefined;

/** An audio context as the page wants it: on an iPhone, "playback" plays through the silent switch. */
export function newAudio(): AudioContext {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session !== undefined) session.type = "playback";
  return new AudioContext();
}

/** One silent sample, played in a gesture: older iOS starts audio only for something played in it. */
export function silence(ctx: AudioContext): void {
  const node = ctx.createBufferSource();
  node.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
  node.connect(ctx.destination);
  node.start();
}

/** Start the audio, in a gesture, for the player to come. */
export function startEarly(): void {
  if (early !== undefined) return;
  early = newAudio();
  void early.resume();
  silence(early);
}

/** The audio started early, if any was: the player's from now on. */
export function takeEarly(): AudioContext | undefined {
  const it = early;
  early = undefined;
  return it;
}
