// The colour pad: a shape's colour changed on the scene, beside the shape
// (docs/implementation-steps.md, step 232). One field, hue across and lightness
// down, and under it a strip for how vivid. A finger on either shows the
// colour as it goes; the edit is made on letting go. A touch outside closes it.
// The colour is one dot, on the field; how vivid is a slider, its handle a bar
// (step 395).

import { oklchToHex, type Oklch } from "../render/colour.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";

const held = (v: number) => Math.min(1, Math.max(0, v));

/** The most vivid a screen shows, and the lightnesses the field goes through: its ends would all be black or white. */
const VIVID = 0.3;
const [LIGHTEST, DARKEST] = [0.97, 0.2];

/** How far in from an edge the field and the strip begin, in pixels: their handles never leave them. */
const EDGE = 12;
/** Fainter than this, a colour is near enough a grey: the field would be grey all over, so it shows, and gives, colours this vivid. */
const [FAINT, COLOURED] = [0.04, 0.12];

/** How vivid the colours of the field are, for a colour of chroma `c`. */
export const fieldChroma = (c: number): number => (c < FAINT ? COLOURED : c);

/** How far along `length` pixels a touch at `at` is, 0 to 1, the ends held `EDGE` in. */
export const alongField = (at: number, length: number): number => held((at - EDGE) / Math.max(1, length - 2 * EDGE));

export interface ColourPad {
  readonly open: boolean;
  /** Open it on `colour`, under the scene and below `x` on the page: never over the shape it colours, unless there is no room there. */
  show(x: number, under: number, colour: Oklch, set: (colour: Oklch, final: boolean) => void, link: () => void): void;
  close(): void;
}

/** The field and the strip, as they are in the pad and in the drawer: `set` is told the colour as a finger goes, and once more as it lets go. */
export function colourAreas(from: Oklch, set: (colour: Oklch, final: boolean) => void): { readonly field: HTMLElement; readonly strip: HTMLElement; show(colour: Oklch): void } {
  const field = Object.assign(el("canvas", "colour-field"), { width: 48, height: 20 });
  const strip = Object.assign(el("canvas", "colour-strip"), { width: 48, height: 1 });
  const [spot, notch] = [el("i", "colour-spot"), el("i", "colour-notch")];
  let colour = from;
  const paint = () => {
    const f = field.getContext("2d")!;
    const c = fieldChroma(colour.c);
    // As a touch reads it; not laid out yet, it is painted again once it is.
    const across = (x: number) => (field.clientWidth === 0 ? x / (field.width - 1) : alongField(((x + 0.5) / field.width) * field.clientWidth, field.clientWidth));
    const down = (y: number) => (field.clientHeight === 0 ? y / (field.height - 1) : alongField(((y + 0.5) / field.height) * field.clientHeight, field.clientHeight));
    for (let x = 0; x < field.width; x++) {
      for (let y = 0; y < field.height; y++) {
        f.fillStyle = oklchToHex({ h: across(x) * 360, l: LIGHTEST + (DARKEST - LIGHTEST) * down(y), c });
        f.fillRect(x, y, 1, 1);
      }
    }
  };
  const mark = () => {
    const s = strip.getContext("2d")!;
    for (let x = 0; x < strip.width; x++) {
      s.fillStyle = oklchToHex({ ...colour, c: (x / (strip.width - 1)) * VIVID });
      s.fillRect(x, 0, 1, 1);
    }
    // A whole turn stays at the far end, where the finger put it.
    const hue = colour.h === 360 ? 360 : ((colour.h % 360) + 360) % 360;
    const place = (t: number) => `calc(${EDGE}px + (100% - ${2 * EDGE}px) * ${t.toFixed(4)})`;
    spot.style.left = place(hue / 360);
    spot.style.top = place(held((colour.l - LIGHTEST) / (DARKEST - LIGHTEST)));
    notch.style.left = place(held(colour.c / VIVID));
    spot.style.background = oklchToHex(colour);
  };
  const follow = (area: HTMLCanvasElement, read: (x: number, y: number) => Oklch, done: () => void = () => {}) => {
    area.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      const box = area.getBoundingClientRect();
      const take = (e: PointerEvent, final: boolean) => {
        colour = read(alongField(e.clientX - box.left, box.width), alongField(e.clientY - box.top, box.height));
        mark();
        set(colour, final);
      };
      const move = (e: PointerEvent) => {
        if (e.pointerId === event.pointerId) take(e, false);
      };
      const up = (e: PointerEvent) => {
        if (e.pointerId !== event.pointerId) return;
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        // Cancelled, it says nothing of where: as it was last.
        if (e.type === "pointerup") take(e, true);
        else set(colour, true);
        done();
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
      take(event, false);
    });
  };
  follow(field, (x, y) => ({ c: fieldChroma(colour.c), h: x * 360, l: LIGHTEST + (DARKEST - LIGHTEST) * y }));
  follow(strip, (x) => ({ ...colour, c: x * VIVID }), paint);
  const show = (next: Oklch) => {
    colour = next;
    paint();
    mark();
  };
  show(from);
  new ResizeObserver(paint).observe(field);
  return { field: el("div", "colour-area", field, spot), strip: el("div", "colour-area", strip, notch), show };
}

export function attachColourPad(): ColourPad {
  let set: (colour: Oklch, final: boolean) => void = () => {};
  const areas = colourAreas({ l: 0.7, c: 0.1, h: 0 }, (colour, final) => set(colour, final));
  const links = el("button", "colour-link", icon("link"));
  links.type = "button";
  links.title = links.ariaLabel = "Link the colour to something that moves it";
  const pad = el("div", "colour-pad", areas.field, el("div", "colour-row", areas.strip, links));
  pad.setAttribute("role", "group");
  pad.setAttribute("aria-label", "Colour: hue across, lightness down, how vivid below");
  pad.hidden = true;
  document.body.append(pad);

  let link = () => {};
  links.addEventListener("click", () => {
    close();
    link();
  });

  const close = () => {
    pad.hidden = true;
  };
  window.addEventListener("pointerdown", (event) => {
    if (!pad.hidden && !pad.contains(event.target as Node)) close();
  }, { capture: true });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });

  return {
    get open() {
      return !pad.hidden;
    },
    show(x, under, from, to, then) {
      set = to;
      link = then;
      pad.hidden = false;
      areas.show(from);
      const { offsetWidth: w, offsetHeight: h } = pad;
      pad.style.left = `${Math.max(8, Math.min(x - w / 2, window.innerWidth - w - 8))}px`;
      pad.style.top = `${Math.max(8, Math.min(under + 8, window.innerHeight - h - 8))}px`;
    },
    close,
  };
}
