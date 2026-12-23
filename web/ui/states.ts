// An entity's states (docs/mockups/event-history.html): each a small state
// diagram, off and on as nodes, on called by the state's name and filled as
// far as it is on, and what turns it as an arrow each way, lit as it is
// taken. An arrow touched opens what it waits for, under the diagram. A state is a rack like any other, the library's `state` played by
// the scene's tap and hold, so what it gives links to a property, a motion's
// control or a link's amount; unlike others it stays when it moves nothing,
// as a thing's state is there to be asked.

import { FASTEST, LONGEST } from "../../src/library/index.ts";
import { isBehaviour, type BehaviourUse, type EntityDefinition } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { freshRack, useOf, type Defaults } from "./links.ts";
import { isState, tidied } from "./motion-links.ts";
import { counted, numberControl } from "./number.ts";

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
const NAMES = ["excited", "bright", "sleepy", "lively"];

/** The states of `definition`, by name. */
export const statesOf = (definition: EntityDefinition): [string, BehaviourUse][] =>
  Object.entries(definition.racks ?? {}).filter((entry): entry is [string, BehaviourUse] => isBehaviour(entry[1]) && isState(entry[1]));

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
/** `definition` with a state more, looking back `within` seconds; undefined where it has nothing to be on, or the scene no tap or hold. */
export function withState(definition: EntityDefinition, racks: readonly string[], within: number, defaults: Defaults): (Edit & { rack: string }) | undefined {
  const on = Object.keys(definition.components ?? {})[0];
  const played = useOf({ kind: "motion", motion: "state" }, defaults);
  if (on === undefined || played === undefined) return undefined;
  const rack = freshRack(definition, NAMES.find((name) => !Object.hasOwn(definition.racks ?? {}, name)) ?? "state");
  return { definition: { ...definition, racks: { ...definition.racks, [rack]: { ...played, on, knobs: { within }, moves: [] } } }, racks: [...racks, rack], rack };
}
/** `definition` without the state `rack`, and without what it had a say in. */
export function withoutState(definition: EntityDefinition, racks: readonly string[], rack: string): Edit {
  const { [rack]: _, ...others } = definition.racks ?? {};
  return tidied(definition, { ...definition, racks: others }, racks.filter((one) => one !== rack));
}

export interface StatesHooks {
  readonly definition: () => EntityDefinition;
  /** Set the state `rack` as `use`. */
  readonly set: (rack: string, use: BehaviourUse) => void;
  readonly add: () => void;
  readonly remove: (rack: string) => void;
  /** Call it `name`; a refusal says why. */
  readonly rename: (rack: string, name: string) => string | undefined;
  readonly arm: (rack: string) => void;
  readonly armed: (rack: string) => boolean;
  /** How far on it is now, and whether it is on. */
  readonly now: (rack: string) => { readonly amount: number; readonly on: boolean };
}
export interface States {
  /** The cards, drawn afresh. */
  render(): HTMLElement;
  /** How far on each is now, if they show. */
  draw(): void;
}

export function createStates(hooks: StatesHooks): States {
  const element = el("div", "states");
  let shown: { readonly rack: string; readonly card: HTMLElement; readonly bar: HTMLElement; readonly arrows: Readonly<Record<"on" | "off", HTMLElement>>; was: boolean | undefined }[] = [];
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
  const cardOf = ([rack, use]: [string, BehaviourUse]): HTMLElement => {
    const name = el("input", "state-name");
    Object.assign(name, { type: "text", value: rack, autocomplete: "off", spellcheck: false, maxLength: 24 });
    name.setAttribute("aria-label", "State's name");
    name.addEventListener("keydown", (e) => e.key === "Enter" && name.blur());
    name.addEventListener("change", () => {
      if (hooks.rename(rack, name.value.trim()) !== undefined) name.value = rack;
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
    card.append(el("div", "state-diagram", el("div", "state-node", "off"), el("div", "state-arrows", arrows.on, arrows.off), el("div", "state-node named", bar, name), el("div", "state-tools", link, bin)), rows.on, rows.off);
    shown.push({ rack, card, bar, arrows, was: undefined });
    return card;
  };
  return {
    render() {
      shown = [];
      opens = [];
      const add = el("button", "focus-chip small", "＋ State");
      add.type = "button";
      add.addEventListener("click", hooks.add);
      element.replaceChildren(...statesOf(hooks.definition()).map(cardOf), add);
      return element;
    },
    draw() {
      if (!element.isConnected || element.offsetParent === null) return;
      for (const state of shown) {
        const { rack, card, bar, arrows } = state;
        const { amount, on } = hooks.now(rack);
        card.classList.toggle("on", on);
        // The arrow just taken lights, and fades.
        if (state.was !== undefined && state.was !== on) {
          const [taken, other] = on ? [arrows.on, arrows.off] : [arrows.off, arrows.on];
          other.classList.remove("taken");
          taken.classList.add("taken");
          taken.addEventListener("animationend", () => taken.classList.remove("taken"), { once: true });
        }
        state.was = on;
        bar.style.width = `${Math.min(Math.max(amount, 0), 1) * 100}%`;
      }
    },
  };
}
