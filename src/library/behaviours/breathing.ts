// Breathing: a library behaviour. A generator (oscillator) and the links that
// let it move a component's properties.

import { drive, type Behaviour, type Drives } from "../../scene/index.ts";
import { oscillator } from "../presets/index.ts";

/**
 * Breathing: one slow, smooth cycle every `period` seconds on the component's
 * own clock, whatever the inputs are doing. `id` goes from 0 to 1 and back;
 * `drives` says which properties it moves and how far at the top of a breath.
 */
export function breathing(id: string, { period = 4.5, drives }: { period?: number; drives: Drives }): Behaviour {
  return { nodes: oscillator(id, { low: 0, high: 1, period }), links: drive(id, drives) };
}
