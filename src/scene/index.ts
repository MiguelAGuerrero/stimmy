// The scene layer: what turns patches into things in a scene.
//
//   rack.ts  racks (nodes + links) and compose
//   entity.ts     entities: definitions as plain data, the registry of names,
//                 instantiate, and the surface (exposed properties and events)
//   events.ts     event rules and collecting events
//   pool.ts       pools of pre-made instances, for templates
//   routes.ts     routes: what events cause (spawn, give, clear)
//   inputs.ts     inputs defined with the scene, signals, shapes
//   beat.ts       the time everything in a scene shares
//   bars.ts       what was played, remembered on that beat, and what it tells
//   expression.ts motions: groups of nodes with inputs, outputs and knobs
//   scene.ts      the scene as data: entities, templates, routes; one step of it all
//   formula.ts    formulas: arithmetic as text, parsed to data and worked out
//   named.ts      what a scene names for itself: formulas and components of its own
//   motions.ts    the library's motions called where a value is written
//   live.ts       values worked out once, or live where something drives them
//   arrange.ts    arrangements: copies placed by formulas; library entries
//   component.ts  components of one's own: put in place of their uses, with their motions
//   reach.ts      which of a group's copies hear an input, and when
//   where.ts      where a group's copies are now, as they move
//   chart.ts      states: what turns a thing from one to another, read through selectors
//   curved.ts     a value along a shape, worked out at a few points of it
//   curves.ts     curves through a few points, each naming how it goes to the next
//   given.ts      what a layout gives each of its slots, by where the slot is
//   layers.ts     an entity's components in the order they are drawn, each whole

export * from "./rack.ts";
export * from "./entity.ts";
export * from "./events.ts";
export * from "./pool.ts";
export * from "./routes.ts";
export * from "./scene.ts";
export * from "./beat.ts";
export * from "./inputs.ts";
export * from "./expression.ts";
export * from "./formula.ts";
export * from "./named.ts";
export * from "./curved.ts";
export * from "./arrange.ts";
export * from "./component.ts";
export * from "./flex.ts";
export * from "./reach.ts";
export * from "./chart.ts";
export { countWord, eachOf, linesWritten, ofEach, mainChart, readByLine, RULE_FUNCTIONS, ruleWord, rulesOfEach, rulesWritten, type Rules } from "./rules.ts";
export * from "./curves.ts";
export * from "./given.ts";
export * from "./touched.ts";
export { FAINTEST, SENDS, SENT_KEPT, SENT_LASTS } from "./sent.ts";
export { PER_BEAT, remembersBars, stepOf, tellBar, type BarInput, type Bars, type Struck } from "./bars.ts";
export { copiesNow } from "./where.ts";
export * from "./layers.ts";
export type { Live, Val } from "./live.ts";
export { asWord, motionWords, playedInput, rackWords, wordsOfMotion, type RackWords } from "./motions.ts";
export { FAR_WORDS, NEAR, SENSE_WORDS, SENSES_AT_REST, type Sense, type SensesDefinition } from "./senses.ts";
