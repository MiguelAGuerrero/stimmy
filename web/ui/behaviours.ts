// Behaviours, in Motions (docs/mockups/inspector-behaviours.html): a
// library motion added to one of an entity's components, like a
// component in Unity's stack. Each is a card under its component:
//
//   closed   what plays it › the motion › what it moves, a trace, on/off
//   opened   the same chain, each part pressed to change it: what plays it and
//            by how much, which motion, what it moves and how far
//            its numbers
//            how it works     a phase diagram: the motion run alone on an
//                             example of what drives it (the engine is pure, so
//                             it is the same calculation), what comes in and
//                             what it answers
//            remove
//
// "+ Add behaviour to <component>" offers the library, what can drive the one
// picked (its parameters, its properties, or nothing: its own clock), and the
// properties of the component and what hangs off it.
//
// The helpers at the top are pure, for the tests; the cards below build DOM.

import { CURVES, createState, step, type Curve, type Patch } from "../../src/core/index.ts";
import {
  buildNodes, inputShape, isBehaviour, isWithin,
  type BehaviourMove, type BehaviourUse, type EntityDefinition, type ExpressionDefinition, type Json, type LiveEntity, type Registry, type Shape, type TakenInput,
} from "../../src/scene/index.ts";
import { defaultDepth, effectKnobs, knobPages, type Knob } from "./entity-graph.ts";
import { el } from "./dom.ts";
import { isCount, isLanding, markWords, wordOf } from "../vocabulary.ts";
import { endings, isSquash } from "./endings.ts";
import type { BeatHooks } from "./beat-curve.ts";
import { landsCurve, type SoundHooks } from "./hit-curve.ts";
import { voiceLabel } from "./voices.ts";
import { heardShape, movesOn, suits, swapped } from "./links.ts";
import { amountOf, linkedRow, playedControl, type Picking, type RowLinks } from "./link-rows.ts";
import { controlsOf, fedBy, playedBy, rackOf, setBase, tidied } from "./motion-links.ts";
import { amountScale, counted, fallbackScale, numberControl } from "./number.ts";
import { expressionIcon, icon, propertyIcon, componentIcon, shapeIcon } from "./icons.ts";

// ---------------------------------------------------------------- pure

/** Something that can drive a behaviour's input. */
export interface Source {
  readonly ref: string;
  readonly label: string;
  readonly group: "parameter" | "property";
  readonly min: number;
  readonly max: number;
}

/** The behaviours written in `definition` that are on `component`, by name. */
export function behavioursOn(definition: EntityDefinition, component: string): [string, BehaviourUse][] {
  return Object.entries(definition.racks ?? {}).filter((entry): entry is [string, BehaviourUse] => isBehaviour(entry[1]) && entry[1].on === component);
}

/** What can drive a behaviour of `live`: its parameters, then its properties, by what a person calls them. */
export function sourcesOf(live: LiveEntity, registry: Registry): Source[] {
  const parameters = Object.entries(live.entity.exposes.parameters ?? {}).map(([ref, range]): Source => ({ ref, label: ref, group: "parameter", min: range.min, max: range.max }));
  const properties: Source[] = [];
  for (const page of knobPages(live, registry)) {
    for (const knob of page.knobs) {
      if (knob.type === "colour") continue;
      const spec = live.entity.patch.properties[knob.property];
      properties.push({ ref: knob.property, label: `${page.component} ${knob.label}`, group: "property", min: spec?.range?.min ?? knob.min ?? 0, max: spec?.range?.max ?? knob.max ?? 1 });
    }
  }
  return [...parameters, ...properties];
}

/** The knobs (properties, a colour as one) a behaviour on `component` may move: the component's and what hangs off it. */
export function targetsOf(live: LiveEntity, registry: Registry, component: string): Knob[] {
  if (live.definition.effects?.[component] !== undefined) return effectKnobs(live.definition, registry).filter((knob) => knob.component === component);
  return knobPages(live, registry, true).filter((page) => isWithin(live.definition, component, page.component)).flatMap((page) => page.knobs);
}

/** The moves that make `use` move `knob`: one, or a mix of each channel toward the colour opposite its rest. */
export function movesFor(knob: Knob): BehaviourMove[] {
  if (knob.channels === undefined) return [{ to: knob.property, scale: defaultDepth(knob) }];
  const [l, c, h] = knob.rests!;
  const toward = [l!, Math.max(c!, 0.15), h! + 180];
  return knob.channels.map((to, i) => ({ to, blend: "mix" as const, toward: +toward[i]!.toFixed(4) }));
}

/** Whether `use` moves `knob` (any of a colour's channels). */
export const moves = (use: BehaviourUse, knob: Knob) => use.moves.some((move) => (knob.channels ?? [knob.property]).includes(move.to));

/** A name for a new behaviour of `expression` not yet used in `definition`. */
export function freshName(definition: EntityDefinition, expression: string): string {
  const racks = definition.racks ?? {};
  if (!Object.hasOwn(racks, expression)) return expression;
  let n = 2;
  while (Object.hasOwn(racks, `${expression} ${n}`)) n++;
  return `${expression} ${n}`;
}

/** `definition` with the behaviour `name` set to `use`, or taken away (undefined). */
export function withBehaviour(definition: EntityDefinition, name: string, use: BehaviourUse | undefined): EntityDefinition {
  const racks = { ...(definition.racks ?? {}) };
  if (use === undefined) delete racks[name];
  else racks[name] = use;
  return { ...definition, racks };
}

/** What comes in and what a behaviour answers, worked out on an example. */
export interface BehaviourExample {
  readonly times: readonly number[];
  /** Each input, by port, at each sample, and the range it was swept over. */
  readonly inputs: Readonly<Record<string, { values: readonly number[]; min: number; max: number; shape: Shape }>>;
  /** Its first output (or the one its moves read). */
  readonly output: readonly number[];
}

/** An example of what feeds an input of this shape over `seconds`: beats half a second apart, then none; a hold; a level rising and falling. */
export function exampleValue(shape: Shape, t: number, min: number, max: number, dt: number): number {
  if (shape === "moment") {
    // Five steady beats, then quiet: enough for a rhythm to be found and lost.
    for (let beat = 0; beat < 5; beat++) if (Math.abs(t - (0.5 + beat * 0.5)) < dt / 2) return max > 0 ? max : 1;
    return 0;
  }
  if (shape === "span") return t >= 0.5 && t < 3 ? 1 : 0;
  // A level: rises over 2 s, holds, falls over 2 s.
  const rise = Math.min(Math.max((t - 0.5) / 2, 0), 1);
  const fall = Math.min(Math.max((t - 3.5) / 2, 0), 1);
  return min + (max - min) * (rise - fall);
}

/** Run `use` alone on an example of what drives it: the same calculation as in the entity. */
export function runBehaviour(use: BehaviourUse, registry: Registry, sources: readonly Source[], seconds = 6.5, dt = 1 / 60): BehaviourExample {
  const expression = registry.expressions?.[use.behaviour];
  if (expression === undefined) throw new Error(`no motion is called "${use.behaviour}"`);
  // An input left at its default, or set to a number, holds that; the rest are swept.
  // What is only added to a control of its own value is left out; what plays one with none is swept.
  const ports = controlsOf(use, registry).filter(({ port, value, range }) => typeof use.in?.[port] === "string" || (use.in?.[port] === undefined && typeof expression.inputs[port] === "string") || (fedBy(use, port).length > 0 && (range === undefined || value === 0))).map(({ port }) => [port, expression.inputs[port]!] as const);
  const held = Object.fromEntries(Object.entries(use.in ?? {}).filter((entry): entry is [string, number] => typeof entry[1] === "number"));
  const ranges = Object.fromEntries(ports.map(([port, input]) => {
    const source = sources.find((s) => s.ref === use.in?.[port]);
    const shape = inputShape(input);
    return [port, { shape, min: source?.min ?? 0, max: source?.max ?? 1 }];
  }));
  const nodes = buildNodes({ behaviour: { expression: use.behaviour, in: { ...held, ...Object.fromEntries(ports.map(([port]) => [port, `given.${port}`])) }, ...(use.knobs === undefined ? {} : { knobs: use.knobs }) } }, registry);
  const patch: Patch = { properties: {}, nodes, links: [] };
  const state = createState(patch);
  const out = `behaviour.${use.moves[0]?.from ?? Object.keys(expression.outputs)[0]!}`;
  const times: number[] = [];
  const inputs: Record<string, number[]> = Object.fromEntries(ports.map(([port]) => [port, []]));
  const output: number[] = [];
  for (let t = 0; t < seconds; t += dt) {
    const given: Record<string, number> = {};
    for (const [port] of ports) {
      const { shape, min, max } = ranges[port]!;
      const v = exampleValue(shape, t, min, max, dt);
      given[`given.${port}`] = v;
      inputs[port]!.push(v);
    }
    step(patch, state, given, dt);
    times.push(t);
    output.push(state.nodes[out]?.output ?? 0);
  }
  return { times, inputs: Object.fromEntries(ports.map(([port]) => [port, { values: inputs[port]!, ...ranges[port]! }])), output };
}

/** A number or curve written in plain words. */
export const shortNumber = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : +v.toFixed(2) + "");

/** An input of a behaviour in its chain: what it is called, what plays it, and whether it is there to be played rather than set. */
export interface Slot {
  readonly port: string;
  readonly label: string;
  readonly from: readonly string[];
  readonly open: boolean;
}

/**
 * What plays `use`, for its chain: every input that has no value of its own to
 * set, played or not, and those that have one while something changes them.
 * Where a tap lands comes with the tap, so it is not said beside it.
 */
export function chainOf(use: BehaviourUse, registry: Registry): Slot[] {
  return controlsOf(use, registry).flatMap(({ port, label, range }) => {
    const all = fedBy(use, port).map(({ from }) => from);
    const from = all.filter((ref) => !isLanding(ref) && !isCount(ref));
    const open = range === undefined;
    return (open ? all.length > 0 && from.length === 0 : from.length === 0) ? [] : [{ port, label, from, open }];
  });
}

/** The key of a chain's end, where a port is named. */
export const ENDS = "›";
/** Which part of a chain is open: a port's own, or its amounts'. */
const opened = (picking: Picking): string | undefined => (picking.property === undefined ? undefined : amountOf(picking.property)?.property ?? picking.property);

// ---------------------------------------------------------------- cards

export interface BehaviourContext {
  readonly live: LiveEntity;
  readonly registry: Registry;
  /** The behaviour's colour, as its tags on the properties show it. */
  readonly colour: (name: string) => string;
  /** Rebuild the entity with this definition and these racks running; a message if it was refused. */
  readonly change: (definition: EntityDefinition, racks: readonly string[]) => string | undefined;
  /** Whether the card is open, and to open or close it. */
  readonly isOpen: (name: string) => boolean;
  readonly setOpen: (name: string, open: boolean) => void;
  /** What plays each control of the behaviour, and which control's motions are open. */
  readonly controls: (name: string) => { readonly links: RowLinks; readonly picking: Picking };
  /** Bring this card into view once the entity is rebuilt. */
  readonly show: (name: string) => void;
  /** Keep the behaviour as a motion of the person's own, called so; a message if it could not be. */
  readonly keep: (name: string, label: string) => string | undefined;
  /** What the inputs of one of the person's own motions are played by at first; none for the library's. */
  readonly takes: (expression: string) => Readonly<Record<string, Shape | TakenInput>> | undefined;
  /** Strike the motion as it runs, this strong, by what plays it. */
  readonly strike: (name: string, strength: number) => void;
  /** The scene's beat, for a motion that lands on it. */
  readonly beat: BeatHooks;
  /** And its sounds, for one that lands on a sound's hits. */
  readonly sounds: SoundHooks;
  /** Say what was removed, with what there was before it, to put back. */
  readonly announce?: ((text: string, before: { readonly definition: EntityDefinition; readonly racks: readonly string[] }) => void) | undefined;
}

/** The bin at the end of a card's row, so it is taken away where it is listed, open or closed (step 405). */
export function rowBin(name: string, run: () => void): HTMLButtonElement {
  const bin = el("button", "row-bin", icon("trash"));
  bin.type = "button";
  bin.setAttribute("aria-label", `Remove ${name}`);
  bin.addEventListener("click", (event) => {
    // In a summary: the card is not opened by it.
    event.preventDefault();
    event.stopPropagation();
    run();
  });
  return bin;
}

/** One behaviour's card; `update` keeps its trace live. */
export function behaviourCard(name: string, use: BehaviourUse, context: BehaviourContext): { element: HTMLElement; update: (live: LiveEntity) => void } {
  const { live, registry } = context;
  const expression = registry.expressions?.[use.behaviour] as ExpressionDefinition | undefined;
  const sources = sourcesOf(live, registry);
  const targets = targetsOf(live, registry, use.on);
  const labelOfRef = (ref: string) => sources.find((s) => s.ref === ref)?.label ?? rackOf(live.definition, ref) ?? voiceLabel(ref) ?? wordOf(ref)?.label ?? ref;
  const running = live.racks.includes(name);
  const card = el("details", "behaviour");
  card.dataset.behaviour = name;
  card.style.setProperty("--c", context.colour(name));
  const status = el("p", "behaviour-status");
  status.setAttribute("role", "status");
  const commit = (definition: EntityDefinition, racks: readonly string[] = live.racks) => {
    const refused = context.change(definition, racks);
    if (refused !== undefined) status.textContent = refused;
  };
  const set = (next: BehaviourUse) => commit(withBehaviour(live.definition, name, next));

  // What happens, what it answers with and what that moves, in one line: event › input › motion › output.
  const slots = chainOf(use, registry);
  const iconOf = (from: string) => {
    const word = wordOf(from);
    const player = rackOf(live.definition, from);
    const played = player === undefined ? undefined : live.definition.racks![player]!;
    return icon(sources.some((s) => s.ref === from && s.group === "property") ? propertyIcon(from) : played !== undefined && isBehaviour(played) ? expressionIcon(played.behaviour) : word !== undefined ? shapeIcon(word.shape) : voiceLabel(from) !== undefined ? "voice" : "param");
  };
  const title = expression?.label ?? use.behaviour;
  // What squashes a shape is one thing, not its width and its height.
  const squash = isSquash(use);
  const squashes = use.moves.some(squash);
  const plainly = squashes ? { ...use, moves: use.moves.filter((move) => !squash(move)) } : use;
  const moved = targets.filter((knob) => moves(plainly, knob));
  const plays = playedBy(live.definition, name);
  const ends = [...moved.map((knob) => (knob.component === use.on ? knob.label : `${knob.component} ${knob.label}`)), ...(squashes ? ["squash"] : []), ...plays.map((p) => `${p.rack} ${p.port ?? `on ${knobPages(live, registry, true).flatMap((page) => page.knobs).find((knob) => (knob.channels ?? [knob.property]).includes(p.to!))?.label ?? p.to}`}`)];
  const clock = expression?.lands === undefined ? "own clock" : typeof use.knobs?.sound === "string" ? context.sounds.nameOf(use.knobs.sound) ?? "a sound" : "the scene's beat";
  const line1 = el("small", "");
  // Each once, however many of its inputs it plays.
  const by = [...new Set(slots.flatMap(({ from }) => from))];
  if (by.length > 0) by.forEach((from, i) => line1.append(...(i > 0 ? [", "] : []), iconOf(from), labelOfRef(from)));
  else line1.append(slots.some(({ open }) => open) ? icon("link") : clock);
  line1.append(icon("chev", "sep"), title, icon("chev", "sep"), ends.length === 0 ? icon("link") : el("span", "to", ends.length > 3 ? `${ends.slice(0, 2).join(", ")} and ${ends.length - 2} more` : ends.join(", ")));
  const badge = el("span", "badge", icon(expressionIcon(use.behaviour)));
  const what = el("span", "what", el("b", "", name), line1);
  const trace = svg("svg", { class: "trace", viewBox: "0 0 64 24", preserveAspectRatio: "none", "aria-hidden": "true" });
  const line = svg("path", { class: "trace-line" });
  trace.append(line);
  const toggle = el("input", "switch");
  toggle.type = "checkbox";
  toggle.checked = running;
  toggle.setAttribute("aria-label", `${name} on`);
  toggle.addEventListener("click", (event) => event.stopPropagation());
  toggle.addEventListener("change", () => {
    const offered = Object.keys(live.definition.racks ?? {});
    const chosen = new Set(live.racks);
    if (toggle.checked) chosen.add(name);
    else chosen.delete(name);
    commit(live.definition, offered.filter((r) => chosen.has(r)));
  });
  const summary = el("summary", "", badge, what, trace, toggle, rowBin(name, () => {
    const left = tidied(live.definition, withBehaviour(live.definition, name, undefined), live.racks.filter((r) => r !== name));
    const refused = context.change(left.definition, left.racks);
    if (refused !== undefined) return void (status.textContent = refused);
    context.announce?.(`${name} removed`, { definition: live.definition, racks: [...live.racks] });
  }));
  summary.dataset.key = `behaviour:${name}`;
  card.append(summary, status);
  if (!running) card.classList.add("off");

  // Its inside is built when it is first opened: by a tap on it or on a tag.
  let filled = false;
  /** The controls something plays, which follow their value now. */
  const nows: [string, (value: number) => void][] = [];
  /** What the inside does as time goes. */
  let goesOn = () => {};
  const fill = () => {
    if (filled) return;
    filled = true;
    // Which motion it is: any other in its place, what plays it and what it moves kept.
    const all = [...knobPages(live, registry, true).flatMap((page) => page.knobs), ...effectKnobs(live.definition, registry)];
    const onNow = all.filter((knob) => moves(use, knob));
    const kinds = el("select", "pick");
    kinds.setAttribute("aria-label", `${name}: motion`);
    for (const [key, one] of Object.entries(registry.expressions ?? {})) if (key === use.behaviour || onNow.every((knob) => suits(key, knob))) kinds.append(new Option(one.label ?? key, key, false, key === use.behaviour));
    kinds.addEventListener("change", () => {
      const takes = context.takes(kinds.value);
      const made = swapped(live.definition, live.racks, name, { kind: "motion", motion: kinds.value, ...(takes === undefined ? {} : { takes }) }, onNow, heardShape, markWords(), registry);
      let refused = typeof made === "string" ? made : undefined;
      if (typeof made !== "string") {
        context.setOpen(made.rack, true);
        context.show(made.rack);
        refused = context.change(made.definition, made.racks);
      }
      if (refused === undefined) return;
      status.textContent = refused;
      kinds.value = use.behaviour;
    });
    const { links: given, picking } = context.controls(name);
    // What is linked shows in the chain, so the card is brought back to its top.
    const links: RowLinks = {
      ...given,
      link: (port, key) => {
        context.show(name);
        return given.link(port, key);
      },
    };
    /** A part of the chain: pressed, what is behind it opens under the chain, and closes. */
    const part = (key: string, label: string, ...inside: (Node | string)[]) => {
      const chip = el("button", "chain-part", ...inside);
      const open = opened(picking) === key;
      chip.type = "button";
      chip.setAttribute("aria-label", label);
      chip.setAttribute("aria-expanded", String(open));
      chip.addEventListener("click", () => picking.set(open ? undefined : key));
      return chip;
    };
    const chain = el("div", "behaviour-sec behaviour-chain");
    for (const { port, label, from, open } of slots) {
      const named = slots.length > 1 ? [el("em", "", label)] : [];
      const armed = links.armed(port);
      const chip = part(port, `${name}: ${label}`, ...named, ...(from.length === 0 ? [icon("link")] : from.flatMap((ref) => [iconOf(ref), el("span", "", labelOfRef(ref))])));
      if (from.length === 0) chip.classList.add("empty");
      // With a driver in hand, it is linked here instead.
      if (open && armed !== undefined) {
        const here = el("button", "chain-part here", ...named, icon("link"), "Link");
        here.type = "button";
        here.style.setProperty("--c", armed);
        here.setAttribute("aria-label", `Link here: ${name} ${label}`);
        here.addEventListener("click", () => (status.textContent = links.link(port) ?? ""));
        chain.append(here);
      } else chain.append(chip);
    }
    if (slots.length === 0) chain.append(el("span", "chain-own", clock));
    const ending = part(ENDS, `${name} moves ${ends.length === 0 ? "nothing" : ends.join(", ")}`, ends.length === 0 ? icon("link") : el("span", "", ends.join(", ")));
    if (ends.length === 0) ending.classList.add("empty");
    // Each arrow stays with what it leads to where the chain wraps.
    chain.append(el("span", "chain-step", icon("chev", "sep"), el("label", "chain-part chain-kind", icon(expressionIcon(use.behaviour)), kinds)), el("span", "chain-step", icon("chev", "sep"), ending));
    card.append(chain);
    /** What is behind the part pressed. */
    const behind = el("div", "behaviour-sec behind controls");
    // Its own numbers.
    const driving = el("div", "behaviour-sec");
    const controls = el("div", "controls");
    /** How far one that is struck goes: among the pictures of how it ends. */
    let height: HTMLElement | undefined;
    for (const control of controlsOf(use, registry)) {
      const { port, label, value, range } = control;
      const row = linkedRow(port, `${name} ${port}`, range === undefined ? playedControl(label) : numberControl({
        label: `${name} ${port}`,
        key: `${name}:${port}`,
        value,
        scale: { min: range.min, max: range.max },
        head: [el("span", "knob-name", label)],
        home: range.home,
        set: (v) => {
          if (v < range.min) return `at least ${range.min}`;
          if (v > range.max) return `at most ${range.max}`;
          set(setBase(use, port, v));
          return undefined;
        },
      }), links, picking, true);
      if (row.now !== undefined) nows.push([port, row.now]);
      // What something plays is in the chain, and its row behind its part; the rest are its numbers.
      if (range !== undefined) row.element.classList.add("ranged");
      if (!slots.some((one) => one.port === port)) {
        if (port === expression?.ends?.height) height = row.element;
        else if (range !== undefined) controls.append(row.element);
      } else if (opened(picking) === port) behind.append(row.element);
      // What else can feed it: the entity's own parameters and properties, beside the motions offered.
      const fed = use.in?.[port];
      const own = sources.some((s) => s.ref === fed);
      if (picking.property !== port || sources.length === 0) continue;
      const pick = el("select", "pick");
      pick.setAttribute("aria-label", `${name} ${port} from`);
      pick.append(new Option("properties", ""));
      for (const group of ["parameter", "property"] as const) {
        const options = sources.filter((s) => s.group === group);
        if (options.length === 0) continue;
        const optgroup = el("optgroup", "");
        optgroup.label = group === "parameter" ? "its parameters" : "its properties";
        for (const s of options) optgroup.append(new Option(s.label, s.ref, false, fed === s.ref));
        pick.append(optgroup);
      }
      pick.addEventListener("change", () => {
        const { [port]: _, ...rest } = use.in ?? {};
        picking.set(undefined);
        set({ ...use, in: pick.value === "" ? (own ? rest : use.in ?? {}) : { ...rest, [port]: pick.value } });
      });
      row.element.append(pick);
    }
    if (behind.childElementCount > 0) card.append(behind);
    if (controls.childElementCount > 0) driving.append(controls);
    const knobs = el("div", "knobs");
    driving.append(knobs);
    const { ends: struckEnds } = expression ?? {};
    const pictured: readonly string[] = struckEnds === undefined ? [] : [struckEnds.rise, struckEnds.fall, struckEnds.settle, struckEnds.weight];
    for (const [key, knob] of Object.entries(expression?.knobs ?? {})) {
      if (pictured.includes(key)) continue;
      const value = (use.knobs?.[key] ?? knob.default) as Json;
      const label = el("label", "knob-field", el("em", "", key));
      if (typeof value === "string" && Object.hasOwn(CURVES, value)) {
        const select = el("select", "pick");
        select.setAttribute("aria-label", `${name} ${key}`);
        for (const curve of Object.keys(CURVES)) select.append(new Option(curve, curve, false, curve === value));
        select.addEventListener("change", () => set({ ...use, knobs: { ...(use.knobs ?? {}), [key]: select.value as Curve } }));
        label.append(select);
      } else if (typeof value === "number") {
        // A number on a slider between its knob's min and max; a time's track is logarithmic.
        const time = knob.starts !== undefined || /^seconds/.test(knob.about ?? "");
        const control = numberControl({
          label: `${name} ${key}`,
          key: `${name}:${key}`,
          value,
          scale: counted(fallbackScale(value, knob.min, knob.max, time), knob.whole),
          head: [el("span", "num-name", time ? `${key} (s)` : key)],
          home: typeof knob.default === "number" ? knob.default : undefined,
          set: (v) => {
            if (knob.min !== undefined && v < knob.min) return `at least ${knob.min}`;
            if (knob.max !== undefined && v > knob.max) return `at most ${knob.max}`;
            set({ ...use, knobs: { ...(use.knobs ?? {}), [key]: v } });
            return undefined;
          },
        });
        knobs.append(control.element);
        continue;
      } else continue;
      knobs.append(label);
    }
    if (knobs.childElementCount === 0) knobs.remove();
    // How one that is struck ends, as pictures: first, so they are in view however low the drawer.
    if (struckEnds !== undefined) chain.before(endings(use, { name, registry, knobs: targets, set, strike: (strength) => context.strike(name, strength), ...(height === undefined ? {} : { height }) }));
    // One that lands on the beat is a curve over a bar, or on a sound over the sound, which shows how it works too.
    if (expression?.lands !== undefined) {
      const curve = landsCurve(name, use, registry, context.beat, context.sounds, (next) => set({ ...use, knobs: next }));
      // First, so it is in view however low the drawer: what it moves is under it.
      chain.before(curve.element);
      goesOn = curve.update;
    } else if (driving.childElementCount > 0 && (struckEnds === undefined || controls.childElementCount > 0 || knobs.parentElement !== null)) card.append(driving);

    // How it works: the motion alone, on an example.
    const working = el("div", "behaviour-sec", el("h5", "", "How it works"));
    if (expression?.lands === undefined) try {
      working.append(diagram(runBehaviour(use, registry, sources), context.colour(name)));

    } catch (error) {
      working.append(el("p", "hint", error instanceof Error ? error.message : String(error)));
    }
    if (expression?.lands === undefined) card.append(working);

    // What it moves, behind the chain's end.
    const moving = el("div", "behaviour-sec behind");
    use.moves.forEach((move, i) => {
      const knob = targets.find((k) => (k.channels ?? [k.property]).includes(move.to));
      // A colour's three mixes show as one target, at its first channel.
      if (knob?.channels !== undefined && knob.channels[0] !== move.to) return;
      const label = knob === undefined ? move.to : `${knob.component} ${knob.label}`;
      const row = el("div", "target", icon(knob === undefined ? "param" : componentIcon(live.definition.components?.[knob.component]?.kind ?? "")), el("span", "", knob === undefined ? move.to : knob.label));
      row.title = label;
      if (knob?.channels !== undefined) {
        // Where its mixes go, as a swatch: each channel's toward, in OKLCH.
        const toward = knob.channels.map((channel) => use.moves.find((m) => m.to === channel)?.toward);
        if (move.blend === "mix" && toward.every((v) => v !== undefined)) {
          const swatch = el("span", "swatch");
          swatch.style.background = `oklch(${toward[0]} ${toward[1]} ${toward[2]})`;
          swatch.title = `toward oklch(${toward.map((v) => shortNumber(v!)).join(" ")})`;
          row.append(swatch);
        } else row.append(el("span", "", `by ${shortNumber(move.scale ?? 1)}`));
      } else {
        // How much it moves: a scale either way, around 0.
        const by = move.scale ?? 1;
        const reach = Math.max(2, 2 * Math.abs(by));
        const control = numberControl({
          label: `${name} moves ${label} by`,
          key: `${name}:by:${move.to}`,
          value: by,
          scale: amountScale(reach, 50),
          zero: true,
          sign: true,
          head: [el("span", "num-name dim", "by")],
          set: (v) => {
            set({ ...use, moves: use.moves.map((m, j) => (j === i ? { ...m, scale: v } : m)) });
            return undefined;
          },
        });
        control.element.classList.add("target-num");
        row.append(control.element);
      }
      const remove = el("button", "rm", icon("unlink"));
      remove.type = "button";
      remove.setAttribute("aria-label", `${name}: stop moving ${label}`);
      remove.addEventListener("click", () => {
        const gone = new Set(knob?.channels ?? [move.to]);
        set({ ...use, moves: use.moves.filter((m) => !gone.has(m.to)) });
      });
      row.append(remove);
      moving.append(row);
    });
    const others = targets.filter((knob) => !moves(use, knob) && suits(use.behaviour, knob));
    if (others.length > 0) {
      const also = el("select", "pick also");
      also.setAttribute("aria-label", `${name}: also move`);
      also.append(new Option("+ Target", ""));
      for (const knob of others) also.append(new Option(`${knob.component} ${knob.label}`, knob.property));
      also.addEventListener("change", () => {
        const knob = others.find((k) => k.property === also.value);
        // As a link on it would start; one side of a place brings the other, unless that is moved already.
        if (knob !== undefined) set({ ...use, moves: [...use.moves, ...movesOn(use.behaviour, knob).filter((move) => !use.moves.some(({ to }) => to === move.to))] });
      });
      moving.append(also);
    }
    if (opened(picking) === ENDS) chain.after(moving);

    // Kept as a motion of the person's own, under the name they give it.
    const keep = el("button", "reset keep", icon("keep"), "Save motion");
    keep.type = "button";
    const foot = el("div", "behaviour-foot", keep);
    keep.addEventListener("click", () => {
      const field = el("input", "own-name");
      Object.assign(field, { type: "text", value: name, maxLength: 40, autocomplete: "off", spellcheck: false });
      field.setAttribute("aria-label", "Name");
      const save = el("button", "own-done", "Save");
      save.type = "submit";
      const form = el("form", "own-form", field, save);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const label = field.value.trim();
        if (label === "") return field.focus();
        const refused = context.keep(name, label);
        if (refused !== undefined) return void (status.textContent = refused);
        foot.replaceChildren(keep);
      });
      field.addEventListener("keydown", (event) => {
        if (event.key === "Escape") foot.replaceChildren(keep);
      });
      foot.replaceChildren(form);
      field.focus();
      field.select();
    });
    card.append(foot);
  };
  card.open = context.isOpen(name);
  if (card.open) fill();
  card.addEventListener("toggle", () => {
    context.setOpen(name, card.open);
    if (card.open) fill();
  });

  // The trace: its output over the last few seconds, as it runs.
  const out = `${name}.${use.moves[0]?.from ?? Object.keys(expression?.outputs ?? { amount: "level" })[0]!}`;
  const samples: number[] = [];
  const update = (now: LiveEntity) => {
    goesOn();
    if (!now.racks.includes(name)) return;
    for (const [port, show] of nows) {
      const last = (use.adds?.[port]?.length ?? 0) - 1;
      const value = now.state.nodes[`${name}+${port}.kept`] ?? now.state.nodes[`${name}+${port}.sum${last}`];
      if (value !== undefined) show(value.output);
    }
    samples.push(now.state.nodes[out]?.output ?? 0);
    if (samples.length > 240) samples.shift();
    if (samples.length < 2) return;
    let lo = Math.min(...samples);
    let hi = Math.max(...samples);
    if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
    line.setAttribute("d", samples.map((v, i) => `${i ? "L" : "M"}${(64 * (i + 240 - samples.length) / 239).toFixed(1)},${(22 - 20 * (v - lo) / (hi - lo)).toFixed(1)}`).join(""));
  };
  return { element: card, update };
}

// ---------------------------------------------------------------- drawing

const NS = "http://www.w3.org/2000/svg";
function svg(tag: string, attributes: Record<string, string> = {}): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

/** The example drawn: each input as a band (or a stroke per beat), the answer as a line, time across. */
function diagram(example: BehaviourExample, colour: string): SVGElement {
  const W = 320, H = 130, top = 10, bottom = 112, left = 4, right = W - 4;
  const plot = svg("svg", { class: "behaviour-plot", viewBox: `0 0 ${W} ${H}`, role: "img" });
  const seconds = example.times[example.times.length - 1] ?? 1;
  const X = (t: number) => left + (t / seconds) * (right - left);
  for (const [, input] of Object.entries(example.inputs)) {
    const span = input.max - input.min || 1;
    const Y = (v: number) => bottom - ((v - Math.min(input.min, 0)) / (input.max - Math.min(input.min, 0) || span)) * (bottom - top);
    if (input.shape === "moment") {
      example.times.forEach((t, i) => {
        if (input.values[i]! > 0) plot.append(svg("line", { class: "given-stroke", x1: X(t).toFixed(1), x2: X(t).toFixed(1), y1: String(bottom), y2: Y(input.values[i]!).toFixed(1) }));
      });
    } else {
      const d = `M${X(0)},${bottom}` + example.times.map((t, i) => `L${X(t).toFixed(1)},${Y(input.values[i]!).toFixed(1)}`).join("") + `L${X(seconds)},${bottom}Z`;
      plot.append(svg("path", { class: "given-band", d }));
    }
  }
  let lo = Math.min(0, ...example.output);
  let hi = Math.max(...example.output);
  if (hi - lo < 1e-6) hi = lo + 1;
  const Y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
  const answer = svg("path", { class: "answer", d: example.times.map((t, i) => `${i ? "L" : "M"}${X(t).toFixed(1)},${Y(example.output[i]!).toFixed(1)}`).join("") });
  answer.style.stroke = colour;
  plot.append(answer);
  for (let s = 0; s <= seconds; s++) {
    const label = svg("text", { class: "tick", x: X(s).toFixed(1), y: String(H - 4), "text-anchor": s === 0 ? "start" : "middle" });
    label.textContent = `${s}s`;
    plot.append(label);
  }
  return plot;
}
