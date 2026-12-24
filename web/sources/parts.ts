// A sound's parts (docs/mockups/sound-parts.html): stretches of it, each
// marked as a build-up, a hit or a tail, in the file's own seconds. They may
// be anywhere, in any order, several of a kind, over one another or with gaps
// between: a spliced sample may have its tail first, and one stretch may be
// heard two ways; or as a region, which is no kind of these and stands for none
// of them. Any may have a name of its own. Found at first from the sound's loudness (phases.ts), as one
// of each in turn, then marked by hand and kept with the sound, so that every
// sequence and voice reads the same ones. Pure.

import { fitPhases, type Phase, type Phases } from "./phases.ts";
import type { Part } from "./trim.ts";

export type Role = Exclude<Phase, "all"> | "region";
export const ROLES = ["windup", "attack", "release"] as const satisfies readonly Role[];
export const ROLE_LABELS: Readonly<Record<Phase | "region", string>> = { region: "Region", windup: "Build-up", attack: "Hit", release: "Tail", all: "All of it" };

export interface SoundPart extends Part {
  readonly id: string;
  readonly role: Role;
  /** What the person calls it, in place of its kind. */
  readonly name?: string;
}
/** What is read of a sound: one of its parts, or all of it. */
export interface Stretch extends Part {
  readonly id: string;
  readonly role: Phase | "region";
  readonly name?: string;
}
/** The id of all of a sound, where a part's may be. */
export const WHOLE = "all";
export const wholeOf = ({ start, end }: Part): Stretch => ({ id: WHOLE, role: "all", start, end });

export const MOST_PARTS = 16;
const LONGEST_NAME = 24;
/** `it` called `name`; by its kind again where that says nothing. */
export function named<P extends SoundPart>({ name: _was, ...it }: P, name: string): Omit<P, "name"> & { readonly name?: string } {
  const said = name.trim().replace(/\s+/g, " ").slice(0, LONGEST_NAME);
  return said === "" ? it : { ...it, name: said };
}
/** The least a part may be, in seconds. */
export const LEAST_PART = 0.04;
/** A phase shorter than this is none: a drum has no build-up. */
const NOTHING = 0.02;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** A part for each phase that is there. */
export function partsFrom(phases: Phases, within: Part): SoundPart[] {
  const { attack, release } = fitPhases(phases, within);
  const spans = { windup: [within.start, attack], attack: [attack, release], release: [release, within.end] } as const;
  return ROLES.map((role) => ({ id: role, role, start: spans[role][0], end: spans[role][1] })).filter((it) => it.end - it.start > NOTHING);
}

/** Parts read back, or of a sound trimmed since: kept inside what plays of it, those outside or unreadable left out. */
export function fitParts(parts: unknown, within: Part): SoundPart[] {
  const out: SoundPart[] = [];
  for (const it of Array.isArray(parts) ? (parts as Partial<SoundPart>[]) : []) {
    const role = [...ROLES, "region" as const].find((one) => one === it?.role);
    if (role === undefined || typeof it.id !== "string" || it.id === WHOLE || out.some(({ id }) => id === it.id) || !Number.isFinite(it.start) || !Number.isFinite(it.end)) continue;
    const start = clamp(it.start!, within.start, within.end);
    const end = clamp(it.end!, within.start, within.end);
    if (end - start > NOTHING && out.length < MOST_PARTS) out.push(named({ id: it.id, role, start, end }, typeof it.name === "string" ? it.name : ""));
  }
  return out;
}

/** The parts of a role, as they come in the sound. */
export const ofRole = (parts: readonly SoundPart[], role: Phase | "region"): SoundPart[] => parts.filter((it) => it.role === role).sort((a, b) => a.start - b.start);

/** What a part is called: its own name; else its role, and which, where there are several. */
export function partName(parts: readonly SoundPart[], { id, role, name }: Stretch): string {
  if (name !== undefined) return name;
  const alike = ofRole(parts, role).filter((it) => it.name === undefined);
  return `${ROLE_LABELS[role]}${alike.length > 1 ? ` ${alike.findIndex((it) => it.id === id) + 1}` : ""}`;
}

/** The part at `t`: the shortest there, so one inside another can be reached. */
export const partAt = (parts: readonly SoundPart[], t: number): SoundPart | undefined =>
  parts.filter((it) => t >= it.start && t < it.end).sort((a, b) => a.end - a.start - (b.end - b.start))[0];

/** An id no part has. */
export function newPartId(parts: readonly SoundPart[]): string {
  let n = 1;
  while (parts.some(({ id }) => id === `p${n}`)) n++;
  return `p${n}`;
}

/** A part from `a` to `b`, either way round: where no role is said, of the first there is none of yet, or a hit. */
export function newPart(parts: readonly SoundPart[], a: number, b: number, within: Part, as?: Role): SoundPart {
  const start = clamp(Math.min(a, b), within.start, within.end - LEAST_PART);
  const role = as ?? (["attack", "windup", "release"] as const).find((one) => ofRole(parts, one).length === 0) ?? "attack";
  return { id: newPartId(parts), role, start, end: clamp(Math.max(a, b), start + LEAST_PART, within.end) };
}

/** Where one more part goes when none is said: the widest stretch not marked, or the middle. */
export function roomFor(parts: readonly SoundPart[], within: Part): Part {
  let best: Part = { start: within.start, end: within.start };
  let to = within.start;
  for (const { start, end } of [...[...parts].sort((a, b) => a.start - b.start), { start: within.end, end: within.end }]) {
    if (start - to > best.end - best.start) best = { start: to, end: start };
    to = Math.max(to, end);
  }
  const long = within.end - within.start;
  return best.end - best.start > long / 20 ? best : { start: within.start + long * 0.4, end: within.start + long * 0.6 };
}

/** `parts` with one changed. */
export const withPart = (parts: readonly SoundPart[], id: string, change: Partial<SoundPart>): SoundPart[] => parts.map((it) => (it.id === id ? { ...it, ...change } : it));
/** One end of a part moved to `t`: it stops at the other, and at the sound's ends. */
export const withEnd = (parts: readonly SoundPart[], id: string, end: "start" | "end", t: number, within: Part): SoundPart[] =>
  parts.map((it) => (it.id !== id ? it : end === "start" ? { ...it, start: clamp(t, within.start, it.end - LEAST_PART) } : { ...it, end: clamp(t, it.start + LEAST_PART, within.end) }));
/** A part slid to start at `t`, as long as it was. */
export const slidTo = (parts: readonly SoundPart[], id: string, t: number, within: Part): SoundPart[] =>
  parts.map((it) => {
    if (it.id !== id) return it;
    const start = clamp(t, within.start, within.end - (it.end - it.start));
    return { ...it, start, end: start + (it.end - it.start) };
  });
