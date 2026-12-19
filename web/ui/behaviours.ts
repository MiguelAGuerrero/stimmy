// Behaviours in the Inspector (docs/mockups/inspector-behaviours.html): a
// library expression added to one of an entity's components, like a
// component in Unity's stack. Each is a card under its component:
//
//   closed   what drives it → what it moves, a trace of its last seconds, on/off
//   opened   what drives it   a sentence with its picks and its numbers
//            how it works     a phase diagram: the expression run alone on an
//                             example of what drives it (the engine is pure, so
//                             it is the same calculation), what comes in and
//                             what it answers
//            what it moves    each target with how far; ✕ takes one off, and
//                             "+ also move…" adds one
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
  type BehaviourMove, type BehaviourUse, type EntityDefinition, type ExpressionDefinition, type Json, type LiveEntity, type Registry, type Shape,
} from "../../src/scene/index.ts";
import { defaultDepth, knobPages, type Knob } from "./entity-graph.ts";
import { el } from "./dom.ts";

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
  return knobPages(live, registry).filter((page) => isWithin(live.definition, component, page.component)).flatMap((page) => page.knobs);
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
  if (expression === undefined) throw new Error(`no expression is called "${use.behaviour}"`);
  const ports = Object.entries(expression.inputs);
  const ranges = Object.fromEntries(ports.map(([port, input]) => {
    const source = sources.find((s) => s.ref === use.in?.[port]);
    const shape = inputShape(input);
    return [port, { shape, min: source?.min ?? 0, max: source?.max ?? 1 }];
  }));
  const nodes = buildNodes({ behaviour: { expression: use.behaviour, in: Object.fromEntries(ports.map(([port]) => [port, `given.${port}`])), ...(use.knobs === undefined ? {} : { knobs: use.knobs }) } }, registry);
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
  /** Bring this card into view once the entity is rebuilt. */
  readonly show: (name: string) => void;
}

/** One behaviour's card; `update` keeps its trace live. */
export function behaviourCard(name: string, use: BehaviourUse, context: BehaviourContext): { element: HTMLElement; update: (live: LiveEntity) => void } {
  const { live, registry } = context;
  const expression = registry.expressions?.[use.behaviour] as ExpressionDefinition | undefined;
  const sources = sourcesOf(live, registry);
  const targets = targetsOf(live, registry, use.on);
  const labelOfRef = (ref: string) => sources.find((s) => s.ref === ref)?.label ?? ref;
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

  // Closed: what drives it → what it moves, a trace, on/off.
  const drives = Object.keys(expression?.inputs ?? {}).length === 0
    ? "on its own clock"
    : Object.keys(expression!.inputs).map((port) => (use.in?.[port] === undefined ? `${port}: nothing` : labelOfRef(String(use.in[port])))).join(", ");
  const moved = targets.filter((knob) => moves(use, knob)).map((knob) => `${knob.component} ${knob.label}`);
  const what = el("span", "what", el("b", "", name), el("small", "", `${expression?.label ?? use.behaviour} · ${drives} → ${moved.join(", ") || "nothing"}`));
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
  const summary = el("summary", "", what, trace, toggle);
  summary.dataset.key = `behaviour:${name}`;
  card.append(summary, status);
  if (!running) card.classList.add("off");

  // Its inside is built when it is first opened: by a tap on it or on a tag.
  let filled = false;
  const fill = () => {
    if (filled) return;
    filled = true;
    // What drives it: a sentence with its picks, then its numbers.
    const driving = el("div", "behaviour-sec", el("h5", "", "What drives it"));
    if (expression === undefined || Object.keys(expression.inputs).length === 0) driving.append(el("p", "sent", "Nothing: it runs on its own clock."));
    for (const port of Object.keys(expression?.inputs ?? {})) {
      const pick = el("select", "pick");
      pick.setAttribute("aria-label", `${name} ${port} from`);
      pick.append(new Option("nothing", ""));
      for (const group of ["parameter", "property"] as const) {
        const options = sources.filter((s) => s.group === group);
        if (options.length === 0) continue;
        const optgroup = el("optgroup", "");
        optgroup.label = group === "parameter" ? "its parameters" : "its properties";
        for (const s of options) optgroup.append(new Option(s.label, s.ref, false, use.in?.[port] === s.ref));
        pick.append(optgroup);
      }
      pick.addEventListener("change", () => {
        const into: Record<string, string | number> = { ...(use.in ?? {}) };
        if (pick.value === "") delete into[port];
        else into[port] = pick.value;
        set({ ...use, in: into });
      });
      driving.append(el("p", "sent", `${port} ← `, pick));
    }
    for (const [key, knob] of Object.entries(expression?.knobs ?? {})) {
      const value = (use.knobs?.[key] ?? knob.default) as Json;
      const label = el("label", "knob-field", el("span", "", key));
      if (knob.about !== undefined) label.title = knob.about;
      if (typeof value === "string" && Object.hasOwn(CURVES, value)) {
        const select = el("select", "pick");
        select.setAttribute("aria-label", `${name} ${key}`);
        for (const curve of Object.keys(CURVES)) select.append(new Option(curve, curve, false, curve === value));
        select.addEventListener("change", () => set({ ...use, knobs: { ...(use.knobs ?? {}), [key]: select.value as Curve } }));
        label.append(select);
      } else if (typeof value === "number") {
        const input = el("input", "field");
        Object.assign(input, { type: "number", step: "any", inputMode: "decimal", value: String(value) });
        input.setAttribute("aria-label", `${name} ${key}`);
        input.addEventListener("change", () => {
          const v = input.valueAsNumber;
          if (!Number.isFinite(v) || (knob.min !== undefined && v < knob.min)) {
            input.value = String(value);
            status.textContent = `${key}: ${knob.min === undefined ? "not a number" : `at least ${knob.min}`}`;
            return;
          }
          set({ ...use, knobs: { ...(use.knobs ?? {}), [key]: v } });
        });
        label.append(input);
      } else continue;
      driving.append(label);
    }
    card.append(driving);

    // How it works: the expression alone, on an example.
    const working = el("div", "behaviour-sec", el("h5", "", "How it works"));
    try {
      working.append(diagram(runBehaviour(use, registry, sources), context.colour(name)));
      working.append(el("p", "hint", Object.keys(expression?.inputs ?? {}).length === 0 ? "What it gives over a few seconds." : "An example of what drives it (the band), and what it gives (the line)."));
    } catch (error) {
      working.append(el("p", "hint", error instanceof Error ? error.message : String(error)));
    }
    card.append(working);

    // What it moves.
    const moving = el("div", "behaviour-sec", el("h5", "", "What it moves"));
    use.moves.forEach((move, i) => {
      const knob = targets.find((k) => (k.channels ?? [k.property]).includes(move.to));
      // A colour's three mixes show as one target, at its first channel.
      if (knob?.channels !== undefined && knob.channels[0] !== move.to) return;
      const label = knob === undefined ? move.to : `${knob.component} ${knob.label}`;
      const row = el("div", "target", el("span", "", label), el("span", "arrow", "→"));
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
        const input = el("input", "field");
        Object.assign(input, { type: "number", step: "any", inputMode: "decimal", value: String(move.scale ?? 1) });
        input.setAttribute("aria-label", `${name} moves ${label} by`);
        input.addEventListener("change", () => {
          if (!Number.isFinite(input.valueAsNumber)) return;
          set({ ...use, moves: use.moves.map((m, j) => (j === i ? { ...m, scale: input.valueAsNumber } : m)) });
        });
        row.append(input);
      }
      const remove = el("button", "rm", "✕");
      remove.type = "button";
      remove.setAttribute("aria-label", `${name}: stop moving ${label}`);
      remove.addEventListener("click", () => {
        const gone = new Set(knob?.channels ?? [move.to]);
        set({ ...use, moves: use.moves.filter((m) => !gone.has(m.to)) });
      });
      row.append(remove);
      moving.append(row);
    });
    const others = targets.filter((knob) => !moves(use, knob));
    if (others.length > 0) {
      const also = el("select", "pick also");
      also.setAttribute("aria-label", `${name}: also move`);
      also.append(new Option("+ also move…", ""));
      for (const knob of others) also.append(new Option(`${knob.component} ${knob.label}`, knob.property));
      also.addEventListener("change", () => {
        const knob = others.find((k) => k.property === also.value);
        if (knob !== undefined) set({ ...use, moves: [...use.moves, ...movesFor(knob)] });
      });
      moving.append(also);
    }
    card.append(moving);

    const remove = el("button", "reset", "Remove");
    remove.type = "button";
    remove.setAttribute("aria-label", `remove ${name}`);
    remove.addEventListener("click", () => commit(withBehaviour(live.definition, name, undefined), live.racks.filter((r) => r !== name)));
    card.append(el("div", "behaviour-foot", el("span", "hint", `from the library: ${expression?.label ?? use.behaviour}${expression === undefined ? "" : ` — ${expression.about}`}`), remove));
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
    if (!now.racks.includes(name)) return;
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

/** "+ Add behaviour to <component>": the library, what drives it, what it moves. */
export function addBehaviour(component: string, context: BehaviourContext): HTMLElement {
  const { live, registry } = context;
  const box = el("details", "add-behaviour");
  box.dataset.add = component;
  const summary = el("summary", "add", `+ Add behaviour to ${component}`);
  summary.dataset.key = `add:${component}`;
  box.append(summary);
  box.open = context.isOpen(`+${component}`);
  box.addEventListener("toggle", () => context.setOpen(`+${component}`, box.open));

  const library = Object.entries(registry.expressions ?? {}) as [string, ExpressionDefinition][];
  const sources = sourcesOf(live, registry);
  const targets = targetsOf(live, registry, component);
  let picked: string | undefined;
  const into: Record<string, string> = {};
  const moving = new Set<string>();
  const body = el("div", "add-body");
  const status = el("p", "behaviour-status");
  status.setAttribute("role", "status");
  const draw = () => {
    body.replaceChildren();
    body.append(el("p", "hint", "From the library. Each says what it needs; you pick what drives it."));
    const list = el("div", "chips");
    for (const [key, expression] of library) {
      const chip = el("button", picked === key ? "chip lib on" : "chip lib", el("b", "", expression.label ?? key), el("small", "", expression.about));
      chip.type = "button";
      chip.setAttribute("aria-pressed", String(picked === key));
      chip.addEventListener("click", () => {
        picked = key;
        for (const port of Object.keys(into)) delete into[port];
        draw();
      });
      list.append(chip);
    }
    body.append(list);
    if (picked === undefined) return;
    const expression = registry.expressions![picked]!;
    body.append(el("h5", "", "What drives it"));
    const ports = Object.keys(expression.inputs);
    if (ports.length === 0) body.append(el("p", "sent", "Nothing: its own clock."));
    for (const port of ports) {
      const chips = el("div", "chips");
      for (const s of sources) {
        const chip = el("button", `chip ${s.group}${into[port] === s.ref ? " on" : ""}`, s.label);
        chip.type = "button";
        chip.setAttribute("aria-pressed", String(into[port] === s.ref));
        chip.addEventListener("click", () => {
          into[port] = s.ref;
          draw();
        });
        chips.append(chip);
      }
      body.append(el("p", "sent", `${port} ←`), chips);
    }
    body.append(el("h5", "", "What it moves"));
    const chips = el("div", "chips");
    for (const knob of targets) {
      const on = moving.has(knob.property);
      const chip = el("button", on ? "chip on" : "chip", `${knob.component} ${knob.label}`);
      chip.type = "button";
      chip.setAttribute("aria-pressed", String(on));
      chip.addEventListener("click", () => {
        if (on) moving.delete(knob.property);
        else moving.add(knob.property);
        draw();
      });
      chips.append(chip);
    }
    body.append(chips);
    const ready = ports.every((port) => into[port] !== undefined) && moving.size > 0;
    const done = el("button", "done", `Add ${expression.label ?? picked} to ${component}`);
    done.type = "button";
    done.disabled = !ready;
    done.addEventListener("click", () => {
      const name = freshName(live.definition, picked!);
      const use: BehaviourUse = {
        behaviour: picked!,
        on: component,
        ...(ports.length === 0 ? {} : { in: { ...into } }),
        moves: targets.filter((knob) => moving.has(knob.property)).flatMap(movesFor),
      };
      context.setOpen(`+${component}`, false);
      context.setOpen(name, true);
      context.show(name);
      const refused = context.change(withBehaviour(live.definition, name, use), [...live.racks, name]);
      if (refused !== undefined) status.textContent = refused;
    });
    body.append(done, status);
  };
  draw();
  box.append(body);
  return box;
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
