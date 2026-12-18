// Shapes: how the renderer draws an entity, by name. An entity's definition
// names its shape (`shape: "disc"`); the engine does not read it. Each shape
// lists the properties it draws from, which the entity must expose, and makes
// the three.js objects for one entity.
//
// Every shape is a signed distance field in CSS pixels, drawn on a square just
// large enough for it, centred where the entity is placed. Layers keep the
// old single shader's look: glows and rings add light (layer 0 and 1), and a
// disc's body is laid over them (layer 2).

import * as THREE from "three/webgpu";
import { abs, exp, float, length, max, mix, positionWorld, smoothstep, uniform, vec3 } from "three/tsl";
import { oklchToLinear } from "./colour.ts";
import type { Position } from "../../src/scene/index.ts";

export interface Shape {
  /** Added to the stage once; shown and hidden with `show`. */
  readonly objects: readonly THREE.Mesh[];
  /** Draw it with these exposed values, centred at `at` (scene pixels, y down). */
  update(values: Readonly<Record<string, number>>, at: Position): void;
  show(on: boolean): void;
}

export interface ShapeKind {
  /** The properties it draws from: the entity must expose each one. */
  readonly properties: readonly string[];
  readonly make: () => Shape;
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

/** A filled circle with a soft edge, lightened by glow, and a halo of glow around it. */
function disc(): Shape {
  const centre = uniform(new THREE.Vector3());
  const radius = uniform(0);
  const glow = uniform(0);
  const fill = uniform(new THREE.Color());
  // Distance from the edge in CSS pixels, negative inside.
  const distance = length(positionWorld.xy.sub(centre.xy)).sub(radius);
  const edge = float(1);
  const inside = smoothstep(edge, edge.negate(), distance);
  const halo = layer(fill.mul(exp(max(distance, 0).mul(-1 / 27)).mul(glow)), undefined, THREE.AdditiveBlending, 0);
  const body = layer(mix(fill, vec3(1, 1, 1), glow.clamp(0, 1).mul(0.6)), inside, THREE.NormalBlending, 2);
  return {
    objects: [halo, body],
    update(values, at) {
      radius.value = values.radius!;
      glow.value = values.glow!;
      setFill(fill, values);
      centre.value.set(at.x, -at.y, 0);
      put(body, at, values.radius! + 2);
      // The halo fades to nothing within about 250 px of the edge.
      put(halo, at, values.radius! + 250);
    },
    show(on) {
      halo.visible = body.visible = on;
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

export const SHAPES: Readonly<Record<string, ShapeKind>> = {
  disc: { properties: ["radius", "glow", "fill.l", "fill.c", "fill.h"], make: disc },
  ring: { properties: ["radius", "alpha", "fill.l", "fill.c", "fill.h"], make: ring },
};
