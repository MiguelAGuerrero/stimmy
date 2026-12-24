// The curves a segment may follow (src/scene/curves.ts), as a person reads
// and sees them: wherever one is picked, they are the same names and pictures.

import { CURVES, segmentValue, type Curve, type CurvePoint } from "../../src/scene/index.ts";

export const CURVE_NAMES: Readonly<Record<Curve, string>> = { linear: "Linear", in: "Ease in", out: "Ease out", smooth: "Smooth", step: "Step", wobble: "Wobble", wave: "Wave" };
/** A curve's picture, drawn from the curve itself. */
const picture = (curve: Curve) => {
  const [a, b]: CurvePoint[] = [{ at: 0, value: 0, curve, waves: 2, wobble: { cycles: 3, depth: 0.3, damping: 1.6 } }, { at: 1, value: 1 }];
  let d = "";
  for (let k = 0; k <= 36; k++) d += `${k === 0 ? "M" : "L"}${4 + k} ${(24 - 20 * Math.min(1.1, Math.max(0, segmentValue(a!, b!, k / 36)))).toFixed(1)}`;
  return `<svg viewBox="0 0 44 28" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
};
export const CURVE_PICTURES = Object.fromEntries([...CURVES, "wave" as const].map((curve) => [curve, picture(curve)])) as Readonly<Record<Curve, string>>;
