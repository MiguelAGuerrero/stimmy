// What shows while a scene opens (web/opening.ts): what the page left hands to the next.

import { test } from "node:test";
import assert from "node:assert/strict";
import { ACROSS, forgetStill, keepPlace, keepStill, leaveFor, type Opening } from "../web/opening.ts";

test("a scene's picture is handed on where the scene will be; edited since, its name alone", () => {
  const kept = new Map<string, string>();
  const given = {
    sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
    location: { href: "" }, innerWidth: 390, innerHeight: 664, window: {}, addEventListener: () => {}, matchMedia: () => ({ matches: false }),
  };
  const was = Object.keys(given).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, value] of Object.entries(given)) Object.defineProperty(globalThis, name, { value, configurable: true });
  try {
    const url = new URL("http://x/?scene=lotus");
    const leave = () => {
      leaveFor(url, "Opening Lotus", { name: "lotus", mode: "play" });
      return JSON.parse(kept.get("stimmy.opening")!) as Opening;
    };
    keepStill("lotus", { toDataURL: () => "data:," } as unknown as HTMLCanvasElement);
    keepPlace("play", 195, 180, 1.5);
    const shown = leave();
    assert.equal(given.location.href, url.toString());
    assert.equal(shown.still, "data:,");
    assert.deepEqual(shown.at, { left: 195 - ACROSS * 0.75, top: 180 - ACROSS * 0.75, size: ACROSS * 1.5 });
    forgetStill("lotus");
    const bare = leave();
    assert.deepEqual([bare.says, bare.still, bare.at], ["Opening Lotus", undefined, undefined]);
  } finally {
    for (const [name, descriptor] of was) {
      if (descriptor === undefined) delete (globalThis as Record<string, unknown>)[name];
      else Object.defineProperty(globalThis, name, descriptor);
    }
  }
});
