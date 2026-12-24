// The space a scene's voices sound in: a room and an echo, one of each per
// audio context, shared by every voice (web/audio/voices.ts, played.ts). A
// voice sends as much of itself to each as its `space` and `echo` say, and
// still goes straight out, so a tap is a note in a place rather than a blip.
//
// The room is longer and darker than the one the pad's Echo sends to
// (web/audio/player.ts): made for notes left to ring. The echo repeats a
// note, each time quieter, darker and further into the room. Both go through
// the master (web/audio/master.ts), so they are held under clipping with
// everything else.
//
// `sendsOf` is pure: what a voice's two properties mean as gains.

import { masterOf } from "./master.ts";
import { impulse } from "./player.ts";

/** The room: how long it rings, in seconds, and how fast it dies. */
export const ROOM_SECONDS = 3.6;
export const ROOM_DECAY = 1.5;
/** What the room takes off the top, in hertz: a soft room, not a bright hall. */
export const ROOM_BRIGHT = 3600;
/** The echo: seconds between repeats, how much of each comes round again, and what it keeps of the top. */
export const ECHO_SECONDS = 0.42;
export const ECHO_AGAIN = 0.42;
export const ECHO_BRIGHT = 2400;
/** How much of the echo goes into the room as well. */
const ECHO_ROOM = 0.5;
/** The most that is sent to each, at 1. */
export const MOST_ROOM = 0.9;
export const MOST_ECHO = 0.6;

export interface Space {
  /** What is to sound in the room connects here, through a gain of its own. */
  readonly room: AudioNode;
  /** And what is to be repeated, here. */
  readonly echo: AudioNode;
}

const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** The gains a voice sends to the room and the echo by: its `space` and `echo`, 0 to 1. */
export function sendsOf(own: Readonly<Record<string, number>>): { readonly room: number; readonly echo: number } {
  return { room: clamp(own.space ?? 0) * MOST_ROOM, echo: clamp(own.echo ?? 0) * MOST_ECHO };
}

const spaces = new WeakMap<BaseAudioContext, Space>();

/** The space of `ctx`, made when a voice first asks for it: a scene whose voices are all dry never makes one. */
export function spaceOf(ctx: BaseAudioContext): Space {
  let space = spaces.get(ctx);
  if (space === undefined) {
    const room = ctx.createBiquadFilter();
    room.type = "lowpass";
    room.frequency.value = ROOM_BRIGHT;
    const convolver = ctx.createConvolver();
    const channels = impulse(ctx.sampleRate, ROOM_SECONDS, ROOM_DECAY);
    const buffer = ctx.createBuffer(channels.length, channels[0]!.length, ctx.sampleRate);
    channels.forEach((samples, c) => buffer.getChannelData(c).set(samples));
    convolver.buffer = buffer;
    room.connect(convolver).connect(masterOf(ctx));

    const echo = ctx.createGain();
    const delay = ctx.createDelay(1);
    delay.delayTime.value = ECHO_SECONDS;
    const dark = ctx.createBiquadFilter();
    dark.type = "lowpass";
    dark.frequency.value = ECHO_BRIGHT;
    const again = ctx.createGain();
    again.gain.value = ECHO_AGAIN;
    const far = ctx.createGain();
    far.gain.value = ECHO_ROOM;
    // Round and round: each repeat is what the last was, quieter and darker.
    echo.connect(delay).connect(dark);
    dark.connect(again).connect(delay);
    dark.connect(masterOf(ctx));
    dark.connect(far).connect(room);
    spaces.set(ctx, (space = { room, echo }));
  }
  return space;
}

/** The two sends of one voice, from `from`: made silent, and connected only once it sends anything. */
export interface Sends {
  /** Bring them to what its properties say, gliding over `glide` seconds (0: at once). */
  set(own: Readonly<Record<string, number>>, glide: number): void;
  disconnect(): void;
}
export function sendsFrom(from: AudioNode): Sends {
  const ctx = from.context;
  let made: { readonly room: GainNode; readonly echo: GainNode } | undefined;
  let was = { room: -1, echo: -1 };
  return {
    set(own, glide) {
      const now = sendsOf(own);
      if (made === undefined) {
        if (now.room === 0 && now.echo === 0) return;
        const space = spaceOf(ctx);
        made = { room: ctx.createGain(), echo: ctx.createGain() };
        made.room.gain.value = 0;
        made.echo.gain.value = 0;
        from.connect(made.room).connect(space.room);
        from.connect(made.echo).connect(space.echo);
      }
      // Only when it changes: set every frame, each would leave the audio thousands of changes to go through.
      for (const which of ["room", "echo"] as const) {
        if (was[which] === now[which]) continue;
        if (glide === 0) made[which].gain.value = now[which];
        else made[which].gain.setTargetAtTime(now[which], ctx.currentTime, glide);
      }
      was = now;
    },
    disconnect() {
      made?.room.disconnect();
      made?.echo.disconnect();
    },
  };
}
