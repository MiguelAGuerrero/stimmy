// A value along a shape: a property a kind says may curve (`ComponentKind.curves`),
// written as a formula that reads `along`, 0 at one end of the shape and 1 at
// the other, is that formula at each of the kind's points. The points are
// properties of their own, so all else (what moves a copy, what is drawn) takes
// them as it does any other; the property itself is then what is added to all.

import type { ComponentKind } from "./entity.ts";
import { namesIn, withOwn, type Formula, type OwnFunctions } from "./formula.ts";

/** What a formula along a shape reads. */
export const ALONG_SHAPE = "along";

/** The property that keeps the point `k`, from 1, of the curve `name`. */
export const pointOf = (name: string, k: number): string => `${name}${k}`;

/** `properties` with each curve written at its points; as they were where none is one. */
export function curved(properties: Readonly<Record<string, Formula>> | undefined, kind: ComponentKind, functions: OwnFunctions | undefined): Readonly<Record<string, Formula>> | undefined {
  if (kind.curves === undefined || properties === undefined) return properties;
  let out = properties;
  for (const [name, points] of Object.entries(kind.curves)) {
    const written = properties[name];
    if (typeof written !== "string") continue;
    const text = withOwn(written, functions);
    if (!namesIn(text).includes(ALONG_SHAPE)) continue;
    out = { ...out, [name]: 0, ...Object.fromEntries(Array.from({ length: points }, (_, k) => [pointOf(name, k + 1), text.replace(/(?<![\w.])along(?![\w.])/g, `(${k} / ${points - 1})`)])) };
  }
  return out;
}
