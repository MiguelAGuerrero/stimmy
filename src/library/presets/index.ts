// The preset library, by how each kind works:
//
//   generators  only time        → a moving value      oscillator, cycle
//   detectors   values, history  → a flag (0 or 1)     gate, countWithin, steadyBeat
//   responses   a flag or level  → a value over time   transition, limitRate, adsr
//
// Plus the phases a group is built from: hold, ramp, wobble. A component's own
// states (such as the circle's mood) are not here: they describe the
// component, so they are written with it.
//
// Every preset is a function that writes primitive nodes; the core only ever
// runs primitives.

export { cycle, oscillator } from "./generators.ts";
export { BAR, countWithin, gate, steadyBeat } from "./detectors.ts";
export { adsr, limitRate, transition } from "./responses.ts";
export { hold, ramp, wobble } from "./phases.ts";
