// Arrangements: a fixed count of copies of what an arrangement holds, each
// copy placed by a chain of steps that are formulas over its numbers
// (docs/components-plan.md). Everything with a name (ring, spiral, face out, a
// form's presets, compositions such as Sunflower) is a library entry written
// in the same data: `LibraryEntry`, kept in the registry's `entries`.
//
// A copy's numbers, which every formula inside it may read:
//
//   i       its index, from 0          n       the count
//   t       i / n, a share of a turn   u       i / (n − 1), 0 to 1 with both ends
//   depth   how deeply it is nested    hash    a scatter of i, 0 up to 1
//   cell.x, cell.y, cell.w, cell.h     in a row, a column, cells or a stack, its
//                                      room's middle and size (flex.ts), and
//   box.w, box.h                       that of all of them together
//   parent.i, parent.t, …              the numbers of the copy it is in
//
// A step sets values: `x`, `y`, `angle` (degrees, clockwise) and `scale` place
// the copy in its parent copy's frame, turned and scaled with it, as nested
// components are (`layout`); any other value is handed down to what the copy
// holds, and a shape takes a value whose name is one of its properties
// ("fill.h", "radius") as that property's rest. Its own `properties` are
// formulas too, and win.
//
// An emitter (docs/particles-plan.md) is an arrangement whose copies have a
// time instead of a place (`emits`): each is thrown, lives, and is thrown
// again, and how far through its copies it is, `t`, is how far through its
// life. The same steps lay it out, so a line is what its copies go along. Its
// copies' numbers move, as live values (emit.ts), and besides the others are:
//
//   age     seconds since it was thrown    life    how many it has
//   throw   which throw it is, from 0      hash    a scatter of that
//
// Counts are fixed: a count is worked out once, when the definition is
// expanded, and every formula here gives a constant. What an arrangement makes
// is plain components (`made` names the arrangement), so the engine, the
// renderer and the lanes need nothing new. An arrangement may nest in one of
// the entity's own components (`parent`), so moving or turning that moves
// all of it.
//
// A stack (docs/stack-plan.md): a step may be switched off (`off`), and may
// act only where its `where` (a formula, or a use of a select entry) is not 0
// for the copy. A move step makes a value move while the scene runs rather
// than setting it once: its fields are formulas worked out here, and what
// runs is primitive nodes linked into the copy's properties (`moveNodes`),
// named "~<arrangement>/…" so an expansion can drop and make them afresh. A
// copy whose place moves gets an unseen pivot component, what it holds
// nested in it.
//
// Controls (docs/path-plan.md, stage 2): what a group is made of, at every
// depth, has an unseen component whose properties are its own: a path's place,
// how far along its copies sit and its steps' knobs; what its copies hold, a
// shape's own properties; each group of copies over it (`controlsOf`). A
// link moves one like any property. A control nothing drives costs nothing
// more: its value is folded into the copies. One something drives is a live
// value (live.ts): what is worked out from it runs as nodes, and the copies'
// properties are set by them.

import type { RackWords } from "./motions.ts";
import type { Link, Node, Property, Shape } from "../core/index.ts";
import { CONSTANTS, evaluate, FUNCTIONS, hash, namesIn, withNumbers, withOwn, type Formula, type OwnFunctions, type Scope } from "./formula.ts";
import { formulaOf, formulaRef, rootWritten } from "./named.ts";
import { curved } from "./curved.ts";
import { type Emitting, emitted, thrownBy } from "./emit.ts";
import { atRest, isLive, restsOf, Sums, workOut, type Emit, type Live, type Val, type Vals } from "./live.ts";
import { playerFor } from "./motions.ts";
import { farFrom, LANDS, NEAR, nearTo, PLAYED, sensed, sensesOf, TAPPED, wordsAtRest } from "./senses.ts";
import { arrivals, hereAt, hereOf, overSent, SENDS, touchedFrom } from "./sent.ts";
import { componentKind, type ComponentKind, type ComponentUse, type PropertyKind, type RackDefinition, type Registry } from "./entity.ts";
import type { Chart } from "./chart.ts";
import { copyScope, ownOf, type OrderMade, type Reach } from "./reach.ts";
import { belongsTo, withComponents } from "./component.ts";
import { roomsOf, type Container, type LiveItem } from "./flex.ts";
import { checkGiven, givenEach, LOOKS, type Across, type Gives, type Here, type Look, type Spot } from "./given.ts";
import { offBy, type Touching } from "./touched.ts";

/** A knob of a library entry: its default and range, and whether it is a whole number (a count). */
export interface KnobSpec {
  readonly default: number;
  readonly min: number;
  readonly max: number;
  readonly whole?: boolean;
  readonly label?: string;
  readonly about?: string;
  /** It goes round: past its end is its start again, so a link may take it on and on (where a ring starts). */
  readonly wraps?: boolean;
  /** One of the numbers of a point of its own, which one: dragged on the scene, not listed among the others. */
  readonly point?: number;
}

/** What any step in a chain may carry: switched off, or acting only on the copies its `where` selects. */
export interface StepOptions {
  /** Kept in the chain but skipped. */
  readonly off?: boolean;
  /** The copies it acts on: those for which this is not 0, a formula or a select entry's use. All if absent. */
  readonly where?: Formula | EntryUse;
}

/** A step: values set in order, each formula reading those before it; `let` values are the step's own, handed on to nothing. */
export interface SetStep extends StepOptions {
  readonly let?: Readonly<Record<string, Formula>>;
  readonly set: Readonly<Record<string, Formula>>;
}

/** A library entry used: its name, and the knobs it changes, as formulas read where it is used. */
export interface EntryUse extends StepOptions {
  readonly use: string;
  readonly knobs?: Readonly<Record<string, Formula>>;
  /** For one of two steps of the same entry in a chain: what its controls are called, so a link stays on it. The entry's name if absent. */
  readonly id?: string;
  /** Held by a path's copies: where it sits on each, turned and scaled (and for a composition, how far along its own copies sit). */
  readonly path?: PathSettings;
  /** Held by a path's copies, a shape's groups: what some copies change over it (docs/mockups/fill-groups.html). */
  readonly over?: readonly Override[];
  /** What its slots hold, by name (docs/slots-plan.md): one left out holds what the entry says, or nothing. */
  readonly fill?: Readonly<Record<string, Made>>;
  /** Of a component: what it does here in place of its own motions; its own if absent. */
  readonly motion?: Motion;
  /** Of a component: values of this instance's own over its main's, by the shape in it they are of ("ring › petal") and by property. What it no longer has is passed over. */
  readonly sets?: Readonly<Record<string, Readonly<Record<string, Formula>>>>;
  /** How it takes the room each copy has (`Held`). */
  readonly fit?: Fit;
  readonly share?: number;
  readonly align?: Align;
  readonly grow?: number;
  readonly template?: true;
  readonly own?: readonly Look[];
  /** Of a composition: what each of its copies gives what is on it (`Arrangement.gives`). */
  readonly gives?: Gives;
}

/** What a component does: its motions, on what it holds (component.ts), and for each of its groups who answers what, and when. */
export interface Motion {
  readonly racks: Readonly<Record<string, RackDefinition>>;
  readonly reach?: Readonly<Record<string, Readonly<Record<string, Reach>>>>;
}

/** Where in its room a thing smaller than it sits, across and down: −1 at the start, 0 in the middle, 1 at the end. */
export type Align = readonly [number, number];

/**
 * How a thing takes the room it is put in, its middle in the room's: `fit`,
 * as large as goes in, its proportions kept; `fill`, the room's whole width
 * and height, a shape stretched to it and a layout sharing it among its own
 * slots (what can do neither is fitted); `own`, its own size.
 */
export type Fit = "fit" | "fill" | "own";

/**
 * What any thing a copy holds may say (docs/slots-plan.md): `where`, the
 * copies that hold it (as a step's; every one if absent), so a path's copies
 * may take turns at holding different things; and `fit`, that it is placed by
 * the room each copy has, again whenever the layout changes. A copy's room is
 * what its layout says ("slot.w" and "slot.h", set by its steps), else a
 * square as far across as its nearest neighbour is away. What is in it reads
 * it as "room.w" and "room.h" (0 where there is none to go by), so a size may
 * be a share of it, and a layout that reads them divides the room it is in.
 */
export interface Held {
  readonly where?: Formula | EntryUse;
  readonly fit?: Fit;
  /** How much of the room it takes, 0 to 1: nearly all when fitted, so neighbours stay apart, and all when it fills. */
  readonly share?: number;
  readonly align?: Align;
  /** How much of what a row or a column has to share its copies take, beside the others' (CSS's flex-grow); 1 unless it says. */
  readonly grow?: number;
  /** Filling a slot with what its template drew there, changed: it reads the template's numbers still, as that did. */
  readonly template?: true;
  /** What it does not take of what its layout gives each slot (`Arrangement.gives`): its own instead. */
  readonly own?: readonly Look[];
}

/** A slot: left empty, for whoever uses the component it is in to fill, by its name; until then what `else` says, or nothing. */
export interface Hole extends Held {
  readonly slot: string;
  /** What it is called where it is shown, when that is not `slot`, the name its fill is kept under. */
  readonly called?: string;
  readonly else?: Made;
}

/**
 * A group over a held shape (docs/mockups/fill-groups.html), as CSS's rules
 * over an element: the copies whose `where` holds (a select entry's use, or a
 * formula of the copy's numbers, not 0) take the properties it `set`s, in
 * place of the shape's own; later groups over earlier ones. Properties are
 * the shape's own (its kind's) and its place's (angle, scale), as numbers or
 * formulas of the copy.
 */
export interface Override {
  readonly name: string;
  /** What its controls are called, when it was renamed since something was linked to it: its first name. */
  readonly id?: string;
  readonly where: Formula | EntryUse;
  readonly set: Readonly<Record<string, Formula>>;
  /**
   * Its `where` a weight, a formula from 0 to 1 (held to it), not in or out
   * (Blender's vertex weights): each copy takes what it sets by that much,
   * mixed from what it had (docs/mockups/fill-groups.html, 3).
   */
  readonly weighted?: boolean;
  /** What the copies it picks hold instead of the shape (a weighted group swaps from a weight of a half); what it sets applies to that. */
  readonly holds?: Made;
  /** Kept but not applied. */
  readonly off?: boolean;
}

/**
 * How a value moves while the scene runs, each field a formula of the copy:
 * `wave` sways it `amount` either side of where it is, a cycle every
 * `period` seconds, `phase` (a share of a cycle) on; `turn` adds `amount`
 * every second; `once` plays each time the input `on` gives a beat, over
 * `period` seconds, starting `phase` seconds after it, and is still between.
 * A scale is multiplied (an amount of 0.1 is ±10%); any other value is added to.
 */
export interface MoveSpec {
  readonly by?: "wave" | "turn" | "once";
  /** What plays a `once`: one of the scene's inputs (a tap). */
  readonly on?: string;
  /**
   * How a `once` goes, from 0 when it starts. `swell`: up to `amount` and back;
   * beats close together overlap. `leave`: out to `amount`, slowing, then at
   * once back at 0. `fade`: to `amount` as a `leave` goes, then eased back.
   */
  readonly way?: Way;
  readonly amount: Formula;
  readonly period?: Formula;
  readonly phase?: Formula;
  readonly shape?: Shape;
}

export type Way = "swell" | "leave" | "fade";

/** A step that makes values move: a move for each, by name ("angle", "scale", "fill.h" …). */
export interface MoveStep extends StepOptions {
  readonly let?: Readonly<Record<string, Formula>>;
  readonly move: Readonly<Record<string, MoveSpec>>;
}

export type Step = SetStep | EntryUse | MoveStep;

export type Clip = "inside" | "outside";
/** What a layer says of how it meets the others (docs/layers-plan.md), none of it a property. */
export interface Looks {
  readonly blend?: string | undefined;
  readonly clip?: Clip | undefined;
  readonly mask?: true | undefined;
  /** Not drawn, nor what is in it or clipped to it. */
  readonly hidden?: true | undefined;
}
/** Of what may say them, those said. */
export const looksOf = ({ blend, clip, mask, hidden }: Looks): Pick<ComponentUse, keyof Looks> => ({ ...(blend === undefined ? {} : { blend }), ...(clip === undefined ? {} : { clip }), ...(mask === undefined ? {} : { mask }), ...(hidden === undefined ? {} : { hidden }) });

/** What a select entry makes: the formula a step's `where` reads, with the entry's knobs. */
export interface SelectMade {
  readonly where: Formula;
}

/** A shape made: a component kind, and any of its properties as formulas. */
export interface ShapeMade extends Held, Looks {
  readonly kind: string;
  readonly properties?: Readonly<Record<string, Formula>>;
  /** Of its own values, those nobody chose (the hue it was added in, the stroke a solid ring comes with): while still so, they give way to what a group round it says (`Arrangement.hands`). */
  readonly starts?: Readonly<Record<string, Formula>>;
  /**
   * For a shape in a room: the values of its own that come out just as large as the room gives. Without it they are
   * those it has, so its size there is always the room's; with it, a size half of `fits`' is half of that.
   */
  readonly fits?: Readonly<Record<string, number>>;
  /** Held by a path's copies: what some copies change over it (`Override`). */
  readonly over?: readonly Override[];
  /** Heard: what it plays when it is touched and the inputs that play it (`ComponentUse`), each copy's by a touch of that copy unless it says what it is on. */
  readonly plays?: object;
  readonly hears?: readonly string[];
}

/**
 * What makes an arrangement an emitter: its copies are thrown one after
 * another, and its `count` is the most there are at once. Each is a number or
 * a formula of what the group knows (never of one copy), so a hold may pour.
 */
export interface Emits {
  /** Seconds each lives. */
  readonly life: Formula;
  /** How many a second: as many as keep every copy in the air if absent, unless `on` throws them; never more than that, so none is cut short. */
  readonly rate?: Formula;
  /** Throws one each time it comes on (a tenth, up from less): "tap", "hold", "wave(time) > 0.5". */
  readonly on?: Formula;
  /** How fast time goes for it, and all it has thrown: 1 unless it says, and at 0 they hang where they are. */
  readonly pace?: Formula;
}

/** `count` copies, each placed by `steps`, each holding `each`. */
export interface Arrangement extends Held {
  readonly count: Formula;
  readonly emits?: Emits;
  readonly steps?: readonly Step[];
  readonly each: Readonly<Record<string, Made>>;
  /** Of how all in it looks, what is said here ("fill.h", "strokeWidth"): a shape takes each unless it has its own, or something nearer to it says. */
  readonly hands?: Readonly<Record<string, Formula>>;
  /** What each copy gives whatever is on it, by where the copy is (given.ts): how high and wide it stands, its turn, its size, its hue, how much of it shows. */
  readonly gives?: Gives;
  /** Nested in another's copies: its path's place on each, turned and scaled, and how far along it its own copies sit. */
  readonly path?: PathSettings;
  /** A component's contents, in place of its use (component.ts): it reads nothing of where it is but the values handed down, and `fill` fills its slots. */
  readonly open?: true;
  readonly fill?: Readonly<Record<string, Made>>;
  /**
   * Of a component once it is put in place: the values it reads (its entry's knobs), each with its own, so it is whole
   * by itself. What it is used in may give any of them: by the use's `knobs`, or, where that does not say, by a value
   * of the same name handed down to it.
   */
  readonly takes?: Readonly<Record<string, number>>;
  /** What its use gives, formulas read where it is used; and what some copies have over that, a later one over an earlier. */
  readonly given?: Readonly<Record<string, Formula>>;
  readonly alone?: readonly Override[];
  /** A group kept in a component: who among its copies answers, and when, as it did alone; and once the component is put in place, what its controls are named by. */
  readonly reach?: Readonly<Record<string, Reach>>;
  readonly as?: string;
  /** A component with states, inside copies of other groups: each place it is put in is a copy of its own, numbered as they are made, and all of them are beside each other. */
  readonly instances?: true;
}

/** What a copy holds: a shape, an arrangement, an entry that makes one, or a slot left empty. */
export type Made = ShapeMade | Arrangement | EntryUse | Hole;

/** An entity's arrangement: an arrangement or an entry's use, placed in its frame or nested in one of its components. */
export type ArrangementRoot = (Arrangement | EntryUse) & {
  /** One of the entity's own components it is nested in: moved, turned and scaled with it. */
  readonly parent?: string;
  /** Its path's place, turn and scale, and how far along it the copies sit (docs/path-plan.md). */
  readonly path?: PathSettings;
  /** For each input its motions hear, which copies hear it and when (src/scene/reach.ts): all of them at once unless said. */
  readonly reach?: Readonly<Record<string, Reach>>;
  /** Functions of one's own, which the formulas of its shapes' properties may call (formula.ts, `withOwn`). */
  readonly functions?: OwnFunctions;
  /** The component of the scene's that this group is the main of (web/named.ts): what is done to it is done to each of its instances. */
  readonly main?: string;
};

/**
 * An arrangement's path as a thing of its own (docs/path-plan.md): where it
 * sits, turned and scaled, in the frame of the arrangement's parent, and
 * `along`, a share of the path (0 to 1) every copy is moved on by, its count
 * kept: a copy at `u` sits where `u + along` was.
 */
export interface PathSettings extends Looks {
  readonly x?: number;
  readonly y?: number;
  readonly angle?: number;
  readonly scale?: number;
  readonly along?: number;
  /** Its width and its height alone, multiplied: its copies sit farther apart that way, and are not stretched themselves. */
  readonly wide?: number;
  readonly tall?: number;
  /** How much of it shows, with all it holds, as one picture. */
  readonly opacity?: number;
  /** A line drawn along it, this thick, and its colour (OKLCH): the path kind's own properties. None at 0. */
  readonly strokeWidth?: number;
  readonly "stroke.l"?: number;
  readonly "stroke.c"?: number;
  readonly "stroke.h"?: number;
  /** What it goes round filled, this much, where its ends meet, and its colour. */
  readonly fillAmount?: number;
  readonly "inside.l"?: number;
  readonly "inside.c"?: number;
  readonly "inside.h"?: number;
  /**
   * Those of its numbers written as formulas, each with what it gave at rest: worked out as the scene is made, for
   * each copy that holds it, and as it runs where one reads what moves (`writtenIn`). The number beside it is what
   * whoever edits it sees and drags, worked out again as what the formula reads changes (web/ui/formula-edits.ts,
   * `settled`); one set since by hand is that number, and its formula no longer counts.
   */
  readonly formulas?: Readonly<Record<string, { readonly is: string; readonly gave: number }>>;
}

/** The unseen component an arrangement's copies are nested in: its path. */
export const PATH = "path";
export const pathName = (arrangement: string): string => `${arrangement} (path)`;

/** How the library files an entry, by what it makes: a step (place, turn, vary), a shape, or a whole composition. */
export type EntryGroup = "place" | "turn" | "vary" | "motion" | "select" | "who" | "order" | "shape" | "composition" | "component";

/** A library entry: a name's meaning, as data (docs/components-plan.md, "The library"). */
export interface LibraryEntry {
  readonly about: string;
  readonly label?: string;
  readonly group: EntryGroup;
  readonly knobs?: Readonly<Record<string, KnobSpec>>;
  readonly makes: Step | Made | SelectMade | OrderMade;
  /** For a component of one's own: its motions, on what it holds (component.ts). */
  readonly racks?: Readonly<Record<string, RackDefinition>>;
  /** And its states: a chart on "@", which each copy of what uses it has for itself. */
  readonly charts?: Readonly<Record<string, Chart>>;
  /** And formulas of its own, which only it knows (named.ts). */
  readonly functions?: OwnFunctions;
  /** For a layout that gives each copy a room of its own ("slot.w", "slot.h"), as CSS's do: which, laid out by the registry's `layOut`, its copies reading theirs as "cell.x", "cell.y", "cell.w" and "cell.h". */
  readonly container?: Container;
  /** For a shape: how it first takes the room it is put in, when not fitted to it. */
  readonly fit?: Fit;
  /** For a step that reads the rooms a layout gives, an emitter's times, or which way the line it is on goes there ("way.x", "way.y"): it is offered only on one that does. */
  readonly needs?: "rooms" | "emits" | "line";
  /** False for a layout whose copies do not follow one another along a path (a sunflower's seeds): no guide is drawn for it. */
  readonly guide?: false;
  /** For a layout that is one line whatever sits on it: a path, drawn by itself, and things put along it only when asked (step 416). A number: how many pieces it is traced in at least, where it need not be `TRACED_THROUGH`. */
  readonly line?: true | number;
  /** Kept for the scenes that use it, and offered no more: another took its place. */
  readonly former?: true;
}

/** The most components one entity's arrangements may make: the bench's largest measured scene (docs/performance-plan.md). */
export const ARRANGEMENT_BUDGET = 2000;

/** The numbers every copy has; a step may not set them. */
/** The numbers a copy of an emitter has besides. */
export const EMITTED = ["age", "life", "throw"] as const;
export const COPY_NUMBERS = ["i", "n", "t", "u", "depth", "hash", "cell.x", "cell.y", "cell.w", "cell.h", "box.w", "box.h"] as const;

const FRAME = ["x", "y", "angle", "scale"] as const;
/** What every component has besides its kind's properties: its place, and how much of it shows. */
const PLACED = [...FRAME, "opacity"] as const;

type Any = Step | Made | SelectMade | OrderMade;
export const isEntryUse = (made: Any): made is EntryUse => "use" in made;
export const isArrangement = (made: Any): made is Arrangement => "count" in made;
export const isShapeMade = (made: Any): made is ShapeMade => "kind" in made;
export const isSetStep = (made: Any): made is SetStep => "set" in made;
export const isMoveStep = (made: Any): made is MoveStep => "move" in made;
export const isHole = (made: Any): made is Hole => "slot" in made;
/** A slot's name among what a use holds (`controlName`, the editor's path down to what fills it). */
export const slotKey = (slot: string): string => `[${slot}]`;
export const isSelectMade = (made: Any): made is SelectMade => "where" in made && !("kind" in made) && !("count" in made) && !("slot" in made) && !("set" in made) && !("move" in made) && !("use" in made);
/** Whether an entry's `makes` is a step (set, move, or another step entry's use), as a chain holds. */
const makesStep = (made: Any): made is Step => isSetStep(made) || isMoveStep(made);

/** The component kind of an unseen pivot: what a copy whose place moves holds is nested in it (src/library/components.ts). */
export const PIVOT = "pivot";

export interface Frame {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scale: number;
}
/** A frame any part of which may be live. */
type LiveFrame = Readonly<Record<(typeof FRAME)[number], Val>>;
const HOME: Frame = { x: 0, y: 0, angle: 0, scale: 1 };

/**
 * What formulas read where they are: values handed down (a copy's x, y,
 * angle ... as set so far), the knobs of the entry they are in, which win
 * over a value of the same name (spiral's `angle` is its knob, not the copy's
 * turn), its own lets, and the copy's numbers (which win over all).
 */
interface Env {
  readonly numbers: Vals;
  readonly knobs: Vals;
  readonly values: Record<string, Val>;
  /** What fills the slots of the component this is in, and what that reads: where the component is used. */
  readonly fill?: { readonly with: Readonly<Record<string, Made>>; readonly env: Env; readonly keys?: readonly string[] };
  /** How deep the component this is in is: its own copies count their depth from there. */
  readonly base?: number;
  /** The name of what copy `j` holds where this copy holds the thing being made. */
  readonly beside?: (j: number) => string;
  /** The name of the copy this is on: what all it holds is named from. */
  readonly on?: string;
}

/**
 * A copy's numbers by the words a person reads them by (`COPY_WORDS`): which copy it is, how many there are, and how
 * far through them it is, 0 at the first and all but 1 at the last, so once round a ring. Known only in a layout; a
 * value or a knob of the same name is that instead.
 */
/** Where a group's copies sit at rest, worked out once for each making of it. */
const CENTRES = new WeakMap<object, readonly GuidePoint[]>();
function centresOf(making: Making): readonly GuidePoint[] {
  let centres = CENTRES.get(making.use);
  if (centres === undefined) CENTRES.set(making.use, (centres = copyCentres(making.use, making.registry)));
  return centres;
}
/** A selector in a formula: the copy before, after or closest, and the value of it that is read. */
export const NEIGHBOUR = /^(previous|next|nearest)\.(.+)$/;
/** The selectors a copy among several may read through. */
export const NEIGHBOURS = ["previous", "next", "nearest"] as const;
const wordsOf = ({ i, n, t, "parent.i": pi, "parent.n": pn, "parent.t": pt, "at.x": x, "at.y": y }: Vals): Vals => ({
  // Where its layout put it, unless what reads it has a place of its own.
  ...(x === undefined || y === undefined ? {} : { x, y }),
  ...(i === undefined || n === undefined || t === undefined ? {} : { index: i, count: n, position: t }),
  // The copy of the group this one is in: which it is among its own.
  ...(pi === undefined || pn === undefined || pt === undefined ? {} : { "parent.index": pi, "parent.count": pn, "parent.position": pt }),
});
/** What a copy in a group that is itself one of several copies knows of that one. */
export const PARENT_WORDS = ["parent.index", "parent.count", "parent.position"] as const;
export const COPY_WORDS = ["index", "count", "position"] as const;
const scopeOf = (env: Env, extra: Vals = {}): Vals => ({ "room.w": 0, "room.h": 0, ...sensed(env.numbers), ...wordsOf(env.numbers), ...env.values, ...env.knobs, ...extra, ...env.numbers });

/** The registry's entry `name`, or a refusal naming it. */
export function entryOf(name: string, registry: Registry): LibraryEntry {
  const entries = registry.entries ?? {};
  if (!Object.hasOwn(entries, name)) throw new Error(`no library entry is called "${name}"`);
  return entries[name]!;
}

/** An entry's knobs as a use gives them: each the use's formula (read in `scope`) or its default, rounded if whole, kept within its range. */
export function knobValues(name: string, entry: LibraryEntry, given: Readonly<Record<string, Formula>> | undefined, scope: Scope, functions: Functions = FUNCTIONS): Record<string, number> {
  return knobVals(name, entry, given, scope, STILL, functions) as Record<string, number>;
}

/** Sums where nothing is live: no node is ever asked for. */
const STILL = new Sums(() => {
  throw new Error("nothing moves here");
});

/** `knobValues`, any of them live where what gives it is. */
function knobVals(name: string, entry: LibraryEntry, given: Readonly<Record<string, Formula>> | undefined, scope: Vals, sums: Sums, functions: Functions, own?: OwnFunctions): Record<string, Val> {
  const knobs = entry.knobs ?? {};
  for (const key of Object.keys(given ?? {})) if (!Object.hasOwn(knobs, key)) throw new Error(`the entry "${name}" has no knob "${key}"`);
  // A knob written as a formula may call the group's functions and read the entry's other knobs, where nothing nearer
  // has the name (a composition's own knob of that name comes first, so `radius: "radius"` hands it down).
  const reading: string[] = [];
  const written = (key: string): Val => {
    const formula = given !== undefined && Object.hasOwn(given, key) ? given[key]! : knobs[key]!.default;
    if (typeof formula === "number") return formula;
    if (reading.includes(key)) throw new Error(`the knob "${key}" of "${name}" reads itself`);
    reading.push(key);
    const text = withOwn(formula, own);
    const others: Record<string, Val> = {};
    for (const read of namesIn(text)) if (read !== key && !Object.hasOwn(scope, read) && Object.hasOwn(knobs, read)) others[read] = written(read);
    const value = workOut(text, Object.keys(others).length === 0 ? scope : { ...scope, ...others }, sums, functions);
    reading.pop();
    return value;
  };
  const out: Record<string, Val> = {};
  for (const [key, spec] of Object.entries(knobs)) {
    let value: Val = written(key);
    if (isLive(value)) {
      if (spec.whole) value = sums.maths("floor", sums.add(value, 0.5));
      out[key] = spec.wraps === true ? value : sums.clamp(value, spec.min, spec.max);
      continue;
    }
    if (spec.whole) value = Math.round(value);
    out[key] = Math.min(spec.max, Math.max(spec.min, value));
  }
  return out;
}

/** A use's knobs where it is used, those something drives live. */
function knobsOf(use: EntryUse, entry: LibraryEntry, env: Env, making: Making): Vals {
  const scope = scopeOf(env);
  // How far the copy is from a tap or a finger, for a knob that reads it: from where its layout put it.
  const { "at.x": x, "at.y": y } = env.numbers;
  const reads = new Set(Object.values(use.knobs ?? {}).flatMap((knob) => (typeof knob === "string" ? namesIn(withOwn(knob, making.use.functions)) : [])));
  const from: Record<string, Val> = {};
  if (x !== undefined && y !== undefined) {
    for (const what of ["tap", "finger"] as const) if (reads.has(`${what}.far`)) from[`${what}.far`] = farFrom(what, x, y, scope, making.sums);
    if (reads.has(NEAR)) from[NEAR] = nearTo(x, y, scope, making.registry.senses!.near, making.sums);
  }
  const out = knobVals(use.use, entry, use.knobs, { ...scope, ...from }, making.sums, making.functions, making.use.functions);
  return { ...out, ...making.live?.get(use)?.knobs };
}

/** A frame placed by `local` inside `outer`: moved and turned with it, its scale multiplied (as `layout` nests components). */
function compose(outer: Frame, local: Frame): Frame {
  const turn = (outer.angle * Math.PI) / 180;
  const [cos, sin] = outer.angle === 0 ? [1, 0] : [Math.cos(turn), Math.sin(turn)];
  const dx = local.x * outer.scale;
  const dy = local.y * outer.scale;
  return { x: outer.x + dx * cos - dy * sin, y: outer.y + dx * sin + dy * cos, angle: outer.angle + local.angle, scale: outer.scale * local.scale };
}

/** `compose`, where any part may be live. */
export function composeLive(outer: LiveFrame, local: LiveFrame, sums: Sums): LiveFrame {
  if (![outer, local].some((f) => FRAME.some((key) => isLive(f[key])))) return compose(outer as Frame, local as Frame);
  const turn = sums.multiply(outer.angle, Math.PI / 180);
  const [cos, sin] = [sums.maths("cos", turn), sums.maths("sin", turn)];
  const dx = sums.multiply(local.x, outer.scale);
  const dy = sums.multiply(local.y, outer.scale);
  return {
    x: sums.add(outer.x, sums.subtract(sums.multiply(dx, cos), sums.multiply(dy, sin))),
    y: sums.add(outer.y, sums.add(sums.multiply(dx, sin), sums.multiply(dy, cos))),
    angle: sums.add(outer.angle, local.angle),
    scale: sums.multiply(outer.scale, local.scale),
  };
}

/** A move worked out for one copy: values, not formulas. */
interface Move {
  readonly by: "wave" | "turn" | "once";
  readonly on?: string;
  readonly way?: Way;
  readonly amount: Val;
  readonly period: Val;
  readonly phase: Val;
  readonly shape: Shape;
}

/** Where a copy is: its frame, within the component `anchor` (the arrangement's parent if absent). */
interface Anchored {
  /** Numbers wherever an arrangement is made (a live place is a pivot); a lone shape's may be live. */
  readonly frame: LiveFrame;
  readonly anchor: string | undefined;
}

interface Making {
  readonly registry: Registry;
  readonly root: string;
  readonly use: ArrangementRoot;
  readonly out: Record<string, ComponentUse>;
  readonly nodes: Record<string, Node>;
  readonly links: Link[];
  /** The move nodes made so far, by what they compute, so copies that move alike share them. */
  readonly shared: Map<string, string>;
  /** How many entries deep the expansion is, to refuse an entry that uses itself. */
  uses: number;
  /** Something in it is an emitter. */
  emits?: true;
  /** The functions formulas call: the library's, or for a guide, with `hash` held steady. */
  readonly functions: Functions;
  /** Arithmetic on values that may be live, its nodes written into `nodes`. */
  readonly sums: Sums;
  /** Writes a node, once for each thing worked out. */
  readonly emit: Emit;
  /** What is driven, by the part of the group it is on (`controlsOf`); none when nothing is. */
  readonly live?: ReadonlyMap<object, Driven>;
  /** The size of what is fitted, by what it is and the knobs it reads, worked out once. */
  readonly sizes: Map<object, Map<string, Size | undefined>>;
  /** By group (the root, or one a component keeps, by its name): properties each of its copies has for itself (`ownOf`), in place of the control's: what a reach plays a copy at a time. */
  own?: ReadonlyMap<string, ReadonlySet<string>>;
  /** By group, as `own` is: the scene's formulas each of its copies works out for itself. */
  named?: ReadonlyMap<string, readonly string[]>;
  /** By component with instances: what each is called, as they are made. */
  readonly instances: Map<string, string[]>;
  /** The layouts whose looks follow the touch, as they are made. */
  readonly touching: Touching[];
  /** The components whose place on the scene is read, by what was sent (sent.ts). */
  readonly stands: Set<string>;
  /** Nothing sent gets anywhere, for the moment: how a formula's arrivals are told from the rest of it. */
  readonly quiet: { now: boolean };
}

/** What is driven, as copy `i` reads it: its own version of what it has for itself. */
function ownLive(live: ReadonlyMap<object, Driven>, root: string, i: number, own: ReadonlySet<string>): ReadonlyMap<object, Driven> {
  const mine = (all: Readonly<Record<string, Live>>) => Object.fromEntries(Object.entries(all).map(([key, value]) => [key, own.has(value.ref) ? { ref: ownOf(root, i, value.ref), at: value.at } : value]));
  return new Map([...live].map(([part, { knobs, place, values, held }]) => [part, { knobs: mine(knobs), place: mine(place), values: mine(values), held: mine(held) }]));
}

/** The controls driven on one part of a group: knobs of an entry's use, its place and how far along (a path), or a shape's properties. */
interface Driven {
  readonly knobs: Record<string, Live>;
  readonly place: Record<string, Live>;
  readonly values: Record<string, Live>;
  /** How it sits among the others its path holds: how much it grows. */
  readonly held: Record<string, Live>;
}

/** What an expansion writes into, empty. */
function makingFor(registry: Registry, root: string, use: ArrangementRoot, functions: Functions, live?: ReadonlyMap<object, Driven>): Making {
  const nodes: Record<string, Node> = {};
  const shared = new Map<string, string>();
  const emit: Emit = (node, id) => {
    if (id === undefined) {
      const key = JSON.stringify(node);
      const had = shared.get(key);
      if (had !== undefined) return had;
      id = `~${root}/${shared.size}`;
      shared.set(key, id);
    }
    nodes[id] = node;
    return id;
  };
  return { registry, root, use, out: {}, nodes, links: [], shared, uses: 0, functions, sizes: new Map(), sums: new Sums(emit), emit, instances: new Map(), touching: [], stands: new Set(), quiet: { now: false }, ...(live === undefined ? {} : { live }) };
}

/** The room a group of the scene has, where it fills it (`fit: "fill"`): the scene's own, which the registry says. None otherwise: it is as large as it says. */
const sceneRoom = (root: ArrangementRoot, registry: Registry): Record<string, Val> =>
  root.fit === "fill" && registry.room !== undefined ? { "room.w": registry.room.w, "room.h": registry.room.h } : {};

/** The functions a formula may call, by name. */
type Functions = Readonly<Record<string, { readonly fn: (...a: number[]) => number }>>;

/** A copy's values and the moves its steps asked for, by value name. */
interface Doing {
  readonly values: Record<string, Val>;
  readonly moves: Record<string, Move[]>;
  /** The line it was put along, and what that read: which way it goes there is asked of it (`needs: "line"`). */
  line?: { readonly step: Step; readonly env: Env };
}

/** How much a step acts on this copy: 0 if switched off, else 1 where its `where` (if any) holds; live where that moves. */
function acts(step: Step, env: Env, making: Making): Val {
  if (step.off === true) return 0;
  return step.where === undefined ? 1 : picks(step.where, env, making);
}

/** Whether a `where` (a select entry's use or a formula) holds for this copy: 1 or 0. */
function picks(where: Formula | EntryUse, env: Env, making: Making): Val {
  if (typeof where === "object") {
    const entry = entryOf(where.use, making.registry);
    if (!isSelectMade(entry.makes)) throw new Error(`"${where.use}" is not a selector: use one of the library's select entries in "where"`);
    return making.sums.truth(workOut(entry.makes.where, scopeOf({ numbers: env.numbers, knobs: knobsOf(where, entry, env, making), values: env.values }), making.sums, making.functions));
  }
  return making.sums.truth(workOut(where, scopeOf(env), making.sums, making.functions));
}

/** Run one step on a copy's values. */
function runStep(step: Step, env: Env, doing: Doing, making: Making): void {
  const how = acts(step, env, making);
  if (how === 0) return;
  if (!isLive(how)) return doStep(step, env, doing, making);
  // Which copies it acts on moves: what it would do, taken on by as much as it acts now.
  const values = { ...env.values };
  const done: Doing = { values, moves: {}, ...(doing.line === undefined ? {} : { line: doing.line }) };
  doStep(step, { ...env, values }, done, making);
  for (const [name, after] of Object.entries(values)) {
    const before = env.values[name];
    if (before === after) continue;
    // Nothing to go back to (a hue no step set before): as it is at rest.
    if (before !== undefined) env.values[name] = making.sums.mix(before, after, how);
    else if (how.at !== 0) env.values[name] = after;
  }
  for (const [name, moves] of Object.entries(done.moves)) (doing.moves[name] ??= []).push(...moves.map((move) => ({ ...move, amount: making.sums.multiply(move.amount, how) })));
}

/** Which way a line goes where a copy is put on it: from a little before to a little after, as `way.x` and `way.y`. */
function headingOf(line: { readonly step: Step; readonly env: Env }, making: Making): Vals {
  const { numbers } = line.env;
  const { sums } = making;
  const beside = (by: number) => {
    const values: Record<string, Val> = {};
    const further = (name: string, much: Val) => (numbers[name] === undefined ? {} : { [name]: sums.add(numbers[name], much) });
    runStep(line.step, { ...line.env, numbers: { ...numbers, ...further("t", by), ...further("u", by), ...further("i", numbers.n === undefined ? by : sums.multiply(numbers.n, by)) }, values }, { values, moves: {} }, making);
    return values;
  };
  const [before, after] = [beside(-0.002), beside(0.002)];
  const way = (axis: "x" | "y") => sums.add(after[axis] ?? 0, sums.multiply(before[axis] ?? 0, -1));
  return { "way.x": way("x"), "way.y": way("y") };
}
function doStep(step: Step, env: Env, doing: Doing, making: Making): void {
  if (isEntryUse(step)) {
    const entry = entryOf(step.use, making.registry);
    if (!makesStep(entry.makes) && !isEntryUse(entry.makes)) throw new Error(`"${step.use}" makes ${isSelectMade(entry.makes) ? "a selector" : `a ${isShapeMade(entry.makes) ? "shape" : "composition"}`}, not a step: ${isSelectMade(entry.makes) ? "use it in a step's \"where\"" : "hold it in \"each\""}`);
    // Nothing to do where the layout before it gives no rooms: a ring put in place of a row.
    if (entry.needs === "rooms" && env.values["slot.w"] === undefined) return;
    if (entry.needs === "emits" && env.numbers.age === undefined) return;
    if (entry.needs === "line" && doing.line === undefined) return;
    if (++making.uses > 64) throw new Error(`the entry "${step.use}" uses entries 64 deep: it may use itself`);
    const its: Env = { numbers: entry.needs === "line" ? { ...env.numbers, ...headingOf(doing.line!, making) } : env.numbers, knobs: knobsOf(step, entry, env, making), values: env.values };
    runStep(entry.makes as Step, its, doing, making);
    if (entry.group === "place") {
      delete doing.line;
      if (entry.line !== undefined) doing.line = { step: entry.makes as Step, env: its };
    }
    making.uses--;
    return;
  }
  const { sums, functions } = making;
  const own: Record<string, Val> = {};
  // One scope for the whole step, each value put in it as it is worked out: a copy's numbers win over a step's own names, and those and the knobs over what is set.
  const known: Record<string, Val> = { ...scopeOf(env) };
  for (const [name, formula] of Object.entries(step.let ?? {})) {
    own[name] = workOut(formula, known, sums, functions);
    if (!Object.hasOwn(env.numbers, name)) known[name] = own[name]!;
  }
  const taken = (name: string) => {
    if ((COPY_NUMBERS as readonly string[]).includes(name) || (EMITTED as readonly string[]).includes(name) || name.startsWith("parent.")) throw new Error(`a step ${isMoveStep(step) ? "moves" : "sets"} "${name}", one of a copy's own numbers`);
  };
  if (isMoveStep(step)) {
    for (const [name, spec] of Object.entries(step.move)) {
      taken(name);
      const scope = scopeOf(env, own);
      const by = spec.by ?? "wave";
      const period = spec.period === undefined ? 1 : workOut(spec.period, scope, sums);
      if (by === "once" && spec.on === undefined) throw new Error(`a move of "${name}" plays once, but nothing plays it: say which input in "on"`);
      if (by !== "turn" && !(atRest(period) > 0)) throw new Error(`a move of "${name}" has a period of ${atRest(period)}: it must be more than 0 seconds`);
      const move: Move = { by, amount: workOut(spec.amount, scope, sums), period, phase: spec.phase === undefined ? 0 : workOut(spec.phase, scope, sums), shape: spec.shape ?? "sine", ...(by === "once" ? { on: spec.on!, way: spec.way ?? "swell" } : {}) };
      (doing.moves[name] ??= []).push(move);
    }
    return;
  }
  for (const [name, formula] of Object.entries(step.set)) {
    taken(name);
    env.values[name] = workOut(formula, known, sums, functions);
    if (!Object.hasOwn(own, name) && !Object.hasOwn(env.knobs, name) && !Object.hasOwn(env.numbers, name)) known[name] = env.values[name]!;
  }
}

/** The node a move's value comes from, made once and shared by every copy that moves alike. */
function moveNode(move: Move, making: Making): string {
  if (move.by === "once") return onceNode(move, making);
  const prefix = `~${making.root}/`;
  const clock = `${prefix}clock`;
  if (!Object.hasOwn(making.nodes, clock)) making.nodes[clock] = { op: "age", reset: 0 };
  if (isLive(move.period) || isLive(move.phase) || (move.by === "turn" && isLive(move.amount))) return liveMove(move, clock, making);
  const key = move.by === "turn" ? `turn ${move.amount}` : `wave ${move.period} ${move.phase} ${move.shape}`;
  let id = making.shared.get(key);
  if (id !== undefined) return id;
  id = `${prefix}${making.shared.size}`;
  making.shared.set(key, id);
  if (move.by === "turn") making.nodes[id] = { op: "multiply", a: clock, b: move.amount as number };
  else {
    // Cycles so far, shifted by the phase, as a wave from −1 to 1.
    making.nodes[`${id}.cycles`] = { op: "multiply", a: clock, b: 1 / move.period };
    making.nodes[`${id}.at`] = { op: "add", a: `${id}.cycles`, b: move.phase };
    making.nodes[`${id}.wave`] = { op: "wave", x: `${id}.at`, shape: move.shape };
    making.nodes[id] = { op: "mix", a: -1, b: 1, t: `${id}.wave` };
  }
  return id;
}

/** How many beats of a `swell` overlap: the latest few, so quick taps each send their own. */
const OVERLAP = 3;

/**
 * A move played by each beat of `on`, from 0 to 1: the core's history of the
 * latest beats, read as the time since each. Copies that start together share it.
 */
function onceNode(move: Move, making: Making): string {
  const { sums, nodes } = making;
  const beats = `~${making.root}/beats of ${move.on}`;
  nodes[beats] ??= { op: "history", when: move.on!, size: OVERLAP };
  // A `fade` comes back over half as long again. Older than all of it, a beat is done with, and the patch can rest;
  // where a link moves how long it takes, it is remembered for as long as the longest could.
  const lasts = isLive(move.period) || isLive(move.phase) ? 60 : atRest(move.phase) + atRest(move.period) * 1.5;
  const since = (k: number): Live => {
    const ref = `${beats}, ${k} back`;
    const had = nodes[ref];
    nodes[ref] = { op: "recall", from: beats, index: k, limit: Math.max(lasts, had?.op === "recall" ? had.limit! : 0) };
    return { ref, at: 1e6 };
  };
  const share = (age: Val, of: Val) => sums.clamp(sums.divide(age, of), 0, 1) as Live;
  if (move.way === "swell") {
    let all: Val = 0;
    for (let k = 0; k < OVERLAP; k++) {
      const gone = share(sums.subtract(since(k), move.phase), move.period);
      // Up and back down: a cycle of the sine from its lowest.
      all = sums.add(all, { ref: making.emit({ op: "wave", x: (sums.add(gone, -0.25) as Live).ref, shape: "sine" }), at: 0 });
    }
    return (sums.min(all, 1) as Live).ref;
  }
  const age = sums.subtract(since(0), move.phase);
  const gone = share(age, move.period);
  if (move.way === "leave") {
    const out: Live = { ref: making.emit({ op: "curve", x: gone.ref, curve: "easeOut" }), at: 1 };
    return (sums.multiply(out, sums.compare(gone, "<", 1)) as Live).ref;
  }
  const back = share(sums.subtract(age, move.period), sums.multiply(move.period, 0.5));
  return (sums.multiply(sums.multiply(gone, gone), sums.subtract(1, back)) as Live).ref;
}

/** A move whose speed or phase is itself driven: how far it has gone is added up, so a change of speed carries on from where it is. */
function liveMove(move: Move, clock: string, making: Making): string {
  const { sums } = making;
  if (move.by === "turn") return sums.over(move.amount as Live).ref;
  const cycles = isLive(move.period) ? sums.over(sums.divide(1, move.period) as Live) : (sums.multiply({ ref: clock, at: 0 }, 1 / move.period) as Live);
  const at = sums.add(cycles, move.phase) as Live;
  const emit = (node: Node) => {
    const key = JSON.stringify(node);
    let id = making.shared.get(key);
    if (id === undefined) making.shared.set(key, (id = `~${making.root}/${making.shared.size}`));
    making.nodes[id] = node;
    return id;
  };
  return emit({ op: "mix", a: -1, b: 1, t: emit({ op: "wave", x: at.ref, shape: move.shape }) });
}

/** Links that make the component `component`'s property `property` move as `moves` ask, each amount times `factor`. */
function moveLinks(component: string, property: string, moves: readonly Move[], making: Making, factor = 1): void {
  if (factor === 0) return;
  for (const move of moves) {
    if (move.amount === 0) continue;
    let from = moveNode(move, making);
    let scale = factor;
    if (move.by !== "turn") {
      if (isLive(move.amount)) from = (making.sums.multiply({ ref: from, at: 0 }, move.amount) as Live).ref;
      else scale = move.amount * factor;
    }
    making.links.push({ from, to: `${component}.${property}`, scale, ...(property === "scale" ? { blend: "multiply" as const } : {}) });
  }
}

/** A made component's property at `value`: its rest, and a link that sets it where that is live. */
function settle(component: string, property: string, value: Val, making: Making): { rest: number } {
  if (isLive(value)) making.links.push({ from: value.ref, to: `${component}.${property}`, scale: 1, blend: "set" });
  return { rest: atRest(value) };
}

/**
 * A copy's place moving, handed to the one shape it holds (at its middle)
 * rather than to a pivot: the moves, and the frame the copy is placed in,
 * whose turn and scale say which way a move of x or y goes.
 */
interface FrameMoves {
  readonly moves: Readonly<Record<string, readonly Move[]>>;
  readonly outer: Frame;
}

/** Whether what a copy holds is one shape at its middle, so its place's moves can be the shape's own. */
function loneShape(held: readonly Made[], making: Making): boolean {
  if (held.length !== 1) return false;
  let made = held[0]!;
  // Off its middle, or driven off it: by itself, or by a group over it.
  const off = (has: object | undefined) => has !== undefined && ("x" in has || "y" in has);
  const parts: readonly object[] = [made, ...((made as EntryUse | ShapeMade).over ?? [])];
  if (off((made as EntryUse).path) || parts.some((part) => off(making.live?.get(part)?.values) || off((part as Override).set))) return false;
  for (let k = 0; k < 64 && isEntryUse(made); k++) {
    const entries = making.registry.entries ?? {};
    if (!Object.hasOwn(entries, made.use)) return false;
    made = entries[made.use]!.makes as Made;
  }
  return isShapeMade(made) && made.properties?.x === undefined && made.properties?.y === undefined;
}

/** How a path's copies are laid along it: moved on, and its width and height multiplied. */
interface Laid {
  readonly along: Val;
  readonly wide: Val;
  readonly tall: Val;
}
const laidBy = (path: PathSettings | undefined, driven?: Vals): Laid => ({ along: driven?.along ?? path?.along ?? 0, wide: driven?.wide ?? path?.wide ?? 1, tall: driven?.tall ?? path?.tall ?? 1 });
const UNLAID = laidBy(undefined);

/** A held thing's place as written, whole. */
const frameOf = (path: PathSettings | undefined): Frame => ({ x: path?.x ?? 0, y: path?.y ?? 0, angle: path?.angle ?? 0, scale: path?.scale ?? 1 });

/** What a path's numbers are where nothing is written. */
export const PATH_RESTS: Readonly<Record<string, number>> = { x: 0, y: 0, angle: 0, scale: 1, opacity: 1, along: 0, wide: 1, tall: 1 };
/**
 * A path's numbers that are written as formulas, worked out where it is held: they read the copy that holds it, the
 * scene as it runs, its motions, and the path's other numbers (and `count`, its own copies). One that reads what is
 * not there (moved out of an emitter, say) stays at what it last gave.
 */
function writtenIn(path: PathSettings | undefined, count: Formula | undefined, env: Env, making: Making): Record<string, Val> {
  const out: Record<string, Val> = {};
  for (const [key, { is, gave }] of Object.entries(path?.formulas ?? {})) {
    if ((path as Readonly<Record<string, unknown>>)[key] !== gave) continue;
    const beside = Object.fromEntries(Object.entries({ ...PATH_RESTS, ...(typeof count === "number" ? { count } : {}), ...path }).filter(([name, value]) => name !== key && typeof value === "number")) as Record<string, number>;
    const { [key]: _own, ...known } = scopeOf(env);
    const scope: Vals = { ...known, ...beside };
    const text = withOwnIn(is, making);
    if (namesIn(text).some((name) => !Object.hasOwn(scope, name) && !Object.hasOwn(CONSTANTS, name))) continue;
    const value = workOut(text, scope, making.sums, making.functions);
    if (value !== gave) out[key] = value;
  }
  return out;
}
/** What moves a path or is written of it: a link on it goes on from what its formula comes to. */
function movedPath(path: PathSettings | undefined, count: Formula | undefined, driven: Readonly<Record<string, Live>> | undefined, env: Env, making: Making): Record<string, Val> {
  const out = writtenIn(path, count, env, making);
  for (const [key, by] of Object.entries(driven ?? {})) out[key] = out[key] === undefined ? by : making.sums.add(out[key]!, making.sums.subtract(by, by.at));
  return out;
}

/** Its place, and how much of it shows. */
const placedOf = (path: PathSettings | undefined): Readonly<Record<(typeof PLACED)[number], number>> => ({ ...frameOf(path), opacity: path?.opacity ?? 1 });

/** The values a component reads, each as its copy has it alone, or as its use gives it, or as it is handed down by name, or its own. */
function ownValues({ takes, given, alone = [] }: Arrangement, env: Env, making: Making): Vals {
  if (takes === undefined) return {};
  const scope = scopeOf(env);
  const over = alone.filter((one) => atRest(weightOf(one, env, making)) >= 0.5).reverse();
  return Object.fromEntries(Object.entries(takes).map(([key, own]): [string, Val] => {
    const mine = over.find((one) => Object.hasOwn(one.set, key));
    if (mine !== undefined) return [key, workOut(mine.set[key]!, scope, making.sums, making.functions)];
    if (given !== undefined && Object.hasOwn(given, key)) return [key, workOut(withOwnIn(given[key]!, making), scope, making.sums, making.functions)];
    return [key, (Object.hasOwn(env.knobs, key) ? env.knobs[key] : env.values[key]) ?? own];
  }));
}

/** Who says one of a component's values to a copy of it: the copy alone, what it is used in, or the component. */
export interface TakenValue {
  readonly value: number;
  readonly from: "copy" | "use" | "component";
}
/** What a copy of the component `use` is, its numbers given (`slotsOf`'s copies): each of its values, and whose it is. */
export function valuesTaken(use: EntryUse, scope: Scope, registry: Registry): Record<string, TakenValue> {
  const making = makingFor(registry, "values", { count: 1, each: {} }, FUNCTIONS);
  const env: Env = { numbers: scope, knobs: {}, values: {} };
  const over = (use.over ?? []).filter((one) => atRest(weightOf(one, env, making)) >= 0.5).reverse();
  return Object.fromEntries(Object.entries(entryOf(use.use, registry).knobs ?? {}).map(([key, { default: own }]) => {
    const mine = over.find((one) => Object.hasOwn(one.set, key));
    const said = mine?.set[key] ?? use.knobs?.[key];
    if (said !== undefined) return [key, { value: atRest(workOut(said, scope, making.sums, making.functions)), from: mine === undefined ? "use" : "copy" }];
    return Object.hasOwn(scope, key) ? [key, { value: scope[key]!, from: "use" }] : [key, { value: own, from: "component" }];
  }));
}

/** Make `made`, named `name`, at `at`: shapes become components, arrangements their copies, `laid` along their path. */
function make(made: Made, name: string, at: Anchored, env: Env, moves: Readonly<Record<string, readonly Move[]>>, depth: number, making: Making, frameMoves?: FrameMoves, over: Overridden = { layers: {} }, laid: Laid = UNLAID, nth?: number): void {
  const isInstance = isArrangement(made) && made.instances === true;
  if (isInstance && nth === undefined) {
    const as = made.as!;
    const names = making.instances.get(as) ?? [];
    making.instances.set(as, names);
    nth = names.push(name) - 1;
    const own = making.own?.get(as);
    if (own !== undefined && making.live !== undefined) making = { ...making, live: ownLive(making.live, as, nth, own) };
  }
  const driven = making.live?.get(made);
  // A held shape's groups: what this copy takes over it, worked out here, where its numbers are its holder's copy.
  const groups = (made as EntryUse | ShapeMade).over;
  if (groups !== undefined && groups.length > 0 && !isArrangement(made)) {
    over = overridden(groups, env, making, over);
    // Some copies hold another shape instead: that, with what the groups set.
    if (over.holds !== undefined) {
      const { holds, ...rest } = over;
      return make(holds, name, at, env, moves, depth, making, frameMoves, { ...rest, ...(driven === undefined ? {} : { driven: { ...rest.driven, ...driven.values } }) });
    }
  }
  if (driven !== undefined) over = { ...over, driven: { ...over.driven, ...driven.values } };
  const path = (made as EntryUse | Arrangement).path;
  const { given } = over;
  if (given !== undefined && resolvesToArrangement(made, making.registry)) {
    // A layout in the slot: faded as one picture, and with no room to be made higher or wider in, its copies that much farther apart.
    const { opacity = 1, height = 1, width = 1 } = given;
    if (opacity !== 1) at = { frame: HOME, anchor: pivotAt(`${name} (slot)`, at.frame, at.anchor, making, opacity) };
    laid = { ...laid, wide: laid.wide === 1 ? width : laid.wide, tall: laid.tall === 1 ? height : laid.tall };
    const { given: _given, ...rest } = over;
    return make(made, name, at, env, moves, depth, making, frameMoves, rest, laid, nth);
  }
  if (depth > 0 && (path !== undefined || driven !== undefined || isInstance)) {
    if (resolvesToArrangement(made, making.registry)) {
      // A nested path's place on each copy: a pivot where it is driven, else folded into its copies' own.
      const moved = movedPath(path, (made as Arrangement).count, driven?.place, env, making);
      const place: LiveFrame = { ...frameOf(path), ...moved };
      const its = laidBy(path, moved);
      laid = { along: its.along, wide: making.sums.multiply(its.wide, laid.wide), tall: making.sums.multiply(its.tall, laid.tall) };
      // So is one that is faded or blended: what it holds is one picture on each copy.
      const opacity = moved.opacity ?? path?.opacity ?? 1;
      const draws = drawsItself(making.registry, path, moved);
      if (draws || FRAME.some((key) => isLive(place[key])) || opacity !== 1 || isInstance || over.whole === true || Object.keys(looksOf(path ?? {})).length > 0) at = { frame: HOME, anchor: pivotAt(`${name} (pivot)`, composeLive(at.frame, place, making.sums), at.anchor, making, opacity, looksIn(path, over)) };
      else at = { frame: compose(at.frame as Frame, place as Frame), anchor: at.anchor };
      if (draws) {
        // One with a line of its own is a path on each copy, drawn there.
        const pivot = at.anchor!;
        const was = making.out[pivot]!;
        const own = Object.entries(making.registry.components![PATH]!.properties).map(([key, kind]) => [key, settle(pivot, key, moved[key] ?? ((path as Readonly<Record<string, unknown>> | undefined)?.[key] as number | undefined) ?? kind.rest, making)]);
        making.out[pivot] = { ...was, kind: PATH, properties: { ...was.properties, ...Object.fromEntries(own) }, traces: made };
      }
    } else if (path !== undefined) {
      const written = writtenIn(path, undefined, env, making);
      over = { ...over, place: { ...frameOf(path), ...written }, opacity: written.opacity ?? path.opacity, looks: looksOf(path) };
    }
  }
  if (isHole(made)) {
    const held = filling(made, env);
    if (held !== undefined) make(held.made, name, at, held.env, moves, depth, making, frameMoves, over, laid);
    return;
  }
  if (isEntryUse(made)) {
    const entry = entryOf(made.use, making.registry);
    if (makesStep(entry.makes) || isSelectMade(entry.makes)) throw new Error(`"${made.use}" makes a ${isSelectMade(entry.makes) ? "selector" : "step"}, not a shape or a composition: use it in "steps"`);
    if (++making.uses > 64) throw new Error(`the entry "${made.use}" uses entries 64 deep: it may use itself`);
    const written = made.gives === undefined || entry.group === "component" || isShapeMade(entry.makes) || isHole(entry.makes) ? entry.makes as Made : { ...(entry.makes as Arrangement | EntryUse), gives: made.gives };
    const makes = entry.group === "shape" && isShapeMade(written) ? { ...written, ...startsOf(written.properties) } : written;
    make(makes, name, at, { numbers: env.numbers, knobs: knobsOf(made, entry, env, making), values: env.values, fill: { with: made.fill ?? {}, env }, base: entry.group === "component" ? depth : env.base ?? 0 }, moves, depth, making, frameMoves, over, laid);
    making.uses--;
    return;
  }
  if (isShapeMade(made)) return shape(made, name, at, env, moves, making, frameMoves, over);
  if (made.open === true) env = { numbers: env.numbers, knobs: ownValues(made, env, making), values: env.values, fill: { with: made.fill ?? {}, env }, base: depth };
  const { sums } = making;
  // Its count is fixed: worked out as everything is at rest.
  const counted = atRest(workOut(made.count, scopeOf(env), sums));
  const count = Math.round(counted);
  if (!(count >= 1)) throw new Error(`the arrangement "${name}" is made ${counted} times: it must come out 1 or more`);
  if (Object.keys(making.out).length + count > ARRANGEMENT_BUDGET) throw new Error(`the arrangement "${making.root}" makes more than ${ARRANGEMENT_BUDGET} components`);
  const parent = handedNumbers(env.numbers);
  const emitting = made.emits === undefined ? undefined : emittingOf(made, made.emits, count, env, making);
  // Its copies moved on along its path: each placed where the copy `along` of the way on was, wrapping round.
  const on = made.emits === undefined ? sums.multiply(laid.along, count) : 0;
  const all = making;
  const as = depth === 0 ? all.root : made.as;
  // An instance's are its own already, all through it.
  const own = as === undefined || isInstance ? undefined : all.own?.get(as);
  const liveFor = (i: number) => (own !== undefined && all.live !== undefined ? ownLive(all.live, as!, i, own) : all.live);
  const cells = cellsOf(made, count, env, making, liveFor);
  const spaced = roomOf(made, count, laid, env, making);
  const gives = givesOf(made, count, laid, env, making, name, at, depth);
  for (let i = 0; i < count; i++) {
    if (own !== undefined && all.live !== undefined) making = { ...all, live: liveFor(i)! };
    const at_ = on === 0 ? i : sums.remainder(sums.add(i, on), count);
    const deep = depth - (env.base ?? 0);
    const seed = deep * 7919 + atRest(env.numbers.i ?? 0) * 104729;
    const thrown = emitting === undefined ? undefined : thrownBy(emitting, i, laid.along, seed, sums, making.emit);
    // What a throw holds is scattered again each time it is thrown.
    const again = env.numbers.throw;
    const numbers: Record<string, Val> = { ...parent, i: at_, n: count, t: sums.divide(at_, count), u: count > 1 ? sums.divide(at_, count - 1) : 0, depth: deep, hash: again === undefined ? hash(i + seed) : sums.maths("hash", sums.add(sums.multiply(again, 104729), i + deep * 7919)), ...cells(atRest(at_)), ...thrown?.numbers };
    const values: Record<string, Val> = { ...env.values, ...HOME };
    const copyEnv: Env = { ...env, numbers, values };
    for (const [key, value] of handsHere(made, copyEnv, making)) values[key] = values[`${HANDED}${key}`] = value;
    const doing: Doing = { values, moves: Object.fromEntries(Object.entries(moves).map(([key, list]) => [key, [...list]])) };
    for (const step of made.steps ?? []) runStep(step, copyEnv, doing, making);
    const local: LiveFrame = { x: sums.multiply(values.x!, laid.wide), y: sums.multiply(values.y!, laid.tall), angle: values.angle!, scale: thrown === undefined ? values.scale! : sums.multiply(values.scale!, thrown.lives) };
    const handed = handedDown(values);
    for (const one of (as === undefined ? undefined : all.named?.get(as)) ?? []) {
      const value = workOut(formulaBody(one, making.registry), scopeOf({ ...copyEnv, numbers: { ...numbers, "at.x": local.x, "at.y": local.y } }), sums);
      making.emit({ op: "add", a: isLive(value) ? value.ref : value, b: 0 }, ownOf(as!, nth ?? i, formulaRef(one)));
    }
    if (gives?.[i]?.hue !== undefined) handed["given.hue"] = gives[i]!.hue!;
    const holding = heldBy(made, i, { ...env, numbers: { ...numbers, "at.x": local.x, "at.y": local.y }, values: handed }, values, spaced, making, gives?.[i]);
    const handedMoves = Object.fromEntries(Object.entries(doing.moves).filter(([key]) => !(FRAME as readonly string[]).includes(key)));
    // A copy whose place moves is a pivot, what it holds nested in it, unless it holds one shape at its
    // middle, which takes the moves as its own; else what it holds is placed directly.
    let inner: Anchored;
    let handedFrame: FrameMoves | undefined;
    const placeMoves = FRAME.some((key) => isLive(local[key]) || (doing.moves[key] ?? []).some((move) => move.amount !== 0));
    if (placeMoves && loneShape(holding.map((held) => held.made), making)) {
      inner = { frame: composeLive(at.frame, local, sums), anchor: at.anchor };
      handedFrame = { moves: Object.fromEntries(FRAME.map((key) => [key, doing.moves[key] ?? []])), outer: at.frame as Frame };
    } else if (placeMoves) {
      const pivot = pivotAt(`${name} ${i + 1} (pivot)`, composeLive(at.frame, local, sums), at.anchor, making);
      for (const key of FRAME) moveLinks(pivot, key, doing.moves[key] ?? [], making);
      inner = { frame: HOME, anchor: pivot };
    } else inner = { frame: compose(at.frame as Frame, local as Frame), anchor: at.anchor };
    // What is clipped is clipped to the last before it on this copy that is not.
    let base = -1;
    const looks = holding.map(({ made: held }) => looksOf((isShapeMade(held) ? held : held.path) ?? {}));
    for (const [k, { key: child, made: held, env: its, fit, given }] of holding.entries()) {
      const clipped = looks[k]!.clip !== undefined;
      if (!clipped) base = k;
      const over = clipped && base < 0 ? { layers: {}, unclipped: true } : !clipped && looks[k + 1]?.clip !== undefined ? { layers: {}, whole: true } : undefined;
      const [turn, scale] = [given?.turn ?? 0, given?.scale ?? 1];
      let slot = turn === 0 && scale === 1 ? inner.frame : composeLive(inner.frame, { x: 0, y: 0, angle: turn, scale }, sums);
      let anchor = inner.anchor;
      // Turned or scaled as it runs: one shape takes that itself, anything else is nested in what does.
      if (FRAME.some((key) => isLive(slot[key])) && !(isShapeMade(held) || loneKind(held, making.registry) !== undefined)) {
        anchor = pivotAt(`${name} ${i + 1}${child === "" ? "" : ` ${child}`} (turned)`, slot, anchor, making);
        slot = HOME;
      }
      // What the copy beside this one calls the same thing, for a formula that reads a neighbour as it moves.
      const beside = on === 0 ? { beside: (j: number) => `${name} ${j + 1}${child === "" ? "" : ` ${child}`}` } : {};
      make(held, `${name} ${i + 1}${child === "" ? "" : ` ${child}`}`, { frame: fit === undefined ? slot : composeLive(slot, fit, sums), anchor }, { ...its, ...beside, on: `${name} ${i + 1}` }, handedMoves, depth + 1, making, handedFrame, given === undefined ? over : { ...(over ?? { layers: {} }), given });
    }
  }
}

// ---------------------------------------------------------------- slots

/** Before the name of a value a group hands down, beside the value: which of a copy's values are a group's own word, and no step's; and before what sets it, among the group's controls. */
export const HANDED = "all.";
/** What a group may say for all in it: colours, a stroke, a shadow, corners. How much of a thing shows is each thing's own, the group's opacity being of all of it as one picture. */
export const isHanded = (key: string): boolean => /^(?:(?:fill|stroke|shadow)\.[lch]|fillAmount|strokeWidth|shadow(?:Amount|X|Y|Blur)|rounding)$/.test(key);
/** Of a library shape's values, those that are only what it starts as: its colours and its stroke's width. That it is hollow is what it is. */
const isStart = (key: string): boolean => key === "strokeWidth" || /^(?:fill|stroke|shadow)\.[lch]$/.test(key);
const startsOf = (properties: Readonly<Record<string, Formula>> | undefined): Pick<ShapeMade, "starts"> => {
  const starts = Object.entries(properties ?? {}).filter(([key]) => isStart(key));
  return starts.length === 0 ? {} : { starts: Object.fromEntries(starts) };
};
/** Whether a shape's own `key` is still what it started as, or not said at all. */
const unchosen = ({ properties, starts }: ShapeMade, key: string): boolean => properties?.[key] === undefined || properties[key] === starts?.[key];

/** What a group says for all in it, worked out for one of its copies; one that something moves goes on from what is written. */
function handsHere(made: Arrangement, env: Env, making: Making): [string, Val][] {
  const driven = Object.entries(making.live?.get(made)?.knobs ?? {}).filter(([key]) => isHanded(key));
  if (made.hands === undefined && driven.length === 0) return [];
  const scope = scopeOf(env);
  const out = new Map<string, Val>(Object.entries(made.hands ?? {}).map(([key, written]) => [key, workOut(withOwnIn(written, making), scope, making.sums, making.functions)]));
  for (const [key, by] of driven) {
    const was = out.get(key);
    out.set(key, was === undefined || was === by.at ? by : making.sums.add(was, making.sums.subtract(by, by.at)));
  }
  return [...out];
}

/** An arrangement's copies' numbers as what they hold reads them: `parent.` before each, but for what the scene is doing and an emitter's times, which are its own until it is an emitter itself. */
const handedNumbers = (numbers: Vals): Record<string, Val> =>
  Object.fromEntries(Object.entries(numbers).flatMap(([key, value]): [string, Val][] => (key.startsWith("sense.") ? [[key, value]] : THROWN.includes(key) ? [[key, value], [`parent.${key}`, value]] : [[`parent.${key}`, value]])));
const THROWN: readonly string[] = [...EMITTED, "throw.now"];

/** An emitter's clock and how long its copies live, from what the group knows. */
function emittingOf(made: Arrangement, emits: Emits, count: number, env: Env, making: Making): Emitting {
  const driven = making.live?.get(emits)?.knobs;
  // A hold it is thrown by is the hold itself, as a motion's is: eased, it would be the same hold still when held again.
  // Each reads the others that are numbers.
  const { "hold.played": held, ...known } = scopeOf(env);
  const beside = (key: keyof Emits): Vals => Object.fromEntries(Object.entries(emits).filter(([other, value]) => other !== key && typeof value === "number"));
  const scopeFor = (key: keyof Emits): Vals => ({ ...known, ...(held === undefined ? {} : key === "on" ? { hold: held } : { "hold.played": held }), ...beside(key) });
  const read = (key: keyof Emits): Val | undefined => driven?.[key] ?? (emits[key] === undefined ? undefined : workOut(withOwnIn(emits[key]!, making), scopeFor(key), making.sums, making.functions));
  // A life written as a formula may come to nothing where nobody plays: kept within what it may be.
  const { min, max } = EMITS.life.range!;
  const life = typeof emits.life === "string" ? making.sums.clamp(read("life")!, min, max) : read("life")!;
  making.emits = true;
  if (!(atRest(life) > 0)) throw new Error(`what "${making.root}" throws lives ${atRest(life)} seconds: it must be more than 0`);
  return emitted({ count, life, rate: read("rate"), on: read("on"), pace: read("pace") }, making.sums, making.emit);
}
/** Leave out the nodes nothing comes to read: an emitter's copies have numbers their formulas may not ask for, each worked out every step. */
function prune({ nodes, links }: Making): void {
  const read = new Set<string>();
  const next = links.map((link) => link.from);
  for (let id = next.pop(); id !== undefined; id = next.pop()) {
    if (read.has(id) || !Object.hasOwn(nodes, id)) continue;
    read.add(id);
    // Every name it holds: a setting that is no node's name leads nowhere.
    const names = (part: unknown): void => {
      if (typeof part === "string") next.push(part);
      else if (typeof part === "object" && part !== null) Object.values(part).forEach(names);
    };
    names(nodes[id]);
  }
  for (const id of Object.keys(nodes)) if (!read.has(id)) delete nodes[id];
}
const withOwnIn = (formula: Formula, making: Making): Formula => (typeof formula === "string" ? withOwn(formula, making.use.functions) : formula);

/** What the steps set that is handed on to what a copy holds: all but its place and its room. */
const handedDown = (values: Readonly<Record<string, Val>>): Record<string, Val> => Object.fromEntries(Object.entries(values).filter(([key]) => !(FRAME as readonly string[]).includes(key) && !key.startsWith("room.") && !key.startsWith("slot.")));

/** What fills a slot, and what it reads; what is no slot is itself, and a slot nothing fills is undefined. */
function filling(made: Made, env: Env): { made: Exclude<Made, Hole>; env: Env; own: boolean } | undefined {
  // Held here, or put in the slot by what uses it; not what the slot holds until then.
  let own = true;
  while (isHole(made)) {
    const given: Made | undefined = env.fill !== undefined && Object.hasOwn(env.fill.with, made.slot) ? env.fill.with[made.slot] : undefined;
    if (given !== undefined) {
      const { env: outer } = env.fill!;
      // What the template drew there, changed: it reads what that read, and is no more fitted than that was.
      if (given.template !== true) env = { numbers: env.numbers, values: env.values, knobs: outer.knobs, base: env.base ?? 0, ...(outer.fill === undefined ? {} : { fill: outer.fill }) };
      [made, own] = [given, given.template !== true];
    } else if (made.else !== undefined) [made, own] = [made.else, false];
    else return undefined;
  }
  return { made, env, own };
}

/** What a copy holds: each thing whose `where` holds for it, a slot's filler in its place, and how it is fitted. */
interface Holds {
  readonly key: string;
  readonly made: Exclude<Made, Hole>;
  readonly env: Env;
  readonly fit?: Frame;
  /** What its copy gives it, that is not yet in its room; and where the edges it stands by are, from its own middle. */
  readonly given?: Here & { readonly edge?: { readonly x: number; readonly y: number } };
}

/** What each copy gives what is on it (`Arrangement.gives`), by where they all are at rest; undefined where it gives nothing. */
function givesOf(made: Arrangement, count: number, laid: Laid, env: Env, making: Making, name: string, at: Anchored, depth: number): Here[] | undefined {
  const given = (Object.entries(made.gives ?? {}) as [Look, NonNullable<Gives[Look]>][]).map(([look, one]) => [look, typeof one === "string" ? withOwn(one, making.use.functions) : one] as const);
  if (given.length === 0) return undefined;
  for (const [look, one] of given) {
    if (!Object.hasOwn(LOOKS, look)) throw new Error(`the arrangement "${making.root}" gives "${look}", which is nothing a slot has`);
    checkGiven(look, one);
  }
  const spots = spotsOf(made, count, laid, env, making);
  const all = given.map(([look, one]) => [look, givenEach(one, spots, LOOKS[look])] as const);
  // Those that follow the touch: at rest as if touched at the middle, off that by what the running scene says.
  const looks = Object.fromEntries(given.filter(([, one]) => typeof one === "object" && one.along === "touch")) as Partial<Record<Look, Across>>;
  if (Object.keys(looks).length > 0) {
    const reach = depth === 0 ? made.reach ?? making.use.reach ?? {} : made.reach ?? {};
    making.touching.push({ name, on: at.anchor, frame: Object.fromEntries(FRAME.map((key) => [key, atRest(at.frame[key])])) as unknown as Frame, copies: spots.map((spot, i) => ({ ...copyScope(spot, i, spots.length), u: spot.u })), looks, reach });
  }
  const live = (look: Look, i: number, rest: number): Val => (Object.hasOwn(looks, look) ? making.sums.add({ ref: offBy(name, i, look), at: 0 }, rest) : rest);
  return spots.map((_, i) => Object.fromEntries(all.map(([look, each]) => [look, live(look, i, each[i]!)])));
}

/** What of `here` a thing held takes: not what it has of its own. */
function takenBy(here: Here | undefined, own: readonly Look[] | undefined): Here | undefined {
  if (here === undefined || own === undefined || own.length === 0) return here;
  const its = Object.fromEntries(Object.entries(here).filter(([look]) => !own.includes(look as Look)));
  return Object.keys(its).length === 0 ? undefined : its;
}

/** Whether copy `i` holds `held`. It goes by which copy it is, however far along the path it has been moved. */
function holdsHere(held: Made, i: number, env: Env, making: Making): boolean {
  if (held.where === undefined) return true;
  const n = atRest(env.numbers.n!);
  return atRest(picks(held.where, { ...env, numbers: { ...env.numbers, i, t: i / n, u: n > 1 ? i / (n - 1) : 0 } }, making)) !== 0;
}

function heldBy(made: Arrangement, i: number, env: Env, values: Readonly<Record<string, Val>>, spaced: number, making: Making, here?: Here): Holds[] {
  const out: Holds[] = [];
  for (const [key, held] of Object.entries(made.each)) {
    if (!holdsHere(held, i, env, making)) continue;
    const its = filling(held, env);
    if (its === undefined) continue;
    const own = its.made.own ?? held.own;
    const given = takenBy(here, own);
    if (own?.includes("hue") === true && its.env.values["given.hue"] !== undefined) {
      const { "given.hue": _hue, ...values } = its.env.values;
      its.env = { ...its.env, values };
    }
    // A slot's own fit is for what is put there: what it holds until then is as it was written.
    const how = its.made.fit ?? (its.own ? held.fit : undefined);
    if (how === undefined) {
      // A component's own contents are where it is: its room is theirs.
      const room = made.open === true ? Object.fromEntries(["room.w", "room.h"].filter((name) => values[name] !== undefined).map((name) => [name, values[name]!])) : {};
      out.push({ key, made: its.made, env: Object.keys(room).length === 0 ? its.env : { ...its.env, values: { ...its.env.values, ...room } }, ...(given === undefined ? {} : { given }) });
      continue;
    }
    const room = { w: atRest(values["slot.w"] ?? spaced), h: atRest(values["slot.h"] ?? spaced) };
    const align = its.made.align ?? held.align ?? [0, 0];
    // One shape is as large as the slot and made that much higher and wider itself, so what moves its height moves it
    // from there; anything else is given a room that much higher and wider.
    const { height = 1, width = 1, ...rest } = given ?? {};
    const itself = loneKind(its.made, making.registry)?.properties.tall !== undefined;
    const cut = !itself && how !== "own" ? { w: room.w * Math.max(atRest(width), 0.001), h: room.h * Math.max(atRest(height), 0.001) } : room;
    const { frame, given: reads, edge } = fitIn(its.made, its.env, cut, how, its.made.share ?? held.share, align, making);
    const [dx, dy] = [((room.w - cut.w) / 2) * align[0], ((room.h - cut.h) / 2) * align[1]];
    const fit = dx === 0 && dy === 0 ? frame : { ...(frame ?? HOME), x: (frame?.x ?? 0) + dx, y: (frame?.y ?? 0) + dy };
    // Aligned, it stands by its edge whatever moves its height or width, given one or not.
    const stands = itself && (align[0] !== 0 || align[1] !== 0) && edge !== undefined;
    const passed = given === undefined ? (stands ? { edge } : undefined) : cut === room ? { ...given, ...(edge === undefined ? {} : { edge }) } : rest;
    out.push({ key, made: its.made, env: { ...its.env, values: { ...its.env.values, ...reads } }, ...(fit === undefined ? {} : { fit }), ...(passed === undefined ? {} : { given: passed }) });
  }
  return out;
}

/** The numbers a layout gives each copy, by its index (between two copies, in between): its room's middle and size; none but in a row, a column, cells or a stack. */
type Cells = (at: number) => Readonly<Record<string, Val>>;
const CELL = ["cell.x", "cell.y", "cell.w", "cell.h", "box.w", "box.h"] as const;
const NO_CELLS: Cells = () => ({});

function cellsOf(made: Arrangement, count: number, env: Env, making: Making, liveFor?: (i: number) => ReadonlyMap<object, Driven> | undefined): Cells {
  const { registry, sums } = making;
  const step = (made.steps ?? []).find((step): step is EntryUse => isEntryUse(step) && step.off !== true && registry.entries?.[step.use]?.container !== undefined);
  if (step === undefined) return NO_CELLS;
  if (registry.layOut === undefined) throw new Error(`"${step.use}" lays out rooms, and the registry has nothing to lay them out with`);
  const entry = entryOf(step.use, registry);
  const by = entry.container!;
  const knobs = knobsOf(step, entry, { ...env, numbers: { ...env.numbers, ...copyNumbers(0, count, hash(0)) } }, making);
  const [w, h] = [atRest(env.values["room.w"] ?? 0), atRest(env.values["room.h"] ?? 0)];
  const box = { by, width: w > 0 ? w : knobs.width ?? 0, height: h > 0 ? h : knobs.height ?? 0, gap: knobs.gap ?? 0, padding: knobs.padding ?? 0, columns: atRest(knobs.columns ?? 1) };
  const items = Array.from({ length: count }, (_, i): LiveItem => {
    if (by !== "row" && by !== "column") return { grow: 1 };
    const its: Env = { ...env, numbers: { ...env.numbers, ...copyNumbers(i, count, hash(i)) } };
    const here = Object.values(made.each).filter((one) => holdsHere(one, i, its, making)).map((one) => ({ one, filled: filling(one, its)?.made }));
    // How much it grows is said where it is held, else by what fills the slot.
    const held = here.map(({ one, filled }) => (one.grow !== undefined ? one : filled)).filter((one): one is Exclude<Made, Hole> => one?.grow !== undefined);
    const grow = held.length === 0 ? 1 : Math.max(...held.map((one) => one.grow!));
    // Played, the copy takes more: as far as what drives it has moved from rest.
    const live = liveFor?.(i);
    const more = live === undefined ? [] : here.flatMap(({ filled }) => {
      const driven = filled === undefined ? undefined : live.get(filled)?.held.grow;
      return driven === undefined ? [] : [sums.add(driven, -driven.at)];
    });
    if (grow > 0) return { grow, ...(more.length === 0 ? {} : { more: more.reduce((sum, one) => sums.add(sum, one)) }) };
    // Not growing at all, it is as long as what it holds is.
    const lengths = held.map((one) => {
      const its_ = filling(one, its);
      const size = its_ === undefined ? undefined : sizeOf(its_.made, its_.env, making, true);
      return size === undefined ? 0 : by === "row" ? size.w : size.h;
    });
    return { grow: 0, size: Math.max(...lengths) };
  });
  // Less than 1 between them would leave some of the box empty, as CSS has it.
  const grown = items.reduce((sum, item) => sum + item.grow, 0);
  const sharing = grown > 0 && grown < 1 ? items.map((item) => ({ ...item, grow: item.grow / grown })) : items;
  const inside = (side: Val) => sums.max(sums.add(side, sums.multiply(box.padding, -2)), 1);
  const rooms = roomsOf(registry.layOut, box, sharing, sums).map(({ x, y, w, h }) => ({ "cell.x": x, "cell.y": y, "cell.w": w, "cell.h": h, "box.w": inside(box.width), "box.h": inside(box.height) }));
  return (at) => {
    const from = Math.min(Math.max(Math.floor(at), 0), count - 1);
    const past = at - from;
    if (past === 0) return rooms[from]!;
    // Past the last, on the way it was going.
    const [a, b, t] = from + 1 < count ? [rooms[from]!, rooms[from + 1]!, past] : [rooms[Math.max(0, from - 1)]!, rooms[from]!, 1 + past];
    return Object.fromEntries(CELL.map((key) => [key, sums.mix(a[key], b[key], t)]));
  };
}

/** The mean distance from each point to its nearest other, over the first 200; 0 for fewer than two. */
export function spacing(points: readonly GuidePoint[]): number {
  const take = points.slice(0, 200);
  if (take.length < 2) return 0;
  let sum = 0;
  for (const p of take) {
    let best = Infinity;
    for (const q of take) if (q !== p) best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y));
    sum += Number.isFinite(best) ? best : 0;
  }
  return sum / take.length;
}

/** How far apart an arrangement's copies are at rest, when something it holds is fitted to that; 0 when nothing is. */
function roomOf(made: Arrangement, count: number, laid: Laid, env: Env, making: Making): number {
  if (count < 2 || !Object.values(made.each).some((held) => {
    const its = filling(held, env);
    return its !== undefined && (its.made.fit ?? (its.own ? held.fit : undefined)) !== undefined;
  })) return 0;
  return spacing(spotsOf(made, count, { ...laid, along: 0 }, env, making, 200));
}

/** Where an arrangement's copies are at rest, the first `most` of them, and how far along each is. */
function spotsOf(made: Arrangement, count: number, laid: Laid, env: Env, making: Making, most = Infinity): Spot[] {
  const { env: still, making: aside } = atStill(env, making);
  const steps = (made.steps ?? []).filter((step) => step.off !== true && !isMoveStep(step));
  const cells = cellsOf(made, count, still, aside);
  const on = atRest(laid.along) * count;
  const life = lifeOf(made, scopeOf(still), making.functions, making.use.functions);
  return Array.from({ length: Math.min(count, most) }, (_, i) => {
    const at = on === 0 ? i : (((i + on) % count) + count) % count;
    const values: Record<string, Val> = { ...still.values, ...HOME };
    const numbers = { ...still.numbers, ...copyNumbers(at, count, hash(i), life), ...cells(at) };
    for (const step of steps) runStep(step, { ...still, numbers, values }, { values, moves: {} }, aside);
    return { x: atRest(values.x!) * atRest(laid.wide), y: atRest(values.y!) * atRest(laid.tall), u: numbers.u };
  });
}

/** What is worked out aside, as everything is at rest: for a size, a distance. */
function atStill(env: Env, making: Making): { env: Env; making: Making } {
  const still = (one: Env): Env => ({ ...one, numbers: restsOf(one.numbers), knobs: restsOf(one.knobs), values: { ...restsOf(one.values) }, ...(one.fill === undefined ? {} : { fill: { ...one.fill, env: still(one.fill.env) } }) });
  return { env: still(env), making: { ...makingFor(making.registry, "aside", { count: 1, each: {} }, making.functions), sizes: making.sizes, uses: making.uses } };
}

/** A box round something: its middle and its size. */
export interface Size {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** How much of a room what is fitted in it takes, unless it says: neighbours stay apart. */
const FITS = 0.88;

/** What `made` is given in a room: the frame that puts it there, and what it reads (the room, a shape's stretch). */
function fitIn(made: Exclude<Made, Hole>, env: Env, room: { readonly w: number; readonly h: number }, how: Fit, share: number | undefined, align: Align = [0, 0], making: Making): { frame?: Frame; given: Record<string, number>; edge?: { x: number; y: number } } {
  if (!(room.w > 0) || !(room.h > 0)) return { given: {} };
  const part = Math.min(1, Math.max(0.01, share ?? (how === "fill" ? 1 : FITS)));
  const [w, h] = [room.w * part, room.h * part];
  const given = { "room.w": w, "room.h": h };
  if (how === "fill" && readsRoom(made, making.registry)) return { given };
  const size = sizeOf(made, env, making, how === "own");
  if (size === undefined) return { given };
  const over = (whole: number, its: number, to: number) => ((whole - its) / 2) * to;
  // One shape is made that large itself, its scale left for what moves it: a scale has its limits.
  const alone = loneKind(made, making.registry)?.reach !== undefined;
  // Where it stands in its room, from its own middle: what it is made higher or wider from (`shape`).
  const edge = (scale: number, wide = 1) => ({ x: (size.x + (align[0] * size.w) / 2) * (alone ? scale : 1) * wide, y: (size.y + (align[1] * size.h) / 2) * (alone ? scale : 1) });
  const at = (scale: number, more: Record<string, number> = {}) => ({ edge: edge(scale), frame: { x: over(room.w, size.w * scale, align[0]) - size.x * scale, y: over(room.h, size.h * scale, align[1]) - size.y * scale, angle: 0, scale: alone ? 1 : scale }, given: { ...more, ...(alone && scale !== 1 ? { "room.fit": scale } : {}) } });
  if (how === "own") return at(1, given);
  if (how === "fill" && size.w > 0 && size.h > 0 && stretches(made, making.registry)) {
    const scale = h / size.h;
    const stretch = w / (size.w * scale);
    return { edge: edge(scale, stretch), frame: { x: over(room.w, w, align[0]) - size.x * scale * stretch, y: over(room.h, h, align[1]) - size.y * scale, angle: 0, scale: alone ? 1 : scale }, given: { "room.wide": stretch, ...(alone ? { "room.fit": scale } : {}) } };
  }
  const kind = loneKind(made, making.registry);
  if (how === "fill" && kind?.reach !== undefined && kind.thick !== undefined) {
    // A stroke lies along the room's longer side, as thick as the other.
    const [long, thick] = [Math.max(w, h), Math.min(w, h)];
    const [x, y] = [over(room.w, w, align[0]), over(room.h, h, align[1])];
    return { frame: w >= h ? { x: x - long / 2, y, angle: 0, scale: 1 } : { x, y: y - long / 2, angle: 90, scale: 1 }, given: { ...given, "room.long": long, "room.thick": thick } };
  }
  const scale = Math.min(size.w > 0 ? w / size.w : Infinity, size.h > 0 ? h / size.h : Infinity);
  return Number.isFinite(scale) ? at(scale) : { given };
}

/** Whether a thing lays its copies out by the room it is in: a layout that reads it, or a component holding one. */
function readsRoom(made: Made, registry: Registry): boolean {
  for (let k = 0; k < 64 && isEntryUse(made); k++) {
    const entry = registry.entries?.[made.use];
    if (entry === undefined) return false;
    if (entry.group === "component") made = { ...(entry.makes as Arrangement), open: true };
    else made = entry.makes as Made;
  }
  if (!isArrangement(made)) return false;
  const names = namesRead(made.steps ?? [], registry);
  return names.has("cell.w") || names.has("room.w") || names.has("room.h") || (made.open === true && Object.values(made.each).some((held) => held.fit === undefined && readsRoom(held, registry)));
}

/** The kind of what is one shape; undefined for what is more. */
function loneKind(made: Made, registry: Registry): ComponentKind | undefined {
  for (let k = 0; k < 64 && isEntryUse(made); k++) made = (registry.entries?.[made.use]?.makes ?? { count: 1, each: {} }) as Made;
  return isShapeMade(made) ? registry.components?.[made.kind] : undefined;
}

/** Whether a thing is one shape whose width can be stretched, and says no stretch of its own but for what `fits` it. */
function stretches(made: Made, registry: Registry): boolean {
  for (let k = 0; k < 64 && isEntryUse(made); k++) made = (registry.entries?.[made.use]?.makes ?? { count: 1, each: {} }) as Made;
  return isShapeMade(made) && (made.fits !== undefined || (made.properties?.stretch === undefined && made.properties?.tall === undefined)) && registry.components?.[made.kind]?.properties.stretch !== undefined;
}

/** The box round what `made` makes by itself, at rest, without where it was put; nor how large a shape was then made, which is over what fits, unless `sized`. */
function sizeOf(made: Exclude<Made, Hole>, env: Env, making: Making, sized = false): Size | undefined {
  let known = making.sizes.get(made);
  if (known === undefined) making.sizes.set(made, (known = new Map()));
  const aside = atStill(env, making);
  const key = JSON.stringify([sized, aside.env.knobs]);
  if (known.has(key)) return known.get(key);
  let plain: Made;
  if (isShapeMade(made)) plain = { ...made, properties: Object.fromEntries(Object.entries({ ...made.properties, ...(sized ? {} : made.fits) }).filter(([name]) => !(FRAME as readonly string[]).includes(name))) };
  else {
    const { path: _path, ...rest } = made as EntryUse | Arrangement;
    const { size: _size, ...knobs } = (rest as EntryUse).knobs ?? {};
    plain = !sized && isEntryUse(made) && entryOf(made.use, making.registry).group === "shape" ? ({ ...rest, knobs } as Made) : (rest as Made);
  }
  make(plain, "it", { frame: HOME, anchor: undefined }, aside.env, {}, 1, aside.making);
  const size = boxRound(aside.making.out, making.registry);
  known.set(key, size);
  return size;
}

/** The box round all a group makes, at rest, in its own frame; undefined when nothing in it has one. */
export function sizeOfGroup(written: ArrangementRoot, registry: Registry): Size | undefined {
  const root = rootWritten(written, registry);
  const { parent: _parent, path: _path, reach: _reach, ...made } = root;
  try {
    return sizeOf(made as Exclude<Made, Hole>, { numbers: {}, knobs: {}, values: {} }, makingFor(registry, "size", root, FUNCTIONS));
  } catch {
    return undefined;
  }
}

/** The box round components at rest; undefined when none has a box. */
function boxRound(components: Readonly<Record<string, ComponentUse>>, registry: Registry): Size | undefined {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  const frames: Record<string, Frame> = {};
  for (const [name, use] of Object.entries(components)) {
    const rest = (key: string, otherwise: number) => (use.properties?.[key] as { rest?: number } | undefined)?.rest ?? otherwise;
    const frame = (frames[name] = compose(use.parent === undefined ? HOME : frames[use.parent]!, { x: rest("x", 0), y: rest("y", 0), angle: rest("angle", 0), scale: rest("scale", 1) }));
    const kind = registry.components?.[use.kind];
    if (kind?.box === undefined) continue;
    const scope = Object.fromEntries(Object.entries(kind.properties).map(([key, property]) => [key, rest(key, property.rest)]));
    const at = (formula: Formula) => evaluate(formula, scope);
    const sides = { left: at(kind.box.left), right: at(kind.box.right), top: at(kind.box.top), bottom: at(kind.box.bottom) };
    for (const x of [sides.left, sides.right]) {
      for (const y of [sides.top, sides.bottom]) {
        const corner = compose(frame, { x, y, angle: 0, scale: 1 });
        left = Math.min(left, corner.x);
        right = Math.max(right, corner.x);
        top = Math.min(top, corner.y);
        bottom = Math.max(bottom, corner.y);
      }
    }
  }
  return left <= right && top <= bottom ? { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top } : undefined;
}

/** How something on a copy meets the others there. */
function looksIn(looks: Looks | undefined, { unclipped }: Overridden): Looks {
  const { clip, ...rest } = looksOf(looks ?? {});
  return clip === undefined || unclipped === true ? rest : { ...rest, clip };
}

/** An unseen pivot at `placed`, for what it holds to nest in; its name. */
/** Whether a path draws itself: a stroke or a fill of its own above nothing, or one that something moves. */
function drawsItself(registry: Registry, path: PathSettings | undefined, driven?: Vals): boolean {
  return (registry.components?.[PATH]?.seenBy ?? []).some((key) => driven?.[key] !== undefined || ((path as Readonly<Record<string, unknown>> | undefined)?.[key] as number | undefined ?? 0) > 0);
}

function pivotAt(pivot: string, placed: LiveFrame, anchor: string | undefined, making: Making, opacity: Val = 1, looks: Looks = {}): string {
  if (Object.hasOwn(making.out, pivot)) throw new Error(`the arrangement "${making.root}" makes "${pivot}" twice`);
  const properties = Object.fromEntries(FRAME.map((key) => [key, settle(pivot, key, placed[key], making)]));
  if (opacity !== 1) properties.opacity = settle(pivot, "opacity", opacity, making);
  making.out[pivot] = { kind: PIVOT, properties, made: making.root, ...(anchor === undefined ? {} : { parent: anchor }), ...looksOf(looks) };
  return pivot;
}

/** What groups give a copy: each property's values in order, each with the weight it is mixed in by, and a shape held instead. */
interface Overridden {
  readonly layers: Readonly<Record<string, readonly { readonly value: Val; readonly weight: Val }[]>>;
  readonly holds?: Made;
  /** The shape's own place on its copy, how much of it shows and how it meets the others, for a library shape's use. */
  readonly place?: LiveFrame;
  readonly opacity?: Val | undefined;
  readonly looks?: Looks | undefined;
  /** One of its copy's is clipped to it, so it is one layer; and there is nothing for it to be clipped to itself. */
  readonly whole?: boolean;
  readonly unclipped?: boolean;
  /** Its driven properties: how far each is from its rest is added to every copy's. */
  readonly driven?: Readonly<Record<string, Live>>;
  /** What its copy gives it (`Arrangement.gives`): over its own, under what a group of copies sets, and its height and width over all. */
  readonly given?: Holds["given"];
  /** And its groups', each by how much the group picks the copy. */
  readonly groups?: readonly { readonly driven: Readonly<Record<string, Live>>; readonly weight: Val }[];
}

/** How much a group picks a copy: 0 or 1, or for a weighted group its weight, held from 0 to 1. */
function weightOf(group: Override, env: Env, making: Making): Val {
  if (group.off === true) return 0;
  if (group.weighted !== true || typeof group.where === "object") return picks(group.where, env, making);
  const w = workOut(group.where, scopeOf(env), making.sums, making.functions);
  if (isLive(w)) return making.sums.clamp(w, 0, 1);
  return Number.isFinite(w) ? Math.min(1, Math.max(0, w)) : 0;
}

function overridden(groups: readonly Override[], env: Env, making: Making, before: Overridden): Overridden {
  const layers: Record<string, { value: Val; weight: Val }[]> = Object.fromEntries(Object.entries(before.layers).map(([key, list]) => [key, [...list]]));
  let holds = before.holds;
  const moved = [...(before.groups ?? [])];
  for (const group of groups) {
    const weight = weightOf(group, env, making);
    if (!isLive(weight) && weight <= 0) continue;
    if (group.holds !== undefined && atRest(weight) >= 0.5) holds = group.holds;
    for (const [key, formula] of Object.entries(group.set)) (layers[key] ??= []).push({ value: workOut(formula, scopeOf(env), making.sums, making.functions), weight });
    const driven = making.live?.get(group)?.values;
    if (driven !== undefined) moved.push({ driven, weight });
  }
  const { holds: _holds, ...rest } = before;
  return { ...rest, layers, ...(holds === undefined ? {} : { holds }), ...(moved.length === 0 ? {} : { groups: moved }) };
}

/** How much each of a shape's groups picks a copy, its numbers given (`slotsOf`'s copies): 0 to 1. */
export function groupWeights(groups: readonly Override[], scope: Scope, registry: Registry): number[] {
  const making = makingFor(registry, "groups", { count: 1, each: {} }, FUNCTIONS);
  const env: Env = { numbers: scope, knobs: {}, values: {} };
  return groups.map((group) => {
    try {
      return atRest(weightOf(group, env, making));
    } catch {
      return 0;
    }
  });
}

/** Which of a shape's groups pick a copy, its numbers given (`heldCopies`): for the scene's rings and a copy's cascade. */
export function groupsPicking(groups: readonly Override[], scope: Scope, registry: Registry): boolean[] {
  return groupWeights(groups, scope, registry).map((w) => w > 0);
}

function shape(given: ShapeMade, name: string, at: Anchored, env: Env, moves: Readonly<Record<string, readonly Move[]>>, making: Making, frameMoves?: FrameMoves, overIn: Overridden = { layers: {} }): void {
  const kinds = making.registry.components ?? {};
  if (!Object.hasOwn(kinds, given.kind)) throw new Error(`no component kind is called "${given.kind}"`);
  const kind = kinds[given.kind]!;
  const properties_ = curved(given.properties, kind, making.use.functions);
  const made: ShapeMade = properties_ === given.properties ? given : { ...given, properties: properties_! };
  if (Object.hasOwn(making.out, name)) throw new Error(`the arrangement "${making.root}" makes "${name}" twice`);
  const scope = scopeOf(env);
  const { sums } = making;
  const isPlace = (key: string) => (PLACED as readonly string[]).includes(key) || (key === SENDS && making.registry.sends !== undefined);
  // What was sent is read from where this shape is, not from where its layout has it.
  const { forSent } = sums;
  if (forSent !== undefined) sums.forSent = overSent(() => hereOf(name, making.root, making.stands), making.emit, () => making.quiet.now);
  /** A property before any group: the shape's own formula, else what steps handed down, else (for its place) where it sits. */
  // A formula of the shape's own may call the group's functions and read the shape's other values: a taper reads
  // how long its bar is. Each is worked out once, whatever reads it, and one that comes round to itself is refused.
  const formulas = new Map<string, Val>();
  const reading: string[] = [];
  /**
   * A selector: `previous.length`, the value the copy before this one has, as it is written there (its formula worked
   * out for that copy), and `next` the one after; the first's previous is the last, round and round. Accepted only where
   * there is one to read: a shape that is one of several, and a value its kind has. What is read may not itself read a
   * neighbour, or nothing would ever be worked out.
   */
  /**
   * The copy that sits closest to copy `i`, where the layout puts them at rest: of two as close, the earlier. Known
   * for the copies of the group itself, whose places are worked out before any is made; a group inside a copy is
   * laid out with its copy, so there it is refused.
   */
  const nearestTo = (i: number, n: number): number[] => {
    if (env.numbers["parent.i"] !== undefined) throw new Error(`"nearest" cannot be read here: "${name}" is in a group that is itself a copy, and only the copies of the outermost group know where the others are`);
    const centres = centresOf(making);
    if (centres.length !== n) throw new Error(`"nearest" has nothing to read here: the copies of "${making.root}" have no places of their own`);
    const far = centres.map((centre, j) => (j === i ? Infinity : Math.hypot(centre.x - centres[i]!.x, centre.y - centres[i]!.y)));
    const least = Math.min(...far);
    // All those as near as the nearest, give or take a twentieth, as a state's arrow finds them (chart.ts): in a ring, the two beside it.
    return far.flatMap((d, j) => (d <= least * 1.05 + 1e-9 ? [j] : []));
  };
  /**
   * A selector: `previous.length`, the value the copy before this one has, as it is written there (its formula worked
   * out for that copy), `next` the one after, the first's previous the last, round and round; and `nearest`, the
   * copies closest to it, their values evened out where there are several. Accepted only where there is one to read:
   * a shape that is one of several, and a value its kind has. What is read may not itself read a neighbour, or nothing
   * would ever be worked out.
   */
  const neighbour = (which: (typeof NEIGHBOURS)[number], property: string, seen: readonly string[]): Val => {
    const { i, n } = env.numbers;
    if (typeof i !== "number" || typeof n !== "number" || n < 2) throw new Error(`"${which}" has nothing to read here: "${name}" is not one of several copies`);
    const those = which === "nearest" ? nearestTo(i, n) : [(((i + (which === "next" ? 1 : -1)) % n) + n) % n];
    const valueOf = (j: number, read: string, chain: readonly string[]): Val => {
      const written = made.properties?.[read];
      if (written === undefined) {
        if (!Object.hasOwn(kind.properties, read)) throw new Error(`"${which}.${property}" cannot be read: a ${made.kind} has no "${read}"`);
        return kind.properties[read]!.rest;
      }
      if (typeof written === "number") return written;
      if (chain.includes(read)) throw new Error(`"${read}" of "${name}" reads itself`);
      const text = withOwn(written, making.use.functions);
      const names = namesIn(text);
      if (names.some((one) => NEIGHBOUR.test(one))) throw new Error(`"${which}.${property}" cannot be read: "${read}" itself reads a neighbour, so neither could be worked out first`);
      const there: Vals = { ...scope, i: j, t: j / n, u: n > 1 ? j / (n - 1) : 0, index: j, position: j / n };
      const others: Record<string, Val> = {};
      for (const one of names) if (one !== read && !Object.hasOwn(there, one) && (made.properties?.[one] !== undefined || Object.hasOwn(kind.properties, one))) others[one] = valueOf(j, one, [...chain, read]);
      return workOut(text, { ...there, ...others }, sums);
    };
    // Where something moves that value on this shape's copies (a link on it for every copy, a group's, a step's
    // move), the neighbour's is read as it is while the scene runs: its own property, a step late.
    const moves_ = (written: Val) => Object.hasOwn(overIn.driven ?? {}, property) || (overIn.groups ?? []).some((group) => Object.hasOwn(group.driven, property)) || moves[property] !== undefined || isLive(written);
    const each = those.map((j): Val => {
      const written = valueOf(j, property, seen);
      return !moves_(written) || env.beside === undefined || isLive(written) ? written : { ref: `${env.beside(j)}.${property}`, at: written };
    });
    return each.length === 1 ? each[0]! : sums.multiply(each.reduce((sum, value) => sums.add(sum, value), 0 as Val), 1 / each.length);
  };
  const ownFormula = (key: string, given: Formula): Val => {
    if (typeof given === "number") return given;
    if (formulas.has(key)) return formulas.get(key)!;
    if (reading.includes(key)) throw new Error(`"${key}" of "${name}" reads itself, by way of ${[...reading.slice(reading.indexOf(key) + 1), key].map((one) => `"${one}"`).join(", ")}`);
    reading.push(key);
    const text = withOwn(given, making.use.functions);
    const others: Record<string, Val> = {};
    for (const read of namesIn(text)) {
      const beside = NEIGHBOUR.exec(read);
      if (beside !== null) {
        others[read] = neighbour(beside[1] as "previous" | "next", beside[2]!, []);
        continue;
      }
      // How far this copy is from a tap or a finger: from where its layout put it.
      const far = /^(tap|finger)\.far$/.exec(read)?.[1];
      if (key === SENDS && far === "tap" && env.numbers[TAPPED.x] !== undefined) {
        others[read] = touchedFrom(name, env.numbers[TAPPED.x]!, env.numbers[TAPPED.y]!, making.stands, sums);
        continue;
      }
      if (far !== undefined && env.numbers["at.x"] !== undefined && env.numbers["at.y"] !== undefined) {
        others[read] = farFrom(far as "tap" | "finger", env.numbers["at.x"], env.numbers["at.y"], scope, sums);
        continue;
      }
      if (read === NEAR && env.numbers["at.x"] !== undefined && env.numbers["at.y"] !== undefined) {
        others[read] = nearTo(env.numbers["at.x"], env.numbers["at.y"], scope, making.registry.senses!.near, sums);
        continue;
      }
      if (read === key || Object.hasOwn(env.numbers, read) || Object.hasOwn(env.knobs, read)) continue;
      const other = made.properties?.[read];
      if (other !== undefined) others[read] = ownFormula(read, other);
      else if (!Object.hasOwn(scope, read) && Object.hasOwn(kind.properties, read)) others[read] = kind.properties[read]!.rest;
      // Its place, where none is written on it.
      else if (!Object.hasOwn(scope, read) && Object.hasOwn(making.registry.place ?? {}, read)) others[read] = making.registry.place![read]!.rest;
    }
    // Each tap is one thing sent, and a hold as it is played: neither eased nor held on.
    if (key === SENDS) Object.assign(others, { tap: scope[LANDS]!, hold: scope[PLAYED]! });
    const its = Object.keys(others).length === 0 ? scope : { ...scope, ...others };
    const value = workOut(text, its, sums);
    if (key === SENDS && isLive(value)) {
      making.quiet.now = true;
      const without = workOut(text, its, sums);
      making.quiet.now = false;
      const arrive = sums.subtract(value, without);
      if (isLive(arrive) && !(isLive(without) && without.ref === value.ref)) making.emit({ op: "add", a: arrive.ref, b: 0 }, arrivals(name));
    }
    reading.pop();
    formulas.set(key, value);
    return value;
  };
  const base = (key: string): Val | undefined => {
    const given = made.properties?.[key];
    // A group's word for it, no step's since, over what nobody chose.
    const said = env.values[`${HANDED}${key}`];
    if (said !== undefined && said === env.values[key] && unchosen(made, key)) return said;
    if (given !== undefined) return ownFormula(key, given);
    if (key !== "opacity" && isPlace(key)) return overIn.place?.[key as keyof Frame];
    if (key === "opacity" && overIn.opacity !== undefined) return overIn.opacity;
    return Object.hasOwn(env.values, key) ? env.values[key]! : undefined;
  };
  const restOf = (key: string) => kind.properties[key]?.rest ?? (key === "scale" || key === "opacity" ? 1 : 0);
  const own: Record<string, Val> = {};
  for (const key of new Set([...Object.keys(kind.properties), ...PLACED, SENDS])) {
    const value = base(key);
    if (value !== undefined) own[key] = value;
  }
  // What its copy gives, but for its height and width, which are over all it is.
  const { "given.hue": hue } = env.values;
  if (hue !== undefined && Object.hasOwn(kind.properties, "fill.h")) own["fill.h"] = hue;
  const { given: here } = overIn;
  if (here?.opacity !== undefined) own.opacity = sums.multiply(own.opacity ?? 1, here.opacity);
  // Filling its room, a stroke is as long and as thick as that.
  const { "room.long": long, "room.thick": thick, "room.fit": grown, "room.wide": wider } = env.values;
  if (kind.reach !== undefined && kind.thick !== undefined && long !== undefined && thick !== undefined) [own[kind.reach], own[kind.thick]] = [long, thick];
  // A group's values are the copy's own, over the shape's: each mixed in by its weight, from what it had.
  for (const [key, layers] of Object.entries(overIn.layers)) {
    if (!Object.hasOwn(kind.properties, key) && !isPlace(key)) throw new Error(`a group sets "${key}", which a ${made.kind} does not have`);
    let value: Val = own[key] ?? restOf(key);
    // An angle (a hue, a turn) mixed the short way round: 258 to 20 through 0, not through 140.
    const angle = kind.properties[key]?.type === "angle" || key === "angle";
    for (const layer of layers) {
      if (layer.weight === 1) value = layer.value;
      else if (angle && !isLive(layer.value) && !isLive(value)) value = sums.add(value, sums.multiply(((((layer.value - value) % 360) + 540) % 360) - 180, layer.weight));
      else value = sums.add(value, sums.multiply(sums.subtract(layer.value, value), layer.weight));
    }
    own[key] = value;
  }
  // Made as large as its room.
  if (grown !== undefined && kind.reach !== undefined) own[kind.reach] = sums.multiply(own[kind.reach] ?? restOf(kind.reach), grown);
  if (wider !== undefined) own.stretch = made.fits === undefined ? wider : sums.multiply(own.stretch ?? 1, wider);
  const fitted = { ...(grown === undefined || kind.reach === undefined ? {} : { [kind.reach]: atRest(grown) }), ...(wider === undefined ? {} : { stretch: atRest(wider) }) };
  // How high and wide it is made, before anything moves it: what it stands by is measured from its middle then.
  const before = { tall: atRest(own.tall ?? 1), stretch: atRest(own.stretch ?? 1) };
  // What drives the shape, or a group of its copies: as far as it moves its control from rest, the copy's own moves.
  for (const { driven, weight } of [{ driven: overIn.driven ?? {}, weight: 1 as Val }, ...(overIn.groups ?? [])]) {
    for (const [key, by] of Object.entries(driven)) {
      if (!Object.hasOwn(kind.properties, key) && !isPlace(key)) continue;
      const value: Val = own[key] ?? restOf(key);
      own[key] = value === by.at && weight === 1 ? by : sums.add(value, sums.multiply(sums.subtract(by, by.at), weight));
    }
  }
  for (const [key, side, much] of [["tall", "y", here?.height], ["stretch", "x", here?.width]] as const) {
    const { [key]: was = 1 } = own;
    if ((much === undefined && !isLive(was)) || !Object.hasOwn(kind.properties, key)) continue;
    own[key] = much === undefined ? was : sums.multiply(was, much);
    // It stays standing where it stood, whatever moves it.
    const from = here?.edge?.[side] ?? 0;
    if (from !== 0 && before[key] !== 0) own[side] = sums.add(own[side] ?? 0, sums.multiply(sums.subtract(1, sums.multiply(own[key]!, 1 / before[key])), from));
  }
  // A stroke has a length and a thickness for them: as wide as it is long, along its turn.
  if (kind.reach !== undefined && kind.thick !== undefined && !Object.hasOwn(kind.properties, "tall")) {
    for (const [key, much] of [[kind.reach, here?.width], [kind.thick, here?.height]] as const) if (much !== undefined) own[key] = sums.multiply(own[key] ?? restOf(key), much);
  }
  for (const key of Object.keys(made.properties ?? {})) {
    if (!Object.hasOwn(kind.properties, key) && !isPlace(key)) throw new Error(`a ${made.kind} has no property "${key}"`);
  }
  const placed = composeLive(at.frame, { x: own.x ?? 0, y: own.y ?? 0, angle: own.angle ?? 0, scale: own.scale ?? 1 }, sums);
  const properties: Record<string, { rest: number }> = {};
  for (const property of Object.keys(kind.properties)) if (Object.hasOwn(own, property)) properties[property] = settle(name, property, own[property]!, making);
  for (const key of FRAME) properties[key] = settle(name, key, placed[key], making);
  if (own.opacity !== undefined) properties.opacity = settle(name, "opacity", own.opacity, making);
  if (own[SENDS] !== undefined && own[SENDS] !== 0) properties[SENDS] = settle(name, SENDS, own[SENDS], making);
  if (forSent !== undefined) sums.forSent = forSent;
  making.out[name] = {
    kind: made.kind,
    properties,
    made: making.root,
    ...(made.plays === undefined ? {} : { plays: { ...(env.on === undefined ? {} : { on: env.on }), ...playsOn(made.plays, env.on) } }),
    ...(made.hears === undefined ? {} : { hears: made.hears }),
    ...(at.anchor === undefined ? {} : { parent: at.anchor }),
    ...(Object.keys(fitted).length === 0 ? {} : { fitted }),
    ...looksIn({ ...overIn.looks, ...looksOf(made) }, overIn),
  };
  // Moves handed down to it: those of its properties (a hue, a size); others are not its to take.
  for (const [property, list] of Object.entries(moves)) if (Object.hasOwn(kind.properties, property) || property === "opacity") moveLinks(name, property, list, making);
  // Its copy's place moving: a turn and a scale its own; a move of x or y along the copy's frame's axes.
  if (frameMoves !== undefined) {
    const { moves: place, outer } = frameMoves;
    const turn = (outer.angle * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn) * outer.scale, Math.sin(turn) * outer.scale];
    moveLinks(name, "angle", place.angle ?? [], making);
    moveLinks(name, "scale", place.scale ?? [], making);
    moveLinks(name, "x", place.x ?? [], making, cos);
    moveLinks(name, "y", place.x ?? [], making, sin);
    moveLinks(name, "x", place.y ?? [], making, -sin);
    moveLinks(name, "y", place.y ?? [], making, cos);
  }
}

/** The components with states in `made` that are inside copies of others, by what their controls are named by. */
function instancesIn(made: Made, out = new Set<string>()): Set<string> {
  if (isArrangement(made) && made.instances === true) out.add(made.as!);
  for (const held of [...(isArrangement(made) ? Object.values(made.each) : []), ...(isArrangement(made) || isEntryUse(made) ? Object.values(made.fill ?? {}) : []), ...(isHole(made) && made.else !== undefined ? [made.else] : [])]) instancesIn(held, out);
  return out;
}

/** What an arrangement makes: its components, in order, and the nodes and links that move them. */
export interface Arranged {
  readonly components: Record<string, ComponentUse>;
  /** The unseen components its nested parts are controlled by, besides its own path (`controlsOf`). */
  readonly controls: Record<string, ComponentUse>;
  readonly nodes: Record<string, Node>;
  readonly links: readonly Link[];
  /** What each copy of a group has for itself, by the group, then the control's property it stands for (`ownOf`). */
  readonly own: ReadonlyMap<string, Readonly<Record<string, Property>>>;
  /** What each instance of a component with states is called, by what its controls are named by (`Arrangement.instances`). */
  readonly instances: ReadonlyMap<string, readonly string[]>;
  /** Its layouts whose looks follow the touch. */
  readonly touching: readonly Touching[];
  /** The components whose place on the scene what was sent is read from. */
  readonly stands: ReadonlySet<string>;
}

/**
 * What an entity's arrangement `name` makes: components "<name> <n> <child>
 * ..." for each copy, down to its shapes (and a pivot for each copy whose
 * place moves), and the nodes and links its moves run on. Every formula is
 * worked out here, once; the components' place and properties are rests.
 * Of what is `driven`, a copy reads its own version of what `each` has for its
 * group (the root by its name, or one a component keeps): any control of its
 * steps or of what it holds, but not the group's path itself. `named` is which
 * of the scene's formulas are worked out for each copy of a group, as nodes
 * (`ownOf` of `formulaRef`): what a link or an arrow there reads.
 */
export function arrangeAll(name: string, use: ArrangementRoot, registry: Registry, driven: (property: string) => boolean = () => false, each: ReadonlyMap<string, ReadonlySet<string>> = new Map(), racks: RackWords = new Map(), named: ReadonlyMap<string, readonly string[]> = new Map()): Arranged {
  use = rootWritten(use, registry);
  // The components it uses, put in their places; what of them has controls is only what their own motions are on.
  const written = use;
  use = withComponents(name, use, registry).root;
  const { parent, path } = use;
  let made = madeOf(use);
  const controlled = (rootMade?: Made) => {
    const all = controlsOf(name, use, registry, rootMade);
    return use === written ? all : seenControls(all, controlsOf(name, written, registry), driven, new Set([...each.keys()].map((group) => pathName(group))));
  };
  let controls = controlled();
  const moving = controls.some((control) => control.use !== undefined && control.slots.some((slot) => driven(`${control.component}.${slot.property}`)));
  let live: Map<object, Driven> | undefined;
  const own_ = new Map<string, Record<string, Property>>();
  if (moving) {
    const isIn = each.size === 0 ? () => false : belongsTo(name, made);
    // Each part its own object, so what is driven is found by the part it is on.
    made = JSON.parse(JSON.stringify(made)) as Made;
    controls = controlled(made);
    live = new Map();
    const instanced = instancesIn(made);
    for (const { component, slots, use: control } of controls) {
      if (control === undefined) continue;
      for (const slot of slots) {
        const ref = `${component}.${slot.property}`;
        if (!driven(ref)) continue;
        const part = live.get(slot.part) ?? { knobs: {}, place: {}, values: {}, held: {} };
        part[slot.of][slot.key] = { ref, at: slot.kind.rest };
        live.set(slot.part, part);
        // The group's path, and the knobs of a composition it is, are the group's: worked out before there are copies.
        const groups = slot.part === made ? [] : [...each].filter(([as, has]) => has.has(ref) && (as === name || isIn(as, component) || (component === pathName(as) && ((slot.part as Arrangement).as !== as || (slot.part as Arrangement).instances === true)))).map(([as]) => as);
        // Of groups within each other, a component's instances say, being each copy there is, else the outermost; one slot shown in two apart, each its own.
        const apart = groups.filter((as) => instanced.has(as));
        for (const group of apart.length > 0 ? apart.slice(-1) : groups.filter((as) => !groups.some((other) => other !== as && (other === name || isIn(other, pathName(as)))))) {
          const { type, rest, range } = slot.kind;
          if (!own_.has(group)) own_.set(group, {});
          own_.get(group)![ref] = { rest, ...(type === undefined ? {} : { type }), ...(range === undefined ? {} : { range }) } as Property;
        }
      }
    }
  }
  let making = makingFor(registry, name, use, FUNCTIONS, live);
  making.sums.play = playerFor(registry, name, making.emit);
  // Read by a copy, or a layout's knob on it: from where its layout has it. One shape alone is where it is.
  const { stands, sums: arithmetic, emit, quiet } = making;
  arithmetic.forSent = overSent((scope) => (!isPath ? hereOf(name, name, stands) : scope["at.x"] === undefined || scope["at.y"] === undefined ? undefined : hereAt(scope["at.x"], scope["at.y"], pathName(name), name, stands, arithmetic, emit)), emit, () => quiet.now);
  if (named.size > 0) making.named = named;
  if (own_.size > 0) making.own = new Map([...own_].map(([group, has]) => [group, new Set(Object.keys(has))]));
  // A group of copies has a path, an unseen component they are nested in (docs/path-plan.md): one shape alone has none.
  const isPath = resolvesToArrangement(made, registry);
  const own = Object.fromEntries(controls.flatMap(({ component, use: control }) => (control === undefined ? [] : [[component, parent === undefined || control.parent !== undefined ? control : { ...control, parent }]])));
  let anchor = parent;
  // Where it is and how it is laid, written as formulas: worked out in the scene's own frame. A path's are its unseen
  // component's, so a link on one adds to it, and what is in the group reads it as it is.
  let placed: Record<string, Val> = {};
  if (path?.formulas !== undefined) {
    const { path: _path, ...bare } = use;
    const seen = sensesOf({ ...bare, path: { formulas: path.formulas } }, registry, {}, name, making.sums, making.emit, racks);
    placed = writtenIn(path, (made as Arrangement).count, { numbers: seen, knobs: {}, values: sceneRoom(use, registry) }, making);
    const moves = Object.entries(placed).filter((one): one is [string, Live] => isLive(one[1]));
    if (isPath && moves.length > 0) {
      const part = live?.get(made) ?? { knobs: {}, place: {}, values: {}, held: {} };
      for (const [key, value] of moves) {
        settle(pathName(name), key, value, making);
        part.place[key] = { ref: `${pathName(name)}.${key}`, at: value.at };
      }
      live = new Map(live ?? []);
      live.set(made, part);
      making = { ...making, live };
    }
  }
  if (isPath) making.out[(anchor = pathName(name))] = drawsItself(registry, path, live?.get(made)?.place) ? { ...own[pathName(name)]!, traces: use } : own[pathName(name)]!;
  // What the scene is doing, where a formula reads it: places in the group's own frame, moving as that does.
  const asked = [...new Set([...named.values()].flat())].map((one) => formulaBody(one, registry));
  const senses = sensesOf(asked.length === 0 ? use : { use, asked }, registry, isPath ? { ...frameOf(path), ...live?.get(made)?.place } : {}, name, making.sums, making.emit, racks);
  make(made, name, { frame: isPath ? HOME : { ...frameOf(path), ...placed }, anchor }, { numbers: senses, knobs: {}, values: sceneRoom(use, registry) }, {}, 0, making, undefined, isPath || path === undefined ? undefined : { layers: {}, opacity: placed.opacity ?? path.opacity, looks: looksOf(path) }, laidBy(path, live?.get(made)?.place));
  const { [pathName(name)]: _path, ...inside } = own;
  if (making.emits === true) prune(making);
  return { components: making.out, controls: inside, nodes: making.nodes, links: making.links, own: own_, instances: making.instances, touching: making.touching, stands: making.stands };
}

/** What the scene's formula `name`, one that takes nothing, says: every call in it written out. */
export function formulaBody(name: string, registry: Pick<Registry, "functions">): string {
  const functions = registry.functions ?? {};
  if (!Object.hasOwn(functions, name)) throw new Error(`there is no formula called "${name}"`);
  if (functions[name]!.params.length > 0) throw new Error(`"${name}" takes ${functions[name]!.params.join(" and ")}, so it is no value by itself: only a formula can call it`);
  return withOwn(functions[name]!.body, functions, [name]);
}

/** The scene's formulas `names` as an entity has them, by nodes named `formulaRef`: what is read outside any group's copies. One that `kept` has for each copy and reads the copy is nothing here. */
export function formulaNodes(names: Iterable<string>, registry: Registry, kept: ReadonlySet<string>, racks: RackWords): Record<string, Node> {
  const bodies = [...names].map((name) => [name, formulaBody(name, registry)] as const);
  if (bodies.length === 0) return {};
  const making = makingFor(registry, "formulas ", { count: 1, each: {} }, FUNCTIONS);
  making.sums.play = playerFor(registry, "formulas ", making.emit);
  making.sums.forSent = overSent(undefined, making.emit, () => false);
  const senses = sensesOf({ bodies: bodies.map(([, body]) => body) }, registry, {}, "formulas ", making.sums, making.emit, racks);
  const scope = scopeOf({ numbers: senses, knobs: {}, values: {} });
  for (const [name, body] of bodies) {
    let value: Val = 0;
    try {
      value = workOut(body, scope, making.sums);
    } catch (error) {
      if (!kept.has(name)) throw new Error(`the formula "${name}": ${error instanceof Error ? error.message : String(error)}`);
    }
    making.emit({ op: "add", a: isLive(value) ? value.ref : value, b: 0 }, formulaRef(name));
  }
  return making.nodes;
}

/** The controls of a group whose components are put in place: those of the group as written, and of its components what their motions drive. */
function seenControls(all: readonly Control[], written: readonly Control[], driven: (property: string) => boolean, kept: ReadonlySet<string>): Control[] {
  const own = new Map(written.map((control) => [control.component, new Set(control.slots.map((slot) => slot.property))]));
  const out: Control[] = [];
  const needed = new Set(kept);
  for (const control of [...all].reverse()) {
    const slots = control.slots.filter((slot) => own.get(control.component)?.has(slot.property) === true || driven(`${control.component}.${slot.property}`));
    if (slots.length === 0 && !needed.has(control.component)) continue;
    if (control.use?.parent !== undefined) needed.add(control.use.parent);
    const has = new Set(slots.map((slot) => slot.property));
    const only = <T>(of: Readonly<Record<string, T>> | undefined) => Object.fromEntries(Object.entries(of ?? {}).filter(([key]) => has.has(key)));
    out.unshift({ ...control, slots, ...(control.use === undefined ? {} : { use: { ...control.use, properties: only(control.use.properties), ...(control.use.knobs === undefined ? {} : { knobs: only(control.use.knobs) }), ...(own.has(control.component) ? {} : { inside: true as const }) } }) });
  }
  return out;
}

/** What a root makes, without where it sits. */
function madeOf(root: ArrangementRoot): Made {
  const { parent: _parent, path: _path, reach: _reach, ...made } = root;
  return made as Made;
}

// ---------------------------------------------------------------- controls

/** The unseen component of what a path's copies hold: its properties are the shape's, and moving one moves every copy's. */
export const EACH = "each";
/** The kinds an arrangement makes that are neither seen nor heard. */
export const isUnseen = (kind: string): boolean => kind === PATH || kind === PIVOT || kind === EACH;

/** A property of a control: what it is, and where in the arrangement it is written. */
export interface Slot {
  readonly property: string;
  readonly kind: PropertyKind;
  /** The part of the arrangement it is on, and whether it is a knob there, its place (or along), or a shape's property. */
  readonly part: object;
  readonly of: keyof Driven;
  readonly key: string;
  /** Where its value is written, down from the root; for a property a library shape has no knob for, where the shape is, written out first. */
  readonly at: readonly (string | number)[];
  readonly opens?: { readonly at: readonly (string | number)[]; readonly shape: ShapeMade };
}

/** A part of a group with properties of its own: a path, what its copies hold, or a group of copies over that. */
export interface Control {
  readonly component: string;
  /** Its unseen component; absent for a root that is one shape, which is its own. */
  readonly use?: ComponentUse;
  readonly slots: readonly Slot[];
}

/** The names of a group's controls: a path nested in it by the names down to it, what a path's copies hold, and a group of copies over that. */
export const controlName = {
  path: (group: string, inner: readonly string[] = []) => pathName([group, ...inner].join(" › ")),
  /** Whatever a path's copies hold, now or once its slots are filled (`resolveHeld`). */
  held: (group: string, inner: readonly string[] = []) => `${[group, ...inner].join(" › ")} (held)`,
  each: (group: string, inner: readonly string[], key: string) => `${[group, ...inner, key].join(" › ")} (each)`,
  over: (group: string, inner: readonly string[], key: string, over: Override) => `${[group, ...inner, key].join(" › ")} (${over.id ?? over.name}, over)`,
};

/** What each step of a chain calls its knobs' controls: its `id`, else its entry's name, numbered when an earlier step has it. */
export function stepKeys(steps: readonly Step[]): string[] {
  const had = new Set<string>();
  return steps.map((step) => {
    const base = isEntryUse(step) ? (step.id ?? step.use) : isMoveStep(step) ? "move" : "set";
    let key = base;
    for (let n = 2; had.has(key); n++) key = `${base} ${n}`;
    had.add(key);
    return key;
  });
}

/** What a voice held by a copy plays: where it is on a part of that copy ("@ › petals"), on that part of `copy`. */
function playsOn(plays: object, copy: string | undefined): object {
  const { on } = plays as { readonly on?: unknown };
  return typeof on === "string" && on.startsWith("@ › ") && copy !== undefined ? { ...plays, on: `${copy} ${on.slice("@ › ".length)}` } : plays;
}

/** A held library shape's insides: the shape its entry makes, its properties as numbers where they can be, and which are a knob by name (a petal's size). Undefined for a composition. */
export function openShape(made: Made, registry: Registry): { shape: ShapeMade; fromKnob: Record<string, string> } | undefined {
  if (isShapeMade(made)) return { shape: made, fromKnob: {} };
  if (!isEntryUse(made)) return undefined;
  const entry = entryOf(made.use, registry);
  if (entry.group !== "shape" || !isShapeMade(entry.makes)) return undefined;
  const makes = entry.makes;
  const fromKnob: Record<string, string> = {};
  // What a stroke's width is worked out from is no knob to turn on a shape in hand: made larger, its stroke stays as thick, so it is written out.
  const strokes = Object.hasOwn(makes.properties ?? {}, "strokeWidth") ? namesIn(makes.properties!.strokeWidth!) : [];
  // A knob written as a formula is put in as it is written, for each copy to work out; the others as numbers.
  const written = Object.entries(made.knobs ?? {}).filter((one): one is [string, string] => typeof one[1] === "string" && Object.hasOwn(entry.knobs ?? {}, one[0]));
  let knobs: Record<string, number>;
  try {
    knobs = knobValues(made.use, entry, Object.fromEntries(Object.entries(made.knobs ?? {}).filter(([, value]) => typeof value === "number")), {});
  } catch {
    return undefined;
  }
  const put: Readonly<Record<string, Formula>> = { ...knobs, ...Object.fromEntries(written) };
  const properties: Record<string, Formula> = {};
  for (const [key, formula] of Object.entries(makes.properties ?? {})) {
    const knob = typeof formula === "string" && Object.hasOwn(knobs, formula.trim()) ? formula.trim() : undefined;
    if (knob !== undefined && !strokes.includes(knob)) fromKnob[key] = knob;
    if (typeof formula === "string" && namesIn(formula).some((name) => written.some(([knob]) => knob === name))) {
      properties[key] = knob === undefined ? withNumbers(formula, put) : made.knobs![knob]!;
      continue;
    }
    try {
      properties[key] = typeof formula === "number" ? formula : +evaluate(formula, knobs).toFixed(4);
    } catch {
      // One that reads more than its knobs (a ribbon's `along`) stays a formula, its knobs put in: out of its entry, nothing else knows them.
      properties[key] = withNumbers(String(formula), knobs);
    }
  }
  return { shape: { kind: makes.kind, properties, ...startsOf(Object.fromEntries(Object.entries(properties).filter(([key]) => fromKnob[key] === undefined))), ...looksOf(makes) }, fromKnob };
}

/** A knob as a property: one called `angle` is one, and any other wide range from 0 is a length, moved by a share of what it is; one that goes round has no ends. */
function knobKind(knob: string, spec: KnobSpec, rest: number, of?: string): PropertyKind {
  return {
    type: knob === "angle" ? "angle" : spec.min === 0 && spec.max >= 60 ? "length" : "number",
    rest,
    ...(spec.wraps === true ? { wraps: true } : { range: { min: spec.min, max: spec.max } }),
    label: `${of === undefined ? "" : `${of} `}${spec.label ?? knob}`,
    ...(spec.point === undefined ? {} : { advanced: true }),
    ...(spec.about === undefined ? {} : { about: spec.about }),
    section: "shape",
  };
}

/** How much of a row or a column a thing takes, beside the others there: a played one may take more (docs/slots-plan.md). */
const GROW: PropertyKind = { type: "number", rest: 1, range: { min: 0, max: 6 }, label: "grow", about: "how much of its row or column it takes, beside the others", section: "transform" };
const ALONG: PropertyKind = { type: "number", rest: 0, wraps: true, label: "offset", about: "how far along its path the copies sit: 1 is once round", section: "shape" };
/** A path's own width and height: what is laid along it goes farther out, itself unstretched. */
const LAID: Readonly<Record<"wide" | "tall", PropertyKind>> = {
  wide: { type: "number", rest: 1, range: { min: 0, max: 10 }, label: "width", about: "the path's width alone, multiplied: its copies keep their shape", section: "transform" },
  tall: { type: "number", rest: 1, range: { min: 0, max: 10 }, label: "height", about: "the path's height alone, multiplied: its copies keep their shape", section: "transform" },
};

/** What an emitter has besides, on its path: how many a second, how long each lives, and how fast time goes for them all. */
const EMITS: Readonly<Record<"on" | "rate" | "life" | "pace", PropertyKind>> = {
  on: { type: "number", rest: 0, range: { min: 0, max: 1 }, label: "when", about: "it throws one each time this comes on", section: "shape" },
  rate: { type: "number", rest: 0, range: { min: 0, max: 60 }, label: "rate", about: "how many it throws a second", section: "shape" },
  life: { type: "number", rest: 2, range: { min: 0.1, max: 20 }, label: "life", about: "seconds each lives", section: "shape" },
  pace: { type: "number", rest: 1, range: { min: 0, max: 4 }, label: "pace", about: "how fast time goes for it and all it has thrown", section: "shape" },
};
const atCount = (made: Arrangement): number => (typeof made.count === "number" ? made.count : 1);

/** What the groups round a thing say for it, where each is a number. */
export type Handed = Readonly<Record<string, number>>;
/** What is said round what `made` holds: what was, and its own word over that. */
const handedOn = (made: Arrangement, handed: Handed): Handed => {
  if (made.hands === undefined) return handed;
  const { ...out } = handed as Record<string, number>;
  for (const [key, value] of Object.entries(made.hands)) {
    if (typeof value === "number") out[key] = value;
    else delete out[key];
  }
  return out;
};
/** What is said for what is at `inner` in a group, by the groups round it. */
export function handedAt(root: ArrangementRoot, inner: readonly string[]): Handed {
  let at: Made | undefined = madeOf(root);
  let handed: Handed = {};
  for (const key of inner) {
    if (at === undefined || !isArrangement(at)) break;
    handed = handedOn(at, handed);
    at = at.each[key];
  }
  return handed;
}
/** Of what is said round the shape `made`, what it takes, and what it has its own of instead; undefined for what is no shape. */
export function takenHere(made: Made, handed: Handed, registry: Registry): { readonly taken: Handed; readonly own: readonly string[] } | undefined {
  const shape = openShape(made, registry)?.shape;
  if (shape === undefined) return undefined;
  const has = Object.entries(handed).filter(([key]) => Object.hasOwn(registry.components?.[shape.kind]?.properties ?? {}, key));
  return { taken: Object.fromEntries(has.filter(([key]) => unchosen(shape, key))), own: has.flatMap(([key]) => (unchosen(shape, key) ? [] : [key])) };
}
/** The shape `made` with nothing chosen for `keys`: as it started, so it takes what is said round it. */
export function unchosenFor(made: EntryUse | ShapeMade, keys: readonly string[]): EntryUse | ShapeMade {
  if (!isShapeMade(made)) return made;
  const kept = Object.fromEntries(Object.entries(made.properties ?? {}).filter(([key]) => !keys.includes(key)));
  const back = Object.fromEntries(Object.entries(made.starts ?? {}).filter(([key]) => keys.includes(key)));
  return { ...made, properties: { ...kept, ...back } };
}
/** The shapes somewhere in `made`, opened. */
function* shapesIn(made: Made, registry: Registry, depth = 0): Generator<ShapeMade> {
  if (depth > 16) return;
  if (isHole(made)) {
    if (made.else !== undefined) yield* shapesIn(made.else, registry, depth + 1);
  } else if (isArrangement(made)) for (const held of [...Object.values(made.each), ...Object.values(made.fill ?? {})]) yield* shapesIn(held, registry, depth + 1);
  else {
    const opened = openShape(made, registry);
    if (opened !== undefined) yield opened.shape;
    else if (isEntryUse(made)) yield* shapesIn(entryOf(made.use, registry).makes as Made, registry, depth + 1);
  }
}
/** A group and nothing more: one copy, laid out by nothing. */
const isPlain = (made: Arrangement): boolean => made.count === 1 && (made.steps ?? []).length === 0 && made.emits === undefined;
/**
 * What a group may say for all in it, with what it says now; where it says nothing, what is round it, or what the first
 * shape that has it has, so that setting one goes on from what is seen. A layout has them once it says one: its steps
 * say the rest (`colour`, `outline`, `shadow`).
 */
function handedSlots(made: Arrangement, handed: Handed, registry: Registry): [string, PropertyKind][] {
  if (made.hands === undefined && !isPlain(made)) return [];
  const out = new Map<string, PropertyKind>();
  for (const shape of shapesIn(made, registry)) {
    for (const [key, kind] of Object.entries(registry.components?.[shape.kind]?.properties ?? {})) {
      if (!isHanded(key) || out.has(key)) continue;
      const now = made.hands?.[key] ?? handed[key] ?? shape.properties?.[key];
      out.set(key, { ...kind, rest: typeof now === "number" ? now : kind.rest, ...(kind.with === undefined ? {} : { with: `${HANDED}${kind.with}` }) });
    }
  }
  return [...out];
}
/** The hues a shape was added in, before that was kept beside it: each the one before, turned by the golden angle (web/ui/compose.ts, `hued`). */
const ADDED_IN = new Set(Array.from({ length: 100 }, (_, k) => +((258.2 + 137.5 * (k + 1)) % 360).toFixed(1)));
/** `made` with the hue of each shape in it that nobody chose known as such. */
function startsFound(made: Made): Made {
  if (isArrangement(made)) return { ...made, each: Object.fromEntries(Object.entries(made.each).map(([key, held]) => [key, startsFound(held)])) };
  if (!isShapeMade(made) || made.starts?.["fill.h"] !== undefined) return made;
  const { "fill.h": h, "fill.l": l, "fill.c": c } = made.properties ?? {};
  return typeof h === "number" && l === undefined && c === undefined && ADDED_IN.has(h) ? { ...made, starts: { ...made.starts, "fill.h": h } } : made;
}

/**
 * Every control of the group `name`, its own path first: a component for each
 * path, each thing a path's copies hold and each group over it, with where
 * each property is written. Only what a person arranged: the insides of a
 * library entry are its own, reached by its knobs. A knob that is a whole
 * number (a count) or a formula is not one: it is fixed, or moves with what
 * it reads.
 */
export function controlsOf(name: string, root: ArrangementRoot, registry: Registry, rootMade: Made = madeOf(root)): Control[] {
  const out: Control[] = [];
  const places = registry.place ?? {};
  const knobSlots = (use: EntryUse, at: readonly (string | number)[], prefix: string, label?: string): Slot[] => {
    const entry = Object.hasOwn(registry.entries ?? {}, use.use) ? registry.entries![use.use]! : undefined;
    return Object.entries(entry?.knobs ?? {}).flatMap(([knob, spec]): Slot[] => {
      const rest = use.knobs?.[knob] ?? spec.default;
      if (spec.whole === true || typeof rest !== "number") return [];
      return [{ property: `${prefix}${knob}`, kind: knobKind(knob, spec, Math.min(spec.max, Math.max(spec.min, rest)), label), part: use, of: "knobs", key: knob, at: [...at, "knobs", knob] }];
    });
  };
  const placeSlots = (part: object, path: PathSettings | undefined, at: readonly (string | number)[]): Slot[] =>
    PLACED.filter((key) => Object.hasOwn(places, key)).map((key) => ({ property: key, kind: { ...places[key]!, rest: placedOf(path)[key] }, part, of: "place", key, at: [...at, "path", key] }));
  const grown = (part: object, at: readonly (string | number)[], rest: number): Slot => ({ property: "grow", kind: { ...GROW, rest }, part, of: "held", key: "grow", at: [...at, "grow"] });
  /** Whether a path shares its length out among its copies: a row or a column. */
  const shares = (made: Arrangement) => (made.steps ?? []).some((step) => isEntryUse(step) && step.off !== true && ["row", "column"].includes(registry.entries?.[step.use]?.container ?? ""));
  /** The slot `slot` of `made`, and whether what it is in shares its length out. */
  const slotIn = (made: Made, slot: string): { readonly hole: Hole; readonly shares: boolean } | undefined => {
    if (isEntryUse(made)) {
      const entry = Object.hasOwn(registry.entries ?? {}, made.use) ? registry.entries![made.use]! : undefined;
      return entry?.group === "component" || entry?.group === "composition" ? slotIn(entry.makes as Made, slot) : undefined;
    }
    if (!isArrangement(made)) return undefined;
    for (const held of Object.values(made.each)) {
      if (isHole(held) && held.slot === slot) return { hole: held, shares: shares(made) };
      const within = isHole(held) ? held.else : isArrangement(held) && held.open !== true ? held : undefined;
      const found = within === undefined ? undefined : slotIn(within, slot);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  const path = (made: Arrangement | EntryUse, settings: PathSettings | undefined, inner: readonly string[], at: readonly (string | number)[], parent: string | undefined, handed: Handed, grows?: number) => {
    const slots: Slot[] = [...placeSlots(made, settings, at), { property: "along", kind: { ...ALONG, rest: settings?.along ?? 0 }, part: made, of: "place", key: "along", at: [...at, "path", "along"] },
      ...(["wide", "tall"] as const).map((key): Slot => ({ property: key, kind: { ...LAID[key], rest: settings?.[key] ?? 1 }, part: made, of: "place", key, at: [...at, "path", key] }))];
    if (grows !== undefined) slots.push(grown(made, at, grows));
    // What its kind has of its own: its stroke and its fill.
    for (const [key, kind] of Object.entries(registry.components?.[PATH]?.properties ?? {})) slots.push({ property: key, kind: { ...kind, rest: (settings as Readonly<Record<string, unknown>> | undefined)?.[key] as number | undefined ?? kind.rest }, part: made, of: "place", key, at: [...at, "path", key] });
    if (isEntryUse(made)) slots.push(...knobSlots(made, at, ""));
    else {
      slots.push(...handedSlots(made, handed, registry).map(([key, kind]): Slot => ({ property: `${HANDED}${key}`, kind, part: made, of: "knobs", key, at: [...at, "hands", key] })));
      handed = handedOn(made, handed);
      const { emits } = made;
      if (emits !== undefined) for (const [key, own] of Object.entries(EMITS)) {
        if (key === "on" && emits.on === undefined) continue;
        const written = emits[key as keyof Emits] ?? (key === "rate" ? (emits.on === undefined && typeof emits.life === "number" ? +(atCount(made) / emits.life).toFixed(2) : 0) : own.rest);
        if (typeof written === "number") slots.push({ property: key, kind: { ...own, rest: written }, part: emits, of: "knobs", key, at: [...at, "emits", key] });
      }
      const steps = made.steps ?? [];
      const keys = stepKeys(steps);
      steps.forEach((step, k) => {
        if (isEntryUse(step)) slots.push(...knobSlots(step, [...at, "steps", k], `${keys[k]}.`, keys[k]));
        if (typeof step.where === "object") slots.push(...knobSlots(step.where, [...at, "steps", k, "where"], `${keys[k]}.only.`, `${keys[k]} only`));
      });
    }
    const component = controlName.path(name, inner);
    const extra = Object.fromEntries(slots.filter((slot) => !(slot.of === "place" && (PLACED as readonly string[]).includes(slot.key))).map((slot) => [slot.property, slot.kind]));
    const placed = Object.fromEntries(slots.filter((slot) => slot.of === "place" && (PLACED as readonly string[]).includes(slot.key)).map((slot) => [slot.property, { rest: slot.kind.rest }]));
    out.push({ component, slots, use: { kind: PATH, properties: placed, knobs: extra, made: name, ...(parent === undefined ? {} : { parent }), ...looksOf(settings ?? {}) } });
    if (isArrangement(made)) for (const [key, held] of Object.entries(made.each)) holds(held, key, inner, [...at, "each", key], component, handed, shares(made) ? held.grow ?? 1 : undefined);
    for (const [slot, held] of Object.entries(made.fill ?? {})) {
      const its = slotIn(made, slot);
      holds(held, slotKey(slot), inner, [...at, "fill", slot], component, handed, its?.shares === true ? its.hole.grow ?? held.grow ?? 1 : undefined);
    }
  };
  const holds = (held: Made, key: string, inner: readonly string[], at: readonly (string | number)[], parent: string | undefined, handed: Handed, grows?: number) => {
    if (isHole(held)) {
      // What it holds until it is filled is the slot's: written there.
      if (held.else !== undefined) holds(held.else, key, inner, [...at, "else"], parent, handed, grows);
      return;
    }
    if (resolvesToArrangement(held, registry)) return path(held as Arrangement | EntryUse, (held as Arrangement).path, [...inner, key], at, parent, handed, grows);
    const { over, slots: shaped, kind } = shapeSlots(held as EntryUse | ShapeMade, at, (held as EntryUse).path, handed) ?? {};
    if (shaped === undefined || kind === undefined) return;
    const slots = grows === undefined ? shaped : [...shaped, grown(held, at, grows)];
    const use = (of: readonly Slot[]): ComponentUse => ({ kind: EACH, of: kind, properties: Object.fromEntries(of.map((slot) => [slot.property, { rest: slot.kind.rest }])), ...(of.some((slot) => slot.of === "held") ? { knobs: { grow: GROW } } : {}), made: name, ...(parent === undefined ? {} : { parent }) });
    out.push({ component: controlName.each(name, inner, key), slots, use: use(slots) });
    over!.forEach((group, k) => {
      const own = shaped.map((slot): Slot => {
        const set = group.set[slot.key];
        const { opens: _opens, ...rest } = slot;
        return { ...rest, part: group, at: [...at, "over", k, "set", slot.key], ...(typeof set === "number" ? { kind: { ...slot.kind, rest: set } } : {}) };
      });
      const component = controlName.over(name, inner, key, group);
      // Two groups by one name: the first has it.
      if (!out.some((control) => control.component === component)) out.push({ component, slots: own, use: use(own) });
    });
  };
  const shapeSlots = (held: EntryUse | ShapeMade, at: readonly (string | number)[], settings: PathSettings | undefined, handed: Handed = {}): { over: readonly Override[]; slots: Slot[]; kind: string } | undefined => {
    const opened = Object.hasOwn(registry.entries ?? {}, (held as EntryUse).use ?? "") || isShapeMade(held) ? openShape(held, registry) : undefined;
    const kinds = registry.components ?? {};
    if (opened === undefined || !Object.hasOwn(kinds, opened.shape.kind)) return undefined;
    const { shape, fromKnob } = opened;
    const kind = kinds[shape.kind]!;
    const isUse = isEntryUse(held);
    const slots = [...Object.entries(kind.properties).filter(([, own]) => own.inner !== true), ...Object.entries(places), ...(registry.sends === undefined ? [] : [[SENDS, registry.sends] as const])].map(([key, own]): Slot => {
      const given = handed[key] !== undefined && unchosen(shape, key) ? handed[key] : shape.properties?.[key];
      const isPlace = (PLACED as readonly string[]).includes(key);
      const rest = typeof given === "number" ? given : isPlace && isUse ? placedOf(settings)[key as (typeof PLACED)[number]] : own.rest;
      const written = isPlace && isUse ? [...at, "path", key] : fromKnob[key] !== undefined ? [...at, "knobs", fromKnob[key]!] : [...at, "properties", key];
      return {
        property: key, kind: { ...own, rest }, part: held, of: "values", key, at: written,
        ...(isUse && !isPlace && fromKnob[key] === undefined ? { opens: { at, shape: { ...shape, ...placeOf(held), ...(held.over === undefined ? {} : { over: held.over }), ...asShape(shape, settings) } } } : {}),
      };
    });
    return { over: held.over ?? [], slots, kind: shape.kind };
  };
  if (resolvesToArrangement(rootMade, registry)) path(rootMade as Arrangement | EntryUse, root.path, [], [], undefined, {});
  else {
    // One shape: its own component is what is linked; this is where its properties are written.
    const { slots } = shapeSlots(rootMade as EntryUse | ShapeMade, [], root.path) ?? {};
    if (slots !== undefined) out.push({ component: name, slots });
  }
  return out;
}

/** `value` with what is at `at`, down through it, set to `next`. */
function setAt(value: unknown, at: readonly (string | number)[], next: unknown): unknown {
  if (at.length === 0) return next;
  const [key, ...rest] = at;
  if (rest.length === 0 && next === undefined && !Array.isArray(value)) {
    const { [key!]: _gone, ...left } = (value ?? {}) as Readonly<Record<string, unknown>>;
    return left;
  }
  if (Array.isArray(value)) return value.map((item, k) => (k === key ? setAt(item, rest, next) : item));
  const from = (value ?? {}) as Readonly<Record<string, unknown>>;
  return { ...from, [key!]: setAt(from[key!], rest, next) };
}

/** What the control `component` of the arrangement `name` has written for `property`: a number, or a formula of its copy's numbers; undefined where nothing is written for it. */
export function controlWritten(name: string, root: ArrangementRoot, component: string, property: string, registry: Registry): Formula | undefined {
  const slot = controlsOf(name, root, registry).find((control) => control.component === component)?.slots.find((s) => s.property === property);
  if (slot === undefined || slot.opens !== undefined) return undefined;
  const written = slot.at.reduce<unknown>((within, one) => (within as Record<string | number, unknown> | undefined)?.[one], root);
  return typeof written === "number" || typeof written === "string" ? written : undefined;
}

/** The group `name` with the property `property` of its control `component` at `rest`, written where it is kept: a number, or for a shape's own property a formula each copy works out for itself; undefined if it has none. */
export function withControl(name: string, root: ArrangementRoot, component: string, property: string, rest: Formula, registry: Registry): ArrangementRoot | undefined {
  const slot = controlsOf(name, root, registry).find((control) => control.component === component)?.slots.find((s) => s.property === property);
  if (slot === undefined) return undefined;
  if (slot.opens === undefined) {
    const written = setAt(root, slot.at, rest) as ArrangementRoot;
    if (slot.at.at(-2) === "emits") {
      const holder = slot.at.slice(0, -2);
      const at = (from: unknown) => holder.reduce<unknown>((within, one) => (within as Record<string | number, unknown> | undefined)?.[one], from) as Arrangement;
      return setAt(written, [...holder, "count"], enough(at(root), at(written))) as ArrangementRoot;
    }
    if (slot.at.at(-2) === "hands") {
      const holder = slot.at.slice(0, -2);
      return setAt(written, holder, startsFound(holder.reduce<unknown>((within, one) => (within as Record<string | number, unknown>)[one], written) as Made)) as ArrangementRoot;
    }
    if (slot.of !== "values" || slot.at.at(-2) !== "properties") return written;
    const holder = slot.at.slice(0, -2);
    const at = (from: unknown) => holder.reduce<unknown>((within, one) => (within as Record<string | number, unknown> | undefined)?.[one], from) as Made;
    const [was, is] = [at(root), at(written)];
    const sized = sizedAsBefore(was, is, registry);
    return sized === is ? written : (setAt(written, holder, sized) as ArrangementRoot);
  }
  // A library shape's property it has no knob for: the shape written out, that property its own.
  const { at, shape } = slot.opens;
  const before = at.reduce<unknown>((within, one) => (within as Record<string | number, unknown> | undefined)?.[one], root) as Made;
  const opened = sizedAsBefore(before, { ...shape, properties: { ...shape.properties, [property]: rest } }, registry);
  if (at.length > 0) return setAt(root, at, opened) as ArrangementRoot;
  // Where it is, how it is turned and how it blends are among its own now (`asShape`): kept beside them too, each would count twice.
  const { parent, reach, functions } = root;
  return { ...opened, ...(parent === undefined ? {} : { parent }), ...(reach === undefined ? {} : { reach }), ...(functions === undefined ? {} : { functions }) } as unknown as ArrangementRoot;
}

/** `root` with nothing written for the look `property` of the control `component`, a shape's or a path's: what it is by itself. The same where nothing is, it is a knob's, or it is some of the copies', which say it over the others. */
export function withoutControl(name: string, root: ArrangementRoot, component: string, property: string, registry: Registry): ArrangementRoot {
  const slot = controlsOf(name, root, registry).find((control) => control.component === component)?.slots.find((s) => s.property === property);
  return slot === undefined || slot.opens !== undefined || !["properties", "path"].includes(String(slot.at.at(-2))) ? root : (setAt(root, slot.at, undefined) as ArrangementRoot);
}

/** The values of a held shape, by property, its place in its copy among them; undefined for what is no shape. */
export function heldValues(made: Made, registry: Registry): Record<string, Formula> | undefined {
  const opened = openShape(made, registry);
  if (opened === undefined) return undefined;
  // As `asShape` writes them: a formula, where its place is one.
  const own = isShapeMade(made) ? {} : asShape(opened.shape, (made as EntryUse).path).properties ?? {};
  const placed = Object.fromEntries(PLACED.flatMap((key) => (own[key] === undefined ? [] : [[key, own[key]!]])));
  return { ...opened.shape.properties, ...placed };
}
/** A held shape with its property `key` at `value`: its knob's, for a library shape that has one, else the shape written out, as large in its room as it was. The same where it has no such property. */
export function withHeldValue(made: EntryUse | ShapeMade, key: string, value: Formula, registry: Registry): EntryUse | ShapeMade {
  const opened = openShape(made, registry);
  if (opened === undefined || !(Object.hasOwn(registry.place ?? {}, key) || Object.hasOwn(componentKind({ kind: opened.shape.kind }, registry).properties, key))) return made;
  if (isEntryUse(made)) {
    if (opened.fromKnob[key] !== undefined && typeof value === "number") return { ...made, knobs: { ...made.knobs, [opened.fromKnob[key]!]: value } };
    if ((PLACED as readonly string[]).includes(key) && typeof value === "number") return { ...made, path: { ...made.path, [key]: value } };
  }
  const shape: ShapeMade = isEntryUse(made) ? { ...placeOf(made), ...opened.shape, ...(made.over === undefined ? {} : { over: made.over }), ...asShape(opened.shape, made.path) } : made;
  return sizedAsBefore(made, { ...shape, properties: { ...shape.properties, [key]: value } }, registry) as ShapeMade;
}

/** The most an emitter may come to be made to have at once by its rate and its life alone. */
export const THROWN_AT_MOST = 400;
/** The count of `is`, an emitter `was` with its rate or its life changed: as many as those two now ask for, and no fewer than there were unless it had just enough. */
function enough(was: Arrangement, is: Arrangement): Formula {
  const asks = ({ emits }: Arrangement) => (typeof emits?.rate === "number" && typeof emits.life === "number" ? Math.min(THROWN_AT_MOST, Math.max(1, Math.ceil(emits.rate * emits.life - 1e-6))) : undefined);
  const [had, now] = [asks(was), asks(is)];
  if (typeof is.count !== "number" || now === undefined) return is.count;
  return had === is.count ? now : Math.max(is.count, now);
}

/**
 * `after`, a change of the shape `before`, sized in its room as `before` was: a library shape written out keeps what
 * fitted it (its entry's own size), and one written out before that was kept, the values it had. So a size changed in
 * a room is a size there, not one the room takes back.
 */
export function sizedAsBefore(before: Made, after: Made, registry: Registry): Made {
  const { fit } = before as Held;
  if (fit === undefined || fit === "own" || !isShapeMade(after) || after.fits !== undefined || !(isEntryUse(before) || isShapeMade(before))) return after;
  const { size: _size, ...knobs } = (before as EntryUse).knobs ?? {};
  const plain = isEntryUse(before) ? openShape({ use: before.use, knobs }, registry)?.shape : before;
  const kind = registry.components?.[after.kind];
  if (plain === undefined || plain.kind !== after.kind || kind === undefined) return after;
  const fits: Record<string, number> = {};
  for (const key of [kind.reach, kind.sized, "stretch", "tall"]) {
    if (key === undefined || kind.properties[key] === undefined) continue;
    const value = plain.properties?.[key] ?? kind.properties[key]!.rest;
    // A formula is the room's to work out.
    if (typeof value !== "number") return after;
    fits[key] = value;
  }
  return { ...after, fits };
}

/** Where a thing held is in what holds it (which copies, how it takes its room), kept by the shape written out in its place. */
function placeOf(held: Made): Held {
  const { where, fit, share, align, grow, template } = held as Held;
  return Object.fromEntries(Object.entries({ where, fit, share, align, grow, template }).filter(([, value]) => value !== undefined)) as Held;
}

/** What a library shape's use says of it, said by the shape written out: its place among its properties. */
function asShape(shape: ShapeMade, settings: PathSettings | undefined): Partial<ShapeMade> {
  if (settings === undefined) return {};
  const { blend, clip, mask, hidden, formulas, ...numbers } = settings;
  const place = { ...numbers, ...Object.fromEntries(Object.entries(formulas ?? {}).filter(([key, { gave }]) => (numbers as Readonly<Record<string, unknown>>)[key] === gave).map(([key, { is }]) => [key, is])) };
  return { ...looksOf({ blend, clip, mask, hidden }), properties: { ...shape.properties, ...place } };
}

/** A shape kept with its place beside it, as a root's is (`path`), with it among its properties, where one that is held has it: beside them, nothing there reads it. */
export function placedWithin(made: Made): Made {
  const { path, ...shape } = made as ShapeMade & { readonly path?: PathSettings };
  return isShapeMade(made) && path !== undefined ? { ...shape, ...asShape(shape, path) } : made;
}

/** Where what a control says of how it meets the others is written: beside its opacity, for a shape written out, beside its properties. None for a group of copies over one. */
function lookAt(name: string, root: ArrangementRoot, component: string, key: keyof Looks, registry: Registry): readonly (string | number)[] | undefined {
  const at = controlsOf(name, root, registry).find((control) => control.component === component)?.slots.find((slot) => slot.property === "opacity")?.at;
  const holder = at?.at(-2);
  return holder === "path" ? [...at!.slice(0, -1), key] : holder === "properties" ? [...at!.slice(0, -2), key] : undefined;
}

/** How the control `component` of the group `name` blends, is clipped or is a mask, if it says. */
export function controlLook<K extends keyof Looks>(name: string, root: ArrangementRoot, component: string, key: K, registry: Registry): Looks[K] {
  return lookAt(name, root, component, key, registry)?.reduce<unknown>((within, one) => (within as Record<string | number, unknown> | undefined)?.[one], root) as Looks[K];
}

/** The group `name` with its control `component` saying so; undefined if it cannot. */
export function withControlLook<K extends keyof Looks>(name: string, root: ArrangementRoot, component: string, key: K, value: Looks[K], registry: Registry): ArrangementRoot | undefined {
  const at = lookAt(name, root, component, key, registry);
  return at === undefined ? undefined : (setAt(root, at, value) as ArrangementRoot);
}

/** Whether a made thing is, once its entry uses are followed, an arrangement (copies) rather than one shape. */
function resolvesToArrangement(made: Made, registry: Registry): boolean {
  for (let k = 0; k < 64 && isEntryUse(made); k++) {
    const entries = registry.entries ?? {};
    if (!Object.hasOwn(entries, made.use)) return false;
    made = entries[made.use]!.makes as Made;
  }
  return isArrangement(made);
}

/** The components an entity's arrangement `name` makes, by name, in order (`arrangeAll` without what moves them); `racks`, the entity's motions its formulas may read (`rackWords`). */
export function arrange(name: string, use: ArrangementRoot, registry: Registry, racks?: RackWords): Record<string, ComponentUse> {
  return arrangeAll(name, use, registry, undefined, undefined, racks).components;
}

/** Whether a node of an entity was made by an arrangement's moves (and is made afresh with it). */
export const isMadeNode = (id: unknown): boolean => typeof id === "string" && (id.startsWith("~") || formulaOf(id) !== undefined);

/** A control's name (`controlName`) at the start of a reference to one of its properties. */
const OF_CONTROL = /^.* \((?:path|each|.+, over)\)(?=\.)/;

/**
 * Whether one of `definition`'s links was made by an arrangement (and is made
 * afresh with it): from a node its moves run on, or from one of its controls,
 * driven, to a copy that follows it (`settle`). Such a control is not among
 * the definition's own components: it was made, or, in a definition kept
 * without what was made, is not there. One written out as the entity's own
 * (the editor's Open as components) is, and its links are the entity's.
 */
export function isMadeLink(link: Link, definition: { readonly components?: Readonly<Record<string, ComponentUse>> }): boolean {
  if (typeof link.from === "string" && link.from.startsWith("~")) return true;
  if (link.blend !== "set" || link.scale !== 1) return false;
  const control = OF_CONTROL.exec(link.from)?.[0];
  if (control === undefined) return false;
  const components = definition.components ?? {};
  const own = (component: string) => Object.hasOwn(components, component) && components[component]!.made === undefined;
  return !own(control) && !own(link.to.slice(0, link.to.indexOf(".")));
}

/** A point of a guide, in the arrangement's frame. */
export interface GuidePoint {
  readonly x: number;
  readonly y: number;
}

/** `hash` held at the middle: a guide shows a layout's path, not its scatter. */
const STEADY: Functions = { ...FUNCTIONS, hash: { fn: () => 0.5 } };

/** An arrangement root resolved: its entry uses followed down to the arrangement, with the knobs they gave; undefined for what is not one. */
function resolveArrangement(root: ArrangementRoot, registry: Registry, functions: Functions): { arrangement: Arrangement; knobs: Record<string, number>; count: number; making: Making } | undefined {
  root = rootWritten(root, registry);
  const making = makingFor(registry, "guide", root, functions);
  const { parent: _parent, path: _path, reach: _reach, ...rest } = root;
  let made = rest as Made;
  let knobs: Record<string, number> = {};
  for (let k = 0; k < 64 && isEntryUse(made); k++) {
    const entry = entryOf(made.use, registry);
    if (makesStep(entry.makes) || isSelectMade(entry.makes)) return undefined;
    knobs = knobVals(made.use, entry, made.knobs, restsOf(scopeOf({ numbers: {}, knobs, values: {} })), STILL, functions, root.functions) as Record<string, number>;
    made = entry.makes as Made;
  }
  if (!isArrangement(made)) return undefined;
  const count = Math.round(evaluate(made.count, knobs, functions));
  return { arrangement: made, knobs, count, making };
}

/** A copy's numbers at index `at` (fractional between copies) of `count`, its `hash` given. */
const copyNumbers = (at: number, count: number, hashed: number, life?: number) => ({ i: at, n: count, t: at / count, u: count > 1 ? at / (count - 1) : 0, depth: 0, hash: hashed, ...(life === undefined ? {} : restThrown(at, count, life)) });
/** An emitter's copy at rest: as far through its life as it is through the copies, so its guide is the way they go. */
const restThrown = (at: number, count: number, life: number) => ({ age: (at / count) * life, life, throw: Math.floor(at), u: at / count });
/** Seconds what an arrangement throws lives, with nobody playing: a formula kept within what a life may be; undefined for one that is no emitter. */
function lifeOf({ emits }: Arrangement, scope: Vals, functions: Functions, own: OwnFunctions | undefined): number | undefined {
  if (emits === undefined || typeof emits.life === "number") return emits?.life as number | undefined;
  const { min, max } = EMITS.life.range!;
  return Math.min(max, Math.max(min, evaluate(withOwn(emits.life, own), { ...restsOf(sensed({})), ...restsOf(scope) }, functions)));
}

/** An arrangement's layout as a function of a copy's index, its entry uses resolved; undefined for fewer than two copies or what is not an arrangement. */
function layoutPath(root: ArrangementRoot, registry: Registry, functions: Functions): { count: number; unguided: boolean; at: (index: number, hashed: number) => GuidePoint } | undefined {
  const resolved = resolveArrangement(root, registry, functions);
  if (resolved === undefined || !(resolved.count >= 2)) return undefined;
  const { arrangement, knobs, count, making } = resolved;
  const steps = (arrangement.steps ?? []).filter((step) => step.off !== true && !isMoveStep(step));
  const unguided = steps.some((step) => isEntryUse(step) && registry.entries?.[step.use]?.guide === false);
  const cells = cellsOf(arrangement, count, { numbers: {}, knobs, values: sceneRoom(root, registry) }, making);
  const life = lifeOf(arrangement, knobs, functions, root.functions);
  const words = restsOf(wordsAtRest([steps, root.functions]));
  const at = (index: number, hashed: number): GuidePoint => {
    const values: Record<string, number> = { x: 0, y: 0, angle: 0, scale: 1 };
    const env = { numbers: { ...words, ...copyNumbers(index, count, hashed, life), ...restsOf(cells(index)) }, knobs, values };
    const doing: Doing = { values, moves: {} };
    for (const step of steps) runStep(step, env, doing, making);
    return { x: values.x! * (root.path?.wide ?? 1), y: values.y! * (root.path?.tall ?? 1) };
  };
  return { count, unguided, at };
}

/**
 * Which of an arrangement's copies its step `index` acts on, one flag a copy
 * in order (docs/mockups/focus-edit.html, 3: the copies a step acts on, ringed):
 * none when it is switched off, else those its selector holds for, worked
 * out after the steps before it. Undefined for what is not an arrangement or
 * has no such step.
 */
export function copiesActedOn(root: ArrangementRoot, index: number, registry: Registry): boolean[] | undefined {
  const resolved = resolveArrangement(root, registry, FUNCTIONS);
  if (resolved === undefined) return undefined;
  const { arrangement, knobs, count, making } = resolved;
  const steps = arrangement.steps ?? [];
  const step = steps[index];
  if (step === undefined) return undefined;
  if (step.off === true) return Array.from({ length: count }, () => false);
  const along = (root.path?.along ?? 0) * count;
  const cells = cellsOf(arrangement, count, { numbers: {}, knobs, values: sceneRoom(root, registry) }, making);
  const words = restsOf(wordsAtRest([steps, root.functions]));
  return Array.from({ length: count }, (_, i) => {
    const at_ = along === 0 ? i : (((i + along) % count) + count) % count;
    const values: Record<string, number> = { x: 0, y: 0, angle: 0, scale: 1 };
    const env = { numbers: { ...words, ...copyNumbers(at_, count, hash(i), lifeOf(arrangement, knobs, FUNCTIONS, root.functions)), ...restsOf(cells(at_)) }, knobs, values };
    const doing: Doing = { values, moves: {} };
    for (const before of steps.slice(0, index)) if (before.off !== true) runStep(before, env, doing, making);
    return acts(step, env, making) !== 0;
  });
}

/**
 * Where each copy of an arrangement sits, at rest (moves left out), in the
 * arrangement's frame: the points its guide passes through, marked on it.
 * Worked out as the copies are, `hash` and all, so a jittered copy's mark is
 * where it is, off the path by its jitter.
 */
export function copyCentres(root: ArrangementRoot, registry: Registry): GuidePoint[] {
  const path = layoutPath(root, registry, FUNCTIONS);
  if (path === undefined) return [];
  const along = (root.path?.along ?? 0) * path.count;
  return Array.from({ length: path.count }, (_, i) => path.at(along === 0 ? i : (((i + along) % path.count) + path.count) % path.count, hash(i)));
}

/** A copy as a thumbnail draws it: where it sits, its turn and size, and what else the steps set (a hue, a fade). */
export interface CopyLook {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scale: number;
  readonly values: Readonly<Record<string, number>>;
}

/**
 * Each copy of an arrangement as it is after its first `upto` steps, at rest
 * (moves left out, steps switched off skipped): what a step's thumbnail in
 * the stack draws (docs/mockups/group-scoped.html, A), the group after it.
 * Empty for what is not an arrangement; at most `ARRANGEMENT_BUDGET` copies.
 */
export function copiesAfter(root: ArrangementRoot, upto: number, registry: Registry): CopyLook[] {
  const resolved = resolveArrangement(root, registry, FUNCTIONS);
  if (resolved === undefined || !(resolved.count >= 1)) return [];
  const { arrangement, knobs, making } = resolved;
  const count = Math.min(resolved.count, ARRANGEMENT_BUDGET);
  const steps = (arrangement.steps ?? []).slice(0, upto).filter((step) => step.off !== true && !isMoveStep(step));
  const cells = cellsOf({ ...arrangement, steps }, resolved.count, { numbers: {}, knobs, values: sceneRoom(root, registry) }, making);
  const words = restsOf(wordsAtRest([steps, root.functions]));
  return Array.from({ length: count }, (_, i) => {
    const values: Record<string, number> = { x: 0, y: 0, angle: 0, scale: 1 };
    const env = { numbers: { ...words, ...copyNumbers(i, resolved.count, hash(i), lifeOf(arrangement, knobs, FUNCTIONS, root.functions)), ...restsOf(cells(i)) }, knobs, values };
    const doing: Doing = { values, moves: {} };
    for (const step of steps) runStep(step, env, doing, making);
    return { x: values.x!, y: values.y!, angle: values.angle!, scale: values.scale!, values };
  });
}

/**
 * The path an arrangement's layout traces (docs/stack-plan.md, "Guides"): its
 * steps run for a copy index that moves smoothly from the first copy to the
 * last, `samples` points between each two, so a spiral shows as the spiral its
 * copies sit on. The copy's numbers follow the index (t, u); `hash` and its
 * scatter are held steady, so jitter shows the path under it and scatter none;
 * moves and steps switched off are left out. The path breaks where it jumps
 * (a grid's next row). Lines of fewer than two points, or none long enough
 * to see, are left out: a lone shape, or a group of one, has no guide.
 */
export function guideOf(root: ArrangementRoot, registry: Registry, samples = 16): GuidePoint[][] {
  const path = layoutPath(isArrangement(root) && typeof root.count === "number" ? { ...root, count: tracedThrough(root, root.count, registry) } : root, registry, STEADY);
  if (path === undefined || path.unguided) return [];
  return linesThrough((index) => path.at(index, 0.5), path.count, samples);
}

/** The step that lays an arrangement along a line, if it is a path: the first that places its copies, one that throws nothing. */
export function linedBy(made: Made | ArrangementRoot | undefined, registry: Registry): EntryUse | undefined {
  if (made === undefined || !isArrangement(made as Made) || (made as Arrangement).emits !== undefined) return undefined;
  const placing = (made as Arrangement).steps?.find((step): step is EntryUse & Step => step.off !== true && isEntryUse(step) && registry.entries?.[step.use]?.group === "place");
  return placing !== undefined && registry.entries![placing.use]!.line !== undefined ? placing : undefined;
}
/** Whether something is a path with nothing along it: a curve, and no more. */
export const isCurve = (made: Made | ArrangementRoot | undefined, registry: Registry): boolean => linedBy(made, registry) !== undefined && Object.keys((made as Arrangement).each).length === 0;
/** How many copies its line is traced through at least: a path is as smooth with one thing on it, or none, as with many. */
const TRACED_THROUGH = 24;
function tracedThrough(made: Arrangement, count: number, registry: Registry): number {
  const by = linedBy(made, registry);
  // Only where nothing else says where its copies are, by which of them they are.
  const alone = by !== undefined && registry.entries![by.use]!.former !== true && (made.steps ?? []).every((step) => step === by || step.off === true || isMoveStep(step) || (isEntryUse(step) && registry.entries?.[step.use]?.group !== "place"));
  const { line } = by === undefined ? {} : registry.entries![by.use]!;
  return alone ? Math.max(count, typeof line === "number" ? line : TRACED_THROUGH) : count;
}

/** The lines a layout traces through its copies `at(0)` to `at(count - 1)`, sampled between them, closed when it comes back round, broken where it jumps. */
function linesThrough(at: (index: number) => GuidePoint, count: number, samples: number): GuidePoint[][] {
  const per = Math.max(2, Math.min(samples, Math.floor(4000 / count)));
  const points: GuidePoint[] = [];
  for (let k = 0; k <= (count - 1) * per; k++) points.push(at(k / per));
  // How far apart whole copies are, on average: a step between samples much longer than its share is a jump.
  let spread = 0;
  for (let i = per; i < points.length; i += per) spread += Math.hypot(points[i]!.x - points[i - per]!.x, points[i]!.y - points[i - per]!.y);
  spread /= count - 1;
  const jump = Math.max(spread * 0.6, 4);
  // A path that comes back to its start (a ring) is closed: one more copy's way round.
  const next = at(count);
  if (Math.hypot(next.x - points[0]!.x, next.y - points[0]!.y) < Math.max(spread * 0.05, 0.5)) {
    for (let k = (count - 1) * per + 1; k <= count * per; k++) points.push(at(k / per));
  }
  const lines: GuidePoint[][] = [];
  let line: GuidePoint[] = [];
  for (const point of points) {
    const last = line[line.length - 1];
    if (last !== undefined && Math.hypot(point.x - last.x, point.y - last.y) > jump) {
      lines.push(line);
      line = [];
    }
    line.push(point);
  }
  lines.push(line);
  const length = (l: GuidePoint[]) => l.reduce((sum, p, k) => (k === 0 ? 0 : sum + Math.hypot(p.x - l[k - 1]!.x, p.y - l[k - 1]!.y)), 0);
  return lines.filter((l) => l.length >= 2 && length(l) >= 2);
}

/** Whether what a copy holds is an arrangement, straight or by its library entry: a path to draw or fill. */
function leadsToPath(held: Made, registry: Registry): boolean {
  for (let k = 0; k < 64 && isEntryUse(held); k++) {
    const entries = registry.entries ?? {};
    if (!Object.hasOwn(entries, held.use)) return false;
    held = entries[held.use]!.makes as Made;
  }
  return isArrangement(held);
}

/** Every name steps may read, in them and in the entries they use: what can make the same steps lay copies out differently. */
function namesRead(steps: readonly Step[], registry: Registry): Set<string> {
  const names = new Set<string>();
  const seen = new Set<string>();
  const read = (part: unknown): void => {
    if (typeof part === "string") {
      for (const name of part.match(/[A-Za-z_][\w.]*/g) ?? []) names.add(name);
      const entry = registry.entries !== undefined && Object.hasOwn(registry.entries, part) ? registry.entries[part] : undefined;
      if (entry === undefined || seen.has(part)) return;
      seen.add(part);
      read(entry.makes);
    } else if (typeof part === "object" && part !== null) Object.values(part).forEach(read);
  };
  read(steps);
  return names;
}

/** Where nothing is held yet, and the paths inside a group: what Edit draws for nested and empty paths. */
export interface Slots {
  /** With `at`: each copy of that path, by the numbers in its name (1 on, outer first), and the numbers what it holds is made with. */
  readonly copies?: { readonly chain: readonly number[]; readonly scope: Scope }[];
  /** Each copy of an empty path (an arrangement holding nothing), at any depth, at rest, in the group's frame. */
  readonly slots: GuidePoint[];
  /** The guides of the paths nested in the group's copies (a ring of spirals: each spiral's), in the group's frame. */
  readonly lines: GuidePoint[][];
  /** Every nested path, wherever a copy put it: the names down to it, the copies it is in (1 on, outer first), its frame and its own guide. */
  readonly paths: { readonly inner: readonly string[]; readonly chain: readonly number[]; readonly frame: Frame; readonly lines: GuidePoint[][] }[];
  /** The room each copy of a layout like a row or a grid has, its four corners, in the group's frame. */
  readonly rooms: { readonly inner: readonly string[]; readonly chain: readonly number[]; readonly corners: readonly GuidePoint[] }[];
}

/**
 * A group's empty slots and nested guides (docs/path-plan.md, "Filling a
 * path"): its copies worked out as `arrangeAll` places them, moves left out,
 * down through what each holds. A copy of an arrangement holding nothing is a
 * slot, where a shape or another path can go; an arrangement inside a copy
 * draws its own guide there, so a ring of spirals shows each spiral. With
 * `at` (the names down to a nested path, `[]` the group), the slots are
 * that path's copies instead, whatever they hold: where a fill there goes.
 */
export function slotsOf(root: ArrangementRoot, registry: Registry, at?: readonly string[]): Slots {
  root = rootWritten(root, registry);
  const { parent: _parent, path, ...made } = root;
  const out: Slots = { slots: [], lines: [], paths: [], rooms: [], ...(at === undefined ? {} : { copies: [] }) };
  const making = (functions: Functions): Making => makingFor(registry, "slots", root, functions);
  const placing = making(FUNCTIONS);
  const steady = making(STEADY);
  let visited = 0;
  // Every copy of a ring of rings holds the same ring: its lines are worked out once, about its own centre, and put where each copy is.
  const traced = new Map<string, GuidePoint[][]>();
  const drawnAt = (frame: Frame, laid: string, steps: readonly Step[], count: number, scope: Scope, trace: (index: number) => GuidePoint): GuidePoint[][] => {
    const key = `${laid}|${JSON.stringify(steps)}|${count}|${frame.scale}|${[...namesRead(steps, registry)].map((name) => scope[name]).join()}`;
    const turn = (frame.angle * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    let about = traced.get(key);
    if (about === undefined) {
      const own = (p: GuidePoint) => ({ x: (p.x - frame.x) * cos + (p.y - frame.y) * sin, y: (p.y - frame.y) * cos - (p.x - frame.x) * sin });
      traced.set(key, (about = linesThrough((index) => own(trace(index)), count, 8)));
    }
    return about.map((line) => line.map((p) => ({ x: frame.x + p.x * cos - p.y * sin, y: frame.y + p.x * sin + p.y * cos })));
  };
  const here = (keys: readonly string[]) => at !== undefined && keys.length === at.length && keys.every((key, k) => key === at[k]);
  const walk = (held: Made, frame: Frame, env: Env, depth: number, keys: readonly string[], chain: readonly number[] = [], within_ = false): void => {
    // The group's own place is its path's; a nested one's is on each copy.
    const settings = depth === 0 ? path : (held as Arrangement).path;
    if (depth > 0 && settings !== undefined) frame = compose(frame, frameOf(settings));
    for (let k = 0; k < 64 && isEntryUse(held); k++) {
      const entries = registry.entries ?? {};
      if (!Object.hasOwn(entries, held.use)) return;
      const entry = entries[held.use]!;
      if (makesStep(entry.makes) || isSelectMade(entry.makes)) return;
      const component = entry.group === "component";
      env = { numbers: env.numbers, knobs: knobValues(held.use, entry, held.knobs, restsOf(scopeOf(env))), values: env.values, fill: { with: held.fill ?? {}, env, keys }, base: component ? depth : env.base ?? 0 };
      // The guides inside a component are its own, seen where it is edited.
      within_ ||= component;
      held = entry.makes as Made;
    }
    if (!isArrangement(held)) return;
    const count = Math.round(evaluate(held.count, restsOf(scopeOf(env))));
    if (!(count >= 1) || (visited += count) > ARRANGEMENT_BUDGET) return;
    const arrangement = held;
    const steps = (arrangement.steps ?? []).filter((step) => step.off !== true && !isMoveStep(step));
    const parentNumbers = handedNumbers(env.numbers);
    const life = lifeOf(arrangement, scopeOf(env), FUNCTIONS, root.functions);
    const along = (settings?.along ?? 0) * count;
    const cells = cellsOf(arrangement, count, env, placing);
    const local = (at_: number, hashed: number, by: Making, count_ = count): { frame: Frame; env: Env; values: Readonly<Record<string, Val>> } => {
      const numbers = { ...parentNumbers, i: at_, n: count_, t: at_ / count_, u: count_ > 1 ? at_ / (count_ - 1) : 0, depth: depth - (env.base ?? 0), hash: hashed, ...(life === undefined ? {} : restThrown(at_, count, life)), ...cells(at_) };
      const values: Record<string, Val> = { ...env.values, x: 0, y: 0, angle: 0, scale: 1 };
      const copyEnv: Env = { ...env, numbers, values };
      for (const step of steps) runStep(step, copyEnv, { values, moves: {} }, by);
      const placed = compose(frame, { x: atRest(values.x!) * (settings?.wide ?? 1), y: atRest(values.y!) * (settings?.tall ?? 1), angle: atRest(values.angle!), scale: atRest(values.scale!) });
      return { frame: placed, env: { ...env, numbers, values: handedDown(values) }, values };
    };
    // A path with nothing along it is a curve, with nothing waiting to be filled.
    const empty = Object.keys(arrangement.each).length === 0 && !isCurve(arrangement, registry);
    // Copies that hold only shapes have nothing to say here: none is worked out.
    const wanted = at === undefined ? empty : here(keys);
    const roomy = !within_ && at === undefined && steps.some((step) => isEntryUse(step) && registry.entries?.[step.use]?.container !== undefined);
    const within = Object.entries(arrangement.each).filter(([, child]) => isHole(child) || leadsToPath(child, registry));
    const spaced = within.length === 0 ? 0 : roomOf(arrangement, count, { along: 0, wide: settings?.wide ?? 1, tall: settings?.tall ?? 1 }, env, placing);
    for (let i = 0; wanted || roomy || within.length > 0 ? i < count : false; i++) {
      const at_ = along === 0 ? i : (((i + along) % count) + count) % count;
      const copy = local(at_, hash(i + (depth - (env.base ?? 0)) * 7919 + atRest(env.numbers.i ?? 0) * 104729), placing);
      if (wanted) {
        out.slots.push({ x: copy.frame.x, y: copy.frame.y });
        out.copies?.push({ chain: [...chain, i + 1], scope: restsOf(scopeOf(copy.env)) });
      }
      if (roomy) {
        const [w, h] = [atRest(copy.values["slot.w"] ?? 0) / 2, atRest(copy.values["slot.h"] ?? 0) / 2];
        if (w > 0 && h > 0) {
          const corners = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => compose(copy.frame, { x: x!, y: y!, angle: 0, scale: 1 })).map(({ x, y }) => ({ x, y }));
          out.rooms.push({ inner: keys, chain, corners });
        }
      }
      if (within.length === 0) continue;
      for (const { key, made: child, env: its, fit } of heldBy({ ...arrangement, each: Object.fromEntries(within) }, i, copy.env, copy.values, spaced, placing)) {
        // What fills a slot is known by where it was put: in the use, not where the component shows it.
        const filler = isHole(arrangement.each[key]!) && copy.env.fill?.keys !== undefined && Object.values(copy.env.fill.with).includes(child);
        const slot = (arrangement.each[key] as Hole).slot;
        walk(child, fit === undefined ? copy.frame : compose(copy.frame, fit), its, depth + 1, filler ? [...copy.env.fill!.keys!, slotKey(slot)] : [...keys, key], [...chain, i + 1], within_ && !filler);
      }
      // Slots nothing fills yet.
      if (at === undefined) for (const [, child] of within) if (isHole(child) && holdsHere(child, i, copy.env, placing) && filling(child, copy.env) === undefined) out.slots.push({ x: copy.frame.x, y: copy.frame.y });
    }
    // A nested path's guide, where this copy put it; the top one is the group's own guide.
    if (depth > 0 && !within_) {
      const through = tracedThrough(arrangement, count, registry);
      const guided = through >= 2 && !steps.some((step) => isEntryUse(step) && registry.entries?.[step.use]?.guide === false);
      const lines = guided ? drawnAt(frame, `${settings?.wide} ${settings?.tall} ${cells === NO_CELLS ? "" : Array.from({ length: count }, (_, i) => JSON.stringify(cells(i))).join()}`, steps, through, restsOf({ ...env.values, ...env.knobs, ...parentNumbers, depth }), (index) => local(index, 0.5, steady, through).frame) : [];
      out.lines.push(...lines);
      out.paths.push({ inner: keys, chain, frame, lines });
    }
  };
  try {
    walk(made as Made, { x: 0, y: 0, angle: 0, scale: 1 }, { numbers: {}, knobs: {}, values: sceneRoom(root, registry) }, 0, []);
  } catch {
    // A group that does not make (its own refusal is shown where it is edited) has no slots.
  }
  return out;
}
