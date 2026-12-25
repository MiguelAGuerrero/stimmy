// An entity's states: the diagram of its own (web/ui/state-chart.ts) and, under
// it, those made before there was one (docs/mockups/event-history.html), each a small state
// diagram, off and on as nodes, on called by the state's name and filled as
// far as it is on, and what turns it as an arrow each way, lit as it is
// taken. An arrow touched opens what it waits for, under the diagram. A state is a rack like any other, the library's `state` played by
// the scene's tap and hold, so what it gives links to a property, a motion's
// control or a link's amount; unlike others it stays when it moves nothing,
// as a thing's state is there to be asked.
//
// A state inside another motion (a swing's excited) is listed with them.
// Pressed, a state is a level of its own: its diagram, and what it turns on,
// each lit while the state is, each opening its motion (step 308).
//
// A state machine written in the entity's nodes (web/ui/machines.ts) is a card
// with all its states, the one it is in lit, each a level like the others: with
// what takes it on from there, and to which. The built-in scenes have charts;
// only Vigil, and copies kept from before, have these.
//
// States of another part, or of the whole entity, are a row that goes there.

import { FASTEST, LONGEST } from "../../src/library/index.ts";
import { chartsOf, isBehaviour, machineRef, statesInside, type BehaviourUse, type EntityDefinition, type Registry } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { expressionIcon, icon, type IconName } from "./icons.ts";
import { machineAt, machineKey, machinesIn, turnedOnIn, waysOut, type Machine } from "./machines.ts";
import { fedBy, isState, playedBy, portLabel, tidied } from "./motion-links.ts";
import { counted, numberControl } from "./number.ts";
import { CHART, stateColour, subjectOf, type StateChart } from "./state-chart.ts";
import { partLabel } from "./compose.ts";

/** Its card and its links (`.state-card` in web/index.html). */
export const STATE_COLOUR = "#e58cff";

/** One thing that turns a state: the knob it sets, what it is called, and its number, if it has one. */
interface Turn {
  readonly knob: string;
  readonly label: string;
  /** What it starts at. */
  readonly at: number;
  readonly number?: { readonly min: number; readonly max: number; readonly unit: string; readonly whole?: boolean };
  /** What its arrow says, at `at`. */
  readonly says: (at: string) => string;
}
export const TURNS_ON: readonly Turn[] = [
  { knob: "steady", label: "steady", at: 1, says: () => "steady" },
  { knob: "taps", label: "tap count", at: 4, number: { min: 1, max: 8, unit: "", whole: true }, says: (at) => (at === "1" ? "1 tap" : `${at} taps`) },
  { knob: "pace", label: "tap pace", at: 3, number: { min: 0.5, max: FASTEST, unit: "/s" }, says: (at) => `${at} taps/s` },
  { knob: "held", label: "hold length", at: 2, number: { min: 0.1, max: LONGEST, unit: "s" }, says: (at) => `hold ${at} s` },
];
export const TURNS_OFF: readonly Turn[] = [
  { knob: "quiet", label: "quiet for", at: 3, number: { min: 0.1, max: 8, unit: "s" }, says: (at) => `quiet ${at} s` },
  { knob: "again", label: "next tap", at: 1, says: () => "next tap" },
  { knob: "holding", label: "hold length", at: 2, number: { min: 0.1, max: LONGEST, unit: "s" }, says: (at) => `hold ${at} s` },
];
/** What a state's knobs are when it does not say: the library's. */
const DEFAULTS: Readonly<Record<string, number>> = { steady: 1, quiet: 3 };

/** The states of `definition`, by name. */
export const statesOf = (definition: EntityDefinition): [string, BehaviourUse][] =>
  Object.entries(definition.racks ?? {}).filter((entry): entry is [string, BehaviourUse] => isBehaviour(entry[1]) && isState(entry[1]));

/** A state of an entity, by the rack it is in: one of its own, or one inside another motion, which cannot be set here. */
export interface StateIn {
  readonly rack: string;
  readonly use: BehaviourUse;
  readonly name: string;
  /** Its states node, and the phase of it that is on. */
  readonly node: string;
  readonly phase: string;
  /** One inside another motion: what it is when it is off, and what turns it. */
  readonly inside?: { readonly from: string; readonly on: string; readonly off: string };
}
/** Every state of `definition`: its own, and those inside its other motions. */
export const statesIn = (definition: EntityDefinition, registry: Registry): StateIn[] =>
  Object.entries(definition.racks ?? {}).flatMap(([rack, use]): StateIn[] => {
    if (!isBehaviour(use)) return [];
    const expression = registry.expressions?.[use.behaviour];
    const state = expression?.state;
    if (state === undefined) return [];
    const at = { rack, use, node: `${rack}.${state.node}`, phase: state.phase };
    if (isState(use)) return [{ ...at, name: rack }];
    const worded = (text: string) => text.replace(/\$(\w+)/g, (_, knob: string) => String(use.knobs?.[knob] ?? expression!.knobs?.[knob]?.default ?? ""));
    return [{ ...at, name: state.phase, inside: { from: state.from, on: worded(state.on), off: worded(state.off) } }];
  });

/** Something a state turns on: a property it moves, or a motion it plays or changes. */
export interface Effect {
  /** The motion it is set in; none for a link written in the entity. */
  readonly rack?: string;
  readonly title: string;
  readonly says: string;
  /** How much of it, where that is one number. */
  readonly amount?: number;
}
/** What the state in `rack` turns on, in `definition`; `nameOf` says what a property is called, a colour's channels the same. */
export function turnedOnBy(definition: EntityDefinition, state: StateIn, registry: Registry, nameOf: (property: string) => string): Effect[] {
  const { rack, use, inside } = state;
  const names = (all: BehaviourUse) => [...new Set(all.moves.map((move) => nameOf(move.to)))];
  const own: Effect[] = inside !== undefined
    ? [{ rack, title: names(use).join(", ") || rack, says: `${rack} › ${registry.expressions?.[use.behaviour]?.label ?? use.behaviour}` }]
    : names(use).map((title) => {
      const moves = use.moves.filter((move) => nameOf(move.to) === title);
      return { rack, title, says: moves[0]!.blend === "mix" ? "goes toward a value" : "moves", ...(moves.length === 1 && moves[0]!.blend !== "mix" ? { amount: moves[0]!.scale ?? 1 } : {}) };
    });
  const from = (it: { readonly from: string }) => it.from.startsWith(`${rack}.`);
  const others = new Map<string, { says: string[]; amounts: (number | undefined)[] }>();
  for (const { rack: other, port, to } of playedBy(definition, rack)) {
    if (other === rack) continue;
    const it = definition.racks![other] as BehaviourUse;
    const found = others.get(other) ?? { says: [], amounts: [] };
    others.set(other, found);
    const say = (text: string, amount?: number) => {
      if (found.says.includes(text)) return;
      found.says.push(text);
      found.amounts.push(amount);
    };
    if (to !== undefined) say(`how far it moves ${nameOf(to)}`, it.moves.find((move) => move.to === to)?.by?.find(from)?.amount);
    if (port === undefined) continue;
    const label = portLabel(it.behaviour, port, registry);
    for (const add of fedBy(it, port)) {
      // What plays it whole has no amount of its own to say.
      if (from(add)) say(label, it.in?.[port] === add.from ? undefined : add.amount);
      else if (add.by?.some(from)) say(`how much plays its ${label}`, add.by.find(from)!.amount);
    }
  }
  return [...own, ...[...others].map(([other, { says, amounts }]): Effect => ({ rack: other, title: other, says: says.join(", "), ...(amounts.length === 1 && amounts[0] !== undefined ? { amount: amounts[0] } : {}) }))];
}

const knobOf = (use: BehaviourUse, knob: string): number => {
  const own = use.knobs?.[knob];
  return typeof own === "number" ? own : DEFAULTS[knob] ?? 0;
};
/** Which of `turns` turns `use`, and at what number. */
export function turnOf(use: BehaviourUse, turns: readonly Turn[]): { turn: Turn; at: number } {
  const turn = turns.find(({ knob }) => knobOf(use, knob) > 0) ?? turns[0]!;
  return { turn, at: knobOf(use, turn.knob) };
}
/** `use` turned by `turn` alone, of `turns`, at `at`. */
export const turnedBy = (use: BehaviourUse, turns: readonly Turn[], turn: Turn, at = turn.at): BehaviourUse => ({ ...use, knobs: { ...use.knobs, ...Object.fromEntries(turns.map(({ knob }) => [knob, knob === turn.knob ? at : 0])) } });

type Edit = { readonly definition: EntityDefinition; readonly racks: readonly string[] };
/** `definition` without the state `rack`, and without what it had a say in. */
export function withoutState(definition: EntityDefinition, racks: readonly string[], rack: string): Edit {
  const { [rack]: _, ...others } = definition.racks ?? {};
  return tidied(definition, { ...definition, racks: others }, racks.filter((one) => one !== rack));
}

/** What a state sends beyond its entity: a thing that appears, or an input of another. */
export interface Sent {
  readonly title: string;
  readonly says: string;
}
/** Where the cards are shown: the state gone into, if one is, how to go into one (or out), and to a motion it turns on. */
export interface StatesAt {
  readonly open?: string;
  /** What is chosen, whose states these are: a component or a group. */
  readonly scope?: string;
  readonly pick: (rack: string | undefined) => void;
  readonly motion: (rack: string) => void;
  /** To the states of another part, or of the whole entity (""). */
  readonly whose: (on: string) => void;
}
/** Whose states an entity has besides those of `on`: the whole's first, then each part's. */
export const elsewhere = (definition: EntityDefinition, on: string): string[] =>
  Object.keys(chartsOf(definition)).filter((one) => one !== on && statesInside(chartsOf(definition)[one]!).length > 0).sort((a, b) => Number(a !== "") - Number(b !== ""));

export interface StatesHooks {
  readonly registry: Registry;
  readonly definition: () => EntityDefinition;
  /** What the entity is called. */
  readonly called: () => string;
  /** The racks that run. */
  readonly racks: () => readonly string[];
  /** What a property is called. */
  readonly nameOf: (property: string) => string;
  readonly sends: (rack: string) => readonly Sent[];
  /** Set the state `rack` as `use`. */
  readonly set: (rack: string, use: BehaviourUse) => void;
  readonly remove: (rack: string) => void;
  /** Call it `name`; a refusal says why. */
  readonly rename: (rack: string, name: string) => string | undefined;
  readonly arm: (rack: string) => void;
  readonly armed: (rack: string) => boolean;
  /** Play the entity, a tap or a hold, from here: a touch on the scene chooses while editing. */
  readonly press: (down: boolean) => void;
  /** How far on it is now, and whether it is on. */
  readonly now: (state: StateIn) => { readonly amount: number; readonly on: boolean };
  /** Its states drawn as one diagram (web/ui/state-chart.ts), above the cards. */
  readonly chart: StateChart;
  /** The state the machine at `node` is in. */
  readonly phase: (node: string) => string | undefined;
}
export interface States {
  /** The cards, or the one gone into, drawn afresh. */
  render(at: StatesAt): HTMLElement;
  /** How far on each is now, if they show. */
  draw(): void;
}

export function createStates(hooks: StatesHooks): States {
  const element = el("div", "states");
  let at: StatesAt;
  let shown: { readonly state: StateIn; readonly card: HTMLElement; readonly bar: HTMLElement; readonly arrows: Readonly<Record<"on" | "off", HTMLElement>>; was: boolean | undefined }[] = [];
  let opens: (() => void)[] = [];
  /** The arrow open to change, as `rack word`. */
  let opened: string | undefined;
  const turnRow = (rack: string, use: BehaviourUse, word: "on" | "off", turns: readonly Turn[]): HTMLElement => {
    const { turn, at } = turnOf(use, turns);
    const pick = el("select", "pick");
    pick.setAttribute("aria-label", `${rack}: turned ${word} by`);
    for (const one of turns) pick.append(new Option(one.label, one.knob, false, one === turn));
    pick.addEventListener("change", () => hooks.set(rack, turnedBy(use, turns, turns.find(({ knob }) => knob === pick.value)!)));
    const row = el("div", "state-turn", el("span", "", word), pick);
    const { number } = turn;
    if (number === undefined) return row;
    row.append(numberControl({
      label: `${rack}: ${turn.label}`,
      key: `${rack}:${turn.knob}`,
      value: at,
      scale: counted({ min: number.min, max: number.max }, number.whole),
      home: turn.at,
      head: [el("span", "state-unit", number.unit)],
      set: (value, final) => {
        const kept = number.whole === true ? Math.round(value) : value;
        if (kept < number.min || kept > number.max) return `${number.min} to ${number.max}`;
        if (final) hooks.set(rack, turnedBy(use, turns, turn, kept));
        return undefined;
      },
    }).element);
    return row;
  };
  const diagram = (off: string, arrows: { readonly on: HTMLElement; readonly off: HTMLElement }, named: HTMLElement, ...tools: HTMLElement[]) =>
    el("div", "state-diagram", el("div", "state-node", off), el("div", "state-arrows", arrows.on, arrows.off), named, el("div", "state-tools", ...tools));
  /** What it turns on, in a line, and the way into it. */
  const opens_ = (state: StateIn, effects: readonly Effect[], sent: readonly Sent[]): HTMLElement => {
    const names = [...effects, ...sent].map(({ title }) => title);
    const it = el("button", "state-opens", el("span", "", names.length === 0 ? "turns on nothing yet" : `turns on ${names.join(", ")}`), icon("chev"));
    it.type = "button";
    it.setAttribute("aria-label", `${state.name}: ${it.textContent}`);
    it.addEventListener("click", () => at.pick(state.rack));
    return it;
  };
  const nodeOf = (state: StateIn, bar: HTMLElement): HTMLElement => {
    if (at.open !== undefined) return el("div", "state-node named", bar, el("span", "state-name", state.name));
    const it = el("button", "state-node named", bar, el("span", "state-name", state.name));
    it.type = "button";
    it.setAttribute("aria-label", `Open ${state.name}`);
    it.addEventListener("click", () => at.pick(state.rack));
    return it;
  };
  /** What it turns on, each lit while it is on. */
  const effectsOf = (state: { readonly name: string }, effects: readonly Effect[], sent: readonly Sent[]): HTMLElement => {
    const row = (kind: "button" | "div", face: IconName, title: string, says: string, ...end: Node[]) => el(kind, "state-effect", icon(face), el("span", "what", el("b", "", title), el("small", "", says)), ...end);
    const running = hooks.racks();
    const pad = el("button", "focus-chip small", "Tap here");
    pad.type = "button";
    let down = false;
    const press = (on: boolean) => () => {
      if (down !== on) hooks.press((down = on));
    };
    pad.addEventListener("pointerdown", press(true));
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) pad.addEventListener(end, press(false));
    pad.addEventListener("keydown", (e) => (e.key === " " || e.key === "Enter") && press(true)());
    pad.addEventListener("keyup", press(false));
    pad.addEventListener("contextmenu", (e) => e.preventDefault());
    const list = el("div", "state-effects", el("div", "state-while", el("h5", "", `While ${state.name}`), pad));
    for (const { rack, title, says, amount } of effects) {
      if (rack === undefined) {
        list.append(row("div", "link", title, says));
        continue;
      }
      const off = !running.includes(rack);
      const it = row("button", expressionIcon((hooks.definition().racks![rack] as BehaviourUse).behaviour), title, off ? `${says} (switched off)` : says, ...(amount === undefined ? [] : [el("span", "by", `${amount > 0 ? "+" : ""}${+amount.toFixed(2)}`)]), icon("chev")) as HTMLButtonElement;
      it.type = "button";
      it.classList.toggle("off", off);
      it.setAttribute("aria-label", `Open ${title}`);
      it.addEventListener("click", () => at.motion(rack));
      list.append(it);
    }
    for (const { title, says } of sent) list.append(row("div", "event", title, says));
    return list;
  };
  let machines: { readonly node: string; readonly card: HTMLElement; readonly open: string | undefined; readonly chips: ReadonlyMap<string, HTMLElement> }[] = [];
  /** A machine: its states, each the way into it; and of the one gone into, what takes it on and what it turns on. */
  const machineCard = (machine: Machine, open?: string): HTMLElement => {
    const { node, definition } = machine;
    const phaseButton = (phase: string, className: string, ...before: Node[]) => {
      const it = el("button", className, ...before, phase);
      it.type = "button";
      it.setAttribute("aria-label", `Open ${phase}`);
      it.addEventListener("click", () => at.pick(machineKey(node, phase)));
      return it;
    };
    const chips = new Map(Object.keys(definition.states).map((phase) => [phase, phaseButton(phase, "machine-state")]));
    if (open !== undefined) chips.get(open)!.setAttribute("aria-current", "true");
    const card = el("div", "state-card machine", el("h5", "", node), el("div", "machine-states", ...chips.values()));
    if (open !== undefined) {
      const ways = waysOut(machine, open).map(({ says, to }) => phaseButton(to, "machine-way", el("span", "", says), icon("chev")));
      if (ways.length > 0) card.append(el("div", "machine-ways", ...ways));
      card.append(effectsOf({ name: open }, turnedOnIn(hooks.definition(), machine, open, hooks.registry, hooks.nameOf), []));
    }
    machines.push({ node, card, open, chips });
    return card;
  };
  let others: { readonly on: string; readonly now: HTMLElement }[] = [];
  /** The way to the states of another part, or of the whole: whose they are, and the one it is in. */
  const wayTo = (on: string): HTMLElement => {
    const name = on === "" ? hooks.called() : partLabel(hooks.definition(), on);
    const now = el("b", "");
    const it = el("button", "state-elsewhere", el("span", "", `States of ${name}`), now, icon("chev"));
    it.type = "button";
    it.setAttribute("aria-label", `Go to the states of ${name}`);
    it.addEventListener("click", () => at.whose(on));
    others.push({ on, now });
    return it;
  };
  /** One inside another motion: read here, set in its motion. */
  const insideCard = (state: StateIn): HTMLElement => {
    const { on, off, from } = state.inside!;
    const bar = el("i", "");
    const arrow = (word: "on" | "off", text: string) => el("div", `state-arrow ${word}`, el("span", "", text));
    const arrows = { on: arrow("on", on), off: arrow("off", off) };
    const card = el("div", "state-card", el("h5", "", `In its motion “${state.rack}”`), diagram(from, arrows, nodeOf(state, bar)));
    shown.push({ state, card, bar, arrows, was: undefined });
    return card;
  };
  const cardOf = (state: StateIn): HTMLElement => {
    const [effects, sent] = [turnedOnBy(hooks.definition(), state, hooks.registry, hooks.nameOf), hooks.sends(state.rack)];
    const card = state.inside === undefined ? ownCard(state) : insideCard(state);
    card.append(at.open === undefined ? opens_(state, effects, sent) : effectsOf(state, effects, sent));
    return card;
  };
  const ownCard = (state: StateIn): HTMLElement => {
    const { rack, use } = state;
    const name = el("input", "state-name");
    Object.assign(name, { type: "text", value: rack, autocomplete: "off", spellcheck: false, maxLength: 24 });
    name.setAttribute("aria-label", "State's name");
    name.addEventListener("keydown", (e) => e.key === "Enter" && name.blur());
    name.addEventListener("change", () => {
      const called = name.value.trim();
      if (hooks.rename(rack, called) !== undefined) name.value = rack;
      else at.pick(called);
    });
    const bar = el("i", "");
    const link = el("button", "row-link", icon("link"));
    link.type = "button";
    link.setAttribute("aria-label", `Link ${rack}`);
    link.setAttribute("aria-pressed", String(hooks.armed(rack)));
    link.addEventListener("click", () => hooks.arm(rack));
    const bin = el("button", "state-bin", icon("trash"));
    bin.type = "button";
    bin.setAttribute("aria-label", `Remove ${rack}`);
    bin.addEventListener("click", () => hooks.remove(rack));
    const card = el("div", `state-card${hooks.armed(rack) ? " armed" : ""}`);
    const rows = { on: turnRow(rack, use, "on", TURNS_ON), off: turnRow(rack, use, "off", TURNS_OFF) };
    const arrow = (word: "on" | "off", turns: readonly Turn[]): HTMLElement => {
      const { turn, at } = turnOf(use, turns);
      const it = el("button", `state-arrow ${word}`, el("span", "", turn.says(String(+at.toFixed(1)))));
      it.type = "button";
      it.setAttribute("aria-label", `${rack} turns ${word}: ${it.textContent}`);
      it.addEventListener("click", () => {
        opened = opened === `${rack} ${word}` ? undefined : `${rack} ${word}`;
        for (const refresh of opens) refresh();
      });
      const refresh = () => {
        const open = opened === `${rack} ${word}`;
        it.setAttribute("aria-expanded", String(open));
        rows[word].hidden = !open;
      };
      opens.push(refresh);
      refresh();
      return it;
    };
    const arrows = { on: arrow("on", TURNS_ON), off: arrow("off", TURNS_OFF) };
    // Its name is changed where it is by itself; in the list, it is the way in.
    card.append(diagram("off", arrows, at.open === undefined ? nodeOf(state, bar) : el("div", "state-node named", bar, name), link, bin), rows.on, rows.off);
    shown.push({ state, card, bar, arrows, was: undefined });
    return card;
  };
  return {
    render(where) {
      at = where;
      shown = [];
      opens = [];
      machines = [];
      others = [];
      const within = at.open === undefined ? undefined : machineAt(hooks.definition(), at.open);
      if (within !== undefined) {
        element.classList.add("alone");
        element.replaceChildren(machineCard(within.machine, within.phase));
        return element;
      }
      const definition = hooks.definition();
      const all = statesIn(definition, hooks.registry);
      const older = machinesIn(definition);
      const subject = subjectOf(definition, at.scope, hooks.registry).on;
      const theirs = elsewhere(definition, subject);
      // Never "none yet" beside states that are there.
      const chart = hooks.chart.render({ ...at, none: theirs.length > 0 ? "No states of its own yet" : all.length + older.length > 0 ? "" : "No states yet" });
      // A state or an arrow of the diagram gone into: the diagram alone, with what it says.
      if (chart !== undefined && at.open?.startsWith(CHART) === true) {
        element.classList.add("alone");
        element.replaceChildren(chart);
        return element;
      }
      const one = all.find(({ rack }) => rack === at.open);
      element.classList.toggle("alone", one !== undefined);
      if (one !== undefined) {
        element.replaceChildren(cardOf(one));
        return element;
      }
      element.replaceChildren(...(chart === undefined ? [] : [chart]), ...older.map((machine) => machineCard(machine)), ...all.map(cardOf));
      // With none of its own, those there are come first.
      const ways = theirs.map(wayTo);
      if (statesInside(chartsOf(definition)[subject] ?? { states: {}, arrows: {} }).length === 0) element.prepend(...ways);
      else element.append(...ways);
      return element;
    },
    draw() {
      if (!element.isConnected || element.offsetParent === null) return;
      hooks.chart.draw();
      for (const { on, now } of others) {
        const chart = chartsOf(hooks.definition())[on];
        const phase = hooks.phase(machineRef(on));
        const state = phase === undefined ? undefined : chart?.states[phase];
        if (now.textContent === (state?.name ?? "")) continue;
        now.textContent = state?.name ?? "";
        if (state !== undefined) now.style.color = stateColour(chart!, phase!);
      }
      for (const { node, card, open, chips } of machines) {
        const now = hooks.phase(node);
        card.classList.toggle("on", open !== undefined && now === open);
        for (const [phase, chip] of chips) chip.classList.toggle("now", phase === now);
      }
      for (const one of shown) {
        const { state, card, bar, arrows } = one;
        const { amount, on } = hooks.now(state);
        card.classList.toggle("on", on);
        // The arrow just taken lights, and fades.
        if (one.was !== undefined && one.was !== on) {
          const [taken, other] = on ? [arrows.on, arrows.off] : [arrows.off, arrows.on];
          other.classList.remove("taken");
          taken.classList.add("taken");
          taken.addEventListener("animationend", () => taken.classList.remove("taken"), { once: true });
        }
        one.was = on;
        bar.style.width = `${Math.min(Math.max(amount, 0), 1) * 100}%`;
      }
    },
  };
}
