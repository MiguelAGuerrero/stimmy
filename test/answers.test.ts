// What the scenes answer a tap with, and how large a pattern stands (step 456).
import assert from "node:assert/strict";
import { test } from "node:test";
import { LIBRARY } from "../src/library/index.ts";
import { createScene, stepScene } from "../src/scene/index.ts";
import { standingScale } from "../web/room.ts";
import { PATTERNS } from "../web/session.ts";
import { WIND_BELLS } from "../web/scenes/windbells.ts";

test("a pattern stands to the top and the bottom of any window higher than it is wide", () => {
  for (const [width, height] of [[390, 844], [360, 640], [768, 1024], [430, 932]] as const) {
    for (const [name, tall] of Object.entries(PATTERNS)) {
      const scale = standingScale(width, height, tall);
      assert.ok(tall * scale >= height - 1e-6, `${name} at ${width} by ${height}`);
    }
  }
});

test("a tap on the air sends the wind bells away from it, the nearest furthest", () => {
  const swung = (tapped: boolean) => {
    const world = createScene(WIND_BELLS, LIBRARY);
    for (let k = 0; k < 40; k++) {
      const down = tapped && k > 2 && k < 14;
      stepScene(world, down ? [{ to: ["evening"], input: "hit", value: 0.8 }, { to: ["evening"], input: "hitAcross", value: 0 }] : [], 1 / 120);
    }
    return [1, 2, 3, 4, 5].map((n) => world.entities[`bell ${n}`]!.state.nodes.at!.output as number);
  };
  const [still, blown] = [swung(false), swung(true)];
  const went = blown.map((at, i) => at - still[i]!);
  assert.ok(went[0]! < -0.1 && went[1]! < went[0]!, `to the left: ${went}`);
  assert.ok(went[3]! > went[4]! && went[4]! > 0.1, `to the right: ${went}`);
});
