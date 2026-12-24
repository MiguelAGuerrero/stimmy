// Work done a piece at a time: what takes longer than a frame has, written as
// a generator that yields wherever it can be left and gone on with later. A
// page that is drawing does some of it each frame (`creatingScene` in
// scene.ts, web/session.ts); anyone else has it all at once, with `finish`.

/** Work that gives a `T` once it is gone through. */
export type Pieces<T> = Generator<void, T, void>;

/** All that is left of it, now. */
export function finish<T>(work: Pieces<T>): T {
  for (;;) {
    const next = work.next();
    if (next.done === true) return next.value;
  }
}
