// A session: the app to experience, not to build in. One scene fills the
// screen, already moving, with nothing to choose. Every minute or so it melts
// into the next; a flick goes on sooner, or back, and a scene that is touched
// stays. The finger that shows what a touch does comes once, in the first.
//
// Each scene is its own page in a frame (session-host.ts), run as in Play with
// nothing over it. The next is loaded behind the one showing and held, so it is
// there when it is asked for.

import type { SessionHost, SessionScene } from "./session-host.ts";
import { studioAt } from "./scenes/index.ts";
import { icon } from "./ui/icons.ts";

/** The scenes gone through, in order, and round again: a calm one first. */
export const JOURNEY = ["lotus", "ripples", "mandala", "dawn", "comets", "garden", "shell", "rose", "kaleidoscope", "lens"] as const;

/** Seconds a scene has, and seconds it has at least from when it was last touched. */
export const STAYS = 60;
export const LINGERS = 30;
/** Milliseconds the first scene has to start in: past that it shows as it is, with what went wrong. */
const STARTS_IN = 15000;
/** Seconds one scene takes to melt into the next: by itself, and asked to. */
const MELTS = 3;
const SKIPS = 0.9;

/** Whether the scene showing gives way to the next, `now`, all in seconds: not under a finger, nor soon after one. */
export function due(now: number, { shown, touched, down }: { readonly shown: number; readonly touched: number | undefined; readonly down: boolean }): boolean {
  return !down && now - shown >= STAYS && (touched === undefined || now - touched >= LINGERS);
}

/** Which scene is `by` from `at`, round the ends. */
export const placeFrom = (at: number, by: number, of: number = JOURNEY.length): number => (((at + by) % of) + of) % of;

interface Shown {
  readonly at: number;
  readonly frame: HTMLIFrameElement;
  scene?: SessionScene;
}

export function openSession(container: HTMLElement): void {
  let context: AudioContext | undefined;
  let current: Shown | undefined;
  /** Loaded, or loading, to be next. */
  let coming: Shown | undefined;
  /** The scene asked for shows as soon as it is there, melting in over so long. */
  let asked: number | undefined;
  let melting = false;
  /** How many have been shown: each is over those before it. */
  let over = 0;
  /** Seconds the session has been in view. */
  let now = 0;
  let [shown, touched, down] = [0, undefined as number | undefined, false];

  const load = (at: number): Shown => {
    const frame = document.createElement("iframe");
    const url = new URL(location.href);
    url.search = "";
    url.searchParams.set("scene", JOURNEY[at]!);
    frame.src = url.href;
    frame.allow = "autoplay";
    frame.title = JOURNEY[at]!;
    container.append(frame);
    return { at, frame };
  };
  const drop = (it: Shown | undefined) => {
    it?.scene?.end();
    it?.frame.remove();
  };
  const show = () => {
    if (coming?.scene === undefined || asked === undefined || melting) return;
    const [from, to, seconds] = [current, coming, asked];
    [current, coming, asked, melting] = [to, undefined, undefined, true];
    [shown, touched, down] = [now, undefined, false];
    to.scene!.go(from === undefined);
    to.scene!.loud(1, seconds);
    from?.scene?.loud(0, seconds);
    if (from !== undefined) from.frame.inert = true;
    // The new one comes up over the old, which is there under it to the end. A frame moved in the page would load again.
    to.frame.style.zIndex = String(++over);
    to.frame.focus({ preventScroll: true });
    to.frame.style.transitionDuration = `${seconds}s`;
    // Laid out at none first, so that it is seen to come.
    void to.frame.offsetWidth;
    to.frame.classList.add("shown");
    setTimeout(() => {
      drop(from);
      melting = false;
      if (coming === undefined) coming = load(placeFrom(to.at, 1));
    }, seconds * 1000 + 50);
  };
  const move = (by: 1 | -1, seconds = SKIPS) => {
    // One at a time: a flick while one melts into another waits for no more than that.
    if (current === undefined || melting) return;
    const at = placeFrom(current.at, by);
    if (coming?.at !== at) {
      drop(coming);
      coming = load(at);
    }
    asked = seconds;
    show();
  };

  const host: SessionHost = {
    audio(stuck) {
      if (context === undefined || context === stuck || context.state === "closed") context = new AudioContext();
      return context;
    },
    sounding: () => (context?.state === "closed" ? undefined : context),
    touched(fingers) {
      down = fingers > 0;
      touched = now;
    },
    move: (by) => move(by),
    ready(scene) {
      if (coming === undefined) return;
      coming.scene = scene;
      scene.loud(0, 0);
      scene.hold();
      show();
    },
  };
  window.stimmySession = host;

  const button = (name: string, label: string, glyph: Parameters<typeof icon>[0], press: () => void) => {
    const it = document.createElement("button");
    it.type = "button";
    it.className = name;
    it.title = label;
    it.setAttribute("aria-label", label);
    it.append(icon(glyph));
    it.addEventListener("click", press);
    container.append(it);
  };
  button("session-studio", "Studio", "faders", () => {
    location.href = studioAt().href;
  });
  button("session-next", "Next scene", "chev", () => move(1));

  asked = 1.6;
  const first = (coming = load(0));
  setTimeout(() => current === undefined && first.frame.classList.add("shown"), STARTS_IN);
  let last = performance.now();
  setInterval(() => {
    const at = performance.now();
    // Away, its time stands still.
    if (!document.hidden) now += Math.min(1, (at - last) / 1000);
    last = at;
    if (current !== undefined && !melting && asked === undefined && coming?.scene !== undefined && due(now, { shown, touched, down })) move(1, MELTS);
  }, 250);
}
