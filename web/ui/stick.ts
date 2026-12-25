// The stick under the scene in Play (docs/loops-plan.md, "The stick"; mockup
// docs/mockups/effect-gestures.html): one thumb bends what the other hand
// plays, for as long as it stays. What each way gives is data
// (web/sources/stick.ts), drawn on it from what it holds:
//
//   up, aside   given while held, more the further; both at once in between
//   out         past the dashed rim: what sounded is left going, as it was
//               before the thumb went by the rest on its way out, and the
//               stick is free again once the thumb lifts
//   down        what was just played goes by above it, the beats the thumb
//               takes lit; lifted, they are kept as a loop
//
// Keys: an arrow held gives its way at half; Down keeps as it is let go;
// Enter with one held leaves it going.

import type { Target } from "../acts.ts";
import type { Phrase } from "../sources/catch.ts";
import type { Given } from "../sources/fx.ts";
import type { Generator } from "../sources/generate.ts";
import { ASIDE, KEEPS, OUT, readStick, UP, type StickAt } from "../sources/stick.ts";
import { el } from "./dom.ts";

const SVG = "http://www.w3.org/2000/svg";
const LONGEST = KEEPS.at(-1)!;
/** Milliseconds a thumb stays on what it means: less, it was only passing. */
const MEANT = 200;

export interface StickHooks {
  /** What it gives now to all that is played: nothing, once let go. */
  readonly give: (given: Given | undefined) => void;
  /** Leave what sounds now going by itself. */
  readonly leave: (given: Given) => void;
  /** Keep the last `beats` of what was played. */
  readonly keep: (beats: number) => void;
  /** What was just played. */
  readonly played: () => Phrase | undefined;
  readonly colour: (target: Target) => string;
}

export interface Stick {
  readonly element: HTMLElement;
  /** Whether a thumb is on it, giving something. */
  gives(): boolean;
  /** Let go of, giving and keeping nothing. */
  release(): void;
  /** What was played, drawn again while it is pulled down. Cheap: call every frame. */
  update(): void;
}

/** A length in beats: "1/6", "3/4", "1". */
const fraction = (beats: number): string => (beats >= 1 ? String(beats) : beats === 0.75 ? "3/4" : `1/${Math.round(1 / beats)}`);

/** What a generator makes of one hit, as bars: over a beat while held, over three once let go. */
export function generatorPicture(gen: Generator): string {
  const after = gen.runs.kind === "after";
  const span = after ? 3 : 1;
  const fade = gen.runs.kind === "after" ? gen.runs.fade : 1;
  let out = "";
  for (let k = 0; k * gen.rate < span - 1e-6; k++) {
    const height = 13 * Math.pow(fade, k) * (gen.steps.length === 0 ? 1 : gen.steps[k % gen.steps.length]!);
    if (height > 0.8) out += `<rect x="${(1 + ((k * gen.rate) / span) * 30).toFixed(2)}" y="${(15 - height).toFixed(2)}" width="2" height="${height.toFixed(2)}" rx="1"/>`;
  }
  return `<svg viewBox="0 0 32 16" aria-hidden="true">${out}</svg>`;
}

export function createStick(hooks: StickHooks): Stick {
  const element = el("div", "stick");
  element.tabIndex = 0;
  element.setAttribute("role", "group");
  element.setAttribute("aria-label", `${UP.name} up, ${ASIDE.name} sideways, Keep down`);
  const middle = <T>(list: readonly T[]): T => list[Math.floor((list.length - 1) / 2)]!;
  const way = (className: string, name: string, picture: string) => {
    const it = el("span", `stick-way ${className}`);
    it.innerHTML = picture;
    it.append(el("b", "", name));
    return it;
  };
  const ways = {
    up: way("up", UP.name, generatorPicture(middle(UP.generators))),
    left: way("left", ASIDE.name, generatorPicture(middle(ASIDE.generators))),
    right: way("right", ASIDE.name, generatorPicture(middle(ASIDE.generators))),
    down: way("down", "Keep", `<svg viewBox="0 0 32 16" aria-hidden="true"><circle cx="16" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>`),
  };
  ways.left.setAttribute("aria-hidden", "true");
  const rim = el("i", "stick-rim");
  const knob = el("i", "stick-knob");
  const says = el("output", "stick-says");
  const past = document.createElementNS(SVG, "svg");
  past.setAttribute("class", "stick-past");
  past.setAttribute("aria-hidden", "true");
  element.append(rim, ways.up, ways.left, ways.right, ways.down, knob, says, past);

  let pointer: { id: number; x: number; y: number } | undefined;
  let at: StickAt = { out: false };
  /** Pushed out: nothing more is given until the thumb lifts. */
  let left = false;
  let drawn = "";
  /** What it gives since when, and what it gave last for long enough to be meant. */
  let since = 0;
  let meant: Given | undefined;

  const set = (next: StickAt, x: number, y: number) => {
    const before = at;
    at = left ? { out: false } : next;
    if (at.given?.held !== before.given?.held || at.given?.after !== before.given?.after) {
      const time = performance.now();
      if (before.given === undefined) meant = undefined;
      else if (time - since > MEANT) meant = before.given;
      since = time;
    }
    if (at.out && at.given !== undefined) {
      left = true;
      const given = performance.now() - since > MEANT ? at.given : (meant ?? at.given);
      at = { out: false };
      hooks.leave(given);
      hooks.give(undefined);
    } else if (at.given?.held !== before.given?.held || at.given?.after !== before.given?.after) hooks.give(at.given);
    show(x, y);
  };
  const show = (x: number, y: number) => {
    const push = Math.hypot(x, y);
    const within = Math.min(1, 1 / (push || 1));
    knob.style.transform = left ? "" : `translate(${(x * within * 50).toFixed(1)}cqw, ${(y * within * 50).toFixed(1)}cqw)`;
    const look = `${at.given?.held?.rate} ${at.given?.after?.rate} ${at.keep} ${left} ${pointer !== undefined}`;
    rim.style.opacity = at.given === undefined ? "" : String(Math.min(1, Math.max(0.15, (push - 0.5) / (OUT - 0.6))));
    if (look === drawn) return;
    drawn = look;
    const { held, after } = at.given ?? {};
    element.classList.toggle("held", pointer !== undefined && !left);
    ways.up.classList.toggle("on", held !== undefined);
    for (const it of [ways.left, ways.right]) it.classList.toggle("on", after !== undefined);
    ways.down.classList.toggle("on", at.keep !== undefined);
    says.textContent = [held && `${UP.name} ${fraction(held.rate)}`, after && `${ASIDE.name} ${fraction(after.rate)}`, at.keep && `Keep ${at.keep}`].filter(Boolean).join("  ");
    element.classList.toggle("keeps", at.keep !== undefined);
  };
  const lift = (keeps: boolean) => {
    const { keep, given } = at;
    pointer = undefined;
    left = false;
    at = { out: false };
    show(0, 0);
    if (given !== undefined) hooks.give(undefined);
    if (keeps && keep !== undefined) hooks.keep(keep);
  };

  const from = (event: PointerEvent) => {
    const radius = element.clientWidth / 2 || 1;
    const [x, y] = [(event.clientX - pointer!.x) / radius, (event.clientY - pointer!.y) / radius];
    set(readStick(x, y), x, y);
  };
  element.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || pointer !== undefined) return;
    event.preventDefault();
    element.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    from(event);
  });
  element.addEventListener("pointermove", (event) => {
    if (event.pointerId === pointer?.id) from(event);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    element.addEventListener(type, (event) => {
      if (event.pointerId === pointer?.id) lift(type === "pointerup");
    });
  }
  element.addEventListener("contextmenu", (event) => event.preventDefault());

  // Keys: the arrows are the thumb, half way.
  const KEYS: Readonly<Record<string, readonly [number, number]>> = { ArrowUp: [0, -0.62], ArrowLeft: [-0.62, 0], ArrowRight: [0.62, 0], ArrowDown: [0, 0.75] };
  const down = new Set<string>();
  const keyed = () => {
    let [x, y] = [0, 0];
    for (const key of down) [x, y] = [x + KEYS[key]![0], y + KEYS[key]![1]];
    set(readStick(x, y), x, y);
  };
  element.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && at.given !== undefined) {
      event.preventDefault();
      set({ given: at.given, out: true }, 0, 0);
    }
    if (KEYS[event.key] === undefined || pointer !== undefined) return;
    event.preventDefault();
    if (event.repeat) return;
    down.add(event.key);
    keyed();
  });
  element.addEventListener("keyup", (event) => {
    if (!down.delete(event.key)) return;
    if (down.size === 0) lift(true);
    else keyed();
  });
  element.addEventListener("blur", () => {
    if (down.size === 0) return;
    down.clear();
    lift(false);
  });

  return {
    element,
    gives: () => at.given !== undefined,
    release() {
      down.clear();
      if (pointer !== undefined || at.given !== undefined || at.keep !== undefined) lift(false);
    },
    update() {
      if (at.keep === undefined) return;
      const played = hooks.played();
      const x = (beats: number) => 100 - (beats / LONGEST) * 100;
      let svg = `<rect class="taken" x="${x(at.keep)}" y="0" width="${100 - x(at.keep)}" height="40"/>`;
      for (let beat = 1; beat < LONGEST; beat++) svg += `<path class="beat" d="M${x(beat)} 32V40"/>`;
      for (const note of played?.notes ?? []) {
        const ago = played!.end - note.start;
        if (ago < 0 || ago > LONGEST || note.by === "echo") continue;
        const long = note.end === undefined ? 0 : Math.max(0, note.end - note.start);
        svg += `<rect x="${x(ago).toFixed(2)}" y="8" width="${Math.max(1.2, Math.min((long / LONGEST) * 100 - 0.6, 100)).toFixed(2)}" height="20" rx="0.6" fill="${hooks.colour(note.target)}" opacity="${ago <= at.keep + 1e-6 ? 1 : 0.3}"/>`;
      }
      past.setAttribute("viewBox", "0 0 100 40");
      past.setAttribute("preserveAspectRatio", "none");
      past.innerHTML = svg;
    },
  };
}
