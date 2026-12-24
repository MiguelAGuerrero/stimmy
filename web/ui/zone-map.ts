// How a zone's map lies on its zone (looper.ts): its copies' dots fitted to
// it, a pixel of the scene the same both ways. The copies move, so it is
// fitted to the room they take rather than to where they are at the moment: a
// copy that goes from the edge to the middle must not make all the others jump.

export interface Dot {
  readonly x: number;
  readonly y: number;
}
/** The room the copies take, in the scene's pixels, and how many they are. */
export interface MapRoom {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly count: number;
}
export interface MapFit {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** Seconds the room takes to come most of the way in to copies that stay nearer: too slow to see. */
const COMES_IN = 12;

/** The room for `dots`, `dt` seconds after it was `had`: out at once to hold them all, and slowly in. */
export function roomFor(dots: readonly Dot[], had: MapRoom | undefined, dt: number): MapRoom {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y } of dots) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  // Others than it had: made afresh.
  if (had === undefined || had.count !== dots.length) return { left, right, top, bottom, count: dots.length };
  const share = 1 - Math.exp(-Math.max(0, dt) / COMES_IN);
  const side = (was: number, now: number, out: boolean) => (out ? now : was + (now - was) * share);
  return { left: side(had.left, left, left < had.left), right: side(had.right, right, right > had.right), top: side(had.top, top, top < had.top), bottom: side(had.bottom, bottom, bottom > had.bottom), count: dots.length };
}

/** How `room` lies in the middle of a zone of `width` by `height`. */
export function fitIn({ left, right, top, bottom }: MapRoom, width: number, height: number): MapFit {
  const scale = Math.min((width - 32) / Math.max(right - left, 1), (height - 28) / Math.max(bottom - top, 1), 4);
  return { scale, x: width / 2 - ((left + right) / 2) * scale, y: height / 2 - ((top + bottom) / 2) * scale };
}
