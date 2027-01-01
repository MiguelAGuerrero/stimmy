/// <reference types="vite/client" />
// Run the scene and draw every entity in it, in CSS pixels.
//
// This file is a consumer of the modulation library, not part of it. Gestures
// on an entity and the keys only record what is
// held and set. A loop reads them once per display frame, steps the scene
// 120 times a second for the time that has passed (web/stepper.ts), gives
// every shape its entity's exposed values at the latest step, and draws. When nothing is changing the loop does no stepping and no drawing.
//
// The editor around it is in ui/: a shell of docked panels on a desktop and
// tabbed drawers on a phone (ui/shell.ts), in Edit or in Play.

import * as THREE from "three/webgpu";
import type { Patch, State } from "../src/core/index.ts";
import { pressedBefore, pressedNow } from "./ui/add-pop.ts";
import { compile, resolve, createState, step } from "../src/core/index.ts";
import { drawScene } from "./render/draw.ts";
import { createInset, type Frame } from "./render/inset.ts";
import { createPreviews } from "./render/previews.ts";
import { softness } from "./render/shapes.ts";
import { createPicture, effectsNow, type EffectNow } from "./render/effects.ts";
import { createPace } from "./render/pace.ts";
import { createHand } from "./ui/hand.ts";
import { decorateIcons, icon } from "./ui/icons.ts";
import { withReach } from "./ui/reach.ts";
import { hasPoints, pointsOf, relaid, withPoint, withPointAt } from "./ui/curve.ts";
import { heightAt, topsOf, type Tops } from "./ui/slot-tops.ts";
import { movedPoint, VALUES, withGiven } from "./ui/slots.ts";
import { createFingerTaps } from "./ui/finger-taps.ts";
import { HOLD_AFTER, attachGestures, createDoubles, startDrag } from "./ui/gestures.ts";
import { attachSurfaces } from "./ui/surfaces.ts";
import { attachShell, PHONE } from "./ui/shell.ts";
import { DESK, WIDE } from "./room.ts";
import type { Pointed } from "./ui/layers-panel.ts";
import type { TempoHooks } from "./ui/tempo-control.ts";
import { attachTransport, clock } from "./ui/transport.ts";
import { STEP, stepsFor } from "./stepper.ts";
import { createTimeline, type TimelineProperty } from "./ui/timeline.ts";
import { effectKnobs, knobPages, type Knob } from "./ui/entity-graph.ts";
import { createConsole } from "./ui/console.ts";
import { attachProject } from "./ui/project.ts";
import { redrawn } from "./ui/motion.ts";
import { behaviourCard, behavioursOn, ENDS } from "./ui/behaviours.ts";
import { addMapping, mappingCard, mappingsIn } from "./ui/mappings.ts";
import { createHistory, MEMORY_COLOURS, remembers, type History, type Remembered } from "./ui/history.ts";
import { machineAt } from "./ui/machines.ts";
import { chartKey, chartWord, createStateChart, subjectOf } from "./ui/state-chart.ts";
import { createStateBand } from "./ui/state-band.ts";
import { movedByState } from "./ui/chart-edits.ts";
import { roomed, settled } from "./ui/formula-edits.ts";
import { asFormula, expressionView, formulaText, timesOf, type ExpressionHooks } from "./ui/expression-view.ts";
import { EVENT_INPUTS, expressionOf, firstAmount, isNamed, racksByWord, READINGS, termOf, unnamed, valueAt, withExpression, withNamed, withPart, withTerm, type Value, type Written } from "./ui/expression-edits.ts";
import { said, type Shown as Measured } from "./ui/formula-edits.ts";
import { heldIn as heldInState, holds, lensed, ownKnobs, saidBy, unlensed, type Held } from "./ui/state-lens.ts";
import { createStates, STATE_COLOUR, statesIn, withoutState, type States } from "./ui/states.ts";
import { unitOf } from "./ui/formula-units.ts";
import { runOver } from "./ui/over-time.ts";
import { createTray, type Armed, type TrayChip } from "./ui/tray.ts";
import { motionPicker, type MotionAim, type MotionThing, type MotionTile } from "./ui/motion-picker.ts";
import { amountOf, type Picking, type RowInput, type RowLinks, type RowMotion, type RowTag } from "./ui/link-rows.ts";
import { addsTo, changesControls, controlAmount, controlsOf, controlSpan, cutFrom, fedBy, givesOf, isState, playPort, rackOf, setAdd, tidied, wireAmount, wiresAt, withWires, type LinkAt } from "./ui/motion-links.ts";
import { propertyLabel as propertyName } from "./ui/components.ts";
import { amountMost, amountSpan, byRecent, followSizes, freshRack, kindOf, link, linksOn, looksBack, motionsByPlayer, movedOnWhole, canPlay, goesRound as knobGoesRound, heardShape, playedOnly, playPorts, renamed, valuesFor, withAgo, MOTIONS, suits, unlink, withAmount, soundInput, useOf, usualProperties, type Driver, type PlayedBy } from "./ui/links.ts";
import { expressionIcon, propertyIcon, shapeIcon, valueIcon } from "./ui/icons.ts";
import { dragging, whenSettled } from "./ui/number.ts";
import { hueTowards, oklchToHex, type Oklch } from "./render/colour.ts";
import { bringCards } from "./ui/bring-cards.ts";
import { emptyView } from "./ui/empty-view.ts";
import { attachColourPad } from "./ui/colour-pad.ts";
import { canvasValues, dragged, type CanvasValue } from "./ui/canvas-values.ts";
import { END, lineOf, START, withEnd, withLine, type Followed, type Line as DrawnLine, type PlayedBy as LinePlayedBy, type Pose } from "./ui/drawing.ts";
import { edgeLine, isClosed, lengths, pointAlong } from "./render/along.ts";
import { boundsOf, draggedTo, drawnValues, handlesOf, linedBounds, NO_CHANGE, ovalOf, previewed as previewedAs, sidesOf, snapped, turned, written, type Change, type HandleAt, type Oval, type Point, type Shaping, type Sides } from "./ui/shape-box.ts";
import { attachPick, spotsAt, type Aim, type Pick as PickControl, type Spot } from "./ui/pick.ts";
import { aloneOf, atFullest, between, framed, inCopy, isWithin, joined, onto, outgrown, wholeOf, within, type Box, type Framing } from "./ui/alone.ts";
import { reblended } from "./ui/blend-section.ts";
import { ADD_MOTION, attachFocus, coreAt, located, steppedInto, type EntityCard, type Focus, type FocusBar, type FocusHooks } from "./ui/focus.ts";
import { allApart, groupedRound, plainGroup } from "./ui/layer-edits.ts";
import { playedVoicesOf, playOf, VOICE_GIVES, voiceInput, voiceLabel, voiceOf, voiceOn, voicesOn, withPlay, withVoice, type VoiceGives } from "./ui/voices.ts";
import { voiceView, type VoiceAt, type VoiceShown } from "./ui/voice-view.ts";
import { createSurfaces } from "./surfaces.ts";
import { componentsIn, createVoiceTouch, targetIn, voiceKey } from "./voice-touch.ts";
import type { Slot, Touch } from "./sources/voice.ts";
import { createPlayedVoices, heardLate, measuresOf, ROOT } from "./audio/played.ts";
import { changed, hasLanes } from "./ui/lanes.ts";
import { GROUP_COLOURS, modulations } from "./ui/patch-graph.ts";
import { deviceChain } from "./ui/devices.ts";
import { createGraph } from "./ui/graph-view.ts";
import { askedScene, BUILT_IN, goHome, isMine, nowScene, pickScene, readMine, rooted, sceneArriving, SCENES } from "./scenes/index.ts";
import { forgetScene, saveSceneSounds, saveSceneTempo, sceneSounds, sceneTempo, scenesWith } from "./scenes/sounds.ts";
import { keepBehind } from "./behind.ts";
import { forgetStill, keepPlace, sceneIsAt, type Here } from "./opening.ts";
import { keptClear, lyingScale, padBeside, PATTERNS, playedRoom, playScale, wholeRoom } from "./room.ts";
import { historyOf, keepHistory, readBack } from "./undo-kept.ts";
import { CANVAS, copyBuiltIn, deleteMine, mineScenes, newMine, renameMine, saveMine, stashDeleted, type MineEntry } from "./scenes/mine.ts";
import { placedAt, sceneWritten, standsFor } from "./scenes/written.ts";
import { caught, lineLabel, linesAt, spanOf, type Middle, type MiddleLine } from "./ui/middles.ts";
import { isAside, type Placing, type Standing } from "./ui/visual-controls.ts";
import { emptySlots, fixedSize, madeCount, nestedCount, partLabel, pathSplit, pruned, pathAt as pathAtRoot, unmade, withArrangement, withoutComponent } from "./ui/compose.ts";
import { addPart, brokenBy, deletePart, editedNames, fromMains, isEditable, mainGroup, isPart, isPartKept, ownParts, isPartUse, partAt, partFrom, partName, partsFor, partUsers, renamePart, savePart, withoutPlace, type Named } from "./parts.ts";
import { drawnOf, editedIn, folded, madeIn, openedAt, withMain, type OpenPlace, type Written as Kept } from "./in-place.ts";
import { addedComponent, badName, componentStanding, formulaStanding, formulaUsers, goesRound, mainAt, publishComponent, publishFormula, shareMains, unpublishFormula, updateComponent, updateFormula, withCopies, type Done } from "./named.ts";
import { libraryFormulas } from "./kept-formulas.ts";
import { ROOM, deleteExpression, keepExpression, LIBRARY, ownExpressions, renameExpression, restoreExpression } from "./library.ts";
import { soundNumber, soundOfNumber, type Sound } from "../src/library/index.ts";
import { type Reached, HANDED, propertiesOfComponents, componentsIn as componentsUsed, detachedAt, chartsOf, formulaRef, motionWords, type OwnFunction, isCurve, linedBy, SECTIONS, heardAnywhere, isBehaviour, curveAt, layout, isLive, createScene, expandRepeats, expandScene, stepScene, replaceEntity, moveEntity, isSceneSettled, gather, remembersBars, type Signal, amountNode, type BehaviourUse, type Shape, type BehaviourWire, type ComponentPlace, type ComponentUse, type EntityDefinition, type PropertyKind, type SceneDefinition, exposedInto, exposedValues, isHidden, reachOf, type LiveEntity, guideOf, copyCentres, copiesNow, copiesActedOn, entryOf, isArrangement, isEntryUse, ARRANGEMENT_BUDGET, groupsPicking, type Override, type Step, periodOf, sizeOfGroup, slotsOf, type Slots, withControl, withProperty, controlName, isUnseen, stepKeys, type ComponentKind, componentKind, componentProperties, pathName, type ArrangementRoot, type GuidePoint, type Made } from "../src/scene/index.ts";
import { holderPatch, metronomePatch, OUT } from "./sources/index.ts";
import { BINDINGS } from "./bindings.ts";
import { attachSounds, type Sounded, type Sounds } from "./ui/sounds.ts";
import { givenBy, harmonyOf, inputNames, isLanding, lagInput, markWords, SHAPE_COLOURS, useInputs, wordOf, type Word } from "./vocabulary.ts";
import { chordAt } from "./sources/harmony.ts";
import { followedSound, forgetSound, readTimings } from "./on-sound.ts";
import { createSoundClock, secondsInto } from "./sources/on-sound.ts";
import { createActs, soundSource } from "./acts.ts";
import { createLandings } from "./landings.ts";
import { createSceneTouch, followsTouch, GESTURES } from "./scene-touch.ts";
import { cameraNow, seenAt, seenThrough, unturned, type View } from "./render/view.ts";
import { parseSoundSource } from "./sources/slices.ts";
import { attachLooper, type Thing } from "./ui/looper.ts";
import { bendOf } from "./audio/bend.ts";
import { createPlayer } from "./audio/player.ts";
import { createVoices, voicesOf } from "./audio/voices.ts";
import { memorySoundStore, openSoundStore } from "./audio/store.ts";

/** Phones are limited by pixel count, so never draw above twice base resolution. */
const MAX_PIXEL_RATIO = 2;
/** Fewer still where the device cannot keep up (render/pace.ts). */
const pace = createPace();

// The page never zooms. It is played with fingers, and two fingers on the
// scene are a pinch to the browser. iOS Safari ignores the viewport's
// user-scalable and maximum-scale for pinches, so its gesture events and
// two-finger moves are refused; double taps are kept from zooming by
// `touch-action: manipulation` in the page's CSS.
for (const type of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
document.addEventListener("touchmove", (event) => {
  if (event.touches.length > 1) event.preventDefault();
}, { passive: false });

attachSurfaces();

// The page itself never scrolls: its panels do. iOS scrolls it anyway to show
// a field above the keyboard, and can leave it scrolled when the keyboard
// goes, so the fixed drawer sits above a blank strip. Once no field has the
// keyboard, the page goes back to the top.
const unscroll = () => {
  const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
  if (!typing && (window.scrollY !== 0 || window.scrollX !== 0)) window.scrollTo(0, 0);
};
document.addEventListener("focusout", () => window.setTimeout(unscroll, 100));
window.visualViewport?.addEventListener("resize", unscroll);
window.addEventListener("scroll", unscroll, { passive: true });

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
// Opaque, cleared to black: shapes are drawn on squares just large enough for
// them, and a transparent canvas would show each square as a box against the
// page's own background.
let renderer = makeRenderer();
/** Not while a lost GPU is waited for: a frame drawn by the renderer that lost it can leave the canvas black for good. */
let drawable = true;
/** The scene drawn, and its root's effects done to it (render/effects.ts). */
let picture = createPicture(renderer);

/**
 * The renderer, set to recover if the GPU is lost. Phones drop a backgrounded
 * app's GPU context under memory pressure; the scene lives in the engine, not
 * on the GPU, so a new renderer on the same canvas draws it again as it was
 * (docs/architecture-audit.md, finding 4). WebGL waits for the browser to
 * give the context back; WebGPU asks for a new device at once.
 */
function makeRenderer(): THREE.WebGPURenderer {
  // No multisampling: every shape's edge is softened by its own shader, on a square larger than it is, so the
  // four samples a pixel would all be the same, and cost a large window much of its frame. No depth buffer: shapes are
  // drawn back to front, none tested against it. Dithered: a glow fading into black has fewer steps on the screen than
  // the eye can see between, and shows as bands.
  const made = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: false, depth: false });
  made.setClearColor(0x000000, 1);
  made.dithering = true;
  made.onDeviceLost = (info: { api: string; message: string }) => {
    console.warn(`The GPU was lost (${info.api}: ${info.message}); drawing again once it is back.`);
    void recoverRenderer(made, info.api);
  };
  return made;
}

async function recoverRenderer(lost: THREE.WebGPURenderer, api: string): Promise<void> {
  if (lost !== renderer) return;
  drawable = false;
  if (api === "WebGL") await new Promise((resolve) => canvas.addEventListener("webglcontextrestored", resolve, { once: true }));
  try {
    picture.dispose();
    lost.dispose();
  } catch {
    // Its context is gone: there may be nothing left to free.
  }
  const made = makeRenderer();
  await made.init();
  renderer = made;
  picture = createPicture(renderer);
  document.body.dataset.gpuRecovered = String(Number(document.body.dataset.gpuRecovered ?? 0) + 1);
  laidOut = "";
  drawable = true;
  // The time without it is not the scene's.
  lastFrame = undefined;
  resize();
  needsDraw = true;
}
const stage = new THREE.Scene();
const camera = new THREE.OrthographicCamera();
camera.position.z = 1;

// The scene (scene.ts), run by the scene module with the library's names.
// The editor acts on one entity at a time, the selected one: a touch selects
// what it lands on. It changes its racks and its definition while it runs
// (see `rebuild`).
// Which scene: the one the address names (scenes/index.ts); with none named, the launcher is what opened (start.ts).
// One that cannot be opened (kept by an older version, or damaged) must not leave the page blank, since it
// would be opened again every time: the circle opens instead, and says so (below, at the end).
// Every scene has a root, so an effect can be added to any (scenes/mine.ts, `rooted`).
const opened = ((): { name: string; scene: SceneDefinition; world: ReturnType<typeof createScene>; refused?: { name: string; why: string } } => {
  const name = askedScene() ?? "circle";
  const open = (which: string) => {
    // A component is no scene: it has no effects on the whole picture to keep.
    const written = isPart(which) ? SCENES[which]!.scene : rooted(SCENES[which]!.scene);
    // A shape that holds others is a group with the shape in it (the owner, step 296), as it is read; drawn as it was.
    const scene: SceneDefinition = { ...written, entities: Object.fromEntries(Object.entries(written.entities).map(([at, placement]) => [at, { ...placement, definition: allApart(placement.definition) }])) };
    // What it names for itself is known to the library the page runs on, which every panel reads.
    editedNames(scene);
    return { name: which, scene, world: Object.assign(createScene(scene, LIBRARY), { registry: LIBRARY }) };
  };
  try {
    return open(name);
  } catch (error) {
    if (name === "circle") throw error;
    return { ...open("circle"), refused: { name, why: error instanceof Error ? error.message : String(error) } };
  }
})();
/** The scene running: a built-in one edited is one of the person's own from then on (`ownCopy`). */
let sceneName = opened.name;
let SCENE = opened.scene;
const world = opened.world;
/** The scene with its repeats made: each entity's placement as written, for a reset, copies included. */
const PLACED = expandScene(SCENE, LIBRARY).entities;
// A scene of one's own (scenes/mine.ts): kept as it is edited, with an undo
// history of its own. Edits close together (a slider dragged) are one step
// back. An edit made by Undo or Redo is not a new one.
/** The component being edited, when that is what the page is on (parts.ts). */
const part = isPart(sceneName) ? sceneName : undefined;
let mine = isMine(sceneName) || part !== undefined;
/** Keep `scene`, and with it the library's copies of the components whose main is in it (named.ts). */
function saved(scene: SceneDefinition): string | undefined {
  const refused = part === undefined ? saveMine(sceneName, scene) : savePart(part, scene, LIBRARY);
  if (refused !== undefined) return refused;
  const host = part === undefined ? sceneName : partAt(part).host;
  const kept = host === undefined ? undefined : mineScenes()[host]?.scene;
  return kept === undefined ? undefined : shareMains(host!, kept);
}
/** What the scene names for itself now is `named`, and the inputs it has, where that says. */
function setNames({ components, formulas, inputs }: Named): void {
  // Those a component brought, or that went with it as it was undone.
  if (inputs !== undefined && JSON.stringify(inputs) !== JSON.stringify(SCENE.inputs)) {
    SCENE = { ...SCENE, inputs };
    Object.assign(world, { inputs });
    useInputs(inputs);
    whenSettled(() => focusBar?.refresh());
  }
  if (JSON.stringify([SCENE.components, SCENE.formulas]) === JSON.stringify([components, formulas])) return;
  const { components: _components, formulas: _formulas, ...rest } = SCENE;
  SCENE = { ...rest, ...(components === undefined ? {} : { components }), ...(formulas === undefined || Object.keys(formulas).length === 0 ? {} : { formulas }) };
  editedNames(SCENE);
}
/** `scene` with its own copies of what it uses of the library's (named.ts); a component of the library's uses its others. */
const withItsCopies = (scene: SceneDefinition): SceneDefinition => withCopies(scene, part !== undefined && partAt(part).host === undefined ? "formulas" : undefined);
/** The component open where it is used (in-place.ts). */
let placeOpen: OpenPlace | undefined;
/** The scene as written, as it is now, its copies in it. */
function writtenNow(): SceneDefinition {
  // A component open where it is used is kept as what it is: a use of it (in-place.ts).
  const at = placeOpen === undefined ? undefined : world.entities[placeOpen.entity];
  const kept = at === undefined ? world : { ...world, entities: { ...world.entities, [placeOpen!.entity]: { ...at, ...folded(at, placeOpen!) } as LiveEntity } };
  const scene = withItsCopies(sceneWritten(SCENE, PLACED, kept));
  setNames(scene);
  return scene;
}
const sceneNow = (): string => JSON.stringify(writtenNow());
const history = { states: [sceneNow()], at: 0, last: 0, replaying: false, pending: false };
const docUndo = document.querySelector<HTMLButtonElement>("#docUndo")!;
const docRedo = document.querySelector<HTMLButtonElement>("#docRedo")!;
function showHistory(): void {
  docUndo.disabled = history.at === 0;
  docRedo.disabled = history.at >= history.states.length - 1;
}
/** An edit was made: kept, and one more step back (or the last one, if it came just after). */
function edited(): void {
  if (history.replaying || history.pending) return;
  history.pending = true;
  // Once the edit (and any made with it) is done.
  setTimeout(() => {
    history.pending = false;
    const now = sceneNow();
    if (now === history.states[history.at]) return;
    const recent = performance.now() - history.last < 700 && history.at > 0 && history.at === history.states.length - 1;
    history.states.length = history.at + 1;
    if (recent) history.states[history.at] = now;
    else {
      history.states.push(now);
      history.at++;
    }
    history.last = performance.now();
    const refused = mine ? saved(JSON.parse(now)) : ownCopy(JSON.parse(now));
    if (refused !== undefined) say(refused);
    forgetStill(sceneName);
    showHistory();
    if (mine) void keepHistory(sceneName, history);
  });
}
/**
 * A built-in scene was edited: from here on it is a copy of the person's own,
 * kept, with its history, and running on as it was. The built-in one stays as
 * made. A message if the copy could not be kept.
 */
function ownCopy(scene: SceneDefinition): string | undefined {
  const of = sceneName;
  try {
    const [pad, tempo] = [sceneSounds(sceneName), sceneTempo(sceneName)];
    const { name, entry } = copyBuiltIn(sceneName, SCENES[sceneName]!.label, scene, { ...(pad === undefined ? {} : { sounds: pad }), ...(tempo === undefined ? {} : { tempo }) });
    SCENES[name] = { label: entry.label, about: "your own scene, kept on this device", scene, mine: true };
    sceneName = name;
    copied = { of, name, entry };
  } catch (error) {
    return `not saved: ${error instanceof Error ? error.message : String(error)}`;
  }
  mine = true;
  nowScene(sceneName);
  docDelete.disabled = false;
  listScenes();
  project.scenes(sceneName, scenesAll());
  // Not under a finger: the edit that made the copy may be a drag still going.
  whenSettled(() => focusBar?.refresh());
  // What was done can be undone from the top bar now: whose scene this is, is news.
  if (!toast.matches(":not([hidden]):is(.asking, .naming)")) say(`Saved as ${SCENES[sceneName]!.label}`);
  return undefined;
}
/** The copy an edit here made of a built-in scene, as it was made: undone to before it, there is no copy. */
let copied: { readonly of: string; readonly name: string; readonly entry: MineEntry } | undefined;
/** Everything in the copy undone, and nothing else done to it (a name, a sound, a tempo of its own): it is gone, and this is the built-in scene again. Whether it was. */
function uncopied(): boolean {
  if (copied === undefined || sceneName !== copied.name) return false;
  const now = mineScenes()[sceneName];
  const own = (entry: MineEntry | undefined) => JSON.stringify([entry?.label, entry?.sounds, entry?.tempo]);
  if (own(now) !== own(copied.entry)) return false;
  deleteMine(sceneName);
  delete SCENES[sceneName];
  forgetStill(sceneName);
  sceneName = copied.of;
  [copied, mine] = [undefined, false];
  nowScene(sceneName);
  // Its ↷ stays: what was undone can be done again, in a copy again.
  docDelete.disabled = true;
  listScenes();
  project.scenes(sceneName, scenesAll());
  whenSettled(() => focusBar?.refresh());
  say(SCENES[sceneName]!.label);
  return true;
}
/** Run `scene`, a version of the one that runs, in its place. */
function putBack(scene: SceneDefinition): void {
  placeOpen = undefined;
  setNames(scene);
  for (const [name, placement] of Object.entries(scene.entities)) {
    const at = standsFor(world, SCENE, name);
    if (at === undefined) continue;
    rebuild(at, { definition: placement.definition, racks: [...placement.racks] });
    moveEntity(world, at, placedAt(SCENE, PLACED, name, at, placement.position));
  }
}
/** Change what the scene names for itself, and all that uses it; why not, where the scene would not open, or what uses this component. */
function renameIn(change: (scene: SceneDefinition) => SceneDefinition): string | undefined {
  const was = writtenNow();
  // Copies: what a definition expands to is kept by the definition itself.
  const next = structuredClone(change(was));
  try {
    editedNames(next);
    createScene(structuredClone(next), LIBRARY);
    putBack(next);
  } catch (error) {
    editedNames(SCENE);
    putBack(structuredClone(was));
    return error instanceof Error ? error.message : String(error);
  }
  history.last = 0;
  edited();
  return undefined;
}
/** Take what publishing gave: only a scene of one's own remembers it, a built-in one is as it was. */
function published(done: Done, label: string): void {
  if ("refused" in done) return say(done.refused);
  if (mine) renameIn(() => done.scene);
  editedNames(SCENE);
  history.last = 0;
  say(`${label} is in the library`);
  focusBar?.refresh();
}
/** Where the component `key` stands to the library, from here: of what the scene holds, and on a component's own page, that of the scene it is of. */
const standingHere = (key: string) => (part !== undefined && partAt(part).host === undefined) || SCENE.components?.[key] === undefined ? undefined : componentStanding(key, SCENE, sceneOf());
/** The scene of what is edited: this one, or the one the component is of. */
const sceneOf = (): string => (part === undefined ? sceneName : partAt(part).host ?? "");
/** Whether the main of the component `key` is a group of `scene`, as it is kept. */
const isGroupIn = (scene: SceneDefinition | undefined, key: string): boolean =>
  Object.values(scene?.entities ?? {}).some(({ definition }) => mainGroup(definition, key) !== undefined);
/** Choose the main of the component `key` where it is a group of the scene running. Whether it is. */
function showMain(key: string): boolean {
  if (part !== undefined) return false;
  const at = Object.entries(world.entities).find(([, { definition }]) => mainGroup(definition, key) !== undefined);
  if (at === undefined) return false;
  if (at[0] !== selected) select(at[0]);
  focusBar?.set({ at: "group", group: mainGroup(at[1].definition, key)! });
  return true;
}
const MAIN_FROM = "stimmy.mainFrom";
/** The scene a main was gone to from, while this is where it is. */
function mainFrom(): { readonly key: string; readonly from: string } | undefined {
  try {
    const kept = JSON.parse(sessionStorage.getItem(MAIN_FROM) ?? "null") as { key: string; to: string; from: string } | null;
    return kept !== null && kept.to === sceneName && Object.hasOwn(SCENES, kept.from) ? kept : undefined;
  } catch {
    return undefined;
  }
}
/** The instance a main in this scene was gone to from. */
let cameBy: { readonly key: string; readonly entity: string; readonly group: string; readonly inner: readonly string[] } | undefined;
const useAt = (group: string, inner: readonly string[]): Focus => (inner.length === 0 ? { at: "group", group } : { at: "held", group, inner: inner.slice(0, -1), key: inner.at(-1)! });
/** Rebuild with nothing of the scene changed: a component opened where it is used, or shut. */
function shownAs(name: string, now: Kept, open: OpenPlace | undefined): string | undefined {
  const [was, replaying] = [placeOpen, history.replaying];
  history.replaying = true;
  try {
    placeOpen = open;
    rebuiltAs(name, { definition: now.definition, racks: [...now.racks] });
    return undefined;
  } catch (error) {
    placeOpen = was;
    return error instanceof Error ? error.message : String(error);
  } finally {
    history.replaying = replaying;
  }
}
/** Open the component used at `inner` of a group where it is; why not, where it cannot be. */
function openPlace(name: string, group: string, inner: readonly string[]): string | undefined {
  const live = world.entities[name];
  if (live === undefined) return "it is gone";
  const made = openedAt(live, name, group, inner, LIBRARY);
  return typeof made === "string" ? made : shownAs(name, made, made.open);
}
function shutPlace(): void {
  if (placeOpen === undefined) return;
  const open = placeOpen;
  const live = world.entities[open.entity];
  if (live === undefined) return void (placeOpen = undefined);
  const refused = shownAs(open.entity, folded(live, open), undefined);
  if (refused !== undefined) say(refused);
}
/** Whether the bar is on the component that is open, or in it. */
function inPlace(focus: Focus | undefined): boolean {
  if (placeOpen === undefined || focus === undefined || selected !== placeOpen.entity) return false;
  const { group, inner } = placeOpen;
  const root = world.entities[selected]!.definition.arrangements?.[group];
  const way = "group" in focus && focus.group === group ? [...(focus.inner ?? []), ...(focus.at === "held" ? [focus.key] : [])]
    : focus.at === "part" && root !== undefined ? ((at) => (at === undefined ? undefined : [...at.inner, ...(at.key === undefined ? [] : [at.key])]))(located(root, group, focus.component)) : undefined;
  return way !== undefined && inner.every((key, k) => way[k] === key);
}
/** Change the component `key` where it is used, the scene around it; at its main, where that is in another scene or it cannot be opened here. */
function editPlace(key: string, group: string, inner: readonly string[]): void {
  const { scene } = mainAt(key, SCENE, sceneOf());
  // One already open is another place: that is left first.
  const nested = placeOpen !== undefined;
  if (part === undefined && !nested && scene !== undefined && scene === sceneOf() && openPlace(selected, group, inner) === undefined) {
    if (isolated !== undefined) leaveIsolated();
    return void focusBar?.set({ at: "group", group, inner: [...coreAt(world.entities[selected]!.definition.arrangements![group]!, inner)] });
  }
  cameBy = part === undefined && !nested ? { key, entity: selected, group, inner } : undefined;
  toMain(key);
}
/** Go to the main of the component `key`, the one place it is changed: a group here, in another scene, or a page of its own. */
function toMain(key: string): void {
  if (showMain(key)) return;
  const { scene } = mainAt(key, SCENE, sceneOf());
  // Once an edit just made is kept, which may make this scene one of the person's own.
  setTimeout(() => {
    if (scene !== undefined && isGroupIn(mineScenes()[scene]?.scene, key)) {
      try { sessionStorage.setItem(MAIN_FROM, JSON.stringify({ key, to: scene, from: sceneName })); } catch { /* storage refused: there is no way back but the menu */ }
      return pickScene(scene, { main: key });
    }
    keepBack([...(part === undefined ? [] : partsBack()), sceneName]);
    pickScene(scene === undefined ? key : partName(scene, key), {});
  }, 20);
}
/** Do `then`, once it is said that the library's own newer version goes where there is one. */
function overNewer(label: string, newer: boolean, then: () => void): void {
  if (!newer) return then();
  ask(`The library has a newer ${label}. Replace it?`, [{ label: "Replace", run: then }]);
}
/** Back or on to the scene as it was at `at` in the history. */
function replay(at: number): void {
  if (at < 0 || at >= history.states.length) return;
  // One kept before scenes had copies of what they use is given them.
  const scene = withItsCopies(JSON.parse(history.states[at]!) as SceneDefinition);
  const [was, focus] = [placeOpen, focusBar?.focus];
  history.replaying = true;
  // What was said of the edit is no longer so.
  document.querySelector<HTMLElement>(".link-toast")?.setAttribute("hidden", "");
  try {
    putBack(scene);
    // A component open where it is used stays open, as it is now.
    if (was !== undefined && selected === was.entity && openPlace(was.entity, was.group, was.inner) === undefined && focus !== undefined) focusBar?.set(focus);
    history.at = at;
    history.last = 0;
    if (at > 0 || !uncopied()) {
      const refused = mine ? saved(scene) : ownCopy(scene);
      if (refused !== undefined) say(refused);
      forgetStill(sceneName);
    }
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
  } finally {
    history.replaying = false;
  }
  needsDraw = true;
  showHistory();
  if (mine) void keepHistory(sceneName, history);
}
docUndo.addEventListener("click", () => replay(history.at - 1));
docRedo.addEventListener("click", () => replay(history.at + 1));
showHistory();
// What was done before the page was loaded again can still be undone; an edit made while it is read comes after it.
if (mine) {
  const [name, now] = [sceneName, history.states[0]!];
  void historyOf(name).then((read) => {
    const before = readBack(read, now, (state) => JSON.stringify(withItsCopies(JSON.parse(state) as SceneDefinition)));
    if (before === undefined || sceneName !== name) return;
    const since = history.states.slice(1);
    history.states = [...before.states.slice(0, before.at + 1), ...(since.length > 0 ? since : before.states.slice(before.at + 1))];
    history.at += before.at;
    showHistory();
  });
}

// The app reads the inputs the scene defines, never a fixed list (docs/signals-plan.md).
useInputs(world.inputs);
/** The entity the inspector, the racks panel and the keys act on. */
let selected = Object.keys(world.entities).find((name) => name !== world.root) ?? Object.keys(world.entities)[0]!;
/** The focus bar under the scene (ui/focus.ts): made once the scene view is; what a touch in Edit chooses. */
let focusBar: FocusBar | undefined;
/** The tray of drivers, made last: the focus bar reads what is in hand. */
let tray: ReturnType<typeof createTray> | undefined;
// The selected entity as it runs, for the debug panel; refreshed when it is
// rebuilt or another is selected.
let entity = world.entities[selected]!.entity;
let patch = entity.patch;
let state = world.entities[selected]!.state;
// Rings: the scene's ring template, its instances made up front and resting
// invisible. A route spawns one on every excited tap (scene.ts).
// Every entity and live instance drawn as the shape it names (render/).
const drawing = drawScene(stage);
/** The device asks for less motion: in Play the scene moves less (render/calm.ts). */
const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
/** The rest of the scene, dulled, behind what is chosen (the owner, step 284). */
const backdrop = createInset(stage, { dim: 0.25 });
/**
 * What the component editor is open on (docs/implementation-steps.md, step 418): that by itself, in the middle and
 * large, nothing else drawn and nothing of its place in the scene to change. Going into what it holds stays in it;
 * going out of it, or Done, is back in the scene, the view as it was left.
 */
let isolated: { readonly entity: string; readonly id: string; readonly focus: Focus; readonly chain: readonly number[]; readonly zoom: number; readonly pan: Point } | undefined;
/** The scene in every blend mode, in small, while a Blend section is open. */
const previews = createPreviews();
/** Each layer by itself, in small, while the layers are listed. */
const thumbs = createPreviews();
/** The layers listed since the last frame, to be drawn in the next. */
let toDraw: Parameters<FocusHooks["thumbs"]>[0] | undefined;

// Events: entities announce them (their surfaces), and the scene's routes say
// what they cause (scene.ts). They are listed in the Console and marked on the Timeline.
/** What each entity is given for its inputs that no touch gives, by input: where each starts. */
const given: Record<string, Record<string, number>> = {};
for (const [name, live] of Object.entries(world.entities)) {
  // Everything it hears but gestures: its parameters, and the inputs its feeds read. Each starts at 0, or the nearest its range allows.
  const parameters = live.entity.exposes.parameters ?? {};
  given[name] = Object.fromEntries(
    live.hears.filter((input) => !GESTURES.includes(input)).map((input) => [input, Object.hasOwn(parameters, input) ? Math.min(parameters[input]!.max, Math.max(parameters[input]!.min, 0)) : 0]),
  );
}
/**
 * Sources: patches that tap or hold on their own, shown in the device chain
 * as generators on the input they drive. While one is on, it is stepped every
 * frame with its settings as its inputs, and its value is broadcast: every
 * entity that listens to its input hears it, merged with what else gives
 * that input (docs/signals-plan.md). Switching one on starts it afresh.
 */
interface Source {
  readonly name: string;
  readonly patch: Patch;
  /** What it is, for its card. */
  readonly what: string;
  /** The input it gives; its patch's value is `OUT`. */
  readonly drives: string;
  /** The node holding its cycle (see `cycle`), shown in the Console. */
  readonly cycle: string;
  readonly settings: Record<string, { value: number; min: number; max: number; step: number }>;
  state?: State;
  value: number;
}
const sources: Source[] = [
  { name: "metronome", what: "taps every period", patch: metronomePatch, drives: BINDINGS.touch.tap, cycle: "beat", settings: { period: { value: 1, min: 0.3, max: 2, step: 0.01 } }, value: 0 },
  { name: "holder", what: "holds, then lets go", patch: holderPatch, drives: BINDINGS.touch.hold, cycle: "hand", settings: { hold: { value: 2, min: 0.2, max: 5, step: 0.1 }, release: { value: 3, min: 0.2, max: 5, step: 0.1 } }, value: 0 },
];
/** Switch a source on, heard by every entity that listens, or off. */
function switchSource(source: Source, on: boolean): void {
  if (on) source.state = createState(source.patch);
  else delete source.state;
  source.value = 0;
  showPanels();
  // The Graph shows each source's state as it runs: it is not drawn again (review finding 42.M3).
}

/**
 * Imported sounds (ui/sounds.ts): while one plays, its marks are broadcast,
 * like a source's, and it shows as a generator on each word it marks.
 * Attached below, once the transport exists.
 */
let sounds: Sounds | undefined;
/** The sounds as generators. Their names are numbered where they repeat ("knock 2") by the Sounds panel. */
function soundGenerators(): { label: string; id: string; words: readonly string[]; playing: boolean }[] {
  return (sounds?.list() ?? []).map((sound) => ({ ...sound, label: sound.name }));
}
/** The sounds offered to link and to slice: the scene's own. */
function soundsOffered(): ReturnType<Sounds["list"]> {
  const all = sounds?.list() ?? [];
  return (sounds?.scene() ?? []).flatMap((id) => all.find((sound) => sound.id === id) ?? []);
}
/**
 * The device chain knows a sound's row by `sound:<id>:<word>`, never by its
 * name: a sound named "metronome" is still a sound.
 */
const soundKey = (id: string, word: string) => `sound:${id}:${word}`;
const fromSoundKey = (key: string) => {
  const match = /^sound:(.+):([^:]+)$/.exec(key);
  return match === null ? undefined : { id: match[1]!, word: match[2]! };
};

/** Where each thing's components are this frame, worked out once for all that ask. */
const surfaces = createSurfaces(world, LIBRARY);
/** What fingers and keys are holding, per entity. */
const hand = createHand();
/** What a touch is on, and what the hand gives (scene-touch.ts). */
const sceneTouch = createSceneTouch(world, LIBRARY, surfaces, hand);
const { hearing, fingerAt } = sceneTouch;
/**
 * What the person does passes through here: holds on the hand, and sources
 * started or stopped (web/acts.ts), so a loop can record it. A source is
 * named by kind: `sound:<id>`.
 */
const acts = createActs(hand, (name, down, value, effect, echo) => {
  const source = parseSoundSource(name);
  if (source === undefined) return;
  const { id } = source;
  // A slice plays its stretch over what plays, whoever starts it.
  if (source.slice !== undefined) {
    if (down) sounds?.playSlice(id, source.slice, value, echo);
    return;
  }
  if (effect) {
    if (down) sounds?.hit(id, value, echo);
  } else if (down) sounds?.restart(id, value);
  else sounds?.stop(id);
});
/** Loops of what the person did, in Play (ui/looper.ts): stepped with the scene. */
const looperElement = document.querySelector<HTMLElement>("#looper")!;
/** The shapes the pad plays: each that hears a tap or a hold, a group's copies as one. */
function shapeThings(): Thing[] {
  const things: Thing[] = [];
  const groups = new Set<string>();
  const { tap, hold } = BINDINGS.touch;
  for (const [name, live] of Object.entries(world.entities)) {
    // The root is no shape: it hears what the others are given (`signalsNow`).
    if (name === world.root) continue;
    if (!live.hears.includes(tap) && !live.hears.includes(hold) && !followsTouch(live)) continue;
    const copy = world.copies[name];
    if (copy === undefined) {
      things.push({ key: `entity:${name}`, name: live.label ?? name, entities: [name], ...(live.definition.reached === undefined ? { picture: () => placesOf(name) } : { map: () => reachedCopies(name) }) });
      continue;
    }
    if (groups.has(copy.group)) continue;
    groups.add(copy.group);
    const group = world.groups[copy.group]!;
    things.push({ key: `group:${copy.group}`, name: `${group.label ?? copy.group} ×${group.copies.length}`, entities: group.copies, picture: () => evenly(group.copies).flatMap((one) => world.placed[one] ?? []) });
  }
  return things;
}
/** At most `ZONE_DOTS` of `all`, evenly taken: a pad zone's picture has no room for more. */
const ZONE_DOTS = 160;
function evenly<T>(all: readonly T[]): T[] {
  const each = Math.max(1, all.length / ZONE_DOTS);
  return Array.from({ length: Math.min(all.length, ZONE_DOTS) }, (_, k) => all[Math.floor(k * each)]!);
}
/** Where what `name` is made of is now, from its middle: a pad zone's picture, for one with no map. */
function placesOf(name: string): GuidePoint[] {
  return evenly(Object.values(surfaces.places(name)).filter(({ reach }) => reach > 0)).map(({ x, y }) => ({ x, y }));
}
/** Where the copies are now that hear a touch by who and order, from the entity's middle: a pad zone's map (src/scene/where.ts). */
function reachedCopies(name: string): GuidePoint[] {
  const places = surfaces.places(name);
  const live = world.entities[name]!;
  const { inputs = [], touching = [] } = live.definition.reached ?? {};
  const groups = new Map<string, { readonly path: string; readonly copies: Reached["copies"]; readonly names?: readonly string[] | undefined }>([...touching.filter((one) => one.on === pathName(one.name)).map((one) => [one.name, { path: pathName(one.name), copies: one.copies }] as const), ...inputs.map((one) => [one.arrangement, one] as const)]);
  return [...groups].flatMap(([as, one]) => {
    const { x = 0, y = 0, angle = 0, scale = 1 } = places[one.path] ?? {};
    const [cos, sin] = [Math.cos((angle * Math.PI) / 180) * scale, Math.sin((angle * Math.PI) / 180) * scale];
    return copiesNow({ name: as, on: one.path, copies: one.copies, names: one.names }, live.definition, places, LIBRARY).map((copy) => ({ x: x + copy.x! * cos - copy.y! * sin, y: y + copy.x! * sin + copy.y! * cos }));
  });
}
/** Bring a sound in from Play: Import over the pad, or the synthesizer over everything. Play goes on under them. */
function bringSound(by: "import" | "make"): void {
  if (by === "import") shell.overPad(true);
  sounds?.bring(by, "play");
}
function bringButton(className: string, iconName: Parameters<typeof icon>[0], text: string, by: "import" | "make"): HTMLButtonElement {
  const button = Object.assign(document.createElement("button"), { type: "button", className });
  button.append(icon(iconName), Object.assign(document.createElement("span"), { textContent: text }));
  button.addEventListener("click", () => bringSound(by));
  return button;
}
/** The way back to Edit, last in the pad's row: in Play the top bar is gone and the pad is the toolbar. */
const padEdit = Object.assign(document.createElement("button"), { type: "button", className: "pad-edit", textContent: "Edit" });
padEdit.setAttribute("aria-label", "Edit: show the editor");
padEdit.addEventListener("click", () => shell.setMode("edit"));
const looper = attachLooper(looperElement, acts, {
  // What the pad plays: the shapes, then the scene's own sounds in their order (web/scenes/sounds.ts).
  things: () => {
    const things = shapeThings();
    const listed = sounds?.list() ?? [];
    for (const id of sounds?.scene() ?? []) {
      const sound = listed.find((it) => it.id === id)!;
      things.push({ key: `sound:${sound.id}`, name: sound.name, sound: sound.id });
    }
    return things;
  },
  lead: bringButton("pad-bring", "add", "Sound", "import"),
  empty: bringCards(bringSound),
  bring: () => bringSound("import"),
  trail: [padEdit],
  say: (text) => say(text),
  takeOff: (sound) => {
    const name = sounds?.list().find((it) => it.id === sound)?.name ?? "";
    const back = sounds?.takeOut(sound);
    // The top bar's ↶ is of the scene's shapes, and not there in Play.
    if (back !== undefined) say(`${name} taken off`, [{ label: "Put back", run: back }]);
  },
  // The scene sits in what the pad leaves: folded, it takes the room back.
  folded: () => requestAnimationFrame(() => {
    fitRoom();
    resize();
  }),
  touch: BINDINGS.touch,
  sourceName: (name) => {
    const source = parseSoundSource(name);
    const sound = sounds?.list().find((it) => it.id === source?.id)?.name ?? name;
    return source?.slice === undefined ? sound : `${sound} ${source.slice + 1}`;
  },
  sliceable: () =>
    soundsOffered()
      .map(({ id, name }) => ({ id, name, slices: sounds!.slices(id), ...(sounds!.waveOf(id) ?? { peaks: [], length: 1 }) }))
      .filter((sound) => sound.slices.length > 0),
  // The scene's own beat.
  period: () => world.beat.period,
  beat: () => world.beat.at,
  // A scene that says its beat keeps it, whatever is looped over it.
  keepsTime: () => SCENES[sceneName]!.scene.beat !== undefined,
  hears: (entity, input) => world.entities[entity]?.hears.includes(input) === true,
  fadeSounds: (over, source) => {
    if (source === undefined) return sounds?.fadeOut(over);
    const id = parseSoundSource(source)?.id;
    if (id !== undefined) sounds?.fadeOut(over, id);
  },
  setPeriod: (period) => {
    setTempoPeriod(period);
    transport.showTempo();
  },
});

/**
 * What each entity heard this frame, by input: its sliders and the hand,
 * aimed at it, and the sources and sounds, broadcast; merged by shape
 * (`gather`). For the panels, and to tell whether anything changed.
 */
let inputs: Record<string, Record<string, number>> = {};
/** What the hand alone gives the selected entity, by input, this frame. */
const handNow: Record<string, number> = {};
/** What the chosen entity remembers of its taps and holds; made with the focus bar. */
let history_: History | undefined;
/** The cards of its states; made with the focus bar too. */
let states: States | undefined;
/** The cards of the focus bar's Motions view, kept live each frame. */
let motionCards: { element: HTMLElement; update: (live: LiveEntity) => void }[] = [];
/** The mapping cards open there. */
const mappingsOpen = new Set<string>();
/** When each entity last announced each of its events, and how hard: what the States view lights its sounds by. */
const struckAt = new Map<string, { readonly at: number; readonly hard: number }>();
/** The entity the history's pad was pressed for. */
let padOn = "";

/** This frame's signals: aimed at one entity (a slider, a finger, a key) or broadcast (a source, a sound). A `peek` leaves a tap as short as a frame for the step to hear. */
function signalsNow(peek = false, until?: number): Signal[] {
  const signals: Signal[] = [];
  for (const name in given) for (const [input, value] of Object.entries(given[name]!)) signals.push({ input, value, to: [name] });
  // The chosen entity's hand is read whatever it hears: what it remembers shows it (ui/history.ts).
  const hands = sceneTouch.signals(peek, selected, (input, value) => (handNow[input] = value), until);
  // Tried in Edit, a touch is for what is edited alone: the scene's root and what follows a finger elsewhere hear nothing of it.
  const only = triedAlone();
  signals.push(...(only === undefined ? hands : hands.flatMap((signal) => (signal.to?.includes(only) ? [{ ...signal, to: [only] }] : []))));
  signals.push(...voiceTouch.signals());
  const sounding = chordNow();
  if (sounding !== undefined) signals.push({ input: sounding.input, value: sounding.chord.lean });
  const lag = lagInput();
  if (lag !== undefined) signals.push({ input: lag, value: voices.lag });
  for (const source of sources) if (source.state) signals.push({ input: source.drives, value: source.value });
  const { moment } = markWords();
  soundsNow.forEach(({ given: values, sound }, i) => {
    // What lands carries what it was like (src/scene/bars.ts).
    for (const [input, value] of Object.entries(values)) signals.push(sound !== undefined && input === moment && value > 0 ? { input, value, sound } : { input, value });
    // A sound's drag is a finger on each thing that follows one, as far as that thing reaches.
    for (const word of Object.keys(values)) {
      const { finger, path } = wordOf(word) ?? {};
      if (finger === undefined || path === undefined || !(values[word]! > 0)) continue;
      for (const name of hearing(finger)) signals.push(...fingerAt(finger, name, `sound ${i}`, values[word]!, (values[path.across] ?? 0) * reachNow(name), -(values[path.up] ?? 0) * reachNow(name)));
    }
  });
  return signals;
}
/** What the chosen entity is given now of what it remembers, heard by its links or not. */
function heardNow(signals: readonly Signal[]): { tap: number; hold: number; x: number; y: number } {
  const { moment, span, lands } = markWords();
  const now = { tap: 0, hold: 0, x: 0, y: 0 };
  for (const { input, value, to, aside } of signals) {
    if ((to !== undefined && !to.includes(selected)) || aside?.includes(selected)) continue;
    if (input === moment) now.tap = Math.max(now.tap, value);
    else if (input === span) now.hold = Math.max(now.hold, value);
    else if (input === lands?.across) now.x = value;
    else if (input === lands?.up) now.y = value;
  }
  return now;
}
/** What the sounds give this frame, read once per stepped frame. */
let soundsNow: readonly Sounded[] = [];
/** Each finger's tap made one that is heard, though another is down (landings.ts). */
const landed = createLandings(world);
const data = document.querySelector<HTMLElement>("#data")!;
const debugFold = document.querySelector<HTMLDetailsElement>("#debugFold")!;
debugFold.addEventListener("toggle", () => (needsDraw = true));
/** A number for the Console and the Timeline: as many digits as it needs. */
const format = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
// The bottom dock's Timeline, Console and Project panel (ui/).
const timeline = createTimeline(document.querySelector<HTMLCanvasElement>("#timeline")!, document.querySelector<HTMLElement>("#timelineSummary")!);
/** The entity and lanes the Timeline was last set up with: a new entity starts it afresh, new lanes keep those that survive. */
let lanesShown = { name: "", lanes: "" };
// The top bar's scene menu, beside the transport, does what the Project panel's list does.
const scenePick = document.querySelector<HTMLSelectElement>("#scenePick")!;
const sceneKind = part === undefined ? "scene" : "component";
/** The built-in scenes, the person's own, then New scene, and for one's own, Rename and Delete. */
function listScenes(): void {
  scenePick.replaceChildren();
  const group = (label: string, entries: [string, { label: string; about: string }][]) => {
    if (entries.length === 0) return;
    const options = document.createElement("optgroup");
    options.label = label;
    for (const [name, entry] of entries) {
      const option = new Option(entry.label, name, false, name === sceneName);
      options.append(option);
    }
    scenePick.append(options);
  };
  group("Scenes", Object.entries(BUILT_IN));
  group("Yours", Object.entries(SCENES).filter(([name]) => isMine(name)));
  const parts = Object.entries(SCENES).filter(([name]) => isPart(name));
  const host = part === undefined ? sceneName : partAt(part).host;
  // Those changed here: what is an instance only is changed where its main is.
  group("This scene's components", parts.filter(([name]) => partAt(name).host !== undefined && partAt(name).host === host && (name === part || mainAt(partAt(name).key, SCENE, host!).scene === host)));
  group("Library components", parts.filter(([name]) => partAt(name).host === undefined && ownParts()[name]?.carried !== true && (name === part || mainAt(name, {}, "").scene === undefined)));
  const actions = document.createElement("optgroup");
  actions.label = "Make";
  actions.append(new Option("+ New scene", "~new"), new Option("+ New component", "~part"));
  // The Graph and the Timeline (step 305).
  const debug = document.createElement("optgroup");
  debug.label = "Debug";
  debug.append(new Option("Graph", "~graph"), new Option("Timeline", "~timeline"));
  if (mine) actions.append(new Option(`Rename this ${sceneKind} …`, "~rename"), new Option(`Delete this ${sceneKind} …`, "~delete"));
  scenePick.append(actions, debug);
  scenePick.value = sceneName;
  document.querySelector<HTMLElement>("#sceneLabel")!.textContent = SCENES[sceneName]!.label;
}
listScenes();
scenePick.addEventListener("change", () => {
  const asked = scenePick.value;
  scenePick.value = sceneName;
  if (asked === "~graph" || asked === "~timeline") return shell.debug(asked === "~graph" ? "graph" : "timeline");
  if (asked === "~new") return void choose(blank(), true);
  if (asked === "~part") {
    const made = addComponent("Component", { makes: { count: 1, each: {} }, racks: {} });
    return "refused" in made ? say(made.refused) : openPart(made.key, true);
  }
  if (asked === "~rename") {
    return askName(`Name of this ${sceneKind}`, SCENES[sceneName]!.label, (asked) => {
      let label = asked;
      if (part === undefined) label = renameMine(sceneName, asked, Object.keys(SCENES).filter((it) => it !== sceneName).map((it) => SCENES[it]!.label));
      else {
        const refused = renamePart(part, asked);
        if (refused !== undefined) return say(refused);
      }
      SCENES[sceneName] = { ...SCENES[sceneName]!, label };
      listScenes();
      project.scenes(sceneName, scenesAll());
      // The focus bar's first crumb is the scene's name.
      focusBar?.refresh();
    });
  }
  if (asked === "~delete") return deleteScene();
  if (isPart(asked) && showMain(partAt(asked).key)) return;
  void choose(asked);
});
/** Delete a scene of the person's own, the one in view unless another is named, and go to the launcher, where Undo brings it back. */
function deleteScene(name = sceneName): void {
  if (isPart(name)) {
    // Used somewhere: it says where, and stays.
    const label = SCENES[name]!.label;
    const users = partUsers(name);
    if (users.length > 0) return say(`${label} is used in ${users.join(", ")}`);
    return ask(`Delete "${label}"? It cannot be brought back.`, [{ label: "Delete", run: () => {
      const refused = deletePart(name);
      if (refused !== undefined) return say(`${label} is ${refused}`);
      forgetScene(name);
      leavePart();
    } }]);
  }
  const gone = () => {
    deleteMine(name);
    goHome(true);
  };
  // Only where it could not be kept for Undo is it asked first.
  if (stashDeleted(name)) gone();
  else ask(`Delete "${SCENES[name]!.label}"? It cannot be brought back.`, [{ label: "Delete", run: gone }]);
}
const docDelete = document.querySelector<HTMLButtonElement>("#docDelete")!;
// There in a built-in scene too, dimmed: the first edit makes a copy of it, and nothing in the bar moves.
docDelete.disabled = !mine;
docDelete.addEventListener("click", () => deleteScene());
// The way back to the launcher, in the top bar in Edit and in the scene's corner in Play: once an edit just made is kept.
for (const home of document.querySelectorAll("[data-home]")) home.addEventListener("click", () => setTimeout(() => goHome(), 20));
const EDITED_FROM = "stimmy.partFrom";
/** Where to go back to from the component open: the scenes and components gone through to it. */
function partsBack(): string[] {
  try {
    const kept = JSON.parse(sessionStorage.getItem(EDITED_FROM) ?? "[]") as unknown;
    return Array.isArray(kept) ? kept.filter((name): name is string => typeof name === "string" && Object.hasOwn(SCENES, name)) : [];
  } catch {
    return [];
  }
}
function keepBack(back: readonly string[]): void {
  try { sessionStorage.setItem(EDITED_FROM, JSON.stringify(back)); } catch { /* storage refused: back is the circle */ }
}
/** A new component of the scene's own, or on the page of one of the library's, of the library's. */
function addComponent(label: string, made: Parameters<typeof addedComponent>[1]): { readonly key: string } | { readonly refused: string } {
  if (part !== undefined && partAt(part).host === undefined) return addPart(label, made.makes, made.racks, made.charts);
  const { key, components } = addedComponent(SCENE, made, label);
  setNames({ ...SCENE, components });
  edited();
  return { key };
}
/** Open the component `key` to edit it: once the edit before it is kept, which may make this scene one of the person's own. */
function openPart(key: string, fresh = false): void {
  setTimeout(() => {
    keepBack([...(part === undefined ? [] : partsBack()), sceneName]);
    const host = part === undefined ? sceneName : partAt(part).host;
    const name = host === undefined ? key : partName(host, key);
    if (fresh) choose(name, true);
    else pickScene(name, {});
  }, 20);
}
/** Back to where the component was opened from. */
function leavePart(): void {
  const back = partsBack();
  const to = back.pop() ?? "circle";
  keepBack(back);
  setTimeout(() => pickScene(to, {}), 20);
}
/** A new blank scene; the still of a deleted one whose name it takes is not its. */
function blank(): string {
  const name = newMine();
  forgetStill(name);
  return name;
}
/** Where a scene is in the window in Play: its middle, how large its pixel, and what shows of it clear of the pad. Not `origin()`, which this scene's camera may have moved. */
function keepSceneAt(): void {
  if (shell.mode !== "play") return;
  const box = canvas.getBoundingClientRect();
  const { width, height } = playRoom(box);
  const middle = sceneOrigin();
  keepPlace({ x: box.left + middle.x, y: box.top + middle.y, scale: stillScale(), width, height, pad: height < box.height ? "under" : width < box.width ? "beside" : "none" });
}
/** Where it is now, a part by itself included, for its picture to ease to as it opens. */
function sceneHere(): Here {
  const box = canvas.getBoundingClientRect();
  const { x, y, scale } = aloneView ?? { ...sceneOrigin(), scale: stillScale() };
  const at = { x: box.left + x, y: box.top + y, scale };
  if (shell.mode === "play") return at;
  const { width, height } = editRoom();
  return { ...at, room: { left: box.left, top: box.top, right: box.left + width, bottom: box.top + height } };
}
/** Run another scene. */
function choose(name: string, fresh = false): void {
  keepSceneAt();
  // A new scene opens with the library, to add to it.
  pickScene(name, fresh ? { add: true } : {});
}
function scenesAll(): { name: string; label: string; about: string }[] {
  return Object.entries(SCENES).map(([name, { label, about }]) => ({ name, label, about }));
}
const project = attachProject(document.querySelector<HTMLElement>("#project")!, LIBRARY, (name) => select(name), {
  current: sceneName,
  all: scenesAll(),
  pick: (name) => void choose(name),
});
const console_ = createConsole(
  document.querySelector<HTMLElement>("#console")!,
  [
    ...Object.entries(world.entities).map(([name, live]) => ({ name, label: live.label ?? name })),
    ...Object.entries(world.templates).map(([name, template]) => ({ name, label: template.label ?? name })),
  ],
  clock,
  () => shell.setMode("play"),
);

let lastFrame: number | undefined;
/** Seconds since the last engine step not yet stepped: the remainder of a frame (web/stepper.ts). */
let carry = 0;
/** Set when the picture is out of date for a reason other than the patch, such as a resize. */
let needsDraw = true;
/** The scene was found settled and nothing has stepped or changed it since, so it is not looked through again every frame. */
let resting = false;
/** Milliseconds spent in each part of the last active frame, and recent gaps between frames. */
const timing = { step: 0, draw: 0, panel: 0, gaps: [] as number[], frames: 0, skipped: 0 };

/** The launcher is over the scene, which is held as it was (behind.ts). */
let held = false;
/** The next frame asked for. */
let nextFrame = 0;

function frame(now: number): void {
  nextFrame = requestAnimationFrame(frame);
  if (!drawable) return;
  const before = timing.frames;
  const drawn = needsDraw;
  advance(now);
  previews.tick(renderer, world, notHidden, drawn || timing.frames !== before);
  // Drawn once: a list of layers is for telling them apart, and costs nothing while it is read.
  if (toDraw !== undefined) thumbs.show(...picturesOf(toDraw));
  toDraw = undefined;
  thumbs.tick(renderer, world, notHidden, false);
}

function advance(now: number): void {
  surfaces.fresh();
  // Paused: nothing steps and the hand is not read, so a touch waits for play;
  // the picture is still redrawn when it needs to be. A step asked for runs one STEP.
  const still = transport.paused || moving;
  const stepping = transport.paused && transport.takeStep();
  // A step moves a playing sound on by a step too (47.L3).
  if (stepping) player.nudge(STEP);
  if (still && !stepping) {
    lastFrame = now;
    carry = 0;
    if (needsDraw) {
      needsDraw = false;
      applyPose();
      applyDragPreview();
      if (watchAlone() || cameraMoves()) resize();
      drawing.calm = lessMotion.matches && shell.mode === "play";
  drawing.sync(world, shownInScene, aloneView?.members);
      drawBackdrop();
      voices.sync(world, heardInScene);
      player.bend(bendOf(world, heardInScene));
      voiceTouch.sync();
      hearHint.hidden = !voicesWait();
      picture.render(stage, camera, rootEffects(), drawing);
      markSelection();
      showData(0);
    }
    return;
  }
  let changed = needsDraw || stepping;
  // Sources and sounds are read below, once the step is known: only aimed signals tell a change here.
  soundsNow = [];
  const heard = gather(world, signalsNow(true));
  if (JSON.stringify(heard) !== JSON.stringify(inputs)) changed = true;
  inputs = heard;
  // A source that is on changes over time by itself, so never rest while one is.
  if (sources.some((source) => source.state) || voiceTouch.active || soundClock.active || sounds?.active() || looper.active() || history_?.live() || GESTURES.some((input) => handNow[input]! > 0)) changed = true;
  if (!changed && (resting || isSceneSettled(world))) {
    resting = true;
    // Trails left by what has stopped go on fading; nothing else is done.
    if (picture.fading && lastFrame !== undefined) picture.render(stage, camera, rootEffects(), drawing, Math.min(0.1, (now - lastFrame) / 1000), true);
    // Idle: time still passes, so the next active step is one frame long, not
    // zero (which would swallow a tap) and not the whole pause.
    lastFrame = now;
    carry = 0;
    timing.skipped++;
    return;
  }
  resting = false;
  // Whole engine steps since the last frame, at a fixed rate; the rest carries
  // over. A step asked for while paused is exactly one.
  let steps = 1;
  if (!stepping) {
    const next = stepsFor(carry, lastFrame === undefined ? 0 : (now - lastFrame) / 1000);
    steps = next.steps;
    carry = next.carry;
  }
  if (steps === 0 && !needsDraw) {
    // A frame shorter than a step (a 144 Hz screen): nothing new to draw yet.
    lastFrame = now;
    return;
  }
  needsDraw = false;
  if (lastFrame !== undefined) {
    timing.gaps.push(now - lastFrame);
    if (pace.frame(now - lastFrame)) resize();
    if (timing.gaps.length > 60) timing.gaps.shift();
  }
  lastFrame = now;
  timing.frames++;

  const t0 = performance.now();
  for (let i = 0; i < steps; i++) {
    // Seconds this step lies behind the frame: the steps still to come, and the remainder.
    const behind = stepping ? 0 : carry + (steps - 1 - i) * STEP;
    stepOnce(behind, i === steps - 1 ? undefined : now - behind * 1000, stepping ? undefined : now - behind * 1000);
  }
  const t1 = performance.now();
  // Each shape reads only what its entity exposes, where it is placed.
  applyPose();
  applyDragPreview();
  // Its camera may have moved too: nothing is laid out where the view is the same.
  if (watchAlone() || cameraMoves()) resize();
  drawing.calm = lessMotion.matches && shell.mode === "play";
  drawing.sync(world, shownInScene, aloneView?.members);
  drawBackdrop();
  voices.sync(world, heardInScene);
  player.bend(bendOf(world, heardInScene));
  voiceTouch.sync();
  history_?.draw();
  states?.draw();
  hearHint.hidden = !voicesWait();
  picture.render(stage, camera, rootEffects(), drawing, steps * STEP);
  markSelection();
  watchReach(now);
  looper.update();
  const t2 = performance.now();
  timing.step = t1 - t0;
  showData(steps * STEP);
  timing.draw = t2 - t1;
  timing.panel = performance.now() - t2;
}

/** The scene's harmony as it is now (web/sources/harmony.ts): the input that gives it, its key and the chord sounding. None in a scene without one. */
function chordNow(): { readonly input: string; readonly key: number; readonly chord: NonNullable<ReturnType<typeof chordAt>> } | undefined {
  const its = harmonyOf();
  const chord = its === undefined ? undefined : chordAt(its.harmony, world.beat.at);
  return its === undefined || chord === undefined ? undefined : { input: its.input, key: its.harmony.key, chord };
}

/** How far into each sound that something lands on the scene is (web/sources/on-sound.ts). */
const soundClock = createSoundClock();
/** What a motion being set is struck by (web/ui/endings.ts), until the next step hears it. */
const struck: Signal[] = [];
/**
 * One engine step of everything: sources, sounds (read at the step's own time,
 * `behind` seconds before this frame; and the hand, as it was `until` then), the scene (struck `at` that time), and what its events did.
 */
function stepOnce(behind: number, until?: number, at?: number): void {
  const dt = STEP;
  shareTempo();
  world.beat.late = heardLate(player.current());
  // Loops do what the person did, on the scene's clock, before anything is read.
  looper.step(dt, behind);
  for (const source of sources) {
    if (!source.state) continue;
    const settings = Object.fromEntries(Object.entries(source.settings).map(([name, setting]) => [name, setting.value]));
    source.value = step(source.patch, source.state, settings, dt)[OUT]!;
  }
  // A playing sound gives the words it marks to every entity that listens.
  // Merged by shape, so where two sounds give one word, one's release (a
  // frame of 0) is hidden while the other holds it (47.L6), and a direction's
  // larger lean wins.
  soundsNow = sounds?.frame(behind, remembersBars(world)) ?? [];
  const signals = landed([...signalsNow(false, until), ...struck.splice(0), ...soundClock.step(dt, new Map([...voiceTouch.heads(), ...(sounds?.heads() ?? [])]), followedSound)]);
  voiceTouch.step(signals);
  history_?.step(heardNow(signals), dt);
  inputs = gather(world, signals);
  // The scene delivers each signal to the entities that listen and it reaches.
  const { events, routed } = stepScene(world, signals, dt);
  if (shell.showing("graph")) graphView.step(dt);
  for (const event of events) {
    voices.strike(world, event, heardInScene, landed.now ? undefined : at);
    if (event.instance === undefined) struckAt.set(`${event.entity}\u0000${event.name}`, { at: performance.now(), hard: event.values.strength ?? 1 });
    const its = routed.filter((r) => r.event === event);
    const reached = its.some((r) => r.kind === "give" && r.route.give.to === selected);
    const did = its
      .map((r) => (r.kind === "spawn" ? `${world.templates[r.route.spawn]?.label ?? r.route.spawn} ${r.instance}` : r.kind === "clear" ? `${world.templates[r.route.clear]?.label ?? r.route.clear} ×${r.count} cleared` : `${labelOf(r.route.give.to)}.${r.route.give.input} = ${format(r.value)}`))
      .join(", ");
    const who = event.instance === undefined ? labelOf(event.entity) : `${world.templates[event.entity]?.label ?? event.entity} ${event.instance}`;
    const carried = Object.entries(event.values).map(([name, v]) => `${name} ${format(v)}`).join(" ");
    console_.add({ time: event.time, from: event.entity, who, event: event.name, carried, did });
    // The Timeline marks the selected entity's own events, and what reached it.
    if (shell.mode === "edit" && (event.entity === selected || reached)) timeline.mark(event.time, event.entity === selected ? event.name + (did ? ` → ${did}` : "") : `${who}: ${event.name}`);
  }
  const now_ = world.entities[selected]!.state;
  // In Play nothing shows the Timeline, so nothing is recorded.
  if (shell.mode === "edit") timeline.record(world.time, (property) => now_.values[property] ?? 0, (machine) => now_.nodes[machine]?.group?.phase);
}

let program = compile(patch);
/** The nodes worth showing: those named in the patch, not the parts presets and links expand into. */
const named = () => program.order.filter(({ id }) => !id.includes(".") && !id.startsWith("link ") && !(id in patch.properties));
let shownNodes = named();

/** The state whose view is open (docs/mockups/state-view.html): of which entity, and whether it is being tried, running as kept. */
let holding: (Held & { readonly entity: string; readonly trying: boolean; readonly scope: string | undefined }) | undefined;
/** Try: in Edit, a touch on the scene plays what is being edited rather than choosing, until it is pressed again. */
let trying = false;
/** Whether it does now: not on the Sounds tab, nor with a driver in hand or a value being picked, which take the touch. */
const triedNow = (): boolean => trying && shell.mode === "edit" && shell.showing("scene") && !listening() && !previewed() && tray?.current === undefined && pickControl?.on !== true;
/** The entity tried: the one the list points at, else the chosen one. */
const triedEntity = (): string => aloneEntity ?? selected;
/** The one entity a touch plays in Edit; undefined where nothing is tried, or the whole scene is (its effects, its camera). */
function triedAlone(): string | undefined {
  const entity = triedEntity();
  return !triedNow() || entity === world.root ? undefined : entity;
}
/** Whether `entity` is tried, and of a part of it by itself, whether what `inPart` says of its components is: nothing else sounds. */
function triedHere(entity: string, inPart: (members: ReadonlySet<string>) => boolean = () => true): boolean {
  if (!triedNow()) return false;
  if (triedEntity() === world.root) return shownInScene(entity);
  return entity === triedEntity() && (aloneView?.members === undefined || inPart(aloneView.members));
}
const tryButton = document.querySelector<HTMLButtonElement>("#sceneTry")!;
tryButton.addEventListener("click", () => setTrying(!trying));
function setTrying(on: boolean): void {
  trying = on;
  if (on) {
    setPanning(false);
    // Its voices may start in this touch, and nothing answers in a scene held still.
    player.unlock();
    if (transport.paused) transport.setPaused(false);
  }
  tryButton.setAttribute("aria-pressed", String(on));
  // A state open is held while it is edited, and runs as it is kept while it is tried.
  if (holding !== undefined) holdState(holding);
  needsDraw = true;
}
/** Whether States was the view open, when last looked at. */
let wasStating = false;
/** The entity running held, as built. */
let heldLive: unknown;
/** A definition as the scene keeps it: its repeats and arrangements written out. */
const expanded = (definition: EntityDefinition): EntityDefinition => (definition.repeats === undefined && definition.arrangements === undefined ? definition : expandRepeats(definition, LIBRARY));
/** The values of a definition that are its own to say: a group's copies have theirs from the group. */
const knobsIn = (name: string) => (written: EntityDefinition): readonly Knob[] => {
  const definition = expanded(written);
  return ownKnobs(definition, knobPages({ ...world.entities[name]!, definition }, LIBRARY, true).flatMap((page) => page.knobs));
};
let lensMemo: { readonly truth: EntityDefinition; readonly held: Held; readonly shown: EntityDefinition } | undefined;
/** An entity's definition as its views show it: in the state open, its values those the state says. */
function shownDefinition(name: string): EntityDefinition {
  const truth = world.entities[name]!.definition;
  if (holding?.entity !== name) return truth;
  if (lensMemo?.truth !== truth || lensMemo.held !== holding) lensMemo = { truth, held: holding, shown: lensed(truth, holding, knobsIn(name)(truth), LIBRARY) };
  return lensMemo.shown;
}
const NONE_SAID: ReadonlyMap<string, number> = new Map();
let saidMemo: { readonly truth: EntityDefinition; readonly held: Held; readonly said: ReadonlyMap<string, number> } | undefined;
/** What the state open says, by property: what each is without it. */
function saidNow(): ReadonlyMap<string, number> {
  if (holding === undefined || holding.entity !== selected) return NONE_SAID;
  const truth = world.entities[selected]!.definition;
  if (saidMemo?.truth !== truth || saidMemo.held !== holding) {
    const knobs = knobsIn(selected)(truth);
    const [with_, without] = [saidBy(truth, holding, knobs), holding.inner === undefined ? undefined : saidBy(truth, { on: holding.on, outer: holding.outer }, knobs)];
    const said = new Map<string, number>();
    for (const knob of knobs) {
      const rests = without?.get(knob.property) ?? knob.rests ?? [knob.rest];
      const now = with_.get(knob.property) ?? knob.rests ?? [knob.rest];
      if (now.some((value, k) => Math.abs(value - rests[k]!) > 1e-9)) (knob.channels ?? [knob.property]).forEach((key, k) => said.set(key, rests[k]!));
    }
    saidMemo = { truth, held: holding, said };
  }
  return saidMemo.said;
}
/** An edit of an entity as shown, as it is kept: in a state's view, what changed among its values is the state's. */
function keptOf(name: string, definition: EntityDefinition): { definition: EntityDefinition; racks?: string[] } {
  if (holding?.entity !== name) return { definition };
  const kept = unlensed(world.entities[name]!.definition, world.entities[name]!.racks, expanded(definition), holding, knobsIn(name), LIBRARY);
  return { definition: kept.definition, racks: [...kept.racks] };
}
/** Open a state's view, or leave it. */
function holdState(next: Held | undefined): void {
  const was = holding;
  // Another state of the same thing is still seen from where one is; the thing itself is where it was opened.
  const from = was?.entity === selected && was.on === next?.on ? was.scope : focusBar?.scope;
  holding = next === undefined || world.entities[selected] === undefined ? undefined : { ...next, entity: selected, trying, scope: from };
  for (const name of new Set([was?.entity, holding?.entity])) if (name !== undefined && world.entities[name] !== undefined) rebuild(name, { definition: world.entities[name]!.definition });
  showBand();
}
/** The view open is still of what is chosen and where the drawer is: else it is left. */
/** Whether where the drawer is, is in the thing whose state is open: of the whole entity's, anywhere in it but another's own States. */
const stillIn = (definition: EntityDefinition, on: string): boolean => (on === "" && focusBar!.stating === undefined) || subjectOf(definition, focusBar!.scope, LIBRARY).on === on;
function checkHold(): void {
  const stating = focusBar?.stating;
  const cameIn = stating !== undefined && !wasStating;
  wasStating = stating !== undefined;
  if (holding === undefined) return showBand();
  const live = world.entities[holding.entity];
  const gone = live === undefined || holding.entity !== selected || !holds(live.definition, holding) || (focusBar !== undefined && !stillIn(live.definition, holding.on));
  if (gone) return holdState(undefined);
  const key = chartKey(holding.inner ?? holding.outer);
  if (stating !== undefined && stating.at !== key) {
    // Come to from another view, States is on the state open; its list or an arrow gone to, the state is left, and the thing runs.
    if (cameIn && stating.at === undefined) return focusBar!.showStates(key);
    return holdState(undefined);
  }
  // Built again from what was kept (undo): held again.
  if (!holding.trying && !Object.hasOwn(world.copies, holding.entity) && live !== heldLive) rebuild(holding.entity, { definition: live!.definition });
  showBand();
}
/** Whether what is open was gone into from the state's own view: a value of it by itself, or something the thing holds. */
const withinState = (): boolean => holding !== undefined && focusBar !== undefined && focusBar.stating === undefined && (focusBar.value !== undefined || focusBar.scope !== holding.scope);
const focusHead = (): HTMLElement => focusBar!.element.querySelector<HTMLElement>(".focus-head")!;
const stateBand = createStateBand({
  go: (held) => {
    if (focusBar?.stating !== undefined) focusBar.showStates(chartKey(held.inner ?? held.outer));
    holdState(held);
  },
  rename: (id, name) => stateChart.rename(id, name),
  back: () => {
    if (withinState()) return focusHead().querySelector<HTMLButtonElement>(".focus-where .focus-back")?.click();
    holdState(undefined);
    focusBar?.showStates();
  },
});
/** The header: a state's band in place of the trail while one is open, and what is done to its states beside either. */
let besideNow: { readonly head: Element | undefined; readonly buttons: readonly HTMLElement[] } = { head: undefined, buttons: [] };
function showBand(): void {
  if (focusBar === undefined) return;
  const head = focusHead();
  // The values beside the one open are the header's, drawn with it: the band borrows them.
  const where = head.querySelector(".focus-where") ?? undefined;
  if (where !== besideNow.head) besideNow = { head: where, buttons: [...head.querySelectorAll<HTMLElement>(":scope > .focus-back")] };
  const chart = holding === undefined ? undefined : (world.entities[holding.entity] === undefined ? undefined : chartsOf(world.entities[holding.entity]!.definition)[holding.on]);
  if (stateBand.element.parentElement === null) head.before(stateBand.element);
  const tools = focusBar.stating === undefined || stateChart.tools.childElementCount === 0 ? [] : [stateChart.tools];
  if (tools.length === 0) stateChart.tools.remove();
  const within = withinState() ? head.querySelector(".focus-crumb.here")?.textContent ?? undefined : undefined;
  stateBand.show(holding === undefined || chart === undefined ? undefined : { chart, held: holding, within, beside: [...besideNow.buttons, ...tools] });
  if (holding !== undefined && chart !== undefined) return;
  // Before Edit alone, which is always the last.
  const last = head.querySelector(":scope > #isolate");
  if (last === null) head.append(...besideNow.buttons, ...tools);
  else last.before(...besideNow.buttons, ...tools);
}

/**
 * Rebuild the entity `name` while it runs, with new racks or a new definition:
 * the scene carries over the memory of every node that did not change. Then
 * update what depends on it. It is named, not taken to be the selected one: an
 * edit committed as the selection moves still goes to the entity it was made
 * on (review finding 38.H1).
 */
function rebuild(name: string, change: { definition?: EntityDefinition; racks?: string[] }): void {
  const live = world.entities[name]!;
  if (placeOpen?.entity === name && !history.replaying) return rebuiltOpen(name, change);
  const mains = history.replaying || part !== undefined || SCENE.components === undefined ? undefined
    : fromMains(change.definition ?? live.definition, change.racks ?? live.racks, SCENE.components, LIBRARY);
  if (mains === undefined) return rebuiltAs(name, change);
  rebuiltWith(mains, name, change);
}
/** The same, of the entity that has a component open where it is used: what is made of it there is the component. */
function rebuiltOpen(name: string, change: { definition?: EntityDefinition; racks?: string[] }): void {
  const [live, open, components] = [world.entities[name]!, placeOpen!, SCENE.components!];
  let now: Kept = { definition: change.definition ?? live.definition, racks: change.racks ?? live.racks };
  const label = components[open.key]!.label ?? open.key;
  const here = madeIn(now.definition, open) !== undefined;
  if (JSON.stringify(now.definition.arrangements ?? {}).split('"open":true').length - 1 > (here ? 1 : 0)) throw new Error(`${label} is being edited where it is`);
  if (!here) {
    // Taken away with what held it.
    placeOpen = undefined;
    try {
      return rebuild(name, change);
    } catch (error) {
      placeOpen = open;
      throw error;
    }
  }
  const entry = { ...components[open.key]!, ...editedIn(now, open) } as NonNullable<SceneDefinition["components"]>[string];
  const same = JSON.stringify([entry.makes, entry.racks]) === JSON.stringify([components[open.key]!.makes, components[open.key]!.racks]);
  if (!same) {
    const main = mainGroup(now.definition, open.key);
    if (main !== undefined) now = withMain(now, main, entry, LIBRARY);
  }
  const edited_ = same ? components : { ...components, [open.key]: entry };
  const mains = fromMains(now.definition, now.racks, edited_, LIBRARY) ?? edited_;
  if (mains === components) return rebuiltAs(name, change);
  rebuiltWith(mains, name, { definition: now.definition, racks: [...now.racks] });
}
/** An entity rebuilt with the components of the scene as `mains` has them, and all that use those. */
function rebuiltWith(mains: NonNullable<SceneDefinition["components"]>, name: string, change: { definition?: EntityDefinition; racks?: string[] }): void {
  const live = world.entities[name]!;
  // A main was changed: so is every instance of it in the scene.
  const { components, formulas } = SCENE;
  const changed = Object.keys(mains).filter((key) => mains[key] !== components![key]);
  // Copies: what a definition expands to is kept by the definition itself.
  const written = (definition: EntityDefinition) => structuredClone(unmade(definition));
  const using = Object.entries(world.entities).filter(([other, { definition }]) => other !== name && ([...componentsUsed(definition.arrangements, LIBRARY)].some((key) => changed.includes(key)) || (placeOpen !== undefined && mainGroup(definition, placeOpen.key) !== undefined)));
  const before = [[name, live] as const, ...using].map(([at, { definition, racks }]) => ({ at, definition: written(definition), racks: [...racks] }));
  let done = 0;
  try {
    setNames({ components: mains, ...(formulas === undefined ? {} : { formulas }) });
    rebuiltAs(name, { ...change, definition: written(change.definition ?? live.definition) });
    done = 1;
    for (const { at, definition, racks } of before.slice(1)) {
      const main = placeOpen === undefined ? undefined : mainGroup(definition, placeOpen.key);
      const now = main === undefined ? { definition, racks } : withMain({ definition, racks }, main, mains[placeOpen!.key]!, LIBRARY);
      rebuiltAs(at, { definition: structuredClone(now.definition), racks: [...now.racks] });
      done++;
    }
  } catch (error) {
    setNames({ components: components!, ...(formulas === undefined ? {} : { formulas }) });
    for (const { at, definition, racks } of before.slice(0, done)) rebuiltAs(at, { definition, racks });
    throw error;
  }
}
function rebuiltAs(name: string, change: { definition?: EntityDefinition; racks?: string[] }): void {
  // A state whose view is open is what runs, held; what is kept is the thing as it is (ui/state-lens.ts).
  const truth = holding?.entity === name ? expanded(change.definition ?? world.entities[name]!.definition) : change.definition ?? world.entities[name]!.definition;
  if (holding?.entity === name && !holds(truth, holding)) holding = undefined;
  // A component is in use elsewhere: an edit that would stop what uses it from opening is refused, not kept.
  if (part !== undefined && !history.replaying && change.definition !== undefined) {
    const broken = brokenBy(part, truth, change.racks ?? world.entities[name]!.racks, LIBRARY);
    if (broken !== undefined) throw new Error(broken);
  }
  const held = holding !== undefined && holding.entity === name && !holding.trying && !Object.hasOwn(world.copies, name) ? holding : undefined;
  const live = replaceEntity(world, name, held === undefined ? change : { ...change, definition: heldInState(truth, held) });
  if (held !== undefined) (live as { definition: EntityDefinition }).definition = truth;
  heldLive = held === undefined ? undefined : live;
  needsDraw = true;
  edited();
  guidesShown = "";
  sceneEmpty.hidden = !sceneIsEmpty();
  if (name !== selected) return;
  // What runs, before any panel is drawn: one that fails to draw leaves the scene as it was edited.
  entity = live.entity;
  patch = entity.patch;
  state = live.state;
  program = compile(patch);
  refreshFocus();
  shownNodes = named();
  showPanels();
  showPatch();
  needsDraw = true;
}

/** `rebuild` for an edit by hand: links on a size it changes follow it (`followSizes`). Undo puts back what was kept, so it does not. */
function rebuildSized(name: string, change: { definition: EntityDefinition; racks?: string[] }): void {
  rebuild(name, { ...change, definition: roomed(followSizes(world.entities[name]!.definition, change.definition, LIBRARY), LIBRARY) });
}

/** What an input is, for a motion that takes it: a sound's own is the word it gives, called by the sound. */
function heardAs(input: string): { shape: Shape; label: string } | undefined {
  const voice = voiceOf(input);
  if (voice !== undefined) return { shape: VOICE_GIVES[voice.gives], label: soundInputLabel(input) };
  const word = wordOf(input) ?? (sounds?.list() ?? []).flatMap((s) => s.words.filter((w) => soundInput(s.id, w) === input).map(wordOf))[0];
  return word === undefined ? undefined : { shape: word.shape, label: wordOf(input)?.label ?? soundInputLabel(input) };
}
/** What an input is called: a sound's own by the sound, any other by its name. */
function soundInputLabel(input: string): string {
  const voice = voiceLabel(input);
  if (voice !== undefined) return voice;
  const sound = (sounds?.list() ?? []).find((s) => s.words.some((word) => soundInput(s.id, word) === input));
  return sound?.name ?? wordOf(input)?.label ?? input;
}

// The editor: the panels, built for the selected entity whether or not they
// show, and kept live only while they do.
const phone = window.matchMedia(PHONE);
/** Panels beside the scene, and room for one each side of it. */
const [desk, wide] = [window.matchMedia(DESK), window.matchMedia(WIDE)];
phone.addEventListener("change", () => showPanels());
/** Pick in the scene (ui/pick.ts), from the phone's crumbs: attached once the scene view is. */
let pickControl: PickControl | undefined;
/** Entities hidden from the scene view while editing, with everything under them. */
const hidden = new Set<string>();
// Edit shows the scene plain, since a touch lands on the real shapes, not on what an effect makes of them;
// the button in the scene's corner, or the root's eye in the layers, shows its effects.
if (world.root !== undefined) hidden.add(world.root);
const effectsButton = document.querySelector<HTMLButtonElement>("#effectsShown")!;
/** The effects were shown because the whole scene was chosen, not by its button: hidden again when something in it is. */
let effectsLent = false;
/** How many entities the scene holds besides its root. */
const shapesCount = () => Object.keys(world.entities).length - (world.root === undefined ? 0 : 1);
effectsButton.addEventListener("click", () => setHidden(world.root!, !hidden.has(world.root!)));
/** The effects button as it is now: only in Edit, and only on a scene whose root has effects. */
function placeEffectsButton(): void {
  const root = world.root;
  effectsButton.hidden = shell.mode !== "edit" || !shell.showing("scene") || aloneView !== undefined || !hasEffects();
  if (root === undefined) return;
  const on = !hidden.has(root);
  effectsButton.setAttribute("aria-pressed", String(on));
  effectsButton.replaceChildren(icon(on ? "eye" : "eyeOff"), "Effects");
}
/** Hide an entity in Edit, or show it again. */
function setHidden(name: string, hide: boolean): void {
  if (name === world.root) effectsLent = false;
  if (hide) hidden.add(name);
  else hidden.delete(name);
  // Seen at once, even paused or at rest.
  needsDraw = true;
  showPanels();
}
/** Whether an entity belongs to `parent`, at any depth. */
function under(name: string, parent: string): boolean {
  for (let at = world.entities[name]!.parent; at !== undefined; at = world.entities[at]!.parent) if (at === parent) return true;
  return false;
}
/** Whether the scene view draws an entity: in Play every one; in Edit, not one hidden or under one hidden. */
function shownInScene(name: string): boolean {
  if (shell.mode === "play") return true;
  // A part of an entity by itself, or an entity with what belongs to it.
  const lone = aloneEntity ?? selected;
  if (aloneView !== undefined && name !== lone && (aloneEntity !== undefined || aloneView.members !== undefined || !under(name, lone))) return false;
  return notHidden(name);
}
/** Whether an entity shows on the whole canvas in Edit: neither it nor what it is under is hidden. */
function notHidden(name: string): boolean {
  for (let at: string | undefined = name; at !== undefined; at = world.entities[at]!.parent) {
    // A copy is hidden with its group too.
    if (hidden.has(at) || (world.copies[at] !== undefined && hidden.has(world.copies[at]!.group))) return false;
  }
  return true;
}
/** The root's effects to do to the picture now: in Edit, none while it is hidden. */
const rootValues: Record<string, number> = {};
function rootEffects(): readonly EffectNow[] {
  const root = world.root;
  if (root === undefined || aloneView !== undefined || !shownInScene(root)) return [];
  return effectsNow(world.entities[root]!.definition, exposedInto(world, root, rootValues), world.placed[root]!, LIBRARY);
}
/** What the editor calls an entity. */
/** A blank scene's one thing is called what the scene is: "canvas" is only its name in the data. */
const labelOf = (name: string): string => world.entities[name]!.label ?? ((name === "canvas" && document.querySelector<HTMLElement>("#sceneLabel")?.textContent?.trim()) || name);
/** What the scene is called, as its header says. */
const sceneLabel = (): string => document.querySelector<HTMLElement>("#sceneLabel")?.textContent?.trim() || selected;
/** The entity that is all the scene holds, if one is. */
const onlyOne = (): string | undefined => (cardsUnder(undefined).length === 1 && shapesCount() === 1 ? cardsUnder(undefined)[0]!.name : undefined);
/** Build the panels for the selected entity. */
function showPanels(): void {
  placeEffectsButton();
  // A thumb held on a slider keeps its panel: the entity is rebuilt under it as it moves, the panels once it is let go of.
  if (dragging()) return whenSettled(showPanels);
  tray?.render();
  const live = world.entities[selected]!;
  // A pad held from the keyboard is about to be replaced, and would never be
  // let go of. A finger's hold lets go wherever the finger lifts.
  for (const name of Object.keys(world.entities)) for (const input of GESTURES) hand.set(name, input, "pad key", false);
  const name = selected;
  const chain = deviceChain(name, live.definition, live.racks, LIBRARY, live.hears);
  // The Timeline's lanes: its properties, and the state machines running now.
  const lanes = {
    properties: timelineProperties(live),
    machines: chain.frames.filter((frame) => frame.assigned).flatMap((frame) => frame.devices.flatMap((d) => {
      if (d.kind === "state machine") return [d.id];
      // A behaviour's machines are the states nodes inside its motion.
      if (d.kind === "behaviour") return Object.entries(LIBRARY.expressions?.[d.what]?.nodes ?? {}).filter(([, node]) => "states" in node).map(([id]) => `${d.id}.${id}`);
      return [];
    })),
  };
  const key = JSON.stringify(lanes);
  if (name !== lanesShown.name) timeline.reset(lanes);
  else if (key !== lanesShown.lanes) timeline.relane(lanes);
  lanesShown = { name, lanes: key };
  sceneEmpty.hidden = !sceneIsEmpty();
  timelineEmpty.hidden = lanes.properties.length + lanes.machines.length > 0;
  needsDraw = true;
  transport.showTempo();
}

/**
 * The Timeline's property lanes: each component's properties by its kind's
 * words, under the component, a colour as one lane, a place left out until
 * something moves it (as All lists them). Properties outside any
 * component follow by their names.
 */
function timelineProperties(live: LiveEntity): TimelineProperty[] {
  const specs = live.entity.patch.properties;
  const rangeOf = (property: string) => (specs[property]?.range === undefined ? {} : { range: specs[property]!.range! });
  const components = live.definition.components ?? {};
  // A group's hundreds of copies would be thousands of lanes, each recorded every step: its path and what its copies hold stand for them.
  const lanes: TimelineProperty[] = knobPages(live, LIBRARY).filter((page) => hasLanes(page.component, components[page.component]!)).flatMap((page) => page.knobs.map((knob) => ({
    name: knob.property, label: knob.label, group: knob.component,
    ...(knob.channels === undefined ? rangeOf(knob.property) : { colour: knob.channels }),
  })));
  for (const property of Object.keys(specs)) if (!Object.hasOwn(components, property.split(".")[0]!)) lanes.push({ name: property, ...rangeOf(property) });
  return lanes;
}

// The Graph, the editor (ui/graph-view.ts): the scene, an entity, an
// motion. A tab beside the scene on a desktop, the whole scene view on a
// phone; the scene keeps running underneath.
const patchSection = document.querySelector<HTMLElement>("#patch")!;
/** Assign or remove one of an entity's racks; a message if it was refused. */
function assignRack(name: string, rack: string, on: boolean): string | undefined {
  const offered = Object.keys(world.entities[name]!.definition.racks ?? {});
  const chosen = new Set(world.entities[name]!.racks);
  if (on) chosen.add(rack);
  else chosen.delete(rack);
  try {
    rebuild(name, { racks: offered.filter((r) => chosen.has(r)) });
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
const graphView = createGraph(patchSection, {
  world,
  registry: LIBRARY,
  labelOf,
  selected: () => selected,
  select: (name) => select(name),
  addTo: (name) => {
    const add = Object.keys(world.entities[name]!.definition.components ?? {}).length === 0 ? ADD_SHAPE : { label: "Add a motion", icon: "add" as const, run: () => focusBar?.showMotion(ADD_MOTION) };
    return { ...add, run: () => {
      patchSection.querySelector<HTMLElement>("[data-close]")?.click();
      add.run();
    } };
  },
  input: (name, input) => inputs[name]?.[input] ?? 0,
  sources: () =>
    sources.map((source) => ({
      name: source.name,
      drives: source.drives,
      what: source.what,
      on: source.state !== undefined,
      settings: Object.entries(source.settings).map(([key, setting]) => ({ key, ...setting })),
    })),
  switchSource: (name, on) => switchSource(sources.find((source) => source.name === name)!, on),
  setSourceSetting: (name, key, value) => {
    sources.find((source) => source.name === name)!.settings[key]!.value = value;
    transport.showTempo();
  },
  setDefinition: (name, definition) => {
    try {
      rebuild(name, { definition });
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  },
  assign: assignRack,
});
/** Draw the Graph afresh for the selected entity, if it shows. */
function showPatch(): void {
  if (!shell.showing("graph")) return;
  // A thumb held on one of its sliders keeps the Graph as it is until it is let go of.
  if (dragging()) return whenSettled(showPatch);
  graphView.render(window.matchMedia(PHONE).matches);
}

const player = createPlayer();
// The scene's voices, heard as its shapes are drawn: each frame, from what each entity exposes.
const voices = createVoices(() => player.current());
const hearHint = document.querySelector<HTMLElement>("#hearHint")!;
/** Whether an entity's voices sound: while the transport runs, in Play where the entity is shown (the owner's ask), and in Edit where it is tried, a part's own alone. */
const heardInScene = (name: string, component?: string) => !transport.paused && (shell.mode === "play" ? shownInScene(name) : triedHere(name, (members) => component === undefined || members.has(component)));
// A scene with voices waits for a first touch to sound: browsers start audio only in one.
// iOS starts it as a finger lifts, not as it lands.
for (const type of ["touchend", "pointerup", "click", "keydown"]) {
  document.addEventListener(type, () => voicesWait() && player.unlock(), { capture: true, passive: true });
}


// The voices played by touch, attached to a shape, a group or a whole entity
// (docs/voices-plan.md): sounded by audio/played.ts, told who touches them by voice-touch.ts.
const playedVoices = createPlayedVoices(() => player.current(), (id) => sounds?.voice(id), () => world.beat.period, () => chordNow(), world.beat);
const voiceTouch = createVoiceTouch({
  world,
  registry: LIBRARY,
  surfaces,
  played: playedVoices,
  touch: BINDINGS.touch,
  playing: () => shell.mode === "play",
  paused: () => transport.paused,
  shown: shownInScene,
  tried: (name, on) => triedHere(name, (members) => on === undefined || componentsIn(world.entities[name]!.definition, on, [...members]).length > 0),
});
/** Whether something is to be heard once a first touch lets it. */
const voicesWait = () => voices.waiting || (player.current()?.state !== "running" && (shell.mode === "play" || triedNow()) && !transport.paused && voiceTouch.any);
/** The voice a sound is being brought in for (Import, from its view): it plays it once it is in. */
/** A motion's card that a sound is being brought for, to land on, and the sounds the scene had. */
let landingFor: { readonly had: readonly string[]; readonly done: (id: string) => void } | undefined;
let bringingFor: { readonly entity: string; readonly target: string | undefined; readonly voice: string | undefined; readonly had: readonly string[] } | undefined;
/** An edit of the chosen entity's voices; whether it was taken. */
function editVoices(edit: { readonly definition: EntityDefinition; readonly racks: readonly string[] }): boolean {
  const refused = tryRebuild(selected, { definition: edit.definition, racks: [...edit.racks] });
  if (refused !== undefined) say(refused);
  return refused === undefined;
}
/** A voice on `target` of the chosen entity, and what it is on moved by it: its name. It has one: where there is one already, that one, given the sound. */
function addVoice(target: string | undefined, sound: string | undefined, tone?: Sound): string | undefined {
  const live = world.entities[selected]!;
  const has = voiceOn(live.definition, target);
  if (has !== undefined) {
    if (sound !== undefined || tone !== undefined) voiceSound(has, sound, tone);
    return has;
  }
  const { tap, hold, drag } = BINDINGS.touch;
  const made = withVoice(live.definition, live.racks, target, sound, [tap, hold, ...(drag === undefined ? [] : givenBy(drag))], LIBRARY, tone);
  if (!editVoices(made)) return undefined;
  say(`${made.name} added`);
  return made.name;
}
/** Another sound for `voice` of the chosen entity, or one of its own, `tone`. */
function voiceSound(voice: string, sound: string | undefined, tone?: Sound): void {
  const { definition, racks } = world.entities[selected]!;
  const play = playOf(definition, voice);
  if (play === undefined) return;
  const { sound: _was, ...kept } = play;
  // The parts picked were of the sound before: the same kinds are played of this one.
  const rest = sound === play.sound ? kept : { ...kept, slots: Object.fromEntries(Object.entries(play.slots).map(([slot, { part: _part, ...slotted }]) => [slot, slotted])) };
  const next = withPlay(definition, voice, sound === undefined ? rest : { ...rest, sound });
  editVoices({ definition: tone === undefined ? next : withProperty(next, `${voice}.wave`, { rest: soundNumber(tone) }, LIBRARY), racks });
}
/** A voice played in Edit, from its view or on what it is on. */
function pressVoice(key: string, touch: Touch | undefined, alone?: Slot): void {
  if (touch !== undefined || alone !== undefined) {
    player.unlock();
    if (transport.paused) transport.setPaused(false);
  }
  voiceTouch.press(key, touch, alone);
  needsDraw = true;
}
/** A finger on what the open Voice view is of, in the scene: it plays that voice, until it lifts, wherever it goes. Whether it landed there. */
function playVoiceAt(event: PointerEvent): boolean {
  const at = focusBar?.voice;
  const live = world.entities[selected];
  if (at === undefined || live === undefined || event.button !== 0) return false;
  const voice = at.voice ?? voiceOn(live.definition, at.on);
  const play = voice === undefined ? undefined : playOf(live.definition, voice);
  if (play === undefined) return false;
  const box = canvas.getBoundingClientRect();
  const [scale, centre, placed] = [viewScale(), origin(), world.placed[selected]!];
  const values = exposedValues(live.entity, live.state);
  const whole = Math.max(1, reachNow(selected));
  const on = play.on === undefined ? { x: 0, y: 0, reach: whole, from: (x: number, y: number) => Math.hypot(x, y) - whole } : targetIn(live.definition, play.on, layout(live.definition, values, LIBRARY));
  if (on === undefined) return false;
  const middle = { x: box.left + centre.x + (placed.x + on.x) * scale, y: box.top + centre.y + (placed.y + on.y) * scale };
  if (on.from((event.clientX - middle.x) / scale + on.x, (event.clientY - middle.y) / scale + on.y) * scale > 12) return false;
  const key = voiceKey(selected, voice!);
  const far = Math.max(1, on.reach * scale);
  const share = (v: number) => Math.min(1, Math.max(-1, v / far));
  let touch: Touch = { strength: 1, across: share(event.clientX - middle.x), up: share(middle.y - event.clientY), speed: 0 };
  const finger = startDrag({ ...middle, across: far, up: far }, event.clientX, event.clientY, event.timeStamp / 1000, (way) => pressVoice(key, (touch = { ...touch, ...way })));
  pressVoice(key, touch);
  const move = (e: PointerEvent) => void (e.pointerId === event.pointerId && finger.move(e.clientX, e.clientY, e.timeStamp / 1000));
  const up = (e?: Event) => {
    if (e instanceof PointerEvent && e.pointerId !== event.pointerId) return;
    finger.end();
    window.removeEventListener("pointermove", move);
    for (const type of ["pointerup", "pointercancel", "blur"]) window.removeEventListener(type, up);
    pressVoice(key, undefined);
  };
  window.addEventListener("pointermove", move);
  for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, up);
  return true;
}
/** Take voices away, as one edit. */
function removeVoices(entity: string, names: readonly string[]): string | undefined {
  const last = names.at(-1)!;
  const live = world.entities[entity]!;
  const before = { definition: live.definition, racks: [...live.racks] };
  let left: { definition: EntityDefinition; racks: readonly string[] } = before;
  try {
    for (const name of names) left = withoutComponent(left.definition, left.racks, name, LIBRARY);
    rebuild(entity, { definition: left.definition, racks: [...left.racks] });
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  history.last = 0;
  say(`${last} removed`, [{ label: "Undo", run: () => undo(entity, before) }]);
  return undefined;
}
/** The view of a voice of the chosen entity: `named`, or the one on `target`, or what to choose where there is none. */
function voiceOfChosen(target: string | undefined, named: string | undefined, at: VoiceAt): VoiceShown {
  const entity = selected;
  const now = () => world.entities[entity]!;
  const voice = named ?? voiceOn(now().definition, target);
  const play = voice === undefined ? undefined : playOf(now().definition, voice);
  const key = voiceKey(entity, voice ?? "");
  const own = soundsOffered();
  const all = sounds?.list() ?? [];
  // As it is written, not as the scene has it: that comes a step after a choice.
  const tone = () => (voice === undefined ? undefined : componentProperties(now().definition.components![voice]!, LIBRARY).wave?.rest);
  return voiceView({
    key,
    at,
    play,
    // The scene's own first, then the rest of the library.
    sounds: { scene: own, library: all.filter((sound) => !own.some(({ id }) => id === sound.id)) },
    choose: (sound) => {
      const id = "id" in sound ? sound.id : undefined;
      const tone = "own" in sound ? sound.own : undefined;
      // Heard a moment later, when only a press may still let the page sound.
      player.unlock();
      void (voice === undefined ? addVoice(target, id, tone) : voiceSound(voice, id, tone));
    },
    own: () => soundOfNumber(tone()),
    bring: (by) => {
      landingFor = undefined;
      bringingFor = { entity, target, voice, had: own.map(({ id }) => id) };
      shell.open("sounds");
      sounds?.bring(by, "voice");
    },
    manage: (sound) => {
      shell.open("sounds");
      sounds?.manage(sound);
    },
    remove: () => {
      // All that is on it: none is left behind it, unseen.
      const all = named === undefined ? voicesOn(now().definition, target) : [voice!];
      const refused = voice === undefined ? undefined : removeVoices(entity, all);
      if (refused !== undefined) say(refused);
    },
    set: (next) => void (voice !== undefined && editVoices({ definition: withPlay(now().definition, voice, next), racks: now().racks })),
    loaded: () => (play === undefined ? undefined : playedVoices.loaded(play.sound, tone())),
    period: () => world.beat.period,
    measures: (loaded) => measuresOf(loaded, world.beat.period),
    press: (touch, alone) => pressVoice(key, touch, alone),
    pitch: () => (voice === undefined ? undefined : now().state.values[`${voice}.note`]) ?? ROOT,
    note: (semitones) => {
      player.unlock();
      playedVoices.note(key, semitones);
      needsDraw = true;
    },
    beat: () => world.beat.at - world.beat.late / world.beat.period,
    tempo: sceneSpeed,
    trace: () => playedVoices.trace(key),
    parts: () => (play?.sound === undefined ? undefined : sounds?.parts(play.sound)),
    mark: play?.sound === undefined || sounds?.voice(play.sound) === undefined ? undefined : (parts) => sounds!.mark(play.sound!, parts),
    hear: (stretch) => {
      player.unlock();
      if (transport.paused) transport.setPaused(false);
      playedVoices.hear(key, stretch);
      needsDraw = true;
    },
  });
}

let tempoKept = 0;
/** The metronome's period as it was last made the scene's, to tell when it is set by hand. */
let metronomeAt = 0;
/** The metronome at the scene's beat. On its setting's step, so the device chain's field stays valid; only that field is rewritten, not the panels, so a pad held meanwhile is not let go. */
function metronomeKeeps(): void {
  const setting = metronome.settings.period!;
  metronomeAt = setting.value = +Math.min(Math.max(Math.round(world.beat.period / setting.step) * setting.step, setting.min), setting.max).toFixed(4);
  const field = patchSection.querySelector<HTMLInputElement>('input[aria-label="metronome period"]');
  if (field !== null) field.value = String(metronomeAt);
}
/** The scene's tempo, in seconds a beat (src/scene/beat.ts): set from the top bar, a tune's view, and tap tempo in Play. */
function setTempoPeriod(period: number): void {
  world.beat.period = periodOf(60 / period);
  metronomeKeeps();
  // The scene keeps its tempo, once it stops changing (a drag sets it many times).
  window.clearTimeout(tempoKept);
  tempoKept = window.setTimeout(() => saveSceneTempo(sceneName, 60 / world.beat.period), 300);
}
/** It as a control shows and sets it. */
const sceneSpeed: TempoHooks = {
  bpm: () => 60 / world.beat.period,
  set: (bpm) => {
    setTempoPeriod(60 / bpm);
    transport.showTempo();
  },
};
/** One tempo, whoever changed it: the metronome's own field, or taps that set the scene's beat. */
function shareTempo(): void {
  const setting = metronome.settings.period!;
  if (setting.value !== metronomeAt) return setTempoPeriod(setting.value);
  if (Math.abs(world.beat.period - metronomeAt) <= setting.step / 2 + 1e-9) return;
  metronomeKeeps();
  transport.showTempo();
}

// The transport, in the top bar (ui/transport.ts).
const metronome = sources.find((source) => source.name === "metronome")!;
{
  const kept = sceneTempo(sceneName);
  if (kept !== undefined) world.beat.period = periodOf(kept);
  metronomeKeeps();
}
const transport = attachTransport(document.querySelector("#topbar")!, document.querySelector("#frameTime")!, {
  tempo: () => ({ period: world.beat.period, on: metronome.state !== undefined }),
  setPeriod: setTempoPeriod,
  changed: () => {
    needsDraw = true;
    // Pausing the scene pauses the sounds, so their marks stay in step with it.
    player.hold(transport.paused || held);
  },
});

// Which panels show: a scene always opens in the editor, however it was left
// (the owner: "It should always land in the editor"). Played alone it is in a session (session.ts).
/** Whether the Graph showed, and on a phone, when last looked at: only its showing draws it again (review finding 36.M5). */
let shown = "";
decorateIcons(document);
// A long press or right click on the app's controls is the app's own (a ring's
// menu, a hold): no browser menu. Typing and the Console keep theirs.
document.addEventListener("contextmenu", (event) => {
  const target = event.target as Element | null;
  if (target?.closest?.("input, textarea, select, [contenteditable], #console, .selectable") == null) event.preventDefault();
});
const sceneArrived = sceneArriving();
/** The mode when last looked at: only a change of it leaves or enters Play. */
let modeWas: "edit" | "play" | undefined;
const shell = attachShell(document.body, "edit", () => {
  // Play is the experience: it never starts paused.
  if (shell.mode === "play" && transport.paused) transport.setPaused(false);
  if (shell.mode !== modeWas) {
    if (shell.mode === "play") {
      // Played, the scene is as it is kept: no state held.
      if (holding !== undefined) holdState(undefined);
      looper.enter();
      sounds?.played();
    }
    else looper.leave();
    modeWas = shell.mode;
  }
  // Under the Sounds, the pad takes no focus or touch.
  looperElement.inert = shell.mode === "play" && shell.showing("sounds");
  if (shell.mode === "play") {
    tray?.disarm();
    pickControl?.set(false);
  }
  // Entering Play by a touch: a scene with voices may start its sound in it, with no second tap
  // (not when the installed app opens in Play, where no touch has happened yet).
  if (shell.mode === "play" && (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive !== false && Object.values(world.entities).some((live) => voicesOf(live.definition, world).length > 0)) player.unlock();
  // Only the Graph's own showing, and the layout, change what it draws.
  const now = `${shell.showing("graph")}${window.matchMedia(PHONE).matches ? " phone" : ""}`;
  if (now !== shown) {
    shown = now;
    showPatch();
  }
  needsDraw = true;
  placeEffectsButton();
  fitRoom();
  resize();
});
modeWas = shell.mode;

// Imported sounds, kept on this device; where IndexedDB cannot be used, for this visit.
/** The sounds as last shown in the panels, so a change rebuilds them only when it shows there. */
let soundsShown = "";
/** The panels redrawn if the sounds they name changed. */
function showSounds(): void {
  // Only a change of names, words or which are offered rebuilds the panels: a sound
  // starting or stopping is followed in place, so a pad held meanwhile is not let go.
  const now = JSON.stringify([soundGenerators().map(({ playing: _, ...rest }) => rest), soundsOffered().map((sound) => sound.id)]);
  if (now === soundsShown) return;
  soundsShown = now;
  showPanels();
}
/** The sounds a scene never given any is linked to, as scenes kept before step 239 may be: they are its own. */
function soundsLinked(): { sound: string }[] {
  return [...new Set([...JSON.stringify(SCENE).matchAll(/ of sound ([0-9a-f-]{36})/g)].map((found) => found[1]!))].map((sound) => ({ sound }));
}
/** The sounds whose hits changed, until what lands on them is built again: once, however many did. */
const retimed = new Set<string>();
function landAgain(): void {
  const ids = [...retimed];
  retimed.clear();
  for (const id of ids) forgetSound(id);
  for (const [name, { definition, racks, hears }] of Object.entries(world.entities)) {
    if (ids.some((id) => hears.includes(secondsInto(id)))) rebuiltAs(name, { definition: structuredClone(unmade(definition)), racks: [...racks] });
  }
}
readTimings((id) => sounds?.timing(id));
sounds = attachSounds(document.querySelector("#sounds")!, openSoundStore().catch(() => memorySoundStore()), player, {
  heardBy: (words) =>
    Object.entries(world.entities)
      .filter(([, live]) => words.some((word) => live.hears.includes(word)))
      // A repeated placement's copies hear as one, as they are listed.
      .filter(([name]) => world.copies[name] === undefined || world.groups[world.copies[name]!.group]!.copies[0] === name)
      .map(([name]) => {
        const group = world.copies[name]?.group;
        return { name, label: group === undefined ? labelOf(name) : `${world.groups[group]!.label ?? group} ×${world.groups[group]!.copies.length}` };
      }),
  beforePlay: () => {
    if (!transport.paused) return undefined;
    transport.setPaused(false);
    return { said: "The scene was paused: it plays again.", undo: () => transport.setPaused(true) };
  },
  period: () => world.beat.period,
  own: { read: () => sceneSounds(sceneName) ?? soundsLinked(), keep: (pad) => saveSceneSounds(sceneName, pad), starts: sceneSounds(sceneName) === undefined ? SCENES[sceneName]?.sounds : undefined },
  timed: (id) => {
    if (followedSound(id) === undefined) return;
    if (retimed.size === 0) setTimeout(landAgain, 60);
    retimed.add(id);
  },
  ownChanged: () => {
    needsDraw = true;
    showSounds();
  },
  toPlay: () => {
    const wanted = bringingFor;
    bringingFor = undefined;
    const lands = landingFor;
    landingFor = undefined;
    if (lands !== undefined) {
      shell.open(null);
      const brought = soundsOffered().filter(({ id }) => !lands.had.includes(id)).at(-1)?.id;
      if (brought !== undefined) lands.done(brought);
      return;
    }
    if (wanted === undefined) {
      shell.overPad(false);
      // The keyboard goes back to where it was begun: the row's button, or the empty pad's first card.
      [...looperElement.querySelectorAll<HTMLElement>(".pad-bring, .bring-card")].find((it) => it.offsetParent !== null)?.focus({ preventScroll: true });
      return;
    }
    // Begun from a voice: back to it, playing what was brought.
    shell.open(null);
    const brought = soundsOffered().filter(({ id }) => !wanted.had.includes(id)).at(-1)?.id;
    if (brought === undefined || wanted.entity !== selected) return;
    if (wanted.voice === undefined) addVoice(wanted.target, brought);
    else voiceSound(wanted.voice, brought);
  },
  leave: () => shell.open(null),
  changed: showSounds,
  scenesWith: (sound) => scenesWith(sound).map((name) => SCENES[name]?.label ?? name),
});

/** Add a node's lines to the panel: its value, and for a group its phase. */
function describeNode(lines: string[], entry: (typeof program.order)[number]): void {
  const node = state.nodes[entry.id]!;
  lines.push(`  ${(entry.id + " (" + entry.node.op + ")").padEnd(28)}${f(node.output)}`);
  if (node.events !== undefined) {
    const ages = node.events.map((time) => (state.time - time).toFixed(2));
    lines.push(`    ages ${ages.join("  ") || "none yet"}`);
  }
  const gs = node.group;
  if (entry.group !== undefined && gs !== undefined) {
    const duration = entry.group.phases.get(gs.phase)!.duration;
    const progress = duration !== undefined
      ? `${(Math.min(gs.age / Math.max(duration, 1e-9), 1) * 100).toFixed(0).padStart(3)}%`
      : "";
    lines.push(`    phase ${gs.phase.padEnd(8)} from${f(gs.from)}  ${progress}`);
  }
}

/** The most states listed: a group of many copies has as many. */
const MOST_STATES = 12;
/** The selected entity's insides: every state it is in now, by the node that keeps it, and for how long. */
function describeStates(): string[] {
  const kept = Object.entries(state.nodes).filter(([, node]) => node.group !== undefined);
  if (kept.length === 0) return ["  no states"];
  return [
    ...kept.slice(0, MOST_STATES).map(([id, node]) => `  ${id.padEnd(28)}${node.group!.phase.padEnd(10)}${node.group!.age.toFixed(1)} s`),
    ...(kept.length > MOST_STATES ? [`  and ${kept.length - MOST_STATES} more`] : []),
  ];
}

/** One line per source: on or off, what it gives now, and when it next changes. */
function describeSource(source: Source): string {
  const head = `  ${source.name.padEnd(10)} ${("all." + source.drives).padEnd(13)}`;
  if (!source.state) return `${head}off`;
  const node = (suffix: string) => source.state!.nodes[`${source.cycle}.${suffix}`]!.output;
  const period = node("period");
  const elapsed = node("position") * period;
  const onFor = node("share") * period;
  const now = source.value === 1 ? "down" : "up  ";
  const next = elapsed < onFor ? `up in ${(onFor - elapsed).toFixed(2)} s` : `down in ${(period - elapsed).toFixed(2)} s`;
  return `${head}on   ${now}  ${next}  (every ${period.toFixed(2)} s)`;
}

const f = (n: number): string => (n < 0 ? "" : " ") + n.toFixed(3);

function showData(dt: number): void {
  for (const card of motionCards) if (card.element.isConnected) card.update(world.entities[selected]!);
  const between = timing.gaps.length ? timing.gaps.reduce((a, b) => a + b, 0) / timing.gaps.length : 0;
  transport.update(world.time, { between, step: timing.step }, transport.paused);
  if (shell.showing("graph")) graphView.update();
  if (shell.showing("timeline")) timeline.draw();
  if (shell.showing("console")) console_.update();
  if (shell.showing("project")) project.update(world, selected);
  // The rest is only worth computing while the Project panel's Debug section is open.
  if (!shell.showing("project") || !debugFold.open) return;

  const gaps = timing.gaps;
  const average = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
  const worst = gaps.length ? Math.max(...gaps) : 0;
  const lines: string[] = [
    `time ${state.time.toFixed(2)} s   step ${(dt * 1000).toFixed(1)} ms`,
    "",
    "TIMING (last 60 active frames)",
    `  between frames   avg ${average.toFixed(1)} ms  worst ${worst.toFixed(1)} ms`,
    `  spent in         step ${timing.step.toFixed(2)}  draw ${timing.draw.toFixed(2)}  panel ${timing.panel.toFixed(2)} ms`,
    `  frames           drawn ${timing.frames}  skipped idle ${timing.skipped}`,
    `  canvas           ${canvas.width} x ${canvas.height} px  (${document.body.dataset.backend ?? "?"}, ${Math.round(pace.scale * 100)}% of full resolution)`,
    ...(() => {
      // How late Roll's and Echo's acts sound, from when they were due (docs/generators-research.md, §3.4).
      const l = looper.lateness();
      return l.count === 0 ? ["  effects late     (play with Roll or Echo to measure)"] : [`  effects late     avg ${l.average.toFixed(1)}  worst ${l.worst.toFixed(1)}  spread ${l.spread.toFixed(1)} ms  (last ${l.count})`];
    })(),
    "",
    `SURFACE (what ${selected} shows the scene)`,
    `  properties  ${entity.exposes.properties.join(", ")}`,
    `  events      ${Object.keys(entity.exposes.events).join(", ")}`,
    "",
    `INSIDE ${selected.toUpperCase()} (debug only: not readable by the scene)`,
    ...describeStates(),
    "",
    ...Object.entries(world.templates).flatMap(([name, { pool, definition, entity }]) => [
      `TEMPLATE  ${name}, ${pool.instances.filter((one) => isLive(pool, one)).length} of ${pool.instances.length} live`,
      ...pool.instances.map((one, i) =>
        `  ${name} ${i}   ${isLive(pool, one) ? "live   " : "resting"}  reaches ${reachOf(definition, exposedValues(entity, one.state), LIBRARY).toFixed(0).padStart(3)} px`),
    ]),
    "",
    "SOURCES",
    ...sources.map(describeSource),
    "",
    "INPUTS                 heard: hand, sliders, sources and sounds, merged by shape",
  ];
  for (const [name, value] of Object.entries(inputs[selected] ?? {})) {
    const parts = name in handNow
      ? [`hand ${handNow[name]}`, ...sources.filter((s) => s.drives === name && s.state).map((s) => `${s.name} ${s.value}`)]
      : [];
    lines.push(`  ${name.padEnd(9)}${f(value)}   ${parts.join("  ")}`);
  }
  lines.push("", `NODES (${shownNodes.length} shown of ${program.order.length})        now`);
  for (const entry of shownNodes) describeNode(lines, entry);
  lines.push("", "LINKS                              now");
  program.links.forEach((link, i) => {
    lines.push(`  ${(link.from + " > " + link.to).padEnd(28)}${f(state.links[i]!.contribution)}`);
  });
  // Where each property would come to rest if the inputs were held.
  const settles = resolve(patch, inputs[selected] ?? {});
  lines.push("", "PROPERTIES                 settles   wanted    value");
  for (const name of Object.keys(patch.properties)) {
    lines.push(`  ${name.padEnd(25)}${f(settles[name]!)} ${f(state.wanted[name]!)} ${f(state.values[name]!)}`);
  }
  data.textContent = lines.join("\n");
}

/** How far from an entity's centre must stay in view: its reach at rest, and some glow. */
function reach(name: string): number {
  return (reachOf(world.entities[name]!.definition, {}, LIBRARY) || 40) + 30;
}

/** How far an entity reaches from its centre now. */
function reachNow(name: string): number {
  return surfaces.reach(name);
}

/**
 * Where the scene's origin is on the canvas, in CSS pixels from its top left:
 * the middle of the part not under a drawer, moved if need be so the selected
 * entity stays in view (findings 30.1 and 32.1).
 */
// The selection, marked in Edit: a dashed outline around the selected
// entity, over the canvas, so a touch shows what it chose (32.4).
const selectionMark = Object.assign(document.createElement("div"), { className: "selection-mark", hidden: true });
/** What the list in the drawer points at, the row in its band (ui/layers-panel.ts), and the box drawn round it in the scene. */
let pointed: Pointed | undefined;
const pointMark = Object.assign(document.createElement("div"), { className: "point-mark", hidden: true });
let pointShown = "";
/** The boxes of several things pointed at together, past the first. */
const moreMarks: HTMLElement[] = [];
function markPointed(): void {
  sceneView.classList.toggle("several", pointed?.each !== undefined);
  const boxes = (pointed === undefined ? [] : pointed.each ?? [pointed]).flatMap((it) => pointedBox(it) ?? []);
  const centre = origin();
  const zoom = viewScale();
  const placed = boxes.map((box) => [centre.x + box.left * zoom - 3, centre.y + box.top * zoom - 3, (box.right - box.left) * zoom + 6, (box.bottom - box.top) * zoom + 6].map(Math.round));
  const key = placed.map((box) => box.join(" ")).join();
  if (key === pointShown) return;
  pointShown = key;
  while (moreMarks.length < placed.length - 1) {
    const mark = pointMark.cloneNode() as HTMLElement;
    moreMarks.push(mark);
    pointMark.after(mark);
  }
  [pointMark, ...moreMarks].forEach((mark, k) => {
    mark.hidden = placed[k] === undefined;
    if (placed[k] === undefined) return;
    const [x, y, w, h] = placed[k];
    mark.style.width = `${w}px`;
    mark.style.height = `${h}px`;
    mark.style.transform = `translate(${x}px, ${y}px)`;
  });
}
/** One box round all of what is pointed at: a group's copies together, never a box on each, which would bury them. */
function pointedBox(it: Pointed): Box | undefined {
  const name = it.entity ?? selected;
  const live = world.entities[name];
  const at = world.placed[name];
  if (live === undefined || at === undefined || shell.mode !== "edit" || !shell.showing("scene") || listening() || name === world.root || !shownInScene(name)) return undefined;
  if (it.only === undefined) return round(at.x, at.y, reachNow(name) || 24);
  const places = layout(live.definition, exposedValues(live.entity, live.state), LIBRARY);
  const members = new Set([...it.only].filter((component) => places[component] !== undefined && (!isUnseen(live.definition.components?.[component]?.kind ?? "") || drawsLine(live, component))));
  if (members.size === 0) return undefined;
  const all = filled(live, { id: name, members }, places).reduce(joined);
  // Something flat or gone small still has a box to see.
  const [x, y] = [at.x + (all.left + all.right) / 2, at.y + (all.top + all.bottom) / 2];
  const [w, h] = [Math.max(8, (all.right - all.left) / 2), Math.max(8, (all.bottom - all.top) / 2)];
  return { left: x - w, right: x + w, top: y - h, bottom: y + h };
}
selectionMark.setAttribute("aria-hidden", "true");
canvas.after(selectionMark, pointMark);
let markShown = "";
/**
 * Guides (docs/stack-plan.md, Guides): the path each of the selected entity's
 * arrangements lays its copies along, sampled between copies, so a spiral
 * reads as a spiral and not as dots. Faint, dashed, behind nothing: an SVG
 * over the scene that touches pass through. Edit only, with the Scene panel.
 */
const SVG = "http://www.w3.org/2000/svg";
const guideMark = document.createElementNS(SVG, "svg");
guideMark.setAttribute("class", "guide-mark");
guideMark.setAttribute("aria-hidden", "true");
canvas.after(guideMark);
let guidesShown = "";
/** A path being dragged: its place, over what the step gives, until it is let go (the guide's pointerdown). */
let dragPreview: { readonly entity: string; readonly values: Readonly<Record<string, number>> } | undefined;
/** The dragged path's place written over the running values, so the picture and its guide follow the finger. */
function applyDragPreview(): void {
  if (dragPreview === undefined) return;
  const live = world.entities[dragPreview.entity];
  if (live === undefined) return;
  for (const [property, value] of Object.entries(dragPreview.values)) if (Object.hasOwn(live.state.values, property)) live.state.values[property] = value;
}
/** The arrangement whose path is being dragged, drawn brighter. */
let guideDragging: string | undefined;
/** How far "near" reaches while its ring is dragged. */
let nearPreview: number | undefined;
/** A guide: its lines, and the copies' centres marked on it. */
interface Guide {
  readonly lines: readonly GuidePoint[][];
  readonly centres: readonly GuidePoint[];
  /** Where nothing is held yet: an empty path's copies, at any depth (docs/path-plan.md, "Filling a path"). */
  readonly slots: readonly GuidePoint[];
  /** The paths nested in its copies, each where its copy put it. */
  readonly paths: Slots["paths"];
  readonly rooms: Slots["rooms"];
}
/** Marks past this many are left out: a field of thousands would bury the guide. */
const MARKS_UP_TO = 400;
const guideCache = new WeakMap<ArrangementRoot, Guide>();
function guidesFor(root: ArrangementRoot): Guide {
  let guide = guideCache.get(root);
  if (guide === undefined) {
    try {
      const { slots, paths, rooms } = slotsOf(root, LIBRARY);
      // A path with nothing along it has no copies to mark: its line is all there is.
      guide = { lines: guideOf(root, LIBRARY), centres: isCurve(root, LIBRARY) ? [] : copyCentres(root, LIBRARY).slice(0, MARKS_UP_TO), slots: slots.slice(0, MARKS_UP_TO), paths, rooms: rooms.slice(0, MARKS_UP_TO) };
    } catch {
      guide = { lines: [], centres: [], slots: [], paths: [], rooms: [] };
    }
    guideCache.set(root, guide);
  }
  return guide;
}
/** The links on what a group is made of, by group, kept while the entity runs as it is: which of its paths' properties something moves. */
const movedCache = new WeakMap<object, Map<string, readonly { component: string; key: string; property: string }[]>>();
function movedPaths(live: LiveEntity, group: string): readonly { component: string; key: string; property: string }[] {
  let byGroup = movedCache.get(live.entity);
  if (byGroup === undefined) movedCache.set(live.entity, (byGroup = new Map()));
  let moved = byGroup.get(group);
  if (moved === undefined) {
    const components = live.definition.components ?? {};
    const to = [...new Set(live.entity.patch.links.map((link) => link.to))];
    moved = to.map((property) => ({ property, component: property.slice(0, property.indexOf(".")), key: property.slice(property.indexOf(".") + 1) }))
      // The group's own place is in where its path is drawn already.
      .filter(({ component, key }) => components[component]?.kind === "path" && components[component]!.made === group && !(component === pathName(group) && ["x", "y", "angle", "scale"].includes(key)));
    byGroup.set(group, moved);
  }
  return moved;
}
/** A group as its links have it now (a radius that breathes, rings that turn), so its lines and handles follow what is drawn; as written when nothing in it moves, or it is too big to work out every frame. */
function liveRoot(live: LiveEntity, group: string, values: Readonly<Record<string, number>> = live.state.values): ArrangementRoot | undefined {
  let root = knobPreview?.name === group ? knobPreview.root : live.definition.arrangements?.[group];
  if (root === undefined) return undefined;
  const moved = movedPaths(live, group);
  if (moved.length === 0 || madeCount(live.definition, group) > KNOB_LIVE_UP_TO) return root;
  for (const { component, key, property } of moved) root = withControl(group, root, component, key, values[property] ?? 0, LIBRARY) ?? root;
  return root;
}
/** Where a frame is, and `at`, a point in it there. */
interface PlacedFrame {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scale: number;
  readonly at: (p: GuidePoint) => { x: number; y: number };
}
/** Where a group's path is on its entity, in the scene's pixels from the entity's middle. */
function frameOf(group: string, root: ArrangementRoot, places: Readonly<Record<string, ComponentPlace>>): PlacedFrame | undefined {
  // The path's own frame, its place, turn and scale (docs/path-plan.md); a lone shape has none, and sits in its parent's.
  const frame = places[pathName(group)] ?? (root.parent === undefined ? { x: 0, y: 0, angle: 0, scale: 1 } : places[root.parent]);
  if (frame === undefined) return undefined;
  const { x, y, angle, scale } = frame;
  const turn = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return { x, y, angle, scale, at: (p) => ({ x: x + (p.x * cos - p.y * sin) * scale, y: y + (p.x * sin + p.y * cos) * scale }) };
}
/** From a place on the chosen entity to the screen, and how large its pixel is there. */
function onScreen(): { (p: { readonly x: number; readonly y: number }): { x: number; y: number }; readonly scale: number } {
  const view = viewNow();
  const placed = world.placed[selected]!;
  return Object.assign((p: { readonly x: number; readonly y: number }) => seenAt(view, { x: placed.x + p.x, y: placed.y + p.y }), { scale: view.scale });
}
/** Where a group's path is on the screen, and `at`, a point in its frame there. */
function placeOf(live: LiveEntity, group: string, root: ArrangementRoot, places = layout(live.definition, exposedValues(live.entity, live.state), LIBRARY)): PlacedFrame | undefined {
  const frame = frameOf(group, root, places);
  if (frame === undefined) return undefined;
  const to = onScreen();
  return { ...to(frame), angle: frame.angle, scale: frame.scale * to.scale, at: (p) => to(frame.at(p)) };
}
/** A nested path's copies, in the group's frame, kept for the root they were worked out from: drawn every frame while it is chosen. */
const copiesCache = new WeakMap<ArrangementRoot, Map<string, readonly GuidePoint[]>>();
function copiesAt(root: ArrangementRoot, inner: readonly string[]): readonly GuidePoint[] {
  let byPath = copiesCache.get(root);
  if (byPath === undefined) copiesCache.set(root, (byPath = new Map()));
  const key = inner.join("\u0000");
  let points = byPath.get(key);
  if (points === undefined) byPath.set(key, (points = slotsOf(root, LIBRARY, inner).slots.slice(0, MARKS_UP_TO)));
  return points;
}
/** A group whose knob or count is being dragged on the scene, as it would be: its guide drawn from this while the group is too big to make afresh at every move. */
let knobPreview: { readonly name: string; readonly root: ArrangementRoot } | undefined;
/** A knob handle (docs/mockups/group-scoped.html, C): a knob of the chosen step that moves copies, put on the copy it moves most. */
interface KnobHandle {
  readonly knob: string;
  readonly copy: number;
  readonly at: GuidePoint;
  readonly label: string;
  /** It only goes round (where a ring starts), as ↻ does. */
  readonly wraps: boolean;
}
/** The root with one knob of step `index` set to `value`. */
function withKnob(root: ArrangementRoot, index: number, knob: string, value: number): ArrangementRoot {
  if (!isArrangement(root)) return root;
  const steps = root.steps ?? [];
  const step = steps[index]!;
  if (!isEntryUse(step)) return root;
  return { ...root, steps: steps.map((s, i): Step => (i === index ? { ...step, knobs: { ...step.knobs, [knob]: value } } : s)) } as ArrangementRoot;
}
/** A knob's value as the step gives it now; undefined for one written as a formula, which a drag would overwrite. */
function knobNow(root: ArrangementRoot, index: number, knob: string): number | undefined {
  if (!isArrangement(root)) return undefined;
  const step = (root.steps ?? [])[index];
  if (step === undefined || !isEntryUse(step)) return undefined;
  const given = step.knobs?.[knob];
  if (given === undefined) return entryOf(step.use, LIBRARY).knobs?.[knob]?.default;
  return typeof given === "number" ? given : undefined;
}
/** The knob a free curve's point is dragged by: this, then which. */
const POINT = "point:";
const knobCache = new WeakMap<ArrangementRoot, Map<number, KnobHandle[]>>();
/**
 * The chosen step's knobs that move copies, two at most, each on the copy a
 * small change of it moves most (a ring's radius on its first copy, its
 * start on another): what a finger drags on the scene.
 */
function knobHandles(root: ArrangementRoot, index: number): KnobHandle[] {
  let byStep = knobCache.get(root);
  if (byStep === undefined) knobCache.set(root, (byStep = new Map()));
  const known = byStep.get(index);
  if (known !== undefined) return known;
  const out: KnobHandle[] = [];
  try {
    const step = isArrangement(root) ? (root.steps ?? [])[index] : undefined;
    if (step !== undefined && isEntryUse(step) && step.off !== true && hasPoints(step, LIBRARY)) {
      // A free curve: a handle on each of its points (web/ui/curve.ts).
      for (const [k, at] of pointsOf(step, LIBRARY).entries()) if (at !== undefined) out.push({ knob: `${POINT}${k + 1}`, copy: k + 1, at, label: "", wraps: false });
    } else if (step !== undefined && isEntryUse(step) && step.off !== true) {
      const centres = copyCentres(root, LIBRARY).slice(0, MARKS_UP_TO);
      const found: (KnobHandle & { moved: number })[] = [];
      for (const [knob, spec] of Object.entries(entryOf(step.use, LIBRARY).knobs ?? {})) {
        const value = knobNow(root, index, knob);
        if (value === undefined) continue;
        const nudge = (spec.max - spec.min) * 0.02 || 1;
        const after = copyCentres(withKnob(root, index, knob, value + (value + nudge > spec.max ? -nudge : nudge)), LIBRARY);
        // The copy it moves most, away from a handle already placed.
        let best = -1;
        let moved = 0;
        centres.forEach((c, i) => {
          const d = Math.hypot((after[i]?.x ?? c.x) - c.x, (after[i]?.y ?? c.y) - c.y);
          if (d > moved + 0.01 && found.every((h) => Math.hypot(h.at.x - c.x, h.at.y - c.y) > 24)) [best, moved] = [i, d];
        });
        if (best >= 0 && moved > 0.5) found.push({ knob, copy: best, at: centres[best]!, label: `${spec.label ?? knob} ${+value.toFixed(spec.whole === true ? 0 : 2)}`, wraps: spec.wraps === true, moved });
      }
      out.push(...found.sort((a, b) => b.moved - a.moved).slice(0, 2));
    }
  } catch {
    // A step that cannot be worked out has no handles.
  }
  byStep.set(index, out);
  return out;
}
/** The value of a knob that puts copy `copy` nearest `to` (in the group's frame): many tries across its range, then closer round the best. */
function knobFor(root: ArrangementRoot, index: number, knob: string, copy: number, to: GuidePoint): number | undefined {
  const step = isArrangement(root) ? (root.steps ?? [])[index] : undefined;
  if (step === undefined || !isEntryUse(step)) return undefined;
  const spec = entryOf(step.use, LIBRARY).knobs?.[knob];
  if (spec === undefined) return undefined;
  const miss = (v: number) => {
    const at = copyCentres(withKnob(root, index, knob, v), LIBRARY)[copy];
    return at === undefined ? Infinity : Math.hypot(at.x - to.x, at.y - to.y);
  };
  const tries = 48;
  const width = (spec.max - spec.min) / tries;
  let best = spec.min;
  let least = Infinity;
  for (let k = 0; k <= tries; k++) {
    const v = spec.min + k * width;
    const d = miss(v);
    if (d < least) [best, least] = [v, d];
  }
  // Golden-section search between the tries either side of the best.
  let [lo, hi] = [Math.max(spec.min, best - width), Math.min(spec.max, best + width)];
  const g = (Math.sqrt(5) - 1) / 2;
  for (let k = 0; k < 24; k++) {
    const a = hi - g * (hi - lo);
    const b = lo + g * (hi - lo);
    if (miss(a) < miss(b)) hi = b;
    else lo = a;
  }
  const v = (lo + hi) / 2;
  const span = spec.max - spec.min;
  const step_ = spec.whole === true ? 1 : span >= 100 ? 1 : span >= 10 ? 0.1 : span >= 1 ? 0.01 : 0.001;
  return Math.min(spec.max, Math.max(spec.min, Math.round(v / step_) * step_));
}
/** Where the copies a held shape's group picks are, in the group's frame (docs/mockups/fill-groups.html, 2). */
function heldPicked(root: ArrangementRoot, inner: readonly string[], key: string, over: number, within: readonly number[]): GuidePoint[] {
  const level = inner.length === 0 ? root : pathAtRoot(root, inner);
  if (level === undefined || !isArrangement(level)) return [];
  const held = level.each[key] as { over?: readonly Override[] } | undefined;
  const group = held?.over?.[over];
  if (group === undefined) return [];
  const { slots, copies } = slotsOf(root, LIBRARY, inner);
  return slots.filter((_, k) => copies?.[k] !== undefined && inCopy(copies[k]!.chain, within) && groupsPicking([{ ...group, off: false }], copies[k]!.scope, LIBRARY)[0] === true).slice(0, MARKS_UP_TO);
}
/** Whether a component draws nothing now: too small, or faded out. */
function unseenNow(component: string, place: ComponentPlace): boolean {
  const { values } = world.entities[selected]!.state;
  return place.reach < 1 || (values[`${component}.alpha`] ?? values[`${component}.strength`] ?? 1) < 0.02;
}
/** A group's guides as Edit shows them: all of them, or, with one copy of a nested path by itself, that copy's. */
function guidesIn(root: ArrangementRoot, inner: readonly string[], chain = aloneView?.chain): ReturnType<typeof guidesFor> {
  const all = guidesFor(root);
  if (chain === undefined || inner.length === 0) return all;
  const level = pathAtRoot(root, inner);
  const within = (p: { readonly inner: readonly string[]; readonly chain: readonly number[] }) => inner.every((n, k) => p.inner[k] === n) && inCopy(p.chain, chain);
  // Its own slots, if nothing is on it yet.
  const empty = level !== undefined && isArrangement(level) && Object.keys(level.each).length === 0;
  const own = empty ? slotsOf(root, LIBRARY, inner) : undefined;
  return { ...all, lines: [], centres: [], rooms: all.rooms.filter(within), slots: own?.slots.filter((_, k) => inCopy(own.copies![k]!.chain, chain)) ?? [], paths: all.paths.filter(within) };
}
/** Whether a path is drawn, so its guide need not be. */
const drawsItself = (root: ArrangementRoot): boolean => (root.path?.strokeWidth ?? 0) > 0 || (root.path?.fillAmount ?? 0) > 0;
function drawGuides(): void {
  const live = world.entities[selected];
  const roots = live?.definition.arrangements ?? {};
  const on = live !== undefined && shell.mode === "edit" && shell.showing("scene") && shownInScene(selected);
  const focus: Focus = aimedNow();
  // Which groups' paths show (docs/mockups/focus-edit.html): the chosen one's, or, with nothing chosen, every one while the Scene panel's lanes show.
  const focusGroup = focus.at === "group" || focus.at === "applying" || focus.at === "wrapping" || focus.at === "filling" || focus.at === "step" || focus.at === "held" ? focus.group
    : focus.at === "part" ? live?.definition.components?.[focus.component]?.made : undefined;
  // An empty path always shows in Edit: with nothing drawn on it, its guide is all there is to touch.
  // A shape by itself has none: they are of the copies it is one of.
  const lone = aloneView !== undefined && (focus.at === "part" || (focus.at === "held" && focus.over === undefined));
  const names = !on || lone ? [] : focusGroup !== undefined ? [focusGroup] : focus.at !== "none" ? [] : Object.keys(roots).filter((name) => desk.matches || guidesFor(roots[name]!).slots.length > 0 || (isCurve(roots[name], LIBRARY) && !drawsItself(roots[name]!)));
  const boxed = on ? boxNow(live!, focus) : undefined;
  if (names.length === 0 && focus.at !== "part" && boxed === undefined) {
    // Cleared by what is there, not by the key: a rebuild forgets the key (taking a group away), and its marks must still go.
    if (guideMark.childElementCount > 0) guideMark.replaceChildren();
    guidesShown = "";
    return;
  }
  const toScreen = onScreen();
  const places = layout(live!.definition, exposedValues(live!.entity, live!.state), LIBRARY);
  const drawn: { name: string; lines: string; inner: string; rooms: string; slots: string[]; marks: string[]; first: string | undefined; acted: string[]; knobs: { spot: string; knob: string; copy: number; label: string; step: number }[]; count?: { spot: string; label: string }; nested?: { lines: string; here: string }; near?: { x: number; y: number; r: number; scale: number }; tops?: { line: string; dots: string[] } }[] = [];
  for (const name of names) {
    const root = liveRoot(live!, name);
    const frame = root === undefined ? undefined : placeOf(live!, name, root, places);
    if (root === undefined || frame === undefined) continue;
    const { x: ox, y: oy } = frame;
    const at = (p: GuidePoint) => {
      const to = frame.at(p);
      return `${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
    };
    const chosenInner = "inner" in focus ? (focus.inner ?? []) : [];
    const { lines, centres, slots, paths, rooms } = guidesIn(root, chosenInner);
    // Each copy's centre, where it lies on the path; the first larger, the path's way read from it.
    const marks = centres.map(at);
    if (lines.length === 0 && marks.length === 0 && slots.length === 0 && paths.length === 0) continue;
    // An opened step: the copies it acts on, ringed.
    let acted: string[] = [];
    if (focus.at === "step" && typeof focus.step === "number" && focus.group === name && chosenInner.length === 0) {
      const flags = copiesActedOn(root, focus.step, LIBRARY) ?? [];
      acted = marks.filter((_, i) => flags[i] === true);
    } else if (focus.at === "applying" && focus.only !== undefined && focus.group === name) {
      // Several picked to change together, ringed.
      acted = marks.filter((_, i) => focus.only!.includes(i));
    } else if (focus.at === "held" && focus.over !== undefined && focus.group === name) {
      // A group of a held shape chosen: the copies it picks, ringed.
      acted = heldPicked(root, chosenInner, focus.key, focus.over, aloneView?.chain ?? []).map(at);
    } else if (focus.at === "held" && focus.group === name) {
      // What a path's copies hold: every one, wherever its holders put them.
      acted = copiesAt(root, chosenInner).map(at);
    }
    // An opened step's knobs that move copies, on the copies they move; an opened count, a pill to drag sideways.
    // With the group itself chosen, its layout's: what its path is reshaped by.
    const top = focus.at === "step" && focus.group === name && chosenInner.length === 0;
    const opened = top ? focus.step : focus.at === "group" && focus.group === name && chosenInner.length === 0 && focusBar?.view !== "Slots" ? layoutStep(root) : undefined;
    const knobs = typeof opened === "number" && focusBar?.line === undefined ? knobHandles(root, opened).filter((h) => (h.knob.startsWith(POINT) ? focusBar?.view === "Layout" : top || !h.wraps)).map((h) => ({ spot: at(h.at), knob: h.knob, copy: h.copy, label: top ? h.label : "", step: opened })) : [];
    let count: (typeof drawn)[number]["count"];
    if (top && focus.step === "count" && isArrangement(root) && typeof root.count === "number") {
      let reach = 0;
      for (const p of [...lines.flat(), ...centres]) reach = Math.max(reach, Math.hypot(p.x, p.y));
      const r = Math.max(reach * frame.scale, 36) + 26;
      count = { spot: `${(ox + r * 0.7).toFixed(1)} ${(oy - r * 0.7).toFixed(1)}`, label: `×${root.count}` };
    }
    // A nested path chosen: every copy of it drawn bright, the one touched brightest.
    let nested: (typeof drawn)[number]["nested"];
    if (chosenInner.length > 0 && focus.at !== "held" && "group" in focus && focus.group === name) {
      const own = paths.filter((p) => p.inner.join("\u0000") === chosenInner.join("\u0000"));
      const here = nestedHere(paths, chosenInner);
      if (here !== undefined) {
        nested = {
          lines: own.map((p) => p.lines.map((line) => `M${line.map(at).join("L")}`).join("")).join(""),
          here: here.lines.map((line) => `M${line.map(at).join("L")}`).join(""),
        };
      }
    }
    // Who answers is those near the touch: how near, round where it was last played.
    let near: (typeof drawn)[number]["near"];
    const heard = focus.at === "group" && focus.group === name ? focusBar?.hearing : undefined;
    const who = heard === undefined ? undefined : live!.definition.arrangements![name]!.reach?.[heard]?.who;
    if (typeof who === "object" && who.use === "near") {
      near = { ...toScreen(playedAt), r: (nearPreview ?? Number(who.knobs?.reach ?? entryOf(who.use, LIBRARY).knobs!.reach!.default)) * frame.scale, scale: frame.scale };
    }
    // Its slots' heights or widths open: their curve over the ends of what fills them, a handle for each of its points.
    const its = topsNow(name);
    const tops = its === undefined ? undefined : { line: topsLine(its, at), dots: its.curve.points.map((p) => at(its.top(p.at, p.value))) };
    const path = (list: readonly GuidePoint[][]) => list.map((line) => `M${line.map(at).join("L")}`).join("");
    drawn.push({ name, lines: path(lines), inner: path(paths.flatMap((p) => p.lines)), rooms: rooms.map(({ corners }) => `M${corners.map(at).join("L")}Z`).join(""), slots: slots.map(at), marks: marks.slice(1), first: marks[0], acted, knobs, ...(count === undefined ? {} : { count }), ...(nested === undefined ? {} : { nested }), ...(near === undefined ? {} : { near }), ...(tops === undefined ? {} : { tops }) });
  }
  // A part chosen: ringed where it is.
  let partRing: { at: string; r: number } | undefined;
  if (focus.at === "part" && boxed === undefined) {
    const place = places[focus.component];
    if (place !== undefined && (!lone || (aloneView!.members!.size < 2 && unseenNow(focus.component, place)))) {
      const { x, y } = toScreen(place);
      partRing = { at: `${x.toFixed(1)} ${y.toFixed(1)}`, r: Math.max(place.reach * toScreen.scale, 8) + 5 };
    }
  }
  const bright = focus.at === "step";
  const fillingNow = focusBar?.filling;
  const key = `${JSON.stringify(fillingNow ?? "")}|${guideDragging ?? ""}|${focus.at}|${bright}|${partRing?.at ?? ""}|${focusBar?.point ?? ""}|` + drawn.map((d) => `${d.name}:${d.lines}|${d.inner}|${d.rooms}|${d.slots.join()}|${d.first}|${d.marks.join()}|${d.acted.join()}|${d.knobs.map((k) => k.spot + k.label).join()}|${d.count?.spot ?? ""}${d.count?.label ?? ""}|${d.nested?.lines ?? ""}|${d.near === undefined ? "" : `${d.near.x} ${d.near.y} ${d.near.r}`}|${d.tops === undefined ? "" : d.tops.line + d.tops.dots.join()}`).join(";") + (boxed === undefined ? "" : boxKey(boxed));
  // The bar along the top while a driver is in hand, or the component editor's bar: no handle goes under it.
  const bar = sceneView.querySelector<HTMLElement>(".pick-banner:not([hidden])") ?? (isolatedBar.hidden ? undefined : isolatedBar);
  const met = middleLines === undefined ? "" : JSON.stringify([middleLines.on.frame, middleLines.at]);
  const origin = boxed === undefined ? undefined : originNow();
  const shownAs = `${key}|${bar?.className ?? ""}|${met}|${origin === undefined ? "" : JSON.stringify(origin)}`;
  if (shownAs === guidesShown) return;
  guidesShown = shownAs;
  const svg = (tag: string, attributes: Record<string, string>) => {
    const it = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) it.setAttribute(name, value);
    return it;
  };
  const xy = (spot: string) => spot.split(" ") as [string, string];
  const dot = (spot: string, className: string) => {
    const [x, y] = xy(spot);
    return svg("circle", { cx: x, cy: y, class: className, r: className === "first" ? "2.25" : "1.5" });
  };
  /** A handle never out of sight: held within the scene, clear of its edges and of what is along its foot. */
  const view = sceneView.getBoundingClientRect();
  const over = bar?.getBoundingClientRect();
  const column = focusBar === undefined || !focusBar.actions.isConnected || focusBar.actions.lastElementChild === null ? undefined : { right: focusBar.actions.getBoundingClientRect().right, bottom: focusBar.actions.lastElementChild.getBoundingClientRect().bottom, height: focusBar.actions.offsetHeight };
  // Nor under the bar at the foot: the view's tools, and the views over them.
  const tools = document.querySelector<HTMLElement>("#sceneTools");
  const footRoom = compact() ? 18 : tools === null || tools.offsetHeight === 0 || sideways.matches ? 66 : tools.offsetHeight + 26;
  const inSight = (x: number, y: number): [number, number] => {
    [x, y] = [Math.min(Math.max(x, 18), view.width - 18), Math.min(Math.max(y, 18), view.height - footRoom)];
    // Nor under the column of actions at the left.
    if (column !== undefined && column.height > 0 && x < column.right - view.left + 16 && y < column.bottom - view.top + 16) x = column.right - view.left + 16;
    // Nor under what is at the top.
    if (over !== undefined && x > over.left - view.left - 16 && y < over.bottom - view.top + 16) y = over.bottom - view.top + 16;
    return [x, y];
  };
  const children: Element[] = [];
  /** The layout's own handles, over the box: one near its side is still in reach. */
  const reshape: Element[] = [];
  /** The empty slots' touches, over everything: a slot is filled before anything at it is shaped. */
  const fills: Element[] = [];
  for (const { name, lines, inner, rooms, slots, marks, first, acted, knobs, count, nested, near, tops } of drawn) {
    // The slot being filled is ringed, whichever way it was asked for: the one named, or all where every copy holds the same.
    const fillRoot = fillingNow?.group === name ? world.entities[selected]?.definition.arrangements?.[name] : undefined;
    const fillEmpty = fillRoot === undefined ? [] : emptySlots(fillRoot, fillingNow!.inner, LIBRARY);
    const filledNow = fillRoot === undefined ? undefined : fillingNow!.replace === undefined || fillEmpty.length !== slots.length ? "all" : fillEmpty.indexOf(fillingNow!.replace);
    const all = [...(first === undefined ? marks : [first, ...marks]), ...slots];
    // What a touch finds: the line, and each copy's centre (a layout drawn with no line, seeds, is touched there).
    const hit = svg("path", { class: "guide-hit", d: lines + inner + all.map((spot) => `M${spot}l0 0`).join(""), "data-arrangement": name });
    const its = world.entities[selected]?.definition.arrangements?.[name];
    const drawnItself = its !== undefined && isCurve(its, LIBRARY) && drawsItself(its);
    const group = svg("g", { class: `guide${name === guideDragging ? " dragging" : ""}${bright ? " bright" : ""}` });
    group.append(hit, svg("path", { class: "guide-line", d: drawnItself ? "" : lines }));
    if (rooms !== "") group.append(svg("path", { class: "guide-line room", d: rooms }));
    if (inner !== "") group.append(svg("path", { class: "guide-line inner", d: inner }));
    if (nested !== undefined) group.append(svg("path", { class: "guide-line chosen", d: nested.lines }), svg("path", { class: "guide-line chosen here", d: nested.here }));
    // Where nothing is yet: an empty path's slots, hollow, waiting to be filled.
    for (const spot of slots) {
      const [x, y] = xy(spot);
      // Touched, it is filled: its choices open in the strip.
      const k = String(slots.indexOf(spot));
      group.append(svg("circle", { class: `slot${filledNow !== undefined && (filledNow === "all" || filledNow === Number(k)) ? " on" : ""}`, cx: x, cy: y, r: "11" }), svg("path", { class: "slot-plus", d: `M${+x - 5} ${y}h10M${x} ${+y - 5}v10` }));
      // Over the box, whose middle would take the touch.
      const over = svg("g", { class: "guide" });
      over.append(svg("circle", { class: "slot-hit", cx: x, cy: y, r: "18", "data-arrangement": name, "data-handle": "slot", "data-slot": k }));
      fills.push(over);
    }
    for (const spot of acted) {
      const [x, y] = xy(spot);
      group.append(svg("circle", { class: "acted", cx: x, cy: y, r: "9" }));
    }
    group.append(...marks.map((spot) => dot(spot, "copy")), ...(first === undefined ? [] : [dot(first, "first")]));
    if (near !== undefined) {
      const [cx, cy] = [near.x.toFixed(1), near.y.toFixed(1)];
      // Its handle on whichever side has room.
      const [hx, hy] = inSight(near.x + (near.x + near.r > view.width - 18 ? -near.r : near.r), near.y);
      group.append(
        svg("circle", { class: "near-ring", cx, cy, r: near.r.toFixed(1), "data-scale": String(near.scale) }),
        svg("circle", { class: "handle near", cx: hx.toFixed(1), cy: hy.toFixed(1), r: "11", "data-arrangement": name, "data-handle": "near" }),
        svg("path", { class: "handle-cross", d: `M${hx - 5} ${hy}h10M${hx - 2} ${hy - 3}l-3 3l3 3M${hx + 2} ${hy - 3}l3 3l-3 3` }),
      );
    }
    for (const k of knobs) {
      const [x, y] = xy(k.spot);
      // An empty slot there is filled first: its plus, not the knob's handle.
      if (slots.some((spot) => Math.hypot(+xy(spot)[0] - +x, +xy(spot)[1] - +y) < 20)) continue;
      const at = { cx: x, cy: y, "data-arrangement": name, "data-handle": "knob", "data-knob": k.knob, "data-step": String(k.step), "data-copy": String(k.copy) };
      const it = svg("g", { class: "guide" });
      // Small and white, as the box's are: the copy it is on still shows round it, and is not taken for a dark one.
      it.append(svg("circle", { ...at, class: `handle knob${k.knob === `${POINT}${focusBar?.point ?? 0}` ? " on" : ""}`, r: k.knob.startsWith(POINT) ? "7" : "5" }), svg("circle", { ...at, class: "box-hit", r: "15" }));
      if (k.label !== "") it.append(Object.assign(svg("text", { class: "handle-label", x, y: String(+y + 26), "text-anchor": "middle" }), { textContent: k.label }));
      reshape.push(it);
    }
    if (tops !== undefined) {
      const it = svg("g", { class: "guide" });
      it.append(svg("path", { class: "tops", d: tops.line }));
      for (const [k, spot] of tops.dots.entries()) {
        const [x, y] = xy(spot);
        const of = { cx: x, cy: y, "data-arrangement": name, "data-handle": "top", "data-point": String(k) };
        it.append(svg("circle", { ...of, class: "handle top", r: "8" }), svg("circle", { ...of, class: "box-hit", r: "18" }));
      }
      reshape.push(it);
    }
    if (count !== undefined) {
      const [x, y] = xy(count.spot);
      group.append(
        svg("rect", { class: "handle count", x: String(+x - 26), y: String(+y - 15), width: "52", height: "30", rx: "15", "data-arrangement": name, "data-handle": "count" }),
        Object.assign(svg("text", { class: "handle-label count", x, y: String(+y + 4.5), "text-anchor": "middle" }), { textContent: `◂ ${count.label} ▸` }),
      );
    }
    children.push(group);
  }
  if (partRing !== undefined) {
    const [x, y] = xy(partRing.at);
    children.push(svg("circle", { class: "part-ring", cx: x, cy: y, r: String(partRing.r) }));
  }
  if (boxed !== undefined) children.push(drawBox(boxed, svg, inSight));
  if (origin !== undefined) children.push(drawOrigin(origin, svg, view, tools === null ? 0 : tools.offsetHeight + 8));
  // Being moved, it has the lines it can meet and no handles over them.
  if (middleLines !== undefined) return guideMark.replaceChildren(...children, drawMiddles(middleLines, svg, view, tools === null || sideways.matches || focusBar?.tall === true ? 0 : tools.offsetHeight + 8));
  guideMark.replaceChildren(...children, ...reshape, ...fills);
}
/** The curve of a group's heights or widths, while it is what is open in the focus bar (web/ui/slot-tops.ts). */
function topsNow(name: string): Tops | undefined {
  const focus = focusBar?.focus;
  if (focus?.at !== "group" || focus.group !== name || (focus.inner ?? []).length > 0 || focusBar!.view !== "Slots") return undefined;
  const look = focusBar!.value;
  return look === "height" || look === "width" ? topsOf(world.entities[selected]!.definition, name, look, LIBRARY) : undefined;
}
/** That curve as a line on the screen, broken where the next slot is not beside the last (a grid's next row). */
function topsLine({ curve, top, breaks }: Tops, at: (p: GuidePoint) => string): string {
  const [first, last] = [curve.points[0]!.at, curve.points.at(-1)!.at];
  let d = "";
  let drawing = false;
  const steps = 160;
  for (let k = 0; k <= steps; k++) {
    const u = first + ((last - first) * k) / steps;
    if (breaks.some(([from, to]) => u > from + 1e-6 && u < to - 1e-6)) drawing = false;
    else {
      d += `${drawing ? "L" : "M"}${at(top(u, curveAt(curve.points, u)!))}`;
      drawing = true;
    }
  }
  return d;
}
/** The step that lays a group's copies out: its first layout that is on. */
function layoutStep(root: ArrangementRoot): number | undefined {
  if (!isArrangement(root)) return undefined;
  const at = (root.steps ?? []).findIndex((step) => isEntryUse(step) && step.off !== true && entryOf(step.use, LIBRARY).group === "place");
  return at < 0 ? undefined : at;
}
/** Of a nested path's copies, the one touched last, or shown by itself. */
function nestedHere(paths: Guide["paths"], inner: readonly string[]): Guide["paths"][number] | undefined {
  const own = paths.filter((p) => p.inner.join("\u0000") === inner.join("\u0000"));
  return own.find((p) => inCopy(aloneNow?.chain ?? touchedChain, p.chain)) ?? own[0];
}

/**
 * The box round what is chosen (ui/shape-box.ts): a shape's, from its kind's
 * own handles, or a path's, round its copies. Dragged by its middle, corners,
 * sides, ↻ and its colour's dot, in place of a form.
 */
interface Boxed {
  /** Where its frame is on the screen, and its box and handles in it. */
  readonly frame: { readonly x: number; readonly y: number; readonly angle: number; readonly scale: number };
  readonly sides: Sides;
  readonly handles: readonly HandleAt[];
  /** What its properties are written to, and its own turn and scale in what holds it. */
  readonly control: string;
  readonly own: { readonly angle: number; readonly scale: number };
  readonly shape?: { readonly shaping: Shaping; readonly kind: ComponentKind; readonly drawn: Readonly<Record<string, number>>; readonly colour?: string; /** Its middle is a handle: not where a touch puts copies in a group and out. */ readonly body: boolean };
  readonly path?: { readonly group: string };
  /** The whole entity, by its place in the scene: moved, and no more. */
  readonly whole?: true;
}
/** The values the view open has no edge to drag for: a button each (ui/canvas-values.ts). */
function valuesOn({ control, shape, whole }: Boxed, set: HandleSet): CanvasValue[] {
  const definition = shownDefinition(selected);
  const use = definition.components?.[control];
  if (whole === true || use === undefined || (set !== "shape" && set !== "look")) return [];
  const taken = new Set((shape?.kind.handles ?? []).flatMap((handle) => Object.keys(handle.set ?? {})));
  // A formula is changed where it is written.
  return canvasValues(set, propertiesOn(use), taken).filter(({ key }) => formulaText(definition, `${control}.${key}`, LIBRARY) === undefined);
}
/** Its properties, each as its kind has it and as it is set. */
function propertiesOn(use: ComponentUse): Record<string, Partial<PropertyKind>> {
  const kind = componentKind(use, LIBRARY);
  return Object.fromEntries(Object.entries(componentProperties(use, LIBRARY)).map(([key, set]) => [key, { ...kind.properties[key], ...set }]));
}
/** Where a shape's shadow falls, from its middle, while it has one. */
const shadowOf = ({ shape }: Boxed): Point | undefined => ((shape?.drawn.shadowAmount ?? 0) > 0 ? { x: shape!.drawn.shadowX ?? 0, y: shape!.drawn.shadowY ?? 0 } : undefined);
/** Whether `component` is a path that shows by itself now: with a stroke or a fill. */
function drawsLine(live: LiveEntity, component: string, values: Readonly<Record<string, number>> = live.state.values): boolean {
  return live.definition.components?.[component]?.traces !== undefined && ((values[`${component}.strokeWidth`] ?? 0) > 0 || (values[`${component}.fillAmount`] ?? 0) > 0);
}
/** Round the line and the fill of a path that shows by itself, from its entity's middle; undefined for anything else. */
function lineBox(live: LiveEntity, component: string, place: ComponentPlace, values: Readonly<Record<string, number>> = live.state.values): Sides | undefined {
  if (!drawsLine(live, component, values)) return undefined;
  const use = live.definition.components![component]!;
  // A group's own line goes as its knobs do; one nested in another is as it was made, as it is drawn (render/draw.ts).
  const root = use.made !== undefined && component === pathName(use.made) ? liveRoot(live, use.made, values) : (use.traces as ArrangementRoot);
  return root === undefined ? undefined : linedBounds(guidesFor(root).lines, values[`${component}.strokeWidth`] ?? 0, place);
}
/** Round all that is seen of the entity `name` and of what belongs to it, from its own middle; nothing seen, just there. */
function sidesOfWhole(name: string): Sides {
  const from = world.placed[name]!;
  let round: Sides | undefined;
  for (const [each, live] of Object.entries(world.entities)) {
    const { definition, entity, state, parent } = live;
    let up: string | undefined = each;
    if (each !== name) for (up = parent; up !== undefined && up !== name; ) up = world.entities[up]!.parent;
    if (up === undefined || !shownInScene(each)) continue;
    const places = layout(definition, exposedValues(entity, state), LIBRARY);
    const [dx, dy] = [world.placed[each]!.x - from.x, world.placed[each]!.y - from.y];
    for (const [component, use] of Object.entries(definition.components ?? {})) {
      const kind = componentKind(use, LIBRARY);
      const at = places[component];
      if (at === undefined || kind.heard === true) continue;
      const there = { ...at, x: at.x + dx, y: at.y + dy };
      const own = isUnseen(use.kind) ? undefined : sidesOf(kind, drawnValues(component, use, kind, at, state.values, LIBRARY));
      const box = own === undefined ? lineBox(live, component, there) : boundsOf(own, there);
      if (box === undefined) continue;
      round = round === undefined ? box : { left: Math.min(round.left, box.left), right: Math.max(round.right, box.right), top: Math.min(round.top, box.top), bottom: Math.max(round.bottom, box.bottom) };
    }
  }
  return round ?? { left: 0, right: 0, top: 0, bottom: 0 };
}
/** Round what a group holds, at rest, by the group or the level in it: nothing lays its one copy out, so it has no path to go round. */
const roundCache = new WeakMap<object, ReturnType<typeof sizeOfGroup>>();
function roundOf(level: ArrangementRoot): ReturnType<typeof sizeOfGroup> {
  if (!roundCache.has(level)) roundCache.set(level, sizeOfGroup(level, LIBRARY));
  return roundCache.get(level);
}
/** The box's names of what a path's corners and sides do. */
const PATH_HANDLES = { corner: "scale", across: "wide", down: "tall" } as const;

/** What the scene shows and shapes: what is chosen, or the component of a layout lit in its list. */
const aimedNow = (): Focus => focusBar?.aimed ?? { at: "none" };
function boxNow(live: LiveEntity, focus: Focus): Boxed | undefined {
  const { definition } = live;
  const components = definition.components ?? {};
  const { values } = live.state;
  const ownOf_ = (control: string) => ({ angle: values[`${control}.angle`] ?? 0, scale: values[`${control}.scale`] || 1 });
  let shaping: Shaping | undefined;
  // The whole of it, while its place is what is open: moved on the scene as its numbers move it.
  if (focus.at === "none") {
    if (focusBar?.placingWhole !== true || selected === world.root) return undefined;
    const to = onScreen();
    return { frame: { ...to({ x: 0, y: 0 }), angle: 0, scale: to.scale }, sides: sidesOfWhole(selected), handles: [], control: "", own: { angle: 0, scale: 1 }, whole: true };
  }
  const places = layout(definition, exposedValues(live.entity, live.state), LIBRARY);
  if (focus.at === "part") {
    // A copy's properties are its group's to change.
    const use = components[focus.component];
    // A group (ui/layer-edits.ts, `apart`): round all it holds, moved, turned and scaled as a path is.
    if (use?.kind === "pivot" && use.made === undefined) {
      const control = focus.component;
      const at = places[control];
      if (at === undefined) return undefined;
      const inIt = (name: string): boolean => {
        for (let up = components[name]?.parent; up !== undefined; up = components[up]?.parent) if (up === control) return true;
        return false;
      };
      const held = Object.keys(components).filter(inIt).map((name) => places[name]!).filter((place) => place !== undefined);
      if (held.length === 0) return undefined;
      const scale = at.scale || 1;
      const spots = held.map((place) => ({ ...turned({ x: place.x - at.x, y: place.y - at.y }, -at.angle, 1 / scale), reach: place.reach / scale }));
      const sides = { left: Math.min(...spots.map((p) => p.x - p.reach)), right: Math.max(...spots.map((p) => p.x + p.reach)), top: Math.min(...spots.map((p) => p.y - p.reach)), bottom: Math.max(...spots.map((p) => p.y + p.reach)) };
      const to = onScreen();
      const { corner } = PATH_HANDLES;
      const handles = [{ name: corner, x: sides.left, y: sides.top }, { name: corner, x: sides.right, y: sides.top }, { name: corner, x: sides.right, y: sides.bottom }, { name: corner, x: sides.left, y: sides.bottom }];
      return { frame: { ...to(at), angle: at.angle, scale: at.scale * to.scale }, sides, handles, control, own: ownOf_(control) };
    }
    if (use?.made === undefined) shaping = { shown: focus.component, control: focus.component, copies: [focus.component] };
  } else if (focus.at === "group" || focus.at === "applying" || focus.at === "wrapping") {
    const { group } = focus;
    const inner = focus.inner ?? [];
    if (places[pathName(group)] === undefined) {
      // One shape, not copies along a path.
      if (inner.length === 0 && components[group]?.made === group) shaping = { shown: group, control: group, copies: [group] };
    } else {
      const root = liveRoot(live, group);
      const placed = root === undefined ? undefined : placeOf(live, group, root, places);
      if (root === undefined || placed === undefined) return undefined;
      let frame: Boxed["frame"] = placed;
      let points: readonly GuidePoint[];
      const guide = guidesFor(root);
      const plain = plainGroup(definition, { group, inner });
      const level = inner.length === 0 ? root : pathAtRoot(root, inner);
      const round = level !== undefined && (plain || (inner.length === 0 && isPartUse(root as Made, LIBRARY))) ? roundOf(level) : undefined;
      // A component is round all it draws: its paths are its own. So is a plain group: one copy, laid out by nothing.
      const corners = round === undefined ? undefined : [{ x: round.x - round.w / 2, y: round.y - round.h / 2 }, { x: round.x + round.w / 2, y: round.y + round.h / 2 }];
      if (corners !== undefined && inner.length === 0) points = corners;
      else if (inner.length === 0) points = [...guide.lines.flat(), ...guide.centres, ...guide.slots, ...guide.rooms.flatMap((r) => r.corners)];
      else {
        const here = nestedHere(guide.paths, inner);
        if (here === undefined) return undefined;
        const at = here.frame;
        frame = { ...placed.at(at), angle: placed.angle + at.angle, scale: placed.scale * at.scale };
        const all = corners !== undefined ? [] : [...here.lines.flat(), ...copiesOf(root, inner).filter((copy) => inCopy(copy.chain, here.chain)).map((copy) => copy.at)];
        points = corners ?? all.map((p) => turned({ x: p.x - at.x, y: p.y - at.y }, -at.angle, 1 / (at.scale || 1)));
      }
      if (points.length === 0) return undefined;
      const xs = points.map((p) => p.x);
      const ys = points.map((p) => p.y);
      const sides = { left: Math.min(...xs, 0), right: Math.max(...xs, 0), top: Math.min(...ys, 0), bottom: Math.max(...ys, 0) };
      const control = controlName.path(group, inner);
      const { left, right, top, bottom } = sides;
      // A side is there where there is something to widen: a line across has no height.
      const side = (name: string, x: number, y: number) => (Math.abs(x) + Math.abs(y) < 1 ? [] : [{ name, x, y }]);
      const { corner, across, down } = PATH_HANDLES;
      const handles = [
        // A plain group has no copies to set farther apart.
        ...(plain ? [] : [...side(across, left, 0), ...side(across, right, 0), ...side(down, 0, top), ...side(down, 0, bottom)]),
        ...side(corner, left, top), ...side(corner, right, top), ...side(corner, right, bottom), ...side(corner, left, bottom),
      ];
      return { frame, sides, handles, control, own: ownOf_(control), path: { group } };
    }
  } else if (focus.at === "held") {
    const { group, key } = focus;
    const inner = focus.inner ?? [];
    const root = definition.arrangements?.[group];
    const level = root === undefined ? undefined : inner.length === 0 ? root : pathAtRoot(root, inner);
    if (root === undefined || level === undefined || !isArrangement(level)) return undefined;
    const over = focus.over === undefined ? undefined : (level.each[key] as { over?: readonly Override[] } | undefined)?.over?.[focus.over];
    const control = over === undefined ? controlName.each(group, inner, key) : controlName.over(group, inner, key, over);
    if (components[control] === undefined || (focus.over !== undefined && over === undefined)) return undefined;
    const copies = heldCopies(definition, root, group, inner, key, focus.over);
    const chain = aloneNow?.chain ?? touchedChain;
    const room = sceneView.getBoundingClientRect();
    const to = onScreen();
    // One in view, where the last touched is not: every copy is shaped alike.
    const inView = ({ name }: { readonly name: string }) => {
      const place = places[name];
      const at = place === undefined ? undefined : to(place);
      return at !== undefined && at.x > 30 && at.y > 30 && at.x < room.width - 30 && at.y < room.height - 80;
    };
    const touched = copies.filter((copy) => inCopy(copy.chain, chain));
    const shown = (touched.find(inView) ?? (aloneView === undefined ? copies.find(inView) : undefined) ?? touched[0] ?? copies[0])?.name;
    // A group that holds another shape has not the properties of the one its control stands for.
    if (shown !== undefined && components[shown]!.kind === components[control]!.of) shaping = { shown, control, copies: copies.map((copy) => copy.name) };
  }
  if (shaping === undefined) return undefined;
  const { shown, control } = shaping;
  const use = components[shown]!;
  const kind = componentKind(use, LIBRARY);
  const place = places[shown];
  if (place === undefined) return undefined;
  const drawn = drawnValues(shown, use, kind, place, values, LIBRARY);
  const sides = sidesOf(kind, drawn);
  if (sides === undefined) return undefined;
  const to = onScreen();
  // The first of its colours that shows: a shape with no fill is held by its stroke's.
  const colour = kind.colours?.find((name) => {
    const by = kind.properties[`${name}.l`]?.with;
    return by === undefined || drawn[by]! > 0;
  });
  return {
    frame: { ...to(place), angle: place.angle, scale: place.scale * to.scale },
    sides, handles: handlesOf(kind, drawn), control, own: ownOf_(control),
    shape: { shaping, kind, drawn, ...(colour === undefined ? {} : { colour }), body: !(focus.at === "held" && focus.over !== undefined) },
  };
}
/** Every shape that is `key` on a path's copies, by which copies it is in; with `over`, those that group of them picks. */
const heldCache = new WeakMap<EntityDefinition, Map<string, readonly { readonly name: string; readonly chain: readonly number[] }[]>>();
function heldCopies(definition: EntityDefinition, root: ArrangementRoot, group: string, inner: readonly string[], key: string, over: number | undefined): readonly { readonly name: string; readonly chain: readonly number[] }[] {
  let byKey = heldCache.get(definition);
  if (byKey === undefined) heldCache.set(definition, (byKey = new Map()));
  const id = JSON.stringify([group, inner, key, over]);
  let found = byKey.get(id);
  if (found === undefined) {
    const level = inner.length === 0 ? root : pathAtRoot(root, inner);
    const picks = over === undefined || level === undefined || !isArrangement(level) ? undefined : (level.each[key] as { over?: readonly Override[] }).over?.[over];
    const picked = picks === undefined ? undefined : new Set((slotsOf(root, LIBRARY, inner).copies ?? []).filter((copy) => groupsPicking([{ ...picks, off: false }], copy.scope, LIBRARY)[0] === true).map((copy) => copy.chain.join(".")));
    found = Object.entries(definition.components ?? {}).flatMap(([name, use]) => {
      if (use.made !== group || isUnseen(use.kind)) return [];
      const at = located(root, group, name);
      return at?.key === key && at.inner.join("\u0000") === inner.join("\u0000") && picked?.has(at.chain.join(".")) !== false ? [{ name, chain: at.chain }] : [];
    });
    byKey.set(id, found);
  }
  return found;
}
/** A nested path's copies and which each is in, in the group's frame, kept for the root they were worked out from. */
const chainsCache = new WeakMap<ArrangementRoot, Map<string, readonly { readonly at: GuidePoint; readonly chain: readonly number[] }[]>>();
function copiesOf(root: ArrangementRoot, inner: readonly string[]): readonly { readonly at: GuidePoint; readonly chain: readonly number[] }[] {
  let byPath = chainsCache.get(root);
  if (byPath === undefined) chainsCache.set(root, (byPath = new Map()));
  const key = inner.join("\u0000");
  let found = byPath.get(key);
  if (found === undefined) {
    const { slots, copies } = slotsOf(root, LIBRARY, inner);
    byPath.set(key, (found = slots.map((at, k) => ({ at, chain: copies?.[k]?.chain ?? [] }))));
  }
  return found;
}
/** How far out of the box its handles sit, in px: a path's clear of the shapes on it, and a shape's with handles of its own clear of those. */
const BOX_OUT = { shape: 10, path: 20, pointed: 26 };
/** The least a box is drawn, half across, in px, so its handles never sit on each other. */
const BOX_LEAST = 30;
/** The same in a compact view, where they are light enough to sit on the box itself: a path's just clear of its line. */
const BOX_OUT_COMPACT = { shape: 0, path: 8 };
const BOX_LEAST_COMPACT = 9;
/** Narrower than this on the screen, in px, a shape's own points would cover it: only its box's handles show. */
const OWN_LEAST = 44;
/** A phone upright, the only one whose drawer has three heights (web/index.html). */
const upright = window.matchMedia("(max-width: 899px) and (min-height: 501px)");
/** Whether the scene is the little left over the drawer at its highest: what is chosen fills it, its handles light. */
function compact(): boolean {
  return focusBar?.tall === true && upright.matches;
}
/** Where a point of a box's frame is drawn: pushed out with the side it is on, so a small shape's handles are still apart; one of the shape's own, right where it is. `out` and `aside` go further down and across. */
function boxPoint(boxed: Boxed, p: Point & { readonly own?: boolean }, out = 0, aside = 0): Point {
  const { sides, frame } = boxed;
  const push = (v: number, low: number, high: number) => {
    const half = ((high - low) / 2) * frame.scale;
    const by = compact()
      ? Math.max(boxed.path !== undefined ? BOX_OUT_COMPACT.path : BOX_OUT_COMPACT.shape, BOX_LEAST_COMPACT - half)
      : Math.max(boxed.path !== undefined ? BOX_OUT.path : boxed.handles.some((h) => h.own === true) ? BOX_OUT.pointed : BOX_OUT.shape, BOX_LEAST - half);
    if (p.own === true) return v * frame.scale;
    const middle = (low + high) / 2;
    if (high - low < 0.01 || Math.abs(v - middle) > (high - low) * 0.499) return v * frame.scale + (v > middle ? by : v < middle ? -by : 0);
    return v * frame.scale;
  };
  const [x, y] = [push(p.x, sides.left, sides.right), push(p.y, sides.top, sides.bottom)];
  const at = turned({ x: x + aside, y: y + out }, frame.angle);
  return { x: frame.x + at.x, y: frame.y + at.y };
}
/** Until when the line whose drawing is shown is being played: nothing holds it, and its handles are out of the way. */
let linePlayed = 0;
/** The line shown drawing itself while it may be taken by its ends: whose, as it is written, and held in which of its pictures. */
function lineNow(): { readonly component: string; readonly pose: Pose; readonly line: DrawnLine } | undefined {
  const at = focusBar?.line;
  const definition = world.entities[selected]?.definition;
  if (at === undefined || definition?.components?.[at.component] === undefined || shell.mode !== "edit" || triedNow() || performance.now() < linePlayed) return undefined;
  return { ...at, line: lineOf(definition, at.component, LIBRARY) };
}
/** The line of what is boxed, in the box's frame, along which its ends are. */
function lineBoxed({ shape, path }: Boxed): readonly Point[] | undefined {
  if (shape !== undefined) {
    const { drawn, shaping } = shape;
    const kind = world.entities[selected]!.definition.components![shaping.shown]!.kind;
    if (kind === "line") return [{ x: 0, y: 0 }, { x: drawn.length ?? 0, y: 0 }];
    const { radius = 0, tall = 1, stretch = 1 } = drawn;
    return edgeLine(kind, { ...drawn, radius: radius * tall, stretch: stretch / Math.max(tall, 0.01) }, (kind === "ring" ? drawn.width ?? 0 : drawn.strokeWidth ?? 0) / 2);
  }
  const root = path === undefined ? undefined : world.entities[selected]!.definition.arrangements?.[path.group];
  const lines = root === undefined ? [] : guidesFor(root).lines.filter((line) => line.length > 1);
  return lines[0];
}
/** Where the two ends of `line` are taken on `points`, as shares of it: two at one place stand apart. */
function endsOn(points: readonly Point[], [start, end]: readonly [number, number], scale: number): [number, number] {
  const aside = Math.min(0.2, 15 / Math.max(1, lengths(points).at(-1)! * scale));
  const gap = isClosed(points) ? Math.min(end - start, 1 - (end - start)) : end - start;
  if (gap >= 2 * aside) return [start, end];
  // Whole, the start of a closed one is after its end.
  const by = (end - start > 0.5 ? -1 : 1) * (aside - gap / 2);
  const [a, b] = [start - by, end + by];
  if (isClosed(points)) return [((a % 1) + 1) % 1, ((b % 1) + 1) % 1];
  const off = a < 0 ? -a : b > 1 ? 1 - b : 0;
  return [a + off, b + off];
}
/** What a finger draws the line of `component` by: round a closed one, out along a line, or across any other. */
function followedBy(component: string): Followed {
  const boxed = boxNow(world.entities[selected]!, aimedNow());
  const points = boxed?.control === component ? lineBoxed(boxed) : undefined;
  if (boxed === undefined || points === undefined || isClosed(points)) return { way: 1, long: 160 };
  const scale = boxed.frame.scale / (onScreen().scale || 1);
  const xs = points.map(({ x }) => x);
  return boxed.shape !== undefined ? { way: 2, long: Math.max(...xs) * scale } : { way: 3, long: (Math.max(...xs) - Math.min(...xs)) * scale };
}
/** The values of each copy of the line held as it is once touched, over what the scene gives them. */
function applyPose(): void {
  const at = lineNow();
  if (at?.pose !== "touched") return;
  const live = world.entities[selected]!;
  const copies = boxNow(live, aimedNow())?.shape?.shaping.copies ?? [at.component];
  for (const copy of new Set([at.component, ...copies])) {
    for (const [key, value] of [[START, at.line.touched[0]], [END, at.line.touched[1]]] as const) if (Object.hasOwn(live.state.values, `${copy}.${key}`)) live.state.values[`${copy}.${key}`] = value;
  }
}
/** An end of the line shown, dragged along it on the scene: seen as it goes while it is quick to make, and made once let go. */
function dragLine(event: PointerEvent, boxed: Boxed, end: 0 | 1): void {
  const from = lineNow();
  const points = lineBoxed(boxed);
  if (from === undefined || points === undefined || from.component !== boxed.control) return;
  const entity = selected;
  const { component, pose } = from;
  const view = guideMark.getBoundingClientRect();
  const { frame } = boxed;
  const far = lengths(points);
  const shares = Array.from({ length: 201 }, (_, k) => ({ share: k / 200, ...pointAlong(points, k / 200, far) }));
  const within = (e: PointerEvent): Point => turned({ x: e.clientX - view.left - frame.x, y: e.clientY - view.top - frame.y }, -frame.angle, 1 / (frame.scale || 1));
  const group = world.entities[entity]!.definition.components![component]!.made;
  const small = group === undefined || madeCount(world.entities[entity]!.definition, group) <= KNOB_LIVE_UP_TO;
  let [at, line, asked, moved] = [from.line[pose][end], from.line, false, false];
  const keep = () => {
    const live = world.entities[entity]!;
    const made = withLine(live.definition, live.racks, component, line, linePlayedBy(), followedBy(component), LIBRARY);
    try {
      rebuildSized(entity, { ...keptOf(entity, made.definition), racks: [...made.racks] });
    } catch (error) {
      console.warn(error);
    }
    guidesShown = "";
    needsDraw = true;
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId || (!moved && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 5)) return;
    moved = true;
    guideDragging = component;
    const to = within(e);
    // The nearest of it to the finger, near where it was: a line may cross itself.
    let least = Infinity;
    const was = at;
    const reach = lengths(points).at(-1)!;
    for (const { share, x, y } of shares) {
      if (Math.abs(share - was) > 0.35) continue;
      const off = Math.hypot(x - to.x, y - to.y) + Math.abs(share - was) * reach * 0.08;
      if (off < least) [least, at] = [off, share];
    }
    line = withEnd(line, pose, end, at);
    if (!small || asked) return;
    asked = true;
    requestAnimationFrame(() => {
      asked = false;
      if (guideDragging !== undefined) keep();
    });
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    if (!moved) return;
    keep();
    guideDragging = undefined;
    focusBar?.refresh();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}
/** The inputs that may play a line: the scene's first tap and hold, and its finger. */
function linePlayedBy(): LinePlayedBy {
  const { moment, span } = markWords();
  return { moment, span, finger: wordOf("drag")?.finger ?? { on: "finger", across: "fingerAcross", up: "fingerUp" } };
}

/** What of a box is drawn, as text: the same, and it is not drawn again. */
function boxKey(boxed: Boxed): string {
  const { frame, sides, handles, control, shape } = boxed;
  const n = (v: number) => v.toFixed(1);
  const tint = shape?.colour === undefined ? "" : ["l", "c", "h"].map((k) => (shape.drawn[`${shape.colour}.${k}`] ?? 0).toFixed(2)).join();
  const shown = handlesNow();
  const shadow = shadowOf(boxed);
  const line = lineNow();
  return `|box ${line === undefined || line.component !== control ? "" : `line ${line.pose} ${line.line[line.pose].join()} `}${shadow === undefined ? "" : `${n(shadow.x)},${n(shadow.y)} `}${compact() ? "compact " : ""}${shown.set} ${shown.opacity.toFixed(2)} ${control} ${n(frame.x)} ${n(frame.y)} ${n(frame.angle)} ${frame.scale.toFixed(3)} ${Object.values(sides).map(n).join()} ${handles.map((h) => `${n(h.x)},${n(h.y)}`).join()} ${tint}`;
}
/** The colour of what is boxed, as it is drawn. */
function boxColour(shape: NonNullable<Boxed["shape"]>): Oklch {
  const at = (k: string) => shape.drawn[`${shape.colour}.${k}`] ?? 0;
  return { l: at("l"), c: at("c"), h: ((at("h") % 360) + 360) % 360 };
}
/** Which of a box's handles show: all of them, or those of the view open in the focus bar. */
type HandleSet = "all" | "place" | "shape" | "look" | "none";
const HANDLES_OF: Readonly<Record<string, HandleSet>> = { Transform: "place", Shape: "shape", Appearance: "look" };
let handles = { key: "all", set: "all" as HandleSet, opacity: 1, at: 0 };
/**
 * The handles to draw now. A change of view, or of the drawer to or from its highest (the scene then a different size),
 * takes those there out by a fade and brings the next in: nothing appears or goes at once.
 */
let handlesFrame = 0;
function handlesNow(): { readonly set: HandleSet; readonly opacity: number } {
  const view = focusBar?.view;
  // A driver in hand may go on any of them.
  // A shape that holds others is a group there: where it is, and no more; its own shape's are a level in.
  const at = aimedNow();
  const group = at.at === "part" && at.own !== true && Object.values(world.entities[selected]?.definition.components ?? {}).some((use) => use.parent === at.component);
  const of: HandleSet = view === undefined ? "all" : HANDLES_OF[view] ?? "none";
  // Tried, the scene is played: nothing on it to drag.
  // A group with no shape of its own has its opacity too.
  const bare = group && at.at === "part" && world.entities[selected]!.definition.components![at.component]!.kind === "pivot";
  const shown: HandleSet = triedNow() ? "none" : tray?.current !== undefined ? "all" : !group ? of : of === "all" || of === "place" ? "place" : of === "look" && bare ? "look" : "none";
  // By itself it has no place to be moved or turned in.
  const set: HandleSet = isolated === undefined ? shown : shown === "all" ? "shape" : shown === "place" ? "none" : shown;
  const key = `${set}|${focusBar?.tall === true}`;
  const now = performance.now();
  const passed = Math.min(now - handles.at, 50);
  if (key !== handles.key) {
    const opacity = handles.opacity - passed / 100;
    handles = opacity > 0 ? { ...handles, opacity, at: now } : { key, set, opacity: 0, at: now };
  } else if (handles.opacity < 1) handles = { ...handles, opacity: Math.min(1, handles.opacity + passed / 160), at: now };
  else handles.at = now;
  // Drawn again until it is all there, whether or not the scene is running.
  if ((key !== handles.key || handles.opacity < 1) && handlesFrame === 0) {
    handlesFrame = requestAnimationFrame(() => {
      handlesFrame = 0;
      drawGuides();
    });
  }
  return handles;
}
function drawBox(boxed: Boxed, svg: (tag: string, attributes: Record<string, string>) => Element, inSight: (x: number, y: number) => [number, number]): Element {
  const { sides, frame, handles, shape } = boxed;
  const { left, right, top, bottom } = sides;
  const group = svg("g", { class: "shape-box" });
  // Only the handles of the view open (docs/mockups/canvas-first.html), coming and going by a fade.
  const { set, opacity } = handlesNow();
  const tools = svg("g", { class: "box-tools", ...(opacity < 1 ? { opacity: opacity.toFixed(2) } : {}) });
  const shows = (what: "place" | "shape" | "look") => set === "all" || set === what;
  const corners = [[left, top], [right, top], [right, bottom], [left, bottom]] as const;
  // Flat (a line): no box to outline, but its ends.
  const flat = (right - left) * frame.scale < 0.5 || (bottom - top) * frame.scale < 0.5;
  const d = `M${corners.map(([x, y]) => {
    const p = boxPoint(boxed, { x: flat && right - left < 0.01 ? (x === left ? left : right) : x, y });
    return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  }).join("L")}Z`;
  if ((shape?.body === true && isolated === undefined) || (boxed.whole === true && set !== "none")) group.append(svg("path", { class: "box-body", d, "data-box": "move" }));
  if (shape?.kind.handles?.some((h) => h.move !== undefined) !== true) group.append(svg("path", { class: "box-line", d }));
  const [mx, my] = [(left + right) / 2, (top + bottom) / 2];
  const put = (spot: Point) => {
    const [x, y] = inSight(spot.x, spot.y);
    return `translate(${x.toFixed(1)} ${y.toFixed(1)})`;
  };
  const arm = (from: Point, to: Point) => svg("line", { class: "handle-arm", x1: String(from.x), y1: String(from.y), x2: String(to.x), y2: String(to.y) });
  // ↻ past the top, the colour past the bottom, or past the sides where the scene is too short for them: dragged, it turns; tapped, it asks what to link.
  const clear = (spot: Point) => {
    const [x, y] = inSight(spot.x, spot.y);
    return Math.hypot(x - spot.x, y - spot.y) < 4;
  };
  const [above, below] = [{ x: mx, y: top }, { x: mx, y: bottom }];
  const buttons = valuesOn(boxed, set);
  const coloured = shape?.colour !== undefined && shows("look");
  const beside = !clear(boxPoint(boxed, above, -34)) || ((shape?.colour !== undefined || buttons.length > 0) && !clear(boxPoint(boxed, below, 34)));
  const [turnEnd, colourEnd] = beside ? [{ x: right, y: my }, { x: left, y: my }] : [above, below];
  /** Out from an end of the box, and along its side. */
  const past = (end: Point, by: number, along = 0) => (beside ? boxPoint(boxed, end, along, by) : boxPoint(boxed, end, by, along));
  const up = boxPoint(boxed, turnEnd);
  // A shape has ✛ beside ↻, never over it: a small one would be hidden. A path's is at its middle, where it turns about.
  const apart = shape === undefined ? 0 : 18;
  const turn = past(turnEnd, beside ? 34 : -34, apart);
  const tag = rowLinks.tags(`${boxed.control}.angle`)[0];
  const at = { transform: put(turn) };
  const knob = svg("circle", { ...at, class: "handle turn", r: "14", "data-box": "turn" });
  if (tag !== undefined) knob.setAttribute("style", `stroke:${tag.colour}`);
  if (shows("place") && boxed.whole !== true) tools.append(arm(up, turn), knob, svg("path", { ...at, class: "handle-turn", d: "M5.500 -2.500A6 6 0 1 0 6 1.500M6.500 -6.500V-2.500H2.500" }));
  const linked = (what: string): Record<string, string> => {
    const tint = handleProperties(boxed, what).flatMap((property) => rowLinks.tags(property))[0]?.colour;
    return tint === undefined ? {} : { style: `stroke:${tint}` };
  };
  // Its colour and its other values, a row of buttons past the box.
  const row = (coloured ? 1 : 0) + buttons.length;
  // In the little room over the drawer at its highest, three to a column.
  const most = beside && compact() ? 3 : Math.max(row, 1);
  const inRow = (k: number) => {
    const column = Math.floor(k / most);
    return past(colourEnd, (beside ? -1 : 1) * (34 + column * 38), ((k % most) - (Math.min(row, most) - 1) / 2) * 38);
  };
  if (row > 0) tools.append(arm(boxPoint(boxed, colourEnd), past(colourEnd, beside ? -20 : 20)));
  buttons.forEach(({ key, label, glyph }, k) => {
    const spot = { transform: put(inRow(k + (coloured ? 1 : 0))) };
    tools.append(svg("circle", { ...spot, class: "handle value", r: "14", "data-box": `value ${key}`, "aria-label": label, ...linked(`value ${key}`) }), svg("path", { ...spot, class: "value-glyph", d: glyph.line }));
    if (glyph.filled !== undefined) tools.append(svg("path", { ...spot, class: "value-glyph filled", d: glyph.filled }));
  });
  // Where its shadow falls, dragged itself.
  const shadow = set === "look" ? shadowOf(boxed) : undefined;
  if (shadow !== undefined) {
    const at = boxPoint(boxed, { x: mx + shadow.x, y: my + shadow.y, own: true });
    const spot = { transform: put(at) };
    tools.append(arm(boxPoint(boxed, { x: mx, y: my, own: true }), at), svg("circle", { ...spot, class: "box-hit", r: "18", "data-box": "shadow" }), svg("circle", { ...spot, class: "box-handle", r: "6", ...linked("shadow") }));
  }
  // The ends of what shows of its line, on all of it.
  const line = shows("look") ? lineNow() : undefined;
  const points = line === undefined || line.component !== boxed.control ? undefined : lineBoxed(boxed);
  if (line !== undefined && points !== undefined) {
    const far = lengths(points);
    const ends = endsOn(points, line.line[line.pose], frame.scale);
    const spots = points.map((p) => boxPoint(boxed, { ...p, own: true }));
    tools.append(svg("path", { class: "draw-guide", d: `M${spots.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}` }));
    for (const end of [1, 0] as const) {
      const spot = { transform: put(boxPoint(boxed, { ...pointAlong(points, ends[end], far), own: true })) };
      tools.append(svg("circle", { ...spot, class: "box-hit", r: "22", "data-box": `line ${end}`, "aria-label": end === 0 ? "start" : "end" }), svg("circle", { ...spot, class: `box-handle draw-end${end === 0 ? " start" : ""}`, r: "8" }));
    }
  }
  // Its scale: the corners, where it is its place that is shaped.
  if (shape !== undefined && set === "place" && shape.drawn.scale !== undefined) {
    for (const [x, y] of flat ? ([[right, bottom]] as const) : corners) {
      const spot = { transform: `${put(boxPoint(boxed, { x, y }))} rotate(${frame.angle.toFixed(1)})` };
      tools.append(svg("circle", { ...spot, class: "box-hit", r: "20", "data-box": "scale" }), svg("rect", { ...spot, ...linked("scale"), class: "box-handle", x: "-6", y: "-6", width: "12", height: "12", rx: "3" }));
    }
  }
  if (shape?.colour !== undefined && coloured) {
    const swatch = inRow(0);
    // A drop of its colour on a button, as ↻ is one: a dot of it alone looks like another shape.
    const spot = { transform: put(swatch) };
    tools.append(svg("circle", { ...spot, class: "handle swatch", r: "14", "data-box": "colour" }), svg("path", { ...spot, class: "swatch-drop", d: "M0 -7.500C2.500 -4 5 -1.500 5 2A5 5 0 0 1 -5 2C-5 -1.500 -2.500 -4 0 -7.500Z", style: `fill:${oklchToHex(boxColour(shape))}` }));
  }
  if (shows("place")) {
    const crossed = shape === undefined && boxed.whole !== true;
    const spot = { transform: put(shape === undefined ? frame : past(turnEnd, beside ? 34 : -34, -apart)) };
    tools.append(svg("circle", { ...spot, class: "handle move", r: crossed ? "11" : "14", "data-box": "place", ...linked("place") }), svg("path", { ...spot, class: "handle-cross", d: crossed ? "M-4 0h8M0 -4v8" : "M-7 0H7M0 -7V7M-5 -2L-7 0L-5 2M5 -2L7 0L5 2M-2 -5L0 -7L2 -5M-2 5L0 7L2 5" }));
  }
  // One out of sight is left out, not brought in where it means nothing; unless all are (a shape larger than the view).
  const within = (h: HandleAt) => {
    const spot = boxPoint(boxed, h);
    const [x, y] = inSight(spot.x, spot.y);
    return Math.hypot(x - spot.x, y - spot.y) < 12;
  };
  const none = !handles.some(within);
  const light = compact();
  // Its own points go where they would hide it, if its box has corners to do without them.
  const cornered = handles.some((h) => h.own !== true && Math.abs(h.x - mx) > (right - left) * 0.499 && Math.abs(h.y - my) > (bottom - top) * 0.499);
  const boxOnly = cornered && (light || Math.min(right - left, bottom - top) * frame.scale < OWN_LEAST);
  // Light: each edge of the box is its side's handle, all along it, and each corner a dot; without corners (a line, its ends), all of them dots.
  const edges: Element[] = [];
  const dots: Element[] = [];
  handles.forEach((h, k) => {
    // A layout's corners and sides are its scale, its width and its height: with its place.
    if (!(shows("shape") || (shape === undefined && set === "place")) || (!none && !within(h)) || (boxOnly && h.own === true)) return;
    const [side, level] = h.own === true ? [false, false] : [Math.abs(h.x - mx) > (right - left) * 0.499 && right > left, Math.abs(h.y - my) > (bottom - top) * 0.499 && bottom > top];
    const spot = { transform: `${put(boxPoint(boxed, h))} rotate(${frame.angle.toFixed(1)})` };
    if (light) {
      const along = (x: number, y: number) => boxPoint(boxed, { x, y });
      const [from, to] = !cornered ? [undefined, undefined] : side && !level ? [along(h.x, top), along(h.x, bottom)] : level && !side ? [along(left, h.y), along(right, h.y)] : [undefined, undefined];
      if (from === undefined || to === undefined) {
        dots.push(svg("circle", { ...spot, class: "box-hit", r: "14", "data-box": String(k) }), svg("circle", { ...spot, ...linked(String(k)), class: "box-dot", r: "3.5" }));
        return;
      }
      const ends = { x1: from.x.toFixed(1), y1: from.y.toFixed(1), x2: to.x.toFixed(1), y2: to.y.toFixed(1) };
      edges.push(svg("line", { ...ends, class: "box-edge-hit", "data-box": String(k) }));
      // A short thicker stretch says it can be dragged, where the corners' dots leave room for one.
      if (Math.hypot(to.x - from.x, to.y - from.y) > 36) edges.push(svg("rect", { ...spot, ...linked(String(k)), class: "box-grip", x: side ? "-1.5" : "-8", y: side ? "-8" : "-1.5", width: side ? "3" : "16", height: side ? "16" : "3", rx: "1.5" }));
      return;
    }
    // A corner square, a side a bar along it, a point of the shape's own round.
    const [w, high] = side && level ? [12, 12] : side ? [8, 20] : level ? [20, 8] : h.between === true ? [9, 9] : [14, 14];
    tools.append(
      svg("circle", { ...spot, class: "box-hit", r: "20", "data-box": String(k) }),
      svg("rect", { ...spot, ...linked(String(k)), class: "box-handle", x: String(-w / 2), y: String(-high / 2), width: String(w), height: String(high), rx: side !== level ? "4" : side ? "3" : "7" }),
    );
  });
  // The corners over the edges they end.
  tools.append(...edges, ...dots);
  if (middleLines === undefined) group.append(tools);
  return group;
}

/** The properties a handle changes, by their full names: what a tap on it links. */
function handleProperties(boxed: Boxed, what: string): string[] {
  const { control, shape, handles } = boxed;
  // Its place in the scene is not a property: nothing drives it.
  if (boxed.whole === true) return [];
  const on = (...keys: string[]) => keys.map((key) => `${control}.${key}`);
  if (what === "place") return on("x", "y");
  if (what === "turn") return on("angle");
  if (what === "scale") return on("scale");
  if (what === "shadow") return on("shadowX", "shadowY");
  if (what === "line 0") return on(START);
  if (what === "line 1") return on(END);
  if (what.startsWith("value ")) return on(what.slice(6));
  if (what === "colour") return shape?.colour === undefined ? [] : on(`${shape.colour}.h`, `${shape.colour}.l`, `${shape.colour}.c`);
  const name = handles[Number(what)]?.name;
  if (name === undefined) return [];
  if (shape === undefined) return on(name);
  const sets = Object.keys(shape.kind.handles?.find((h) => h.name === name)?.set ?? {});
  return on(...sets);
}
/** A handle tapped: what it does linked, by the driver in hand, or by the one the bar then asks for. */
function linkHandle(properties: readonly string[]): void {
  const usable = properties.filter((property) => rowLinks.armed(property) !== undefined);
  if (tray?.current === undefined || usable.length > 1) return focusBar?.ask(properties);
  if (usable.length === 0) return say(`${tray.current.label} cannot move that`);
  const refused = rowLinks.link(usable[0]!);
  if (refused !== undefined) say(refused);
}

/** How near a middle catches what is dragged, and how near one beside it shows, in px on the screen. */
const MIDDLE = { catch: 7, near: 26 };
/** The middles what is dragged can meet, on its entity, up and across as the screen is, and where the entity is there. */
interface Middles {
  readonly frame: { readonly x: number; readonly y: number; readonly scale: number };
  readonly middles: readonly Middle[];
  /** Where it is as the drag begins, by its own middle, and how far it goes from there. */
  readonly from: Point;
  readonly half: Sides;
  /** Its place, which for a line is its end, and what its numbers are measured from. */
  readonly place: Point;
  readonly holder?: string;
}
/** The lines showing while something is dragged (docs/mockups/centre-guides.html). */
let middleLines: { readonly on: Middles; readonly at: Point; readonly lines: readonly MiddleLine[] } | undefined;
/** Something is being moved by hand: the scene holds still under it, so it stays under the finger and on its lines (a ring that turns would carry it off). */
let moving = false;
/** Whether a drag is caught on them: the magnet, kept on the device. */
let snapping = (() => { try { return localStorage.getItem("stimmy.snap") !== "0"; } catch { return true; } })();
/** The middle of the canvas, what Play shows, from the entity's own, wherever on it that is. */
function canvasMiddle(entity: string): Middle {
  const { left, top, width, height } = playedFrame();
  const { x, y } = world.placed[entity]!;
  return { label: "canvas", x: -x, y: -y, box: { left: left - x, right: left + width - x, top: top - y, bottom: top + height - y }, holder: true };
}
/** What the box is round, dragged from where it is: the middle of what holds it and of each thing beside it. */
function middlesOf(entity: string, definition: EntityDefinition, boxed: Boxed): Middles {
  const { control, frame, own, sides } = boxed;
  const components = definition.components ?? {};
  const live = world.entities[entity]!;
  const { values } = live.state;
  const rested = (name: string): Point => {
    const properties = componentProperties(components[name]!, LIBRARY);
    return { x: properties.x?.rest ?? 0, y: properties.y?.rest ?? 0 };
  };
  const to = onScreen();
  const there = { ...to({ x: 0, y: 0 }), scale: to.scale };
  const onEntity = (p: Point): Point => ({ x: (p.x - there.x) / there.scale, y: (p.y - there.y) / there.scale });
  // By its place, where it turns; a line, laid from its end, by its middle.
  const laidFromEnd = (s: Sides) => Math.min(-s.left, s.right) < 0.01 * (s.right - s.left);
  const middleOf = (s: Sides, at: { readonly angle: number; readonly scale: number }): Point => (laidFromEnd(s) ? turned({ x: (s.left + s.right) / 2, y: (s.top + s.bottom) / 2 }, at.angle, at.scale) : { x: 0, y: 0 });
  const own_ = { angle: frame.angle, scale: frame.scale / there.scale };
  // Where it rests, not where a motion has it this moment.
  const rest = rested(control);
  const off = turned({ x: (values[`${control}.x`] ?? rest.x) - rest.x, y: (values[`${control}.y`] ?? rest.y) - rest.y }, frame.angle - own.angle, own_.scale / (own.scale || 1));
  const seen = onEntity(frame);
  const aside = boxed.shape === undefined ? { x: 0, y: 0 } : middleOf(sides, own_);
  const place = { x: seen.x - off.x, y: seen.y - off.y };
  const from = { x: place.x + aside.x, y: place.y + aside.y };
  const round = boundsOf(sides, { ...place, ...own_ });
  const half = { left: round.left - from.x, right: round.right - from.x, top: round.top - from.y, bottom: round.bottom - from.y };
  const whole = canvasMiddle(entity);
  // What a layout's copies hold is in a room of its own, if the layout gives them.
  const made = components[control]?.made;
  const root = made === undefined || control === made || control === pathName(made) ? undefined : liveRoot(live, made);
  const laid = root === undefined ? undefined : placeOf(live, made!, root);
  const rooms = root === undefined || laid === undefined ? [] : guidesFor(root).rooms.map(({ corners }): Middle => {
    const at = corners.map((corner) => onEntity(laid.at(corner)));
    const [xs, ys] = [at.map((c) => c.x), at.map((c) => c.y)];
    const box = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    return { label: "slot", x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2, box, holder: true };
  });
  const same = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < 0.05;
  if (rooms.length > 0) {
    const home = turned(rest, frame.angle - own.angle, own_.scale / (own.scale || 1));
    const far = (room: Middle) => Math.hypot(room.x - place.x + home.x, room.y - place.y + home.y);
    const room = rooms.reduce((best, it) => (far(it) < far(best) ? it : best));
    return { frame: there, middles: [room, ...(same(room, whole) ? [] : [{ ...whole, holder: false }])], from, half, place, holder: "its own place in the layout" };
  }
  // What holds it: past what a layout made of each copy, to the layout itself.
  let parent = components[boxed.shape?.shaping.shown ?? control]?.parent;
  while (parent !== undefined && components[parent]!.made !== undefined && components[parent]!.made !== parent && components[parent]!.kind !== "path") parent = components[parent]!.parent;
  const places = layout(definition, exposedValues(live.entity, live.state), LIBRARY);
  /** Which of what is beside it each component is in, or is. */
  const inside = new Map<string, string | undefined>();
  const boxes = new Map<string, Sides>();
  const wider = (a: Sides | undefined, b: Sides): Sides => (a === undefined ? b : { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) });
  for (const [name, use] of Object.entries(components)) {
    const beside = use.parent === parent ? name : use.parent === undefined ? undefined : inside.get(use.parent);
    inside.set(name, beside);
    const kind = componentKind(use, LIBRARY);
    const at = places[name];
    if (beside === undefined || at === undefined || kind.heard === true || isUnseen(use.kind)) continue;
    const shape = sidesOf(kind, drawnValues(name, use, kind, at, values, LIBRARY));
    if (shape === undefined) continue;
    boxes.set(beside, wider(boxes.get(beside), boundsOf(shape, at)));
  }
  const labelled = (name: string) => {
    const label = partLabel(definition, name);
    return components[name]?.kind === "pivot" ? label.replace(/ group$/, "") : label;
  };
  const beside: Middle[] = [...boxes].flatMap(([name, box]) => {
    const use = components[name]!;
    if (name === control || (use.made !== undefined && name !== use.made && name !== pathName(use.made))) return [];
    const at = places[name]!;
    const kind = componentKind(use, LIBRARY);
    const shape = isUnseen(use.kind) ? undefined : sidesOf(kind, drawnValues(name, use, kind, at, values, LIBRARY));
    const off = shape === undefined ? { x: 0, y: 0 } : middleOf(shape, at);
    return [{ label: labelled(name), x: at.x + off.x, y: at.y + off.y, box, holder: false }];
  });
  let holder = whole;
  if (parent !== undefined) {
    // A group is as large as its own shape, at its middle; one without, as all it holds.
    const at = places[parent]!;
    const kind = componentKind(components[parent]!, LIBRARY);
    const its = isUnseen(components[parent]!.kind) ? undefined : sidesOf(kind, drawnValues(parent, components[parent]!, kind, at, values, LIBRARY));
    const shape = beside.filter((it) => same(it, at)).map((it) => it.box);
    const all = its !== undefined ? [boundsOf(its, at)] : shape.length > 0 ? shape : [...boxes.values()];
    // At the canvas's middle, the canvas says it: it is what is seen.
    if (!same(at, whole)) holder = { label: labelled(parent), x: at.x, y: at.y, box: all.reduce<Sides | undefined>(wider, undefined) ?? round, holder: true };
  }
  // At the middle of what holds it both ways, one says no more than that does: its own shape, most often.
  const middles = [holder, ...(holder === whole ? [] : [{ ...whole, holder: false }]), ...beside.filter((it) => !same(it, holder))];
  // Its numbers are from the middle of the nearest thing it is in: a copy's, else what holds it, else the whole.
  const direct = components[boxed.shape?.shaping.shown ?? control]?.parent;
  const inside_ = direct === undefined ? `${wholeLabel(entity)}'s own middle` : direct === parent ? `the middle of ${labelled(direct)}` : "its own place in the layout";
  return { frame: there, middles, from, half, place, holder: inside_ };
}
/** What an entity is called where it is what a place is in: as the scene, where it is all there is. */
const wholeLabel = (entity: string): string => (onlyOne() === entity ? sceneLabel() : labelOf(entity));
/** What the whole of an entity can meet: the canvas's middle. */
const middlesOfWhole = (entity: string, boxed: Boxed): Middles => ({ frame: boxed.frame, middles: [canvasMiddle(entity)], from: { x: 0, y: 0 }, place: { x: 0, y: 0 }, half: boxed.sides });
/** `component`'s place, or a whole entity's (`entity:name`), on the canvas, and what it is measured from (ui/visual-controls.ts). */
function standing(component: string): Standing | undefined {
  const entity = selected;
  const definition = shownDefinition(entity);
  const boxed = boxNow({ ...world.entities[entity]!, definition }, aimedNow());
  if (boxed === undefined) return undefined;
  const { width, height } = playedFrame();
  const canvas = { width, height };
  const placed = world.placed[entity]!;
  if (boxed.whole === true) {
    if (component !== `entity:${entity}`) return undefined;
    const { position, parent } = world.entities[entity]!;
    const origin = { x: placed.x - position.x, y: placed.y - position.y };
    return { canvas, origin, angle: 0, scale: 1, box: boxed.sides, from: parent === undefined ? "the middle of the canvas" : `${wholeLabel(parent)}'s own middle` };
  }
  if (boxed.control !== component || definition.components?.[component] === undefined) return undefined;
  const { frame, own } = boxed;
  const { place, from, half, holder, frame: there } = middlesOf(entity, definition, boxed);
  const properties = componentProperties(definition.components[component]!, LIBRARY);
  const angle = frame.angle - own.angle;
  const scale = frame.scale / there.scale / (own.scale || 1) || 1;
  const by = turned({ x: properties.x?.rest ?? 0, y: properties.y?.rest ?? 0 }, angle, scale);
  const aside = { x: from.x - place.x, y: from.y - place.y };
  return {
    canvas, angle, scale, from: holder ?? "",
    origin: { x: placed.x + place.x - by.x, y: placed.y + place.y - by.y },
    box: { left: half.left + aside.x, right: half.right + aside.x, top: half.top + aside.y, bottom: half.bottom + aside.y },
  };
}
/** What the place being set is measured from, where that is not the canvas's middle: a ring there, tethered to the thing, with its name. Nothing while no place is open or moved. */
function originNow(): { readonly at: Point; readonly to: Point; readonly label: string } | undefined {
  const component = /^(.+)\.[xy]$/.exec(focusBar?.value ?? "")?.[1] ?? (moving && focusBar?.view === "Transform" ? guideDragging : undefined);
  if (component === undefined || focusBar === undefined) return undefined;
  const it = standing(component);
  if (it === undefined || !isAside(it)) return undefined;
  const { x, y } = world.placed[selected]!;
  const boxed = boxNow({ ...world.entities[selected]!, definition: shownDefinition(selected) }, aimedNow());
  return boxed === undefined ? undefined : { at: onScreen()({ x: it.origin.x - x, y: it.origin.y - y }), to: boxed.frame, label: it.from };
}
function drawOrigin({ at, to, label }: NonNullable<ReturnType<typeof originNow>>, svg: (tag: string, attributes: Record<string, string>) => Element, view: { readonly width: number; readonly height: number }, foot: number): Element {
  const n = (v: number) => v.toFixed(1);
  const between = (v: number, low: number, high: number) => Math.max(low, Math.min(v, high));
  const text = `from ${label}`;
  const wide = text.length * 6.7 + 16;
  // Beside the ring, on the side away from the thing, and always in sight.
  const x = between(at.x - wide / 2, 6, view.width - wide - 6);
  const y = between(to.y > at.y ? at.y - 34 : at.y + 12, 6, view.height - foot - 24);
  const group = svg("g", { class: "origin" });
  group.append(
    svg("path", { class: "origin-line", d: `M${n(at.x)} ${n(at.y)}L${n(to.x)} ${n(to.y)}` }),
    svg("circle", { class: "origin-dot", cx: n(at.x), cy: n(at.y), r: "5" }),
    svg("rect", { class: "origin-tag", x: n(x), y: n(y), width: n(wide), height: "22", rx: "11" }),
    Object.assign(svg("text", { class: "middle-name", x: n(x + wide / 2), y: n(y + 15), "text-anchor": "middle" }), { textContent: text }),
  );
  return group;
}
/** A drag by `moved`, in px on the screen: caught on a middle that is close (within `reach`, on the entity, if it is dragged elsewhere than on the scene), its lines shown. */
function metMiddles(on: Middles, moved: Point, reach: number | Point = MIDDLE.catch / on.frame.scale): Point & { readonly caught: boolean } {
  const { scale } = on.frame;
  const free = { x: on.from.x + moved.x / scale, y: on.from.y + moved.y / scale };
  const at = snapping ? caught(on.middles, free, reach) : free;
  const lines = linesAt(on.middles, at, MIDDLE.near / on.frame.scale);
  const met = (from: readonly MiddleLine[]) => from.filter((line) => line.met).map((line) => `${line.axis}${line.at}`).join();
  if (met(lines) !== "" && met(lines) !== met(middleLines?.lines ?? [])) navigator.vibrate?.(8);
  middleLines = { on, at, lines };
  return { x: (at.x - on.from.x) * scale, y: (at.y - on.from.y) * scale, caught: at.x !== free.x || at.y !== free.y };
}
/** `component`'s place taken on the drawer's pad (ui/visual-controls.ts): caught on the middles as on the scene, the scene held still under it. */
function placing(component: string): Placing | undefined {
  showOnPad(true);
  const it = placed(component);
  if (it === undefined) showOnPad(false);
  return it;
}
function placed(component: string): Placing | undefined {
  const entity = selected;
  const definition = shownDefinition(entity);
  const boxed = boxNow({ ...world.entities[entity]!, definition }, aimedNow());
  const whole = boxed?.whole === true && component === `entity:${entity}`;
  if (boxed === undefined || (!whole && boxed.control !== component)) return undefined;
  const on = whole ? middlesOfWhole(entity, boxed) : middlesOf(entity, definition, boxed);
  const middle = world.placed[entity]!;
  const { frame, own, shape, path } = boxed;
  const values = { ...world.entities[entity]!.state.values };
  // Its numbers are in the frame of what holds it: turned and scaled from there to the entity, and back.
  const angle = frame.angle - own.angle;
  const scale = frame.scale / on.frame.scale / (own.scale || 1) || 1;
  moving = true;
  guideDragging = component;
  return {
    move(by, reach) {
      const asked = turned(by, angle, scale * on.frame.scale);
      const at = metMiddles(on, asked, reach * scale);
      const moved = turned(at, -angle, 1 / (scale * on.frame.scale));
      // Seen at once, as it is on the scene: the edit itself waits for a step.
      if (shape !== undefined) dragPreview = { entity, values: previewedAs(definition, shape.shaping, { ...NO_CHANGE, dx: moved.x, dy: moved.y }, values, LIBRARY) };
      else if (!whole && (path === undefined || component === pathName(path.group))) dragPreview = { entity, values: Object.fromEntries((["x", "y"] as const).map((key) => [`${component}.${key}`, (values[`${component}.${key}`] ?? 0) + moved[key]])) };
      applyDragPreview();
      guidesShown = "";
      needsDraw = true;
      const lines = middleLines!.lines.map((line) => ({ axis: line.axis, at: line.at + middle[line.axis], met: line.met, holder: line.of.some((middle) => middle.holder) }));
      return { ...moved, lines };
    },
    done() {
      dragPreview = undefined;
      moving = false;
      middleLines = undefined;
      guideDragging = undefined;
      showOnPad(false);
      guidesShown = "";
      needsDraw = true;
    },
  };
}
/** The lines, with what each is the middle of: faint where only near, whole where met. */
function drawMiddles({ on, at, lines }: NonNullable<typeof middleLines>, svg: (tag: string, attributes: Record<string, string>) => Element, view: { readonly width: number; readonly height: number }, foot: number): Element {
  const { frame, half } = on;
  const to = (x: number, y: number): Point => ({ x: frame.x + x * frame.scale, y: frame.y + y * frame.scale });
  const dragged = { left: at.x + half.left, right: at.x + half.right, top: at.y + half.top, bottom: at.y + half.bottom };
  const n = (v: number) => v.toFixed(1);
  const group = svg("g", { class: "middles" });
  const tags: Element[] = [];
  const said = new Set<string>();
  const over = 10 / frame.scale;
  const between = (v: number, low: number, high: number) => Math.max(low, Math.min(v, high));
  for (const line of [...lines].sort((a, b) => Number(a.met) - Number(b.met))) {
    const [low, high] = spanOf(line, dragged);
    const [a, b] = line.axis === "x" ? [to(line.at, low - over), to(line.at, high + over)] : [to(low - over, line.at), to(high + over, line.at)];
    const kind = `${line.of.some((middle) => middle.holder) ? "holder" : "beside"}${line.met ? " met" : ""}`;
    group.append(svg("line", { class: `middle ${kind}`, x1: n(a.x), y1: n(a.y), x2: n(b.x), y2: n(b.y) }));
    if (!line.met) continue;
    for (const { holder, x, y, box } of line.of) {
      if (holder) continue;
      // Where it is, whether or not it shows (a part by itself).
      const corners = [to(box.left, box.top), to(box.right, box.top), to(box.right, box.bottom), to(box.left, box.bottom)];
      const p = to(x, y);
      group.append(svg("path", { class: "middle-of", d: `M${corners.map((c) => `${n(c.x)} ${n(c.y)}`).join("L")}Z` }), svg("path", { class: `middle ${kind}`, d: `M${n(p.x - 4)} ${n(p.y - 4)}l8 8m0 -8l-8 8` }));
    }
    const text = lineLabel(line);
    // On the middle of one thing both ways, it is said once.
    if (said.has(text)) continue;
    said.add(text);
    const wide = text.length * 6.7 + 16;
    // At its end that is lower, or further right, and always in sight.
    const upright = Math.abs(b.y - a.y) > Math.abs(b.x - a.x);
    const end = upright ? (b.y > a.y ? b : a) : b.x > a.x ? b : a;
    const x = between(upright ? end.x - wide / 2 : end.x, 6, view.width - wide - 6);
    const y = between(upright ? end.y : end.y - 11, 6, view.height - foot - 24);
    tags.push(svg("rect", { class: `middle-tag ${kind}`, x: n(x), y: n(y), width: n(wide), height: "22", rx: "11" }), Object.assign(svg("text", { class: "middle-name", x: n(x + wide / 2), y: n(y + 15), "text-anchor": "middle" }), { textContent: text }));
  }
  if (lines.some((line) => line.met)) {
    const { x, y } = to(at.x, at.y);
    group.append(svg("circle", { class: "middle-dot", cx: n(x), cy: n(y), r: "3.5" }));
  }
  group.append(...tags);
  return group;
}

/** The whole entity dragged by its box: it goes with the finger, caught on the canvas's middle, and is one edit on letting go; tapped, what is there is chosen. */
function dragWhole(event: PointerEvent, boxed: Boxed, what: string): void {
  const entity = selected;
  const from = world.entities[entity]!.position;
  const start = { x: event.clientX, y: event.clientY };
  const to = onScreen();
  const middles = middlesOfWhole(entity, boxed);
  let moved = false;
  moving = true;
  const move = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId || !Object.hasOwn(world.entities, entity)) return;
    const by = { x: e.clientX - start.x, y: e.clientY - start.y };
    if (!moved && Math.hypot(by.x, by.y) < 6) return;
    moved = true;
    const met = metMiddles(middles, by);
    const round = (v: number) => (met.caught ? Math.round(v * 10) / 10 : Math.round(v));
    moveEntity(world, entity, { x: round(from.x + met.x / to.scale), y: round(from.y + met.y / to.scale) });
    guidesShown = "";
    needsDraw = true;
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    moving = false;
    middleLines = undefined;
    guidesShown = "";
    needsDraw = true;
    if (moved) {
      edited();
      focusBar?.refresh();
    } else if (what === "move" && entity === selected && !taps.several && e.type === "pointerup") chooseAt(e.clientX, e.clientY);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}
/** A box's handle taken: dragged, it shapes what is chosen, seen at once and kept on letting go; tapped, what a tap there does. */
function dragBox(event: PointerEvent, what: string): void {
  const entity = selected;
  // In a state's view, what is shaped is what the state says: its values as shown, and the edit the state's.
  const definition = shownDefinition(entity);
  const live = { ...world.entities[entity]!, definition };
  const boxed = boxNow(live, aimedNow());
  if (boxed === undefined) return;
  if (boxed.whole === true) return dragWhole(event, boxed, what);
  const { frame, own, shape, path, control } = boxed;
  const box = guideMark.getBoundingClientRect();
  if (what === "colour") {
    // On letting go, so the pad never opens under a finger still down.
    window.addEventListener("pointerup", () => taps.several || openColour(entity, box), { once: true });
    return;
  }
  const middle = { x: box.left + frame.x, y: box.top + frame.y };
  const values = { ...live.state.values };
  const start = { x: event.clientX, y: event.clientY };
  const handle = boxed.handles[Number(what)];
  const declared = handle === undefined ? undefined : shape?.kind.handles?.find((h) => h.name === handle.name);
  /** A move on the screen, in the frame its place is in: what holds it, unturned and unscaled. */
  const held = (dx: number, dy: number): Point => turned({ x: dx, y: dy }, own.angle - frame.angle, own.scale / (frame.scale || 1));
  const around = (p: Point) => (Math.atan2(p.y - middle.y, p.x - middle.x) * 180) / Math.PI;
  /** Two fingers on it: how it is held as the second came down. */
  let pinch: { readonly other: number; at: Point; readonly from: readonly [Point, Point]; readonly span: number; readonly angle: number; readonly centre: Point } | undefined;
  let finger: Point = start;
  let change: Change = NO_CHANGE;
  /** A path's settings as asked for: absolute. */
  let settings: Record<string, number> = {};
  const rests = componentProperties(definition.components![control]!, LIBRARY);
  const small = path === undefined || madeCount(definition, path.group) <= KNOB_LIVE_UP_TO;
  const middles = what === "move" || what === "place" ? middlesOf(entity, definition, boxed) : undefined;
  moving = middles !== undefined;

  /** A value's button: which, what it was and what it is asked to be. */
  const valued = (): [string, number, number] => {
    const key = what.slice(6);
    const spec = propertiesOn(definition.components![control]!)[key]!;
    return [key, spec.rest!, dragged(spec.rest!, finger.x - start.x, finger.y - start.y, spec)];
  };
  const asked = (): void => {
    const [dx, dy] = [finger.x - start.x, finger.y - start.y];
    if (shape !== undefined) {
      if (pinch !== undefined) {
        middleLines = undefined;
        const span = Math.max(Math.hypot(pinch.at.x - finger.x, pinch.at.y - finger.y), 1) / pinch.span;
        const turn = (Math.atan2(pinch.at.y - finger.y, pinch.at.x - finger.x) * 180) / Math.PI - pinch.angle;
        const centre = { x: (pinch.at.x + finger.x) / 2, y: (pinch.at.y + finger.y) / 2 };
        const moved = held(centre.x - pinch.centre.x, centre.y - pinch.centre.y);
        // As a corner does, if it has one: its size, so its line stays as thin.
        const corner = shape.kind.handles?.find((h) => h.name === "bottom right");
        const at = corner === undefined ? undefined : boxed.handles.find((h) => h.name === corner.name);
        const sized = corner === undefined || at === undefined ? { scale: own.scale * (span - 1) } : draggedTo(corner, shape.drawn, { x: at.x * span, y: at.y * span }, own).by;
        change = { by: sized, dx: moved.x, dy: moved.y, turn: snapped(frame.angle + turn) - frame.angle };
      } else if (what === "move" || what === "place") {
        const met = metMiddles(middles!, { x: dx, y: dy });
        const moved = held(met.x, met.y);
        change = { ...NO_CHANGE, dx: moved.x, dy: moved.y };
      } else if (what === "turn") change = { ...NO_CHANGE, turn: snapped(frame.angle + around(finger) - around(start)) - frame.angle };
      else if (what === "scale") {
        const far = Math.hypot(finger.x - middle.x, finger.y - middle.y) / Math.max(Math.hypot(start.x - middle.x, start.y - middle.y), 1);
        const from = rests.scale?.rest ?? 1;
        change = { ...NO_CHANGE, by: { scale: Math.max(0.05, from * far) - from } };
      } else if (what === "shadow") {
        const by = turned({ x: dx, y: dy }, -frame.angle, 1 / (frame.scale || 1));
        change = { ...NO_CHANGE, by: { shadowX: by.x, shadowY: by.y } };
      } else if (what.startsWith("value ")) {
        const [key, from, to] = valued();
        change = { ...NO_CHANGE, by: { [key]: to - from } };
      } else if (declared !== undefined && handle !== undefined) {
        const by = turned({ x: dx, y: dy }, -frame.angle, 1 / (frame.scale || 1));
        change = draggedTo(declared, shape.drawn, { x: handle.x + by.x, y: handle.y + by.y }, own);
      }
      return;
    }
    const round = (v: number, by: number) => Math.round(v * by) / by;
    if (what === "place") {
      const met = metMiddles(middles!, { x: dx, y: dy });
      const moved = held(met.x, met.y);
      settings = { x: round(rests.x!.rest + moved.x, met.caught ? 10 : 1), y: round(rests.y!.rest + moved.y, met.caught ? 10 : 1) };
    } else if (what === "turn") {
      const angle = rests.angle!.rest + snapped(frame.angle + around(finger) - around(start)) - frame.angle;
      settings = { angle: Math.round((((angle + 180) % 360) + 360) % 360 - 180) };
    } else if (what.startsWith("value ")) {
      const [key, , to] = valued();
      settings = { [key]: round(to, 100) };
    } else if (handle !== undefined) {
      const by = turned({ x: dx, y: dy }, -frame.angle, 1 / (frame.scale || 1));
      const name = handle.name;
      const [w, h] = [handle.x, handle.y];
      const far = name === PATH_HANDLES.across ? (w + by.x) / w : name === PATH_HANDLES.down ? (h + by.y) / h : ((w + by.x) * w + (h + by.y) * h) / (w * w + h * h);
      const { min, max } = rests[name]!.range ?? { min: 0.05, max: 20 };
      settings = { [name]: round(Math.min(max, Math.max(min, 0.05, rests[name]!.rest * far)), 100) };
    }
  };
  const withSettings = (from: EntityDefinition): EntityDefinition => {
    for (const [key, rest] of Object.entries(settings)) from = withProperty(from, `${control}.${key}`, { ...(rests[key]!.range === undefined ? {} : { range: rests[key]!.range! }), rest }, LIBRARY);
    return from;
  };
  const make = (next: EntityDefinition) => {
    try {
      rebuildSized(entity, keptOf(entity, next));
    } catch (error) {
      console.warn(error);
    }
  };
  let waiting = false;
  const show = () => {
    if (shape !== undefined) dragPreview = { entity, values: previewedAs(definition, shape.shaping, change, values, LIBRARY) };
    else if ((path === undefined || control === pathName(path.group)) && Object.keys(settings).every((key) => ["x", "y", "angle", "scale", "opacity"].includes(key))) {
      // The group's own place carries every copy, nested in it: nothing is made again.
      dragPreview = { entity, values: Object.fromEntries(Object.entries(settings).map(([key, value]) => [`${control}.${key}`, (values[`${control}.${key}`] ?? rests[key]!.rest) - rests[key]!.rest + value])) };
    } else if (small) {
      if (!waiting) {
        waiting = true;
        requestAnimationFrame(() => {
          waiting = false;
          if (guideDragging !== undefined) make(withSettings(shownDefinition(entity)));
        });
      }
    } else knobPreview = { name: path!.group, root: withSettings(definition).arrangements![path!.group]! };
    applyDragPreview();
    guidesShown = "";
    needsDraw = true;
  };
  let moved = false;
  const move = (e: PointerEvent) => {
    if (e.pointerId === pinch?.other) pinch.at = { x: e.clientX, y: e.clientY };
    else if (e.pointerId === event.pointerId) finger = { x: e.clientX, y: e.clientY };
    else return;
    // Two that only tremble are a tap.
    const still = (now: Point, was: Point) => Math.hypot(now.x - was.x, now.y - was.y) < 6;
    if (!moved && (pinch === undefined ? still(finger, start) : still(finger, pinch.from[0]) && still(pinch.at, pinch.from[1]))) return;
    moved = true;
    guideDragging = path?.group ?? control;
    asked();
    show();
  };
  const second = (e: PointerEvent) => {
    if (e.pointerId === event.pointerId || pinch !== undefined || shape === undefined || (what !== "move" && what !== "place")) return;
    e.stopPropagation();
    e.preventDefault();
    const at = { x: e.clientX, y: e.clientY };
    // What it has moved so far stays: the middle of the two is taken that much back.
    const centre = { x: (at.x + finger.x) / 2 - (finger.x - start.x), y: (at.y + finger.y) / 2 - (finger.y - start.y) };
    pinch = { other: e.pointerId, at, from: [finger, at], span: Math.max(Math.hypot(at.x - finger.x, at.y - finger.y), 1), angle: (Math.atan2(at.y - finger.y, at.x - finger.x) * 180) / Math.PI, centre };
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId && e.pointerId !== pinch?.other) return;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    window.removeEventListener("pointerdown", second, { capture: true });
    dragPreview = undefined;
    knobPreview = undefined;
    moving = false;
    middleLines = undefined;
    guidesShown = "";
    needsDraw = true;
    if (moved) {
      const now = shownDefinition(entity);
      make(shape === undefined ? withSettings(now) : written(now, shape.shaping, change, LIBRARY));
      guideDragging = undefined;
      return;
    }
    if (entity !== selected || taps.several) return;
    // A tap, not a drag: on a handle, what it does linked; within the box, as on the scene there.
    if (what === "move") chooseAt(e.clientX, e.clientY);
    else linkHandle(handleProperties(boxed, what));
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
  window.addEventListener("pointerdown", second, { capture: true });
}

/** The running values as a finger came down on a colour's field in the drawer: what its changes are from. */
let tintFrom: { readonly entity: string; readonly prefix: string; readonly values: Readonly<Record<string, number>> } | undefined;
/** A colour in the drawer seen in the scene as the finger goes, on every copy of the shape chosen; the drawer makes the edit. */
function tinting(prefix: string, colour: Oklch | undefined, of?: readonly string[]): void {
  const live = world.entities[selected];
  needsDraw = true;
  if (colour === undefined || live === undefined) {
    tintFrom = undefined;
    dragPreview = undefined;
    return;
  }
  if (tintFrom?.entity !== selected || tintFrom.prefix !== prefix) tintFrom = { entity: selected, prefix, values: { ...live.state.values } };
  const dot = prefix.indexOf(".");
  // A shape of an instance is no component here: what is drawn of it is.
  const component = of?.[0] ?? prefix.slice(0, dot);
  const key = prefix.slice(dot + 1);
  const definition = live.definition;
  const own = definition.components?.[component];
  if (own === undefined) return;
  if (key.startsWith(HANDED)) {
    // A group's, on every shape that takes it: what each would be with it set, over what it was.
    let next = definition;
    for (const channel of ["l", "c", "h"] as const) next = withProperty(next, `${prefix}.${channel}`, { rest: colour[channel] }, LIBRARY);
    const [was, is] = [expandRepeats(definition, LIBRARY), expandRepeats(next, LIBRARY)].map((of) => propertiesOfComponents(of, LIBRARY)) as [Readonly<Record<string, { rest: number }>>, Readonly<Record<string, { rest: number }>>];
    const values = { ...tintFrom.values };
    for (const [property, { rest }] of Object.entries(is)) if (was[property] !== undefined && was[property].rest !== rest && values[property] !== undefined) values[property] += rest - was[property].rest;
    dragPreview = { entity: selected, values };
    return applyDragPreview();
  }
  const rests = componentProperties(own, LIBRARY);
  const rest = (channel: string) => rests[`${key}.${channel}`]?.rest ?? 0;
  const shaping = boxNow(live, aimedNow())?.shape?.shaping;
  const copies = of !== undefined ? of : shaping !== undefined && [shaping.shown, shaping.control, ...shaping.copies].includes(component) ? shaping.copies : [component];
  const by = { [`${key}.l`]: colour.l - rest("l"), [`${key}.c`]: colour.c - rest("c"), [`${key}.h`]: colour.h - rest("h") };
  dragPreview = { entity: selected, values: previewedAs(definition, { shown: component, control: component, copies }, { ...NO_CHANGE, by }, tintFrom.values, LIBRARY) };
  applyDragPreview();
}

/** The colour of the shape chosen, changed on the scene: seen on every copy as the finger goes, one edit when it lets go, whatever the group's size. */
function openColour(entity: string, view: DOMRect): void {
  if (entity !== selected) return;
  const boxed = boxNow(world.entities[entity]!, aimedNow());
  if (boxed?.shape?.colour === undefined) return;
  const { bottom } = boxed.sides;
  const at = boxPoint(boxed, { x: (boxed.sides.left + boxed.sides.right) / 2, y: bottom }, 34);
  const focus = JSON.stringify(focusBar!.focus);
  /** As it was when the finger came down: what the changes are from. */
  let from: { readonly shape: NonNullable<Boxed["shape"]>; readonly colour: Oklch; readonly values: Readonly<Record<string, number>>; readonly definition: EntityDefinition } | undefined;
  colourPad.show(view.left + at.x, view.bottom, boxColour(boxed.shape), (colour, final) => {
    const live = world.entities[entity];
    // Something else was chosen, or it went.
    if (live === undefined || entity !== selected || JSON.stringify(focusBar?.focus) !== focus) return colourPad.close();
    if (from === undefined) {
      const shape = boxNow(live, aimedNow())?.shape;
      if (shape?.colour === undefined) return colourPad.close();
      from = { shape, colour: boxColour(shape), values: { ...live.state.values }, definition: live.definition };
    }
    const { shape } = from;
    const was = from.colour;
    const by = { [`${shape.colour}.l`]: colour.l - was.l, [`${shape.colour}.c`]: colour.c - was.c, [`${shape.colour}.h`]: hueTowards(was.h, colour.h) };
    const change: Change = { ...NO_CHANGE, by };
    if (!final) {
      dragPreview = { entity, values: previewedAs(from.definition, shape.shaping, change, from.values, LIBRARY) };
      applyDragPreview();
    } else {
      from = undefined;
      dragPreview = undefined;
      const refused = tryRebuild(entity, { definition: written(live.definition, shape.shaping, change, LIBRARY) });
      if (refused !== undefined) console.warn(refused);
    }
    guidesShown = "";
    needsDraw = true;
  }, () => linkHandle(handleProperties(boxed, "colour")));
}

/**
 * Touching a path (docs/path-plan.md): its line, or a copy's centre on it,
 * selects it, its group's folder opened; dragging moves the path, and every
 * copy with it. Live while the group is small enough to make afresh at once.
 */
// A touch here is only ever read as a pointer: the click a browser makes of it afterwards would land on whatever has moved under the finger since.
guideMark.addEventListener("touchstart", (event) => event.preventDefault(), { passive: false });
guideMark.addEventListener("pointerdown", (event) => {
  const target = event.target as Element;
  const boxHandle = target.getAttribute?.("data-box");
  if (boxHandle !== null && boxHandle !== undefined) {
    // Picking: the touch is its.
    const boxed = boxNow(world.entities[selected]!, aimedNow());
    if (boxed === undefined || (pickControl?.on === true && (tray?.current === undefined || boxHandle === "move"))) return;
    event.preventDefault();
    event.stopPropagation();
    // A driver in hand: it goes on what the handle does.
    if (tray?.current !== undefined) {
      taps.spoil();
      return linkHandle(handleProperties(boxed, boxHandle));
    }
    if (boxHandle.startsWith("line ")) return dragLine(event, boxed, boxHandle === "line 0" ? 0 : 1);
    return dragBox(event, boxHandle);
  }
  const name = target.getAttribute?.("data-arrangement");
  const handle = (target.getAttribute?.("data-handle") ?? "line") as "line" | "knob" | "count" | "near" | "slot" | "top";
  const live = world.entities[selected];
  const root = name === null || name === undefined ? undefined : live?.definition.arrangements?.[name];
  // Picking, or aiming a driver from the tray: the touch is theirs.
  if (live === undefined || root === undefined || pickControl?.on === true) return;
  event.preventDefault();
  event.stopPropagation();
  const entity = selected;
  const start = { x: event.clientX, y: event.clientY };
  if (handle === "slot") {
    taps.spoil();
    // An empty room: the one of its slots this is, where each copy has its own; else what every copy holds.
    const inner = focusBar !== undefined && "inner" in focusBar.focus && "group" in focusBar.focus && focusBar.focus.group === name ? focusBar.focus.inner ?? [] : [];
    const empty = emptySlots(root, inner, LIBRARY);
    const shown = guideMark.querySelectorAll(`[data-handle="slot"][data-arrangement="${CSS.escape(name!)}"]`).length;
    const replace = empty.length === shown ? empty[Number(target.getAttribute("data-slot"))] : empty[0];
    const mark = target.getBoundingClientRect();
    focusBar?.choicesAt(mark.top + mark.height / 2, mark.left + mark.width / 2);
    return void focusBar?.set({ at: "filling", group: name!, inner, ...(replace === undefined ? {} : { replace }) });
  }
  if (handle === "near") return dragNear(event, entity, name!);
  if (handle === "top") return dragTop(event, entity, name!, Number(target.getAttribute("data-point")));
  if (handle === "knob" || handle === "count") return dragKnob(event, entity, name!, root, handle, target);
  // A nested path's lines are touched, not dragged: a drag there would move the whole group.
  // Nor, by itself, has a group a place to be moved in.
  const still = isolated !== undefined || (focusBar !== undefined && "inner" in focusBar.focus && (focusBar.focus.inner ?? []).length > 0);
  const from = { x: root.path?.x ?? 0, y: root.path?.y ?? 0 };
  const places = layout(live.definition, exposedValues(live.entity, live.state), LIBRARY);
  const toScreen = onScreen();
  // A move on the screen, in the frame the path sits in: its parent's turn and scale undone.
  const parent = root.parent === undefined ? undefined : places[root.parent];
  const boxed = still ? undefined : boxNow(live, { at: "group", group: name! });
  const middles = boxed?.path === undefined ? undefined : middlesOf(entity, live.definition, boxed);
  moving = middles !== undefined;
  let moved = false;
  const write = (path: { x: number; y: number }, final: boolean) => {
    // While dragging, the path's place is shown as it goes, whatever the group's size: its values set over what the step gives,
    // every copy nested in it following at once (dragPreview). Let go, and the group is made again with it kept.
    if (!final) {
      const component = pathName(name!);
      dragPreview = { entity, values: Object.fromEntries(Object.entries(path).map(([key, value]) => [`${component}.${key}`, value])) };
      applyDragPreview();
      needsDraw = true;
      return;
    }
    dragPreview = undefined;
    const now = world.entities[entity]!.definition;
    const current = now.arrangements?.[name!];
    if (current === undefined) return;
    try {
      rebuildSized(entity, { definition: withArrangement(now, name!, { ...current, path: { ...current.path, ...path } }) });
    } catch (error) {
      console.warn(error);
    }
  };
  const next = (e: PointerEvent) => {
    const px = { x: e.clientX - start.x, y: e.clientY - start.y };
    const met = middles === undefined ? { ...px, caught: false } : metMiddles(middles, px);
    const by = turned(met, -(parent?.angle ?? 0), 1 / (toScreen.scale * (parent?.scale ?? 1)));
    const round = (v: number) => (met.caught ? Math.round(v * 10) / 10 : Math.round(v));
    return { x: round(from.x + by.x), y: round(from.y + by.y) };
  };
  const move = (e: PointerEvent) => {
    if (still || (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6)) return;
    if (!moved) {
      moved = true;
      guideDragging = name!;
      guidesShown = "";
    }
    write(next(e), false);
  };
  const up = (e: PointerEvent) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    guideDragging = undefined;
    guidesShown = "";
    const to = moved ? next(e) : undefined;
    moving = false;
    middleLines = undefined;
    if (to !== undefined) return write(to, true);
    // On a free curve's line while it is shaped: a point there.
    if (entity === selected && (!still || isolated !== undefined) && focusBar?.view === "Layout" && addPointAt(entity, name!, e)) return;
    // A touch on the line, not a drag: as a touch on the scene there (a copy under it, its group or the copy).
    if (entity === selected) {
      const release = playTouched(e.clientX, e.clientY);
      if (release !== undefined) window.setTimeout(release, 80);
      else chooseAt(e.clientX, e.clientY);
    }
    needsDraw = true;
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
});

/** A point put into a free curve where its line is touched; false where it is no such curve, or has as many as it can. */
function addPointAt(entity: string, name: string, event: PointerEvent): boolean {
  const live = world.entities[entity]!;
  const root = live.definition.arrangements?.[name];
  const use = root === undefined ? undefined : linedBy(root, LIBRARY);
  if (root === undefined || !hasPoints(use, LIBRARY)) return false;
  const box = guideMark.getBoundingClientRect();
  const frame = layout(live.definition, exposedValues(live.entity, live.state), LIBRARY)[pathName(name)] ?? { x: 0, y: 0, angle: 0, scale: 1 };
  const toScreen = onScreen();
  const middle = toScreen(frame);
  const scale = frame.scale * toScreen.scale;
  const at = turned({ x: (event.clientX - box.left - middle.x) / scale, y: (event.clientY - box.top - middle.y) / scale }, -frame.angle);
  const added = withPointAt(use, guidesFor(root).lines.flat(), at, LIBRARY);
  if (added === undefined) return false;
  try {
    rebuildSized(entity, { definition: withArrangement(live.definition, name, relaid(root, LIBRARY, () => added.use)) });
  } catch (error) {
    console.warn(error);
    return false;
  }
  focusBar!.point = added.n;
  needsDraw = true;
  return true;
}

/** A point of the slots' height or width curve, dragged on the scene: up and down what it stands in, as on its lane. */
function dragTop(event: PointerEvent, entity: string, name: string, index: number): void {
  const tops = topsNow(name);
  const live = world.entities[entity]!;
  const look = focusBar!.value as "height" | "width";
  if (tops === undefined) return;
  const box = guideMark.getBoundingClientRect();
  const places = layout(live.definition, exposedValues(live.entity, live.state), LIBRARY);
  const frame = places[pathName(name)] ?? { x: 0, y: 0, angle: 0, scale: 1 };
  const toScreen = onScreen();
  const middle = toScreen(frame);
  const scale = frame.scale * toScreen.scale;
  const inFrame = (x: number, y: number) => turned({ x: (x - box.left - middle.x) / scale, y: (y - box.top - middle.y) / scale }, -frame.angle);
  const { at, value } = tops.curve.points[index]!;
  const [was, from] = [tops.top(at, value), inFrame(event.clientX, event.clientY)];
  const small = madeCount(live.definition, name) <= KNOB_LIVE_UP_TO;
  let points = tops.curve.points;
  let asked = false;
  const keep = () => {
    const now = world.entities[entity]!.definition;
    const current = now.arrangements?.[name];
    if (current === undefined || !isArrangement(current)) return;
    const refused = tryRebuild(entity, { definition: withArrangement(now, name, { ...current, gives: withGiven(current.gives, look, { ...tops.curve, points }) }) });
    if (refused !== undefined) console.warn(refused);
  };
  guideDragging = name;
  const move = (e: PointerEvent) => {
    const to = inFrame(e.clientX, e.clientY);
    points = movedPoint(tops.curve.points, index, at, heightAt(tops, at, { x: was.x + to.x - from.x, y: was.y + to.y - from.y }), VALUES[look]);
    if (!small || asked) return;
    asked = true;
    requestAnimationFrame(() => {
      asked = false;
      keep();
      needsDraw = true;
    });
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    guideDragging = undefined;
    guidesShown = "";
    needsDraw = true;
    if (points === tops.curve.points) return;
    keep();
    focusBar?.refresh();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}
/** The ring round where the group was last played, dragged: how far "near" reaches (src/scene/reach.ts). */
function dragNear(event: PointerEvent, entity: string, name: string): void {
  const input = focusBar?.hearing;
  const ring = guideMark.querySelector(".near-ring");
  if (input === undefined || ring === null) return;
  const box = guideMark.getBoundingClientRect();
  const middle = { x: box.left + Number(ring.getAttribute("cx")), y: box.top + Number(ring.getAttribute("cy")) };
  const scale = Number(ring.getAttribute("data-scale")) || 1;
  const small = madeCount(world.entities[entity]!.definition, name) <= KNOB_LIVE_UP_TO;
  let last = 0;
  let asked = false;
  const keep = () => {
    const now = world.entities[entity]!.definition;
    const reach = now.arrangements?.[name]?.reach?.[input];
    if (typeof reach?.who !== "object" || last === 0) return;
    const refused = tryRebuild(entity, { definition: withReach(now, name, input, { ...reach, who: { ...reach.who, knobs: { ...reach.who.knobs, reach: last } } }) });
    if (refused !== undefined) console.warn(refused);
  };
  guideDragging = name;
  const move = (e: PointerEvent) => {
    last = Math.round(Math.min(2000, Math.max(5, Math.hypot(e.clientX - middle.x, e.clientY - middle.y) / scale)));
    nearPreview = last;
    guidesShown = "";
    needsDraw = true;
    if (!small || asked) return;
    asked = true;
    requestAnimationFrame(() => {
      asked = false;
      keep();
    });
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    guideDragging = undefined;
    nearPreview = undefined;
    guidesShown = "";
    needsDraw = true;
    if (last === 0) return;
    keep();
    focusBar?.refresh();
    const release = pressGroup(playedAt);
    if (release !== undefined) window.setTimeout(release, 80);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}

/**
 * Dragging a knob handle or the count pill (docs/mockups/group-scoped.html, C):
 * a knob takes the value that puts its copy under the finger; the count goes
 * up or down a copy for every 14 pixels sideways. Made afresh at each move
 * while the group is small; past that its guide follows, and it is made once
 * on letting go.
 */
/** Copies up to which a knob dragged on the scene makes the group afresh as it goes, once a frame (measured in a headless phone: about 25 ms a make for a ring of 12 rings of 6). */
const KNOB_LIVE_UP_TO = 150;
function dragKnob(event: PointerEvent, entity: string, name: string, root: ArrangementRoot, handle: "knob" | "count", target: Element): void {
  const focus = focusBar?.focus;
  if (focus === undefined || !("group" in focus) || !isArrangement(root)) return;
  const index = handle === "count" ? undefined : Number(target.getAttribute("data-step"));
  const knob = target.getAttribute("data-knob") ?? "";
  // Its width or height dragged, a group that filled the scene is as large as it is made from here.
  if (knob === "width" || knob === "height") root = fixedSize(root, ROOM, LIBRARY) as typeof root;
  const copy = Number(target.getAttribute("data-copy") ?? 0);
  const live = world.entities[entity]!;
  const box = guideMark.getBoundingClientRect();
  const places = layout(live.definition, exposedValues(live.entity, live.state), LIBRARY);
  const toScreen = onScreen();
  const frame = places[pathName(name)] ?? { x: 0, y: 0, angle: 0, scale: 1 };
  const middle = toScreen(frame);
  const [ox, oy] = [box.left + middle.x, box.top + middle.y];
  const scale = frame.scale * toScreen.scale;
  const turn = (-frame.angle * Math.PI) / 180;
  const inFrame = (e: PointerEvent): GuidePoint => {
    const [dx, dy] = [(e.clientX - ox) / scale, (e.clientY - oy) / scale];
    return { x: dx * Math.cos(turn) - dy * Math.sin(turn), y: dx * Math.sin(turn) + dy * Math.cos(turn) };
  };
  const fromCount = typeof root.count === "number" ? root.count : 1;
  // Made afresh as it goes, once a frame at most, while that is quick; past it the guide follows and it is made on letting go.
  const small = madeCount(live.definition, name) <= KNOB_LIVE_UP_TO;
  let last: ArrangementRoot = root;
  let made: ArrangementRoot = root;
  let frameAsked = false;
  const next = (e: PointerEvent): ArrangementRoot => {
    if (handle === "count") return { ...root, count: Math.max(1, Math.min(ARRANGEMENT_BUDGET, fromCount + Math.round((e.clientX - event.clientX) / 14))) } as ArrangementRoot;
    if (typeof index !== "number") return root;
    if (knob.startsWith(POINT)) return relaid(root, LIBRARY, (use) => withPoint(use, copy, inFrame(e)));
    const value = knobFor(root, index, knob, copy, inFrame(e));
    return value === undefined ? root : withKnob(root, index, knob, value);
  };
  const keep = (changed: ArrangementRoot) => {
    const now = world.entities[entity]!.definition;
    try {
      rebuildSized(entity, { definition: withArrangement(now, name, changed) });
    } catch (error) {
      console.warn(error);
    }
  };
  guideDragging = name;
  let moved = false;
  const move = (e: PointerEvent) => {
    if (!moved && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 5) return;
    moved = true;
    const changed = next(e);
    if (JSON.stringify(changed) === JSON.stringify(last)) return;
    last = changed;
    if (small) {
      if (!frameAsked) {
        frameAsked = true;
        requestAnimationFrame(() => {
          frameAsked = false;
          if (made === last) return;
          made = last;
          keep(last);
        });
      }
    } else knobPreview = { name, root: changed };
    guidesShown = "";
    needsDraw = true;
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    guideDragging = undefined;
    knobPreview = undefined;
    if (last !== made) keep(last);
    // Tapped, not dragged: a curve's point picked, to take away; any other knob linked.
    else if (knob.startsWith(POINT)) {
      if (focusBar !== undefined) focusBar.point = copy;
    } else if (last === root && index !== undefined) {
      const key = stepKeys(root.steps ?? [])[index];
      if (key !== undefined) linkHandle([`${pathName(name)}.${key}.${knob}`]);
    }
    guidesShown = "";
    needsDraw = true;
    focusBar?.refresh();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}

/** The scene's size told to the library (`ROOM`), as Play draws it; what fills the scene is laid out again when it changes, as a page is when its window does. */
function fitRoom(): void {
  const { width, height, scale } = shell.mode === "play" && padAway() ? wholeRoom() : playedRoom();
  const [w, h] = [Math.round(width / scale), Math.round(height / scale)];
  if (w === ROOM.w && h === ROOM.h) return;
  [ROOM.w, ROOM.h] = [w, h];
  for (const [name, live] of Object.entries(world.entities)) {
    if (Object.values(live.definition.arrangements ?? {}).some((root) => root.fit === "fill")) rebuild(name, { definition: live.definition });
  }
}
window.addEventListener("resize", () => fitRoom());

function markSelection(): void {
  fitRoom();
  placeFocus();
  focusBar?.tick(world.entities[selected]!.state.values);
  drawGuides();
  placeOver();
  placeEdge();
  markPointed();
  const on = shell.mode === "edit" && shell.showing("scene") && aloneView === undefined && selected !== world.root && shownInScene(selected) && shapesCount() > 1;
  if (!on) {
    selectionMark.hidden = true;
    markShown = "";
    return;
  }
  const live = world.entities[selected]!;
  const zoom = viewScale();
  const radius = (reachNow(selected) || 24) * zoom;
  const centre = origin();
  const placed = world.placed[selected]!;
  const at = { x: placed.x * zoom, y: placed.y * zoom };
  const size = Math.round(2 * (radius + 10));
  const key = `${Math.round(centre.x + at.x)} ${Math.round(centre.y + at.y)} ${size}`;
  if (key === markShown) return;
  markShown = key;
  selectionMark.hidden = false;
  selectionMark.style.width = selectionMark.style.height = `${size}px`;
  selectionMark.style.transform = `translate(${centre.x + at.x - size / 2}px, ${centre.y + at.y - size / 2}px)`;
}

/** The oval over a shape that is not as wide as it is tall, or not about its place (a line): what a touch and a frame go by, where a circle would be far off. */
function ovalAt(live: LiveEntity, component: string, place: ComponentPlace, at: Parameters<typeof ovalOf>[1]): Oval | undefined {
  const use = live.definition.components?.[component];
  if (use === undefined || isUnseen(use.kind)) return undefined;
  const kind = componentKind(use, LIBRARY);
  // Only those two: every shape is asked at every touch.
  if (kind.box === undefined || ((live.state.values[`${component}.stretch`] ?? 1) === (live.state.values[`${component}.tall`] ?? 1) && kind.box.left !== 0)) return undefined;
  const sides = sidesOf(kind, drawnValues(component, use, kind, place, live.state.values, LIBRARY));
  return sides === undefined ? undefined : ovalOf(sides, at);
}

/** Every component in the scene as it shows now, for pick: its centre in the view's px and its reach. */
function spots(): Spot[] {
  const view = viewNow();
  const { scale } = view;
  const out: Spot[] = [];
  // What is dulled is still there to be touched; what is not drawn is not.
  const rest = restShows();
  for (const [name, live] of Object.entries(world.entities)) {
    if (!(rest ? notHidden(name) : shownInScene(name))) continue;
    const at = world.placed[name]!;
    const copy = world.copies[name];
    const label = copy === undefined ? labelOf(name) : `${world.groups[copy.group]!.label ?? copy.group} · ${labelOf(name)}`;
    for (const [component, place] of Object.entries(layout(live.definition, exposedValues(live.entity, live.state), LIBRARY))) {
      if ((!rest && aloneView?.members?.has(component) === false) || isHidden(live.definition, component)) continue;
      const on = { ...seenAt(view, { x: at.x + place.x, y: at.y + place.y }), reach: place.reach * scale };
      const oval = ovalAt(live, component, place, { ...on, angle: place.angle + (view.turn * 180) / Math.PI, scale: place.scale * scale });
      out.push({ entity: name, component, label, kind: live.definition.components?.[component]?.kind ?? "", ...on, ...(oval === undefined ? {} : { oval }) });
    }
  }
  return out;
}
pickControl = attachPick(document.querySelector<HTMLElement>("#sceneView")!, {
  spots,
  choose: (spot) => {
    if (spot.entity !== selected) select(spot.entity);
    else showPanels();
    markShown = "";
    needsDraw = true;
  },
  changed: () => {
    showPanels();
    needsDraw = true;
  },
  through: (target) => tray?.current !== undefined && target instanceof Element && target.hasAttribute("data-box") && target.getAttribute("data-box") !== "move",
  bottom: () => {
    const box = canvas.getBoundingClientRect();
    const drawer = shell.covering();
    return (drawer === undefined ? box.bottom : Math.min(box.bottom, drawer.top)) - box.top;
  },
});

// The tray (ui/tray.ts, docs/mockups/links.html): every driver in a strip under
// the row whose link was pressed; a chip links it (ui/links.ts), and a toast
// says what was made. One picked up from History or States is in hand instead:
// a touch on a shape, or on a property's row, links it.
const sceneView = document.querySelector<HTMLElement>("#sceneView")!;
const colourPad = attachColourPad();

// The focus bar (ui/focus.ts, docs/mockups/focus-edit.html): in Edit, a touch
// in the scene chooses what to edit, and the bar under the scene shows only
// what is on it.
/** An entity as a card: a repeated placement's copies as one, the copy watched standing for them. */
function cardOf(name: string): EntityCard {
  const copy = world.copies[name];
  if (copy === undefined) return { name, label: labelOf(name), key: name, hidden: hidden.has(name) };
  const group = world.groups[copy.group]!;
  return { name: group.copies.includes(selected) ? selected : name, label: `${group.label ?? copy.group} ×${group.copies.length}`, key: copy.group, hidden: hidden.has(copy.group) };
}
/** What belongs to `parent` (to any copy of it), or, with none, to the scene. */
function cardsUnder(parent: string | undefined): EntityCard[] {
  const copy = parent === undefined ? undefined : world.copies[parent];
  const parents: readonly (string | undefined)[] = copy === undefined ? [parent] : world.groups[copy.group]!.copies;
  return Object.entries(world.entities)
    .filter(([name, live]) => name !== world.root && parents.includes(live.parent) && (world.copies[name]?.lane ?? 0) === 0 && !holdsNothing(name))
    .map(([name]) => cardOf(name));
}
/**
 * Add to the scene itself. What the scene holds is fixed while it runs, so the scene is kept with one more thing in it,
 * an empty holder in the middle, and opened again on that, the library open to add to it. One left empty before is used again.
 */
/** Whether there is nothing in the scene at all: no shape, no voice, no effect. */
const sceneIsEmpty = (): boolean => Object.values(world.entities).every(({ definition }) => Object.keys(definition.components ?? {}).length === 0 && Object.keys(definition.effects ?? {}).length === 0);
/** What an empty scene offers wherever it is met: Edit, on the shapes to add. */
const ADD_SHAPE = {
  label: "Add a shape",
  icon: "add" as const,
  run: () => {
    shell.setMode("edit");
    // Over whatever drawer it was asked in: the shapes to add are with the scene.
    if (phone.matches) shell.open(null);
    if (selected === world.root || focusBar === undefined) return addAtTop();
    focusBar.set({ at: "adding" });
  },
};
function addAtTop(): void {
  const scene = JSON.parse(sceneNow()) as SceneDefinition;
  const empty = ([, placement]: [string, SceneDefinition["entities"][string]]) => {
    const { definition } = placement;
    return typeof definition === "object" && placement.parent === undefined && placement.repeat === undefined && definition.effects === undefined
      && Object.keys(definition.components ?? {}).length === 0 && Object.keys(definition.arrangements ?? {}).length === 0;
  };
  let name = Object.entries(scene.entities).find(([it, placement]) => it !== scene.root && empty([it, placement]) && !Object.values(scene.entities).some((other) => other.parent === it))?.[0];
  const next = name !== undefined ? scene : (() => {
    name = "layer";
    for (let k = 2; Object.hasOwn(scene.entities, name) || Object.hasOwn(scene.templates ?? {}, name); k++) name = `layer ${k}`;
    return { ...scene, entities: { ...scene.entities, [name]: { definition: CANVAS, racks: [], position: { x: 0, y: 0 } } } };
  })();
  const refused = mine ? saved(next) : ownCopy(next);
  if (refused !== undefined) return say(refused);
  const by = pressedNow();
  pickScene(sceneName, { add: true, entity: name!, ...(by === undefined ? {} : { by }) });
}
/**
 * A thing held by another, with every shape of its own removed and nothing under it: there is nothing of it to see,
 * touch or go into, so it is not listed. It is kept, so that undoing the removal brings it back.
 */
function holdsNothing(name: string): boolean {
  const live = world.entities[name]!;
  // One at the scene's top made to be added to (`addAtTop`) and left empty is the same, unless it is all the scene holds or is being added to now.
  if (live.parent === undefined && (name === selected || shapesCount() < 2 || world.copies[name] !== undefined)) return false;
  const { components, arrangements } = live.definition;
  return Object.keys(components ?? {}).length === 0 && Object.keys(arrangements ?? {}).length === 0 && !Object.values(world.entities).some((other) => other.parent === name);
}
/** The racks of the chosen entity that remember `event`, looking back a while; its states look back on taps. */
const rememberingOn = (event: Remembered): [string, BehaviourUse][] =>
  Object.entries(world.entities[selected]!.definition.racks ?? {}).filter((entry): entry is [string, BehaviourUse] => isBehaviour(entry[1]) && ((remembers(entry[1].behaviour) === event && looksBack(entry[1].behaviour)) || (event === "tap" && isState(entry[1]))));
history_ = createHistory({
  registry: LIBRARY,
  within: (event) => {
    const found = rememberingOn(event)[0]?.[1];
    return found === undefined ? undefined : typeof found.knobs?.within === "number" ? found.knobs.within : (LIBRARY.expressions![found.behaviour]!.knobs!.within!.default as number);
  },
  setWithin: (event, within) => {
    const racks = Object.fromEntries(rememberingOn(event).map(([name, use]) => [name, { ...use, knobs: { ...use.knobs, within } }]));
    if (Object.keys(racks).length === 0) return;
    const { definition } = world.entities[selected]!;
    const refused = tryRebuild(selected, { definition: { ...definition, racks: { ...definition.racks, ...racks } } });
    if (refused !== undefined) say(refused);
  },
  arm: (expression) => tray?.arm(`motion:${expression}`),
  armed: () => (tray?.current?.chip.key.startsWith("motion:") === true ? tray.current.chip.key.slice("motion:".length) : undefined),
  press: pressPad,
});
/** An edit of the chosen entity's states, with what it was before to go back to. */
function editStates(edit: { readonly definition: EntityDefinition; readonly racks: readonly string[] }): string | undefined {
  const refused = tryRebuild(selected, { definition: edit.definition, racks: [...edit.racks] });
  if (refused !== undefined) say(refused);
  return refused;
}
/** An input of the scene, and what it is called; none where the scene has none of the name. */
const calledNow = (input: string) => {
  const word = wordOf(input);
  return word === undefined ? undefined : { input, label: word.label };
};
/** The formulas that take nothing, the scene's and the library's, by name: each a value a link or an arrow can read. */
const formulaValues = (): string[] => Object.entries(LIBRARY.functions ?? {}).filter(([name, { params }]) => params.length === 0 && /^\w+$/.test(name)).map(([name]) => name);
const stateChart = createStateChart({
  registry: LIBRARY,
  definition: () => world.entities[selected]!.definition,
  racks: () => world.entities[selected]!.racks,
  knobs: () => knobPages(world.entities[selected]!, LIBRARY, true).flatMap((page) => page.knobs),
  shows: (component) => focusBar?.shows(component) ?? [],
  tap: () => calledNow(BINDINGS.touch.tap),
  hold: () => calledNow(BINDINGS.touch.hold),
  inputs: () => [...new Set([BINDINGS.touch.tap, BINDINGS.touch.hold, ...inputNames()])].flatMap((input) => {
    const word = wordOf(input);
    return word === undefined || word.shape === "direction" ? [] : [{ input, label: word.label, moment: word.shape === "moment" }];
  }),
  beat: () => inputNames().find((input) => {
    const beat = wordOf(input)?.beat;
    return beat !== undefined && "every" in beat && beat.every === 1;
  }),
  isInput: (name) => inputNames().includes(name),
  say,
  formulas: formulaValues,
  now: (name) => {
    const { nodes, values } = world.entities[selected]!.state;
    return nodes[name]?.output ?? values[name] ?? inputs[selected]?.[name] ?? 0;
  },
  phase: (node) => world.entities[selected]!.state.nodes[node]?.group?.phase,
  time: () => world.time,
  sounding: (voice) => {
    const use = world.entities[selected]!.definition.components?.[voice];
    if (use?.plays !== undefined) return voiceTouch.signals().find(({ input }) => input === voiceInput(voice, "level"))?.value ?? 0;
    if (use?.strikes === undefined) return Math.min(1, 2 * (world.entities[selected]!.state.nodes[`${voice}.level`]?.output ?? 0));
    // As long as a glance can catch it, however short the note.
    return Math.max(0, ...use.strikes.map((event) => {
      const last = struckAt.get(`${selected}\u0000${event}`);
      return last === undefined ? 0 : (0.55 + 0.45 * Math.min(1, last.hard)) * (1 - (performance.now() - last.at) / 450);
    }));
  },
  change: (definition, racks) => editStates({ definition, racks }),
  enter: (held) => {
    if (holding === undefined) focusBar?.showWhole();
    else if (focusBar?.stating !== undefined) focusBar.showStates(chartKey(held.inner ?? held.outer));
    holdState(held);
  },
});
states = createStates({
  registry: LIBRARY,
  // An entity by itself is the scene, and called as that is.
  called: () => (onlyOne() === selected ? sceneLabel() : labelOf(selected)),
  racks: () => world.entities[selected]!.racks,
  nameOf: (property) => {
    const live = world.entities[selected]!;
    const knob = [...knobPages(live, LIBRARY, true).flatMap((page) => page.knobs), ...effectKnobs(live.definition, LIBRARY)].find((one) => (one.channels ?? [one.property]).includes(property));
    return knob === undefined ? property : `${groupedRound(live.definition, knob.component) ?? partLabel(live.definition, knob.component)} ${knob.label}`;
  },
  // What the scene does on an event that the state announces: a thing appears, or another is played.
  sends: (rack) => {
    const { definition } = world.entities[selected]!;
    const events = Object.entries(Object.assign({}, definition.exposes.events, ...Object.values(definition.racks ?? {}).map((use) => ("events" in use ? use.events : {}))) as Record<string, { readonly when: string }>);
    const said = new Set(events.filter(([, { when }]) => when.startsWith(`${rack}.`)).map(([name]) => name));
    return world.routes.filter((route) => route.from === selected && said.has(route.on)).map((route) => ("spawn" in route
      ? { title: world.templates[route.spawn]?.label ?? route.spawn, says: `appears on “${route.on}”` }
      : "clear" in route ? { title: world.templates[route.clear]?.label ?? route.clear, says: `cleared on “${route.on}”` }
      : { title: labelOf(route.give.to), says: `gets a ${wordOf(route.give.input)?.label ?? route.give.input} on “${route.on}”` }));
  },
  definition: () => world.entities[selected]!.definition,
  set: (rack, use) => {
    const { definition, racks } = world.entities[selected]!;
    editStates({ definition: { ...definition, racks: { ...definition.racks, [rack]: use } }, racks });
  },
  remove: (rack) => {
    const [entity, { definition, racks }] = [selected, world.entities[selected]!];
    const before = { definition, racks: [...racks] };
    if (editStates(withoutState(definition, racks, rack)) === undefined) say(`${rack} removed`, [{ label: "Undo", run: () => undo(entity, before) }]);
  },
  rename: (rack, name) => {
    if (name === rack) return undefined;
    const { definition, racks } = world.entities[selected]!;
    const made = renamed(definition, racks, rack, name);
    if (typeof made !== "string") return editStates(made);
    say(made);
    return made;
  },
  arm: (rack) => tray?.arm(`here:${rack}`),
  armed: (rack) => tray?.current?.chip.key === `here:${rack}`,
  press: pressPad,
  now: ({ node: id, phase, inside }) => {
    const node = world.entities[selected]!.state.nodes[id];
    const on = node?.group?.phase === phase;
    return { amount: inside === undefined ? node?.output ?? 0 : on ? 1 : 0, on };
  },
  phase: (node) => world.entities[selected]!.state.nodes[node]?.group?.phase,
  chart: stateChart,
});
/** The history's pad: a tap of the chosen entity at once, a hold in its place if it stays down, as a finger's (ui/gestures.ts). */
let padTimer: ReturnType<typeof setTimeout> | undefined;
function pressPad(down: boolean, place: { readonly x: number; readonly y: number } = { x: 0, y: 0 }): void {
  const { tap, hold } = BINDINGS.touch;
  clearTimeout(padTimer);
  if (down) {
    padOn = selected;
    hand.set(padOn, tap, "history pad", true, 1, place);
    padTimer = setTimeout(() => {
      hand.set(padOn, tap, "history pad", false);
      hand.set(padOn, hold, "history pad", true, 1, place);
    }, HOLD_AFTER * 1000);
  } else for (const input of [tap, hold]) hand.set(padOn, input, "history pad", false);
}
/** A formula being typed: what is around its field is left as it is until it is done. */
let typingFormula = false;
/** The measure of the value open, for what is added to it from the tray. */
let valueMeasure: { readonly property: string; readonly measure: Measured | undefined } | undefined;
/** `property` of the chosen entity as its one formula (ui/expression-edits.ts). */
function valueOf(property: string, measure: Measured | undefined = valueMeasure?.property === property ? valueMeasure.measure : undefined): Value | undefined {
  const live = world.entities[selected]!;
  return valueAt(live.definition, live.racks, property, LIBRARY, knobOf(live, property), measure);
}
const keepWritten = (made: Written | string): string | undefined => (typeof made === "string" ? made : tryRebuild(selected, { definition: made.definition, racks: [...made.racks] }));
/** Make the scene's formula `was` (none, a new one) `next` (none, taken away); why not, where something would not open with it so. */
function changeFormula(was: string | undefined, next?: { readonly name: string; readonly fn: OwnFunction }): string | undefined {
  const written = writtenNow();
  const had = written.formulas ?? {};
  if (next !== undefined) {
    const bad = badName(next.name, motionWords(LIBRARY)) ?? (next.name !== was && Object.hasOwn({ ...libraryFormulas(), ...had }, next.name) ? `"${next.name}" is already a name` : undefined);
    if (bad !== undefined) return bad;
  }
  // Where it was in the list, it stays; what it was taken from the library as, it still is.
  const formulas = Object.fromEntries([...Object.entries(had).flatMap(([name, fn]) => (name !== was ? [[name, fn] as const] : next === undefined ? [] : [[next.name, { ...(next.name === was ? fn : {}), ...next.fn }] as const])), ...(was === undefined && next !== undefined ? [[next.name, next.fn] as const] : [])]);
  const round = goesRound(formulas);
  if (round !== undefined) return round;
  const host = part === undefined ? undefined : partAt(part).host;
  const its = host === undefined ? undefined : mineScenes()[host];
  if (was !== undefined && next?.name !== was) {
    const users = [...formulaUsers(was, written, "this scene"), ...(its === undefined ? [] : formulaUsers(was, its.scene, its.label))];
    if (users.length > 0) return `used in ${[...new Set(users)].join(", ")}`;
  }
  // The scene a component is of uses them too.
  if (its !== undefined) {
    const why = (all: SceneDefinition["formulas"]) => {
      try {
        createScene(structuredClone({ ...its.scene, formulas: { ...all } }), LIBRARY);
        return undefined;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    };
    const refused = why({ ...its.scene.formulas, ...formulas });
    if (refused !== undefined && why(its.scene.formulas) === undefined) return `${its.label} would not open: ${refused}`;
  }
  return renameIn((scene) => ({ ...scene, formulas }));
}
const expressionHooks: ExpressionHooks = {
  registry: LIBRARY,
  value: valueOf,
  write: (value, text) => {
    const refused = keepWritten(withExpression(value, text));
    return refused === undefined ? undefined : said(refused);
  },
  motion: (rack, change) => editMotion(rack, change),
  named: (value, k, f, then) => {
    const { rack, factors } = expressionOf(value).parts[k]!;
    const named = rack ?? [...racksByWord(value)].find(([word]) => word === factors[f])?.[1];
    askName("Name", named ?? "", (name) => {
      const { definition, racks } = world.entities[selected]!;
      const refused = keepWritten(named === undefined ? withNamed(value, k, f, name) : renamed(definition, racks, named, name));
      if (refused !== undefined) say(refused);
      else then(name);
    });
  },
  unname: (rack) => {
    const { definition, racks } = world.entities[selected]!;
    return keepWritten(renamed(definition, racks, rack, unnamed(definition, motionAt(rack)!, LIBRARY)));
  },
  open: (rack) => openMotion(selected, rack),
  strip: (key) => tray!.under(key),
  clock: () => world.entities[selected]!.state.time,
  look: (behaviour) => ({ icon: expressionIcon(behaviour), colour: expressionColour(behaviour) }),
  change: (definition) => tryRebuild(selected, { definition }),
  formulas: {
    scene: () => Object.entries(SCENE.formulas ?? {}).map(([name, fn]) => {
      const stands = part !== undefined && partAt(part).host === undefined ? undefined : formulaStanding(name, SCENE);
      return { name, fn, publish: stands?.publish === true, update: stands?.update === true };
    }),
    library: () => Object.entries(libraryFormulas()).filter(([name]) => !Object.hasOwn(SCENE.formulas ?? {}, name)).map(([name, fn]) => ({ name, fn })),
    change: changeFormula,
    publish: (name) => overNewer(name, formulaStanding(name, SCENE).update, () => published(publishFormula(name, writtenNow()), name)),
    update: (name) => {
      const refused = renameIn((scene) => updateFormula(name, scene));
      say(refused === undefined ? `${name} updated` : `${name} was not updated: ${refused}`);
    },
    forget: (name) => {
      const refused = unpublishFormula(name);
      editedNames(SCENE);
      say(refused === undefined ? `${name} is out of the library` : `${name} is ${refused}`);
      focusBar?.refresh();
    },
  },
  typing: (on) => {
    if (typingFormula === on) return;
    typingFormula = on;
    if (!on) refreshFocus();
  },
  again: () => {
    typingFormula = false;
    refreshFocus();
  },
};
/** What could be a part of `property`'s formula though it is no motion linked to it: what a copy reads, and any motion where the value is only ever written. */
function termChips(property: string, times: boolean): TrayChip[] {
  const value = valueOf(property);
  if (value?.at === undefined) return [];
  const readings = !value.at.words.includes("position") ? [] : READINGS.map(({ label, text }): TrayChip => ({ key: `copy:${text}`, label, icon: "arrange", colour: "#f1d36a", title: `${label}, from copy to copy`, driver: { kind: "reading", text }, group: "copy" }));
  if (!times && value.knob !== undefined) return readings;
  return [...(times ? readings : []), ...(value.at.scene.length === 0 ? [] : trayChips().filter(({ driver }) => termOf(driver, value, markWords()) !== undefined)), ...(times ? [] : readings)];
}
/** What is in hand made a part of `property`'s formula, or what multiplies its part `k`. A message if it cannot be. */
function addTerm(property: string, armed: Armed, k?: number): string | undefined {
  const value = valueOf(property);
  const text = value === undefined ? undefined : termOf(armed.driver, value, markWords());
  if (value === undefined || text === undefined) return `${armed.label} cannot move it`;
  const expression = expressionOf(value);
  const part = k === undefined ? undefined : expression.parts[k];
  const next = part === undefined ? withTerm(expression, { amount: firstAmount(value), factors: [text] }) : withPart(expression, k!, { amount: part.amount, factors: [...part.factors, text] });
  const refused = expressionHooks.write(value, String(next));
  if (refused !== undefined) return refused;
  if (armed.chip.group !== "here") used(armed.chip.key);
  tray!.disarm();
  focusBar?.linked(property);
  return undefined;
}
focusBar = attachFocus({
  drawn: () => {
    showBand();
    // Not while the bar is being made.
    if (focusBar !== undefined) chosenTab.textContent = focusBar.label;
  },
  said: saidNow,
  inState: () => holding?.entity === selected,
  registry: LIBRARY,
  definition: () => shownDefinition(selected),
  placing,
  standing,
  tinting,
  expression: {
    // In a state, a value is the number it adds to whatever it is.
    text: (property, measure) => holding !== undefined ? undefined : formulaText(world.entities[selected]!.definition, property, LIBRARY, measure),
    view: (property, plain, links, picking, measure) => {
      if (holding !== undefined) return undefined;
      valueMeasure = { property, measure };
      return expressionView(expressionHooks, property, plain, links, picking, measure);
    },
  },
  scene: {
    label: sceneLabel,
    chosen: () => selected,
    root: () => world.root,
    things: () => Object.values(world.entities).reduce((n, { definition }) => n + Object.values(definition.components ?? {}).filter((use) => use.parent === undefined && use.made === undefined).length + Object.values(definition.arrangements ?? {}).filter((root) => root.parent === undefined).length, 0),
    only: onlyOne,
    definition: (name) => world.entities[name]!.definition,
    down: (name) => {
      const out: EntityCard[] = [];
      for (let at: string | undefined = name; at !== undefined; at = world.entities[at]!.parent) out.unshift(cardOf(at));
      return out;
    },
    under: (name) => cardsUnder(name),
    add: addAtTop,
    setHidden,
    position: (name) => world.entities[name]!.position,
    move: (name, position) => {
      moveEntity(world, name, position);
      needsDraw = true;
      edited();
    },
  },
  racks: () => world.entities[selected]!.racks,
  heard: () => {
    const { tap, hold } = BINDINGS.touch;
    return [...new Set([tap, hold, ...inputNames()])].flatMap((input) => {
      const word = wordOf(input);
      return word?.shape === undefined || word.shape === "direction" ? [] : [{ input, label: word.label, shape: word.shape }];
    });
  },
  drawing: {
    get played() {
      return linePlayedBy();
    },
    play: (by, input, seconds, whole) => {
      const entity = selected;
      // A finger's own going is not made up: its picture on the scene is enough.
      if (by === "drag") return;
      if (by === "hold" && GESTURES.includes(input)) {
        hand.set(entity, input, "edit", true, 1, { x: 0, y: 0 });
        window.setTimeout(() => hand.set(entity, input, "edit", false), seconds * 1000);
      } else struck.push({ input, value: 1, to: [entity], by: "edit", place: { x: 0, y: 0 } });
      linePlayed = performance.now() + whole * 1000 + 150;
      needsDraw = true;
      window.setTimeout(() => (needsDraw = true), whole * 1000 + 200);
    },
    followed: followedBy,
    posed: () => {
      linePlayed = 0;
      needsDraw = true;
    },
  },
  play: () => {
    const release = pressGroup(playedAt);
    if (release !== undefined) window.setTimeout(release, focusBar?.hearing === BINDINGS.touch.hold ? 700 : 80);
  },
  change: (definition, racks = world.entities[selected]!.racks) => {
    try {
      // In a state's view, what changed among its values is the state's.
      if (holding?.entity === selected) {
        const kept = unlensed(world.entities[selected]!.definition, racks, expanded(definition), holding, knobsIn(selected), LIBRARY);
        [definition, racks] = [kept.definition, [...kept.racks]];
      }
      // What an edit takes away takes the links on it too.
      // A place written as a formula follows what it reads.
      const left = pruned(allApart(settled(definition, LIBRARY.functions)), racks, LIBRARY);
      // A motion the edit brought runs from the start.
      const had = world.entities[selected]!.definition.racks ?? {};
      const brought = Object.keys(left.definition.racks ?? {}).filter((rack) => !Object.hasOwn(had, rack) && !left.racks.includes(rack));
      // Nor is one it took away (an effect's, with the effect) asked for.
      const stay = left.racks.filter((rack) => !Object.hasOwn(had, rack) || Object.hasOwn(left.definition.racks ?? {}, rack));
      rebuildSized(selected, { definition: left.definition, racks: [...stay, ...brought] });
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  },
  // One thing done, a step back by itself however soon after the last.
  announce: (text) => {
    history.last = 0;
    say(text);
  },
  preview: (choices) => previews.show(...inSmall(choices, false)),
  thumbs: (pictures) => (toDraw = pictures),
  blending: () => {
    blended = true;
    blendedNow = true;
    needsDraw = true;
  },
  isolated: () => isolated !== undefined,
  isolate: document.querySelector<HTMLElement>("#isolate")!,
  parts: {
    offered: () => partsFor(part === undefined ? placeOpen?.key : partAt(part).key, LIBRARY),
    editing: part,
    main: (key) => {
      const its = SCENE.components?.[key] ?? ownParts()[key];
      if (its === undefined || !isEditable(its)) return undefined;
      const { scene } = mainAt(key, SCENE, sceneOf());
      // One of a built-in scene's own has no page until that is one's own.
      if (scene !== undefined && scene === sceneOf() && !mine) return undefined;
      return { where: scene === undefined ? (part !== undefined && partAt(part).host === undefined ? undefined : "the library") : scene === sceneOf() ? undefined : mineScenes()[scene]!.label, go: () => toMain(key) };
    },
    edit: editPlace,
    open: () => (placeOpen === undefined || placeOpen.entity !== selected ? undefined : { group: placeOpen.group, inner: placeOpen.inner, label: LIBRARY.entries?.[placeOpen.key]?.label ?? placeOpen.key }),
    shut: () => {
      if (placeOpen === undefined) return;
      const { group, inner } = placeOpen;
      shutPlace();
      // The list it is in, on its row.
      focusBar?.set(inner.length === 0 ? { at: "none" } : { at: "group", group, inner: inner.slice(0, -1) });
    },
    from: (key) => {
      if (cameBy?.key === key && world.entities[cameBy.entity]?.definition.arrangements?.[cameBy.group] !== undefined) {
        const { entity: at, group, inner } = cameBy;
        return { label: inner.length === 0 ? LIBRARY.entries?.[key]?.label ?? group : group, go: () => {
          cameBy = undefined;
          if (at !== selected) select(at);
          focusBar?.set(useAt(group, inner));
        } };
      }
      const came = mainFrom();
      return came?.key !== key ? undefined : { label: SCENES[came.from]!.label, go: () => {
        try { sessionStorage.removeItem(MAIN_FROM); } catch { /* it was never kept */ }
        setTimeout(() => pickScene(came.from, {}), 20);
      } };
    },
    standing: standingHere,
    share: (key) => published(publishComponent(key, writtenNow(), sceneName), SCENE.components![key]!.label ?? key),
    itself: () => {
      const { key, host } = part === undefined ? { key: "", host: undefined } : partAt(part);
      const scene = host === undefined ? undefined : mineScenes()[host]?.scene;
      if (scene?.components?.[key] === undefined) return undefined;
      const { main, library } = componentStanding(key, scene, host!);
      if (!main || library) return undefined;
      const label = scene.components[key].label ?? key;
      return { label, share: () => {
        const done = publishComponent(key, mineScenes()[host!]!.scene, host!);
        const refused = "refused" in done ? done.refused : saveMine(host!, done.scene);
        if (refused !== undefined || "refused" in done) return say(refused!);
        setNames({ components: done.scene.components, formulas: SCENE.formulas });
        say(`${label} is in the library`);
        if (done.key !== key) return pickScene(partName(host!, done.key!), {});
        focusBar?.refresh();
      } };
    },
    update: (key) => {
      const label = SCENE.components![key]!.label ?? key;
      const refused = renameIn((scene) => updateComponent(key, scene, sceneOf()));
      say(refused === undefined ? `${label} updated` : `${label} was not updated: ${refused}`);
    },
    detach: (group, inner) => {
      const { definition, racks } = world.entities[selected]!;
      const before = { definition, racks: [...racks] };
      const placed = detachedAt(group, definition.arrangements![group]!, inner, LIBRARY);
      if (typeof placed === "string") return say(placed);
      const now = withArrangement(definition, group, placed.root);
      const refused = tryRebuild(selected, {
        definition: { ...now, racks: { ...now.racks, ...placed.racks }, ...(Object.keys(placed.charts).length === 0 ? {} : { charts: { ...now.charts, ...placed.charts } }) },
        racks: [...racks.filter((rack) => !Object.hasOwn(placed.racks, rack)), ...Object.keys(placed.racks)],
      });
      if (refused !== undefined) return say(refused);
      sayRemoved(selected, "Detached", before);
    },
    done: leavePart,
    make: (group) => {
      const at = selected;
      askName("The component's name", group.charAt(0).toUpperCase() + group.slice(1), (label) => {
        const live = world.entities[at];
        const root = live?.definition.arrangements?.[group];
        if (live === undefined || root === undefined) return;
        const { components, formulas } = SCENE;
        const { makes, racks, charts } = partFrom(withoutPlace(live.definition, group), live.racks, [group], LIBRARY);
        const made = addedComponent(SCENE, { makes, racks, ...(charts === undefined ? {} : { charts }) }, label);
        history.last = 0;
        setNames({ ...SCENE, components: made.components });
        const refused = tryRebuild(at, { definition: withArrangement(live.definition, group, { ...root, main: made.key }) });
        if (refused !== undefined) {
          setNames({ components, formulas });
          return say(refused);
        }
        say(`${made.components[made.key]!.label} is a component`);
      }, true);
    },
  },
  remove: (name, from) => removeComponent(selected, name, from),
  chooseEntity: (name) => select(name),
  history: () => {
    history_!.refresh(selected);
    requestAnimationFrame(() => history_!.draw());
    return history_!.element;
  },
  stateViews: () => stateChart.views,
  states: (at) => {
    requestAnimationFrame(() => states!.draw());
    return states!.render(at);
  },
  stateName: (rack) => chartWord(world.entities[selected]!.definition, focusBar?.scope, rack, LIBRARY) ?? machineAt(world.entities[selected]!.definition, rack)?.phase ?? statesIn(world.entities[selected]!.definition, LIBRARY).find((state) => state.rack === rack)?.name,
  voice: voiceOfChosen,
  addVoice,
  // In a state, what that state changes.
  changed: (key) => holding?.entity === selected ? saidNow().has(key) : PLACED[selected] !== undefined && changed(world.entities[selected]!.definition, PLACED[selected]!.definition, [key]),
  motions: (scope, open, pick) => {
    const name = selected;
    const live = world.entities[name]!;
    const groups = modulations(name, live, LIBRARY).groups;
    const all = Object.entries(live.definition.racks ?? {}).filter((it): it is [string, BehaviourUse] => isBehaviour(it[1]) && (scope === undefined || it[1].on === scope || it[0] === open));
    // Nothing moves it yet, or one more is asked for: the motions themselves, never an empty room.
    if (open === ADD_MOTION || (open === undefined && all.length === 0 && (scope !== undefined || mappingsIn(live.definition).length === 0))) {
      motionCards = [];
      const things = aimsOf(live, scope);
      const aimed = (aim: MotionAim) => void (motionAim = { entity: name, scope, aim });
      return motionPicker({
        things,
        aim: aimNow(name, scope, things),
        groups: (aim) => motionsFor(live, scope, aim),
        aimed,
        aimedLow: (aim) => {
          aimed(aim);
          focusBar?.refresh();
        },
        pick: (motion) => {
          const made = addMotion(name, scope, motion, aimNow(name, scope, things));
          if ("refused" in made) return say(made.refused);
          motionAim = undefined;
          // What it moves, and how far, is open: there to be changed.
          controlPicked = `${name}/${made.rack}/${ENDS}`;
          pick(made.rack);
        },
        ...(open === ADD_MOTION && all.length > 0 ? {} : { message: "Nothing moves this yet" }),
      });
    }
    const cards = all.filter(([rack]) => open === undefined || rack === open).map(([rack, use]) => behaviourCard(rack, use, {
      live,
      registry: LIBRARY,
      colour: (group) => (groups.includes(group) ? GROUP_COLOURS[groups.indexOf(group) % GROUP_COLOURS.length]! : "#8a8f98"),
      change: (definition, racks) => {
        try {
          rebuildSized(name, { definition, racks: [...racks] });
          return undefined;
        } catch (error) {
          return error instanceof Error ? error.message : String(error);
        }
      },
      isOpen: (card) => card === open,
      setOpen: (card, on) => {
        if (on !== (card === open)) pick(on ? card : undefined);
      },
      // One changed for another has another name: its level follows it.
      show: (card) => {
        if (card !== open) queueMicrotask(() => pick(card));
      },
      keep: (rack, label) => {
        const refused = keepExpression(world.entities[name]!.definition, rack, label, heardAs);
        if (refused === undefined) say(`${label} saved`);
        return refused;
      },
      takes: (expression) => ownExpressions()[expression]?.takes,
      announce: (text, before) => sayRemoved(name, text, before),
      strike: (rack, strength) => {
        const playing = world.entities[name]?.definition.racks?.[rack];
        const port = playing === undefined || !isBehaviour(playing) ? undefined : LIBRARY.expressions?.[playing.behaviour]?.ends?.struck;
        const input = port === undefined ? undefined : (playing as BehaviourUse).in?.[port];
        // Not an act: a loop never records what is tried in Edit.
        if (typeof input === "string") struck.push({ input, value: strength, to: [name], by: "edit", place: { x: 0, y: 0 } });
      },
      beat: { at: () => world.beat.at, bpm: () => 60 / world.beat.period, bar: () => world.beat.bar },
      sounds: {
        offered: () => soundsOffered().map(({ id, name }) => ({ id, name })),
        nameOf: (id) => sounds?.list().find((sound) => sound.id === id)?.name,
        timing: (id) => sounds?.timing(id),
        wave: (id) => sounds?.waveOf(id),
        at: (id) => soundClock.at(id),
        bring: (done) => {
          bringingFor = undefined;
          landingFor = { had: soundsOffered().map(({ id }) => id), done };
          shell.open("sounds");
          sounds?.bring("import", "voice");
        },
        play: (id) => {
          const its = sounds?.list().find((sound) => sound.id === id);
          if (its === undefined || (its.loop && its.playing)) return;
          player.unlock();
          // Heard afresh, not over itself.
          if (its.playing) sounds!.stop(id);
          sounds!.restart(id);
        },
      },
      controls: controlsLinked,
    }));
    const list = document.createElement("div");
    list.className = "motion-list";
    list.append(...cards.map((card) => card.element));
    const inList = new Map(cards.map((card, i) => [all[i]![0], card.element]));
    // The whole entity's mappings too, an input straight to its properties: a kind of motion (docs/mappings-plan.md).
    if (scope === undefined && open === undefined) {
      const context = {
        name, live, registry: LIBRARY,
        change: (definition: EntityDefinition, racks: readonly string[]) => {
          try {
            rebuildSized(name, { definition, racks: [...racks] });
            return undefined;
          } catch (error) {
            return error instanceof Error ? error.message : String(error);
          }
        },
        announce: (text: string, before: Before) => sayRemoved(name, text, before),
        isOpen: (card: string) => mappingsOpen.has(card),
        setOpen: (card: string, on: boolean) => void (on ? mappingsOpen.add(card) : mappingsOpen.delete(card)),
      };
      const mapped = mappingsIn(live.definition).map(([mapping, use]) => mappingCard(mapping, use, context));
      cards.push(...mapped);
      list.append(...mapped.map((card) => card.element), addMapping(context));
      for (const [i, [mapping]] of mappingsIn(live.definition).entries()) inList.set(`mapping ${mapping}`, mapped[i]!.element);
    }
    if (open === undefined) redrawn(`motions ${name} ${scope ?? ""}`, inList);
    motionCards = cards;
    return list;
  },
  // Made below, with the tray.
  get links() {
    return barLinks;
  },
  aim: () => {
    guidesShown = "";
    needsDraw = true;
  },
  point: (what) => {
    pointed = what;
    needsDraw = true;
  },
  moved: (focus) => {
    // A state's view is of where it was opened: gone from there, it is left.
    queueMicrotask(checkHold);
    // Gone from a component open where it is used, it is left; from a main gone to, the way back is.
    if (placeOpen !== undefined) queueMicrotask(() => placeOpen !== undefined && !inPlace(focusBar?.focus) && shutPlace());
    // Another group: not played yet, so its middle.
    const group = focus.at === "group" ? `${selected}/${focus.group}` : undefined;
    if (group !== undefined && group !== playedGroup) {
      playedGroup = group;
      const live = world.entities[selected]!;
      const middle = layout(live.definition, exposedValues(live.entity, live.state), LIBRARY)[pathName(group.slice(selected.length + 1))];
      playedAt = { x: middle?.x ?? 0, y: middle?.y ?? 0 };
    }
    guidesShown = "";
    markShown = "";
    needsDraw = true;
  },
});
// The bar is the scene's one hierarchy: under the scene on a phone; on a desktop the layers are at the scene's left and
// what is chosen at its right (docs/mockups/desktop-layout.html; after Figma, Illustrator and Unity), or, with no room
// for three, the two are tabs of the one panel at its right.
const chosenDock = document.querySelector<HTMLElement>("#chosenDock")!;
const chosenTab = chosenDock.querySelector<HTMLElement>('[data-side="chosen"]')!;
const seatFocus = () => {
  if (focusBar === undefined) return;
  if (phone.matches) document.querySelector<HTMLElement>("#centre")!.append(focusBar.element);
  else {
    (wide.matches ? document.querySelector<HTMLElement>("#layersDock")! : chosenDock).append(focusBar.layers);
    chosenDock.append(focusBar.element);
  }
  requestAnimationFrame(() => resize());
};
/** Which of the panel's two tabs shows, where it has them. */
function showSide(side: "chosen" | "layers"): void {
  chosenDock.dataset.side = side;
  for (const tab of chosenDock.querySelectorAll<HTMLElement>("[data-side]")) {
    tab.setAttribute("aria-selected", String(tab.dataset.side === side));
    tab.tabIndex = tab.dataset.side === side ? 0 : -1;
  }
}
for (const tab of chosenDock.querySelectorAll<HTMLElement>("[data-side]")) tab.addEventListener("click", () => showSide(tab.dataset.side as "chosen" | "layers"));
showSide("layers");
seatFocus();
for (const query of [phone, wide]) query.addEventListener("change", seatFocus);
// The column of actions at the scene's edge is retired (the owner, step 287): it is made still, and not put in the page, until its actions have a place.
sceneView.append(focusBar.choices);
/** The bar drawn again after an edit or an undo, once no slider is held. */
function refreshFocus(): void {
  if (focusBar === undefined) return;
  if (dragging()) return whenSettled(refreshFocus);
  if (typingFormula) return;
  checkHold();
  focusBar.refresh();
}
/** Whether the bar shows: in Edit, under the scene, while no drawer stands over it. */
let focusShown: boolean | undefined;
function placeFocus(): void {
  if (focusBar === undefined) return;
  // On a desktop it has a panel of its own, whatever stands beside it.
  const shown = shell.mode === "edit" && (!phone.matches || (shell.showing("scene") && shell.covering() === undefined && !previewed()));
  if (shown === focusShown) return;
  focusShown = shown;
  focusBar.element.hidden = !shown;
  requestAnimationFrame(() => resize());
}
// In Edit a touch in the scene chooses (docs/mockups/focus-edit.html): a group's copy chooses its group, a
// second touch in it the copy; a thing of its own, that thing; nothing, nothing. Playing is Play's.
/** Fingers tapped together on the scene in Edit: two undo, three redo, after drawing apps. Heard before what else a finger there does. */
const taps = createFingerTaps();
/** The view as the first of them came down: a tremble moves nothing. */
let tapView = { zoom: 1, pan: { x: 0, y: 0 } };
window.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "touch") return;
  const on = event.target instanceof Element && (event.target === canvas || guideMark.contains(event.target));
  if (event.isPrimary) tapView = { zoom: viewZoom, pan: viewPan };
  taps.down(event.pointerId, event.clientX, event.clientY, event.timeStamp / 1000, on && shell.mode === "edit" && !triedNow() && !previewed() && !listening());
}, { capture: true });
window.addEventListener("pointermove", (event) => taps.move(event.pointerId, event.clientX, event.clientY), { capture: true });
for (const type of ["pointerup", "pointercancel"] as const) window.addEventListener(type, (event) => {
  const tapped = taps.up(event.pointerId, event.timeStamp / 1000, type === "pointercancel");
  if (tapped !== 2 && tapped !== 3) return;
  // Once what each finger began has heard it lift.
  setTimeout(() => {
    [viewZoom, viewPan] = [tapView.zoom, tapView.pan];
    viewMoved();
    replay(history.at + (tapped === 3 ? 1 : -1));
  });
}, { capture: true });
/** A finger down on the scene that chooses as it lifts, unless another comes down first: then the two move the view. */
let choosing: { readonly id: number; readonly at: { readonly x: number; readonly y: number }; readonly drop: () => void } | undefined;
sceneView.addEventListener("pointerdown", (event) => {
  // Tried: the touch goes on to the gestures, as in Play. What is drawn over the scene is hidden (`.trying`, web/index.html).
  if (triedNow()) return;
  // A second finger, wherever it lands but on what is pressed over the scene: the two pan and zoom, and nothing is chosen.
  if (choosing !== undefined && choosing.id !== event.pointerId && event.target instanceof Element && event.target.closest(OVER_SCENE) === null) {
    event.stopPropagation();
    event.preventDefault();
    const { id, at, drop } = choosing;
    drop();
    moveView(id, at);
    return moveView(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  // And one more while they do is only in the way.
  if (panTouches.size > 0 && !panning) return event.stopPropagation();
  if (shell.mode === "edit" && !panning && !listening() && !previewed() && pickControl?.on !== true && event.target instanceof Element && (event.target === canvas || guideMark.contains(event.target)) && playVoiceAt(event)) {
    taps.spoil();
    event.stopPropagation();
    event.preventDefault();
    return;
  }
  // With Shift, Ctrl or ⌘ a mouse chooses one more, on the scene or on the handles of what is chosen.
  if (shell.mode === "edit" && event.pointerType === "mouse" && (event.shiftKey || event.ctrlKey || event.metaKey) && desk.matches && !panning && !listening() && !previewed() && pickControl?.on !== true
    && event.target instanceof Element && (event.target === canvas || guideMark.contains(event.target)) && focusBar !== undefined) {
    event.stopPropagation();
    event.preventDefault();
    const hit = touchedAt(event.clientX, event.clientY);
    if (hit !== undefined && !focusBar.also(hit.entity, hit.group === undefined ? undefined : [hit.group, ...hit.path ?? []], hit.component)) chooseTouched(hit);
    return;
  }
  if (shell.mode !== "edit" || panning || listening() || event.target !== canvas || pickControl?.on === true || focusBar === undefined) return;
  event.stopPropagation();
  event.preventDefault();
  // An open sound's preview is watched, not edited.
  if (previewed()) return;
  const active = document.activeElement;
  if (active instanceof HTMLInputElement || active instanceof HTMLSelectElement) active.blur();
  const release = playTouched(event.clientX, event.clientY);
  if (release === undefined) {
    // Pressed and held on a group's copy: the first of several picked, each touch after it another (step 292).
    const hit = touchedAt(event.clientX, event.clientY);
    const start = { x: event.clientX, y: event.clientY };
    // A mouse has one pointer, and chooses as it is pressed.
    if (event.pointerType !== "mouse") {
      // While a finger is on a handle, another chooses nothing.
      if (fingers.size > 1) return;
      return chooseOnLift(event.pointerId, start, hit);
    }
    let held: number | undefined = hit?.component === undefined || hit.group === undefined ? undefined : window.setTimeout(() => {
      held = undefined;
      done();
      if (hit!.entity === selected && focusBar!.pick(hit!.component!)) navigator.vibrate?.(10);
    }, 450);
    const moved = (e: PointerEvent) => void (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8 && done());
    const done = () => {
      if (held !== undefined) window.clearTimeout(held);
      window.removeEventListener("pointermove", moved);
      window.removeEventListener("pointerup", done);
      window.removeEventListener("pointercancel", done);
    };
    if (held !== undefined) {
      window.addEventListener("pointermove", moved);
      window.addEventListener("pointerup", done);
      window.addEventListener("pointercancel", done);
    }
    return chooseAt(event.clientX, event.clientY);
  }
  taps.spoil();
  const up = () => {
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    release();
  };
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}, { capture: true });
/** Finger `id`, down at `start` on `hit`: it chooses as it lifts, or, held on a group's copy, picks that as the first of several. */
function chooseOnLift(id: number, start: { readonly x: number; readonly y: number }, hit: Touched | undefined): void {
  let at = start;
  let still = true;
  const held = window.setTimeout(() => {
    if (!still || hit?.component === undefined || hit.group === undefined || focusBar?.ticking === true) return;
    drop();
    chooseAt(start.x, start.y);
    if (hit.entity === selected && focusBar!.pick(hit.component)) navigator.vibrate?.(10);
  }, 450);
  const moved = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    at = { x: e.clientX, y: e.clientY };
    if (Math.hypot(at.x - start.x, at.y - start.y) > 8) still = false;
  };
  const lift = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    drop();
    if (e.type === "pointerup") chooseAt(start.x, start.y);
  };
  const drop = () => {
    window.clearTimeout(held);
    window.removeEventListener("pointermove", moved);
    window.removeEventListener("pointerup", lift);
    window.removeEventListener("pointercancel", lift);
    choosing = undefined;
  };
  choosing = { id, get at() { return at; }, drop };
  window.addEventListener("pointermove", moved);
  window.addEventListener("pointerup", lift);
  window.addEventListener("pointercancel", lift);
}
/** What a touch at (x, y) on the page lands on in the scene: a shape, or a path's line, and in a group what it is in it. */
interface Touched {
  readonly entity: string;
  /** The shape, unless a path's line was nearer. */
  readonly component?: string;
  readonly group?: string;
  /** The names down to it in its group, and whether the last is what a path's copies hold. */
  readonly path?: readonly string[];
  readonly holds?: boolean;
  /** Which copy of each path it is in, outer first. */
  readonly chain?: readonly number[];
}
/**
 * The shape under the finger, else the path's line. With a group chosen, the
 * space inside it counts as it too: the nearest line or shape, so only a
 * touch outside goes back out.
 */
function touchedAt(clientX: number, clientY: number): Touched | undefined {
  const box = sceneView.getBoundingClientRect();
  const [x, y] = [clientX - box.left, clientY - box.top];
  const all = spots();
  const touching = spotsAt(x, y, all);
  // A component's values shown: a copy of it first, whatever small thing lies over it.
  const values = focusBar?.one;
  const hit = (values === undefined ? undefined : touching.find((spot) => spot.entity === selected && world.entities[selected]!.definition.components?.[spot.component]?.made === values.group)) ?? touching[0];
  if (hit !== undefined) {
    const definition = world.entities[hit.entity]!.definition;
    const group = definition.components?.[hit.component]?.made;
    if (group === undefined) return { entity: hit.entity, component: hit.component };
    const found = located(definition.arrangements![group]!, group, hit.component);
    return { entity: hit.entity, component: hit.component, group, path: found === undefined ? [] : [...found.inner, ...(found.key === undefined ? [] : [found.key])], holds: found?.key !== undefined, chain: found?.chain ?? [] };
  }
  const live = world.entities[selected]!;
  const focus = focusBar?.focus;
  const chosen = focus !== undefined && "group" in focus ? focus.group : focus?.at === "part" ? live.definition.components?.[focus.component]?.made : undefined;
  // One shape by itself: what is not on it is outside.
  if (aloneView?.members !== undefined && (focus?.at === "part" || (focus?.at === "held" && focus.over === undefined))) return undefined;
  // Nor has one that is not drawn a path to touch: a thing it holds shows by itself.
  if (!restShows() && !shownInScene(selected)) return undefined;
  let best: (Touched & { readonly d: number }) | undefined;
  for (const group of Object.keys(live.definition.arrangements ?? {})) {
    if (aloneView?.members !== undefined && group !== chosen) continue;
    const drawn = pathsOnScreen(group, group === chosen && focus !== undefined && "inner" in focus ? focus.inner ?? [] : []);
    if (drawn === undefined) continue;
    let near = Infinity;
    let at: { inner: readonly string[]; chain: readonly number[] } = { inner: [], chain: [] };
    let reach = 0;
    // Inside the chosen group, its own line is where the paths in it sit: a touch there is for one of them.
    const nested = group === chosen && drawn.paths.length > 1;
    for (const { inner, chain, points } of drawn.paths) {
      for (const p of points) {
        const d = nested && inner.length === 0 ? Infinity : Math.hypot(p.x - x, p.y - y);
        if (d < near) [near, at] = [d, { inner, chain }];
        reach = Math.max(reach, Math.hypot(p.x - drawn.x, p.y - drawn.y));
      }
    }
    for (const spot of all) if (spot.entity === selected && live.definition.components?.[spot.component]?.made === group && spot.reach > 0) reach = Math.max(reach, Math.hypot(spot.x - drawn.x, spot.y - drawn.y) + spot.reach);
    const inside = group === chosen && Math.hypot(x - drawn.x, y - drawn.y) < reach + 16;
    if ((near < 18 || inside) && near < Infinity && (best === undefined || near < best.d)) best = { entity: selected, group, path: at.inner, holds: false, chain: at.chain, d: near };
  }
  return best;
}
/** A group's paths where they show: its own line and each nested one's, a point every few px, about its middle. */
function pathsOnScreen(group: string, chosen: readonly string[]): { x: number; y: number; paths: { inner: readonly string[]; chain: readonly number[]; points: GuidePoint[] }[] } | undefined {
  const live = world.entities[selected]!;
  const root = liveRoot(live, group);
  const place = root === undefined ? undefined : placeOf(live, group, root);
  if (root === undefined || place === undefined) return undefined;
  const guide = guidesIn(root, chosen);
  // One copy of a nested path by itself is the middle of what shows.
  const own = aloneView?.chain === undefined ? undefined : guide.paths.find((p) => p.inner.length === chosen.length);
  const middle = own === undefined ? place : place.at(own.frame);
  // Filled in between: a layout's corners may be far apart.
  const along = (lines: readonly GuidePoint[][]) => lines.flatMap((line) => line.flatMap((p, k) => {
    const next = line[k + 1];
    const n = next === undefined ? 1 : Math.max(1, Math.ceil(Math.hypot(next.x - p.x, next.y - p.y) / 8));
    return Array.from({ length: n }, (_, i) => place.at(next === undefined ? p : { x: p.x + ((next.x - p.x) * i) / n, y: p.y + ((next.y - p.y) * i) / n }));
  }));
  return { x: middle.x, y: middle.y, paths: [{ inner: [], chain: [], points: [...along(guide.lines), ...guide.centres.map(place.at), ...guide.slots.map(place.at), ...guide.rooms.flatMap((r) => r.corners).map(place.at)] }, ...guide.paths.map((p) => ({ inner: p.inner, chain: p.chain, points: along(p.lines) }))] };
}
/** Which copy of the chosen nested path was touched: the one its turn handle is on. */
let touchedChain: readonly number[] = [];
/** Where the chosen group was last played in Edit, from its entity's middle: what "near" reaches from (`drawGuides`). */
let playedAt = { x: 0, y: 0 };
let playedGroup = "";
/** Play the chosen group at `place` through the input its section shows; returns what lets go, or undefined if no hand gives that input. */
function pressGroup(place: { x: number; y: number }): (() => void) | undefined {
  const input = focusBar?.hearing;
  if (input === undefined || !GESTURES.includes(input)) return undefined;
  playedAt = place;
  const entity = selected;
  // Not an act: a loop never records what is tried in Edit.
  hand.set(entity, input, "edit", true, 1, place);
  guidesShown = "";
  needsDraw = true;
  return () => hand.set(entity, input, "edit", false);
}
/** A touch at (x, y) on the page on the chosen group, where it says who answers or its looks follow the touch: it plays there. What lets go, or undefined if it is not one. */
function playTouched(clientX: number, clientY: number): (() => void) | undefined {
  const focus = focusBar?.focus;
  const input = focusBar?.hearing;
  // In its list, a touch chooses between the layout and what it holds.
  if (focus?.at !== "group" || input === undefined || focusBar?.viewing !== true) return undefined;
  const root = world.entities[selected]!.definition.arrangements?.[focus.group];
  const follows = followsTouch(world.entities[selected]!) && Object.values(root?.gives ?? {}).some((given) => typeof given === "object" && given.along === "touch");
  if (root?.reach?.[input] === undefined && !follows) return undefined;
  const hit = touchedAt(clientX, clientY);
  if (hit?.entity !== selected || hit.group !== focus.group) return undefined;
  const box = sceneView.getBoundingClientRect();
  const middle = onScreen()({ x: 0, y: 0 });
  const scale = viewScale();
  return pressGroup({ x: (clientX - box.left - middle.x) / scale, y: (clientY - box.top - middle.y) / scale });
}
/** A level up; from an effect, or an entity shown by itself, up to the scene. */
function stepOut(bar: FocusBar): void {
  if (bar.section === undefined && (bar.focus.at === "effect" || (bar.focus.at === "none" && aloneView !== undefined))) bar.home();
  else bar.out();
}
/** Two taps on nothing. */
const doubled = createDoubles();
/** A touch at (x, y) on the page chooses, a level at a time: into what it lands on, or, outside, back out. */
function chooseAt(clientX: number, clientY: number): void {
  // The Pan tool moves the view; nothing is chosen with it.
  if (panning || listening()) return;
  if (focusBar === undefined) return;
  const hit = touchedAt(clientX, clientY);
  if (hit === undefined && focusBar.ticking) return;
  // Outside everything: the row in the band is let go of first, then a level up.
  if (hit === undefined) {
    // Twice, and the view is as it was before it was moved; where it was not, out again.
    const twice = doubled.landed("", clientX, clientY, performance.now() / 1000);
    doubled.lifted(clientX, clientY);
    if (twice && (viewZoom !== 1 || viewPan.x !== 0 || viewPan.y !== 0)) return viewReset();
    // Out of the component editor is Done's to go, not a touch beside what is edited.
    if (!focusBar.deselect() && (isolated === undefined || aloneNow?.id !== isolated.id)) stepOut(focusBar);
    return;
  }
  chooseTouched(hit);
  // Its values are what comes next: where they are a tab, that one.
  showSide("chosen");
}
function chooseTouched(hit: Touched): void {
  if (focusBar === undefined) return;
  // Several being chosen in the drawer: it goes in or out of them.
  if (focusBar.ticking) return void focusBar.also(hit.entity, hit.group === undefined ? undefined : [hit.group, ...hit.path ?? []], hit.component);
  // A held shape's group open: a copy touched goes in or out of it.
  if (hit.entity === selected && hit.component !== undefined && focusBar.touched(hit.component)) return;
  if (hit.entity !== selected) select(hit.entity);
  if (hit.component !== undefined) focusBar.touched(hit.component);
  if (hit.group === undefined) {
    const at = focusBar.focus;
    const components = world.entities[selected]!.definition.components ?? {};
    // In a group (ui/layer-edits.ts, `apart`), a level at a time: the group first, then down toward what was touched.
    const down: string[] = [hit.component!];
    for (let up = components[hit.component!]?.parent; up !== undefined; up = components[up]?.parent) if (components[up]!.kind === "pivot" && components[up]!.made === undefined) down.unshift(up);
    const here = at.at === "part" ? down.indexOf(at.component) : -1;
    const next = down[Math.min(here + 1, down.length - 1)]!;
    // One that holds others and is no group in the data: touched there again, it is its own shape that is gone into.
    const again = at.at === "part" && at.component === next && components[next]!.kind !== "pivot" && Object.values(components).some((use) => use.parent === next);
    return focusBar.set({ at: "part", component: next, ...(again ? { own: true as const } : {}) });
  }
  const was = touchedChain;
  touchedChain = hit.chain ?? [];
  const focus = focusBar.focus;
  // From one copy by itself, as from what it is a copy of.
  const from: Focus = focus.at === "part" && world.entities[selected]!.definition.components?.[focus.component]?.made === hit.group && hit.holds === true && hit.path !== undefined
    ? { at: "held", group: hit.group, inner: hit.path.slice(0, -1), key: hit.path.at(-1)! } : focus;
  const next = steppedInto(from, hit.group, hit.path ?? [], hit.holds === true);
  // In a layout's list, a component touched is lit there; touched again, gone into; another copy of it is shown instead.
  if (focusBar.choose(next) || (focusBar.lit(next) && touchedChain.join() !== was.join())) return void (needsDraw = true);
  focusBar.set(next);
}

/** The colour of a motion's chip and tag: one that remembers as its event, any other by its place in the library, one of the person's own as what it was made from. */
const EXPRESSION_COLOURS = ["#7fd3ff", "#b08cff", "#ffc46b", "#ff8c9a", "#6bdfb0", "#ff9f5a", "#7fb0ff", "#ff7a6b", "#c9e265", "#e58cff", "#5fd0c5", "#a8b0c8"];
const expressionColour = (behaviour: string): string => MEMORY_COLOURS[remembers(behaviour)!] ?? (kindOf(behaviour) === "state" ? STATE_COLOUR : undefined) ?? EXPRESSION_COLOURS[Math.max(0, MOTIONS.indexOf(kindOf(behaviour))) % EXPRESSION_COLOURS.length]!;
/** What a motion is called, and what a link made of it is named. */
const expressionLabel = (behaviour: string): string => LIBRARY.expressions?.[behaviour]?.label ?? behaviour;
/** The sound's word a link hears: its first beat, else its first hold, else a level. */
function soundWord(words: readonly string[]): { word: string; shape: NonNullable<ReturnType<typeof wordOf>>["shape"] } | undefined {
  const shaped = words.map((word) => ({ word, shape: wordOf(word)?.shape })).filter((w): w is { word: string; shape: NonNullable<typeof w.shape> } => w.shape !== undefined);
  return shaped.find((w) => w.shape === "moment") ?? shaped.find((w) => w.shape === "span") ?? shaped[0];
}
function trayChips(): TrayChip[] {
  const chips: TrayChip[] = [];
  const live = world.entities[selected]!;
  for (const [rack, use] of Object.entries(live.definition.racks ?? {})) {
    if (!isBehaviour(use) || !live.racks.includes(rack)) continue;
    chips.push({ key: `here:${rack}`, label: rack, icon: expressionIcon(use.behaviour), colour: expressionColour(use.behaviour), title: `${rack}, already on ${labelOf(selected)}: share it`, driver: { kind: "shared", rack }, group: "here" });
  }
  for (const [key, { definition, takes }] of Object.entries(ownExpressions())) {
    chips.push({ key: `own:${key}`, label: definition.label!, icon: expressionIcon(key), colour: expressionColour(key), title: definition.about, driver: { kind: "motion", motion: key, takes }, group: "own" });
  }
  for (const motion of MOTIONS) {
    const expression = LIBRARY.expressions?.[motion];
    if (expression === undefined) continue;
    chips.push({ key: `motion:${motion}`, label: expressionLabel(motion), icon: expressionIcon(motion), colour: expressionColour(motion), title: expression.about, driver: { kind: "motion", motion, ...(looksBack(motion) ? { within: history_?.within(remembers(motion)!) } : {}) }, group: "motion" });
  }
  for (const input of inputNames()) {
    if (isLanding(input)) continue;
    const word = wordOf(input)!;
    chips.push({ key: `input:${input}`, label: word.label, icon: shapeIcon(word.shape), colour: SHAPE_COLOURS[word.shape], title: `${input}: ${word.meaning}`, driver: { kind: "input", input, shape: word.shape }, group: "input" });
  }
  for (const name of formulaValues()) {
    const input = formulaRef(name);
    chips.push({ key: `input:${input}`, label: name, icon: "expression", colour: SHAPE_COLOURS.level, title: name, driver: { kind: "input", input, shape: "level" }, group: "formula" });
  }
  for (const { name } of playedVoicesOf(live.definition)) for (const gives of Object.keys(VOICE_GIVES) as VoiceGives[]) {
    const input = voiceInput(name, gives);
    chips.push({ key: `voice:${input}`, label: soundInputLabel(input), icon: "voice", colour: "#ff8c9a", title: soundInputLabel(input), driver: { kind: "sound", input, shape: VOICE_GIVES[gives] }, group: "sound" });
  }
  for (const sound of soundsOffered()) {
    const heard = soundWord(sound.words);
    if (heard === undefined) continue;
    chips.push({ key: `sound:${sound.id}`, label: sound.name, icon: "sound", colour: "#ff8c9a", title: `${sound.name}: its ${wordOf(heard.word)?.label ?? heard.word}, this sound's alone`, driver: { kind: "sound", input: soundInput(sound.id, heard.word), shape: heard.shape }, group: "sound" });
  }
  // The chips linked last first, then the entity's own motions, then the rest.
  return byRecent(chips, recentNow()).map((chip) => (chip.used ? { ...chip, group: "used" as const } : chip));
}
/** The entity whose motion a shared chip names: the one selected when it was armed. */
let armedFrom = "";
/** What a new behaviour from `armed` is called. */
function rackName(armed: Armed): string {
  const driver = armed.driver;
  if (driver.kind === "motion") {
    const base = expressionLabel(driver.motion);
    return driver.by === undefined || !Object.values(useOf(driver, {})?.in ?? {}).includes(driver.by) ? base : `${base} by ${wordOf(driver.by)?.label ?? driver.by}`;
  }
  if (driver.kind === "input" || driver.kind === "sound") {
    const label = expressionLabel(useOf(driver, {})!.behaviour);
    return driver.shape === "moment" || driver.shape === "span" ? `${armed.chip.label} ${label}` : `${label} ${armed.chip.label}`;
  }
  return armed.chip.label;
}
/** What the editor calls a component (`partLabel`): a group's path by its group ("ring"), the rest by name. */
const groupLabel = (live: LiveEntity, component: string): string => partLabel(live.definition, component);
/** What the editor calls a property: its component and its kind's label for it ("disc size"). */
function propertyLabel(live: LiveEntity, property: string): string {
  for (const page of knobPages(live, LIBRARY, true)) for (const knob of page.knobs) if ((knob.channels ?? [knob.property]).includes(property)) return `${groupLabel(live, page.component)} ${knob.label}`;
  return property;
}
/** One property of `live` as a knob by itself: a colour's hue alone, not the colour. */
function knobOf(live: LiveEntity, property: string): Knob | undefined {
  const dot = property.indexOf(".");
  const component = property.slice(0, dot);
  if (live.definition.effects?.[component] !== undefined) return effectKnobs(live.definition, LIBRARY).find((knob) => knob.property === property);
  const use = live.definition.components?.[component];
  const spec = use === undefined ? undefined : componentProperties(use, LIBRARY)[property.slice(dot + 1)];
  if (use === undefined || spec === undefined) return undefined;
  return {
    property, component, label: propertyName(property.slice(dot + 1), spec, componentKind(use, LIBRARY).colourLabels ?? {}), type: spec.type, rest: spec.rest,
    ...(spec.range === undefined ? {} : { min: spec.range.min, max: spec.range.max }), ...(spec.wraps === true ? { wraps: true } : {}),
  };
}
/** The whole colour `property` is a channel of, if it is one. */
const colourOf = (live: LiveEntity, property: string): Knob | undefined => knobPages(live, LIBRARY).flatMap((page) => page.knobs).find((knob) => knob.channels?.includes(property) === true);
/** The motion a driver plays, by name; undefined where nothing can play it. */
function motionOf(live: LiveEntity, driver: Driver): string | undefined {
  if (driver.kind !== "shared") return useOf(driver, markWords())?.behaviour;
  const use = live.definition.racks?.[driver.rack];
  return use !== undefined && isBehaviour(use) ? use.behaviour : undefined;
}
/** Whether `driver` has something to do on `property`: a tint, on the colour it is part of. */
function reaches(live: LiveEntity, driver: Driver, property: string): boolean {
  const motion = motionOf(live, driver);
  const knob = knobOf(live, property);
  if (motion === undefined || knob === undefined) return false;
  const on = kindOf(motion) === "tint" ? colourOf(live, property) : knob;
  if (on === undefined || !suits(motion, on)) return false;
  return driver.kind !== "shared" || !linksOn(live.definition, live.racks, on).some((tag) => tag.rack === driver.rack);
}
/** The chosen entity's properties that move, to move `property` by. */
function valueChips(property: string): TrayChip[] {
  const live = world.entities[selected]!;
  const knobs = knobPages(live, LIBRARY, true).flatMap((page) => page.knobs);
  return valuesFor(live.definition, live.racks, knobs, property).map(({ knob, driver }) => {
    const label = propertyLabel(live, knob.property);
    return { key: `value:${knob.property}`, label, icon: propertyIcon(knob.property), colour: expressionColour("follows"), title: label, driver, group: "here" };
  });
}
/** Links as a row shows and makes them (ui/link-rows.ts), for the chosen entity. */
const rowLinks: RowLinks = {
  has: (property) => knobOf(world.entities[selected]!, property) !== undefined,
  tags: (property) => {
    const live = world.entities[selected]!;
    const knob = knobOf(live, property);
    if (knob === undefined) return [];
    // What the state open says is the value shown, not a link on it (ui/state-lens.ts).
    const said = holding?.entity !== selected ? [] : [holding.outer, holding.inner].flatMap((id) => (id === undefined ? [] : movedByState(live.definition, holding!.on, id).map(([rack]) => rack)));
    return linksOn(live.definition, live.racks, knob).filter(({ rack }) => !said.includes(rack)).map(({ rack, use, amount, mixes, ago }) => ({
      key: rack, label: rack, icon: expressionIcon(use.behaviour), colour: expressionColour(use.behaviour), amount, mixes, ago, inputs: playedInputs(rack), over: overTime(use, knob, mixes), span: amountSpan(knob, amount), most: amountMost(knob),
      ...(wiresAt(use, { to: knob.channels ?? [knob.property, ...(colourOf(live, property)?.channels ?? [])] }).length === 0 ? {} : { now: () => world.entities[selected]?.state.nodes[`${amountNode(rack, property)}.now`]?.output }),
    }));
  },
  others: (property) => {
    const live = world.entities[selected]!;
    const own = new Set(knobOf(live, property) === undefined ? [] : linksOn(live.definition, live.racks, knobOf(live, property)!).map((tag) => tag.rack));
    const { links } = live.entity.patch;
    const names = links.flatMap((link, k) => (link.to !== property ? [] : [live.entity.linkRacks?.[k] ?? (typeof link.from !== "string" ? "set" : link.from.startsWith("~") ? "motion" : link.from.split(/[./]/)[0]!)]));
    return [...new Set(names)].filter((name) => !own.has(name));
  },
  motions: (property) => {
    const live = world.entities[selected]!;
    const chips = trayChips();
    const here = chips.filter(({ driver }) => driver.kind === "shared");
    return [...here, ...valueChips(property), ...chips.filter(({ driver }) => driver.kind === "motion")].filter(({ driver }) => reaches(live, driver, property));
  },
  armed: (property) => {
    const armed = tray?.current;
    return armed !== undefined && reaches(world.entities[selected]!, armed.driver, property) ? armed.chip.colour : undefined;
  },
  link: (property, key) => {
    const chip = key === undefined ? undefined : [...trayChips(), ...valueChips(property)].find((c) => c.key === key);
    const armed = chip === undefined ? tray?.current : { chip, driver: chip.driver, label: chip.label };
    return linkTo(selected, [{ component: property.slice(0, property.indexOf(".")), property, alone: true }], armed, selected);
  },
  setAmount: (property, rack, amount) => {
    const live = world.entities[selected]!;
    const knob = linkedKnob(live, property, rack);
    if (knob === undefined) return undefined;
    return tryRebuild(selected, { definition: withAmount(live.definition, rack, knob, amount) });
  },
  unlink: (property, rack) => {
    const live = world.entities[selected]!;
    const knob = linkedKnob(live, property, rack);
    if (knob === undefined) return undefined;
    const left = unlink(live.definition, live.racks, rack, knob);
    return tryRebuild(selected, { definition: left.definition, racks: [...left.racks] });
  },
  setAgo: (property, rack, seconds) => {
    const live = world.entities[selected]!;
    const knob = linkedKnob(live, property, rack);
    if (knob === undefined) return undefined;
    // Two that follow each other go round for ever unless one looks back.
    return tryRebuild(selected, { definition: withAgo(live.definition, rack, knob, seconds) })?.replace(/^.*part of a loop.*$/s, "they move each other");
  },
  playBy: (rack, port, by) => playedAnew(rack, port, by === "" ? undefined : by),
  open: (rack) => openMotion(selected, rack),
  plays: (rack) => {
    const armed = tray?.current;
    return armed === undefined || playableOn(armed.driver, rack) === undefined ? undefined : armed.chip.colour;
  },
  play: (rack) => {
    const armed = tray?.current;
    const port = armed === undefined ? undefined : playableOn(armed.driver, rack);
    return port === undefined ? undefined : playControl(rack, port, armed!);
  },
  get amounts() {
    return propertyAmounts;
  },
};
/** What changes the amount of each link on a property. */
const propertyAmounts = amountsLinked((key) => {
  const found = amountOf(key);
  const live = world.entities[selected]!;
  const knob = found === undefined ? undefined : linkedKnob(live, found.property, found.tag);
  const tag = knob === undefined ? undefined : linksOn(live.definition, live.racks, knob).find((t) => t.rack === found!.tag);
  return tag === undefined ? undefined : { rack: tag.rack, at: { to: knob!.channels ?? [knob!.property] }, amount: tag.amount, span: tag.mixes ? 1 : amountSpan(knob!, tag.amount), mixes: tag.mixes };
}, (key) => focusBar?.linked(amountOf(key)!.property));
/** The same for the focus bar's rows, each with the tray under it once its link is pressed. */
const barLinks: RowLinks = { ...rowLinks, strip: (key) => tray!.under(key), amounts: { ...propertyAmounts, strip: (key) => tray!.under(key) } };
/** What of `use`'s says a copy on another entity keeps: those of the scene's inputs, as the entity's motions stay with it. */
function copiedAdds(use: BehaviourUse): { adds?: BehaviourUse["adds"] } {
  const adds = Object.fromEntries(Object.entries(use.adds ?? {}).map(([port, list]) => [port, list.filter((add) => !add.from.includes(".")).map(({ by: _, ...add }) => add)]).filter(([, list]) => list!.length > 0));
  return Object.keys(adds).length === 0 ? {} : { adds };
}
/** The motion `rack` of the chosen entity. */
function motionAt(rack: string): BehaviourUse | undefined {
  const use = world.entities[selected]!.definition.racks?.[rack];
  return use !== undefined && isBehaviour(use) ? use : undefined;
}
/** Whether `driver` can change the control `port` of `rack`: a beat what is struck, all else what is not, and nothing twice. */
function changes(driver: Driver, rack: string, port: string): boolean {
  const live = world.entities[selected]!;
  const use = motionAt(rack);
  const control = use === undefined ? undefined : controlsOf(use, LIBRARY).find((c) => c.port === port);
  if (use === undefined || control === undefined || driver.kind === "copy") return false;
  const on = fedBy(use, port);
  if (driver.kind === "input" || driver.kind === "sound") return (control.shape !== "moment" || driver.shape === "moment") && !on.some((add) => add.from === driver.input);
  const motion = motionOf(live, driver);
  if (control.shape === "moment" || motion === undefined || !changesControls(motion)) return false;
  return driver.kind !== "shared" || !on.some((add) => rackOf(live.definition, add.from) === driver.rack);
}
/** The control `driver` plays the motion `rack` on, if it can: a touch shoves a drive, a hold pushes it. */
function playableOn(driver: Driver, rack: string): string | undefined {
  const use = motionAt(rack);
  if (use === undefined || (driver.kind === "shared" && driver.rack === rack)) return undefined;
  const shape = driver.kind === "input" || driver.kind === "sound" ? driver.shape : "level";
  const port = playPort(use.behaviour, shape, LIBRARY) ?? playPort(use.behaviour, "level", LIBRARY);
  return port !== undefined && changes(driver, rack, port) ? port : undefined;
}
/**
 * `armed` as something to be an amount of, for a control or an amount of the
 * motion `use`: an input as it is where `direct`, one of the motions here, or
 * a new one that moves nothing itself. A message if it cannot be.
 */
function sourceOf(armed: Armed, use: BehaviourUse, direct: boolean): { readonly from: string; readonly definition: EntityDefinition; readonly racks: string[] } | string {
  const { definition, racks } = world.entities[selected]!;
  const driver = armed.driver;
  if (direct && (driver.kind === "input" || driver.kind === "sound")) return { from: driver.input, definition, racks: [...racks] };
  if (driver.kind === "shared") return { from: givesOf(driver.rack, motionAt(driver.rack)!.behaviour, LIBRARY), definition, racks: [...racks] };
  const played = useOf(driver, markWords());
  if (played === undefined) return `${armed.label} needs a tap or a hold to play it, and the scene has none`;
  const name = freshRack(definition, rackName(armed));
  return { from: givesOf(name, played.behaviour, LIBRARY), definition: { ...definition, racks: { ...definition.racks, [name]: { ...played, on: use.on, moves: [] } } }, racks: [...racks, name] };
}
/** The motion `rack` as `next`, with what `source` brought: the edit that links it, and the tray put down. A message if refused. */
function keepSource(rack: string, next: BehaviourUse, source: { readonly definition: EntityDefinition; readonly racks: string[] }, armed: Armed): string | undefined {
  const refused = tryRebuild(selected, { definition: { ...source.definition, racks: { ...source.definition.racks, [rack]: next } }, racks: source.racks });
  if (refused !== undefined) return refused;
  if (armed.chip.group !== "here") used(armed.chip.key);
  controlPicked = undefined;
  tray!.disarm();
  showPanels();
  return undefined;
}
/** `armed` made to change the control `port` of `rack`. A message if refused. */
function playControl(rack: string, port: string, armed: Armed): string | undefined {
  const use = motionAt(rack);
  const control = use === undefined ? undefined : controlsOf(use, LIBRARY).find((c) => c.port === port);
  if (use === undefined || control === undefined) return undefined;
  const { driver } = armed;
  const direct = (driver.kind === "input" || driver.kind === "sound") && (control.shape === "moment") === (driver.shape === "moment");
  const source = sourceOf(armed, use, direct);
  if (typeof source === "string") return source;
  // Played by nothing yet, and with no value of its own, it is played by the input itself.
  const next = direct && control.range === undefined && control.value === 0 && fedBy(use, port).length === 0
    ? { ...use, in: { ...use.in, [port]: source.from } }
    : addsTo(use, port, source.from, controlAmount(control));
  return keepSource(rack, next, source, armed);
}
/** What plays or changes something, by its reference, as a row shows it. */
function sourceTag(from: string): RowMotion {
  const live = world.entities[selected]!;
  const by = rackOf(live.definition, from);
  const chip = by !== undefined ? undefined : trayChips().find(({ driver }) => (driver.kind === "input" || driver.kind === "sound") && driver.input === from);
  const behaviour = by === undefined ? undefined : motionAt(by)?.behaviour;
  return {
    key: from, label: by ?? chip?.label ?? wordOf(from)?.label ?? propertyLabel(live, from),
    icon: behaviour !== undefined ? expressionIcon(behaviour) : chip?.icon ?? "param",
    colour: behaviour === undefined ? chip?.colour ?? "#b08cff" : expressionColour(behaviour),
  };
}
/** What the motion `use` does to `knob` over time, on an example of what plays it (ui/over-time.ts); a state's is its own diagram. */
function overTime(use: BehaviourUse, knob: Knob, mixes: boolean): RowTag["over"] {
  const live = world.entities[selected]!;
  const expression = LIBRARY.expressions?.[use.behaviour];
  if (expression === undefined || isState(use)) return undefined;
  const move = use.moves.find(({ to }) => to === knob.property || knob.channels?.includes(to) === true);
  const dot = knob.property.indexOf(".");
  const on = live.definition.components?.[knob.property.slice(0, dot)];
  const spec = on === undefined ? undefined : componentProperties(on, LIBRARY)[knob.property.slice(dot + 1)];
  return {
    run: () => runOver(use, move?.from ?? Object.keys(expression.outputs)[0]!, LIBRARY, (from) => (rackOf(live.definition, from) !== undefined ? "motion" : heardShape(from) ?? "level")),
    // Mixed, it is how much of the other colour it has.
    moved: mixes ? { rest: 0, min: 0, max: 1, unit: "" } : { rest: knob.rest, ...(knobGoesRound(knob) || knob.min === undefined ? {} : { min: knob.min }), ...(knobGoesRound(knob) || knob.max === undefined ? {} : { max: knob.max }), unit: spec === undefined ? "" : unitOf(spec) },
    called: sourceTag,
  };
}
/** What plays each input of the chosen entity's motion `rack`, and what could: the scene's inputs and sounds, and for what is no beat the motions here. */
function playedInputs(rack: string): RowInput[] {
  const use = motionAt(rack);
  if (use === undefined || isState(use)) return [];
  const takes = ownExpressions()[use.behaviour]?.takes;
  const ports = playPorts(use.behaviour, takes);
  return controlsOf(use, LIBRARY).filter(({ port }) => ports.includes(port)).map(({ port, label, shape }) => {
    const by = fedBy(use, port);
    const { in: alone } = playedOnly(use, port, undefined, takes);
    const goes = (alone?.[port] ?? controlsOf({ ...use, in: {} }, LIBRARY).find((c) => c.port === port)!.value) !== 0;
    const nothing: RowMotion = { key: "", label: goes ? "itself" : "nothing", icon: goes ? "loop" : "x", colour: "#8a8fb0" };
    return {
      port, label: ports.length === 1 ? "played by" : label,
      by: by.length === 0 ? [nothing] : by.map(({ from }) => sourceTag(from)),
      choices: () => {
        // What a person does first, then all else in its order.
        const could = [...Object.values(EVENT_INPUTS).filter((input) => canPlay(shape, wordOf(input)?.shape ?? "level") && inputNames().includes(input)), ...trayChips().flatMap(({ driver }): string[] => {
          if (driver.kind === "input" || driver.kind === "sound") return canPlay(shape, driver.shape) ? [driver.input] : [];
          if (driver.kind !== "shared" || driver.rack === rack || shape === "moment") return [];
          const { behaviour } = motionAt(driver.rack)!;
          return changesControls(behaviour) ? [givesOf(driver.rack, behaviour, LIBRARY)] : [];
        })];
        // What plays it now is there to be seen, whatever it is; nothing, only where it still goes.
        const all = [...new Set([...by.map(({ from }) => from).filter((from) => !could.includes(from)), ...could])];
        return [...(goes || ports.length > 1 || by.length === 0 ? [nothing] : []), ...all.map(sourceTag)];
      },
    };
  });
}
/** `by` alone made to play the input `port` of `rack`. One called after what played it, by nobody, is called what it is. A message if refused. */
function playedAnew(rack: string, port: string, by: string | undefined): string | undefined {
  const live = world.entities[selected]!;
  const was = motionAt(rack);
  if (was === undefined) return undefined;
  const use = playedOnly(was, port, by, ownExpressions()[was.behaviour]?.takes);
  const left = tidied(live.definition, { ...live.definition, racks: { ...live.definition.racks, [rack]: use } }, live.racks);
  const plain = expressionLabel(was.behaviour);
  const after = isNamed(rack, was, LIBRARY) || rack.replace(/ \d+$/, "") === plain ? left : renamed(left.definition, left.racks, rack, freshRack(left.definition, plain));
  if (typeof after === "string") return after;
  return tryRebuild(selected, { definition: after.definition, racks: [...after.racks] })?.replace(/^.*part of a loop.*$/s, "they play each other");
}
/** The settings of the motion a reference is an output of. */
function openSource(from: string): void {
  const by = rackOf(world.entities[selected]!.definition, from);
  if (by !== undefined) openMotion(selected, by);
}
/** A change to the chosen entity's motion `rack`, with nothing left of what it no longer hears. A message if refused. */
function editMotion(rack: string, change: (use: BehaviourUse) => BehaviourUse): string | undefined {
  const live = world.entities[selected]!;
  const use = motionAt(rack);
  if (use === undefined) return undefined;
  const left = tidied(live.definition, { ...live.definition, racks: { ...live.definition.racks, [rack]: change(use) } }, live.racks);
  return tryRebuild(selected, { definition: left.definition, racks: [...left.racks] });
}
/** The amount of a link, wherever its row is: the motion it is a link of, which link, and how much it is. */
interface AmountAt {
  readonly rack: string;
  readonly at: LinkAt;
  readonly amount: number;
  readonly span: number;
  readonly mixes: boolean;
}
/** What changes each amount, as a property's row links it: `find` says which amount a key is of. */
function amountsLinked(find: (key: string) => AmountAt | undefined, linked: (key: string) => void = () => {}): RowLinks {
  const wiresOn = (key: string): readonly BehaviourWire[] => {
    const found = find(key);
    const use = found === undefined ? undefined : motionAt(found.rack);
    return found === undefined || use === undefined ? [] : wiresAt(use, found.at);
  };
  /** What goes round for ever, or is in degrees, is no amount. */
  const suited = (key: string, driver: Driver): boolean => {
    if (driver.kind === "copy" || find(key) === undefined) return false;
    const live = world.entities[selected]!;
    const on = wiresOn(key);
    if (driver.kind === "input" || driver.kind === "sound") return !on.some((wire) => wire.from === driver.input);
    const motion = motionOf(live, driver);
    return motion !== undefined && changesControls(motion) && (driver.kind !== "shared" || !on.some((wire) => rackOf(live.definition, wire.from) === driver.rack));
  };
  const edit = (key: string, change: (wires: readonly BehaviourWire[]) => readonly BehaviourWire[]) => {
    const found = find(key);
    return found === undefined ? undefined : editMotion(found.rack, (use) => withWires(use, found.at, change(wiresAt(use, found.at)), LIBRARY));
  };
  return {
    has: (key) => find(key) !== undefined,
    tags: (key) => {
      const span = find(key)?.span ?? 1;
      return wiresOn(key).map(({ from, amount }) => ({ ...sourceTag(from), amount, mixes: false, span: Math.max(span, Math.abs(amount) * 1.5) }));
    },
    others: () => [],
    motions: (key) => trayChips().filter(({ driver }) => suited(key, driver)),
    armed: (key) => {
      const armed = tray?.current;
      return armed !== undefined && suited(key, armed.driver) ? armed.chip.colour : undefined;
    },
    link: (key, chosen) => {
      const chip = chosen === undefined ? undefined : trayChips().find((c) => c.key === chosen);
      const armed = chip === undefined ? tray?.current : { chip, driver: chip.driver, label: chip.label };
      const found = find(key);
      const use = found === undefined ? undefined : motionAt(found.rack);
      if (armed === undefined || found === undefined || use === undefined) return undefined;
      const { driver } = armed;
      // As on a property: a beat pulses and a hold swells, so the amount never jumps; a level is followed as it is.
      const source = sourceOf(armed, use, (driver.kind === "input" || driver.kind === "sound") && driver.shape !== "moment" && driver.shape !== "span");
      if (typeof source === "string") return source;
      const wires = [...wiresAt(use, found.at), { from: source.from, amount: wireAmount(found.amount, found.span, found.mixes) }];
      const refused = keepSource(found.rack, withWires(use, found.at, wires, LIBRARY), source, armed);
      if (refused === undefined) linked(key);
      return refused;
    },
    setAmount: (key, from, amount) => edit(key, (wires) => wires.map((wire) => (wire.from === from ? { ...wire, amount } : wire))),
    unlink: (key, from) => edit(key, (wires) => wires.filter((wire) => wire.from !== from)),
    open: openSource,
  };
}
/** Which control's motions are open in a motion's card. */
let controlPicked: string | undefined;
/** Which row's motions are open in one part of the panel: a motion's card, or the values (""). */
const pickingIn = (part: string): Picking => {
  const start = `${selected}/${part}/`;
  return {
    get property() {
      return controlPicked?.startsWith(start) === true ? controlPicked.slice(start.length) : undefined;
    },
    set: (key) => {
      controlPicked = key === undefined ? undefined : start + key;
      showPanels();
    },
  };
};
/** What plays each control of the chosen entity's motion `rack`, as a property's row links it (ui/link-rows.ts); a tag is what plays it, by its reference. */
function controlsLinked(rack: string): { links: RowLinks; picking: Picking } {
  const edit = (change: (use: BehaviourUse) => BehaviourUse) => editMotion(rack, change);
  return {
    picking: pickingIn(rack),
    links: {
      has: () => true,
      tags: (port) => {
        const live = world.entities[selected]!;
        const use = motionAt(rack);
        const control = use === undefined ? undefined : controlsOf(use, LIBRARY).find((c) => c.port === port);
        if (use === undefined || control === undefined) return [];
        return fedBy(use, port).map(({ from, amount, by }, i) => ({
          ...sourceTag(from), amount, mixes: false, span: controlSpan(control, amount),
          ...(by === undefined ? {} : { now: () => world.entities[selected]?.state.nodes[`${rack}+${port}.amount${i}.sum${by.length - 1}`]?.output }),
        }));
      },
      others: () => [],
      motions: (port) => trayChips().filter(({ driver }) => changes(driver, rack, port)),
      armed: (port) => {
        const armed = tray?.current;
        return armed !== undefined && changes(armed.driver, rack, port) ? armed.chip.colour : undefined;
      },
      link: (port, chosen) => {
        const chip = chosen === undefined ? undefined : trayChips().find((c) => c.key === chosen);
        const armed = chip === undefined ? tray?.current : { chip, driver: chip.driver, label: chip.label };
        return armed === undefined ? undefined : playControl(rack, port, armed);
      },
      setAmount: (port, from, amount) => edit((use) => setAdd(use, port, from, amount, LIBRARY)),
      unlink: (port, from) => edit((use) => cutFrom(use, port, from, LIBRARY)),
      open: openSource,
      amounts: amountsLinked((key) => {
        const found = amountOf(key);
        const use = motionAt(rack);
        const control = found === undefined || use === undefined ? undefined : controlsOf(use, LIBRARY).find((c) => c.port === found.property);
        // A beat is there or not: how hard is not a thing to change.
        const add = control === undefined || control.shape === "moment" ? undefined : fedBy(use!, control.port).find((a) => a.from === found!.tag);
        return add === undefined ? undefined : { rack, at: { port: control!.port, from: add.from }, amount: add.amount, span: controlSpan(control!, add.amount), mixes: false };
      }),
    },
  };
}
/** What `rack`'s link on `property` is an amount of: for a colour mixed, all of it. */
function linkedKnob(live: LiveEntity, property: string, rack: string): Knob | undefined {
  const knob = knobOf(live, property);
  const mixes = knob !== undefined && linksOn(live.definition, live.racks, knob).some((tag) => tag.rack === rack && tag.mixes);
  return mixes ? colourOf(live, property) ?? knob : knob;
}
function tryRebuild(name: string, change: { definition?: EntityDefinition; racks?: string[] }): string | undefined {
  try {
    rebuild(name, change.definition === undefined ? change : { ...change, definition: roomed(change.definition, LIBRARY) });
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
/** A motion's own settings, a level of the bar under Motions (step 305). */
function openMotion(entity: string, rack: string): void {
  if (entity !== selected) select(entity);
  // Its card is with what it moves: on what is chosen, if it moves that; else on the whole entity.
  const scope = focusBar?.scope;
  if (scope !== undefined && !behavioursOn(world.entities[entity]!.definition, scope).some(([on]) => on === rack)) focusBar?.set({ at: "none" });
  focusBar?.showMotion(rack);
}
/** What a driver is linked to: one property, or a whole shape (no property: what the driver usually moves on it). */
interface LinkTarget {
  readonly component: string;
  readonly property?: string;
  /** That property by itself, a channel of a colour not the colour (a row of the focus bar). */
  readonly alone?: true;
}
/**
 * Link what is armed to `targets` of `entity`, each a property alone or a
 * whole shape (what the motion usually moves on it), all on one behaviour: one
 * pulse moves every lane armed (docs/mockups/lanes.html, 4). A whole group has
 * no usual property, so which one is asked first. A message if it cannot be.
 */
function linkTo(entity: string, targets: readonly LinkTarget[], armed: Armed | undefined = tray?.current, from: string = armedFrom): string | undefined {
  if (armed === undefined || targets.length === 0) return undefined;
  const component = targets[0]!.component;
  const live = world.entities[entity]!;
  let driver: Driver = armed.driver;
  if (driver.kind === "shared" && entity !== from) {
    // Entities share nothing but events: a motion touched onto another entity is copied.
    const use = world.entities[from]?.definition.racks?.[driver.rack];
    if (use === undefined || !isBehaviour(use)) return "that motion is gone";
    driver = { kind: "copy", use: { behaviour: use.behaviour, ...(use.in === undefined ? {} : { in: use.in }), ...(use.knobs === undefined ? {} : { knobs: use.knobs }), ...copiedAdds(use) } };
  }
  const defaults = markWords();
  const sharedUse = driver.kind === "shared" ? live.definition.racks?.[driver.rack] : undefined;
  const behaviour = sharedUse !== undefined && isBehaviour(sharedUse) ? sharedUse.behaviour : useOf(driver, defaults)?.behaviour;
  if (behaviour === undefined) return `${armed.label} needs a tap or a hold to play it, and the scene has none`;
  const knobs = knobPages(live, LIBRARY, true).flatMap((page) => page.knobs);
  const components = live.definition.components ?? {};
  const whole = targets.find((target) => target.property === undefined && components[target.component]?.kind === "path");
  if (whole !== undefined) {
    const own = knobs.filter((knob) => knob.component === whole.component);
    tray!.disarm();
    ask(`${armed.label} → ${groupLabel(live, whole.component)}`, own.map((knob) => ({
      label: knob.label,
      run: () => {
        if (world.entities[entity] === undefined) return;
        const refused = linkTo(entity, targets.map((target) => (target === whole ? { ...target, property: knob.property } : target)), armed, from);
        if (refused !== undefined) say(refused);
      },
    })));
    return undefined;
  }
  const chosen: Knob[] = [];
  for (const target of targets) {
    // A row asks for its own property: a hue alone; a tint, for the colour it is part of.
    const alone = target.alone === true && target.property !== undefined ? (kindOf(behaviour) === "tint" ? colourOf(live, target.property) : knobOf(live, target.property)) : undefined;
    const found = alone !== undefined ? [alone] : target.property !== undefined
      ? knobs.filter((knob) => (knob.channels ?? [knob.property]).includes(target.property!))
      : usualProperties(behaviour, target.component, components[target.component]?.kind ?? "", knobs, Object.entries(components).filter(([, use]) => use.parent === target.component).map(([name, use]) => ({ component: name, kind: use.kind })));
    for (const knob of found) if (!chosen.includes(knob)) chosen.push(knob);
  }
  const useless = chosen.find((knob) => !suits(behaviour, knob));
  if (useless !== undefined && targets.some((target) => target.property !== undefined)) return `${armed.label} cannot move ${useless.label}`;
  const made = link(live.definition, live.racks, driver, component, chosen, rackName(armed), defaults);
  if (made === undefined) return driver.kind === "shared" ? `${driver.rack} already moves that` : `${armed.label} has nothing to move on ${component}`;
  const before = { definition: live.definition, racks: [...live.racks] };
  try {
    rebuild(entity, { definition: roomed(made.definition, LIBRARY), racks: [...made.racks] });
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  if (armed.chip.group !== "here") used(armed.chip.key);
  tray!.disarm();
  const rack = made.rack;
  // Linked on its row, the row shows it: nothing more to say.
  if (targets[0]!.alone === true) {
    focusBar?.linked(targets[0]!.property!);
    return undefined;
  }
  say(`${rack} → ${made.moved.map((p) => propertyLabel(world.entities[entity]!, p)).join(", ")}`, [
    { label: "Undo", run: () => undo(entity, before) },
    {
      label: "Change",
      run: () => openMotion(entity, rack),
    },
  ]);
  return undefined;
}
/** What the next motion of a Motions view is to move, picked before it, and the view it was picked in. */
let motionAim: { readonly entity: string; readonly scope: string | undefined; readonly aim: MotionAim } | undefined;
/** The components a motion of `scope` can be put on: itself, or all that the entity holds by itself. */
const onOf = (live: LiveEntity, scope: string | undefined): readonly string[] =>
  scope !== undefined ? [scope] : knobPages(live, LIBRARY, true).map((page) => page.component).filter((component) => ((use) => use.parent === undefined && use.kind !== "voice")(live.definition.components![component]!));
/** What a motion of `scope` can be aimed at: each component with every value it has, its place first (`SECTIONS`). */
function aimsOf(live: LiveEntity, scope: string | undefined): MotionThing[] {
  const pages = knobPages(live, LIBRARY, true);
  return onOf(live, scope).flatMap((component) => {
    const use = live.definition.components?.[component];
    const page = pages.find((one) => one.component === component);
    if (use === undefined || page === undefined) return [];
    const specs = componentProperties(use, LIBRARY);
    const section = (knob: Knob) => SECTIONS.indexOf(specs[knob.property.slice(component.length + 1)]?.section ?? "shape");
    const values = [...page.knobs].sort((a, b) => section(a) - section(b)).map((knob) => ({ key: knob.property, label: knob.label, icon: valueIcon(knob.label) ?? propertyIcon(knob.property, knob.type) }));
    return [{ key: component, label: groupLabel(live, component), values }];
  });
}
/** What was picked in this view, less what is no longer there. */
function aimNow(entity: string, scope: string | undefined, things: readonly MotionThing[]): MotionAim {
  const aim = motionAim?.entity === entity && motionAim.scope === scope ? motionAim.aim : undefined;
  const thing = things.find(({ key }) => key === aim?.thing);
  return aim === undefined || thing === undefined ? { values: [] } : { thing: thing.key, values: aim.values.filter((value) => thing.values.some(({ key }) => key === value)) };
}
/** What `motion` would move of what is aimed at: the values picked, if it suits them all; with none picked, what it usually moves. */
function movedBy(live: LiveEntity, scope: string | undefined, motion: string, aim: MotionAim): Knob[] {
  const components = live.definition.components ?? {};
  const knobs = knobPages(live, LIBRARY, true).flatMap((page) => page.knobs);
  if (aim.values.length > 0) {
    const chosen = knobs.filter((knob) => aim.values.includes(knob.property));
    return chosen.every((knob) => suits(motion, knob)) ? chosen : [];
  }
  return onOf(live, aim.thing ?? scope).flatMap((component) => movedOnWhole(motion, component, components[component]?.kind ?? "", knobs, Object.entries(components).filter(([, use]) => use.parent === component).map(([child, use]) => ({ component: child, kind: use.kind }))));
}
const PLAYER_NAMES: Readonly<Record<PlayedBy, string>> = { itself: "By itself", tap: "Tap", hold: "Hold", finger: "Finger" };
/** The motions to pick from for `scope`, by what plays them, the person's own first: those that can move what is aimed at, and have something to play them. */
function motionsFor(live: LiveEntity, scope: string | undefined, aim: MotionAim): { name: string; tiles: MotionTile[] }[] {
  const chips = new Map(trayChips().flatMap((chip) => (chip.driver.kind === "motion" ? [[chip.driver.motion, chip] as const] : [])));
  const tiles = (motions: readonly string[]) => motions.flatMap((motion): MotionTile[] => {
    const chip = chips.get(motion);
    const moved = chip === undefined || useOf(chip.driver, markWords()) === undefined ? [] : movedBy(live, scope, motion, aim);
    if (chip === undefined || moved.length === 0) return [];
    return [{ key: motion, label: chip.label, icon: chip.icon, colour: chip.colour, about: chip.title, moves: [...new Set(moved.map((knob) => knob.label))].join(", ") }];
  });
  return [{ name: "Yours", tiles: tiles(Object.keys(ownExpressions())) }, ...[...motionsByPlayer()].map(([by, motions]) => ({ name: PLAYER_NAMES[by], tiles: tiles(motions) }))];
}
/** Put `motion` on what is aimed at in `scope`: the rack made. */
function addMotion(entity: string, scope: string | undefined, motion: string, aim: MotionAim): { readonly rack: string } | { readonly refused: string } {
  const live = world.entities[entity]!;
  const chip = trayChips().find(({ driver }) => driver.kind === "motion" && driver.motion === motion);
  const knobs = movedBy(live, scope, motion, aim);
  const made = chip === undefined || knobs.length === 0 ? undefined : link(live.definition, live.racks, chip.driver, scope ?? aim.thing ?? knobs[0]!.component, knobs, rackName({ chip, driver: chip.driver, label: chip.label }), markWords());
  if (made === undefined) return { refused: `${expressionLabel(motion)} has nothing to move here` };
  const refused = tryRebuild(entity, { definition: made.definition, racks: [...made.racks] });
  if (refused !== undefined) return { refused };
  used(chip!.key);
  return { rack: made.rack };
}
// What was made, along the scene's top, with Change to open it.
const toast = Object.assign(document.createElement("div"), { className: "link-toast", hidden: true });
toast.setAttribute("role", "status");
sceneView.append(toast);
/** In Play with nothing in the scene, the black says so. */
const sceneEmpty = emptyView("This scene is empty", ADD_SHAPE);
sceneEmpty.classList.add("scene-empty");
sceneView.append(sceneEmpty);
/** The Timeline has no lanes. */
const timelineEmpty = emptyView("Nothing here to follow over time yet", ADD_SHAPE);
document.querySelector("#timeline")!.after(timelineEmpty);
let toastTimer = 0;
function say(text: string, given: readonly { label: string; run: () => void }[] = [], ms?: number): void {
  // A scene of one's own has ↶ in the top bar: its Undo is not repeated here, and what was done is said in a
  // small pill that touches pass through and that soon goes, so the scene stays in view.
  const quiet = mine;
  const actions = quiet ? given.filter((action) => action.label !== "Undo") : given;
  toast.classList.remove("asking", "naming");
  toast.classList.toggle("quiet", quiet && actions.length === 0);
  toast.replaceChildren(Object.assign(document.createElement("span"), { textContent: text }));
  for (const action of actions) {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: action.label });
    button.addEventListener("click", () => {
      toast.hidden = true;
      action.run();
    });
    toast.append(button);
  }
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.hidden = true), ms ?? (actions.length > 0 ? 6000 : toast.classList.contains("quiet") ? 1800 : 4500));
}
/** A question along the scene's top, its answers as buttons; it stays until one is picked, or Cancel. */
function ask(text: string, answers: readonly { label: string; run: () => void }[]): void {
  say(text, [...answers, { label: "Cancel", run: () => {} }]);
  clearTimeout(toastTimer);
  toast.classList.add("asking");
}
/** A name asked for along the scene's top, as the app asks everything: a field with what it is called now, kept by OK or Enter. */
function askName(label: string, now: string, then: (name: string) => void, same = false): void {
  const field = Object.assign(document.createElement("input"), { type: "text", value: now, className: "toast-name", enterKeyHint: "done", autocomplete: "off" });
  field.setAttribute("aria-label", label);
  const keep = () => {
    const name = field.value.trim();
    toast.hidden = true;
    if (name !== "" && (same || name !== now)) then(name);
  };
  say("", [{ label: "OK", run: keep }, { label: "Cancel", run: () => {} }]);
  clearTimeout(toastTimer);
  toast.classList.add("naming");
  toast.querySelector("span")!.replaceWith(field);
  field.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Enter") keep();
    else if (event.key === "Escape") toast.hidden = true;
  });
  field.focus();
  field.select();
}
/** Take the component or group `name` of `entity` away, with what is nested in it and the links on it, and say so with Undo; a message if refused. */
function removeComponent(entity: string, name: string, from?: EntityDefinition): string | undefined {
  const live = world.entities[entity]!;
  const before = { definition: live.definition, racks: [...live.racks] };
  const what = live.definition.components?.[name]?.made ?? name;
  const nested = what === name && live.definition.arrangements?.[name] === undefined ? nestedCount(live.definition, name) : 0;
  try {
    const { definition, racks } = withoutComponent(from ?? live.definition, live.racks, name, LIBRARY);
    rebuild(entity, { definition, racks: [...racks] });
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  // By itself, however soon after the last.
  history.last = 0;
  say(`${what} removed${nested > 0 ? `, with ${nested} in it` : ""}`, [{ label: "Undo", run: () => undo(entity, before) }]);
  return undefined;
}
type Before = { readonly definition: EntityDefinition; readonly racks: readonly string[] };
/** Say what an edit took away, with Undo; the next edit is one of its own, however soon. */
function sayRemoved(entity: string, text: string, before: Before): void {
  history.last = 0;
  say(text, [{ label: "Undo", run: () => undo(entity, before) }]);
}
/** Put `entity` back as it was before an edit: its definition and the racks it ran. */
function undo(entity: string, before: { readonly definition: EntityDefinition; readonly racks: readonly string[] }): void {
  if (world.entities[entity] === undefined) return;
  try {
    rebuild(entity, { definition: before.definition, racks: [...before.racks] });
    // One emptied is listed again by what holds it, which may be what is open now.
    if (entity !== selected) focusBar?.refresh();
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
  }
}
/** The tray chips linked last, the latest first, kept on this device: the tray offers them first (`byRecent`). */
const RECENT_KEY = "stimmy.tray.recent";
function recentNow(): string[] {
  try {
    const kept = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "null") as unknown;
    if (Array.isArray(kept)) return kept.filter((key) => typeof key === "string");
    // Before what was linked last was kept, how often each was.
    return Object.entries(JSON.parse(localStorage.getItem("stimmy.tray.uses") ?? "{}") as Record<string, number>).sort(([, a], [, b]) => b - a).map(([key]) => key);
  } catch {
    return [];
  }
}
function used(key: string): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([key, ...recentNow().filter((one) => one !== key)].slice(0, 24)));
  } catch {
    // Private browsing: none are kept.
  }
}
/** To rename and delete a motion of the person's own, while it is in hand. */
function ownTools(key: string): Pick<Aim, "rename" | "remove"> {
  const put = (refused: string | undefined): boolean => {
    // Put down first: that clears what the scene's top says.
    tray!.disarm();
    tray!.render();
    if (refused !== undefined) say(refused);
    return refused === undefined;
  };
  const was = ownExpressions()[key]!;
  return {
    rename: { name: was.definition.label!, set: (label) => void put(renameExpression(key, label)) },
    remove: () => {
      const here = { label: SCENES[sceneName]?.label ?? "this scene", scene: Object.values(world.entities).map((live) => live.definition) };
      if (put(deleteExpression(key, [here, ...Object.values(mineScenes())]))) say(`${was.definition.label} deleted`, [{ label: "Restore", run: () => void put(restoreExpression(key, was)) }]);
    },
  };
}
tray = createTray({
  // With a value waiting to be linked, only what does something there, the other values that could move it among them.
  chips: () => {
    const waiting = focusBar?.picking;
    if (waiting === undefined) return trayChips();
    const times = timesOf(waiting);
    if (times !== undefined) return termChips(times.property, true);
    if (amountOf(waiting) !== undefined) {
      const able = new Set(propertyAmounts.motions(waiting).map(({ key }) => key));
      return trayChips().filter(({ key }) => able.has(key));
    }
    const live = world.entities[selected]!;
    return [...[...trayChips(), ...valueChips(waiting)].filter(({ driver }) => reaches(live, driver, waiting)), ...termChips(waiting, false)];
  },
  armed: (armed) => {
    armedFrom = selected;
    toast.hidden = true;
    // A row is waiting for a motion: this one.
    const waiting = armed === undefined ? undefined : focusBar?.picking;
    if (armed !== undefined && waiting !== undefined) {
      const times = timesOf(waiting);
      const refused = times !== undefined ? addTerm(times.property, armed, times.k) : armed.driver.kind === "reading" || knobOf(world.entities[selected]!, waiting) === undefined ? addTerm(waiting, armed) : amountOf(waiting) !== undefined ? propertyAmounts.link(waiting) : linkTo(selected, [{ component: waiting.slice(0, waiting.indexOf(".")), property: waiting, alone: true }], armed);
      if (refused !== undefined) say(refused);
      tray!.disarm();
      return;
    }
    refreshFocus();
    pickControl?.aim(armed === undefined ? undefined : {
      text: `${armed.label} → …`,
      choose: (spot) => {
        const refused = linkTo(spot.entity, [{ component: spot.component }]);
        if (refused !== undefined) say(refused);
      },
      cancel: () => tray!.disarm(),
      ...(armed.chip.group === "own" || armed.chip.key.startsWith("own:") ? ownTools(armed.chip.key.slice("own:".length)) : {}),
      // What is touched is gone into as ever, and its rows take the driver: nothing is guessed.
      into: (x, y) => {
        const hit = touchedAt(x, y);
        if (hit === undefined && focusBar !== undefined && "group" in focusBar.focus) {
          focusBar.out();
          return true;
        }
        // Behind a drawer there are no rows to take it: a shape is linked as a whole there, on what the motion usually moves.
        if (hit === undefined || (hit.group === undefined && focusBar?.element.hidden !== false)) return false;
        chooseTouched(hit);
        return true;
      },
      targets: () => spots().filter((spot) => world.entities[spot.entity]!.definition.components?.[spot.component]?.made === undefined),
    });
    showPanels();
  },
});
/** Keep what is over the scene above any drawer, and put down what is in hand once the scene is not being edited. */
let liftedAt = "";
let effectsKept: boolean | undefined;
function placeOver(): void {
  // The first effect given, or the last taken away: its button comes or goes, and the canvas is fitted again.
  if (effectsKept !== (effectsKept = hasEffects())) resize();
  const box = sceneView.getBoundingClientRect();
  const drawer = shell.covering();
  const lift = drawer === undefined ? 0 : Math.max(box.bottom - drawer.top, 0);
  const shown = shell.mode === "edit" && shell.showing("scene") && !previewed();
  sceneView.classList.toggle("listening", listening());
  sceneView.classList.toggle("trying", triedNow());
  const key = `${Math.round(lift)} ${shown}`;
  if (key === liftedAt) return;
  liftedAt = key;
  // The view's tools and the column of actions stay clear of a drawer over the scene too (web/index.html, --lift).
  sceneView.style.setProperty("--lift", `${lift}px`);
  if (focusBar !== undefined) focusBar.choices.style.bottom = `${lift}px`;
  if (!shown) {
    tray!.disarm();
  }
}


/** Whether the pad is put away from beside the scene, on a phone on its side: the scene has all the window. */
const padAway = (): boolean => padBeside() && looperElement.classList.contains("folded");
/** How high the scene is where it is all pattern and lies on its side in Play, as in a session (play.ts), to reach every edge of the window the pad has left it; undefined where it stands. */
const lying = (): number | undefined => (shell.mode === "play" && aloneView === undefined && padAway() && innerWidth > innerHeight ? PATTERNS[sceneName] : undefined);

/**
 * What the pad (ui/looper.ts) leaves of the view in Play: it takes the lower
 * part, or the right side on a phone on its side. A pad to the side starts
 * past the middle; one under the scene is centred, so it never does, however
 * wide the window.
 */
function playRoom(box: DOMRect): { width: number; height: number } {
  if (padAway()) return box;
  const pad = looperElement.getBoundingClientRect();
  if (pad.height === 0) return box;
  if (pad.left >= box.left + box.width / 2) return { width: pad.left - box.left, height: box.height };
  return { width: box.width, height: Math.max(Math.min(box.height, pad.top - box.top), 0) };
}

/**
 * How large a scene pixel is drawn: 1 in Edit and on a phone; in Play on a
 * desktop, as much larger as the room is than the one scenes are made for. A
 * part in the component editor is drawn as large as it fits (`watchAlone`).
 */
function viewScale(): number {
  return viewNow().scale;
}
/** The same, before the scene's camera. */
function stillScale(): number {
  if (aloneView !== undefined) return aloneView.scale;
  if (shell.mode !== "play") return previewed() ? 1 : editScale();
  const { width, height } = playRoom(canvas.getBoundingClientRect());
  const tall = lying();
  return tall === undefined ? playScale(width, height) : lyingScale(width, height, tall);
}
/** How much of the canvas shows in Edit, above any drawer, in CSS pixels. */
function editRoom(): { width: number; height: number } {
  const box = canvas.getBoundingClientRect();
  const drawer = shell.covering();
  return { width: box.width, height: drawer === undefined ? box.height : Math.max(Math.min(box.height, drawer.top - box.top), 0) };
}
/** A phone on its side: what stands on the scene stands at its sides there, not along its foot. */
const sideways = window.matchMedia("(max-height: 500px)");
/** Whether the scene has effects, and so their button at the top right of the view, whatever is chosen. */
const hasEffects = (): boolean => world.root !== undefined && Object.keys(world.entities[world.root]!.definition.effects ?? {}).length > 0;
/** What is kept clear round the canvas in Edit (room.ts, `keptClear`); `raised`, how far the drawer is from its middle height to its highest, from 0 to 1. */
const clearNow = (room: { readonly width: number; readonly height: number }, raised = focusBar?.raised.t ?? 0) => keptClear(room, { sideways: sideways.matches && phone.matches, desk: !phone.matches, effects: hasEffects(), raised: upright.matches ? raised : 0 });
/** The middle of what the canvas is fitted in: what the view is moved and zoomed from. */
const middleOf = (room: { readonly width: number; readonly height: number }, raised?: number): Point => {
  const { side, top, foot } = clearNow(room, raised);
  return { x: side + (room.width - 2 * side) / 2, y: top + (room.height - top - foot) / 2 };
};
/**
 * How large a scene pixel is in Edit: all that Play shows fitted into the
 * view, clear of the tools that stand on it (after Procreate's canvas in its
 * workspace), never larger than Play draws it. Play crops to the canvas.
 * Zoomed or moved by hand, it goes under them.
 */
function editScale(room = editRoom(), raised?: number): number {
  const { width, height, scale } = playedRoom();
  const { side, top, foot } = clearNow(room, raised);
  const [w, h] = [room.width - 2 * side, room.height - top - foot];
  if (w <= 0 || h <= 0) return scale * viewZoom;
  return Math.min(scale, (w * scale) / width, (h * scale) / height) * viewZoom;
}
/** The view in Edit, moved and zoomed by the Pan tool: how much larger than the canvas fitted, and how far its middle is from where it is fitted (`middleOf`), in CSS pixels. */
let viewZoom = 1;
let viewPan = { x: 0, y: 0 };
/** Whether a touch on the scene moves the view rather than choosing. */
let panning = false;
/** Where the scene's origin is on the canvas, in CSS pixels, with a part by itself or the whole scene showing. */
function origin(): { x: number; y: number } {
  return viewNow();
}
const cameraValues: Record<string, number> = {};
/**
 * The view the scene is drawn in: as it stands, or through its camera
 * (render/view.ts), in Play and in Edit where the root's effects show. A part
 * by itself is seen as it is, and with Reduce Motion the view is still.
 */
function viewNow(): View {
  if (aloneView !== undefined) return { ...aloneView, turn: 0 };
  const root = world.root;
  const none = root === undefined || previewed() || !shownInScene(root) || (lessMotion.matches && shell.mode === "play");
  const seen = none ? undefined : cameraNow(world.entities[root]!.definition, exposedInto(world, root, cameraValues), world.placed[root]!, LIBRARY);
  const still = { ...sceneOrigin(), scale: stillScale() };
  if (lying() === undefined) return seenThrough(still, seen);
  const { x, y, zoom, turn } = seen ?? { x: 0, y: 0, zoom: 1, turn: 0 };
  return seenThrough(still, { x, y, zoom, turn: turn + Math.PI / 2 });
}
/** Whether the scene has a camera, or had one as it was last drawn: only then may the view have moved by itself. */
let hadCamera = false;
function cameraMoves(): boolean {
  const had = hadCamera;
  hadCamera = world.root !== undefined && Object.values(world.entities[world.root]!.definition.effects ?? {}).some((use) => LIBRARY.effects![use.kind]?.view === true);
  return had || hadCamera;
}
/** A point of the scene view, as it would be were the view not turned. */
const straight = (at: { readonly x: number; readonly y: number }) => unturned(viewNow(), at);
/** Where it is with the whole scene showing, before its camera: the middle of what shows. */
function sceneOrigin(): { x: number; y: number } {
  const box = canvas.getBoundingClientRect();
  const drawer = shell.covering();
  let height = drawer === undefined ? box.height : Math.max(Math.min(box.height, drawer.top - box.top), 0);
  let width = box.width;
  if (shell.mode === "play") ({ width, height } = playRoom(box));
  // In Edit the whole canvas is fitted in, clear of the tools.
  else if (!previewed()) {
    const { x, y } = middleOf(editRoom());
    return { x: x + viewPan.x, y: y + viewPan.y };
  }
  // The same whatever is touched or chosen: only the scene's camera moves the view (`viewNow`).
  return { x: width / 2, y: height / 2 };
}

/** What is chosen, by itself: a part (ui/alone.ts), or an entity of several, which has no `members`. Undefined for the whole scene. */
interface Shown {
  readonly id: string;
  readonly members?: ReadonlySet<string>;
  /** Entities, where it is more than the one chosen (`levelOf`). */
  readonly things?: readonly string[];
  readonly chain?: readonly number[];
  readonly holder?: string;
}
/** What the chosen part is by itself, whether or not the switch shows it so. */
let aloneNow: Shown | undefined;
/** The view of it, while it shows by itself: where the scene's origin is, and how large its pixel (1, on the canvas as it is). */
let aloneView: (Shown & { readonly x: number; readonly y: number; readonly scale: number }) | undefined;
/** Whether the scene shows as it is round the part, nothing of it dulled: as the page opens, on the scene. */
let inScene = true;
/** What is chosen is blended with what is beneath it: that shows as it is, until something else is chosen. */
let blended = false;
/** Asked for just now: what is chosen with it is what it is for. */
let blendedNow = false;
/** Whether the rest of the scene shows dulled behind what is chosen. */
let dulled = false;
/** The thing held by what is chosen that the list points at, lit in its place while the rest is dulled. */
let aloneEntity: string | undefined;
/** A place is held on its pad: the whole canvas shows, as on the pad, not the view close round the thing, which it would leave. */
let onPad = false;
/** Whether Edit has shown yet. */
let aloneSeen = false;
/** What `aloneNow` was worked out from. */
let aloneFrom: { readonly definition: EntityDefinition; readonly focus: Focus; readonly touched: readonly number[]; readonly selected: string; readonly one: number | undefined; readonly all: boolean; readonly pointing: boolean } | undefined;
/** What the view frames: where the part was in its holder as it was chosen, and the box about there that it filled. */
let aloneBox: { readonly of: string; readonly definition: EntityDefinition; readonly at: Point; readonly box: Box } | undefined;
/** What is framed as it is drawn: on its way to `aloneBox`, where that was measured anew with the same thing in view. */
let aloneShown: { readonly of: string; readonly at: Point; readonly box: Box; readonly when: number } | undefined;
/** When what is framed was last looked at, to see that it still fits. */
let aloneWatched = 0;
/** The fingers down anywhere: nothing is framed anew under one. */
const fingers = new Set<number>();
window.addEventListener("pointerdown", (event) => fingers.add(event.pointerId), { capture: true });
for (const type of ["pointerup", "pointercancel"] as const) {
  window.addEventListener(type, (event) => {
    fingers.delete(event.pointerId);
    needsDraw = true;
  }, { capture: true });
}
const isolateButton = document.querySelector<HTMLButtonElement>("#isolate")!;
const isolatedBar = document.querySelector<HTMLElement>("#isolatedBar")!;
const isolatedName = isolatedBar.querySelector<HTMLElement>("b")!;
const isolatedAll = isolatedBar.querySelector<HTMLElement>("small")!;
isolateButton.addEventListener("click", () => (isolated === undefined ? isolate() : leaveIsolated()));
/** Open the component editor on what is chosen. */
function isolate(): void {
  if (focusBar === undefined) return;
  // The row lit in the list is what it opens on.
  focusBar.enter();
  watchAlone();
  if (aloneNow === undefined) return say(`${focusBar.label} has nothing to see by itself`);
  isolated = { entity: selected, id: aloneNow.id, focus: focusBar.focus, chain: touchedChain, zoom: viewZoom, pan: viewPan };
  [viewZoom, viewPan] = [1, { x: 0, y: 0 }];
  aloneBox = undefined;
  focusBar.refresh();
  viewMoved();
}
/** Back in the scene, its view as it was. */
function leaveIsolated(): void {
  if (isolated === undefined) return;
  ({ zoom: viewZoom, pan: viewPan } = isolated);
  isolated = undefined;
  aloneBox = undefined;
  focusBar?.refresh();
  viewMoved();
}
/** Whether `now`, what is chosen, is what the component editor is open on, or in it. */
function inIsolated(live: LiveEntity, now: Shown | undefined, places: Readonly<Record<string, ComponentPlace>>): boolean {
  if (isolated === undefined || now === undefined || selected !== isolated.entity) return false;
  if (isolated.focus.at === "none" || now.id === isolated.id) return true;
  const root = aloneOf(live.definition, isolated.focus, isolated.chain, places, LIBRARY);
  return root !== undefined && isWithin(now, wholeOf(live.definition, isolated.focus, root, LIBRARY));
}
/** How many of the component open where it is used the scene draws, counted once for each edit. */
let placeCounted: { readonly defined: readonly EntityDefinition[]; readonly said: string } | undefined;
/** Its bar: what is edited, and how many copies of it change with it. */
function placeIsolated(live: LiveEntity, on: boolean, now: Shown | undefined): void {
  isolateButton.hidden = !on || (now === undefined && isolated === undefined);
  const said = isolated === undefined ? "Edit alone" : "Exit alone";
  if (isolateButton.ariaLabel !== said) {
    isolateButton.title = isolateButton.ariaLabel = isolateButton.lastElementChild!.textContent = said;
    isolateButton.classList.toggle("fill", isolated !== undefined);
  }
  const alone = on && isolated !== undefined;
  const inside = placeOpen !== undefined && !alone && on;
  isolatedBar.hidden = !alone && !inside;
  isolatedBar.classList.toggle("in-place", inside);
  sceneView.classList.toggle("isolated", alone);
  sceneView.classList.toggle("in-place", inside);
  if (inside) {
    const { key } = placeOpen!;
    const name = LIBRARY.entries?.[key]?.label ?? key;
    const defined = Object.values(world.entities).map(({ definition }) => definition);
    if (placeCounted === undefined || placeCounted.defined.length !== defined.length || placeCounted.defined.some((one, k) => one !== defined[k])) {
      // One that others are made with is drawn in those too, uncounted.
      const held = Object.entries(SCENE.components ?? {}).some(([other, { makes }]) => other !== key && componentsUsed(makes, LIBRARY).has(key));
      const copies = held ? 0 : Object.entries(world.entities).reduce((sum, [at, { definition }]) => sum + drawnOf(definition, key, at === placeOpen!.entity ? placeOpen : undefined), 0);
      placeCounted = { defined, said: held ? "· all change" : copies > 1 ? `· all ${copies} change` : "" };
    }
    const all = placeCounted.said;
    if (isolatedName.textContent !== name) isolatedName.textContent = name;
    if (isolatedAll.textContent !== all) isolatedAll.textContent = all;
    return;
  }
  if (isolatedBar.hidden) return;
  // While something is added to it, it is still what is edited.
  if (focusBar?.focus.at === "adding") return;
  const name = focusBar?.label ?? "";
  if (isolatedName.textContent !== name) isolatedName.textContent = name;
  const focus = focusBar?.focus;
  const root = focus?.at === "held" ? live.definition.arrangements?.[focus.group] : undefined;
  const copies = focus?.at !== "held" || root === undefined ? 1 : heldCopies(live.definition, root, focus.group, focus.inner ?? [], focus.key, focus.over).length;
  const all = copies > 1 ? `· all ${copies} change` : "";
  if (isolatedAll.textContent !== all) isolatedAll.textContent = all;
}

function shownAlone(live: LiveEntity, places: Readonly<Record<string, ComponentPlace>>): Shown | undefined {
  const focus: Focus = isolated === undefined ? aimedNow() : focusBar?.focus ?? { at: "none" };
  if (selected === world.root || focus.at === "adding" || focus.at === "effect") return undefined;
  // One made to be added to holds nothing yet: the rest is seen as it is.
  if (focusBar?.adding === true && Object.keys(live.definition.components ?? {}).length === 0 && Object.keys(live.definition.arrangements ?? {}).length === 0) return undefined;
  if (aloneFrom?.definition === live.definition && aloneFrom.focus === focus && aloneFrom.touched === touchedChain && aloneFrom.selected === selected && aloneFrom.one === focusBar?.one?.i && aloneFrom.all === (focusBar?.one !== undefined) && aloneFrom.pointing === (pointed?.only !== undefined)) return aloneNow;
  aloneFrom = { definition: live.definition, focus, touched: touchedChain, selected, one: focusBar?.one?.i, all: focusBar?.one !== undefined, pointing: pointed?.only !== undefined };
  // An entity that is all there is is the scene.
  if (focus.at === "none") return shapesCount() > 1 || pointed?.only !== undefined ? { id: world.copies[selected]?.group ?? selected } : undefined;
  // A component's values shown: the copy they are of, or every one.
  const one = focusBar?.one;
  const of: Focus = one !== undefined && one.i === undefined ? { at: "group", group: one.group } : focus;
  const part = aloneOf(live.definition, of, one?.i === undefined ? touchedChain : [one.i + 1], places, LIBRARY);
  return part === undefined ? undefined : { ...part, id: `${world.copies[selected]?.group ?? selected} ${part.id}${one?.i === undefined ? "" : ` ${one.i + 1}`}` };
}

/**
 * The part being edited, by itself (ui/alone.ts): worked out before each
 * drawing, true if the view may have changed. It is seen on the canvas as it
 * is in the scene; or in the component editor, framed as it is when that opens,
 * going along with what holds it. What is done to it is seen either way, for the frame stays.
 */
function watchAlone(): boolean {
  const before = aloneView;
  const live = world.entities[selected]!;
  const on = shell.mode === "edit" && shell.showing("scene") && !listening();
  const places = on ? layout(live.definition, exposedValues(live.entity, live.state), LIBRARY) : {};
  // Something is being added in the component editor: it stays on what it was on.
  const now = !on || (isolated !== undefined && focusBar?.focus.at === "adding") ? aloneNow : shownAlone(live, places);
  // Out of what the component editor is open on: back in the scene.
  if (on && isolated !== undefined && !inIsolated(live, now, places)) queueMicrotask(leaveIsolated);
  // Another part: what is beneath it is dulled again.
  if (now?.id !== aloneNow?.id) blended = blendedNow;
  blendedNow = false;
  // What is chosen is in the scene, where it is, with the rest dulled: by itself only in the component editor (the owner, step 418).
  // Blended, or a value written as a formula, which is of every copy: the scene as it is.
  inScene = isolated === undefined && (blended || (focusBar?.viewing === true && asFormula(live.definition, focusBar.value, LIBRARY)));
  dulled = isolated === undefined && !inScene;
  aloneSeen ||= on;
  aloneNow = now;
  // A drag on the scene is measured in the view it began in.
  if (before !== undefined && on && guideDragging !== undefined) return false;
  // Going through the list, it is the row in its band that is lit, and the rest of the level dulled with everything else (the owner, step 293).
  // Not in a shape that holds others: it is what is worked on there, and stays lit with what it holds.
  const point = dulled && now !== undefined && focusBar?.viewing !== true && focusBar?.focus.at !== "part" ? pointed : undefined;
  aloneEntity = point?.entity !== undefined && point.entity !== selected && world.entities[point.entity] !== undefined ? point.entity : undefined;
  // Tried, it is what the level is of, with all it holds, and not a row of it: what is touched is what is seen.
  const lit = point?.only !== undefined && point.entity === undefined ? { ...now!, members: point.only } : now;
  const whole = !inScene && lit !== undefined && aloneEntity === undefined && (isolated !== undefined || triedNow()) ? wholeOf(live.definition, focusBar?.focus ?? { at: "none" }, now!, LIBRARY) : lit;
  aloneView = on && whole !== undefined && lit !== undefined && !inScene ? { ...whole, ...(isolated !== undefined ? isolatedView(live, lit, places) : onPad ? canvasView() : raisedView(live, dulled ? levelOf(now!, live, places) : lit, places)) } : undefined;
  placeIsolated(live, on, now);
  if ((before === undefined) !== (aloneView === undefined)) placeEffectsButton();
  return before !== undefined || aloneView !== undefined;
}

/**
 * The canvas as it is, or with the drawer at its highest, `now` as large as
 * fits. Between the two heights the view is between those two views, each as
 * it is at rest, so it goes straight from one to the other: fitted to the room
 * there is on the way, it would grow past both and fall back.
 */
function raisedView(live: LiveEntity, now: Shown, places: Readonly<Record<string, ComponentPlace>>): Framing {
  const { t, overMid, overHigh } = focusBar?.raised ?? { t: 0, overMid: 0, overHigh: 0 };
  if (t === 0) {
    // Measured anew each time the drawer goes up: it may have been edited since.
    aloneBox = undefined;
    return { ...sceneOrigin(), scale: editScale() };
  }
  const high = aloneFrame(live, now, places, overHigh);
  if (t === 1) return high;
  const { width, height } = editRoom();
  const room = { width, height: height + overMid };
  const middle = middleOf(room, 0);
  const mid = { x: middle.x + viewPan.x, y: middle.y + viewPan.y, scale: editScale(room, 0) };
  // By the middle of what is framed.
  return between(mid, high, high.middle, t);
}

/** What the component editor is on, as large as fits, then moved and zoomed by the view's tools. */
function isolatedView(live: LiveEntity, now: Shown, places: Readonly<Record<string, ComponentPlace>>): Framing {
  const { x, y, scale } = aloneFrame(live, now, places);
  const { x: cx, y: cy } = middleOf(editRoom());
  return { x: cx + viewPan.x + (x - cx) * viewZoom, y: cy + viewPan.y + (y - cy) * viewZoom, scale: scale * viewZoom };
}

/** The whole canvas in what shows of the view, however that is moved and zoomed. */
function canvasView(): Framing {
  const room = editRoom();
  return { ...middleOf(room), scale: editScale(room) / viewZoom };
}
function showOnPad(on: boolean): void {
  if (onPad === on) return;
  onPad = on;
  watchAlone();
  resize();
  guidesShown = "";
  needsDraw = true;
}

const sceneEdge = document.querySelector<HTMLElement>("#sceneEdge")!;
const sceneZoom = document.querySelector<HTMLElement>("#sceneZoom")!;
const sceneTools = document.querySelector<HTMLElement>("#sceneTools")!;
const panButton = document.querySelector<HTMLButtonElement>("#scenePan")!;
const bareButton = document.querySelector<HTMLButtonElement>("#sceneBare")!;
/** The view moved or zoomed: drawn again, with everything over the scene. */
function viewMoved(): void {
  sceneZoom.classList.toggle("moved", viewZoom !== 1 || viewPan.x !== 0 || viewPan.y !== 0);
  watchAlone();
  resize();
  guidesShown = "";
  markShown = "";
  needsDraw = true;
}
/** Zoom by `by` about a point of the scene view, which stays under the finger. */
function zoomAbout(by: number, at: { x: number; y: number }): void {
  const next = Math.min(Math.max(viewZoom * by, 0.25), 8);
  const k = next / viewZoom;
  const middle = middleOf(editRoom());
  const from = { x: at.x - middle.x, y: at.y - middle.y };
  viewPan = { x: from.x - (from.x - viewPan.x) * k, y: from.y - (from.y - viewPan.y) * k };
  viewZoom = next;
  viewMoved();
}
/** The tools over the scene hidden, to see it clear: kept on the device, as the mode is. */
const BARE_KEPT = "stimmy.bare";
function setBare(bare: boolean): void {
  sceneView.classList.toggle("bare", bare);
  bareButton.setAttribute("aria-pressed", String(bare));
  bareButton.title = bare ? "Show tools" : "Hide tools";
  bareButton.setAttribute("aria-label", bareButton.title);
  bareButton.replaceChildren(icon(bare ? "eyeOff" : "eye"));
}
setBare((() => { try { return localStorage.getItem(BARE_KEPT) === "1"; } catch { return false; } })());
bareButton.addEventListener("click", () => {
  const bare = !sceneView.classList.contains("bare");
  setBare(bare);
  try { localStorage.setItem(BARE_KEPT, bare ? "1" : "0"); } catch { /* storage refused: shown next time */ }
});
const snapButton = document.querySelector<HTMLButtonElement>("#sceneSnap")!;
snapButton.setAttribute("aria-pressed", String(snapping));
snapButton.addEventListener("click", () => {
  snapping = !snapping;
  snapButton.setAttribute("aria-pressed", String(snapping));
  try { localStorage.setItem("stimmy.snap", snapping ? "1" : "0"); } catch { /* storage refused: on next time */ }
});
/** Pan and Try each take a touch on the scene: one at a time. */
function setPanning(on: boolean): void {
  if (on && trying) setTrying(false);
  panning = on;
  panButton.setAttribute("aria-pressed", String(on));
  sceneView.classList.toggle("panning", on || spaceHeld);
}
panButton.addEventListener("click", () => setPanning(!panning));
for (const [id, by] of [["#sceneOut", 1 / 1.25], ["#sceneIn", 1.25]] as const) {
  document.querySelector<HTMLButtonElement>(id)!.addEventListener("click", () => {
    zoomAbout(by, middleOf(editRoom()));
  });
}
sceneZoom.addEventListener("click", () => viewReset());
function viewReset(): void {
  [viewZoom, viewPan] = [1, { x: 0, y: 0 }];
  // In the component editor, framed as it is now.
  aloneBox = undefined;
  viewMoved();
}
// Pressed by a finger or a mouse, one of them does not keep the keys, or Space would press it again.
sceneTools.addEventListener("click", (event) => event.detail > 0 && document.activeElement instanceof HTMLElement && document.activeElement.blur());
/** The view as large as it can be with all of what is chosen in it, and an eighth to spare each side. */
function zoomToChosen(): void {
  if (focusBar === undefined) return;
  const live = world.entities[selected]!;
  const boxed = boxNow({ ...live, definition: shownDefinition(selected) }, focusBar.focus);
  const to = onScreen();
  const { frame, sides } = boxed ?? { frame: { ...to({ x: 0, y: 0 }), angle: 0, scale: to.scale }, sides: sidesOfWhole(selected) };
  const { left, right, top, bottom } = boundsOf(sides, frame);
  const room = editRoom();
  const clear = clearNow(room);
  const by = Math.min(room.width / (right - left), (room.height - clear.top - clear.foot) / (bottom - top)) * 0.75;
  if (!Number.isFinite(by) || by <= 0) return;
  // Its middle to the view's, then zoomed about that.
  const middle = middleOf(room);
  viewPan = { x: viewPan.x + middle.x - (left + right) / 2, y: viewPan.y + middle.y - (top + bottom) / 2 };
  zoomAbout(by, middle);
}
/** Space held: a drag moves the view, as in other design tools, until it is let go of. */
let spaceHeld = false;
function holdSpace(on: boolean): void {
  spaceHeld = on;
  sceneView.classList.toggle("panning", on || panning);
}
/** What stands over the scene and takes its own touches: the scene, and the handles on it, are not in it. */
const OVER_SCENE = ".canvas-views, #sceneTools, #sceneTry, #sceneBare, #isolatedBar, #effectsShown, .canvas-actions, .canvas-choices";
/** The fingers moving the view, each where it last was. */
const panTouches = new Map<number, { x: number; y: number }>();
sceneView.addEventListener("pointerdown", (event) => {
  // The middle button moves the view whatever tool is in hand.
  if (!(panning || spaceHeld || event.button === 1) || shell.mode !== "edit" || !shell.showing("scene") || previewed()) return;
  // The controls over the scene are still pressed; the scene, and the handles on it, are not.
  if (event.target instanceof Element && event.target.closest(OVER_SCENE) !== null) return;
  event.stopPropagation();
  event.preventDefault();
  moveView(event.pointerId, { x: event.clientX, y: event.clientY });
}, { capture: true });
/** Finger `id`, at `at` on the page, moves the view until it lifts; two zoom it as well, about where they are. */
function moveView(id: number, at: { readonly x: number; readonly y: number }): void {
  panTouches.set(id, at);
  if (panTouches.size > 1) return;
  const middle = () => {
    const all = [...panTouches.values()];
    return { x: all.reduce((sum, p) => sum + p.x, 0) / all.length, y: all.reduce((sum, p) => sum + p.y, 0) / all.length, apart: all.length < 2 ? 0 : Math.hypot(all[0]!.x - all[1]!.x, all[0]!.y - all[1]!.y) };
  };
  const move = (moved: PointerEvent) => {
    if (!panTouches.has(moved.pointerId)) return;
    const before = middle();
    panTouches.set(moved.pointerId, { x: moved.clientX, y: moved.clientY });
    const now = middle();
    viewPan = { x: viewPan.x + now.x - before.x, y: viewPan.y + now.y - before.y };
    if (before.apart > 0 && now.apart > 0) {
      const box = sceneView.getBoundingClientRect();
      return zoomAbout(now.apart / before.apart, { x: now.x - box.left, y: now.y - box.top });
    }
    viewMoved();
  };
  const up = (lifted: PointerEvent) => {
    panTouches.delete(lifted.pointerId);
    if (panTouches.size > 0) return;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}
// In Edit the wheel, or two fingers on a trackpad, move the view; with Ctrl, ⌘ or Alt, or a pinch on a trackpad
// (which arrives as Ctrl), they zoom it about the pointer: as Illustrator and Figma have it.
sceneView.addEventListener("wheel", (event) => {
  if (shell.mode !== "edit" || !shell.showing("scene") || previewed()) return;
  if (!(event.target instanceof Element) || event.target.closest(`${OVER_SCENE}, #patch, #looper`) !== null) return;
  event.preventDefault();
  // A wheel that counts lines, or pages, in pixels.
  const each = [1, 16, 400][event.deltaMode] ?? 1;
  const [across, down] = [event.deltaX * each, event.deltaY * each];
  if (event.ctrlKey || event.metaKey || event.altKey) {
    const box = sceneView.getBoundingClientRect();
    // A pinch comes in small steps, a wheel's click in one large one.
    const step = Math.max(-60, Math.min(60, down));
    return zoomAbout(Math.exp(-step / (Math.abs(down) < 40 ? 100 : 270)), { x: event.clientX - box.left, y: event.clientY - box.top });
  }
  viewPan = { x: viewPan.x - across, y: viewPan.y - down };
  viewMoved();
}, { passive: false });
let edgeAt = "";
/** The canvas's edge in Edit, what Play shows and no more, and how large the view is beside Play's: 100% is as it plays. */
function placeEdge(): void {
  const on = shell.mode === "edit" && shell.showing("scene") && !previewed();
  const { width, height, scale: played } = playedRoom();
  // The screen's edge, not the scene's: the camera moves the scene within it.
  const scale = stillScale();
  const { x, y } = aloneView ?? sceneOrigin();
  const [w, h] = [(width / played) * scale, (height / played) * scale];
  // The component editor has no canvas: its view is beside the one it opened on.
  const percent = Math.round((isolated === undefined ? scale / played : viewZoom) * 100);
  const key = on ? `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} ${percent} ${isolated !== undefined}` : "";
  if (key === edgeAt) return;
  edgeAt = key;
  sceneEdge.hidden = sceneTools.hidden = bareButton.hidden = tryButton.hidden = !on;
  if (isolated !== undefined) sceneEdge.hidden = true;
  if (!on) return;
  sceneEdge.style.width = `${w}px`;
  sceneEdge.style.height = `${h}px`;
  sceneEdge.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px)`;
  sceneZoom.textContent = `${percent}%`;
}
/** What Play shows of the scene, in the scene's units: the canvas a part is seen on. */
function playedFrame(): Frame {
  const { width, height, scale } = playedRoom();
  const [x, y] = [width / 2, height / 2];
  return { left: -x / scale, top: -y / scale, width: width / scale, height: height / scale };
}
/** `box` cut to the canvas; as it is, where it is all past the edge. */
function onCanvas(box: Box): Box {
  const { left, top, width, height } = playedFrame();
  const cut = { left: Math.max(box.left, left), right: Math.min(box.right, left + width), top: Math.max(box.top, top), bottom: Math.min(box.bottom, top + height) };
  return cut.left < cut.right && cut.top < cut.bottom ? cut : box;
}
/** Whether what is not chosen shows too, dulled: not in the component editor, nor while it is tried, when it is by itself. What is drawn and what a touch finds both go by it. */
const restShows = () => aloneView !== undefined && dulled && !triedNow();
/** The whole scene behind what is chosen, dulled: it is seen where it is among the rest. */
function drawBackdrop(): void {
  if (!restShows()) return backdrop.hide();
  const view = { left: camera.left, top: -camera.top, width: camera.right - camera.left, height: camera.top - camera.bottom };
  backdrop.show(renderer, world, notHidden, view, view, canvas.width, drawing.lit, drawing.ops !== undefined);
}
/** The names of what a path holds, and what they hold. */
function heldIn(made: Made): string {
  return isArrangement(made) ? Object.entries(made.each).map(([key, held]) => `${key}(${heldIn(held)})`).join() : "";
}
/** The box `r` each way about a point. */
const round = (x: number, y: number, r: number): Box => ({ left: x - r, right: x + r, top: y - r, bottom: y + r });
/** The kinds that are ovals within their boxes: turned, they reach less far than the box's corners. */
const OVALS: ReadonlySet<string> = new Set(["disc", "ring", "glow"]);
/** The boxes of everything `now` draws, from the entity's middle; an entity's of its own, from the scene's. */
function filled(live: LiveEntity, now: Shown, places: Readonly<Record<string, ComponentPlace>>, values: Readonly<Record<string, number>> = live.state.values, reach: (name: string) => number = reachNow): Box[] {
  const boxes: Box[] = [];
  if (now.members === undefined) {
    for (const name of Object.keys(world.entities)) {
      if (now.things === undefined ? name !== selected && !under(name, selected) : !now.things.includes(name)) continue;
      const at = world.placed[name]!;
      boxes.push(round(at.x, at.y, reach(name)));
    }
  } else for (const name of now.members) {
    const place = places[name]!;
    const use = live.definition.components![name]!;
    const kind = isUnseen(use.kind) ? undefined : componentKind(use, LIBRARY);
    const sides = kind === undefined ? undefined : sidesOf(kind, drawnValues(name, use, kind, place, values, LIBRARY));
    boxes.push(sides === undefined ? lineBox(live, name, place, values) ?? round(place.x, place.y, place.reach) : boundsOf(sides, place, OVALS.has(use.kind)));
  }
  return boxes;
}
/** The scene with the chosen entity as each of these has it, in small: all of it, or cut round what is chosen. */
function inSmall(choices: readonly { readonly canvas: HTMLCanvasElement; readonly definition: () => EntityDefinition; readonly only?: ReadonlySet<string>; readonly held?: Focus; readonly close?: true }[], whole: boolean, name = selected): Parameters<typeof previews.show> {
  if (choices.length === 0) return [[]];
  const live = world.entities[name]!;
  const places = layout(live.definition, exposedValues(live.entity, live.state), LIBRARY);
  /** The box of what is chosen, in the entity as it runs now. */
  const boxIn = (it: LiveEntity): Box => {
    const placed = layout(it.definition, exposedValues(it.entity, it.state), LIBRARY);
    const now = whole ? undefined : aloneOf(it.definition, focusBar?.focus ?? { at: "none" }, touchedChain, placed, LIBRARY);
    const boxes = now === undefined ? [] : filled(it, now, placed);
    return boxes.length === 0 ? round(0, 0, Math.max(reachNow(name), 20)) : boxes.reduce(joined);
  };
  const at = world.placed[name]!;
  const box = boxIn(live);
  // The tiles' proportions, with some of what is round it.
  const frameRound = (box: Box, least: number) => {
    const height = 1.25 * Math.max(box.bottom - box.top, ((box.right - box.left) * 100) / 128, least);
    const width = (height * 128) / 100;
    return { left: at.x + (box.left + box.right - width) / 2, top: at.y + (box.top + box.bottom - height) / 2, width, height };
  };
  const every = Object.keys(places).length;
  // An edit draws the drawer before the entity it made has run: where things are in that is known once it is drawn.
  let framed: { readonly of: EntityDefinition; readonly frame: Frame } | undefined;
  const frameNow = (): Frame => {
    const it = world.entities[name] ?? live;
    if (framed?.of !== it.definition) framed = { of: it.definition, frame: frameRound(boxIn(it), 24) };
    return framed.frame;
  };
  const ways = choices.map(({ canvas, definition, only, held, close }) => {
    let of: EntityDefinition | undefined;
    let written: EntityDefinition | undefined;
    let from: EntityDefinition | undefined;
    // Blended, it is as it runs when it is drawn, which may be made again since: its values are of the components it has then.
    const blendedIn = (running: EntityDefinition) => {
      if (from !== running) of = reblended((from = running), (written ??= expandRepeats(definition(), LIBRARY)));
      return of!;
    };
    // On many copies, a thing is one of them, close up: all of them would be a picture of the group.
    const one = held === undefined ? undefined : aloneOf(live.definition, held, [], places, LIBRARY);
    const its = one === undefined || one.members.size === 0 || one.members.size >= (only?.size ?? 0) ? undefined : filled(live, one, places);
    const components = its === undefined ? only : one!.members;
    // A layer in the tree is cut round where it is as it is drawn, some frames on: it may be going round.
    const closely = its === undefined && close === true && only !== undefined && only.size > 0 && only.size < every ? () => {
      const it = world.entities[name] ?? live;
      const placed = layout(it.definition, exposedValues(it.entity, it.state), LIBRARY);
      const members = new Set([...only].filter((component) => Object.hasOwn(placed, component)));
      return frameRound(members.size === 0 ? box : filled(it, { id: "", members }, placed).reduce(joined), 0.1);
    } : whole ? undefined : frameNow;
    const frame = its === undefined ? closely : frameRound(its.reduce(joined), 0.1);
    return { canvas, ...(frame === undefined ? {} : { frame }), ...(components === undefined ? {} : { only: { entity: name, components } }), scene: (scene: typeof world) => ({ ...scene, entities: { ...scene.entities, [name]: { ...scene.entities[name]!, definition: whole ? (of ??= definition()) : blendedIn(scene.entities[name]!.definition) } } }) };
  });
  return [ways, frameRound(box, 24)];
}
/** The layers' pictures, whichever entity each is of, each cut round its own. */
function picturesOf(pictures: Parameters<FocusHooks["thumbs"]>[0]): Parameters<typeof thumbs.show> {
  const names = [...new Set(pictures.map(({ entity }) => entity ?? selected))].filter((name) => world.entities[name] !== undefined);
  return [names.flatMap((name) => {
    const [ways, frame] = inSmall(pictures.filter(({ entity }) => (entity ?? selected) === name), true, name);
    return frame === undefined ? ways : ways.map((way) => ({ frame, ...way }));
  })];
}
/**
 * What the view frames while a level's list is gone through: all of that level, whichever of its rows is lit, so
 * the view holds still and the scene opens whole. A row of the scene's own things has the others beside it.
 */
function levelOf(now: Shown, live: LiveEntity, places: Readonly<Record<string, ComponentPlace>>): Shown {
  // A component lit in its layout's list: the layout.
  if (focusBar !== undefined && focusBar.aimed !== focusBar.focus) return aloneOf(live.definition, focusBar.focus, touchedChain, places, LIBRARY) ?? now;
  const beside = pointed?.entity === undefined ? undefined : world.entities[pointed.entity]?.parent;
  const things = pointed?.entity === undefined || beside === selected ? undefined : Object.keys(world.entities).filter((name) => world.entities[name]!.parent === beside || (beside !== undefined && under(name, beside)) || (beside === undefined && name !== world.root));
  return things === undefined || now.members !== undefined ? now : { id: `level ${beside ?? ""}`, things };
}
/** Where the scene's origin goes, and how large its pixel, for `now` to fill what shows of the view, or, with `taller`, that many px more of it with the drawer at its highest; and the middle of `now`, in the scene. */
function aloneFrame(live: LiveEntity, now: Shown, places: Readonly<Record<string, ComponentPlace>>, taller?: number): Framing & { readonly middle: Point } {
  const placed = world.placed[selected]!;
  // The room: clear of the notch and the switch, of the tools along the foot, and of any drawer; and a margin its handles fit in.
  const view = canvas.getBoundingClientRect();
  // The notch counts only as far as it reaches into the view: on a phone the bar over the scene is clear of it already.
  const safe = Math.max(parseFloat(getComputedStyle(document.querySelector("#safeArea")!).paddingTop) - view.top, 0);
  const drawer = shell.covering();
  // With the drawer at its highest there are no tools and no switch to keep clear of, and the handles sit on the shape: only the button at the corner.
  // Changing with the drawer as it is moved, not at a stroke.
  const raised = !upright.matches ? 0 : taller !== undefined ? 1 : focusBar?.raised.t ?? 0;
  // The component editor's bar stays, whatever the height.
  const [above, below, across, down] = [isolated !== undefined ? 32 : 48 * (1 - raised), 60 * (1 - raised), 36 + 20 * raised, 36 - 16 * raised] as const;
  const bottom = (drawer === undefined ? view.height : Math.min(view.height, drawer.top - view.top)) + (taller ?? 0) - below;
  const [top, middle] = [safe + above, view.width / 2];
  const [w, h] = [Math.max(middle - across, 24), Math.max((bottom - top) / 2 - down, 24)];
  const room: Box = { left: middle - w, right: middle + w, top: (top + bottom) / 2 - h, bottom: (top + bottom) / 2 + h };
  // What holds it carries it: a place in that, now.
  const holder = now.holder === undefined ? undefined : places[now.holder];
  const turn = ((holder?.angle ?? 0) * Math.PI) / 180;
  const [cos, sin, size] = [Math.cos(turn), Math.sin(turn), holder?.scale || 1];
  /** A point of the holder, in the entity; and back. */
  const out = (p: Point): Point => ({ x: (holder?.x ?? 0) + (p.x * cos - p.y * sin) * size, y: (holder?.y ?? 0) + (p.x * sin + p.y * cos) * size });
  const back = (p: Point): Point => {
    const [dx, dy] = [(p.x - (holder?.x ?? 0)) / size, (p.y - (holder?.y ?? 0)) / size];
    return { x: dx * cos + dy * sin, y: dy * cos - dx * sin };
  };
  // Measured anew once something is put on a path or in the level, or taken off it.
  const group = focusBar !== undefined && "group" in focusBar.focus ? live.definition.arrangements?.[focusBar.focus.group] : undefined;
  const of = `${now.id} ${now.chain?.join(".") ?? ""} ${group === undefined ? "" : heldIn(group)} ${!dulled ? "" : (now.things?.length ?? Object.keys(live.definition.components ?? {}).length)}`;
  const kept = (box: Box) => {
    const [w, h] = [Math.max((box.right - box.left) / 2, 2), Math.max((box.bottom - box.top) / 2, 2)];
    return { of, definition: live.definition, at: back({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }), box: { left: -w, right: w, top: -h, bottom: h } };
  };
  /** How far it reaches when it is played, with what it lies on, where that shows. */
  const whole = () => {
    const box = joined(extentOf(live, now, places, false), extentOf(live, now, places, true));
    return dulled ? onto(box, behind(live, now, places), playedFrame()) : box;
  };
  if (aloneBox?.of !== of) aloneBox = kept(whole());
  else {
    // It is played, or edited, and no longer fits: a few times a second, with no finger down and the drawer at rest.
    const [when, edited] = [performance.now(), aloneBox.definition !== live.definition];
    if (fingers.size === 0 && (taller ?? 0) === 0 && (edited || when - aloneWatched > 120)) {
      aloneWatched = when;
      const { box: held, at } = aloneBox;
      const about = out(at);
      const framedNow = { left: about.x + held.left, right: about.x + held.right, top: about.y + held.top, bottom: about.y + held.bottom };
      const seen = extentOf(live, now, places, false);
      const { scale } = framed(held, room);
      // To the edge of what shows, which is past the box where the room is of other proportions.
      const spare = { x: Math.max(middle / scale - held.right, 0), y: Math.max(((bottom - top) / 2 + below / 2) / scale - held.bottom, 0) };
      const box = edited ? whole() : seen;
      if (outgrown(framedNow, box, spare, edited)) aloneBox = kept(edited ? box : joined(framedNow, seen));
      else if (edited) aloneBox = { ...aloneBox, definition: live.definition };
    }
  }
  // The same thing measured anew: the view goes there, not at a stroke.
  const when = performance.now();
  let shown = aloneBox as { readonly at: Point; readonly box: Box };
  if (aloneShown?.of === of && when - aloneShown.when < 500 && fingers.size === 0) {
    const k = 1 - Math.exp(-(when - aloneShown.when) / 80);
    const [from, to] = [aloneShown, aloneBox];
    const toward = (a: number, b: number) => (Math.abs(b - a) * framed(to.box, room).scale < 0.5 ? b : a + (b - a) * k);
    const [w, h] = [toward(from.box.right, to.box.right), toward(from.box.bottom, to.box.bottom)];
    shown = { at: { x: toward(from.at.x, to.at.x), y: toward(from.at.y, to.at.y) }, box: { left: -w, right: w, top: -h, bottom: h } };
    if (w !== to.box.right || h !== to.box.bottom || shown.at.x !== to.at.x || shown.at.y !== to.at.y) needsDraw = true;
  }
  aloneShown = { of, at: shown.at, box: shown.box, when };
  const about = out(shown.at);
  const [ox, oy] = now.members === undefined ? [0, 0] : [placed.x, placed.y];
  const fit = framed(shown.box, room);
  const seen = { x: about.x + ox, y: about.y + oy };
  return { x: fit.x - seen.x * fit.scale, y: fit.y - seen.y * fit.scale, scale: fit.scale, middle: seen };
}

/** An entity's properties at rest. */
const restsOf = (live: LiveEntity): Record<string, number> => Object.fromEntries(Object.entries(live.entity.patch.properties).map(([name, { rest }]) => [name, rest]));

/** An entity's values with all that moves its lengths at its most (`atFullest`). */
const fullest = (live: LiveEntity): Record<string, number> => atFullest(live.state.values, restsOf(live), live.entity.patch.links);

/** The boxes of what is seen round `now` and is no part of it, measured from where its own are. */
function behind(live: LiveEntity, now: Shown, places: Readonly<Record<string, ComponentPlace>>): Box[] {
  const from = now.members === undefined ? { x: 0, y: 0 } : world.placed[selected]!;
  const boxes: Box[] = [];
  for (const name of Object.keys(world.entities)) {
    if (name === world.root || (now.members !== undefined ? name === selected : now.things === undefined ? name === selected || under(name, selected) : now.things.includes(name))) continue;
    const at = world.placed[name]!;
    boxes.push(round(at.x - from.x, at.y - from.y, reachNow(name)));
  }
  if (now.members !== undefined) {
    const others = Object.entries(live.definition.components ?? {}).filter(([name, { kind }]) => !now.members!.has(name) && (!isUnseen(kind) || drawsLine(live, name)) && places[name] !== undefined);
    boxes.push(...filled(live, { id: "", members: new Set(others.map(([name]) => name)) }, places));
  }
  return boxes;
}

/** The box round `now`, as it is or, `full`, as large as what moves it makes it: from the entity's middle; an entity's of its own, from the scene's. */
function extentOf(live: LiveEntity, now: Shown, places: Readonly<Record<string, ComponentPlace>>, full: boolean): Box {
  const all = full ? reached(live, now, layout(live.definition, fullest(live), LIBRARY), fullest) : reached(live, now, places);
  // Of what is in the scene, no more than its canvas: a wide glow would have the rest tiny.
  if (now.members === undefined) return onCanvas(all);
  // What moves it by very much would have it tiny too: a few times its size at rest, or half the canvas.
  const still = reached(live, now, layout(live.definition, restsOf(live), LIBRARY), restsOf);
  const { width, height } = playedFrame();
  const most = (rest: number, canvas: number) => Math.min(Math.max(3 * rest, canvas / 2), 2 * canvas);
  return within(all, { width: most(still.right - still.left, width), height: most(still.bottom - still.top, height) });
}

/** The box round `now` with its entity's components at `at`, whose values, where they are not as they are now, are `valuesOf` it. */
function reached(live: LiveEntity, now: Shown, at: Readonly<Record<string, ComponentPlace>>, valuesOf?: (live: LiveEntity) => Record<string, number>): Box {
  const set = (its: LiveEntity) => (valuesOf === undefined ? its.state.values : { ...its.state.values, ...valuesOf(its) });
  const boxes = filled(live, now, at, set(live), valuesOf === undefined ? reachNow : (name) => reachOf(world.entities[name]!.definition, set(world.entities[name]!), LIBRARY));
  // A path is framed with its guide: with nothing on it, that is all there is of it.
  const focus = focusBar!.focus;
  if (now.members === undefined) {
    // Things of the scene: each of their paths.
    for (const name of Object.keys(world.entities)) {
      if (now.things === undefined ? name !== selected && !under(name, selected) : !now.things.includes(name)) continue;
      const its = world.entities[name]!;
      const groups = Object.keys(its.definition.arrangements ?? {});
      if (groups.length === 0) continue;
      const { x, y } = world.placed[name]!;
      const places = valuesOf === undefined ? surfaces.places(name) : layout(its.definition, set(its), LIBRARY);
      for (const group of groups) boxes.push(...guideBoxes(its, group, places, set(its), valuesOf !== undefined).map((b) => ({ left: b.left + x, right: b.right + x, top: b.top + y, bottom: b.bottom + y })));
    }
  } else if ("group" in focus && !(focus.at === "held" && focus.over === undefined)) {
    boxes.push(...guideBoxes(live, focus.group, at, set(live), valuesOf !== undefined, focus.inner, now));
  }
  return boxes.length === 0 ? round(0, 0, 8) : boxes.reduce(joined);
}

/** The boxes of a group's guide, of all of it or of what is at `inner` in it; with `moved`, by values it does not have now, its copies' own size at each place of theirs too. */
function guideBoxes(live: LiveEntity, group: string, places: Readonly<Record<string, ComponentPlace>>, values: Readonly<Record<string, number>>, moved: boolean, inner: readonly string[] = [], now?: Shown): Box[] {
  const root = liveRoot(live, group, values);
  const frame = root === undefined ? undefined : frameOf(group, root, places);
  if (root === undefined || frame === undefined) return [];
  const guides = guidesIn(root, inner, now?.chain ?? []);
  const members = !moved ? [] : [...(now?.members ?? Object.keys(live.definition.components ?? {}).filter((name) => live.definition.components![name]!.made === group))];
  const held = members.reduce((most, name) => Math.max(most, places[name]?.reach ?? 0), 0);
  const put = (points: readonly GuidePoint[], r: number) => points.map((p) => {
    const { x, y } = frame.at(p);
    return round(x, y, r);
  });
  return [...put(guides.centres, held), ...put([...guides.lines.flat(), ...guides.slots, ...guides.rooms.flatMap((r) => r.corners), ...guides.paths.flatMap((path) => path.lines.flat())], 0)];
}

/** Whether a sound is open over the scene on a phone: what shows of the scene is that sound's preview, only watched. */
/** With a phone's Sounds open the scene is a preview: the whole of it, nothing in it chosen or shaped; its view still moved. */
const listening = () => phone.matches && shell.mode === "edit" && shell.showing("sounds");
const previewed = () => phone.matches && shell.mode === "edit" && shell.showing("sounds") && document.body.dataset.soundOpen !== undefined;

/** The farthest each entity has been seen to reach while previewed, and the definition it was seen with. */
const seenReach = new Map<string, { readonly definition: EntityDefinition; far: number }>();
let reachWatched = 0;
/**
 * Watch how far the previewed scene really reaches, a few times a second:
 * lights that circle or petals that fly out are moved by their nodes, so at
 * rest they look nearer than they go. Only ever farther, so the picture
 * settles instead of shaking with the sound.
 */
function watchReach(now: number): void {
  if (!previewed() || now - reachWatched < 150) return;
  reachWatched = now;
  let farther = false;
  for (const [name, { definition }] of Object.entries(world.entities)) {
    if (name === world.root || !shownInScene(name)) continue;
    const far = reachNow(name);
    const seen = seenReach.get(name);
    if (seen?.definition === definition && far <= seen.far) continue;
    seenReach.set(name, { definition, far: far * 1.03 });
    farther = true;
  }
  if (farther) resize();
}

/**
 * Where the scene's origin is on the canvas and how large a scene pixel is
 * drawn: `origin()` and `viewScale()`, except for an open sound's preview, where
 * everything the scene places is fitted into what shows, clear of the notch,
 * and never drawn larger than it is.
 */
function framing(width: number, height: number): View {
  if (!previewed()) return viewNow();
  const safe = getComputedStyle(document.querySelector("#safeArea")!);
  const [top, left, right] = [parseFloat(safe.paddingTop), parseFloat(safe.paddingLeft), parseFloat(safe.paddingRight)];
  const drawer = shell.covering();
  const bottom = drawer === undefined ? height : Math.min(height, drawer.top - canvas.getBoundingClientRect().top);
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [name, live] of Object.entries(world.entities)) {
    if (name === world.root || !shownInScene(name)) continue;
    const at = world.placed[name]!;
    // At rest, with room for what a beat adds, or as far as it has been seen to go.
    const seen = seenReach.get(name);
    const far = Math.max(reachOf(live.definition, {}, LIBRARY) * 1.1, seen?.definition === live.definition ? seen.far : 0);
    if (far === 0) continue;
    [x0, x1, y0, y1] = [Math.min(x0, at.x - far), Math.max(x1, at.x + far), Math.min(y0, at.y - far), Math.max(y1, at.y + far)];
  }
  if (x0 > x1) [x0, x1, y0, y1] = [0, 0, 0, 0];
  const margin = 8;
  const [w, h] = [Math.max(width - left - right - 2 * margin, 1), Math.max(bottom - top - 2 * margin, 1)];
  const scale = Math.min(1, w / Math.max(x1 - x0, 1), h / Math.max(y1 - y0, 1));
  return { x: left + margin + w / 2 - ((x0 + x1) / 2) * scale, y: top + margin + h / 2 - ((y0 + y1) / 2) * scale, scale, turn: 0 };
}
// A sound opened, closed or previewed over the whole scene: framed afresh, though the canvas may keep its size.
new MutationObserver(() => resize()).observe(document.body, { attributes: true, attributeFilter: ["data-sound-open", "data-preview"] });

/** The size and the view last laid out, so a resize that changes neither does nothing. */
let laidOut = "";
let sizedTo = "";
/** The window `pace` was learnt in. */
let pacedFor = "";
function resize(): void {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width === 0 || height === 0) return;
  // One unit is one CSS pixel, with the origin at `origin()`; larger in Play on a desktop and with a part by itself, smaller in a sound's preview.
  const { x, y, scale, turn } = framing(width, height);
  // Another size of window, or screen: whether the device keeps up is found out again.
  const windowNow = `${width} ${height} ${window.devicePixelRatio}`;
  if (windowNow !== pacedFor) pace.reset();
  pacedFor = windowNow;
  const layout = `${windowNow} ${x} ${y} ${scale} ${turn} ${pace.scale}`;
  if (layout === laidOut) return;
  laidOut = layout;
  // Where the scene's middle is, for what is said over an empty one.
  canvas.parentElement!.style.setProperty("--middle", `${y}px`);
  camera.left = -x / scale;
  camera.right = (width - x) / scale;
  camera.top = y / scale;
  camera.bottom = (y - height) / scale;
  camera.rotation.z = turn;
  camera.updateProjectionMatrix();
  // Enlarged for a part by itself, or by the camera, its edges stay as sharp as they were.
  softness.value = aloneView === undefined ? stillScale() / scale : Math.min(1, 1 / scale);
  needsDraw = true;
  // The view alone moved: the canvas keeps its size.
  const size = `${windowNow} ${pace.scale}`;
  if (size === sizedTo) return;
  sizedTo = size;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO) * pace.scale);
  renderer.setSize(width, height, false);
}

await renderer.init();
/**
 * Select an entity: the inspector, the racks panel, the keys, the sources
 * and the debug panel act on it from now on.
 */
function select(name: string): void {
  if (name === selected) return;
  selected = name;
  // Effects are worked on by seeing them; shapes, by seeing where they are.
  if (name === world.root && hidden.delete(name)) effectsLent = true;
  else if (name !== world.root && effectsLent) {
    hidden.add(world.root!);
    effectsLent = false;
  }
  needsDraw = true;
  focusBar?.set({ at: "none" });
  entity = world.entities[name]!.entity;
  patch = entity.patch;
  state = world.entities[name]!.state;
  program = compile(patch);
  shownNodes = named();
  showPanels();
  showPatch();
  resize();
}

// Gestures: a touch on an entity selects it and taps it; held, it holds
// (ui/gestures.ts).
// Tried in Edit, it is what is edited that is touched, wherever the finger lands,
// and it is no act: a loop never records it.
const onScene = sceneTouch.onScreen(viewNow, shownInScene);
attachGestures(canvas, { ...hand, set: (...hold) => (triedNow() ? hand : acts.hand).set(...hold) }, {
  point: straight,
  touch: BINDINGS.touch,
  ...onScene,
  hit: (x, y) => triedAlone() ?? onScene.hit(x, y),
  onTouch: (name) => {
    // The touch's pointerdown is held back from the page, so a half-typed
    // field would keep its focus and its text: commit it first (28.3).
    const active = document.activeElement;
    if (active instanceof HTMLInputElement || active instanceof HTMLSelectElement) active.blur();
    if (!triedNow()) select(name);
  },
});
// Keyboard: each bound key holds its input on the selected entity (web/bindings.ts),
// so a tap and a hold can be used at once. A key held down does not repeat;
// keys typed into a field are not gestures.
const KEYS = BINDINGS.keys;
const typing = (event: KeyboardEvent) => event.target instanceof HTMLInputElement && event.target.type !== "checkbox" && event.target.type !== "range";
// Each key remembers the entity it went to, so a key held while the selection
// changes is let go of from that entity, not the new one (32.2).
const keysDown = new Map<string, string>();
// Undo and redo from the keyboard while editing. A field typed in and not yet taken keeps its own.
let typed = false;
document.addEventListener("input", (event) => void (typed = event.target instanceof HTMLInputElement && event.target.type !== "range"), true);
for (const type of ["change", "focusout"]) document.addEventListener(type, () => void (typed = false), true);
window.addEventListener("keydown", (event) => {
  if (!(event.metaKey || event.ctrlKey) || event.altKey || event.defaultPrevented || typed || shell.mode !== "edit") return;
  const key = event.key.toLowerCase();
  if (key !== "z" && key !== "y") return;
  // The Sounds panel has a history of its own.
  if (event.target instanceof Element && event.target.closest("#sounds") !== null) return;
  event.preventDefault();
  replay(history.at + (key === "y" || event.shiftKey ? 1 : -1));
});
// What is chosen in the scene, from the keyboard while editing, as design tools have it: Delete, the arrows
// (a pixel, ten with Shift), Escape up a level, and Ctrl or ⌘ D for another. A panel being used keeps its own.
const NUDGES: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
window.addEventListener("pointerdown", (event) => {
  // The scene is what the keys are for now, not the tab or the button last pressed.
  const on = event.target as Element;
  if (sceneView.contains(on) && on.closest("button, input, [tabindex], [contenteditable]") === null && document.activeElement instanceof HTMLElement) document.activeElement.blur();
}, { capture: true });
/** Nothing holds the keys but the page, or a row of the layers just pressed: they are for what is chosen. */
const keysFree = () => document.activeElement === null || document.activeElement === document.body || document.activeElement.matches(".layers-tree .layer-name");
window.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || shell.mode !== "edit" || triedNow() || focusBar === undefined || !keysFree()) return;
  const nudge = NUDGES[event.key];
  const done = event.metaKey || event.ctrlKey ? !event.altKey && (event.key.toLowerCase() === "d" ? focusBar.duplicate() : event.key.toLowerCase() === "g" && !event.shiftKey && focusBar.group())
    : focusBar.several && nudge !== undefined ? true
    : nudge !== undefined ? nudged(nudge[0] * (event.shiftKey ? 10 : 1), nudge[1] * (event.shiftKey ? 10 : 1))
    : event.key === "Delete" || event.key === "Backspace" ? focusBar.remove()
    : event.key === "Escape" && (focusBar.out(), true);
  if (done) event.preventDefault();
});
// The view from the keyboard, as design tools have it: Space held to drag it, Shift 1 for all of it, Shift 2 for what
// is chosen, + and − (with Ctrl or ⌘ too, where a browser would zoom the page).
window.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || shell.mode !== "edit" || !shell.showing("scene") || previewed() || triedNow()) return;
  if (document.activeElement !== null && document.activeElement !== document.body) return;
  const command = event.metaKey || event.ctrlKey;
  const middle = middleOf(editRoom());
  if (event.code === "Space" && !command && !event.altKey) holdSpace(true);
  else if ((event.shiftKey && !command && event.code === "Digit1") || (command && !event.shiftKey && event.code === "Digit0")) viewReset();
  else if (event.shiftKey && !command && event.code === "Digit2") zoomToChosen();
  else if (event.key === "+" || event.key === "=") zoomAbout(1.25, middle);
  else if (event.key === "-" || event.key === "_") zoomAbout(1 / 1.25, middle);
  else return;
  event.preventDefault();
});
window.addEventListener("keyup", (event) => {
  if (event.code === "Space" && spaceHeld) holdSpace(false);
});
/** Move what is chosen by `x` and `y` of the scene's pixels; whether it has a place to move. */
function nudged(x: number, y: number): boolean {
  const live = world.entities[selected]!;
  const boxed = boxNow({ ...live, definition: shownDefinition(selected) }, focusBar!.focus);
  if (boxed === undefined || boxed.whole === true) return false;
  const at = componentProperties(live.definition.components?.[boxed.control] ?? { kind: "path" }, LIBRARY);
  if (at.x === undefined || at.y === undefined) return false;
  const place = placed(boxed.control);
  if (place === undefined) return false;
  const by = place.move({ x, y }, 0);
  place.done();
  const next = (["x", "y"] as const).reduce((definition, key) => withProperty(definition, `${boxed.control}.${key}`, { ...(at[key]!.range === undefined ? {} : { range: at[key]!.range! }), rest: +(at[key]!.rest + by[key]).toFixed(2) }, LIBRARY), live.definition);
  try {
    rebuildSized(selected, { definition: next });
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
  }
  return true;
}
window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  const input = KEYS[key];
  if (input === undefined || event.repeat || keysDown.has(key) || event.metaKey || event.ctrlKey || event.altKey || typing(event)) return;
  const on = triedAlone() ?? selected;
  keysDown.set(key, on);
  acts.hand.set(on, input, `key ${key}`, true, undefined, undefined, undefined, event.timeStamp);
});
window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  const input = KEYS[key];
  const entity = keysDown.get(key);
  if (input === undefined || entity === undefined) return;
  keysDown.delete(key);
  acts.hand.set(entity, input, `key ${key}`, false, undefined, undefined, undefined, event.timeStamp);
});
// A key released while the window is not focused is never reported: let go of everything.
const letGo = () => {
  holdSpace(false);
  keysDown.clear();
  hand.releaseAll();
};
window.addEventListener("blur", letGo);
// Which drawing interface was chosen, for checking on real devices.
const backend = renderer.backend as { isWebGPUBackend?: boolean };
document.body.dataset.backend = backend.isWebGPUBackend ? "webgpu" : "webgl2";

// The canvas or a drawer changing size moves the scene's centre.
const resizing = new ResizeObserver(() => resize());
for (const element of [canvas, ...document.querySelectorAll<HTMLElement>(".panel")]) resizing.observe(element);
showPanels();
resize();
nextFrame = requestAnimationFrame(frame);

// A new scene: the Scene panel open on its library, so the first thing to do is add to it.
if (sceneArrived?.add === true) {
  // Added to at its top (`addAtTop`): the holder made for it is what is added to.
  if (sceneArrived.entity !== undefined && world.entities[sceneArrived.entity] !== undefined) select(sceneArrived.entity);
  if (sceneArrived.by !== undefined) pressedBefore(sceneArrived.by);
  focusBar.set({ at: "adding" });
}
if (sceneArrived?.main !== undefined) showMain(sceneArrived.main);
// The scene asked for could not be opened: it is kept as it was, and can be deleted.
if (opened.refused !== undefined) {
  const { name, why } = opened.refused;
  console.error(`the scene "${name}" could not be opened: ${why}`);
  say(`${SCENES[name]!.label} could not be opened: ${why}`, isMine(name) || isPart(name) ? [{ label: "Delete it", run: () => deleteScene(name) }] : [], 20000);
}
// Opened by its card's Play: nothing of the editor is seen first.
if (sceneArrived?.play === true && opened.refused === undefined) shell.setMode("play");
// Where the scene is, for the picture that stands for the next one while it opens (opening.ts).
keepSceneAt();
sceneIsAt(sceneHere);
keepBehind({
  name: () => sceneName,
  kept: () => (part === undefined ? !isMine(sceneName) || Object.hasOwn(mineScenes(), sceneName) : isPartKept(part)),
  leave() {
    keepSceneAt();
    letGo();
    // Gone back to, it is in the editor unless its card's Play was touched, its loops ended.
    shell.setMode("edit");
    looper.end();
    held = true;
    cancelAnimationFrame(nextFrame);
    player.hold(true);
  },
  back(mode) {
    held = false;
    player.hold(transport.paused);
    if (mode === "play") shell.setMode("play");
    // The time away is not the scene's: it goes on from where it was held.
    lastFrame = undefined;
    needsDraw = true;
    typed = false;
    // Renamed or deleted from their cards meanwhile, this one or others.
    readMine();
    listScenes();
    project.scenes(sceneName, scenesAll());
    focusBar.refresh();
    resize();
    nextFrame = requestAnimationFrame(frame);
  },
}, askedScene);
// Started: from here an error is the Console's, not the "could not start" panel's (index.html).
document.documentElement.dataset.started = "";
