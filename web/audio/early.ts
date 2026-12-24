// Audio started before there is a scene to play. A browser lets a page sound
// only from a touch that has lifted, a click or a key, and forgets it on the
// next page. The touch on a scene's card is one: the audio made in it is ready
// for the scene's own first touch, a hold included, which on an iPhone may not
// start any itself until the finger lifts.

import { sessionHost } from "../session-host.ts";

let early: AudioContext | undefined;

/** An audio context as the page wants it: on an iPhone, "playback" plays through the silent switch. In a session, the one its scenes share; `stuck`, one that no longer sounds. */
export function newAudio(stuck?: AudioContext): AudioContext {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session !== undefined) session.type = "playback";
  return sessionHost()?.audio(stuck) ?? new AudioContext();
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

/** The audio started early, if any was, by this page or the session it is in: the player's from now on. */
export function takeEarly(): AudioContext | undefined {
  const it = early ?? sessionHost()?.sounding();
  early = undefined;
  return it;
}
