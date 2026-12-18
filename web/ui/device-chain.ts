// The device chain: the Devices tab, after Ableton's and Bitwig's device
// view. The selected entity's devices, left to right in the order a signal
// flows (docs/editor-plan.md):
//
//   inputs   each input, what it drives, and the generators that can be wired
//            to it (the metronome on tap, the holder on press), each with its
//            switch and settings
//   frames   the entity's own devices, then each rack it offers, in a frame
//            with its switch (assign or unassign)
//   cards    one per device: its kind as a coloured tag, its name, its value
//            now, its preset, what it reads, a field per setting, its outputs
//            with their amounts, and the devices that read it. A state
//            machine lights its current state
//
// A number is edited by typing it, or by dragging sideways on its name. Each
// edit goes to the page as a path in the definition (devices.ts), which
// rebuilds the entity; a generator's settings apply at once. Chips at the top
// jump to a frame; on a phone the frames scroll sideways one at a time.

import { SHAPE_COLOURS, wordOf } from "../vocabulary.ts";
import type { Chain, Device, DeviceKind, Output, Path } from "./devices.ts";
import { keepPlace, notePlace } from "./place.ts";

export interface GeneratorView {
  /** Shown beside its switch. */
  readonly name: string;
  /** What the hooks know it by, if not its name (a sound's id: its name is the file's, and may repeat a source's). */
  readonly id?: string;
  /** The input it drives. */
  readonly input: string;
  readonly what: string;
  /** On and driving this entity. */
  readonly on: boolean;
  /** The label of another entity it is driving, if it is on there. */
  readonly elsewhere?: string;
  readonly settings: readonly { key: string; value: number; min: number; max: number; step: number }[];
}

export interface ChainHooks {
  readonly label: string;
  /** The colour of a frame by its name: its group's, as in the Graph and the Inspector. */
  readonly colour: (frame: string, assigned: boolean) => string;
  readonly generators: readonly GeneratorView[];
  /** Switch a generator on (to drive this entity) or off. */
  readonly setGenerator: (name: string, on: boolean) => void;
  readonly setGeneratorSetting: (name: string, key: string, value: number) => void;
  /** Assign or unassign a rack. Returns why not, if it cannot be built. */
  readonly assign: (rack: string, on: boolean) => string | undefined;
  /** Set the number at `path` in the definition. Returns why not, if it cannot be built. */
  readonly setNumber: (path: Path, value: number) => string | undefined;
  /** Values now. */
  readonly node: (id: string) => number | undefined;
  readonly phase: (id: string) => string | undefined;
  readonly input: (name: string) => number;
  readonly generator: (name: string) => number;
  /** Whether a generator is on now, for one that starts and stops by itself (a sound). Else its view's `on`. */
  readonly isOn?: (name: string) => boolean;
}

export interface DeviceChain {
  /** Show the values now. Call once a frame while it shows. */
  update(): void;
  /** Bring a device's card into view, marked for a moment, and focus it unless `focus` is false. */
  reveal(id: string, focus?: boolean): void;
}

export const KIND_COLOURS: Readonly<Record<DeviceKind | "input", string>> = {
  generator: "#6bdfb0",
  detector: "#ffc46b",
  response: "#7fb0ff",
  "state machine": "#b08cff",
  primitive: "#6a6f8a",
  input: "#8a90b0",
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** Set an element's text, only when it changes. */
function put(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function format(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "–";
  const a = Math.abs(value);
  return a >= 100 ? value.toFixed(0) : a >= 10 ? value.toFixed(1) : value.toFixed(2);
}

/** A number to edit: a field to type in, and its name to drag sideways. `commit` returns an error, or undefined. */
function number(name: string, aria: string, value: number, commit: (value: number) => string | undefined, live = false, limits?: { min: number; max: number; step: number }): HTMLElement {
  const field = el("input", "field");
  Object.assign(field, { type: "number", step: String(limits?.step ?? "any"), inputMode: "decimal" });
  if (limits !== undefined) Object.assign(field, { min: String(limits.min), max: String(limits.max) });
  // Six significant figures: a small value is not shown as 0 (39.L3).
  const shown = (v: number) => String(+v.toPrecision(6));
  field.value = shown(value);
  field.setAttribute("aria-label", aria);
  /** The last value that was taken, put back when one is refused. */
  let good = value;
  const send = (typed: number) => {
    // A typed value keeps to a generator's limits, as a drag does (39.L1).
    const v = limits !== undefined && Number.isFinite(typed) ? Math.min(Math.max(typed, limits.min), limits.max) : typed;
    const error = Number.isFinite(v) ? commit(v) : "not a number";
    if (error === undefined) {
      good = v;
      if (v !== typed) field.value = shown(v);
      return;
    }
    // Refused: the last good value comes back, and the panel says why (39.M2).
    field.value = shown(good);
    field.dispatchEvent(new CustomEvent("refused", { bubbles: true, detail: `${aria}: ${error}` }));
  };
  // After the change has finished moving focus, so a rebuild keeps it where it went.
  field.addEventListener("change", () => setTimeout(() => send(field.valueAsNumber)));
  const handle = el("span", "scrub", name);
  handle.title = "Drag sideways to change";
  // A touch on the name drags; it doesn't focus the field and open the keyboard (39.L5).
  handle.addEventListener("click", (event) => event.preventDefault());
  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const start = event.clientX;
    const from = field.valueAsNumber;
    // Each pixel moves a hundredth of the value, or of the generator's range.
    const per = limits !== undefined ? (limits.max - limits.min) / 200 : Math.max(Math.abs(from), 0.1) / 100;
    const move = (e: PointerEvent) => {
      let v = from + (e.clientX - start) * per;
      if (limits !== undefined) v = Math.min(Math.max(Math.round(v / limits.step) * limits.step, limits.min), limits.max);
      field.value = shown(v);
      if (live) send(field.valueAsNumber);
    };
    const end = (e: PointerEvent) => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      // A cancelled drag (the browser took the touch) puts the value back (39.L4).
      if (e.type === "pointercancel") {
        field.value = shown(from);
        if (live) send(from);
        return;
      }
      if (!live && field.valueAsNumber !== from) send(field.valueAsNumber);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  });
  return el("label", "setting", handle, field);
}

function toggle(aria: string, on: boolean, change: (on: boolean) => void): HTMLInputElement {
  const box = el("input", "switch");
  box.type = "checkbox";
  box.checked = on;
  box.setAttribute("aria-label", aria);
  box.addEventListener("change", () => change(box.checked));
  return box;
}

/** Fill `container` with the chain. */
export function renderDeviceChain(container: HTMLElement, name: string, chain: Chain, hooks: ChainHooks): DeviceChain {
  // The strip and each frame's cards keep their scroll across a rebuild (39.M3).
  const PLACES = [".strip", ".cards"];
  const restore = keepPlace(container, name, PLACES);
  if (container.dataset.watched === undefined) {
    container.dataset.watched = "";
    // Scrolls are noted as they happen, so a rebuild while hidden knows them.
    container.addEventListener("scroll", () => notePlace(container, PLACES), { capture: true, passive: true });
    container.addEventListener("refused", (event) => {
      const status = container.querySelector<HTMLElement>(".chain-status");
      if (status !== null) status.textContent = (event as CustomEvent<string>).detail;
    });
  }
  const updates: (() => void)[] = [];
  container.replaceChildren();

  const chips = el("nav", "chips");
  chips.setAttribute("aria-label", "Jump to");
  const strip = el("div", "strip");
  // Why an edit was refused, in words, where a phone shows it (39.M2).
  const status = el("p", "chain-status");
  status.setAttribute("role", "status");
  container.append(chips, status, strip);
  const addFrame = (title: string, colour: string, frame: HTMLElement) => {
    const chip = el("button", "chip", title);
    chip.type = "button";
    chip.style.borderColor = colour;
    // Sideways only: the panel itself stays where it is.
    chip.addEventListener("click", () => strip.scrollTo({ left: frame.offsetLeft - strip.offsetLeft, behavior: "smooth" }));
    chips.append(chip);
    frame.style.setProperty("--frame", colour);
    strip.append(frame);
  };

  const tag = (kind: DeviceKind | "input") => {
    const t = el("span", "kind", kind);
    t.style.color = KIND_COLOURS[kind];
    t.style.borderColor = KIND_COLOURS[kind];
    return t;
  };
  // An input's tag is its word's shape, or "private" outside the vocabulary.
  const shapeTag = (input: string) => {
    const word = wordOf(input);
    const t = el("span", "kind", word?.shape ?? "private");
    t.style.color = t.style.borderColor = word === undefined ? KIND_COLOURS.input : SHAPE_COLOURS[word.shape];
    if (word !== undefined) t.title = `${input}: ${word.meaning}`;
    return t;
  };
  const outputs = (owner: string, list: readonly Output[]) =>
    list.map((out) => number(`→ ${out.to} ×`, `${owner} to ${out.to} amount`, out.amount, (v) => hooks.setNumber(out.path, v)));
  const feeds = (list: readonly string[]) => (list.length === 0 ? [] : [el("p", "feeds", `→ ${list.join(", ")}`)]);

  // Inputs, with their generators.
  const inputsFrame = el("section", "frame");
  inputsFrame.setAttribute("aria-label", "Inputs");
  inputsFrame.append(el("header", "", el("b", "", "Inputs"), el("span", "from", `what ${hooks.label} is given`)));
  const inputCards = el("div", "cards");
  for (const input of chain.inputs) {
    const now = el("span", "now");
    const card = el("article", "card", el("b", "name", input.input), el("div", "head", shapeTag(input.input), now), ...outputs(input.input, input.outputs), ...feeds(input.feeds));
    updates.push(() => put(now, format(hooks.input(input.input))));
    for (const generator of hooks.generators.filter((g) => g.input === input.input)) {
      const key = generator.id ?? generator.name;
      const value = el("span", "now");
      const block = el("div", "generator");
      const what = (on: boolean) => (on ? generator.what : generator.elsewhere !== undefined ? `on, driving ${generator.elsewhere}: switch on to drive ${hooks.label}` : `${generator.what}, off`);
      const box = toggle(`${generator.name} on ${hooks.label}.${input.input}`, generator.on, (on) => hooks.setGenerator(key, on));
      const about = el("p", "what", what(generator.on));
      block.append(
        el("label", "name", box, ` ← ${generator.name}`),
        el("div", "head", tag("generator"), value),
        about,
        ...generator.settings.map((s) => number(s.key, `${generator.name} ${s.key}`, s.value, (v) => (hooks.setGeneratorSetting(key, s.key, v), undefined), true, s)),
      );
      updates.push(() => {
        // One that starts and stops by itself is followed in place, so the chain is not rebuilt each time.
        const on = hooks.isOn?.(key) ?? generator.on;
        if (box.checked !== on) {
          box.checked = on;
          put(about, what(on));
        }
        put(value, on ? format(hooks.generator(key)) : "");
      });
      card.append(block);
    }
    inputCards.append(card);
  }
  inputsFrame.append(inputCards);
  addFrame("Inputs", KIND_COLOURS.input, inputsFrame);

  // The entity's own devices, then each rack.
  for (const frame of chain.frames) {
    const colour = hooks.colour(frame.name, frame.assigned);
    const section = el("section", frame.assigned ? "frame" : "frame off");
    section.setAttribute("aria-label", frame.name);
    const header = el("header", "");
    if (frame.from !== "own") {
      const box = toggle(`${frame.name} assigned`, frame.assigned, (on) => {
        const error = hooks.assign(frame.name, on);
        if (error === undefined) return;
        // Not built: the switch goes back, and the panel says why (39.M1).
        box.checked = !on;
        status.textContent = `${frame.name} can't be ${on ? "assigned" : "removed"}: ${error}`;
      });
      header.append(box);
    }
    const from = frame.from === "own" ? "its own" : frame.from === "library" ? "library rack" : "rack";
    header.append(el("b", "", frame.from === "own" ? hooks.label : frame.name), el("span", "from", from));
    if (frame.about !== undefined) header.append(el("span", "about", frame.about));
    section.append(header);
    const cards = el("div", "cards");
    for (const device of frame.devices) cards.append(card(device, frame.assigned));
    section.append(cards);
    addFrame(frame.from === "own" ? hooks.label : frame.name, colour, section);
  }

  function card(device: Device, running: boolean): HTMLElement {
    const now = el("span", "now");
    const article = el("article", "card", el("b", "name", device.id), el("div", "head", tag(device.kind), now));
    article.dataset.device = device.id;
    article.tabIndex = -1;
    article.append(el("p", "what", device.what + (device.reads.length > 0 ? ` · reads ${device.reads.join(", ")}` : "")));
    if (device.states !== undefined) {
      const states = device.states.map((state) => el("span", "state", state));
      article.append(el("div", "states", ...states));
      if (running) {
        let lit: string | undefined;
        updates.push(() => {
          const phase = hooks.phase(device.id);
          if (phase === lit) return;
          lit = phase;
          device.states!.forEach((state, i) => states[i]!.classList.toggle("lit", state === phase));
        });
      }
    }
    for (const setting of device.settings) article.append(number(setting.label, `${device.id} ${setting.label}`, setting.value, (v) => hooks.setNumber(setting.path, v)));
    article.append(...outputs(device.id, device.outputs), ...feeds(device.feeds));
    if (running) updates.push(() => put(now, format(hooks.node(device.id))));
    return article;
  }

  restore();
  const chain_ = {
    update: () => updates.forEach((update) => update()),
    reveal(id: string, focus = true) {
      const card = [...strip.querySelectorAll<HTMLElement>("[data-device]")].find((c) => c.dataset.device === id);
      if (card === undefined) return;
      const frame = card.closest<HTMLElement>(".frame")!;
      strip.scrollTo({ left: frame.offsetLeft - strip.offsetLeft });
      const cards = card.parentElement!;
      cards.scrollTo({ left: card.offsetLeft - cards.offsetLeft });
      if (focus) card.focus({ preventScroll: true });
      card.classList.remove("found");
      void card.offsetWidth;
      card.classList.add("found");
    },
  };
  chain_.update();
  return chain_;
}
