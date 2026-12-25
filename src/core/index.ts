// The core: primitive nodes, patches and stepping. Pure: no dependencies, no
// clock, no globals, no randomness; all memory is in State.
//
//   graph.ts  node types, references and the compiler
//   link.ts   patches (properties, links, nodes) and resolve
//   step.ts   State, createState, step, carryState, isSettled; referenceStep
//   finite.ts finiteInput, keepFinite: no non-finite value read in or kept
//   bind.ts   the step compiled for one State: functions bound to its entries
//   pieces.ts work done a piece at a time, for a page that is drawing meanwhile
//   among.ts  the inside of an among as one loop over numbers
//   lanes.ts  n copies of a patch stepped as one: columns, shared nodes
//
// The compiler expands link envelopes, transitions and maxRate with three
// library responses (adsr, transition, limitRate); presets import only the
// core's types, so there is no loop at run time.

export * from "./graph.ts";
export * from "./link.ts";
export * from "./step.ts";
export * from "./finite.ts";
export * from "./lanes.ts";
export * from "./pieces.ts";
