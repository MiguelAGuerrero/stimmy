/// <reference types="vite/client" />
// Draw one circle from stepped properties, in CSS pixels.
//
// This file is a consumer of the modulation library, not part of it. Gestures
// on the circle, the inspector's sliders and the keys only record what is
// held and set. A loop reads them once per display frame, steps the scene by
// the time that has passed, copies the exposed values into shader inputs, and
// draws. When nothing is changing the loop does no stepping and no drawing.
//
// The editor around it is in ui/: a toolbar whose buttons open one panel at a
// time in a sheet at the bottom (inspector, behaviours, sources, debug).

import * as THREE from "three/webgpu";
import { abs, exp, float, length, max, mix, positionLocal, smoothstep, uniform, vec2, vec3 } from "three/tsl";
import type { Patch, State } from "../src/core/index.ts";
import { compile, resolve, createState, step } from "../src/core/index.ts";
import { oklchToLinear } from "./render/colour.ts";
import { CIRCLE } from "./entities/circle.ts";
import { createHand } from "./ui/hand.ts";
import { attachGestures } from "./ui/gestures.ts";
import { attachToolbar } from "./ui/toolbar.ts";
import { renderInspector, type Inspector } from "./ui/inspector.ts";
import { renderBehaviours } from "./ui/behaviours.ts";
import { SCENE } from "./scene.ts";
import { LIBRARY } from "../src/library/index.ts";
import { isLive, createScene, stepScene, replaceEntity, moveEntity, isSceneSettled, type EntityDefinition, exposedValues, type SceneEvent } from "../src/scene/index.ts";
import { holderPatch, metronomePatch } from "./sources/index.ts";

/** Larger than any screen, in CSS pixels: the square the circle is drawn on. */
const CANVAS_SPAN = 8000;
/** Phones are limited by pixel count, so never draw above twice base resolution. */
const MAX_PIXEL_RATIO = 2;

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
const stage = new THREE.Scene();
const camera = new THREE.OrthographicCamera();
camera.position.z = 1;

// Shader inputs. The fill's three OKLCH channels arrive as one linear RGB colour.
const radius = uniform(80);
/** Where the circle is, in the camera's units: CSS pixels from the scene's origin, y up. */
const circleAt = uniform(new THREE.Vector2());
const glow = uniform(0);
const REST = CIRCLE.properties;
const fill = uniform(new THREE.Color(...oklchToLinear({ l: REST["fill.l"].rest, c: REST["fill.c"].rest, h: REST["fill.h"].rest })));

// A signed distance field: for every pixel, its distance from the circle's
// edge in CSS pixels, negative inside. The fill, its soft edge and the glow
// are all drawn from that one number.
const distance = length(positionLocal.xy.sub(circleAt)).sub(radius);
const edge = float(1);
const disc = smoothstep(edge, edge.negate(), distance);
const halo = exp(max(distance, 0).mul(-1 / 27)).mul(glow);
const discColor = mix(fill, vec3(1, 1, 1), glow.clamp(0, 1).mul(0.6));
const haloColor = fill.mul(halo);

// The scene (scene.ts), run by the scene module with the library's names.
// The circle is its one entity. The editor changes its behaviours and its
// definition while it runs (see `rebuild`).
const world = createScene(SCENE, LIBRARY);
/** The entity the inspector, the behaviours panel and the keys act on. */
const selected = "circle";
// The circle as it runs, for the renderer and the debug panel; refreshed when its behaviours change.
let circle = world.entities.circle!.entity;
let patch = circle.patch;
let state = world.entities.circle!.state;
// Rings: the scene's ring template, its instances made up front and resting
// invisible. A route spawns one on every excited tap (scene.ts). The shader
// draws four, the template's size.
const ringTemplate = world.templates.ring!;
const rings = ringTemplate.pool;

// Events: entities announce them (their surfaces), and the scene's routes say
// what they cause (scene.ts). They are reported in the debug panel.
/** The latest events, newest first, with what each woke. */
const eventLog: { event: SceneEvent; did: string[] }[] = [];
const EVENT_LOG_SIZE = 8;
const ringRadius = uniform(new THREE.Vector4());
const ringAlpha = uniform(new THREE.Vector4());
/** Each ring's centre, x and y in four slots each, in the camera's units. */
const ringX = uniform(new THREE.Vector4());
const ringY = uniform(new THREE.Vector4());
// Each ring is a distance field too: distance from a circle's outline. A
// 2 px line plus a soft glow, in the circle's colour, faded by its alpha.
const ringLight = (["x", "y", "z", "w"] as const)
  .map((slot) => {
    const fromCentre = length(positionLocal.xy.sub(vec2(ringX[slot], ringY[slot])));
    const away = abs(fromCentre.sub(ringRadius[slot]));
    const line = smoothstep(float(2), float(0.5), away).add(exp(away.mul(-1 / 10)).mul(0.35));
    return line.mul(ringAlpha[slot]);
  })
  .reduce((sum, ring) => sum.add(ring));
const ringColor = fill.mul(ringLight);

const material = new THREE.MeshBasicNodeMaterial();
material.colorNode = mix(haloColor.add(ringColor), discColor, disc);
stage.add(new THREE.Mesh(new THREE.PlaneGeometry(CANVAS_SPAN, CANVAS_SPAN), material));

/** Inputs given by gesture (and keys); every other input on an entity's surface gets a slider. */
const GESTURES = ["tap", "press"];
/** What the inspector's sliders give each entity, by input. */
const given: Record<string, Record<string, number>> = {};
for (const [name, live] of Object.entries(world.entities)) {
  given[name] = Object.fromEntries(Object.entries(live.entity.exposes.inputs ?? {}).filter(([input]) => !GESTURES.includes(input)).map(([input, range]) => [input, range.min]));
}
/**
 * Sources: patches that tap or hold on their own. While one is on, it is
 * stepped every frame with its sliders as its inputs, and the input it drives
 * is the larger of it and the hand. Switching one on starts it afresh.
 */
interface Source {
  readonly name: string;
  readonly patch: Patch;
  /** The input it drives, and the property of its patch with the same name. */
  readonly drives: "tap" | "press";
  /** The node holding its cycle (see `cycle`), shown in the debug panel. */
  readonly cycle: string;
  readonly toggle: HTMLInputElement;
  readonly settings: Readonly<Record<string, HTMLInputElement>>;
  state?: State;
  value: number;
}
const field = (id: string) => document.querySelector<HTMLInputElement>(`#${id}`)!;
const sources: Source[] = [
  { name: "metronome", patch: metronomePatch, drives: "tap", cycle: "beat", toggle: field("metronomeOn"), settings: { period: field("period") }, value: 0 },
  { name: "holder", patch: holderPatch, drives: "press", cycle: "hand", toggle: field("holderOn"), settings: { hold: field("hold"), release: field("release") }, value: 0 },
];
for (const source of sources) {
  source.toggle.addEventListener("change", () => {
    if (source.toggle.checked) source.state = createState(source.patch);
    else delete source.state;
    source.value = 0;
    needsDraw = true;
  });
}

/** What fingers and keys are holding, per entity. */
const hand = createHand();

const inputs: Record<string, number> = { loudness: 0, charge: 0, press: 0, tap: 0 };
/** What the hand alone gives each gesture input this frame, before sources. */
const handNow: Record<string, number> = { press: 0, tap: 0 };
const data = document.querySelector<HTMLElement>("#data")!;
const graph = document.querySelector<HTMLCanvasElement>("#graph")!.getContext("2d")!;

/** Longest step the loop will take, so a background tab does not return with one huge step. */
const MAX_STEP = 0.1;
const HISTORY_SECONDS = 4;
const history: { time: number; wanted: number[]; value: number[] }[] = [];
const propertyNames = Object.keys(patch.properties);
/** The properties drawn in the graph, each scaled to its range. */
const graphed = ["radius", "glow"];
const graphColors = ["#7fb0ff", "#ffc46b"];
let lastFrame: number | undefined;
/** Set when the picture is out of date for a reason other than the patch, such as a resize. */
let needsDraw = true;
/** Milliseconds spent in each part of the last active frame, and recent gaps between frames. */
const timing = { step: 0, draw: 0, panel: 0, gaps: [] as number[], frames: 0, skipped: 0 };

function frame(now: number): void {
  requestAnimationFrame(frame);
  let changed = needsDraw;
  for (const [name, value] of Object.entries(given.circle!)) {
    if (inputs[name] !== value) changed = true;
    inputs[name] = value;
  }
  for (const name of GESTURES) {
    const value = hand.read("circle", name);
    if (inputs[name] !== value) changed = true;
    handNow[name] = value;
    inputs[name] = value;
  }
  // A source that is on changes over time by itself, so never rest while one is.
  if (sources.some((source) => source.state)) changed = true;
  if (!changed && isSceneSettled(world)) {
    // Idle: time still passes, so the next active step is one frame long, not
    // zero (which would swallow a tap) and not the whole pause.
    lastFrame = now;
    timing.skipped++;
    return;
  }
  needsDraw = false;
  const dt = lastFrame === undefined ? 0 : Math.min((now - lastFrame) / 1000, MAX_STEP);
  if (lastFrame !== undefined) {
    timing.gaps.push(now - lastFrame);
    if (timing.gaps.length > 60) timing.gaps.shift();
  }
  lastFrame = now;
  timing.frames++;

  const t0 = performance.now();
  for (const source of sources) {
    if (!source.state) continue;
    const settings = Object.fromEntries(Object.entries(source.settings).map(([name, input]) => [name, input.valueAsNumber]));
    source.value = step(source.patch, source.state, settings, dt)[source.drives]!;
    inputs[source.drives] = Math.max(inputs[source.drives]!, source.value);
  }
  // The scene steps every entity on its own inputs; the hand and the sources
  // feed the circle's.
  const { events, routed } = stepScene(world, { circle: inputs }, dt);
  // The renderer reads only what the circle exposes.
  const values = exposedValues(circle, state);
  for (const event of events) {
    const did = routed.filter((r) => r.event === event).map((r) => ("instance" in r ? `${r.route.spawn} ${r.instance}` : `${r.route.give.to} ${r.route.give.input} ${r.value}`));
    eventLog.unshift({ event, did });
  }
  eventLog.length = Math.min(eventLog.length, EVENT_LOG_SIZE);
  const t1 = performance.now();
  radius.value = values.radius ?? 0;
  glow.value = values.glow ?? 0;
  fill.value.setRGB(...oklchToLinear({ l: values["fill.l"]!, c: values["fill.c"]!, h: values["fill.h"]! }));
  // The renderer reads only what a ring exposes.
  const ringValues = rings.instances.map((ring) => exposedValues(ringTemplate.entity, ring.state));
  ringRadius.value.set(...(ringValues.map((v) => v.radius!) as [number, number, number, number]));
  ringAlpha.value.set(...(ringValues.map((v) => v.alpha!) as [number, number, number, number]));
  // Positions: the scene's y points down, the camera's up.
  const at = world.placed.circle!;
  circleAt.value.set(at.x, -at.y);
  ringX.value.set(...(ringTemplate.placed.map((p) => p.x) as [number, number, number, number]));
  ringY.value.set(...(ringTemplate.placed.map((p) => -p.y) as [number, number, number, number]));
  renderer.render(stage, camera);
  const t2 = performance.now();
  showData(dt);
  timing.step = t1 - t0;
  timing.draw = t2 - t1;
  timing.panel = performance.now() - t2;
}

let program = compile(patch);
/** The nodes worth showing: those named in the patch, not the parts presets and links expand into. */
const named = () => program.order.filter(({ id }) => !id.includes(".") && !id.startsWith("link ") && !(id in patch.properties));
let shownNodes = named();

/**
 * Rebuild the circle while it runs, with new behaviours or a new definition:
 * the scene carries over the memory of every node that did not change. Then
 * update what depends on it: the events, the debug panel's nodes, the open panel.
 */
function rebuild(change: { definition?: EntityDefinition; behaviours?: string[] }): void {
  const live = replaceEntity(world, "circle", change);
  circle = live.entity;
  patch = circle.patch;
  state = live.state;
  program = compile(patch);
  shownNodes = named();
  showPanel(toolbar.open);
  needsDraw = true;
}

// The editor: the toolbar, and the panels it opens.
const inspectorPanel = document.querySelector<HTMLElement>("#inspector")!;
const behavioursPanel = document.querySelector<HTMLElement>("#behaviours")!;
let inspector: Inspector | undefined;
/** Build the open panel for the selected entity; the others are left as they are. */
function showPanel(open: string | null): void {
  const live = world.entities[selected]!;
  inspector = undefined;
  if (open === "inspector") {
    inspector = renderInspector(inspectorPanel, selected, live, {
      gestures: GESTURES,
      inputValue: (input) => given[selected]![input]!,
      setInput: (input, value) => (given[selected]![input] = value),
      setDefinition: (definition) => rebuild({ definition }),
      original: SCENE.entities.circle.definition,
      setPosition: (position) => {
        moveEntity(world, selected, position);
        needsDraw = true;
      },
    });
    inspector.update(live);
  }
  if (open === "behaviours") renderBehaviours(behavioursPanel, selected, live, (behaviours) => rebuild({ behaviours }));
  needsDraw = true;
}
const sheet = document.querySelector<HTMLElement>("#sheet")!;
const toolbar = attachToolbar(document.querySelector("#toolbar")!, sheet, showPanel);
document.querySelector("#selected")!.textContent = selected;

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

/** The circle's insides: its mood phase, the beat it detected, and how long since. */
function describeMood(): string[] {
  if (!state.nodes.mood) return ["  excitement not assigned: no mood"];
  const mood = state.nodes.mood.group!;
  const beat = state.nodes["mood.beat"]!.output;
  const since = state.nodes["mood.since"]!.output;
  const steady = state.nodes["mood.rhythm"]!.output === 1;
  const label = mood.phase === "settle" ? "settling" : mood.phase;
  return [
    `  state      ${label}`,
    `  last 4     ${steady ? "steady" : "not steady"}`,
    `  beat       ${beat.toFixed(2)} s  ${Math.round(60 / beat)} BPM`,
    `  detected   ${since >= 3 ? "3+ s ago" : since.toFixed(1) + " s ago"}`,
  ];
}

/** One line per source: on or off, what it gives now, and when it next changes. */
function describeSource(source: Source): string {
  const head = `  ${source.name.padEnd(10)} ${source.drives.padEnd(6)}`;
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
  for (const slider of sources.flatMap((source) => Object.values(source.settings))) {
    slider.nextElementSibling!.textContent = slider.valueAsNumber.toFixed(2);
  }
  inspector?.update(world.entities[selected]!);
  // The rest is only worth computing while the panel is showing.
  if (toolbar.open !== "debug") return;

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
    `  canvas           ${canvas.width} x ${canvas.height} px  (${document.body.dataset.backend ?? "?"})`,
    "",
    "SURFACE (what the circle shows the scene)",
    `  properties  ${circle.exposes.properties.join(", ")}`,
    `  events      ${Object.keys(circle.exposes.events).join(", ")}`,
    "",
    "INSIDE THE CIRCLE (debug only: not readable by the scene)",
    ...describeMood(),
    "",
    `TEMPLATE  ring, ${rings.instances.filter((ring) => isLive(rings, ring)).length} of ${rings.instances.length} live`,
    ...rings.instances.map((ring, i) =>
      `  ring ${i}   ${isLive(rings, ring) ? "live   " : "resting"}  r ${ring.state.values.radius!.toFixed(0).padStart(3)} px  alpha ${ring.state.values.alpha!.toFixed(2)}`),
    "",
    "EVENTS (latest first)",
    ...(eventLog.length === 0 ? ["  none yet"] : eventLog.map(({ event, did }) => {
      const carried = Object.entries(event.values).map(([name, v]) => `${name} ${v.toFixed(2)}`).join(" ");
      const ago = `${(world.time - event.time).toFixed(1)} s ago`.padStart(10);
      const who = event.instance === undefined ? event.entity : `${event.entity} ${event.instance}`;
      return `  ${ago}  ${who.padEnd(7)} ${event.name.padEnd(11)} ${carried.padEnd(13)} ${did.length ? "→ " + did.join(", ") : "-"}`;
    })),
    "",
    "SOURCES",
    ...sources.map(describeSource),
    "",
    "INPUTS                 hand and sources: the larger wins",
  ];
  for (const [name, value] of Object.entries(inputs)) {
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
  const settles = resolve(patch, inputs);
  lines.push("", "PROPERTIES                 settles   wanted    value");
  for (const name of propertyNames) {
    lines.push(`  ${name.padEnd(25)}${f(settles[name]!)} ${f(state.wanted[name]!)} ${f(state.values[name]!)}`);
  }
  data.textContent = lines.join("\n");

  history.push({
    time: state.time,
    wanted: graphed.map((name) => state.wanted[name]!),
    value: graphed.map((name) => state.values[name]!),
  });
  while (history[0]!.time < state.time - HISTORY_SECONDS) history.shift();
  const { width, height } = graph.canvas;
  graph.clearRect(0, 0, width, height);
  graphed.forEach((name, p) => {
    const range = patch.properties[name]!.range ?? { min: 0, max: 1 };
    for (const [key, lineWidth] of [["wanted", 1], ["value", 3]] as const) {
      graph.beginPath();
      for (const sample of history) {
        const x = width * (1 - (state.time - sample.time) / HISTORY_SECONDS);
        const y = height - 8 - (height - 16) * ((sample[key][p]! - range.min) / (range.max - range.min));
        graph.lineTo(x, y);
      }
      graph.strokeStyle = graphColors[p % graphColors.length]!;
      graph.lineWidth = lineWidth;
      graph.stroke();
    }
  });
}

/**
 * Where the scene's origin is on screen, in CSS pixels from the top left: the
 * middle of the screen, or of the part above the sheet while one is open, so
 * the circle is never hidden behind a panel.
 */
function origin(): { x: number; y: number } {
  const free = window.innerHeight - (sheet.hidden ? 0 : sheet.getBoundingClientRect().height);
  return { x: window.innerWidth / 2, y: free / 2 };
}

/** The size and centre last laid out, so a resize that changes neither does nothing. */
let laidOut = "";
function resize(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  // One unit is one CSS pixel, with the origin at `origin()`.
  const { y } = origin();
  const layout = `${width} ${height} ${y} ${window.devicePixelRatio}`;
  if (layout === laidOut) return;
  laidOut = layout;
  camera.left = -width / 2;
  camera.right = width / 2;
  camera.top = y;
  camera.bottom = y - height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.setSize(width, height, false);
  needsDraw = true;
}

await renderer.init();
// Gestures: a touch on the circle taps it; held, it holds (ui/gestures.ts).
attachGestures(canvas, hand, {
  hit: (x, y) => {
    // Where the circle is on screen: the scene's origin plus its position. A
    // small circle is still easy to touch.
    const reach = Math.max((state.values.radius ?? 0) + 12, 44);
    const centre = origin();
    const at = world.placed.circle!;
    return Math.hypot(x - centre.x - at.x, y - centre.y - at.y) <= reach ? "circle" : undefined;
  },
});
// Keyboard: F holds and J taps the selected entity, so both can be used at
// once. A key held down does not repeat; keys typed into a field are not gestures.
const KEYS: Record<string, string> = { f: "press", j: "tap" };
const typing = (event: KeyboardEvent) => event.target instanceof HTMLInputElement && event.target.type !== "checkbox" && event.target.type !== "range";
window.addEventListener("keydown", (event) => {
  const input = KEYS[event.key.toLowerCase()];
  if (input === undefined || event.repeat || event.metaKey || event.ctrlKey || event.altKey || typing(event)) return;
  hand.set(selected, input, `key ${event.key.toLowerCase()}`, true);
});
window.addEventListener("keyup", (event) => {
  const input = KEYS[event.key.toLowerCase()];
  if (input !== undefined) hand.set(selected, input, `key ${event.key.toLowerCase()}`, false);
});
// A key released while the window is not focused is never reported: let go of everything.
window.addEventListener("blur", () => hand.releaseAll());
// Which drawing interface was chosen, for checking on real devices.
const backend = renderer.backend as { isWebGPUBackend?: boolean };
document.body.dataset.backend = backend.isWebGPUBackend ? "webgpu" : "webgl2";

window.addEventListener("resize", resize);
// The sheet opening, closing or changing height moves the scene's centre.
new ResizeObserver(() => resize()).observe(sheet);
resize();
requestAnimationFrame(frame);

// Offline and installable: the service worker (public/sw.js) stores the page
// and its files. Only in the built site: in development it would serve stale
// files.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch((error) => console.warn("no offline support:", error));
}
