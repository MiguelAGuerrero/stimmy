// Draw one circle from stepped properties.
//
// This file is a consumer of the modulation library, not part of it. The
// sliders and the hold button only record their current values. A loop reads
// them once per display frame, steps the patch by the time that has passed,
// copies the property values into shader inputs, and draws.

import * as THREE from "three/webgpu";
import { exp, float, length, max, mix, positionLocal, smoothstep, uniform, vec3 } from "three/tsl";
import type { Patch } from "../src/link.ts";
import { createState, step } from "../src/step.ts";

const patch: Patch = {
  properties: {
    radius: { rest: 1, range: { min: 0.25, max: 2 } },
    // The rate limit stands in for a safety rule: no link can make it flash.
    glow: { rest: 0, range: { min: 0, max: 1 }, maxRate: 4 },
  },
  links: [
    { from: "loudness", to: "radius", scale: 0.5 },
    { from: "loudness", to: "glow", scale: 1 },
    { from: "charge", to: "radius", scale: -0.25 },
    { from: "press", to: "radius", scale: 0.75, transition: { duration: 0.35, curve: "easeOut" } },
    { from: "press", to: "glow", scale: 0.5, transition: { duration: 0.6, curve: "easeInOut" } },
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
const pressButton = document.querySelector<HTMLButtonElement>("#press")!;
/** 1 while the button is held down, 0 otherwise. */
let press = 0;
const readout = document.querySelector<HTMLElement>("#readout")!;

const state = createState(patch);
const inputs: Record<string, number> = { loudness: 0, charge: 0, press: 0 };
const data = document.querySelector<HTMLElement>("#data")!;
const graph = document.querySelector<HTMLCanvasElement>("#graph")!.getContext("2d")!;

/** Longest step the loop will take, so a background tab does not return with one huge step. */
const MAX_STEP = 0.1;
const HISTORY_SECONDS = 4;
const history: { time: number; wanted: number[]; value: number[] }[] = [];
const propertyNames = Object.keys(patch.properties);
const graphColors = ["#7fb0ff", "#ffc46b"];
let lastFrame: number | undefined;

function frame(now: number): void {
  const dt = lastFrame === undefined ? 0 : Math.min((now - lastFrame) / 1000, MAX_STEP);
  lastFrame = now;
  for (const [name, slider] of Object.entries(sliders)) inputs[name] = slider.valueAsNumber;
  inputs.press = press;
  const values = step(patch, state, inputs, dt);
  radius.value = values.radius ?? 0;
  glow.value = values.glow ?? 0;
  renderer.render(scene, camera);
  showData(dt);
  requestAnimationFrame(frame);
}

const f = (n: number): string => (n < 0 ? "" : " ") + n.toFixed(3);

function showData(dt: number): void {
  for (const slider of Object.values(sliders)) {
    slider.nextElementSibling!.textContent = slider.valueAsNumber.toFixed(2);
  }
  readout.textContent = `radius ${radius.value.toFixed(2)}   glow ${glow.value.toFixed(2)}`;

  const lines: string[] = [`time ${state.time.toFixed(2)} s   step ${(dt * 1000).toFixed(1)} ms`, "", "INPUTS"];
  for (const [name, value] of Object.entries(inputs)) lines.push(`  ${name.padEnd(9)}${f(value)}`);
  lines.push("", "LINKS               target    now");
  patch.links.forEach((link, i) => {
    const linkState = state.links[i]!;
    lines.push(`  ${(link.from + " > " + link.to).padEnd(18)}${f(linkState.target)} ${f(linkState.contribution)}`);
    for (const task of linkState.tasks) {
      const progress = Math.min(task.age / link.transition!.duration, 1);
      lines.push(`    task  delta${f(task.delta)}  ${(progress * 100).toFixed(0).padStart(3)}%`);
    }
  });
  lines.push("", "PROPERTIES          wanted    value");
  for (const name of propertyNames) {
    lines.push(`  ${name.padEnd(18)}${f(state.wanted[name]!)} ${f(state.values[name]!)}`);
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
}

await renderer.init();
function setPress(value: number): void {
  if (press === value) return;
  press = value;
  pressButton.classList.toggle("down", value === 1);
}
pressButton.addEventListener("pointerdown", (event) => {
  pressButton.setPointerCapture(event.pointerId);
  setPress(1);
});
pressButton.addEventListener("pointerup", () => setPress(0));
pressButton.addEventListener("pointercancel", () => setPress(0));
pressButton.addEventListener("keydown", (event) => {
  if (event.key === " " || event.key === "Enter") setPress(1);
});
pressButton.addEventListener("keyup", () => setPress(0));
pressButton.addEventListener("blur", () => setPress(0));
window.addEventListener("resize", resize);
resize();
requestAnimationFrame(frame);

// Which drawing interface was chosen, for checking on real devices.
const backend = renderer.backend as { isWebGPUBackend?: boolean };
document.body.dataset.backend = backend.isWebGPUBackend ? "webgpu" : "webgl2";
