// The preset library, by how each kind works:
//
//   generators  only time        → a moving value      oscillator, cycle
//   detectors   values, history  → a flag (0 or 1)     gate, countWithin, steadyBeat
//   responses   a flag or level  → a value over time   transition, limitRate, adsr
//   states      flags            → a phase             excitedState; phases hold, ramp, wobble
//
// Every preset is a function that writes primitive nodes; the core only ever
// runs primitives.

export { cycle, oscillator } from "./generators.ts";
export { BAR, countWithin, gate, steadyBeat } from "./detectors.ts";
export { adsr, limitRate, transition } from "./responses.ts";
export { excitedState, hold, ramp, wobble } from "./states.ts";
