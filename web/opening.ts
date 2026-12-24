// What shows while a scene opens (docs/mockups/loading.html): its picture,
// where the scene will be, with a ring and its name, from the touch that asks
// for it until the first frame is drawn. Opening one is going to another page
// (scenes/index.ts), so it starts on the page that is left and is handed to the
// next, which shows it before any script of its own has arrived: what draws it,
// `showOpening`, is plain and inline in index.html, and used by both.
//
// The picture is the launcher's still (render/stills.ts), kept for the visit; a
// scene with none kept, or edited since, shows the ring and its name alone.

import { padBeside, playedRoom } from "./room.ts";

/** What is opening, as handed to the next page. */
export interface Opening {
  /** "Opening Lotus". */
  readonly says: string;
  /** The picture, how much of the scene it shows, and where it goes, as its style. */
  readonly still?: string;
  readonly area?: Area;
  readonly at?: string;
  /** When it was asked for, in ms since 1970. */
  readonly since: number;
}

declare global {
  interface Window {
    showOpening?: (what: Opening) => HTMLElement;
  }
}

const HANDED = "stimmy.opening";
const STILL = "stimmy.picture.";
const PLACE = "stimmy.sceneIn.";
/** How much of a scene its card shows, in the scene's own pixels: about what a phone's Play does. */
export const ACROSS = 400;
/** How far the scene is seen under the pad's edge, in CSS pixels, as the pad's own fade has it (web/index.html, #looper). */
const UNDER = 24;
/** How long a card's picture takes to grow into place, in ms. */
const GROWS = 240;
/** How long the scene takes to come through its picture, in ms, as web/index.html has it (#opening.done). */
const GIVES_WAY = 400;

/** How much of a scene, in its own pixels, a picture of it shows, the scene's middle in its middle. */
export interface Area {
  readonly width: number;
  readonly height: number;
}

/** Keep a scene's picture for the visit, which shows `area` of it; where there is no room for it, there is none. */
export function keepStill(name: string, canvas: HTMLCanvasElement, area: Area): void {
  try { sessionStorage.setItem(STILL + name, `${area.width} ${area.height} ${canvas.toDataURL("image/jpeg", 0.8)}`); } catch { /* storage full or refused */ }
}
/** The scene changed: its still is no longer it. */
export function forgetStill(name: string): void {
  try { sessionStorage.removeItem(STILL + name); } catch { /* storage refused: none was kept */ }
}
function stillOf(name: string): { readonly still: string; readonly area: Area } | undefined {
  try {
    const [width, height, still] = (sessionStorage.getItem(STILL + name) ?? "").split(" ");
    return still === undefined ? undefined : { still, area: { width: Number(width), height: Number(height) } };
  } catch {
    return undefined;
  }
}
/** Whether the picture kept of a scene shows less of it than the window now has room for: drawn again, it would. */
export function stillShort(name: string): boolean {
  const kept = stillOf(name);
  const needed = stillArea();
  return kept !== undefined && (kept.area.width < needed.width || kept.area.height < needed.height);
}

type Mode = "edit" | "play";
/** Where a scene is in the window: its middle, how large its pixel, and how much shows round that, clear of the pad. In CSS pixels. */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly width: number;
  readonly height: number;
  readonly pad: "under" | "beside" | "none";
}
const placeKey = (mode: Mode) => `${PLACE}${mode}.${innerWidth}x${innerHeight}`;
/** Where the scene is in this window, for the picture of the next one opened; kept from visit to visit, as the pad and the drawer are. */
export function keepPlace(mode: Mode, place: Place): void {
  try { localStorage.setItem(placeKey(mode), JSON.stringify(place)); } catch { /* storage refused: it is worked out */ }
}
function placeOf(mode: Mode): Place {
  try {
    const kept = JSON.parse(localStorage.getItem(placeKey(mode)) ?? "null") as Place | null;
    if (kept !== null && [kept.x, kept.y, kept.scale, kept.width, kept.height].every((n) => Number.isFinite(n) && n > 0)) return kept;
  } catch { /* storage refused: worked out */ }
  // None opened in this window yet: Play's is known from the window alone; Edit's is about that in small, under the top bar.
  const { width, height, scale } = playedRoom();
  if (mode === "play") return { x: width / 2, y: height / 2, scale, width, height, pad: padBeside() ? "beside" : "under" };
  const small = 0.7;
  return { x: innerWidth / 2, y: 48 + (height * small) / 2 + 24, scale: scale * small, width: width * small, height: height * small, pad: "none" };
}

/** How much of a scene its picture is to show, so that it fills the room it has: never less than its card does. */
export function stillArea(): Area {
  const { scale, width, height } = placeOf("play");
  const even = (n: number) => 2 * Math.ceil(n / 2);
  return { width: even(Math.max(ACROSS, (width + 2 * UNDER) / scale)), height: even(Math.max(ACROSS, (height + 2 * UNDER) / scale)) };
}

/** A picture of `area` where the scene itself will be, pixel for pixel, cut to what will show of it; as its style. */
function styleAt({ x, y, scale, width, height, pad }: Place, area: Area): string {
  const [w, h] = [area.width * scale, area.height * scale];
  const [across, down] = [(w - width) / 2, (h - height) / 2];
  const [foot, side] = [pad === "under" ? UNDER : 0, pad === "beside" ? UNDER : 0];
  const px = (n: number) => `${Number(n.toFixed(2))}px`;
  return `left:${px(x - w / 2)};top:${px(y - h / 2)};width:${px(w)};height:${px(h)};--top:${px(down)};--right:${px(across - side)};--bottom:${px(down - foot)};--left:${px(across)};--foot:${px(foot)};--side:${px(side)}`;
}

/** Go to `url`, showing what opens there. `name`, a scene with a still to show, in the mode it opens in; `from`, the picture touched, which grows into place first. */
export function leaveFor(url: URL, says: string, scene?: { readonly name: string; readonly mode: Mode; readonly from?: Element | undefined }): void {
  const kept = scene === undefined ? undefined : stillOf(scene.name);
  const place = placeOf(scene?.mode ?? "play");
  const what: Opening = { says, since: Date.now(), ...(kept === undefined ? {} : { ...kept, at: styleAt(place, kept.area) }) };
  try { sessionStorage.setItem(HANDED, JSON.stringify(what)); } catch { /* storage refused or full: the next page shows the ring alone */ }
  const go = () => (location.href = url.toString());
  const shown = window.showOpening?.(what);
  // Gone back to by the browser, which kept this page as it was left.
  addEventListener("pageshow", (event) => {
    if (event.persisted && shown !== undefined) shown.hidden = true;
  }, { once: true });
  const [picture, from] = [shown?.querySelector("img"), scene?.from?.getBoundingClientRect()];
  if (picture == null || from === undefined || from.width === 0 || kept === undefined || matchMedia("(prefers-reduced-motion: reduce)").matches) return void go();
  // From its card, which shows the middle of it.
  const card = ACROSS * place.scale;
  const cut = `inset(${(kept.area.height * place.scale - card) / 2}px ${(kept.area.width * place.scale - card) / 2}px)`;
  picture.animate([{ transform: `translate(${from.left + from.width / 2 - place.x}px, ${from.top + from.height / 2 - place.y}px) scale(${from.width / card})`, clipPath: cut }, {}], { duration: GROWS, easing: "cubic-bezier(.2,.8,.2,1)" });
  setTimeout(go, GROWS);
}

/** The scene has been laid out, and is where it is: its picture, if it was put anywhere else, goes there as it gives way. */
function lineUp(picture: HTMLImageElement): void {
  const [width, height] = [Number(picture.dataset.width), Number(picture.dataset.height)];
  if (!(width > 0 && height > 0)) return;
  const box = () => ({ x: picture.offsetLeft + picture.offsetWidth / 2, y: picture.offsetTop + picture.offsetHeight / 2, width: picture.offsetWidth });
  const was = box();
  picture.style.cssText = styleAt(placeOf(document.body.dataset.mode === "edit" ? "edit" : "play"), { width, height });
  const is = box();
  if (Math.max(Math.abs(was.x - is.x), Math.abs(was.y - is.y), Math.abs(was.width - is.width)) <= 1 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  picture.animate([{ transform: `translate(${was.x - is.x}px, ${was.y - is.y}px) scale(${was.width / is.width})` }, {}], { duration: GIVES_WAY, easing: "ease-out" });
}

/** What was opening is here, its first frame drawn: the picture gives way to it. */
export function opened(): void {
  const shown = document.querySelector<HTMLElement>("#opening");
  if (shown === null || shown.hidden) return;
  const picture = shown.querySelector("img");
  if (picture !== null) lineUp(picture);
  // Two frames: the first asks for the scene's to be drawn, the second comes once it is.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    shown.classList.add("done");
    setTimeout(() => {
      shown.hidden = true;
      shown.classList.remove("done");
    }, GIVES_WAY + 20);
  }));
}
