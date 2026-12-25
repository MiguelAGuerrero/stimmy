// Formulas in the library (docs/scene-local-plan.md): those published from a
// scene, kept on this device by name, to be used in any other. A scene that
// uses one has a copy of its own (named.ts), so nothing done here changes it.

import type { OwnFunction, OwnFunctions } from "../src/scene/index.ts";

const KEY = "stimmy.formulas";

/** A formula as kept, or read from a file; undefined if it is none. */
export function asFormula(value: unknown): OwnFunction | undefined {
  const { params, body } = (value ?? {}) as Partial<OwnFunction>;
  return typeof body === "string" && Array.isArray(params) && params.every((one) => typeof one === "string") ? { params, body } : undefined;
}

function read(): Record<string, OwnFunction> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    if (kept === null || typeof kept !== "object") return {};
    return Object.fromEntries(Object.entries(kept).flatMap(([name, value]): [string, OwnFunction][] => {
      const fn = /^[A-Za-z_]\w*$/.test(name) ? asFormula(value) : undefined;
      return fn === undefined ? [] : [[name, fn]];
    }));
  } catch {
    return {};
  }
}

let own = read();

/** The library's formulas, by name. */
export const libraryFormulas = (): OwnFunctions => own;

/** Keep `next` as all there are; a message if it could not be. */
export function keepFormulas(next: OwnFunctions): string | undefined {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (error) {
    return `not saved: ${error instanceof Error ? error.message : String(error)}`;
  }
  own = { ...next };
  return undefined;
}
