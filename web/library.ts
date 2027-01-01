// The library the page runs on: the engine's, and the person's own
// motions beside its. One of their own is made from a motion as it is
// set: its values and what plays it from inside the entity, folded into one
// motion that is linked like any other. What a person does to play it (a
// tap, a hold), and what it moves, are left to where it is used.
//
// Kept on this device under one key. Each is named after the one it was made
// from ("pulse#1"), so what is known of a pulse (its colour, what it usually
// moves) is known of it (`kindOf`, web/ui/links.ts); what it is called is its
// label, which may change without touching the scenes that use it.

import { LIBRARY as BUILT_IN } from "../src/library/index.ts";
import { buildAdds, inputShape, isBehaviour, type BehaviourAdd, type BehaviourUse, type EntityDefinition, type ExpressionDefinition, type ExpressionInput, type Json, type Knob, type NodeDefinition, type Registry, type Shape, type TakenInput } from "../src/scene/index.ts";
import { kindOf } from "./ui/links.ts";
import { fedBy, rackOf } from "./ui/motion-links.ts";
import { PART_ENTRIES, partFormulas } from "./parts.ts";
import { landsOn } from "./on-sound.ts";
import { broughtForward } from "./scenes/mine.ts";

export interface OwnExpression {
  readonly definition: ExpressionDefinition;
  /** The inputs something played as it was made, each with the shape of what did: what they are played by at first where it is used. */
  readonly takes: Readonly<Record<string, Shape | TakenInput>>;
}

/** What a scene's input is, for a motion that takes it: its shape and what a person calls it; undefined if it is none. */
export type Heard = (input: string) => { readonly shape: Shape; readonly label: string } | undefined;

/** The motion `rack` of `definition` as one of the person's own called `label`, the motions that play it folded in. */
export function ownExpression(definition: EntityDefinition, rack: string, label: string, registry: Registry, heard: Heard): OwnExpression {
  const nodes: Record<string, NodeDefinition> = {};
  const inputs: Record<string, ExpressionInput> = {};
  const takes: Record<string, Shape | TakenInput> = {};
  /** The input made for each thing outside, by what it is called there: one tap that plays two of them is one input. */
  const ports = new Map<string, string>();
  const placed = new Map<string, string>();
  const use = definition.racks?.[rack];
  if (use === undefined || !isBehaviour(use)) throw new Error(`"${rack}" is not a motion`);
  const base = registry.expressions![use.behaviour]!;

  const named = (wanted: string, taken: Readonly<Record<string, unknown>>) => {
    let at = wanted;
    // An output is a node of its own, so nothing else may have its name.
    for (let n = 2; Object.hasOwn(taken, at) || Object.hasOwn(base.outputs, at); n++) at = `${wanted} ${n}`;
    return at;
  };
  /** What `ref`, read by the control `port`, is inside: another motion's output, or an input. */
  const within = (ref: string, port: string, input: ExpressionInput, whole: boolean): string => {
    const by = rackOf(definition, ref);
    if (by !== undefined && isBehaviour(definition.racks![by]!)) return `${place(by)}${ref.slice(by.length)}`;
    const known = ports.get(ref);
    if (known !== undefined) return known;
    const word = heard(ref);
    const shape = word?.shape ?? inputShape(input);
    const name = named(whole ? port : word?.label ?? port, { ...inputs, ...nodes });
    ports.set(ref, name);
    // It must be played, by a beat or a hold; a level that nothing gives is at rest.
    inputs[name] = whole && typeof input !== "string" ? input : shape === "moment" || shape === "span" ? (whole ? input : shape) : { shape: whole ? inputShape(input) : shape, default: 0 };
    const only = whole ? base.takes?.[port] : undefined;
    if (typeof only === "object" && only.input === ref) takes[name] = only;
    else if (word !== undefined) takes[name] = shape;
    return name;
  };

  const place = (name: string): string => {
    const known = placed.get(name);
    if (known !== undefined) return known;
    const id = placed.size === 0 ? "itself" : named(name, nodes);
    const main = placed.size === 0;
    placed.set(name, id);
    // Its place is kept while what plays it is worked out, which may read it back.
    nodes[id] = { op: "gate" } as unknown as NodeDefinition;
    const use = definition.racks![name] as BehaviourUse;
    const base = registry.expressions![use.behaviour]!;
    const into: Record<string, string | number> = {};
    const adds: Record<string, BehaviourAdd[]> = {};
    for (const [port, input] of Object.entries(base.inputs)) {
      const own = use.in?.[port];
      if (typeof own === "string") into[port] = within(own, port, input, true);
      else if (main && (own !== undefined || typeof input !== "string")) {
        // A control of its own keeps the value it is set to, as where it starts.
        const at = named(port, { ...inputs, ...nodes });
        const value = own ?? (input as { default: number }).default;
        inputs[at] = typeof input === "string" ? { shape: input, default: value } : { ...input, default: value };
        into[port] = at;
      } else if (own !== undefined) into[port] = own;
      const added = use.adds?.[port] ?? [];
      if (added.length > 0) adds[port] = added.map(({ from, amount, by }) => ({
        from: within(from, port, input, false), amount,
        ...(by === undefined ? {} : { by: by.map((wire) => ({ from: within(wire.from, port, input, false), amount: wire.amount })) }),
      }));
    }
    const sums = buildAdds({ ...use, in: into, adds }, registry, id);
    Object.assign(nodes, sums.nodes);
    const knobs = main ? Object.fromEntries(Object.keys(base.knobs ?? {}).map((key): [string, Json] => [key, `$${key}`])) : use.knobs ?? {};
    const fed = { ...into, ...sums.in };
    nodes[id] = { expression: use.behaviour, ...(Object.keys(fed).length === 0 ? {} : { in: fed }), ...(Object.keys(knobs).length === 0 ? {} : { knobs }) };
    return id;
  };

  const it = place(rack);
  for (const output of Object.keys(base.outputs)) nodes[output] = { op: "add", a: `${it}.${output}`, b: 0 };
  const knobs = Object.fromEntries(Object.entries(base.knobs ?? {}).map(([key, knob]): [string, Knob] => [key, {
    ...knob, default: use.knobs?.[key] ?? knob.default,
    ...(knob.starts === undefined || Object.hasOwn(base.inputs, knob.starts) ? {} : { starts: `${it}.${knob.starts}` }),
  }]));
  return {
    definition: { about: base.about, label, inputs, outputs: base.outputs, ...(base.grows === undefined ? {} : { grows: base.grows }), ...(base.place === undefined ? {} : { place: base.place }), ...(base.turns === undefined ? {} : { turns: base.turns }), ...(base.lands === undefined ? {} : { lands: base.lands }), ...(base.ends === undefined ? {} : { ends: base.ends }), ...(base.draws === undefined ? {} : { draws: base.draws }), ...(base.each === undefined ? {} : { each: base.each }), ...(base.measured === undefined ? {} : { measured: base.measured }), ...(base.state === undefined ? {} : { state: { ...base.state, node: `${it}.${base.state.node}` } }), ...(Object.keys(knobs).length === 0 ? {} : { knobs }), nodes: nodes as ExpressionDefinition["nodes"] },
    takes,
  };
}

// ---------------------------------------------------------------- kept

const KEY = "stimmy.expressions";

const isOwn = (value: unknown): value is OwnExpression => {
  const { definition, takes } = (value ?? {}) as Partial<OwnExpression>;
  return typeof takes === "object" && takes !== null && typeof definition === "object" && definition !== null
    && typeof definition.label === "string" && [definition.inputs, definition.outputs, definition.nodes].every((part) => typeof part === "object" && part !== null);
};

/** A motion of one's own as kept, or read from a file (scenes/file.ts), in today's words; undefined if it is none. */
export const asOwnExpression = (value: unknown): OwnExpression | undefined => (isOwn(value) ? broughtForward(value) : undefined);

function read(): Record<string, OwnExpression> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    if (kept === null || typeof kept !== "object") return {};
    return Object.fromEntries(Object.entries(kept).filter((entry): entry is [string, OwnExpression] => !Object.hasOwn(BUILT_IN.expressions ?? {}, entry[0]) && isOwn(entry[1])).map(([key, value]) => [key, broughtForward(value)]));
  } catch {
    return {};
  }
}

let own: Record<string, OwnExpression> = read();
/** The person's own first, wherever the library is listed. */
const offered = (): Record<string, ExpressionDefinition> => ({ ...Object.fromEntries(Object.entries(own).map(([key, { definition }]) => [key, definition])), ...BUILT_IN.expressions });

/** How large the scene is, as the page draws it in Play: the page says, and what fills the scene is laid out in it. */
export const ROOM = { w: 0, h: 0 };

/** The engine's library with the person's own motions and components, and, where a scene is edited, what it names for itself (`editedNames`, parts.ts). */
export const LIBRARY: Registry = { ...BUILT_IN, expressions: offered(), entries: PART_ENTRIES, room: ROOM, landsOn, get functions() { return partFormulas(); } };

/** The person's own motions, by key, oldest first. */
export const ownExpressions = (): Readonly<Record<string, OwnExpression>> => own;

function keep(next: Record<string, OwnExpression>): string | undefined {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (error) {
    return `not saved: ${error instanceof Error ? error.message : String(error)}`;
  }
  own = next;
  // Another object each time: the words formulas call motions by are remembered for the one they were read from (`motionWords`).
  Object.assign(LIBRARY, { expressions: offered() });
  return undefined;
}

/** Keep the motion `rack` as one of the person's own called `label`; a message if it could not be. */
export function keepExpression(definition: EntityDefinition, rack: string, label: string, heard: Heard): string | undefined {
  const use = definition.racks?.[rack];
  if (use === undefined || !isBehaviour(use)) return "that motion is gone";
  const kind = kindOf(use.behaviour);
  let n = 1;
  while (Object.hasOwn(own, `${kind}#${n}`)) n++;
  return keep({ ...own, [`${kind}#${n}`]: ownExpression(definition, rack, label, LIBRARY, heard) });
}

/** Keep motions a file brought, each under a key nothing has. */
export const bringExpressions = (motions: Readonly<Record<string, OwnExpression>>): string | undefined => (Object.keys(motions).length === 0 ? undefined : keep({ ...own, ...motions }));
/** Take back what `bringExpressions` kept. */
export function dropExpressions(keys: readonly string[]): void {
  if (keys.some((key) => Object.hasOwn(own, key))) keep(Object.fromEntries(Object.entries(own).filter(([key]) => !keys.includes(key))));
}

/** Call a motion of one's own `label`. */
export function renameExpression(key: string, label: string): string | undefined {
  const was = own[key];
  return was === undefined ? undefined : keep({ ...own, [key]: { ...was, definition: { ...was.definition, label } } });
}

/** Put a deleted motion back. */
export const restoreExpression = (key: string, was: OwnExpression): string | undefined => keep({ ...own, [key]: was });

/** Whether `value`, a scene or another motion, uses the motion `key`. */
export const usesExpression = (value: unknown, key: string): boolean => {
  const quoted = JSON.stringify(key);
  const text = JSON.stringify(value) ?? "";
  return text.includes(`"behaviour":${quoted}`) || text.includes(`"expression":${quoted}`);
};

/** Delete a motion of one's own, unless one of `scenes` or another motion uses it: then who does. */
export function deleteExpression(key: string, scenes: readonly { readonly label: string; readonly scene: unknown }[]): string | undefined {
  const users = [
    ...scenes.filter(({ scene }) => usesExpression(scene, key)).map(({ label }) => label),
    ...Object.entries(own).filter(([other, { definition }]) => other !== key && usesExpression(definition, key)).map(([, { definition }]) => definition.label!),
  ];
  if (users.length > 0) return `used in ${[...new Set(users)].join(", ")}`;
  const { [key]: _, ...rest } = own;
  return keep(rest);
}
