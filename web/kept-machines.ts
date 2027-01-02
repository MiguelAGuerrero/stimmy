// State machines of one's own: a diagram kept under a name and used again on
// anything, in this scene or another (web/ui/chart-edits.ts: `joined`). Kept on
// the device. What its states move is not kept with it yet: the diagram alone.

import type { KeptMachine } from "./ui/chart-edits.ts";
import { namesKept, onKeptElsewhere, readKept, triedToKeep } from "./kept.ts";

const KEY = "stimmy.machines";

const isKept = (value: unknown): value is KeptMachine => {
  const { label, on, chart } = (value ?? {}) as Partial<KeptMachine>;
  return typeof label === "string" && typeof on === "string" && typeof chart === "object" && chart !== null && [chart.states, chart.arrows].every((part) => typeof part === "object" && part !== null);
};
const read = (): Record<string, KeptMachine> => readKept(KEY, (value) => (isKept(value) ? value : undefined));
let own = read();
onKeptElsewhere(KEY, () => void (own = read()));
function keep(next: Record<string, KeptMachine>): string | undefined {
  const refused = triedToKeep(KEY, own, next);
  if (refused === undefined) own = next;
  return refused;
}

/** The person's own machines, by key, oldest first. */
export const keptMachines = (): Readonly<Record<string, KeptMachine>> => own;
/** `machine` kept; what went wrong, if it was not. */
export function keepMachine(machine: KeptMachine): string | undefined {
  const taken = namesKept(KEY);
  let n = 1;
  while (taken.has(`m${n}`)) n++;
  return keep({ ...own, [`m${n}`]: machine });
}
export function dropMachine(key: string): string | undefined {
  const { [key]: _, ...rest } = own;
  return keep(rest);
}
