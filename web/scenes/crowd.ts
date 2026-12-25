// A group whose copies go where they will: each moved by what it has to do
// with every other (`among`, ./lines.ts), and by the state it is in, which its
// chart decides from where they have got to (`touching`, `near`, MEETING:
// src/scene/chart.ts). So the chart moves them and they move the chart
// (docs/meetings.md).

import { renameRefs, type Link, type Node } from "../../src/core/index.ts";
import { chartRef, shareRef, type NodeDefinition } from "../../src/scene/index.ts";
import { among, written } from "./lines.ts";
import { set, several } from "./stimulus.ts";

const STEP = 1 / 120;

export interface Crowd {
  /** The group, and the part of each copy that is moved: "motes", "mote". */
  readonly group: string;
  readonly part: string;
  /** Its other parts, that go with it. */
  readonly with?: readonly string[];
  readonly count: number;
  /** Half as wide and as high as the room they keep to, in scene pixels. */
  readonly room: readonly [number, number];
  /** The states of the group's chart its lines read, each by its name: how far on it is, 0 to 1. */
  readonly states: readonly string[];
  /**
   * Of two: `force`, along the line to the other (more than 0, toward it).
   * There is `far`, `dx`, `dy`, `gap` (how far apart in their two sizes: 1,
   * touching), and `their.` size, states and `gives`. Never inside one another
   * unless `through`.
   */
  readonly pair: Readonly<Record<string, string>>;
  readonly through?: true;
  /** How far off, as `gap`, another is no longer felt. */
  readonly feels: number;
  /** Lines of each: `size`, and any of `pushX`, `pushY`, `more` (how lively), and what else is linked. `i` is which it is. */
  readonly each: Readonly<Record<string, string>>;
  /** Of those lines, what the pair reads of the other, beside its states. */
  readonly gives?: readonly string[];
  /** What else of the part is set, by the line that says it. */
  readonly sets?: Readonly<Record<string, string>>;
  /** The lines that say where it is seen, where that is not where it is moved to: a move that lands on the beat. */
  readonly at?: readonly [x: string, y: string];
  /** What of its speed is left after a second. */
  readonly drag?: number;
}

/** The nodes and links that move a crowd: what a copy works out is called "motes 3 px". */
export function crowd({ group, part, with: rest = [], count, room: [wide, high], states, pair, through, feels, each, gives = [], sets = {}, at: [seenX, seenY] = ["px", "py"], drag = 0.4 }: Crowd): { readonly nodes: Record<string, NodeDefinition>; readonly links: Link[] } {
  const path = `${group} (path)`;
  const told = ["px", "py", "size", ...gives, ...states];
  const others = several(count, (k) => Object.fromEntries(told.map((name) => [name, `${group} ${k + 1} was ${name}`])));
  const pulls = among(others, {
    dx: "their.px - px",
    dy: "their.py - py",
    far: "sqrt(dx * dx + dy * dy) + 0.01",
    gap: "far / (size + their.size)",
    felt: `gap < ${feels}`,
    ...pair,
    all: through ? "force" : "force - 6 * max(0, 1 - gap)",
    toX: "all * dx / far",
    toY: "all * dy / far",
  }, { pullX: "toX", pullY: "toY" }, {}, "felt");
  const nodes: Record<string, NodeDefinition> = {};
  const links: Link[] = [];
  for (let k = 0; k < count; k++) {
    const name = (what: string) => `${group} ${k + 1} ${what}`;
    const one: Record<string, NodeDefinition> = {
      ...Object.fromEntries(Object.entries(pulls).map(([id, node]) => [id, { ...node, self: k }])),
      ...written({
        i: `${k}`,
        // Spread over the room as seeds are in a flower, so none is on another.
        homeX: `${wide * 0.92} * sqrt((i + 0.5) / ${count}) * cos(i * 2.4)`,
        homeY: `${high * 0.92} * sqrt((i + 0.5) / ${count}) * sin(i * 2.4)`,
        clock: `was(clock) + ${STEP}`,
        pushX: "0",
        pushY: "0",
        more: "1",
        ...each,
        px: "homeX + was(goneX)",
        py: "homeY + was(goneY)",
        wallX: `0 - max(0, abs(px) - ${wide}) * (2 * (px > 0) - 1) / 8`,
        wallY: `0 - max(0, abs(py) - ${high}) * (2 * (py > 0) - 1) / 8`,
        forceX: "pullX + pushX + wallX + more * 0.4 * sin(clock * 0.61 + i * 9 + py / 60)",
        forceY: "pullY + pushY + wallY + more * 0.4 * cos(clock * 0.47 + i * 7 + px / 60)",
        speedX: `(was(speedX) + forceX * 60 * ${STEP}) * ${drag ** STEP}`,
        speedY: `(was(speedY) + forceY * 60 * ${STEP}) * ${drag ** STEP}`,
        goneX: `was(goneX) + clamp(speedX, -400, 400) * ${STEP}`,
        goneY: `was(goneY) + clamp(speedY, -400, 400) * ${STEP}`,
        speed: "sqrt(speedX * speedX + speedY * speedY)",
        ...Object.fromEntries(told.filter((what) => what !== "px" && what !== "py").map((what) => [`was ${what}`, `was(${what})`])),
        "was px": "was(px)",
        "was py": "was(py)",
      }, Object.fromEntries(states.map((state) => [state, state]))),
      ...Object.fromEntries(states.map((state) => [state, { op: "add", a: `~${group}/${k + 1}/${shareRef(path, state)}`, b: 0 }])),
    };
    for (const [id, node] of Object.entries(one)) nodes[name(id)] = renameRefs(node as Node, (ref) => (Object.hasOwn(one, ref) ? name(ref) : ref)) as NodeDefinition;
    const body = `${group} ${k + 1} ${part}`;
    for (const its of [part, ...rest]) links.push(set(name(seenX), `${group} ${k + 1} ${its}.x`), set(name(seenY), `${group} ${k + 1} ${its}.y`));
    links.push(...Object.entries(sets).map(([what, line]) => set(name(line), `${body}.${what}`)));
  }
  return { nodes, links };
}

/**
 * Lines that say when any of a crowd came into `state`, for a voice to be
 * struck by: `<state>Came`, no closer together than `apart` seconds, and
 * `<state>Who`, which of them it was, from 0. With them, what they read.
 */
export function came({ group, count }: Pick<Crowd, "group" | "count">, state: string, apart = 0.09): { readonly lines: Record<string, string>; readonly reads: Record<string, string> } {
  const all = several(count, (k) => `${state}Now${k}`);
  return {
    lines: {
      [`${state}All`]: all.join(" + "),
      [`${state}Sum`]: all.map((one, k) => `${one} * ${k}`).join(" + "),
      [`${state}Came`]: `${state}All > was(${state}All) and since(was(${state}Came)) > ${apart}`,
      [`${state}Who`]: `keep(clamp(${state}Sum - was(${state}Sum), 0, ${count - 1}), ${state}Came)`,
    },
    reads: Object.fromEntries(all.map((one, k) => [one, `~${group}/${k + 1}/${chartRef(`${group} (path)`, state)}`])),
  };
}
