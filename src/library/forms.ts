// A form's presets: the superformula's numbers for shapes that have names
// (docs/components-plan.md, "Form"). Each is a form with its points, pinch and
// round set; anything between two of them is a form too.
//
//   r(θ) = ( |cos(mθ/4)|^round + |sin(mθ/4)|^round )^(−1/pinch),  m = points
//
// normalised so that its farthest point is the form's radius (`formPeak`).

/** The superformula's three numbers, as a form's properties name them. */
export interface FormNumbers {
  readonly points: number;
  readonly pinch: number;
  readonly round: number;
}

export const FORMS: Readonly<Record<string, FormNumbers & { readonly about: string }>> = {
  circle: { points: 0, pinch: 1, round: 1, about: "no points" },
  flower: { points: 6, pinch: 1, round: 3, about: "six round lobes" },
  star: { points: 5, pinch: 0.6, round: 0.6, about: "five curved points" },
  petal: { points: 2, pinch: 0.7, round: 0.7, about: "a leaf, pointed at both ends, upright" },
  squircle: { points: 4, pinch: 12, round: 12, about: "a square with round corners" },
  gear: { points: 16, pinch: 2, round: 4, about: "sixteen short teeth" },
  blob: { points: 3, pinch: 4.5, round: 10, about: "a soft triangle" },
  drop: { points: 1, pinch: 0.5, round: 0.5, about: "a drop, its point up" },
};

/** The superformula's radius at `theta` (radians), before it is normalised. */
export function superformula(points: number, pinch: number, round: number, theta: number): number {
  const m = Math.round(points);
  if (m <= 0) return 1;
  const a = Math.max(Math.abs(Math.cos((m * theta) / 4)), 1e-6);
  const b = Math.max(Math.abs(Math.sin((m * theta) / 4)), 1e-6);
  return Math.pow(Math.pow(a, round) + Math.pow(b, round), -1 / pinch);
}

const peaks = new Map<string, number>();

/** The superformula's farthest radius for these numbers, over a whole turn: what its radius is divided by. Kept, as it is asked every frame. */
export function formPeak(points: number, pinch: number, round: number): number {
  const m = Math.round(points);
  if (m <= 0) return 1;
  const key = `${m} ${pinch.toFixed(3)} ${round.toFixed(3)}`;
  let peak = peaks.get(key);
  if (peak === undefined) {
    peak = 0;
    // One lobe repeats every 4π/m; sample it finely.
    const span = (4 * Math.PI) / m;
    for (let j = 0; j <= 512; j++) peak = Math.max(peak, superformula(m, pinch, round, (j / 512) * span));
    if (peaks.size > 4096) peaks.clear();
    peaks.set(key, peak);
  }
  return peak;
}
