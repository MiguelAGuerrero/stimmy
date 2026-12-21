import { test } from "node:test";
import assert from "node:assert/strict";
import type { Act, Target } from "../web/acts.ts";
import * as now from "../web/sources/fx.ts";
import * as before from "../web/sources/fx-reference.ts";
import { ARP, consumes, echoGenerator, generate, notesOf, offAt, rollGenerator, type Generator, type Heard, type Note } from "../web/sources/generate.ts";

/** A fixed sequence of numbers in [0, 1), so a session repeats exactly. */
function numbers(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const TARGETS: Target[] = [
  { entity: "circle", input: "hit" },
  { entity: "circle", input: "note" },
  { entity: "ring", input: "hit" },
  { source: "sound:kick" },
  { source: "sound:bell" },
];
const OWNERS = ["pointer 1", "pointer 2", "pad", "loop 1 pointer 1"];
const brief = (act: Act) =>
  `${act.down ? "down" : "up"} ${"entity" in act.target ? `${act.target.entity}.${act.target.input}` : act.target.source} ${act.owner}${act.down ? ` ${(act.value ?? 1).toFixed(4)}` : ""}${act.effect ? " fx" : ""}${act.echo ? ` e${act.echo}` : ""}`;

/**
 * One session, played the same through the effects as they were (the
 * reference) and as generators: acts heard at random times, Echo and Roll
 * turned on and off, rolls ended by a lift, loops echoing out; stepped as the
 * looper steps, a 120th of a second at 100 bpm. Every step must give the same
 * acts, and every act heard must pass or wait the same.
 */
function session(seed: number): { steps: number; acts: number } {
  const r = numbers(seed);
  const a = before.createFx();
  const b = now.createFx();
  const held = new Map<string, { target: Target; owner: string }>();
  const dt = 100 / 60 / 120;
  let beats = 0;
  let count = 0;
  const same = (x: readonly Act[], y: readonly Act[], what: string) => {
    assert.deepEqual(y.map(brief).sort(), x.map(brief).sort(), `${what} at beat ${beats.toFixed(4)} (seed ${seed})`);
    count += x.length;
  };
  for (let step = 0; step < 2400; step++) {
    beats += dt;
    same(before.due(a, beats), now.due(b, beats), "due");
    const roll = r();
    if (roll < 0.01) {
      a.echo = b.echo = !a.echo;
    } else if (roll < 0.02) {
      const length = a.roll === undefined ? [0.25, 0.5, 1 / 3][Math.floor(r() * 3)] : undefined;
      same(before.setRoll(a, length), now.setRoll(b, length), "setRoll");
    } else if (roll < 0.06) {
      // Something pressed, given again, or let go, a little after the step.
      const at = beats + r() * dt;
      const pick = held.size > 0 && r() < 0.5 ? [...held.values()][Math.floor(r() * held.size)]! : { target: TARGETS[Math.floor(r() * TARGETS.length)]!, owner: OWNERS[Math.floor(r() * OWNERS.length)]! };
      const key = JSON.stringify(pick);
      const down = !held.has(key) || r() < 0.4;
      const act: Act = { target: pick.target, owner: pick.owner, down, ...(down ? { value: Math.round(r() * 100) / 100 } : {}) };
      if (down) held.set(key, pick);
      else held.delete(key);
      assert.equal(now.passes(b, act), before.passes(a, act), `passes ${brief(act)} at beat ${beats.toFixed(4)} (seed ${seed})`);
      before.hear(a, act, at);
      now.hear(b, act, at);
    } else if (roll < 0.065 && held.size > 0) {
      const { target, owner } = [...held.values()][0]!;
      before.endRepeat(a, target, owner);
      now.endRepeat(b, target, owner);
    } else if (roll < 0.067) {
      const acts = [{ act: { target: TARGETS[0]!, owner: "loop 2 pointer 1", down: true, value: 0.9 }, at: beats - 0.5 }, { act: { target: TARGETS[0]!, owner: "loop 2 pointer 1", down: false }, at: beats - 0.3 }];
      before.echoOut(a, acts);
      now.echoOut(b, acts);
      assert.equal(now.pending(b, "loop 2 "), before.pending(a, "loop 2 "));
    }
    assert.equal(now.busy(b), before.busy(a), `busy at beat ${beats.toFixed(4)} (seed ${seed})`);
  }
  return { steps: 2400, acts: count };
}

test("Roll and Echo as generators give what the effects gave, step by step, in 20 random sessions", () => {
  let acts = 0;
  for (let seed = 1; seed <= 20; seed++) acts += session(seed).acts;
  assert.ok(acts > 1000, `the sessions made acts (${acts})`);
});

const hold = (down: boolean, owner = "pointer 1", value = 1, input = "hit"): Act => ({ target: { entity: "circle", input }, down, owner, ...(down ? { value } : {}) });
const sound = (id: string, down = true): Act => ({ target: { source: `sound:${id}` }, down, owner: "pad" });
const at = (act: Act, t: number): Heard => ({ act, at: t });
const show = (made: readonly { act: Act; at: number }[]) => made.map((m) => `${m.at.toFixed(3)} ${m.act.down ? "+" : "-"}${"source" in m.act.target ? m.act.target.source.slice(6) : m.act.target.input}${m.act.down ? ` ${(m.act.value ?? 1).toFixed(2)}` : ""}`);

test("notesOf: a start, its changes of strength and its stop are one note; a sound started again is a new one", () => {
  const notes = notesOf([at(hold(true, "p", 0.5), 0), at(hold(true, "p", 0.8), 0.2), at(sound("a"), 0.3), at(hold(false, "p"), 1), at(sound("a"), 1.5)]);
  assert.deepEqual(notes.map((n) => [n.start, n.end, n.values.map((v) => v.value)]), [
    [0, 1, [0.5, 0.8]],
    [0.3, 1.5, [1]],
    [1.5, undefined, [1]],
  ]);
});

test("arp: the notes held in turn, up by their place, on each step that is not a rest, as strong as the note and the step", () => {
  const gen: Generator = { ...ARP, steps: [1, 0, 0.5, 1] };
  const notes = notesOf([at(sound("c"), 0), at(sound("a"), 0.1), at(sound("b"), 0.1), at(sound("c", false), 2), at(sound("a", false), 2), at(sound("b", false), 2)]);
  const rank = (t: Target) => "abc".indexOf("source" in t ? t.source.slice(6) : "");
  // The first step is the first press, alone; then a, b, c in their places, step 1 a rest.
  assert.deepEqual(show(generate(gen, { notes }, -1, 1.1, rank)), ["0.000 +c 1.00", "0.500 +c 0.50", "0.750 +a 1.00", "1.000 +b 1.00"]);
  assert.ok(consumes(gen), "its presses are its input");
  assert.equal(consumes(rollGenerator()), false);
});

test("arp orders: down, up and down, as played; random repeats exactly", () => {
  const notes: Note[] = ["a", "b", "c"].map((id, i) => ({ target: { source: `sound:${id}` }, owner: "pad", start: i * 0.01, values: [{ at: 0, value: 1 }] }));
  const rank = (t: Target) => "abc".indexOf("source" in t ? t.source.slice(6) : "");
  const order = (o: Generator["order"]) => generate({ ...ARP, order: o, steps: [1] }, { notes }, 0.05, 2.05, rank).map((m) => ("source" in m.act.target ? m.act.target.source.slice(6) : "")).join("");
  assert.equal(order("up"), "bcabcabc");
  assert.equal(order("down"), "abcbacba".replace(/./g, (_, i) => "cba"[(i + 1) % 3]!));
  assert.equal(order("updown"), "bcbabcba");
  assert.equal(order("played"), "bcabcabc");
  assert.equal(order("random"), order("random"));
  assert.ok(new Set(order("random")).size > 1);
});

test("a generated hold is let go a gate into its step; swing makes every other step late", () => {
  const notes = notesOf([at(hold(true), 0), at(hold(false), 1)]);
  const gen: Generator = { ...ARP, steps: [1], gate: 0.25, swing: 0.5 };
  assert.deepEqual(show(generate(gen, { notes }, -1, 0.7)), ["0.000 +hit 1.00", "0.063 -hit", "0.375 +hit 1.00", "0.438 -hit", "0.500 +hit 1.00", "0.563 -hit"]);
});

test("roll: the press is step 0 and sounds; each step after, again; a change of strength waits while it is let go", () => {
  const roll = rollGenerator(0.5);
  const notes = notesOf([at(hold(true, "p", 0.6), 0), at(hold(true, "p", 0.9), 0.3), at(hold(false, "p"), 1.2)]);
  assert.deepEqual(show(generate(roll, { notes }, -1, 2)), ["0.250 -hit", "0.500 +hit 0.90", "0.750 -hit", "1.000 +hit 0.90"]);
  assert.equal(offAt(roll, notes[0]!, 0.3), true);
  assert.equal(offAt(roll, notes[0]!, 0.6), false);
});

test("echo: each act again, weaker each time, its stops as many; asked in two halves, the same as at once", () => {
  const heard = [at(hold(true, "p", 1), 0), at(hold(false, "p"), 0.1)];
  const gen = echoGenerator(0.5);
  const whole = generate(gen, { heard }, -1, 10);
  assert.deepEqual(whole.slice(0, 2).map((m) => m.act.owner), ["p echo 1", "p echo 1"]);
  assert.deepEqual([...generate(gen, { heard }, -1, 1.3), ...generate(gen, { heard }, 1.3, 10)], whole);
});
