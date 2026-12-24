// The output every live sound goes through, one per audio context: a master
// gain a little under full scale, then a limiter that acts only near the top,
// then the speakers. Sounds, their reverb, the scene's voices and the
// synthesizer's audition all meet here, so a pad of them, Roll on several zones,
// echoes and a voice sounding at once are held under clipping rather than
// breaking up (docs/architecture-audit.md, finding 3).
//
// Offline bakes are not live: they keep their own ceiling (audio/synth.ts).

/** The master gain: about −3 dB of headroom before the limiter. */
export const MASTER_GAIN = 0.7;

const masters = new WeakMap<BaseAudioContext, GainNode>();

/** How much of all this page sounds is let through, 0 to 1: a scene of a session comes and goes (session-host.ts). */
let loudness = 1;
export function loudTo(ctx: BaseAudioContext | undefined, to: number, seconds: number): void {
  loudness = to;
  if (ctx === undefined || ctx.state === "closed") return;
  const { gain } = masterOf(ctx);
  gain.cancelScheduledValues(ctx.currentTime);
  if (seconds === 0) gain.setValueAtTime(to * MASTER_GAIN, ctx.currentTime);
  else gain.setTargetAtTime(to * MASTER_GAIN, ctx.currentTime, seconds / 4);
}

/** The node a live sound connects to in place of `ctx.destination`. */
export function masterOf(ctx: BaseAudioContext): GainNode {
  let input = masters.get(ctx);
  if (input === undefined) {
    const gain = ctx.createGain();
    gain.gain.value = MASTER_GAIN * loudness;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -2;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.12;
    gain.connect(limit).connect(ctx.destination);
    masters.set(ctx, (input = gain));
  }
  return input;
}
