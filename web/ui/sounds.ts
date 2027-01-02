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

import type { SoundHeard } from "../../src/scene/index.ts";
import { soundInput } from "./links.ts";
import type { VoiceSound } from "../audio/played.ts";
import { inMemory, type SoundRecord, type SoundStore } from "../audio/store.ts";
import { forgetUnwritten, keepUnwritten } from "../audio/unwritten.ts";
import { heardBent } from "../audio/bend.ts";
import { monoSamples, peaksOf, trimmed, type Player, type Space, type Span } from "../audio/player.ts";
import { echoColour } from "../sources/fx.ts";
import { marksIn, partOf, withoutQuiet, type Part } from "../sources/trim.ts";
import { slicesOf } from "../sources/slices.ts";
import { windUpSamples, wavFile, EXAMPLE_RATE } from "../audio/example.ts";
import { suggestMarks, volumeCurve } from "../sources/analyse.ts";
import { createEar, createListener, type Ear, type Sounding } from "../sources/ear.ts";
import { followClip, spanValue, type Mark } from "../sources/clip.ts";
import { asBuildUps } from "../sources/rise.ts";
import { levelAt, levelInputs, rangeOfWord, thinLanes } from "../sources/levels.ts";
import { earInputs, givenBy, markWords, moves, plainName, wordColour, wordOf } from "../vocabulary.ts";
import { createClipEditor } from "./clip-editor.ts";
import { PHONE, reveal as revealIn, sheet } from "./shell.ts";
import { bringCards } from "./bring-cards.ts";
import { icon } from "./icons.ts";
import { watched } from "./motion.ts";
import { createSynth } from "./synth.ts";
import { createSequencer } from "./sequencer.ts";
import { findPhases } from "../sources/phases.ts";
import { findHits } from "../sources/hits.ts";
import { fitParts, partsFrom, type SoundPart } from "../sources/parts.ts";
import { timingOf, type Found, type Heard as Playhead, type Timing } from "../sources/on-sound.ts";
import { checkRecipe, sequenceMarks, type SequenceRecipe } from "../sources/sequence.ts";
import { channelsToKeep } from "../audio/synth.ts";
import { phraseMarks, shotMarks, type Made } from "../sources/phrase.ts";
import { amplitude } from "../sources/loudness.ts";
import { applyDip, checkDip, type DipPoint } from "../sources/tame.ts";
import { createEvenOut, gainOf } from "./even-out.ts";
import { createSoundLibrary, type LibraryHooks } from "./sound-library.ts";
import { bake, PRESETS, shotLength, shotNotes } from "../audio/synth.ts";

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
/** Seconds a sound's levels take to ease back to rest when it stops (50.L5). */
const EASE = 0.3;

const wordsOf = (record: SoundRecord) => [...new Set([...record.marks.flatMap((mark) => givenBy(mark.word)), ...(record.levels ?? []).map((lane) => lane.word)])];
const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const lengthText = (seconds: number) => (seconds < 10 ? `${seconds.toFixed(1)} s` : minutes(seconds));

/** What a sound's marks say, in people's words: "1 hold, 1 tap". */
/** The summary strip's size, in its own units: stretched to the row's width. */
const STRIP = { w: 300, h: 40 };

/**
 * A sound over time, as a small picture (the owner: "a phase diagram would be
 * a better summary"): its waveform faint, each hold a band along the bottom,
 * each beat a line, and each level a line at its height, all in their shape's
 * colour. A trimmed sound's is of the part it plays. Numbers only go into it,
 * so it is safe as markup.
 */
export function summaryStrip(record: Pick<SoundRecord, "length" | "peaks" | "marks" | "levels" | "part">): string {
  const { w, h } = STRIP;
  const part = partOf(record);
  const long = Math.max(part.end - part.start, 1e-6);
  const x = (t: number) => +(((t - part.start) / long) * w).toFixed(2);
  const marks = marksIn(record.marks, part);
  const colour = wordColour;
  const parts: string[] = [];
  // The waveform, a bar per few peaks.
  const a = Math.floor((part.start / Math.max(record.length, 1e-6)) * record.peaks.length);
  const peaks = record.peaks.slice(a, Math.max(a + 1, Math.ceil((part.end / Math.max(record.length, 1e-6)) * record.peaks.length)));
  const bars = Math.min(100, peaks.length);
  const per = peaks.length / Math.max(bars, 1);
  let wave = "";
  for (let i = 0; i < bars; i++) {
    let top = 0;
    for (let k = Math.floor(i * per); k < Math.floor((i + 1) * per); k++) top = Math.max(top, peaks[k] ?? 0);
    const half = Math.max(0.3, top * (h / 2 - 4));
    wave += `M${((i + 0.5) * w) / bars} ${(h / 2 - half).toFixed(1)}V${(h / 2 + half).toFixed(1)}`;
  }
  if (wave !== "") parts.push(`<path d="${wave}" stroke="#9aa3d6" stroke-opacity="0.3" stroke-width="${(w / bars) * 0.6}" fill="none"/>`);
  for (const mark of marks) {
    if ("start" in mark && mark.rise !== undefined) {
      const [from, to] = [Math.max(mark.start, part.start), Math.min(mark.end, part.end)];
      const height = (v: number) => (3 + (1 - v) * (h - 12)).toFixed(1);
      let d = `M${x(from)} ${height(0)}`;
      for (let i = 0; i <= 40; i++) d += `L${x(from + ((to - from) * i) / 40)} ${height(spanValue(mark, from + ((to - from) * i) / 40))}`;
      parts.push(`<path d="${d}L${x(to)} ${height(0)}" stroke="${colour(mark.word)}" stroke-width="1.5" fill="none" vector-effect="non-scaling-stroke"/>`);
    } else if ("start" in mark) parts.push(`<rect x="${x(mark.start)}" y="${h - (moves(mark.word) ? 12 : 6)}" width="${Math.max(1, x(mark.end) - x(mark.start))}" height="5" rx="1" fill="${colour(mark.word)}" fill-opacity="${0.45 + 0.45 * mark.strength}"/>`);
  }
  for (const lane of record.levels ?? []) {
    if (lane.points.length === 0) continue;
    const { min, max } = rangeOfWord(lane.word);
    let d = "";
    for (let i = 0; i <= 60; i++) {
      const t = part.start + (i / 60) * long;
      const v = levelAt(lane.points, t)!;
      d += `${i === 0 ? "M" : "L"}${x(t)} ${(3 + (1 - (v - min) / (max - min)) * (h - 12)).toFixed(1)}`;
    }
    parts.push(`<path d="${d}" stroke="${colour(lane.word)}" stroke-width="1.5" fill="none" vector-effect="non-scaling-stroke"/>`);
  }
  for (const mark of marks) {
    if (!("start" in mark)) parts.push(`<path d="M${x(mark.at)} 0V${h}" stroke="${colour(mark.word)}" stroke-opacity="${0.5 + 0.5 * mark.strength}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`);
  }
  return `<svg class="strip" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${parts.join("")}</svg>`;
}

export function marksSummary(marks: readonly Mark[]): string {
  const counts = new Map<string, number>();
  for (const mark of marks) counts.set(mark.word, (counts.get(mark.word) ?? 0) + 1);
  if (counts.size === 0) return "no marks";
  return [...counts].map(([word, count]) => `${count} ${count === 1 ? plainName(word) : plainName(word).replace(/^([^ ]+)/, "$1s")}`).join(", ");
}

/**
 * Each sound's name, numbered where names repeat ("knock", "knock 2"), by id.
 * The first keeps its name; the rest take the next number not already a name,
 * so "knock", "knock" and "knock 2" read "knock", "knock 3" and "knock 2".
 */
export function numberedNames(sounds: readonly { id: string; name: string }[]): Map<string, string> {
  const seen = new Map<string, number>();
  const taken = new Set(sounds.map((sound) => sound.name));
  const labels = new Map<string, string>();
  const used = new Set<string>();
  for (const sound of sounds) {
    let count = seen.get(sound.name) ?? 1;
    let label = sound.name;
    if (used.has(label)) {
      do label = `${sound.name} ${++count}`;
      while (taken.has(label) || used.has(label));
    }
    seen.set(sound.name, count);
    labels.set(sound.id, label);
    used.add(label);
  }
  return labels;
}

/** A file's name without its extension: "knock.mp3" is "knock"; ".mp3" is "sound". */
export const soundName = (file: string) => file.replace(/\.[^.]+$/, "").trim() || "sound";

/** The values a stopped sound's levels give `since` seconds after it stopped: back to rest (0) over EASE seconds. */
export function easedLevels(last: Readonly<Record<string, number>>, since: number): Record<string, number> | undefined {
  const left = 1 - since / EASE;
  if (!(left > 0)) return undefined;
  return Object.fromEntries(Object.entries(last).map(([word, value]) => [word, value * left]));
}

export interface SoundsHooks {
  /** A sound's hits are known, or may be others than they were. */
  timed(id: string): void;
  /** The entities that hear a sound: those that listen to at least one of `words`. A sound is broadcast. */
  heardBy(words: readonly string[]): readonly { name: string; label: string }[];
  /**
   * Called before a sound plays: resumes a paused scene, and says so if it
   * did, with a way to pause it again should the sound fail to play.
   */
  beforePlay(): { said: string; undo(): void } | undefined;
  /** The list, or what plays, changed: the panels that show sounds as generators redraw. */
  changed(): void;
  /** The project's beat, in seconds: a phrase made in the synthesizer keeps to it. */
  period(): number;
  /** The scene's own sounds as kept, and how to keep them (web/scenes/sounds.ts). */
  readonly own: LibraryHooks["own"];
  /** The scene's sounds changed: the pad shows them. */
  ownChanged(): void;
  /** Import or Make is done or was left: back to the pad, or to the voice it was begun in. */
  toPlay(): void;
  /** Left by ‹ on a phone: back to where they were opened. */
  leave(): void;
  /** The scenes with a sound among their own, by label: said as it is deleted. */
  scenesWith(sound: string): readonly string[];
}

/** The page's view of the sounds: what they give this frame, and each one as a generator. */
/** Where bringing a sound was begun: on the pad in Play, or in a voice, which plays what is brought. */
export type Begun = "play" | "voice";

/** What one sound gives, by input; and, on a step a hit in it lands, what it was like. */
export interface Sounded {
  readonly given: Readonly<Record<string, number>>;
  readonly sound?: SoundHeard;
}

export interface Sounds {
  /** Each playing sound's inputs at one engine step, `behind` seconds before now, given to every entity that listens; where the scene remembers what is `remembered`, what each that lands was like too. Call once per step, in order. */
  frame(behind?: number, remembered?: boolean): Sounded[];
  /** Whether any sound plays, so the page does not rest. */
  active(): boolean;
  /** The sounds, with the words they mark, for the Inspector and the device chain. */
  /** `name` is numbered where names repeat ("knock 2"), so each sound reads as itself. */
  list(): readonly { id: string; name: string; words: readonly string[]; playing: boolean; loop: boolean }[];
  /** Whether a sound plays now. */
  playing(id: string): boolean;
  /** What a sound gave `word` on the last frame. */
  value(id: string, word: string): number;
  /** Play a sound from the start, or stop it. */
  toggle(id: string): void;
  /**
   * Play a sound from the start, over itself if it is playing: a new voice (a
   * pad, a loop). A sound set to loop is started or, if playing, stopped: its
   * loops do not pile up. `strength` (0 to 1) is how loud it plays: a loop
   * fading starts it quieter.
   */
  restart(id: string, strength?: number): void;
  /** Sound it once more over what plays, at a strength: an effect's start (an echo, a roll), never stopping a looping sound. */
  hit(id: string, strength?: number, echo?: number): void;
  /** A sound's slices: from each beat to the next (web/sources/slices.ts). */
  slices(id: string): readonly Part[];
  /** A sound's waveform: its peaks over its length in seconds. */
  waveOf(id: string): { readonly peaks: readonly number[]; readonly length: number } | undefined;
  /** Play slice `n` of a sound over what plays, with the marks in it. */
  playSlice(id: string, n: number, strength?: number, echo?: number): void;
  /** A sound for a voice to play (web/audio/played.ts): its audio as it is heard, what plays of it and its parts. `key` is another once it is changed; undefined for one that is gone. */
  voice(id: string): { readonly key: object; readonly load: () => Promise<VoiceSound> } | undefined;
  /** The parts marked in a sound; undefined where they are to be found in it, or it is gone. */
  parts(id: string): readonly SoundPart[] | undefined;
  /** A sound's hits, with what builds up to each and dies away after: as marked, or found. Undefined while it is read (`timed` says when it was), or where it is gone. */
  timing(id: string): Timing | undefined;
  /** Where each sound that plays is, as of the last `frame`. */
  heads(): ReadonlyMap<string, Playhead>;
  /** Mark a sound's parts: every voice and every sequence of it plays them as they are now. */
  mark(id: string, parts: readonly SoundPart[]): void;
  stop(id: string): void;
  /** Fade out what plays of a sound, or of every sound, over `seconds`: Play was left. What starts after is not touched. */
  fadeOut(seconds: number, id?: string): void;
  /** The scene's own sounds, in the pad's order. */
  scene(): readonly string[];
  /** Open Import, or the synthesizer. Once a sound is brought, or by ‹, it goes back to where it was begun. */
  bring(by: "import" | "make", from: Begun): void;
  /** The scene's sounds, as a list, or `id` open to edit, ‹ then going back to where that was asked for. */
  manage(id?: string): void;
  /** Take a sound out of the scene; it stays in the library. Gives back a way to put it back where it was. */
  takeOut(id: string): () => void;
  /** Play was entered: what was begun there is over. */
  played(): void;
}

export function attachSounds(container: HTMLElement, opening: Promise<SoundStore>, player: Player, hooks: SoundsHooks): Sounds {
  container.innerHTML = `
    <div class="sounds-bar">
      <button type="button" class="sounds-back" title="Back" aria-label="Back to the voice"></button><b>Sounds</b>
      <button type="button" class="even" title="Even out" aria-label="Even out" hidden><span class="label">Even out</span></button>
      <button type="button" class="make" title="Make a sound" aria-label="Make a sound"><span class="label">Make</span></button>
      <button type="button" class="import" title="Import"><span class="label">Import</span></button>
      <input type="file" accept="${ACCEPT}" hidden>
      <p class="status" role="status"></p>
    </div>
    <p class="kept" hidden></p>
    <p class="hint" hidden>No sound? Check the silent switch.</p>
    <div class="empty" hidden>
      <div class="empty-cards"></div>
      <button type="button" class="example">Wind-up</button>
    </div>
    <ul class="sound-list"></ul>
    <div class="clip-top">
      <button type="button" class="back" aria-label="Back to Sounds">‹<span class="back-word"> Sounds</span></button>
      <span class="clip-title"></span>
      <button type="button" class="remake" title="Remake" aria-label="Remake" hidden></button>
      <button type="button" class="sequence" title="Sequence" aria-label="Make a sequence of it" hidden></button>
      <button type="button" class="preview" title="Preview"><span class="label">Preview</span></button>
    </div>
    <div class="clip" hidden></div>`;
  const $ = <T extends Element>(selector: string) => container.querySelector<T>(selector)!;
  const importButton = $<HTMLButtonElement>(".import");
  $<HTMLButtonElement>(".preview").prepend(icon("full"));
  importButton.prepend(icon("import"));
  $<HTMLElement>(".empty-cards").append(...bringCards((by) => $<HTMLButtonElement>(by === "import" ? ".import" : ".make").click()));
  const importToo = $<HTMLButtonElement>(".bring-card.import");
  $<HTMLButtonElement>(".example").prepend(icon("play"));
  // The empty state's Import follows the head's, which is off while the store opens.
  new MutationObserver(() => (importToo.disabled = importButton.disabled)).observe(importButton, { attributes: true, attributeFilter: ["disabled"] });
  const file = $<HTMLInputElement>("input[type=file]");
  const status = $<HTMLElement>(".status");
  const list = $<HTMLUListElement>(".sound-list");

  let store: SoundStore | undefined;
  let sounds: SoundRecord[] = [];
  let chosen: string | undefined;
  /** Decoded sounds, so a second play starts at once. */
  const buffers = new Map<string, Promise<AudioBuffer>>();
  let removed: { record: SoundRecord; timer: number } | undefined;
  const evenButton = $<HTMLButtonElement>(".even");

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

  /** On an iPhone too old to play through the silent switch, the panel says so once, at the first play. */
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const hintSilent = () => {
    if (ios && !("audioSession" in navigator)) $<HTMLElement>(".hint").hidden = false;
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
  /**
   * A sound's audio for a voice, read as the scene opens rather than in a
   * touch: decoded away from the player, whose audio a browser lets start only
   * in one. Kept as long as what plays it keeps its file.
   */
  const voiced = new WeakMap<Blob, { length: number; buffer: Promise<AudioBuffer> }>();
  const voicedOf = (record: SoundRecord): Promise<AudioBuffer> => {
    let it = voiced.get(record.bytes);
    if (it?.length !== record.length) {
      const buffer = record.bytes.arrayBuffer().then((bytes) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes)).then((decoded) => trimmed(decoded, record.length));
      voiced.set(record.bytes, (it = { length: record.length, buffer }));
      buffer.catch(() => voiced.delete(record.bytes));
    }
    return it!.buffer;
  };
  /** Each decoded sound's audio as heard, its loud parts tamed (Even out): kept while the audio and the dip are the same. */
  const tamedAudio = new WeakMap<AudioBuffer, { dip: readonly DipPoint[]; buffer: AudioBuffer }>();
  const heardOf = (buffer: AudioBuffer, dip: readonly DipPoint[] | undefined): AudioBuffer => {
    if (dip === undefined || dip.length === 0) return buffer;
    const kept = tamedAudio.get(buffer);
    if (kept?.dip === dip) return kept.buffer;
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
    const out = new AudioBuffer({ length: buffer.length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
    applyDip(channels, buffer.sampleRate, dip).forEach((data, c) => out.copyToChannel(data as Float32Array<ArrayBuffer>, c));
    tamedAudio.set(buffer, { dip, buffer: out });
    return out;
  };
  // A page put away lets its decoded audio go.
  window.addEventListener("pagehide", () => {
    for (const id of buffers.keys()) if (player.playing(id) === undefined) buffers.delete(id);
  });

  // ---- Importing --------------------------------------------------------

  /** Whether an import is under way: one at a time, so a question is never lost under another. */
  let importing = false;
  const keep = async (bytes: Blob, name: string, marks?: Mark[], again = false) => {
    if (importing) return;
    // The same file twice: the one kept is chosen, unless a copy is asked for.
    const same = again ? undefined : sounds.find((sound) => sound.name === name && sound.bytes.size === bytes.size);
    if (same !== undefined) {
      library.joined(same.id);
      if (backToBegun()) return;
      library.close();
      chosen = same.id;
      show();
      reveal();
      say(`${name} is kept already.`, { label: "Keep a copy", act: () => void keep(bytes, name, marks, true) });
      return;
    }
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
    const curve = volumeCurve(samples, buffer.sampleRate);
    // An imported file's quiet ends are trimmed off, so it sounds as soon as it is played; they are kept, as by any trim.
    // The example comes as it is, with marks of its own.
    const part = marks === undefined ? withoutQuiet(curve, { start: 0, end: length }) : "none";
    const record: SoundRecord = {
      id: crypto.randomUUID(),
      name,
      // A cut sound keeps only what is used, as a WAV, not the whole file.
      bytes: cut ? new Blob([wavFile(samples, buffer.sampleRate)], { type: "audio/wav" }) : bytes,
      length,
      peaks: peaksOf(samples),
      // The wand marks it, so it does something at once; the marks can be changed.
      marks: marks ?? suggestMarks(curve, markWords(), undefined, findHits(samples, buffer.sampleRate)),
      auto: marks === undefined,
      ...(typeof part === "string" ? {} : { part }),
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
    library.joined(record.id);
    hooks.changed();
    if (begun !== undefined) say("");
    if (backToBegun()) return;
    library.close();
    chosen = record.id;
    open(true);
    say(`${name} kept${record.auto ? ", marked by the wand" : ""}${record.part === undefined ? "" : ", its silence trimmed"}.`);
    show();
    reveal();
    hooks.changed();
  };

  importButton.addEventListener("click", () => library.open());
  file.addEventListener("change", () => {
    const picked = file.files?.[0];
    file.value = "";
    if (picked) void keep(picked, soundName(picked.name));
  });
  // On a desktop, a file can be dropped on the panel. Entering and leaving
  // are counted, as each child the file passes over enters and leaves too (45.L6).
  const files = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
  let over = 0;
  container.addEventListener("dragenter", (event) => {
    if (!files(event)) return;
    over++;
    container.classList.add("dropping");
  });
  container.addEventListener("dragleave", (event) => {
    if (!files(event)) return;
    over = Math.max(0, over - 1);
    if (over === 0) container.classList.remove("dropping");
  });
  container.addEventListener("dragover", (event) => {
    if (files(event)) event.preventDefault();
  });
  container.addEventListener("drop", (event) => {
    event.preventDefault();
    over = 0;
    container.classList.remove("dropping");
    const dropped = event.dataTransfer?.files[0];
    if (dropped) void keep(dropped, soundName(dropped.name));
  });
  // A file dropped anywhere else is refused, rather than opened by the browser in place of the app.
  for (const type of ["dragover", "drop"] as const) {
    window.addEventListener(type, (event) => {
      if (files(event) && !container.contains(event.target as Node)) {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
      }
    });
  }
  // The example comes marked by hand, the way the plan describes it: a note
  // while it winds, and a hit as it springs, where the note ends.
  $<HTMLButtonElement>(".example").addEventListener("click", () => {
    const wav = wavFile(windUpSamples(), EXAMPLE_RATE);
    const { moment, span } = markWords();
    void keep(new Blob([wav], { type: "audio/wav" }), "wind-up", [
      { word: span, start: 0, end: 1.2, strength: 1 },
      { word: moment, at: 1.2, strength: 1 },
    ]);
  });

  // ---- Making -----------------------------------------------------------

  /**
   * Keep a sound made in the synthesizer: as a WAV, marked from its notes (so
   * the scene feels each note as hard as it is heard), with what it was made
   * from. In place of `replace`, if given: its name and levels stay, its
   * audio, marks and part are new.
   */
  const keepMade = async ({ name, buffer, made, loop, replace, quiet = false, marks: given }: { name: string; buffer: AudioBuffer; made: Made; loop: boolean; replace?: string; quiet?: boolean; marks?: readonly Mark[] }): Promise<string | undefined> => {
    if (store === undefined) return undefined;
    const samples = monoSamples(buffer, buffer.duration);
    const length = buffer.duration;
    const words = markWords();
    const marks = given ?? (made.kind === "shot" ? shotMarks(made.voice, words) : made.kind === "phrase" ? phraseMarks(made.phrase, hooks.period(), words, length) : []);
    const previous = replace === undefined ? undefined : sounds.find((sound) => sound.id === replace);
    const fresh = {
      // Stereo if the bake is (a layer with width), mono if its sides are the same.
      bytes: new Blob([wavFile(channelsToKeep(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c))), buffer.sampleRate)], { type: "audio/wav" }),
      length,
      peaks: peaksOf(samples),
      marks,
      made,
      auto: false,
      ...(loop ? { loop } : {}),
    };
    let record: SoundRecord;
    if (previous !== undefined) {
      // Its new audio is measured afresh: Even out's gain and dip were for the old.
      const { part: _part, markers: _markers, loop: _loop, gain: _gain, dip: _dip, phases: _phases, parts: _parts, ...rest } = previous;
      record = { ...rest, ...fresh, name };
    } else record = { id: crypto.randomUUID(), name, ...fresh, added: Date.now() };
    try {
      await store.put(record);
    } catch {
      say(`Couldn't keep ${name}: this device's storage may be full.`);
      return undefined;
    }
    if (previous !== undefined) {
      player.stop(record.id);
      sounds = sounds.map((sound) => (sound.id === record.id ? record : sound));
    } else sounds.push(record);
    buffers.set(record.id, Promise.resolve(buffer));
    // A preset's sound (web/ui/sound-library.ts) is kept quietly: Import says what it is making.
    if (quiet) {
      show();
      hooks.changed();
      return record.id;
    }
    if (previous === undefined) library.joined(record.id);
    hooks.changed();
    // The synthesizer closes once it is kept, and goes back to Play then.
    if (begun !== undefined) return record.id;
    chosen = record.id;
    open(true);
    say(`${name} ${previous === undefined ? "kept" : "changed"}, marked from its ${made.kind === "sequence" ? "steps" : "notes"}.`);
    show();
    reveal();
    hooks.changed();
    return record.id;
  };
  const synth = createSynth({
    audio: () => {
      // A paused scene plays again, as it does for any sound.
      const resumed = hooks.beforePlay();
      if (resumed !== undefined) say(resumed.said);
      return player.audio();
    },
    period: hooks.period,
    keep: async (sound) => (await keepMade(sound)) !== undefined,
    closed: () => {
      if (backToBegun()) return;
      if (chosen !== undefined && container.dataset.open !== undefined) $<HTMLButtonElement>(".remake").focus();
      else $<HTMLButtonElement>(".make").focus();
    },
  });
  $<HTMLButtonElement>(".make").addEventListener("click", () => {
    player.unlock();
    synth.open("shot");
  });
  $<HTMLButtonElement>(".make").prepend(icon("add"));
  $<HTMLButtonElement>(".remake").append(icon("edit"));
  $<HTMLButtonElement>(".remake").addEventListener("click", () => {
    const record = sounds.find((sound) => sound.id === chosen);
    if (record?.made === undefined) return;
    player.unlock();
    player.stop(record.id);
    if (record.made.kind === "sequence") void sequence(record.made.from, { record, recipe: record.made });
    else synth.open(record.made.kind, { made: record.made, id: record.id, name: record.name });
  });

  // ---- Sequences (web/ui/sequencer.ts) -------------------------------------

  const markParts = (id: string, parts: readonly SoundPart[]) => {
    const record = sounds.find((sound) => sound.id === id);
    if (record !== undefined) save({ ...record, parts, phases: undefined });
  };

  const sequencer = createSequencer({
    audio: () => {
      const resumed = hooks.beforePlay();
      if (resumed !== undefined) say(resumed.said);
      return player.audio();
    },
    period: hooks.period,
    parts: (id, parts) => markParts(id, parts),
    keep: async ({ name, buffer, recipe, played, loop, replace }) =>
      (await keepMade({
        name,
        buffer,
        made: { kind: "sequence", ...recipe },
        loop,
        marks: sequenceMarks(recipe.sequence, played, recipe.parts, markWords(), buffer.duration),
        ...(replace === undefined ? {} : { replace }),
      })) !== undefined,
    closed: () => $<HTMLButtonElement>(".sequence").focus(),
  });
  /** The parts marked in a sound, or its phases as kept before there were parts; undefined where they are to be found. */
  const keptParts = (record: SoundRecord) => (record.parts !== undefined ? fitParts(record.parts, partOf(record)) : record.phases === undefined ? undefined : partsFrom(record.phases, partOf(record)));
  /** What is read of a sound's audio to land on its hits: how loud it is, and where it changes. */
  const listened = new WeakMap<Blob, { readonly length: number; read?: { readonly loud: readonly number[]; readonly hits: Found["hits"] } }>();
  const timings = new WeakMap<SoundRecord, Timing>();
  const timingFor = (record: SoundRecord): Timing | undefined => {
    const known = timings.get(record);
    if (known !== undefined) return known;
    let it = listened.get(record.bytes);
    if (it?.length !== record.length) {
      const reading: NonNullable<typeof it> = { length: record.length };
      listened.set(record.bytes, (it = reading));
      voicedOf(record).then((buffer) => {
        const samples = monoSamples(buffer, record.length);
        reading.read = { loud: volumeCurve(samples, buffer.sampleRate), hits: findHits(samples, buffer.sampleRate) };
        hooks.timed(record.id);
      }).catch(() => listened.delete(record.bytes));
    }
    if (it?.read === undefined) return undefined;
    const { loud, hits } = it.read;
    const part = partOf(record);
    const timing = timingOf(keptParts(record), { hits, phases: findPhases(loud, part, hits) }, loud, part, record.loop ?? false)!;
    timings.set(record, timing);
    return timing;
  };
  /** Open the sequence editor on the sound `id`, as it is heard; or on `made`, a sequence of it, to change it. */
  const sequence = async (id: string, made?: { record: SoundRecord; recipe: SequenceRecipe }) => {
    const record = sounds.find((sound) => sound.id === id);
    if (record === undefined) return void say("The sound it was made from was deleted.");
    // Readied inside the touch, for iOS, before the sound is decoded.
    player.unlock();
    player.stop(id);
    try {
      const buffer = heardOf(await bufferOf(record), record.dip);
      const part = partOf(record);
      const parts = keptParts(record) ?? partsFrom(findPhases(volumeCurve(monoSamples(buffer, record.length), buffer.sampleRate), part, findHits(monoSamples(buffer, record.length), buffer.sampleRate)), part);
      const recipe = made === undefined ? undefined : checkRecipe(made.recipe, part);
      const from = made === undefined || recipe === undefined ? undefined : { sequence: recipe.sequence, id: made.record.id, name: made.record.name, loop: made.record.loop ?? false };
      sequencer.open({ id, name: record.name, buffer, part, parts: recipe?.parts ?? parts }, from);
    } catch {
      buffers.delete(id);
      say(`Couldn't open ${record.name}.`);
    }
  };
  $<HTMLButtonElement>(".sequence").append(icon("sequence"));
  $<HTMLButtonElement>(".sequence").addEventListener("click", () => chosen !== undefined && void sequence(chosen));

  // ---- Playing and deleting --------------------------------------------

  /**
   * Play `record` from `from`; `choose` makes it the panel's chosen sound (a
   * zone on the pad does not, 48.L5). With `overlap`, over its voices
   * already playing (a pad, a loop); without, it starts again. It loops if
   * the sound is set to, unless `loop` says otherwise (recording along). It
   * plays the sound's part (a trimmed sound's), or `range` (a selection heard).
   */
  const play = async (record: SoundRecord, from = 0, ended?: () => void, choose = true, overlap = false, loop = record.loop ?? false, range?: Span, strength = 1, rate = 1, space?: Space) => {
    // Before anything is awaited, while still inside the touch that asked: iOS starts audio only there.
    player.unlock();
    if (choose) chosen = record.id;
    // A paused scene plays again with the sound, and pauses again if the sound can't play (47.L7).
    const resumed = hooks.beforePlay();
    if (resumed !== undefined) say(resumed.said);
    try {
      const buffer = await bufferOf(record);
      // Deleted, or chosen away from, while it was decoding: it does not play.
      if (!sounds.some((sound) => sound.id === record.id)) {
        resumed?.undo();
        return;
      }
      // Its gain and its dip (Even out) on what is heard only: its marks give the scene what they did.
      player.play(record.id, heardOf(buffer, record.dip), range ?? partOf(record), () => {
        ended?.();
        show();
        hooks.changed();
      }, from, overlap, loop, strength * amplitude(gainOf(record)), rate, space);
      hintSilent();
      hooks.changed();
    } catch {
      buffers.delete(record.id);
      resumed?.undo();
      say(`Couldn't play ${record.name}.`);
    }
    show();
    animate();
  };
  const toggle = (record: SoundRecord, choose = true) => {
    if (!player.playing(record.id)) return play(record, 0, undefined, choose);
    player.stop(record.id);
    show();
    hooks.changed();
  };

  /**
   * Marks change many times a second while dragged: a sound is written once
   * its changes pause for 0.3 s, and at once when the page is put away (46.L6),
   * beside the store too, which may not be in time (audio/unwritten.ts).
   */
  const writing = new Map<string, number>();
  /** Every sound changed and not yet known to be written. */
  const unwritten = new Set<string>();
  const write = (id: string) => {
    window.clearTimeout(writing.get(id));
    writing.delete(id);
    // Not if it was deleted meanwhile.
    const record = sounds.find((sound) => sound.id === id);
    if (record === undefined) return void unwritten.delete(id);
    store!.put(record).then(() => {
      // Changed again meanwhile, it is written again.
      if (sounds.find((sound) => sound.id === id) !== record) return;
      unwritten.delete(id);
      forgetUnwritten(id);
    }).catch(() => say(`Couldn't keep the changes to ${record.name}: this device's storage may be full.`));
  };
  const flush = () => {
    if (store?.memory === false) keepUnwritten(sounds.filter(({ id }) => unwritten.has(id)));
    [...writing.keys()].forEach(write);
  };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flush();
  });
  /** Keep a changed sound. `live`: a drag's change, one of many; only the editor's lanes follow it, and it is written once the drag rests. */
  const save = (given: SoundRecord, live = false) => {
    const previous = sounds.find((sound) => sound.id === given.id);
    // Its parts were marked in its old audio: with new, they are found again.
    const record = previous !== undefined && given.bytes !== previous.bytes ? { ...given, phases: undefined, parts: undefined } : given;
    sounds = sounds.map((sound) => (sound.id === record.id ? record : sound));
    if (previous !== undefined && record.bytes !== previous.bytes) {
      // Trimmed, or a trim undone: the old audio's decoding is no longer it.
      player.stop(record.id);
      buffers.delete(record.id);
    }
    window.clearTimeout(writing.get(record.id));
    unwritten.add(record.id);
    // New audio is not kept beside the store, so it is written without waiting.
    if (previous !== undefined && record.bytes !== previous.bytes) write(record.id);
    else writing.set(record.id, window.setTimeout(() => write(record.id), live ? 3000 : 300));
    if (live) editor.showLive(record);
    else show();
    if (previous !== undefined && (record.parts !== previous.parts || record.phases !== previous.phases || record.part !== previous.part || record.loop !== previous.loop || record.bytes !== previous.bytes)) hooks.timed(record.id);
    if (previous === undefined || record.marks !== previous.marks || record.levels !== previous.levels || record.length !== previous.length) hooks.changed();
  };

  const remove = async (given: SoundRecord) => {
    // Its audio, copied before the store lets its own copy go, so Undo can put it back.
    let record: SoundRecord;
    try {
      record = { ...given, bytes: await inMemory(given.bytes) };
      await store!.remove(record.id);
    } catch {
      say(`Couldn't delete ${given.name}.`);
      return;
    }
    player.stop(record.id);
    if (removed !== undefined) {
      window.clearTimeout(removed.timer);
      buffers.delete(removed.record.id);
    }
    window.clearTimeout(writing.get(record.id));
    writing.delete(record.id);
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
    /** Put it back. If that fails, it is still held here: it can be tried again while the page is open. */
    const bringBack = async () => {
      if (sounds.some((sound) => sound.id === record.id)) return;
      if (removed?.record === record) window.clearTimeout(removed.timer);
      if (removed?.record === record) removed = undefined;
      try {
        await store!.put(record);
      } catch {
        say(`Couldn't bring ${record.name} back: this device's storage may be full.`, { label: "Try again", act: () => void bringBack() });
        return;
      }
      sounds = [...sounds, record].sort((a, b) => a.added - b.added);
      chosen = record.id;
      say(`${record.name} is back.`);
      show();
      hooks.changed();
      list.querySelector<HTMLElement>(`li[data-id="${record.id}"] .name`)?.focus();
    };
    // A scene and a folder keep its place for it, so Undo has nothing to put back there (web/scenes/sounds.ts).
    const usedIn = [...hooks.scenesWith(record.id), ...library.foldersWith(record.id)];
    const [undoButton] = say(`${record.name} deleted${usedIn.length > 0 ? `, and taken out of ${usedIn.join(", ")}` : ""}.`, {
      label: "Undo",
      act: () => {
        if (removed?.record === record) void bringBack();
      },
    });
    show();
    // The row and its buttons are gone: focus goes to Undo, not to the page.
    undoButton!.focus();
  };

  // ---- Showing ----------------------------------------------------------

  /** The note that sounds may be cleared, once there are sounds to lose. */
  const kept = () => {
    const note = $<HTMLElement>(".kept");
    note.hidden = store === undefined || store.persistent() || sounds.length === 0;
    // Most browsers keep a site's storage between visits without promising to (45.L1).
    note.textContent = store?.memory ? "Kept for this visit only" : "May be cleared if space runs low";
  };
  /** The chosen sound's clip, brought into view: on a phone it is below the drawer's fold (45.L4). */
  const reveal = () => revealIn($<HTMLElement>(".clip"));
  // On a phone, a sound chosen opens on its own, the list put away until ‹ Sounds
  // (the owner's mockup, docs/mockups/sound-focus.html); a larger screen shows both.
  // Open on a phone, it is a sheet (ui/shell.ts): the title bar, then the
  // editor, itself a sheet whose body scrolls above its jobs.
  const phone = window.matchMedia(PHONE);
  const fill = () => {
    const on = phone.matches && container.dataset.open !== undefined;
    sheet(container, null, on);
    sheet($<HTMLElement>(".clip"), $<HTMLElement>(".clip-body"), on);
  };
  phone.addEventListener("change", fill);
  const open = (on: boolean) => {
    // Open, it covers the drawer and leaves a strip of the scene above it: the shell frames the scene into that strip.
    if (on) container.dataset.open = container.dataset.covers = document.body.dataset.soundOpen = "";
    else {
      delete container.dataset.open;
      delete container.dataset.covers;
      delete document.body.dataset.soundOpen;
    }
    fill();
  };
  /** Whether the open sound was asked for by itself, not from the list. */
  let direct = false;
  const leave = $<HTMLButtonElement>(".sounds-back");
  leave.append(icon("back"));
  leave.addEventListener("click", () => hooks.leave());
  $<HTMLButtonElement>(".back").addEventListener("click", () => {
    open(false);
    if (direct) {
      direct = false;
      return hooks.leave();
    }
    list.querySelector<HTMLElement>(".chosen .name")?.focus();
  });

  // Preview: on a phone the editor fills the screen, so the scene is seen by
  // playing the sound over it, the editor put away until the sound ends or a
  // touch anywhere brings it back (the owner's choice).
  const previewLayer = document.createElement("div");
  previewLayer.className = "preview-layer";
  previewLayer.hidden = true;
  previewLayer.innerHTML = `<button type="button" class="preview-back">‹ Edit</button>`;
  document.body.append(previewLayer);
  let previewing: string | undefined;
  const endPreview = () => {
    if (previewing === undefined) return;
    const id = previewing;
    previewing = undefined;
    previewLayer.hidden = true;
    delete document.body.dataset.preview;
    player.stop(id);
    show();
    $<HTMLButtonElement>(".preview").focus();
  };
  // Anywhere on the scene, while it previews: back to the editor.
  previewLayer.addEventListener("click", endPreview);
  $<HTMLButtonElement>(".preview").addEventListener("click", () => {
    const record = sounds.find((sound) => sound.id === chosen);
    if (record === undefined) return;
    player.stop(record.id);
    previewing = record.id;
    previewLayer.hidden = false;
    document.body.dataset.preview = "";
    void play(record, 0, () => {
      if (previewing === record.id) endPreview();
    });
  });

  /** Each sound's row, kept from one showing to the next so focus and touches survive (rows are updated, not rebuilt). */
  /** Out of the scene, and still in the library; gives back a way to put it back. */
  const takeOut = (id: string) => {
    player.stop(id);
    return library.takeOut(id);
  };
  const rows = new Map<string, { row: HTMLLIElement; play: HTMLButtonElement; name: HTMLButtonElement; about: HTMLElement; del: HTMLButtonElement; }>();
  const rowOf = (id: string) => {
    let found = rows.get(id);
    if (found !== undefined) return found;
    const button = (className: string) => Object.assign(document.createElement("button"), { type: "button", className });
    const row = document.createElement("li");
    row.dataset.id = id;
    const play = button("play");
    const name = button("name");
    const del = button("delete");
    // Taken out, not deleted: a bin is for what is gone for good, as in Import.
    del.append(icon("x"));
    const about = Object.assign(document.createElement("span"), { className: "about" });
    // Each reads the sound as it is now, not as it was when the row was made.
    const current = () => sounds.find((sound) => sound.id === id);
    play.addEventListener("click", () => {
      const record = current();
      if (record !== undefined) void toggle(record);
    });
    name.addEventListener("click", () => {
      chosen = id;
      open(true);
      show();
      reveal();
    });
    del.addEventListener("click", () => {
      const record = current();
      if (record === undefined) return;
      const back = takeOut(id);
      const [undoButton] = say(`${record.name} taken out of this scene.`, {
        label: "Undo",
        act: () => {
          back();
          say("");
        },
      });
      undoButton!.focus();
    });
    row.append(play, name, del, about);
    found = { row, play, name, about, del };
    rows.set(id, found);
    return found;
  };

  const show = () => {
    kept();
    const moved = watched(list);
    const pad = library.scene();
    const inView = new Set(pad);
    // What is open is one of the scene's: another takes its place once it is taken out.
    if (chosen === undefined || !inView.has(chosen)) chosen = pad.at(-1);
    if (chosen === undefined) open(false);
    $<HTMLElement>(".clip-title").textContent = sounds.find((sound) => sound.id === chosen)?.name ?? "";
    $<HTMLButtonElement>(".sequence").hidden = chosen === undefined;
    $<HTMLButtonElement>(".remake").hidden = sounds.find((sound) => sound.id === chosen)?.made === undefined;
    // Evening out needs a set: two sounds at least in the list.
    evenButton.hidden = evenSet().length < 2;
    for (const id of rows.keys()) if (!sounds.some((sound) => sound.id === id)) {
      rows.get(id)!.row.remove();
      rows.delete(id);
    }
    const labels = labelled();
    // Empty: the ways to fill it.
    $<HTMLElement>(".empty").hidden = inView.size > 0;
    $<HTMLElement>(".example").hidden = sounds.length > 0;
    // Rows in the pad's order, the library's others after, hidden.
    const byOrder = [...pad, ...sounds.map((sound) => sound.id).filter((id) => !inView.has(id))].map((id) => sounds.find((sound) => sound.id === id)!);
    byOrder.forEach((record, i) => {
      const { row, play, name, about, del } = rowOf(record.id);
      row.hidden = !inView.has(record.id);
      const label = labels.get(record.id) ?? record.name;
      row.className = record.id === chosen ? "chosen" : "";
      const on = player.playing(record.id) !== undefined;
      if (play.dataset.on !== String(on)) {
        play.dataset.on = String(on);
        play.replaceChildren(icon(on ? "stop" : "play"));
      }
      play.setAttribute("aria-label", `${on ? "Stop" : "Play"} ${label}`);
      name.textContent = label;
      name.setAttribute("aria-pressed", String(record.id === chosen));
      const levels = (record.levels ?? []).map((lane) => plainName(lane.word));
      // What it gives, not who hears it, nor that nothing does: that is said where the sound is edited (clip-editor.ts).
      const heardMarks = marksIn(record.marks, partOf(record));
      const gives = [...(heardMarks.length > 0 ? [marksSummary(heardMarks)] : []), ...levels.map((level) => `${level} level`)].join(", ");
      // Its summary is a picture of it over time, and in words its length, its gain and what it gives.
      const part = partOf(record);
      // A trimmed sound plays its part: that is its length; the rest, kept, is said too.
      const length = record.part === undefined ? lengthText(record.length) : `${lengthText(part.end - part.start)} of ${lengthText(record.length)}`;
      const gain = gainOf(record);
      const evened = `${gain === 0 ? "" : ` · ${gain > 0 ? "+" : "−"}${Math.abs(gain).toFixed(1)} dB`}${record.dip === undefined ? "" : " · tamed"}`;
      const said = `${length}${evened}${record.made === undefined ? "" : ` · made: ${record.made.kind}`} · ${marksSummary(heardMarks)}${levels.length > 0 ? ` · levels: ${levels.join(", ")}` : ""}${record.auto ? " · auto-marked" : ""}`;
      const drawn = `${record.peaks.length} ${part.start} ${part.end}`;
      if (about.dataset.said !== said || about.dataset.drawn !== drawn) {
        about.dataset.said = said;
        about.dataset.drawn = drawn;
        about.innerHTML = `${summaryStrip(record)}<span class="strip-words"></span><span class="visually-hidden"></span>`;
        about.querySelector(".strip-words")!.textContent = `${length}${evened}${gives === "" ? "" : ` · ${gives}`}`;
        about.querySelector(".visually-hidden")!.textContent = said;
      }
      del.setAttribute("aria-label", `Take ${label} out of this scene`);
      if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
    });
    moved();
    editor.show(sounds.find((sound) => sound.id === chosen));
    const at = chosen === undefined ? -1 : pad.indexOf(chosen);
    order.hidden = pad.length < 2;
    $<HTMLElement>(".order-name").textContent = labels.get(chosen ?? "") ?? "";
    earlier.disabled = at <= 0;
    later.disabled = at === pad.length - 1;
    // Import names sounds, and says which play: drawn again when either changes.
    const names = [...labels].flat().join("\u0001") + (!library.isOpen() ? "" : sounds.filter((sound) => player.playing(sound.id) !== undefined).map((sound) => sound.id).join());
    if (names !== libraryShown) {
      libraryShown = names;
      library.show();
    }
    // A sound may be playing that was chosen again, or the panel shown again: the playhead follows.
    animate();
  };

  /** Each sound's name, numbered where names repeat, worked out again only when the sounds change. */
  // Keyed by the ids and names, not the list itself: the list is changed in place.
  let labels: { of: string; names: Map<string, string> } | undefined;
  const labelled = () => {
    const of = sounds.map((sound) => `${sound.id}\u0000${sound.name}`).join("\u0001");
    if (labels?.of !== of) labels = { of, names: numberedNames(sounds) };
    return labels.names;
  };

  const editor = createClipEditor($<HTMLElement>(".clip"), player, {
    buffer: bufferOf,
    play: (record, from, ended, loop, range, rate) => play(record, from, ended, true, false, loop, range, 1, rate),
    stop: (record) => {
      player.stop(record.id);
      show();
      hooks.changed();
    },
    save,
    say,
    heardBy: hooks.heardBy,
    period: hooks.period,
  });
  // ---- Import (web/ui/sound-library.ts) ------------------------------------

  /** Where what is open was begun, and goes back to once a sound is brought. */
  let begun: Begun | undefined;
  const backToBegun = () => {
    if (begun === undefined) return false;
    begun = undefined;
    library.close();
    hooks.toPlay();
    return true;
  };
  const library = createSoundLibrary({
    own: hooks.own,
    sounds: () => {
      const labels = labelled();
      return sounds.map((sound) => ({ id: sound.id, name: labels.get(sound.id) ?? sound.name }));
    },
    // One of the synthesizer's presets, baked as the synthesizer bakes a shot, kept quietly.
    async bake(preset, tempo) {
      const recipe = PRESETS[preset];
      if (recipe === undefined) return undefined;
      try {
        const buffer = await bake(recipe, shotNotes(recipe), shotLength(recipe) + 0.05, { period: 60 / tempo });
        return await keepMade({ name: preset, buffer, made: { kind: "shot", voice: recipe, preset }, loop: false, quiet: true });
      } catch {
        return undefined;
      }
    },
    hear: (id) => {
      const record = sounds.find((sound) => sound.id === id);
      if (record !== undefined) void toggle(record, false);
    },
    playing: (id) => player.playing(id) !== undefined,
    file: () => {
      // The audio is readied inside the tap, for iOS, before the file is read.
      player.unlock();
      file.click();
    },
    remove: (id) => {
      const record = sounds.find((sound) => sound.id === id);
      if (record !== undefined) void remove(record);
    },
    say,
    opened: (on) => {
      container.toggleAttribute("data-importing", on);
      if (on) return say("");
      // ‹ goes to where it was begun: the pad, which has the scene's sounds; a voice, waiting for what was brought; or the scene's sounds here.
      backToBegun();
    },
    changed: () => {
      show();
      hooks.ownChanged();
    },
  });
  // Audio is readied inside the tap, for iOS: a preset heard may be made first.
  library.view.addEventListener("click", () => player.unlock(), true);
  /** The names Import was last drawn with. */
  let libraryShown = "";
  $<HTMLElement>(".sounds-bar").after(library.view);
  // The chosen sound's place on the pad, over the list.
  const order = Object.assign(document.createElement("div"), { className: "order-tools", hidden: true });
  order.setAttribute("role", "toolbar");
  order.innerHTML = `<span class="order-name"></span><button type="button" aria-label="Earlier on the pad" title="Earlier">↑</button><button type="button" aria-label="Later on the pad" title="Later">↓</button>`;
  const [earlier, later] = order.querySelectorAll("button") as unknown as [HTMLButtonElement, HTMLButtonElement];
  earlier.addEventListener("click", () => chosen !== undefined && library.move(chosen, -1));
  later.addEventListener("click", () => chosen !== undefined && library.move(chosen, 1));
  list.before(order);
  /** The sounds Even out hears together: the scene's. */
  const evenSet = () => {
    const shown = new Set(library.scene());
    return sounds.filter((sound) => shown.has(sound.id));
  };

  // ---- Even out ----------------------------------------------------------

  evenButton.prepend(icon("even"));
  const evenOut = createEvenOut({
    // The sounds the list shows: they are heard together.
    sounds: evenSet,
    label: (id) => labelled().get(id) ?? sounds.find((sound) => sound.id === id)?.name ?? "",
    buffer: bufferOf,
    hear: (sound, ended) => void play(sound, 0, ended, false, false, false),
    stop: (record) => {
      player.stop(record.id);
      show();
      hooks.changed();
    },
    position: (id) => player.playing(id)?.position(),
    apply(changes) {
      const before = new Map(sounds.filter((sound) => changes.has(sound.id)).map((sound) => [sound.id, { gain: gainOf(sound), dip: sound.dip }]));
      const keepAll = (next: ReadonlyMap<string, { gain: number; dip: readonly DipPoint[] | undefined }>) => {
        for (const sound of sounds) {
          const change = next.get(sound.id);
          if (change === undefined) continue;
          // Stopped, so it is heard as it is now when played again.
          player.stop(sound.id);
          const { gain: _gain, dip: _dip, ...rest } = sound;
          save({ ...rest, ...(change.gain === 0 ? {} : { gain: change.gain }), ...(change.dip === undefined ? {} : { dip: change.dip }) });
        }
      };
      keepAll(changes);
      const tamedCount = [...changes.values()].filter((change) => change.dip !== undefined).length;
      say(`Evened out ${changes.size} sound${changes.size === 1 ? "" : "s"}${tamedCount > 0 ? `, ${tamedCount} tamed` : ""}: only how they sound changed.`, {
        label: "Undo",
        act: () => {
          keepAll(before);
          say("Levels put back.");
        },
      });
    },
    closed: () => evenButton.focus(),
  });
  evenButton.addEventListener("click", () => {
    player.unlock();
    evenOut.open();
  });

  // Undo, Redo and ⋯ in the title bar, before Preview (on a phone; the title bar shows only there).
  $<HTMLElement>(".clip-top").insertBefore(editor.titleTools, $<HTMLElement>(".clip-top .preview"));

  /** The playhead moves on its own frames while a sound plays and the panel shows. */
  let animating = false;
  const animate = () => {
    if (animating) return;
    animating = true;
    const tick = () => {
      const record = sounds.find((sound) => sound.id === chosen);
      // Hidden means no boxes: not offsetParent, which is null for the phone's open sound, a fixed sheet.
      if (record === undefined || player.playing(record.id) === undefined || container.getClientRects().length === 0) {
        animating = false;
        editor.drawHead();
        return;
      }
      // Only the playhead moves: the wave and the lanes are not redrawn (50.L3).
      editor.drawHead();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  // ---- Opening the store -----------------------------------------------

  importButton.disabled = true;
  // The page falls back to a store in memory, so this never rejects.
  void opening.then(
    async (opened) => {
      store = opened;
      // Lanes drawn or followed before step 63 are dense: each is simplified to a few points with curves, and kept so.
      sounds = (await store.list()).map((stored) => {
        // Even out's dip, made safe: points in order, no deeper than it may go.
        const { dip: storedDip, ...plain } = stored;
        const dip = checkDip(storedDip);
        const record: SoundRecord = dip === undefined ? plain : { ...plain, dip };
        const levels = record.levels === undefined ? undefined : thinLanes(record.levels);
        // A build-up drawn as a lane before step 215 is an event of its own.
        const built = asBuildUps({ marks: record.marks, levels, length: record.length });
        if (built === undefined && (levels === undefined || levels === record.levels)) return record;
        const thinned = { ...record, levels, ...built };
        void store!.put(thinned).catch(() => undefined);
        return thinned;
      });
      chosen = sounds.at(-1)?.id;
      kept();
      importButton.disabled = false;
      show();
      hooks.changed();
      for (const { id } of sounds) hooks.timed(id);
      await library.ready(opened);
      show();
    },
  );

  // ---- What the page reads -------------------------------------------------

  /**
   * Each voice's follower of its marks, by the voice, and the pass it follows:
   * a looping voice gets a new follower each time round, so its beats fire
   * again and its holds start again.
   */
  const following = new Map<object, { follow: ReturnType<typeof followClip>; pass: number }>();
  /** The marks heard in a part: kept while the marks and the part are the same, so a follower sees the same marks each step. */
  const heard = new WeakMap<readonly Mark[], { start: number; end: number; marks: readonly Mark[] }>();
  const marksHeard = (marks: readonly Mark[], start: number, end: number) => {
    const kept = heard.get(marks);
    if (kept !== undefined && kept.start === start && kept.end === end) return kept.marks;
    const fresh = { start, end, marks: marksIn(marks, { start, end }) };
    heard.set(marks, fresh);
    return fresh.marks;
  };
  /** Two sets of values merged word by word: the larger, or for a direction (−1 to 1) the larger lean. */
  const louder = (a: Record<string, number>, b: Record<string, number>): Record<string, number> => {
    const out = { ...a };
    for (const [word, value] of Object.entries(b)) {
      const was = out[word];
      out[word] = was === undefined || Math.abs(value) > Math.abs(was) ? value : was;
    }
    return out;
  };
  const given = new Map<string, Record<string, number>>();
  const heads = new Map<string, Playhead>();
  /** What each sound's audio is like, worked out as it plays; and all that play told as one, for a scene that listens (`HEARD`). */
  const ears = new WeakMap<AudioBuffer, Ear>();
  const earOf = (buffer: AudioBuffer): Ear => {
    let ear = ears.get(buffer);
    if (ear === undefined) ears.set(buffer, (ear = createEar(monoSamples(buffer, buffer.duration), buffer.sampleRate)));
    return ear;
  };
  const listen = createListener();
  /** What each playing sound's levels gave last, and, once it stops, their ease back to rest from there (50.L5). */
  const lastLevels = new Map<string, Record<string, number>>();
  const easing = new Map<string, { from: Record<string, number>; since: number }>();
  return {
    frame(behind = 0, remembered = false) {
      const out: Sounded[] = [];
      const now = performance.now() / 1000 - behind;
      const alive = new Set<object>();
      const listening = earInputs();
      const { moment } = markWords();
      const sounding: Sounding[] = [];
      heads.clear();
      for (const record of sounds) {
        // Each voice follows its own marks; what they give together is the
        // largest of each word (a direction, the larger lean), as two sounds' are.
        let marked: Record<string, number> | undefined;
        /** The strongest hit of its that lands now, as it is heard. */
        let struck: Sounding | undefined;
        let levels: Record<string, number> = {};
        for (const playing of player.voices(record.id)) {
          alive.add(playing);
          // The part it plays, and only the marks within it: a trimmed sound's others are kept, unheard.
          const { start, end } = playing;
          const length = end - start;
          const marks = marksHeard(record.marks, start, end);
          // Where it was at this step, into its part: `behind` seconds before now, not before it began; round which pass, if it loops.
          const travelled = Math.max(playing.from - start, Math.min(playing.loop ? Infinity : length, playing.travelled()) - behind);
          const pass = playing.loop && length > 0 ? Math.floor(travelled / length) : 0;
          const position = start + travelled - pass * length;
          // The last begun is the one that is followed.
          heads.set(record.id, { at: position, from: playing.from, to: end });
          let followed = following.get(playing);
          const begins = followed === undefined;
          if (followed === undefined) following.set(playing, (followed = { follow: followClip(), pass }));
          let own: Record<string, number> | undefined = {};
          if (pass !== followed.pass) {
            // Round again: what lay between the last step and the end is given first, then the new pass from the start.
            const tail = followed.follow(marks, playing, end, followed.pass === 0 ? playing.from : start) ?? {};
            followed = { follow: followClip(), pass };
            following.set(playing, followed);
            own = louder(tail, followed.follow(marks, playing, position, start) ?? {});
          } else own = followed.follow(marks, playing, position, pass === 0 ? playing.from : start);
          if (own === undefined) continue;
          if (listening.length > 0 || (remembered && (own[moment] ?? 0) > 0)) {
            // One with no hits marked in it lands as it starts; each play of it as loud as it is played, so an echo is less each time.
            const played = Math.min(1, playing.strength);
            const heard = heardBent(earOf(playing.buffer).at(position), player.bent);
            const one = { ...heard, lands: played * (own[moment] ?? (begins ? 1 : 0)), loud: played * heard.loud };
            sounding.push(one);
            if (one.lands > (struck?.lands ?? 0)) struck = one;
          }
          // A build-up is a level, and so is where a drag is: stopped partway, it eases back to rest as the lanes do.
          for (const word of Object.keys(own).filter((name) => ["level", "direction"].includes(wordOf(name)?.shape ?? ""))) {
            levels = louder(levels, { [word]: own[word]! });
            delete own[word];
          }
          marked = louder(marked ?? {}, own);
          levels = louder(levels, levelInputs(record.levels ?? [], position));
        }
        if (marked === undefined) {
          // Just stopped: its levels ease back to rest rather than snap; its marks stop at once.
          const last = lastLevels.get(record.id);
          lastLevels.delete(record.id);
          if (last !== undefined && Object.keys(last).length > 0) easing.set(record.id, { from: last, since: now });
          given.delete(record.id);
          continue;
        }
        easing.delete(record.id);
        // Its levels: the value under each playhead.
        lastLevels.set(record.id, levels);
        const values = { ...marked, ...levels };
        given.set(record.id, values);
        out.push({ given: ownInputs(record.id, values), ...(struck === undefined ? {} : { sound: { of: record.id, loud: struck.loud, high: struck.high, rough: struck.rough } }) });
      }
      if (listening.length > 0) {
        const { lands, heard } = listen(sounding);
        out.push({ given: Object.fromEntries(listening.map(([input, what]) => [input, what === "lands" ? lands : heard[what]])) });
      }
      // A voice that has ended is forgotten.
      for (const playing of following.keys()) if (!alive.has(playing)) following.delete(playing);
      for (const [id, ease] of easing) {
        const values = sounds.some((sound) => sound.id === id) ? easedLevels(ease.from, now - ease.since) : undefined;
        if (values === undefined) {
          easing.delete(id);
          given.delete(id);
          continue;
        }
        given.set(id, values);
        out.push({ given: ownInputs(id, values) });
      }
      return out;
    },
    // Easing counts: the page keeps stepping until the levels are at rest.
    active: () => easing.size > 0 || sounds.some((record) => player.playing(record.id) !== undefined),
    list: () => {
      const labels = labelled();
      return sounds.map((record) => ({ id: record.id, name: labels.get(record.id) ?? record.name, words: wordsOf(record), playing: player.playing(record.id) !== undefined, loop: record.loop ?? false }));
    },
    value: (id, word) => given.get(id)?.[word] ?? 0,
    playing: (id) => player.playing(id) !== undefined,
    // Played from elsewhere (the device chain, the pad): the panel's chosen sound stays.
    toggle(id) {
      const record = sounds.find((sound) => sound.id === id);
      if (record !== undefined) void toggle(record, false);
    },
    restart(id, strength = 1) {
      const record = sounds.find((sound) => sound.id === id);
      if (record === undefined) return;
      if (record.loop && player.playing(id) !== undefined) {
        player.stop(id);
        show();
        hooks.changed();
      } else void play(record, 0, undefined, false, true, record.loop ?? false, undefined, strength);
    },
    slices(id) {
      const record = sounds.find((sound) => sound.id === id);
      return record === undefined ? [] : slicesOf(record.marks, partOf(record));
    },
    waveOf(id) {
      const record = sounds.find((sound) => sound.id === id);
      return record === undefined ? undefined : { peaks: record.peaks, length: record.length };
    },
    playSlice(id, n, strength = 1, echo = 0) {
      const record = sounds.find((sound) => sound.id === id);
      const slice = record === undefined ? undefined : slicesOf(record.marks, partOf(record))[n];
      if (record !== undefined && slice !== undefined) void play(record, slice.start, undefined, false, true, false, slice, strength, 1, echo > 0 ? echoColour(echo) : undefined);
    },
    hit(id, strength = 1, echo = 0) {
      const record = sounds.find((sound) => sound.id === id);
      if (record !== undefined) void play(record, 0, undefined, false, true, false, undefined, strength, 1, echo > 0 ? echoColour(echo) : undefined);
    },
    voice(id) {
      const record = sounds.find((sound) => sound.id === id);
      if (record === undefined) return undefined;
      return {
        key: record,
        load: async () => ({
          buffer: heardOf(await voicedOf(record), record.dip),
          part: partOf(record),
          gain: amplitude(gainOf(record)),
          ...(keptParts(record) === undefined ? {} : { parts: keptParts(record)! }),
        }),
      };
    },
    parts(id) {
      const record = sounds.find((sound) => sound.id === id);
      return record === undefined ? undefined : keptParts(record);
    },
    timing(id) {
      const record = sounds.find((sound) => sound.id === id);
      return record === undefined ? undefined : timingFor(record);
    },
    heads: () => heads,
    mark: markParts,
    stop(id) {
      player.stop(id);
      show();
      hooks.changed();
    },
    fadeOut(seconds, id) {
      const fading = sounds.filter((record) => (id === undefined || record.id === id) && player.playing(record.id) !== undefined);
      if (fading.length === 0) return;
      for (const record of fading) player.stop(record.id, seconds);
      show();
      hooks.changed();
    },
    scene: () => library.scene(),
    takeOut,
    bring(by, from) {
      begun = from;
      if (by === "import") return library.open();
      player.unlock();
      synth.open("shot");
    },
    manage(id) {
      begun = undefined;
      library.close();
      direct = id !== undefined;
      $<HTMLElement>(".back").setAttribute("aria-label", direct ? "Back to the voice" : "Back to Sounds");
      $<HTMLElement>(".back-word").textContent = direct ? " Voice" : " Sounds";
      if (id !== undefined) chosen = id;
      open(id !== undefined);
      show();
      if (id !== undefined) reveal();
    },
    played() {
      begun = undefined;
      library.close();
    },
  };
}

/**
 * What a sound gives, and the same again on inputs only it gives
 * (`soundInput`, web/ui/links.ts), so a link from the tray can hear this
 * sound alone (docs/mockups/links.html, 6). Broadcast as the rest are: only
 * an entity with such a link listens.
 */
function ownInputs(id: string, values: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = { ...values };
  for (const [word, value] of Object.entries(values)) out[soundInput(id, word)] = value;
  return out;
}
