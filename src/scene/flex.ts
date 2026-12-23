// What the engine asks of a layout library (docs/slots-plan.md, "Layouts"):
// boxes in, rooms out. The library itself is given in the registry
// (src/library/flex.ts), so the engine depends on none.

import { atRest, isLive, type Sums, type Val } from "./live.ts";

/** How a layout puts its rooms: side by side, one under another, in a grid, or one on another. */
export type Container = "row" | "column" | "cells" | "stack";

export interface Box {
  readonly by: Container;
  readonly width: number;
  readonly height: number;
  readonly gap: number;
  readonly padding: number;
  readonly columns: number;
}

/** What asks for a room: how much of what is left it takes, and in a row or a column how long it is before that. */
export interface Item {
  readonly grow: number;
  readonly size?: number;
}

/** An item whose share may move while the scene runs: by `more`, over its `grow`. */
export interface LiveItem extends Item {
  readonly more?: Val;
}

/** A room: its middle, from the box's, and how large it is. */
export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export type LayOut = (box: Box, items: readonly Item[]) => readonly Cell[];

const MOVED = ["width", "height", "gap", "padding"] as const;
const SIDES = ["x", "y", "w", "h"] as const;

/**
 * The rooms of a box whose measures may move while the scene runs (a gap a hum
 * widens). With no lengths to run out, rooms move in proportion to what the
 * box is given, so how far each goes for one more of a measure is found once,
 * and the rest is sums in the patch: nothing is laid out again as it runs.
 * A room that grows takes from the others: how far each goes for one more of
 * its share is found the same way, right when it has just one more.
 */
export function roomsOf(layOut: LayOut, box: Omit<Box, (typeof MOVED)[number]> & Readonly<Record<(typeof MOVED)[number], Val>>, given: readonly LiveItem[], sums: Sums): Record<(typeof SIDES)[number], Val>[] {
  const items = given.map(({ grow, size }): Item => ({ grow, ...(size === undefined ? {} : { size }) }));
  const rest: Box = { by: box.by, columns: box.columns, width: atRest(box.width), height: atRest(box.height), gap: atRest(box.gap), padding: atRest(box.padding) };
  const cells = layOut(rest, items);
  const out: Record<(typeof SIDES)[number], Val>[] = cells.map((cell) => ({ ...cell }));
  for (const measure of MOVED) {
    const value = box[measure];
    if (!isLive(value)) continue;
    const by = sums.add(value, -value.at);
    layOut({ ...rest, [measure]: value.at + 1 }, items).forEach((cell, i) => {
      for (const side of SIDES) {
        const slope = Math.round((cell[side] - cells[i]![side]) * 1e3) / 1e3;
        if (slope !== 0) out[i]![side] = sums.add(out[i]![side], sums.multiply(by, slope));
      }
    });
  }
  const slopes = (by: Val, moved: readonly Cell[]) => moved.forEach((cell, i) => {
    for (const side of SIDES) {
      const slope = Math.round((cell[side] - cells[i]![side]) * 1e3) / 1e3;
      if (slope !== 0) out[i]![side] = sums.add(out[i]![side], sums.multiply(by, slope));
    }
  });
  given.forEach(({ more }, k) => {
    if (more !== undefined && more !== 0) slopes(more, layOut(rest, items.map((item, i) => (i === k ? { ...item, grow: item.grow + 1 } : item))));
  });
  return out;
}
