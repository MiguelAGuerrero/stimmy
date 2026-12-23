// Rows, columns, cells and stacks laid out by Yoga, the flexbox engine of React
// Native (docs/slots-plan.md, "Layouts"). This is the one file that knows it:
// the engine asks for boxes through `LayOut` (src/scene/flex.ts), so another
// can take its place. It is run when a scene is put together, never per frame.

import Yoga, { Align, Edge, FlexDirection, Gutter, Justify, PositionType, type Node } from "yoga-layout";
import type { Cell, LayOut } from "../scene/index.ts";

const config = Yoga.Config.create();
// Yoga rounds to whole pixels unless told not to: a scene has none of its own.
config.setPointScaleFactor(0);

/** Yoga works in 32-bit floats: what is past them is noise. */
const tidy = (v: number) => Math.round(v * 1e4) / 1e4 || 0;

export const layOut: LayOut = (box, items) => {
  const root = Yoga.Node.create(config);
  const child = (of: Node): Node => {
    const node = Yoga.Node.create(config);
    of.insertChild(node, of.getChildCount());
    return node;
  };
  /** A room among others: its share of what is left, or as long as it asks to be. */
  const room = (of: Node, grow: number, size?: number): Node => {
    const node = child(of);
    node.setFlexGrow(grow);
    node.setFlexShrink(1);
    node.setFlexBasis(size ?? 0);
    node.setMinWidth(0);
    node.setMinHeight(0);
    return node;
  };
  try {
    root.setWidth(box.width);
    root.setHeight(box.height);
    // Never so much that nothing is left inside.
    root.setPadding(Edge.All, Math.min(box.padding, box.width / 2, box.height / 2));
    root.setGap(Gutter.All, box.gap);
    root.setAlignItems(Align.Stretch);
    root.setJustifyContent(Justify.Center);
    root.setFlexDirection(box.by === "row" ? FlexDirection.Row : FlexDirection.Column);
    let nodes: Node[];
    if (box.by === "cells") {
      const across = Math.max(1, Math.min(box.columns, items.length));
      nodes = [];
      for (let at = 0; at < items.length; at += across) {
        const line = room(root, 1);
        line.setFlexDirection(FlexDirection.Row);
        line.setGap(Gutter.All, box.gap);
        // A last line not full keeps its cells as wide as the others.
        for (let k = 0; k < across; k++) {
          const node = room(line, 1);
          if (at + k < items.length) nodes.push(node);
        }
      }
    } else if (box.by === "stack") {
      const all = room(root, 1);
      nodes = items.map(() => {
        const node = child(all);
        node.setPositionType(PositionType.Absolute);
        for (const edge of [Edge.Left, Edge.Right, Edge.Top, Edge.Bottom]) node.setPosition(edge, 0);
        return node;
      });
    } else nodes = items.map(({ grow, size }) => room(root, grow, size));
    root.calculateLayout(undefined, undefined);
    return nodes.map((node): Cell => {
      const { left, top, width, height } = node.getComputedLayout();
      let [x, y] = [left + width / 2, top + height / 2];
      for (let up = node.getParent(); up !== null && up.getParent() !== null; up = up.getParent()) [x, y] = [x + up.getComputedLeft(), y + up.getComputedTop()];
      return { x: tidy(x - box.width / 2), y: tidy(y - box.height / 2), w: tidy(width), h: tidy(height) };
    });
  } finally {
    root.freeRecursive();
  }
};
