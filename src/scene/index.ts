// The scene layer: what turns patches into things in a scene.
//
//   behaviour.ts  behaviours (nodes + links) and compose
//   component.ts  a patch with its surface: exposed properties and events
//   events.ts     event rules, collecting events, reactions
//   pool.ts       pools of pre-made instances woken by events

export * from "./behaviour.ts";
export * from "./component.ts";
export * from "./events.ts";
export * from "./pool.ts";
