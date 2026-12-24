// State machines of one's own: a diagram kept under a name and used again on
// anything, in this scene or another (web/ui/chart-edits.ts: `joined`). Kept on
// the device. What its states move is not kept with it yet: the diagram alone.

import type { KeptMachine } from "./ui/chart-edits.ts";

const KEY = "stimmy.machines";

const isKept = (value: unknown): value is KeptMachine => {
  const { label, on, chart } = (value ?? {}) as Partial<KeptMachine>;
  return typeof label === "string" && typeof on === "string" && typeof chart === "object" && chart !== null && [chart.states, chart.arrows].every((part) => typeof part === "object" && part !== null);
};
function read(): Record<string, KeptMachine> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    if (kept === null || typeof kept !== "object") return {};
    return Object.fromEntries(Object.entries(kept).filter((entry): entry is [string, KeptMachine] => isKept(entry[1])));
  } catch {
    return {};
  }
}
let own: Record<string, KeptMachine> = read();
function keep(next: Record<string, KeptMachine>): string | undefined {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (error) {
    return `not saved: ${error instanceof Error ? error.message : String(error)}`;
  }
  own = next;
  return undefined;
}

/** The person's own machines, by key, oldest first. */
export const keptMachines = (): Readonly<Record<string, KeptMachine>> => own;
/** `machine` kept; what went wrong, if it was not. */
export function keepMachine(machine: KeptMachine): string | undefined {
  let n = 1;
  while (Object.hasOwn(own, `m${n}`)) n++;
  return keep({ ...own, [`m${n}`]: machine });
}
export function dropMachine(key: string): string | undefined {
  const { [key]: _, ...rest } = own;
  return keep(rest);
}
/** As it is on the device now: for a page opened after another kept one. */
export const rereadMachines = (): void => void (own = read());
