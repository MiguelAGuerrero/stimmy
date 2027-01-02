// A sound's last change, where the page goes before it is written. The store
// writes in its own time, and a page that is loaded again does not wait for
// it, so as the page is put away what is not written yet is kept beside it, at
// once (web/kept.ts), and is the sound's when the sounds are next read.
//
// All of the sound but its audio, which is too large, and its waveform, which
// is the audio's: a change is only taken back onto the audio it was made on.

import { namesKept, readKept, triedToKeep } from "../kept.ts";
import type { SoundRecord } from "./store.ts";

const KEY = "stimmy.unwritten";

interface Unwritten {
  readonly sound: Omit<SoundRecord, "bytes" | "peaks">;
  /** How large its audio is, to know it by. */
  readonly size: number;
}

/** Keep what `records` are now, until they are written. Where there is no room, the store may still be in time. */
export function keepUnwritten(records: readonly SoundRecord[]): void {
  if (records.length === 0) return;
  triedToKeep<Unwritten>(KEY, {}, Object.fromEntries(records.map(({ bytes, peaks: _peaks, ...sound }) => [sound.id, { sound, size: bytes.size }])));
}

/** The sound `id` is written, or gone. */
export function forgetUnwritten(id: string): void {
  if (namesKept(KEY).has(id)) triedToKeep<unknown>(KEY, { [id]: undefined }, {});
}

/** `stored` as they were last changed, and which of them are not written so. */
export function withUnwritten(stored: readonly SoundRecord[]): { readonly sounds: SoundRecord[]; readonly late: SoundRecord[] } {
  const kept = readKept(KEY, (value) => value as Unwritten);
  const late: SoundRecord[] = [];
  const sounds = stored.map((record) => {
    const its = Object.hasOwn(kept, record.id) ? kept[record.id] : undefined;
    if (its?.sound?.id !== record.id || !Array.isArray(its.sound.marks) || its.size !== record.bytes.size) return record;
    const now = { ...its.sound, bytes: record.bytes, peaks: record.peaks };
    late.push(now);
    return now;
  });
  // One deleted since, or whose audio is another now, is of no more use.
  for (const id of Object.keys(kept)) if (!late.some((record) => record.id === id)) forgetUnwritten(id);
  return { sounds, late };
}
