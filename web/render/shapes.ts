// Shapes: how the renderer draws each component kind, by the kind's name. What
// a kind's properties are is said once, by the kind (src/library/components.ts);
// a shape only makes the three.js objects for one component and draws them
// from those properties.
//
// Every shape is a signed distance field in CSS pixels, drawn on a square just
// large enough for it, centred where the entity is placed. Layers keep the
// old single shader's look: glows and rings add light (layer 0 and 1), and a
// disc's body is laid over them (layer 2).

import * as THREE from "three/webgpu";
import { abs, exp, float, length, max, positionWorld, smoothstep, uniform } from "three/tsl";
import { oklchToLinear } from "./colour.ts";
import type { Position } from "../../src/scene/index.ts";

export interface Shape {
  /** Added to the stage once; shown and hidden with `show`. */
  readonly objects: readonly THREE.Mesh[];
  /** Draw it with these exposed values, centred at `at` (scene pixels, y down). */
  update(values: Readonly<Record<string, number>>, at: Position): void;
  show(on: boolean): void;
}

const square = new THREE.PlaneGeometry(1, 1);

/** A mesh on a unit square, scaled and moved each frame; transparent, not depth tested. */
type ColourNode = NonNullable<THREE.MeshBasicNodeMaterial["colorNode"]>;
type OpacityNode = NonNullable<THREE.MeshBasicNodeMaterial["opacityNode"]>;

function layer(colour: ColourNode, opacity: OpacityNode | undefined, blending: THREE.Blending, order: number): THREE.Mesh {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false });
  material.colorNode = colour;
  if (opacity !== undefined) material.opacityNode = opacity;
  material.blending = blending;
  const mesh = new THREE.Mesh(square, material);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  return mesh;
}

/** Place `mesh` at `at`, as a square reaching `extent` pixels each way. The camera's y points up. */
function put(mesh: THREE.Mesh, at: Position, extent: number): void {
  mesh.position.set(at.x, -at.y, 0);
  mesh.scale.set(extent * 2, extent * 2, 1);
}

/** The fill colour from an entity's three OKLCH properties. */
function setFill(fill: { value: THREE.Color }, values: Readonly<Record<string, number>>): void {
  fill.value.setRGB(...oklchToLinear({ l: values["fill.l"]!, c: values["fill.c"]!, h: values["fill.h"]! }));
}

/** A filled circle with a soft edge. */
function disc(): Shape {
  const centre = uniform(new THREE.Vector3());
  const radius = uniform(0);
  const fill = uniform(new THREE.Color());
  // Distance from the edge in CSS pixels, negative inside.
  const distance = length(positionWorld.xy.sub(centre.xy)).sub(radius);
  const edge = float(1);
  const inside = smoothstep(edge, edge.negate(), distance);
  const body = layer(fill, inside, THREE.NormalBlending, 2);
  return {
    objects: [body],
    update(values, at) {
      radius.value = values.radius!;
      setFill(fill, values);
      centre.value.set(at.x, -at.y, 0);
      put(body, at, values.radius! + 2);
    },
    show(on) {
      body.visible = on;
    },
  };
}

/**
 * Soft light, added over what is beneath it: inside its radius it lightens
 * toward white (by 0.6 of its strength, at full); outside, its colour fades
 * by e every `spread` pixels. Laid over a disc of its own colour, it is the
 * disc's old look: a body whitened by glow, and a halo of glow around it.
 */
function glow(): Shape {
  const centre = uniform(new THREE.Vector3());
  const radius = uniform(0);
  const strength = uniform(0);
  const spread = uniform(27);
  const fill = uniform(new THREE.Color());
  const distance = length(positionWorld.xy.sub(centre.xy)).sub(radius);
  const inside = smoothstep(float(1), float(-1), distance);
  const outward = fill.mul(exp(max(distance, 0).div(spread).negate()));
  const lighten = fill.mul(-0.6).add(0.6);
  const mesh = layer(outward.mul(inside.oneMinus()).add(lighten.mul(inside)).mul(strength.clamp(0, 1)), undefined, THREE.AdditiveBlending, 3);
  return {
    objects: [mesh],
    update(values, at) {
      radius.value = values.radius!;
      strength.value = values.strength!;
      spread.value = values.spread!;
      setFill(fill, values);
      centre.value.set(at.x, -at.y, 0);
      // It fades to nothing within about nine spreads of its radius.
      put(mesh, at, values.radius! + values.spread! * 9.3);
    },
    show(on) {
      mesh.visible = on;
    },
  };
}

/** A thin glowing outline: a 2 px line plus a soft glow, faded by alpha. */
function ring(): Shape {
  const centre = uniform(new THREE.Vector3());
  const radius = uniform(0);
  const alpha = uniform(0);
  const fill = uniform(new THREE.Color());
  const away = abs(length(positionWorld.xy.sub(centre.xy)).sub(radius));
  const line = smoothstep(float(2), float(0.5), away).add(exp(away.mul(-1 / 10)).mul(0.35));
  const mesh = layer(fill.mul(line.mul(alpha)), undefined, THREE.AdditiveBlending, 1);
  return {
    objects: [mesh],
    update(values, at) {
      radius.value = values.radius!;
      alpha.value = values.alpha!;
      setFill(fill, values);
      centre.value.set(at.x, -at.y, 0);
      put(mesh, at, values.radius! + 60);
    },
    show(on) {
      mesh.visible = on;
    },
  };
}

/** How each component kind is drawn, by its name. */
export const SHAPES: Readonly<Record<string, () => Shape>> = { disc, ring, glow };
