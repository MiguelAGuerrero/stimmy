// Formulas compiled (docs/copies-plan.md, step 1): `compileFormula` gives what
// `evaluate` gives, to the bit, for every formula the library writes, at every
// copy, and refuses what it refuses.

import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTRIES } from "../src/library/index.ts";
import { compileFormula, COPY_NUMBERS, evaluate, FUNCTIONS, hash, namesIn, parseFormula, type Scope } from "../src/scene/index.ts";

/** Every string anywhere in `value` that reads as a formula. */
function formulasIn(value: unknown, out: Set<string>): Set<string> {
  if (typeof value === "string") {
    try {
      parseFormula(value);
      out.add(value);
    } catch {
      // A name of an entry, a kind or a shape: not a formula.
    }
  } else if (Array.isArray(value)) value.forEach((item) => formulasIn(item, out));
  else if (value !== null && typeof value === "object") Object.values(value).forEach((item) => formulasIn(item, out));
  return out;
}

/** A value for a name a formula reads that is not a copy's number or a knob: spread about, steady for the same name and copy. */
const other = (name: string, i: number) => 400 * (hash(i * 31 + [...name].reduce((sum, c) => sum * 7 + c.charCodeAt(0), 0) % 9973) - 0.5);

/** What a formula gives, or the error it is refused with. */
const outcome = (run: () => number): number | string => {
  try {
    return run();
  } catch (error) {
    return (error as Error).message;
  }
};

test("every library entry's formulas, at every copy, compiled give what evaluate gives, to the bit", () => {
  let checked = 0;
  for (const [entryName, entry] of Object.entries(ENTRIES)) {
    const knobs = Object.fromEntries(Object.entries(entry.knobs ?? {}).map(([name, spec]) => [name, spec.default]));
    const counted = Object.values(entry.knobs ?? {}).find((spec) => spec.whole === true && spec.min >= 1)?.default;
    const n = Math.max(2, Math.min(200, counted ?? 24));
    for (const formula of formulasIn(entry.makes, new Set())) {
      const names = namesIn(formula);
      // Slots in a fixed order: the copy's numbers, the knobs, then anything else the formula reads (x, y, parent.t ...).
      const slots = [...new Set([...COPY_NUMBERS, ...Object.keys(knobs), ...names])];
      const compiled = compileFormula(formula, slots);
      const values = new Float64Array(slots.length);
      for (let i = 0; i < n; i++) {
        const copy: Record<string, number> = { i, n, t: i / n, u: n > 1 ? i / (n - 1) : 0, depth: 1, hash: hash(i) };
        const scope: Record<string, number> = {};
        slots.forEach((name, k) => {
          // As in an arrangement, a knob wins over anything else of its name, a copy's number over all.
          const value = Object.hasOwn(copy, name) ? copy[name]! : Object.hasOwn(knobs, name) ? knobs[name]! : other(name, i);
          values[k] = value;
          scope[name] = value;
        });
        const want = outcome(() => evaluate(formula, scope as Scope));
        const got = outcome(() => compiled(values));
        assert.ok(Object.is(got, want), `${entryName}: "${formula}" at copy ${i}: compiled ${got}, evaluated ${want}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 1000, `only ${checked} values were checked`);
});

test("a compiled formula: each operation as evaluate does it", () => {
  const cases = ["1 + 2 * 3", "2 ^ 3 ^ 2", "-2 ^ 2", "-7 % 3", "a % b", "a / 3 == 2", "a != 6", "a < b and not (b <= 0) or 0", "mix(a, b, 0.25)", "clamp(a, 0, b)", "atan2(b, a)", "step(a, b)", "hash(a + b)", "wave(a / b)", "deg(rad(a))", "e + golden + pi"];
  for (const formula of cases) {
    for (const [a, b] of [[6, 4], [-5.5, 3], [0, 0.25], [1e-7, 6 + 1e-9]] as const) {
      const want = outcome(() => evaluate(formula, { a, b }));
      const got = outcome(() => compileFormula(formula, ["a", "b"])([a, b]));
      assert.ok(Object.is(got, want), `"${formula}" at a ${a}, b ${b}: ${got} ≠ ${want}`);
    }
  }
  assert.equal(compileFormula(3, [])([]), 3);
});

test("a compiled formula reads its slots by place, a slot's name winning over a constant's", () => {
  const f = compileFormula("x * 2 + pi", ["y", "x", "pi"]);
  assert.equal(f([100, 5, 1]), 11);
  assert.equal(compileFormula("x + x", ["x", "x"])([1, 99]), 2, "the first slot of a name is the one read");
});

test("a compiled formula refuses an unknown name when compiled, and a result that is not a number when run, as evaluate does", () => {
  assert.throws(() => compileFormula("radius * 2", ["r"]), /reads "radius", which is not known here \(it may read r\)/);
  const f = compileFormula("1 / x", ["x"]);
  assert.throws(() => f([0]), /the formula "1 \/ x" gives Infinity, not a number/);
  assert.throws(() => evaluate("1 / x", { x: 0 }), /the formula "1 \/ x" gives Infinity, not a number/);
});

test("a compiled formula calls the functions it is given (a guide's, with hash held steady)", () => {
  const steady = { ...FUNCTIONS, hash: { ...FUNCTIONS.hash!, fn: () => 0.5 } };
  assert.equal(compileFormula("hash(i) * 10", ["i"], steady)([7]), 5);
  assert.equal(compileFormula("hash(i) * 10", ["i"], steady)([7]), evaluate("hash(i) * 10", { i: 7 }, steady));
});
