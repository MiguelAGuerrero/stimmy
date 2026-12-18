// The Graph: the selected entity's patch, live, in the tab beside the scene.
// The patch stays read-only, but the entity can be driven from it. It flows
// from what the entity reads to what it draws: left to right on a desktop,
// top to bottom on a phone. Sources, inputs, the named nodes (each as close
// as it can be to what reads it), then the properties the renderer draws.
// Node boxes sit in a band per group (the entity, then each assigned rack),
// framed in that group's colour; a box's own border is the colour of its
// kind, as in the device chain. A wire lights while what it carries is not
// zero; a dashed wire is a loop (it reads a property, or goes through
// `previous`).
//
// Touching a node box chooses it: its wires stand out, and a drawer lists
// the primitives it is made of, with a button that opens its device in the
// device chain. Touching a source switches it; holding tap or press holds
// that input, as the Inspector's pads do.

import { wordOf } from "../vocabulary.ts";
import { KIND_COLOURS } from "./device-chain.ts";
import type { DeviceKind } from "./devices.ts";
import { GROUP_COLOURS, type Box, type PatchGraph } from "./patch-graph.ts";

/** How the view reads the running values, and acts on the entity. */
export interface PatchReader {
  /** A compiled node's output, or undefined if there is none. */
  node(id: string): number | undefined;
  /** A group node's current phase, or undefined if it is not a group. */
  phase(id: string): string | undefined;
  property(name: string): number;
  input(name: string): number;
  source(name: string): number;
  /** A compiled node's primitive op, for the parts list. */
  op(id: string): string;
  /** A link of the patch, by its index: what it reads, and its scale. */
  link(index: number): { from: string; scale: number } | undefined;
  /** The device a node box is, if the device chain shows it. */
  kind(name: string): DeviceKind | undefined;
  /** The inputs that can be held from the Graph, as pads. */
  readonly pads: readonly string[];
  pad(input: string, down: boolean): void;
  /** Whether a source is on, and switching it. */
  sourceOn(name: string): boolean;
  switchSource(name: string): void;
  /** Open a node's device in the device chain. */
  openDevice(name: string): void;
  /** A node box was chosen: the device chain, if it shows, can bring its card into view. */
  chose(name: string): void;
}

export interface PatchView {
  /** Show the latest values. */
  update(): void;
  /** Fit the picture to the panel again, after a resize. */
  fit(): void;
}

const W = 128;
const H = 44;
/** Between columns: the direction of flow. */
const COLUMN_GAP = 48;
/** Between boxes in a column. */
const ROW_GAP = 10;
const BAND_HEADER = 22;
const BAND_GAP = 18;
const PAD = 16;
/** Room for the column headings. */
const HEADINGS = 18;
/** Fit never shrinks the picture below this, so text stays readable; past it, pan. */
const SMALLEST = 0.6;

const svgNS = "http://www.w3.org/2000/svg";

function format(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "–";
  const a = Math.abs(value);
  return a >= 100 ? value.toFixed(0) : a >= 10 ? value.toFixed(1) : value.toFixed(2);
}

interface Rect { x: number; y: number; width: number; height: number }
interface Band extends Rect { group: string }
interface Layout { at: Map<string, { x: number; y: number }>; bands: Band[]; headings: { label: string; x: number; y: number }[]; width: number; height: number }

/**
 * Where each box goes. Columns run along the flow; boxes in a column, and the
 * bands, are stacked across it. `down` turns the picture so the flow runs
 * top to bottom.
 */
function layout(graph: PatchGraph, down: boolean): Layout {
  const at = new Map<string, { x: number; y: number }>();
  // A box's size along the flow and across it.
  const long = down ? H : W;
  const wide = down ? W : H;
  const along = (column: number) => (down ? PAD + HEADINGS : PAD) + column * (long + COLUMN_GAP);
  const place = (column: number, across: number) => (down ? { x: across, y: along(column) } : { x: along(column), y: across });

  // Node boxes: one band per group, as many deep as its fullest column. The
  // bands span the node columns only, so they do not run under the inputs.
  const nodeColumns = graph.boxes.filter((b) => b.kind === "node").map((b) => b.column);
  const first = along(Math.min(...nodeColumns)) - (down ? BAND_HEADER + 6 : 10);
  const last = along(Math.max(...nodeColumns)) + long + 10;
  const bands: Band[] = [];
  const top = down ? PAD : PAD + HEADINGS;
  let cursor = top;
  for (const group of graph.groups) {
    const members = graph.boxes.filter((b) => b.kind === "node" && b.group === group);
    if (members.length === 0) continue;
    const perColumn = new Map<number, Box[]>();
    for (const b of [...members].sort((a, c) => a.row - c.row)) {
      const list = perColumn.get(b.column) ?? [];
      list.push(b);
      perColumn.set(b.column, list);
    }
    const deep = Math.max(...[...perColumn.values()].map((list) => list.length));
    const inner = down ? cursor + 10 : cursor + BAND_HEADER;
    for (const list of perColumn.values()) list.forEach((b, i) => at.set(b.key, place(b.column, inner + i * (wide + ROW_GAP))));
    const size = (down ? 20 - ROW_GAP : BAND_HEADER) + deep * (wide + ROW_GAP);
    bands.push(down
      ? { group, x: cursor, y: first, width: size, height: last - first }
      : { group, x: first, y: cursor, width: last - first, height: size });
    cursor += size + BAND_GAP;
  }
  // Sources, inputs and properties: stacked across their own columns.
  const start = down ? top + 10 : top + BAND_HEADER;
  const headings: Layout["headings"] = [];
  for (const [kind, label] of [["source", "sources"], ["input", "inputs"], ["property", "properties"]] as const) {
    const list = graph.boxes.filter((b) => b.kind === kind).sort((a, c) => a.row - c.row);
    list.forEach((b, i) => at.set(b.key, place(b.column, start + i * (wide + ROW_GAP))));
    if (list.length > 0) headings.push(down ? { label, x: start, y: along(list[0]!.column) - 16 } : { label, x: along(list[0]!.column), y: PAD - 4 });
  }
  const width = Math.max(...[...at.values()].map((p) => p.x + W + PAD), ...bands.map((b) => b.x + b.width + PAD));
  const height = Math.max(...[...at.values()].map((p) => p.y + H + PAD), ...bands.map((b) => b.y + b.height + PAD));
  return { at, bands, headings, width, height };
}

/** The part of a part's id below its box's name: `rhythm.age` for `mood.rhythm.age` in `mood`. */
function short(id: string, box: string): string {
  return id.startsWith(box + ".") ? id.slice(box.length + 1) : id;
}

/**
 * Draw `graph` into `container` (replacing what was there), titled with the
 * entity's name, reading live values through `read`. `down` lays it out top
 * to bottom. The chosen box is kept across a redraw of the same entity.
 */
export function renderPatchView(container: HTMLElement, entity: string, graph: PatchGraph, read: PatchReader, down: boolean): PatchView {
  const colour = (group: string | undefined) => (group === undefined ? KIND_COLOURS.input : GROUP_COLOURS[graph.groups.indexOf(group) % GROUP_COLOURS.length]!);
  const kindOf = (b: Box): DeviceKind | "input" => (b.kind === "node" ? (read.kind(b.name) ?? "primitive") : "input");
  const { at, bands, headings, width, height } = layout(graph, down);
  const boxes = new Map(graph.boxes.map((b) => [b.key, b]));

  const body = container.querySelector<HTMLElement>(".patch-body")!;
  const detail = container.querySelector<HTMLElement>(".patch-detail")!;
  container.querySelector<HTMLElement>(".patch-title")!.textContent = `Patch: ${entity}`;
  container.querySelector<HTMLElement>(".patch-hint")!.textContent =
    `Live, ${down ? "top to bottom" : "left to right"}: what it reads, to what it draws. A band is who brought a node; a border is its kind. A lit wire carries a value; dashed is a loop. Touch a node for its parts, a source to switch it; hold hit or note.`;
  const legend = container.querySelector<HTMLElement>(".patch-legend")!;
  legend.replaceChildren(...graph.groups.map((group, i) => {
    const chip = document.createElement("span");
    chip.textContent = i === 0 ? `${group} (its own)` : group;
    chip.style.borderColor = colour(group);
    return chip;
  }));

  const canvas = document.createElement("div");
  canvas.className = "patch-canvas";
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  for (const band of bands) {
    const div = document.createElement("div");
    div.className = "patch-band";
    Object.assign(div.style, { left: `${band.x}px`, top: `${band.y}px`, width: `${band.width}px`, height: `${band.height}px`, borderColor: colour(band.group) });
    div.textContent = band.group;
    canvas.append(div);
  }
  for (const { label, x, y } of headings) {
    const h = document.createElement("div");
    h.className = "patch-heading";
    Object.assign(h.style, { left: `${x}px`, top: `${y}px` });
    h.textContent = label;
    canvas.append(h);
  }

  // Wires: from the end of one box to the start of the next, along the flow.
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  const wires = graph.wires.map((w) => {
    const a = at.get(w.from)!;
    const b = at.get(w.to)!;
    const path = document.createElementNS(svgNS, "path");
    if (down) {
      const x1 = a.x + W / 2, y1 = a.y + H, x2 = b.x + W / 2, y2 = b.y;
      const bend = Math.max(30, Math.abs(y2 - y1) / 2);
      path.setAttribute("d", `M${x1},${y1} C${x1},${y1 + bend} ${x2},${y2 - bend} ${x2},${y2}`);
    } else {
      const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2;
      const bend = Math.max(40, Math.abs(x2 - x1) / 2);
      path.setAttribute("d", `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`);
    }
    path.setAttribute("stroke", colour(w.group));
    if (w.back) path.setAttribute("stroke-dasharray", "4 4");
    svg.append(path);
    return { wire: w, path, from: boxes.get(w.from)! };
  });
  canvas.append(svg);

  // Boxes.
  const kept = container.dataset.entity === entity ? container.dataset.chosen : undefined;
  container.dataset.entity = entity;
  let chosen: Box | undefined = kept === undefined ? undefined : boxes.get(kept);
  const buttons = new Map<string, HTMLButtonElement>();
  const values = new Map<string, HTMLElement>();
  for (const b of graph.boxes) {
    const p = at.get(b.key)!;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `patch-box ${b.kind}`;
    Object.assign(button.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${W}px`, height: `${H}px`, borderColor: KIND_COLOURS[kindOf(b)] });
    const name = document.createElement("b");
    name.textContent = b.name;
    const line = document.createElement("span");
    const value = document.createElement("i");
    const isPad = b.kind === "input" && read.pads.includes(b.name);
    line.append(b.kind === "node" ? `${kindOf(b) === "primitive" ? b.what : kindOf(b)} ` : b.kind === "input" ? `${wordOf(b.name)?.shape ?? "private"} ` : "", value);
    button.append(name, line);
    if (isPad) {
      // A pad: held while pressed, as the Inspector's.
      button.setAttribute("aria-pressed", "false");
      const hold = (down: boolean) => {
        if ((button.getAttribute("aria-pressed") === "true") === down) return;
        button.setAttribute("aria-pressed", String(down));
        read.pad(b.name, down);
      };
      button.addEventListener("pointerdown", (event) => {
        button.setPointerCapture(event.pointerId);
        hold(true);
      });
      for (const type of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) button.addEventListener(type, () => hold(false));
      button.addEventListener("keydown", (event) => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          event.preventDefault();
          hold(true);
        }
      });
      button.addEventListener("keyup", (event) => {
        if (event.key === " " || event.key === "Enter") hold(false);
      });
    } else if (b.kind === "source") {
      button.setAttribute("aria-pressed", String(read.sourceOn(b.name)));
      button.addEventListener("click", () => read.switchSource(b.name));
    } else {
      button.addEventListener("click", () => choose(chosen === b ? undefined : b));
    }
    buttons.set(b.key, button);
    values.set(b.key, value);
    canvas.append(button);
  }
  body.replaceChildren(canvas);

  // Fit: the whole picture in the panel, no smaller than SMALLEST.
  const fitButton = container.querySelector<HTMLButtonElement>(".patch-fit")!;
  const fit = () => {
    const on = fitButton.getAttribute("aria-pressed") === "true";
    const scale = on ? Math.min(1, Math.max(SMALLEST, Math.min(body.clientWidth / width, body.clientHeight / height))) : 1;
    canvas.style.zoom = String(scale);
  };
  fit();
  fitButton.onclick = () => {
    fitButton.setAttribute("aria-pressed", String(fitButton.getAttribute("aria-pressed") !== "true"));
    fit();
  };

  /** A box's value now: the number its wires carry. */
  const valueOf = (b: Box): number | undefined => {
    switch (b.kind) {
      case "source": return read.source(b.name);
      case "input": return read.input(b.name);
      case "property": return read.property(b.name);
      case "node": return read.node(b.name);
    }
  };
  /** A node's number, and for one with phases (an envelope, a mood) its phase beside it. */
  const show = (id: string, value: number | undefined) => {
    const phase = read.phase(id);
    return phase === undefined ? format(value) : `${format(value)} ${phase}`;
  };

  /** Choose a box, or none: its wires stand out, and its parts show. */
  function choose(b: Box | undefined): void {
    chosen = b;
    if (b === undefined) delete container.dataset.chosen;
    else container.dataset.chosen = b.key;
    for (const [key, button] of buttons) button.classList.toggle("chosen", key === b?.key);
    svg.classList.toggle("focused", b !== undefined);
    for (const { wire, path } of wires) path.classList.toggle("near", b !== undefined && (wire.from === b.key || wire.to === b.key));
    showDetail();
    update();
    if (b?.kind === "node") read.chose(b.name);
  }

  let partValues: { id: string; out: HTMLElement }[] = [];
  function showDetail(): void {
    detail.hidden = chosen === undefined;
    partValues = [];
    if (chosen === undefined) return;
    const b = chosen;
    const head = document.createElement("header");
    const title = document.createElement("h3");
    title.textContent = b.name;
    head.append(title);
    if (b.kind === "node" && read.kind(b.name) !== undefined) {
      const open = document.createElement("button");
      open.type = "button";
      open.className = "patch-open";
      open.textContent = "Open its device";
      open.addEventListener("click", () => read.openDevice(b.name));
      head.append(open);
    }
    const close = document.createElement("button");
    close.type = "button";
    close.className = "patch-detail-close";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close the parts");
    close.addEventListener("click", () => {
      buttons.get(b.key)?.focus();
      choose(undefined);
    });
    head.append(close);
    const about = document.createElement("p");
    about.className = "hint";
    const by = b.group === undefined ? "" : b.group === graph.groups[0] ? `, ${b.group}'s own` : `, from the rack ${b.group}`;
    about.textContent = b.kind === "node" ? `${b.what}${by}: ${b.parts.length} primitive${b.parts.length === 1 ? "" : "s"}`
      : b.kind === "property" ? `a property, with the ${b.parts.length} nodes that sum its links and keep it in range`
      : "an input: what the entity reads from outside";
    const list = document.createElement("table");
    for (const id of b.parts) {
      const row = list.insertRow();
      // A link's parts are named by what the link reads and its scale.
      const link = /^link (\d+) (.*)$/.exec(id);
      const which = link === null ? undefined : read.link(Number(link[1]));
      row.insertCell().textContent = which === undefined ? short(id, b.name) : `from ${which.from} × ${format(which.scale)}: ${link![2]}`;
      row.insertCell().textContent = read.op(id);
      const out = row.insertCell();
      out.className = "now";
      partValues.push({ id, out });
    }
    detail.replaceChildren(head, about, ...(b.parts.length ? [list] : []));
  }

  function update(): void {
    for (const b of graph.boxes) {
      const value = valueOf(b);
      values.get(b.key)!.textContent = b.kind === "node" ? show(b.name, value) : format(value);
    }
    // Lit only while the wire carries a number that is not zero.
    for (const { path, from } of wires) {
      const v = from.kind === "property" ? 0 : valueOf(from);
      path.classList.toggle("live", v !== undefined && Math.abs(v) > 1e-3);
    }
    for (const { id, out } of partValues) out.textContent = show(id, read.node(id));
  }

  choose(chosen);
  return { update, fit };
}
