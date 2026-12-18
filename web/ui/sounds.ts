// The Sounds panel: import a sound, keep it on this device, play it, and see
// the marks the wand gave it (docs/interaction-plan.md, slice 2).
//
//   the list      one row per sound: ▶ or ■, its name and length, what its
//                 marks say, and delete (with Undo for a few seconds)
//   the wave      the chosen sound: its waveform, notes as bands, hits as
//                 lines, and the playhead while it plays
//
// Marks are not edited here yet (slice 3), and a sound does not yet drive the
// circle (slice 4): it plays.

import type { SoundRecord, SoundStore } from "../audio/store.ts";
import { monoSamples, peaksOf, type Player } from "../audio/player.ts";
import { windUpSamples, wavFile, EXAMPLE_RATE } from "../audio/example.ts";
import { suggestMarks, volumeCurve } from "../sources/analyse.ts";
import { isSpan, type Mark } from "../sources/clip.ts";
import { plainName, SHAPE_COLOURS, SHAPE_GLYPHS, wordOf } from "../vocabulary.ts";

/** The largest file taken, and the most of a sound used. */
const LARGEST = 10 * 1024 * 1024;
const LONGEST = 60;
/** How long a deleted sound can be brought back. */
const UNDO_FOR = 6000;

const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const lengthText = (seconds: number) => (seconds < 10 ? `${seconds.toFixed(1)} s` : minutes(seconds));

/** What a sound's marks say, in people's words: "1 hold (note), 1 beat (hit)". */
export function marksSummary(marks: readonly Mark[]): string {
  const counts = new Map<string, number>();
  for (const mark of marks) counts.set(mark.word, (counts.get(mark.word) ?? 0) + 1);
  if (counts.size === 0) return "no marks";
  return [...counts].map(([word, count]) => `${count} ${count === 1 ? plainName(word) : plainName(word).replace(/^([^ ]+)/, "$1s")}`).join(", ");
}

export function attachSounds(container: HTMLElement, opening: Promise<SoundStore>, player: Player): void {
  container.innerHTML = `
    <div class="sounds-bar">
      <button type="button" class="import">Import a sound</button>
      <input type="file" accept="audio/*" hidden>
      <p class="status" role="status"></p>
    </div>
    <p class="kept" hidden>Kept for this visit only: this browser may clear them.</p>
    <div class="empty" hidden>
      <p>Sounds can move the circle. Import one, or try the wind-up.</p>
      <button type="button" class="example">Try the wind-up</button>
    </div>
    <ul class="sound-list"></ul>
    <canvas class="wave" hidden aria-label="The chosen sound's waveform and marks"></canvas>
    <p class="legend" hidden></p>`;
  const $ = <T extends Element>(selector: string) => container.querySelector<T>(selector)!;
  const importButton = $<HTMLButtonElement>(".import");
  const file = $<HTMLInputElement>("input[type=file]");
  const status = $<HTMLElement>(".status");
  const list = $<HTMLUListElement>(".sound-list");
  const wave = $<HTMLCanvasElement>(".wave");
  const legend = $<HTMLElement>(".legend");

  let store: SoundStore | undefined;
  let sounds: SoundRecord[] = [];
  let chosen: string | undefined;
  /** Decoded sounds, so a second play starts at once. */
  const buffers = new Map<string, Promise<AudioBuffer>>();
  let removed: { record: SoundRecord; timer: number } | undefined;

  const say = (text: string, ...actions: { label: string; act: () => void }[]) => {
    status.replaceChildren(text);
    for (const { label, act } of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", act);
      status.append(" ", button);
    }
  };

  const bufferOf = (record: SoundRecord) => {
    let buffer = buffers.get(record.id);
    if (buffer === undefined) {
      buffer = player.decode(record.bytes);
      buffers.set(record.id, buffer);
    }
    return buffer;
  };

  // ---- Importing --------------------------------------------------------

  const keep = async (bytes: Blob, name: string, marks?: Mark[]) => {
    if (bytes.size > LARGEST) {
      say(`${name} is over 10 MB. Try a shorter sound.`);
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
    const samples = monoSamples(buffer, length);
    const record: SoundRecord = {
      id: crypto.randomUUID(),
      name,
      bytes,
      length,
      peaks: peaksOf(samples),
      // The wand marks it, so it does something at once; the marks can be changed.
      marks: marks ?? suggestMarks(volumeCurve(samples, buffer.sampleRate)),
      auto: marks === undefined,
      target: "circle",
      added: Date.now(),
    };
    buffers.set(record.id, Promise.resolve(buffer));
    await store!.put(record);
    sounds.push(record);
    chosen = record.id;
    say(`${name} kept${record.auto ? ", marked by the wand" : ""}.`);
    show();
  };

  importButton.addEventListener("click", () => file.click());
  file.addEventListener("change", () => {
    const picked = file.files?.[0];
    file.value = "";
    if (picked) void keep(picked, picked.name.replace(/\.[^.]+$/, ""));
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
    if (dropped) void keep(dropped, dropped.name.replace(/\.[^.]+$/, ""));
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

  const toggle = async (record: SoundRecord) => {
    if (player.playing(record.id)) {
      player.stop(record.id);
      show();
      return;
    }
    chosen = record.id;
    try {
      player.play(record.id, await bufferOf(record), record.length, () => show());
    } catch {
      buffers.delete(record.id);
      say(`Couldn't play ${record.name}.`);
    }
    show();
    animate();
  };

  const remove = async (record: SoundRecord) => {
    player.stop(record.id);
    if (removed !== undefined) window.clearTimeout(removed.timer);
    await store!.remove(record.id);
    sounds = sounds.filter((sound) => sound !== record);
    if (chosen === record.id) chosen = sounds.at(-1)?.id;
    removed = { record, timer: window.setTimeout(() => {
      buffers.delete(record.id);
      removed = undefined;
      say("");
    }, UNDO_FOR) };
    say(`${record.name} deleted.`, {
      label: "Undo",
      act: async () => {
        if (removed?.record !== record) return;
        window.clearTimeout(removed.timer);
        removed = undefined;
        await store!.put(record);
        sounds = [...sounds, record].sort((a, b) => a.added - b.added);
        chosen = record.id;
        say(`${record.name} is back.`);
        show();
      },
    });
    show();
  };

  // ---- Showing ----------------------------------------------------------

  /** The note that sounds may be cleared, once there are sounds to lose. */
  const kept = () => ($<HTMLElement>(".kept").hidden = store === undefined || store.persistent() || sounds.length === 0);

  const show = () => {
    kept();
    $<HTMLElement>(".empty").hidden = sounds.length > 0;
    list.replaceChildren(
      ...sounds.map((record) => {
        const row = document.createElement("li");
        row.className = record.id === chosen ? "chosen" : "";
        const on = player.playing(record.id) !== undefined;
        const play = document.createElement("button");
        play.type = "button";
        play.className = "play";
        play.textContent = on ? "■" : "▶";
        play.setAttribute("aria-label", `${on ? "Stop" : "Play"} ${record.name}`);
        play.addEventListener("click", () => void toggle(record));
        const name = document.createElement("button");
        name.type = "button";
        name.className = "name";
        name.textContent = record.name;
        name.setAttribute("aria-pressed", String(record.id === chosen));
        name.addEventListener("click", () => {
          chosen = record.id;
          show();
        });
        const about = document.createElement("span");
        about.className = "about";
        about.textContent = `${lengthText(record.length)} · ${marksSummary(record.marks)}${record.auto ? " · auto-marked" : ""}`;
        const del = document.createElement("button");
        del.type = "button";
        del.className = "delete";
        del.textContent = "✕";
        del.setAttribute("aria-label", `Delete ${record.name}`);
        del.addEventListener("click", () => void remove(record));
        row.append(play, name, del, about);
        return row;
      }),
    );
    const record = sounds.find((sound) => sound.id === chosen);
    wave.hidden = legend.hidden = record === undefined;
    if (record !== undefined) {
      const words = [...new Set(record.marks.map((mark) => mark.word))];
      legend.replaceChildren(
        ...words.map((word) => {
          const shape = wordOf(word)?.shape;
          const span = document.createElement("span");
          span.style.color = shape ? SHAPE_COLOURS[shape] : "";
          span.textContent = `${shape ? SHAPE_GLYPHS[shape] : "·"} ${plainName(word)}`;
          return span;
        }),
      );
    }
    draw();
  };

  /** The chosen sound's waveform, its marks, and its playhead. */
  const draw = () => {
    const record = sounds.find((sound) => sound.id === chosen);
    if (record === undefined || wave.hidden) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = wave.clientWidth;
    const height = wave.clientHeight;
    if (width === 0) return;
    if (wave.width !== Math.round(width * ratio) || wave.height !== Math.round(height * ratio)) {
      wave.width = Math.round(width * ratio);
      wave.height = Math.round(height * ratio);
    }
    const g = wave.getContext("2d")!;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    const x = (seconds: number) => (seconds / record.length) * width;
    // Spans as bands behind the wave, one lane per word, so notes of different words do not hide each other.
    const spanWords = [...new Set(record.marks.filter(isSpan).map((mark) => mark.word))];
    for (const mark of record.marks) {
      if (!isSpan(mark)) continue;
      const lane = spanWords.indexOf(mark.word);
      const top = (lane * height) / spanWords.length;
      g.fillStyle = SHAPE_COLOURS.span + "40";
      g.fillRect(x(mark.start), top, x(mark.end) - x(mark.start), height / spanWords.length);
      g.fillStyle = SHAPE_COLOURS.span;
      g.fillRect(x(mark.end) - 1, top, 2, height / spanWords.length);
    }
    g.fillStyle = "#9aa3d6";
    const middle = height / 2;
    const bar = width / record.peaks.length;
    record.peaks.forEach((peak, i) => {
      const h = Math.max(1, peak * (height / 2 - 4));
      g.fillRect(i * bar, middle - h, Math.max(1, bar - 0.5), h * 2);
    });
    g.fillStyle = SHAPE_COLOURS.moment;
    for (const mark of record.marks) {
      if (isSpan(mark)) continue;
      g.fillRect(x(mark.at) - 1, 0, 2, height);
      g.beginPath();
      g.moveTo(x(mark.at) - 5, 0);
      g.lineTo(x(mark.at) + 5, 0);
      g.lineTo(x(mark.at), 7);
      g.fill();
    }
    const playing = player.playing(record.id);
    if (playing !== undefined) {
      g.fillStyle = "#fff";
      g.fillRect(x(playing.position()) - 1, 0, 2, height);
    }
  };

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
  new ResizeObserver(() => draw()).observe(wave);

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
    },
    () => say("Sounds can't be kept in this browser."),
  );
}
