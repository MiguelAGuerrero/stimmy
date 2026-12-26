// What a part of a scene uses of what is named elsewhere: components by their
// keys, formulas by the names it calls, and the scene's inputs. A component
// taken into another scene brings all three (named.ts).

import type { InputDefinitions } from "../src/scene/index.ts";
import { DEFAULT_INPUTS, FORMER_INPUTS } from "./vocabulary.ts";

/** Every string in `value`, with the key it is under. */
export function strings(value: unknown, on: (text: string, key: string) => void, key = ""): void {
  if (typeof value === "string") on(value, key);
  else if (Array.isArray(value)) for (const one of value) strings(one, on, key);
  else if (value !== null && typeof value === "object") for (const [at, inner] of Object.entries(value)) strings(inner, on, at);
}
/** Those of `all` that `value` uses, and what they use in turn. */
export function reached<T>(all: Readonly<Record<string, T>>, value: unknown, used: (value: unknown) => Set<string>): Record<string, T> {
  const out: Record<string, T> = {};
  const look: unknown[] = [value];
  while (look.length > 0) for (const name of used(look.pop())) {
    if (!Object.hasOwn(all, name) || Object.hasOwn(out, name)) continue;
    out[name] = all[name]!;
    look.push(all[name]);
  }
  return out;
}

/** What is said of a thing, or which one it is: nothing it hears. */
const SAID = new Set(["label", "about", "meaning", "use", "kind", "name"]);
/** Those of `inputs` that `value` reads, and what those are told of in turn (a tap in time, of a tap). */
export function inputsReadIn(value: unknown, inputs: InputDefinitions): InputDefinitions {
  const names = Object.keys(inputs);
  if (names.length === 0) return {};
  return reached(inputs, value, (one) => {
    const out = new Set<string>();
    strings(one, (text, key) => {
      if (SAID.has(key)) return;
      for (const [word] of text.matchAll(/(?<![\w.])[A-Za-z_]\w*/g)) if (Object.hasOwn(inputs, word)) out.add(word);
    });
    return out;
  });
}
/** Those of `inputs` that `value` reads and not every scene has: what it brings with it. */
export const inputsBrought = (value: unknown, inputs: InputDefinitions = {}): InputDefinitions =>
  inputsReadIn(value, Object.fromEntries(Object.entries(inputs).filter(([input]) => !Object.hasOwn(DEFAULT_INPUTS, input))));
/** `inputs` with those `value` reads and they lack, from what it brought, or as every scene once had them. The same where there are none. */
export function withInputsOf(inputs: InputDefinitions, value: unknown, brought: InputDefinitions = {}): InputDefinitions {
  const lacks = Object.entries(inputsReadIn(value, { ...FORMER_INPUTS, ...brought })).filter(([input]) => !Object.hasOwn(inputs, input));
  return lacks.length === 0 ? inputs : { ...inputs, ...Object.fromEntries(lacks) };
}
