// The focus bar (docs/mockups/focus-edit.html): editing from the scene, in
// levels. What a touch in the scene picks decides what the bar shows, and it
// shows only what is on that thing; what could be added, and every property,
// are a deliberate tap away.
//
//   none      nothing chosen: what the entity holds, or, on the scene's root, what the scene does
//   adding    the library, to add a group
//   group     a group touched: its count, its steps (or its entry), its path's along, ＋
//   applying  ＋ on a group: Apply's chips, a step added and opened
//   step      one of its steps: only that step's knobs, which copies, on, order, ✕
//   filling   Fill on a group: what its innermost path's copies hold, a shape, another
//             path (nested) or a group of the scene moved in (docs/path-plan.md)
//   held      what a path's copies hold, a shape (docs/mockups/fill-groups.html): its base,
//             its groups of copies (every 2nd …) over it, each setting only what it changes
//   effect    one of the effects on the whole scene (docs/effects-plan.md), the root chosen: its knobs,
//             what moves it, on, order, ✕; with nothing chosen on the root, every effect, and ＋ for more
//   part      a component of its own, or one copy by itself (what it shows, and where from)
//
// Every level is one view (docs/mockups/nested-links.html): Transform, then
// its Layout or its Look, then what it Holds; a link on every row
// (web/ui/link-rows.ts). A touch in the scene goes in a level at a time, one
// outside back out (`steppedInto`, `steppedOut`).
//
// The scene is one hierarchy (step 222), shown a level at a time: never a tree
// opened in place. At every level, in the same order:
//   the trail     where it is, from the scene down, and ‹ back up a level
//   the siblings  a strip of cards, what is beside it one touch away
//   what it holds cards again, a touch going into one
//   its sections  one row of buttons, each a view of its own: a level below
//                 this one, with its crumb, and nothing else in it (step 242)
//   its values    a tile each, the one touched a level again (step 244)
// What is done to it (filled, put inside another, ordered, blended, saved,
// removed) is on the canvas, not here (web/ui/canvas-actions.ts).
// `contents` is that hierarchy: a level's cards are what it holds, and its
// siblings what its parent holds.
//
// "All" is a view too: every value of the level, in one grid. The bar is a
// sheet (web/index.html, "Sheets"): it scrolls within its own height, the scene
// above it.
//
// On a tablet on its side and a desktop (`desk`, docs/mockups/desktop-layout.html)
// the list is a tree of the whole scene (`layers`, drawTree) in a panel of its
// own, and the bar, beside the scene, has only what is chosen: Transform, Shape
// and Appearance one view, Design, each value with its control.

import type { ComponentStanding } from "../named.ts";
import { roomIn, curveOf, heldAlone, laidOut, notLaidOut, unplaced, entryLabel, pathsIn, shapesIn, imagesOffered, spreadsIn, addedAt, EMITTERS, allAlike, inEverySlot, inRoom, fixedSize, byItself, emptyPath, emptySlots, entriesIn, filtersIn, fitted, givesRooms, heldLabel, laidOutBy, madeAt, madeCount, madeName, pathAt, placedIn, ruleOf, rulesFor, withRule, wrappedIn, takenOffAt, withPathAt, movedInto, movedStep, partLabel, pathSaid, placesSaid, pathSplit, repeatGroup, rootFor, withArrangement } from "./compose.ts";
import { calm, comes, PACE, note } from "./motion.ts";
import { asValue, formulaField, type Ui, addPanel, entryFace, partName, applyStrip, layoutTiles, placedByFormula, propertyLabel, rowScale, sidesTrack, withLock, groupBody, knobRows, madeBody, pathPreview, placeRows, shapeBody, shapeSections, shapeOf, shapeRowsOf, stepRow, uiFor, verbOf } from "./components.ts";
import { switched } from "./compose.ts";
import type { Placing, Standing } from "./visual-controls.ts";
import { blendStrip, previewTile, showChosen } from "./blend-section.ts";
import { canvasActions, type CanvasAction } from "./canvas-actions.ts";
import { hasPoints, pointsOf, withoutPoint } from "./curve.ts";
import { emptyLine, emptyView } from "./empty-view.ts";
import { entryPicture, kindsIn, showKind } from "./add-columns.ts";
import { amountOn, withoutLook } from "./taken-away.ts";
import { createAddPop } from "./add-pop.ts";
import { dragsPicture, pictureName, PLACED, shapesFace, valuePicture, type Part, type PictureName, type PlacedShape, type Subject } from "./value-pictures.ts";
import { valuesIn, valueTile, valueTrace, type ValueRow } from "./value-tiles.ts";
import type { ExpressionView } from "./expression-view.ts";
import { formulaAt, type Shown } from "./formula-edits.ts";
import { drawing, DRAWN_KEYS, END, START, type DrawingHooks, type Followed, type PlayedBy, type Pose } from "./drawing.ts";
import { colourAreas, fieldChroma } from "./colour-pad.ts";
import { oklchToHex, type Oklch } from "../render/colour.ts";
import { el } from "./dom.ts";
import { canDuplicate, duplicated } from "./duplicate.ts";
import { beforeGone, groupable, groupedAll, groupedRound, clippable, componentOf, grouped, hasSlots, holdsLayers, maskable, maskedBy, maskOf, movable, movedAll, onlyLayer, plainGroup, putBeside, putInSlot, withClip, withEntityOpacity, voicedLayer, withMask, withoutMask, type LayerAt, type Place } from "./layer-edits.ts";
import { arrive, layerList, NONE, type LayerList, type LayerOut, type LayerRow, type Pointed } from "./layers-panel.ts";
import { swipes } from "./swipe.ts";
import { scrubTabs } from "./tab-scrub.ts";
import { stacked } from "./stacking.ts";
import { effectMoved, effectSwitched, withEffect, withoutEffect } from "./effect-edits.ts";
import { lookAfter, reachOf, thumb } from "./thumbs.ts";
import { componentIcon, expressionIcon, icon, type IconName } from "./icons.ts";
import { amountOf, linkedRow, type Picking, type RowLinks } from "./link-rows.ts";
import { playedIn, withMotion } from "../parts.ts";
import { inPixels, liesFlat, measuredRows, measureOf, shownAs, SIDE_OF, sideOf, SIDES, sizeKey, type MeasuredRow, type Measuring, type ShownValue, type Side } from "./measures.ts";
import { counted, fallbackScale, heldIn, numberControl, placeScale } from "./number.ts";
import { reveal, revealAcross } from "./shell.ts";
import { DESK, padBeside, WIDE } from "../room.ts";
import { pullable } from "./pull.ts";
import type { VoiceAt, VoiceShown } from "./voice-view.ts";
import { idleIn, playedVoicesOf, voiceOn, wayOf } from "./voices.ts";
import { subjectOf } from "./state-chart.ts";
import type { StatesAt } from "./states.ts";
import { copiesOf, PLAYED_MOTIONS, playing, withPlayed, type Heard, type Played } from "./reach.ts";
import { givenPage, givenTile, LOOK_OF, pictureOf, withGiven, type PlayedHooks } from "./slots.ts";
import { slotPictures } from "./slot-pictures.ts";
import { expandRepeats, SENDS, HANDED, handedAt, takenHere, unchosenFor, type Handed, heldValues, withHeldValue, partShapes, withSets, isCurve, linedBy, isBehaviour, type BehaviourUse, ARRANGEMENT_BUDGET, blendOf, layerLook, layout, withLayerLook, componentKind, componentProperties, controlName, effectProperties, stepKeys, entryOf, withBlend, withProperty, groupsPicking, groupWeights, isShapeMade, slotsOf, valuesTaken, type Formula, type Scope, type EntryUse, type Override, type ShapeMade, isArrangement, isEntryUse, isHole, isMoveStep, pathName, guideOf, slotKey, slotsOfEntry, standsIn, slotCalled, type Fit, type LibraryEntry, type Arrangement, type ArrangementRoot, type EntityDefinition, type Made, type ComponentKind, type ComponentUse, type Registry, type Step, type Given, type Spot } from "../../src/scene/index.ts";
import { BLENDS, THROUGH } from "../../src/library/index.ts";

export type Focus =
  | { readonly at: "none" }
  | { readonly at: "adding"; /** The group it is added to, where that is not the entity: a component others nest in. */ readonly into?: string }
  | { readonly at: "group"; readonly group: string; readonly inner?: readonly string[] }
  | { readonly at: "wrapping"; readonly group: string; readonly inner?: readonly string[] }
  | { readonly at: "applying"; readonly group: string; readonly inner?: readonly string[]; /** Only these copies, picked by touch (step 292): what is applied acts on them alone. */ readonly only?: readonly number[] }
  | { readonly at: "filling"; readonly group: string; readonly inner?: readonly string[]; readonly replace?: string }
  | { readonly at: "step"; readonly group: string; readonly inner?: readonly string[]; readonly step: number | "count" | "use" | "along" }
  | { readonly at: "held"; readonly group: string; readonly inner?: readonly string[]; readonly key: string; readonly over?: number }
  | { readonly at: "effect"; readonly effect: string }
  | { readonly at: "part"; readonly component: string; /** The shape itself, of one that holds others: that one is a group, and its shape a row in it beside what it holds (the owner, step 294). */ readonly own?: true };

export interface FocusHooks {
  readonly registry: Registry;
  /** The chosen entity's definition, expanded, as it runs. */
  readonly definition: () => EntityDefinition;
  /** Rebuild the chosen entity from this definition, and with these racks on, if given; a message if it was refused. */
  readonly change: (definition: EntityDefinition, racks?: readonly string[]) => string | undefined;
  /** A value as its one formula: its text for a tile, and its own view with `plain` its number's row; undefined for what is none (ui/expression-view.ts). */
  readonly expression?: { readonly text: (property: string, measure?: Shown) => string | undefined; readonly view: (property: string, plain: HTMLElement, links: RowLinks, picking: Picking, measure?: Shown) => ExpressionView | undefined };
  /** What draws a line: the inputs that may, playing one, and what a finger draws `component` by (ui/drawing.ts). */
  readonly drawing?: { readonly played: PlayedBy; readonly play: DrawingHooks["play"]; readonly followed: (component: string) => Followed; readonly posed: () => void };
  /** A component's place taken on its pad, caught on the middles it can meet; undefined where there are none to find. */
  readonly placing?: (component: string) => Placing | undefined;
  /** Where a component's place, or a whole entity's (`entity:name`), is on the canvas, and what it is measured from. */
  readonly standing?: (component: string) => Standing | undefined;
  /** The colour at `prefix` (`circle.fill`) as a finger goes over its field, shown in the scene until it is made or let go of (undefined). */
  readonly tinting?: (prefix: string, colour: Oklch | undefined, copies?: readonly string[]) => void;
  /** The racks on the chosen entity. */
  readonly racks: () => readonly string[];
  /** The bar was drawn: its header is new. */
  readonly drawn: () => void;
  /** While a state's view is open: the properties it says something of, each with what it is without it. */
  readonly said: () => ReadonlyMap<string, number>;
  /** Whether a state's view is open: what is changed is that state's. */
  readonly inState: () => boolean;
  /** What can play a group: the inputs a tap and a hold give first, then the others. */
  readonly heard: () => readonly Heard[];
  /** Play the chosen group once, where it was last touched: a choice of who, order or what they do was made. */
  readonly play: () => void;
  /** Whether what is chosen is edited by itself, away from the scene: what is about its place there is not offered. */
  readonly isolated: () => boolean;
  /** Into the component editor and out of it: a button of the page's, kept at the end of the drawer's first row. */
  readonly isolate: HTMLElement;
  /** The person's own components (web/parts.ts). */
  readonly parts: {
    /** Those that may be used here: not the one being edited, nor what holds it. */
    readonly offered: () => readonly (readonly [string, LibraryEntry])[];
    /** The component being edited, when the scene is one. */
    readonly editing: string | undefined;
    /** Where a component is changed, its main, and the way there: `where`, if not in this scene. Undefined for one made in code. */
    readonly main: (key: string) => { readonly where: string | undefined; readonly go: () => void } | undefined;
    /** Change the component `key` where it is used: open at `inner` of a group, or, where it cannot be, at its main. */
    readonly edit: (key: string, group: string, inner: readonly string[]) => void;
    /** The component open where it is used, if one is: what it is called, and the way to it. */
    readonly open: () => { readonly group: string; readonly inner: readonly string[]; readonly label: string } | undefined;
    /** Out of it, back on the instance. */
    readonly shut: () => void;
    /** The scene the main of `key`, chosen here, was gone to from, and the way back. */
    readonly from: (key: string) => { readonly label: string; readonly go: () => void } | undefined;
    readonly done: () => void;
    /** How one of the scene's stands to the library's; undefined for what is none of the scene's. */
    readonly standing: (key: string) => ComponentStanding | undefined;
    /** Put it in the library, once: the library's follows its main from then on. */
    readonly share: (key: string) => void;
    /** Take the library's as it is now. */
    readonly update: (key: string) => void;
    /** The same for the component being edited on its own page, where it is a scene's own and not in the library. */
    readonly itself: () => { readonly label: string; readonly share: () => void } | undefined;
    /** Make a group a component, once it is named: the group is its main. */
    readonly make: (group: string) => void;
    /** Make the instance at `inner` of a group shapes of the scene's own. */
    readonly detach: (group: string, inner: readonly string[]) => void;
  };
  /** Say what an edit did. */
  readonly announce: (text: string, before?: EntityDefinition) => void;
  /** Draw the scene as each of these has the chosen entity, in small, about what is chosen; the blend modes show them. */
  readonly preview: (choices: readonly { readonly canvas: HTMLCanvasElement; readonly definition: () => EntityDefinition }[]) => void;
  /** Draw each layer's picture once. */
  readonly thumbs: (pictures: readonly LayerPicture[]) => void;
  /** A layer blended or clipped: what is beneath is what counts, so the whole scene shows. */
  readonly blending: () => void;
  /** The scene as a hierarchy: what the bar goes through. */
  readonly scene: SceneTree;
  readonly chooseEntity: (name: string) => void;
  /** What the chosen entity remembers, to link (ui/history.ts). */
  readonly history: () => HTMLElement;
  /** Its states, as cards, or the one gone into with what it turns on (ui/states.ts); and what one is called, if there is one. */
  readonly states: (at: StatesAt) => HTMLElement;
  readonly stateName: (rack: string) => string | undefined;
  /** The views of what is open in States, in place of the level's: an arrow's. */
  readonly stateViews: () => readonly HTMLElement[];
  /** The voice `voice`, or the one on `target` (a component or an arrangement; the whole entity without one): what it plays, or what to choose where there is none (ui/voice-view.ts). */
  readonly voice: (target: string | undefined, voice: string | undefined, at: VoiceAt) => VoiceShown;
  /** Add a voice on `target`, playing `sound` or a tone: its name, or undefined where it was refused. */
  readonly addVoice: (target: string | undefined, sound: string | undefined) => string | undefined;
  /** What moves `scope` (a component; the whole entity without one), a card each; with `open`, that one alone, opened on its settings. `pick` is called as one is opened or closed. */
  readonly motions: (scope: string | undefined, open: string | undefined, pick: (rack: string | undefined) => void) => HTMLElement;
  /** Whether the value at `key` is written otherwise than the entity started with. */
  readonly changed: (key: string) => boolean;
  /** Links on the chosen entity's properties. */
  readonly links: RowLinks;
  /** The focus moved: the scene redraws what it marks. */
  readonly moved: (focus: Focus) => void;
  /** What the list points at, the row in its band, for the scene to show; nothing when no list is in view. */
  readonly point: (what: Pointed | undefined) => void;
  /** Another row of a layout's list is lit (`aimed`). */
  readonly aim: () => void;
  /** Take a component or a group away, with what is nested in it and the links on it, and say so; a message if refused. */
  readonly remove: (name: string, from?: EntityDefinition) => string | undefined;
}

/** A layer in small: of the chosen entity or of `entity`, `only` its components; of what a group's copies hold (`held`), one of them. */
export interface LayerPicture {
  readonly canvas: HTMLCanvasElement;
  readonly definition: () => EntityDefinition;
  readonly only: ReadonlySet<string>;
  readonly held?: Focus;
  readonly entity?: string;
  /** Cut round those components, not round the entity: small in a tree, a leaf would be a speck. */
  readonly close?: true;
}

/** An entity as a card: a repeated placement's copies are one. */
export interface EntityCard {
  readonly name: string;
  readonly label: string;
  /** What its eye hides, and whether it is hidden in Edit. */
  readonly key: string;
  readonly hidden: boolean;
}

/** The scene's entities, for the levels above a component. */
export interface SceneTree {
  /** The scene's name. */
  readonly label: () => string;
  /** The chosen entity. */
  readonly chosen: () => string;
  /** The unseen entity that holds the scene's effects. */
  readonly root: () => string | undefined;
    /** How many things it holds: shapes and groups by themselves, in every entity. */
    readonly things: () => number;
  /** The one entity of a scene that has no other: it is the scene, not a level of its own. */
  readonly only: () => string | undefined;
  readonly definition: (name: string) => EntityDefinition;
  /** Down to `name`: what it belongs to, outermost first, then itself. */
  readonly down: (name: string) => readonly EntityCard[];
  /** What belongs to `name`, or to nothing. */
  readonly under: (name: string | undefined) => readonly EntityCard[];
  /** Add to the scene itself: a holder of its own beside what the scene holds, the library open on it. */
  readonly add: () => void;
  readonly setHidden: (key: string, hidden: boolean) => void;
  /** Where `name` is, from what it belongs to. */
  readonly position: (name: string) => { readonly x: number; readonly y: number };
  readonly move: (name: string, position: { readonly x: number; readonly y: number }) => void;
}

export interface FocusBar {
  readonly element: HTMLElement;
  /** Every layer of the scene, a tree beside it on a desktop; a phone has them a level at a time in the bar. */
  readonly layers: HTMLElement;
  readonly focus: Focus;
  /** Whether the library is open to add from, in the drawer or over the page. */
  readonly adding: boolean;
  /** What is chosen, as the trail calls it. */
  readonly label: string;
  /** The column of actions and the strip of their choices, for the page to put over the scene. */
  readonly actions: HTMLElement;
  readonly choices: HTMLElement;
  /** The views of what is chosen (Transform, Shape, Appearance ...), a pill for the page to put by it in the scene (docs/mockups/views-on-canvas.html). */
  readonly views: HTMLElement;
  /** Where on the screen the choices next opened were asked for (a touch on the scene), down from the top: they open by it. */
  choicesAt(y: number, x?: number): void;
  /** The slot being filled, if one is: its group, the path in it, and which slot (all of them with none named). */
  readonly filling: { readonly group: string; readonly inner: readonly string[]; readonly replace?: string } | undefined;
  readonly choosing: boolean;
  /** The section of it gone into, if any. */
  readonly section: string | undefined;
  /** The point of a free curve last touched, from 1, while its Layout view is open. */
  point: number | undefined;
  set(focus: Focus): void;
  /** What the scene shows and shapes: what is chosen, or, in a layout's list, the component of it lit there. */
  readonly aimed: Focus;
  /** Whether `to` is the component lit in a layout's list. */
  lit(to: Focus): boolean;
  /** Light the row of a layout's list that `to` is: whether there is one, and it was not lit. */
  choose(to: Focus): boolean;
  /** Into the row in the band, where one is: it is what is lit. */
  enter(): void;
  /** Up a level, as a touch outside goes: out of a section first. */
  out(): void;
  /** Whether several layers are chosen together, on a desktop. */
  readonly several: boolean;
  /** Whether several are being chosen in the drawer, on a phone: a touch on the scene is one more (`also`). */
  readonly ticking: boolean;
  /** Touched in the scene with Shift, Ctrl or ⌘: it goes in or out of those chosen, by the names down to it in its group or as a component; whether there is a row for it. */
  also(entity: string, path: readonly string[] | undefined, component: string | undefined): boolean;
  /** What is chosen put in a group; whether that is for here. */
  group(): boolean;
  /** Take what is chosen away, as its bin does, and go up from it; whether it is a thing that can be. */
  remove(): boolean;
  /** Another of what is chosen, chosen in its place; whether there can be. */
  duplicate(): boolean;
  /** The entity changed (an edit, undo): draw again, the focus kept if what it names is still there. */
  refresh(): void;
  /** The row in the band let go of, so the level itself is what is chosen: whether there was one. */
  deselect(): boolean;
  /** The input whose who and order the group shown is at, while a group is chosen. */
  readonly hearing: string | undefined;
  /** A copy touched in the scene: while a held shape's group is open, it goes in or out of the group (true), rather than being chosen. */
  touched(component: string): boolean;
  /** A copy pressed and held in the scene: the first of several picked, to change together (true), if it is a group's copy. */
  pick(component: string): boolean;
  /** Link what a handle on the scene does, once it is tapped: one property's motions are opened; of several, it asks which. */
  ask(properties?: readonly string[]): void;
  /** The property whose motions are open, waiting for one: the tray under its row gives it. */
  readonly picking: string | undefined;
  /** Something was linked: what was waiting for it waits no more, and what it moves is brought into view. */
  linked(property: string): void;
  /** Open the settings of the motion `rack`, a level under Motions, where the bar is. */
  showMotion(rack: string): void;
  /** What is chosen as it is opened: its list, or the first view of its values. */
  showWhole(): void;
  /** Open States, where the bar is: a state or an arrow of its diagram by `key`, or the list. */
  showStates(key?: string): void;
  /** While States is open, what of it is. */
  readonly stating: { readonly at?: string } | undefined;
  /** The values of `component` its views show, as they show them. */
  shows(component: string): readonly ShownValue[];
  /** The component All properties is on: what is chosen; undefined for a whole entity. */
  readonly scope: string | undefined;
  /** Whether a view of what is chosen is open: its values worked on, rather than the list gone through. */
  readonly viewing: boolean;
  /** Whose values are shown, while a component's are: the group it fills, and which copy (from 0), or every one. */
  readonly one: { readonly group: string; readonly i: number | undefined } | undefined;
  /** Whether the drawer is at its highest, the scene left only a little room: what is chosen is shown as large as fits it. */
  readonly tall: boolean;
  /** Where the drawer is between its middle height and its highest, 0 to 1, as it is dragged and as it comes to rest; and how many px it is over each. */
  readonly raised: { readonly t: number; readonly overMid: number; readonly overHigh: number };
  /** While how a line draws itself is shown: whose, and whether the scene holds it at rest or as it is once touched. */
  readonly line: { readonly component: string; readonly pose: Pose } | undefined;
  /** The view open on what is chosen (Transform, Shape, Appearance ...), if any: the scene shows its handles and no others. */
  readonly view: string | undefined;
  /** Whether the place of the whole entity is what is open: the scene shows it boxed, to be moved. */
  readonly placingWhole: boolean;
  /** The value open in that view by itself, if one is. */
  readonly value: string | undefined;
  /** What the Voice view is on, while it is open: a touch on it in the scene plays its voice. */
  readonly voice: { readonly on?: string; readonly voice?: string } | undefined;
  /** Up to the scene, the top of the hierarchy. */
  home(): void;
  /** The properties' values now, for the rows something moves. */
  tick(values: Readonly<Record<string, number>>): void;
}

export function attachFocus(hooks: FocusHooks): FocusBar {
  const element = el("section", "focus-bar sheet");
  // A swipe to the right goes up a level, as ‹ does, and one to the left back to the view left (the list's own drag goes the same ways, ui/layers-panel.ts): across the drawer, not on what is itself dragged sideways: a control says so by its touch-action (ui/swipe.ts), and what cannot is named here.
  /** The views a swipe went up from, the last first to go back to; anything else gone to empties it. */
  let forward: Crumb[] = [];
  let swiping = false;
  const backButton = () => element.querySelector<HTMLButtonElement>(".focus-where .focus-back");
  swipes(element, {
    slide: () => body,
    not: ".canvas-views, .num-track, input, select, .colour-area, .card-grip, .stack-tile, .row-tag, .layer-rows, .value-pictures, .picture-open, canvas, svg.strip",
    can: (way) => (way === -1 ? backButton() !== null : forward.length > 0),
    go: (way, from) => {
      arriving = { way, from };
      swiping = true;
      if (way === -1) {
        forward.push({ label: "", entity: hooks.scene.chosen(), to: focus, ...(opened === undefined ? {} : { section: opened }), ...(valued === undefined ? {} : { value: valued }) });
        backButton()!.click();
      } else visit(forward.pop()!);
      swiping = false;
      // Nothing drawn took it: the next level gone to is not this swipe's.
      arriving = undefined;
    },
  });
  element.setAttribute("aria-label", "What is chosen, and what is on it");
  const head = el("div", "focus-head");
  const beside = el("div", "focus-beside scroll-x");
  const body = el("div", "focus-body sheet-scroll");
  const status = el("p", "focus-status");
  status.setAttribute("role", "status");
  element.append(head, beside, status, body);
  // The drawer's three heights (docs/mockups/canvas-first.html; the owner, step 286): the trail and the tabs alone, the scene with all the room; its values as tiles; and nearly all the screen, each value a control of its own in a list. Dragged by its grip, or stepped through by a touch on it; the scene is fitted to the room left as it goes.
  type Height = "low" | "mid" | "high";
  const HEIGHTS: readonly Height[] = ["low", "mid", "high"];
  const kept = (() => {
    try {
      return localStorage.getItem("stimmy.drawer");
    } catch {
      return null;
    }
  })();
  let height: Height = HEIGHTS.find((it) => it === kept) ?? "mid";
  /** Each value a control in a list, where the drawer is at its highest; told as it is dragged, by which height it is nearer. */
  let rich = false;
  /** One row of what there is, as a toolbar, where the drawer is at its lowest (docs/mockups/drawer-heights.html). */
  let bare = false;
  /** Only a phone upright has the three heights (web/index.html). */
  const upright = window.matchMedia("(max-width: 899px) and (min-height: 501px)");
  /** Beside the scene, with all its height (docs/mockups/desktop-layout.html): the values alone, each a control, the list of layers a tree of its own. */
  const desk = window.matchMedia(DESK);
  const wide = window.matchMedia(WIDE);
  /** The page runs: before that, what a drawer at its highest draws reads what the page has not made yet. */
  let begun = false;
  const grab = el("button", "focus-grab");
  grab.type = "button";
  grab.setAttribute("aria-label", "Drawer height");
  element.prepend(grab);
  /** The three heights in px, as the page is now. */
  const heights = (): Record<Height, number> => {
    const foot = element.getBoundingClientRect().bottom;
    const top = document.querySelector("#topbar")?.getBoundingClientRect().bottom ?? 0;
    return { low: 118, mid: Math.min(272, window.innerHeight / 2), high: Math.max(280, foot - top - 150) };
  };
  /** The height it is dragged to, or on its way to rest at, in px. */
  let living: number | undefined;
  const live = (px: number | undefined) => {
    living = px;
    if (px === undefined) {
      delete document.body.dataset.drawerLive;
      document.body.style.removeProperty("--drawer-live");
    } else {
      document.body.dataset.drawerLive = "";
      document.body.style.setProperty("--drawer-live", `${px}px`);
    }
  };
  /** Laid out as the drawer is at `to`: a toolbar, chips, or a control for each value. */
  const enrich = (to: Height) => {
    if (upright.matches) element.dataset.lay = to;
    else delete element.dataset.lay;
    const [richer, barer] = [to === "high" || desk.matches, to === "low" && upright.matches];
    if (richer === rich && barer === bare) return;
    const taller = richer || bare;
    const left = rich && !richer;
    [rich, bare] = [richer, barer];
    // A row waiting for a motion in the list is still the one waiting among the tiles: gone into.
    if (left && picked !== undefined) valued ??= amountOf(picked)?.property ?? picked;
    draw();
    // What it holds changes into the other, not at a stroke.
    comes(body, `translateY(${taller ? 10 : -10}px)`);
  };
  /** At rest at `to`; `keep`, and it opens so next time. */
  const settle = (to: Height, from?: number, keep = true) => {
    height = to;
    if (keep) try {
      localStorage.setItem("stimmy.drawer", to);
    } catch {
      // Kept for the visit alone.
    }
    const end = () => {
      document.body.dataset.drawer = to;
      live(undefined);
      enrich(to);
    };
    if (from === undefined) return end();
    glide(from, heights()[to], end);
  };
  /** The drawer's edge taken from one height to another, and what follows once it is there. */
  const glide = (from: number, target: number, end: () => void) => {
    if (calm()) return end();
    const began = performance.now();
    const step = (now: number) => {
      // A frame's time may be a little before it was asked for: never back past where it began.
      const t = Math.min(1, Math.max(0, (now - began) / PACE.steady));
      live(from + (target - from) * (1 - (1 - t) ** 3));
      if (t < 1) requestAnimationFrame(step);
      else end();
    };
    requestAnimationFrame(step);
  };
  document.body.dataset.drawer = height;
  // On a phone on its side it is a column at the right, put away to the screen's edge and back by the same grip.
  /** What it was asked for as it was put away, and whether it is. */
  let away: string | undefined;
  const askedFor = () => (focus.at === "adding" ? "adding" : picked ?? asking?.join() ?? "");
  const putColumn = (off: boolean) => {
    away = off ? askedFor() : undefined;
    document.body.toggleAttribute("data-column-away", off);
    grab.setAttribute("aria-expanded", String(!off));
  };
  pullable(grab, { pad: element, away: () => away !== undefined, put: putColumn, sideways: padBeside, when: padBeside });
  grab.addEventListener("pointerdown", (event) => {
    if (padBeside()) return;
    grab.setPointerCapture(event.pointerId);
    const all = heights();
    const [y0, h0] = [event.clientY, element.getBoundingClientRect().height];
    let [at, moved] = [h0, false];
    const move = (e: PointerEvent) => {
      const dy = e.clientY - y0;
      if (!moved && Math.abs(dy) < 6) return;
      moved = true;
      at = Math.max(all.low, Math.min(all.high, h0 - dy));
      live(at);
      enrich(at > (all.mid + all.high) / 2 ? "high" : at < (all.low + all.mid) / 2 ? "low" : "mid");
    };
    const up = () => {
      grab.removeEventListener("pointermove", move);
      grab.removeEventListener("pointerup", up);
      grab.removeEventListener("pointercancel", up);
      // A touch steps through them; a drag comes to rest on the nearest, or the next the way it went.
      if (!moved) return settle(HEIGHTS[(HEIGHTS.indexOf(height) + 1) % 3]!, h0);
      let near = HEIGHTS.reduce((best, it) => (Math.abs(all[it] - at) < Math.abs(all[best] - at) ? it : best), height);
      if (near === height && Math.abs(at - h0) > 30) near = HEIGHTS[Math.max(0, Math.min(2, HEIGHTS.indexOf(height) + Math.sign(at - h0)))]!;
      settle(near, at);
    };
    grab.addEventListener("pointermove", move);
    grab.addEventListener("pointerup", up);
    grab.addEventListener("pointercancel", up);
  });
  let focus: Focus = { at: "none" };
  /** The property whose motions are open under its row; and whether the level asks which one to link. */
  let picked: string | undefined;
  let asking: readonly string[] | undefined;
  /** The rows drawn: what each links, and those something moves, which follow it. */
  let rows: { readonly property: string; readonly label: string; readonly element: HTMLElement; readonly now?: (value: number) => void; /** What it shows, when not its property as it is. */ readonly read?: (values: Readonly<Record<string, number>>) => number }[] = [];
  /** The input the Slots view shows, by group; the first that does something if not chosen. */
  const hearing = new Map<string, string>();
  /** The copy last touched in the scene, to go to it alone from what it is a copy of. */
  let lastCopy: string | undefined;
  /** The section gone into, the last of the trail; undefined for the level itself. A step is in its layout. */
  let opened: string | undefined;
  /** On a desktop, the view last asked for: the next thing chosen opens on it, where it has one. */
  let carried: string | undefined;
  /** The motion opened from a state, and that state. */
  let via: { readonly state: string; readonly rack: string } | undefined;
  /** The value of it gone into, by its row's key. */
  let valued: string | undefined;
  /** What shows the value now beside its row: its tile, or its trace. */
  const following = new Map<string, () => void>();
  /** The same for the value open: what each copy has. */
  let lively: ((values: Readonly<Record<string, number>>) => void) | undefined;
  /** The action on the canvas whose choices are open: a place being filled or a thing put inside another, or one by name. */
  let choice: Choice | undefined;
  const canvas = canvasActions();
  const views = el("div", "canvas-views scroll-x");
  /** The view open, brought into the row where there are more than fit (the owner, step 309: "We should start allowing scrolling"); on a phone, chosen as the list's rows are, by the one in the middle (ui/tab-scrub.ts). */
  const inView = scrubTabs(views, matchMedia("(max-width: 899px), (max-height: 500px)"), () => {
    const on = views.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (on === null) return;
    const [left, right] = [on.offsetLeft - views.offsetLeft, on.offsetLeft - views.offsetLeft + on.offsetWidth];
    if (left < views.scrollLeft) views.scrollLeft = left;
    else if (right > views.scrollLeft + views.clientWidth) views.scrollLeft = right - views.clientWidth;
  });
  views.setAttribute("role", "toolbar");
  views.setAttribute("aria-label", "Views");
  // Under the trail, over the values they switch (the owner, step 281: "that shows that you're modifying your place in the hierarchy").
  head.after(views);
  /** What is done to several chosen, in the views' place: a row of its own, as a swipe along the views opens the one it stops on. */
  const acts = el("div", "canvas-views");
  acts.setAttribute("role", "toolbar");
  acts.setAttribute("aria-label", "Selected layers");
  acts.hidden = true;
  views.after(acts);
  /** What the views are of, in words, where the list has both a layout and what it holds. */
  const who = el("div", "focus-who");
  who.setAttribute("aria-live", "polite");
  who.hidden = true;
  acts.after(who);
  /** Each view's icon, by its name: one with none is its name alone. */
  const VIEW_ICONS: Readonly<Record<string, IconName>> = { Transform: "move", Shape: "polygon", Appearance: "colour", Layer: "layers", Layout: "arrange", [SLOTS]: "slots", History: "ago", Motions: "pulse", States: "state", Voice: "voice", Sound: "sound", Effect: "adjust", Slot: "inside", [VALUES]: "adjust", [ALL]: "inspect", Inspector: "inspect" };
  /** A button for each view of the level: on a desktop those of how it looks are one, their values under each other. */
  const tabsOf = (): HTMLElement[] => {
    const looks = !desk.matches ? [] : sections.filter(({ name }) => IN_DESIGN.has(name));
    if (looks.length === 0) return sections.map(({ button }) => button);
    const one = el("button", `focus-chip level-action${looks.some(({ button }) => button.classList.contains("said")) ? " said" : ""}`, DESIGN);
    one.type = "button";
    one.setAttribute("aria-pressed", String(IN_DESIGN.has(opened ?? "")));
    one.addEventListener("click", () => go(focus, looks[0]!.name));
    return [one, ...sections.filter((it) => !looks.includes(it)).map(({ button }) => button)];
  };
  /** The views of the level, on the canvas, the one gone into pressed; what is added from is not a view of anything, and stays a row in the drawer. */
  const onCanvas = () => focus.at !== "adding";
  const showViews = (all: HTMLElement | null | undefined) => {
    const buttons = onCanvas() ? [...tabsOf(), ...(all == null ? [] : [all, ...extras])] : [];
    for (const button of buttons) {
      const name = button.textContent ?? "";
      if (name === DESIGN) continue;
      const face = VIEW_ICONS[name];
      button.setAttribute("aria-pressed", String(opened === name));
      if (face !== undefined && button.querySelector("svg") === null) button.replaceChildren(icon(face), el("small", "", name));
    }
    const along = views.scrollLeft;
    views.replaceChildren(...buttons);
    inView();
    views.hidden = buttons.length === 0;
    views.scrollLeft = along;
    ownViews = buttons;
    // What this level's views are, for when it is a row in the band of the level above.
    if (buttons.length > 0) viewsSeen.set(`${hooks.scene.chosen()} ${JSON.stringify(focus)}`, buttons.map((button) => button.textContent ?? ""));
  };
  /** The views of the level itself, as last shown. */
  let ownViews: HTMLElement[] = [];
  /** What a level opens that is not a view of its values, after All. */
  let extras: HTMLElement[] = [];
  /** The views each level showed when it was last gone into, by entity and focus. */
  const viewsSeen = new Map<string, readonly string[]>();
  /** The rows of the list now, by id: what each goes to. */
  let rowCards = new Map<string, Card>();
  /** The views found for the rows of the list as it is drawn now, by entity and level. */
  const viewsFound = new Map<string, readonly string[]>();
  /**
   * The views a row's level has, before it is gone into: the level drawn aside and what it shows read from it, so a row
   * says what its level will, whatever it is. Another entity's is known by what it is: a whole entity's are always the same.
   */
  const viewsOf = (card: Card): readonly string[] => {
    const entity = card.entity ?? hooks.scene.chosen();
    const key = `${entity} ${JSON.stringify(card.to)}`;
    const found = viewsFound.get(key);
    if (found !== undefined) return found;
    let names: readonly string[];
    if (entity !== hooks.scene.chosen()) names = viewsSeen.get(key) ?? (card.to.at === "none" ? ["Transform", "Appearance", MOTIONS, "States", ALL] : card.to.at === "effect" ? ["Effect"] : []);
    else {
      const read = peeked(card.to);
      if (read === undefined) return viewsSeen.get(key) ?? [];
      names = read;
    }
    viewsFound.set(key, names);
    return names;
  };
  /** The names of the views the level at `to` shows, in order: it is drawn as it would be, read, and what is here put back. */
  const peeked = (to: Focus): readonly string[] | undefined => {
    const definition = hooks.definition();
    const kept = { focus, rows, sections, strips, faces, actions, listed, rowPointed, wholeRow, extras, scope, shown, listLevel, rowCards, layerPart, ticked, listRows, at: element.dataset.at, head: [...head.childNodes], body: [...body.childNodes], following: new Map(following), top: body.scrollTop };
    try {
      focus = valid(definition, to);
      [rows, sections, strips, faces, actions, extras] = [[], [], [], [], [], []];
      drawLevel(definition);
      const names = sections.map(({ name }) => name);
      if (!(focus.at === "part" && focus.own === true) && !names.includes("Appearance") && laidOn(definition) !== undefined) names.push("Appearance");
      if ((focus.at === "none" || focus.at === "part" || focus.at === "group" || (focus.at === "held" && focus.over === undefined)) && hooks.scene.chosen() !== hooks.scene.root()) names.push(...(voiceAt(definition) === undefined || hooks.parts.open() !== undefined ? [] : [VOICE]), MOTIONS, ...(hooks.parts.open() === undefined ? [STATES] : []));
      if (body.querySelector("[data-all]") !== null) names.push(ALL, ...extras.map((it) => it.textContent ?? ""));
      return names;
    } catch {
      // Not yet, as the page is still being made: asked again when the row comes to the band.
      return undefined;
    } finally {
      ({ focus, rows, sections, strips, faces, actions, listed, rowPointed, wholeRow, extras, scope, shown, listLevel, rowCards, layerPart, ticked, listRows } = kept);
      if (kept.at === undefined) delete element.dataset.at;
      else element.dataset.at = kept.at;
      head.replaceChildren(...kept.head);
      body.replaceChildren(...kept.body);
      following.clear();
      lively = undefined;
      for (const [key, now] of kept.following) following.set(key, now);
      body.scrollTop = kept.top;
    }
  };
  /**
   * The views shown are those of the row in the band, each opening it there (the owner, step 295: "Tabs follow the
   * highlighted row"); with none in the band, the level's own ("when you deselect, you reference the component that you're in").
   */
  /** A view of a row opened from the list it is in: the level it was opened at, and the list to go back to. */
  let peek: { readonly key: string; readonly back: Crumb } | undefined;
  const whereOf = (at: Focus) => `${hooks.scene.chosen()} ${levelKey(at)}`;
  const whereKey = () => whereOf(focus);
  const showRowViews = (card: Card | undefined) => {
    if (!onCanvas()) return;
    sayWho(card);
    // One with none of its own (a slot nothing fills) leaves the level's: the views never go.
    const found = card === undefined ? undefined : viewsOf(card);
    const names = found?.length === 0 ? undefined : found;
    const buttons = names === undefined || card === undefined ? ownViews : names.map((name) => {
      const face = VIEW_ICONS[name];
      const button = el("button", "focus-chip level-action", ...(face === undefined ? [name] : [icon(face), el("small", "", name)]));
      button.type = "button";
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => {
        // Where the row is: ‹ comes back here, not to the row's own level (the owner, step 305: "When clicking states, it nests me in the child component").
        const back: Crumb = { label: shown.at(-1)?.label ?? "", entity: hooks.scene.chosen(), to: focus };
        visit({ ...(card.entity === undefined ? {} : { entity: card.entity }), to: card.to, section: name });
        peek = { key: whereKey(), back };
        draw();
      });
      return button;
    });
    views.replaceChildren(...buttons);
    inView();
    views.hidden = buttons.length === 0;
  };
  /** In a step, the views are still those of the layout it is in, so the row stays as it was: each goes back up to that one. */
  const stepViews = () => {
    if (focus.at !== "step") return;
    const to: Focus = { at: "group", group: focus.group, inner: focus.inner ?? [] };
    const names = viewsOf({ label: "", face: el("span", ""), to });
    if (!names.includes(opened!)) return;
    // On a desktop those of how it looks are one, as they are in the layout.
    const looks = desk.matches ? names.filter((name) => IN_DESIGN.has(name)) : [];
    ownViews = (looks.length === 0 ? names : [DESIGN, ...names.filter((name) => !looks.includes(name))]).map((name) => {
      const face = VIEW_ICONS[name];
      const button = el("button", "focus-chip level-action", ...(face === undefined ? [name] : [icon(face), el("small", "", name)]));
      button.type = "button";
      button.setAttribute("aria-pressed", String(name === opened));
      button.addEventListener("click", () => go(to, name === DESIGN ? looks[0]! : name));
      return button;
    });
    views.replaceChildren(...ownViews);
    inView();
  };
  /**
   * A layout and what it holds, told apart (docs/mockups/layout-or-component.html): the layout a row over its
   * components in the list, and, with a view of either open, both still there to go between, over its values.
   */
  const pairNow = (definition: EntityDefinition): { readonly group: string; readonly inner: readonly string[]; readonly level: ArrangementRoot; readonly cards: readonly Card[] } | undefined => {
    if (focus.at !== "group" && focus.at !== "step" && !(focus.at === "held" && focus.over === undefined)) return undefined;
    const { group } = focus;
    const inner = focus.inner ?? [];
    const root = rootOf(group);
    const level = root === undefined ? undefined : levelOf(root, inner);
    if (level === undefined) return undefined;
    const cards = heldCards(definition, group, inner).filter((card) => card.empty !== true);
    return cards.length === 0 ? undefined : { group, inner, level, cards };
  };
  /** The same where one half is missing, over its Layout: one thing with no layout, or a line with nothing on it. */
  const halfNow = (): { readonly group: string; readonly inner: readonly string[]; readonly level: ArrangementRoot; readonly cards: readonly Card[] } | undefined => {
    if (opened !== LAYOUT || (focus.at !== "group" && !(focus.at === "held" && focus.over === undefined))) return undefined;
    const { group } = focus;
    const inner = focus.at === "held" ? [...(focus.inner ?? []), focus.key] : focus.inner ?? [];
    const level = rootOf(group) === undefined ? undefined : levelOf(rootOf(group)!, inner);
    if (level === undefined) return undefined;
    if (!isArrangement(level)) return { group, inner, level, cards: [{ label: madeName(level as Made, hooks.registry, inner.at(-1) ?? group), face: icon("polygon"), to: focus }] };
    return isCurve(level, hooks.registry) ? { group, inner, level, cards: [{ label: "Put on it", face: icon("add"), to: { at: "filling", group, inner }, empty: true }] } : undefined;
  };
  /** How many copies there are of what a card is, where it is one shape on each. */
  const copiesOfCard = (definition: EntityDefinition, { to }: Card): number => {
    // In a component open where it is used, every instance changes: how many is said over the scene.
    if (hooks.parts.open() !== undefined) return 1;
    if (to.at !== "held") return 1;
    const root = rootOf(to.group);
    if (root === undefined) return 1;
    // In a template's slot: as many as it has places of that name.
    if (isEntryUse(levelOf(root, to.inner ?? []) as Made)) {
      const its = madeInSlot({ group: to.group, inner: to.inner ?? [] }, to.key);
      return new Set(Object.entries(definition.components ?? {}).flatMap(([name, use]) => (use.made === to.group ? its.exec(name)?.[0] ?? [] : []))).size;
    }
    // A component is changed as one, whatever it is made of.
    const held = madeAt(root, [...(to.inner ?? []), to.key]);
    if (held !== undefined && partOf(held) !== undefined) return copiesHolding(to.group, [...(to.inner ?? []), to.key]).length;
    const way = (to.inner ?? []).join("\u0000");
    return Object.entries(definition.components ?? {}).filter(([name, use]) => {
      if (use.made !== to.group || use.kind === "path" || use.kind === "pivot") return false;
      const at = located(root, to.group, name);
      return at?.key === to.key && at.inner.join("\u0000") === way;
    }).length;
  };
  /** What the row in the band is: the layout, or what every copy of it holds. */
  const sayWho = (card: Card | undefined) => {
    const pair = wholeRow ? pairNow(hooks.definition()) : undefined;
    who.hidden = pair === undefined;
    if (pair === undefined) return;
    if (card === undefined) return who.replaceChildren("Editing ", el("b", "", "the layout"));
    const n = copiesOfCard(hooks.definition(), card);
    // An instance's own values are of this one use of its component: the component is changed from Edit.
    const definition = hooks.definition();
    const { to } = card;
    const made = to.at === "held" || to.at === "group" ? madeAt(definition.arrangements![to.group]!, [...(to.inner ?? []), ...(to.at === "held" ? [to.key] : [])]) : undefined;
    const its = partOf(made);
    const instance = its !== undefined && hooks.parts.main(its) !== undefined;
    who.replaceChildren("Editing ", el("b", "", card.label), ...(instance ? [n > 1 ? `, only these ${n} change` : ", only this one changes"] : n > 1 ? [`, all ${n} change`] : []));
  };
  /** With a view open: the layout and what it holds beside each other over the values, one press between them. */
  const showPair = (definition: EntityDefinition) => {
    if (!wholeRow) who.hidden = true;
    if (opened === undefined || bare || wide.matches || hooks.isolated() || element.classList.contains("in-state") || (valued !== undefined && opened !== SLOTS && !BY_VALUE.has(opened))) return;
    const half = halfNow();
    const pair = half ?? pairNow(definition);
    if (pair === undefined) return;
    // Which of the two is being edited is what is lit here.
    who.hidden = true;
    const { group, inner, level, cards } = pair;
    const plain = plainGroup(definition, { group, inner });
    const use = isArrangement(level) ? (level.steps ?? []).find((step): step is EntryUse => isEntryUse(step) && entryOf(step.use, hooks.registry).group === "place") : undefined;
    const whole: Card = { label: plain ? "Group" : half === undefined && !isArrangement(level) ? madeName(level as Made, hooks.registry, inner.at(-1) ?? group) : LAYOUT, face: icon("arrange"), to: { at: "group", group, inner } };
    // One thing by itself is its own level: beside its layout, which is none, it is gone to by its shape.
    const itself = half !== undefined && !isArrangement(level);
    const tabs = [whole, ...cards].map((card) => {
      // A step is in the layout: pressed there, the layout's tab goes back up to it.
      const here = itself ? card === whole : levelKey(card.to) === levelKey(focus);
      const on = here || (card === whole && focus.at === "step");
      const n = itself ? 1 : copiesOfCard(definition, card);
      const taking = opened === VALUES && on ? keysOf(focus) : undefined;
      const one = taking === undefined ? undefined : shownCopy(`${taking.group}/${taking.keys.join("/")}`);
      if (card.empty === true) {
        const b = el("button", "pair-tab add", icon("add"), el("span", "", card.label));
        b.type = "button";
        b.addEventListener("click", () => go(card.to));
        return b;
      }
      const under = card === whole ? (whole.label !== LAYOUT ? undefined : itself ? "none" : use === undefined ? (isArrangement(level) && placedByFormula(level.steps) !== undefined ? "formulas" : undefined) : entryLabel(use.use, hooks.registry)) : one !== undefined ? `copy ${one + 1}` : n > 1 ? `all ${n}` : itself ? "just one" : undefined;
      const b = el("button", "pair-tab", el("span", "", card.label), ...(under === undefined ? [] : [el("small", "", under)]));
      b.type = "button";
      b.prepend(icon(card !== whole ? "polygon" : plain ? "group" : "arrange"));
      b.setAttribute("aria-pressed", String(on));
      b.addEventListener("click", () => {
        if (here) return;
        // The same view of the other, where it has one.
        const names = itself ? viewsOf(card).filter((name) => name !== LAYOUT && name !== "Transform") : viewsOf(card);
        const view = names.includes(opened!) ? opened! : card === whole && names.includes(LAYOUT) ? LAYOUT : names.includes("Shape") ? "Shape" : names[0];
        pointedAt.set(whereOf(whole.to), card === whole ? WHOLE : rowId(card.to));
        go(card.to, view);
      });
      return b;
    });
    const row = el("div", "pair scroll-x", ...tabs);
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Layout or component");
    body.prepend(row);
  };
  let actions: CanvasAction[] = [];
  /** The blend and opacity of what is here, shown under its Appearance. */
  let layerPart: HTMLElement | undefined;
  /** The sections of the level drawn, each gone into from its button in the level's row (`gathered`). */
  let sections: { readonly name: string; readonly element: HTMLElement; readonly button: HTMLButtonElement }[] = [];
  /** The trail as last drawn, for All properties; and the component that is on. */
  let shown: readonly Crumb[] = [];
  let scope: string | undefined;
  /** The level the bar last drew, and the entity it was on. */
  let drawnLevel = "";
  /** The same without the value open in it. */
  let drawnBeside = "";
  let drawnEntity: string | undefined;
  /** The choices last shown on the canvas, and what for. */
  let drawnChoice = "";
  /** What the choices open show in small: the entity as each would have it. */
  let strips: readonly { readonly canvas: HTMLCanvasElement; readonly definition: () => EntityDefinition }[] = [];
  /** Each layer's picture, kept while the rows are made again. */
  const pictures = new Map<string, HTMLCanvasElement>();
  /** Those of the list now, to be drawn. */
  /** The row each level's list was last on, by level; whether a list was drawn this time; and the side the level drawn next arrives from. */
  const pointedAt = new Map<string, string>();
  /** What the trail named before this level was gone to: come back up from one of its rows, or from one just added, that row is the one in the band. */
  let trailBefore: ReadonlySet<string> = new Set();
  /** Gone up by a touch beside a layout's component on the scene: to the layout, not to the row come from. */
  let besideIt = false;
  /** The row a list begins on: that one, else the one it was last on, else the first; in a level gone into, none, so that its tabs are of what its title names. */
  const beginAt = (level: string, inside: boolean): string | undefined => {
    const from = [...rowCards].find(([, card]) => trailBefore.has(`${card.entity ?? hooks.scene.chosen()} ${JSON.stringify(card.to)}`))?.[0];
    if (from !== undefined) pointedAt.set(level, from);
    else if (inside && !pointedAt.has(level)) pointedAt.set(level, NONE);
    return pointedAt.get(level);
  };
  /** The level whose list is shown, if one is. */
  let listLevel: string | undefined;
  /** Whether a row of the list shown is in the band. */
  let rowPointed = false;
  /** Whether the list shown has the layout's own row over what it holds. */
  let wholeRow = false;
  /** No row in the band: the level itself is what is chosen. Whether there was one. */
  const deselect = (): boolean => {
    if (!listed || !rowPointed || listLevel === undefined) return false;
    pointedAt.set(listLevel, wholeRow ? WHOLE : NONE);
    rowPointed = false;
    draw();
    return true;
  };
  let listed = false;
  let arriving: { readonly way: 1 | -1; readonly from: number } | undefined;
  let faces: LayerPicture[] = [];

  const chip = (label: string | Node, title: string, then: () => void, className = "", colour?: string): HTMLButtonElement => {
    const b = el("button", `focus-chip ${className}`.trim());
    b.type = "button";
    b.ariaDescription = title;
    if (colour !== undefined) b.append(Object.assign(el("span", "focus-dot"), { style: `background:${colour}` }));
    b.append(label);
    b.addEventListener("click", then);
    return b;
  };
  /** With panels beside the scene, what is being added to: the library is over the page by the button that asked (ui/add-pop.ts), what is chosen still in its panel. */
  let adding: { readonly entity: string; readonly into?: string } | undefined;
  const addPop = createAddPop(() => layersHead.querySelector<HTMLElement>(".layers-add"), (elsewhere) => {
    const picking = fillOver;
    fillOver = adding = undefined;
    if (picking !== undefined && choice === picking) choice = undefined;
    // A holder made at the scene's top and left empty is not stayed on; a press elsewhere has done what it does first.
    const after = () => {
      if (picking !== undefined) draw();
      offEmpty();
    };
    if (elsewhere) window.addEventListener("pointerup", () => setTimeout(after), { once: true });
    else after();
  });
  /** What a path's or a layout's places are filled with is picked there too, where Layers' own ＋ asked for it. */
  let fillOver: typeof choice;
  let byLayers = false;
  const offEmpty = () => {
    const { scene } = hooks;
    const root = scene.root();
    if (adding === undefined && focus.at === "none" && root !== undefined && scene.chosen() !== root && scene.only() === undefined && scene.things() > 0 && contentsOf(scene.chosen()).length === 0) visit({ entity: root });
  };
  const go = (next: Focus, into?: string, value?: string) => {
    if (next.at === "adding" && desk.matches) {
      adding = { entity: hooks.scene.chosen(), ...(next.into === undefined ? {} : { into: next.into }) };
      return draw();
    }
    adding = undefined;
    if (!swiping) forward = [];
    choice = undefined;
    if (next.at !== "filling") canvas.at(undefined);
    // What fills it or goes round it is picked on the canvas; the drawer stays on what it is for.
    if (next.at === "filling" || next.at === "wrapping") {
      choice = next;
      fillOver = byLayers && desk.matches ? choice : undefined;
      next = chosenFor(next);
      if (levelKey(next) === levelKey(focus)) [into, value] = [opened, valued];
    }
    // Another view: nothing is waiting to be linked.
    if (desk.matches && next.at !== "step") carried = into ??= carried;
    if (into !== opened || value !== valued) picked = after = undefined;
    if (value !== held?.key || levelKey(next) !== levelKey(focus)) held = undefined;
    opened = into;
    valued = value;
    if (into !== MOTIONS || value !== via?.rack) via = undefined;
    if (levelKey(next) !== levelKey(focus) || into !== LAYOUT) point = undefined;
    if (levelKey(next) !== levelKey(focus)) {
      picked = undefined;
      asking = undefined;
    }
    // Come to a layout from elsewhere, it is the layout that is chosen; from what it holds, that still is.
    if (next.at === "group" && !(("group" in focus) && focus.group === next.group && (focus.inner ?? []).length >= (next.inner ?? []).length)) pointedAt.delete(whereOf(next));
    focus = next;
    status.textContent = "";
    // Gone anywhere but among that row's views: it is a level like any other again.
    if (peek !== undefined && (whereKey() !== peek.key || opened === undefined)) peek = undefined;
    draw();
    hooks.moved(focus);
  };
  /** An edit to the chosen entity: refused edits say why, kept ones redraw through the page (`refresh`). */
  const edit = (next: EntityDefinition, said?: string, before?: EntityDefinition) => {
    const refused = hooks.change(next);
    status.textContent = refused ?? "";
    if (refused === undefined && said !== undefined) hooks.announce(said, before);
    return refused;
  };
  const rootOf = (group: string) => hooks.definition().arrangements?.[group];
  /** The path the bar is on: the group itself (`[]`), or one nested in its copies. */
  const levelOf = (root: ArrangementRoot, inner: readonly string[]): ArrangementRoot | undefined => {
    if (inner.length === 0) return root;
    const made = madeAt(root, inner);
    return made === undefined || isHole(made) ? undefined : made as ArrangementRoot;
  };
  /** Whether a thing is gone into: a path, or a component with slots to fill. */
  const isLevel = (made: Made | undefined): made is Arrangement | EntryUse => made !== undefined && (isArrangement(made) || (isEntryUse(made) && slotsOfEntry(made.use, hooks.registry).length > 0));
  /** What a component of the person's own is used as `made`: its name in the library. */
  const partOf = (made: Made | undefined): string | undefined => (made !== undefined && isEntryUse(made) && hooks.registry.entries?.[made.use]?.group === "component" ? made.use : undefined);
  /** A change to that path, written back into the group. */
  const setLevel = (group: string, inner: readonly string[], next: ArrangementRoot, said?: string) => {
    if (inner.length === 0) return setRoot(group, next, said);
    return setRoot(group, withPathAt(rootOf(group)!, inner, next as Arrangement | EntryUse), said);
  };
  const setRoot = (group: string, root: ArrangementRoot, said?: string) => {
    const definition = hooks.definition();
    return edit(withArrangement(definition, group, root), said, definition);
  };
  /** What a choice on the canvas is made for: the thing put inside another, what is replaced, or the path filled. */
  const chosenFor = (at: Focus & { at: "filling" | "wrapping" }): Focus => {
    const { group } = at;
    const inner = at.inner ?? [];
    const keys = at.at === "wrapping" ? inner : at.replace === undefined ? undefined : [...inner, at.replace];
    if (keys === undefined || keys.length === 0) return { at: "group", group, inner };
    const root = rootOf(group);
    const made = root === undefined ? undefined : madeAt(root, keys);
    if (made === undefined || isHole(made)) return { at: "group", group, inner };
    return isLevel(made) ? { at: "group", group, inner: keys } : { at: "held", group, inner: keys.slice(0, -1), key: keys.at(-1)! };
  };
  /** Go to a crumb or a card: on another entity, that entity first. */
  const visit = (to: { readonly entity?: string; readonly to?: Focus; readonly section?: string; readonly value?: string }) => {
    if (to.entity !== undefined) hooks.chooseEntity(to.entity);
    // Asked for in the drawer: its choices are not by a place on the scene.
    canvas.at(undefined);
    go(to.to ?? { at: "none" }, to.section, to.value);
  };
  /**
   * Where the bar is, as crumbs (after Unity's and Unreal's hierarchy
   * breadcrumbs): the scene, the entity, the group, each path nested in it,
   * then what is open; every crumb but the last goes back up to it in one
   * tap, and ‹ goes up one.
   */
  const crumbs = (items: readonly Crumb[]) => {
    shown = items;
    return trailOf(items);
  };
  /** A group's layout, a step's level up. */
  const layoutCrumb = (group: string, inner: readonly string[]): Crumb => {
    return { label: LAYOUT, to: { at: "group", group, inner }, section: LAYOUT };
  };
  const trailOf = (items: readonly Crumb[], leave?: () => void) => {
    const nav = el("nav", "focus-crumbs scroll-x");
    nav.setAttribute("aria-label", "Where you are");
    const goTo = (crumb: Crumb) => () => {
      leave?.();
      visit(crumb);
    };
    items.forEach((crumb, k) => {
      if (k > 0) nav.append(el("span", "focus-crumb-sep", "›"));
      if (k < items.length - 1) {
        const b = el("button", "focus-crumb", crumb.label);
        b.type = "button";
        b.title = `Back to ${crumb.label}`;
        b.addEventListener("click", goTo(crumb));
        nav.append(b);
      } else {
        const here = el("b", "focus-crumb here", ...(crumb.group === true ? [icon("group")] : []), crumb.label);
        here.setAttribute("aria-current", "location");
        here.addEventListener("click", () => void deselect());
        nav.append(here);
      }
    });
    // Where it is, in whole words: the levels there is no room for are behind "…", which shows them all.
    const levels = [...nav.children].slice(0, -1) as HTMLElement[];
    const more = el("button", "focus-crumb", "…");
    more.type = "button";
    more.title = more.ariaLabel = "Show every level";
    const after = el("span", "focus-crumb-sep", "›");
    nav.prepend(more, after);
    const fit = () => {
      const whole = nav.classList.contains("whole");
      for (const part of levels) part.hidden = false;
      more.hidden = after.hidden = true;
      if (whole || nav.clientWidth === 0) return;
      const over = () => nav.scrollWidth > nav.clientWidth + 1;
      for (let k = 0; k < levels.length && over(); k += 2) {
        more.hidden = after.hidden = false;
        levels[k]!.hidden = levels[k + 1]!.hidden = true;
      }
      // No room even so: ‹ is the way up.
      if (over()) more.hidden = after.hidden = true;
    };
    more.addEventListener("click", () => {
      nav.classList.add("whole");
      fit();
      nav.scrollLeft = nav.scrollWidth;
      const away = (event: Event) => {
        if (nav.contains(event.target as Node)) return;
        document.removeEventListener("pointerdown", away, true);
        nav.classList.remove("whole");
        fit();
      };
      document.addEventListener("pointerdown", away, true);
    });
    more.hidden = after.hidden = true;
    new ResizeObserver(fit).observe(nav);
    const box = el("div", "focus-title focus-where");
    const up = items.at(-2);
    // From a view of a row, back to the list the row is in.
    const above = up !== undefined && leave === undefined && peek !== undefined && peek.key === whereKey() && up.section === undefined && up.value === undefined && items === shown ? peek.back : up;
    if (above !== undefined) {
      // In words where a value has the toolbar to itself: there ‹ alone was not read as the way out of it.
      const back = el("button", "focus-back", icon("back"), el("span", "back-word", "Back"));
      back.type = "button";
      back.title = back.ariaLabel = `Back to ${above.label}`;
      back.addEventListener("click", goTo(above));
      box.append(back);
    }
    box.append(nav);
    return box;
  };
  /** The crumbs above what is in the entity: the scene, then what the entity is in and itself. */
  const roots = (): Crumb[] => {
    const { scene } = hooks;
    const only = scene.only();
    const root = scene.root();
    const top: Crumb = { label: scene.label(), entity: only ?? root ?? scene.chosen(), to: { at: "none" } };
    if (only !== undefined || scene.chosen() === root) return [top];
    return [top, ...scene.down(scene.chosen()).map(({ name, label }): Crumb => ({ label, entity: name, to: { at: "none" } }))];
  };
  /** An arrangement as a card's picture: where its copies are. */
  /** What one of a component is made of, at rest, each shape where it is in it. */
  const madeOf = ({ use, sets }: EntryUse): PlacedShape[] => {
    const { registry } = hooks;
    try {
      const alone = expandRepeats({ nodes: {}, links: [], exposes: {}, arrangements: { it: { use, ...(sets === undefined ? {} : { sets }) } } } as unknown as EntityDefinition, registry);
      const places = layout(alone, {}, registry);
      return Object.entries(alone.components ?? {}).slice(0, MOST_DRAWN).flatMap(([name, part]) => {
        const kind = kindOf(part);
        if (kind.heard === true || kind.unseen === true || kind.filter === true || kind.box === undefined || part.hidden === true) return [];
        const properties = componentProperties(part, registry);
        return [{ kind: part.kind, values: Object.fromEntries(Object.entries(properties).map(([key, { rest }]) => [key, rest])), colours: coloursIn(kind, properties), place: places[name]! }];
      });
    } catch {
      // It cannot be made by itself: it is drawn as anything is.
      return [];
    }
  };
  /** The colours of a shape, by what each is of. */
  const coloursIn = (kind: ComponentKind, properties: Readonly<Record<string, { readonly rest: number }>>): Record<string, string> => Object.fromEntries((kind.colours ?? []).flatMap((colour) => {
    const [l, c, h] = ["l", "c", "h"].map((channel) => properties[`${colour}.${channel}`]?.rest);
    return l === undefined || c === undefined || h === undefined ? [] : [[colour, oklchToHex({ l, c, h })]];
  }));
  const copiesFace = (level: Arrangement): Node => {
    const looks = lookAfter(level as ArrangementRoot, (level.steps ?? []).length, hooks.registry);
    return thumb(looks.at(-1) ?? [], reachOf(looks), false);
  };
  const madeCard = (label: string, made: Made, definition: EntityDefinition, to: Focus): Card => {
    const shape = isArrangement(made) ? undefined : shapeOf(made, hooks.registry);
    const line = linedBy(made, hooks.registry);
    return { label, face: line !== undefined && isCurve(made, hooks.registry) ? pathPreview(line.use, hooks.registry, made as ArrangementRoot) ?? icon("curve") : isArrangement(made) ? copiesFace(made) : icon(shape === undefined ? "arrange" : componentIcon(shape.shape.kind)), to };
  };
  /** What the scene holds: its effects, then its entities (the one it has is the scene, so what that holds). */
  const sceneContents = (): Card[] => {
    const { scene } = hooks;
    const root = scene.root();
    const only = scene.only();
    return [
      ...Object.entries(root === undefined ? {} : scene.definition(root).effects ?? {}).map(([name, use]): Card => ({ label: name, face: icon(use.kind === "camera" ? "camera" : "wand"), entity: root!, to: { at: "effect", effect: name }, off: use.off === true })),
      ...(only === undefined ? scene.under(undefined).map(entityCard) : contentsOf(only)),
    ];
  };
  const entityCard = (it: EntityCard): Card => ({ label: it.label, face: icon("entity"), entity: it.name, to: { at: "none" }, eye: it });
  /** What an entity holds, or, `within` a shape of its own, what is nested in that: its shapes, its groups, then what belongs to it. Those an arrangement made are in its group; those nested a level down, in what holds them. */
  const contentsOf = (entity: string, within?: string): Card[] => {
    const definition = hooks.scene.definition(entity);
    // Front first; what draws nothing (the entity's own voice, a group with nothing in it) after. A voice on one of them is under it (`voicesUnder`).
    const order = stacked(definition, hooks.registry);
    const masks = new Set(order.map((it) => it.mask));
    const cards = [
      ...Object.entries(definition.components ?? {}).filter(([component, use]) => use.made === undefined && component !== "" && use.kind !== "path" && !masks.has(component) && voicedLayer(definition, component, hooks.registry) === undefined)
        .map(([component, use]): Card => ({ label: partLabel(definition, component), face: icon(componentIcon(use.kind)), entity, to: { at: "part", component } })),
      ...Object.entries(definition.arrangements ?? {}).filter(([group]) => !masks.has(group)).map(([group, root]): Card => ({ ...(entity === hooks.scene.chosen() ? coreCard(definition, group, []) : undefined) ?? madeCard(levelName(groupLabel(definition, group, hooks.registry), root), root, definition, { at: "group", group }), entity })),
    ].flatMap((card): Card[] => {
      const name = card.to.at === "part" ? card.to.component : (card.to as { group: string }).group;
      if (nestedIn(definition, name) !== within) return [];
      const at = order.findIndex((it) => it.name === name);
      const of = definition.components?.[name] === undefined ? pathName(name) : name;
      const blend = blendLabel(definition, of);
      return [at < 0 ? card : { ...card, ...(blend === undefined ? {} : { blend }), layer: { at } }];
    });
    return [...inOrder(cards), ...(within === undefined ? hooks.scene.under(entity).map(entityCard) : [])];
  };
  /** The component open at `inner` of a group, a card by its own name; nothing where none is open there. */
  const coreCard = (definition: EntityDefinition, group: string, inner: readonly string[]): Card | undefined => {
    if (openAt(definition, group)?.join("/") !== inner.join("/")) return undefined;
    const core = coreOf(definition, group, inner);
    return { ...madeCard(hooks.parts.open()!.label, madeAt(definition.arrangements![group]!, core)!, definition, { at: "group", group, inner: core }), core: true };
  };
  /** The voices on what a card is of, listed under it. */
  const voicesUnder = (definition: EntityDefinition, { to, entity, own, empty, standing }: Card): Card[] => {
    if (own === true || empty === true || standing === true) return [];
    const on = to.at === "part" ? to.component : to.at === "group" ? wayOf(to.group, to.inner ?? []) : to.at === "held" ? wayOf(to.group, to.inner ?? [], to.key) : undefined;
    if (on === undefined) return [];
    return playedVoicesOf(definition).filter(({ name, play }) => play.on === on && voicedLayer(definition, name, hooks.registry) !== undefined)
      .map(({ name }): Card => ({ label: name, face: icon(componentIcon(definition.components![name]!.kind)), ...(entity === undefined ? {} : { entity }), to: { at: "part", component: name } }));
  };
  /** What a voice is on, to go to: undefined for anything else, and for a voice of the whole entity. */
  const voicedBy = (definition: EntityDefinition, name: string): Focus | undefined => {
    const at = voicedLayer(definition, name, hooks.registry);
    return at === undefined ? undefined : focusOf(definition, at);
  };
  /** What each copy of a group's path holds. */
  const heldCards = (definition: EntityDefinition, group: string, inner: readonly string[]): Card[] => {
    const root = definition.arrangements?.[group];
    const level = root === undefined ? undefined : levelOf(root, inner);
    if (!isLevel(level)) return [];
    const held: [string, string, Made | undefined][] = isArrangement(level)
      ? Object.entries(level.each).filter(([key]) => maskedBy(definition, { in: { group, inner }, key }, hooks.registry) === undefined).map(([key, made]) => [key, key, isHole(made) ? undefined : made])
      : slotsOfEntry(level.use, hooks.registry).map((slot) => [slotKey(slot), slot, level.fill?.[slot]]);
    const cardFor = (key: string, name: string, made: Made | undefined): Card => {
      // An empty slot is filled by a touch.
      if (made === undefined) {
        // What a template draws there until then is what is seen, and gone into as anything else is.
        const other = isEntryUse(level) ? standsIn(level.use, name, hooks.registry) : undefined;
        return other === undefined
          ? { label: name, face: icon("add"), to: { at: "filling", group, inner, replace: key }, empty: true }
          : { ...madeCard(name, other, definition, { at: "held", group, inner, key }), standing: true };
      }
      const label = isArrangement(level) ? madeName(made, hooks.registry, key) : madeName(made, hooks.registry, isEntryUse(made) ? made.use : name);
      const core = coreCard(definition, group, [...inner, key]);
      if (core !== undefined) return core;
      return isLevel(made)
        ? madeCard(levelName(heldLabel(label, made, hooks.registry), made), made, definition, { at: "group", group, inner: [...inner, key] })
        : madeCard(label, made, definition, { at: "held", group, inner, key });
    };
    // Where every copy holds them all, those listed later are in front: front first, each with a grip.
    const layered = isArrangement(level) && ruleOf(level) === "all";
    const keys = held.map(([key]) => key).reverse();
    const cards = held.map(([key, name, made]): Card => {
      const at = keys.indexOf(key);
      const blend = made === undefined ? undefined : blendLabel(definition, isLevel(made) || shapeOf(made, hooks.registry) === undefined ? controlName.path(group, [...inner, key]) : controlName.each(group, inner, key));
      const use = isEntryUse(level);
      const within = made ?? (use ? standsIn(level.use, name, hooks.registry) : undefined);
      // In a slot: a template's, one left empty, or a room of its own.
      const slot = use || made === undefined || made.fit !== undefined ? { slot: { at: { group, inner }, key, ...(use && within !== undefined ? { holds: madeKind(within) } : {}) } } : {};
      return { ...cardFor(key, name, made), ...(use ? { label: slotLabel(level, key), ...(made === undefined && within !== undefined && isEntryUse(within) ? { face: entryFace(within.use, entryOf(within.use, hooks.registry), hooks.registry) } : {}) } : {}), ...slot, ...(blend === undefined ? {} : { blend }), ...(layered ? { layer: { at } } : {}) };
    });
    return layered ? inOrder(cards) : cards;
  };
  /** What a slot of `level` is called: a template's by the name it gives it. */
  const slotLabel = (level: Made | undefined, key: string): string => (level !== undefined && isEntryUse(level) ? slotCalled(level.use, slotName(key) ?? key, hooks.registry) : slotName(key) ?? key);
  /** What a thing is, in a word: its library entry, or its kind. */
  const madeKind = (made: Made): string => {
    if (isEntryUse(made)) return hooks.registry.entries?.[made.use]?.label ?? made.use;
    return isShapeMade(made) ? SHAPE_NAMES[made.kind] ?? made.kind : heldLabel("group", made, hooks.registry);
  };
  /** How a component blends, in words, where it is not as its kind does. */
  const blendLabel = (definition: EntityDefinition, component: string): string | undefined => {
    const blend = blendOf(definition, component, hooks.registry);
    return blend === undefined ? undefined : BLENDS[blend]?.label ?? "Pass through";
  };
  /** What the level at `focus` is beside, itself among them: what its parent holds. None where it is a choice being made. */
  const siblings = (definition: EntityDefinition): Card[] => {
    // A voice is beside what it is on.
    const its = focus.at === "part" ? voicedBy(definition, focus.component) : undefined;
    return besides(definition, its ?? focus).flatMap((card) => [card, ...voicesUnder(card.entity === undefined ? definition : hooks.scene.definition(card.entity), card)]);
  };
  const besides = (definition: EntityDefinition, focus: Focus): Card[] => {
    const { scene } = hooks;
    const chosen = scene.chosen();
    const inEntity = (name: string) => {
      const within = nestedIn(definition, name);
      return within === undefined ? inIt() : contentsOf(chosen, within);
    };
    const inIt = () => (scene.only() === undefined && chosen !== scene.root() ? contentsOf(chosen) : sceneContents());
    switch (focus.at) {
      case "none": {
        if (scene.only() !== undefined || chosen === scene.root()) return [];
        const parent = scene.down(chosen).at(-2);
        return parent === undefined ? sceneContents() : contentsOf(parent.name);
      }
      case "effect":
        return sceneContents();
      case "part":
        return definition.components?.[focus.component]?.made === undefined ? inEntity(focus.component) : [];
      case "group":
      case "step": {
        const inner = focus.inner ?? [];
        return inner.length === 0 ? inEntity(focus.group) : heldCards(definition, focus.group, inner.slice(0, -1));
      }
      case "held":
        return heldCards(definition, focus.group, focus.inner ?? []);
      default:
        return [];
    }
  };
  /** The card the bar is on. */
  const isHere = (card: Card): boolean => {
    if (card.entity !== undefined && card.entity !== hooks.scene.chosen()) return false;
    return levelKey(card.to) === levelKey(focus.at === "held" ? { at: "held", group: focus.group, inner: focus.inner ?? [], key: focus.key } : focus);
  };
  const cardButton = (card: Card): HTMLButtonElement => {
    const face = el("span", "card-face", card.face);
    const b = el("button", `focus-card${card.empty === true ? " empty" : ""}${card.standing === true ? " standing" : ""}${card.off === true ? " off" : ""}${card.eye?.hidden === true ? " unseen" : ""}`, face, el("span", "card-name", card.label), ...(card.blend === undefined ? [] : [el("span", "card-blend", card.blend)]));
    b.type = "button";
    b.addEventListener("click", card.run ?? (() => visit(card)));
    return b;
  };
  /** The strip of siblings; none for one alone. */
  const fillBeside = (into: HTMLElement) => {
    const cards = siblings(hooks.definition());
    into.hidden = cards.length < 2;
    into.setAttribute("role", "group");
    into.setAttribute("aria-label", "Beside it");
    const was = into.scrollLeft;
    into.replaceChildren(...(into.hidden ? [] : cards.map((card) => {
      const b = cardButton(card);
      if (isHere(card)) b.setAttribute("aria-current", "true");
      return b;
    })));
    into.scrollLeft = was;
    requestAnimationFrame(() => {
      const here = into.querySelector<HTMLElement>("[aria-current]");
      if (here === null) return;
      const [box, at] = [into.getBoundingClientRect(), here.getBoundingClientRect()];
      if (at.left < box.left || at.right > box.right) into.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
    });
  };
  /** What can be chosen from, a card each. */
  const holding = (cards: readonly Card[]): HTMLElement => el("div", "focus-holding", ...cards.map((card) => el("div", "focus-cell-card", cardButton(card))));
  /** The crumbs down to a shape or group of the entity's own: the scene, the entity, and each shape it is nested in. */
  /**
   * What a component is called: a group made round a shape (`apart`) by the shape's name, and the shape in it by what
   * it is, a disc a circle (the owner, step 294: "that disc would be then a group with the circle, halo, and glow").
   */
  const partLabel = (definition: EntityDefinition, component: string): string => {
    const round = groupedRound(definition, component);
    if (round !== undefined) return round;
    const use = definition.components?.[component];
    if (use?.parent !== undefined && groupedRound(definition, use.parent) === component) return SHAPE_NAMES[use.kind] ?? use.kind;
    // The group still, its shape taken out of it.
    if (use?.kind === "pivot" && use.made === undefined && component.endsWith(" group") && definition.components?.[component.slice(0, -6)] === undefined) return component.slice(0, -6);
    return component;
  };
  const downTo = (definition: EntityDefinition, name: string): Crumb[] => {
    // A voice is in what it is on.
    const on = voicedBy(definition, name);
    if (on?.at === "part") return [...downTo(definition, on.component), { label: partLabel(definition, on.component), to: on }];
    if (on?.at === "group") return trail(definition, on.group, on.inner ?? []);
    if (on?.at === "held") {
      const made = madeAt(definition.arrangements![on.group]!, [...(on.inner ?? []), on.key]);
      return [...trail(definition, on.group, on.inner ?? []), { label: made === undefined ? on.key : madeName(made, hooks.registry, on.key), to: on }];
    }
    const nest: Crumb[] = [];
    for (let at = nestedIn(definition, name); at !== undefined; at = nestedIn(definition, at)) nest.unshift({ label: partLabel(definition, at), to: { at: "part", component: at } });
    return [...roots(), ...nest];
  };
  /** The way down `group` to the component open in it, if one is. */
  const openAt = (definition: EntityDefinition, group: string): readonly string[] | undefined => {
    const open = hooks.parts.open();
    return open?.group === group && definition.arrangements?.[group] !== undefined ? open.inner : undefined;
  };
  const coreOf = (definition: EntityDefinition, group: string, inner: readonly string[]): readonly string[] => coreAt(definition.arrangements![group]!, inner);
  /** What a level is called in the list and the trail: a path by its name alone, for how many are on it is said under it. */
  const levelName = (label: string, made: Made | ArrangementRoot | undefined): string => (linedBy(made, hooks.registry) === undefined ? label : label.replace(/ ×[^ ]+$/, ""));
  /** The crumbs down to a group's path at `inner`: the entity, the group, each nested path. */
  const trail = (definition: EntityDefinition, group: string, inner: readonly string[]): Crumb[] => {
    const root = definition.arrangements?.[group];
    const out: Crumb[] = [...downTo(definition, group), { label: levelName(groupLabel(definition, group, hooks.registry), root), to: { at: "group", group }, ...(plainGroup(definition, { group, inner: [] }) ? { group: true as const } : {}) }];
    // A component open where it is used is one level, by its own name.
    const within = openAt(definition, group);
    if (within?.length === 0) out[out.length - 1] = { ...out.at(-1)!, label: hooks.parts.open()!.label };
    inner.forEach((key, k) => {
      if (within?.length === k + 1 && within.every((one, i) => inner[i] === one)) {
        const at = inner.slice(0, k + 1);
        // As its first level is what it is called for, what holds that has no crumb.
        if (coreOf(definition, group, at).length === at.length || inner.length === at.length) out.push({ label: hooks.parts.open()!.label, to: { at: "group", group, inner: at }, group: true });
        return;
      }
      if (within !== undefined && k === within.length && coreOf(definition, group, within).length === k + 1 && inner.slice(0, k).every((one, i) => within[i] === one)) {
        const crumb: Crumb = { label: hooks.parts.open()!.label, to: { at: "group", group, inner: inner.slice(0, k + 1) }, group: true };
        if (k === 0) out[out.length - 1] = crumb;
        else out.push(crumb);
        return;
      }
      const path = root === undefined ? undefined : madeAt(root, inner.slice(0, k + 1));
      const at = { group, inner: inner.slice(0, k + 1) };
      out.push({ label: path === undefined ? key : levelName(heldLabel(madeName(path, hooks.registry, key.replace(/^\[(.*)\]$/, "$1")), path, hooks.registry), path), to: { at: "group", ...at }, ...(plainGroup(definition, at) ? { group: true as const } : {}) });
    });
    return out;
  };
  /** The last button of a level's row: every value of it, a view like the others. */
  const allLink = (_component?: string) => {
    const b = el("button", "focus-chip level-action", ALL);
    b.type = "button";
    b.dataset.all = "";
    b.title = b.ariaLabel = "All properties";
    b.addEventListener("click", () => {
      go(focus, opened === ALL && !desk.matches ? undefined : ALL);
    });
    return b;
  };
  /** Take `name` (a group or a component) away, then nothing is chosen. */
  const removes = (b: HTMLButtonElement, name: string) => {
    b.type = "button";
    b.addEventListener("click", () => remove(name));
    return b;
  };
  const remove = (name: string) => {
    const up = shown.slice(0, -1).reverse().find((crumb) => crumb.section === undefined && levelKey(crumb.to ?? { at: "none" }) !== levelKey(focus));
    const made = hooks.definition().components?.[name]?.made;
    const refused = hooks.remove(name, beforeGone(hooks.definition(), { key: made ?? name }, hooks.registry));
    if (refused === undefined) go(up?.to ?? { at: "none" });
    else status.textContent = refused;
  };
  /** What can play `group`, and which of them its section shows. */
  const heardFor = (definition: EntityDefinition, group: string, racks = hooks.racks(), at = group): { readonly inputs: readonly Heard[]; readonly chosen: Heard } => {
    const plays = (heard: Heard) => definition.arrangements?.[group]?.reach?.[heard.input] !== undefined || playing(definition, racks, group, heard.input, hooks.registry).length > 0;
    const all = hooks.heard();
    // A tap and a hold always; another once something of the group hears it.
    const inputs = all.filter((heard, k) => k < 2 || plays(heard));
    return { inputs, chosen: inputs.find((heard) => heard.input === hearing.get(at)) ?? inputs.find(plays) ?? inputs[0]! };
  };

  /** Where a layout's copies are, by itself: what its slots are read by. */
  const spotsOf = (level: ArrangementRoot): Spot[] => {
    const { parent: _parent, ...alone } = level;
    try {
      return copiesOf(alone as ArrangementRoot, hooks.registry).map(({ x, y, u }) => ({ x: x!, y: y!, u: u! }));
    } catch {
      return [];
    }
  };
  /** What plays a group, for its Slots view. */
  const playedAt = (definition: EntityDefinition, racks: readonly string[], group: string, at: string): Omit<PlayedHooks, "change"> => ({
    definition,
    racks,
    group,
    copies: copiesOf(definition.arrangements![group]!, hooks.registry),
    ...heardFor(definition, group, racks, at),
    choose: (input) => {
      hearing.set(at, input);
      draw();
      hooks.moved(focus);
    },
  });
  /** What the layout at `inner` gives each of its slots, as a view: and for the whole group, when and how strongly each answers, and what it does. */
  const givesView = (definition: EntityDefinition, group: string, inner: readonly string[], level: ArrangementRoot, live: boolean): HTMLElement => {
    if (opened !== SLOTS) return folding(el("section", "level-section"), SLOTS);
    const change = (played: Played, final = true) => {
      const refused = hooks.change(played.definition, played.racks);
      status.textContent = refused ?? "";
      if (refused === undefined && final) hooks.play();
      return refused;
    };
    const first = Object.values(definition.components ?? {}).find((use) => use.made === group && use.properties?.["fill.h"] !== undefined);
    const hue = (first?.properties?.["fill.h"] as { readonly rest?: number } | undefined)?.rest;
    const lies = first !== undefined && liesFlat(first, hooks.registry);
    return folding(el("section", "level-section", slotPictures({
      registry: hooks.registry,
      key: `${hooks.scene.chosen()}/${group}/${inner.join("/")}`,
      spots: spotsOf(level),
      gives: (level as Arrangement).gives,
      give: (gives) => {
        const { gives: _was, ...rest } = level as Arrangement;
        return setLevel(group, inner, (gives === undefined ? rest : { ...rest, gives }) as ArrangementRoot);
      },
      functions: { ...hooks.registry.functions, ...rootOf(group)?.functions },
      ...(hue === undefined ? {} : { hue }),
      ...(lies ? { lies } : {}),
      open: valued,
      go: (value) => go(focus, SLOTS, value),
      live,
      ...(inner.length === 0 && isArrangement(level) ? { played: { ...playedAt(definition, hooks.racks(), group, group), change, motion: (rack: string) => go(focus, MOTIONS, rack) } } : {}),
    })), SLOTS);
  };
  /**
   * What the thing the level is about takes from the layout that holds it, for the property `key` ("<component>.<name>"):
   * which value, what it is given, whether it has its own instead, and how to say so; nothing where nothing is given.
   */
  const takenFrom = (key: string) => {
    const at = focus.at === "held" && focus.over === undefined ? { group: focus.group, inner: focus.inner ?? [], key: focus.key } : focus.at === "group" && (focus.inner ?? []).length > 0 ? { group: focus.group, inner: focus.inner!.slice(0, -1), key: focus.inner!.at(-1)! } : undefined;
    const look = LOOK_OF[key.slice(key.indexOf(".") + 1)];
    if (at === undefined || look === undefined) return undefined;
    const root = rootOf(at.group);
    const level = root === undefined ? undefined : levelOf(root, at.inner);
    const made = root === undefined ? undefined : madeAt(root, [...at.inner, at.key]);
    const given = level === undefined || isShapeMade(level) ? undefined : (level as Arrangement).gives?.[look];
    if (given === undefined || made === undefined || !isArrangement(level!)) return undefined;
    const own = made.own?.includes(look) === true;
    return {
      look, given, own,
      from: heldLabel(at.inner.at(-1) ?? at.group, level!, hooks.registry),
      spots: spotsOf(level!),
      key: `${hooks.scene.chosen()}/${at.group}/${at.inner.join("/")}`,
      give: (next: Given | undefined) => {
        const { gives, ...rest } = level as Arrangement;
        const all = withGiven(gives, look, next);
        return setLevel(at.group, at.inner, (all === undefined ? rest : { ...rest, gives: all }) as ArrangementRoot);
      },
      setOwn: (on: boolean) => {
        const { own: was = [], ...rest } = made;
        const next = on ? [...was, look] : was.filter((one) => one !== look);
        setRoot(at.group, withPathAt(root!, [...at.inner, at.key], (next.length === 0 ? rest : { ...rest, own: next }) as Arrangement));
      },
    };
  };
  type Taken = NonNullable<ReturnType<typeof takenFrom>>;
  /** Where the value `key` ("<component>.<name>", a colour by its own) is from, where that is not plain: a group's that is not set, or a shape's that a group round it gives. */
  const originOf = (key: string): string | undefined => {
    const name = key.slice(key.indexOf(".") + 1);
    const has = (its: object) => Object.hasOwn(its, name.replace(HANDED, "")) || ["l", "c", "h"].some((channel) => Object.hasOwn(its, `${name.replace(HANDED, "")}.${channel}`));
    if (name.startsWith(HANDED)) {
      const level = focus.at === "group" ? levelOf(rootOf(focus.group)!, focus.inner ?? []) : undefined;
      return level === undefined || !isArrangement(level) || has(level.hands ?? {}) || links().tags(key).length > 0 ? undefined : "not set";
    }
    if (focus.at !== "held" || focus.over !== undefined) return undefined;
    const root = rootOf(focus.group);
    const held = root === undefined ? undefined : madeAt(root, [...(focus.inner ?? []), focus.key]);
    if (held === undefined || isHole(held)) return undefined;
    const its = takenHere(held, handedAt(root!, [...(focus.inner ?? []), focus.key]), hooks.registry);
    // A colour with any of its three its own is its own.
    return its !== undefined && has(its.taken) && !has(Object.fromEntries(its.own.map((one) => [one, true]))) ? `from ${focus.inner?.at(-1) ?? focus.group}` : undefined;
  };
  /** `tile`, saying where its value is from (`originOf`). */
  const withOrigin = <T extends HTMLElement>(tile: T, key: string): T => {
    const from = originOf(key);
    if (from === undefined) return tile;
    tile.classList.toggle("not-set", from === "not set");
    (tile.querySelector("small") ?? tile.querySelector(".knob-name"))?.append(el("span", "slot-from", ` ${from}`));
    tile.setAttribute("aria-label", `${tile.getAttribute("aria-label") ?? ""}, ${from}`.replace(/^, /, ""));
    return tile;
  };
  /** Whose a value is, the layout's or its own: a choice of the two. */
  const whose = ({ from, own, setOwn }: Taken): HTMLElement => el("div", "slot-chips", ...([[from, false], ["own", true]] as const).map(([label, its]) => {
    const b = el("button", `focus-chip${its === own ? " on" : ""}`, label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(its === own));
    b.addEventListener("click", () => {
      if (its !== own) setOwn(its);
    });
    return b;
  }));
  const takenPage = (taken: Taken): HTMLElement[] => givenPage(taken.look, taken.given, { spots: taken.spots, key: taken.key, functions: { ...hooks.registry.functions, ...rootOf((focus as { readonly group: string }).group)?.functions }, live: uiFor(hooks.definition(), (focus as { readonly group: string }).group, hooks.registry).live, set: (given) => taken.give(given) });

  /** What a use of a component does when played: the component's own motion until it is changed here, and that again once reset. */
  const usePlayed = (group: string, inner: readonly string[], use: EntryUse, live: boolean): HTMLElement[] => {
    const plays = playedIn(use, hooks.registry);
    if (plays === undefined) return [];
    const at = `${group}/${inner.join("/")}`;
    const put = (next: EntryUse) => {
      const refused = setLevel(group, inner, next as ArrangementRoot);
      if (refused === undefined) hooks.play();
      return refused;
    };
    if (opened !== SLOTS) return [folding(el("section", "level-section"), SLOTS)];
    const its = el("section", "level-section", slotPictures({
      registry: hooks.registry,
      key: at,
      spots: spotsOf(plays.definition.arrangements![plays.group]!),
      open: valued,
      go: (value) => go(focus, SLOTS, value),
      live,
      played: {
        ...playedAt(plays.definition, plays.racks, plays.group, at),
        change: (played) => put(withMotion(use, played, hooks.registry)),
      },
    }));
    if (use.motion !== undefined) {
      const { motion: _own, ...rest } = use;
      its.append(el("div", "focus-chips", chip("Reset", "What the component does", () => put(rest), "small")));
    }
    return [folding(its, SLOTS)];
  };

  /** Still names something: a group, step or part an edit or undo took away falls back to what holds it. */
  const valid = (definition: EntityDefinition, at: Focus): Focus => {
    // The shape of a group, itself, once the group is one in the data (`apart`): the shape, a level like any other.
    if (at.at === "part" && at.own === true && !Object.values(definition.components ?? {}).some((other) => other.parent === at.component) && !Object.values(definition.arrangements ?? {}).some((other) => other.parent === at.component)) return valid(definition, { at: "part", component: at.component });
    if (at.at === "group" || at.at === "applying" || at.at === "wrapping" || at.at === "filling" || at.at === "step") {
      const root = definition.arrangements?.[at.group];
      if (root === undefined) return { at: "none" };
      const inner = at.inner ?? [];
      // A nested path taken away (or changed by an undo): back to the group itself.
      const level = levelOf(root, inner);
      // Anything there can be put inside another, a shape too.
      if (at.at === "wrapping" && level !== undefined) return at;
      if (level === undefined || (inner.length > 0 && !isLevel(level))) return { at: "group", group: at.group };
      if (at.at === "filling" && (!isLevel(level) || (at.replace !== undefined && madeAt(root, [...inner, at.replace]) === undefined && !emptySlots(root, inner, hooks.registry).includes(at.replace)))) return { at: "group", group: at.group, inner };
      if (at.at === "step" && typeof at.step === "number" && (!isArrangement(level) || (level.steps ?? [])[at.step] === undefined)) return { at: "group", group: at.group, inner };
    }
    if (at.at === "held") {
      const root = definition.arrangements?.[at.group];
      if (root === undefined) return { at: "none" };
      const inner = at.inner ?? [];
      const level = levelOf(root, inner);
      if (!isLevel(level)) return { at: "group", group: at.group };
      const held = madeAt(root, [...inner, at.key]);
      // A slot nothing fills is gone into where its template draws something there.
      const stands = (held === undefined || isHole(held)) && isEntryUse(level) && standsIn(level.use, slotName(at.key) ?? at.key, hooks.registry) !== undefined;
      if (!stands && (held === undefined || isHole(held) || isLevel(held))) return { at: "group", group: at.group, inner };
      if (stands && at.over !== undefined) return { at: "held", group: at.group, inner, key: at.key };
      if (at.over !== undefined && (held as EntryUse | ShapeMade).over?.[at.over] === undefined) return { at: "held", group: at.group, inner, key: at.key };
    }
    if (at.at === "effect" && definition.effects?.[at.effect] === undefined) return { at: "none" };
    if (at.at === "part" && definition.components?.[at.component] === undefined) return { at: "none" };
    return at;
  };

  /**
   * The stack (docs/mockups/group-scoped.html, A): how many, then each step as a
   * thumbnail of the group after it, then ＋. A touch opens one, its knobs alone
   * below; a tile dragged sideways moves its step in the order.
   */
  const stack = (group: string, inner: readonly string[], level: Arrangement, chosen: number | "count" | "along" | undefined): HTMLElement => {
    const row = el("div", "focus-stack scroll-x");
    const steps = level.steps ?? [];
    const looks = lookAfter(level as ArrangementRoot, steps.length, hooks.registry);
    const reach = reachOf(looks);
    const tile = (content: Node[], label: string, title: string, then: () => void, className: string) => {
      const b = el("button", `stack-tile ${className}`.trim(), ...content, el("span", "stack-name", label));
      b.type = "button";
      b.title = title;
      b.addEventListener("click", then);
      return b;
    };
    // Its number is a slider beside it where the whole layout is shown.
    if (chosen !== undefined || level.emits !== undefined) row.append(tile([el("span", "stack-count", `×${typeof level.count === "number" ? level.count : "…"}`)], level.emits === undefined ? "how many" : "throws", level.emits === undefined ? "How many copies" : "How many it throws, and how long each lives", () => go({ at: "step", group, inner, step: "count" }), chosen === "count" ? "on" : ""));
    const line = linedBy(level, hooks.registry);
    const placed = steps.find((step) => isEntryUse(step) && step.off !== true && entryOf(step.use, hooks.registry).group === "place");
    steps.forEach((step, index) => {
      // The layout, and which way they face, have controls of their own in the view.
      if (step === line || (chosen === undefined && step === placed && step.where === undefined) || (chosen === undefined && isEntryUse(step) && Object.keys(step).length === 1 && (step.use === FACING.outward || step.use === FACING.along))) return;
      const name = isEntryUse(step) ? step.use : verbOf(step, hooks.registry);
      const about = isEntryUse(step) ? entryOf(step.use, hooks.registry).about : verbOf(step, hooks.registry);
      const b = tile([thumb(looks[index + 1] ?? [], reach, isMoveStep(step))], name, `${name}: ${about}`, () => go({ at: "step", group, inner, step: index }), `${chosen === index ? "on" : ""}${step.off === true ? " off" : ""}`);
      b.dataset.step = String(index);
      // Dragged sideways, it moves in the order: a tile's width a place.
      b.addEventListener("pointerdown", (event) => {
        const start = event.clientX;
        const width = b.getBoundingClientRect().width + 6;
        let by = 0;
        let dragging = false;
        const move = (e: PointerEvent) => {
          const dx = e.clientX - start;
          if (!dragging && Math.abs(dx) < 10) return;
          if (!dragging) {
            dragging = true;
            b.setPointerCapture?.(event.pointerId);
            b.classList.add("dragged");
          }
          by = Math.max(-index, Math.min(steps.length - 1 - index, Math.round(dx / width)));
          b.style.transform = `translateX(${dx}px)`;
        };
        const up = () => {
          b.removeEventListener("pointermove", move);
          b.removeEventListener("pointerup", up);
          b.removeEventListener("pointercancel", up);
          if (!dragging) return;
          // The click a drag ends in is not a touch.
          b.addEventListener("click", (e) => e.stopImmediatePropagation(), { capture: true, once: true });
          b.style.transform = "";
          b.classList.remove("dragged");
          if (by === 0) return;
          if (setLevel(group, inner, { ...level, steps: movedStep(steps, index, by) } as ArrangementRoot, `${name} moved`) === undefined) go({ at: "step", group, inner, step: index + by });
        };
        b.addEventListener("pointermove", move);
        b.addEventListener("pointerup", up);
        b.addEventListener("pointercancel", up);
      });
      row.append(b);
    });
    const along = (inner.length === 0 ? rootOf(group) : level)?.path?.along ?? 0;
    if (along !== 0 && chosen !== undefined) {
      row.append(tile([el("span", "stack-count small", along === 0 ? "0" : along.toFixed(2))], "offset", "offset", () => go({ at: "step", group, inner, step: "along" }), chosen === "along" ? "on" : "ghost"));
    }
    row.append(tile([icon("add")], "add", "Apply a layout, a turn, a variation or a motion to it", () => go({ at: "applying", group, inner }), "add"));
    return row;
  };

  /** The shape picker of "Holds instead" is open. */
  let pickingHolds = false;
  /**
   * One copy (by its own `i`) put in or taken out of a group, from a cell or a
   * touch in the scene (docs/mockups/fill-groups.html, 5): the group becomes
   * the copies it picks now, written out (`i == 0 or i == 2 …`), that one
   * changed; a weighted group, those at a half or more.
   */
  const toggleMember = (group: string, inner: readonly string[], key: string, index: number, i: number) => {
    const root = rootOf(group);
    if (root === undefined) return;
    const level = levelOf(root, inner);
    if (level === undefined || !isArrangement(level)) return;
    const held = level.each[key] as EntryUse | ShapeMade | undefined;
    const chosen = held?.over?.[index];
    if (held === undefined || chosen === undefined) return;
    const copies = slotsOf(root, hooks.registry, inner).copies ?? [];
    const first = copies.filter((c) => c.chain.slice(0, -1).join(".") === (copies[0]?.chain.slice(0, -1).join(".") ?? ""));
    const members = first.filter((c) => {
      const w = groupWeights([{ ...chosen, off: false }], c.scope, hooks.registry)[0] ?? 0;
      const in_ = chosen.weighted === true ? w >= 0.5 : w > 0;
      return c.scope.i === i ? !in_ : in_;
    }).map((c) => c.scope.i!);
    const { weighted: _w, ...plain } = chosen;
    const where = members.length === 0 ? "0" : members.map((m) => `i == ${m}`).join(" or ");
    const next = { ...held, over: held.over!.map((g, k) => (k === index ? { ...plain, where } : g)) } as Made;
    setLevel(group, inner, { ...level, each: { ...level.each, [key]: next } } as ArrangementRoot, `copy ${i + 1} ${members.includes(i) ? "into" : "out of"} ${chosen.name}`);
  };

  /**
   * A copy touched while a step is open (the owner, step 282: several slots changed together): it goes into or out of
   * those the step acts on, kept as the step's `where` ("i == 0 or i == 2"). The first touch starts with that copy
   * alone; the last one out, and the step acts on all again.
   */
  /** Which copy of the level at `inner` a component is, or is in, from 0. */
  const copyOf = (component: string, group: string, inner: readonly string[]): number | undefined => {
    const root = rootOf(group);
    const found = root === undefined ? undefined : located(root, group, component);
    const copy = found === undefined || [...found.inner, ...(found.key === undefined ? [] : [found.key])].slice(0, inner.length).join("/") !== inner.join("/") ? undefined : found.chain[inner.length];
    return copy === undefined ? undefined : copy - 1;
  };
  const stepTouched = (component: string, group: string, inner: readonly string[], index: number): boolean => {
    const definition = hooks.definition();
    if (definition.components?.[component]?.made !== group) return false;
    const root = rootOf(group);
    const level = root === undefined ? undefined : levelOf(root, inner);
    const step = level !== undefined && isArrangement(level) ? level.steps?.[index] : undefined;
    const i = copyOf(component, group, inner);
    if (level === undefined || !isArrangement(level) || step === undefined || i === undefined) return false;
    const was = typeof step.where === "string" && /^i == \d+( or i == \d+)*$/.test(step.where) ? step.where.split(" or ").map((one) => Number(one.slice(5))) : [];
    const members = was.includes(i) ? was.filter((m) => m !== i) : [...was, i].sort((a, b) => a - b);
    const { where: _all, ...plain } = step;
    const next = members.length === 0 ? plain : { ...plain, where: members.map((m) => `i == ${m}`).join(" or ") };
    setLevel(group, inner, { ...level, steps: level.steps!.map((one, k) => (k === index ? next : one)) } as ArrangementRoot, members.length === 0 ? "on all" : `on ${members.map((m) => m + 1).join(", ")}`);
    return true;
  };

  /** Whether the link button of `property` is all in sight as it is drawn now. */
  const inSight = (property: string): boolean => {
    const button = [...body.querySelectorAll<HTMLElement>(".linked-row")].find((row) => row.dataset.property === property)?.querySelector(":scope > .num > .row-link");
    if (button === null || button === undefined) return false;
    const [box, view] = [button.getBoundingClientRect(), body.getBoundingClientRect()];
    return box.height > 0 && box.top >= view.top && box.bottom <= view.bottom;
  };
  /**
   * The value gone into whose link was pressed while nothing moved it, and how its page was laid out: it stays so while
   * it is linked, what moves it over the page rather than in it, until it is left.
   */
  let held: { readonly key: string; readonly pictured: boolean; readonly tiles: boolean } | undefined;
  /** The value just linked: how far it goes is over the rows, to be set there and then. */
  let after: string | undefined;
  /** The value a link asked for is on: itself, or whose amount it is. */
  const ownerOf = (property: string): string => amountOf(property)?.property ?? property;
  /** Which of several is linked, for what floats over the page held. */
  let which: HTMLElement | undefined;
  /**
   * What moves a value, and what could, over the rows and never among them, so nothing moves as it is linked: in the
   * list of a view's values, and on the page of one held. Closed, its link button is that of what moves it.
   */
  const float = () => {
    for (const row of body.querySelectorAll<HTMLElement>(".value-rows .linked-row, .value-alone .linked-row")) {
      const property = row.dataset.property!;
      const listed = row.closest(".value-rows") !== null;
      // Its settings unfolded, it is a page of its own.
      if ((!listed && held?.key !== property) || row.querySelector(":scope > .fx-open") !== null) continue;
      const button = row.querySelector<HTMLElement>(":scope > .num > .row-link");
      if (button === null) continue;
      const tags = [...row.querySelectorAll<HTMLElement>(":scope > .row-tag")];
      const picks = [...row.querySelectorAll<HTMLElement>(":scope > .row-pick")];
      const names = tags.filter((tag) => tag.dataset.tag !== undefined);
      const [first] = names;
      if (first !== undefined) {
        const face = first.querySelector(".row-tag-name svg");
        if (face !== null) button.replaceChildren(face.cloneNode(true));
        button.classList.add("moved");
        button.style.setProperty("--c", first.style.getPropertyValue("--c"));
        button.title = names.map((tag) => tag.querySelector(".row-tag-name span")?.textContent ?? "").join(", ");
      }
      const open = after === property || (picked !== undefined && ownerOf(picked) === property);
      if (open && tags.length > 0) {
        button.setAttribute("aria-expanded", "true");
        // Its motions first, then what else could move it; an amount's own under the amount.
        const own = picked === property ? picks[0] : undefined;
        const all = el("div", "row-pick");
        const inside = [...row.children].filter((child) => child !== own && (tags.includes(child as HTMLElement) || picks.includes(child as HTMLElement)));
        row.querySelector(":scope > .num")!.after(all);
        all.append(...inside.flatMap((child) => (picks.includes(child as HTMLElement) ? [...child.children] : [child])), ...(own === undefined ? [] : [...own.children]));
        for (const pick of picks) pick.remove();
      } else for (const tag of tags) tag.remove();
    }
    const pick = body.querySelector<HTMLElement>(":is(.value-rows, .value-alone) .row-pick");
    if (pick === null) return;
    laid(pick);
    clearOf(pick);
  };
  /** The picture beside the numbers, in the room `pick` leaves over or under it: smaller and whole, never cut. */
  const clearOf = (pick: HTMLElement) => {
    const picture = body.querySelector<HTMLElement>(".picture-large");
    if (picture === null) return;
    const [box, over] = [picture.getBoundingClientRect(), pick.getBoundingClientRect()];
    if (over.top >= box.bottom || over.bottom <= box.top) return;
    const [above, under] = [over.top - box.top - 6, box.bottom - over.bottom - 6];
    picture.style.height = `${Math.max(above, under, 0)}px`;
    if (under > above) picture.style.marginTop = `${over.bottom + 6 - box.top}px`;
  };
  /** `pick` put where there is room for it. */
  const laid = (pick: HTMLElement) => {
    if (which !== undefined) pick.prepend(which);
    // Under all of the value's page, its picture and its formula, where there is room for it there.
    const page = pick.closest(".picture-open") ?? pick.closest(".value-alone");
    if (page !== null) {
      const [from, foot] = [page.getBoundingClientRect().bottom + 6, body.getBoundingClientRect().bottom];
      const tall = pick.getBoundingClientRect();
      // A list to choose from needs a few of its rows seen.
      if (foot - from >= Math.min(tall.height, pick.querySelector(".tray") === null ? 88 : 240)) {
        pick.style.maxHeight = `${foot - from}px`;
        pick.style.marginTop = `${from - tall.top}px`;
        return;
      }
    }
    // What could move it is a list to choose from: with no room beside the row, it has the page while it is open.
    const asks = pick.querySelector<HTMLElement>(".tray");
    const whole = body.getBoundingClientRect();
    if (asks !== null && page !== null) {
      // Clear of the buttons over it.
      pick.style.maxHeight = `${whole.height - 6}px`;
      pick.style.marginTop = `${whole.top + 6 - pick.getBoundingClientRect().top}px`;
      if (pick.firstElementChild !== asks) pick.scrollTop = asks.offsetTop;
      return;
    }
    // Under its row; where there is no room there, over what is above; with little either way, as tall as the larger.
    const row = pick.previousElementSibling!.getBoundingClientRect();
    const [box, view] = [pick.getBoundingClientRect(), body.getBoundingClientRect()];
    const [under, over] = [view.bottom - row.bottom, row.top - view.top];
    if (box.height <= under) return;
    const above = box.height <= over || over > under;
    const room = Math.max(above ? over : under, Math.min(box.height, 56));
    const height = Math.min(box.height, room);
    pick.style.maxHeight = `${height}px`;
    pick.classList.add("short");
    pick.style.marginTop = `${(above ? Math.max(view.top, row.top - height) : Math.min(row.bottom, view.bottom - height)) - box.top}px`;
    const choices = pick.querySelector(".row-choices");
    if (choices !== null) pick.scrollTop += choices.getBoundingClientRect().bottom - pick.getBoundingClientRect().bottom + 4;
    // What could move an amount is after what moves the value: it is what was asked for.
    if (asks !== null) pick.scrollTop += asks.getBoundingClientRect().top - pick.getBoundingClientRect().top;
  };
  // A touch beside what floats, on nothing of its own, puts it away.
  body.addEventListener("click", (event) => {
    if ((picked === undefined && after === undefined) || !(event.target instanceof Element) || body.querySelector(".row-pick") === null) return;
    if (event.target.closest(".row-pick, button, input, select, a, .num-rail, [role='slider'], .picture-large, .colour-area") !== null) return;
    after = undefined;
    picked = undefined;
    draw();
  });
  const picking = {
    get property() {
      return picked;
    },
    set: (asked: string | undefined) => {
      // How far what was just linked goes is open there: its button puts it away.
      const property = asked !== undefined && asked === after ? undefined : asked;
      const list = rich && valued === undefined;
      const from = picked === undefined ? undefined : ownerOf(picked);
      // An amount's link put away, how far each goes is still there.
      if (property === undefined && from !== undefined && from !== picked && (list || held?.key === from)) after = from;
      else after = undefined;
      // Pressed in the drawer, its row is under the finger, and stays there.
      const still = property !== undefined && (list || valued === ownerOf(property)) && inSight(ownerOf(property));
      if (property !== undefined && !list && valued === ownerOf(property) && held?.key !== valued && body.querySelector(".linked-row > .row-tag") === null) held = { key: valued!, pictured: body.querySelector(".picture-open") !== null, tiles: body.querySelector(".under-tiles") !== null };
      picked = property;
      asking = undefined;
      // At its lowest the drawer has no room for a row, nor for what could move it.
      if (property !== undefined && height === "low" && upright.matches) settle("mid", element.getBoundingClientRect().height);
      draw();
      if (!still) {
        showRow(property);
        // Its row was brought into sight: what floats goes by where it is now.
        if (property !== undefined) draw();
      }
      hooks.moved(focus);
    },
  };
  /** The same for a row: what could move it is asked for by its link button, and offered right under it (the tray). */
  const pickingOf = (_property: string): Picking => picking;
  /** A property's row in view, its section and then its value opened. */
  const showRow = (property: string | undefined) => {
    const row = rows.find((r) => r.property === property);
    if (row === undefined) return;
    const its = opened === ALL ? { name: ALL } : sections.find(({ element: it }) => it.contains(row.element)) ?? (rows.includes(row) ? { name: opened } : undefined);
    if (its === undefined) return;
    // In a list of every value it stays where it is: what could move it opens under it.
    const alone = rich && valued === undefined ? undefined : property;
    if (its.name !== opened || valued !== alone) {
      opened = its.name;
      valued = alone;
      draw();
    }
    // Drawn again, it is another row.
    reveal(rows.find((r) => r.property === property)?.element ?? row.element);
  };
  /**
   * The shape of an instance whose values are shown (`instanceView`). It is no component of the entity's: it stands as
   * one here, so that its values have the pictures any shape's have. `put` writes them, and `copies` are what is drawn of it.
   */
  let standsFor: { readonly name: string; readonly use: ComponentUse; readonly copies: readonly string[]; readonly put: (values: Readonly<Record<string, number>>) => string | undefined } | undefined;
  const componentAt = (name: string): ComponentUse | undefined => (name === standsFor?.name ? standsFor.use : hooks.definition().components?.[name]);
  /** Shapes whose width and height were set free of each other, until the page is loaded again; one that a link moves alone is free anyway. */
  const freed = new Set<string>();
  const lockKey = (component: string) => `${hooks.scene.chosen()} ${component}`;
  /** The kind of shape `component` is, or stands for, with sides of its own. */
  const sidedKind = (component: string): ComponentKind | undefined => {
    const use = componentAt(component);
    const kind = use === undefined ? undefined : use.of === undefined ? componentKind(use, hooks.registry) : hooks.registry.components?.[use.of];
    return kind === undefined || sizeKey(kind) === undefined ? undefined : kind;
  };
  const sideAlone = (property: string) => /\.(stretch|tall)$/.test(property) && sidedKind(property.slice(0, property.lastIndexOf("."))) !== undefined;
  const movedAlone = (component: string) => sidedKind(component) !== undefined && Object.values(SIDES).some((key) => hooks.links.tags(`${component}.${key}`).length > 0);
  const isFree = (component: string) => freed.has(lockKey(component)) || movedAlone(component);
  /** What its room made the copies of `component` larger by, from the first of them. */
  const fits = new WeakMap<EntityDefinition, Map<string, Readonly<Record<string, number>> | undefined>>();
  const fittedOf = (component: string): Readonly<Record<string, number>> | undefined => {
    const definition = hooks.definition();
    let known = fits.get(definition);
    if (known === undefined) fits.set(definition, (known = new Map()));
    if (known.has(component)) return known.get(component);
    let found = definition.components?.[component]?.fitted;
    // Only one that stands for copies has any to look among.
    if (found === undefined && / \((?:each|.+, over)\)$/.test(component)) {
      for (const [name, { fitted, made }] of Object.entries(definition.components ?? {})) {
        const root = fitted === undefined || made === undefined ? undefined : definition.arrangements?.[made];
        const at = root === undefined ? undefined : located(root, made!, name);
        if (at?.key === undefined || !component.startsWith(controlName.each(made!, at.inner, at.key).slice(0, -"each)".length))) continue;
        found = fitted;
        break;
      }
    }
    known.set(component, found);
    return found;
  };
  /** How far from its centre its reach is measured, at rest: the edge it is anchored to. */
  const edgeFrom = (component: string): number => {
    const definition = hooks.definition();
    const use = definition.components?.[component];
    if (use?.anchor !== "edge") return 0;
    const at = layout(definition, {}, hooks.registry)[component]!;
    const properties = componentProperties(use, hooks.registry);
    return at.reach / (at.scale || 1) / (properties.tall?.rest || 1) - (properties[componentKind(use, hooks.registry).reach ?? ""]?.rest ?? 0);
  };
  const measuringOf = (component: string): Pick<Measuring, "free" | "fitted" | "edge" | "sized"> => {
    const kind = sidedKind(component);
    const fitted = fittedOf(component);
    return { free: isFree(component), edge: edgeFrom(component), sized: kind !== undefined && wanted(`${component}.${sizeKey(kind)!}`), ...(fitted === undefined ? {} : { fitted }) };
  };
  /** The property a row's links are on: a height locked to its width goes by the size, as that does. */
  const heldBy = (name: string): string => {
    const [property, ...rest] = name.split("\n");
    const component = property!.slice(0, property!.lastIndexOf("."));
    const kind = property!.endsWith(".tall") ? sidedKind(component) : undefined;
    return kind === undefined || isFree(component) ? name : [`${component}.${sizeKey(kind)!}`, ...rest].join("\n");
  };
  /** The shape's values as drawn, from those of what stands for it: as its room made them, and what has moved them since. */
  const drawnFrom = (component: string, kind: ComponentKind, values?: Readonly<Record<string, number>>): Record<string, number> => {
    const fitted = fittedOf(component) ?? {};
    const properties = componentProperties(componentAt(component)!, hooks.registry);
    const edge = edgeFrom(component);
    return Object.fromEntries(Object.keys(kind.properties).map((key) => {
      const rest = properties[key]?.rest ?? kind.properties[key]!.rest;
      return [key, rest * (fitted[key] ?? 1) + ((values?.[`${component}.${key}`] ?? rest) - rest) + (key === kind.reach ? edge : 0)];
    }));
  };
  /** The side in pixels a row shows, if it does. */
  const shownSide = (component: string, key: string): Side | undefined => {
    const kind = sidedKind(component);
    return kind === undefined ? undefined : SIDE_OF[key] ?? (key === sizeKey(kind) ? "width" : undefined);
  };
  const readOf = (component: string, key: string, label: string): ((values: Readonly<Record<string, number>>) => number) | undefined => {
    const side = shownSide(component, key);
    // Shown as it is written where it could not be measured (`measuredRows`).
    if (side === undefined || (label !== side && label !== "size")) return undefined;
    const kind = sidedKind(component)!;
    return (values) => sideOf(kind, drawnFrom(component, kind, values), side);
  };
  /** How many pixels a link's amount of 1 on `name` (or on an amount there) comes to. */
  const pixelsOf = (name: string): number => {
    const property = name.split("\n")[0]!;
    const dot = property.lastIndexOf(".");
    const component = property.slice(0, dot);
    const side = shownSide(component, property.slice(dot + 1));
    if (side === undefined) return 1;
    const kind = sidedKind(component)!;
    const held = heldBy(property);
    return measureOf(kind, drawnFrom(component, kind), held.slice(held.lastIndexOf(".") + 1), side).per || 1;
  };
  /** What `value` of `name` is in pixels, where its row is; else as it is. */
  const inPixelsOf = (name: string, value: number): number => {
    const dot = name.lastIndexOf(".");
    const component = name.slice(0, dot);
    const side = shownSide(component, name.slice(dot + 1));
    if (side === undefined) return value;
    const kind = sidedKind(component)!;
    const held = heldBy(name);
    return inPixels(measureOf(kind, drawnFrom(component, kind), held.slice(held.lastIndexOf(".") + 1), side), value);
  };
  /** The page's links as the rows show them: a height locked to its width has its, and an amount on either is in pixels. */
  const measuredLinks = (from: RowLinks): RowLinks => ({
    ...from,
    has: (name) => from.has(heldBy(name)),
    tags: (name) => {
      const by = pixelsOf(name);
      const tags = from.tags(heldBy(name));
      return by === 1 ? tags : tags.map(({ amount, span, now, over, ...tag }) => (tag.mixes ? { ...tag, amount, span, ...(over === undefined ? {} : { over }), ...(now === undefined ? {} : { now }) } : {
        ...tag, amount: amount * by, span: span * by, ...(over === undefined ? {} : { over: { ...over, moved: { unit: "px", rest: inPixelsOf(name, over.moved.rest) } } }), ...(tag.most === undefined ? {} : { most: tag.most * by }),
        ...(now === undefined ? {} : { now: () => {
          const it = now();
          return it === undefined ? undefined : it * by;
        } }),
      }));
    },
    others: (name) => from.others(heldBy(name)),
    motions: (name) => from.motions(heldBy(name)),
    ...(from.strip === undefined ? {} : { strip: (name: string) => from.strip!(heldBy(name)) }),
    armed: (name) => from.armed(heldBy(name)),
    link: (name, key) => from.link(heldBy(name), key),
    setAmount: (name, tag, amount) => from.setAmount(heldBy(name), tag, amount / pixelsOf(name)),
    unlink: (name, tag) => from.unlink(heldBy(name), tag),
    ...(from.setAgo === undefined ? {} : { setAgo: (name: string, tag: string, seconds: number) => from.setAgo!(heldBy(name), tag, seconds) }),
    ...(from.amounts === undefined ? {} : { amounts: measuredLinks(from.amounts) }),
  });
  /** Made when first asked for: the page has its links only once this is there. */
  let linksMade: RowLinks | undefined;
  const links = (): RowLinks => (linksMade ??= measuredLinks(hooks.links));
  /** Whether a shape's width and height go together: a touch sets them free of each other, or locks them as they are. */
  const lockOf = (component: string): HTMLElement => {
    const free = isFree(component);
    const button = el("button", "value-tile size-lock", el("small", "", "together"), el("b", "", icon(free ? "unlocked" : "locked")));
    button.type = "button";
    button.setAttribute("aria-pressed", String(!free));
    button.setAttribute("aria-label", "Width and height change together");
    button.addEventListener("click", () => {
      if (movedAlone(component)) return void (status.textContent = "A motion moves one side alone: unlink it to lock them");
      if (free) freed.delete(lockKey(component));
      else freed.add(lockKey(component));
      picked = undefined;
      draw();
    });
    return button;
  };
  /** At its highest the drawer has a part of how a shape looks to itself, off or on: what goes with it shows either way. */
  const wantsPart = (key: string): boolean => rich && (opened === "Appearance" || (desk.matches && (opened === undefined || IN_DESIGN.has(opened)))) && Object.values(hooks.registry.components ?? {}).some(({ properties }) => Object.values(properties).some((spec) => spec.with === key));
  /** The part of the Appearance open at the drawer's highest: a colour, or the whole. */
  let partShown: string | undefined;
  /** Whether a rare property shows here as well as under All: it is linked, or a handle asks to link it. */
  const wanted = (property: string): boolean => picked === property || asking?.includes(property) === true || links().tags(property).length > 0;
  /**
   * How the sliders of `component` are built, each its property's row with
   * its links; `prefix` goes before a slider's own name (a step's knobs:
   * "ring."). What is no property of its own (a count) is a plain row.
   */
  /** The measure each row drawn is shown in, by its property: a formula on it is typed and read in that. */
  const measures = new Map<string, { readonly per: number; readonly base: number; readonly label?: string }>();
  const linkable = (ui: Ui, component: string, prefix = ""): Ui => ({
    ...ui,
    ...(prefix === "" ? { measuring: measuringOf(component), lock: () => lockOf(component) } : {}),
    wanted: (key) => wantsPart(key) || wanted(`${component}.${prefix}${key}`),
    property: (key) => `${component}.${prefix}${key}`,
    measured: (key, measure, label) => void (measure === undefined ? measures.delete(`${component}.${prefix}${key}`) : measures.set(`${component}.${prefix}${key}`, { per: measure.per, base: measure.base, label })),
    row: (key, control) => {
      const property = `${component}.${prefix}${key}`;
      if (!links().has(property)) return control.element;
      const { components, effects } = hooks.definition();
      const spec = (effects?.[component] !== undefined ? effectProperties(effects[component], hooks.registry) : componentProperties(components![component]!, hooks.registry))[`${prefix}${key}`]!;
      const label = control.element.querySelector(".knob-name")?.textContent ?? key;
      // What goes round comes back onto its track: a hue or a share from 0, a turn either way of it.
      const around = spec.type === "angle" ? 360 : spec.wraps === true ? 1 : undefined;
      const from = around === undefined || spec.section !== "transform" ? 0 : -around / 2;
      const row = linkedRow(property, label, control, links(), pickingOf(property), ui.live, around === undefined ? undefined : (v) => ((((v - from) % around) + around) % around) + from);
      const read = readOf(component, key, label);
      rows.push({ property, label, element: row.element, ...(row.now === undefined ? {} : { now: row.now }), ...(read === undefined ? {} : { read }) });
      return row.element;
    },
  });
  /** A section of a level, gone into from the level's row: what is in it, under `name`. */
  const section = (name: string, ...content: Node[]) => folding(el("section", "level-section", ...content), name);
  const folding = (it: HTMLElement, name: string): HTMLElement => {
    const button = el("button", "focus-chip level-action", name);
    button.type = "button";
    it.setAttribute("aria-label", name);
    // On the canvas it stays while its view is open: pressed again, back to the level.
    button.addEventListener("click", () => go(focus, opened === name && onCanvas() && listed ? undefined : name));
    // Which button is whose, for the look of one that a driver in hand can go into (web/index.html).
    it.dataset.section = button.dataset.section = String(sections.length);
    // Away from the scene it has no place in it to change.
    if (hooks.isolated() && IN_SCENE.has(name)) {
      it.dataset.inScene = "";
      return it;
    }
    sections.push({ name, element: it, button });
    return it;
  };
  /** Which of All's values show: every one, those something moves, or those changed; and those whose name has `find` in it. */
  let filter: "all" | "moving" | "changed" = "all";
  let find = "";
  const gatheredAll = () => {
    // Every value of the level in one grid, whichever section it is in.
    // Each view's under its name (the owner, step 281: "at least delineate and divide between the categories").
    const every = sections.filter(({ name }) => BY_VALUE.has(name)).map(({ name, element: it }) => ({ name, rows: valuesIn(it) }));
    const moving = (row: ValueRow) => links().has(row.key) && links().tags(row.key).length > 0;
    const passes = (row: ValueRow) => (filter === "all" || (filter === "moving" ? moving(row) : hooks.changed(heldBy(row.key)))) && row.label.toLowerCase().includes(find);
    const view = el("section", "level-section", ...every.flatMap(({ name, rows: its }) => {
      const rows = its.filter(passes).map((row) => row.element);
      return rows.length === 0 ? [] : [el("h4", "tiles-head", name), ...rows];
    }));
    // What the Inspector's filters did (the owner, step 305): a DAW's "show only tracks with automation".
    // A colour's three numbers are one value.
    const flat = every.flatMap(({ rows: its }) => its).filter((row, i, all) => !/\.[ch]$/.test(row.key) || !all.some((other) => other.key === `${row.key.slice(0, -2)}.l`));
    const bar = el("div", "all-filters");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Show");
    for (const [key, label, count] of [["all", "All", flat.length], ["moving", "Moving", flat.filter(moving).length], ["changed", "Changed", flat.filter((row) => hooks.changed(heldBy(row.key))).length]] as const) {
      const b = el("button", "focus-chip", `${label} ${count}`);
      b.type = "button";
      b.setAttribute("aria-pressed", String(filter === key));
      b.addEventListener("click", () => {
        filter = key;
        draw();
      });
      bar.append(b);
    }
    const search = el("input", "all-find");
    search.type = "search";
    search.placeholder = "Find";
    search.setAttribute("aria-label", "Find a value");
    search.value = find;
    search.addEventListener("input", () => {
      find = search.value.trim().toLowerCase();
      const at = search.selectionStart;
      draw();
      const again = body.querySelector<HTMLInputElement>(".all-find");
      again?.focus();
      if (at !== null) again?.setSelectionRange(at, at);
    });
    bar.append(search);
    // Nothing passes: which of the two kept it all out, and the way on from there.
    if (view.childElementCount === 0) view.append(
      find !== "" ? emptyView(`No value named “${find}”`, { label: "Clear", icon: "x", run: () => {
        find = "";
        draw();
      } })
        : filter === "moving" ? emptyView("Nothing moves here yet", sections.some(({ name }) => name === MOTIONS) ? { label: "Add a motion", icon: "add", run: () => go(focus, MOTIONS, ADD_MOTION) } : undefined)
          : emptyView("Nothing changed yet", { label: "Show all", icon: "inspect", run: () => {
            filter = "all";
            draw();
          } }),
    );
    view.setAttribute("aria-label", "All properties");
    showViews(body.querySelector<HTMLElement>("[data-all]"));
    body.replaceChildren(view);
    byValue(view, ALL, [...shown.slice(0, -1), { ...shown.at(-1)!, to: focus }, { label: ALL }]);
    // Over the values, not over one gone into.
    if (valued === undefined) body.prepend(bar);
  };
  /** Whether how it is laid on what is beneath is shown with its appearance `view`: shown in parts, it is of the whole. Its opacity is a value among the others already. */
  const laysHere = (view: HTMLElement): boolean => {
    if (layerPart === undefined || (view.querySelector(".part-tabs") !== null && partShown !== OF_ALL)) return false;
    layerPart.classList.add("beside-values");
    layerPart.classList.toggle("has-opacity", rich && valuesIn(view).some(({ key }) => key.endsWith(".opacity")));
    return true;
  };
  /**
   * On a desktop, how a thing looks all at once: where it is, its shape and its appearance under each other, as design
   * tools have them. The one worked in is the one whose handles the scene shows.
   */
  const designed = () => {
    const its = sections.filter(({ name }) => IN_DESIGN.has(name));
    // What stands over them in the level (which copies, a way to group one) stays there.
    const above = [...body.children].filter((it) => !sections.some(({ element: one }) => one === it) && it.querySelector("[data-all]") === null);
    showViews(body.querySelector<HTMLElement>("[data-all]"));
    const parts = its.map(({ name, element: it }) => {
      const part = el("section", "design-part", el("h4", "tiles-head", name), it);
      it.classList.remove("folded");
      part.addEventListener("pointerdown", () => {
        if (opened === name) return;
        carried = opened = name;
        hooks.aim();
      }, { capture: true });
      return { name, part, element: it };
    });
    body.replaceChildren(...above, ...parts.map(({ part }) => part));
    for (const { name, part, element: it } of parts) {
      byValue(it, name, shown);
      if (name === "Appearance" && laysHere(it)) part.append(layerPart!);
    }
  };
  /** The section gone into, by itself, its name the last crumb; else the level's sections as one row of buttons, All the last. */
  const gathered = () => {
    // A desktop opens on values, which read what the page has not made yet.
    if (desk.matches && !begun) return body.replaceChildren();
    for (const it of body.querySelectorAll("[data-in-scene]")) it.remove();
    if (hooks.said().size > 0) for (const { name, element: it, button } of sections) button.classList.toggle("said", BY_VALUE.has(name) && valuesIn(it).some(({ key }) => isSaid(key)));
    if (opened === ALL && sections.length > 0 && focus.at !== "step") return gatheredAll();
    // A level that holds nothing to list opens on its values, the first of its views: there is no level to see but them (the owner, step 281).
    const own = new Set<Element>(sections.map(({ element: it }) => it));
    const tools_ = body.querySelector<HTMLElement>("[data-all]")?.parentElement;
    const leaf = !listed && onCanvas() && focus.at !== "step" && sections.length > 0 && (desk.matches || [...body.children].every((it) => own.has(it) || it === tools_));
    if (leaf && !sections.some(({ name }) => name === opened) && opened !== ALL) opened = (sections.find(({ name }) => name === (effectIn() ? "Appearance" : "Transform")) ?? sections[0]!).name;
    if (opened === ALL && leaf) return gatheredAll();
    // Opened on by itself, a voice's view is made only now.
    const said = opened === VOICE ? sections.find(({ name }) => name === VOICE)?.element : undefined;
    const whose = said?.childElementCount === 0 ? voiceAt(hooks.definition()) : undefined;
    if (whose !== undefined) said!.append(voiceView(whose));
    const open = sections.find(({ name }) => name === opened);
    if (open === undefined) opened = undefined;
    if (open !== undefined && desk.matches && focus.at !== "step" && valued === undefined && IN_DESIGN.has(open.name)) return designed();
    for (const { element: it } of sections) it.classList.toggle("folded", it !== open?.element);
    if (open !== undefined) {
      const above = shown.slice(0, -1);
      const here = shown.at(-1)!;
      // Its tab says which view this is: the trail ends at the level where there is no level to go back to.
      const trail = focus.at === "step" || leaf ? shown : [...above, { ...here, to: focus }, { label: open.name }];
      showViews(body.querySelector<HTMLElement>("[data-all]"));
      body.replaceChildren(open.element);
      if (BY_VALUE.has(open.name)) {
        byValue(open.element, open.name, trail);
        // How it meets what is under it is how it looks: its blend and opacity are under its appearance, never a view beside it.
        if (open.name === "Appearance" && valued === undefined && laysHere(open.element)) {
          (body.querySelector(":scope > .value-pictures") ?? body).append(layerPart!);
        }
        return;
      }
      // A motion gone into is a level of its own under its view.
      // Opened from a state that turns it on, it is under that state: ‹ goes back there.
      const from = open.name === MOTIONS && via !== undefined && via.rack === valued ? hooks.stateName(via.state) : undefined;
      const states: Crumb = { label: STATES, to: focus, section: STATES };
      if (from !== undefined) return void head.replaceChildren(crumbs([...above, { ...here, to: focus }, states, { ...states, label: from, value: via!.state }, { label: valued === from ? "settings" : valued! }]));
      if (open.name === MOTIONS && valued !== undefined) return void head.replaceChildren(crumbs([...above, { ...here, to: focus }, { label: MOTIONS, to: focus, section: MOTIONS }, { label: valued === ADD_MOTION ? "Add" : valued }]));
      // And so is a state.
      if (open.name === VOICE && voiceShown !== undefined) {
        // One that is gone (a part of the sound, deleted) is not gone into.
        if (voiceShown.title === undefined) valued = undefined;
        else views.hidden = true;
        return void head.replaceChildren(crumbs(valued === undefined ? trail : [...above, { ...here, to: focus }, { label: VOICE, to: focus, section: VOICE }, { label: voiceShown.title! }]), ...voiceShown.tools);
      }
      // Its two pictures, and the value in hand in one: a choice in the view, not a level under it.
      if (open.name === SLOTS) {
        const tabs = open.element.querySelector(".slot-tabs");
        return void head.replaceChildren(crumbs(trail), ...(tabs === null ? [] : [tabs]));
      }
      // An arrow gone into: the views are what it may wait for, by the same names.
      const its = open.name === STATES && valued !== undefined ? hooks.stateViews() : [];
      if (its.length > 0) {
        views.replaceChildren(...its);
        inView();
      }
      if (open.name === STATES && valued !== undefined) return void head.replaceChildren(crumbs([...above, { ...here, to: focus }, states, { label: hooks.stateName(valued)! }]));
      valued = undefined;
      // With none, the view is itself the ones to add.
      const more = open.name === MOTIONS && open.element.querySelector(".motion-picker, .empty-view") === null ? [chip("＋ Add", "Add a motion", () => go(focus, MOTIONS, ADD_MOTION), "add")] : [];
      headed(crumbs(trail), ...more);
      return;
    }
    valued = undefined;
    const all = body.querySelector<HTMLElement>("[data-all]");
    const tools = all?.parentElement;
    const first = sections[0]?.element ?? tools;
    if (first === undefined || first === null) return showViews(undefined);
    if (onCanvas()) {
      showViews(all);
      first.after(...sections.slice(1).map(({ element: it }) => it));
    } else {
      showViews(undefined);
      const row = el("div", "level-actions scroll-x", ...sections.map(({ button }) => button), ...(all === null ? [] : [all]));
      first.before(row);
      row.after(...sections.map(({ element: it }) => it));
    }
    if (tools?.childElementCount === 0) tools.remove();
  };
  /** Whether the state whose view is open says something of a value: a height locked to its width is said by the size. */
  const isSaid = (key: string): boolean => hooks.said().has(heldBy(key));
  /** To have a value as it is without the state open, where that says something of it. */
  const unsaid = (keys: readonly string[]): HTMLElement[] => {
    const said = hooks.said();
    const held = keys.map(heldBy).filter((key) => said.has(key));
    if (held.length === 0) return [];
    const b = el("button", "value-unsaid", icon("reset"), "Reset");
    b.type = "button";
    b.addEventListener("click", () => void edit(held.reduce((next, key) => withProperty(next, key, { rest: said.get(key)! }, hooks.registry), hooks.definition())));
    return [b];
  };
  /** The chip of `view` that lets go of the value `key` (a group's, set; or a shape's own, over its group's), for the value's own page. */
  const letGo = (view: HTMLElement, key: string): HTMLElement[] => {
    const name = key.slice(key.indexOf(".") + 1).replace(HANDED, "").replace(/\.[lch]$/, "");
    const its = [...view.querySelectorAll<HTMLElement>(".hands-said > [data-of]")].find((it) => it.dataset.of === name);
    if (its === undefined) return [];
    its.classList.add("let-go");
    return [its];
  };
  /** A section by its values, and over them which of an instance's shapes they are of: not over one gone into. */
  const byValue = (view: HTMLElement, name: string, trail: readonly Crumb[]) => {
    const tops = [...view.querySelectorAll<HTMLElement>(":scope > :is(.instance-shapes, .instance-own)")];
    for (const top of tops) top.remove();
    valuesOf(view, name, trail);
    if (view.parentElement !== null) view.before(...tops);
  };
  /** A tile each, or the one gone into, by itself, with ‹ › to those beside it. */
  const valuesOf = (view: HTMLElement, name: string, trail: readonly Crumb[]) => {
    const all = valuesIn(view);
    const here = { ...trail.at(-1)!, to: focus, section: name };
    // A colour's three numbers are one value, picked as a colour (the owner, step 257); each is still a value under it.
    const colours = new Map<string, { readonly label: string; readonly rows: Record<"l" | "c" | "h", ValueRow> }>();
    for (const row of all) {
      const [, prefix, channel] = /^(.+)\.([lch])$/.exec(row.key) ?? [];
      if (prefix === undefined || channel !== "l") continue;
      const [c, h] = [all.find((r) => r.key === `${prefix}.c`), all.find((r) => r.key === `${prefix}.h`)];
      const component = prefix.slice(0, prefix.indexOf("."));
      if (c === undefined || h === undefined || componentAt(component) === undefined) continue;
      colours.set(prefix, { label: row.label.replace(/\s*lightness$/, "") || "colour", rows: { l: row, c, h } });
    }
    const colourOf = (prefix: string) => {
      const component = prefix.slice(0, prefix.indexOf("."));
      const properties = componentProperties(componentAt(component)!, hooks.registry);
      const rest = (channel: string) => properties[`${prefix.slice(component.length + 1)}.${channel}`]?.rest ?? 0;
      return { l: rest("l"), c: rest("c"), h: rest("h") };
    };
    const specOf = (key: string) => {
      const component = key.slice(0, key.indexOf("."));
      const use = componentAt(component);
      return use === undefined ? undefined : componentProperties(use, hooks.registry)[key.slice(component.length + 1)];
    };
    /** What a colour shows nothing without: a stroke's width, how much of the shadow; undefined for one always seen. */
    const amountFor = (prefix: string): string | undefined => {
      const by = specOf(`${prefix}.l`)?.with;
      return by === undefined ? undefined : `${prefix.slice(0, prefix.indexOf("."))}.${by}`;
    };
    const kindBy = (property: string) => kindOf(componentAt(splitKey(property)[0])!);
    /** What the amount `by` is given as its part is added. */
    const onAt = (by: string): number => {
      // A group's word is for what is in it: as a shape that has it.
      const key = splitKey(by)[1].replace(HANDED, "");
      return amountOn([kindBy(by), ...Object.values(hooks.registry.components ?? {})].find(({ properties }) => properties[key] !== undefined)!, key);
    };
    /** Whether the amount `by` is a group's word for all in it: that is set or not, and cleared by its own button (`letGo`). */
    const isWord = (by: string): boolean => splitKey(by)[1].startsWith(HANDED);
    /** Whether the part of a look that goes by the amount `by` is there: some of it, or a motion that gives it some. */
    const isOn = (by: string): boolean => (specOf(by)?.rest ?? 0) > 0 || links().tags(by).length > 0;
    /** A fill, a stroke or a shadow, `label`, taken away or added (ui/taken-away.ts). */
    const lookSwitch = (by: string, label: string): HTMLElement => {
      const on = isOn(by);
      const b = el("button", "look-switch", icon(on ? "x" : "add"), `${on ? "Remove" : "Add"} ${label}`);
      b.type = "button";
      b.addEventListener("click", () => {
        const now = hooks.definition();
        const [component, key] = splitKey(by);
        // An instance's are its own: none of it is said there, or its main's would show.
        if (component === standsFor?.name) {
          if (standsFor.put({ [key]: on ? 0 : onAt(by) }) === undefined) hooks.announce(`${label} ${on ? "removed" : "added"}`, now);
          return;
        }
        if (!on) return void edit(withProperty(now, by, { rest: onAt(by) }, hooks.registry), `${label} added`, now);
        const { definition, racks } = withoutLook(now, hooks.racks(), component, key, kindBy(by), hooks.registry, hooks.inState());
        const refused = hooks.change(definition, racks);
        status.textContent = refused ?? "";
        if (refused === undefined) hooks.announce(`${label} removed`, now);
      });
      return b;
    };
    /** What the part of the colour at `prefix` is called: "stroke". */
    const partOfColour = (label: string): string => label.replace(/(.) colour$/, "$1");
    /** To take away the part that `key`, an amount or a colour, is of, where it is there: whichever view it is in. */
    const takingAway = (key: string): HTMLElement[] => {
      const [component] = splitKey(key);
      if (componentAt(component) === undefined) return [];
      const by = amountFor(key) ?? key;
      if (isWord(by)) return [];
      const { properties, colourLabels = {} } = kindBy(by);
      const colour = Object.keys(properties).find((one) => one.endsWith(".l") && `${component}.${properties[one]!.with}` === by)?.slice(0, -2);
      return colour === undefined || !isOn(by) || takenFrom(by)?.own === false ? [] : [lookSwitch(by, partOfColour(colourLabels[colour] ?? colour))];
    };
    /** The scene shows a colour as the finger goes, and the edit is made as it lets go; chosen for what is off, it comes on, so it is seen. */
    const tint = (prefix: string) => (colour: Oklch, final: boolean) => {
      const instance = prefix.slice(0, prefix.indexOf(".")) === standsFor?.name ? standsFor : undefined;
      hooks.tinting?.(prefix, final ? undefined : colour, instance?.copies);
      if (!final) return;
      const values: Record<string, number> = Object.fromEntries((["l", "c", "h"] as const).map((channel) => [`${prefix}.${channel}`, +colour[channel].toFixed(channel === "h" ? 1 : 3)]));
      const by = amountFor(prefix);
      const off = by === undefined ? undefined : specOf(by);
      if (off !== undefined && !(off.rest > 0) && links().tags(by!).length === 0) {
          values[by!] = onAt(by!);
      }
      if (instance !== undefined) return void instance.put(Object.fromEntries(Object.entries(values).map(([key, value]) => [key.slice(instance.name.length + 1), value])));
      edit(Object.entries(values).reduce((next, [key, rest]) => withProperty(next, key, { rest }, hooks.registry), hooks.definition()));
    };
    /** A colour's field and strip. */
    const colourPicking = (prefix: string) => colourAreas(colourOf(prefix), tint(prefix));
    const inColour = (key: string) => colours.has(key.slice(0, -2)) && /\.[lch]$/.test(key);
    const found = all.filter((row) => !inColour(row.key));
    /** Whether the value at `key` is part of how a line draws itself, set in its pictures here (ui/drawing.ts): not one written as a formula, nor in a state, nor its layout's or its main's. */
    const isDrawn = (key: string): boolean => {
      const [component, property] = splitKey(key);
      return name === "Appearance" && hooks.drawing !== undefined && DRAWN_KEYS.includes(property) && !hooks.inState() && component !== standsFor?.name && hooks.definition().components?.[component] !== undefined
        && DRAWN_KEYS.every((other) => takenFrom(`${component}.${other}`)?.own !== false && typeof formulaAt(hooks.definition(), `${component}.${other}`, hooks.registry)?.written !== "string");
    };
    /** The pictures of how the line of `component` draws itself. */
    const drawingOf = (component: string): HTMLElement => {
      const own = hooks.drawing!;
      lineShown = component;
      // Another's is held at rest again.
      if (lineLast !== component) [lineLast, linePose] = [component, "rest"];
      return drawing({
        component, registry: hooks.registry, definition: hooks.definition, racks: hooks.racks, played: own.played, play: own.play,
        followed: () => own.followed(component),
        change: (definition, racks) => {
          const refused = hooks.change(definition, racks);
          status.textContent = refused ?? "";
          return refused;
        },
        pose: () => linePose,
        setPose: (pose) => {
          linePose = pose;
          own.posed();
        },
      }).element;
    };
    const tileOf = (row: ValueRow) => {
      const known = links().has(row.key);
      const armed = known ? links().armed(row.key) : undefined;
      const tile = valueTile(row, {
        movers: known ? links().tags(row.key) : [],
        armed,
        // A driver in hand goes on it at once.
        open: () => (armed === undefined ? go(focus, name, row.key) : void (status.textContent = links().link(row.key) ?? "")),
      });
      following.set(row.key, tile.now);
      tile.element.classList.toggle("said", isSaid(row.key));
      const formula = hooks.expression?.text(heldBy(row.key), measures.get(row.key));
      if (formula !== undefined) {
        tile.element.classList.add("fx-tile");
        tile.element.querySelector("b")!.textContent = formula;
      }
      return withOrigin(tile.element, row.key);
    };
    const colourTile = (prefix: string, label: string) => {
      const taken = takenFrom(prefix);
      const tile = el("button", "value-tile colour", el("small", "", label, ...(taken === undefined || taken.own ? [] : [el("span", "slot-from", ` ${taken.from}`)])), taken === undefined || taken.own ? el("i", "value-swatch") : pictureOf("hue", taken.given, taken.spots) as unknown as HTMLElement);
      tile.type = "button";
      tile.dataset.value = prefix;
      tile.setAttribute("aria-label", label);
      tile.style.setProperty("--swatch", oklchToHex(colourOf(prefix)));
      tile.addEventListener("click", () => go(focus, name, prefix));
      return withOrigin(tile, prefix);
    };
    /** At the drawer's usual height on a phone, values are pictures in a row swiped along (ui/value-pictures.ts); taller, a slider each. */
    const compact = upright.matches && !rich && !bare;
    const splitKey = (key: string) => {
      const dot = key.indexOf(".");
      return [key.slice(key.startsWith("layers:") ? 7 : 0, dot), key.slice(dot + 1)] as const;
    };
    const pictured = (row: ValueRow): PictureName | undefined => {
      const [component, property] = splitKey(row.key);
      const it = (compact || rich) && heldIn(row.element) !== undefined ? pictureName(property, row.label) : undefined;
      if (it === undefined || PLACED.has(it)) return it;
      const { shape, face, line } = subjectOf(component);
      // A plain group is seen as what it holds, but has only its own opacity.
      if (isPlain(component)) return it === "opacity" ? it : undefined;
      if (shape !== undefined) return it;
      // A layout has the pictures of what its copies can stand for, and those of its line.
      return (face !== undefined && (it === "size" || it === "opacity")) || (line !== undefined && (it === "fill" || it === "stroke")) ? it : undefined;
    };
    /** The rows that are one picture with `row`: a place's two, a size's two; it alone where one of them is a formula, is the layout's or is being linked. */
    const together = (row: ValueRow): ValueRow[] => {
      const name = pictured(row);
      if (name === "drawn" && !isDrawn(row.key)) return [row];
      if (name !== "place" && name !== "size" && name !== "drawn") return [row];
      const [component] = splitKey(row.key);
      const both = found.filter((other) => splitKey(other.key)[0] === component && pictured(other) === name);
      const apart = (it: ValueRow) => takenFrom(it.key)?.own === false || hooks.expression?.text(heldBy(it.key), measures.get(it.key)) !== undefined || (compact && links().has(it.key) && links().armed(it.key) !== undefined);
      return both.length === 2 && !both.some(apart) ? both : [row];
    };
    const subjects = new Map<string, Subject>();
    const subjectOf = (component: string): Subject => {
      if (!subjects.has(component)) subjects.set(component, madeSubject(component));
      return subjects.get(component)!;
    };
    const madeSubject = (component: string): Subject => {
      const components = hooks.definition().components ?? {};
      const use = componentAt(component);
      // A group, or the whole of it, is drawn as the first shape in it.
      if (use === undefined || (use.kind === "pivot" && use.of === undefined)) {
        const held = Object.keys(components).find((each) => components[each]!.parent === (use === undefined ? undefined : component) && each !== component);
        return held === undefined ? {} : subjectOf(held);
      }
      const name = use.of ?? use.kind;
      const kind = use.of === undefined ? kindOf(use) : hooks.registry.components?.[use.of];
      const properties = componentProperties(use, hooks.registry);
      const colours = kind === undefined ? {} : coloursIn(kind, properties);
      if (kind === undefined || kind.unseen === true || kind.heard === true) {
        const level = focus.at === "group" ? levelOf(rootOf(focus.group)!, focus.inner ?? []) : undefined;
        // A component is drawn as what it is made of.
        const its = focus.at === "held" ? madeAt(rootOf(focus.group)!, [...(focus.inner ?? []), focus.key]) : level;
        const parts = partOf(its) === undefined ? [] : madeOf(its as EntryUse);
        if (parts.length > 0) return { face: () => shapesFace(parts), edge: (look) => shapesFace(parts, look) };
        if (level === undefined || !isArrangement(level)) return {};
        // A plain group is drawn as the first shape in it too: its one copy is a dot.
        const { group, inner = [] } = focus.at === "group" ? focus : { group: "" };
        const first = isPlain(component) ? Object.keys(components).find((each) => {
          const { made, kind: its } = components[each]!;
          const { unseen, heard } = hooks.registry.components?.[its] ?? {};
          return made === group && unseen !== true && heard !== true && inner.every((name, i) => located(rootOf(group)!, group, each)?.inner[i] === name);
        }) : undefined;
        if (first !== undefined) return subjectOf(first);
        const lines = guideOf(level as ArrangementRoot, hooks.registry, 8).filter((line) => line.length > 1);
        return { face: () => copiesFace(level) as SVGElement, ...(lines.length === 0 ? {} : {
          line: lines,
          bare: isCurve(level, hooks.registry),
          drawn: { values: { strokeWidth: properties.strokeWidth?.rest ?? 0, fillAmount: properties.fillAmount?.rest ?? 0 }, colours: { stroke: colours.stroke!, fill: colours.inside! } },
        }) };
      }
      return { shape: { kind: name, values: drawnFrom(component, kind), colours } };
    };
    /** `its` as one picture, dragged on `surface` once it has one; undefined for a value that has none. */
    const pictureFor = (its: readonly ValueRow[]) => {
      const name = pictured(its[0]!);
      if (name === undefined) return undefined;
      const [component] = splitKey(its[0]!.key);
      const parts = its.map((row): Part => ({ key: name === "size" ? row.label : splitKey(row.key)[1], held: heldIn(row.element)! }));
      // Locked, a height is its width's number: one of them is moved.
      const locked = name === "size" && parts.length === 2 && subjectOf(component).shape !== undefined && !isFree(component);
      return { name, parts, ...valuePicture({
        name,
        parts: locked ? parts.slice(0, 1) : parts,
        subject: subjectOf(component),
        standing: () => hooks.standing?.(component),
        placing: () => hooks.placing?.(component),
      }) };
    };
    const TOGETHER: Partial<Record<PictureName, string>> = { place: "place", size: "size", drawn: "drawn" };
    /** The tile of `its`, its picture over its name and number; as it is anywhere for one that has none. */
    const pictureTile = (its: readonly ValueRow[]): HTMLElement => {
      const picture = pictureFor(its);
      const taken = takenFrom(its[0]!.key);
      if (picture === undefined || taken?.own === false) {
        const tile = tileFor(its[0]!);
        // Which image it is: the image, chosen by going into it.
        const [component, key] = splitKey(its[0]!.key);
        if (key === "picture" && taken?.own !== false && subjectOf(component).shape?.kind === "image") {
          tile.classList.add("pictured-tile", "chosen");
          tile.prepend(valuePicture({ name: "image", parts: [], subject: subjectOf(component) }).element);
        }
        return tile;
      }
      const known = its.filter((row) => links().has(row.key));
      const movers = known.flatMap((row) => links().tags(row.key)).filter((tag, i, all) => all.findIndex((other) => other.label === tag.label) === i);
      const armed = known.map((row) => links().armed(row.key)).find((colour) => colour !== undefined);
      const label = its.length > 1 ? TOGETHER[picture.name]! : its[0]!.label;
      const formula = its.length > 1 ? undefined : hooks.expression?.text(heldBy(its[0]!.key), measures.get(its[0]!.key));
      const say = () => formula ?? its.map((row) => row.element.querySelector<HTMLInputElement>(".num-field")?.value ?? "").join(picture.name === "size" ? " × " : picture.name === "drawn" ? " – " : ", ");
      const number = el("b", "", say());
      const tile = el("button", `value-tile pictured-tile${armed === undefined ? "" : " can"}`, picture.element, el("small", "", label, ...(movers.length === 0 ? [] : [el("span", "", ` ${movers[0]!.label}${movers.length > 1 ? ` +${movers.length - 1}` : ""}`)])), number);
      tile.type = "button";
      tile.dataset.value = its[0]!.key;
      tile.classList.toggle("moved", movers.length > 0);
      tile.classList.toggle("said", its.some((row) => isSaid(row.key)));
      tile.classList.toggle("fx-tile", formula !== undefined);
      const colour = armed ?? movers[0]?.colour;
      if (colour !== undefined) tile.style.setProperty("--c", colour);
      tile.setAttribute("aria-label", [armed === undefined ? label : `Link here: ${label}`, say(), ...movers.map((it) => it.label)].join(", "));
      const last = formula !== undefined ? undefined : dragsPicture(tile, picture.element, () => {
        const taken = picture.take();
        return { move: (dx, dy, from) => {
          taken.move(dx, dy, from);
          number.textContent = say();
        }, done: () => taken.done() };
      });
      tile.addEventListener("click", (event) => {
        if (event.timeStamp - (last?.at ?? -Infinity) <= 60) return;
        if (armed === undefined) go(focus, name, its[0]!.key);
        else status.textContent = links().link(its[0]!.key) ?? "";
      });
      for (const row of its) following.set(row.key, picture.now);
      return withOrigin(tile, its[0]!.key);
    };
    /** `tile` with the button that links what it shows, at its corner: lit in the colour of what moves it, where something does. */
    const linking = (tile: HTMLElement, rows: readonly ValueRow[], label: string): HTMLElement => {
      const known = rows.filter(({ key }) => links().has(key));
      if (known.length === 0 || known.some(({ key }) => takenFrom(key)?.own === false || links().armed(key) !== undefined)) return tile;
      const moved = known.find(({ key }) => links().tags(key).length > 0);
      const b = el("button", "tile-link", icon("link"));
      b.type = "button";
      b.setAttribute("aria-label", moved === undefined ? `Link ${label}` : `Links of ${label}`);
      b.classList.toggle("moved", moved !== undefined);
      if (moved !== undefined) b.style.setProperty("--c", links().tags(moved.key)[0]!.colour);
      b.addEventListener("click", () => {
        const { key } = moved ?? known[0]!;
        go(focus, name, key);
        // What moves it already is what is asked for first; what else could, by its row's own button.
        if (moved === undefined) picking.set(key);
      });
      return el("div", "tile-held", tile, b);
    };
    /** While what could move one of `its` is asked for, which of them it is to move. */
    const whichOf = (its: readonly (readonly [ValueRow, string])[], on: string): HTMLElement => {
      const box = el("div", "slot-same link-which", ...its.map(([row, says]) => {
        const b = el("button", "", says);
        b.type = "button";
        b.setAttribute("aria-pressed", String(row.key === on));
        b.addEventListener("click", () => {
          if (row.key === on) return;
          go(focus, name, row.key);
          picking.set(row.key);
        });
        return b;
      }));
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", "Which to link");
      return box;
    };
    /** A colour's: its field, the colour's place on it, dragged across for the hue and up and down for how light. */
    const colourPicture = (prefix: string, label: string): HTMLElement => {
      const tile = colourTile(prefix, label);
      if (takenFrom(prefix)?.own === false) return tile;
      tile.classList.add("pictured-tile");
      const areas = colourAreas(colourOf(prefix), () => {});
      const face = el("span", "value-picture of-colour", areas.field);
      tile.querySelector(".value-swatch")!.replaceWith(face);
      tile.append(el("b", "", "\u00a0"));
      const last = dragsPicture(tile, face, () => {
        const from = colourOf(prefix);
        let to = from;
        return { move(dx, dy) {
          to = { c: fieldChroma(from.c), h: (((from.h + dx * 1.2) % 360) + 360) % 360, l: Math.min(1, Math.max(0, from.l - dy / 200)) };
          areas.show(to);
          tint(prefix)(to, false);
        }, done: () => tint(prefix)(to, true) };
      });
      // The tile's own click opens it: not at the end of a drag.
      tile.addEventListener("click", (event) => event.timeStamp - last.at <= 60 && event.stopImmediatePropagation(), { capture: true });
      return tile;
    };
    /** `its` sliders with their picture at their left, small, so a value is found by what it does (docs/mockups/pictures-beside-sliders.html); touched, it opens large. */
    const beside = (face: HTMLElement, rows: readonly HTMLElement[], lock?: HTMLElement): HTMLElement => {
      const spot = el("span", "");
      rows[0]!.before(spot);
      face.classList.add("set-picture");
      const set = el("div", "value-set", el("div", "set-side", face, ...(lock === undefined ? [] : [lock])), el("div", "set-rows", ...rows));
      spot.replaceWith(set);
      return set;
    };
    /**
     * How a shape looks, a part at a time: a tab each for its fill, its stroke and its shadow, as many as it has colours,
     * each with its colour and all that goes with it whether or not it is on, and Whole, for what is of all of it
     * (docs/mockups/roomy-drawer.html). False where it has no colour.
     */
    const inParts = (): boolean => {
      if (name !== "Appearance" || colours.size === 0) return false;
      const parts = [...colours].map(([prefix, { label, rows }]) => {
        const by = amountFor(prefix);
        const amount = found.find(({ key }) => key === by);
        // How a line that is all there is of it draws itself goes with its colour.
        const its = by === undefined ? found.filter((row) => prefix === [...colours.keys()][0] && isDrawn(row.key)) : found.filter((row) => row !== amount && row.key.startsWith(prefix.slice(0, prefix.indexOf(".") + 1)) && specOf(row.key)?.with === by.slice(by.indexOf(".") + 1));
        return { key: prefix, label: partOfColour(label), colour: rows, by, amount, its };
      });
      const theirs = new Set(parts.flatMap(({ amount, its }) => [...(amount === undefined ? [] : [amount]), ...its]));
      const whole = found.filter((row) => !theirs.has(row));
      const rowsOf = (part: (typeof parts)[number]) => [part.colour.h, part.colour.l, part.colour.c, ...(part.amount === undefined ? [] : [part.amount]), ...part.its];
      // One whose link was pressed on the scene is in its part.
      const asked = parts.find((part) => rowsOf(part).some(({ key }) => key === picked))?.key ?? (whole.some(({ key }) => key === picked) ? OF_ALL : undefined);
      const any = whole.length > 0 || layerPart !== undefined;
      partShown = asked ?? (parts.some(({ key }) => key === partShown) || (partShown === OF_ALL && any) ? partShown : parts[0]!.key);
      const tab = (key: string, label: string, rows: readonly ValueRow[], pictured?: ValueRow) => {
        const picture = pictured === undefined || takenFrom(pictured.key)?.own === false ? undefined : pictureFor([pictured]);
        const face = picture?.element ?? (key === OF_ALL ? icon("group") : el("i", "value-swatch"));
        const by = parts.find((part) => part.key === key)?.by;
        const none = by !== undefined && !isWord(by) && !isOn(by);
        const b = el("button", `part-tab${none ? " none" : ""}`, face, el("small", "", none ? `no ${label}` : label));
        b.type = "button";
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(key === partShown));
        if (key !== OF_ALL) b.style.setProperty("--swatch", oklchToHex(colourOf(key)));
        const mover = rows.flatMap((row) => (links().has(row.key) ? links().tags(row.key) : []))[0];
        b.classList.toggle("moved", mover !== undefined);
        if (mover !== undefined) b.style.setProperty("--c", mover.colour);
        b.classList.toggle("said", rows.some((row) => isSaid(row.key)));
        const from = key === OF_ALL ? undefined : originOf(key);
        // Narrow, a tab has no room to say it: it is dimmed, and named so.
        if (from !== undefined) b.setAttribute("aria-label", `${label}, ${from}`);
        b.classList.toggle("not-set", from === "not set");
        const last = picture === undefined ? undefined : dragsPicture(b, picture.element, picture.take);
        if (picture !== undefined) following.set(pictured!.key, picture.now);
        b.addEventListener("click", (event) => {
          if (event.timeStamp - (last?.at ?? -Infinity) <= 60 || key === partShown) return;
          partShown = key;
          picked = undefined;
          // The tab stays under the finger.
          const top = body.scrollTop;
          draw();
          body.scrollTop = top;
        });
        return b;
      };
      const tabs = el("div", "part-tabs", ...parts.map((part) => tab(part.key, part.label, rowsOf(part), part.amount)), ...(any ? [tab(OF_ALL, "blend", whole, whole.find((row) => pictured(row) === "opacity"))] : []));
      tabs.setAttribute("role", "tablist");
      const room = el("div", "value-room", tabs);
      const open = parts.find(({ key }) => key === partShown);
      if (open === undefined) room.append(...whole.map(lineOf));
      else {
        const { key: prefix, colour, by, amount } = open;
        const draws = open.its.find((row) => isDrawn(row.key));
        const its = open.its.filter((row) => !isDrawn(row.key));
        if (by !== undefined && !isWord(by) && takenFrom(by)?.own !== false) room.append(lookSwitch(by, open.label));
        // Its tab says whose they are.
        for (const row of [...(amount === undefined ? [] : [amount]), ...its]) {
          if (row.label.startsWith(`${open.label} `)) row.element.querySelector(".knob-name")?.replaceChildren(row.label.slice(open.label.length + 1));
        }
        if (takenFrom(prefix)?.own === false) room.append(colourTile(prefix, open.label));
        else {
          const areas = colourPicking(prefix);
          // Where a shadow falls, dragged beside its colour.
          const [x, y] = [".shadowX", ".shadowY"].map((key) => its.find((row) => row.key.endsWith(key)));
          const falls = x === undefined || y === undefined || heldIn(x.element) === undefined || heldIn(y.element) === undefined ? undefined
            : valuePicture({ name: "falls", parts: [{ key: "shadowX", held: heldIn(x.element)! }, { key: "shadowY", held: heldIn(y.element)! }], subject: subjectOf(splitKey(x.key)[0]) });
          const areas_ = el("div", "part-colour", areas.field);
          if (falls !== undefined) {
            const pad = el("div", "falls-pad", falls.element);
            pad.setAttribute("aria-label", "Where its shadow falls");
            pad.setAttribute("role", "group");
            dragsPicture(pad, falls.element, falls.take);
            areas_.append(pad);
            for (const row of [x!, y!]) following.set(row.key, falls.now);
          }
          const named = [[colour.h, "hue"], [colour.l, "lightness"], [colour.c, "vivid"]] as const;
          for (const [row, says] of named) row.element.querySelector(".knob-name")?.replaceChildren(says);
          room.append(areas_, areas.strip, el("div", "value-cells", ...named.map(([row]) => row.element)));
          if (falls !== undefined) {
            for (const [row, says] of [[x!, "across"], [y!, "down"]] as const) row.element.querySelector(".knob-name")?.replaceChildren(says);
            room.append(el("div", "value-cells", ...[x!, y!, ...its.filter((row) => row !== x && row !== y)].map(lineOf)));
          }
          room.append(...(amount === undefined ? [] : [lineOf(amount)]), ...(falls === undefined ? its.map(lineOf) : []));
          if (draws !== undefined && (by === undefined || isOn(by))) room.append(drawingOf(splitKey(draws.key)[0]));
        }
      }
      // Only the part open is there: the rest of the view is of the whole.
      if (open === undefined) {
        for (const row of [...theirs, ...[...colours.values()].flatMap(({ rows }) => Object.values(rows))]) row.element.remove();
        view.prepend(room);
      } else view.replaceChildren(...view.querySelectorAll(":scope > .hands-said"), room);
      return true;
    };
    /** A value's row; what its layout gives it, where it is the layout's. */
    const lineOf = (row: ValueRow): HTMLElement => {
      const taken = takenFrom(row.key);
      return taken === undefined || taken.own ? row.element : givenTile(taken.look, taken.given, taken.spots, () => go(focus, name, row.key), { from: taken.from });
    };
    /** Values with their pictures large, as tall as the drawer has room for: two that are one thing side by side with theirs, the others a card each. */
    const roomed = () => {
      const [wide, cards] = [[] as HTMLElement[], [] as HTMLElement[]];
      for (const row of found) {
        const its = together(row);
        if (its[0] !== row || takenFrom(row.key)?.own === false || pictured(row) === undefined) continue;
        const after = its.at(-1)!.element.nextElementSibling;
        const lock = after?.classList.contains("size-lock") === true ? after as HTMLElement : undefined;
        const face = pictureTile(its);
        face.classList.add("card-picture");
        const card = el("div", its.length > 1 ? "value-card wide" : "value-card", el("div", "card-side", face, ...(lock === undefined ? [] : [lock])), el("div", "set-rows", ...its.map(({ element: it }) => it)));
        (its.length > 1 ? wide : cards).push(card);
      }
      if (wide.length + cards.length > 0) view.prepend(el("div", "value-room", ...wide, ...(cards.length === 0 ? [] : [el("div", "value-cards", ...cards)])));
    };
    const drawnRow = compact && (colours.size > 0 || found.some((row) => pictured(row) !== undefined));
    const tileFor = (row: ValueRow): HTMLElement => {
      const taken = takenFrom(row.key);
      return taken === undefined || taken.own ? tileOf(row) : givenTile(taken.look, taken.given, taken.spots, () => go(focus, name, row.key), { from: taken.from });
    };
    /** Pressed again, the tile of what is open lets go of it. */
    const pressedTile = (tile: HTMLElement) => {
      tile.setAttribute("aria-pressed", "true");
      tile.addEventListener("click", (event) => {
        event.stopImmediatePropagation();
        go(focus, name);
      }, { capture: true });
    };
    /**
     * At the drawer's lowest, a value gone into has the row over the tray, and the tray holds the values beside it in
     * place of the views, its own pressed, after Back: so it is plain where this is and how to leave it.
     */
    const besides = () => {
      if (!bare || valued === undefined) return;
      const on = inColour(valued) ? valued.slice(0, -2) : valued;
      const tiles = all.flatMap((row): HTMLElement[] => {
        const prefix = row.key.slice(0, -2);
        return !inColour(row.key) ? [tileFor(row)] : row.key.endsWith(".l") ? [colourTile(prefix, colours.get(prefix)!.label)] : [];
      });
      const its = tiles.find((tile) => tile.dataset.value === on);
      if (its !== undefined) pressedTile(its);
      views.replaceChildren(...tiles);
      element.toggleAttribute("data-value", true);
      inView();
    };
    const hue = valued === undefined ? undefined : colours.get(valued);
    if (hue !== undefined && valued !== undefined) {
      besides();
      const prefix = valued;
      headed(crumbs([...trail.slice(0, -1), here, { label: hue.label }]));
      const areas = colourPicking(prefix);
      const taken = takenFrom(prefix);
      if (taken !== undefined && !taken.own) return void body.replaceChildren(whose(taken), ...takenPage(taken), el("div", "value-tiles", ...(["l", "c"] as const).map((channel) => tileOf({ ...hue.rows[channel], label: { l: "lightness", c: "chroma" }[channel] }))));
      const pad = el("div", "value-colour", areas.field, areas.strip);
      pad.setAttribute("role", "group");
      pad.setAttribute("aria-label", `${hue.label}: hue across, lightness down, how vivid below`);
      body.replaceChildren(...(taken === undefined ? [] : [whose(taken)]), el("div", "value-alone", pad, ...unsaid(["l", "c", "h"].map((channel) => `${prefix}.${channel}`)), ...letGo(view, prefix), ...takingAway(prefix), el("div", "value-tiles", ...(["l", "c", "h"] as const).map((channel) => tileOf({ ...hue.rows[channel], label: { l: "lightness", c: "chroma", h: "hue" }[channel] })))));
      return;
    }
    const k = all.findIndex(({ key }) => key === valued);
    const it = all[k];
    if (it === undefined && rich) {
      // The drawer at its highest: every value its own slider with its picture, in the room there is; in All, a list.
      valued = undefined;
      headed(crumbs(trail));
      view.classList.add("value-rows");
      if (inParts()) return;
      if (name === "Transform" || name === "Shape") roomed();
      for (const [prefix, { label, rows }] of colours) {
        const { l, c, h } = rows;
        const tile = colourPicture(prefix, label);
        if (takenFrom(prefix)?.own === false) {
          l.element.replaceWith(tile);
          c.element.remove();
          h.element.remove();
          continue;
        }
        const named = [[h, "hue"], [l, "lightness"], [c, "vivid"]] as const;
        for (const [row, says] of named) row.element.querySelector(".knob-name")?.replaceChildren(says);
        const set = beside(tile, named.map(([row]) => row.element));
        // Which colour, where there is more than one.
        if (colours.size > 1) set.before(el("div", "set-name", label));
      }
      for (const row of found) {
        // One its layout gives is the layout's, gone into to change it.
        const taken = takenFrom(row.key);
        if (taken !== undefined && !taken.own) {
          row.element.replaceWith(givenTile(taken.look, taken.given, taken.spots, () => go(focus, name, row.key), { from: taken.from }));
          continue;
        }
        // On a card already.
        if (row.element.closest(".value-room") !== null) continue;
        const its = together(row);
        if (its[0] !== row || pictured(row) === undefined) continue;
        const after = its.at(-1)!.element.nextElementSibling;
        const lock = after?.classList.contains("size-lock") === true ? after as HTMLElement : undefined;
        const set = beside(pictureTile(its), its.map(({ element: it }) => it), lock);
        const mover = its.flatMap((it) => (links().has(it.key) ? links().tags(it.key) : []))[0];
        if (mover !== undefined) set.style.setProperty("--c", mover.colour);
      }
      return;
    }
    /** Every value a tile, the one open pressed: `spot` is where it was, once it has been taken out of the view. */
    const tiled = (spot?: HTMLElement) => {
      if (drawnRow) {
        view.classList.add("value-pictures", "scroll-x");
        fit.row = () => {
          // As tall as there is room for under what is over it, its name beside the picture where that is little.
          const room = body.clientHeight - (view.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop) - 2;
          view.style.setProperty("--tall", `${Math.min(122, Math.max(60, room))}px`);
          view.classList.toggle("short", room < 90);
          // It goes on past the drawer: a sideways stroke is then the row's.
          view.classList.toggle("long", view.scrollWidth > view.clientWidth + 1);
        };
        const fitted = new ResizeObserver(fit.row);
        fitted.observe(view);
        fitted.observe(body);
      }
      for (const [prefix, { label, rows }] of colours) {
        const tile = drawnRow ? colourPicture(prefix, label) : colourTile(prefix, label);
        for (let box = rows.l.element.parentElement!; box !== view; box = box.parentElement!) box.classList.add("value-through");
        view.classList.add("value-tiles");
        rows.l.element.replaceWith(drawnRow ? linking(tile, [rows.h, rows.l, rows.c], label) : tile);
        rows.c.element.remove();
        rows.h.element.remove();
      }
      for (const row of found) {
        const its = drawnRow ? together(row) : [row];
        if (its[0] !== row) {
          row.element.remove();
          continue;
        }
        const tile = drawnRow ? pictureTile(its) : tileFor(row);
        const was = row === it && spot !== undefined ? spot : row.element;
        // One grid of them, whatever they were grouped in.
        for (let box = was.parentElement!; box !== view; box = box.parentElement!) box.classList.add("value-through");
        view.classList.add("value-tiles");
        was.replaceWith(drawnRow ? linking(tile, its, its.length > 1 ? its.map(({ label }) => label).join(" and ") : row.label) : tile);
        if (row === it) pressedTile(tile);
      }
    };
    if (it === undefined) {
      valued = undefined;
      headed(crumbs(trail));
      return tiled();
    }
    besides();
    // One of a colour's numbers is under its colour.
    const under = inColour(it.key) ? colours.get(it.key.slice(0, -2)) : undefined;
    // A level named for its one value (a layout's "how many") says it once.
    const same = under === undefined && here.label === it.label;
    headed(crumbs([...trail.slice(0, -1), here, ...(under === undefined ? [] : [{ label: under.label, to: focus, section: name, value: it.key.slice(0, -2) }]), ...(same ? [] : [{ label: isDrawn(it.key) ? "drawn" : it.label }])]));
    const stops = found.filter((row) => !isDrawn(row.key) || row === it || (row.key.endsWith(`.${START}`) && !isDrawn(it.key)));
    if (stops.length > 1 && under === undefined) {
      head.append(...([[-1, "back"], [1, "chev"]] as const).map(([by, face]) => {
        const to = stops[(stops.indexOf(it) + by + stops.length) % stops.length]!;
        const b = el("button", "focus-back", icon(face));
        b.type = "button";
        b.title = b.ariaLabel = to.label;
        b.addEventListener("click", () => go(focus, name, to.key));
        return b;
      }));
    }
    const taken = takenFrom(it.key);
    if (taken !== undefined && !taken.own) return void body.replaceChildren(whose(taken), ...takenPage(taken));
    if (isDrawn(it.key) && picked === undefined) return void body.replaceChildren(drawingOf(splitKey(it.key)[0]));
    const [mover] = links().has(it.key) ? links().tags(it.key) : [];
    // Its number, all that is added to it, and the whole as one line (ui/expression-view.ts).
    const spot = el("span", "");
    it.element.before(spot);
    const written = hooks.expression?.view(heldBy(it.key), it.element, links(), picking, measures.get(it.key));
    if (written !== undefined) lively = written.now;
    const alone = el("div", "value-alone", written?.element ?? it.element, ...(written?.under ?? []), ...unsaid([it.key]), ...letGo(view, it.key), ...takingAway(it.key));
    // A motion's settings unfolded need the page to themselves.
    const staying = held?.key === it.key && written?.element.querySelector(".fx-open") == null ? held : undefined;
    if (picked === it.key) {
      const pair = under !== undefined ? [[under.rows.h, "hue"], [under.rows.l, "lightness"], [under.rows.c, "vivid"]] as const : drawnRow ? together(it).map((row) => [row, row.label] as const) : [];
      if (pair.length > 1) which = whichOf(pair, it.key);
    }
    if (mover !== undefined && written?.pictured !== true && staying === undefined) {
      const trace = valueTrace(it, mover.colour);
      following.set(it.key, trace.now);
      alone.append(trace.element);
    }
    // At the drawer's usual height a plain number is set under the others, each a touch away; one that something moves, or that is a formula, has the room to itself.
    // A pictured one: its picture large, beside its numbers.
    const its = (staying === undefined ? (drawnRow || rich) && picked === undefined && written?.plain !== false : staying.pictured) ? together(it) : [];
    const large = its.length === 0 ? undefined : pictureFor(its);
    if (large !== undefined) {
      const [component] = splitKey(it.key);
      const surface = el("div", "picture-large", large.element);
      dragsPicture(surface, large.element, large.take);
      for (const row of its) following.set(row.key, large.now);
      if (mover !== undefined) surface.style.setProperty("--c", mover.colour);
      const parts: HTMLElement[] = its.length < 2 ? [] : its.map((row) => {
        const tile = tileOf(row);
        if (row === it) pressedTile(tile);
        return tile;
      });
      if (large.name === "size" && subjectOf(component).shape !== undefined) parts.push(lockOf(component));
      const back = el("button", "focus-back picture-back", icon("reset"));
      back.type = "button";
      back.title = back.ariaLabel = "Put back";
      back.addEventListener("click", () => {
        for (const { held } of large.parts) if (held.home !== undefined && held.value !== held.home) {
          held.drag(held.home);
          held.drop();
        }
      });
      if (large.parts.some(({ held }) => held.home !== undefined && held.value !== held.home)) surface.append(back);
      // Over the picture, where it is in sight however little of the page is.
      for (const away of alone.querySelectorAll<HTMLElement>(":scope > .look-switch")) {
        away.className = "focus-back picture-away";
        away.title = away.ariaLabel = away.textContent!;
        away.replaceChildren(icon("x"));
        surface.append(away);
      }
      body.replaceChildren(el("div", "picture-open", surface, el("div", "picture-side", ...(parts.length === 0 ? [] : [el("div", "picture-parts", ...parts)]), alone)));
      return;
    }
    if (staying?.tiles === true || (upright.matches && !rich && !bare && !drawnRow && mover === undefined && taken === undefined && under === undefined && found.length > 1 && !isSaid(it.key) && written?.plain !== false)) {
      for (const nav of head.querySelectorAll(":scope > .focus-back")) nav.remove();
      tiled(spot);
      alone.classList.add("under-tiles");
      body.replaceChildren(view, alone);
      return;
    }
    body.replaceChildren(...(taken === undefined ? [] : [whose(taken)]), alone);
  };
  /** Whether `component` is where the plain group chosen is: one copy, laid out by nothing. */
  const isPlain = (component: string): boolean => {
    if (focus.at !== "group") return false;
    const { group, inner = [] } = focus;
    return component === controlName.path(group, inner) && plainGroup(hooks.definition(), { group, inner });
  };
  /** Where `component` is, and how it is turned and scaled: the first section of every level; none for what is only heard. */
  const transform = (component: string, ui: Ui, more: readonly HTMLElement[] = []): HTMLElement[] => {
    const use = hooks.definition().components?.[component];
    if (use === undefined || kindOf(use).heard === true || kindOf(use).nowhere === true) return [];
    const properties = componentProperties(use, hooks.registry);
    const own = linkable(ui, component);
    // Its width and height set a layout's copies farther apart: a plain group has one, so they would do nothing.
    const still: readonly string[] = isPlain(component) ? ["wide", "tall"] : [];
    const shown = (["angle", "scale", "wide", "tall", "x", "y"] as const).filter((key) => properties[key]?.section === "transform" && !still.includes(key));
    // How many times as large, as wide and as tall are all on one track: 1.5 is as far along each.
    const most = Math.max(...shown.filter((key) => key === "scale" || key === "wide" || key === "tall").map((key) => properties[key]!.rest));
    return [folding(el("section", "level-section", ...shown.map((key) => {
      const { rest, label } = properties[key]!;
      return own.row!(key, numberControl({
        label: label ?? key,
        value: rest,
        scale: key === "angle" ? { min: Math.min(-180, rest), max: Math.max(180, rest) } : key === "scale" || key === "wide" || key === "tall" ? { min: 0, max: Math.max(2, 2 * most), loose: true, most: 10 } : placeScale(rest),
        ...(key === "scale" || key === "wide" || key === "tall" ? { track: { key: `level:${component}/times`, value: most } } : {}),
        home: key === "scale" || key === "wide" || key === "tall" ? 1 : 0,
        zero: key === "angle" || key === "x" || key === "y",
        key: `level:${component}.${key}`,
        head: [el("span", "knob-name", label ?? key)],
        set: (value, final) => (final || ui.live ? edit(withProperty(hooks.definition(), `${component}.${key}`, { rest: value }, hooks.registry)) : undefined),
      }));
    }), ...sendsOf(component, own), ...more), "Transform")];
  };
  /** When a shape sends, for others to answer: under All, and wherever it is written. */
  const sendsOf = (component: string, own: Ui): HTMLElement[] => {
    const property = `${component}.${SENDS}`;
    const use = hooks.definition().components![component]!;
    const spec = componentProperties(use, hooks.registry)[SENDS];
    if (spec === undefined || (opened !== ALL && !wanted(property) && use.properties?.[SENDS] === undefined && typeof formulaAt(hooks.definition(), property, hooks.registry)?.written !== "string")) return [];
    return [own.row!(SENDS, numberControl({
      label: SENDS,
      value: spec.rest,
      scale: spec.range!,
      home: 0,
      key: `level:${property}`,
      head: [el("span", "knob-name", SENDS)],
      set: (value, final) => (final || own.live ? edit(withProperty(hooks.definition(), property, { rest: value, range: spec.range! }, hooks.registry)) : undefined),
    }))];
  };
  /** How much of `component` shows over what is beneath it. */
  const opacityOf = (component: string, ui: Ui): HTMLElement[] => {
    const use = hooks.definition().components?.[component];
    const spec = use === undefined ? undefined : componentProperties(use, hooks.registry).opacity;
    if (use === undefined || spec === undefined || componentKind(use, hooks.registry).heard === true) return [];
    return [linkable(ui, component).row!("opacity", numberControl({
      label: "opacity",
      value: spec.rest,
      scale: { min: 0, max: 1 },
      home: 1,
      key: `level:${component}.opacity`,
      head: [el("span", "knob-name", "opacity")],
      set: (value, final) => (final || ui.live ? edit(withProperty(hooks.definition(), `${component}.opacity`, { rest: Math.min(1, Math.max(0, value)), range: { min: 0, max: 1 } }, hooks.registry)) : undefined),
    }))];
  };
  /** The line drawn along a group's own path: how thick it is, and once there is one, its colour. */
  const strokeOf = (component: string, ui: Ui, closed: boolean): HTMLElement[] => {
    const use = hooks.definition().components?.[component];
    const by = use === undefined ? undefined : kindOf(use).seenBy;
    if (use === undefined || by === undefined || !by.every((key) => use.knobs?.[key] !== undefined)) return [];
    const properties = componentProperties(use, hooks.registry);
    const own = linkable(ui, component);
    return Object.entries(kindOf(use).properties).filter(([key, spec]) => (spec.spare !== true || key === START || key === END || opened === ALL || wanted(`${component}.${key}`)) && (spec.with === undefined || properties[spec.with]!.rest > 0 || wantsPart(spec.with)) && (closed || !(key === "fillAmount" || spec.with === "fillAmount"))).map(([key, kind]) => {
      const spec = properties[key]!;
      const scale = spec.range ?? (key.endsWith(".h") ? { min: 0, max: 360 } : { min: 0, max: 1 });
      return own.row!(key, numberControl({
        label: propertyLabel(key, spec, kindOf(use).colourLabels ?? {}),
        value: spec.rest,
        scale,
        home: kind.rest,
        key: `level:${component}.${key}`,
        head: [el("span", "knob-name", propertyLabel(key, spec, kindOf(use).colourLabels ?? {}))],
        set: (value, final) => (final || ui.live ? edit(withProperty(hooks.definition(), `${component}.${key}`, { rest: value }, hooks.registry)) : undefined),
      }));
    });
  };
  /** A value a group hands down, as its rows are named: "fill colour hue", "stroke width". */
  const handedLabel = (key: string, spec: { readonly label?: string }): string => propertyLabel(key, spec, { fill: "fill colour", stroke: "stroke colour", shadow: "shadow colour" });
  /** Those of `keys` a person takes for one value: a colour's three are the colour. */
  const handedParts = (keys: readonly string[]): { readonly label: string; readonly keys: string[] }[] => {
    const out = new Map<string, string[]>();
    for (const key of keys) {
      const colour = /^(.+)\.[lch]$/.exec(key)?.[1];
      const label = colour !== undefined ? `${colour} colour` : Object.values(hooks.registry.components ?? {}).map(({ properties }) => properties[key]?.label).find((it) => it !== undefined) ?? key;
      out.set(label, [...(out.get(label) ?? []), key]);
    }
    return [...out].map(([label, its]) => ({ label, keys: its }));
  };
  /** What a group says for all in it (its fill, its stroke, its shadow): nothing until one is set, and each a touch away from saying nothing again. */
  const handsOf = (group: string, inner: readonly string[], level: Arrangement, component: string, ui: Ui): HTMLElement[] => {
    const use = hooks.definition().components?.[component];
    if (use === undefined) return [];
    const properties = Object.entries(componentProperties(use, hooks.registry)).filter(([key]) => key.startsWith(HANDED));
    if (properties.length === 0) return [];
    const said = Object.keys(level.hands ?? {});
    const all = Object.fromEntries(properties);
    const own = linkable(ui, component);
    const rows = properties.filter(([, spec]) => spec.with === undefined || (all[spec.with]?.rest ?? 0) > 0 || wantsPart(spec.with.slice(HANDED.length))).map(([key, spec]) => {
      const label = handedLabel(key.slice(HANDED.length), spec);
      const row = own.row!(key, numberControl({
        label,
        value: spec.rest,
        scale: spec.range ?? (spec.type === "angle" ? { min: 0, max: 360 } : { min: 0, max: 1 }),
        home: spec.rest,
        key: `level:${component}.${key}`,
        head: [el("span", "knob-name", label)],
        set: (value, final) => (final || ui.live ? edit(withProperty(hooks.definition(), `${component}.${key}`, { rest: value }, hooks.registry)) : undefined),
      }));
      row.classList.toggle("unsaid-row", !said.includes(key.slice(HANDED.length)));
      return row;
    });
    const chips = handedParts(said).map(({ label, keys }) => {
      const drop = chip(`Clear ${label}`, `Stop setting ${label} for the group`, () => {
        const { hands = {}, ...rest } = level;
        const left = Object.entries(hands).filter(([key]) => !keys.includes(key));
        void setLevel(group, inner, { ...rest, ...(left.length === 0 ? {} : { hands: Object.fromEntries(left) }) } as ArrangementRoot);
      }, "small");
      drop.append(icon("reset"));
      drop.dataset.of = keys[0]!.replace(/\.[lch]$/, "");
      return drop;
    });
    return [...(chips.length === 0 ? [] : [el("div", "focus-chips instance-own hands-said scroll-x", ...chips)]), ...rows];
  };
  /** Of a shape in a group that says something: a chip for each value it has its own of, to take the group's instead. */
  const ownOver = (held: EntryUse | ShapeMade, handed: Handed, set: (next: Made) => string | undefined, from: string): HTMLElement[] => {
    const own = takenHere(held, handed, hooks.registry)?.own ?? [];
    if (own.length === 0) return [];
    return [el("div", "focus-chips instance-own hands-said scroll-x", ...handedParts(own).map(({ label, keys }) => {
      const back = chip(`Use group's ${label}`, `Take ${label} from ${from}`, () => void set(unchosenFor(held, keys)), "small");
      back.append(icon("reset"));
      back.dataset.of = keys[0]!.replace(/\.[lch]$/, "");
      return back;
    }))];
  };
  /** Whether how `component` blends can be chosen: it is seen, by itself or in what it holds. */
  const blends = (component: string): boolean => {
    const use = hooks.definition().components?.[component];
    return use !== undefined && componentProperties(use, hooks.registry).opacity !== undefined && componentKind(use, hooks.registry).heard !== true;
  };
  /** Its blend modes, each in small. */
  const blendChoices = (component: string): HTMLElement => {
    const definition = hooks.definition();
    const use = definition.components![component]!;
    const holds = use.kind === "path" || Object.values(definition.components!).some((other) => other.parent === component);
    const kind = use.of === undefined ? componentKind(use, hooks.registry) : hooks.registry.components![use.of]!;
    const now = blendOf(definition, component, hooks.registry);
    const { element: strip, choices } = blendStrip(now, kind.light === true && !holds ? "add" : "normal", holds, (blend) => {
      edit(withBlend(hooks.definition(), component, blend, hooks.registry), blend === undefined ? undefined : `${partLabel(definition, component)}: ${BLENDS[blend]?.label ?? "Pass through"}`, hooks.definition());
    });
    strips = choices.map(({ blend, canvas }) => ({ canvas, definition: () => withBlend(definition, component, blend, hooks.registry) }));
    return strip;
  };
  /** Whose voice the level is about: a voice's own, that of a shape or a group, or the whole entity's; undefined where it has none (a copy, a hum that is not played). */
  const voiceAt = (definition: EntityDefinition): { readonly on?: string; readonly voice?: string } | undefined => {
    if (focus.at === "none") return {};
    if (focus.at === "group") return { on: wayOf(focus.group, focus.inner ?? []) };
    if (focus.at === "held") {
      // A slot nothing fills, or some of the copies, has none of its own.
      const held = focus.over === undefined ? madeAt(definition.arrangements![focus.group]!, [...(focus.inner ?? []), focus.key]) : undefined;
      return held === undefined || isHole(held) ? undefined : { on: wayOf(focus.group, focus.inner ?? [], focus.key) };
    }
    if (focus.at !== "part") return undefined;
    const use = definition.components?.[focus.component];
    if (use === undefined || use.made !== undefined || focus.own === true) return undefined;
    if (use.plays !== undefined) return { voice: focus.component };
    return kindOf(use).heard === true ? undefined : { on: focus.component };
  };
  let voiceShown: VoiceShown | undefined;
  /** The component whose line is shown drawing itself, and which of its two pictures the scene holds it in. */
  let lineShown: string | undefined;
  let linePose: Pose = "rest";
  let lineLast: string | undefined;
  /** From this many pixels, a drawer beside the scene has room for all a voice has. */
  const TALL = 350;
  /** A voice's view, at the part of it gone into, a level of its own. */
  const voiceView = ({ on, voice }: { readonly on?: string; readonly voice?: string }): HTMLElement => {
    // Where there is no voice, there is only a sound to choose.
    if (voice === undefined && voiceOn(hooks.definition(), on) === undefined) valued = undefined;
    voiceShown = hooks.voice(on, voice, {
      open: valued,
      go: (part) => go(focus, VOICE, part),
      room: () => (upright.matches ? (rich ? "high" : bare ? "low" : "mid") : body.clientHeight >= TALL ? "high" : "mid"),
    });
    return voiceShown.element;
  };
  /** The look (or the sound) of a shape of the entity's own: its kind's properties, in order, the rare ones only under All. */
  /** The values of `component` its Shape and Appearance show (its Sound, heard), as a person sees them: a width and a height in pixels. */
  const valuesShown = (component: string, measuring: Pick<Measuring, "free" | "fitted" | "edge" | "sized">): MeasuredRow[] => {
    const use = hooks.definition().components![component]!;
    const kind = componentKind(use, hooks.registry);
    const properties = componentProperties(use, hooks.registry);
    // What only goes with another (a stroke's colour) shows once that one does something, or may.
    const idle = (other: string | undefined) => other !== undefined && !(properties[other]!.rest > 0) && !wantsPart(other) && !wanted(`${component}.${other}`);
    const still = idleIn(hooks.definition(), component);
    const shown = Object.entries(properties).filter(([key, spec]) => !Object.hasOwn(hooks.registry.place ?? {}, key) && !still.has(key) && key !== SENDS && spec.inner !== true && (spec.spare !== true || key === START || key === END || opened === ALL || wanted(`${component}.${key}`)) && ((spec.advanced !== true && !idle(spec.with)) || opened === ALL || wanted(`${component}.${key}`)));
    return measuredRows(shown.map(([key, spec]): MeasuredRow => ({
      key, label: propertyLabel(key, spec, kind.colourLabels ?? {}), base: spec.rest, rest: kind.properties[key]?.rest ?? spec.rest,
      range: spec.range ?? (spec.type === "angle" ? { min: 0, max: 360 } : { min: Math.min(0, spec.rest), max: Math.max(1, 2 * spec.rest) }),
      ...(spec.range === undefined && spec.type !== "angle" ? { loose: true } : {}),
    })), { ...measuring, kind });
  };
  const looks = (component: string, ui: Ui, more: readonly HTMLElement[] = []): HTMLElement[] => {
    const use = hooks.definition().components![component]!;
    const kind = componentKind(use, hooks.registry);
    const own = linkable(ui, component);
    const properties = componentProperties(use, hooks.registry);
    const rows = valuesShown(component, own.measuring!);
    const sides = sidesTrack(rows, `level:${component}`);
    return (kind.heard === true ? (...rows: Node[]) => [section("Sound", ...rows)] : looked)(...rows.map((row) => {
      const { key, label } = row;
      const sets = row.sets ?? key;
      const spec = properties[sets]!;
      const { to, from } = shownAs(row);
      own.measured?.(key, row.measure, label);
      return withLock(row, own.row!(key, numberControl({
        label,
        value: to(spec.rest),
        ...(row.measure !== undefined && sides !== undefined ? sides : { scale: rowScale({ ...row, whole: spec.whole === true }, spec.rest) }),
        home: to(row.rest),
        key: `level:${component}.${key}`,
        ...(spec.choices === undefined ? {} : { choices: spec.choices }),
        head: [el("span", "knob-name", label)],
        set: (shown) => {
          const value = from(shown);
          return edit(withProperty(hooks.definition(), `${component}.${sets}`, { rest: value, ...(spec.range === undefined ? {} : { range: { min: Math.min(spec.range.min, value), max: Math.max(spec.range.max, value) } }) }, hooks.registry));
        },
      })), own);
    }), ...more);
  };
  /**
   * What a shape is and how it shows, as two sections named as design tools
   * name them (Shape and Appearance, beside Transform; the owner, step 257):
   * each row goes by its property's own section, and what is no property stays
   * with the shape.
   */
  const looked = (...content: Node[]): HTMLElement[] => {
    const shows: HTMLElement[] = [];
    const sectionOf = (property: string | undefined) => {
      const dot = property?.indexOf(".") ?? -1;
      const use = dot < 0 ? undefined : hooks.definition().components?.[property!.slice(0, dot)];
      return use === undefined ? undefined : componentProperties(use, hooks.registry)[property!.slice(dot + 1)]?.section;
    };
    for (const node of content) {
      if (!(node instanceof HTMLElement)) continue;
      for (const row of node.matches(".linked-row") ? [node] : [...node.querySelectorAll<HTMLElement>(".linked-row[data-property]")]) {
        if (sectionOf(row.dataset.property) === "appearance") shows.push(row);
      }
    }
    for (const row of shows) row.remove();
    const shape = content.filter((node) => !shows.includes(node as HTMLElement) && (!(node instanceof HTMLElement) || node.childElementCount > 0));
    return [...(shape.length === 0 ? [] : [section("Shape", ...shape)]), ...(shows.length === 0 ? [] : [section("Appearance", ...shows)])];
  };
  /** How many copies: fixed, so it cannot be linked. */
  const countRow = (group: string, inner: readonly string[], level: Arrangement, ui: Ui): HTMLElement => {
    const count = typeof level.count === "number" ? level.count : 12;
    return numberControl({
      label: "how many",
      value: count,
      scale: counted({ min: 1, max: Math.min(ARRANGEMENT_BUDGET, Math.max(64, count * 4)), loose: true, most: ARRANGEMENT_BUDGET }, true),
      key: `focus-count:${group}/${inner.join("/")}`,
      head: [el("span", "knob-name", "how many")],
      set: (value, final) => (final || ui.live ? setLevel(group, inner, { ...level, count: Math.max(1, Math.round(value)) } as ArrangementRoot) : undefined),
    }).element;
  };
  /** How an emitter throws: by itself, at each tap or whenever a formula comes on, and how many a second, how long each lives and how fast time goes for them. */
  const emitRows = (group: string, inner: readonly string[], component: string, level: Arrangement, ui: Ui): HTMLElement[] => {
    const { emits } = level;
    if (emits === undefined) return [];
    const at = `${group}/${inner.join("/")}`;
    // By itself, at each tap, or whenever a formula comes on: that one is a value of its own, under it.
    const now = emits.on === undefined ? "steadily" : emits.on === "tap" ? "each tap" : "when";
    const when = el("div", "slot-choice", el("span", "knob-name", "throws"), ...([["steadily", undefined], ["each tap", "tap"], ["when", "hold"]] as const).map(([name, on]) => {
      const b = el("button", `focus-pattern${name === now ? " on" : ""}`, name);
      b.type = "button";
      b.setAttribute("aria-label", `throws: ${name}`);
      b.setAttribute("aria-pressed", String(name === now));
      b.addEventListener("click", () => {
        if (name === now) return;
        const { on: _on, rate, ...rest } = emits;
        setLevel(group, inner, { ...level, emits: on === undefined ? rest : { ...rest, ...(emits.on === undefined || rate === undefined ? {} : { rate }), on } } as ArrangementRoot);
      });
      return b;
    }));
    const use = hooks.definition().components?.[component];
    const specs = use === undefined ? {} : componentProperties(use, hooks.registry);
    const rows = (now === "when" ? ["on", "rate", "life", "pace"] as const : ["rate", "life", "pace"] as const).flatMap((key) => {
      const written = emits[key];
      if (typeof written === "string") return [asValue(linkable(ui, component), key, formulaField(key === "on" ? "when" : key, written, (formula) => setLevel(group, inner, { ...level, emits: { ...emits, [key]: formula } } as ArrangementRoot)))];
      const spec = specs[key];
      if (spec === undefined) return [];
      const { min, max } = spec.range!;
      return [linkable(ui, component).row!(key, numberControl({
        label: key === "on" ? "when" : key,
        value: spec.rest,
        scale: { min, max },
        ...(key === "pace" ? { home: 1 } : {}),
        key: `focus-${key}:${at}`,
        head: [el("span", "knob-name", key === "on" ? "when" : key)],
        set: (value, final) => (final || ui.live ? edit(withProperty(hooks.definition(), `${component}.${key}`, { rest: +value.toFixed(2) }, hooks.registry)) : undefined),
      }))];
    });
    return [when, ...rows];
  };
  /** How a path's copies take turns at what they hold: a chip a rule. */
  const rules = (group: string, inner: readonly string[], level: Arrangement): HTMLElement[] => {
    // One thing on every copy: there is nothing to take turns at.
    if (ruleOf(level) === "all" && Object.keys(level.each).length < 2) return [];
    // Of one copy there is nothing to share out: the rules stay, dimmed, so how many does not move as it is changed.
    const alone = level.count === 1;
    const offered = alone ? rulesFor({ ...level, count: 2 }) : rulesFor(level);
    if (offered.length === 0) return [];
    const now = ruleOf(level);
    return [el("div", "focus-patterns slot-rules", ...offered.map((rule) => {
      const b = el("button", `focus-pattern${rule === now ? " on" : ""}`, rule);
      b.type = "button";
      b.setAttribute("aria-pressed", String(rule === now));
      b.disabled = alone;
      b.addEventListener("click", () => {
        if (rule !== now) setLevel(group, inner, withRule(level, rule) as ArrangementRoot);
      });
      return b;
    }))];
  };
  /** The layouts what is here may have, the one it has lit; none takes one thing back to itself. */
  const layouts = (group: string, inner: readonly string[], level: ArrangementRoot): HTMLElement => {
    const from = hooks.definition();
    const said = inner.at(-1) ?? group;
    if (!isArrangement(level)) return layoutTiles(hooks.registry, undefined, (name) => {
      if (edit(laidOut(from, group, inner, name!, hooks.registry), `${said} laid out`, from) === undefined) go({ at: "group", group, inner }, LAYOUT);
    });
    const now = (level.steps ?? []).find((step) => isEntryUse(step) && entryOf(step.use, hooks.registry).group === "place") as EntryUse | undefined;
    const curve = isCurve(level, hooks.registry);
    const byHand = now === undefined ? placedByFormula(level.steps) : undefined;
    const wanted = (entry: LibraryEntry) => (curve ? entry.line !== undefined : entry.needs === undefined || (entry.needs === "emits" && level.emits !== undefined));
    const row = layoutTiles(hooks.registry, now?.use, (name) => {
      if (name !== undefined) {
        // A group is one of what it holds: laid out, there are more of it.
        const more = now === undefined && level.count === 1 ? { ...level, count: 12 } : level;
        return void setLevel(group, inner, laidOutBy(more, name, hooks.registry) as ArrangementRoot, `laid out by ${entryLabel(name, hooks.registry)}`);
      }
      const only = heldAlone(level);
      if (only === undefined) return void setLevel(group, inner, unplaced(level, hooks.registry) as ArrangementRoot, `${said} by itself`);
      if (edit(notLaidOut(from, group, inner, hooks.registry), `${said} by itself`, from) !== undefined) return;
      // A shape in a group is a level of another kind than the layout it was in.
      if (inner.length > 0 && !isLevel(only.made)) go({ at: "held", group, inner: inner.slice(0, -1), key: inner.at(-1)! }, LAYOUT);
      else go({ at: "group", group, inner }, LAYOUT);
    }, { none: heldAlone(level) !== undefined || (!curve && level.emits === undefined && ruleOf(level) === "all"), only: wanted, ...(byHand === undefined ? {} : { written: () => go({ at: "step", group, inner, step: byHand }) }) });
    requestAnimationFrame(() => {
      const on = row.querySelector<HTMLElement>(".on");
      if (on !== null) revealAcross(row, on);
    });
    return row;
  };
  /** The numbers of the line copies are laid along, and its points where it has its own. */
  const lineRows = (group: string, inner: readonly string[], level: Arrangement, line: EntryUse, component: string, controls: Ui, keep: (next: ArrangementRoot) => string | undefined): HTMLElement[] => {
    const steps = level.steps ?? [];
    const set = (use: EntryUse) => keep({ ...level, steps: steps.map((s) => (s === line ? use : s)) } as ArrangementRoot);
    const its = entryOf(line.use, hooks.registry).knobs ?? {};
    const key = stepKeys(steps)[steps.indexOf(line)]!;
    const points = hasPoints(line, hooks.registry);
    const drawn = points ? pointsOf(line, hooks.registry).length : 0;
    const without = [
      // The points of the group's own are on the scene; a nested one's, on every copy, are numbers.
      ...(points ? ["meets", "points", ...Object.keys(its).filter((name) => its[name]!.point !== undefined && (inner.length === 0 || its[name]!.point! > drawn))] : []),
      // Where the first of them sits is what the offset says: there only where it was set, or something moves it.
      ...Object.keys(its).filter((name) => its[name]!.wraps === true && (line.knobs?.[name] ?? its[name]!.default) === its[name]!.default && links().tags(`${component}.${key}.${name}`).length === 0),
    ];
    const rows = [knobRows(line, linkable(controls, component, `${key}.`), (knobs) => set({ ...line, knobs }), `focus:${group}/${inner.join("/")}/${steps.indexOf(line)}`, without)];
    if (!points) return rows;
    const meets = Number(line.knobs?.meets ?? its.meets!.default) === 1;
    rows.push(el("div", "slot-choice", el("span", "knob-name", its.meets!.label!), ...([["off", 0], ["on", 1]] as const).map(([name, value]) => {
      const b = el("button", `focus-pattern${(value === 1) === meets ? " on" : ""}`, name);
      b.type = "button";
      b.setAttribute("aria-label", `${its.meets!.label}: ${name}`);
      b.setAttribute("aria-pressed", String((value === 1) === meets));
      b.addEventListener("click", () => ((value === 1) === meets ? undefined : set({ ...line, knobs: { ...line.knobs, meets: value } })));
      return b;
    })));
    if (point !== undefined && inner.length === 0 && point <= drawn && drawn > 2) rows.push(el("div", "focus-tools", chip("Remove point", `Remove point ${point}`, () => {
      const gone = point!;
      point = undefined;
      set(withoutPoint(line, gone, hooks.registry));
    }, "small")));
    return rows;
  };
  /** Which way each copy faces: as it was drawn, away from the middle, or the way its line goes there. */
  const facing = (level: Arrangement, line: EntryUse | undefined, keep: (next: ArrangementRoot) => void): HTMLElement[] => {
    if (givesRooms(level, hooks.registry) || level.emits !== undefined) return [];
    const steps = level.steps ?? [];
    const turns = (step: Step) => isEntryUse(step) && (step.use === FACING.outward || step.use === FACING.along);
    const now = steps.find((step) => turns(step) && step.off !== true) as EntryUse | undefined;
    const ways = Object.entries(FACING).filter(([way]) => way !== "along" || line !== undefined);
    return [el("div", "slot-choice", el("span", "knob-name", "facing"), ...ways.map(([way, use]) => {
      const b = el("button", `focus-pattern${use === now?.use ? " on" : ""}`, way);
      b.type = "button";
      b.setAttribute("aria-label", `facing: ${way}`);
      b.setAttribute("aria-pressed", String(use === now?.use));
      b.addEventListener("click", () => {
        if (use === now?.use) return;
        const others = steps.filter((step) => !turns(step));
        // As soon as they are placed, before what turns them further.
        const at = others.findIndex((step) => isEntryUse(step) && entryOf(step.use, hooks.registry).group === "place") + 1;
        keep({ ...level, steps: use === undefined ? others : [...others.slice(0, at), { use }, ...others.slice(at)] } as ArrangementRoot);
      });
      return b;
    }))];
  };
  /** How what is at `keys` takes the room it is in: fitted, filling it or at its own size; how much of it, where in it, and how much its copies grow. */
  /** The thing held the focus is on: its group, and the names down to it. */
  const keysOf = (at: Focus): { readonly group: string; readonly keys: readonly string[] } | undefined =>
    at.at === "group" ? { group: at.group, keys: at.inner ?? [] } : at.at === "held" && at.over === undefined ? { group: at.group, keys: [...(at.inner ?? []), at.key] } : undefined;
  /** The copy whose values are shown in the Values view, of the component there: every one's, if none. */
  let copyShown: { readonly at: string; readonly i: number } | undefined;
  const shownCopy = (at: string): number | undefined => (copyShown?.at === at ? copyShown.i : undefined);
  const copiesHolding = (group: string, inner: readonly string[]): readonly Scope[] => (inner.length === 0 ? [] : (slotsOf(rootOf(group)!, hooks.registry, inner.slice(0, -1)).copies ?? []).map(({ scope }) => scope));
  /**
   * The values the component `use` reads: of every copy, or of one of them alone, each with whose it is, the
   * component's, what it is used in's, or that copy's; and a way back to the one it is in place of.
   */
  const takenView = (group: string, inner: readonly string[], use: EntryUse): HTMLElement[] => {
    const entry = hooks.registry.entries![use.use]!;
    const knobs = Object.entries(entry.knobs ?? {});
    if (knobs.length === 0) return [];
    const at = `${group}/${inner.join("/")}`;
    const copies = copiesHolding(group, inner);
    const i = copies.some((scope) => scope.i === shownCopy(at)) ? shownCopy(at) : undefined;
    const put = (next: EntryUse) => setLevel(group, inner, next as ArrangementRoot);
    const over = use.over ?? [];
    const alone = over.findIndex((one) => one.where === `i == ${i}` && one.off !== true && one.weighted !== true);
    const withOver = (next: readonly Override[]): EntryUse => {
      const { over: _over, ...rest } = use;
      return next.length === 0 ? rest : { ...rest, over: next };
    };
    const without = (all: Readonly<Record<string, Formula>>, knob: string) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== knob));
    const write = (knob: string, value: Formula | undefined) => {
      if (i === undefined) {
        const { knobs: said = {}, ...rest } = use;
        const next = value === undefined ? without(said, knob) : { ...said, [knob]: value };
        return put(Object.keys(next).length === 0 ? rest : { ...rest, knobs: next });
      }
      if (alone < 0) return value === undefined ? undefined : put(withOver([...over, { name: `copy ${i + 1}`, where: `i == ${i}`, set: { [knob]: value } }]));
      const set = value === undefined ? without(over[alone]!.set, knob) : { ...over[alone]!.set, [knob]: value };
      return put(withOver(Object.keys(set).length === 0 ? over.filter((_, k) => k !== alone) : over.map((one, k) => (k === alone ? { ...one, set } : one))));
    };
    const body: HTMLElement[] = [];
    if (copies.length > 1 && copies.length <= 48) {
      const pick = el("div", "focus-chips taken-copies scroll-x");
      const one = (label: string, aria: string, which: number | undefined, own: boolean) => {
        const it = chip(label, aria, () => {
          copyShown = which === undefined ? undefined : { at, i: which };
          draw();
          hooks.moved(focus);
        }, `${i === which ? "on" : ""}${own ? " own" : ""}`);
        it.setAttribute("aria-pressed", String(i === which));
        pick.append(it);
      };
      one("All", "Every copy", undefined, false);
      for (const scope of copies) one(String(scope.i! + 1), `Copy ${scope.i! + 1}`, scope.i, Object.values(valuesTaken(use, scope, hooks.registry)).some(({ from }) => from === "copy"));
      body.push(pick);
    }
    const now = valuesTaken(use, copies.find((scope) => scope.i === i) ?? copies[0] ?? {}, hooks.registry);
    const name = madeName(use, hooks.registry, use.use);
    for (const [knob, spec] of knobs) {
      const { value, from } = now[knob]!;
      const label = spec.label ?? knob;
      // Whose it is: one of its own here can be put back.
      const mine = i === undefined ? use.knobs?.[knob] !== undefined : from === "copy";
      const whose = el("span", `taken-from${mine ? " mine" : ""}`, from === "copy" ? `copy ${i! + 1}` : from === "use" ? (inner.length === 0 ? "set here" : "from the layout") : `from ${name}`);
      const tools: HTMLElement[] = [el("span", "taken-name", label), whose];
      if (mine) {
        const back = el("button", "taken-back", icon("reset"));
        back.type = "button";
        back.title = back.ariaLabel = i === undefined ? `Put back ${name}'s ${label}` : `Put back the ${label} copy ${i + 1} is given`;
        back.addEventListener("click", () => void write(knob, undefined));
        tools.push(back);
      }
      const said = use.knobs?.[knob];
      const row = i === undefined && typeof said === "string"
        ? formulaField(label, said, (formula) => write(knob, formula))
        : numberControl({
          label: `${label}${i === undefined ? "" : `, copy ${i + 1}`}`,
          value,
          scale: counted({ min: spec.min, max: spec.max }, spec.whole),
          home: spec.default,
          key: `taken:${at}:${knob}:${i ?? "all"}`,
          head: [el("span", "knob-name", label)],
          // Typed past its ends it is held at them: what the component does is made for those (a flicker of 0 seconds is no number).
          set: (next, final) => (final ? write(knob, Math.min(spec.max, Math.max(spec.min, spec.whole === true ? Math.round(next) : +next.toFixed(3)))) : undefined),
        }).element;
      body.push(el("div", `taken${mine ? " mine" : ""}`, el("div", "taken-tools", ...tools), row));
    }
    return [section(VALUES, ...body)];
  };
  const inSlot = (group: string, keys: readonly string[]): HTMLElement[] => {
    const root = rootOf(group)!;
    const inner = keys.slice(0, -1);
    const parent = inner.length === 0 ? levelOf(root, []) : levelOf(root, inner);
    const made = madeAt(root, keys);
    if (made === undefined || !isLevel(parent) || (isArrangement(parent) && parent.count === 1)) return [];
    const inPath = isArrangement(parent);
    // In a component's slot, what the slot says is how it is placed until it says otherwise.
    const fit: Fit | undefined = made.fit ?? (inPath ? undefined : "fit");
    const put = (next: Partial<Record<"fit" | "share" | "align" | "grow", unknown>>) => {
      const all = { ...made, ...next } as Record<string, unknown>;
      for (const [key, value] of Object.entries(next)) if (value === undefined) delete all[key];
      return setRoot(group, addedAt(root, inner, all as unknown as Made, keys.at(-1)!, keys.at(-1)!), undefined);
    };
    const choice = <T>(label: string, options: readonly (readonly [string, T])[], now: T, set: (value: T) => void) => el("div", "slot-choice", el("span", "knob-name", label), ...options.map(([name, value]) => {
      const b = el("button", `focus-pattern${value === now ? " on" : ""}`, name);
      b.type = "button";
      b.setAttribute("aria-label", `${label}: ${name}`);
      b.setAttribute("aria-pressed", String(value === now));
      b.addEventListener("click", () => set(value));
      return b;
    }));
    const slider = (label: string, value: number, scale: { min: number; max: number }, home: number, set: (value: number) => string | undefined) => numberControl({
      label, value, scale, home, key: `slot:${group}/${keys.join("/")}/${label}`, head: [el("span", "knob-name", label)], set: (next, final) => (final ? set(next) : undefined),
    }).element;
    const rows_: HTMLElement[] = [choice<Fit | undefined>("size", [...(inPath ? [["free", undefined]] as const : []), ["fit", "fit"], ["fill", "fill"], ["own", "own"]], fit, (value) => put({ fit: value }))];
    if (fit !== undefined) {
      const [x, y] = made.align ?? [0, 0];
      if (fit !== "own") rows_.push(slider("share", made.share ?? (fit === "fill" ? 1 : 0.88), { min: 0.05, max: 1 }, fit === "fill" ? 1 : 0.88, (value) => put({ share: +value.toFixed(2) })));
      rows_.push(choice("across", [["left", -1], ["middle", 0], ["right", 1]], x, (value) => put({ align: value === 0 && y === 0 ? undefined : [value, y] })));
      rows_.push(choice("down", [["top", -1], ["middle", 0], ["bottom", 1]], y, (value) => put({ align: value === 0 && x === 0 ? undefined : [x, value] })));
    }
    // A row and a column share their length out among their copies.
    if (inPath && (parent.steps ?? []).some((step) => isEntryUse(step) && step.off !== true && (step.use === "row" || step.use === "column"))) {
      rows_.push(slider("grow", made.grow ?? 1, { min: 0, max: 6 }, 1, (value) => put({ grow: value === 1 ? undefined : +value.toFixed(2) })));
    }
    return [section("Slot", ...rows_)];
  };
  /** The drawer's first row while a view is open: what a component's main and its instances have there stays. */
  const headed = (...nodes: readonly (Node | string)[]) => head.replaceChildren(...nodes, ...head.querySelectorAll(":scope > :is(.part-main, .part-go)"));
  /** The component the group `group` is the main of. */
  const mainIn = (definition: EntityDefinition, group: string, inner: readonly string[] = []): string | undefined => {
    const main = inner.length > 0 ? undefined : definition.arrangements?.[group]?.main;
    return main !== undefined && Object.hasOwn(hooks.registry.entries ?? {}, main) ? main : undefined;
  };
  /** Of an instance: into its component, where it is, and out of being one. Of one open: out of it. Of a main: that it is, and the way back to where it was gone to from. */
  const partChips = (its: string | undefined, group: string, inner: readonly string[]): HTMLElement[] => {
    if (its === undefined) {
      const within = openAt(hooks.definition(), group);
      if (within !== undefined) return coreOf(hooks.definition(), group, within).join("/") === inner.join("/") || within.join("/") === inner.join("/") ? [chip("Done", "Done editing the component", hooks.parts.shut, "small part-go")] : [];
      const main = mainIn(hooks.definition(), group, inner);
      if (main === undefined) return [];
      const from = hooks.parts.from(main);
      const mark = el("span", "part-main", icon("component"));
      mark.role = "img";
      mark.title = mark.ariaLabel = "Main";
      return [mark, ...(from === undefined ? [] : [chip(`‹ ${from.label}`, `Back to ${from.label}`, from.go, "small part-go")])];
    }
    const main = hooks.parts.main(its);
    if (main === undefined) return [];
    const to = chip(main.where === undefined ? "Edit" : `Edit in ${main.where}`, `Edit the component ${labelOfEntry(its)}`, () => hooks.parts.edit(its, group, inner), "small part-go part-edit");
    to.title = to.ariaLabel = `Edit the component ${labelOfEntry(its)}`;
    to.prepend(icon("edit"));
    const off = chip(icon("unlink"), "Make it shapes of the scene's own", () => hooks.parts.detach(group, inner), "small part-go part-off");
    off.title = off.ariaLabel = "Detach";
    return [to, off];
  };
  /** The shape of a component whose values are shown, of an instance of it. */
  let shapeShown: { readonly at: string; readonly shape: string } | undefined;
  /**
   * An instance's values, those of one shape in it at a time: its main's until one is set here, which is then its own
   * (`EntryUse.sets`), with a way back to the main's. `opacity`, how much of the whole instance shows.
   */
  const instanceView = (group: string, inner: readonly string[], use: EntryUse, controls: Ui, opacity: readonly HTMLElement[]): HTMLElement[] => {
    const { registry } = hooks;
    const entry = registry.entries![use.use]!;
    // A voice has no shape and no look: its sound is in its main.
    const mains = entry.knobs !== undefined ? {} : Object.fromEntries(Object.entries(partShapes(entry.makes as Arrangement, registry)).filter(([, shape]) => (shapeOf(shape, registry)?.kind as ComponentKind | undefined)?.heard !== true));
    const names = Object.keys(mains);
    if (names.length === 0) return opacity.length === 0 ? [] : [section("Appearance", ...opacity)];
    const at = `${group}/${inner.join("/")}`;
    const chosen = shapeShown?.at === at && Object.hasOwn(mains, shapeShown.shape) ? shapeShown.shape : names[0]!;
    const { [chosen]: said = {}, ...others } = use.sets ?? {};
    const put = (own: Readonly<Record<string, Formula>>) => {
      const { sets: _sets, ...rest } = use;
      const sets = { ...others, ...(Object.keys(own).length === 0 ? {} : { [chosen]: own }) };
      return setLevel(group, inner, { ...rest, ...(Object.keys(sets).length === 0 ? {} : { sets }) } as ArrangementRoot);
    };
    const made = partShapes(withSets(entry.makes as Arrangement, use.sets, registry), registry)[chosen]!;
    const [was, before] = [heldValues(mains[chosen]!, registry)!, heldValues(made, registry)!];
    // Back at the main's, it follows the main again.
    const change = (values: Readonly<Record<string, Formula>>) => put(Object.fromEntries(Object.entries({ ...said, ...values }).filter(([key, value]) => value !== was[key])));
    const { shape: drawn } = shapeOf(made, registry)!;
    const name = `${[group, ...inner, chosen].join(" › ")} (instance)`;
    const copy = new RegExp(`^${[group, ...inner, ...chosen.split(" › ")].map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(" \\d+ ")}$`);
    standsFor = {
      name,
      use: { kind: drawn.kind, properties: Object.fromEntries(Object.entries(drawn.properties ?? {}).flatMap(([key, value]) => (typeof value === "number" ? [[key, { rest: value }]] : []))) },
      copies: Object.keys(hooks.definition().components ?? {}).filter((it) => copy.test(it)),
      put: change,
    };
    const its = shapeSections(made, {
      registry, live: controls.live, measuring: measuringOf(name), lock: () => lockOf(name), wanted: wantsPart, property: (key) => `${name}.${key}`,
      row: (key, control) => {
        control.element.dataset.property = `${name}.${key}`;
        return control.element;
      },
    }, (next) => change(Object.fromEntries(Object.entries(heldValues(next, registry)!).filter(([key, value]) => value !== before[key]))), `instance:${at}/${chosen}`)!;
    const label = (path: string) => path.split(" › ").at(-1)!;
    const { properties, colourLabels = {} } = shapeOf(made, registry)!.kind;
    const tops = (): HTMLElement[] => {
      const pick = el("div", "focus-chips instance-shapes scroll-x", ...names.map((name) => {
        const it = chip(names.filter((other) => label(other) === label(name)).length > 1 ? name : label(name), name, () => {
          shapeShown = { at, shape: name };
          draw();
        }, `${name === chosen ? "on" : ""}${use.sets?.[name] === undefined ? "" : " own"}`);
        it.setAttribute("aria-pressed", String(name === chosen));
        return it;
      }));
      const own = el("div", "focus-chips instance-own scroll-x", ...Object.keys(said).map((key) => {
        const name = propertyLabel(key, properties[key] ?? registry.place?.[key] ?? {}, colourLabels);
        const back = chip(name, `Back to the main's ${name}`, () => void put(Object.fromEntries(Object.entries(said).filter(([other]) => other !== key))), "small");
        back.append(icon("reset"));
        return back;
      }));
      return [...(names.length > 1 ? [pick] : []), ...(Object.keys(said).length === 0 ? [] : [own])];
    };
    return [...(its.shape.length === 0 ? [] : [section("Shape", ...tops(), ...its.shape)]), section("Appearance", ...tops(), ...its.appearance.slice(0, -1), ...opacity)];
  };
  const labelOfEntry = (key: string): string => hooks.registry.entries?.[key]?.label ?? key;
  /** An instance's row: take its main as it is now, where that has changed since; else into the component. */
  const updating = (its: string, name: string, group: string, inner: readonly string[]): LayerRow["library"] =>
    hooks.parts.standing(its)?.update === true ? { label: "Update", title: `Update ${name} to its main`, run: () => hooks.parts.update(its) }
      : hooks.parts.main(its) === undefined ? undefined : { label: "Edit", title: `Edit the component ${labelOfEntry(its)}`, run: () => hooks.parts.edit(its, group, inner) };
  /** A main's row: put it in the library, once. */
  const sharing = (its: string, name: string): LayerRow["library"] =>
    hooks.parts.standing(its)?.library === false ? { label: "＋ Library", title: `Put ${name} in the library`, run: () => hooks.parts.share(its) } : undefined;
  /** What a component is said to be in the list: the main, or an instance, with how much of it is its own. */
  const partSaid = (made: Made | undefined, main: string | undefined): string | undefined => {
    if (main !== undefined) return "Main";
    const its = partOf(made);
    if (its === undefined || hooks.parts.main(its) === undefined) return undefined;
    const n = Object.values((made as EntryUse).sets ?? {}).flatMap((own) => Object.keys(own)).length;
    return `Instance${n === 0 ? "" : ` · ${n} of its own`}`;
  };
  /** What the bar is on made again beside itself, and that one chosen. */
  const duplicating = (definition: EntityDefinition): CanvasAction[] => {
    const at = layerNow(definition);
    if (at === undefined || !canDuplicate(definition, at, hooks.registry)) return [];
    return [{ name: "Duplicate", icon: "duplicate", run: () => {
      const now = hooks.definition();
      const made = duplicated(now, hooks.racks(), at, hooks.registry)!;
      const refused = hooks.change(made.definition, made.racks);
      status.textContent = refused ?? "";
      if (refused !== undefined) return;
      hooks.announce(`${at.key} duplicated`, now);
      go(focusOf(hooks.definition(), made.at));
    } }];
  };
  /** The same for one that is a place gone to: filling, or putting inside another. */
  const choosingAt = (to: Choice & object, name: string, face: IconName): CanvasAction => ({
    name,
    icon: face,
    on: JSON.stringify(choice) === JSON.stringify(to),
    run: () => {
      if (JSON.stringify(choice) !== JSON.stringify(to)) return go(to);
      choice = undefined;
      draw();
    },
  });
  const kindOf = (use: ComponentUse): ComponentKind => (use.of === undefined ? componentKind(use, hooks.registry) : hooks.registry.components![use.of]!);
  /** Whether what the bar is on is an effect laid in the list, whose own values are its Appearance. */
  const effectIn = (): boolean => (focus.at === "part" ? filters(focus.component) : focus.at === "group" && (focus.inner ?? []).length === 0 && (filters(focus.group) || filters(pathName(focus.group))));
  /** Whether `component` draws nothing and changes what is beneath it. */
  const filters = (component: string, definition = hooks.definition()): boolean => {
    const use = definition.components?.[component];
    return use !== undefined && kindOf(use).filter === true;
  };

  // ---------------------------------------------------------------- the layers

  /** The layer chosen: what the bar is on, or, for one copy, what it is a copy of. */
  const layerNow = (definition: EntityDefinition): LayerAt | undefined => {
    const inPath = (group: string, keys: readonly string[]): LayerAt => (keys.length === 0 ? { key: group } : { in: { group, inner: keys.slice(0, -1) }, key: keys.at(-1)! });
    if (focus.at === "group" || focus.at === "step") return inPath(focus.group, focus.inner ?? []);
    if (focus.at === "held") return inPath(focus.group, [...(focus.inner ?? []), focus.key]);
    if (focus.at !== "part") return undefined;
    const made = definition.components?.[focus.component]?.made;
    if (made === undefined) return { key: focus.component };
    const found = located(definition.arrangements![made]!, made, focus.component);
    return found === undefined ? { key: made } : inPath(made, [...found.inner, ...(found.key === undefined ? [] : [found.key])]);
  };
  /** The place in the bar of a layer. */
  const focusOf = (definition: EntityDefinition, { in: place, key }: LayerAt): Focus => {
    if (place === undefined) return definition.arrangements?.[key] === undefined ? { at: "part", component: key } : { at: "group", group: key };
    const made = madeAt(definition.arrangements![place.group]!, [...place.inner, key]);
    return isLevel(made) ? { at: "group", group: place.group, inner: [...place.inner, key] } : { at: "held", group: place.group, inner: place.inner, key };
  };
  /** An entity itself is chosen, one of several: it blends and fades as one. */
  const wholeEntity = (): boolean => focus.at === "none" && hooks.scene.only() === undefined && hooks.scene.chosen() !== hooks.scene.root();
  /** An edit that leaves another layer chosen, or the same one somewhere else. */
  const put = (made: { readonly definition: EntityDefinition; readonly at: LayerAt }, said: string): string | undefined => {
    const refused = edit(made.definition, said, hooks.definition());
    if (refused === undefined) {
      go(focusOf(hooks.definition(), made.at));
    }
    return refused;
  };
  /** A layer's row in the drawer's list, by where it is. */
  const layerId = ({ in: place, key }: LayerAt): string => JSON.stringify([place?.group ?? "", ...(place?.inner ?? []), key]);
  /** The row the list drawn next has in its band, where it has it: what was just grouped or moved. */
  let landed: string | undefined;
  const landOn = (ids: readonly string[], then: () => void) => {
    for (const id of ids) {
      landed = id;
      then();
      if (listLevel !== undefined && pointedAt.get(listLevel) === id) break;
    }
    queueMicrotask(() => (landed = undefined));
  };
  /** Layers put in a group: that is chosen, where they were. In the drawer it is the row in the band, and what it holds is a touch away. */
  const putGroup = (made: { readonly definition: EntityDefinition; readonly at: LayerAt }, said: string): string | undefined => {
    if (desk.matches) return put(made, said);
    const refused = edit(made.definition, said, hooks.definition());
    if (refused === undefined) landOn([layerId(made.at)], draw);
    return refused;
  };
  /** Layers dragged somewhere, together: what was chosen still is, wherever it went. */
  const moveTo = (ats: readonly LayerAt[], place: Place | undefined, above: number, said: string) => {
    const before = hooks.definition();
    const was = ats.map((at) => levelKey(focusOf(before, at)));
    const mine = was.indexOf(levelKey(focus));
    const all = several !== undefined;
    const moved = movedAll(before, ats, place, above, hooks.registry);
    if (edit(moved.definition, said, before) !== undefined) return;
    if (!desk.matches) {
      // The row that moved, or the group it went in.
      const into: LayerAt | undefined = place === undefined ? undefined : place.inner.length === 0 ? { key: place.group } : { in: { group: place.group, inner: place.inner.slice(0, -1) }, key: place.inner.at(-1)! };
      return landOn([layerId(moved.ats[0]!), ...(into === undefined ? [] : [layerId(into)])], draw);
    }
    if (mine < 0) return draw();
    const definition = hooks.definition();
    go(focusOf(definition, moved.ats[mine]!), opened, valued);
    if (!all || ats.length < 2) return;
    const entity = hooks.scene.down(hooks.scene.chosen()).at(-1)?.name ?? hooks.scene.chosen();
    several = { at: treeHere, keys: new Set(moved.ats.map((at) => placeKey(definition, entity, focusOf(definition, at)))) };
    draw();
  };
  /** What is let go of over a layout's own row: into its one slot, or it opens to show which. */
  const slotsOver = (at: Place, made: Arrangement | EntryUse): Partial<LayerRow> => {
    const keys = isEntryUse(made) ? slotsOfEntry(made.use, hooks.registry).map(slotKey) : Object.entries(made.each).flatMap(([key, held]) => (isHole(held) ? [key] : []));
    if (keys.length === 1) return { within: inSlotAt(at, keys[0]) };
    if (keys.length > 1) return { slots: true };
    return isArrangement(made) && Object.keys(made.each).length === 0 && !isCurve(made, hooks.registry) ? { within: inSlotAt(at) } : {};
  };
  /** How a thing sits in the slot `key` of the path at `inner`, or on each of its copies. */
  const fitIn = (root: ArrangementRoot, inner: readonly string[], key: string | undefined): ((made: Made) => Made) => {
    const level = levelOf(root, inner) as Arrangement | EntryUse;
    const slotted = !isArrangement(level) || givesRooms(level, hooks.registry) || (key !== undefined && level.each[key]?.fit !== undefined);
    // What fills it sized to its copies (`fitted`): how far apart they are.
    const room = roomIn(root, hooks.registry, inner);
    // In a room of its own it fits that, again as the room changes; so does a component, wherever it goes.
    return (made) => (made.fit !== undefined && slotted ? made : slotted || partOf(made) !== undefined ? inRoom(made, level, hooks.registry) : fitted(isArrangement(made) ? plainly(made) : made, room, hooks.registry));
  };
  /** A layer of the scene let go of over a slot: it fills it. */
  const slotWith = (at: LayerAt, place: Place, key: string | undefined, label: string) => {
    const before = hooks.definition();
    const root = before.arrangements![place.group]!;
    const was = levelKey(focusOf(before, at));
    const put = putInSlot(before, at, place, key, fitIn(root, place.inner, key), hooks.registry);
    const into = key === undefined ? saidOf(place.inner.at(-1) ?? place.group) : slotLabel(levelOf(root, place.inner) as Made, key);
    if (edit(put.definition, `${label} in ${into}`, before) !== undefined) return;
    if (desk.matches) return was === levelKey(focus) ? go(focusOf(hooks.definition(), put.at), opened, valued) : draw();
    landOn([layerId(put.at), layerId(place.inner.length === 0 ? { key: place.group } : { in: { group: place.group, inner: place.inner.slice(0, -1) }, key: place.inner.at(-1)! })], draw);
  };
  /** Take what a group's copies hold off them, its mask with it. */
  const takeOff = ({ in: place, key }: LayerAt): string | undefined => {
    const now = hooks.definition();
    const from = beforeGone(now, { in: place, key }, hooks.registry);
    return edit(withArrangement(from, place!.group, takenOffAt(from.arrangements![place!.group]!, place!.inner, key, hooks.registry)), `${slotName(key) ?? key} taken off`, now);
  };
  /** A mask's one setting: whether what it cuts shows inside it or outside. */
  const edgeOf = (definition: EntityDefinition, at: LayerAt): HTMLElement[] => {
    const of = maskedBy(definition, at, hooks.registry);
    if (of === undefined) return [];
    const outside = layerLook(definition, componentOf(definition, of, hooks.registry), "clip", hooks.registry) === "outside";
    const b = chip("Outside", "Show what it cuts outside it", () => void edit(withClip(hooks.definition(), of, outside ? "inside" : "outside", hooks.registry), outside ? "shown inside" : "shown outside", hooks.definition()), outside ? "small on" : "small");
    b.setAttribute("aria-pressed", String(outside));
    return [b];
  };
  /** Whether what the bar is on is a layer: a shape or a group, not one copy, a step or some of the copies; and which. */
  const layerHere = (definition: EntityDefinition): LayerAt | undefined =>
    focus.at === "step" || (focus.at === "held" && focus.over !== undefined) || (focus.at === "part" && definition.components?.[focus.component]?.made !== undefined) ? undefined : layerNow(definition);
  /** How what is chosen is laid on what is beneath it, over what it holds, and what is done to it as a layer. */
  const laidOn = (definition: EntityDefinition): HTMLElement | undefined => {
    const at = layerHere(definition);
    const entity = wholeEntity();
    const masks = at !== undefined && maskedBy(definition, at, hooks.registry) !== undefined;
    const component = at === undefined || masks ? undefined : componentOf(definition, at, hooks.registry);
    const use = component === undefined ? undefined : definition.components?.[component];
    const shows = use !== undefined && kindOf(use).heard !== true && componentProperties(use, hooks.registry).opacity !== undefined;
    if (!entity && !shows) return undefined;
    // ---- its blend and its opacity
    const kind = use === undefined ? undefined : kindOf(use);
    const now = entity ? definition.blend ?? THROUGH : blendOf(definition, component!, hooks.registry);
    const holds = use?.kind === "path" || Object.values(definition.components ?? {}).some((other) => component !== undefined && other.parent === component);
    const mode = el("button", "layer-mode", now === THROUGH ? "Pass through" : BLENDS[now ?? (kind?.light === true && !holds ? "add" : "normal")]?.label ?? "Normal");
    mode.type = "button";
    mode.ariaLabel = `Blend: ${mode.textContent}`;
    mode.disabled = !entity && (kind?.filter === true || !blends(component!));
    mode.setAttribute("aria-expanded", String(choice === "blend"));
    mode.addEventListener("click", () => {
      choice = choice === "blend" ? undefined : "blend";
      // What is beneath is what it blends with.
      if (choice === "blend") hooks.blending();
      draw();
    });
    const opacity = numberControl({
      label: "opacity",
      value: entity ? definition.properties.opacity?.rest ?? 1 : componentProperties(use!, hooks.registry).opacity!.rest,
      scale: { min: 0, max: 1 },
      home: 1,
      key: `layers:${entity ? "" : component}.opacity`,
      set: (value) => {
        const to = Math.min(1, Math.max(0, value));
        return edit(entity ? withEntityOpacity(hooks.definition(), to) : withProperty(hooks.definition(), `${component}.opacity`, { rest: to, range: { min: 0, max: 1 } }, hooks.registry));
      },
    });
    // At its highest the modes are there to choose from, each in small, with no button to open them.
    const modes = rich && !mode.disabled ? (entity ? entityBlends(definition) : blendChoices(component!)) : undefined;
    modes?.classList.add("blend-rows");
    if (modes === undefined) mode.prepend(el("small", "", "Blend"));
    const look = el("section", "level-section layer-part", ...(modes === undefined ? [] : [el("div", "tiles-head", "Opacity")]), el("div", "layer-look", ...(modes === undefined ? [mode] : []), opacity.element), ...(modes === undefined ? [] : [el("div", "tiles-head", "Blend"), modes]));
    // ---- what is done to it
    if (at === undefined) return look;
    const name = saidOf(at.key);
    const masked = maskOf(definition, at, hooks.registry);
    const clip = layerLook(definition, component!, "clip", hooks.registry);
    const tools = [
      { name: "Clip", icon: "clip", pressed: clip !== undefined && masked === undefined, disabled: !clippable(definition, at, hooks.registry), run: () => {
        hooks.blending();
        edit(withClip(hooks.definition(), at, clip === undefined ? "inside" : undefined, hooks.registry), `${name} ${clip === undefined ? "clipped" : "whole again"}`, hooks.definition());
      } },
      { name: "Mask", icon: "mask", pressed: masked !== undefined, disabled: masked === undefined && !maskable(definition, at, hooks.registry), run: () => {
        if (masked === undefined && edit(withMask(hooks.definition(), at, hooks.registry).definition, `${name} masked`, hooks.definition()) !== undefined) return;
        const its = maskOf(hooks.definition(), at, hooks.registry);
        if (its !== undefined) go(focusOf(hooks.definition(), its));
      } },
    ] satisfies CanvasAction[];
    look.append(el("div", "layer-tools", ...tools.map((tool) => {
      const b = el("button", "focus-chip", icon(tool.icon), tool.name);
      b.type = "button";
      b.disabled = tool.disabled;
      if ("pressed" in tool) b.setAttribute("aria-pressed", String(tool.pressed));
      b.addEventListener("click", tool.run);
      return b;
    })));
    return look;
  };
  /** The components that are a layer's: a shape's with what is nested in it, or a group's own. */
  const mineOf = (definition: EntityDefinition, { in: place, key }: LayerAt) => {
    const root = definition.arrangements?.[place?.group ?? key];
    const way = place === undefined ? [] : [...place.inner, key];
    const inTemplate = place === undefined || root === undefined || !isEntryUse(levelOf(root, place.inner) as Made) ? undefined : madeInSlot(place, key);
    return (name: string): boolean => {
      if (root === undefined || (place === undefined && definition.components?.[name]?.made === undefined)) {
        for (let up: string | undefined = name; up !== undefined; up = definition.components?.[up]?.parent) if (up === key) return true;
        return false;
      }
      const group = place?.group ?? key;
      if (definition.components?.[name]?.made !== group) return false;
      if (place === undefined) return true;
      if (inTemplate !== undefined) return inTemplate.test(name);
      const found = located(root, group, name);
      const down = found === undefined ? [] : [...found.inner, ...(found.key === undefined ? [] : [found.key])];
      return way.every((one, k) => down[k] === one);
    };
  };
  const listOf = (place: Place | undefined): LayerList => ({ list: place === undefined ? "" : JSON.stringify([place.group, ...place.inner]), place });
  /** The rows of cards of the entity `chosen`, as `definition` has it: two for one with a mask. */
  const rowsIn = (definition: EntityDefinition, chosen: string): ((card: Card) => LayerRow[]) => {
    /** A picture of one layer by itself; of what a group holds (`held`), one copy of it. */
    const pictureOf = (key: string, mine: (component: string) => boolean, held?: Focus): Node => {
      const id = `${chosen} ${key}`;
      let canvas = pictures.get(id);
      if (canvas === undefined) {
        pictures.set(id, (canvas = el("canvas", "")));
        canvas.dataset.of = id;
      }
      faces.push({ canvas, definition: () => onlyLayer(definition, mine), only: new Set(Object.keys(definition.components ?? {}).filter(mine)), ...(held === undefined ? {} : { held }), ...(chosen === hooks.scene.chosen() ? {} : { entity: chosen }) });
      return canvas;
    };
    const eyeOf = (component: string, label: string) => {
      const hidden = layerLook(definition, component, "hidden", hooks.registry) === true;
      return { hidden, eye: () => void edit(withLayerLook(hooks.definition(), component, "hidden", hidden ? undefined : true, hooks.registry), `${label} ${hidden ? "shown" : "hidden"}`, hooks.definition()) };
    };
    /** Which of those beside it, front first, a row is, by the list they are in. */
    const counts = new Map<string, number>();
    return (card) => {
      const { to } = card;
      const go = card.run ?? (() => visit(card));
      const plain = { label: card.label, depth: 0, face: card.face, hidden: false, go };
      if (to.at === "none") {
        const it = hooks.scene.definition(card.entity!);
        const { key, hidden } = card.eye!;
        // Beside the scene, as it is seen; in the drawer, by what it is.
        const seen = desk.matches && Object.keys(it.components ?? {}).length > 0;
        return [{ ...plain, ...(seen ? { face: pictureOf("", () => true) } : {}), shows: { entity: card.entity }, id: `entity ${card.entity}`, detail: laidOnAs(BLENDS[it.blend ?? ""]?.label, it.properties.opacity?.rest), hidden, holds: true, eye: () => {
          hooks.scene.setHidden(key, !hidden);
          draw();
        }, remove: () => {
          // A scene's entities stay while it runs: one is taken away by emptying it and all it holds, and one that holds nothing is not listed (step 289). Undo brings each back.
          const here = hooks.scene.chosen();
          const all = (name: string): string[] => [name, ...hooks.scene.under(name).flatMap((under) => all(under.name))];
          let refused: string | undefined;
          for (const name of all(card.entity!).reverse()) {
            hooks.chooseEntity(name);
            // Each thing it holds, as its own bin takes it: with what is nested in it and the links on it.
            for (let n = 0; n < 200 && refused === undefined; n++) {
              const now = hooks.definition();
              const next = Object.keys(now.arrangements ?? {})[0] ?? Object.entries(now.components ?? {}).find(([component, use]) => component !== "" && use.made === undefined && use.parent === undefined)?.[0] ?? Object.keys(now.components ?? {}).find((component) => component !== "");
              if (next === undefined) break;
              refused = hooks.remove(next);
            }
          }
          visit({ entity: here });
          status.textContent = refused ?? "";
        } }];
      }
      if (to.at === "effect") {
        return [{ ...plain, id: `effect ${to.effect}`, detail: "Whole scene", hidden: card.off === true, eye: () => {
          if (card.entity !== hooks.scene.chosen()) hooks.chooseEntity(card.entity!);
          edit(effectSwitched(hooks.definition(), to.effect, card.off === true));
        }, remove: () => {
          if (card.entity !== hooks.scene.chosen()) hooks.chooseEntity(card.entity!);
          edit(withoutEffect(hooks.definition(), to.effect), `${to.effect} taken off`);
        } }];
      }
      const at: LayerAt | undefined = to.at === "part" ? { key: to.component }
        : to.at === "group" ? (to.inner === undefined ? { key: to.group } : { in: { group: to.group, inner: to.inner.slice(0, -1) }, key: to.inner.at(-1)! })
        : to.at === "held" ? { in: { group: to.group, inner: to.inner ?? [] }, key: to.key } : undefined;
      if (card.own === true && to.at === "part") return [{ ...plain, id: `to ${JSON.stringify(to)}`, detail: "", face: pictureOf(`own ${to.component}`, (name) => name === to.component), shows: { only: new Set([to.component]) } }];
      // Its slot filled, first or with something else: by its button, or by what is let go of on it.
      const fills = (first: boolean): Partial<LayerRow> => (card.slot === undefined || card.core === true ? {} : {
        fill: { label: first ? "Fill" : "Change", run: () => visit({ ...(card.entity === undefined ? {} : { entity: card.entity }), to: { at: "filling", ...card.slot!.at, replace: card.slot!.key } }) },
        ...(card.layer === undefined ? { within: inSlotAt(card.slot.at, card.slot.key) } : {}),
      });
      if (at === undefined || card.empty === true) return [{ ...plain, id: `to ${JSON.stringify(to)}`, detail: "", ...fills(true) }];
      const component = componentOf(definition, at, hooks.registry);
      const use = definition.components?.[component];
      const filter = filters(component, definition);
      const id = JSON.stringify([at.in?.group ?? "", ...(at.in?.inner ?? []), at.key]);
      const level = to.at === "group" ? { group: to.group, inner: to.inner ?? [] } : undefined;
      const opacity = use === undefined ? undefined : componentProperties(use, hooks.registry).opacity?.rest;
      const mine = mineOf(definition, at);
      const its = card.standing === true ? undefined : to.at === "group" ? partOf(madeAt(definition.arrangements![to.group]!, to.inner ?? [])) : to.at === "held" ? partOf(madeAt(definition.arrangements![to.group]!, [...(to.inner ?? []), to.key])) : undefined;
      const main = to.at === "group" ? mainIn(definition, to.group, to.inner) : undefined;
      const way = to.at === "group" ? to.inner ?? [] : to.at === "held" ? [...(to.inner ?? []), to.key] : [];
      const library = its !== undefined ? updating(its, card.label, (to as { readonly group: string }).group, way) : main !== undefined ? sharing(main, card.label) : undefined;
      const made = level === undefined ? undefined : madeAt(definition.arrangements![level.group]!, level.inner);
      // A shape that holds others is a group too, its own shape one of them.
      const nested = to.at === "part" ? contentsOf(chosen, to.component).length : 0;
      const inside = level !== undefined && plainGroup(definition, level) ? heldCards(definition, level.group, level.inner).length : nested > 0 ? nested + (use?.kind === "pivot" ? 0 : 1) : undefined;
      const laid = laidOnAs(filter ? undefined : card.blend, opacity);
      const said = partSaid(made ?? (its === undefined || to.at !== "held" ? undefined : madeAt(definition.arrangements![to.group]!, way)), main) ?? (inside !== undefined ? `Group · ${inside} inside` : pathSaid(made, hooks.registry));
      const makes = card.core !== true && level !== undefined && level.inner.length === 0 && main === undefined && hooks.parts.editing === undefined && made !== undefined && isArrangement(made) && !filter;
      const row: LayerRow = {
        ...plain,
        ...(inside === undefined ? {} : { stack: true as const }),
        id,
        ...(library === undefined ? {} : { library }),
        ...(makes ? { component: () => hooks.parts.make(level!.group) } : {}),
        shows: { only: new Set(Object.keys(definition.components ?? {}).filter(mine)) },
        // Laid on in some way, that is what there is room for beside the kind of thing it is.
        detail: filter ? laid : [...(card.slot?.holds === undefined ? [] : [card.slot.holds]), ...(said === undefined ? [] : [laid === "" ? said : said.split(" · ")[0]!]), ...(laid === "" ? [] : [laid])].join(" · "),
        // What a template draws in a slot nothing fills is the template's.
        ...(card.standing === true || card.core === true ? {} : { remove: () => {
          if (at.in !== undefined) return void takeOff(at);
          const refused = hooks.remove(at.key, beforeGone(hooks.definition(), at, hooks.registry));
          if (refused !== undefined) return void (status.textContent = refused);
          // With its last shape gone, a thing held by another is gone from that one's list: up to it, not left in an empty level.
          const left = hooks.definition();
          const above = hooks.scene.down(hooks.scene.chosen()).at(-2);
          if (above !== undefined && Object.keys(left.components ?? {}).length === 0 && Object.keys(left.arrangements ?? {}).length === 0 && hooks.scene.under(hooks.scene.chosen()).length === 0) return visit({ entity: above.name });
          draw();
        } }),
        face: filter ? icon("adjust") : card.standing === true || use !== undefined && kindOf(use).heard === true ? card.face : pictureOf(id, mineOf(definition, at), at.in === undefined ? undefined : to),
        ...(level !== undefined && isLevel(made) ? { holds: true, ...(holdsLayers(definition, level) ? { within: listOf(level) } : slotsOver(level, made)) } : to.at === "part" && nested > 0 ? { holds: true } : {}),
      };
      const kept = card.slot === undefined ? undefined : madeAt(definition.arrangements![card.slot.at.group]!, [...card.slot.at.inner, card.slot.key]);
      Object.assign(row, fills(card.slot?.holds !== undefined && (kept === undefined || kept.template === true)));
      if (card.layer === undefined || card.core === true) return [row];
      const parent = at.in !== undefined ? undefined : nestedIn(definition, at.key);
      const spot: LayerList = parent === undefined ? listOf(at.in) : { list: `in:${parent}`, place: undefined };
      const index = counts.get(spot.list) ?? 0;
      counts.set(spot.list, index + 1);
      const mask = maskOf(definition, at, hooks.registry);
      const clip = layerLook(definition, component, "clip", hooks.registry);
      const layer: LayerRow = {
        ...row,
        at,
        ...(mask === undefined ? { tie: clip } : {}),
        ...(opacity === undefined ? {} : eyeOf(component, card.label)),
        spot: { ...spot, index, free: movable(definition, at) && !spot.list.startsWith("in:") },
        // A layer clipped goes with the one it is clipped to, not into a group of its own. A group goes in another, as in Figma and Photoshop.
        ...(movable(definition, at) && !spot.list.startsWith("in:") && (clip === undefined || mask !== undefined) && (at.in === undefined || holdsLayers(definition, at.in)) ? { group: () => void putGroup(grouped(hooks.definition(), at, hooks.registry), `${card.label} grouped`) } : {}),
        move: (place, above) => (place.slot === undefined ? moveTo([at], place.place, above, `${card.label} moved`) : slotWith(at, place.place!, place.slot.key, card.label)),
        moveWith: (rows, place, above) => moveTo(rows.map((it) => it.at!), place.place, above, `${rows.length} layers moved`),
      };
      if (mask === undefined) return [layer];
      return [layer, { ...plain, id: `${id} mask`, label: "Mask", detail: clip === "outside" ? "Outside" : "", depth: 1, face: pictureOf(`${id} mask`, mineOf(definition, mask)), tie: "mask", go: () => visit({ entity: chosen, to: focusOf(definition, mask) }), remove: () => void edit(withoutMask(hooks.definition(), at, hooks.registry), "mask taken off", hooks.definition()) }];
    };
  };
  /** What a level holds, a row each, front first: gone into by a touch, dragged among the others, into a group, or, in the path at `inside`, out of it. */
  /** `row`, a row of `entity`'s, with what is done from it done to that, whatever is chosen. An entity's own eye and bin (`itself`) choose for themselves. */
  const actingOn = <Row extends Partial<Pick<LayerRow, "eye" | "remove" | "group" | "component" | "library" | "move" | "moveWith" | "spot" | "within">>>(entity: string, row: Row, itself = false): Row => {
    const { eye, remove, group, component, library, move, moveWith, spot, within, ...rest } = row;
    return {
      ...rest,
      ...(moveWith === undefined ? {} : { moveWith: (rows: readonly LayerRow[], to: LayerList, above: number) => onEntity(entity, () => moveWith(rows, to, above)) }),
      ...(eye === undefined ? {} : { eye: itself ? eye : () => onEntity(entity, eye) }),
      ...(remove === undefined ? {} : { remove: itself ? remove : () => onEntity(entity, remove) }),
      ...(group === undefined ? {} : { group: () => onEntity(entity, group) }),
      ...(component === undefined ? {} : { component: () => onEntity(entity, component) }),
      ...(library === undefined ? {} : { library: { ...library, run: () => onEntity(entity, library.run) } }),
      ...(move === undefined ? {} : { move: (to: LayerList, above: number) => onEntity(entity, () => move(to, above)) }),
      ...(spot === undefined ? {} : { spot: { ...spot, entity } }),
      ...(within === undefined ? {} : { within: { ...within, entity } }),
    } as Row;
  };
  const layered = (definition: EntityDefinition, cards: readonly Card[], inside?: Place, whole?: LayerRow, under?: string): HTMLElement | "" => {
    // Beside the scene the whole tree is always there (`drawTree`).
    if (desk.matches) return "";
    const chosen = hooks.scene.chosen();
    // With the whole scene chosen, what its one thing holds is listed as that thing's own: read from it, and changed on it.
    const makers = new Map<string, (card: Card) => LayerRow[]>([[chosen, rowsIn(definition, chosen)]]);
    rowCards = new Map();
    const rowsOf = (card: Card): LayerRow[] => {
      const of = card.to.at === "none" || card.to.at === "effect" ? chosen : card.entity ?? chosen;
      if (!makers.has(of)) makers.set(of, rowsIn(hooks.scene.definition(of), of));
      // Done to the entity it is in, whichever is chosen by then: dragged, it may be let go of a level up.
      const own = card.to.at === "none" || card.to.at === "effect";
      const rows = makers.get(of)!(card).map((row) => (own ? row : actingOn(of, row)));
      if (rows[0] !== undefined) rowCards.set(rows[0].id, card);
      // Its voice is a row under it, as its mask is.
      return [...rows, ...voicesUnder(of === chosen ? definition : hooks.scene.definition(of), card).flatMap((voice) => rowsOf(voice).map((row) => ({ ...row, depth: row.depth + 1 })))];
    };
    const list = cards.flatMap(rowsOf).map((row): LayerRow => (row.remove === undefined || row.tie === "mask" ? row : { ...row, pick: () => tick(row.id) }));
    const level = `${chosen} ${levelKey(focus)}`;
    listed = true;
    listLevel = level;
    if (bare) return toolbar(list.map((row) => tool(row.label, row.go, el("span", "tool-face loads", row.face), row.hidden ? "off" : "")));
    if (ticked !== undefined) {
      const left = new Set(ticked.level !== level ? [] : list.flatMap((row) => (ticked!.keys.has(row.id) ? [row.id] : [])));
      ticked = left.size === 0 ? undefined : { level, keys: left };
    }
    const picking = ticked !== undefined;
    listRows = picking ? list.map((row) => (ticked!.keys.has(row.id) ? { ...row, chosen: true } : row)) : list;
    const begun = beginAt(level, whole === undefined && chosen !== hooks.scene.root() && focus.at !== "none");
    if (landed !== undefined && list.some((row) => row.id === landed)) pointedAt.set(level, landed);
    const said = hooks.said();
    const things = new Set([...said.keys()].map((key) => key.slice(0, key.lastIndexOf("."))));
    const marked = said.size === 0 ? listRows : listRows.map((row): LayerRow => (row.shows !== undefined && "only" in row.shows && [...row.shows.only ?? []].some((name) => things.has(name)) ? { ...row, said: true } : row));
    wholeRow = whole !== undefined;
    return layerList(whole === undefined ? marked : [whole, ...marked.map((row, k) => (under === undefined ? { ...row, depth: row.depth + 1 } : k === 0 ? { ...row, under } : row))], level, inside === undefined ? undefined : outOf(definition, inside), {
      // A layout gone into has a row for what its title names.
      at: landed === undefined ? begun : pointedAt.get(level),
      picking,
      point: (row) => {
        // The boxes in the scene are round all those chosen.
        if (ticked !== undefined) return void (row !== undefined && pointedAt.set(level, row.id));
        if (row !== undefined) pointedAt.set(level, row.id);
        // The layout's own row is the level itself.
        rowPointed = row !== undefined && row.whole !== true;
        // Of a layout, what is lit is what the scene would show of it gone into (`aimed`).
        hooks.point(whole === undefined ? row?.shows : undefined);
        if (whole !== undefined) hooks.aim();
        showRowViews(row === undefined ? undefined : rowCards.get(row.id));
      },
      back: () => {
        const back = element.querySelector<HTMLButtonElement>(".focus-where .focus-back");
        return back === null ? undefined : () => back.click();
      },
      slide: body,
      leaving: (way, from) => (arriving = { way, from }),
    });
  };
  /** The whole scene as one tree of layers, on a desktop: a row a layer, front first, opened to what it holds. */
  const layers = el("div", "layers-tree sheet");
  const layersHead = el("div", "layers-head", el("h2", "", "Layers"));
  const layersList = el("div", "sheet-scroll");
  // What is done to what is chosen, always in one place: on the rows it moved as they were pointed at, and cut their names short.
  const layersFoot = el("div", "layers-foot");
  layers.append(layersHead, layersList, layersFoot);
  /** Several layers chosen together, by their rows; `at` is the one the bar is on, and once it is on another they are let go of. */
  let several: { readonly at: string; readonly keys: ReadonlySet<string> } | undefined;
  /** On a phone, the rows of the level listed that are chosen together: held to begin with, then touched. */
  let ticked: { readonly level: string; readonly keys: ReadonlySet<string> } | undefined;
  /** The rows of that list as last drawn. */
  let listRows: readonly LayerRow[] = [];
  const tick = (id: string) => {
    const keys = new Set(ticked?.keys);
    if (!keys.delete(id)) keys.add(id);
    ticked = { level: listLevel!, keys };
    draw();
  };
  const tickedRows = () => (ticked === undefined ? [] : listRows.filter((row) => ticked!.keys.has(row.id)));
  /** While several are chosen in the drawer: how many, and what is done to them all, in place of the trail and the views. */
  const drawTicked = () => {
    if (ticked !== undefined && (desk.matches || !listed || listLevel !== ticked.level)) ticked = undefined;
    const rows = tickedRows();
    element.classList.toggle("ticking", rows.length > 0);
    acts.hidden = rows.length === 0;
    if (rows.length === 0) return;
    const done = () => {
      ticked = undefined;
      draw();
    };
    const all = listRows.filter((row) => row.pick !== undefined);
    const every = chip("All", "Choose all", () => {
      ticked = { level: ticked!.level, keys: new Set(all.map((row) => row.id)) };
      draw();
    }, "small");
    every.disabled = rows.length === all.length;
    const count = el("b", "ticked-count", `${rows.length} selected`);
    count.setAttribute("aria-live", "polite");
    head.replaceChildren(count, every, chip("Cancel", "Cancel", done, "small"));
    const refused = ungroupable(rows);
    const hides = rows.filter((row) => row.eye !== undefined);
    const hide = hides.some((row) => !row.hidden);
    const act = (name: string, face: IconName, run: (() => void) | undefined, title = name) => {
      const b = el("button", "focus-chip level-action", icon(face), el("small", "", name));
      b.type = "button";
      b.title = title;
      b.disabled = run === undefined;
      if (run !== undefined) b.addEventListener("click", run);
      return b;
    };
    acts.replaceChildren(
      act("Group", "groupAdd", refused === undefined ? () => {
        ticked = undefined;
        const run = () => void putGroup(groupedAll(hooks.definition(), rows.map((row) => row.at!), hooks.registry), rows.length === 1 ? `${rows[0]!.label} grouped` : `${rows.length} layers grouped`);
        const { entity } = rows[0]!.spot!;
        if (entity === undefined) run();
        else onEntity(entity, run);
      } : undefined, refused),
      act(hide ? "Hide" : "Show", hide ? "eyeOff" : "eye", hides.length === 0 ? undefined : () => {
        for (const row of hides) if (row.hidden !== hide) row.eye!();
        hooks.announce(`${hides.length} ${hides.length === 1 ? "layer" : "layers"} ${hide ? "hidden" : "shown"}`);
      }),
      act("Delete", "trash", () => {
        ticked = undefined;
        for (const row of rows) row.remove!();
        hooks.announce(`${rows.length} ${rows.length === 1 ? "layer" : "layers"} deleted`);
        draw();
      }),
    );
    views.hidden = true;
    who.hidden = true;
    status.textContent = refused ?? "";
    hooks.point({ each: rows.flatMap(({ shows, spot }) => (shows === undefined ? [] : [{ entity: shows.entity ?? spot?.entity ?? hooks.scene.chosen(), only: shows.only }])) });
  };
  /** The rows of the tree as last drawn. */
  let treeRows: readonly LayerRow[] = [];
  let treeHere = "";
  const severalView = el("section", "several-view");
  element.append(severalView);
  /** The rows chosen together, front first, without those in another of them. */
  const severalRows = (): LayerRow[] => {
    const out: LayerRow[] = [];
    let inside: number | undefined;
    for (const row of treeRows) {
      if (inside !== undefined && row.depth > inside) continue;
      inside = undefined;
      if (several?.keys.has(row.id) !== true) continue;
      out.push(row);
      inside = row.depth;
    }
    return out;
  };
  const chooseSeveral = (keys: ReadonlySet<string>) => {
    if (keys.size > 1 && keys.has(treeHere)) {
      several = { at: treeHere, keys };
      return draw();
    }
    // The one the bar was on let go of: it goes to another of them.
    const next = treeRows.find((row) => keys.has(row.id));
    several = next === undefined || keys.size < 2 ? undefined : { at: next.id, keys };
    if (next === undefined || next.id === treeHere) draw();
    else next.go();
  };
  const picked_ = (id: string, how: "one" | "to") => {
    const can = treeRows.filter((row) => row.pick !== undefined).map((row) => row.id);
    const from = can.indexOf(treeHere);
    if (!can.includes(id)) return;
    // Nothing chosen yet: it is the first.
    if (from < 0) return treeRows.find((row) => row.id === id)!.go();
    if (how === "to") {
      const to = can.indexOf(id);
      return chooseSeveral(new Set(can.slice(Math.min(from, to), Math.max(from, to) + 1)));
    }
    const keys = new Set(several?.keys ?? [treeHere]);
    if (!keys.delete(id)) keys.add(id);
    if (keys.size > 0) chooseSeveral(keys);
  };
  /** Why those chosen cannot be one group, if they cannot. */
  const ungroupable = (rows: readonly LayerRow[]): string | undefined => {
    const entity = rows[0]?.spot?.entity;
    const never = rows.find((row) => row.at === undefined || row.spot === undefined);
    if (never !== undefined) return `${never.label} can't go in a group`;
    if (rows.some((row) => row.spot!.entity !== entity)) return "These are in different things, so they can't be one group";
    const definition = entity === undefined || entity === hooks.scene.chosen() ? hooks.definition() : hooks.scene.definition(entity);
    if (groupable(definition, rows.map((row) => row.at!), hooks.registry)) return undefined;
    const one = rows.find((row) => !groupable(definition, [row.at!], hooks.registry))!;
    return `${one.label} can't go in a group${one.tie === undefined ? "" : " without what it is clipped to"}`;
  };
  const groupSeveral = () => {
    const rows = severalRows();
    const refused = ungroupable(rows);
    if (refused !== undefined) return void hooks.announce(refused);
    const { entity } = rows[0]!.spot!;
    if (entity !== undefined && entity !== hooks.scene.chosen()) hooks.chooseEntity(entity);
    several = undefined;
    put(groupedAll(hooks.definition(), rows.map((row) => row.at!), hooks.registry), rows.length === 1 ? `${rows[0]!.label} grouped` : `${rows.length} layers grouped`);
  };
  const removeSeveral = () => {
    const rows = severalRows();
    several = undefined;
    for (const row of rows) row.remove?.();
    hooks.announce(`${rows.length} layers removed`);
  };
  /** What is done to those chosen, under the tree and, of several, in place of their values. */
  const drawSeveral = () => {
    const rows = severalRows();
    const one = rows.length > 0 ? undefined : treeRows.find((row) => row.id === treeHere);
    const refused = rows.length > 0 ? ungroupable(rows) : undefined;
    const tool = (name: string, face: Parameters<typeof icon>[0], run: (() => void) | undefined, title = name) => {
      const b = el("button", "layers-tool", icon(face));
      b.type = "button";
      b.title = title;
      b.ariaLabel = name;
      b.disabled = run === undefined;
      if (run !== undefined) b.addEventListener("click", run);
      return b;
    };
    const its = one?.library;
    layersFoot.replaceChildren(
      el("span", "layers-count", rows.length > 0 ? `${rows.length} chosen` : one?.pick === undefined ? "" : el("span", "layers-hint", "Shift-click for more")),
      ...(its === undefined ? [] : [tool(its.title, its.label === "Update" ? "reset" : its.label === "Edit" ? "edit" : "keep", its.run)]),
      tool("Make a component", "component", one?.component),
      tool("Group", "groupAdd", rows.length > 0 ? (refused === undefined ? groupSeveral : undefined) : one?.group, refused ?? "Group (Ctrl or ⌘ G). Shift- or Ctrl-click layers to choose several"),
      tool("Remove", "trash", rows.length > 0 ? removeSeveral : one?.remove),
    );
    element.classList.toggle("several", rows.length > 0);
    if (rows.length === 0) return void severalView.replaceChildren();
    const group = chip("Group", refused ?? "Group (Ctrl or ⌘ G)", groupSeveral);
    const bin = chip("Remove", "Remove them all (Delete)", removeSeveral);
    group.prepend(icon("groupAdd"));
    bin.prepend(icon("trash"));
    group.disabled = refused !== undefined;
    severalView.replaceChildren(
      el("h2", "", `${rows.length} layers chosen`),
      el("p", "", rows.map((row) => row.label).join(", ")),
      el("div", "focus-chips", group, bin),
      el("p", "several-note", refused ?? "In a group they move, turn and scale together."),
    );
  };
  /** The rows opened, by entity and place; and the place last chosen, whose way down is opened for it. */
  const spread = new Set<string>();
  let spreadFor = "";
  /** A place in the tree, whichever way it was come to: a step or a view is its group's, a copy what it is a copy of. */
  const placeKey = (definition: EntityDefinition, entity: string, to: Focus): string => {
    const at = (...keys: readonly string[]) => `${entity} ${JSON.stringify(keys)}`;
    switch (to.at) {
      case "none":
        return at();
      case "adding":
        return to.into === undefined ? at() : at("part", to.into);
      case "effect":
        return at("effect", to.effect);
      case "part": {
        const made = definition.components?.[to.component]?.made;
        const root = made === undefined ? undefined : definition.arrangements?.[made];
        const found = root === undefined ? undefined : located(root, made!, to.component);
        if (found !== undefined) return at("group", made!, ...found.inner, ...(found.key === undefined ? [] : [found.key]));
        return at(to.own === true ? "own" : "part", to.component);
      }
      case "held":
        return at("group", to.group, ...(to.inner ?? []), to.key);
      case "filling":
        return at("group", to.group, ...(to.inner ?? []), ...(to.replace === undefined ? [] : [to.replace]));
      default:
        return at("group", to.group, ...(to.inner ?? []));
    }
  };
  /** Every place `to` is in, outermost first. */
  const waysDown = (definition: EntityDefinition, to: Focus): string[] => {
    const on = to.at === "part" ? voicedBy(definition, to.component) : undefined;
    if (on !== undefined) return waysDown(definition, on);
    const down = hooks.scene.down(hooks.scene.chosen()).map(({ name }) => name);
    const entity = down.at(-1)!;
    const out = down.map((name) => placeKey(definition, name, { at: "none" }));
    if (to.at === "part" && to.own === true) out.push(placeKey(definition, entity, { at: "part", component: to.component }));
    const its = to.at === "part" ? definition.components?.[to.component]?.made ?? to.component : "group" in to ? to.group : undefined;
    if (its === undefined) return out;
    for (let at = nestedIn(definition, its); at !== undefined; at = nestedIn(definition, at)) out.splice(down.length, 0, placeKey(definition, entity, { at: "part", component: at }));
    const [, ...way] = JSON.parse(placeKey(definition, entity, to).slice(entity.length + 1)) as string[];
    if (definition.arrangements?.[its] !== undefined) way.forEach((_, k) => k > 0 && out.push(placeKey(definition, entity, { at: "group", group: its, inner: way.slice(1, k) })));
    return out;
  };
  /** Do something to a layer of `entity`, which has to be the one chosen for it, and leave what was chosen as it was. */
  const onEntity = (entity: string, run: () => void) => {
    const was = { entity: hooks.scene.chosen(), to: focus, ...(opened === undefined ? {} : { section: opened }), ...(valued === undefined ? {} : { value: valued }) };
    if (was.entity === entity) return run();
    hooks.chooseEntity(entity);
    run();
    visit(was);
  };
  const drawTree = (definition: EntityDefinition) => {
    const { scene } = hooks;
    const chosen = scene.down(scene.chosen()).at(-1)?.name ?? scene.chosen();
    const here = treeHere = placeKey(definition, chosen, focus);
    if (several !== undefined && several.at !== here) several = undefined;
    if (here !== spreadFor) {
      spreadFor = here;
      for (const key of waysDown(definition, focus)) if (key !== here) spread.add(key);
    }
    const of = (entity: string) => (entity === chosen ? definition : scene.definition(entity));
    const makers = new Map<string, (card: Card) => LayerRow[]>();
    const heldBy = (entity: string, { to }: Card): Card[] => {
      const its = of(entity);
      if (to.at === "none") return contentsOf(entity);
      if (to.at === "group") return heldCards(its, to.group, to.inner ?? []);
      if (to.at !== "part" || to.own === true) return [];
      const inside = contentsOf(entity, to.component);
      const use = its.components?.[to.component];
      // Its own shape, beside what it holds, where it is one of them in the list alone (`apart` makes it one in the data).
      return inside.length === 0 || use === undefined || use.kind === "pivot" ? inside
        : [{ label: SHAPE_NAMES[use.kind] ?? use.kind, face: icon(componentIcon(use.kind)), to: { at: "part", component: to.component, own: true }, own: true }, ...inside];
    };
    const branch = (cards: readonly Card[], within: string, depth: number): LayerRow[] => cards.flatMap((each) => {
      const entity = each.entity ?? within;
      const card: Card = { ...each, entity };
      if (!makers.has(entity)) makers.set(entity, rowsIn(of(entity), entity));
      const [row, ...more] = makers.get(entity)!(card);
      if (row === undefined) return [];
      const key = placeKey(of(entity), entity, card.to);
      const held = heldBy(entity, card);
      const open = held.length > 0 && spread.has(key);
      const placed = (it: LayerRow, id: string): LayerRow => {
        const { eye, remove, group, move, moveWith, spot, within: into, holds: _, ...rest } = it;
        return {
          ...rest,
          id,
          depth: depth + it.depth,
          here: id === here,
          go: () => {
            several = undefined;
            it.go();
          },
          ...(it.remove === undefined || id.endsWith(" mask") ? {} : { pick: (how: "one" | "to") => picked_(id, how) }),
          // An entity's own eye and bin choose for themselves.
          ...actingOn(entity, { eye, remove, group, move, moveWith, spot, within: into }, card.to.at === "none"),
        };
      };
      return [
        { ...placed(row, key), ...(held.length === 0 ? {} : { open, toggle: () => {
          if (open) spread.delete(key);
          else spread.add(key);
          draw();
        } }) },
        ...more.map((it) => placed(it, `${key} mask`)),
        ...branch(voicesUnder(of(entity), card), entity, depth + 1),
        ...(open ? branch(held, entity, depth + 1) : []),
      ];
    });
    const before = faces.length;
    const rows = treeRows = branch(sceneContents(), scene.only() ?? chosen, 0);
    // One gone, or folded away with what holds it, is no longer chosen.
    if (several !== undefined) {
      const left = new Set(rows.flatMap((row) => (several!.keys.has(row.id) ? [row.id] : [])));
      several = left.size < 2 || !left.has(here) ? undefined : { at: here, keys: left };
    }
    // Only what changed is drawn again: a tree has every layer of the scene to show.
    faces = [...faces.slice(0, before), ...faces.slice(before).filter(({ canvas, entity = chosen }) => {
      const of_ = of(entity);
      // One asked for and not come yet is asked for again: these are drawn in place of those (render/arrived.ts).
      if (drawnOf.get(canvas.dataset.of!) === of_ && canvas.dataset.waits === undefined) return false;
      drawnOf.set(canvas.dataset.of!, of_);
      canvas.dataset.waits = "";
      return true;
    }).map((it) => ({ ...it, close: true as const }))];
    // The one added to is the one chosen, where it holds things; else what it is in.
    const add = head.querySelector<HTMLButtonElement>(":scope > .focus-chip.add") ?? chip("", "Add", scene.chosen() === scene.root() ? scene.add : () => go({ at: "adding" }), "add");
    add.className = "layers-add";
    // Pressed again, it puts the library away.
    add.addEventListener("click", (event) => {
      byLayers = true;
      setTimeout(() => byLayers = false);
      if (!addPop.shown()) return;
      event.stopImmediatePropagation();
      addPop.close();
    }, { capture: true });
    add.title = add.ariaLabel = "Add";
    add.setAttribute("aria-expanded", String(addPop.shown()));
    add.replaceChildren(icon("add"));
    layersHead.replaceChildren(layersHead.firstElementChild!, add);
    const focused = layers.contains(document.activeElement) ? document.activeElement as HTMLElement : undefined;
    const [row, kind] = [focused?.closest<HTMLElement>("[data-layer]")?.dataset.layer, focused?.classList[0]];
    layersList.replaceChildren(rows.length === 0 ? emptyView("Nothing here yet", { label: "Add a shape", icon: "add", run: () => add.click() })
      : layerList(rows.map(({ component: _c, library: _l, group: _g, remove: _r, ...row }) => (several?.keys.has(row.id) === true ? { ...row, chosen: true } : row)), "tree"));
    drawSeveral();
    // The keyboard stays on the row it was on; and the one chosen is in view, however it was chosen.
    if (row !== undefined) layersList.querySelector<HTMLElement>(`[data-layer="${CSS.escape(row)}"] .${kind}`)?.focus({ preventScroll: true });
    if (here !== treeAt) {
      treeAt = here;
      requestAnimationFrame(() => {
        const on = layersList.querySelector<HTMLElement>(".layer-row.here");
        if (on !== null) reveal(on);
      });
    }
  };
  /** What each row's picture was last drawn of: the same, and it is not drawn again. */
  const drawnOf = new Map<string, EntityDefinition>();
  /** The place the tree was last brought into view for. */
  let treeAt = "";
  /** The drawer at its lowest: what there is, one row of it. */
  const toolbar = (tools: readonly HTMLElement[]): HTMLElement => {
    const row = el("div", "low-bar scroll-x", ...tools);
    row.setAttribute("role", "toolbar");
    return row;
  };
  const tool = (label: string, then: () => void, face: Node, className = ""): HTMLButtonElement => {
    const b = el("button", `low-tool ${className}`.trim(), face);
    b.type = "button";
    b.title = b.ariaLabel = label;
    b.addEventListener("click", then);
    return b;
  };
  /** The kind Add shows, once one is pressed; it opens on the first. */
  let addKind: string | undefined;
  /** Add, its kinds as tabs and one of them shown. */
  const addTabs = () => {
    const panel = focus.at === "adding" ? body.querySelector<HTMLElement>(".components-add") : null;
    if (panel === null) {
      addKind = undefined;
      return;
    }
    const kinds = kindsIn(panel);
    const shown = kinds.find(({ name }) => name === addKind) ?? kinds[0]!;
    showKind(panel, shown.items);
    views.replaceChildren(...kinds.map(({ name }) => {
      const b = el("button", "level-action add-tab", name);
      b.type = "button";
      b.setAttribute("aria-pressed", String(name === shown.name));
      b.addEventListener("click", () => {
        addKind = name === kinds[0]!.name ? undefined : name;
        draw();
      });
      return b;
    }));
    views.hidden = false;
    inView();
  };
  /** The level drawn, as a toolbar where it can be: its list with what is added to it, a view's values or the one gone into, its motions, its states, Add a kind at a time. Whether it could; else the trail and the tabs are shown as ever. */
  const lowered = (): boolean => {
    if (choice !== undefined || element.classList.contains("in-state")) return false;
    const panel = focus.at === "adding" ? body.querySelector<HTMLElement>(".components-add") : null;
    if (panel !== null) {
      const items = [...panel.querySelectorAll<HTMLElement>(".add-grid > .chip")];
      // The header has no room for it.
      const voice = head.querySelector<HTMLElement>(":scope > .add-voice");
      if (voice !== null && addKind === undefined) items.push(voice);
      voice?.replaceChildren(icon("voice"));
      for (const item of items) item.className = "low-tool";
      body.replaceChildren(toolbar(items));
      return true;
    }
    // Nothing here: its words and its button, side by side.
    const none = body.querySelector<HTMLElement>(".empty-view");
    if (none !== null && opened !== ALL) {
      none.classList.add("low-bar");
      body.replaceChildren(none);
      return true;
    }
    if (opened === undefined) {
      const list = body.querySelector<HTMLElement>(".low-bar");
      if (list === null) return false;
      // What is added here, at the end of the row: its buttons in the header have no room.
      for (const add of head.querySelectorAll<HTMLButtonElement>(":scope > .focus-chip.add")) {
        const label = (add.textContent ?? "").replace(/^＋ /, "");
        add.title = add.ariaLabel = label;
        add.className = "low-tool add";
        add.replaceChildren(icon("add"));
        list.append(add);
      }
      body.replaceChildren(list);
      return true;
    }
    const picks = opened === MOTIONS ? [...body.querySelectorAll<HTMLElement>(".motion-tile")] : [];
    if (picks.length > 0) {
      for (const pick of picks) pick.className = "low-tool worded motion-tile";
      // What they are to move, first.
      const aim = body.querySelector<HTMLElement>(".motion-aim-low")!;
      aim.classList.add("low-tool", "worded");
      body.replaceChildren(toolbar([aim, ...picks]));
      return true;
    }
    const kinds = [...body.querySelectorAll<HTMLElement>(".level-section:not(.folded) > .layout-tiles > .layout-tile")];
    if (opened === LAYOUT && kinds.length > 0 && body.querySelector(".level-section:not(.folded) .value-tile") === null) {
      for (const kind of kinds) kind.className = `low-tool worded layout-tool${kind.classList.contains("on") ? " on" : ""}`;
      body.replaceChildren(toolbar(kinds));
      return true;
    }
    if (opened === MOTIONS && valued === undefined) {
      const moving = Object.entries(hooks.definition().racks ?? {}).filter((it): it is [string, BehaviourUse] => isBehaviour(it[1]) && (scope === undefined || it[1].on === scope));
      body.replaceChildren(toolbar(moving.map(([rack, use]) => tool(rack, () => go(focus, MOTIONS, rack), icon(expressionIcon(use.behaviour)), "worded"))));
      for (const b of body.querySelectorAll(".low-tool")) b.append(el("small", "", b.ariaLabel ?? ""));
      const add = head.querySelector<HTMLButtonElement>(":scope > .focus-chip.add");
      if (add !== null) {
        add.className = "low-tool add";
        add.ariaLabel = add.title;
        add.replaceChildren(icon("add"));
        body.querySelector(".low-bar")!.append(add);
      }
      return true;
    }
    if (opened === STATES && valued === undefined) {
      const pills = new Map([...body.querySelectorAll<HTMLElement>(".chart-pill")].map((pill) => [pill.textContent, pill]));
      const first = body.querySelector<HTMLElement>(".chart-item");
      if (pills.size === 0 && first === null) return false;
      body.replaceChildren(toolbar([...pills.values(), ...(first === null ? [] : [first])]));
      return true;
    }
    // A voice, or what is open of it, in one row; what a gesture changes has sliders, and needs the room.
    if (opened === VOICE) return body.querySelector('.voice-view:not([data-open="gesture"])') !== null;
    const alone = body.querySelector<HTMLElement>(":scope > .value-alone");
    if (alone !== null) return alone.querySelector(":scope > :is(.num, .linked-row, .value-colour, .fx-plain)") !== null;
    const tiles = body.querySelector<HTMLElement>(":scope > .value-tiles");
    tiles?.classList.add("scroll-x");
    return tiles !== null && tiles.querySelector(".value-tile") !== null;
  };
  /** Out of the path at `inside`: just in front of it, in what holds it. */
  const outOf = (definition: EntityDefinition, { group, inner }: Place): LayerOut | undefined => {
    if (inner.length === 0) {
      const around = stacked(definition, hooks.registry).filter((it) => it.depth === 0);
      const above = around.findIndex((it) => it.name === group);
      return above < 0 ? undefined : { over: head, label: `Out of ${saidOf(group)}`, to: { ...listOf(undefined), entity: hooks.scene.chosen() }, above };
    }
    const up = { group, inner: inner.slice(0, -1) };
    if (!holdsLayers(definition, up)) return undefined;
    const around = heldCards(definition, up.group, up.inner);
    const above = around.findIndex((card) => card.to.at === "group" && card.to.inner?.at(-1) === inner.at(-1));
    return above < 0 ? undefined : { over: head, label: `Out of ${saidOf(inner.at(-1)!)}`, to: { ...listOf(up), entity: hooks.scene.chosen() }, above };
  };
  /** A row's second line: its blend, when it has one, and its opacity, when it is not whole. */
  const laidOnAs = (blend: string | undefined, opacity = 1): string => [blend, opacity < 1 ? `${Math.round(opacity * 100)}%` : undefined].filter((it) => it !== undefined).join(" · ");
  const saidOf = (key: string): string => slotName(key) ?? key;
  /** The effects Add offers, each a kind of thing to add (the owner: "effect should go under add"): in front of all the level holds, seen as each would make it, or on the whole scene. */
  const effectsToAdd = (definition: EntityDefinition, beneath = false): HTMLElement[] => {
    // Nothing here is nothing to change the look of (the owner).
    if (hooks.scene.things() === 0) return [];
    const item = (label: string, face: Element, run: () => void) => {
      const b = el("button", "chip lib", face, el("span", "", label));
      b.type = "button";
      b.title = b.ariaLabel = label;
      b.addEventListener("click", run);
      return b;
    };
    const root = hooks.scene.root();
    const onScene = (kinds: readonly string[]) => kinds.map((kind) => item(kind, icon(EFFECT_ICONS[kind] ?? "wand"), () => {
      visit({ entity: root!, to: { at: "none" } });
      addEffect(kind);
    }));
    const whole = root === undefined ? [] : effectKinds(hooks.scene.definition(root));
    // Added to the scene itself, on the holder made for it: on the finished picture.
    if (beneath && contentsOf(hooks.scene.chosen()).length === 0) return onScene(whole);
    // A scene of one thing has no list of its own to add to: what moves the view is offered here, beside what changes the picture.
    const views = !beneath || hooks.scene.only() === undefined ? [] : whole.filter((kind) => hooks.registry.effects![kind]!.view === true);
    const level = !beneath && focus.at === "group" ? madeAt(definition.arrangements![focus.group]!, focus.inner ?? []) as Arrangement : undefined;
    const at: LayerAt | undefined = level === undefined || focus.at !== "group" ? undefined : { in: { group: focus.group, inner: focus.inner ?? [] }, key: Object.keys(level.each).at(-1)! };
    return [...onScene(views), ...filtersIn(hooks.registry).map(([entry, { label = entry }]) => {
      const made = () => putBeside(definition, at, { use: entry }, label, hooks.registry).definition;
      const picture = el("canvas", "");
      strips = [...strips, { canvas: picture, definition: made }];
      return item(label, picture, () => {
        if (edit(made(), `${label} added`, definition) !== undefined) return;
        choice = undefined;
        go(beneath ? { at: "none" } : focus);
        // It is in front of all there is: the first in the list, and the one in the band.
        const first = rowCards.keys().next().value;
        if (beneath && listLevel !== undefined && first !== undefined) {
          pointedAt.set(listLevel, first);
          draw();
        }
        // What is beneath it shows as it is, to see what it does.
        hooks.blending();
      });
    })];
  };
  /** The effects the whole scene, `definition`, may still be given: it has one camera. */
  const effectKinds = (definition: EntityDefinition): string[] =>
    Object.entries(hooks.registry.effects ?? {}).filter(([kind, { view }]) => view !== true || !Object.values(definition.effects ?? {}).some((use) => use.kind === kind)).map(([kind]) => kind);
  /** An effect on the whole scene, which is chosen: added, and gone to. */
  const addEffect = (kind: string) => {
    const made = withEffect(hooks.definition(), kind);
    if (edit(made.definition, `${made.name} added to the whole scene`) === undefined) go({ at: "effect", effect: made.name });
  };
  /** The modes a whole entity can blend by, each in small. */
  const entityBlends = (definition: EntityDefinition): HTMLElement => {
    const blended = (blend: string | undefined): EntityDefinition => {
      const { blend: _was, ...rest } = definition;
      return blend === undefined ? rest : { ...rest, blend };
    };
    const { element: strip, choices } = blendStrip(definition.blend, THROUGH, true, (blend) => void edit(blended(blend), BLENDS[blend ?? ""]?.label ?? "Pass through", definition));
    strips = choices.map(({ blend, canvas }) => ({ canvas, definition: () => blended(blend) }));
    return strip;
  };
  /** The choices of the action open, for the strip: what the drawer would list, in one row. */
  const choicesNow = (definition: EntityDefinition, component: string | undefined): { readonly label: string; readonly content: Node[]; readonly card?: boolean } | undefined => {
    if (choice === undefined) return undefined;
    if (choice === "blend") {
      if (wholeEntity()) return { label: "Blend", content: [...entityBlends(definition).childNodes] };
      return component !== undefined && blends(component) ? { label: "Blend", content: [...blendChoices(component).childNodes] } : undefined;
    }
    const still = valid(definition, choice);
    if (still.at !== "filling" && still.at !== "wrapping") return undefined;
    if (still.at === "wrapping") return { label: "Put inside", content: insideChoices(definition, still) };
    // Asked for in the drawer, what may fill it is picked there; on the scene, in a card by what was touched.
    return { label: "Fill", content: canvas.asked === "drawer" ? [] : [...whichSlots(still), picker(fillChoices(definition, still), false)], card: true };
  };
  /** The kind of thing last picked to fill a place: the next place opens on it. */
  let fillKind: string | undefined;
  /** The point of a free curve last touched on the scene, from 1. */
  let point: number | undefined;
  /** Whether what is picked for a slot of a layout whose slots are all still empty goes in every one of them. */
  let everySlot = true;
  /** Every slot, or the one touched: asked where a layout has a slot each and nothing in any. */
  const whichSlots = (at: Focus & { at: "filling" }): HTMLElement[] => {
    const root = rootOf(at.group);
    const level = root === undefined ? undefined : levelOf(root, at.inner ?? []);
    if (at.replace === undefined || level === undefined) return [];
    // Of a template with several, which.
    if (isEntryUse(level)) {
      const keys = slotsOfEntry(level.use, hooks.registry).map(slotKey);
      return keys.length < 2 ? [] : [el("div", "slot-chips fill-where scroll-x", ...keys.map((key) => {
        const b = el("button", `focus-chip small${key === at.replace ? " on" : ""}`, slotLabel(level, key));
        b.type = "button";
        b.setAttribute("aria-pressed", String(key === at.replace));
        b.addEventListener("click", () => go({ ...at, replace: key }));
        return b;
      }))];
    }
    if (!allAlike(level)) return [];
    return [el("div", "slot-chips fill-where", ...([["every slot", true], [at.replace, false]] as const).map(([label, every]) => {
      const b = el("button", `focus-chip small${every === everySlot ? " on" : ""}`, label);
      b.type = "button";
      b.setAttribute("aria-pressed", String(every === everySlot));
      b.addEventListener("click", () => {
        everySlot = every;
        draw();
      });
      return b;
    }))];
  };
  /** What may fill a place, a kind at a time (the owner, step 277): in the drawer the kinds are tabs over the one shown; in a card on the scene they are asked for first, then only that kind's. */
  const picker = (choices: readonly HTMLElement[], tabs: boolean, where: readonly HTMLElement[] = []): HTMLElement => {
    const kinds: { label: string; items: HTMLElement[] }[] = [];
    for (const one of choices) {
      if (one.classList.contains("canvas-family")) kinds.push({ label: one.textContent ?? "", items: [] });
      else kinds.at(-1)?.items.push(one);
    }
    const shown = kinds.find((kind) => kind.label === fillKind) ?? (tabs ? kinds[0] : undefined);
    const kindButton = (kind: { label: string; items: HTMLElement[] }, className: string) => {
      const b = el("button", className, kind.label);
      b.type = "button";
      if (tabs) {
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(kind === shown));
      } else b.prepend(kind.label === "Shapes" ? icon("polygon") : kind.label === "Compositions" ? icon("arrange") : kind.label === "Layouts" ? entryFace("row", entryOf("row", hooks.registry), hooks.registry) : kind.label === "Effects" ? icon("wand") : kind.label === "Paths" ? entryFace("ring", entryOf("ring", hooks.registry), hooks.registry) : icon("entity"));
      b.addEventListener("click", () => {
        fillKind = kind.label;
        draw();
      });
      return b;
    };
    const box = el("div", `fill-picker${tabs ? " tabbed" : ""}`);
    if (tabs) {
      const bar = el("div", "fill-kinds", ...kinds.map((kind) => kindButton(kind, "fill-tab")));
      bar.setAttribute("role", "tablist");
      box.append(bar);
    } else if (shown === undefined) return Object.assign(box, { className: "fill-picker asking" }), box.append(...kinds.map((kind) => kindButton(kind, "fill-kind"))), box;
    else {
      const back = el("button", "fill-back", icon("back"), shown.label);
      back.type = "button";
      back.setAttribute("aria-label", `Back from ${shown.label}`);
      back.addEventListener("click", () => {
        fillKind = undefined;
        draw();
      });
      box.append(back);
    }
    box.append(...where, el("div", "fill-grid", ...(shown?.items ?? [])));
    return box;
  };
  /** What may fill a place, or go on each copy beside what is there: the person's own, shapes, layouts, paths, compositions, groups of the scene. */
  const fillChoices = (definition: EntityDefinition, at: Focus & { at: "filling" }): HTMLElement[] => {
    const group = at.group;
    const inner = at.inner ?? [];
    const replace = at.replace;
    const root = rootOf(group)!;
    const level = levelOf(root, inner) as Arrangement | EntryUse;
    const slotted = !isArrangement(level) || givesRooms(level, hooks.registry) || (replace !== undefined && level.each[replace]?.fit !== undefined);
    const vacant = replace !== undefined && emptySlots(root, inner, hooks.registry).includes(replace);
    const room = roomIn(root, hooks.registry, inner);
    const fit = fitIn(root, inner, replace);
    // A template's slot: one thing after another tried in it, the picker open until it is shut.
    const named = isEntryUse(level) && replace !== undefined;
    const filler = named ? madeAt(root, [...inner, replace]) : undefined;
    const fill = (picked: Made, said: string, name?: string) => {
      // In a group, or one place alone, there is nothing to fit it between: as large as it is added to the scene.
      const made = slotted || room > 0 ? picked : byItself(picked, hooks.registry);
      if (replace !== undefined && everySlot && allAlike(level)) {
        const { root: next, key } = inEverySlot(root, inner, fit(made), name);
        if (setRoot(group, next, said) === undefined) {
          // One thing in all of them: what each slot gives it is next.
          if (isLevel(madeAt(next, [...inner, key]))) go({ at: "group", group, inner: [...inner, key] });
          else go({ at: "group", group, inner }, SLOTS);
        }
        return;
      }
      const next = addedAt(root, inner, fit(made), name, replace);
      if (setRoot(group, next, said) !== undefined) return;
      if (named) return go(at);
      // The first thing along a path: how many, and how they sit on it, are where it was picked.
      if (isCurve(level, hooks.registry) && !isLevel(made)) {
        go({ at: "group", group, inner }, LAYOUT);
        return void (body.scrollTop = 0);
      }
      // On to the next slot nothing fills: what was put in, if it has any, else beside it.
      const added = isLevel(made) ? Object.keys(isArrangement(level) ? (madeAt(next, inner) as Arrangement).each : {}).find((key) => isArrangement(level) && !Object.hasOwn(level.each, key)) ?? replace : undefined;
      if (added !== undefined && isLevel(madeAt(next, [...inner, added]))) return go({ at: "group", group, inner: [...inner, added] });
      const [another] = vacant ? emptySlots(next, inner, hooks.registry, true) : [];
      // The first thing every copy holds: what each slot gives it is next.
      if (another === undefined && isArrangement(level) && (Object.keys(level.each).length === 0 || (vacant && Object.keys(level.each).length === 1))) return go({ at: "group", group, inner }, SLOTS);
      go(another === undefined ? { at: "group", group, inner } : { at: "filling", group, inner, replace: another });
    };
    const box: HTMLElement[] = [];
    const section = (label: string, items: HTMLElement[]) => {
      if (items.length > 0) box.push(el("span", "canvas-family", label), ...items);
    };
    const libChip = (name: string, about: string, then: () => void, face: Element, use?: string) => {
      const b = el("button", "chip lib");
      b.type = "button";
      b.ariaDescription = about;
      b.append(face, name);
      if (named && use !== undefined) b.setAttribute("aria-pressed", String(filler !== undefined && filler.template !== true && isEntryUse(filler) && filler.use === use));
      b.addEventListener("click", then);
      return b;
    };
    const where = heldLabel(inner.at(-1) ?? group, level, hooks.registry);
    const onIt = isEntryUse(level) ? `in ${groupLabel(definition, group, hooks.registry)}` : `on each of ${where}`;
    // One's own first: components, then, for a slot, what is in the scene, one more of it, what is there left as it is.
    section("Yours", [
      ...hooks.parts.offered().map(([name, entry]) => libChip(entry.label ?? name, entry.about, () => fill({ use: name }, `${entry.label} in ${isEntryUse(level) ? groupLabel(definition, group, hooks.registry) : where}`, partName(entry.label ?? name)), entryFace(name, entry, hooks.registry), name)),
      ...(!named ? [] : Object.entries(definition.arrangements ?? {}).filter(([name, its]) => name !== group && hooks.registry.entries?.[componentOfGroup(its) ?? ""]?.group !== "component").map(([name, its]) => {
        const called = groupLabel(definition, name, hooks.registry);
        return libChip(called, `${called}, as it is in the scene`, () => {
          const before = hooks.definition();
          const more = duplicated(before, hooks.racks(), { key: name }, hooks.registry)!;
          const put = putInSlot(more.definition, more.at, { group, inner }, replace, fit, hooks.registry);
          const refused = hooks.change(put.definition, more.racks);
          status.textContent = refused ?? "";
          if (refused !== undefined) return;
          hooks.announce(`${called} ${onIt}`, before);
          go(at);
        }, entryPicture(JSON.stringify(its), () => its, hooks.registry, icon("arrange")));
      })),
    ]);
    // The kinds of Add (`addPanel`).
    section("Shapes", [
      ...shapesIn(hooks.registry).map(([name, entry]) => libChip(name, entry.about, () => fill({ use: name }, `${name} ${onIt}`), entryFace(name, entry, hooks.registry), name)),
    ]);
    section("Layouts", [
      ...entriesIn(hooks.registry, "place").filter(([, entry]) => entry.container !== undefined).map(([name, entry]) => libChip(name, entry.about, () => fill(emptyPath(name, hooks.registry), `a ${name} in ${where}`, name), entryFace(name, entry, hooks.registry))),
      // The designs, each a layout whose slots shape what is put in them (they were Compositions until step 343).
      ...entriesIn(hooks.registry, "composition").map(([name, entry]) => libChip(name, entry.about, () => fill({ use: name }, `${name} ${onIt}`), entryFace(name, entry, hooks.registry), name)),
      ...spreadsIn(hooks.registry).map(([name, entry]) => libChip(name, entry.about, () => fill(emptyPath(name, hooks.registry), `a ${name} on each of ${where}`, name), entryFace(name, entry, hooks.registry))),
      ...pathsIn(hooks.registry).map(([name, entry]) => {
        const called = entryLabel(name, hooks.registry);
        return libChip(called, entry.about, () => fill(emptyPath(name, hooks.registry), `a ${called} on each of ${where}`, called), entryPicture(`path ${name}`, () => curveOf(name) as ArrangementRoot, hooks.registry, icon("arrange")));
      }),
    ]);
    section("Images", [
      ...EMITTERS.map(({ label, about, root }) => libChip(label, about, () => fill(root, `${label} ${onIt}`, label), entryPicture(label, () => root, hooks.registry, icon("arrange")))),
      ...imagesOffered(hooks.registry).map(([name, entry]) => libChip(entry.label!, entry.about, () => fill({ use: name }, `${entry.label} ${onIt}`), entryFace(name, entry, hooks.registry), name)),
    ]);
    // Groups already in the scene, moved in: each copy then holds that group, one thing edited once.
    if (replace === undefined) {
      const others = Object.keys(definition.arrangements ?? {}).filter((name) => name !== group);
      section("In the scene", others.map((name) => libChip(groupLabel(definition, name, hooks.registry), `Move ${name} into ${where}: each copy holds it`, () => {
        const before = hooks.definition();
        if (edit(movedInto(before, group, name, fit, inner), `${name} moved into ${where}`, before) === undefined) go({ at: "group", group, inner });
      }, entryPicture(JSON.stringify(definition.arrangements![name]), () => definition.arrangements![name]!, hooks.registry, icon("arrange")))));
    }
    if (replace === undefined && holdsLayers(definition, { group, inner }) && Object.keys(isArrangement(level) ? level.each : {}).length > 0) section("Effects", effectsToAdd(definition));
    return box;
  };
  /** What a thing may be put inside: a layout, a component or a composition with slots, a path. */
  const insideChoices = (definition: EntityDefinition, at: Focus & { at: "wrapping" }): HTMLElement[] => {
    const group = at.group;
    const inner = at.inner ?? [];
    const box: HTMLElement[] = [];
    const into = (label: string, entries: readonly (readonly [string, LibraryEntry])[]) => {
      if (entries.length > 0) box.push(el("span", "canvas-family", label), ...entries.map(([name, entry]) => {
        const b = el("button", "chip lib");
        b.type = "button";
        b.ariaDescription = entry.about;
        b.append(entryFace(name, entry, hooks.registry), entry.label ?? name);
        b.addEventListener("click", () => {
          const before = hooks.definition();
          const made = wrappedIn(before, group, inner, name, hooks.registry);
          if (edit(made.definition, `put inside a ${entry.label ?? name}`, before) !== undefined) return;
          // On to what goes beside it.
          go(made.next === undefined ? { at: "group", group: made.group, inner: made.at } : { at: "filling", group: made.group, inner: made.at, replace: made.next });
        });
        return b;
      }));
    };
    // The designs are layouts too, as in Add (step 343).
    into("Layouts", [...entriesIn(hooks.registry, "place").filter(([, entry]) => entry.container !== undefined), ...entriesIn(hooks.registry, "composition"), ...spreadsIn(hooks.registry)]);
    into("Yours", hooks.parts.offered().filter(([name]) => slotsOfEntry(name, hooks.registry).length > 0));
    into("Paths", pathsIn(hooks.registry));
    return box;
  };
  /** How far along its path the copies of `component` sit: once round is 1, and it goes round. */
  const alongRow = (at: string, component: string, ui: Ui): HTMLElement[] => {
    const use = hooks.definition().components?.[component];
    const spec = use === undefined ? undefined : componentProperties(use, hooks.registry).along;
    if (spec === undefined) return [];
    return [linkable(ui, component).row!("along", numberControl({
      label: "offset",
      value: spec.rest,
      scale: { min: 0, max: 1 },
      home: 0,
      key: `focus-along:${at}`,
      head: [el("span", "knob-name", "offset")],
      set: (value, final) => (final || ui.live ? edit(withProperty(hooks.definition(), `${component}.along`, { rest: +(((value % 1) + 1) % 1).toFixed(3) }, hooks.registry)) : undefined),
    }))];
  };
  /** Which of the level's properties to link, once a handle that does several is tapped: a touch opens that row's motions. */
  const asked = (properties: readonly string[]): HTMLElement => el("div", "row-motions asking", ...rows.filter((row) => properties.includes(row.property)).map((row) => {
    const b = chip(row.label, `Link ${row.label}`, () => {
      // A driver in hand goes on it at once.
      if (links().armed(row.property) === undefined) return picking.set(row.property);
      status.textContent = links().link(row.property) ?? "";
    });
    b.prepend(icon("link"));
    return b;
  }));

  /** How far down the drawer was as it was last drawn. */
  let resting = 0;
  /** And along its row of tiles. */
  let restingAlong = 0;
  /** Sizes the pictures of the view drawn to the room they have. */
  const fit: { row?: (() => void) | undefined } = {};
  const draw = () => {
    note();
    lineShown = undefined;
    resting = restingAlong = 0;
    which = undefined;
    paint();
    head.append(hooks.isolate);
    drawTicked();
    float();
    // What it holds may have been shorter until now.
    body.scrollTop = resting;
    // Its tiles as wide as they will be, before it is put back where it was swiped to.
    fit.row?.();
    if (restingAlong > 0) body.querySelector(BAR)!.scrollLeft = restingAlong;
  };
  const paint = () => {
    // The window made narrower or wider: the library is where that has it. Another thing chosen: it is not that which is added to.
    if (adding !== undefined && adding.entity !== hooks.scene.chosen()) adding = undefined;
    if (adding !== undefined && !desk.matches) [focus, opened, valued, adding] = [{ at: "adding", ...(adding.into === undefined ? {} : { into: adding.into }) }, undefined, undefined, undefined];
    else if (focus.at === "adding" && desk.matches) [adding, focus] = [{ entity: hooks.scene.chosen(), ...(focus.into === undefined ? {} : { into: focus.into }) }, { at: "none" }];
    const definition = hooks.definition();
    const was = levelKey(focus);
    focus = valid(definition, focus);
    const entity = hooks.scene.chosen();
    const [came, cameOn] = [shown, drawnEntity];
    if (levelKey(focus) !== was || (drawnEntity !== undefined && entity !== drawnEntity)) [opened, choice] = [undefined, undefined];
    drawnEntity = entity;
    if (focus.at === "step") opened = LAYOUT;
    // One removed, or an edit undone: back to the list of them.
    if (opened === STATES && valued !== undefined && hooks.stateName(valued) === undefined) valued = undefined;
    // A motion taken off: what is left, or the ones to pick from.
    if (opened === MOTIONS && valued !== undefined && valued !== ADD_MOTION && !Object.hasOwn(hooks.definition().racks ?? {}, valued)) valued = undefined;
    // An edit draws the same level again: it stays where it was scrolled to.
    // On a desktop how it is placed, shaped and looks is one view, whichever of them it was come to by.
    const view = desk.matches && (opened === undefined || IN_DESIGN.has(opened)) ? DESIGN : opened ?? "";
    const level = `${levelKey(focus)} ${view} ${opened === SLOTS ? "" : valued ?? ""}`;
    const again = level === drawnLevel;
    trailBefore = new Set(again || besideIt ? [] : came.map((crumb) => `${crumb.entity ?? cameOn} ${JSON.stringify(crumb.to)}`));
    besideIt = false;
    const scrolled = again && asking === undefined ? body.scrollTop : 0;
    // So does a view one of whose tiles was opened or put away, the tiles still there over what is open.
    const viewKey = `${levelKey(focus)} ${view}`;
    const stood = viewKey === drawnBeside ? { top: body.scrollTop, tiles: body.querySelector(".value-tiles") !== null } : undefined;
    drawnBeside = viewKey;
    // And each row of tiles stays where it was swiped to.
    const barred = body.querySelector(BAR)?.scrollLeft ?? 0;
    const swiped = again ? [...body.querySelectorAll(SWIPED)].map((row) => row.scrollLeft) : [];
    const along = again ? body.querySelector(".level-actions")?.scrollLeft ?? 0 : 0;
    drawnLevel = level;
    rows = [];
    standsFor = undefined;
    sections = [];
    strips = [];
    faces = [];
    actions = [];
    following.clear();
    lively = undefined;
    listed = false;
    rowPointed = false;
    wholeRow = false;
    extras = [];
    viewsFound.clear();
    drawLevel(definition);
    if (desk.matches) drawTree(definition);
    // Gone to from the list: it comes in from the side the last one did not leave by.
    if (arriving !== undefined) {
      arrive(body, arriving.from, arriving.way);
      arriving = undefined;
    }
    // A view of the level like its others, the first of them.
    // The shape of a group, itself: how the group is laid on is the group's, a level up.
    const laid = focus.at === "part" && focus.own === true ? undefined : laidOn(definition);
    layerPart = undefined;
    if (laid !== undefined) {
      // Under Appearance where it has one; its Appearance where it has none (a group, a whole entity): never a view called Layer beside the others (the owner, step 281).
      if (sections.some(({ name }) => name === "Appearance")) layerPart = laid;
      else body.append(folding(laid, "Appearance"));
    }
    hooks.thumbs(faces);
    // What it remembers, on every level of the entity but its choices; the scene's root has none.
    if ((focus.at === "none" || focus.at === "part" || focus.at === "group" || (focus.at === "held" && focus.over === undefined)) && hooks.scene.chosen() !== hooks.scene.root()) {
      // Of a component open where it is used, its shapes and motions: its voices and states are changed in its main.
      const inPlace = hooks.parts.open() !== undefined;
      const voice = inPlace ? undefined : voiceAt(definition);
      if (voice !== undefined) {
        body.append(folding(el("section", "level-section", ...(opened === VOICE ? [voiceView(voice)] : [])), VOICE));
        // A voice's own level opens on what it plays.
        if (voice.voice !== undefined) sections.unshift(sections.pop()!);
      }
      // What it remembers (History) is for making motions: not a view of a component, for now (the owner, step 281).
      // What moves it, each with its own settings a level in (the owner, step 305: the Inspector retired on a phone, docs/mockups/inspector-retired.html).
      const motion = opened === MOTIONS ? valued : undefined;
      // With no shape there is nothing to move, nor to be in a state: that comes first.
      const shapeless = focus.at === "none" && Object.keys(definition.components ?? {}).length === 0;
      const first = (message: string) => emptyView(message, { label: "Add a shape", icon: "add", run: () => go({ at: "adding" }) });
      body.append(folding(el("section", "level-section motions-view", ...(opened === MOTIONS ? [shapeless ? first("No shape to move yet") : hooks.motions(scope, motion, (rack) => go(focus, MOTIONS, rack))] : [])), MOTIONS));
      const state = opened === STATES ? valued : undefined;
      const at: StatesAt = {
        ...(state === undefined ? {} : { open: state }),
        ...(scope === undefined ? {} : { scope }),
        pick: (rack) => go(focus, STATES, rack),
        whose: (on) => {
          const { group } = subjectOf(definition, on === "" ? undefined : on, hooks.registry);
          go(on === "" ? { at: "none" } : group === undefined ? { at: "part", component: on } : { at: "group", group }, STATES);
        },
        motion: (rack) => {
          via = state === undefined ? undefined : { state, rack };
          go(focus, MOTIONS, rack);
        },
      };
      if (!inPlace) body.append(folding(el("section", "level-section", ...(opened === STATES ? [shapeless ? first("No shape to give states yet") : hooks.states(at)] : [])), STATES));
    }
    gathered();
    // The views of the row that will be in the band, at once: never the level's own for a frame.
    if (listed && listLevel !== undefined && body.querySelector(".layer-rows") !== null) {
      const at = pointedAt.get(listLevel);
      const card = at === NONE ? undefined : (at === undefined ? undefined : rowCards.get(at)) ?? (wholeRow ? undefined : rowCards.values().next().value);
      rowPointed = card !== undefined;
      if (card !== undefined && ticked === undefined) showRowViews(card);
    }
    stepViews();
    showPair(definition);
    // A view gone into has no list: nothing is pointed at.
    if (several !== undefined && desk.matches) hooks.point({ each: severalRows().flatMap(({ shows, spot }) => (shows === undefined ? [] : [{ entity: shows.entity ?? spot?.entity ?? hooks.scene.chosen(), only: shows.only }])) });
    else if (!listed || body.querySelector(".layer-rows") === null) hooks.point(undefined);
    const open = choicesNow(definition, scope);
    if (open === undefined) choice = undefined;
    // What fills a place, asked for in the drawer: picked there, in place of the level.
    const filled = choice !== undefined && typeof choice === "object" && choice.at === "filling" && open?.content.length === 0 ? valid(definition, choice) : undefined;
    const over = filled !== undefined && fillOver !== undefined && choice === fillOver && desk.matches;
    if (!over) fillOver = undefined;
    if (filled?.at === "filling" && over) addPop.show(picker(fillChoices(definition, filled), true, whichSlots(filled)), filled.inner?.at(-1) ?? filled.group);
    else drawAdding(definition);
    if (filled?.at === "filling" && !over) {
      const inTemplate = filled.replace !== undefined && isEntryUse(levelOf(rootOf(filled.group)!, filled.inner ?? []) as Made);
      const close = inTemplate ? el("button", "fill-done", "Done") : el("button", "fill-close", icon("x"));
      close.type = "button";
      close.title = close.ariaLabel = inTemplate ? "Done" : "Close";
      close.addEventListener("click", () => {
        choice = undefined;
        // Back among the slots, on the one filled.
        const { group, inner = [], replace } = filled;
        if (inTemplate) return landOn([layerId({ in: { group, inner }, key: replace! })], () => go({ at: "group", group, inner }));
        draw();
      });
      const it = picker(fillChoices(definition, filled), true, whichSlots(filled));
      if (inTemplate) it.firstElementChild?.append(close);
      else it.firstElementChild?.prepend(close);
      body.replaceChildren(it);
      who.hidden = true;
    }
    const chosen = JSON.stringify([levelKey(focus), choice]);
    canvas.show(actions, open === undefined || open.content.length === 0 ? undefined : { ...open, keep: chosen === drawnChoice, close: () => {
      choice = undefined;
      canvas.at(undefined);
      draw();
    } });
    if (choice === "blend" && chosen !== drawnChoice) {
      requestAnimationFrame(() => {
        const row = canvas.strip.querySelector<HTMLElement>(".canvas-choice-row");
        if (row !== null) showChosen(row);
      });
    }
    drawnChoice = chosen;
    hooks.preview(strips);
    body.querySelector(".level-actions")?.scrollTo(along, 0);
    // Beside a section is nothing: it is one thing at a time. Nor beside a layer: how it is laid on is there, and the list a step up.
    if (opened === undefined && laid === undefined) fillBeside(beside);
    else beside.hidden = true;
    if (asking !== undefined && rows.length > 0) body.prepend(asked(asking));
    // Asked for from the scene (Add, what could move a handle): it is back to show it.
    if (away !== undefined && askedFor() !== "" && askedFor() !== away) putColumn(false);
    addTabs();
    const inRow = bare && lowered();
    element.toggleAttribute("data-bar", inRow);
    // A view gone into that has no row of its own (a voice, the slots, a motion's settings, a formula) is given the room to show.
    if (bare && !inRow && !again && opened !== undefined && !element.classList.contains("in-state") && (opened !== MOTIONS || valued !== undefined)) settle("mid", element.getBoundingClientRect().height);
    const wide = body.querySelector(BAR);
    if (wide !== null && again) wide.scrollLeft = restingAlong = barred;
    body.scrollTop = resting = !again && asking === undefined && stood?.tiles === true && body.querySelector(".value-tiles") !== null ? stood.top : scrolled;
    for (const row of body.querySelectorAll(SWIPED)) row.scrollLeft = swiped.shift() ?? 0;
    hooks.drawn();
  };
  /** What Add offers, to add to the entity chosen, or in it to the group `into`; and a voice, beside it. */
  const library = (definition: EntityDefinition, into: string | undefined): { readonly panel: HTMLElement; readonly voice: HTMLElement } => {
    // Heard, not seen: no kind of its own.
    const voice = chip("Voice", "Add a sound played by touch", () => {
      const made = hooks.addVoice(into, undefined);
      if (made !== undefined) go({ at: "part", component: made }, VOICE);
    }, "add-voice");
    voice.ariaLabel = "Voice";
    voice.prepend(icon("voice"));
    /** Where it was before what is added was chosen. */
    let before: [Focus, string | undefined, string | undefined, typeof adding] | undefined;
    const panel = addPanel({
      definition,
      registry: hooks.registry,
      // Added to a group, it is nested in it (the owner, step 303: "There's no more add button").
      change: (next) => {
        const refused = edit(into === undefined ? next : { ...next, arrangements: Object.fromEntries(Object.entries(next.arrangements ?? {}).map(([name, root]) => [name, Object.hasOwn(definition.arrangements ?? {}, name) ? root : { ...root, parent: into }])) });
        // Refused, there is nothing new to be on: the card stays, on what it was adding to.
        if (refused !== undefined && before !== undefined) [focus, opened, valued, adding] = before;
        // It says why itself, over what was pressed.
        status.textContent = "";
        return refused;
      },
      announce: hooks.announce,
      parts: hooks.parts.offered,
      things: hooks.scene.things,
      // Added to a group, a thing is nested in it, and an effect is on what is beside it.
      ...(into === undefined ? { effects: () => effectsToAdd(definition, true) } : {}),
      // What is added is chosen: its steps next.
      reveal: (name, root) => {
        before = adding === undefined ? undefined : [focus, opened, valued, adding];
        adding = undefined;
        focus = { at: "group", group: name };
        // A path's own shape, to draw it with.
        if (isCurve(root, hooks.registry)) [opened, valued] = [LAYOUT, undefined];
      },
    });
    return { panel, voice };
  };
  /** Add over the page, while something is added to with panels beside the scene. */
  const drawAdding = (definition: EntityDefinition) => {
    if (adding === undefined) return addPop.shown() ? addPop.hide() : undefined;
    const into = adding.into !== undefined && definition.components?.[adding.into] !== undefined ? adding.into : undefined;
    const { panel, voice } = library(definition, into);
    // The holder made to add to the scene itself is not named: it is not there until it holds something.
    const at = roots();
    const to = into !== undefined ? partLabel(definition, into) : contentsOf(hooks.scene.chosen()).length === 0 ? at[0]!.label : at.at(-1)!.label;
    addPop.show(panel, to, voice);
  };
  const drawLevel = (definition: EntityDefinition) => {
    element.dataset.at = focus.at;
    element.removeAttribute("data-value");
    head.replaceChildren();
    body.replaceChildren();
    scope = undefined;
    const ui = (group: string) => uiFor(definition, group, hooks.registry);
    switch (focus.at) {
      case "none": {
        const { scene } = hooks;
        const root = scene.root();
        const atRoot = scene.chosen() === root;
        const top = atRoot || scene.only() !== undefined;
        head.append(crumbs(roots()));
        // The scene itself holds things, not shapes: one added to it is in a holder of its own, beside the others.
        head.append(chip("＋ Add", "Add a shape or a layout of copies from the library", atRoot ? scene.add : () => go({ at: "adding" }), "add"));
        const itself = hooks.parts.itself();
        if (itself !== undefined) head.append(chip("＋ Library", `Put ${itself.label} in the library`, itself.share, "small"));
        if (hooks.parts.editing !== undefined) head.append(chip("Done", "Back to where this component was opened", hooks.parts.done, "fill"));
        const held = top ? sceneContents() : contentsOf(scene.chosen());
        body.append(held.length > 0 ? layered(definition, held) : emptyView(hooks.parts.editing === undefined ? "This scene is empty" : "This component is empty", { label: "Add a shape", icon: "add", run: atRoot ? scene.add : () => go({ at: "adding" }) }));
        // The scene as a whole has no properties but its effects', which are theirs.
        if (desk.matches && atRoot && held.length > 0) body.append(emptyView("Nothing chosen", { label: "Add a shape", icon: "add", run: scene.add }));
        // What every level has, whatever it is (the owner, step 295): its place first.
        if (!atRoot) {
          const name = scene.chosen();
          body.append(section("Transform", ...(["x", "y"] as const).map((key) => {
            const at = scene.position(name)[key];
            const label = key === "x" ? "across" : "down";
            return numberControl({
              label,
              value: at,
              scale: placeScale(at),
              home: 0,
              zero: true,
              key: `entity:${name}.${key}`,
              head: [el("span", "knob-name", label)],
              set: (value) => {
                scene.move(name, { ...scene.position(name), [key]: value });
                return undefined;
              },
            }).element;
          })));
          body.append(el("div", "focus-tools", allLink()));
        }
        break;
      }
      case "adding": {
        const into = focus.into !== undefined && definition.components?.[focus.into] !== undefined ? focus.into : undefined;
        head.append(crumbs(into === undefined ? [...roots(), { label: "Add" }] : [...downTo(definition, into), { label: partLabel(definition, into), to: { at: "part", component: into } as Focus }, { label: "Add" }]));
        const { panel, voice } = library(definition, into);
        head.append(voice);
        body.append(panel);
        break;
      }
      case "group":
      case "step": {
        const group = focus.group;
        const inner = focus.inner ?? [];
        const root = rootOf(group)!;
        const level = levelOf(root, inner)!;
        const at = focus.at === "step" ? focus.step : undefined;
        const keep = (next: ArrangementRoot) => setLevel(group, inner, next);
        const controls = ui(group);
        const component = inner.length === 0 && !Object.hasOwn(definition.components ?? {}, pathName(group)) ? group : controlName.path(group, inner);
        scope = component;
        const where = crumbs(at === undefined ? trail(definition, group, inner) : [...trail(definition, group, inner), layoutCrumb(group, inner), { label: stepLabel(level, at) }]);
        head.append(where);
        const its = partOf(level);
        head.append(...partChips(its, group, inner));
        const holds = heldCards(definition, group, inner);
        const line = linedBy(level, hooks.registry);
        const bare = isCurve(level, hooks.registry);
        // What every copy holds is a list as the scene's is, added to the same way; what is dealt out to them is filled on the canvas.
        const lists = holds.length > 0 && at === undefined && holdsLayers(definition, { group, inner });
        if (lists) head.append(chip("＋ Add", "Put a shape, another path or a group of the scene on each copy", () => go({ at: "filling", group, inner }), "add"));
        else if (isArrangement(level) && !bare) actions.push(choosingAt({ at: "filling", group, inner }, "Fill", "add"));
        actions.push(choosingAt({ at: "wrapping", group, inner }, "Put inside", "inside"));
        actions.push(...duplicating(definition));
        // What each copy holds, first: what a level is gone through for. Then its properties, closed.
        // Holding nothing yet, one empty row, filled by a touch as an empty slot is.
        const listed: Card[] = holds.length > 0 || !isArrangement(level) || bare ? holds : [{ label: "Fill", face: icon("add"), to: { at: "filling", group, inner }, empty: true }];
        if (listed.length > 0 && at === undefined) {
          const whole: LayerRow | undefined = listed.every((card) => card.empty === true) || plainGroup(definition, { group, inner }) ? undefined
            // A path is a line, and which; what is on it is said to be on its places.
            : { id: WHOLE, whole: true, label: LAYOUT, detail: line === undefined ? "" : entryLabel(line.use, hooks.registry), depth: 0, face: (line === undefined ? undefined : pathPreview(line.use, hooks.registry, level as ArrangementRoot)) ?? (isArrangement(level) ? copiesFace(level) : icon("arrange")), hidden: false, go: () => undefined };
          body.append(layered(definition, listed, { group, inner }, whole, placesSaid(level, hooks.registry)));
        }
        if (at === undefined && inner.length > 0) body.append(...inSlot(group, inner));
        // With no look of its own, how much of it shows is with where it is.
        const opacity = opacityOf(component, controls);
        // A line along its path is how the group looks: with its blend and opacity.
        const stroke = at === undefined ? strokeOf(component, controls, guideOf(level as ArrangementRoot, hooks.registry).some((line) => line.length > 3 && Math.hypot(line[0]!.x - line.at(-1)!.x, line[0]!.y - line.at(-1)!.y) < 0.5)) : [];
        // Of a group and nothing more, how it looks is what it says for all in it: it has no line of its own to draw.
        const hands = at === undefined && isArrangement(level) ? handsOf(group, inner, level, component, controls) : [];
        if (hands.length > 0 && plainGroup(definition, { group, inner })) stroke.splice(0, stroke.length, ...hands);
        else stroke.push(...hands);
        const filter = filters(component);
        if (filter) actions = [];
        const edge = edgeOf(definition, inner.length === 0 ? { key: group } : { in: { group, inner: inner.slice(0, -1) }, key: inner.at(-1)! });
        if (edge.length > 0) actions = [];
        head.append(...edge);
        const looksIt = !isArrangement(level) && partOf(level) === undefined && shapeOf(level as Made, hooks.registry) !== undefined;
        body.append(...(at === undefined ? transform(component, controls, looksIt || stroke.length > 0 || its !== undefined ? [] : opacity) : []));
        const along = alongRow(`${group}/${inner.join("/")}`, component, controls);
        if (!isArrangement(level)) {
          // One thing from the library: a shape's own look, or a composition's knobs.
          const remake = (made: Made) => inner.length > 0 ? keep(made as ArrangementRoot) : setRoot(group, { ...(made as ArrangementRoot), ...(root.parent === undefined ? {} : { parent: root.parent }), ...(root.path === undefined ? {} : { path: root.path }), ...(root.reach === undefined ? {} : { reach: root.reach }) });
          // A root's place is kept beside what is made (`remake`), so it is not written into the shape too.
          const { path: _place, ...unplaced } = level as EntryUse;
          const shape = shapeBody((inner.length > 0 ? level : unplaced) as EntryUse | ShapeMade, linkable(controls, component), remake, `focus:${group}`);
          const knobs = shape ?? (isEntryUse(level) ? knobRows(level, linkable(controls, component), (next) => keep({ ...level, knobs: next }), `focus:${group}`) : madeBody(root as Made, controls, remake, `focus:${group}`));
          // Copies of it: the same view a layout has, with none.
          const copies = () => layouts(group, inner, level);
          // A component is changed where it is edited: here, only what it is used in.
          if (its !== undefined) body.append(...takenView(group, inner, level as EntryUse), ...instanceView(group, inner, level as EntryUse, controls, opacity), ...usePlayed(group, inner, level as EntryUse, controls.live), el("div", "focus-tools", allLink(component)), ...(inner.length === 0 ? [section(LAYOUT, copies())] : []));
          else if (shape === undefined) body.append(section("Shape", knobs, ...along, ...(looksIt ? opacity : [])), section(LAYOUT, copies()), ...(stroke.length > 0 ? [section("Appearance", ...stroke, ...opacity)] : []), givesView(definition, group, inner, level, controls.live), el("div", "focus-tools", allLink(component)));
          else body.append(...looked(knobs, ...along, ...(looksIt ? opacity : [])), ...(filter ? [] : [section(LAYOUT, copies())]), el("div", "focus-tools", allLink(component)));
          break;
        }
        const steps = level.steps ?? [];
        const keys = stepKeys(steps);
        const layout = section(LAYOUT, ...(at === undefined ? [] : [stack(group, inner, level, at as number | "count" | "along")]));
        const step = typeof at === "number" ? steps[at] : undefined;
        if (typeof at === "number" && step !== undefined) {
          const set = (changed: Step | undefined) => {
            const refused = keep({ ...level, steps: changed === undefined ? steps.filter((_, i) => i !== at) : steps.map((s, i) => (i === at ? changed : s)) } as ArrangementRoot);
            if (refused === undefined && changed === undefined) go({ at: "group", group, inner }, LAYOUT);
            return refused;
          };
          // The stack above says which and shows it; its name, off and remove, then only its knobs.
          const onOff = el("button", `focus-chip small${step.off === true ? " off" : ""}`, step.off === true ? "off" : "on");
          onOff.type = "button";
          onOff.title = step.off === true ? "Switch this step on" : "Switch this step off";
          onOff.setAttribute("aria-pressed", String(step.off !== true));
          onOff.addEventListener("click", () => set(switched(step, step.off === true)));
          const drop = el("button", "focus-back danger", icon("trash"));
          drop.type = "button";
          drop.title = drop.ariaLabel = "Remove this step";
          drop.addEventListener("click", () => set(undefined));
          layout.append(el("div", "step-tools", el("b", "", isEntryUse(step) ? step.use : verbOf(step, hooks.registry)), onOff, drop));
          layout.append(stepRow(step, linkable(controls, component, `${keys[at]}.`), { index: at, count: steps.length }, {
            set,
            move: (by) => {
              const refused = keep({ ...level, steps: movedStep(steps, at, by) } as ArrangementRoot);
              if (refused === undefined) go({ at: "step", group, inner, step: Math.min(steps.length - 1, Math.max(0, at + by)) });
              return refused;
            },
          }, `focus:${group}/${inner.join("/")}/${at}`, true));
        } else {
          // One of what it holds, laid out by nothing: how many and which way they face are a layout's.
          const single = at === undefined && level.count === 1 && level.emits === undefined && !steps.some((s) => isEntryUse(s) && entryOf(s.use, hooks.registry).group === "place");
          if (at === undefined) layout.append(layouts(group, inner, level), ...(single ? [] : rules(group, inner, level)));
          if (at !== "along" && !bare && !single) layout.append(...emitRows(group, inner, component, level, controls), countRow(group, inner, level, controls));
          // The layout its copies follow: its knobs at hand, the other steps' a tile away.
          const first = steps.findIndex((s) => isEntryUse(s) && s.off !== true && entryOf(s.use, hooks.registry).group === "place");
          if (at === undefined && first >= 0 && line === undefined) {
            const use = steps[first] as EntryUse;
            // In a slot that gives it a room, it is as large as that.
            const gives = entryOf(use.use, hooks.registry).container !== undefined;
            const filling = inner.length === 0 && level.fit === "fill" && (hooks.registry.room?.w ?? 0) > 0;
            const roomed = gives && ((inner.length > 0 && level.fit !== undefined) || filling) ? ["width", "height"] : [];
            // In the scene: filling it, or as large as it says.
            if (gives && inner.length === 0) {
              const size = el("div", "slot-choice", el("span", "knob-name", "size"), ...([["fill", true], ["own", false]] as const).map(([name, fills]) => {
                const b = el("button", `focus-pattern${fills === (level.fit === "fill") ? " on" : ""}`, name);
                b.type = "button";
                b.setAttribute("aria-label", `size: ${name}`);
                b.setAttribute("aria-pressed", String(fills === (level.fit === "fill")));
                b.addEventListener("click", () => keep(fills ? { ...level, fit: "fill" } as ArrangementRoot : fixedSize(level as ArrangementRoot, hooks.registry.room, hooks.registry)));
                return b;
              }));
              layout.append(size);
            }
            layout.append(knobRows(use, linkable(controls, component, `${keys[first]}.`), (knobs) => keep({ ...level, steps: steps.map((s, i) => (i === first ? { ...use, knobs } : s)) } as ArrangementRoot), `focus:${group}/${inner.join("/")}/${first}`, roomed));
          }
          if (line !== undefined && at === undefined) layout.append(...lineRows(group, inner, level, line, component, controls, keep));
          if (at !== "count" && !bare && !single) layout.append(...along);
          // What each copy is, its size and its colour, is under its own name beside the layout's (docs/mockups/one-layout-view.html).
          if (at === undefined && !bare) layout.append(...(single ? [] : facing(level, line, keep)), stack(group, inner, level, undefined));
        }
        body.append(layout);
        if (stroke.length > 0) body.append(section("Appearance", ...stroke, ...opacity));
        // What it gives each of its slots; and for the whole group, when and how strongly each answers, and what it does.
        if (at === undefined && !bare && hasSlots(definition, { group, inner })) body.append(givesView(definition, group, inner, level, controls.live));
        if (at === undefined) body.append(el("div", "focus-tools", allLink(component)));
        break;
      }
      case "filling":
      case "wrapping":
        // Never where the bar is: a choice made on the canvas (`go`).
        break;
      case "applying": {
        const group = focus.group;
        const inner = focus.inner ?? [];
        const root = rootOf(group)!;
        const level = levelOf(root, inner)!;
        const only = focus.only;
        head.append(crumbs([...trail(definition, group, inner), ...(isArrangement(level) ? [layoutCrumb(group, inner)] : []), { label: only === undefined ? "Apply" : `copy ${only.map((m) => m + 1).join(", ")}` }]));
        body.append(applyStrip(level, ui(group), (made) => {
          // On the copies picked alone: the step added says which (`where`), as one touched while it is open would.
          const added = only !== undefined && isArrangement(made) && isArrangement(level) && (made.steps ?? []).length === (level.steps ?? []).length + 1;
          const next = added ? { ...made, steps: made.steps!.map((step, k) => (k === made.steps!.length - 1 ? { ...step, where: only.map((m) => `i == ${m}`).join(" or ") } : step)) } as ArrangementRoot : made;
          const refused = setLevel(group, inner, next, only === undefined ? `applied to ${inner.at(-1) ?? group}` : `applied to ${only.length} of ${inner.at(-1) ?? group}`);
          // The step just added, opened.
          if (refused === undefined) go(isArrangement(next) ? { at: "step", group, inner, step: (next.steps ?? []).length - 1 } : { at: "group", group, inner });
          return refused;
        }, () => {
          if (setLevel(group, inner, repeatGroup(level, hooks.registry), `${inner.at(-1) ?? group} repeated`) === undefined) go({ at: "group", group, inner });
        }, (entry) => {
          // A motion a touch plays: who, order and what it does, each then to change.
          if (inner.length > 0 || !isArrangement(root) || !Object.hasOwn(PLAYED_MOTIONS, entry)) return false;
          const heard = hooks.heard()[0]!;
          const played = withPlayed(definition, hooks.racks(), group, heard, entry, hooks.registry);
          if (played === undefined) return false;
          const refused = hooks.change(played.definition, played.racks);
          if (refused !== undefined) {
            status.textContent = refused;
            return true;
          }
          hooks.announce(`${entry} on ${group}`, definition);
          hearing.set(group, heard.input);
          go({ at: "group", group }, hasSlots(hooks.definition(), { group, inner: [] }) ? SLOTS : MOTIONS);
          hooks.play();
          return true;
        }, only !== undefined));
        break;
      }
      case "held": {
        const { group, key } = focus;
        const inner = focus.inner ?? [];
        const index = focus.over;
        const root = rootOf(group)!;
        const level = levelOf(root, inner) as Arrangement;
        // A slot nothing fills yet: what its template draws there, kept as the template has it until a number of its own is set.
        const filled = madeAt(root, [...inner, key]);
        const stands = filled === undefined || isHole(filled);
        const held = (stands && isEntryUse(level) ? standsIn(level.use, slotName(key) ?? key, hooks.registry) : filled) as EntryUse | ShapeMade;
        const its = partOf(held as Made);
        const name = isEntryUse(level) ? slotLabel(level, key) : madeName(held as Made, hooks.registry, key);
        const groups = held.over ?? [];
        const chosen = index === undefined ? undefined : groups[index];
        const setHeld = (next: Made, said?: string) => setRoot(group, addedAt(root, inner, { ...placedIn(held as Made), ...next, ...(stands ? { template: true } : {}) } as Made, key, key), said);
        const withGroups = (next: readonly Override[]) => {
          const { over: _over, ...rest } = held as EntryUse & ShapeMade;
          return (next.length === 0 ? rest : { ...rest, over: next }) as Made;
        };
        const base = { at: "held", group, inner, key } as const;
        head.append(crumbs([...trail(definition, group, inner), { label: name, ...(chosen === undefined ? {} : { to: base }) }, ...(chosen === undefined ? [] : [{ label: chosen.name }])]));
        if (chosen === undefined) {
          // The base: change what it is, or take it off.
          if (its !== undefined) head.append(...partChips(its, group, [...inner, key]));
          actions.push(choosingAt({ at: "filling", group, inner, replace: key }, `Change ${slotName(key) ?? key}`, "swap"));
          if (!stands) actions.push(
            choosingAt({ at: "wrapping", group, inner: [...inner, key] }, "Put inside", "inside"),
            ...duplicating(definition),
          );
          if (filters(controlName.each(group, inner, key))) actions = [];
          const edge = edgeOf(definition, { in: { group, inner }, key });
          if (edge.length > 0) actions = [];
          head.append(...edge);
        } else {
          const onOff = chip(chosen.off === true ? "off" : "on", chosen.off === true ? "Switch this group on" : "Switch this group off", () => {
            setHeld(withGroups(groups.map((g, k) => (k === index ? { ...g, off: g.off !== true } : g))));
          }, `small${chosen.off === true ? " off" : ""}`);
          const drop = el("button", "focus-back danger", icon("trash"));
          drop.type = "button";
          drop.title = drop.ariaLabel = `Remove the group ${chosen.name}`;
          drop.addEventListener("click", () => {
            if (setHeld(withGroups(groups.filter((_, k) => k !== index)), `${chosen.name} removed`) === undefined) go(base);
          });
          head.append(onOff, drop);
        }
        // The base and its groups, in order: later over earlier.
        const row = el("div", "focus-chips held-groups");
        row.append(chip(name, `${name} on every copy`, () => go(base), index === undefined ? "on" : ""));
        groups.forEach((g, k) => row.append(chip(g.name, `${g.name}: what it sets, on the copies it picks`, () => go({ ...base, over: k }), `${index === k ? "on" : ""}${g.off === true ? " off" : ""}`)));
        const addGroup = () => {
          const name = freshGroupName(groups);
          if (setHeld(withGroups([...groups, { name, where: PATTERNS[0]!.where, set: {} }]), `${name} added`) === undefined) go({ ...base, over: groups.length });
        };
        const isShape = shapeOf(held as Made, hooks.registry) !== undefined;
        // Groups change a shape's own properties, on some of a path's copies.
        // The base and its groups are a row only once there is a group; adding one is an action, on the canvas (the owner, step 281: "What am I adding?").
        if (isShape && isArrangement(level)) {
          actions.push({ icon: "group", name: "Vary some copies", run: addGroup });
          if (groups.length > 0) body.append(row);
        }
        if (chosen === undefined) body.append(...inSlot(group, [...inner, key]));
        const component = chosen !== undefined ? controlName.over(group, inner, key, chosen) : isShape ? controlName.each(group, inner, key) : controlName.path(group, [...inner, key]);
        scope = component;
        const handed = handedAt(root, [...inner, key]);
        const ui_ = { ...linkable(ui(group), component), handed: chosen === undefined ? takenHere(held as Made, handed, hooks.registry)?.taken ?? {} : {} };
        const opacity = opacityOf(component, ui(group));
        if (chosen === undefined) {
          // The copy touched, by itself: what it shows and where from, and a group of it alone.
          const only = lastCopy;
          const found = only === undefined || definition.components?.[only]?.made !== group ? undefined : located(root, group, only);
          if (only !== undefined && found?.key === key && found.inner.join("/") === inner.join("/")) row.append(chip(`copy ${found.chain.join(".")}`, "This copy alone", () => go({ at: "part", component: only }), "ghost"));
          const shape = shapeBody(held, ui_, (next) => setHeld(next), `held:${group}/${inner.join("/")}/${key}`);
          // What a template draws there, not yet the person's (no control to link or drag by): still what every level has, its place in each copy, its form, how it looks.
          const path_ = `held:${group}/${inner.join("/")}/${key}`;
          const bare = its === undefined && definition.components?.[component] === undefined;
          const parts = bare && shape !== undefined ? shapeSections(held, ui_, (next) => setHeld(next), path_) : undefined;
          const placed = bare && shape === undefined ? placeRows(held as ShapeMade | EntryUse | Arrangement, ui_, (next) => setHeld(next), path_) : undefined;
          if (parts !== undefined) body.append(...(parts.transform.length === 0 ? [] : [section("Transform", ...parts.transform)]), ...(parts.shape.length === 0 ? [] : [section("Shape", ...parts.shape)]), ...(parts.appearance.length === 0 ? [] : [section("Appearance", ...parts.appearance)]));
          else if (placed !== undefined) body.append(section("Transform", ...placed.transform), section(isArrangement(held as Made) ? LAYOUT : "Shape", madeBody(held as Made, ui_, (next) => setHeld(next), path_)), section("Appearance", ...placed.opacity));
          else if (its !== undefined) body.append(...takenView(group, [...inner, key], held as EntryUse), ...transform(component, ui(group), []), ...instanceView(group, [...inner, key], held as EntryUse, ui(group), opacity));
          else body.append(...transform(component, ui(group), shape === undefined ? opacity : []), ...(shape === undefined ? [section(isArrangement(held as Made) ? LAYOUT : "Shape", madeBody(held as Made, ui_, (next) => setHeld(next), path_))] : looked(shape, ...opacity)), ...(chosen === undefined && plainGroup(definition, { group, inner }) && !filters(component) ? [section(LAYOUT, layouts(group, [...inner, key], held as ArrangementRoot))] : []));
          if (its === undefined && shape !== undefined && !stands) sections.find(({ name }) => name === "Appearance")?.element.prepend(...ownOver(held, handed, setHeld, heldLabel(inner.at(-1) ?? group, level, hooks.registry)));
          body.append(el("div", "focus-tools", allLink(component)));
          break;
        }
        // Which copies: a pattern, and the copies as cells, tapped in or out.
        const setWhere = (where: Override["where"], name?: string, weighted = false) =>
          setHeld(withGroups(groups.map((g, k) => {
            if (k !== index) return g;
            const { weighted: _w, ...plain } = g;
            return { ...plain, where, ...(weighted ? { weighted: true } : {}), ...(name === undefined ? {} : { name }) };
          })));
        // A group still named for its pattern (or for a copy) is renamed with it.
        const named = [...PATTERNS, ...FADES].some((p) => p.name === chosen.name) || /^(group \d+|copy [\d.]+|every \d+\w\w( from the \d+\w\w)?)$/.test(chosen.name);
        const rename = (name: string) => (named && !groups.some((g, k) => k !== index && g.name === name) ? name : undefined);
        const patterns = el("div", "focus-patterns");
        const patternChip = (pattern: Pattern, weighted: boolean) => {
          const on = (chosen.weighted === true) === weighted && JSON.stringify(pattern.where) === JSON.stringify(chosen.where);
          const b = el("button", `focus-pattern${on ? " on" : ""}${weighted ? " fade" : ""}`, pattern.label);
          b.type = "button";
          b.ariaDescription = pattern.about;
          b.addEventListener("click", () => setWhere(pattern.where, rename(pattern.name), weighted));
          return b;
        };
        for (const pattern of PATTERNS) patterns.append(patternChip(pattern, false));
        patterns.append(el("span", "focus-pattern-rule"));
        for (const fade of FADES) patterns.append(patternChip(fade, true));
        body.append(patterns);
        const copies = (slotsOf(root, hooks.registry, inner).copies ?? []);
        // The copies of the first of what holds this path: one cell each, its own numbers; a weighted group's shaded by weight.
        const first = copies.filter((c) => c.chain.slice(0, -1).join(".") === (copies[0]?.chain.slice(0, -1).join(".") ?? ""));
        if (first.length > 0 && first.length <= 48) {
          const cells = el("div", "focus-cells");
          cells.style.gridTemplateColumns = `repeat(${first.length}, 1fr)`;
          const weights = first.map((c) => groupWeights([{ ...chosen, off: false }], c.scope, hooks.registry)[0] ?? 0);
          first.forEach((c, k) => {
            const w = weights[k]!;
            const cell = el("button", `focus-cell${chosen.weighted !== true && w > 0 ? " in" : ""}`);
            if (chosen.weighted === true) cell.style.background = `rgba(127, 149, 255, ${w.toFixed(2)})`;
            cell.type = "button";
            cell.title = cell.ariaLabel = chosen.weighted === true ? `Copy ${c.chain.join(".")}: ${Math.round(w * 100)}%` : `Copy ${c.chain.join(".")}: ${w > 0 ? "in" : "not in"} ${chosen.name}`;
            cell.addEventListener("click", () => toggleMember(group, inner, key, index!, c.scope.i!));
            cells.append(cell);
          });
          body.append(cells);
          // Copies tapped by hand, evenly spaced: the pattern they suggest, to use instead.
          const guess = guessed(chosen, first.map((c) => c.scope.i!));
          if (guess !== undefined) {
            const use = el("button", "focus-chip small add", `${guess.name}? Use it`);
            use.type = "button";
            use.title = `Pick ${guess.name} of the copies, as the ones tapped`;
            use.addEventListener("click", () => setWhere(guess.where, rename(guess.name)));
            body.append(el("div", "focus-tools", use));
          }
        }
        // What its copies hold: the shape, or another instead.
        const swap = el("div", "focus-chips focus-swap");
        if (chosen.holds !== undefined) {
          const label = isEntryUse(chosen.holds) ? chosen.holds.use : isShapeMade(chosen.holds) ? chosen.holds.kind : "something";
          swap.append(chip(`⇄ holds ${label} ✕`, `Its copies hold ${key} again`, () => {
            setHeld(withGroups(groups.map((g, k) => {
              if (k !== index) return g;
              const { holds: _h, ...plain } = g;
              return plain;
            })));
          }, "on"));
        } else {
          swap.append(chip(pickingHolds ? "⇄ Holds instead ✕" : "⇄ Holds instead…", `Its copies hold another shape in place of ${key}`, () => {
            pickingHolds = !pickingHolds;
            draw();
          }, pickingHolds ? "on" : "ghost"));
          if (pickingHolds) {
            const now = shapeOf(held as Made, hooks.registry);
            const size = now?.shape.properties?.[componentKind({ kind: now.shape.kind }, hooks.registry).reach ?? ""];
            for (const [name, entry] of [...shapesIn(hooks.registry), ...imagesOffered(hooks.registry)]) {
              if (isEntryUse(held) && held.use === name) continue;
              swap.append(chip(name, entry.about, () => {
                pickingHolds = false;
                const holds: Made = { use: name, ...(typeof size === "number" && entry.knobs?.size !== undefined ? { knobs: { size } } : {}) };
                setHeld(withGroups(groups.map((g, k) => (k === index ? { ...g, holds } : g))), `${chosen.name} holds ${name}`);
              }));
            }
          }
        }
        body.append(swap);
        // None for a composition: groups change a shape's properties.
        const heldGroups = groupBody(held, index!, ui_, (next) => setHeld(next), `held:${group}/${inner.join("/")}/${key}`);
        body.append(...transform(component, ui(group), heldGroups === undefined ? opacity : []));
        if (heldGroups !== undefined) body.append(section("Appearance", heldGroups, ...opacity));
        // What the group sets, made every copy's.
        if (Object.keys(chosen.set).length > 0) {
          const tools = el("div", "focus-tools");
          const promote = el("button", "focus-all", "⤒ Apply to base");
          promote.type = "button";
          promote.title = `Make what ${chosen.name} sets the base's, for every copy, and remove the group`;
          promote.addEventListener("click", () => {
            const of = shapeOf(held as Made, hooks.registry);
            if (of === undefined) return;
            let next: EntryUse | ShapeMade = held;
            for (const [property, value] of Object.entries(chosen.set)) {
              const knob = of.fromKnob[property];
              if (isEntryUse(next) && knob !== undefined) next = { ...next, knobs: { ...(next.knobs ?? {}), [knob]: value } };
              else next = withHeldValue(next, property, value, hooks.registry);
            }
            const { over: _o, ...plain } = next as EntryUse & ShapeMade;
            const left = groups.filter((_, k) => k !== index);
            if (setHeld((left.length === 0 ? plain : { ...plain, over: left }) as Made, `${chosen.name} applied to ${key}`) === undefined) go(base);
          });
          tools.append(promote);
          body.append(tools);
        }
        break;
      }
      case "effect": {
        const name = focus.effect;
        const use = definition.effects![name]!;
        // What is not done to the picture has no place in the order.
        const names = hooks.registry.effects![use.kind]!.view === true ? [name] : Object.keys(definition.effects!);
        head.append(crumbs([...roots(), { label: name }]));
        const off = use.off === true;
        const onOff = chip(off ? "off" : "on", off ? "Switch it on" : "Switch it off", () => void edit(effectSwitched(hooks.definition(), name, off)), `small${off ? " off" : ""}`);
        onOff.setAttribute("aria-pressed", String(!off));
        const drop = el("button", "focus-back danger", icon("trash"));
        drop.type = "button";
        drop.title = drop.ariaLabel = `Take ${name} off`;
        drop.addEventListener("click", () => {
          if (edit(withoutEffect(hooks.definition(), name), `${name} taken off`) === undefined) visit(roots().at(-1)!);
        });
        head.append(onOff, drop);
        const row = el("div", "focus-chips");
        if (names.length > 1) {
          const at = names.indexOf(name);
          for (const [by, label, title] of [[-1, "◂", "Do it earlier"], [1, "▸", "Do it later"]] as const) {
            const it = chip(label, title, () => void edit(effectMoved(hooks.definition(), name, by)), "ghost");
            it.setAttribute("aria-label", title);
            it.disabled = names[at + by] === undefined;
            row.append(it);
          }
        }
        if (row.childElementCount > 0) body.append(row);
        const knobs: HTMLElement[] = [];
        scope = name;
        const linked = linkable(ui(name), name);
        for (const [key, spec] of Object.entries(effectProperties(use, hooks.registry))) {
          const label = spec.label ?? key;
          knobs.push(linked.row!(key, numberControl({
            label,
            value: spec.rest,
            scale: counted(spec.range ?? (spec.type === "angle" ? { min: -180, max: 180 } : { min: Math.min(-200, spec.rest), max: Math.max(200, spec.rest) }), spec.whole),
            home: hooks.registry.effects![use.kind]!.properties[key]!.rest,
            key: `focus-effect:${name}/${key}`,
            head: [el("span", "knob-name", label)],
            set: (value) => edit(withProperty(hooks.definition(), `${name}.${key}`, { rest: value, ...(spec.range === undefined ? {} : { range: spec.range }) })),
          })));
        }
        body.append(section("Effect", ...knobs));
        break;
      }
      case "part": {
        const component = focus.component;
        const use = definition.components?.[component];
        const made = use?.made;
        scope = component;
        // One that holds others is a group: its own shape is a row in it, beside what it holds, with the shape's values; the group's are where it is.
        const holds = made === undefined ? contentsOf(hooks.scene.chosen(), component) : [];
        const kind = use === undefined ? undefined : componentKind(use, hooks.registry);
        // One of no size that only holds others (a pivot) has no shape to list.
        const pivot = use !== undefined && kind?.reach !== undefined && componentProperties(use, hooks.registry)[kind.reach]?.rest === 0 && !links().tags(`${component}.${kind.reach}`).length;
        const group = holds.length > 0 && focus.own !== true;
        const self = holds.length > 0 && focus.own === true;
        // A group in the data (`apart`): its shape is one of what it holds already.
        const real = use?.kind === "pivot";
        if (made === undefined) {
          const itself: Card = { label: SHAPE_NAMES[use?.kind ?? ""] ?? use?.kind ?? "shape", face: icon(componentIcon(use?.kind ?? "")), to: { at: "part", component, own: true }, own: true };
          head.append(crumbs([...downTo(definition, component), ...(self ? [{ label: component, to: { at: "part", component } as Focus }, { label: itself.label }] : [{ label: partLabel(definition, component) }])]));
          if (group) head.append(chip("＋ Add", "Add a shape or a layout of copies to this group", () => go({ at: "adding", into: component }), "add"));
          if (group) body.append(layered(definition, [...(pivot || real ? [] : [itself]), ...holds]));
        }
        else {
          // A copy: the paths it sits in, read from its name, each a crumb to go up to.
          const root = definition.arrangements?.[made];
          const found = root === undefined ? undefined : located(root, made, component);
          const key = found?.key;
          const at = { inner: found?.inner ?? [] };
          head.append(crumbs([...trail(definition, made, at.inner), ...(key === undefined ? [] : [{ label: key, to: { at: "held", group: made, inner: at.inner, key } as Focus }]), { label: key === undefined ? (found?.label ?? copyLabel(component, made)) : `copy ${found!.chain.join(".")}` }]));
          if (root !== undefined && found !== undefined && key !== undefined) {
            const layers = cascade(root, at.inner, key, found.chain, hooks.registry);
            if (layers !== undefined) body.append(cascadeView(layers, (over) => go({ at: "held", group: made, inner: at.inner, key, ...(over === undefined ? {} : { over }) })));
            // A group of this copy alone (docs/mockups/fill-groups.html, 4): what its sliders then set is this copy's.
            const level = levelOf(root, at.inner);
            const held = level !== undefined && isArrangement(level) ? (level.each[key] as EntryUse | ShapeMade | undefined) : undefined;
            const copy = (slotsOf(root, hooks.registry, at.inner).copies ?? []).find((c) => c.chain.join(".") === found.chain.join("."));
            if (held !== undefined && copy !== undefined && level !== undefined && isArrangement(level)) {
              const own = el("button", "focus-all", "＋ Group from this copy");
              own.type = "button";
              own.title = `A group of copy ${found.chain.join(".")}'s place in its path: what you set there changes it, over ${key}`;
              own.addEventListener("click", () => {
                const groups = held.over ?? [];
                const name = `copy ${found.chain.at(-1)}`;
                const next = { ...held, over: [...groups, { name: groups.some((g) => g.name === name) ? `${name} (${groups.length + 1})` : name, where: `i == ${copy.scope.i}`, set: {} }] } as Made;
                if (setLevel(made, at.inner, { ...level, each: { ...level.each, [key]: next } } as ArrangementRoot, `${name} added to ${key}`) === undefined) go({ at: "held", group: made, inner: at.inner, key, over: groups.length });
              });
              body.append(el("div", "focus-tools", own));
            }
          }
        }
        // A copy's properties are its group's to change (above); a shape of the entity's own has its rows here.
        if (use !== undefined && made === undefined) {
          const own: Ui = { registry: hooks.registry, live: true };
          body.append(...(self ? [] : transform(component, own)), ...(group ? [] : looks(component, own, self ? [] : opacityOf(component, own))));
        }
        const tools = el("div", "focus-tools", allLink(component));
        // One of several copies is made by its group, so it is the group that goes: said in words, not a bin beside the copy's name.
        if (made !== undefined && madeCount(definition, made) > 1) tools.append(removes(el("button", "focus-all danger", `Remove ${groupLabel(definition, made, hooks.registry)}`), component));
        else actions.push(...duplicating(definition));
        body.append(tools);
        break;
      }
    }
  };

  draw();
  return {
    element,
    layers,
    actions: canvas.column,
    views,
    choices: canvas.strip,
    choicesAt: (y, x) => canvas.at(y, x),
    get filling() {
      return choice !== undefined && typeof choice === "object" && choice.at === "filling" ? { group: choice.group, inner: choice.inner ?? [], ...(choice.replace === undefined ? {} : { replace: choice.replace }) } : undefined;
    },
    get choosing() {
      return canvas.choosing;
    },
    get focus() {
      return focus;
    },
    get point() {
      return opened === LAYOUT && !element.hidden ? point : undefined;
    },
    set point(n) {
      point = n;
      draw();
    },
    get label() {
      const level = [...shown].reverse().find(({ to, section }) => section === undefined && to !== undefined && JSON.stringify(to) === JSON.stringify(focus));
      return (level ?? shown.at(-1))?.label ?? "";
    },
    get aimed() {
      const at = listed && wholeRow && rowPointed && listLevel !== undefined ? pointedAt.get(listLevel) : undefined;
      const card = at === undefined ? undefined : rowCards.get(at);
      return card === undefined || card.empty === true || (card.to.at !== "held" && card.to.at !== "group") ? focus : card.to;
    },
    lit: (to) => listed && wholeRow && rowPointed && listLevel !== undefined && pointedAt.get(listLevel) === rowId(to),
    choose(to) {
      if (!listed || !wholeRow || listLevel === undefined || !rowCards.has(rowId(to)) || this.lit(to)) return false;
      pointedAt.set(listLevel, rowId(to));
      draw();
      return true;
    },
    enter() {
      const at = listed && rowPointed && listLevel !== undefined ? pointedAt.get(listLevel) : undefined;
      const card = at === undefined ? undefined : rowCards.get(at);
      if (card !== undefined && card.empty !== true) visit(card);
    },
    get section() {
      return opened;
    },
    set(next) {
      // Chosen again, it stays where it is.
      go(next, ...(JSON.stringify(next) === JSON.stringify(focus) ? [opened, valued] as const : []));
    },
    get several() {
      return several !== undefined && desk.matches;
    },
    get ticking() {
      return ticked !== undefined && !desk.matches;
    },
    also(entity, path, component) {
      if (!desk.matches) {
        if (ticked === undefined) return false;
        const { components = {} } = hooks.scene.definition(entity);
        const ids = [`entity ${entity}`];
        if (path !== undefined) path.forEach((_, k) => ids.push(layerId(k === 0 ? { key: path[0]! } : { in: { group: path[0]!, inner: path.slice(1, k) }, key: path[k]! })));
        else for (let at = component; at !== undefined; at = components[at]?.parent) ids.push(layerId({ key: at }));
        const row = listRows.find(({ id, pick }) => pick !== undefined && ids.includes(id));
        if (row !== undefined) tick(row.id);
        return row !== undefined;
      }
      const chosen = hooks.scene.down(hooks.scene.chosen()).at(-1)?.name ?? hooks.scene.chosen();
      const definition = hooks.definition();
      const ways = entity !== chosen ? [placeKey(hooks.scene.definition(entity), entity, { at: "none" })]
        : path !== undefined ? path.map((_, k) => `${entity} ${JSON.stringify(["group", ...path.slice(0, k + 1)])}`)
        : [...waysDown(definition, { at: "part", component: component! }), placeKey(definition, entity, { at: "part", component: component! })].filter((key) => key.startsWith(`${entity} ["part"`));
      // The one beside what is chosen, however deep in it was touched; else the outermost.
      const within = (key: string) => JSON.stringify((JSON.parse(key.slice(key.indexOf(" [") + 1)) as string[]).slice(1, -1));
      const id = (treeHere.startsWith(`${entity} [`) ? ways.find((key) => within(key) === within(treeHere) && treeRows.some((row) => row.id === key)) : undefined) ?? ways.find((key) => treeRows.some((row) => row.id === key));
      if (id === undefined) return false;
      picked_(id, "one");
      return true;
    },
    group() {
      if (!desk.matches) return false;
      if (several !== undefined) groupSeveral();
      else treeRows.find((row) => row.id === treeHere)?.group?.();
      return true;
    },
    remove() {
      if (several !== undefined && desk.matches) {
        removeSeveral();
        return true;
      }
      const definition = hooks.definition();
      const at = layerHere(definition);
      if (at === undefined) return false;
      if (at.in === undefined) remove(at.key);
      else if (takeOff(at) === undefined) go({ at: "group", group: at.in.group, inner: at.in.inner });
      return true;
    },
    duplicate() {
      if (several !== undefined && desk.matches) return false;
      const [action] = duplicating(hooks.definition());
      action?.run();
      return action !== undefined;
    },
    get adding() {
      return adding !== undefined || focus.at === "adding";
    },
    out() {
      if (addPop.shown()) return addPop.close();
      if (ticked !== undefined) {
        ticked = undefined;
        return draw();
      }
      if (several !== undefined && desk.matches) {
        several = undefined;
        return draw();
      }
      // Beside a component of a layout is the layout.
      if (focus.at === "held") {
        besideIt = true;
        pointedAt.delete(whereOf({ at: "group", group: focus.group, inner: focus.inner ?? [] }));
      }
      const above = shown.at(-2);
      if (above !== undefined && (opened !== undefined || above.section !== undefined)) visit(above);
      else {
        const name = focus.at === "part" ? focus.component : focus.at === "group" && (focus.inner ?? []).length === 0 ? focus.group : undefined;
        const holder = name === undefined ? undefined : nestedIn(hooks.definition(), name);
        const on = name === undefined ? undefined : voicedBy(hooks.definition(), name);
        go(on ?? (holder === undefined ? steppedOut(focus) : { at: "part", component: holder }));
      }
    },
    ask(properties = rows.map((row) => row.property)) {
      const here = properties.filter((property) => links().has(property));
      if (here.length === 0) return;
      // A side's own handle: that side alone.
      for (const property of here) if (sideAlone(property)) freed.add(lockKey(property.slice(0, property.lastIndexOf("."))));
      // One property: its motions at once, or put away again.
      if (here.length === 1) return picking.set(picked === here[0] ? undefined : here[0]);
      asking = asking?.join() === here.join() ? undefined : here;
      picked = undefined;
      draw();
    },
    get picking() {
      return picked === undefined ? undefined : heldBy(picked);
    },
    get hearing() {
      if (focus.at !== "group") return undefined;
      const definition = hooks.definition();
      const { group, inner = [] } = focus;
      const level = definition.arrangements?.[group] === undefined ? undefined : levelOf(definition.arrangements[group]!, inner);
      const plays = level !== undefined && isEntryUse(level) ? playedIn(level, hooks.registry) : undefined;
      if (plays !== undefined) return heardFor(plays.definition, plays.group, plays.racks, `${group}/${inner.join("/")}`).chosen?.input;
      if (inner.length > 0) return undefined;
      return definition.arrangements?.[focus.group] === undefined ? undefined : heardFor(definition, focus.group).chosen?.input;
    },
    showMotion(rack) {
      go(focus, MOTIONS, rack);
    },
    showWhole() {
      // On a larger screen too: out of the view that is open, to the first.
      carried = undefined;
      go(focus);
    },
    showStates(key) {
      go(focus, STATES, key);
    },
    shows(component) {
      return hooks.definition().components?.[component] === undefined ? [] : valuesShown(component, measuringOf(component)).filter((row) => row.sets === undefined);
    },
    get stating() {
      return opened !== STATES ? undefined : valued === undefined ? {} : { at: valued };
    },
    linked(property) {
      picked = undefined;
      asking = undefined;
      const floats = (rich && valued === undefined) || held?.key === property;
      after = floats ? property : undefined;
      const still = inSight(property);
      draw();
      if (!still) {
        showRow(property);
        if (floats) draw();
      }
    },
    get scope() {
      return scope;
    },
    get one() {
      const taking = opened === VALUES ? keysOf(focus) : undefined;
      const i = taking === undefined ? undefined : shownCopy(`${taking.group}/${taking.keys.join("/")}`);
      return taking?.keys.length !== 1 ? undefined : { group: taking.group, i };
    },
    get viewing() {
      return opened !== undefined;
    },
    get tall() {
      return rich && !desk.matches && !element.hidden;
    },
    get raised() {
      if (living === undefined || element.hidden) return { t: this.tall ? 1 : 0, overMid: 0, overHigh: 0 };
      const { mid, high } = heights();
      return { t: Math.min(1, Math.max(0, (living - mid) / Math.max(high - mid, 1))), overMid: living - mid, overHigh: living - high };
    },
    get value() {
      return element.hidden || focus.at === "none" ? undefined : valued;
    },
    get voice() {
      return element.hidden || opened !== VOICE ? undefined : voiceAt(hooks.definition());
    },
    get line() {
      return element.hidden || lineShown === undefined ? undefined : { component: lineShown, pose: linePose };
    },
    get view() {
      return element.hidden || focus.at === "none" ? undefined : opened;
    },
    get placingWhole() {
      return !element.hidden && focus.at === "none" && opened === "Transform";
    },
    home() {
      visit(roots()[0]!);
    },
    tick(values) {
      if (!begun) {
        begun = true;
        enrich(height);
        for (const query of [upright, desk]) query.addEventListener("change", () => {
          enrich(height);
          // The list is in the bar or out of it.
          draw();
        });
      }
      for (const row of rows) {
        const value = row.now === undefined ? undefined : row.read?.(values) ?? values[row.property];
        if (value === undefined) continue;
        row.now!(value);
        following.get(row.property)?.();
      }
      lively?.(values);
    },
    pick(component) {
      const group = hooks.definition().components?.[component]?.made;
      if (group === undefined) return false;
      // Among the copies of the level open, if it is one of them; else of the group itself.
      const open = "group" in focus && focus.group === group && "inner" in focus ? focus.inner ?? [] : [];
      const inner = copyOf(component, group, open) === undefined ? [] : open;
      const i = copyOf(component, group, inner);
      const level = levelOf(rootOf(group)!, inner);
      if (i === undefined || level === undefined || !isArrangement(level)) return false;
      go({ at: "applying", group, inner, only: [i] });
      return true;
    },
    touched(component) {
      lastCopy = component;
      if (focus.at === "applying" && focus.only !== undefined) {
        // Several being picked: this one in or out; the last one out, and none are.
        const i = copyOf(component, focus.group, focus.inner ?? []);
        if (i === undefined) return false;
        const only = focus.only.includes(i) ? focus.only.filter((m) => m !== i) : [...focus.only, i].sort((a, b) => a - b);
        go(only.length === 0 ? { at: "group", group: focus.group, inner: focus.inner ?? [] } : { ...focus, only });
        return true;
      }
      const taking = opened === VALUES ? keysOf(focus) : undefined;
      if (taking !== undefined && taking.keys.length > 0) {
        // Its values shown: the copy touched is the one they are of.
        const i = copyOf(component, taking.group, taking.keys.slice(0, -1));
        if (i === undefined || hooks.definition().components?.[component]?.made !== taking.group) return false;
        copyShown = { at: `${taking.group}/${taking.keys.join("/")}`, i };
        draw();
        hooks.moved(focus);
        return true;
      }
      if (focus.at === "step" && typeof focus.step === "number") return stepTouched(component, focus.group, focus.inner ?? [], focus.step);
      if (focus.at !== "held" || focus.over === undefined) return false;
      const definition = hooks.definition();
      if (definition.components?.[component]?.made !== focus.group) return false;
      const root = definition.arrangements?.[focus.group];
      const found = root === undefined ? undefined : located(root, focus.group, component);
      const inner = focus.inner ?? [];
      if (root === undefined || found === undefined || found.key !== focus.key || found.inner.join("/") !== inner.join("/")) return false;
      const copy = (slotsOf(root, hooks.registry, inner).copies ?? []).find((c) => c.chain.join(".") === found.chain.join("."));
      if (copy === undefined) return false;
      toggleMember(focus.group, inner, focus.key, focus.over, copy.scope.i!);
      return true;
    },
    deselect,
    refresh() {
      const before = JSON.stringify(focus);
      draw();
      if (JSON.stringify(focus) !== before) hooks.moved(focus);
    },
  };
}

/** The component a group is the main or an instance of. */
const componentOfGroup = (root: ArrangementRoot | undefined): string | undefined => root?.main ?? (root !== undefined && isEntryUse(root) ? root.use : undefined);
/** What a group is called: its name, and how many copies it lays. */
function groupLabel(definition: EntityDefinition, group: string, registry: Registry): string {
  const root = definition.arrangements?.[group];
  // A main and its instances go by the component's name, numbered where there are several.
  const its = componentOfGroup(root);
  if (its !== undefined && registry.entries?.[its]?.group === "component") {
    const same = Object.entries(definition.arrangements!).filter(([, other]) => componentOfGroup(other) === its);
    const n = [...same.filter(([, { main }]) => main !== undefined), ...same.filter(([, { main }]) => main === undefined)].findIndex(([name]) => name === group) + 1;
    return `${registry.entries[its].label ?? group}${n > 1 ? ` ${n}` : ""}`;
  }
  if (isCurve(root, registry)) return group;
  const count = root !== undefined && isArrangement(root) && typeof root.count === "number" ? root.count : madeCount(definition, group);
  return count > 1 ? `${group} ×${count}` : group;
}

/** A layout made to fill a room, where there is none to fill: at its own size. */
/** The slot a name on the way down stands for: what `slotKey` made it from. */
/** The components made in the slot `key` of a template at `place`, by how they are named: what a template is made of says nothing else of which slot each is in. What it matches of one is the place it is in. */
const madeInSlot = ({ inner }: Place, key: string): RegExp => new RegExp(`^${[...inner, key].map((one) => `.*?\\d ${(slotName(one) ?? one).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?= |$)`).join("")}`);
/** Where what is let go of over a slot goes. */
const inSlotAt = (place: Place, key?: string): LayerList => ({ list: `slot:${JSON.stringify([place.group, ...place.inner, ...(key === undefined ? [] : [key])])}`, place, slot: key === undefined ? {} : { key } });
const slotName = (key: string): string | undefined => /^\[(.*)\]$/.exec(key)?.[1];
const plainly = ({ fit: _fit, ...made }: Arrangement): Arrangement => made;

/** The sections whose numbers are a tile each, and one at a time. */
/** The view of every value a level has. */
const ALL = "All";
/** The part of the Appearance that is of all of it: its opacity and its blend. */
const OF_ALL = "whole";
/** What a layout gives each of its slots (web/ui/slots.ts). */
const SLOTS = "Slots";
/** The view of a component's values: what it reads, and who says it. */
const VALUES = "Values";
/** How the copies of a thing are laid out: the same view of one thing, a line and copies of anything. */
const LAYOUT = "Layout";
/** Which way copies face, and the step that turns them so. */
const FACING = { "as drawn": undefined, outward: "face out", along: "face along" } as const;
const MOTIONS = "Motions";
/** Under Motions, in place of a motion's name: the ones to add. */
export const ADD_MOTION = "＋";
const STATES = "States";
const VOICE = "Voice";
/** The views of where a thing is in what holds it, and not of the thing. */
const IN_SCENE: ReadonlySet<string> = new Set(["Transform", "Slot"]);
/** The views of how a thing looks, one on a desktop, and what that is called. */
const DESIGN = "Design";
/** The most shapes a component is pictured by. */
const MOST_DRAWN = 120;
const IN_DESIGN: ReadonlySet<string> = new Set(["Transform", "Shape", "Appearance"]);
/** The one row a view is, at the drawer's lowest and its usual height. */
const BAR = ".low-bar, .value-tiles.scroll-x";
/** The rows of a view swiped along, each kept where it was as the view is drawn again. */
const SWIPED = ".played-tiles, .slot-chips, .layout-tiles, .chart-pads";
const BY_VALUE: ReadonlySet<string> = new Set(["Transform", "Shape", "Appearance", "Effect", "Sound", LAYOUT]);

/** An action on the canvas with its choices open: one that is a place gone to, or one by name. */
type Choice = (Focus & { at: "filling" | "wrapping" }) | "blend";

/** The level a focus is on: the same for a group and a step of it opened, so going between them keeps its place. */
/** The row of a list that is what `to` goes to. */
function rowId(to: Focus): string {
  if (to.at === "held") return JSON.stringify([to.group, ...(to.inner ?? []), to.key]);
  if (to.at === "group" && to.inner !== undefined) return JSON.stringify([to.group, ...to.inner]);
  return "";
}
/** The effects on the whole scene, told apart where they are pictures alone. */
const EFFECT_ICONS: Readonly<Record<string, IconName>> = { camera: "camera", adjust: "adjust", kaleidoscope: "form", trails: "ribbon", bloom: "glow", contour: "halo" };
/** The row that is the layout itself, over what it holds. */
const WHOLE = "whole";

function levelKey(focus: Focus): string {
  if (focus.at === "group" || focus.at === "step") return JSON.stringify(["level", focus.group, focus.inner ?? []]);
  return JSON.stringify(focus);
}

/**
 * What a touch in the scene goes to from `focus`, a level at a time
 * (docs/mockups/nested-links.html): a group first, then the path in it that
 * was touched, then what that holds. `path` is the names down to what was
 * touched, `holds` whether the last is what a path's copies hold rather than
 * a path. Touched in another branch, the level where they part.
 */
export function steppedInto(focus: Focus, group: string, path: readonly string[], holds: boolean): Focus {
  if (!("group" in focus) || focus.group !== group) return { at: "group", group };
  const here = focus.at === "held" ? [...(focus.inner ?? []), focus.key] : focus.inner ?? [];
  let shared = 0;
  while (shared < here.length && here[shared] === path[shared]) shared++;
  const to = path.slice(0, shared + 1);
  if (holds && to.length === path.length) return { at: "held", group, inner: to.slice(0, -1), key: to.at(-1)! };
  return { at: "group", group, inner: to };
}

/** What an opened step is called in the trail. */
function stepLabel(level: ArrangementRoot, step: number | "count" | "use" | "along"): string {
  if (step === "count") return isArrangement(level) && level.emits !== undefined ? "throws" : "how many";
  if (step === "along") return "offset";
  if (typeof step === "string") return step;
  const it = isArrangement(level) ? level.steps?.[step] : undefined;
  return it !== undefined && isEntryUse(it) ? it.use : "step";
}

/** What a touch outside goes back to: a level up, and from a group to nothing. */
export function steppedOut(focus: Focus): Focus {
  if (!("group" in focus)) return { at: "none" };
  const { group } = focus;
  const inner = focus.inner ?? [];
  if (focus.at === "held") return focus.over === undefined ? { at: "group", group, inner } : { at: "held", group, inner, key: focus.key };
  if (focus.at !== "group") return { at: "group", group, inner };
  return inner.length === 0 ? { at: "none" } : { at: "group", group, inner: inner.slice(0, -1) };
}

/** A made component's name as a person reads it: "circle 8 dot" in the group circle is copy 8's dot. */
function copyLabel(component: string, group: string): string {
  if (!component.startsWith(`${group} `)) return component;
  const match = /^(\d+)(?: (.+))?$/.exec(component.slice(group.length + 1));
  if (match === null) return component;
  return match[2] === undefined || match[2] === group ? `copy ${match[1]}` : `copy ${match[1]} · ${match[2]}`;
}

/** A crumb: what it says, and where a tap on it goes (none for the last, which is where the bar is). */
interface Crumb {
  readonly label: string;
  readonly to?: Focus;
  /** The section of it, if the crumb is one. */
  readonly section?: string;
  /** The value of that section, by its row's key. */
  readonly value?: string;
  /** The entity it is on, where that may be another than the one chosen. */
  readonly entity?: string;
  /** It is a group and nothing more: marked so where it is the one gone into. */
  readonly group?: true;
}

/** The shape of the entity's own that a shape or a group of it is nested in, if it is. */
export function nestedIn(definition: EntityDefinition, name: string): string | undefined {
  const parent = (definition.arrangements?.[name] ?? definition.components?.[name])?.parent;
  return parent === undefined || definition.components?.[parent] === undefined || definition.components[parent]!.made !== undefined ? undefined : parent;
}

/** Cards by their place, those with none after. */
const inOrder = (cards: readonly Card[]): Card[] => [...cards.filter((card) => card.layer !== undefined).sort((a, b) => a.layer!.at - b.layer!.at), ...cards.filter((card) => card.layer === undefined)];

/** Something a level holds, as a card: a touch goes to it. */
interface Card {
  readonly label: string;
  readonly face: Node;
  readonly to: Focus;
  readonly entity?: string;
  /** Switched off. */
  readonly off?: boolean;
  /** A slot nothing fills yet. */
  readonly empty?: true;
  /** The slot it is in, by its key there: called by the slot's name, with what is in it beside that. */
  readonly slot?: { readonly at: Place; readonly key: string; readonly holds?: string };
  /** A slot not filled, drawn as what its template holds there until then. */
  readonly standing?: true;
  /** An entity's, to hide it in Edit. */
  readonly eye?: EntityCard;
  /** Its place among those it can be put in front of or behind, the front 0. */
  readonly layer?: { readonly at: number };
  /** How it blends, where that was chosen. */
  readonly blend?: string;
  /** What a touch does, where it is not to go to it. */
  readonly run?: () => void;
  /** The component open where it is used: put, hidden and taken away as the instance it is, once it is shut. */
  readonly core?: true;
  /** The shape of the group it is listed in, itself: no layer to hide, move or remove apart from the group. */
  readonly own?: true;
}

/** What a kind's shape is called as a row of its own, where that is not the kind's name. */
/** The level of a component open at `inner` that it is gone into at: the one group it is, or all of it where it is several things. */
export function coreAt(root: ArrangementRoot, inner: readonly string[]): readonly string[] {
  const made = madeAt(root, inner);
  const held = made === undefined || !isArrangement(made) ? [] : Object.entries(made.each);
  return held.length === 1 && isArrangement(held[0]![1]) ? [...inner, held[0]![0]] : inner;
}

const SHAPE_NAMES: Readonly<Record<string, string>> = { disc: "circle" };

/**
 * Where a made component sits in its group, read from its name ("ring 3 ring
 * 2 star" in the group ring: copy 3's ring, its copy 2's star): the nested
 * paths down to it, and how it reads ("star · copy 3.2").
 */
export function located(root: ArrangementRoot, group: string, component: string): { inner: string[]; label: string; key: string | undefined; chain: number[] } | undefined {
  if (!component.startsWith(`${group} `)) return undefined;
  let rest = component.slice(group.length + 1);
  let made: Made | undefined = pathAt(root, []);
  const inner: string[] = [];
  const copies: string[] = [];
  let last = group;
  let held_: string | undefined;
  while (made !== undefined && isArrangement(made)) {
    const match = /^(\d+)(?: (.+))?$/.exec(rest);
    if (match === null) return undefined;
    copies.push(match[1]!);
    const after = match[2];
    if (after === undefined) break;
    // The longest name the copy holds that the rest begins with.
    const key: string | undefined = Object.keys(made.each).filter((name) => after === name || after.startsWith(`${name} `)).sort((a, b) => b.length - a.length)[0];
    if (key === undefined) return undefined;
    last = key;
    const held: Made = made.each[key]!;
    if (!isArrangement(held)) {
      held_ = key;
      break;
    }
    inner.push(key);
    made = held;
    rest = after.slice(key.length + 1);
  }
  return { inner, label: `${last} · copy ${copies.join(".")}`, key: held_, chain: copies.map(Number) };
}

/** A pattern a group picks with: its chip, the name it gives the group, and its `where`. */
interface Pattern {
  readonly label: string;
  readonly name: string;
  readonly about: string;
  readonly where: Override["where"];
}

/** Weighted patterns (docs/mockups/fill-groups.html, 3): each copy in by a weight, after Blender's vertex weights. */
const FADES: readonly Pattern[] = [
  { label: "first → last", name: "fading on", about: "all on the first copy, none on the last", where: "1 - u" },
  { label: "middle out", name: "the middle", about: "most in the middle of the copies, none at the ends", where: "1 - abs(u * 2 - 1)" },
  { label: "wave", name: "a wave", about: "rising and falling once round the copies", where: "0.5 + 0.5 * cos(t * tau)" },
  { label: "random", name: "scattered", about: "each copy by a weight of its own, the same each time", where: "hash(i * 7 + 11)" },
];

const ORDINAL = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

/**
 * The pattern copies tapped by hand suggest (docs/mockups/fill-groups.html, 5):
 * two or more, evenly spaced (the 1st and 3rd: every 2nd), when that pattern
 * picks more than they are. Undefined for anything else.
 */
function guessed(group: Override, all: readonly number[]): Pattern | undefined {
  if (typeof group.where !== "string" || !/^i == \d+( or i == \d+)+$/.test(group.where)) return undefined;
  const members = [...group.where.matchAll(/i == (\d+)/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  const gap = members[1]! - members[0]!;
  if (gap < 2 || members.some((m, k) => k > 0 && m - members[k - 1]! !== gap)) return undefined;
  const start = (members[0]! % gap) + 1;
  if (all.filter((i) => i % gap === start - 1).length === members.length) return undefined;
  const name = `every ${ORDINAL(gap)}${start === 1 ? "" : ` from the ${ORDINAL(start)}`}`;
  return { label: name, name, about: name, where: { use: "every other", knobs: { every: gap, start } } };
}

/** The patterns a group of copies picks with (docs/mockups/fill-groups.html, 2), after a drum machine's conditions: the select entries, set. */
const PATTERNS: readonly Pattern[] = [
  { label: "1:2", name: "every 2nd", about: "the 1st of every 2", where: { use: "every other", knobs: { every: 2, start: 1 } } },
  { label: "2:2", name: "every 2nd from the 2nd", about: "the 2nd of every 2", where: { use: "every other", knobs: { every: 2, start: 2 } } },
  { label: "1:3", name: "every 3rd", about: "the 1st of every 3", where: { use: "every other", knobs: { every: 3, start: 1 } } },
  { label: "first", name: "the first", about: "the first copy", where: "i == 0" },
  { label: "half", name: "the first half", about: "the first half of the copies", where: { use: "first part", knobs: { share: 0.5 } } },
  { label: "25%", name: "a scattered quarter", about: "a quarter of the copies, scattered", where: { use: "random part", knobs: { share: 0.25 } } },
];

/** A name for a new group: its pattern's, or "group 2" … if that is taken. */
function freshGroupName(groups: readonly Override[]): string {
  const taken = new Set(groups.map((g) => g.name));
  if (!taken.has(PATTERNS[0]!.name)) return PATTERNS[0]!.name;
  for (let k = 2; ; k++) if (!taken.has(`group ${k}`)) return `group ${k}`;
}

/** A layer of a copy's cascade: the base or one group, what it sets that the copy shows, and whether it picks the copy. */
interface Layer {
  readonly name: string;
  readonly over: number | undefined;
  readonly picks: boolean;
  readonly values: readonly { readonly label: string; readonly value: string; readonly overruled: boolean }[];
}

/**
 * Where a copy's values come from (docs/mockups/fill-groups.html, 4), as
 * DevTools' Computed: the base, then each group in order, a value struck
 * when a later group that picks the copy sets it too. The base shows only
 * what some group sets; a group that does not pick it says so.
 */
function cascade(root: ArrangementRoot, inner: readonly string[], key: string, chain: readonly number[], registry: Registry): Layer[] | undefined {
  const level = inner.length === 0 ? root : pathAt(root, inner);
  if (level === undefined || !isArrangement(level)) return undefined;
  const held = level.each[key];
  if (held === undefined || isArrangement(held)) return undefined;
  const groups = (held as EntryUse | ShapeMade).over ?? [];
  if (groups.length === 0) return undefined;
  const of = shapeOf(held, registry);
  if (of === undefined) return undefined;
  const copy = (slotsOf(root, registry, inner).copies ?? []).find((c) => c.chain.length === chain.length && c.chain.every((n, k) => n === chain[k]));
  if (copy === undefined) return undefined;
  const weights = groupWeights(groups, copy.scope, registry);
  const picks = weights.map((w) => w > 0);
  const rows = shapeRowsOf(of);
  const labelOf = (property: string) => rows.find((r) => r.key === property)?.label ?? property;
  const show = (value: unknown) => (typeof value === "number" ? String(+value.toFixed(2)) : String(value));
  // The last layer that sets each property wholly for this copy: what is before it is overruled (a weighted one mixes, and overrules nothing).
  const winner = new Map<string, number>();
  groups.forEach((g, k) => {
    if (weights[k] === 1) for (const property of Object.keys(g.set)) winner.set(property, k);
  });
  const touched = [...new Set(groups.flatMap((g) => Object.keys(g.set)))];
  const layers: Layer[] = [{ name: key, over: undefined, picks: true, values: touched.map((property) => ({ label: labelOf(property), value: show(rows.find((r) => r.key === property)?.base ?? ""), overruled: winner.has(property) })) }];
  groups.forEach((g, k) => {
    const w = weights[k] ?? 0;
    layers.push({ name: g.weighted === true && w > 0 && w < 1 ? `${g.name} ×${+w.toFixed(2)}` : g.name, over: k, picks: picks[k] === true, values: Object.entries(g.set).map(([property, value]) => ({ label: labelOf(property), value: show(value), overruled: picks[k] === true && winner.has(property) && winner.get(property)! > k })) });
  });
  return layers;
}

function cascadeView(layers: readonly Layer[], open: (over: number | undefined) => void): HTMLElement {
  const box = el("div", "focus-cascade");
  for (const layer of layers) {
    const line = el("button", `cascade-layer${layer.picks ? "" : " none"}`, el("span", "cascade-name", layer.name));
    line.type = "button";
    line.title = `Open ${layer.name}`;
    if (!layer.picks) line.append(el("span", "cascade-value", "not this copy"));
    else if (layer.values.length === 0) line.append(el("span", "cascade-value", "sets nothing yet"));
    else for (const v of layer.values) line.append(el(v.overruled ? "s" : "span", "cascade-value", `${v.label} ${v.value}`));
    line.addEventListener("click", () => open(layer.over));
    box.append(line);
  }
  return box;
}
