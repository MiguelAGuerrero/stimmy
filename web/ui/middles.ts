// Centre guides (docs/mockups/centre-guides.html): while a thing is dragged on
// the scene, the middle of what holds it, and of each thing beside it, is a
// line across and a line down that it catches on when it comes close.
//
// This is the arithmetic, apart from the page, all on the entity, upright, y
// down: which middles there are, where a drag is caught,
// and which lines to draw. The page finds them, draws and listens (web/main.ts).

import type { Point, Sides } from "./shape-box.ts";

/** A thing whose middle another can meet. */
export interface Middle extends Point {
  readonly label: string;
  /** How far it goes, for its line to run through it. */
  readonly box: Sides;
  /** It holds the thing dragged; else it is beside it. */
  readonly holder: boolean;
}

/** A line through one or more middles: `x`, a line up and down at that x; `y`, one across. */
export interface MiddleLine {
  readonly axis: "x" | "y";
  readonly at: number;
  readonly of: readonly Middle[];
  /** What is dragged is on it; else it is only near. */
  readonly met: boolean;
}

/** `at` caught on the nearest middle within `reach`, across and down each by itself, its own for each where a pad is not as wide as high; what holds it wins a tie. */
export function caught(middles: readonly Middle[], at: Point, reach: number | Point): Point {
  const on = (axis: "x" | "y"): number => {
    let best: number | undefined;
    for (const middle of [...middles].sort((a, b) => Number(b.holder) - Number(a.holder))) {
      const far = Math.abs(middle[axis] - at[axis]);
      if (far <= (typeof reach === "number" ? reach : reach[axis]) && (best === undefined || far < Math.abs(best - at[axis]))) best = middle[axis];
    }
    return best ?? at[axis];
  };
  return { x: on("x"), y: on("y") };
}

/** The lines to draw for a thing at `at`: those of what holds it always, those of what is beside it within `near`. Several at one place are one line. */
export function linesAt(middles: readonly Middle[], at: Point, near: number): MiddleLine[] {
  return (["x", "y"] as const).flatMap((axis) => {
    const lines: { axis: "x" | "y"; at: number; of: Middle[]; met: boolean }[] = [];
    for (const middle of middles) {
      const far = Math.abs(middle[axis] - at[axis]);
      if (!middle.holder && far > near) continue;
      const same = lines.find((line) => Math.abs(line.at - middle[axis]) < 0.05);
      if (same !== undefined) same.of.push(middle);
      else lines.push({ axis, at: middle[axis], of: [middle], met: far < 0.05 });
    }
    return lines;
  });
}

/** Where a line runs from and to: through all of what holds it, or through the things that meet on it. */
export function spanOf(line: MiddleLine, dragged: Sides): readonly [number, number] {
  const held = line.of.filter((middle) => middle.holder);
  const boxes = held.length > 0 ? held.map((middle) => middle.box) : [...line.of.map((middle) => middle.box), dragged];
  return line.axis === "x"
    ? [Math.min(...boxes.map((b) => b.top)), Math.max(...boxes.map((b) => b.bottom))]
    : [Math.min(...boxes.map((b) => b.left)), Math.max(...boxes.map((b) => b.right))];
}

/** What a line says it is: "middle of card", "middle of card and star". */
export function lineLabel(line: MiddleLine): string {
  const short = (label: string) => (label.length > 16 ? `${label.slice(0, 15)}…` : label);
  const [first, second, ...more] = line.of.map((middle) => short(middle.label));
  return `middle of ${first}${second === undefined ? "" : more.length > 0 ? ` and ${more.length + 1} more` : ` and ${second}`}`;
}
