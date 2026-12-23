// The colour pad: a shape's colour changed on the scene, beside the shape
// (docs/implementation-steps.md, step 232). One field, hue across and lightness
// down, and under it a strip for how vivid. A finger on either shows the
// colour as it goes; the edit is made on letting go. A touch outside closes it.

import { oklchToHex, type Oklch } from "../render/colour.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";

/** The most vivid a screen shows, and the lightnesses the field goes through: its ends would all be black or white. */
const VIVID = 0.3;
const [LIGHTEST, DARKEST] = [0.97, 0.2];

export interface ColourPad {
  readonly open: boolean;
  /** Open it on `colour`, under the scene and below `x` on the page: never over the shape it colours, unless there is no room there. */
  show(x: number, under: number, colour: Oklch, set: (colour: Oklch, final: boolean) => void, link: () => void): void;
  close(): void;
}

const held = (v: number) => Math.min(1, Math.max(0, v));

/** The field and the strip, as they are in the pad and in the drawer: `set` is told the colour as a finger goes, and once more as it lets go. */
export function colourAreas(from: Oklch, set: (colour: Oklch, final: boolean) => void): { readonly field: HTMLElement; readonly strip: HTMLElement; show(colour: Oklch): void } {
  const field = Object.assign(el("canvas", "colour-field"), { width: 48, height: 20 });
  const strip = Object.assign(el("canvas", "colour-strip"), { width: 48, height: 1 });
  const [spot, notch] = [el("i", "colour-spot"), el("i", "colour-spot")];
  let colour = from;
  const paint = () => {
    const f = field.getContext("2d")!;
    for (let x = 0; x < field.width; x++) {
      for (let y = 0; y < field.height; y++) {
        f.fillStyle = oklchToHex({ h: (x / (field.width - 1)) * 360, l: LIGHTEST + (DARKEST - LIGHTEST) * (y / (field.height - 1)), c: Math.max(colour.c, 0.02) });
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
    const hue = ((colour.h % 360) + 360) % 360;
    spot.style.left = `${(hue / 360) * 100}%`;
    spot.style.top = `${held((colour.l - LIGHTEST) / (DARKEST - LIGHTEST)) * 100}%`;
    notch.style.left = `${held(colour.c / VIVID) * 100}%`;
    notch.style.top = "50%";
    spot.style.background = notch.style.background = oklchToHex(colour);
  };
  const follow = (area: HTMLCanvasElement, read: (x: number, y: number) => Oklch, done: () => void = () => {}) => {
    area.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      const box = area.getBoundingClientRect();
      const take = (e: PointerEvent, final: boolean) => {
        colour = read(held((e.clientX - box.left) / box.width), held((e.clientY - box.top) / box.height));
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
  follow(field, (x, y) => ({ ...colour, h: x * 360, l: LIGHTEST + (DARKEST - LIGHTEST) * y }));
  follow(strip, (x) => ({ ...colour, c: x * VIVID }), paint);
  const show = (next: Oklch) => {
    colour = next;
    paint();
    mark();
  };
  show(from);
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
