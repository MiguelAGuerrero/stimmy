// Kits (docs/mockups/kits.html, web/sources/kits.ts): a named preset that
// loads a whole session: its scene, its sounds in the pad's order, and its
// tempo. Shown in three places:
//
//   the Kits view   in the Sounds panel, beside All sounds: the person's kits
//                   and the starters, each a card with its pad in miniature;
//                   a card opens the kit to change its scene, tempo and pad
//   the chip        first in the pad's row of modifiers, in Play: the loaded
//                   kit's name; tapped, the picker
//   the picker      a sheet over the pad: every kit, one tap to load, and a
//                   warning first if loops are playing
//
// One kit is loaded at a time, kept in the page's storage ("stimmy.kit"); with
// none, the pad has every sound, as before kits. A kit on another scene loads
// by moving the page to that scene; what it then does (its tempo, the sounds
// it starts, Undo) is carried across the reload in the session's storage.

import { changed, checkKit, clampTempo, colourOf, listed, moved, STARTERS, TEMPO, withoutSound, withSound, withStart, type Kit, type Starter } from "../sources/kits.ts";
import type { SoundStore } from "../audio/store.ts";
import { icon } from "./icons.ts";

export interface KitsHooks {
  /** The library: each sound's id and name as the Sounds panel lists it. */
  sounds(): readonly { readonly id: string; readonly name: string }[];
  /** The scenes a kit can load, and the one the page runs. */
  readonly scenes: readonly { readonly name: string; readonly label: string }[];
  readonly scene: string;
  /** What the running scene puts on the pad, before any sound: its shapes, by name. */
  shapes(): readonly string[];
  /** The tempo now, in beats a minute. */
  tempo(): number;
  setTempo(bpm: number): void;
  /** Make a sound from one of the synthesizer's presets, at a tempo, and keep it in the library: its id. */
  bake(preset: string, tempo: number): Promise<string | undefined>;
  /** How many loops play now. */
  loops(): number;
  /** Load a kit, or none, on the running scene: loops stopped, sounds stopped, its tempo set and its starting sounds played. */
  apply(kit: Kit | undefined): void;
  /** Play these sounds as a kit loaded across a reload starts them: at the first touch, if the page has had none. */
  start(ids: readonly string[]): void;
  /** Move the page to another scene: it reloads. */
  switchScene(name: string): void;
  /** Kits, or the loaded kit's pad, changed: the pad and the library show it. */
  changed(): void;
}

export interface Kits {
  /** The Kits view, for the Sounds panel. */
  readonly view: HTMLElement;
  /** The loaded kit's chip, for the pad's row of modifiers. */
  readonly chip: HTMLElement;
  /** Read the kits once the store is open and the sounds are read; a new person, with no sound and no kit, starts with Soft. */
  ready(store: SoundStore): Promise<void>;
  /** The loaded kit, if any. */
  loaded(): Kit | undefined;
  /** Every kit kept: the person's and the starters made so far. */
  all(): readonly Kit[];
  /** A sound imported or made: it joins the loaded kit (a starter is copied first). */
  joined(sound: string): void;
  /** A sound deleted: taken out of the person's kits at once. Gives back a way to put it back where it was, for Undo. */
  forget(sound: string): () => void;
  /** The tempo was set (the top bar, tap tempo): kept in the loaded kit, if it is the person's. */
  tempoChanged(bpm: number): void;
  /** Another scene was picked from the menu: kept in the loaded kit, if it is the person's, before the page moves. */
  sceneChosen(name: string): Promise<void>;
  /** Draw the view, the chip and the picker again: the sounds changed. */
  show(): void;
}

const LOADED = "stimmy.kit";
const ARRIVING = "stimmy.kitArriving";
/** Seconds the toast and its Undo stay. */
const TOAST_FOR = 6000;

/** What a kit loaded across a reload carries: the kit it replaced, the mode it was loaded in, and how many loops stopped. */
interface Arriving {
  readonly from: string | null;
  readonly mode: "edit" | "play";
  readonly loops: number;
}
const readArriving = (): Arriving | undefined => {
  try {
    const raw = sessionStorage.getItem(ARRIVING);
    if (raw === null) return undefined;
    const it = JSON.parse(raw) as Arriving;
    return it.mode === "edit" || it.mode === "play" ? it : undefined;
  } catch {
    return undefined;
  }
};
/** The mode a kit was loaded in, if the page has just moved to its scene: the page opens in it again. */
export const arrivingMode = (): "edit" | "play" | undefined => readArriving()?.mode;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function createKits(hooks: KitsHooks): Kits {
  let store: SoundStore | undefined;
  let kits: Kit[] = [];
  let loadedId: string | undefined;
  /** The kit open in the view, by id; and the sound chosen on its pad. */
  let opened: string | undefined;
  let picked: string | undefined;
  let adding = false;
  /** A load under way (a starter being made): one at a time. */
  let busy = false;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
    const it = document.createElement(tag);
    it.className = className;
    if (text !== undefined) it.textContent = text;
    if (it instanceof HTMLButtonElement) it.type = "button";
    return it;
  };
  const sceneLabel = (name: string) => hooks.scenes.find((scene) => scene.name === name)?.label ?? name;
  const nameOf = (id: string) => hooks.sounds().find((sound) => sound.id === id)?.name;
  const byId = (id: string | undefined | null) => (id == null ? undefined : kits.find((kit) => kit.id === id));
  const loaded = () => byId(loadedId);
  const setLoaded = (id: string | undefined) => {
    loadedId = id;
    try {
      localStorage.setItem(LOADED, id ?? "");
    } catch {
      /* storage refused: for this visit */
    }
  };
  const put = (kit: Kit) => store?.putKit(kit).catch(() => toast(`Couldn't keep ${kit.name}: this device's storage may be full.`));

  // ---- The toast: what a load did, with Undo ----
  const toastBox = el("div", "kit-toast");
  toastBox.setAttribute("role", "status");
  toastBox.hidden = true;
  document.body.append(toastBox);
  let toastTimer = 0;
  const toast = (text: string, undo?: () => void) => {
    window.clearTimeout(toastTimer);
    toastBox.replaceChildren(el("span", "", text));
    if (undo !== undefined) {
      const button = el("button", "kit-undo", "Undo");
      button.addEventListener("click", () => {
        toastBox.hidden = true;
        undo();
      });
      toastBox.append(button);
    }
    toastBox.hidden = false;
    const expire = () => {
      // Undo stays while it has focus, so a keyboard user is not timed out.
      if (toastBox.contains(document.activeElement)) toastTimer = window.setTimeout(expire, TOAST_FOR);
      else toastBox.hidden = true;
    };
    toastTimer = window.setTimeout(expire, TOAST_FOR);
  };

  // ---- Loading ----

  /** A starter's sounds made, those already made kept, and the kit kept: the starter as a kit. */
  const make = async (starter: Starter, quiet = false): Promise<Kit | undefined> => {
    const existing = kits.find((kit) => kit.starter === starter.key);
    const have = new Set(hooks.sounds().map((sound) => sound.id));
    const ids: string[] = [];
    for (const [i, preset] of starter.presets.entries()) {
      const was = existing?.pad[i]?.sound;
      if (was !== undefined && have.has(was)) {
        ids.push(was);
        continue;
      }
      if (!quiet) toast(`Making ${starter.name}… ${i + 1} of ${starter.presets.length}`);
      const id = await hooks.bake(preset, starter.tempo);
      if (id === undefined) {
        toast(`Couldn't make ${starter.name}'s sounds.`);
        return undefined;
      }
      ids.push(id);
    }
    const kit: Kit = { id: existing?.id ?? crypto.randomUUID(), name: starter.name, scene: starter.scene, tempo: starter.tempo, pad: ids.map((sound) => ({ sound })), starter: starter.key, added: existing?.added ?? Date.now() };
    if (existing !== undefined && existing.pad.every((entry, i) => entry.sound === ids[i]) && existing.pad.length === ids.length) return existing;
    kits = [...kits.filter((it) => it.id !== kit.id), kit];
    await put(kit);
    return kit;
  };
  const starterOf = (kit: Kit) => STARTERS.find((starter) => starter.key === kit.starter);

  /** Load a kit, a starter (made first if need be) or none. A kit on another scene moves the page there. */
  const load = async (target: Kit | Starter | undefined, quiet = false) => {
    if (busy) return;
    busy = true;
    try {
      let kit: Kit | undefined;
      if (target === undefined) kit = undefined;
      else if ("presets" in target) kit = await make(target, quiet);
      else {
        const starter = starterOf(target);
        kit = starter === undefined ? target : await make(starter);
      }
      if (target !== undefined && kit === undefined) return;
      const from = loadedId ?? null;
      const loops = hooks.loops();
      setLoaded(kit?.id);
      if (kit !== undefined && kit.scene !== hooks.scene) {
        try {
          sessionStorage.setItem(ARRIVING, JSON.stringify({ from, mode: document.body.dataset.mode === "play" ? "play" : "edit", loops } satisfies Arriving));
        } catch {
          /* storage refused: it loads without Undo */
        }
        hooks.switchScene(kit.scene);
        return;
      }
      hooks.apply(kit);
      show();
      hooks.changed();
      if (!quiet) toast(`${kit?.name ?? "All sounds"} loaded${loops > 0 ? ` · ${plural(loops, "loop")} stopped` : ""}`, () => void load(byId(from) ?? undefined));
    } finally {
      busy = false;
    }
  };

  /** Change a kit: the person's in place, a starter as a copy (loaded and open in its place, if it was). */
  const edit = (given: Kit, change: (kit: Kit) => Kit) => {
    // As it is now: a control drawn before a change elsewhere (the tempo set from the top bar) holds the kit as it was.
    const kit = byId(given.id) ?? given;
    const next = changed(kit, change, kits, crypto.randomUUID(), Date.now());
    if (next === kit) return kit;
    if (next.id === kit.id) kits = kits.map((it) => (it.id === kit.id ? next : it));
    else {
      kits = [...kits, next];
      if (loadedId === kit.id) setLoaded(next.id);
      if (opened === kit.id) opened = next.id;
      toast(`${kit.name} is a starter: your changes are kept as ${next.name}.`);
    }
    void put(next);
    if (loadedId === next.id) {
      if (next.tempo !== kit.tempo) hooks.setTempo(next.tempo);
      hooks.changed();
    }
    show();
    return next;
  };

  // ---- A card: a kit's pad in miniature, its name and what it loads ----

  const cover = (colours: readonly string[]) => {
    const it = el("span", "kit-cover");
    it.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 4; i++) {
      const square = el("i", "");
      square.style.background = colours[i] ?? "#23263a";
      it.append(square);
    }
    return it;
  };
  const about = (entry: Kit | Starter) => {
    if ("presets" in entry) return `${sceneLabel(entry.scene)} · ${entry.presets.join(", ")} · ${entry.tempo} BPM`;
    const here = entry.pad.filter((pad) => nameOf(pad.sound) !== undefined).length;
    return `${sceneLabel(entry.scene)} · ${plural(here, "sound")} · ${entry.tempo} BPM`;
  };
  const coloursOf = (entry: Kit | Starter) => ("presets" in entry ? entry.presets.map((preset) => colourOf(preset)) : entry.pad.map((pad) => colourOf(pad.sound)));
  /** The card's face: its cover, its name and what it loads. */
  const face = (into: HTMLElement, entry: Kit | Starter) => {
    const meta = el("span", "kit-meta");
    meta.append(el("b", "", entry.name), el("small", "", about(entry)));
    into.append(cover(coloursOf(entry)), meta);
  };
  const isLoaded = (entry: Kit | Starter) => !("presets" in entry) && entry.id === loadedId;
  const isStarter = (entry: Kit | Starter) => "presets" in entry || entry.starter !== undefined;

  // ---- The Kits view ----

  const view = el("div", "kits-view");
  const listBox = el("div", "kits-list");
  const editBox = el("div", "kit-edit");
  view.append(listBox, editBox);

  const newKit = () => {
    const shown = loaded();
    const pad = shown !== undefined ? shown.pad : hooks.sounds().map((sound) => ({ sound: sound.id }));
    const kit: Kit = { id: crypto.randomUUID(), name: freeKitName(), scene: hooks.scene, tempo: clampTempo(hooks.tempo()), pad, added: Date.now() };
    kits = [...kits, kit];
    void put(kit);
    // It is what plays now: it is loaded as it is made, with nothing stopped.
    setLoaded(kit.id);
    opened = kit.id;
    picked = undefined;
    show();
    hooks.changed();
    editBox.querySelector<HTMLInputElement>(".kit-name")?.select();
  };
  const freeKitName = () => {
    const taken = new Set(kits.map((kit) => kit.name));
    for (let n = 1; ; n++) if (!taken.has(`Kit ${n}`)) return `Kit ${n}`;
  };

  const showList = () => {
    const { yours, starters } = listed(kits);
    const section = (title: string, count: number, action?: HTMLElement) => {
      const head = el("div", "kit-section");
      head.append(el("span", "", title), el("span", "kit-count", String(count)), el("span", "kit-grow"));
      if (action !== undefined) head.append(action);
      return head;
    };
    const add = el("button", "kit-new", "Kit");
    add.prepend(icon("add"));
    add.title = "A new kit from what plays now: this scene, its sounds and tempo";
    add.addEventListener("click", newKit);
    const card = (entry: Kit | Starter) => {
      const row = el("div", `kit-card${isLoaded(entry) ? " on" : ""}`);
      const open = el("button", "kit-open");
      face(open, entry);
      open.setAttribute("aria-label", `${entry.name}: ${about(entry)}${isLoaded(entry) ? ", loaded" : ""}. Open it`);
      // A starter not yet made has nothing to change: opening it loads it.
      open.addEventListener("click", () => {
        if ("presets" in entry) return void load(entry);
        opened = entry.id;
        picked = undefined;
        adding = false;
        show();
        editBox.querySelector<HTMLElement>(".kit-back")?.focus();
      });
      row.append(open);
      if (isLoaded(entry)) row.append(el("span", "kit-badge", "loaded"));
      else {
        const button = el("button", "kit-load", "Load");
        button.setAttribute("aria-label", `Load ${entry.name}`);
        button.addEventListener("click", () => void load(entry));
        row.append(button);
      }
      if (isStarter(entry) && !isLoaded(entry)) row.append(el("span", "kit-badge star", "starter"));
      return row;
    };
    const none = el("div", `kit-card none${loadedId === undefined ? " on" : ""}`);
    const noneFace = el("span", "kit-open");
    const noneMeta = el("span", "kit-meta");
    noneMeta.append(el("b", "", "All sounds"), el("small", "", "No kit: every sound on the pad, this scene and tempo"));
    noneFace.append(cover([]), noneMeta);
    none.append(noneFace);
    if (loadedId === undefined) none.append(el("span", "kit-badge", "loaded"));
    else {
      const button = el("button", "kit-load", "Load");
      button.setAttribute("aria-label", "Load no kit: every sound");
      button.addEventListener("click", () => void load(undefined));
      none.append(button);
    }
    listBox.replaceChildren(section("Yours", yours.length, add), ...yours.map(card), section("Starters", starters.length), ...starters.map(card), none);
    if (yours.length === 0) listBox.insertBefore(el("p", "kit-hint", "A kit is a scene, its sounds on the pad and a tempo, loaded in one tap. + Kit keeps what plays now."), listBox.children[1] ?? null);
  };

  const showEditor = (kit: Kit) => {
    const sounds = hooks.sounds();
    const here = new Set(sounds.map((sound) => sound.id));
    const top = el("div", "kit-edit-top");
    const back = el("button", "kit-back", "‹ Kits");
    back.setAttribute("aria-label", "Back to Kits");
    back.addEventListener("click", () => {
      opened = undefined;
      show();
    });
    const name = el("input", "kit-name");
    name.value = kit.name;
    name.setAttribute("aria-label", "The kit's name");
    name.addEventListener("change", () => {
      const value = name.value.trim();
      if (value === "" || value === kit.name) name.value = kit.name;
      else edit(kit, (it) => ({ ...it, name: value }));
    });
    top.append(back, name);
    if (kit.id === loadedId) top.append(el("span", "kit-badge", "loaded"));
    else {
      const loadButton = el("button", "kit-load", "Load");
      loadButton.addEventListener("click", () => void load(kit));
      top.append(loadButton);
    }
    const notes: HTMLElement[] = [];
    if (kit.starter !== undefined) notes.push(el("p", "kit-hint", "A starter: a change saves your own copy, and the starter stays as it came."));
    if (kit.id === loadedId && kit.scene !== hooks.scene) {
      const note = el("p", "kit-hint", `Its scene is ${sceneLabel(kit.scene)}; the page runs ${sceneLabel(hooks.scene)}. `);
      const go = el("button", "kit-go", `Go to ${sceneLabel(kit.scene)}`);
      go.addEventListener("click", () => void load(kit));
      note.append(go);
      notes.push(note);
    }

    const scene = el("select", "kit-scene");
    for (const option of hooks.scenes) scene.append(new Option(option.label, option.name, false, option.name === kit.scene));
    scene.addEventListener("change", () => edit(kit, (it) => ({ ...it, scene: scene.value })));
    const tempo = el("input", "kit-tempo");
    Object.assign(tempo, { type: "number", min: String(TEMPO.min), max: String(TEMPO.max), step: "1", value: String(kit.tempo) });
    tempo.addEventListener("change", () => {
      const bpm = clampTempo(Number(tempo.value));
      tempo.value = String(bpm);
      if (bpm !== kit.tempo) edit(kit, (it) => ({ ...it, tempo: bpm }));
    });
    const field = (label: string, control: HTMLElement, after?: string) => {
      const it = el("label", "kit-field");
      it.append(el("em", "", label), control);
      if (after !== undefined) it.append(el("small", "", after));
      return it;
    };

    // The pad, as Play will show it: the scene's shapes first, then the kit's sounds.
    const grid = el("div", "kit-grid");
    if (kit.scene === hooks.scene) {
      for (const shape of hooks.shapes()) {
        const cell = el("div", "kit-cell shape");
        cell.append(el("span", "", shape), el("small", "", "from the scene"));
        grid.append(cell);
      }
    } else {
      const cell = el("div", "kit-cell shape");
      cell.append(el("span", "", `${sceneLabel(kit.scene)}'s shapes`), el("small", "", "from the scene"));
      grid.append(cell);
    }
    for (const entry of kit.pad) {
      const label = nameOf(entry.sound);
      const cell = el("button", `kit-cell${label === undefined ? " missing" : ""}${picked === entry.sound ? " picked" : ""}`);
      cell.append(el("span", "", label ?? "not on this device"), el("small", "", entry.starts ? "▶ starts playing" : "sound"));
      const dot = el("i", "kit-dot");
      dot.style.background = colourOf(entry.sound);
      cell.append(dot);
      cell.setAttribute("aria-pressed", String(picked === entry.sound));
      cell.addEventListener("click", () => {
        picked = picked === entry.sound ? undefined : entry.sound;
        adding = false;
        show();
        editBox.querySelector<HTMLElement>(".kit-cell.picked")?.focus();
      });
      grid.append(cell);
    }
    const addCell = el("button", "kit-cell add");
    addCell.append(icon("add"));
    addCell.setAttribute("aria-label", "Add sounds from the library");
    addCell.setAttribute("aria-expanded", String(adding));
    addCell.addEventListener("click", () => {
      adding = !adding;
      picked = undefined;
      show();
    });
    grid.append(addCell);

    const parts: HTMLElement[] = [top, ...notes, field("Scene", scene), field("Tempo", tempo, "BPM"), (() => {
      const head = el("div", "kit-section");
      head.append(el("span", "", "The pad"), el("span", "kit-count", "tap a sound to move it"));
      return head;
    })(), grid];

    // The chosen sound's tools: move it, start it with the kit, take it out.
    const entry = kit.pad.find((it) => it.sound === picked);
    if (entry !== undefined) {
      const tools = el("div", "kit-tools");
      const index = kit.pad.indexOf(entry);
      const button = (text: string, act: () => void, disabled = false) => {
        const it = el("button", "", text);
        it.disabled = disabled;
        it.addEventListener("click", act);
        tools.append(it);
        return it;
      };
      button("‹ Earlier", () => edit(kit, (it) => moved(it, entry.sound, -1)), index === 0);
      button("Later ›", () => edit(kit, (it) => moved(it, entry.sound, 1)), index === kit.pad.length - 1);
      const starts = button("▶ Starts playing", () => edit(kit, (it) => withStart(it, entry.sound, !entry.starts)), !here.has(entry.sound));
      starts.setAttribute("aria-pressed", String(entry.starts === true));
      starts.title = "Play it as the kit loads; a looping sound loops";
      button("Take out", () => {
        picked = undefined;
        edit(kit, (it) => withoutSound(it, entry.sound));
      });
      parts.push(tools);
    }
    // Adding: every sound in the library, ticked if it is in the kit.
    if (adding) {
      const box = el("div", "kit-adding");
      if (sounds.length === 0) box.append(el("p", "kit-hint", "No sounds yet: import or make one in All sounds."));
      for (const sound of sounds) {
        const row = el("label", "kit-pick");
        const check = el("input", "");
        check.type = "checkbox";
        check.checked = kit.pad.some((it) => it.sound === sound.id);
        check.addEventListener("change", () => edit(kit, (it) => (check.checked ? withSound(it, sound.id) : withoutSound(it, sound.id))));
        const dot = el("i", "kit-dot");
        dot.style.background = colourOf(sound.id);
        row.append(check, el("span", "", sound.name), dot);
        box.append(row);
      }
      parts.push(box);
    }
    if (kit.starter === undefined) {
      const foot = el("div", "kit-foot");
      const del = el("button", "kit-delete", "Delete kit");
      del.title = "Its sounds stay in the library";
      del.addEventListener("click", () => {
        kits = kits.filter((it) => it.id !== kit.id);
        void store?.removeKit(kit.id);
        const was = loadedId === kit.id;
        if (was) setLoaded(undefined);
        opened = undefined;
        show();
        if (was) hooks.changed();
        toast(`${kit.name} deleted; its sounds stay.`, () => {
          kits = [...kits, kit];
          void put(kit);
          if (was) setLoaded(kit.id);
          show();
          hooks.changed();
        });
      });
      foot.append(del);
      parts.push(foot);
    }
    editBox.replaceChildren(...parts);
  };

  // ---- The chip and the picker, in Play ----

  const chip = el("button", "pad-kit");
  chip.addEventListener("click", () => openPicker());
  const picker = el("section", "kit-picker sheet");
  picker.hidden = true;
  picker.setAttribute("aria-label", "Load a kit");
  const pickerHead = el("div", "kit-picker-head");
  const closeButton = el("button", "kit-picker-close", "✕");
  closeButton.setAttribute("aria-label", "Close");
  closeButton.addEventListener("click", () => closePicker());
  pickerHead.append(el("b", "", "Load a kit"), closeButton);
  const warn = el("p", "kit-warn");
  const pickerList = el("div", "kit-picker-list sheet-scroll");
  const grab = el("div", "mix-grab");
  grab.setAttribute("aria-hidden", "true");
  picker.append(grab, pickerHead, warn, pickerList);
  document.body.append(picker);
  const openPicker = () => {
    // The toast would cover the first kits.
    toastBox.hidden = true;
    showPicker();
    picker.hidden = false;
    chip.setAttribute("aria-expanded", "true");
    pickerList.querySelector<HTMLElement>("button")?.focus();
  };
  const closePicker = () => {
    if (picker.hidden) return;
    picker.hidden = true;
    chip.setAttribute("aria-expanded", "false");
    chip.focus();
  };
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !picker.hidden) closePicker();
  });
  const showPicker = () => {
    const loops = hooks.loops();
    warn.hidden = loops === 0;
    warn.textContent = `${plural(loops, "loop")} ${loops === 1 ? "is" : "are"} playing. Loading another kit stops ${loops === 1 ? "it" : "them"}; Undo brings this kit back, without its loops.`;
    const { yours, starters } = listed(kits);
    const card = (entry: Kit | Starter | undefined) => {
      const on = entry === undefined ? loadedId === undefined : isLoaded(entry);
      const it = el("button", `kit-card${on ? " on" : ""}`);
      if (entry === undefined) {
        const meta = el("span", "kit-meta");
        meta.append(el("b", "", "All sounds"), el("small", "", "No kit: every sound"));
        it.append(cover([]), meta);
      } else face(it, entry);
      if (on) it.append(el("span", "kit-badge", "loaded"));
      else if (entry !== undefined && isStarter(entry)) it.append(el("span", "kit-badge star", "starter"));
      it.addEventListener("click", () => {
        closePicker();
        if (!on) void load(entry);
      });
      return it;
    };
    pickerList.replaceChildren(...yours.map(card), ...starters.map(card), card(undefined));
  };

  const show = () => {
    const kit = byId(opened);
    if (kit === undefined) opened = undefined;
    view.dataset.editing = String(kit !== undefined);
    listBox.hidden = kit !== undefined;
    editBox.hidden = kit === undefined;
    if (kit === undefined) showList();
    else showEditor(kit);
    const now = loaded();
    const dot = el("i", "kit-dot");
    dot.style.background = now === undefined ? "#5a6080" : colourOf(now.id);
    const name = el("span", "pad-kit-name", now?.name ?? "All sounds");
    chip.replaceChildren(dot, name, el("span", "pad-kit-more", "▾"));
    chip.setAttribute("aria-label", `Kit: ${now?.name ?? "all sounds, no kit"}. Load another`);
    if (!picker.hidden) showPicker();
  };

  /** Write the loaded kit's tempo a moment after it stops changing (a drag of the tempo sets it many times). */
  let tempoTimer = 0;

  return {
    view,
    chip,
    async ready(opening) {
      store = opening;
      try {
        kits = (await store.kits()).map(checkKit).filter((kit): kit is Kit => kit !== undefined);
      } catch {
        kits = [];
      }
      let kept: string | null = null;
      try {
        kept = localStorage.getItem(LOADED);
      } catch {
        /* storage refused: no kit */
      }
      loadedId = byId(kept)?.id;
      const arriving = readArriving();
      try {
        sessionStorage.removeItem(ARRIVING);
      } catch {
        /* nothing to clear */
      }
      const kit = loaded();
      if (kit !== undefined) hooks.setTempo(kit.tempo);
      show();
      hooks.changed();
      if (arriving !== undefined && kit !== undefined) {
        const starting = kit.pad.filter((entry) => entry.starts && nameOf(entry.sound) !== undefined).map((entry) => entry.sound);
        if (starting.length > 0) hooks.start(starting);
        toast(`${kit.name} loaded${arriving.loops > 0 ? ` · ${plural(arriving.loops, "loop")} stopped` : ""}`, () => void load(byId(arriving.from)));
      } else if (kept === null && kits.length === 0 && hooks.sounds().length === 0) {
        // A new person: Soft, so the pad is never empty. Only on its own scene: a page asked for another stays on it.
        const soft = STARTERS[0]!;
        if (soft.scene === hooks.scene) await load(soft, true);
      }
    },
    loaded,
    all: () => kits,
    joined(sound) {
      const kit = loaded();
      if (kit !== undefined) edit(kit, (it) => withSound(it, sound));
    },
    forget(sound) {
      const before: { was: Kit; next: Kit }[] = [];
      for (const kit of kits) {
        // A starter keeps its sounds: loaded again, it makes the one missing.
        if (kit.starter !== undefined) continue;
        const next = withoutSound(kit, sound);
        if (next === kit) continue;
        before.push({ was: kit, next });
        kits = kits.map((it) => (it.id === kit.id ? next : it));
        void put(next);
      }
      show();
      return () => {
        // Each kit as it was, unless it has changed since.
        let back = false;
        for (const { was, next } of before) {
          if (byId(next.id) !== next) continue;
          kits = kits.map((it) => (it.id === was.id ? was : it));
          void put(was);
          back = true;
        }
        if (!back) return;
        show();
        if (before.some(({ was }) => was.id === loadedId)) hooks.changed();
      };
    },
    tempoChanged(bpm) {
      const kit = loaded();
      const tempo = clampTempo(bpm);
      if (kit === undefined || kit.starter !== undefined || kit.tempo === tempo) return;
      const next = { ...kit, tempo };
      kits = kits.map((it) => (it.id === kit.id ? next : it));
      window.clearTimeout(tempoTimer);
      tempoTimer = window.setTimeout(() => void put(byId(next.id) ?? next), 300);
      if (opened === kit.id) {
        const field = editBox.querySelector<HTMLInputElement>(".kit-tempo");
        if (field !== null && document.activeElement !== field) field.value = String(tempo);
      }
    },
    async sceneChosen(name) {
      const kit = loaded();
      if (kit === undefined || kit.starter !== undefined || kit.scene === name) return;
      const next = { ...kit, scene: name };
      kits = kits.map((it) => (it.id === kit.id ? next : it));
      await put(next);
    },
    show,
  };
}
