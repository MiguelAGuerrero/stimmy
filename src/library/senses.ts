// The words a formula reads the running scene by (src/scene/senses.ts), as
// nodes: `time`, `beat`, `tempo`, `hold`, `tap.ago` and where it landed, and a finger. Data, as
// motions are. A place arrives as a share of FINGER_FAR.

import { BEATS, TEMPO, type SensesDefinition } from "../scene/index.ts";
import { FINGER_FAR } from "./expressions/index.ts";

/** Seconds a hold takes to come up, or go, most of the way, read by itself; and a finger's place to be caught up with. */
const [HOLDS, FOLLOWS] = [0.45, 0.08];
/** `name`: `to`, eased after it over about `seconds`. */
const eased = (name: string, to: string, seconds: number): SensesDefinition["nodes"] => ({
  dt: { op: "age", reset: 1 },
  [`${name}.by`]: { op: "divide", a: "dt", b: seconds },
  [`${name}.share`]: { op: "clamp", x: `${name}.by`, min: 0, max: 1 },
  [`${name}.was`]: { op: "previous", x: name },
  [name]: { op: "mix", a: `${name}.was`, b: to, t: `${name}.share` },
});

export const SENSES: SensesDefinition = {
  nodes: {
    time: { op: "age", reset: 0 },
    beats: { op: "add", a: BEATS, b: 0 },
    tempo: { op: "add", a: TEMPO, b: 0 },
    // As it is played, for a motion to shape, swell(hold); and by itself, softened.
    held: { op: "clamp", x: "note", min: 0, max: 1 },
    ...eased("hold", "held", HOLDS),
    tap: { op: "clamp", x: "hit", min: 0, max: 1 },
    drags: { op: "clamp", x: "drag", min: 0, max: 1 },
    // A tap is told as it lands, however long it lasts.
    tapped: { op: "compare", a: "hit", test: ">", b: 0 },
    before: { op: "previous", x: "tapped" },
    lands: { op: "compare", a: "tapped", test: ">", b: "before" },
    landing: { op: "multiply", a: "lands", b: "tap" },
    taps: { op: "history", when: "lands", size: 1 },
    ago: { op: "recall", from: "taps", index: 0, limit: 60 },
    across: { op: "multiply", a: "tapAcross", b: FINGER_FAR },
    down: { op: "multiply", a: "tapUp", b: -FINGER_FAR },
    tapX: { op: "latch", value: "across", when: "lands" },
    tapY: { op: "latch", value: "down", when: "lands" },
    there: { op: "compare", a: "finger", test: ">", b: 0 },
    ...eased("on", "there", FOLLOWS * 2),
    fingerRight: { op: "multiply", a: "fingerAcross", b: FINGER_FAR },
    fingerDown: { op: "multiply", a: "fingerUp", b: -FINGER_FAR },
    // Let go, it stays where it was as it fades.
    lastX: { op: "latch", value: "fingerRight", when: "there" },
    lastY: { op: "latch", value: "fingerDown", when: "there" },
    ...eased("fingerX", "lastX", FOLLOWS),
    ...eased("fingerY", "lastY", FOLLOWS),
  },
  near: 120,
  words: { time: "time", beat: "beats", tempo: "tempo", hold: "hold", "hold.played": "held", tap: "tap", "tap.lands": "landing", drag: "drags", "tap.ago": "ago", "tap.x": "tapX", "tap.y": "tapY", "finger.on": "on", "finger.x": "fingerX", "finger.y": "fingerY" },
};
