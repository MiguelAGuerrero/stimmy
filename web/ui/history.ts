// What an entity remembers (docs/mockups/event-history.html): its taps and
// holds of the last eight seconds on a strip, how far back it looks as a line
// dragged on it, and under it what each gives now, with a link button: picked
// up there, it is linked as any driver of the tray.
//
// The strip shows what happened whether or not anything is linked to it. What
// is given is worked out by the library's own motions, run here on what
// the chosen entity hears, so a row reads as its link will.

import { carryState, createState, step, type Patch, type State } from "../../src/core/index.ts";
import { FASTEST, HOLD_MEMORY, LONGEST, TAP_MEMORY } from "../../src/library/index.ts";
import { buildNodes, OFF_NOW, type Registry } from "../../src/scene/index.ts";
import { el } from "./dom.ts";
import { icon } from "./icons.ts";

/** The two events remembered. */
export type Remembered = "tap" | "hold";
/** Each one's motions, in the order shown. */
export const MEMORIES: Readonly<Record<Remembered, readonly string[]>> = { tap: Object.keys(TAP_MEMORY), hold: Object.keys(HOLD_MEMORY) };
/** The event a motion remembers, if it is one that does. */
export const remembers = (behaviour: string): Remembered | undefined => (Object.keys(MEMORIES) as Remembered[]).find((event) => MEMORIES[event].includes(behaviour.split("#")[0]!));

/** The seconds the strip shows, and how near and far the line goes. */
const SHOWN = 8;
const [NEAR, FAR] = [0.5, 7.5];
export const MEMORY_COLOURS: Readonly<Record<Remembered, string>> = { tap: "#ff8c9a", hold: "#7fb0ff" };

/** What is heard now: how strong a tap and a hold are (0, none), and where the tap is. */
export interface HeardNow {
  readonly tap: number;
  readonly hold: number;
  readonly x: number;
  readonly y: number;
  /** How far off the beat now is. */
  readonly off: number;
}

export interface HistoryHooks {
  readonly registry: Registry;
  /** How far back the chosen entity's links look, in seconds, if it has any on this event. */
  readonly within: (event: Remembered) => number | undefined;
  /** Make them look so far back. */
  readonly setWithin: (event: Remembered, seconds: number) => void;
  /** Pick `expression` up to link it, or put it down; and which is in hand. */
  readonly arm: (expression: string) => void;
  readonly armed: () => string | undefined;
  /** The pad pressed (true) and let go, as a finger on the entity. */
  readonly press: (down: boolean) => void;
}

export interface History {
  readonly element: HTMLElement;
  /** How far back a new link looks. */
  within(event: Remembered): number;
  /** One engine step of what is heard. */
  step(heard: HeardNow, dt: number): void;
  /** Whether it shows something still moving, so the page goes on. */
  live(): boolean;
  /** Draw the strip and the values, if they show. */
  draw(): void;
  /** Draw the rows again: another entity, or what is in hand. */
  refresh(entity: string): void;
}

interface Past {
  readonly from: number;
  to: number | undefined;
  strength: number;
}

/** What a value from 0 to 1 is, in what it is counted in. */
export function said(expression: string, value: number, within: number): string {
  switch (expression) {
    case "tapCount":
    case "holdCount":
      return String(Math.round(value * 8));
    case "tapPace":
      return `${(value * FASTEST).toFixed(1)}/s`;
    case "tapRecent":
    case "holdRecent":
      return value <= 0 ? "–" : `${((1 - value) * within).toFixed(1)} s`;
    case "holdLength":
      return `${(value * LONGEST).toFixed(1)} s`;
    case "tapSteady":
      return value > 0.5 ? "yes" : "no";
    default:
      return value.toFixed(2);
  }
}

export function createHistory(hooks: HistoryHooks): History {
  const looks: Record<Remembered, number> = { tap: 4, hold: 4 };
  let event: Remembered = "tap";
  let entity = "";
  let now = 0;
  let past: Record<Remembered, Past[]> = { tap: [], hold: [] };
  const within = (of: Remembered) => hooks.within(of) ?? looks[of];
  const patchOf = (): Patch => ({
    properties: {}, links: [],
    nodes: buildNodes(Object.fromEntries((["tap", "hold"] as const).flatMap((of) => MEMORIES[of].map((name) => {
      const { inputs, knobs = {} } = hooks.registry.expressions![name]!;
      return [name, { expression: name, in: Object.fromEntries(Object.keys(inputs).map((port) => [port, `given ${port}`])), ...("within" in knobs ? { knobs: { within: within(of) } } : {}) }];
    }))), hooks.registry),
  });
  let patch = patchOf();
  let state: State = createState(patch);
  let looked = "";
  /** The patch at how far back it looks now, with what it remembers. */
  const relook = () => {
    const wanted = `${within("tap")} ${within("hold")}`;
    if (wanted === looked) return;
    looked = wanted;
    const next = patchOf();
    state = carryState(patch, state, next);
    patch = next;
  };

  const element = el("div", "history");
  const strip = el("div", "history-strip");
  const canvas = el("canvas", "");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Taps and holds over the last eight seconds");
  const line = el("div", "history-line");
  line.tabIndex = 0;
  line.setAttribute("role", "slider");
  line.setAttribute("aria-label", "How far back it looks, in seconds");
  line.ariaValueMin = String(NEAR);
  line.ariaValueMax = String(FAR);
  const pad = el("button", "history-pad", icon("moment"));
  pad.type = "button";
  pad.setAttribute("aria-label", "Tap or hold");
  strip.append(canvas, line);
  const events = el("div", "history-events");
  events.setAttribute("role", "group");
  const rows = el("div", "history-rows");
  element.append(el("div", "history-top", strip, pad), events, rows);

  /** Where `t` seconds ago is on the strip, a share of its width. */
  const placeOf = (ago: number) => 1 - ago / SHOWN;
  let shown: { readonly name: string; readonly bar: HTMLElement; readonly value: HTMLElement; readonly signed: boolean }[] = [];
  function fill(): void {
    events.replaceChildren(...(["tap", "hold"] as const).map((of) => {
      const b = el("button", "focus-chip small", of);
      b.type = "button";
      b.setAttribute("aria-pressed", String(of === event));
      b.addEventListener("click", () => {
        event = of;
        fill();
        draw();
      });
      return b;
    }));
    element.style.setProperty("--c", MEMORY_COLOURS[event]);
    shown = [];
    rows.replaceChildren(...MEMORIES[event].map((name) => {
      const expression = hooks.registry.expressions![name]!;
      const signed = expression.outputs.amount === "direction";
      const bar = el("i", "");
      const value = el("output", "");
      const armed = hooks.armed() === name;
      const link = el("button", "row-link", icon("link"));
      link.type = "button";
      link.setAttribute("aria-label", `Link ${expression.label}`);
      link.setAttribute("aria-pressed", String(armed));
      link.addEventListener("click", () => hooks.arm(name));
      shown.push({ name, bar, value, signed });
      return el("div", `history-row${armed ? " armed" : ""}`, el("span", "", expression.label!.slice(event.length + 1)), el("div", signed ? "history-bar signed" : "history-bar", bar), value, link);
    }));
  }

  // A drag on the line changes how far back is looked at as it goes; the links follow once it is let go.
  const look = (seconds: number, final: boolean) => {
    looks[event] = Math.min(FAR, Math.max(NEAR, Math.round(seconds * 10) / 10));
    if (final) hooks.setWithin(event, looks[event]);
    draw();
  };
  let dragging = false;
  const pulled = (e: PointerEvent, final: boolean) => {
    const box = strip.getBoundingClientRect();
    look(((box.right - e.clientX) / box.width) * SHOWN, final);
  };
  line.addEventListener("pointerdown", (e) => {
    line.setPointerCapture(e.pointerId);
    looks[event] = within(event);
    dragging = true;
  });
  line.addEventListener("pointermove", (e) => dragging && pulled(e, false));
  line.addEventListener("pointerup", (e) => {
    if (!dragging) return;
    dragging = false;
    pulled(e, true);
  });
  line.addEventListener("pointercancel", () => (dragging = false));
  line.addEventListener("keydown", (e) => {
    const by = e.key === "ArrowLeft" ? 0.5 : e.key === "ArrowRight" ? -0.5 : 0;
    if (by !== 0) look(within(event) + by, true);
  });
  pad.addEventListener("pointerdown", (e) => {
    pad.setPointerCapture(e.pointerId);
    hooks.press(true);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) pad.addEventListener(type, () => hooks.press(false));
  pad.addEventListener("contextmenu", (e) => e.preventDefault());
  pad.addEventListener("keydown", (e) => (e.key === " " || e.key === "Enter") && !e.repeat && hooks.press(true));
  pad.addEventListener("keyup", () => hooks.press(false));

  const showing = () => element.isConnected && element.offsetParent !== null;
  function draw(): void {
    if (!showing()) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const [w, h] = [strip.clientWidth, strip.clientHeight];
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) Object.assign(canvas, { width: Math.round(w * ratio), height: Math.round(h * ratio) });
    const g = canvas.getContext("2d")!;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    const looking = dragging ? looks[event] : within(event);
    const x = (t: number) => placeOf(now - t) * w;
    const edge = placeOf(looking) * w;
    g.fillStyle = "#161a2c";
    g.fillRect(edge, 0, w - edge, h);
    for (const { from, to, strength } of past.hold) {
      const [a, b] = [Math.max(x(from), 0), x(to ?? now)];
      if (b < 0) continue;
      g.globalAlpha = (event === "hold" ? 1 : 0.35) * (b >= edge ? 1 : 0.35);
      g.fillStyle = MEMORY_COLOURS.hold;
      const tall = 5 + strength * 9;
      g.beginPath();
      g.roundRect(a, h - 5 - tall, Math.max(b - a, 4), tall, 3);
      g.fill();
    }
    for (const { from, strength } of past.tap) {
      const a = x(from);
      if (a < 0) continue;
      g.globalAlpha = (event === "tap" ? 1 : 0.35) * (a >= edge ? 1 : 0.35);
      g.fillStyle = MEMORY_COLOURS.tap;
      const [foot, tall] = [h - 23, 6 + strength * (h - 40)];
      g.fillRect(a - 1, foot - tall, 2, tall);
      g.beginPath();
      g.arc(a, foot - tall, 3.5, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = "#9aa0b8";
    g.font = "11px ui-monospace, Menlo, monospace";
    g.textAlign = edge > 50 ? "right" : "left";
    g.fillText(`${looking.toFixed(1)} s`, edge + (edge > 50 ? -12 : 12), 13);
    line.style.left = `${edge}px`;
    line.ariaValueNow = looking.toFixed(1);
    for (const { name, bar, value, signed } of shown) {
      const v = state.nodes[`${name}.amount`]?.output ?? 0;
      if (signed) Object.assign(bar.style, { left: `${50 + Math.min(v, 0) * 50}%`, width: `${Math.abs(v) * 50}%` });
      else bar.style.width = `${Math.min(Math.max(v, 0), 1) * 100}%`;
      const text = said(name, v, looking);
      if (value.textContent !== text) value.textContent = text;
    }
  }

  return {
    element,
    within,
    step(heard, dt) {
      relook();
      step(patch, state, { "given tap": heard.tap, "given hold": heard.hold, "given x": heard.x, "given y": heard.y, [OFF_NOW]: heard.off }, dt);
      now += dt;
      for (const what of ["tap", "hold"] as const) {
        const [value, all] = [heard[what], past[what]];
        const last = all.at(-1);
        const going = last !== undefined && last.to === undefined;
        if (value > 0 && !going) all.push({ from: now, to: undefined, strength: value });
        else if (value > 0) last!.strength = Math.max(last!.strength, value);
        else if (going) last.to = now;
        if (all.length > 0 && all[0]!.to !== undefined && now - all[0]!.to > SHOWN) all.shift();
      }
    },
    live: () => showing() && (past.tap.length > 0 || past.hold.length > 0),
    draw,
    refresh(name) {
      if (name !== entity) {
        entity = name;
        past = { tap: [], hold: [] };
        patch = patchOf();
        state = createState(patch);
      }
      fill();
    },
  };
}
