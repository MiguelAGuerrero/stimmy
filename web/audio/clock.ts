// The page's clock told on the audio's. The scene steps by the page's, and what
// a step strikes is to sound as evenly as the steps are, though they are run
// several at once, a frame at a time. The audio's own clock moves in jumps, a
// block of sound at a time, so where it is against the page's is taken from the
// furthest it has been, let go of slowly as the two drift.

/** Seconds after its step a note sounds: longer than a frame, so that what a frame ran is all still to come. */
export const LOOK = 0.025;
/** How far the two clocks are let drift apart, a second. */
const DRIFT = 0.001;
/** Further out than this, it was stopped, or is another's: started again. */
const LOST = 0.05;

export interface AudioClock {
  /** The audio's clock is at `audio` seconds, and the page's at `page`. */
  sample(audio: number, page: number): void;
  /** What the audio's clock is when the page's is `page` seconds: undefined until it has been sampled. */
  at(page: number): number | undefined;
}

export function createAudioClock(): AudioClock {
  let ahead: number | undefined;
  let last = 0;
  return {
    sample(audio, page) {
      const now = audio - page;
      ahead = ahead === undefined || Math.abs(now - ahead) > LOST ? now : Math.max(now, ahead - DRIFT * Math.max(0, page - last));
      last = page;
    },
    at: (page) => (ahead === undefined ? undefined : page + ahead),
  };
}
