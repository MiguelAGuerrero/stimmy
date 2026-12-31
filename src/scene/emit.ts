// An emitter's copies in time (docs/particles-plan.md): one clock for the whole
// of it, counting what it has thrown, and for each copy which throw it is now
// and how long ago that was, as nodes. A copy is used again: with `count` of
// them, throw k is copy k % count, so the oldest is always the one taken.
//
// The clock goes on by the rate, and by one for each beat of `on`; both, and
// every age, go as fast as `pace` says. The rate is held to what the copies
// can keep in the air, count / life, so none is cut short by it.
//
// One with a rate when the scene is made starts as if it had always run: full.

import { hash } from "../core/index.ts";
import { atRest, isLive, type Emit, type Live, type Sums, type Val } from "./live.ts";

export interface Emitter {
  readonly count: number;
  readonly life: Val;
  readonly rate: Val | undefined;
  readonly on: Val | undefined;
  readonly pace: Val | undefined;
}

export interface Emitting {
  readonly count: number;
  readonly life: Val;
  /** How many it has thrown, less one, as it counts up. */
  readonly clock: Live;
  /** Seconds this step is for them. */
  readonly step: Live;
  /** How many a second at the start, 0 for one that starts empty. */
  readonly full: number;
}

/** From how much what it throws by is on: what fades is off again before it is quite nothing, and a spring coming to rest does not bring it on. */
const ON = 0.1;
/** Where the clock of one that starts empty is: the first is thrown as soon as it goes on. */
const EMPTY = -0.001;

export function emitted({ count, life, rate, on, pace = 1 }: Emitter, sums: Sums, emit: Emit): Emitting {
  const most = sums.divide(count, life);
  const held = rate === undefined ? (on === undefined ? most : 0) : sums.min(sums.max(rate, 0), most);
  const full = atRest(held);
  const step = sums.multiply({ ref: emit({ op: "age", reset: 1 }), at: 1 / 120 }, sums.max(pace, 0));
  let more = sums.multiply(held, step);
  if (on !== undefined && isLive(on)) {
    const is = sums.compare(on, ">", ON) as Live;
    more = sums.add(more, sums.compare(is, ">", { ref: emit({ op: "previous", x: is.ref }), at: 0 }));
  }
  const at = full > 0 ? count - 0.5 : EMPTY;
  // It reads itself a step ago, so it is written under a name known beforehand.
  const by = emit({ op: "add", a: isLive(more) ? more.ref : more, b: 0 });
  const clock = `${by}.thrown ${at}`;
  emit({ op: "add", a: by, b: emit({ op: "previous", x: clock, initial: at }) }, clock);
  return { count, life, clock: { ref: clock, at }, step: isLive(step) ? step : { ref: emit({ op: "constant", value: step }), at: step }, full };
}

export interface Thrown {
  /** What its formulas read: in place of what a copy that stays reads by the same names. */
  readonly numbers: Readonly<Record<string, Val>>;
  /** 1 while it lives, 0 once its life is over, until it is thrown again. */
  readonly lives: Val;
}

/**
 * Copy `i` of an emitter, `along` moving it on through its life, `seed`
 * scattering it apart from other groups'.
 */
export function thrownBy({ count, life, clock, step, full }: Emitting, i: number, along: Val, seed: number, sums: Sums, emit: Emit): Thrown {
  const lasts = atRest(life);
  const start = full > 0 ? i : i - count;
  // Which throw this copy is: the latest of i, i + count, i + 2 count … the clock has come to.
  const rounds = sums.maths("floor", sums.multiply(sums.add(clock, -i), 1 / count));
  const which: Live = { ref: (sums.add(sums.multiply(rounds, count), i) as Live).ref, at: i };
  const now = { ref: emit({ op: "compare", a: which.ref, test: "!=", b: emit({ op: "previous", x: which.ref, initial: start }) }), at: 0 };
  // Its age, added up by its own time, from nothing on the step it is thrown.
  const name = `${which.ref}.age ${step.ref}`;
  // Over, it stops there, so what throws nothing can rest; where a link moves how long they live, it goes on, not to come back.
  const over = isLive(life) ? 1e6 : lasts;
  const was = emit({ op: "previous", x: name, initial: full > 0 ? Math.min((count - 0.5 - i) / full, over) : over });
  const older = emit({ op: "clamp", x: emit({ op: "add", a: was, b: step.ref }), min: 0, max: over });
  emit({ op: "mix", a: older, b: 0, t: now.ref }, name);
  // One already throwing is at rest as it starts; one yet to is drawn as if it had, so there is something to see and edit.
  const at = full > 0 ? Math.min((count - 0.5 - i) / full, lasts) : ((count - 0.5 - i) / count) * lasts;
  const lasted: Live = { ref: name, at };
  const age = isLive(life) ? sums.min(lasted, life) : lasted;
  const share = sums.clamp(sums.divide(age, life), 0, 1);
  const t = along === 0 ? share : sums.remainder(sums.add(share, along), 1);
  const scattered = seed === 0 ? which : sums.add(which, seed);
  return {
    numbers: { age, life, throw: which, "throw.now": now, t, u: t, hash: isLive(scattered) ? { ref: (sums.maths("hash", scattered) as Live).ref, at: hash(i + seed) } : hash(scattered) },
    lives: sums.compare(lasted, "<", life),
  };
}
