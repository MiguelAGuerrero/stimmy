// The editor's icons (docs/mockups/ui-cleanup.html): small line drawings, made
// for stimmy, on a 20 × 20 grid, drawn in the current colour. An icon stands
// for what kind of thing a row is, so the row needs no sentence to say it.
//
//   icon(name)          one, as an <svg> to place
//   componentIcon(kind) a component kind's (disc, glow, ring, line, polygon, voice)
//   propertyIcon(key)   a property's, by what it is (size, colour, brightness)
//   expressionIcon(id)  a library motion's, by its name
//   shapeIcon(shape)    an input shape's (moment, span, level)

import type { Shape } from "../../src/scene/index.ts";

const PATHS = {
  entity: '<circle cx="10" cy="10" r="6"/><circle cx="10" cy="10" r="8.5" stroke-dasharray="2 2"/>',
  disc: '<circle cx="10" cy="10" r="6.5" fill="currentColor" fill-opacity=".25"/>',
  glow: '<circle cx="10" cy="10" r="3.5"/><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4"/>',
  halo: '<circle cx="10" cy="10" r="7.5"/><circle cx="10" cy="10" r="4.5" stroke-opacity=".4"/>',
  line: '<path d="M4 16L16 4"/><circle cx="4" cy="16" r="1.5" fill="currentColor"/>',
  ribbon: '<path d="M2.5 8.5c3-5 5 -5 7.5 0s4.5 5 7.5 0v4c-3 5-5 5-7.5 0s-4.5-5-7.5 0z" fill="currentColor" fill-opacity=".25"/>',
  image: '<rect x="2.5" y="3.5" width="15" height="13" rx="2.5"/><circle cx="7" cy="8" r="1.4"/><path d="M3 14.5l4-3.5 3 2.5 3-3.5 4.5 4"/>',
  polygon: '<path d="M10 2.5l6.5 3.75v7.5L10 17.5l-6.5-3.75v-7.5z" fill="currentColor" fill-opacity=".25"/>',
  form: '<path d="M10 2.5c1.6 0 2 2.6 3.2 3.4s3.8 0 4.3 1.6-1.8 2.6-1.8 4 1.6 3.4.3 4.3-3.3-.6-4.6.1-1.5 3.3-3.1 3-1.4-2.6-2.6-3.3-3.8 0-4.3-1.6 1.8-2.6 1.8-4-1.6-3.4-.3-4.3 3.3.6 4.6-.1 1.5-3.1 2.5-3.1z" fill="currentColor" fill-opacity=".25"/>',
  curve: '<path d="M3 14c2-9 6-9 7-4s5 5 7-4"/><circle cx="3" cy="14" r="1.5" fill="currentColor"/><circle cx="17" cy="6" r="1.5" fill="currentColor"/>',
  arrange: '<circle cx="10" cy="4" r="1.6"/><circle cx="15.2" cy="7" r="1.6"/><circle cx="15.2" cy="13" r="1.6"/><circle cx="10" cy="16" r="1.6"/><circle cx="4.8" cy="13" r="1.6"/><circle cx="4.8" cy="7" r="1.6"/>',
  voice: '<path d="M3 8h3l4-3.5v11L6 12H3z" fill="currentColor" fill-opacity=".25"/><path d="M13 7.5a3.5 3.5 0 0 1 0 5M15.5 5a7 7 0 0 1 0 10"/>',
  muted: '<path d="M3 8h3l4-3.5v11L6 12H3z" fill="currentColor" fill-opacity=".25"/><path d="M13 7.5l5 5M18 7.5l-5 5"/>',
  turn: '<path d="M15.5 10A5.5 5.5 0 1 1 10 4.5h3"/><path d="M11 2.5l2 2-2 2"/>',
  pool: '<circle cx="7" cy="10" r="4"/><circle cx="13" cy="10" r="4" stroke-dasharray="2 1.6"/>',
  size: '<path d="M4 16L16 4M11 4h5v5M9 16H4v-5"/>',
  colour: '<path d="M10 3c3 3.6 5 6.3 5 8.6A5 5 0 0 1 5 11.6C5 9.3 7 6.6 10 3z"/>',
  bright: '<circle cx="10" cy="10" r="3"/><path d="M10 3v1.5M10 15.5V17M3 10h1.5M15.5 10H17"/>',
  alpha: '<circle cx="10" cy="10" r="6.5"/><path d="M10 3.5v13" /><path d="M10 3.5a6.5 6.5 0 0 1 0 13z" fill="currentColor" fill-opacity=".35"/>',
  move: '<path d="M10 3v14M3 10h14M10 3l-2 2M10 3l2 2M10 17l-2-2M10 17l2-2M3 10l2-2M3 10l2 2M17 10l-2-2M17 10l-2 2"/>',
  scale: '<rect x="3" y="9" width="8" height="8" rx="1"/><path d="M9 3h8v8" stroke-dasharray="2 1.6"/>',
  spread: '<circle cx="10" cy="10" r="2"/><path d="M10 6.5V3M10 13.5V17M6.5 10H3M13.5 10H17"/>',
  moment: '<path d="M3 15h4l3-10 3 10h4"/>',
  span: '<path d="M3 15h3V6h8v9h3"/>',
  level: '<path d="M3 16L17 5v11z"/>',
  direction: '<path d="M3 10h14M6 7l-3 3 3 3M14 7l3 3-3 3"/>',
  param: '<circle cx="10" cy="11" r="6"/><path d="M10 11l3-4"/>',
  breathes: '<path d="M2 10c2-6 4-6 6 0s4 6 6 0 3-4 4-3"/>',
  tint: '<path d="M3 14h5l3-8h6"/><path d="M2 9h16" stroke-dasharray="1.5 2" stroke-opacity=".5"/>',
  tremble: '<path d="M2 10l2-3 2 6 2-7 2 8 2-7 2 6 2-4 2 1"/>',
  swing: '<path d="M10 3v2M10 5l-4 9M10 5l4 9" stroke-opacity=".5"/><circle cx="6" cy="15" r="2"/><path d="M8 17.5c2 .8 4 .8 6-.6"/>',
  slots: '<path d="M3.5 17v-5M7.8 17V7M12.2 17V4M16.5 17v-8" stroke-width="2.4"/>',
  pulse: '<path d="M2 15h4l2-10 3 10h7"/>',
  spins: '<path d="M16 10a6 6 0 1 1-2-4.5"/><path d="M14.5 2v4h-4"/>',
  swell: '<path d="M2 15c4 0 6-9 10-9h2c1 0 1 4 2 4s1-1 2-1"/>',
  drives: '<path d="M2 16c4 0 5-11 8-11s4 8 8 10"/><path d="M10 5v11" stroke-dasharray="1.5 2" stroke-opacity=".5"/>',
  beatCurve: '<path d="M2 15c3 0 3-10 6-10s3 10 6 10h4"/><path d="M8 2v2M8 17v1.5M2.500 17v1.5M13.500 17v1.5"/>',
  beat: '<path d="M7 3h6l3 14H4z"/><path d="M10 13l5-8"/>',
  ramp: '<path d="M3 15h3l8-10h3"/>',
  followsFinger: '<circle cx="13" cy="7" r="4" fill="currentColor" fill-opacity=".25"/><path d="M2 18c1-4 3-6 7-8"/>',
  looksAtFinger: '<path d="M2 10c4-6 12-6 16 0-4 6-12 6-16 0z"/><circle cx="12.5" cy="9.5" r="2.2" fill="currentColor"/>',
  camera: '<rect x="2" y="5.5" width="11" height="9" rx="1.5"/><path d="M13 9l5-3v8l-5-3z"/>',
  goesToTouch: '<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/><circle cx="10" cy="10" r="2.5" fill="currentColor"/>',
  fliesOff: '<path d="M8 12L17 3M11 3h6v6"/><circle cx="5" cy="15" r="2.500" fill="currentColor"/><path d="M3 9l3-3M11 17l3-3" stroke-opacity=".5"/>',
  drifts: '<path d="M10 10c3-6 8-4 8 0s-5 6-8 0-8-4-8 0 5 6 8 0z"/>',
  charges: '<circle cx="10" cy="10" r="2.5" fill="currentColor"/><path d="M10 1v4M10 15v4M1 10h4M15 10h4M4 4l2.5 2.5M13.5 13.5L16 16M4 16l2.5-2.5M13.5 6.5L16 4"/>',
  leads: '<path d="M1 10c.7-6 1.8-6 2.5 0s1.8 6 2.5 0C7 3 9 3 10.5 10s4 7 8.5 0"/>',
  expression: '<path d="M7 4c-2 0-2 2-2 3s-1 3-2 3c1 0 2 2 2 3s0 3 2 3M13 4c2 0 2 2 2 3s1 3 2 3c-1 0-2 2-2 3s0 3-2 3"/>',
  swap: '<path d="M4 7.5h11M12 4.500l3 3-3 3M16 13H5M8 10l-3 3 3 3"/>',
  inside: '<path d="M3 6.500V3h3.500M13.500 3H17v3.500M17 13.500V17h-3.500M6.500 17H3v-3.500"/><rect x="7" y="7" width="6" height="6" rx="1"/>',
  layers: '<path d="M10 3l7 3.700-7 3.700-7-3.700z"/><path d="M3 10.200l7 3.700 7-3.700M3 13.500l7 3.500 7-3.500" stroke-opacity="0.6"/>',
  clip: '<path d="M14 4v6H5M8 7l-3 3 3 3"/>',
  adjust: '<circle cx="10" cy="10" r="7"/><path d="M10 3a7 7 0 0 1 0 14z" fill="currentColor"/>',
  mask: '<rect x="2.500" y="4" width="15" height="12" rx="1.500"/><circle cx="10" cy="10" r="3.500" fill="currentColor"/>',
  group: '<path d="M2.500 6V4.500h5l1.500 2h8.500v9h-15z"/>',
  groupAdd: '<path d="M2.500 6V4.500h5l1.500 2h8.500v9h-15zM10 8.500v5M7.500 11h5"/>',
  blend: '<circle cx="7.500" cy="10" r="5"/><circle cx="12.500" cy="10" r="5"/>',
  near: '<circle cx="6.500" cy="10" r="4"/><circle cx="14.500" cy="10" r="2.500" fill="currentColor"/>',
  component: '<path d="M10 2.500l6.500 3.750v7.500L10 17.500l-6.500-3.750v-7.500z"/><path d="M3.5 6.250L10 10l6.500-3.750M10 10v7.500"/>',
  arrow: '<path d="M3.5 10h12.5M11.5 5.5 16 10l-4.5 4.5"/>',
  add: '<path d="M10 4v12M4 10h12"/>',
  link: '<path d="M8.5 11.5l3-3"/><path d="M9 6l1.5-1.5a3 3 0 0 1 4.2 4.2L13 10.5"/><path d="M11 14l-1.5 1.5a3 3 0 0 1-4.2-4.2L7 9.5"/>',
  unlink: '<path d="M9 6l1.5-1.5a3 3 0 0 1 4.2 4.2L13 10.5"/><path d="M11 14l-1.5 1.5a3 3 0 0 1-4.2-4.2L7 9.5"/><path d="M4 4l12 12"/>',
  locked: '<rect x="5" y="9" width="10" height="7.500" rx="1.500"/><path d="M7 9V6.500a3 3 0 0 1 6 0V9"/>',
  unlocked: '<rect x="5" y="9" width="10" height="7.500" rx="1.500"/><path d="M7 9V5.500a3 3 0 0 1 5.800-1"/>',
  find: '<circle cx="8.5" cy="8.5" r="5.5"/><path d="M12.5 12.5L17 17"/>',
  duplicate: '<rect x="3" y="3" width="10" height="10" rx="1.5"/><path d="M16 7.5a1.500 1.500 0 0 1 1 1.400V15.500a1.500 1.500 0 0 1-1.500 1.500H9a1.500 1.500 0 0 1-1.400-1"/>',
  faders: '<path d="M5 3v14M10 3v14M15 3v14" stroke-opacity=".5"/><path d="M3 13h4M8 7h4M13 11h4" stroke-width="2.500"/>',
  full: '<path d="M12 3h5v5M17 3l-5.500 5.500M8 17H3v-5M3 17l5.500-5.500"/>',
  x: '<path d="M5 5l10 10M15 5L5 15"/>',
  reset: '<path d="M4 10a6 6 0 1 0 2-4.5"/><path d="M4 3v3h3"/>',
  eye: '<path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z"/><circle cx="10" cy="10" r="2"/>',
  eyeOff: '<path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z" stroke-opacity=".4"/><path d="M3 17L17 3"/>',
  chev: '<path d="M8 5l5 5-5 5"/>',
  back: '<path d="M12 5l-5 5 5 5"/>',
  pick: '<circle cx="10" cy="10" r="6"/><path d="M10 1.5v4M10 14.5v4M1.5 10h4M14.5 10h4"/><circle cx="10" cy="10" r="1.2" fill="currentColor"/>',
  down: '<path d="M5 8l5 5 5-5"/>',
  play: '<path d="M6 4l10 6-10 6z" fill="currentColor"/>',
  pause: '<path d="M6.5 4v12M13.5 4v12" stroke-width="3"/>',
  stop: '<rect x="5" y="5" width="10" height="10" rx="1.5" fill="currentColor"/>',
  map: '<circle cx="4.5" cy="10" r="2.2"/><path d="M6.7 10h5M11.7 10l3.8-4.5M11.7 10l3.8 4.5"/><circle cx="16" cy="5" r="1.4" fill="currentColor"/><circle cx="16" cy="15" r="1.4" fill="currentColor"/>',
  learn: '<circle cx="10" cy="10" r="6.5"/><circle cx="10" cy="10" r="2.5" fill="currentColor"/>',
  run: '<path d="M3 16V4h14v12"/><path d="M7 15v-4M10 15V9M13 15V7"/>',
  // On again from where it was stopped: not Play, which leaves the editor.
  resume: '<path d="M4 4v12" stroke-width="3"/><path d="M8 4l9 6-9 6z" fill="currentColor"/>',
  step: '<path d="M4 4l8 6-8 6z" fill="currentColor"/><path d="M15 4v12" stroke-width="2"/>',
  keep: '<path d="M5.5 3h9v14L10 13.5 5.5 17z"/>',
  edit: '<path d="M4 16l1-4 8-8 3 3-8 8z"/>',
  metro: '<path d="M7 3h6l3 14H4z"/><path d="M10 13l4-7"/>',
  event: '<path d="M11 2L4 11h5l-1 7 7-9h-5z"/>',
  sound: '<path d="M3 10h1M6 6v8M9 3v14M12 7v6M15 5v10M18 9v2"/>',
  sequence: '<path d="M3 6v8M6.500 8v4M10 4v12M13.500 7v6M17 9v2"/>',
  after: '<rect x="2" y="6" width="6" height="8" rx="1.500"/><path d="M14.500 7v6M11.500 10h6"/>',
  under: '<rect x="4" y="2.500" width="12" height="5" rx="1.500"/><path d="M10 11v6M7 14h6"/>',
  dice: '<rect x="3.500" y="3.500" width="13" height="13" rx="3"/><path d="M7.500 7.500h.01M12.500 7.500h.01M10 10h.01M7.500 12.500h.01M12.500 12.500h.01" stroke-width="2.200"/>',
  loop: '<path d="M5 8a5 5 0 0 1 9-2l1 1M15 12a5 5 0 0 1-9 2l-1-1"/><path d="M15 3v4h-4M5 17v-4h4"/>',
  import: '<path d="M3 10h9M9 7l3 3-3 3"/><path d="M8 5.500V4h8.500v12H8v-1.500"/>',
  export: '<path d="M10 12.5V3M7 6l3-3 3 3"/><path d="M6 8.500H4.500V17h11V8.500H14"/>',
  tree: '<rect x="3" y="3" width="6" height="4" rx="1"/><rect x="11" y="9" width="6" height="4" rx="1"/><rect x="11" y="14" width="6" height="4" rx="1"/><path d="M6 7v9h5M6 11h5"/>',
  inspect: '<path d="M4 5h12M4 10h12M4 15h12"/><circle cx="8" cy="5" r="1.6" fill="currentColor"/><circle cx="13" cy="10" r="1.6" fill="currentColor"/><circle cx="7" cy="15" r="1.6" fill="currentColor"/>',
  graph: '<circle cx="5" cy="6" r="2"/><circle cx="5" cy="14" r="2"/><circle cx="15" cy="10" r="2"/><path d="M7 6.5l6 2.8M7 13.5l6-2.8"/>',
  lanes: '<path d="M3 5h14M3 10h14M3 15h14" stroke-opacity=".4"/><path d="M3 9c3-4 5 3 8-1s4 2 6 0"/>',
  console: '<rect x="2.5" y="4" width="15" height="12" rx="2"/><path d="M6 8l2.5 2L6 12M10 12h4"/>',
  project: '<path d="M3 6a1 1 0 0 1 1-1h4l2 2h6a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  scene: '<rect x="2.5" y="4" width="15" height="12" rx="2"/><circle cx="10" cy="10" r="3"/>',
  // The sound editor's toolbar (docs/mockups/sound-toolbar.html).
  across: '<path d="M2.500 10h15M5.500 7l-3 3 3 3M14.500 7l3 3-3 3"/>',
  updown: '<path d="M10 2.500v15M7 5.500l3-3 3 3M7 14.500l3 3 3-3"/>',
  width: '<rect x="4" y="3" width="12" height="8" rx="1"/><path d="M3 15.500h14M5 13.500l-2 2 2 2M15 13.500l2 2-2 2"/>',
  height: '<rect x="9" y="4" width="8" height="12" rx="1"/><path d="M4.500 3v14M2.500 5l2-2 2 2M2.500 15l2 2 2-2"/>',
  points: '<path d="M10 2.500l2.200 5 5.300.6-4 3.600 1.100 5.300L10 14.300 5.400 17l1.100-5.300-4-3.600 5.300-.6z"/>',
  pinch: '<path d="M3 4l5 6-5 6M17 4l-5 6 5 6"/>',
  round: '<path d="M3 17v-7a7 7 0 0 1 7-7h7"/>',
  stroke: '<circle cx="10" cy="10" r="6.500" stroke-width="3"/>',
  shadow: '<circle cx="8.500" cy="8.500" r="5.500"/><path d="M15.500 9a6.500 6.500 0 0 1-6.500 7"/>',
  undo: '<path d="M7 4L3.5 7.5 7 11"/><path d="M3.5 7.5H12a4.5 4.5 0 0 1 0 9H8"/>',
  redo: '<path d="M13 4l3.5 3.5L13 11"/><path d="M16.5 7.5H8a4.5 4.5 0 0 0 0 9h4"/>',
  grip: '<path d="M4 7h12M4 10h12M4 13h12"/>',
  more: '<circle cx="4.5" cy="10" r="1.3" fill="currentColor"/><circle cx="10" cy="10" r="1.3" fill="currentColor"/><circle cx="15.5" cy="10" r="1.3" fill="currentColor"/>',
  flag: '<path d="M5 17.5V3"/><path d="M5 3.5h9.5l-2.5 3.5 2.5 3.5H5" fill="currentColor" fill-opacity=".3"/>',
  magnet: '<path d="M4 3.5v6.5a6 6 0 0 0 12 0V3.5h-3.5V10a2.5 2.5 0 0 1-5 0V3.5z"/><path d="M4 7h3.5M12.5 7H16"/>',
  zoomOut: '<circle cx="8.5" cy="8.5" r="5.5"/><path d="M12.5 12.5L17 17M6 8.5h5"/>',
  zoomIn: '<circle cx="8.5" cy="8.5" r="5.5"/><path d="M12.5 12.5L17 17M6 8.5h5M8.5 6v5"/>',
  fit: '<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/><path d="M7 10h6" stroke-opacity=".5"/>',
  select: '<rect x="3.5" y="5" width="13" height="10" rx="1" stroke-dasharray="2.2 1.8"/><path d="M10 3v14"/>',
  touch: '<path d="M8.5 11.500V6.700a1.500 1.500 0 0 1 3 0V11l3.300.8a1.500 1.500 0 0 1 1.100 1.700l-.6 4H9.300l-3.300-4a1.200 1.200 0 0 1 1.700-1.700z"/><path d="M5.500 8.500a5 5 0 1 1 9 0"/>',
  hand: '<path d="M7 10V4.5a1.2 1.2 0 0 1 2.4 0V9M9.4 9V3.5a1.2 1.2 0 0 1 2.4 0V9M11.8 9V4.5a1.2 1.2 0 0 1 2.4 0V11c0 3.5-2 6-5 6-2 0-3-1-4.3-3L3.5 11a1.2 1.2 0 0 1 2-1.3L7 11.5"/>',
  trim: '<circle cx="5.5" cy="14.5" r="2.5"/><circle cx="14.5" cy="14.5" r="2.5"/><path d="M7.3 12.7L15 3M12.7 12.7L5 3"/>',
  silence: '<path d="M2 10h3M15 10h3M5 6v8M15 6v8"/><path d="M8 7v6M10 5v10M12 7v6"/>',
  apply: '<path d="M4 10.5l4 4 8-9"/>',
  wand: '<path d="M3.5 16.5l9-9"/><path d="M14 2.5v3M12.5 4h3M16.5 7.5v2M15.5 8.5h2M9 2.5v2M8 3.5h2"/>',
  record: '<circle cx="10" cy="10" r="5" fill="currentColor"/>',
  even: '<path d="M4 4v12M10 7v6M16 5v10" stroke-opacity=".45"/><path d="M2 10h16"/>',
  check: '<path d="M4 10.5l4 4 8-9"/>',
  ago: '<circle cx="10" cy="10" r="7"/><path d="M10 6v4H6.5"/>',
  state: '<rect x="2.5" y="6" width="15" height="8" rx="4"/><circle cx="13.5" cy="10" r="2.2" fill="currentColor"/>',
  trash: '<path d="M3.5 5.5h13M8 5.5V3.5h4v2M5.5 5.5l.8 11h7.4l.8-11M8.5 8.5v5.5M11.5 8.5v5.5"/>',
  clear: '<path d="M7 5h10v10H7l-4.5-5z"/><path d="M10 8l4 4M14 8l-4 4"/>',
} as const;

export type IconName = keyof typeof PATHS;

const NS = "http://www.w3.org/2000/svg";

/** An icon, as an <svg> drawn in the current colour; hidden from screen readers (its row's words say it). */
export function icon(name: IconName, className = ""): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("class", `icon${className ? ` ${className}` : ""}`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.innerHTML = PATHS[name];
  return svg;
}

/** Whether `name` is one of the icons. */
export function isIcon(name: string): name is IconName {
  return Object.hasOwn(PATHS, name);
}

/** An icon as markup, for a template: the same drawing as `icon`. */
export function iconMarkup(name: IconName): string {
  return `<svg viewBox="0 0 20 20" class="icon" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
}

/** A component kind's icon. */
export function componentIcon(kind: string): IconName {
  if (kind === "disc" || kind === "glow") return kind;
  if (kind === "ring") return "halo";
  if (kind === "line" || kind === "polygon" || kind === "voice" || kind === "form" || kind === "ribbon" || kind === "image") return kind;
  if (kind === "free") return "polygon";
  if (kind === "bend") return "sound";
  if (kind === "adjust" || kind === "bloom" || kind === "trails" || kind === "kaleidoscope" || kind === "contour") return "adjust";
  return "entity";
}

/** A property's icon, by what it is: its last name ("radius", "strength", "fill.l"). */
export function propertyIcon(property: string, type?: string): IconName {
  const parts = property.split(".");
  const key = parts[parts.length - 1]!;
  if (type === "colour" || parts.includes("fill") || ["l", "c", "h"].includes(key)) return "colour";
  if (key === "angle") return "turn";
  if (key === "sides" || key === "star" || key === "corners" || /^(bend|curve)\d*$/.test(key)) return "polygon";
  if (key === "rise") return "ribbon";
  if (key === "points" || key === "pinch" || key === "round") return "form";
  if (key === "radius" || type === "length") return "size";
  if (key === "strength") return "bright";
  if (key === "alpha") return "alpha";
  if (key === "spread") return "spread";
  if (key === "x" || key === "y") return "move";
  if (key === "scale") return "scale";
  return "param";
}

/** What a value is called, where a picture says it: the drawer collapsed shows it in place of the name (ui/focus.ts). Any other value is shown by its name. */
const VALUE_ICONS: Readonly<Record<string, IconName>> = { turn: "turn", scale: "scale", across: "across", down: "updown", width: "width", height: "height", size: "size", length: "size", points: "points", sides: "polygon", corners: "polygon", pinch: "pinch", round: "round", "corner radius": "round", shows: "eye", opacity: "alpha", stroke: "stroke", thickness: "stroke", shadow: "shadow", brightness: "bright", spread: "spread" };
export const valueIcon = (label: string): IconName | undefined => (Object.hasOwn(VALUE_ICONS, label) ? VALUE_ICONS[label] : undefined);

/** A library motion's icon, by its name. */
export function expressionIcon(expression: string): IconName {
  expression = expression.split("#")[0]!;
  return expression in PATHS ? (expression as IconName) : expression === "breathes" ? "breathes" : "expression";
}

/** An input shape's icon. */
export function shapeIcon(shape: Shape | undefined): IconName {
  return shape === "moment" || shape === "span" || shape === "level" || shape === "direction" ? shape : "param";
}

/** Put its icon before the words of every element marked `data-icon` in `root` (the page's static headings, tabs and buttons). */
export function decorateIcons(root: ParentNode): void {
  for (const element of root.querySelectorAll<HTMLElement>("[data-icon]")) {
    const name = element.dataset.icon as IconName;
    if (!(name in PATHS) || element.querySelector(":scope > svg.icon")) continue;
    element.prepend(icon(name));
  }
}
