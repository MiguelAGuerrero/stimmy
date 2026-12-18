// The patch view: a full-screen picture of the selected entity's patch, live.
// Read-only. Columns run left to right: sources, inputs, the named nodes by how
// far they are from the inputs, then the properties the renderer draws. Node
// boxes sit in a band per group (the entity, then each assigned behaviour), in
// that group's colour. A wire lights while what it carries is not zero; a
// dashed wire is a loop (it reads a property, or goes through `previous`).
// Touching a box lists its parts, the primitives it is made of, with their
// values.

import type { Box, PatchGraph } from "./patch-graph.ts";

/** How the view reads the running values. */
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
}

export interface PatchView {
  /** Show the latest values. */
  update(): void;
}

const COLOURS = ["#7fb0ff", "#ffc46b", "#b08cff", "#6bdfb0", "#ff8c9a"];
const GREY = "#6a6f8a";
const W = 128;
const H = 44;
const COLUMN_GAP = 48;
const ROW_GAP = 10;
const BAND_HEADER = 22;
const BAND_GAP = 18;
const PAD = 16;
/** Room at the top for the column headings. */
const HEADINGS = 18;

const svgNS = "http://www.w3.org/2000/svg";

function format(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "–";
  const a = Math.abs(value);
  return a >= 100 ? value.toFixed(0) : a >= 10 ? value.toFixed(1) : value.toFixed(2);
}

/** Where each box goes, and how large the whole picture is. */
interface Band { group: string; x: number; y: number; width: number; height: number }

function layout(graph: PatchGraph): { at: Map<string, { x: number; y: number }>; bands: Band[]; width: number; height: number } {
  const at = new Map<string, { x: number; y: number }>();
  const x = (column: number) => PAD + column * (W + COLUMN_GAP);
  // Node boxes: one band per group, as many rows as its fullest column. The
  // bands span the node columns only, so they do not run under the inputs.
  const nodeColumns = graph.boxes.filter((b) => b.kind === "node").map((b) => b.column);
  const left = x(Math.min(...nodeColumns)) - 10;
  const right = x(Math.max(...nodeColumns)) + W + 10;
  const bands: Band[] = [];
  let y = PAD + HEADINGS;
  for (const group of graph.groups) {
    const members = graph.boxes.filter((b) => b.kind === "node" && b.group === group);
    if (members.length === 0) continue;
    const perColumn = new Map<number, Box[]>();
    for (const b of [...members].sort((a, c) => a.row - c.row)) {
      const list = perColumn.get(b.column) ?? [];
      list.push(b);
      perColumn.set(b.column, list);
    }
    const rows = Math.max(...[...perColumn.values()].map((list) => list.length));
    const top = y + BAND_HEADER;
    for (const list of perColumn.values()) list.forEach((b, i) => at.set(b.key, { x: x(b.column), y: top + i * (H + ROW_GAP) }));
    const height = BAND_HEADER + rows * (H + ROW_GAP);
    bands.push({ group, x: left, y, width: right - left, height });
    y += height + BAND_GAP;
  }
  // Sources, inputs and properties: stacked down their own columns.
  for (const kind of ["source", "input", "property"] as const) {
    graph.boxes.filter((b) => b.kind === kind).sort((a, c) => a.row - c.row)
      .forEach((b, i) => at.set(b.key, { x: x(b.column), y: PAD + HEADINGS + BAND_HEADER + i * (H + ROW_GAP) }));
  }
  const bottom = Math.max(y, ...[...at.values()].map((p) => p.y + H + PAD));
  return { at, bands, width: x(graph.columns) - COLUMN_GAP + PAD, height: bottom };
}

/**
 * Draw `graph` into `container` (replacing what was there), titled with the
 * entity's name, reading live values through `read`.
 */
export function renderPatchView(container: HTMLElement, entity: string, graph: PatchGraph, read: PatchReader): PatchView {
  const colour = (group: string | undefined) => (group === undefined ? GREY : COLOURS[graph.groups.indexOf(group) % COLOURS.length]!);
  const { at, bands, width, height } = layout(graph);
  const boxes = new Map(graph.boxes.map((b) => [b.key, b]));

  const body = container.querySelector<HTMLElement>(".patch-body")!;
  const detail = container.querySelector<HTMLElement>(".patch-detail")!;
  container.querySelector<HTMLElement>(".patch-title")!.textContent = `Patch: ${entity}`;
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

  // Bands behind everything, with their group's name.
  for (const band of bands) {
    const div = document.createElement("div");
    div.className = "patch-band";
    Object.assign(div.style, { left: `${band.x}px`, top: `${band.y}px`, width: `${band.width}px`, height: `${band.height}px`, borderColor: colour(band.group) });
    div.textContent = band.group;
    canvas.append(div);
  }
  // Column headings.
  const headings: [string, number][] = [];
  const first = (kind: string) => graph.boxes.find((b) => b.kind === kind)?.column;
  for (const [kind, label] of [["source", "sources"], ["input", "inputs"], ["property", "properties"]] as const) {
    const column = first(kind);
    if (column !== undefined) headings.push([label, column]);
  }
  for (const [label, column] of headings) {
    const h = document.createElement("div");
    h.className = "patch-heading";
    h.style.left = `${PAD + column * (W + COLUMN_GAP)}px`;
    h.textContent = label;
    canvas.append(h);
  }

  // Wires.
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  const wires = graph.wires.map((w) => {
    const a = at.get(w.from)!;
    const b = at.get(w.to)!;
    const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2;
    const bend = Math.max(40, Math.abs(x2 - x1) / 2);
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`);
    path.setAttribute("stroke", colour(w.group));
    if (w.back) path.setAttribute("stroke-dasharray", "4 4");
    svg.append(path);
    return { wire: w, path, from: boxes.get(w.from)! };
  });
  canvas.append(svg);

  // Boxes.
  let chosen: Box | undefined;
  const values = new Map<string, HTMLElement>();
  for (const b of graph.boxes) {
    const p = at.get(b.key)!;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `patch-box ${b.kind}`;
    Object.assign(button.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${W}px`, height: `${H}px`, borderColor: colour(b.group) });
    const name = document.createElement("b");
    name.textContent = b.name;
    const line = document.createElement("span");
    const value = document.createElement("i");
    line.append(b.kind === "node" ? `${b.what} ` : "", value);
    button.append(name, line);
    button.addEventListener("click", () => {
      chosen = chosen === b ? undefined : b;
      for (const other of canvas.querySelectorAll(".patch-box")) other.classList.toggle("chosen", other === button && chosen !== undefined);
      showDetail();
      update();
    });
    values.set(b.key, value);
    canvas.append(button);
  }
  body.replaceChildren(canvas);
  const fit = container.querySelector<HTMLButtonElement>(".patch-fit")!;
  const scale = () => (fit.getAttribute("aria-pressed") === "true" ? Math.min(1, Math.max(0.35, body.clientWidth / width)) : 1);
  canvas.style.zoom = String(scale());
  fit.onclick = () => {
    fit.setAttribute("aria-pressed", String(fit.getAttribute("aria-pressed") !== "true"));
    canvas.style.zoom = String(scale());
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

  let partValues: { id: string; out: HTMLElement }[] = [];
  function showDetail(): void {
    detail.hidden = chosen === undefined;
    partValues = [];
    if (chosen === undefined) return;
    const b = chosen;
    const title = document.createElement("h3");
    title.textContent = b.name;
    const about = document.createElement("p");
    about.className = "hint";
    const by = b.group === undefined ? "" : b.group === graph.groups[0] ? `, ${b.group}'s own` : `, from the behaviour ${b.group}`;
    about.textContent = b.kind === "node" ? `${b.what}${by}: ${b.parts.length} primitive${b.parts.length === 1 ? "" : "s"}`
      : b.kind === "property" ? `a property, with the ${b.parts.length} nodes that sum its links and keep it in range`
      : b.kind === "input" ? "an input: what the entity reads from outside"
      : "a source: a patch beside the entity, driving one of its inputs";
    const list = document.createElement("table");
    for (const id of b.parts) {
      const row = list.insertRow();
      row.insertCell().textContent = id;
      row.insertCell().textContent = read.op(id);
      const out = row.insertCell();
      out.className = "now";
      partValues.push({ id, out });
    }
    detail.replaceChildren(title, about, ...(b.parts.length ? [list] : []));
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

  detail.hidden = true;
  update();
  return { update };
}
