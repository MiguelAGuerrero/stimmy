// The Inspector: the selected entity as lanes, like MIDI tracks
// (docs/mockups/lanes.html), after Unity's Inspector, Unreal's Details panel
// and a DAW's track list.
//
//   filters     All, Moving (something links to it), Changed (written
//               otherwise than it started), and a search by name
//   Transform   the entity's own place, folded into one line until opened
//   folders     a component each, nested one after what it hangs off, with:
//     sections  Transform, Shape, Appearance, Sound (ui/lanes.ts), each
//               folded to a line of what it holds; rare properties under
//               Advanced
//     lanes     a property a row of 44 px: its name, a dot for each thing
//               that moves it, its value now, a trace of its last seconds and
//               its arm button. A tap opens it in place: its rest on a slider
//               between its ends, and each link a row with its amount, either
//               way of zero, and unlink
//     behaviours  a card each, shown only when opened from a link's name
//   Mappings, Responds to, Announces   folders at the foot
//
// Arm is the link button, as a track is armed to record: arm one lane or
// several (a folder's button arms the whole shape), then tap a driver in the
// tray, and one link moves them all (web/main.ts). A driver armed in the tray
// first works the other way round: a touch on a lane, or a folder, links it.
//
// It only builds the panel and reports changes; the page owns the values. A
// rebuild keeps the focused field, what is folded and open, and the scroll
// position, so an edit does not lose the editor's place (finding 28.1).

import { SHAPE_COLOURS, wordOf } from "../vocabulary.ts";
import { componentIcon, expressionIcon, icon, propertyIcon, shapeIcon, type IconName } from "./icons.ts";
import { componentProperties, PATH, pathName, isBehaviour, isMapping, lookOf, rangeOfShape, withProperty, type Registry } from "../../src/scene/index.ts";
import type { Property, Range } from "../../src/core/index.ts";
import type { EntityDefinition, LiveEntity, Position, Shape, TakenInput } from "../../src/scene/index.ts";
import { GROUP_COLOURS, type Modulation } from "./patch-graph.ts";
import { el } from "./dom.ts";
import { emptyView } from "./empty-view.ts";
import { counted, fallbackScale, inWords, numberControl, placeScale, type NumberControl } from "./number.ts";
import { amountSpan, linksOn, toMove, toSet, unlink, withAmount } from "./links.ts";
import { amountRows, type Picking, type RowLinks } from "./link-rows.ts";
import { behaviourCard, behavioursOn, type BehaviourContext } from "./behaviours.ts";
import { reveal } from "./shell.ts";
import { knobPages, type Knob } from "./entity-graph.ts";
import { addMapping, wordName, learn, learningFor, mappable, mappingCard, mappingsIn, sets, toggleTarget, withMapping, type MappingContext } from "./mappings.ts";
import { partLabel, pruned, removeLabel } from "./compose.ts";
import { addPanel, arrangementLine, arrangementPanel, type ComponentsContext } from "./components.ts";
import { changed, placeLine, planLanes, SECTION_LABELS, sectionLine, shows, Trace, type LaneFilter, type LanePlan } from "./lanes.ts";

/** A lane armed to be linked: one property, or a whole shape (no property: what the driver usually moves on it). */
export interface ArmTarget {
  readonly component: string;
  readonly property?: string;
  /** That property by itself, a channel of a colour not the colour (a row of the focus bar). */
  readonly alone?: true;
}

export interface InspectorHooks {
  /** What the editor calls the entity, and the entity it belongs to, if any. */
  readonly label: string;
  readonly parentLabel?: string;
  /** For a copy in a group: how many copies, and which is watched. Edits change every copy; moving one moves them all. */
  readonly group?: { readonly count: number; readonly watching: string };
  /** The inputs given by gesture, which get a pad in place of a slider. */
  readonly gestures: readonly string[];
  /** A slider's current value. */
  readonly inputValue: (input: string) => number;
  /** What an input is called: one sound's own, by the sound. */
  readonly inputLabel: (input: string) => string;
  readonly setInput: (input: string, value: number) => void;
  /** A pad pressed or let go, by `owner`: each finger and the keyboard hold separately. */
  readonly pad: (input: string, down: boolean, owner: string) => void;
  /** Whether anyone holds an input now: a pad, a key or a finger on the entity. */
  readonly held: (input: string) => boolean;
  /** The generators wired to an input, and whether each is on. */
  readonly generators: (input: string) => readonly { name: string; on: boolean }[];
  /** The links into its properties, with the group that brought each, and the groups in order. */
  readonly modulation: { readonly groups: readonly string[]; readonly links: readonly Modulation[] };
  /** The routes this entity starts, as sentences ("excited tap → spawn ring"); a spawn with its live count now ("2 / 4"). */
  readonly routes: readonly { readonly text: string; readonly live?: () => string }[];
  /** Keep a motion as one of the person's own, called so; a message if it could not be. */
  /** What the inputs of one of the person's own motions are played by at first (web/library.ts). */
  readonly takes: (expression: string) => Readonly<Record<string, Shape | TakenInput>> | undefined;
  readonly keepExpression: (rack: string, label: string) => string | undefined;
  /** The definition was edited: rebuild the entity from it. */
  readonly setDefinition: (definition: EntityDefinition) => void;
  /** The names the definition uses: its behaviours' motions and its components' kinds. */
  readonly registry: Registry;
  /** Rebuild the entity with this definition and these racks running; a message if it was refused. */
  readonly change: (definition: EntityDefinition, racks: readonly string[]) => string | undefined;
  /** What changes the amount of each link on a lane. */
  readonly lanesLinked: { readonly links: RowLinks; readonly picking: Picking };
  /** What plays each control of the behaviour `rack`, as rows link them. */
  readonly controls: (rack: string) => { readonly links: RowLinks; readonly picking: Picking };
  /** Take a component or an arrangement away, with what is nested in it and the links on it, and say so; a message if refused. */
  readonly remove?: (name: string) => string | undefined;
  /** The entity's definition as it is now, which a drag's edits have moved on from the one shown. */
  readonly definitionNow?: () => EntityDefinition;
  /** The definition the entity started with, for the reset button and the Changed filter. */
  readonly original: EntityDefinition;
  /** Put it back as `original` has it, and say so, with Undo. */
  readonly reset: () => void;
  /** The position was edited: move the entity there. */
  readonly setPosition: (position: Position) => void;
  /** Where the scene first placed the entity, for Reset. */
  readonly home: Position;
  /** How far the scene view reaches from its centre now, in px: a position's slider goes to its edges. */
  readonly extent: { readonly x: number; readonly y: number };
  /**
   * A driver armed in the tray (web/ui/tray.ts, docs/mockups/links.html): every
   * lane is a target, and a touch on one links it; a folder, the whole shape.
   * A message if refused.
   */
  readonly linking?: { readonly label: string; readonly link: (component: string, property?: string) => string | undefined };
  /** The lanes armed now, and arming or disarming them: a driver tapped in the tray then links them all (docs/mockups/lanes.html, 3 and 4). */
  readonly armed?: readonly ArmTarget[];
  /** The drivers to pick from, as a strip to put under the lane armed last (web/ui/tray.ts). */
  readonly strip?: (row: string) => HTMLElement;
  readonly arm?: (targets: readonly ArmTarget[]) => void;
  /** Say what an edit did along the scene's top, with Undo back to `before` if given (docs/mockups/links.html). */
  readonly announce?: (text: string, before?: { readonly definition: EntityDefinition; readonly racks: readonly string[] }) => void;
  /**
   * On a phone, a level at a time (ui/focus.ts): only the folder of `scope`,
   * the component chosen, or every one with none. The trail over it says
   * which. `moved` is told when a folder opens or closes.
   */
  readonly drill?: {
    readonly scope?: string;
    readonly moved: () => void;
  };
}

export interface Inspector {
  /** Show the values the entity has now. Call once a frame while it shows. */
  update(live: LiveEntity): void;
}

const decimals = (range: Range | undefined) => (range === undefined || range.max - range.min > 10 ? 1 : 3);

function format(value: number): string {
  const a = Math.abs(value);
  return a >= 100 ? value.toFixed(0) : a >= 10 ? value.toFixed(1) : value.toFixed(2);
}

/** An input's name with its shape's icon in the shape's colour (a parameter's dial for one of the entity's own); what it means is its title. */
function wordLabel(input: string, parameter: boolean, name = input): HTMLElement {
  const word = wordOf(input);
  const mark = icon(parameter ? "param" : shapeIcon(word?.shape));
  const label = el("span", "word", mark, el("span", "", name));
  if (!parameter && word !== undefined) mark.style.color = SHAPE_COLOURS[word.shape];
  return label;
}

/** A width or a height alone: here as it is kept, over the size (in pixels in the drawer, measures.ts). */
const TIMES_SIZE = /\.(stretch|tall)$/;

/** A small button that is only an icon, named for screen readers and as a tooltip. */
function iconButton(name: IconName, label: string, className = "icon-button"): HTMLButtonElement {
  const button = el("button", className, icon(name));
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.title = label;
  return button;
}

/** A search field: `filter` is told what was typed, in lower case, as it is typed. */
export function searchField(label: string, filter: (text: string) => void): HTMLElement {
  const input = el("input", "search");
  Object.assign(input, { type: "search", placeholder: label, autocomplete: "off", spellcheck: false });
  input.setAttribute("aria-label", label);
  input.addEventListener("input", () => filter(input.value.trim().toLowerCase()));
  const box = el("label", "search-box", icon("find"), input);
  return box;
}

/** What a link reads, shortened to the device or input it comes from. */
const device = (from: string) => from.split(".")[0]!;

/** The behaviour cards and mapping cards open, by entity: kept across rebuilds. */
const openCards = new Map<string, Set<string>>();
/** A behaviour card to bring into view once the Inspector is next built: one just added. */
let revealNext: string | undefined;
/** An arrangement just added, brought into view when the inspector is next drawn. */
let arrangementNext: string | undefined;
/** What is folded or opened, by entity and by what it is ("folder:disc", "section:disc:shape"): kept across rebuilds. */
const folds = new Map<string, boolean>();
/** The lanes opened, by entity. */
const openLanes = new Map<string, Set<string>>();
/** The filter and the search, for every entity: a person looking for what moves keeps looking as they go. */
let filter: LaneFilter = "all";
let search = "";
let searching = false;
/** Each lane's last few seconds, by entity and property, kept across rebuilds. */
const traces = new Map<string, Trace>();
/** A component to open and bring into view when the Inspector is next built: picked in the scene. */
let focusNext: { entity: string; component: string } | undefined;

/** Open the card of the behaviour `rack` of `entity` when the Inspector is next built, and bring it into view: a link just made, its Change. */
export function openBehaviour(entity: string, rack: string): void {
  if (!openCards.has(entity)) openCards.set(entity, new Set());
  openCards.get(entity)!.add(rack);
  revealNext = rack;
}

/** Open the folder of `component` of `entity` when the Inspector is next built, and bring it into view (pick). */
export function focusComponent(entity: string, component: string): void {
  focusNext = { entity, component };
}

/** A lane as built: what the filters read, and whether it shows now. */
interface Lane {
  readonly property: string;
  readonly label: string;
  readonly component: string;
  readonly moving: boolean;
  readonly changed: boolean;
  readonly element: HTMLElement;
  match: boolean;
  shown: boolean;
}

/** A section as built: its lanes, and how to show it folded or open. */
interface Section {
  readonly element: HTMLElement;
  readonly lanes: readonly Lane[];
  readonly advanced: readonly Lane[];
  readonly id: string;
  readonly open: () => boolean;
  /** Its Advanced fold, if it has one. */
  readonly fold?: HTMLElement;
}

/** A folder as built: a component, or one at the foot. */
interface Folder {
  readonly element: HTMLElement;
  readonly id: string;
  readonly sections: readonly Section[];
  readonly sub?: HTMLElement;
  readonly sectionsCount: number;
  /** One at the foot (Mappings, Responds to, Announces), or the entity's Transform: the filters set it aside. */
  readonly foot: boolean;
}

/** Fill `container` with the inspector for the entity `name`. */
export function renderInspector(container: HTMLElement, name: string, live: LiveEntity, hooks: InspectorHooks): Inspector {
  // Keep the editor's place across a rebuild of the same entity.
  const same = container.dataset.entity === name;
  container.dataset.entity = name;
  const active = document.activeElement;
  // Focus is found again by a stable key: a field's label, or a row's property (38.M2).
  const focused = active instanceof HTMLElement && container.contains(active) ? active.dataset.key ?? active.getAttribute("aria-label") : null;
  // The panel's body scrolls, not the container it fills.
  const scroller = container.closest<HTMLElement>(".body") ?? container;
  const scroll = same ? scroller.scrollTop : 0;

  const definition = live.definition;
  const updates: ((live: LiveEntity) => void)[] = [];
  container.replaceChildren();
  container.classList.remove("linking", "learning", "arming");
  delete container.dataset.level;
  const drill = hooks.drill;
  const phone = drill !== undefined;
  const isOpen = (id: string, otherwise: boolean) => folds.get(`${name}|${id}`) ?? otherwise;
  const setOpen = (id: string, on: boolean) => folds.set(`${name}|${id}`, on);
  if (!openLanes.has(name)) openLanes.set(name, new Set());
  const lanesOpen = openLanes.get(name)!;

  // Header: what it is, its name, and its components as icons; on a phone, the trail says it.
  const header = el("div", "inspector-head");
  const parts = el("small", "entity-parts");
  // One icon a kind, counted where there are several (a repeat makes many).
  const byKind = new Map<string, string[]>();
  for (const [component, use] of Object.entries(definition.components ?? {})) byKind.set(use.kind, [...(byKind.get(use.kind) ?? []), component]);
  for (const [kind, components] of byKind) {
    const part = el("span", "", icon(componentIcon(kind)), ...(components.length > 1 ? [`×${components.length}`] : []));
    part.title = components.length > 4 ? `${components.length} ${kind}s` : components.join(", ");
    parts.append(part);
  }
  if (hooks.parentLabel !== undefined) parts.append(el("span", "", `in ${hooks.parentLabel}`));
  if (hooks.group !== undefined) {
    const watching = el("span", "", `watching ${hooks.group.watching}`);
    watching.title = `${hooks.group.count} copies`;
    parts.append(watching);
  }
  header.append(el("span", "entity-glyph", icon("entity")), el("div", "", el("h3", "entity-name", hooks.label), parts));
  header.title = [lookOf(definition) ?? "no shape", ...(hooks.label === name ? [] : [`“${name}” in the scene`])].join(" · ");
  if (!phone) container.append(header);
  const debug = container.parentElement?.querySelector<HTMLElement>("#debugFold");
  if (debug) debug.hidden = false;

  // Learning a mapping: tap the properties it should change (docs/mockups/mappings.html, 3).
  const learnUse = (() => {
    const which = learningFor(name);
    const use = which === undefined ? undefined : definition.racks?.[which];
    return which !== undefined && use !== undefined && isMapping(use) ? { which, use } : undefined;
  })();
  if (learnUse !== undefined) {
    const done = el("button", "reset", "Done");
    done.type = "button";
    done.addEventListener("click", () => {
      learn(name, undefined);
      hooks.change(definition, live.racks);
    });
    const banner = el("div", "learn-banner", icon("learn"), el("span", "", "Map ", el("b", "", wordName(learnUse.use.map)), " to"), done);
    banner.setAttribute("role", "status");
    container.append(banner);
  }
  // Why an edit was refused, in words a phone shows (28.4).
  const status = el("p", "inspector-status");
  status.setAttribute("role", "status");
  container.append(status);

  const racks = definition.racks ?? {};
  const colour = (group: string) =>
    hooks.modulation.groups.includes(group) ? GROUP_COLOURS[hooks.modulation.groups.indexOf(group) % GROUP_COLOURS.length]! : "#8a8f98";
  const behaviourOf = (group: string) => (Object.hasOwn(racks, group) && isBehaviour(racks[group]!) ? group : undefined);
  if (!openCards.has(name)) openCards.set(name, new Set());
  const open = openCards.get(name)!;
  const mappingContext: MappingContext = {
    name, live, registry: hooks.registry, change: hooks.change, announce: hooks.announce,
    isOpen: (card) => open.has(card),
    setOpen: (card, on) => (on ? open.add(card) : open.delete(card)),
  };
  const learning = learningFor(name);
  const learned = learning === undefined ? undefined : definition.racks?.[learning];
  if (learning !== undefined && (learned === undefined || !isMapping(learned))) learn(name, undefined);
  const context: BehaviourContext = {
    live,
    registry: hooks.registry,
    colour,
    change: hooks.change,
    announce: hooks.announce,
    isOpen: (card) => open.has(card),
    setOpen: (card, on) => (on ? open.add(card) : open.delete(card)),
    show: (card) => (revealNext = card),
    keep: hooks.keepExpression,
    takes: hooks.takes,
    controls: hooks.controls,
  };

  // Every knob, a component's place included: a lane each (a colour one, by its first channel).
  const knobs = knobPages(live, hooks.registry, true).flatMap((page) => page.knobs);
  const knobOf = new Map<string, Knob>();
  for (const knob of knobs) for (const key of knob.channels ?? [knob.property]) knobOf.set(key, knob);
  const components = definition.components ?? {};
  const plan = planLanes(components, knobs, hooks.registry);
  // What the entity has outside any component (its own properties): a folder of their own.
  const loose = Object.keys(live.entity.patch.properties).filter((property) => !knobOf.has(property) && !Object.hasOwn(components, property.split(".")[0]!));

  const lanes: Lane[] = [];
  const sections: Section[] = [];
  const folders: Folder[] = [];
  /** Everything built that shows only once the filters have been applied. */
  const armed = hooks.armed ?? [];
  const isArmed = (target: ArmTarget) => armed.some((a) => a.component === target.component && a.property === target.property);
  const toggleArm = (target: ArmTarget) => {
    if (hooks.linking !== undefined) {
      const refused = hooks.linking.link(target.component, target.property);
      if (refused !== undefined) status.textContent = refused;
      return;
    }
    hooks.arm?.(isArmed(target) ? armed.filter((a) => !(a.component === target.component && a.property === target.property)) : [...armed, target]);
  };

  /** Open a behaviour's card and bring it into view, once its inside is built. */
  const showCard = (behaviour: string) => {
    const card = container.querySelector<HTMLDetailsElement>(`details.behaviour[data-behaviour="${CSS.escape(behaviour)}"]`);
    if (card === null) return;
    const folder = card.closest<HTMLElement>("section.folder");
    if (folder?.dataset.id !== undefined && !isOpen(folder.dataset.id, false)) {
      setOpen(folder.dataset.id, true);
      refresh();
    }
    // Drawn again before the next frame, as an edit may, it is another element.
    const shown = () => container.querySelector<HTMLElement>(`details.behaviour[data-behaviour="${CSS.escape(behaviour)}"]`);
    if (card.open) return void requestAnimationFrame(() => {
      const now = shown();
      if (now !== null) reveal(now);
    });
    card.addEventListener("toggle", () => requestAnimationFrame(() => reveal(card)), { once: true });
    card.open = true;
  };
  /** Open a folder at the foot (the Mappings, for a mapping's tag) and a card in it. */
  const showMapping = (mapping: string) => {
    mappingContext.setOpen(`map:${mapping}`, true);
    setOpen("foot:mappings", true);
    filter = "all";
    search = "";
    refresh();
    const card = container.querySelector<HTMLDetailsElement>(`details.mapping[data-mapping="${CSS.escape(mapping)}"]`);
    if (card !== null) {
      card.open = true;
      requestAnimationFrame(() => reveal(card));
    }
  };

  /** A chip for a mapping or a parameter that moves a lane: a mapping's opens its card, and held, moves by an amount again. */
  const tagFor = (link: Modulation, property: string) => {
    const amount = el("span", "amount");
    const mapped = Object.hasOwn(racks, link.group) && isMapping(racks[link.group]!) ? link.group : undefined;
    if (mapped === undefined) {
      const chip = el("span", "tag", icon("param"), el("span", "", device(link.from)), amount);
      chip.style.setProperty("--c", "var(--param)");
      chip.title = `${link.from} → ${property}, from ${link.group}` + (link.blend === "add" ? "" : link.blend === "mix" ? `, mixing toward ${format(link.toward!)}` : ", multiplying");
      return { chip, amount };
    }
    // A mapping sets the value: its tag is outlined, and a tap opens its card.
    const chip = el("span", "tag map-tag", icon("map"), el("span", "", wordName((racks[mapped] as { map: string }).map)), amount);
    chip.style.setProperty("--c", SHAPE_COLOURS[(racks[mapped] as { shape?: keyof typeof SHAPE_COLOURS }).shape ?? "level"]);
    chip.title = `${mapped} sets ${property}`;
    chip.setAttribute("role", "button");
    chip.tabIndex = 0;
    // Held still, it moves by an amount again: a link (web/ui/links.ts, `toMove`).
    const knob = knobOf.get(property);
    let held = false;
    if (knob !== undefined && knob.channels === undefined) {
      onHold(chip, () => {
        held = true;
        const before = { definition, racks: live.racks };
        const made = toMove(definition, live.racks, mapped, knob, (input) => wordOf(input)?.label ?? input);
        if (typeof made === "string") return hooks.announce?.(made);
        const refused = hooks.change(made.definition, made.racks);
        hooks.announce?.(refused ?? `${made.rack} now moves ${knob.label} by an amount`, refused === undefined ? before : undefined);
      });
    }
    chip.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (held) return void (held = false);
      showMapping(mapped);
    });
    return { chip, amount };
  };
  /** Where a mapping's link starts: its target's value at 0. */
  const offsetOf = (link: Modulation) => {
    const use = racks[link.group];
    return use !== undefined && isMapping(use) ? use.targets.find((t) => t.to === link.to)?.from ?? 0 : 0;
  };
  /** An edit to one property, into the definition: at once while a thumb is dragged, else once focus has moved on (Tab). */
  const commitProperty = (property: string, next: Property, final: boolean) => {
    const edited = withProperty(definition, property, next, hooks.registry);
    if (final) setTimeout(() => hooks.setDefinition(edited));
    else hooks.setDefinition(edited);
  };
  /** What a property of a component is, as its kind says: what it picks from, if it is one of a few things, and whether it is a count. */
  const kindOfProperty = (property: string) => {
    const component = Object.keys(definition.components ?? {}).find((name) => property.startsWith(`${name}.`) && !property.slice(name.length + 1).includes("."));
    return component === undefined ? undefined : componentProperties(definition.components![component]!, hooks.registry)[property.slice(component.length + 1)];
  };
  /**
   * A property's rest on a slider between its min and max, the ends fields of
   * their own (docs/mockups/inspector-drill.html). A rest typed past an end
   * takes the range with it. A property with no range gets fixed ends.
   */
  const propertyControl = (property: string, spec: Property, head: readonly (Node | string)[]): NumberControl => {
    const range = spec.range;
    const { choices, whole, section, type } = kindOfProperty(property) ?? {};
    const place = range === undefined && section === "transform" && type === "length";
    return numberControl({
      ...(choices === undefined ? {} : { choices }),
      label: property,
      key: `rest:${property}`,
      value: spec.rest,
      scale: place ? placeScale(spec.rest) : counted(range ?? fallbackScale(spec.rest, Math.min(0, spec.rest)), whole),
      head,
      ...(range === undefined ? {} : {
        setEnd: (end: "min" | "max", value: number) => {
          const edited = edit(spec, end, value);
          if (typeof edited === "string") return edited;
          commitProperty(property, edited, true);
          return undefined;
        },
      }),
      set: (value, final) => {
        if (!Number.isFinite(value)) return "not a number";
        const next = range !== undefined && (value < range.min || value > range.max)
          ? { ...spec, rest: value, range: { min: Math.min(range.min, value), max: Math.max(range.max, value) } }
          : { ...spec, rest: value };
        commitProperty(property, next, final);
        return undefined;
      },
    });
  };

  /** A behaviour's link on an opened lane: its name (a tap opens its card; held, it sets instead), its amount on a slider, and unlink. */
  const behaviourRow = (rack: string, knob: Knob, links: readonly Modulation[]): { element: HTMLElement; update: (now: LiveEntity) => void } | undefined => {
    const tag = linksOn(definition, live.racks, knob).find((t) => t.rack === rack);
    const use = racks[rack];
    if (tag === undefined || use === undefined || !isBehaviour(use)) return undefined;
    const named = el("button", "link-name", icon(expressionIcon(use.behaviour)), el("span", "", rack));
    named.type = "button";
    named.style.setProperty("--c", colour(rack));
    named.title = rack;
    let held = false;
    named.addEventListener("click", (event) => {
      event.preventDefault();
      if (held) return void (held = false);
      showCard(rack);
    });
    onHold(named, () => {
      held = true;
      const before = { definition, racks: live.racks };
      const made = toSet(definition, live.racks, rack, knob, (input) => wordOf(input)?.shape);
      if (typeof made === "string") return hooks.announce?.(made);
      const refused = hooks.change(made.definition, made.racks);
      hooks.announce?.(refused ?? `${rack} now sets ${knob.label}`, refused === undefined ? before : undefined);
    });
    // Either way of zero, out to twice the rest of a length, or its range (`amountSpan`); a colour's mix from 0 to 1.
    const span = tag.mixes ? 1 : amountSpan(knob, tag.amount);
    const control = numberControl({
      label: `${rack} on ${knob.label}`,
      key: `amount:${rack}:${knob.property}`,
      value: tag.amount,
      scale: tag.mixes ? { min: 0, max: 1 } : { min: -span, max: span },
      ...(tag.mixes ? {} : { zero: true, sign: true }),
      home: tag.amount,
      head: [named],
      set: (value) => hooks.change(withAmount(hooks.definitionNow?.() ?? definition, rack, knob, value), live.racks),
    });
    const remove = iconButton("unlink", `Unlink ${rack} from ${knob.label}`, "icon-button link-remove");
    remove.addEventListener("click", () => {
      const before = { definition: hooks.definitionNow?.() ?? definition, racks: live.racks };
      const left = unlink(before.definition, live.racks, rack, knob);
      const refused = hooks.change(left.definition, left.racks);
      hooks.announce?.(refused ?? `${rack} no longer moves ${knob.label}` + (left.racks.includes(rack) ? "" : `; ${rack} is gone`), refused === undefined ? before : undefined);
    });
    const wires = amountRows(knob.property, rack, `${rack} on ${knob.label}`, hooks.lanesLinked.links, hooks.lanesLinked.picking, true, (refused) => {
      if (refused !== undefined) hooks.announce?.(refused);
    });
    const row = el("div", "link-row", control.element, ...(wires === undefined ? [] : [wires.button]), remove, ...(wires === undefined || wires.rows.length === 0 ? [] : [el("div", "controls", ...wires.rows)]));
    return {
      element: row,
      // What it adds now, as a tick on its slider.
      update: (now) => control.setNow(links.length === 0 ? undefined : now.state.links[links[0]!.link]?.contribution ?? 0),
    };
  };

  /** A lane: a property, or a colour's three. */
  const buildLane = (property: string, knob: Knob | undefined, label: string, component: string): Lane => {
    const keys = knob?.channels ?? [property];
    const links = hooks.modulation.links.filter((link) => keys.includes(link.to));
    const groups = [...new Set(links.map((link) => link.group))];
    const element = el("div", "lane");
    element.dataset.property = property;
    const head = el("div", "lane-head");
    head.setAttribute("role", "button");
    head.tabIndex = 0;
    head.dataset.key = `lane:${property}`;
    const named = el("span", "lane-name", label);
    named.title = keys.join(", ");
    const dots = el("span", "dots", ...groups.map((group) => {
      const dot = el("i", "");
      dot.style.background = colour(group);
      dot.title = group;
      return dot;
    }));
    const colourLane = knob?.channels !== undefined;
    const value = el("span", colourLane ? "swatch" : "lane-value");
    const trace = el("canvas", groups.length === 0 ? "lane-trace still" : "lane-trace");
    trace.setAttribute("aria-hidden", "true");
    head.append(icon(colourLane ? "colour" : propertyIcon(property, knob?.type), "kind"), named, dots, value, trace);
    if (knob !== undefined) {
      const target = { component: knob.component, property };
      const arm = iconButton("link", `Link ${component} ${label}: arm it, then tap a driver`, "arm");
      arm.setAttribute("aria-pressed", String(isArmed(target)));
      arm.addEventListener("click", (event) => {
        event.stopPropagation();
        toggleArm(target);
      });
      head.append(arm);
      if (isArmed(target)) element.classList.add("armed");
    }
    const body = el("div", "lane-body");
    element.append(head, body);
    const lane: Lane = { property, label, component, moving: links.length > 0, // One put in since is new, not changed.
      changed: (component === "" || hooks.original.components?.[component] !== undefined || hooks.original.effects?.[component] !== undefined) && changed(definition, hooks.original, keys), element, match: true, shown: false };
    if (lane.changed) element.classList.add("changed");

    // Opened: its rest, then its links. Built when opened, so a folded lane costs a row.
    let bodyUpdates: ((now: LiveEntity) => void)[] = [];
    const fill = () => {
      bodyUpdates = [];
      body.replaceChildren();
      if (colourLane) {
        for (const channel of keys) {
          const control = propertyControl(channel, live.entity.patch.properties[channel]!, [el("em", "channel", channel.slice(channel.lastIndexOf(".") + 1))]);
          body.append(control.element);
          bodyUpdates.push((now) => control.setNow(now.state.values[channel]));
        }
      } else {
        const spec = live.entity.patch.properties[property]!;
        const control = propertyControl(property, spec, [el("span", "num-name", "rest")]);
        body.append(control.element);
        bodyUpdates.push((now) => control.setNow(now.state.values[property]));
      }
      for (const group of groups) {
        const of = links.filter((link) => link.group === group);
        const behaviour = behaviourOf(group);
        const row = behaviour !== undefined && knob !== undefined ? behaviourRow(behaviour, knob, of) : undefined;
        if (row !== undefined) {
          body.append(row.element);
          bodyUpdates.push(row.update);
          continue;
        }
        // A mapping or a parameter: its chip, and what it gives now.
        const first = of[0]!;
        const tag = tagFor(first, property);
        body.append(el("div", "link-row other", tag.chip));
        bodyUpdates.push((now) => {
          const c = now.state.links[first.link]?.contribution ?? 0;
          const most = Math.max(...of.map((link) => Math.abs(now.state.links[link.link]?.contribution ?? 0)));
          const text = colourLane
            ? first.blend === "set" ? `${Math.round(100 * Math.min(Math.max(now.state.nodes[first.group]?.output ?? 0, 0), 1))}%` : `${Math.round(100 * Math.min(most, 1))}%`
            : first.blend === "set" ? `= ${format(offsetOf(first) + c)}` : first.blend === "multiply" ? `×${format(1 + c)}` : first.blend === "mix" ? `→${format(first.toward!)} ${Math.round(100 * Math.min(Math.max(c, 0), 1))}%` : (c >= 0 ? "+" : "") + format(c);
          if (tag.amount.textContent !== text) tag.amount.textContent = text;
          tag.chip.classList.toggle("quiet", most < 1e-6);
        });
      }
    };
    const setLaneOpen = (on: boolean) => {
      element.classList.toggle("open", on);
      head.setAttribute("aria-expanded", String(on));
      body.hidden = !on;
      if (on) fill();
      else {
        body.replaceChildren();
        bodyUpdates = [];
      }
    };
    setLaneOpen(lanesOpen.has(property));
    const toggle = () => {
      const on = !lanesOpen.has(property);
      // On a phone, one open at a time: opening another folds this one.
      if (on && phone) {
        for (const other of lanesOpen) container.querySelector<HTMLElement>(`.lane[data-property="${CSS.escape(other)}"]`)?.dispatchEvent(new CustomEvent("fold"));
        lanesOpen.clear();
      }
      if (on) lanesOpen.add(property);
      else lanesOpen.delete(property);
      setLaneOpen(on);
      refresh();
    };
    element.addEventListener("fold", () => setLaneOpen(false));
    head.addEventListener("click", toggle);
    head.addEventListener("keydown", (event) => {
      if (event.target !== head || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      toggle();
    });

    // Each frame: its value, its trace, and an opened lane's controls.
    const range = live.entity.patch.properties[keys[0]!]?.range;
    const traced = keys.find((key) => links.some((link) => link.to === key)) ?? keys[0]!;
    const spec = live.entity.patch.properties[traced];
    const least = spec?.range !== undefined ? (spec.range.max - spec.range.min) * 0.02 : Math.max(Math.abs(spec?.rest ?? 1) * 0.04, 0.01);
    const traceKey = `${name}|${traced}`;
    if (!traces.has(traceKey)) traces.set(traceKey, new Trace());
    const history = traces.get(traceKey)!;
    const ink = groups.length === 0 ? "#5a6080" : colour(groups[0]!);
    let shownValue = "";
    let frame = 0;
    const { choices, whole } = kindOfProperty(property) ?? {};
    updates.push((now) => {
      if (lane.moving) history.push(now.state.values[traced] ?? 0);
      if (!lane.shown) return;
      if (colourLane) {
        const [l, c, h] = keys.map((key) => now.state.values[key] ?? 0);
        const css = `oklch(${l} ${c} ${h})`;
        if (css !== shownValue) value.style.background = shownValue = css;
      } else {
        const v = now.state.values[property];
        const text = v === undefined ? "" : choices === undefined ? v.toFixed(whole === true ? 0 : decimals(range)) : inWords(choices[Math.round(v)] ?? "");
        if (text !== shownValue) value.textContent = shownValue = text;
      }
      if (lane.moving && (frame++ & 1) === 0) drawTrace(trace, history, least, ink);
      for (const update of bodyUpdates) update(now);
    });
    lanes.push(lane);
    return lane;
  };

  /** A section of a folder: its head (a tap folds it; folded, one line of what it holds), its lanes, and its Advanced fold. */
  const buildSection = (id: string, label: string, planned: readonly LanePlan[], openFirst: (built: readonly Lane[]) => boolean, line: () => string): Section => {
    const element = el("div", "sec");
    element.dataset.id = id;
    const head = el("div", "sec-head", icon("down", "sec-chev"), el("span", "sec-name", label));
    const said = el("span", "sec-line");
    head.append(said);
    head.setAttribute("role", "button");
    head.tabIndex = 0;
    const body = el("div", "sec-body");
    element.append(head, body);
    const built = planned.map((p) => ({ plan: p, lane: buildLane(p.knob.property, p.knob, TIMES_SIZE.test(p.knob.property) && p.section === "shape" ? `${p.knob.label} ×` : p.knob.label, p.knob.component) }));
    // A rare property that moves or was changed is not rare here: it shows with the rest.
    const inline = built.filter((b) => !b.plan.advanced || b.lane.moving || b.lane.changed).map((b) => b.lane);
    const advanced = built.filter((b) => !inline.includes(b.lane)).map((b) => b.lane);
    for (const lane of inline) body.append(lane.element);
    let fold: HTMLElement | undefined;
    if (advanced.length > 0) {
      const foldHead = el("div", "adv-head", icon("down", "sec-chev"), el("span", "", `Advanced · ${advanced.map((l) => l.label).join(", ")}`));
      foldHead.setAttribute("role", "button");
      foldHead.tabIndex = 0;
      const foldBody = el("div", "adv-body", ...advanced.map((l) => l.element));
      fold = el("div", "adv", foldHead, foldBody);
      fold.dataset.id = `${id}:advanced`;
      const toggleFold = () => {
        setOpen(`${id}:advanced`, !isOpen(`${id}:advanced`, false));
        refresh();
      };
      foldHead.addEventListener("click", toggleFold);
      foldHead.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          toggleFold();
        }
      });
      body.append(fold);
    }
    const lanesBuilt = built.map((b) => b.lane);
    const first = openFirst(lanesBuilt);
    said.textContent = line();
    const toggle = () => {
      setOpen(id, !isOpen(id, first));
      refresh();
    };
    head.addEventListener("click", toggle);
    head.addEventListener("keydown", (event) => {
      if (event.target === head && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        toggle();
      }
    });
    const section: Section = { element, lanes: lanesBuilt, advanced, id, open: () => isOpen(id, first), ...(fold === undefined ? {} : { fold }) };
    sections.push(section);
    return section;
  };

  /** A folder: its head (a tap folds it), what it holds, and, for a component, its arm button. */
  const buildFolder = (id: string, iconName: IconName, label: string, openFirst: boolean, options: { depth?: number; arm?: ArmTarget; foot?: boolean; line?: string; title?: string } = {}) => {
    const element = el("section", options.foot === true ? "folder foot" : "folder");
    element.dataset.id = id;
    if (options.depth !== undefined && options.depth > 0) element.style.setProperty("--depth", String(options.depth));
    const head = el("div", "folder-head", icon("down", "sec-chev"), icon(iconName, "kind"), el("b", "", label));
    if (options.title !== undefined) head.title = options.title;
    head.setAttribute("role", "button");
    head.tabIndex = 0;
    const sub = el("small", "folder-sub", options.line ?? "");
    head.append(sub);
    const body = el("div", "folder-body");
    element.append(head, body);
    const toggle = () => {
      const on = !isOpen(id, openFirst);
      setOpen(id, on);
      // The component in view: the scene's outline rings it (web/main.ts).
      if (options.arm !== undefined && phone) {
        drill.moved();
      }
      refresh();
    };
    head.addEventListener("click", toggle);
    head.addEventListener("keydown", (event) => {
      if (event.target === head && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        toggle();
      }
    });
    return { element, head, body, sub, toggle, open: () => isOpen(id, openFirst) };
  };

  /** The bin at the end of a folder's head: takes `what` away (Undo brings it back). */
  const addBin = (head: HTMLElement, what: string, label: string) => {
    if (hooks.remove === undefined) return;
    const bin = iconButton("trash", label, "arm bin");
    bin.addEventListener("click", (event) => {
      event.stopPropagation();
      const refused = hooks.remove!(what);
      if (refused !== undefined) status.textContent = refused;
    });
    head.append(bin);
  };

  // Filters: all, what moves, what was changed; and a search by name.
  const bar = el("div", "lane-filters");
  const counts = { all: 0, moving: 0, changed: 0 };
  const filterButtons = new Map<LaneFilter, HTMLButtonElement>();
  for (const [which, label] of [["all", "All"], ["moving", "Moving"], ["changed", "Changed"]] as const) {
    const button = el("button", "filter", label, el("b", ""));
    button.type = "button";
    button.addEventListener("click", () => {
      filter = which;
      refresh();
    });
    filterButtons.set(which, button);
    bar.append(button);
  }
  bar.append(el("span", "grow"));
  // Add: the library of shapes, arrangements and compositions, opened and brought into view.
  let addFolder: HTMLElement | undefined;
  const addButton = el("button", "filter add-components", icon("add"), "Add");
  addButton.type = "button";
  addButton.title = "Add";
  addButton.addEventListener("click", () => {
    filter = "all";
    search = "";
    field.value = "";
    setOpen("arr:+", true);
    refresh();
    if (addFolder !== undefined) requestAnimationFrame(() => reveal(addFolder!));
  });
  // A scene's root holds effects, no shapes (docs/effects-plan.md).
  const holdsShapes = definition.effects === undefined;
  if (holdsShapes) bar.append(addButton);
  const find = iconButton("find", "Find a property", "icon-button find");
  const field = el("input", "lane-search");
  Object.assign(field, { type: "search", placeholder: "Find a property", autocomplete: "off", spellcheck: false, value: search });
  field.setAttribute("aria-label", "Find a property");
  field.dataset.key = "lane-search";
  field.hidden = !searching;
  find.addEventListener("click", () => {
    searching = !searching;
    field.hidden = !searching;
    if (searching) field.focus();
    else {
      search = "";
      field.value = "";
      refresh();
    }
  });
  field.addEventListener("input", () => {
    search = field.value.trim().toLowerCase();
    refresh();
  });
  field.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    // Escape ends the search, not the drawer it is in.
    event.stopPropagation();
    searching = false;
    search = "";
    field.value = "";
    field.hidden = true;
    refresh();
  });
  bar.append(find);
  container.append(bar, field);
  const list = el("div", "lanes");
  container.append(list);

  // The entity's Transform: where it is, in one line, closed until opened (Unity puts Transform first).
  {
    const from = live.parent === undefined ? "from the centre" : `from ${hooks.parentLabel ?? live.parent}`;
    const element = el("div", "sec top");
    element.dataset.id = "entity:transform";
    const said = el("span", "sec-line", `${placeLine(live.position)} · ${from}`);
    const head = el("div", "sec-head", icon("down", "sec-chev"), el("span", "sec-name", "Transform"), said);
    head.setAttribute("role", "button");
    head.tabIndex = 0;
    head.title = live.parent === undefined ? "px from the centre" : `px from ${hooks.parentLabel ?? live.parent}`;
    const body = el("div", "sec-body");
    element.append(head, body);
    // Position: x and y, each a number on a slider across the scene as it shows now, and reset.
    const place = el("div", "xy");
    let position = live.position;
    const axes = (["x", "y"] as const).map((axis) => {
      // The track reaches the scene's edges, and further if it is already past them; a field takes up to FARTHEST.
      const half = Math.max(Math.round(hooks.extent[axis]), 40);
      const control = numberControl({
        label: `position ${axis}`,
        key: `position:${axis}`,
        value: position[axis],
        scale: placeScale(position[axis], half),
        zero: true,
        sign: true,
        home: hooks.home[axis],
        head: [el("em", "num-axis", axis)],
        set: (value) => {
          if (Math.abs(value) > FARTHEST) return `keep it within ${FARTHEST} px`;
          position = { ...position, [axis]: Math.round(value * 10) / 10 };
          hooks.setPosition(position);
          said.textContent = `${placeLine(position)} · ${from}`;
          return undefined;
        },
      });
      place.append(control.element);
      return control;
    });
    const home = iconButton("reset", "Reset position");
    home.addEventListener("click", () => {
      position = hooks.home;
      hooks.setPosition(position);
      axes[0]!.setValue?.(position.x);
      axes[1]!.setValue?.(position.y);
      said.textContent = `${placeLine(position)} · ${from}`;
    });
    place.append(home);
    body.append(place);
    const toggle = () => {
      setOpen("entity:transform", !isOpen("entity:transform", false));
      refresh();
    };
    head.addEventListener("click", toggle);
    head.addEventListener("keydown", (event) => {
      if (event.target === head && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        toggle();
      }
    });
    list.append(element);
    sections.push({ element, lanes: [], advanced: [], id: "entity:transform", open: () => isOpen("entity:transform", false) });
    folders.push({ element, id: "entity:transform", sections: [], sectionsCount: 0, foot: true });
  }

  // A folder a component, nested after the one it hangs off; each closed until touched.
  const focus = focusNext?.entity === name ? focusNext.component : undefined;
  if (focus !== undefined) {
    focusNext = undefined;
    // A component an arrangement made opens its arrangement's folder.
    // What is nested in it (a ring in a ring, what its copies hold) has a folder of its own.
    const own = components[focus]?.made;
    const made = own !== undefined && focus !== own && focus !== pathName(own) && plan.some((f) => f.component === focus) ? undefined : own;
    setOpen(made === undefined ? `folder:${focus}` : `arr:${made}`, true);
    // And is brought into view, as a component's folder is.
    if (made !== undefined) arrangementNext = made;
  }
  // What arrangements are edited with (web/ui/components.ts).
  const composing: ComponentsContext = {
    definition,
    registry: hooks.registry,
    change: (next) => {
      // What an edit takes away takes the links on it too.
      let left;
      try {
        left = pruned(next, live.racks, hooks.registry);
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
      return hooks.change(left.definition, left.racks);
    },
    announce: (text, before) => hooks.announce?.(text, before === undefined ? undefined : { definition: before, racks: live.racks }),
    reveal: (arrangement) => {
      setOpen(`arr:${arrangement}`, true);
      setOpen("arr:+", false);
      arrangementNext = arrangement;
    },
  };
  const values = live.state.values;
  /** Groups whose folder is their path's: one folder, where the path hangs, holding where it sits and what it makes. */
  const grouped = new Set<string>();
  plan.forEach((folderPlan) => {
    const { component, kind } = folderPlan;
    // A group's path is the group: its folder is named for the group, its place first, then its copies and what they hold.
    const made = components[component]?.made;
    const group = made !== undefined && (component === pathName(made) || component === made) ? made : undefined;
    const root = group === undefined ? undefined : definition.arrangements?.[group];
    const id = root !== undefined ? `arr:${group}` : `folder:${component}`;
    const target = { component };
    const built = root !== undefined
      ? buildFolder(id, "arrange", group!, false, { depth: folderPlan.depth, arm: target, line: arrangementLine(group!, root, definition), title: "A group: its path (where it sits, turned and scaled), its copies and what each holds" })
      : buildFolder(id, componentIcon(kind), partLabel(definition, component), false, { depth: folderPlan.depth, arm: target });
    if (root !== undefined) {
      grouped.add(group!);
      built.element.classList.add("arrangement-folder");
      built.element.dataset.arrangement = group!;
    }
    built.element.dataset.component = component;
    built.head.title = kind;
    // Its arm button: the whole shape, what a driver usually moves on it (as a touch on it in the scene).
    const arm = iconButton("link", root !== undefined ? `Link ${group}: tap a driver, then choose what it moves` : `Link ${component}: arm the whole shape, then tap a driver`, "arm");
    arm.setAttribute("aria-pressed", String(isArmed(target)));
    arm.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleArm(target);
    });
    const allLinks = hooks.modulation.links.filter((link) => link.to.startsWith(`${component}.`));
    const dots = el("span", "dots", ...[...new Set(allLinks.map((link) => link.group))].map((group) => {
      const dot = el("i", "");
      dot.style.background = colour(group);
      dot.title = group;
      return dot;
    }));
    built.head.append(dots, arm);
    // What an arrangement made is taken away on the arrangement's own folder.
    if (root !== undefined) addBin(built.head, group!, `Remove ${group}`);
    else if (components[component]?.made === undefined) addBin(built.head, component, removeLabel(definition, component));
    if (isArmed(target)) built.element.classList.add("armed");
    const built_sections = folderPlan.sections.map((sectionPlan) => {
      const sid = `section:${component}:${sectionPlan.section}`;
      // A group's place is its path's.
      const label = root !== undefined && kind === PATH && sectionPlan.section === "transform" ? "Path" : SECTION_LABELS[sectionPlan.section];
      // Closed until touched, its line saying what is in it (step 222).
      const openFirst = () => false;
      const line = sectionPlan.section === "transform"
        ? () => placeLine({ x: values[`${component}.x`] ?? 0, y: values[`${component}.y`] ?? 0, angle: values[`${component}.angle`] ?? 0, scale: values[`${component}.scale`] ?? 1 })
        : () => sectionLine(sectionPlan.lanes.map((l) => ({ label: l.knob.label, ...(l.knob.channels === undefined ? { value: values[l.knob.property] ?? l.knob.rest } : {}) })));
      const section = buildSection(sid, label, sectionPlan.lanes, openFirst, line);
      built.body.append(section.element);
      return section;
    });
    // Its behaviours' cards, shown only when opened from a link's name.
    for (const [behaviour, use] of behavioursOn(definition, component)) {
      const card = behaviourCard(behaviour, use, context);
      built.body.append(card.element);
      updates.push(card.update);
    }
    if (root !== undefined) built.body.append(arrangementPanel(group!, root, composing));
    list.append(built.element);
    folders.push({ element: built.element, id, sections: built_sections, ...(root !== undefined ? {} : { sub: built.sub }), sectionsCount: built_sections.length, foot: false });
  });
  // Its arrangements, a folder each (those with a path already, as the path's folder), then the library to add from (web/ui/components.ts).
  for (const [arrangement, root] of Object.entries(definition.arrangements ?? {})) {
    if (grouped.has(arrangement)) continue;
    const id = `arr:${arrangement}`;
    const built = buildFolder(id, "arrange", arrangement, false, { line: arrangementLine(arrangement, root, definition) });
    built.element.classList.add("arrangement-folder");
    built.element.dataset.arrangement = arrangement;
    addBin(built.head, arrangement, `Remove ${arrangement}`);
    // The behaviours on what it made: its shapes have no folder of their own.
    for (const [made, use] of Object.entries(components)) {
      if (use.made !== arrangement) continue;
      for (const [behaviour, moves] of behavioursOn(definition, made)) {
        const card = behaviourCard(behaviour, moves, context);
        built.body.append(card.element);
        updates.push(card.update);
      }
    }
    built.body.append(arrangementPanel(arrangement, root, composing));
    list.append(built.element);
    folders.push({ element: built.element, id, sections: [], sectionsCount: 0, foot: true });
  }
  if (holdsShapes) {
    const built = buildFolder("arr:+", "add", "Add from the library", false, { line: "shapes, arrangements" });
    built.element.classList.add("arrangement-folder");
    built.body.append(addPanel(composing));
    addFolder = built.element;
    list.append(built.element);
    folders.push({ element: built.element, id: "arr:+", sections: [], sectionsCount: 0, foot: true });
  }
  if (loose.length > 0) {
    const built = buildFolder("folder:", "param", definition.effects !== undefined ? "effects" : Object.keys(components).length === 0 ? "properties" : "its own", false);
    const section = el("div", "sec");
    const body = el("div", "sec-body");
    section.append(body);
    const own = loose.map((property) => {
      const lane = buildLane(property, undefined, property, "");
      body.append(lane.element);
      return lane;
    });
    // What plays its effects, as a component's are with it.
    for (const effect of Object.keys(definition.effects ?? {})) for (const [behaviour, use] of behavioursOn(definition, effect)) {
      const card = behaviourCard(behaviour, use, context);
      built.body.append(card.element);
      updates.push(card.update);
    }
    built.body.append(section);
    list.append(built.element);
    const sec: Section = { element: section, lanes: own, advanced: [], id: "section:", open: () => true };
    sections.push(sec);
    folders.push({ element: built.element, id: "folder:", sections: [sec], sub: built.sub, sectionsCount: 1, foot: false });
  }

  // At the foot: its mappings, its inputs, its events, each a folder.
  const mappings = mappingsIn(definition);
  {
    const built = buildFolder("foot:mappings", "map", "Mappings", false, { foot: true, line: `${mappings.length} mapping${mappings.length === 1 ? "" : "s"}` });
    for (const [mapping, use] of mappings) {
      const card = mappingCard(mapping, use, mappingContext);
      built.body.append(card.element);
      updates.push(card.update);
    }
    built.body.append(addMapping(mappingContext));
    list.append(built.element);
    folders.push({ element: built.element, id: "foot:mappings", sections: [], sectionsCount: 0, foot: true });
  }
  // What it hears: the scene's inputs its motions read, and what a template is given as it is spawned. Sliders, and pads for gestures.
  const parameters = live.entity.exposes.parameters ?? {};
  const inputs = live.hears.map((input): [string, Range] => [input, Object.hasOwn(parameters, input) ? parameters[input]! : rangeOfInput(input)]);
  {
    const built = buildFolder("foot:inputs", "param", "Responds to", false, { foot: true, line: inputs.map(([input]) => hooks.inputLabel(input)).join(" · ") || "none" });
    const pads = el("div", "pad-row");
    built.body.append(pads);
    for (const [input, range] of inputs) {
      const generators = hooks.generators(input);
      const wiring = () => `${hooks.generators(input).map((g) => `${g.name} ${g.on ? "on" : "off"}`).join(", ")}`;
      const wired = generators.length === 0 ? [] : [el("span", "wired", wiring())];
      // A sound turns itself on and off: the line follows it in place, without a rebuild.
      if (wired.length > 0) updates.push(() => {
        const text = wiring();
        if (wired[0]!.textContent !== text) wired[0]!.textContent = text;
      });
      if (hooks.gestures.includes(input)) {
        pads.append(el("div", "pad-cell", padFor(input, hooks, updates), ...wired));
        continue;
      }
      // A slider with its field: what it gives this entity while nothing else does.
      const control = numberControl({
        label: hooks.inputLabel(input),
        key: `input:${input}`,
        value: hooks.inputValue(input),
        scale: range,
        head: [wordLabel(input, Object.hasOwn(parameters, input), hooks.inputLabel(input))],
        set: (value) => {
          hooks.setInput(input, Math.min(Math.max(value, range.min), range.max));
          return undefined;
        },
      });
      built.body.append(control.element);
      if (wired.length > 0) built.body.append(el("p", "hint", ...wired));
    }
    if (pads.childElementCount === 0) pads.remove();
    list.append(built.element);
    folders.push({ element: built.element, id: "foot:inputs", sections: [], sectionsCount: 0, foot: true });
  }
  {
    const spawn = hooks.routes.find((route) => route.live !== undefined);
    const built = buildFolder("foot:events", "event", "Announces", false, { foot: true, line: hooks.routes.length === 0 ? "none" : hooks.routes[0]!.text.replace(/^.*→ /, "→ ") + (hooks.routes.length > 1 ? ` +${hooks.routes.length - 1}` : "") });
    if (hooks.routes.length === 0) built.body.append(el("p", "none", "none"));
    else built.body.append(el("ul", "routes", ...hooks.routes.map((route) => {
      const row = el("li", "", route.text);
      if (route.live !== undefined) {
        const count = el("span", "count");
        count.title = "Live now";
        row.append(" ", count);
        let shown = "";
        const read = route.live;
        updates.push(() => {
          const now = read();
          if (now !== shown) count.textContent = shown = now;
        });
      }
      return row;
    })));
    if (spawn !== undefined) {
      const line = built.sub.textContent ?? "";
      updates.push(() => {
        const text = `${line} · ${spawn.live!()} live`;
        if (built.sub.textContent !== text) built.sub.textContent = text;
      });
    }
    list.append(built.element);
    folders.push({ element: built.element, id: "foot:events", sections: [], sectionsCount: 0, foot: true });
  }

  if (definition !== hooks.original && drill?.scope === undefined) {
    const reset = el("button", "reset", icon("reset"), "Back to how it opened");
    reset.type = "button";
    reset.addEventListener("click", hooks.reset);
    container.append(reset);
  }

  // The filters' counts, once every lane is built.
  // On a phone, the chosen component's folder alone: what an arrangement made is in its arrangement's.
  const scoped = ((): HTMLElement | undefined => {
    if (drill?.scope === undefined) return undefined;
    const owner = components[drill.scope]?.made;
    return (folders.find((f) => f.element.dataset.component === drill.scope)
      ?? folders.find((f) => f.element.dataset.arrangement !== undefined && f.element.dataset.arrangement === (owner ?? drill.scope)))?.element;
  })();
  scoped?.classList.add("scoped");
  bar.classList.toggle("scoped", scoped !== undefined);
  for (const lane of lanes) {
    if (scoped !== undefined && !scoped.contains(lane.element)) continue;
    counts.all++;
    if (lane.moving) counts.moving++;
    if (lane.changed) counts.changed++;
  }
  for (const [which, button] of filterButtons) button.lastElementChild!.textContent = String(counts[which]);
  /** Said where the filter or the search lets nothing through. */
  const none = el("div", "none-pass");
  none.hidden = true;
  container.append(none);
  /** Fold, open and filter what was built, as the state says, and say which lanes show (only those draw their trace). */
  function refresh(): void {
    const active = filter !== "all" || search !== "";
    for (const [which, button] of filterButtons) button.setAttribute("aria-pressed", String(filter === which));
    for (const lane of lanes) lane.match = shows(lane, filter, search);
    for (const section of sections) {
      const open = active || section.open();
      section.element.classList.toggle("folded", !open);
      const body = section.element.querySelector<HTMLElement>(":scope > .sec-body");
      if (body) body.hidden = !open;
      const foldOpen = active || isOpen(`${section.id}:advanced`, false);
      if (section.fold !== undefined) {
        section.fold.classList.toggle("folded", !foldOpen);
        section.fold.querySelector<HTMLElement>(":scope > .adv-body")!.hidden = !foldOpen;
      }
      section.element.hidden = active && section.lanes.length > 0 ? !section.lanes.some((lane) => lane.match) : active && section.lanes.length === 0 ? true : false;
    }
    for (const folder of folders) {
      if (scoped !== undefined && folder.element !== scoped) {
        folder.element.hidden = true;
        for (const lane of folder.sections.flatMap((section) => section.lanes)) lane.shown = false;
        continue;
      }
      if (folder.foot) {
        folder.element.hidden = active && folder.element !== scoped;
        if (folder.sections.length === 0 && folder.element.matches("section.folder")) {
          const open = folder.element === scoped || isOpen(folder.id, false);
          folder.element.classList.toggle("folded", !open);
          folder.element.querySelector<HTMLElement>(":scope > .folder-body")!.hidden = !open;
        }
        continue;
      }
      const any = folder.sections.some((section) => !section.element.hidden);
      folder.element.hidden = active && !any;
      const open = active || folder.element === scoped || isOpen(folder.id, false);
      folder.element.classList.toggle("folded", !open);
      folder.element.querySelector<HTMLElement>(":scope > .folder-body")!.hidden = !open;
      if (folder.sub !== undefined) {
        const moving = folder.sections.reduce((n, s) => n + s.lanes.filter((l) => l.moving).length, 0);
        folder.sub.textContent = filter === "moving" ? `${moving} moving` : `${folder.sectionsCount} section${folder.sectionsCount === 1 ? "" : "s"}`;
      }
      for (const section of folder.sections) {
        const sectionOpen = !section.element.hidden && (active || section.open());
        for (const lane of section.lanes) {
          lane.element.hidden = active && !lane.match;
          const inFold = section.advanced.includes(lane);
          lane.shown = open && sectionOpen && !lane.element.hidden && (!inFold || active || isOpen(`${section.id}:advanced`, false));
        }
      }
    }
    none.hidden = !active || folders.some((folder) => !folder.foot && !folder.element.hidden);
    if (!none.hidden) none.replaceChildren(emptyView(search !== "" ? `No value named “${search}”` : filter === "moving" ? "Nothing moves here yet" : "Nothing changed yet", { label: "Show all", icon: "faders", run: () => {
      search = "";
      field.value = "";
      filterButtons.get("all")!.click();
    } }));
  }

  // A driver armed in the tray: every lane is a target, and a touch links it; a folder's head, the whole shape (docs/mockups/links.html, 5).
  const linking = hooks.linking;
  if (linking !== undefined) {
    container.classList.add("linking");
    const linkOn = (target: HTMLElement, component: string, property?: string) => {
      target.classList.add("link-target");
      target.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const refused = linking.link(component, property);
        if (refused !== undefined) status.textContent = refused;
      }, { capture: true });
    };
    for (const lane of container.querySelectorAll<HTMLElement>(".lane[data-property]")) {
      const knob = knobOf.get(lane.dataset.property!);
      if (knob !== undefined) linkOn(lane.querySelector(".lane-head")!, knob.component, lane.dataset.property!);
    }
    for (const folder of container.querySelectorAll<HTMLElement>("section.folder[data-component]")) linkOn(folder.querySelector(".folder-head")!, folder.dataset.component!);
  }
  if (armed.length > 0) {
    container.classList.add("arming");
    const { component, property } = armed.at(-1)!;
    const lane = property === undefined ? undefined : container.querySelector<HTMLElement>(`.lane[data-property="${CSS.escape(property)}"]`);
    const row = lane ?? container.querySelector<HTMLElement>(`section.folder[data-component="${CSS.escape(component)}"] > .folder-head`);
    if (hooks.strip !== undefined) row?.after(hooks.strip(property ?? component));
  }
  // Learning: every lane is outlined; a tap sets it, or stops setting it.
  if (learnUse !== undefined) {
    container.classList.add("learning");
    const mappableKnobs = mappable(live, hooks.registry);
    for (const lane of container.querySelectorAll<HTMLElement>(".lane[data-property]")) {
      const knob = mappableKnobs.find((k) => k.property === lane.dataset.property);
      if (knob === undefined) continue;
      lane.classList.add(sets(learnUse.use, knob) ? "learned" : "learnable");
      lane.querySelector(".lane-head")!.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const racksNow = live.racks.includes(learnUse.which) ? live.racks : [...live.racks, learnUse.which];
        const refused = hooks.change(withMapping(definition, learnUse.which, toggleTarget(learnUse.use, knob)), racksNow);
        if (refused !== undefined) status.textContent = refused;
      }, { capture: true });
    }
  }
  refresh();
  // A card asked for is what is looked at, not the folder it is in.
  const showing = revealNext !== undefined;
  if (revealNext !== undefined) {
    const which = revealNext;
    revealNext = undefined;
    showCard(which);
  }
  if (arrangementNext !== undefined) {
    const folder = container.querySelector<HTMLElement>(`section.folder[data-arrangement="${CSS.escape(arrangementNext)}"]`);
    arrangementNext = undefined;
    if (folder !== null) requestAnimationFrame(() => reveal(folder));
  }
  if (focus !== undefined && !showing) {
    const folder = container.querySelector<HTMLElement>(`section.folder[data-component="${CSS.escape(focus)}"]`);
    if (folder !== null) requestAnimationFrame(() => reveal(folder));
  }

  // Back to where the editor was.
  if (same && focused !== null) container.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"], [aria-label="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  scroller.scrollTop = scroll;

  return { update: (now) => updates.forEach((update) => update(now)) };
}

/** A component kind's description, for its folder's title. */
function componentDescription(kind: string, registry: Registry): string {
  return registry.components?.[kind]?.about ?? "";
}

/** Call `then` when `target` is held still for 0.55 s; a move of a finger's width cancels it. */
function onHold(target: HTMLElement, then: () => void): void {
  let hold = 0;
  let at = { x: 0, y: 0 };
  target.addEventListener("pointerdown", (event) => {
    at = { x: event.clientX, y: event.clientY };
    clearTimeout(hold);
    hold = window.setTimeout(then, 550);
  });
  target.addEventListener("pointermove", (event) => {
    if (Math.hypot(event.clientX - at.x, event.clientY - at.y) > 6) clearTimeout(hold);
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) target.addEventListener(type, () => clearTimeout(hold));
  target.addEventListener("contextmenu", (event) => event.preventDefault());
}

/** Draw a lane's last seconds into its canvas, the newest at the right. */
function drawTrace(canvas: HTMLCanvasElement, trace: Trace, least: number, ink: string): void {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w === 0 || h === 0) return;
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const g = canvas.getContext("2d");
  if (g === null) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const heights = trace.heights(least);
  if (heights.length < 2) return;
  const step = w / (trace.samples.length - 1);
  g.beginPath();
  heights.forEach((v, i) => {
    const x = w - (heights.length - 1 - i) * step;
    const y = h - 2 - v * (h - 4);
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  });
  g.strokeStyle = ink;
  g.lineWidth = 1.5;
  g.lineJoin = "round";
  g.stroke();
}

/** A pad for an input given by gesture: held while pressed, by each finger, and by the keyboard. */
function padFor(input: string, hooks: InspectorHooks, updates: ((live: LiveEntity) => void)[]): HTMLElement {
  const pad = el("button", "pad", icon(shapeIcon(wordOf(input)?.shape)), hooks.inputLabel(input));
  pad.type = "button";
  pad.setAttribute("aria-label", `${hooks.inputLabel(input)} pad: hold to give it`);
  pad.setAttribute("aria-pressed", "false");
  const shown = (down: boolean) => {
    pad.classList.toggle("down", down);
    pad.setAttribute("aria-pressed", String(down));
  };
  // Each finger holds on its own, and is let go of when it lifts anywhere:
  // the pad may be rebuilt meanwhile, by an edit, and keep the hold (38.M1, 38.L4).
  pad.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const owner = `pad ${event.pointerId}`;
    pad.setPointerCapture(event.pointerId);
    shown(true);
    hooks.pad(input, true, owner);
    const lift = (up: PointerEvent) => {
      if (up.pointerId !== event.pointerId) return;
      window.removeEventListener("pointerup", lift, true);
      window.removeEventListener("pointercancel", lift, true);
      hooks.pad(input, false, owner);
      if (pad.isConnected) shown(false);
    };
    window.addEventListener("pointerup", lift, true);
    window.addEventListener("pointercancel", lift, true);
  });
  const keyUp = () => {
    hooks.pad(input, false, "pad key");
    shown(false);
  };
  pad.addEventListener("keydown", (event) => {
    if ((event.key !== " " && event.key !== "Enter") || event.repeat) return;
    event.preventDefault();
    shown(true);
    hooks.pad(input, true, "pad key");
  });
  pad.addEventListener("keyup", (event) => {
    if (event.key === " " || event.key === "Enter") keyUp();
  });
  pad.addEventListener("blur", keyUp);
  // A rebuilt pad, or one held some other way, shows as held.
  let showing = false;
  updates.push(() => {
    const now = hooks.held(input);
    if (now !== showing) shown((showing = now));
  });
  return pad;
}

/** A property with one of its numbers changed, or why it can't be (28.4, 28.5). */
function edit(spec: Property, key: "rest" | "min" | "max", value: number): Property | string {
  if (!Number.isFinite(value)) return "not a number";
  const range = spec.range === undefined || key === "rest" ? spec.range : { ...spec.range, [key]: value };
  const rest = key === "rest" ? value : spec.rest;
  if (range !== undefined && !(range.min < range.max)) return "min must be below max";
  if (range !== undefined && (rest < range.min || rest > range.max)) return `the rest, ${rest}, must be between ${range.min} and ${range.max}`;
  return key === "rest" ? { ...spec, rest } : { ...spec, range: range! };
}

/** How far an entity may be placed from its parent or the centre, in px, so it can't be lost (30.3). */
const FARTHEST = 2000;

/** The values a scene's input takes, by its shape; 0 to 1 if the scene does not define it. */
function rangeOfInput(input: string): Range {
  const word = wordOf(input);
  return word === undefined ? { min: 0, max: 1 } : rangeOfShape(word.shape);
}
