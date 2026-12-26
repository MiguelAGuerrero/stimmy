// The scenes the page can run, by name, and which one it runs: the one named
// in the address (?scene=orbitals); none named, the launcher opens to pick
// one (ui/launcher.ts, step 322). Picking one reloads the page on it, so every
// panel starts afresh (docs/visuals-gaps.md), and is kept as the last opened.
//
// The circle is the scene the editor was built on. The next six are examples of
// what a scene can be: voices, what a layout gives its slots, motions that play
// one another (step 319), and five more of layers and blend modes and three
// of states: moods, a sequence, and machines side by side (step 324), and a fight of three phases thrown in particles (step 327). The others began
// as studies of visual relationships made of discs, rings and glows, and were
// made again with what has been built since (step 347). Six radial designs
// (step 348) and five textures (step 364) are written as formulas.

import type { SceneDefinition } from "../../src/scene/index.ts";
import { CONFLUENCE } from "./confluence.ts";
import { CROSSING } from "./crossing.ts";
import { KINDLING } from "./kindling.ts";
import { PURSUIT } from "./pursuit.ts";
import { WELLS_SCENE } from "./wells.ts";
import { CHASE } from "./chase.ts";
import { ARMS, CANON, MEASURE, RINGS, STRANDS } from "./seen.ts";
import { OVERTONE, OVERTONE_GUIDED } from "./overtone.ts";
import { SCULPT, SCULPT_FREE } from "./sculpt.ts";
import { REED } from "./reed.ts";
import { REED_PLAYED } from "./reed-played.ts";
import { WEAVE } from "./weave.ts";
import { WEAVE_PLAYED } from "./weave-played.ts";
import type { Performance } from "../performed.ts";
import { LEAP } from "./leap.ts";
import { MORPH } from "./morph.ts";
import { ORCHARD } from "./orchard.ts";
import { RESONANCE } from "./resonance.ts";
import { SCENE } from "../scene.ts";
import { ORBITALS } from "./orbitals.ts";
import { BREATH } from "./breath.ts";
import { BLAST, CAMPFIRE, CLOUD, INCENSE } from "./filmed.ts";
import { GILT, INK, MOONRISE, TIDE } from "./surfaces.ts";
import { AFTERNOON, CANDLES, HEART, SIGIL, STORM } from "./pictured.ts";
import { PARTICLES } from "./particles.ts";
import { LIGHT_SHOW } from "./light-show.ts";
import { TESSELLATION } from "./tessellation.ts";
import { RIPPLES } from "./ripples.ts";
import { MANDALA } from "./mandala.ts";
import { HUM } from "./hum.ts";
import { GARDEN } from "./garden.ts";
import { KALEIDOSCOPE } from "./kaleidoscope.ts";
import { COMETS } from "./comets.ts";
import { CHOIR } from "./choir.ts";
import { FIREFLIES } from "./fireflies.ts";
import { DRUMS_SCENE } from "./drums.ts";
import { BUD } from "./bud.ts";
import { DOWNBEAT, DOWNBEAT_SNAPPED } from "./downbeat.ts";
import { WIND_BELLS } from "./windbells.ts";
import { WHALES_SCENE } from "./whales.ts";
import { BARS } from "./bars.ts";
import { LOTUS } from "./lotus.ts";
import { QUILT } from "./quilt.ts";
import { FLYWHEEL } from "./flywheel.ts";
import { RIBBON } from "./ribbon.ts";
import { ECLIPSE } from "./eclipse.ts";
import { DAWN } from "./dawn.ts";
import { LENS } from "./lens.ts";
import { MOIRE } from "./moire.ts";
import { LATTICE } from "./lattice.ts";
import { PEBBLE } from "./pebble.ts";
import { LOCKET } from "./locket.ts";
import { SEASONS } from "./seasons.ts";
import { VIGIL } from "./vigil.ts";
import { IRIS, ROSE, SAW, SHELL, SUNBURST, TAPERED } from "./radial.ts";
import { CURRENT, FAULT_SCENE, LOOM_SCENE, PELT, TISSUE } from "./textures.ts";
import { FUR, LACE, WARP } from "./simple-textures.ts";
import { isMine, mineScenes, rewriteMine, rooted, type MineEntry } from "./mine.ts";
import { coverAt, uncoverAt } from "../behind.ts";
import { leaveFor } from "../opening.ts";
import { isEditable, isPart, isPartKey, ownParts, partAt, partName, partOf, partScene } from "../parts.ts";
import { withCopies } from "../named.ts";

export interface SceneEntry {
  readonly label: string;
  /** What it is and how it answers, for whoever works on it: never shown, as finding out is the novelty of a scene (the owner). */
  readonly about: string;
  readonly scene: SceneDefinition;
  /** Presets of the library's it starts with on its pad, by name, until its sounds are changed: for a scene that is to be played with sounds. */
  readonly sounds?: readonly string[];
  /** Played by itself in a session, by gestures written down, until it is touched. */
  readonly performance?: Performance;
  /** One of the person's own, kept on this device. */
  readonly mine?: boolean;
}

/** The built-in scenes. */
export const BUILT_IN: Readonly<Record<string, SceneEntry>> = {
  circle: { label: "Circle", about: "the circle, with petals behind it and a bead for each beat of a bar: tap four times evenly and it opens, hold to squeeze it, drag to lead it", scene: SCENE },
  sunburst: { label: "Sunburst", about: "rays whose lengths are a wave going round: tap for a leap from where you touch, hold to run it faster", scene: SUNBURST },
  tapered: { label: "Tapered", about: "blades cut to fit, long and short by turns: tap and they trade places, hold and they keep on trading", scene: TAPERED },
  iris: { label: "Iris", about: "blades that lean over a light: hold to close them, tap for a blink, drag to turn them", scene: IRIS },
  rose: { label: "Rose", about: "a curve drawn by the ends of its lines: tap to light it, hold to open one rose through another, drag to turn them", scene: ROSE },
  shell: { label: "Shell", about: "seeds that grow outward for ever: hold to send them back in, tap for light from where you touch", scene: SHELL },
  saw: { label: "Saw blade", about: "teeth that rise and fall as the wheel turns: hold to push it, tap for a shove, let go and it coasts", scene: SAW },
  current: { label: "Current", about: "black and white bands, folded like cloth: tap for waves along them, hold to deepen the folds, drag to part them", scene: CURRENT },
  pelt: { label: "Pelt", about: "a coat that takes its colour from the way it lies: tap to ruffle it, hold to bristle it, drag to comb it", scene: PELT },
  tissue: { label: "Tissue", about: "cells that jostle, always shifting: tap to open them, hold to light their cores, drag and they look at you", scene: TISSUE },
  loom: { label: "Loom", about: "cords woven over and under: tap to pluck them, hold to draw them thin, drag to snag them", scene: LOOM_SCENE },
  fault: { label: "Fault", about: "hard pleats that slip, and shards that turn them inside out: tap for a jolt, hold to grind them, drag to shear them", scene: FAULT_SCENE },
  fur: { label: "Fur", about: "a coat of hairs with waves going through it: tap to turn them over, hold to bristle them, drag to lean them", scene: FUR },
  lace: { label: "Lace", about: "two sheets of crosses that cancel where they meet: tap to spin them, hold to swell them through each other, drag to slide one over the other", scene: LACE },
  warp: { label: "Warp", about: "stars one inside another, black and white, always twisting: tap for a twist outward, hold to sharpen them, drag to lead them", scene: WARP },
  choir: { label: "Choir", about: "six singers under a rose window, with one song between them: tap one and it takes it up, hold it and drag to bend its voice, and wake the rest", scene: CHOIR },
  whales: { label: "Whales", about: "a mother and her calf, each answering what the other sings: tap to call, hold and drag up and down to slide", scene: WHALES_SCENE },
  fireflies: { label: "Fireflies", about: "eight lights, each with a note and a clock of its own, that fall into time by watching one another: hold to gather them, tap to scatter them", scene: FIREFLIES },
  windbells: { label: "Wind bells", about: "five glass bells that ring as they swing, and the evening they light: brush past them, tap one, hold for wind", scene: WIND_BELLS },
  drums: { label: "Drums", about: "four drums on a rug that learn a beat: tap one four times evenly and it goes on, and the others join in", scene: DRUMS_SCENE },
  bud: { label: "Bud", about: "a rhythm game: a face in a flower, and rings that close on it in time with its song. Touch as one meets the rim and petals open, miss and one folds; hold a thick one, gold is worth three; all 32 open is morning, with one to three stars", scene: BUD },
  downbeat: { label: "Downbeat", about: "a wheel of a bar that hears the rhythm it is played: keep one and energy builds, a part at a time, until all goes quiet; the next tap is the drop, made of what was played, and leaves its bar in the sky. Hold for under water, higher taps are higher notes", scene: DOWNBEAT },
  downbeatSnapped: { label: "Downbeat on the beat", about: "Downbeat, but what is tapped clicks at once and its note and light land on the next step of the beat", scene: DOWNBEAT_SNAPPED },
  bars: { label: "Bars", about: "a row of bars to play like keys: tap for a wave, hold for an arpeggio, drag to change its notes", scene: BARS },
  lotus: { label: "Lotus", about: "a flower to breathe with: hold to close its petals, three seconds or more for gold, tap for light", scene: LOTUS },
  quilt: { label: "Quilt", about: "tiles and flowers that gather where you touch: tap for a wave, hold to turn them", scene: QUILT },
  flywheel: { label: "Flywheel", about: "a heavy wheel whose speed plays its light, trails and clicks: hold to push it, let go and it coasts", scene: FLYWHEEL },
  ribbon: { label: "Ribbon", about: "a string of beads that follows your finger and sings as it goes: drag, or tap for a swell", scene: RIBBON },
  eclipse: { label: "Eclipse", about: "three inks that mix over a sun: hold to gather them into an eclipse, tap to part them, drag to move them", scene: ECLIPSE },
  dawn: { label: "Dawn", about: "a landscape in layers: hold to bring the sun up, tap to send up a star, drag the hills past each other", scene: DAWN },
  lens: { label: "Lens", about: "a glass over a field, another world in it: drag to move it, hold to open it, tap for a wave", scene: LENS },
  moire: { label: "Moiré", about: "two sets of rings that cancel where they agree: drag one over the other, hold to grow it", scene: MOIRE },
  lattice: { label: "Lattice", about: "petals that cancel where they cross: tap for a wave, hold to fold them, drag to turn them", scene: LATTICE },
  pebble: { label: "Pebble", about: "a small creature with moods: wake it with two taps, tap in time and it dances, quickly and it hides, hold to soothe it", scene: PEBBLE },
  locket: { label: "Locket", about: "opened in three steps: three taps, a long hold, four steady taps; the wrong touch takes it back a step", scene: LOCKET },
  seasons: { label: "Seasons", about: "a tree in four seasons, three weathers, day and night: tap for the next season, hold for a storm, leave it and night falls", scene: SEASONS },
  vigil: { label: "Vigil", about: "three trials, each a pattern of sparks over a field of its own: tap to strike it, hold to slow all that is in the air, drag to lead it", scene: VIGIL },
  orbitals: { label: "Orbitals", about: "a sun with worlds in day and night, moons, rings and a belt: tap for a flare, hold to draw them in, drag to tilt it", scene: ORBITALS },
  particles: { label: "Particles", about: "a fountain at night: tap for a firework where you touch, hold to pour, let go for a shell, drag to lean it", scene: PARTICLES },
  breath: { label: "Breath", about: "an ember and its smoke, made of images: tap to blow on it, hold to burn it up, drag to lean the smoke", scene: BREATH },
  storm: { label: "Storm", about: "cloud and lightning, made of images: tap for a bolt, hold to gather it, let go and it breaks", scene: STORM },
  candles: { label: "Candles", about: "three candles, made of images: tap to light one or blow it out, hold and it burns tall, drag to lean its flame", scene: CANDLES },
  sigil: { label: "Sigil", about: "a seal of light, made of images: two taps wake it, hold to open it, drag to turn it", scene: SIGIL },
  afternoon: { label: "Afternoon", about: "a window's light on a wall, blended: tap for the next hour, hold for a cloud over the sun, drag to slide the light", scene: AFTERNOON },
  heart: { label: "Heart", about: "a heart that beats: tap in time and it races, hold it and it calms", scene: HEART },
  moonrise: { label: "Moonrise", about: "stars that light one another, and with enough of them the moon: tap, hold, drag", scene: MOONRISE },
  ink: { label: "Ink", about: "drops on paper: hold to wet it, and the ink creeps until it flowers", scene: INK },
  tide: { label: "Tide", about: "light on the sea's floor, and small lights that pass it on: hold for the sun", scene: TIDE },
  gilt: { label: "Gilt", about: "petals of opal and gold: tap to send light round them, hold to close them", scene: GILT },
  campfire: { label: "Campfire", about: "filmed fire: tap to throw sparks, hold and it roars, leave it and it dies to embers", scene: CAMPFIRE },
  blast: { label: "Blast", about: "a ball of fire: tap to set one off, hold to wind it up and let go", scene: BLAST },
  incense: { label: "Incense", about: "one thread of smoke over a bowl: tap to ring it, hold for mist, drag to lean the smoke", scene: INCENSE },
  cloud: { label: "Cloud", about: "a cloud to press: hold to wring the rain from it, let go for a rainbow", scene: CLOUD },
  resonance: { label: "Resonance", about: "a field that rings: up is high, right is rough; one sound opens a light, a different one takes it, twelve and it bursts; a roll winds its ring up, an echo comes from further round each time", scene: RESONANCE, sounds: ["Kick", "Chime", "Snare", "Bubble"] },
  confluence: { label: "Confluence", about: "twelve shapes that change one another by hue, size and outline: alike draw together, opposites part, and where outlines touch they join and sound; full of company, one turns to the other side of the wheel. A finger or a sound is one more: up is high, right is rough; hold to draw its own hues in, twist to stir them", scene: CONFLUENCE, sounds: ["Kick", "Chime", "Riser", "Bubble"] },
  kindling: { label: "Kindling", about: "a state that passes by touch: seeds gather, one too long in the thick of them lights, lights what it touches and is spent, and the fire flings them apart. Tap to light one, hold to draw them in", scene: KINDLING, sounds: ["Kick", "Chime", "Riser", "Bubble"] },
  pursuit: { label: "Pursuit", about: "three kinds that hunt one another round and round, and what is caught changes sides. Tap to change one, hold and they circle", scene: PURSUIT, sounds: ["Kick", "Chime", "Riser", "Bubble"] },
  wells: { label: "Wells", about: "a field of needles bent by wells that draw in or send out; the two sorts seek one another, and touching, both are spent. Tap to turn one over, hold to be one", scene: WELLS_SCENE, sounds: ["Kick", "Chime", "Riser", "Bubble"] },
  crossing: { label: "Crossing", about: "pools sending out rings, and an edge drawn where two are more than either; near they quicken, touching they fall into step, then part. Tap to throw one clear, hold to draw them together", scene: CROSSING, sounds: ["Kick", "Chime", "Riser", "Bubble"] },
  rings: { label: "Rings", about: "one of six pictures of one piece of music (docs/visual-grammar.md): harmony as how patterns fit. Tap for a stone, hold to draw the pools together", scene: RINGS },
  arms: { label: "Arms", about: "the same piece: harmony as ratio, a chord a number of arms. Tap for a wave through them, hold to draw them off true", scene: ARMS },
  chase: { label: "Chase", about: "the same piece: a hunt that is free inside the bar and together on its first beat. Tap to change one, hold to call them", scene: CHASE },
  strands: { label: "Strands", about: "the same piece: music as lines, rising. Tap to pluck them, hold to spread them", scene: STRANDS },
  canon: { label: "Canon", about: "the same piece: one figure passed round six dancers. Tap and each in turn leaps there, hold and all move as one", scene: CANON },
  measure: { label: "Measure", about: "the same piece: squares one in another, twice as large for twice as long. Tap to turn one, hold to let them lean", scene: MEASURE },
  reed: { label: "Reed", about: "one instrument with one movement, after a flute (docs/visual-grammar.md): press to sound it, slide up and down for its eight notes, each the same shape turned a little further, and what was played goes out from it as fast", scene: REED },
  reedPlayed: { label: "Reed, played", about: "the first two lines of the Ode to Joy on Reed, by a finger that only presses and lifts; a touch takes it over", scene: REED, performance: REED_PLAYED },
  weave: { label: "Weave", about: "two instruments that know nothing of each other, ripples and threads, whose crossings the medium keeps (docs/visual-grammar.md): tap for ripples, pull for threads, pull either to space it, its heart to move it, keep still to swell it", scene: WEAVE },
  weavePlayed: { label: "Weave, played", about: "a minute of Weave played by itself, by gestures a hand could make; a touch takes it over", scene: WEAVE, performance: WEAVE_PLAYED },
  overtoneGuided: { label: "Overtone, guided", about: "Overtone with guardrails on where a hand can leave things: at whole waves, and where they fit", scene: OVERTONE_GUIDED },
  overtone: { label: "Overtone", about: "bodies of light with waves round them, heard as those waves (docs/visual-grammar.md): tap for one, draw its edge to change it, its middle to move it, keep still to swell it; two that fit lie still, two that do not shiver", scene: OVERTONE },
  sculpt: { label: "Sculpt", about: "nothing, until it is played (docs/visual-grammar.md): tap round the middle for a note, drag for a tune, hold for a chord and on for a progression, tap the middle to put what was made round and play over it", scene: SCULPT },
  sculptFree: { label: "Sculpt, no rules", about: "the same hands on a figure with none of Sculpt's rules, to compare", scene: SCULPT_FREE },
  morph: { label: "Morph", about: "one shape that is what is heard: high for corners, rough for spikes, loud for size; pinch and twist it, and what rose far enough is kept", scene: MORPH, sounds: ["Riser", "Fall", "Whoosh", "Wide pad"] },
  leap: { label: "Leap", about: "a game: a sound is a leap as high as it is, a rough one breaks blocks; sixteen coins and the sun comes up", scene: LEAP, sounds: ["Kick", "Bubble", "Chime", "Snare"] },
  orchard: { label: "Orchard", about: "a tree: low sounds are rain and it buds, high ones sun and it flowers, rough ones wind and the fruit falls; twelve and the year turns", scene: ORCHARD, sounds: ["Kick", "Chime", "Snare", "Whoosh"] },
  lights: { label: "Light show", about: "a mirror ball in a theatre, each spot in the room thrown by one of its mirrors: tap for a run of light round it, hold for haze, drag to turn it, tap in time and it dances; enough light opens the curtain", scene: LIGHT_SHOW },
  tessellation: { label: "Tessellation", about: "a tiling that becomes others: tap for a wave from the tile touched, hold to fold stars into hexagons, drag to lean it", scene: TESSELLATION },
  ripples: { label: "Ripples", about: "a pond at night, with lilies and a koi: tap to throw a stone, hold for rain, drag to call the koi", scene: RIPPLES },
  hum: { label: "Hum", about: "the circle with a voice: its sound breathes, brightens and drops with it, and its petals show how loud; tap, hold, drag, a bar of four beats", scene: HUM },
  mandala: { label: "Mandala", about: "seven rings of petals that breathe from the middle out: tap to send light through them, hold to round them into circles, drag to twist them", scene: MANDALA },
  garden: { label: "Garden", about: "five flowers asleep under a moon: tap one and it opens for a while, hold to water it, tap the sky for fireflies", scene: GARDEN },
  kaleidoscope: { label: "Kaleidoscope", about: "petals and slivers of glass, their finished picture folded into a mandala: hold to turn it, tap to draw it nearer, drag to make it flow", scene: KALEIDOSCOPE },
  comets: { label: "Comets", about: "lights circling a shoal of sparks, with trails and bloom done to their finished picture: tap to throw the trails out, hold to lengthen them, drag to lead them", scene: COMETS },
};

// A scene kept before it had copies of the library's components it uses (docs/scene-local-plan.md) is given them once, so that from then on they change only when it takes an update.
rewriteMine((scene) => withCopies(scene));
/** The person's scene `name`, and each component of its own that can be edited by itself. */
function entriesOf(name: string, { label, scene }: MineEntry): [string, SceneEntry][] {
  const parts = Object.entries(scene.components ?? {}).filter(([key, it]) => isPartKey(key) && isPart(partName(name, key)) && isEditable(it));
  return [
    [name, { label, about: "your own scene, kept on this device", scene, mine: true }],
    ...parts.map(([key, it]): [string, SceneEntry] => [partName(name, key), { label: it.label ?? "Component", about: `a component of ${label}: a change here is a change everywhere in it`, scene: partScene(partOf(it), scene), mine: true }]),
  ];
}
/** Every scene the page can run: the built-in ones, then the person's own (scenes/mine.ts), as kept when the page loaded. */
export const SCENES: Record<string, SceneEntry> = {
  ...BUILT_IN,
  ...Object.fromEntries(Object.entries(mineScenes()).flatMap(([name, entry]) => entriesOf(name, entry))),
  // Each component, by itself, to edit (parts.ts).
  ...Object.fromEntries(Object.entries(ownParts()).filter(([name, part]) => isPart(name) && isEditable(part)).map(([name, part]) => [name, { label: part.label, about: "a component of the library's: scenes that use it are offered what is changed here", scene: partScene(part), mine: true }])),
};

/** The person's own as they are kept now: edited, made or deleted since the page loaded. */
export function readMine(): void {
  const kept = mineScenes();
  for (const name of Object.keys(SCENES)) if (isMine(name) || (isPart(name) && partAt(name).host !== undefined)) delete SCENES[name];
  for (const [name, entry] of Object.entries(kept)) Object.assign(SCENES, Object.fromEntries(entriesOf(name, entry)));
}

export { isMine, rooted };

const KEPT = "stimmy.scene";

/** The scene the address names, if there is one of that name. */
export function askedScene(): string | undefined {
  const asked = new URLSearchParams(location.search).get("scene");
  return asked !== null && Object.hasOwn(SCENES, asked) ? asked : undefined;
}

/** Whether the address is the studio's: its launcher, or a scene there no longer is. */
export function inStudio(): boolean {
  const asked = new URLSearchParams(location.search);
  return asked.has("studio") || asked.has("scene");
}
/** The studio's own address: its launcher. */
export function studioAt(): URL {
  const url = new URL(location.href);
  url.search = "?studio";
  return url;
}

/** The scene last opened, if there still is one of that name. */
export function lastScene(): string | undefined {
  let kept: string | null = null;
  try { kept = localStorage.getItem(KEPT); } catch { /* storage refused: none */ }
  return kept !== null && Object.hasOwn(SCENES, kept) ? kept : undefined;
}

/** Back to the launcher, over the scene, which is held as it was (behind.ts). `gone`: the scene is deleted, so the page is loaded without it. */
export function goHome(gone = false): void {
  const url = studioAt();
  if (!gone && coverAt(url)) return;
  leaveFor(url, "Opening scenes");
}

/** Run `name` from now on: kept, and the page reloaded on it. */
const ARRIVING = "stimmy.sceneArriving";

/** How a scene is arrived at, in the editor (the owner: "It should always land in the editor") unless Play was what was touched on its card: whether the library opens to add to it (a new scene). */
export interface SceneArriving {
  readonly add?: boolean;
  /** Opened to play, from its card's Play. */
  readonly play?: boolean;
  /** What is chosen as it opens, if not the first thing in it. */
  readonly entity?: string;
  /** Gone to for the main of this component, a group in it. */
  readonly main?: string;
}

/** What the last switch asked of this page, read once. */
export function sceneArriving(): SceneArriving | undefined {
  try {
    const raw = sessionStorage.getItem(ARRIVING);
    sessionStorage.removeItem(ARRIVING);
    return raw === null ? undefined : ((JSON.parse(raw) as SceneArriving | null) ?? undefined);
  } catch {
    return undefined;
  }
}

/** The scene running is now called `name`: opened again, it is that one. */
export function nowScene(name: string): void {
  try { localStorage.setItem(KEPT, name); } catch { /* storage refused: the address carries it */ }
  const url = new URL(location.href);
  url.searchParams.set("scene", name);
  window.history.replaceState(window.history.state, "", url);
}

/** Opens a scene in this page, where none has run in it yet (start.ts); called in the touch that asks for it. */
type OpensHere = (name: string, url: URL) => () => void;
let opensHere: OpensHere | undefined;
/** The page is the launcher's alone: the first scene opened runs in it, as `opens` has it. */
export function openHere(opens: OpensHere): void {
  opensHere = opens;
}

/** Go to the scene `name`; `from`, the picture of it that was touched; `mode`, what it opens in. The one held behind the launcher goes on, and the first one opened runs in the launcher's own page; another is another page. */
export function pickScene(name: string, arriving?: SceneArriving, from?: Element, mode: "edit" | "play" = "edit"): void {
  try { localStorage.setItem(KEPT, name); } catch { /* storage refused: the address carries it */ }
  const there = new URL(location.href);
  there.searchParams.delete("studio");
  there.searchParams.set("scene", name);
  if (arriving === undefined && uncoverAt(name, there, mode)) return;
  try {
    if (arriving !== undefined || mode === "play") sessionStorage.setItem(ARRIVING, JSON.stringify({ ...arriving, ...(mode === "play" ? { play: true } : {}) }));
  } catch { /* storage refused: the page opens as it would */ }
  // One just made is not among those there were as the page loaded.
  const label = SCENES[name]?.label ?? mineScenes()[name]?.label ?? "";
  const open = arriving === undefined ? opensHere?.(name, there) : undefined;
  if (open !== undefined) opensHere = undefined;
  leaveFor(there, `Opening ${label}`.trimEnd(), { name, mode, from }, open);
}
