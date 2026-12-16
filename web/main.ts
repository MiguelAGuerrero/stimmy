// Draw one circle from stepped properties.
//
// This file is a consumer of the modulation library, not part of it. The
// sliders and the buttons only record their current values. A loop reads
// them once per display frame, steps the patch by the time that has passed,
// copies the property values into shader inputs, and draws. When nothing is
// changing the loop does no stepping and no drawing.

import * as THREE from "three/webgpu";
import { exp, float, length, max, mix, positionLocal, smoothstep, uniform, vec3 } from "three/tsl";
import type { Envelope, Patch } from "../src/link.ts";
import { adsr, compile, type NodeSpec } from "../src/graph.ts";
import type { NodeState } from "../src/step.ts";
import { createState, isSettled, step } from "../src/step.ts";

const PULSE: Envelope = {
  attack: { duration: 0.06, curve: "easeOut" },
  decay: { duration: 0.45, curve: "easeOut" },
  sustain: 0,
  release: { duration: 0.45, curve: "easeOut" },
};

const patch: Patch = {
  properties: {
    radius: { rest: 1, range: { min: 0.25, max: 2 } },
    // The rate limit stands in for a safety rule: no link can make it flash.
    glow: { rest: 0, range: { min: 0, max: 1 }, maxRate: 4 },
  },
  nodes: {
    // One gate per button, shared by everything the button drives.
    pressGate: { kind: "gate", from: "press" },
    tapGate: { kind: "gate", from: "tap" },
    // Anticipation and drop: holding slowly compresses the circle and builds its
    // glow; releasing cuts the build and springs it back out past rest. The two
    // envelopes differ in shape, so they stay separate.
    buildAndSpring: adsr("pressGate", {
      attack: { duration: 2.5, curve: "easeOut" }, sustain: 1, release: { duration: 0.8, curve: "elasticOut" },
    }),
    buildAndFade: adsr("pressGate", {
      attack: { duration: 2.5, curve: "easeIn" }, sustain: 1, release: { duration: 0.25, curve: "easeOut" },
    }),
    // A pulse: sustain 0, so it rises and returns whether the tap is short or
    // held. One envelope, shared by radius and glow.
    pulse: adsr("tapGate", PULSE),
  },
  links: [
    { from: "loudness", to: "radius", scale: 0.5 },
    { from: "loudness", to: "glow", scale: 1 },
    { from: "charge", to: "radius", scale: -0.25 },
    { from: "buildAndSpring", to: "radius", scale: -0.5 },
    { from: "buildAndFade", to: "glow", scale: 0.9 },
    { from: "pulse", to: "radius", scale: 0.35 },
    { from: "pulse", to: "glow", scale: 0.4 },
  ],
};

/** Height of the visible area in the same units as the radius property. */
const VIEW_HEIGHT = 5;
/** Phones are limited by pixel count, so never draw above twice base resolution. */
const MAX_PIXEL_RATIO = 2;

const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const renderer = new THREE.WebGPURenderer({ canvas, antialias: true });
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera();
camera.position.z = 1;

// Shader inputs: one per property.
const radius = uniform(1);
const glow = uniform(0);

// The circle is drawn by distance from the centre of a square, so its edge and
// its glow stay smooth at any size.
const distance = length(positionLocal.xy);
const edge = float(0.01);
const disc = smoothstep(radius.add(edge), radius.sub(edge), distance);
const halo = exp(max(distance.sub(radius), 0).mul(-3)).mul(glow);
const discColor = mix(vec3(0.35, 0.55, 0.95), vec3(1, 1, 1), glow.clamp(0, 1).mul(0.6));
const haloColor = vec3(0.3, 0.5, 1).mul(halo);

const material = new THREE.MeshBasicNodeMaterial();
material.colorNode = mix(haloColor, discColor, disc);
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(VIEW_HEIGHT * 4, VIEW_HEIGHT * 4), material));

const sliders = {
  loudness: document.querySelector<HTMLInputElement>("#loudness")!,
  charge: document.querySelector<HTMLInputElement>("#charge")!,
};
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
const data = document.querySelector<HTMLElement>("#data")!;
const graph = document.querySelector<HTMLCanvasElement>("#graph")!.getContext("2d")!;

/** Longest step the loop will take, so a background tab does not return with one huge step. */
const MAX_STEP = 0.1;
const HISTORY_SECONDS = 4;
const history: { time: number; wanted: number[]; value: number[] }[] = [];
const propertyNames = Object.keys(patch.properties);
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
    inputs[name] = value;
  }
  if (!changed && isSettled(state)) {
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
  const values = step(patch, state, inputs, dt);
  const t1 = performance.now();
  radius.value = values.radius ?? 0;
  glow.value = values.glow ?? 0;
  renderer.render(scene, camera);
  const t2 = performance.now();
  showData(dt);
  timing.step = t1 - t0;
  timing.draw = t2 - t1;
  timing.panel = performance.now() - t2;
}

const program = compile(patch);
const nodeSpecs = new Map(program.order.map(({ id, spec }) => [id, spec]));

/** Add a node's lines to the panel: its values, and its phase or tasks. */
function describeNode(lines: string[], id: string, spec: NodeSpec, node: NodeState, nested = false): void {
  const indent = nested ? "    " : "  ";
  if (!nested) lines.push(`${indent}${(id + " (" + spec.kind + ")").padEnd(28)}${f(node.target)} ${f(node.output)}`);
  const es = node.envelope;
  if (spec.kind === "envelope" && es !== undefined) {
    const phase = spec.phases[es.phase]!;
    const progress = phase.kind === "ramp"
      ? `${(Math.min(es.age / Math.max(phase.duration, 1e-9), 1) * 100).toFixed(0).padStart(3)}%`
      : "";
    lines.push(`${indent}  phase ${es.phase.padEnd(8)} level${f(es.level)}  ${progress}`);
  }
  if (spec.kind === "transition") {
    for (const task of node.tasks ?? []) {
      const progress = Math.min(task.age / spec.duration, 1);
      lines.push(`${indent}  task  delta${f(task.delta)}  ${(progress * 100).toFixed(0).padStart(3)}%`);
    }
  }
}

const f = (n: number): string => (n < 0 ? "" : " ") + n.toFixed(3);

function showData(dt: number): void {
  for (const slider of Object.values(sliders)) {
    slider.nextElementSibling!.textContent = slider.valueAsNumber.toFixed(2);
  }
  readout.textContent = `radius ${radius.value.toFixed(2)}   glow ${glow.value.toFixed(2)}`;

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
    "INPUTS",
  ];
  for (const [name, value] of Object.entries(inputs)) lines.push(`  ${name.padEnd(9)}${f(value)}`);
  lines.push("", "NODES                         target    now");
  for (const { id, spec, explicit } of program.order) {
    if (explicit) describeNode(lines, id, spec, state.nodes[id]!);
  }
  lines.push("", "LINKS                         target    now");
  program.links.forEach(({ link, envelope, transition }, i) => {
    const view = state.links[i]!;
    lines.push(`  ${(link.from + " > " + link.to).padEnd(28)}${f(view.target)} ${f(view.contribution)}`);
    for (const id of [envelope, transition]) {
      if (id !== undefined) describeNode(lines, "", nodeSpecs.get(id)!, state.nodes[id]!, true);
    }
  });
  lines.push("", "PROPERTIES                    wanted    value");
  for (const name of propertyNames) {
    lines.push(`  ${name.padEnd(28)}${f(state.wanted[name]!)} ${f(state.values[name]!)}`);
  }
  data.textContent = lines.join("\n");

  history.push({
    time: state.time,
    wanted: propertyNames.map((name) => state.wanted[name]!),
    value: propertyNames.map((name) => state.values[name]!),
  });
  while (history[0]!.time < state.time - HISTORY_SECONDS) history.shift();
  const { width, height } = graph.canvas;
  graph.clearRect(0, 0, width, height);
  propertyNames.forEach((name, p) => {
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
  const halfHeight = VIEW_HEIGHT / 2;
  const halfWidth = halfHeight * (width / height);
  camera.left = -halfWidth;
  camera.right = halfWidth;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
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
  button.addEventListener("keyup", () => setHeld(name, button, false));
  button.addEventListener("blur", () => setHeld(name, button, false));
}
// Which drawing interface was chosen, for checking on real devices.
const backend = renderer.backend as { isWebGPUBackend?: boolean };
document.body.dataset.backend = backend.isWebGPUBackend ? "webgpu" : "webgl2";

window.addEventListener("resize", resize);
resize();
requestAnimationFrame(frame);
