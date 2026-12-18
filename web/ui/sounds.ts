// The Sounds panel: import a sound, keep it on this device, play it, and see
// the marks the wand gave it (docs/interaction-plan.md, slice 2).
//
//   the list      one row per sound: ▶ or ■, its name and length, what its
//                 marks say, and delete (with Undo for a few seconds)
//   the clip      the chosen sound in the clip editor (clip-editor.ts): its
//                 waveform and marks, to change, record or ask the wand for
//
// While a sound plays, its marks drive the entity it targets (`frame`), and
// the page shows it as a generator on each word it marks.

import type { SoundRecord, SoundStore } from "../audio/store.ts";
import { monoSamples, peaksOf, trimmed, type Player } from "../audio/player.ts";
import { windUpSamples, wavFile, EXAMPLE_RATE } from "../audio/example.ts";
import { suggestMarks, volumeCurve } from "../sources/analyse.ts";
import { followClip, type Mark } from "../sources/clip.ts";
import { levelInputs } from "../sources/levels.ts";
import { plainName } from "../vocabulary.ts";
import { createClipEditor } from "./clip-editor.ts";

/** The largest file taken, and the most of a sound used. */
/** The largest file read, in bytes: a song as an MP3 is often over 10 MB, and only its first minute is kept. */
const LARGEST = 40 * 1024 * 1024;
const LONGEST = 60;
/**
 * The files the picker offers: each audio type and extension by name, never
 * the wildcard `audio/*`. iOS Safari maps that wildcard wrongly (WebKit bugs
 * 34442 and 242110: as video), which greys out MP3s in Files and iCloud Drive;
 * named types map to iOS's own file types (MP3, MPEG-4 audio, WAV, AIFF).
 */
const ACCEPT = [
  "audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/wav", "audio/x-wav", "audio/aiff", "audio/x-aiff", "audio/flac", "audio/ogg", "audio/webm",
  ".mp3", ".m4a", ".aac", ".wav", ".aif", ".aiff", ".flac", ".ogg", ".oga", ".opus", ".webm",
].join(",");
/** How long a deleted sound can be brought back. */
const UNDO_FOR = 6000;
/** How many sounds' decoded audio is kept at once. */
const KEPT_DECODED = 3;

const wordsOf = (record: SoundRecord) => [...new Set([...record.marks.map((mark) => mark.word), ...(record.levels ?? []).map((lane) => lane.word)])];
const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const lengthText = (seconds: number) => (seconds < 10 ? `${seconds.toFixed(1)} s` : minutes(seconds));

/** What a sound's marks say, in people's words: "1 hold (note), 1 beat (hit)". */
export function marksSummary(marks: readonly Mark[]): string {
  const counts = new Map<string, number>();
  for (const mark of marks) counts.set(mark.word, (counts.get(mark.word) ?? 0) + 1);
  if (counts.size === 0) return "no marks";
  return [...counts].map(([word, count]) => `${count} ${count === 1 ? plainName(word) : plainName(word).replace(/^([^ ]+)/, "$1s")}`).join(", ");
}

export interface SoundsHooks {
  /** The entities a sound can drive: those that read at least one of `words`. */
  targets(words: readonly string[]): readonly { name: string; label: string }[];
  /** Called before a sound plays: resumes a paused scene, and says so if it did. */
  beforePlay(): string | undefined;
  /** The list, or what plays, changed: the panels that show sounds as generators redraw. */
  changed(): void;
}

/** The page's view of the sounds: what they give this frame, and each one as a generator. */
export interface Sounds {
  /** Each playing sound's inputs for this frame, by the entity it drives. Call once per stepped frame. */
  frame(): { target: string; values: Record<string, number> }[];
  /** Whether any sound plays, so the page does not rest. */
  active(): boolean;
  /** The sounds, with the words they mark, for the Inspector and the device chain. */
  /** `name` is numbered where names repeat ("knock 2"), so each sound reads as itself. */
  list(): readonly { id: string; name: string; target: string; words: readonly string[]; playing: boolean }[];
  /** Whether a sound plays now. */
  playing(id: string): boolean;
  /** What a sound gave `word` on the last frame. */
  value(id: string, word: string): number;
  /** Play a sound from the start, or stop it. */
  toggle(id: string): void;
  /** Play a sound from the start, even if it is playing. */
  restart(id: string): void;
  stop(id: string): void;
}

export function attachSounds(container: HTMLElement, opening: Promise<SoundStore>, player: Player, hooks: SoundsHooks): Sounds {
  container.innerHTML = `
    <div class="sounds-bar">
      <button type="button" class="import">Import a sound</button>
      <input type="file" accept="${ACCEPT}" hidden>
      <p class="status" role="status"></p>
    </div>
    <p class="kept" hidden>Kept for this visit only: this browser may clear them.</p>
    <div class="empty" hidden>
      <p>Sounds can move the circle. Import one, or try the wind-up.</p>
      <button type="button" class="example">Try the wind-up</button>
    </div>
    <ul class="sound-list"></ul>
    <div class="clip" hidden></div>`;
  const $ = <T extends Element>(selector: string) => container.querySelector<T>(selector)!;
  const importButton = $<HTMLButtonElement>(".import");
  const file = $<HTMLInputElement>("input[type=file]");
  const status = $<HTMLElement>(".status");
  const list = $<HTMLUListElement>(".sound-list");

  let store: SoundStore | undefined;
  let sounds: SoundRecord[] = [];
  let chosen: string | undefined;
  /** Decoded sounds, so a second play starts at once. */
  const buffers = new Map<string, Promise<AudioBuffer>>();
  let removed: { record: SoundRecord; timer: number } | undefined;

  const say = (text: string, ...actions: { label: string; act: () => void }[]): HTMLButtonElement[] => {
    status.replaceChildren(text);
    return actions.map(({ label, act }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", act);
      status.append(" ", button);
      return button;
    });
  };

  /**
   * A sound's audio, decoded and cut to its length. Decoded audio is large (a
   * minute of stereo is about 20 MB), so only the last few used are kept.
   */
  const bufferOf = (record: SoundRecord) => {
    let buffer = buffers.get(record.id);
    if (buffer === undefined) buffer = player.decode(record.bytes).then((decoded) => trimmed(decoded, record.length));
    // The most recently used last; the oldest that is not playing goes first.
    buffers.delete(record.id);
    buffers.set(record.id, buffer);
    for (const id of buffers.keys()) {
      if (buffers.size <= KEPT_DECODED) break;
      if (id !== record.id && player.playing(id) === undefined) buffers.delete(id);
    }
    return buffer;
  };
  // A page put away lets its decoded audio go.
  window.addEventListener("pagehide", () => {
    for (const id of buffers.keys()) if (player.playing(id) === undefined) buffers.delete(id);
  });

  // ---- Importing --------------------------------------------------------

  /** Whether an import is under way: one at a time, so a question is never lost under another. */
  let importing = false;
  const keep = async (bytes: Blob, name: string, marks?: Mark[]) => {
    if (importing) return;
    importing = true;
    importButton.disabled = true;
    $<HTMLButtonElement>(".example").disabled = true;
    try {
      await keepOne(bytes, name, marks);
    } finally {
      importing = false;
      importButton.disabled = store === undefined;
      $<HTMLButtonElement>(".example").disabled = false;
    }
  };
  const keepOne = async (bytes: Blob, name: string, marks?: Mark[]) => {
    if (bytes.size > LARGEST) {
      say(`${name} is over 40 MB. Try a shorter sound.`);
      return;
    }
    say(`Reading ${name}…`);
    let buffer: AudioBuffer;
    try {
      buffer = await player.decode(bytes);
    } catch {
      say("Couldn't read this file. Try an MP3, M4A or WAV.");
      return;
    }
    let length = buffer.duration;
    if (length > LONGEST) {
      const use = await new Promise<boolean>((answer) =>
        say(`This is ${minutes(length)} long. Use the first 60 s?`, { label: "Use first 60 s", act: () => answer(true) }, { label: "Cancel", act: () => answer(false) }),
      );
      if (!use) {
        say("");
        return;
      }
      length = LONGEST;
    }
    const cut = length < buffer.duration;
    buffer = trimmed(buffer, length);
    const samples = monoSamples(buffer, length);
    const record: SoundRecord = {
      id: crypto.randomUUID(),
      name,
      // A cut sound keeps only what is used, as a WAV, not the whole file.
      bytes: cut ? new Blob([wavFile(samples, buffer.sampleRate)], { type: "audio/wav" }) : bytes,
      length,
      peaks: peaksOf(samples),
      // The wand marks it, so it does something at once; the marks can be changed.
      marks: marks ?? suggestMarks(volumeCurve(samples, buffer.sampleRate)),
      auto: marks === undefined,
      target: "circle",
      added: Date.now(),
    };
    try {
      await store!.put(record);
    } catch {
      say(`Couldn't keep ${name}: this device's storage may be full.`);
      return;
    }
    buffers.set(record.id, Promise.resolve(buffer));
    sounds.push(record);
    chosen = record.id;
    say(`${name} kept${record.auto ? ", marked by the wand" : ""}.`);
    show();
    hooks.changed();
  };

  importButton.addEventListener("click", () => {
    // The audio is readied inside the tap, for iOS, before the file is read.
    player.unlock();
    file.click();
  });
  file.addEventListener("change", () => {
    const picked = file.files?.[0];
    file.value = "";
    if (picked) void keep(picked, picked.name.replace(/\.[^.]+$/, "") || "sound");
  });
  // On a desktop, a file can be dropped on the panel.
  container.addEventListener("dragover", (event) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    container.classList.add("dropping");
  });
  container.addEventListener("dragleave", () => container.classList.remove("dropping"));
  container.addEventListener("drop", (event) => {
    event.preventDefault();
    container.classList.remove("dropping");
    const dropped = event.dataTransfer?.files[0];
    if (dropped) void keep(dropped, dropped.name.replace(/\.[^.]+$/, "") || "sound");
  });
  // The example comes marked by hand, the way the plan describes it: a note
  // while it winds, and a hit as it springs, where the note ends.
  $<HTMLButtonElement>(".example").addEventListener("click", () => {
    const wav = wavFile(windUpSamples(), EXAMPLE_RATE);
    void keep(new Blob([wav], { type: "audio/wav" }), "wind-up", [
      { word: "note", start: 0, end: 1.2, strength: 1 },
      { word: "hit", at: 1.2, strength: 1 },
    ]);
  });

  // ---- Playing and deleting --------------------------------------------

  const play = async (record: SoundRecord, from = 0, ended?: () => void) => {
    // Before anything is awaited, while still inside the touch that asked: iOS starts audio only there.
    player.unlock();
    chosen = record.id;
    const resumed = hooks.beforePlay();
    if (resumed !== undefined) say(resumed);
    try {
      const buffer = await bufferOf(record);
      // Deleted, or chosen away from, while it was decoding: it does not play.
      if (!sounds.some((sound) => sound.id === record.id)) return;
      player.play(record.id, buffer, record.length, () => {
        ended?.();
        show();
        hooks.changed();
      }, from);
      hooks.changed();
    } catch {
      buffers.delete(record.id);
      say(`Couldn't play ${record.name}.`);
    }
    show();
    animate();
  };
  const toggle = (record: SoundRecord) => {
    if (!player.playing(record.id)) return play(record);
    player.stop(record.id);
    show();
    hooks.changed();
  };

  /** Marks change many times a second while dragged: each sound is written at most every 0.3 s. */
  const writing = new Map<string, number>();
  const save = (record: SoundRecord) => {
    const previous = sounds.find((sound) => sound.id === record.id);
    sounds = sounds.map((sound) => (sound.id === record.id ? record : sound));
    window.clearTimeout(writing.get(record.id));
    writing.set(record.id, window.setTimeout(() => {
      writing.delete(record.id);
      // Not if it was deleted meanwhile.
      if (sounds.some((sound) => sound.id === record.id)) void store!.put(sounds.find((sound) => sound.id === record.id)!);
    }, 300));
    show();
    if (record.target !== previous?.target || record.marks !== previous.marks || record.levels !== previous.levels) hooks.changed();
  };

  const remove = async (record: SoundRecord) => {
    try {
      await store!.remove(record.id);
    } catch {
      say(`Couldn't delete ${record.name}.`);
      return;
    }
    player.stop(record.id);
    if (removed !== undefined) {
      window.clearTimeout(removed.timer);
      buffers.delete(removed.record.id);
    }
    window.clearTimeout(writing.get(record.id));
    sounds = sounds.filter((sound) => sound.id !== record.id);
    if (chosen === record.id) chosen = sounds.at(-1)?.id;
    // Undo stays while it has focus, so a keyboard user is not timed out (WCAG 2.2.1).
    const expire = (): number => window.setTimeout(() => {
      if (document.activeElement === undoButton) {
        removed = { record, timer: expire() };
        return;
      }
      buffers.delete(record.id);
      removed = undefined;
      say("");
    }, UNDO_FOR);
    removed = { record, timer: expire() };
    hooks.changed();
    const [undoButton] = say(`${record.name} deleted.`, {
      label: "Undo",
      act: async () => {
        if (removed?.record !== record) return;
        window.clearTimeout(removed.timer);
        removed = undefined;
        try {
          await store!.put(record);
        } catch {
          say(`Couldn't bring ${record.name} back: this device's storage may be full.`);
          return;
        }
        sounds = [...sounds, record].sort((a, b) => a.added - b.added);
        chosen = record.id;
        say(`${record.name} is back.`);
        show();
        hooks.changed();
        list.querySelector<HTMLElement>(`li[data-id="${record.id}"] .name`)?.focus();
      },
    });
    show();
    // The row and its buttons are gone: focus goes to Undo, not to the page.
    undoButton!.focus();
  };

  // ---- Showing ----------------------------------------------------------

  /** The note that sounds may be cleared, once there are sounds to lose. */
  const kept = () => ($<HTMLElement>(".kept").hidden = store === undefined || store.persistent() || sounds.length === 0);

  /** Each sound's row, kept from one showing to the next so focus and touches survive (rows are updated, not rebuilt). */
  const rows = new Map<string, { row: HTMLLIElement; play: HTMLButtonElement; name: HTMLButtonElement; about: HTMLElement; del: HTMLButtonElement }>();
  const rowOf = (id: string) => {
    let found = rows.get(id);
    if (found !== undefined) return found;
    const button = (className: string) => Object.assign(document.createElement("button"), { type: "button", className });
    const row = document.createElement("li");
    row.dataset.id = id;
    const play = button("play");
    const name = button("name");
    const del = button("delete");
    del.textContent = "✕";
    const about = Object.assign(document.createElement("span"), { className: "about" });
    // Each reads the sound as it is now, not as it was when the row was made.
    const current = () => sounds.find((sound) => sound.id === id);
    play.addEventListener("click", () => {
      const record = current();
      if (record !== undefined) void toggle(record);
    });
    name.addEventListener("click", () => {
      chosen = id;
      show();
    });
    del.addEventListener("click", () => {
      const record = current();
      if (record !== undefined) void remove(record);
    });
    row.append(play, name, del, about);
    found = { row, play, name, about, del };
    rows.set(id, found);
    return found;
  };

  const show = () => {
    kept();
    $<HTMLElement>(".empty").hidden = sounds.length > 0;
    for (const id of rows.keys()) if (!sounds.some((sound) => sound.id === id)) {
      rows.get(id)!.row.remove();
      rows.delete(id);
    }
    const labels = labelled();
    sounds.forEach((record, i) => {
      const { row, play, name, about, del } = rowOf(record.id);
      const label = labels.get(record.id)!;
      row.className = record.id === chosen ? "chosen" : "";
      const on = player.playing(record.id) !== undefined;
      play.textContent = on ? "■" : "▶";
      play.setAttribute("aria-label", `${on ? "Stop" : "Play"} ${label}`);
      name.textContent = label;
      name.setAttribute("aria-pressed", String(record.id === chosen));
      const levels = (record.levels ?? []).map((lane) => plainName(lane.word));
      about.textContent = `${lengthText(record.length)} · ${marksSummary(record.marks)}${levels.length > 0 ? ` · levels: ${levels.join(", ")}` : ""}${record.auto ? " · auto-marked" : ""}`;
      del.setAttribute("aria-label", `Delete ${label}`);
      if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
    });
    editor.show(sounds.find((sound) => sound.id === chosen));
    // A sound may be playing that was chosen again, or the panel shown again: the playhead follows.
    animate();
  };

  /** Each sound's name, numbered where names repeat ("knock", "knock 2"), by id. */
  const labelled = () => {
    const seen = new Map<string, number>();
    const taken = new Set(sounds.map((sound) => sound.name));
    const labels = new Map<string, string>();
    for (const sound of sounds) {
      let count = seen.get(sound.name) ?? 1;
      let label = sound.name;
      // The first keeps its name; the rest take the next number not already a name.
      if (labels.size > 0 && [...labels.values()].includes(label)) {
        do label = `${sound.name} ${++count}`;
        while (taken.has(label) || [...labels.values()].includes(label));
      }
      seen.set(sound.name, count);
      labels.set(sound.id, label);
    }
    return labels;
  };

  const draw = () => editor.draw();
  const editor = createClipEditor($<HTMLElement>(".clip"), player, {
    buffer: bufferOf,
    play,
    stop: (record) => {
      player.stop(record.id);
      show();
      hooks.changed();
    },
    save,
    say,
    targets: (record) => hooks.targets(wordsOf(record)),
  });

  /** The playhead moves on its own frames while a sound plays and the panel shows. */
  let animating = false;
  const animate = () => {
    if (animating) return;
    animating = true;
    const tick = () => {
      const record = sounds.find((sound) => sound.id === chosen);
      if (record === undefined || player.playing(record.id) === undefined || container.offsetParent === null) {
        animating = false;
        draw();
        return;
      }
      draw();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  // ---- Opening the store -----------------------------------------------

  importButton.disabled = true;
  opening.then(
    async (opened) => {
      store = opened;
      sounds = await store.list();
      chosen = sounds.at(-1)?.id;
      kept();
      importButton.disabled = false;
      show();
      hooks.changed();
    },
    () => say("Sounds can't be kept in this browser."),
  );

  // ---- What the page reads -------------------------------------------------

  const following = new Map<string, ReturnType<typeof followClip>>();
  const given = new Map<string, Record<string, number>>();
  return {
    frame() {
      const out: { target: string; values: Record<string, number> }[] = [];
      for (const record of sounds) {
        let follow = following.get(record.id);
        if (follow === undefined) following.set(record.id, (follow = followClip()));
        const playing = player.playing(record.id);
        const marked = follow(record.marks, playing, playing?.position() ?? 0, playing?.from ?? 0);
        // Its levels: the value under the playhead.
        const values = marked === undefined ? undefined : { ...marked, ...levelInputs(record.levels ?? [], playing!.position()) };
        if (values === undefined) given.delete(record.id);
        else {
          given.set(record.id, values);
          out.push({ target: record.target, values });
        }
      }
      return out;
    },
    active: () => sounds.some((record) => player.playing(record.id) !== undefined),
    list: () => {
      const labels = labelled();
      return sounds.map((record) => ({ id: record.id, name: labels.get(record.id)!, target: record.target, words: wordsOf(record), playing: player.playing(record.id) !== undefined }));
    },
    value: (id, word) => given.get(id)?.[word] ?? 0,
    playing: (id) => player.playing(id) !== undefined,
    toggle(id) {
      const record = sounds.find((sound) => sound.id === id);
      if (record !== undefined) void toggle(record);
    },
    restart(id) {
      const record = sounds.find((sound) => sound.id === id);
      if (record !== undefined) void play(record);
    },
    stop(id) {
      player.stop(id);
      show();
      hooks.changed();
    },
  };
}
