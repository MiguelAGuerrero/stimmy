// Pace: the picture drawn with fewer pixels where the device cannot keep up,
// as games scale their resolution. What a frame costs to draw goes with the
// pixels it covers, and a wide desktop window has ten times a phone's.
//
// It watches the time between frames. Where they come late for long enough,
// it draws at the next smaller scale, and keeps it only if that helped: a
// screen that shows 30 a second, or a page slow for another reason, gains
// nothing from a blurred picture, so it goes back. Something else busy on the
// device can look the same, so it is tried again later. Smooth for a while,
// it tries a larger scale again. Each kind of try that fails doubles its wait.

/** The scales, of the resolution the screen asks for. */
export const SCALES = [1, 0.75, 0.5] as const;
/** How long is judged at a time, in ms, and in how many frames at least. Their median is taken, so a hitch or two says nothing. */
const JUDGED = 750;
const FEWEST = 9;
/** Frames let go after a change: making new pictures is slow once. */
const SETTLING = 3;
/** Later than this, in ms, is late: under 45 a second. */
const LATE = 1000 / 45;
/** A smaller scale is kept if the time between frames fell to this share of what it was, or is no longer late. */
const HELPED = 0.9;
/** A gap longer than this, in ms, is no frame drawn slowly but a page left or stopped. */
const AWAY = 1000;
/** Smooth for this long, in ms, before a larger scale is tried again. */
const RETRY = 30_000;

export interface Pace {
  /** The share of the screen's resolution to draw at. */
  readonly scale: number;
  /** A frame came `gap` ms after the last. Whether the scale changed. */
  frame(gap: number): boolean;
  /** Start again at full: the window changed, so what was learnt no longer holds. */
  reset(): void;
}

export function createPace(): Pace {
  let level = 0;
  let gaps: number[] = [];
  let judged = 0;
  let settling = 0;
  /** The median before the last step down, while that step is on trial. */
  let before: number | undefined;
  /** Pixels were not what is slow: how long to leave the scale alone, in ms, and how long next time. */
  let resting = 0;
  let rest = RETRY;
  let smooth = 0;
  let retry = RETRY;
  /** The last change was a try at a larger scale. */
  let trying = false;

  const go = (to: number) => {
    level = to;
    settling = SETTLING;
    smooth = 0;
    return true;
  };
  return {
    get scale() {
      return SCALES[level]!;
    },
    frame(gap) {
      if (gap > AWAY) return false;
      if (resting > 0) {
        resting -= gap;
        return false;
      }
      if (settling > 0) {
        settling--;
        return false;
      }
      gaps.push(gap);
      judged += gap;
      if (judged < JUDGED || gaps.length < FEWEST) return false;
      const median = gaps.sort((a, b) => a - b)[gaps.length >> 1]!;
      const lasted = judged;
      gaps = [];
      judged = 0;
      const late = median > LATE;
      const was = before;
      before = undefined;
      if (was !== undefined && late && median > was * HELPED) {
        resting = rest;
        rest *= 2;
        return go(level - 1);
      }
      if (late) {
        if (trying) retry *= 2;
        trying = false;
        smooth = 0;
        if (level === SCALES.length - 1) return false;
        before = median;
        return go(level + 1);
      }
      smooth += lasted;
      if (level === 0 || smooth < retry) return false;
      trying = true;
      return go(level - 1);
    },
    reset() {
      level = settling = smooth = judged = resting = 0;
      gaps = [];
      before = undefined;
      trying = false;
      retry = rest = RETRY;
    },
  };
}
