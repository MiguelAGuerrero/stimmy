// What shows while a scene opens (web/opening.ts): what the page left hands to the next.

import { test } from "node:test";
import assert from "node:assert/strict";
import { forgetStill, keepPlace, keepStill, leaveFor, stillArea, stillShort, type Opening } from "../web/opening.ts";

test("a scene's picture is handed on where the scene will be; edited since, its name alone", () => {
  const kept = new Map<string, string>();
  const given = {
    localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) },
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
    keepStill("lotus", { toDataURL: () => "data:," } as unknown as HTMLCanvasElement, { width: 440, height: 500 });
    keepPlace({ x: 195, y: 180, scale: 1.5, width: 390, height: 360, pad: "under" });
    const shown = leave();
    assert.equal(given.location.href, url.toString());
    assert.equal(shown.still, "data:,");
    // Its middle where the scene's is, and its pixel as large: 440 by 500 of the scene, at 1.5.
    assert.match(shown.at!, /^left:-135px;top:-195px;width:660px;height:750px;/);
    // Cut to what shows of the scene, and as far under the pad as the pad's fade.
    assert.match(shown.at!, /--top:195px;--right:135px;--bottom:171px;--left:135px;--foot:24px;--side:0px$/);
    assert.equal(stillShort("lotus"), false);
    // Opened in Edit, whose canvas is small there, it is as large as Play's while it loads.
    leaveFor(url, "Opening Lotus", { name: "lotus", mode: "edit" });
    assert.match((JSON.parse(kept.get("stimmy.opening")!) as Opening).at!, /width:440px;height:500px;/);
    // More room than it shows: it is to be drawn again.
    keepPlace({ x: 195, y: 300, scale: 1, width: 390, height: 600, pad: "under" });
    assert.deepEqual(stillArea(), { width: 438, height: 648 });
    assert.equal(stillShort("lotus"), true);
    forgetStill("lotus");
    const bare = leave();
    assert.deepEqual([bare.says, bare.still, bare.at], ["Opening Lotus", undefined, undefined]);
    // The ring stands where it stood on the page left, from the top: the next page's window may be short at first.
    Object.assign(given.window, { showOpening: () => ({ querySelector: (of: string) => (of === ".foot" ? { getBoundingClientRect: () => ({ top: 484 }) } : null) }) });
    assert.equal(leave().foot, 484);
  } finally {
    for (const [name, descriptor] of was) {
      if (descriptor === undefined) delete (globalThis as Record<string, unknown>)[name];
      else Object.defineProperty(globalThis, name, descriptor);
    }
  }
});
