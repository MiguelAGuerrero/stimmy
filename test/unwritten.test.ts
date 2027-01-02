// A sound's last change, where the page goes before it is written (web/audio/unwritten.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import type { SoundRecord } from "../web/audio/store.ts";

const kept = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } });
const { forgetUnwritten, keepUnwritten, withUnwritten } = await import("../web/audio/unwritten.ts");

const sound = (id: string, more: Partial<SoundRecord> = {}): SoundRecord => ({ id, name: id, bytes: new Blob([new Uint8Array(8)]), length: 1, peaks: [0, 1], marks: [], auto: true, added: 1, ...more });
const nothing = () => assert.deepEqual(JSON.parse(kept.get("stimmy.unwritten") ?? "{}"), {});

test("a change not yet written is the sound's when it is read, with its audio and waveform, until it is written", () => {
  kept.clear();
  const stored = [sound("a", { part: { start: 0, end: 0.5 } as never }), sound("b")];
  keepUnwritten([{ ...stored[0]!, part: undefined, markers: [0.25] }]);
  const { sounds, late } = withUnwritten(stored);
  assert.deepEqual(sounds[0], { ...sound("a"), markers: [0.25], bytes: stored[0]!.bytes });
  assert.equal(sounds[0]!.bytes, stored[0]!.bytes);
  assert.equal(sounds[0]!.part, undefined, "what was taken away is not back");
  assert.equal(sounds[1], stored[1]);
  assert.deepEqual(late, [sounds[0]]);
  assert.equal(withUnwritten(stored).late.length, 1, "still there while it is not written");
  forgetUnwritten("a");
  assert.equal(withUnwritten(stored).sounds[0], stored[0]);
  nothing();
});

test("one deleted, or whose audio is another by now, is left as it is stored", () => {
  kept.clear();
  keepUnwritten([sound("gone"), sound("cut", { markers: [0.5] })]);
  const stored = [sound("cut", { bytes: new Blob([new Uint8Array(4)]) })];
  assert.deepEqual(withUnwritten(stored), { sounds: stored, late: [] });
  nothing();
});
