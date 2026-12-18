// The scene layer: what turns patches into things in a scene.
//
//   behaviour.ts  behaviours (nodes + links) and compose
//   entity.ts     entities: definitions as plain data, the registry of names,
//                 instantiate, and the surface (exposed properties and events)
//   events.ts     event rules, collecting events, reactions
//   pool.ts       pools of pre-made instances woken by events
//   scene.ts      the scene as data: its entities, and one step of them all

export * from "./behaviour.ts";
export * from "./entity.ts";
export * from "./events.ts";
export * from "./pool.ts";
export * from "./scene.ts";
