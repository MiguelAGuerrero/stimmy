// Draw one circle from resolved properties.
//
// This file is a consumer of the modulation library, not part of it. It reads
// two sliders and one hold button as inputs, resolves the patch, and copies the resulting property
// values into shader inputs. There is still no time: a picture is drawn only
// when an input or the window size changes.

import * as THREE from "three/webgpu";
import { exp, float, length, max, mix, positionLocal, smoothstep, uniform, vec3 } from "three/tsl";
import { resolve, type Patch } from "../src/link.ts";

const patch: Patch = {
  properties: {
    radius: { rest: 1, range: { min: 0.25, max: 2 } },
    glow: { rest: 0, range: { min: 0, max: 1 } },
  },
  links: [
    { from: "loudness", to: "radius", scale: 0.5 },
    { from: "loudness", to: "glow", scale: 1 },
    { from: "charge", to: "radius", scale: -0.25 },
    { from: "press", to: "radius", scale: 0.75 },
    { from: "press", to: "glow", scale: 0.5 },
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

function draw(): void {
  const inputs: Record<string, number> = {};
  for (const [name, slider] of Object.entries(sliders)) {
    inputs[name] = slider.valueAsNumber;
    slider.nextElementSibling!.textContent = slider.valueAsNumber.toFixed(2);
  }
  inputs.press = press;
  const values = resolve(patch, inputs);
  radius.value = values.radius ?? 0;
  glow.value = values.glow ?? 0;
  readout.textContent = `radius ${radius.value.toFixed(2)}   glow ${glow.value.toFixed(2)}`;
  renderer.render(scene, camera);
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
  draw();
}

await renderer.init();
for (const slider of Object.values(sliders)) slider.addEventListener("input", draw);
function setPress(value: number): void {
  if (press === value) return;
  press = value;
  pressButton.classList.toggle("down", value === 1);
  draw();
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

// Which drawing interface was chosen, for checking on real devices.
const backend = renderer.backend as { isWebGPUBackend?: boolean };
document.body.dataset.backend = backend.isWebGPUBackend ? "webgpu" : "webgl2";
