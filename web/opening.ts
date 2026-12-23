// What shows while a scene opens (docs/mockups/loading.html): its picture,
// where the scene will be, with a ring and its name, from the touch that asks
// for it until the first frame is drawn. Opening one is going to another page
// (scenes/index.ts), so it starts on the page that is left and is handed to the
// next, which shows it before any script of its own has arrived: what draws it,
// `showOpening`, is plain and inline in index.html, and used by both.
//
// The picture is the launcher's still (render/stills.ts), kept for the visit; a
// scene with none kept, or edited since, shows the ring and its name alone.

/** What is opening, as handed to the next page. */
export interface Opening {
  /** "Opening Lotus". */
  readonly says: string;
  /** The picture, and where it goes, in CSS pixels. */
  readonly still?: string;
  readonly at?: { readonly left: number; readonly top: number; readonly size: number };
  /** When it was asked for, in ms since 1970. */
  readonly since: number;
}

declare global {
  interface Window {
    showOpening?: (what: Opening) => HTMLElement;
  }
}

const HANDED = "stimmy.opening";
const STILL = "stimmy.still.";
const PLACE = "stimmy.sceneAt.";
/** How much of a scene a still shows, in the scene's own pixels: about what a phone's Play does. */
export const ACROSS = 400;
/** How long a card's picture takes to grow into place, in ms. */
const GROWS = 240;

/** Keep a scene's still for the visit; where there is no room for it, there is none. */
export function keepStill(name: string, canvas: HTMLCanvasElement): void {
  try { sessionStorage.setItem(STILL + name, canvas.toDataURL("image/jpeg", 0.8)); } catch { /* storage full or refused */ }
}
/** The scene changed: its still is no longer it. */
export function forgetStill(name: string): void {
  try { sessionStorage.removeItem(STILL + name); } catch { /* storage refused: none was kept */ }
}

type Mode = "edit" | "play";
const placeKey = (mode: Mode) => `${PLACE}${mode}.${innerWidth}x${innerHeight}`;
/** Where the scene's middle is in the window, and how large its pixel: for the picture of the next one opened. */
export function keepPlace(mode: Mode, x: number, y: number, scale: number): void {
  try { sessionStorage.setItem(placeKey(mode), JSON.stringify([x, y, scale])); } catch { /* storage refused: it is guessed */ }
}
function placeOf(mode: Mode): { left: number; top: number; size: number } {
  // None opened in this window yet: over a pad or a drawer of about their usual height.
  let [x, y, scale] = [innerWidth / 2, Math.max(innerHeight - 306, innerHeight / 2) / 2, mode === "play" ? 1 : 0.6];
  try {
    const kept = JSON.parse(sessionStorage.getItem(placeKey(mode)) ?? "null") as unknown;
    if (Array.isArray(kept) && kept.length === 3 && kept.every((n) => Number.isFinite(n))) [x, y, scale] = kept as [number, number, number];
  } catch { /* storage refused: guessed */ }
  const size = ACROSS * scale;
  return { left: x - size / 2, top: y - size / 2, size };
}

/** Go to `url`, showing what opens there. `name`, a scene with a still to show, in the mode it opens in; `from`, the picture touched, which grows into place first. */
export function leaveFor(url: URL, says: string, scene?: { readonly name: string; readonly mode: Mode; readonly from?: Element | undefined }): void {
  let still: string | null = null;
  try { still = scene === undefined ? null : sessionStorage.getItem(STILL + scene.name); } catch { /* storage refused: none */ }
  const what: Opening = { says, since: Date.now(), ...(still === null ? {} : { still, at: placeOf(scene!.mode) }) };
  try { sessionStorage.setItem(HANDED, JSON.stringify(what)); } catch { /* storage refused or full: the next page shows the ring alone */ }
  const go = () => (location.href = url.toString());
  const shown = window.showOpening?.(what);
  // Gone back to by the browser, which kept this page as it was left.
  addEventListener("pageshow", (event) => {
    if (event.persisted && shown !== undefined) shown.hidden = true;
  }, { once: true });
  const [picture, from] = [shown?.querySelector("img"), scene?.from?.getBoundingClientRect()];
  if (picture == null || from === undefined || from.width === 0 || what.at === undefined || matchMedia("(prefers-reduced-motion: reduce)").matches) return void go();
  const { left, top, size } = what.at;
  picture.animate([{ transform: `translate(${from.left - left}px, ${from.top - top}px) scale(${from.width / size})` }, { transform: "none" }], { duration: GROWS, easing: "cubic-bezier(.2,.8,.2,1)" });
  setTimeout(go, GROWS);
}

/** What was opening is here, its first frame drawn: the picture gives way to it. */
export function opened(): void {
  const shown = document.querySelector<HTMLElement>("#opening");
  if (shown === null || shown.hidden) return;
  // Two frames: the first asks for the scene's to be drawn, the second comes once it is.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    shown.classList.add("done");
    setTimeout(() => {
      shown.hidden = true;
      shown.classList.remove("done");
    }, 300);
  }));
}
