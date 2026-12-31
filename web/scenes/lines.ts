// Lines of formulas made into nodes, for a scene written in code whose blocks
// or components need them where an entity's own `rules` (src/scene/rules.ts,
// which says what a line may read and call) do not reach.
//
// `among` writes what one of several has to do with the rest (AmongNode,
// src/core/graph.ts) in the same lines: worked out for each other one, whose
// own values are `their.x`, and added up.

import type { AmongNode } from "../../src/core/index.ts";
import { linesWritten, type NodeDefinition } from "../../src/scene/index.ts";

/** Nodes from `lines`, each a formula of the others, of inputs, and of what `reads` calls by a word (a state). */
export const written = (lines: Readonly<Record<string, string>>, reads: Readonly<Record<string, string>> = {}): Record<string, NodeDefinition> =>
  linesWritten(lines, (name) => (Object.hasOwn(reads, name) ? reads[name] : undefined));

/**
 * For a block repeated (`repeats`): of each of `others`, what the last of
 * `lines` for it comes to, added up; a node for each name `gives` says, of the
 * line it says. The lines may read one another, the block's own names, and
 * `their.` anything the others give; they are given names of their own
 * ("pair x"), so none is taken for one of the block's. Each node has only the
 * lines it needs. `others` has the block's copies first, in order, and a copy
 * leaves itself out. With `only`, a line, those it is 0 for are passed over.
 */
export function among(others: AmongNode["others"], lines: Readonly<Record<string, string>>, gives: Readonly<Record<string, string>>, reads: Readonly<Record<string, string>> = {}, only?: string): Record<string, NodeDefinition> {
  const inside = Object.fromEntries(Object.keys(lines).map((name) => [name, `pair ${name}`]));
  const theirs = Object.fromEntries(Object.keys(others[0] ?? {}).map((name) => [`their.${name}`, `@${name}`]));
  const all = Object.fromEntries(Object.entries(written(lines, { ...reads, ...theirs, ...inside })).map(([name, node]) => {
    const line = name.split(" part ")[0]!;
    return [`pair ${name}`, Object.fromEntries(Object.entries(node).map(([field, ref]) => [field, typeof ref === "string" && ref.startsWith(`${line} part `) ? `pair ${ref}` : ref])) as unknown as AmongNode["nodes"][string]];
  }));
  return Object.fromEntries(Object.entries(gives).map(([name, line]) => {
    const nodes: Record<string, AmongNode["nodes"][string]> = {};
    const need = (id: unknown) => {
      if (typeof id !== "string" || Object.hasOwn(nodes, id) || !Object.hasOwn(all, id)) return;
      nodes[id] = all[id]!;
      Object.values(all[id]!).forEach(need);
    };
    need(`pair ${line}`);
    if (only !== undefined) need(`pair ${only}`);
    // Only what it reads of them: the rest would be waited for all the same.
    const read = new Set(Object.values(nodes).flatMap((node) => Object.values(node)));
    const its = others.map((other) => Object.fromEntries(Object.entries(other).filter(([field]) => read.has(`@${field}`))));
    // Which copy it is becomes a number as the block is repeated.
    return [name, { op: "among", others: its, self: "@index" as unknown as number, nodes, output: `pair ${line}`, ...(only === undefined ? {} : { only: `pair ${only}` }) }];
  }));
}
