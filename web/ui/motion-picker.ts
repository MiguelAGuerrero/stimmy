// The motions a thing can be given, a picture each under what plays them: what
// its Motions view is while nothing moves it, and what + Add opens there once
// something does. Over them, what the next one is to move: any of the thing's
// values, one or several; with none picked each moves what it usually does,
// which its tile says. One touched is on the thing at once (web/main.ts,
// `motions`).

import { el } from "./dom.ts";
import { emptyLine } from "./empty-view.ts";
import { icon, type IconName } from "./icons.ts";

/** A motion to pick. */
export interface MotionTile {
  readonly key: string;
  readonly label: string;
  readonly icon: IconName;
  readonly colour: string;
  /** What it does, for a screen reader and a pointer held on it. */
  readonly about: string;
  /** What it moves unless told otherwise. */
  readonly moves: string;
}

/** Something a motion can be aimed at, with its values. */
export interface MotionThing {
  readonly key: string;
  readonly label: string;
  readonly values: readonly { readonly key: string; readonly label: string; readonly icon: IconName }[];
}

/** What the next motion is to move: the thing, where there are several, and which of its values; with none, what each usually moves. */
export interface MotionAim {
  readonly thing?: string;
  readonly values: readonly string[];
}

export interface MotionPicker {
  readonly things: readonly MotionThing[];
  readonly aim: MotionAim;
  /** The motions that can move what is aimed at. */
  readonly groups: (aim: MotionAim) => readonly { readonly name: string; readonly tiles: readonly MotionTile[] }[];
  readonly aimed: (aim: MotionAim) => void;
  /** As `aimed`, from the lowest drawer's one row, which is drawn again whole. */
  readonly aimedLow: (aim: MotionAim) => void;
  readonly pick: (key: string) => void;
  /** Said over them where nothing moves the thing yet. */
  readonly message?: string;
}

/** `aim` with `value` of `thing` picked, or let go of if it was. */
export function toggled(aim: MotionAim, thing: string, value: string): MotionAim {
  const values = aim.thing === thing ? aim.values : [];
  return { thing, values: values.includes(value) ? values.filter((one) => one !== value) : [...values, value] };
}

/** What to aim at, and the tiles, each group under its name; one with none is left out. */
export function motionPicker({ things, aim: first, groups, aimed, aimedLow, pick, message }: MotionPicker): HTMLElement {
  let aim = first;
  const chip = (label: string, name: string, on: boolean, then: () => void, face?: IconName) => {
    const button = el("button", "focus-chip", ...(face === undefined ? [] : [icon(face)]), label);
    button.type = "button";
    button.setAttribute("aria-label", name);
    button.setAttribute("aria-pressed", String(on));
    button.addEventListener("click", () => {
      then();
      aimed(aim);
      draw();
    });
    return button;
  };
  const rowOf = (name: string, chips: readonly HTMLElement[]) => {
    const row = el("div", "motion-aim scroll-x", el("span", "motion-aim-name", name), ...chips);
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", name);
    return row;
  };
  /** The motions of whatever is aimed at, each in its place: one that cannot move that is dimmed there, never gone. */
  const every = (at: MotionAim) => {
    const can = new Map(groups(at).map(({ name, tiles }) => [name, new Map(tiles.map((tile) => [tile.key, tile]))]));
    return groups({ values: [] }).map(({ name, tiles }) => {
      const now = can.get(name) ?? new Map<string, MotionTile>();
      const usual = new Set(tiles.map(({ key }) => key));
      return { name, tiles: [
        ...tiles.map((tile) => ({ ...(now.get(tile.key) ?? tile), cannot: !now.has(tile.key) })),
        ...[...now.values()].filter(({ key }) => !usual.has(key)).map((tile) => ({ ...tile, cannot: false })),
      ] };
    });
  };
  const box = el("div", "motion-picker");
  const draw = () => {
    // Each row stays where it was scrolled to.
    const was = [...box.querySelectorAll(".motion-aim")].map((row) => row.scrollLeft);
    const focused = box.contains(document.activeElement) ? document.activeElement!.getAttribute("aria-label") : null;
    const only = things.length === 1 ? things[0]! : things.find(({ key }) => key === aim.thing);
    // Which thing first: until then what it could move is there dimmed. What each of the others could is under it unseen, so the room is the most any needs, and the motions stay where they are.
    const shown = only ?? things[0];
    const moves = things.map((thing) => {
      const row = rowOf("Move", thing.values.map(({ key, label, icon: face }) => {
        const it = chip(label, `Move ${label}`, thing === shown && aim.values.includes(key), () => (aim = toggled(aim, thing.key, key)), face);
        it.disabled = only === undefined;
        return it;
      }));
      row.inert = thing !== shown;
      return row;
    });
    const rows = [
      ...(things.length < 2 ? [] : [rowOf("On", things.map(({ key, label }) => chip(label, `On ${label}`, aim.thing === key, () => (aim = aim.thing === key ? { values: [] } : { thing: key, values: [] }))))]),
      ...(shown === undefined ? [] : [el("div", "motion-moves", ...moves)]),
    ];
    // The same in one control, for the lowest drawer's one row.
    const low = el("select", "");
    low.setAttribute("aria-label", "Move");
    low.append(new Option("usual", ""));
    for (const { label, values } of things) {
      const options = values.map((value) => new Option(value.label, value.key, false, aim.values.includes(value.key)));
      if (things.length < 2) low.append(...options);
      else {
        const group = el("optgroup", "", ...options);
        group.label = label;
        low.append(group);
      }
    }
    const labels = things.flatMap(({ values }) => values.filter(({ key }) => aim.values.includes(key)).map(({ label }) => label));
    const picked = labels.length === 0 ? undefined : labels.join(", ");
    low.addEventListener("change", () => {
      const thing = things.find(({ values }) => values.some(({ key }) => key === low.value));
      aimedLow(thing === undefined ? { values: [] } : { thing: thing.key, values: [low.value] });
    });
    box.replaceChildren(
      ...(message === undefined ? [] : [emptyLine(message)]), ...rows, el("label", "motion-aim-low", el("b", "", picked ?? "usual"), el("small", "", "Move"), low),
      ...every(aim).filter(({ tiles }) => tiles.length > 0).map(({ name, tiles }) => {
        const row = el("div", "motion-tiles", ...tiles.map((tile) => {
          // Picked, what it moves is said above: not on every tile too, its line kept so the tile is as tall.
          const button = el("button", "motion-tile", icon(tile.icon), el("small", "", tile.label), el("small", "moves", aim.values.length > 0 ? "\u00a0" : tile.moves));
          button.type = "button";
          button.disabled = tile.cannot;
          button.dataset.motion = tile.key;
          button.style.setProperty("--c", tile.colour);
          button.title = button.ariaDescription = tile.about;
          button.setAttribute("aria-label", `Add ${tile.label}`);
          button.addEventListener("click", () => pick(tile.key));
          return button;
        }));
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", name);
        return el("section", "", el("h4", "sub-h", name), row);
      }));
    was.forEach((left, k) => {
      const row = box.querySelectorAll(".motion-aim")[k];
      if (row !== undefined) row.scrollLeft = left;
    });
    if (focused !== null) [...box.querySelectorAll<HTMLElement>("button")].find((button) => button.closest("[inert]") === null && button.getAttribute("aria-label") === focused)?.focus({ preventScroll: true });
  };
  draw();
  return box;
}
