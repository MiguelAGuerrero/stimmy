// What the clip editor (clip-editor.ts) works out or makes from what it is given
// and nothing of its own: a tool's button, a point's fields, a curve's height.

import { type SoundRecord } from "../audio/store.ts";
import { type SpanMark } from "../sources/clip.ts";
import { rangeOfWord, type LevelPoint } from "../sources/levels.ts";
import { movePathPoint, removePathPoint, type PathPoint } from "../sources/path.ts";
import { givenBy, moves, plainName, rises, wordColour, wordGlyph, wordOf } from "../vocabulary.ts";
import { iconMarkup, isIcon } from "./icons.ts";

/** A toolbar button's face: an icon by name (ui/icons.ts), or a few characters (Speed's 1×). */
export const face = (icon: string) => (isIcon(icon) ? iconMarkup(icon) : icon);

/** A toolbar button: an icon, and a label that a phone hides (the tooltip, a long press and the name stay). */
export const tool = (name: string, icon: string, label: string, tip: string, toggle = false) =>
  `<button type="button" class="${name}" title="${tip}" aria-label="${label}"${toggle ? ` aria-pressed="false"` : ""} tabindex="-1"><span class="icon" aria-hidden="true" data-face="${icon}">${face(icon)}</span><span class="label">${label}</span></button>`;

/** The shape a level lane draws: a direction rests in the middle. */
export const shapeOf = (word: string) => wordOf(word)?.shape ?? "level";

export const glyph = (word: string) => `<span style="color:${wordColour(word)}">${wordGlyph(word)}</span>`;

export const labelOf = (word: string) => wordOf(word)?.label ?? word;

/** What is edited for `word`: marks at a moment, marks with a length, those with a rise or a path in the pane under them, or a line over the whole sound. */
export const laneKind = (word: string) => (rises(word) ? "rise" : moves(word) ? "path" : shapeOf(word));

export const round = (t: number) => Math.round(t * 100) / 100;

/** One point's place and time to type, a way back to them all, and a bin. */
export const pointFields = (path: readonly PathPoint[], index: number, mark: SpanMark, set: (next: readonly PathPoint[] | undefined, chosen: number | undefined) => void): HTMLElement => {
  const p = path[index]!;
  const long = mark.end - mark.start;
  const fields = Object.assign(document.createElement("div"), { className: "path-fields" });
  const back = Object.assign(document.createElement("button"), { type: "button", textContent: "‹", title: "All points" });
  back.setAttribute("aria-label", "All points");
  back.addEventListener("click", () => set(undefined, undefined));
  fields.append(back);
  const field = (label: string, value: number, bounds: [number, number], to: (v: number) => Partial<PathPoint>) => {
    const input = Object.assign(document.createElement("input"), { type: "number", inputMode: "decimal", step: "0.01", min: String(bounds[0]), max: String(bounds[1]), value: value.toFixed(2) });
    input.addEventListener("keydown", (event) => event.stopPropagation());
    input.addEventListener("change", () => {
      const v = input.value.trim() === "" ? NaN : Number(input.value);
      if (Number.isFinite(v)) set(movePathPoint(path, index, to(v)), index);
      else input.value = value.toFixed(2);
    });
    const name = document.createElement("label");
    name.append(label, input);
    fields.append(name);
  };
  field("across", p.x, [-1, 1], (x) => ({ x }));
  field("up", p.y, [-1, 1], (y) => ({ y }));
  // The first and last are when the drag starts and ends: its edges on the wave.
  if (index > 0 && index < path.length - 1) field("at", mark.start + p.at * long, [mark.start, mark.end], (t) => ({ at: (t - mark.start) / long }));
  const bin = Object.assign(document.createElement("button"), { type: "button", className: "delete", innerHTML: iconMarkup("trash"), title: "Delete", disabled: path.length <= 2 });
  bin.setAttribute("aria-label", "Delete this point");
  bin.addEventListener("click", () => set(removePathPoint(path, index), undefined));
  fields.append(bin);
  return fields;
};

export const describePoint = (word: string, p: LevelPoint) => `${plainName(word)} ${p.value.toFixed(2)} at ${p.at.toFixed(2)} s`;

/** A value from a height in a lane: the top is the word's most, the bottom its least. */
export const valueAt = (canvas: HTMLCanvasElement, word: string, clientY: number) => {
  const rect = canvas.getBoundingClientRect();
  const { min, max } = rangeOfWord(word);
  const f = 1 - Math.min(1, Math.max(0, (clientY - rect.top - 4) / Math.max(1, rect.height - 8)));
  return min + f * (max - min);
};

export const yOf = (word: string, value: number, h: number) => {
  const { min, max } = rangeOfWord(word);
  return 4 + (1 - (value - min) / (max - min)) * (h - 8);
};

/** The inputs a sound uses: those it marks, and its drawn lanes. */
export const usedWords = (it: SoundRecord) => [...new Set([...it.marks.flatMap((m) => givenBy(m.word)), ...(it.levels ?? []).filter((l) => l.points.length > 0).map((l) => l.word)])];
