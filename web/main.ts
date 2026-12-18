// Draw one circle from stepped properties, in CSS pixels.
//
// This file is a consumer of the modulation library, not part of it. The
// sliders and the buttons only record their current values. A loop reads
// them once per display frame, steps the patch by the time that has passed,
// copies the property values into shader inputs, and draws. When nothing is
// changing the loop does no stepping and no drawing.

import * as THREE from "three/webgpu";
import { abs, exp, float, length, max, mix, positionLocal, smoothstep, uniform, vec3 } from "three/tsl";
import type { Envelope, Patch } from "../src/link.ts";
import { compile } from "../src/graph.ts";
import { adsr, countWithin, excitedState, gate, oscillator, transition, wobble } from "../src/presets/index.ts";
import { resolve } from "../src/link.ts";
import { createState, isSettled, step } from "../src/step.ts";
import { colourChange, hexToOklch, oklchToLinear } from "./colour.ts";
import { createPool, isLive, stepPool } from "../src/pool.ts";
import { holderPatch, metronomePatch } from "./sources.ts";
import type { State } from "../src/step.ts";
import { checkEvents, collectEvents, react, type Event, type EventRule, type Reaction } from "../src/events.ts";
import { RING_LIFE, ringPatch } from "./rings.ts";

const PULSE: Envelope = {
  attack: { duration: 0.06, curve: "easeOut" },
  decay: { duration: 0.45, curve: "easeOut" },
  sustain: 0,
  release: { duration: 0.45, curve: "easeOut" },
};

/** The circle's resting colour, a soft blue, and red, both as OKLCH. */
const BLUE = { l: 0.812, c: 0.086, h: 258.2 };
const RED = hexToOklch("#ff0000");
/** Blue to red: hue turns the short way, through purple, not through green. */
const TO_RED = colourChange(BLUE, RED);
/** Red above this radius, in CSS pixels. */
const BIG = 115;

const PRESS = { on: "pressGate.on", off: "pressGate.off" };
const TAP = { on: "tapGate.on", off: "tapGate.off" };

const patch: Patch = {
  properties: {
    // CSS pixels.
    radius: { rest: 80, range: { min: 20, max: 160 } },
    // The rate limit stands in for a safety rule: no link can make it flash.
    glow: { rest: 0, range: { min: 0, max: 1 }, maxRate: 4 },
    // The fill colour in OKLCH, one property per channel. Hue has no range: it
    // goes round a circle, and the renderer reads it that way.
    "fill.l": { rest: BLUE.l, range: { min: 0, max: 1 } },
    "fill.c": { rest: BLUE.c, range: { min: 0, max: 0.37 } },
    "fill.h": { rest: BLUE.h },
  },
  // Every node below is a preset that expands into primitives.
  nodes: {
    // One gate per button, shared by everything the button drives.
    ...gate("pressGate", "press"),
    ...gate("tapGate", "tap"),
    // Anticipation and drop: holding slowly compresses the circle and builds its
    // glow; releasing cuts the build and springs it back out past rest. The two
    // envelopes differ in shape, so they stay separate.
    // While held at full compression it trembles, to show the tension.
    ...adsr("buildAndSpring", PRESS, {
      attack: { duration: 2.5, curve: "easeOut" }, sustain: 1, release: { duration: 0.8, curve: "elasticOut" },
    }, { sustain: wobble(1, 0.05, 0.16) }),
    ...adsr("buildAndFade", PRESS, {
      attack: { duration: 2.5, curve: "easeIn" }, sustain: 1, release: { duration: 0.25, curve: "easeOut" },
    }),
    // A pulse: sustain 0, so it rises and returns whether the tap is short or
    // held. One envelope, shared by radius and glow.
    ...adsr("pulse", TAP, PULSE),
    // History: the last four taps. Taps less than 1.2 seconds apart build on
    // each other: every recent tap beyond the first makes the pulse bigger.
    taps: { op: "history", when: "tapGate.on", size: 4 },
    ...countWithin("flurry", "taps", 4, 1.2),
    "flurry.extra": { op: "add", a: "flurry", b: -1 },
    "flurry.clamped": { op: "clamp", x: "flurry.extra", min: 0, max: 3 },
    burst: { op: "multiply", a: "pulse", b: "flurry.clamped" },
    // The component's state. A tap that completes four evenly spaced taps (a
    // bar of 4/4) is a detection: it enters "excited", where the hue swings
    // 60 degrees either way in time with the beat. Excited ends 3 seconds
    // after the last detection, then the hue settles back.
    ...excitedState("mood", { taps: "taps", tapOn: "tapGate.on" }),
    // A tap gated by the component's state: "mood=excited" reads 1 while the
    // mood group is in its excited phase. Only these taps wake rings.
    excitedTap: { op: "multiply", a: "tapGate.on", b: "mood=excited" },
    // Breathing: one slow cycle every 4.5 seconds on the circle's own clock,
    // whatever the inputs are doing.
    ...oscillator("breath", { low: 0, high: 1, period: 4.5 }),
    // A derived state: big while the radius, as drawn, is above BIG. It reads
    // the radius property itself, after its range.
    big: { op: "compare", a: "radius", test: ">", b: BIG },
    // Fades in and out over 0.3 seconds, and drives every colour channel.
    ...transition("redness", "big", 0.3, "easeInOut"),
  },
  links: [
    { from: "breath", to: "radius", scale: 6.4 },
    { from: "breath", to: "glow", scale: 0.12 },
    { from: "loudness", to: "radius", scale: 40 },
    { from: "loudness", to: "glow", scale: 1 },
    { from: "charge", to: "radius", scale: -20 },
    { from: "buildAndSpring", to: "radius", scale: -40 },
    { from: "buildAndFade", to: "glow", scale: 0.9 },
    { from: "pulse", to: "radius", scale: 28 },
    { from: "pulse", to: "glow", scale: 0.4 },
    { from: "burst", to: "radius", scale: 14 },
    { from: "burst", to: "glow", scale: 0.1 },
    { from: "redness", to: "fill.l", scale: TO_RED.l },
    { from: "redness", to: "fill.c", scale: TO_RED.c },
    { from: "redness", to: "fill.h", scale: TO_RED.h },
    { from: "mood", to: "fill.h", scale: 1 },
  ],
};

/** Larger than any screen, in CSS pixels: the square the circle is drawn on. */
const CANVAS_SPAN = 8000;
/** Phones are limited by pixel count, so never draw above twice base resolution. */
const MAX_PIXEL_RATIO = 2;

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera();
camera.position.z = 1;

// Shader inputs. The fill's three OKLCH channels arrive as one linear RGB colour.
const radius = uniform(80);
const glow = uniform(0);
const fill = uniform(new THREE.Color(...oklchToLinear(BLUE)));

// A signed distance field: for every pixel, its distance from the circle's
// edge in CSS pixels, negative inside. The fill, its soft edge and the glow
// are all drawn from that one number.
const distance = length(positionLocal.xy).sub(radius);
const edge = float(1);
const disc = smoothstep(edge, edge.negate(), distance);
const halo = exp(max(distance, 0).mul(-1 / 27)).mul(glow);
const discColor = mix(fill, vec3(1, 1, 1), glow.clamp(0, 1).mul(0.6));
const haloColor = fill.mul(halo);

// Ring components: a pool of instances of the ring patch, all made up front
// and resting invisible. Each tap wakes the next one, starting at the
// circle's radius.
const RINGS = 4;
const rings = createPool(ringPatch, RINGS, RING_LIFE);
const pools = { rings };

// Events: which of the circle's flags matter, and what each carries. A tap
// carries the circle's radius; a beat (a detection of a steady bar of four)
// carries its tempo; an excited tap is a tap while the mood is excited.
// Reactions: only an excited tap wakes a ring, starting at the circle's
// radius. Tap and beat have no reaction; they are reported in the debug panel.
const EVENTS: EventRule[] = [
  { name: "tap", when: "tapGate.on", carry: { from: "radius" } },
  { name: "beat", when: "mood.detected", carry: { tempo: "mood.beat" } },
  { name: "excited tap", when: "excitedTap", carry: { from: "radius" } },
];
const REACTIONS: Reaction[] = [{ on: "excited tap", wake: "rings" }];
checkEvents(patch, EVENTS, REACTIONS, pools);
/** The latest events, newest first, with what each woke. */
const eventLog: { event: Event; woke: string[] }[] = [];
const EVENT_LOG_SIZE = 8;
const ringRadius = uniform(new THREE.Vector4());
const ringAlpha = uniform(new THREE.Vector4());
// Each ring is a distance field too: distance from a circle's outline. A
// 2 px line plus a soft glow, in the circle's colour, faded by its alpha.
const centre = length(positionLocal.xy);
const ringLight = (["x", "y", "z", "w"] as const)
  .map((slot) => {
    const away = abs(centre.sub(ringRadius[slot]));
    const line = smoothstep(float(2), float(0.5), away).add(exp(away.mul(-1 / 10)).mul(0.35));
    return line.mul(ringAlpha[slot]);
  })
  .reduce((sum, ring) => sum.add(ring));
const ringColor = fill.mul(ringLight);

const material = new THREE.MeshBasicNodeMaterial();
material.colorNode = mix(haloColor.add(ringColor), discColor, disc);
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(CANVAS_SPAN, CANVAS_SPAN), material));

const sliders = {
  loudness: document.querySelector<HTMLInputElement>("#loudness")!,
  charge: document.querySelector<HTMLInputElement>("#charge")!,
};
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

/** Button inputs: 1 while held down, 0 otherwise. */
const buttons = {
  press: document.querySelector<HTMLButtonElement>("#press")!,
  tap: document.querySelector<HTMLButtonElement>("#tap")!,
};
const held: Record<string, boolean> = { press: false, tap: false };
/**
 * Set when a button goes down, cleared once a frame has read it. A tap that
 * starts and ends between two frames still counts as on for one step.
 */
const pressedSinceLastFrame: Record<string, boolean> = { press: false, tap: false };
const readout = document.querySelector<HTMLElement>("#readout")!;

const state = createState(patch);
const inputs: Record<string, number> = { loudness: 0, charge: 0, press: 0, tap: 0 };
/** What the hand alone gives each button input this frame, before sources. */
const hand: Record<string, number> = { press: 0, tap: 0 };
const data = document.querySelector<HTMLElement>("#data")!;
const debugPanel = document.querySelector<HTMLElement>("#debug")!;
const debugToggle = document.querySelector<HTMLButtonElement>("#debugToggle")!;
// Hidden by default on narrow screens such as phones, where it would cover the circle.
if (window.innerWidth < 760) debugPanel.classList.add("hidden");
debugToggle.addEventListener("click", () => debugPanel.classList.toggle("hidden"));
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
  for (const [name, slider] of Object.entries(sliders)) {
    if (inputs[name] !== slider.valueAsNumber) changed = true;
    inputs[name] = slider.valueAsNumber;
  }
  for (const name of Object.keys(buttons)) {
    const value = held[name] || pressedSinceLastFrame[name] ? 1 : 0;
    pressedSinceLastFrame[name] = false;
    if (inputs[name] !== value) changed = true;
    hand[name] = value;
    inputs[name] = value;
  }
  // A source that is on changes over time by itself, so never rest while one is.
  if (sources.some((source) => source.state)) changed = true;
  if (!changed && isSettled(state) && !rings.instances.some((ring) => isLive(rings, ring))) {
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
  const values = step(patch, state, inputs, dt);
  const events = collectEvents(state, EVENTS);
  const woken = react(events, REACTIONS, pools);
  for (const event of events) {
    const woke = woken.filter((w) => w.event === event).map((w) => `${w.pool} ${w.instance}`);
    eventLog.unshift({ event, woke });
  }
  eventLog.length = Math.min(eventLog.length, EVENT_LOG_SIZE);
  stepPool(rings, dt);
  const t1 = performance.now();
  radius.value = values.radius ?? 0;
  glow.value = values.glow ?? 0;
  fill.value.setRGB(...oklchToLinear({ l: values["fill.l"]!, c: values["fill.c"]!, h: values["fill.h"]! }));
  const ringValues = rings.instances.map((ring) => ring.state.values);
  ringRadius.value.set(...(ringValues.map((v) => v.radius!) as [number, number, number, number]));
  ringAlpha.value.set(...(ringValues.map((v) => v.alpha!) as [number, number, number, number]));
  renderer.render(scene, camera);
  const t2 = performance.now();
  showData(dt);
  timing.step = t1 - t0;
  timing.draw = t2 - t1;
  timing.panel = performance.now() - t2;
}

const program = compile(patch);
/** The nodes worth showing: those named in the patch, not the parts presets and links expand into. */
const shownNodes = program.order.filter(({ id }) => !id.includes(".") && !id.startsWith("link ") && !(id in patch.properties));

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

/** The component's state: its mood phase, the beat it detected, and how long since. */
function describeComponent(): string[] {
  const mood = state.nodes.mood!.group!;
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
  for (const slider of [...Object.values(sliders), ...sources.flatMap((source) => Object.values(source.settings))]) {
    slider.nextElementSibling!.textContent = slider.valueAsNumber.toFixed(2);
  }
  readout.textContent =
    `radius ${radius.value.toFixed(0)} px   glow ${glow.value.toFixed(2)}   hue ${(((state.values["fill.h"]! % 360) + 360) % 360).toFixed(0)}°`;
  // The rest is only worth computing while the panel is showing.
  if (debugPanel.classList.contains("hidden")) return;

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
    "COMPONENT",
    ...describeComponent(),
    "",
    `POOL  rings, ${rings.instances.filter((ring) => isLive(rings, ring)).length} of ${RINGS} live`,
    ...rings.instances.map((ring, i) =>
      `  ring ${i}   ${isLive(rings, ring) ? "live   " : "resting"}  r ${ring.state.values.radius!.toFixed(0).padStart(3)} px  alpha ${ring.state.values.alpha!.toFixed(2)}`),
    "",
    "EVENTS (latest first)",
    ...(eventLog.length === 0 ? ["  none yet"] : eventLog.map(({ event, woke }) => {
      const carried = Object.entries(event.values).map(([name, v]) => `${name} ${v.toFixed(2)}`).join(" ");
      const ago = `${(state.time - event.time).toFixed(1)} s ago`.padStart(10);
      return `  ${ago}  ${event.name.padEnd(11)} ${carried.padEnd(13)} ${woke.length ? "→ " + woke.join(", ") : "-"}`;
    })),
    "",
    "SOURCES",
    ...sources.map(describeSource),
    "",
    "INPUTS                 hand and sources: the larger wins",
  ];
  for (const [name, value] of Object.entries(inputs)) {
    const parts = name in hand
      ? [`hand ${hand[name]}`, ...sources.filter((s) => s.drives === name && s.state).map((s) => `${s.name} ${s.value}`)]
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

function resize(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  // One unit is one CSS pixel, with the origin at the centre of the screen.
  camera.left = -width / 2;
  camera.right = width / 2;
  camera.top = height / 2;
  camera.bottom = -height / 2;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.setSize(width, height, false);
  needsDraw = true;
}

await renderer.init();
function setHeld(name: string, button: HTMLButtonElement, down: boolean): void {
  if (held[name] === down) return;
  held[name] = down;
  if (down) pressedSinceLastFrame[name] = true;
  button.classList.toggle("down", down);
}
for (const [name, button] of Object.entries(buttons)) {
  button.addEventListener("pointerdown", (event) => {
    button.setPointerCapture(event.pointerId);
    setHeld(name, button, true);
  });
  button.addEventListener("pointerup", () => setHeld(name, button, false));
  button.addEventListener("pointercancel", () => setHeld(name, button, false));
  button.addEventListener("keydown", (event) => {
    if (event.key === " " || event.key === "Enter") setHeld(name, button, true);
  });
  button.addEventListener("keyup", (event) => {
    if (event.key === " " || event.key === "Enter") setHeld(name, button, false);
  });
  button.addEventListener("blur", () => setHeld(name, button, false));
}
// Keyboard: one key per button, held like the button, so both can be used at
// once. F holds "build", J taps; a key held down does not repeat.
const KEYS: Record<string, keyof typeof buttons> = { f: "press", j: "tap" };
window.addEventListener("keydown", (event) => {
  const name = KEYS[event.key.toLowerCase()];
  if (name === undefined || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  setHeld(name, buttons[name], true);
});
window.addEventListener("keyup", (event) => {
  const name = KEYS[event.key.toLowerCase()];
  if (name !== undefined) setHeld(name, buttons[name], false);
});
// A key released while the window is not focused is never reported: let go of everything.
window.addEventListener("blur", () => {
  for (const [name, button] of Object.entries(buttons)) setHeld(name, button, false);
});
// Which drawing interface was chosen, for checking on real devices.
const backend = renderer.backend as { isWebGPUBackend?: boolean };
document.body.dataset.backend = backend.isWebGPUBackend ? "webgpu" : "webgl2";

window.addEventListener("resize", resize);
resize();
requestAnimationFrame(frame);
