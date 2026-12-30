// What was sent, remembered (docs/memory-plan.md). A shape may send: its
// `sends` is a property as any other is, and each time it comes on, that is
// kept: when, from where, how strongly and by whom. One list for the whole
// entity, so any formula in it can go through what every shape sent, of its
// own group or another, however many are on their way at once:
//
//   sum(sent.strength * arrives(220))                    all that gets here now
//   most(sent.strength * (1 - abs(sent.ago - sent.far / 220) * 6))   the nearest thing to passing
//
// A shape that sends what arrives, "0.6 * sum(sent.strength * arrives(220))",
// answers; those it reaches answer that. Each round costs nothing more to
// write or to work out: it reads the round before from the list.
//
// Where a shape was as it sent is kept, and where it is now is what is
// reached, so both may move meanwhile. Places are the scene's own pixels,
// whatever the groups they are in are moved, turned and scaled by.
//
// In the patch this is a log and, for each sum, an among of it (src/core/graph.ts).

import type { Node, Ref } from "../core/index.ts";
import type { ComponentUse } from "./entity.ts";
import { SENT, type SentWord } from "./formula.ts";
import { isLive, Sums, type Emit, type Live, type Val, type Vals } from "./live.ts";

/** The property that says when a shape sends, and how strongly. */
export const SENDS = "sends";
/** The most things kept at once, the oldest let go; and for how many seconds each is. */
export const SENT_KEPT = 128;
export const SENT_LASTS = 12;
/** Weaker than this is nothing sent: so answers to answers come to an end, each weaker than the last. */
export const FAINTEST = 0.02;

const LOG = "~sent";
type Side = "x" | "y";
/** Where the component `name` is on the scene; `was`, as the last step left it, and `before`, the one before that. */
const stands = (name: string, what: Side | "scale", then: "" | " was" | " before" = ""): string => `~stands ${name}.${what}${then}`;
const whoIs = (name: string) => `~who ${name}`;
const groupIs = (name: string) => `~whose ${name}`;
/** What of its `sends` is what arrives on this very step, where a formula of its own says so. */
export const arrivals = (name: string): string => `~arrives at ${name}`;

/** Where what reads is, now and a step before that; and who it is, and its group. */
export interface Here {
  readonly was: Readonly<Record<Side, Val>>;
  readonly before: Readonly<Record<Side, Val>>;
  readonly who?: Ref;
  readonly group: Ref;
}
/** A shape: `needs` is told of it, so that where it stands is worked out (`sentNodes`). */
export function hereOf(name: string, group: string, needs: Set<string>): Here {
  needs.add(name);
  const at = (then: " was" | " before") => ({ x: { ref: stands(name, "x", then), at: 0 }, y: { ref: stands(name, "y", then), at: 0 } });
  return { was: at(" was"), before: at(" before"), who: whoIs(name), group: groupIs(group) };
}
/** A copy, by where its layout has it (`x`, `y`) on the path `path`. */
export function hereAt(x: Val, y: Val, path: string, group: string, needs: Set<string>, sums: Sums, emit: Emit): Here {
  needs.add(path);
  const of = (name: string): Live => ({ ref: name, at: 0 });
  const [cos, sin] = [of(`${stands(path, "scale")} cos`), of(`${stands(path, "scale")} sin`)];
  // By way of a sum: one previous read by another may have taken its new value already.
  const late = (value: Val): Val => (isLive(value) ? { ref: emit({ op: "previous", x: emit({ op: "add", a: value.ref, b: 0 }) }), at: value.at } : value);
  const now = {
    x: sums.add(of(stands(path, "x")), sums.subtract(sums.multiply(x, cos), sums.multiply(y, sin))),
    y: sums.add(of(stands(path, "y")), sums.add(sums.multiply(x, sin), sums.multiply(y, cos))),
  };
  const was = { x: late(now.x), y: late(now.y) };
  return { was, before: { x: late(was.x), y: late(was.y) }, group: groupIs(group) };
}
/** How far a touch at (`x`, `y`) of the scene is from where the component `name` stands, in its own lengths: under its radius, on it. */
export function touchedFrom(name: string, x: Val, y: Val, needs: Set<string>, sums: Sums): Val {
  needs.add(name);
  const [dx, dy] = (["x", "y"] as const).map((side) => sums.subtract(side === "x" ? x : y, { ref: stands(name, side, " was"), at: 0 })) as [Val, Val];
  return sums.divide(sums.maths("sqrt", sums.add(sums.multiply(dx, dx), sums.multiply(dy, dy))), { ref: stands(name, "scale", " was"), at: 1 });
}

/** What works a formula out for each thing sent, for one that is at `here`; without it, only what goes by no place can be read. */
export function overSent(here: ((scope: Vals) => Here | undefined) | undefined, emit: Emit, quiet: () => boolean): NonNullable<Sums["forSent"]> {
  return (how, of, scope) => {
    const nodes: Record<string, Node> = {};
    const had = new Map<string, string>();
    const write: Emit = (node) => {
      const key = JSON.stringify(node);
      let id = had.get(key);
      if (id === undefined) {
        had.set(key, (id = `~in ${had.size}`));
        nodes[id] = node;
      }
      return id;
    };
    const inside = new Sums(write);
    const it = (field: string): Live => ({ ref: `@${field}`, at: 0 });
    let place: Here | undefined;
    const placed = (word: string): Here => {
      place ??= here?.(scope);
      if (place === undefined) throw new Error(`"${word}" goes by where a shape is, and there is none here: it can be read by what a shape or a copy has`);
      return place;
    };
    const off = (side: Side, then: "was" | "before", word: string): Val => inside.subtract(it(side), placed(word)[then][side]);
    const far = (then: "was" | "before", word: string): Val => {
      const [dx, dy] = [off("x", then, word), off("y", then, word)];
      return inside.maths("sqrt", inside.add(inside.multiply(dx, dx), inside.multiply(dy, dy)));
    };
    const same = (field: string, ref: Ref | undefined): Val => (ref === undefined ? 0 : { ref: write({ op: "compare", a: `@${field}`, test: "==", b: ref }), at: 0 });
    const words: Record<SentWord, () => Val> = {
      "sent.ago": () => it("ago"),
      "sent.strength": () => it("strength"),
      "sent.far": () => far("was", "sent.far"),
      "sent.dx": () => off("x", "was", "sent.dx"),
      "sent.dy": () => off("y", "was", "sent.dy"),
      "sent.mine": () => same("who", placed("sent.mine").who),
      "sent.kin": () => same("group", placed("sent.kin").group),
    };
    inside.arrives = (speed) => {
      if (quiet()) return 0;
      const dt: Live = { ref: emit({ op: "age", reset: 1 }), at: 0 };
      const ago = it("ago");
      // It is as far on as this shape is, and a step ago it was not, wherever the shape was then; or it is new.
      const there = inside.compare(inside.multiply(ago, speed), ">=", far("was", "arrives"));
      const short = inside.compare(inside.multiply(inside.subtract(ago, dt), speed), "<", far("before", "arrives"));
      const fresh = inside.compare(ago, "<", inside.multiply(dt, 2.5));
      // What a shape sent has left it: it is never what gets there.
      const others = inside.subtract(1, words["sent.mine"]());
      return inside.multiply(inside.multiply(there, others), inside.truth(inside.add(short, fresh)));
    };
    const scoped: Record<string, Val> = { ...scope };
    // Each worked out only if it is read.
    for (const word of Object.keys(SENT) as SentWord[]) Object.defineProperty(scoped, word, { get: words[word], enumerable: true, configurable: true });
    const value = of(scoped, inside);
    if (!isLive(value) && value === 0) return 0;
    return { ref: emit({ op: "among", others: [], log: LOG, nodes, output: isLive(value) ? value.ref : value, ...(how === "sum" ? {} : { fold: how }) }), at: 0 };
  };
}

/** A component's place, turn and scale, as values. */
interface Placed {
  readonly x: Val;
  readonly y: Val;
  readonly angle: Val;
  readonly scale: Val;
}

/**
 * The nodes that keep what the entity's shapes send, and say where each of
 * `needs` stands (`sends` says which do); none where nothing sends and nothing reads. `compose` places
 * one frame in another, and `rest` is a property's at rest.
 */
export function sentNodes(
  components: Readonly<Record<string, ComponentUse>>,
  sends: (component: string) => boolean,
  needs: ReadonlySet<string>,
  has: (node: string) => boolean,
  rest: (component: string, property: string) => number,
  compose: (outer: Placed, local: Placed, sums: Sums) => Placed,
): Record<string, Node> {
  // A control of a group's says it for what the group holds, and is no shape itself.
  const senders = Object.keys(components).filter((name) => components[name]!.kind !== "each" && sends(name));
  if (senders.length === 0 && needs.size === 0) return {};
  const nodes: Record<string, Node> = {};
  const made = new Map<string, string>();
  const emit: Emit = (node, id) => {
    const key = JSON.stringify(node);
    const had = id === undefined ? made.get(key) : undefined;
    if (had !== undefined) return had;
    id ??= `~standing ${made.size}`;
    made.set(key, id);
    nodes[id] = node;
    return id;
  };
  const sums = new Sums(emit);
  const frames = new Map<string, Placed>();
  const frameOf = (name: string): Placed => {
    let frame = frames.get(name);
    if (frame === undefined) {
      const own = Object.fromEntries((["x", "y", "angle", "scale"] as const).map((key) => [key, { ref: `${name}.${key}`, at: rest(name, key) }])) as unknown as Placed;
      const { parent } = components[name]!;
      frames.set(name, (frame = parent === undefined ? own : compose(frameOf(parent), own, sums)));
    }
    return frame;
  };
  const groups = new Map<string, number>();
  const all = [...new Set([...senders, ...needs])].filter((name) => Object.hasOwn(components, name));
  all.forEach((name, k) => {
    const frame = frameOf(name);
    for (const key of ["x", "y", "scale"] as const) {
      const value = frame[key];
      const [now, at] = isLive(value) ? [value.ref, value.at] : [value, value];
      emit({ op: "add", a: now, b: 0 }, stands(name, key));
      if (!needs.has(name)) continue;
      emit({ op: "previous", x: stands(name, key), initial: at }, stands(name, key, " was"));
      // By way of a sum: one previous read by another may have taken its new value already.
      if (key !== "scale") emit({ op: "previous", x: emit({ op: "add", a: stands(name, key, " was"), b: 0 }), initial: at }, stands(name, key, " before"));
    }
    // A path's turn too, for what is laid out along it.
    if (components[name]!.kind === "path") {
      const turn = sums.multiply(frame.angle, Math.PI / 180);
      for (const fn of ["cos", "sin"] as const) {
        const value = sums.multiply(sums.maths(fn, turn), frame.scale);
        emit({ op: "add", a: isLive(value) ? value.ref : value, b: 0 }, `${stands(name, "scale")} ${fn}`);
      }
    }
    emit({ op: "constant", value: k }, whoIs(name));
    const group = components[name]!.made ?? "";
    if (!groups.has(group)) {
      groups.set(group, groups.size);
      emit({ op: "constant", value: groups.size - 1 }, groupIs(group));
    }
  });
  emit({
    op: "log", keeps: ["strength", "x", "y", "who", "group"], size: SENT_KEPT, lasts: SENT_LASTS,
    from: senders.map((name) => {
      const value: Live = { ref: `${name}.${SENDS}`, at: 0 };
      // What arrives is there for one step, each step's by itself; anything else sends as it comes on, by how much it rose.
      const arrive: Val = has(arrivals(name)) ? sums.max({ ref: arrivals(name), at: 0 }, 0) : 0;
      const level = sums.max(sums.subtract(value, arrive), 0) as Live;
      const rose = sums.subtract(level, { ref: emit({ op: "previous", x: level.ref }), at: 0 });
      const strength = sums.clamp(sums.add(arrive, sums.multiply(rose, sums.compare(rose, ">", FAINTEST))), 0, 1) as Live;
      const when = sums.compare(strength, ">", FAINTEST) as Live;
      return { when: when.ref, gives: { strength: strength.ref, x: stands(name, "x"), y: stands(name, "y"), who: whoIs(name), group: groupIs(components[name]!.made ?? "") } };
    }),
  }, LOG);
  return nodes;
}
