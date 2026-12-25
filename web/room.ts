// The room a scene has in the window in Play, and how large it is drawn there:
// what the editor's canvas is the size of (main.ts), and what is known of a
// scene before its page has loaded, for the picture that stands for it (opening.ts).

/** A phone, upright or on its side, and a tablet upright: the scene over a drawer, not beside a panel that would leave it less than half. */
export const PHONE = "(max-width: 899px), (max-height: 500px)";
/** Anything larger: panels beside the scene. */
export const DESK = "(min-width: 900px) and (min-height: 501px)";
/** Wide enough for the layers to have a panel of their own, at the scene's left; narrower, they are a tab of the one at its right. */
export const WIDE = "(min-width: 1200px) and (min-height: 501px)";

/** The room a scene is made for, in CSS pixels, and the most it is enlarged to fill more. */
const MADE_FOR = 480;
const LARGEST = 2;
/** How large a scene pixel is drawn in Play, in this much room: 1 on a phone, larger where there is more, a small tablet included. */
export const playScale = (width: number, height: number): number => Math.min(Math.max(Math.min(width, height) / MADE_FOR, 1), LARGEST);

/** The narrowest room a scene is whole in, drawn at its own size: a phone's width. */
const WHOLE_IN = 390;
/** How large a scene pixel is drawn in a session, in this much room: as in Play, and smaller where there is less than a phone's width, so that nothing is cut off. */
export const sessionScale = (width: number, height: number): number => playScale(width, height) * Math.min(1, Math.min(width, height) / WHOLE_IN);

/** How large a pattern so `tall` is drawn turned on its side, to reach every edge of a window wider than it is high. */
export const lyingScale = (width: number, height: number, tall: number): number => Math.max(width / tall, height / WHOLE_IN);

/** And one in a window higher than it is wide, where it stands: whole across, or larger, to reach the top and the bottom. */
export const standingScale = (width: number, height: number, tall: number): number => Math.max(sessionScale(width, height), height / tall);

/** Whether the pad is beside the scene, on a phone on its side, rather than under it. */
export const padBeside = (): boolean => innerHeight <= 500;

/** The room Play gives the scene, in CSS pixels, and how large it draws a scene pixel there. */
export function playedRoom(): { width: number; height: number; scale: number } {
  // The pad's room there, as web/index.html gives it (#looper): beside the scene on a phone on its side, else under it.
  const aside = padBeside();
  const width = aside ? innerWidth - Math.min(innerWidth * 0.46, 420) : innerWidth;
  const height = aside ? innerHeight : innerHeight - (matchMedia(PHONE).matches ? Math.min(innerHeight * 0.46, 440) : Math.min(Math.max(innerHeight * 0.36, 204), 300) + 16);
  return { width, height, scale: playScale(width, height) };
}
