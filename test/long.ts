// Checks that take long: those made on every built-in scene, and a scene
// played for minutes. They are named apart, so a change is tried without them
// (`npm run test:quick`), and dealt out, so all of them together take a few
// minutes (`npm test`, test/run.ts). A file run by itself does all of them.

import { test } from "node:test";

/** What the name of each begins with: what test/run.ts tells them by. */
export const LONG = "long: ";

const [at, of] = (process.env.PART ?? "1/1").split("/").map(Number) as [number, number];
/** How many runs the long checks are dealt out to. */
export const PARTS = of;

/** Each file begins with another run, so none gets the first of every file. */
let dealt = [...(process.argv[1] ?? "")].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
/** A long check, made in one of the runs. */
export function long(name: string, check: () => void | Promise<void>): void {
  if (dealt++ % of === at - 1) test(LONG + name, check);
}
/** A check of many things alike, made in every run, each on its own share of them (`part`). */
export const sweep = (name: string, check: () => void | Promise<void>): void => void test(LONG + name, check);
/** This run's share of `all`: every one of them is in one run's, and no more. */
export const part = <T>(all: readonly T[]): T[] => all.filter((_, k) => k % of === at - 1);
