// What a session and the scene in it know of each other. A session
// (session.ts) shows each scene as the page it is, in a frame of its own, so
// two can be there at once while one melts into the next. This is the seam: a
// scene asks whether it is in one, and the session holds, starts and fades it.

/** What a scene in a session gives it, once its first frame is drawn. */
export interface SessionScene {
  /** Neither step, draw nor sound. */
  hold(): void;
  /** Go on from where it was held; `shows`, with the finger that shows what a touch does (ui/first-gesture.ts). */
  go(shows: boolean): void;
  /** Bring its sound to all of it (1) or none (0) over `seconds`. */
  loud(to: number, seconds: number): void;
  /** It is done with: what it sounds is let go of. */
  end(): void;
}

/** What a session gives the scenes in it. */
export interface SessionHost {
  /** The one audio every scene of the session sounds on, made where there is none or `stuck` is it: started by a touch on one scene, it goes on in the next. */
  audio(stuck?: AudioContext): AudioContext;
  /** That audio, if a touch has made it. */
  sounding(): AudioContext | undefined;
  /** Fingers now down on the scene. */
  touched(down: number): void;
  /** Go on to the next scene, or back to the one before. */
  move(by: 1 | -1): void;
  ready(scene: SessionScene): void;
}

declare global {
  interface Window {
    stimmySession?: SessionHost;
  }
}

/** The session this page is a scene of, if it is. */
export function sessionHost(): SessionHost | undefined {
  try {
    return typeof window === "undefined" || window.parent === window ? undefined : window.parent.stimmySession;
  } catch {
    // Framed by another site.
    return undefined;
  }
}

/** The least a finger goes to flick on to another scene, in CSS pixels, and the longest it takes, in ms: slower, it drags what it is on. */
const FLICK = 70;
const FLICK_IN = 350;
/** Which way a finger that went (`x`, `y`) in `ms` flicked: on to the next, back, or neither. */
export function flicked(x: number, y: number, ms: number): 1 | -1 | undefined {
  return ms > FLICK_IN || Math.abs(x) < FLICK || Math.abs(x) < 2 * Math.abs(y) ? undefined : x < 0 ? 1 : -1;
}

/** Tell the session of every touch on this page: how many fingers are down, and a flick to another scene. */
export function tellTouches(host: SessionHost): void {
  const down = new Map<number, { readonly x: number; readonly y: number; readonly at: number }>();
  window.addEventListener("pointerdown", (event) => {
    down.set(event.pointerId, { x: event.clientX, y: event.clientY, at: event.timeStamp });
    host.touched(down.size);
  }, { capture: true, passive: true });
  const lift = (event: PointerEvent) => {
    const from = down.get(event.pointerId);
    if (from === undefined) return;
    down.delete(event.pointerId);
    host.touched(down.size);
    // One finger alone: two are playing.
    const by = event.type === "pointerup" && down.size === 0 ? flicked(event.clientX - from.x, event.clientY - from.y, event.timeStamp - from.at) : undefined;
    if (by !== undefined) host.move(by);
  };
  window.addEventListener("pointerup", lift, { capture: true, passive: true });
  window.addEventListener("pointercancel", lift, { capture: true, passive: true });
  window.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") host.move(event.key === "ArrowRight" ? 1 : -1);
  });
}
