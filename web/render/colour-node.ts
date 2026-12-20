// Colour in the shader: OKLCH to linear RGB, as `oklchToLinear` in colour.ts
// does on the CPU (the reference; the same constants and the same rule for a
// colour too vivid for the screen). Converting on the GPU keeps it off the
// CPU's frame, where it was a third of the drawing's cost
// (docs/performance-plan.md, C). Worked out in the vertex stage, so four
// times a shape, not once a pixel.

import { clamp, cos, float, Fn, If, Loop, max, min, sin, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";

type F = Node<"float">;

/** Linear RGB from OKLab, each channel cubed as colour.ts does (a cube, not `pow`, which is undefined below 0 on the GPU). */
function oklabToLinear(l: F, a: F, b: F): Node<"vec3"> {
  const cube = (x: F) => x.mul(x).mul(x);
  const l_ = cube(l.add(a.mul(0.3963377774)).add(b.mul(0.2158037573)));
  const m_ = cube(l.sub(a.mul(0.1055613458)).sub(b.mul(0.0638541728)));
  const s_ = cube(l.sub(a.mul(0.0894841775)).sub(b.mul(1.291485548)));
  return vec3(
    l_.mul(4.0767416621).sub(m_.mul(3.3077115913)).add(s_.mul(0.2309699292)),
    l_.mul(-1.2684380046).add(m_.mul(2.6097574011)).sub(s_.mul(0.3413193965)),
    l_.mul(-0.0041960863).sub(m_.mul(0.7034186147)).add(s_.mul(1.707614701)),
  );
}

/** True (1) when every channel is on the screen, within colour.ts's margin. */
function inGamut(rgb: Node<"vec3">): Node<"bool"> {
  return min(rgb.x, min(rgb.y, rgb.z)).greaterThanEqual(-1e-6).and(max(rgb.x, max(rgb.y, rgb.z)).lessThanEqual(1 + 1e-6));
}

/**
 * The linear RGB for an OKLCH colour (l, c, h in degrees). A colour too vivid
 * for the screen keeps its lightness and hue and loses chroma until it fits,
 * by halving 20 times, as on the CPU.
 */
export const oklchToLinearNode = Fn(([lch]: [Node<"vec3">]) => {
  const l = clamp(lch.x, 0, 1);
  const turn = lch.z.mul(Math.PI / 180);
  const [ca, sa] = [cos(turn), sin(turn)];
  const at = (c: F) => oklabToLinear(l, ca.mul(c), sa.mul(c));
  const c = max(lch.y, 0).toVar();
  If(inGamut(at(c)).not(), () => {
    const low = float(0).toVar();
    Loop(20, () => {
      const mid = low.add(c).mul(0.5);
      If(inGamut(at(mid)), () => {
        low.assign(mid);
      }).Else(() => {
        c.assign(mid);
      });
    });
    c.assign(low);
  });
  return clamp(at(c), 0, 1);
});
