// Formulas in the library (docs/scene-local-plan.md): those published from a
// scene, kept on this device by name, to be used in any other. A scene that
// uses one has a copy of its own (named.ts), so nothing done here changes it.

import type { OwnFunction, OwnFunctions } from "../src/scene/index.ts";
import { onKeptElsewhere, readKept, triedToKeep } from "./kept.ts";

const KEY = "stimmy.formulas";

/** A formula as kept, or read from a file; undefined if it is none. */
export function asFormula(value: unknown): OwnFunction | undefined {
  const { params, body } = (value ?? {}) as Partial<OwnFunction>;
  return typeof body === "string" && Array.isArray(params) && params.every((one) => typeof one === "string") ? { params, body } : undefined;
}

const read = (): Record<string, OwnFunction> => readKept(KEY, (value, name) => (/^[A-Za-z_]\w*$/.test(name) ? asFormula(value) : undefined));

let own = read();
onKeptElsewhere(KEY, () => void (own = read()));

/** The library's formulas, by name. */
export const libraryFormulas = (): OwnFunctions => own;

/** Keep `next` as all there are; a message if it could not be. */
export function keepFormulas(next: OwnFunctions): string | undefined {
  const refused = triedToKeep(KEY, own, next);
  if (refused !== undefined) return refused;
  own = { ...next };
  return undefined;
}
