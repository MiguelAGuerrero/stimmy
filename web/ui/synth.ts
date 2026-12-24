// The synthesizer's editor (docs/synth-plan.md, mockup docs/mockups/synth.html):
// one editor, two kinds. A shot is one sound: a starting note and one to
// three layers, picked by tabs, each shaped by a few knobs in four groups
// (Tone with its filter and sweep, Pitch, Unison, Shape); started from a preset, the dice, or a mutation
// of what is there. A phrase is notes on a step grid in a scale, at the
// project's tempo, played by a voice: a preset, or the shot beside it. Under
// the grid, a strength lane: how hard each step's notes are, which is both how
// loud they sound and how strongly their marks move the scene.
//
// Keep bakes it offline into a clip, marked from its notes, and hands it to
// the Sounds panel with its recipe, so it can be opened again and kept again.
//
// Left without Keep, what is being made is there when it is opened again
// (ui/drafts.ts); each change is a step back; the browser's back closes it
// (ui/sheet-back.ts).
//
// It fills the screen on a phone and stands at the right on a larger one, a
// sheet by the sheet contract (ui/shell.ts).

import { bake, clampRecipe, dice, envelopeAt, GROUPS, hertz, keyName, KNOBS, knobPosition, noteName, knobValue, layerHold, longestRelease, MAX_LAYERS, mutate, FILTERS, FX_GROUPS, PRESET_FAMILIES, PRESETS, effects, effectsTail, LONGEST_TAIL, stopEffects, type Effects, type FxKnob, shotLength, shotNotes, voice, WAVES, type FilterType, type Layer, type LayerKnob, type Recipe, type Wave } from "../audio/synth.ts";
import { BAR_CHOICES, midiOf, newPhrase, noteAt, phraseBars, phraseLength, phraseNotes, placeNote, ROWS, SCALES, setStrength, stepSeconds, stepsOf, stretchNote, withBars, GATE, type Bars, type Made, type Note, type Phrase, type Scale } from "../sources/phrase.ts";
import { icon, iconMarkup } from "./icons.ts";
import { sheet } from "./shell.ts";
import { draftBox } from "./drafts.ts";
import { backCloses } from "./sheet-back.ts";
import { masterOf } from "../audio/master.ts";

/** Steps shown at once: half a bar, so cells are big enough for a finger. */
export const PAGE = 8;
/** The voice option that plays the phrase with the shot beside it. */
const SHOT_VOICE = "shot";

/** What it makes: a sequence is made in an editor of its own (ui/sequencer.ts). */
export type SynthKind = Exclude<Made["kind"], "sequence">;

export interface SynthHooks {
  /** The live audio, readied: call inside a touch. */
  audio(): AudioContext;
  /** The project's beat, in seconds. */
  period(): number;
  /** Keep a baked sound, in place of `replace` if given. Resolves true once kept. */
  keep(sound: { name: string; buffer: AudioBuffer; made: Made; loop: boolean; replace?: string }): Promise<boolean>;
  /** The editor closed: focus goes back to the list. */
  closed(): void;
}

export interface Synth {
  /** Open on a new sound of `kind`, or on a made sound to change it. */
  open(kind: SynthKind, from?: { made: Made; id: string; name: string }): void;
  close(): void;
  isOpen(): boolean;
}

/** Steps back held at most, as in the sequence editor. */
const MOST_UNDO = 80;

const WAVE_LABELS: Record<Wave, string> = { sine: "Sine", triangle: "Tri", square: "Square", sawtooth: "Saw", noise: "Noise" };
/** Each filter's name, and what its cutoff knob is called with it: brightness for a low-pass, where the band sits for a band-pass. */
const FILTER_LABELS: Record<FilterType, { name: string; cutoff: string }> = {
  lowpass: { name: "Low-pass", cutoff: "Bright" },
  highpass: { name: "High-pass", cutoff: "Cutoff" },
  bandpass: { name: "Band", cutoff: "Centre" },
};

/** A path of the clip's loudness (the louder side, in stereo), mirrored about the middle, in a 100 × 40 box. */
function wavePath(buffer: AudioBuffer, count = 200): string {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const length = buffer.length;
  const size = Math.max(1, Math.floor(length / count));
  const peaks: number[] = [];
  let loudest = 1e-6;
  for (let i = 0; i < count; i++) {
    let top = 0;
    for (const data of channels) for (let j = i * size; j < Math.min(length, (i + 1) * size); j++) top = Math.max(top, Math.abs(data[j]!));
    peaks.push(top);
    loudest = Math.max(loudest, top);
  }
  const x = (i: number) => ((i / (count - 1)) * 100).toFixed(2);
  const upper = peaks.map((p, i) => `${x(i)} ${(20 - (p / loudest) * 18).toFixed(2)}`);
  const lower = peaks.map((p, i) => `${x(i)} ${(20 + (p / loudest) * 18).toFixed(2)}`).reverse();
  return `M${upper.join(" L")} L${lower.join(" L")} Z`;
}

/** Each live context's output: the master bus and its limiter (audio/master.ts), so chords auditioned do not clip. */
const outputOf = masterOf;

export function createSynth(hooks: SynthHooks): Synth {
  const root = document.createElement("section");
  root.className = "synth";
  root.hidden = true;
  root.setAttribute("aria-label", "Make a sound");
  root.innerHTML = `
    <div class="synth-top">
      <button type="button" class="back">‹ Back</button>
      <span class="synth-title"></span>
      <button type="button" class="undo icon-button" aria-label="Undo" title="Undo">${iconMarkup("undo")}</button>
      <button type="button" class="redo icon-button" aria-label="Redo" title="Redo">${iconMarkup("redo")}</button>
      <button type="button" class="play icon-button" aria-label="Play"></button>
      <button type="button" class="keep">Keep</button>
    </div>
    <div class="synth-body">
      <div class="seg kind" role="radiogroup" aria-label="Kind">
        <button type="button" role="radio" data-kind="shot">✦ Shot</button>
        <button type="button" role="radio" data-kind="phrase">♪ Phrase</button>
      </div>
      <div class="shot-part">
        <button type="button" class="pad" aria-label="Play">${iconMarkup("play")}</button>
        <div class="synth-wave"><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path class="shot-wave"/></svg><span class="len shot-len"></span></div>
        <h4>Start from</h4>
        <div class="presets"></div>
        <div class="chips"><button type="button" class="chip act dice">⚄ Dice</button><button type="button" class="chip act mutate">≈ Mutate</button></div>
        <div class="knobs" data-group="sound"></div>
        <h4>Layers</h4>
        <div class="synth-line layer-line"><div class="seg small layers grow" role="radiogroup" aria-label="Layer"></div>
          <button type="button" class="icon-button add-layer" aria-label="Add a layer">+</button><button type="button" class="icon-button remove-layer" aria-label="Remove this layer">−</button></div>
        <h4>Tone</h4>
        <div class="seg small waves" role="radiogroup" aria-label="Wave"></div>
        <div class="seg small filters" role="radiogroup" aria-label="Filter"></div>
        <div class="knobs" data-group="tone"></div>
        <h4>Pitch</h4>
        <div class="knobs" data-group="pitch"></div>
        <h4 class="unison-head">Unison</h4>
        <div class="knobs" data-group="unison"></div>
        <h4>Shape <span class="aside shape-len"></span></h4>
        <svg class="env" viewBox="0 0 300 72" preserveAspectRatio="none" aria-hidden="true"><path class="env-others"/><path class="env-fill"/><path class="env-line"/></svg>
        <div class="knobs" data-group="shape"></div>
      </div>
      <div class="phrase-part">
        <div class="synth-line"><label>Voice <select class="voice"></select></label><span class="grow"></span><span class="tempo"></span></div>
        <div class="synth-line"><label>Scale <select class="scale"></select></label><select class="key" aria-label="Key"></select></div>
        <div class="synth-line"><span>Bars</span><div class="seg small bars" role="radiogroup" aria-label="Bars"></div><span class="grow"></span>
          <button type="button" class="icon-button octave-down" aria-label="Octave down">−</button><span class="octave"></span><button type="button" class="icon-button octave-up" aria-label="Octave up">+</button></div>
        <div class="synth-line pages"><button type="button" class="icon-button page-back" aria-label="Earlier steps">‹</button><span class="page"></span><button type="button" class="icon-button page-on" aria-label="Later steps">›</button><span class="grow"></span><button type="button" class="chip act clear">Clear</button></div>
        <div class="step-grid">
          <div class="names"></div>
          <div class="cells" role="grid" aria-label="Notes: tap to place, drag right to hold, tap a note to remove it"></div>
          <span class="lane-label">Strength</span>
          <div class="strengths" aria-label="Strength of each step's notes: drag up or down"></div>
        </div>
        <div class="synth-wave"><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path class="phrase-wave"/></svg><span class="len phrase-len"></span></div>
      </div>
      <div class="fx-part">
        <p class="fx-label">Effects</p>
        <h4>Chorus</h4>
        <div class="knobs" data-group="chorus"></div>
        <h4>Delay</h4>
        <div class="knobs" data-group="delay"></div>
        <h4>Reverb</h4>
        <div class="knobs" data-group="reverb"></div>
      </div>
    </div>
    <form class="synth-keep" hidden>
      <h4>Keep as a sound</h4>
      <label class="keep-name"><span>Name</span><input class="name" required maxlength="60" autocomplete="off"></label>
      <label class="keep-check loop-check"><input type="checkbox" class="loop"><span>Loop when played</span></label>
      <div class="keep-actions"><button type="button" class="cancel">Cancel</button><button type="submit" class="add">Add to Sounds</button></div>
    </form>`;
  document.body.append(root);
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  sheet(root, $<HTMLElement>(".synth-body"));
  const playButton = $<HTMLButtonElement>(".play");

  let kind: SynthKind = "shot";
  let shot: Recipe = PRESETS.Chime!;
  let presetName: string | undefined = "Chime";
  /** The layer the knobs show, from 0. */
  let layer = 0;
  const current = (): Layer => shot.layers[layer]!;
  /** The shot with the shown layer changed. */
  const withCurrent = (change: Partial<Layer>): Recipe => ({ ...shot, layers: shot.layers.map((l, i) => (i === layer ? { ...l, ...change } : l)) });
  let phrase: Phrase = newPhrase();
  let page = 0;
  /** The made sound being changed, if any: Keep replaces it. */
  let editing: { id: string; name: string } | undefined;

  // ---- Undo, and the draft --------------------------------------------------

  interface Now { readonly kind: SynthKind; readonly shot: Recipe; readonly presetName?: string | undefined; readonly layer: number; readonly phrase: Phrase }
  const now = (): Now => ({ kind, shot, presetName, layer, phrase });
  let past: Now[] = [];
  let future: Now[] = [];
  /** What is being made as of its last whole change: a slider's drag, or a note's, is one. */
  let settled = now();
  const undoButton = $<HTMLButtonElement>(".undo");
  const redoButton = $<HTMLButtonElement>(".redo");
  const settle = () => {
    // Another kind or layer looked at is no change.
    if (shot !== settled.shot || phrase !== settled.phrase) {
      past.push(settled);
      if (past.length > MOST_UNDO) past.shift();
      future = [];
    }
    settled = now();
    undoButton.disabled = past.length === 0;
    redoButton.disabled = future.length === 0;
  };
  /** Show `it`, as it was: no change of its own. */
  const put = (it: Now) => {
    const other = it.kind !== kind;
    ({ kind, shot, presetName, layer, phrase } = { presetName: undefined, ...it });
    settled = now();
    if (other) setKind(kind);
    else if (kind === "shot") syncShot();
    else phraseChanged();
  };
  const step = (from: Now[], to: Now[]) => {
    const it = from.pop();
    if (it === undefined) return;
    to.push(now());
    put(it);
    if (kind === "shot") playShot();
  };
  undoButton.addEventListener("click", () => step(past, future));
  redoButton.addEventListener("click", () => step(future, past));
  /** Whose draft it is: the made sound's being changed, or the new one's. */
  const draftOf = () => editing?.id ?? "new";
  const saveDraft = () => {
    if (!root.hidden && (past.length > 0 || future.length > 0)) drafts.keep(draftOf(), now());
  };
  const drafts = draftBox<Now>("stimmy.soundDrafts", saveDraft);

  // ---- The shot ------------------------------------------------------------

  const knobs: (() => void)[] = [];
  /** A slider row for a knob: `read` and `write` reach the value it shows. */
  const knobRow = (knob: LayerKnob | FxKnob | "note", container: HTMLElement, read: () => number, write: (value: number) => void) => {
    const row = document.createElement("label");
    row.className = "knob";
    row.dataset.knob = knob;
    row.innerHTML = `<span>${KNOBS[knob].label}</span><input type="range" min="0" max="1000"><output></output>`;
    const input = row.querySelector("input")!;
    const output = row.querySelector("output")!;
    input.addEventListener("input", () => {
      write(knobValue(knob, +input.value / 1000));
      if (kind === "shot") presetName = undefined;
      output.textContent = KNOBS[knob].show(read());
      if (kind === "shot") shotChanged();
      else phraseChanged(true);
    });
    input.addEventListener("change", () => {
      settle();
      if (kind === "shot") playShot();
    });
    knobs.push(() => {
      input.value = String(Math.round(knobPosition(knob, read()) * 1000));
      output.textContent = KNOBS[knob].show(read());
    });
    container.append(row);
  };
  knobRow("note", $<HTMLElement>('.knobs[data-group="sound"]'), () => shot.note, (note) => (shot = { ...shot, note }));
  for (const [group, keys] of Object.entries(GROUPS)) {
    for (const knob of keys) knobRow(knob, $<HTMLElement>(`.knobs[data-group="${group}"]`), () => current()[knob], (value) => (shot = withCurrent({ [knob]: value })));
  }
  // The effects are the sound's in view: the shot, or the voice playing the phrase (and the shot too, when it is the shot that plays it).
  const fxOf = (): Effects => (kind === "shot" ? shot : phrase.voice).fx;
  const setFx = (change: Partial<Effects>) => {
    if (kind === "shot" || phrase.voiceName === SHOT_VOICE) shot = { ...shot, fx: { ...shot.fx, ...change } };
    if (kind === "phrase") phrase = { ...phrase, voice: { ...phrase.voice, fx: { ...phrase.voice.fx, ...change } } };
  };
  for (const [group, keys] of Object.entries(FX_GROUPS)) {
    for (const knob of keys) knobRow(knob, $<HTMLElement>(`.knobs[data-group="${group}"]`), () => fxOf()[knob], (value) => setFx({ [knob]: value }));
  }
  /** An effect that is off shows only its Mix. */
  const showFx = () => {
    const fx = fxOf();
    for (const knob of ["delayTime", "delayFeedback"] as const) root.querySelector<HTMLElement>(`[data-knob="${knob}"]`)!.hidden = fx.delayMix <= 0;
    root.querySelector<HTMLElement>('[data-knob="reverbSize"]')!.hidden = fx.reverbMix <= 0;
    root.querySelector<HTMLElement>('[data-knob="chorusDepth"]')!.hidden = fx.chorusMix <= 0;
  };
  const layerTabs = $<HTMLElement>(".layers");
  const drawLayerTabs = () => {
    layerTabs.innerHTML = "";
    shot.layers.forEach((l, i) => {
      const button = Object.assign(document.createElement("button"), { type: "button", textContent: `${i + 1} · ${WAVE_LABELS[l.wave]}` });
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String(i === layer));
      button.addEventListener("click", () => {
        layer = i;
        syncShot();
      });
      layerTabs.append(button);
    });
    $<HTMLButtonElement>(".add-layer").disabled = shot.layers.length >= MAX_LAYERS;
    $<HTMLButtonElement>(".remove-layer").disabled = shot.layers.length <= 1;
  };
  // A new layer starts as a copy of the one shown, an octave up and quieter, so it is heard at once and blends.
  $<HTMLButtonElement>(".add-layer").addEventListener("click", () => {
    if (shot.layers.length >= MAX_LAYERS) return;
    const from = current();
    const added: Layer = { ...from, offset: Math.min(KNOBS.offset.max, from.offset + 12), level: Math.round(from.level * 50) / 100 };
    shot = { ...shot, layers: [...shot.layers, added] };
    layer = shot.layers.length - 1;
    presetName = undefined;
    syncShot();
    playShot();
  });
  $<HTMLButtonElement>(".remove-layer").addEventListener("click", () => {
    if (shot.layers.length <= 1) return;
    shot = { ...shot, layers: shot.layers.filter((_, i) => i !== layer) };
    layer = Math.min(layer, shot.layers.length - 1);
    presetName = undefined;
    syncShot();
    playShot();
  });
  for (const wave of WAVES) {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: WAVE_LABELS[wave] });
    button.setAttribute("role", "radio");
    button.dataset.wave = wave;
    button.addEventListener("click", () => {
      shot = withCurrent({ wave });
      presetName = undefined;
      syncShot();
      playShot();
    });
    $<HTMLElement>(".waves").append(button);
  }
  for (const filter of FILTERS) {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: FILTER_LABELS[filter].name });
    button.setAttribute("role", "radio");
    button.dataset.filter = filter;
    button.addEventListener("click", () => {
      shot = withCurrent({ filter });
      presetName = undefined;
      syncShot();
      playShot();
    });
    $<HTMLElement>(".filters").append(button);
  }
  for (const [family, presets] of Object.entries(PRESET_FAMILIES)) {
    const chips = Object.assign(document.createElement("div"), { className: "chips" });
    chips.append(Object.assign(document.createElement("span"), { className: "family", textContent: family }));
    for (const name of Object.keys(presets)) {
      const button = Object.assign(document.createElement("button"), { type: "button", className: "chip", textContent: name });
      button.dataset.preset = name;
      button.addEventListener("click", () => {
        shot = PRESETS[name]!;
        presetName = name;
        layer = 0;
        syncShot();
        playShot();
      });
      chips.append(button);
    }
    $<HTMLElement>(".presets").append(chips);
  }
  $<HTMLButtonElement>(".dice").addEventListener("click", () => {
    shot = dice(Math.random);
    presetName = undefined;
    layer = 0;
    syncShot();
    playShot();
  });
  $<HTMLButtonElement>(".mutate").addEventListener("click", () => {
    shot = mutate(shot, Math.random);
    presetName = undefined;
    syncShot();
    playShot();
  });

  /** The live effects, made again only when they change, so a phrase's echoes ring on between its notes. */
  let liveFx: { key: string; ctx: AudioContext; input: AudioNode } | undefined;
  /** Where to sound `r` live: into its effects, then the limiter. */
  const live = (r: Recipe) => {
    const ctx = hooks.audio();
    const period = hooks.period();
    const key = JSON.stringify([r.fx, period]);
    if (liveFx === undefined || liveFx.key !== key || liveFx.ctx !== ctx) {
      // The chain replaced rings out, then its oscillators (the chorus's sway) stop.
      if (liveFx !== undefined) stopEffects(liveFx.input, liveFx.ctx.currentTime + LONGEST_TAIL);
      liveFx = { key, ctx, input: effects(ctx, outputOf(ctx), r.fx, period) };
    }
    return { ctx, out: liveFx.input };
  };
  const playShot = () => {
    const { ctx, out } = live(shot);
    const [note] = shotNotes(shot);
    voice(ctx, out, shot, { ...note!, at: ctx.currentTime + 0.01 });
  };
  const pad = $<HTMLButtonElement>(".pad");
  // On touch-down, not on lifting: a pad is played like one.
  pad.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    playShot();
    pad.classList.add("hit");
    window.setTimeout(() => pad.classList.remove("hit"), 120);
  });
  pad.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      playShot();
    }
  });

  /** Bake the clip a little after the last change, to draw what Keep would keep. */
  const later = (draw: () => Promise<void>) => {
    let timer = 0;
    return () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void draw().catch(() => undefined), 150);
    };
  };
  const drawShotWave = later(async () => {
    const period = hooks.period();
    const buffer = await bake(shot, shotNotes(shot), shotLength(shot) + 0.05, { period });
    $<SVGPathElement>(".shot-wave").setAttribute("d", wavePath(buffer));
    $<HTMLElement>(".shot-len").textContent = `${(shotLength(shot) + effectsTail(shot.fx, period)).toFixed(2)} s`;
  });
  /** An envelope's line over `total` seconds, a shot's: each layer let go after its own attack, decay and hold. */
  const envelopeLine = (l: Layer, total: number) => {
    const points: string[] = [];
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * total;
      points.push(`${((t / total) * 300).toFixed(1)} ${(70 - envelopeAt(l, t, layerHold(l)) * 66).toFixed(1)}`);
    }
    return `M${points.join(" L")}`;
  };
  const shotChanged = () => {
    const total = shotLength(shot);
    const l = current();
    const line = envelopeLine(l, total);
    $<SVGPathElement>(".env-line").setAttribute("d", line);
    $<SVGPathElement>(".env-fill").setAttribute("d", `${line} L300 70 L0 70 Z`);
    // The other layers faintly behind, on the same time, so lengths compare at a glance.
    $<SVGPathElement>(".env-others").setAttribute("d", shot.layers.filter((_, i) => i !== layer).map((other) => envelopeLine(other, total)).join(" "));
    $<HTMLElement>(".shape-len").textContent = KNOBS.hold.show(total);
    root.querySelectorAll<HTMLElement>("[data-preset]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.preset === presetName)));
    // Noise has no pitch: its slide moves the filter, and it has no offset or unison.
    const noise = l.wave === "noise";
    for (const knob of ["offset", "fine", "voices"] as const) root.querySelector<HTMLElement>(`[data-knob="${knob}"]`)!.hidden = noise;
    for (const knob of ["spread", "width"] as const) root.querySelector<HTMLElement>(`[data-knob="${knob}"]`)!.hidden = noise || l.voices <= 1;
    $<HTMLElement>(".unison-head").hidden = noise;
    root.querySelector<HTMLElement>('[data-knob="sweepTime"]')!.hidden = Math.abs(l.sweep) < 0.05;
    for (const knob of ["slideTime", "snap"] as const) root.querySelector<HTMLElement>(`[data-knob="${knob}"]`)!.hidden = l.slide === 0;
    root.querySelector<HTMLElement>('[data-knob="bright"] span')!.textContent = FILTER_LABELS[l.filter].cutoff;
    root.querySelector<HTMLElement>('[data-knob="note"]')!.hidden = shot.layers.every((other) => other.wave === "noise");
    drawLayerTabs();
    showFx();
    if (phrase.voiceName === SHOT_VOICE) {
      phrase = { ...phrase, voice: shot };
      drawPhraseWave();
    }
    title();
    drawShotWave();
  };
  const syncShot = () => {
    layer = Math.min(layer, shot.layers.length - 1);
    for (const set of knobs) set();
    root.querySelectorAll<HTMLElement>("[data-wave]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.wave === current().wave)));
    root.querySelectorAll<HTMLElement>("[data-filter]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.filter === current().filter)));
    shotChanged();
    settle();
  };

  // ---- The phrase ----------------------------------------------------------

  const select = (selector: string, options: readonly (readonly [string, string])[], on: (value: string) => void) => {
    const element = $<HTMLSelectElement>(selector);
    element.innerHTML = "";
    for (const [value, label] of options) element.append(new Option(label, value));
    element.addEventListener("change", () => on(element.value));
    return element;
  };
  const voiceSelect = select(".voice", [[SHOT_VOICE, "My shot"], ...Object.keys(PRESETS).map((name) => [name, name] as const)], (value) => {
    phrase = { ...phrase, voiceName: value, voice: value === SHOT_VOICE ? shot : PRESETS[value]! };
    phraseChanged();
  });
  const scaleSelect = select(".scale", Object.keys(SCALES).map((name) => [name, name] as const), (value) => {
    phrase = { ...phrase, scale: value as Scale };
    phraseChanged();
  });
  const keySelect = select(".key", Array.from({ length: 12 }, (_, i) => [String(i), keyName(i)] as const), (value) => {
    phrase = { ...phrase, key: +value };
    phraseChanged();
  });
  for (const bars of BAR_CHOICES) {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: String(bars) });
    button.setAttribute("role", "radio");
    button.dataset.bars = String(bars);
    button.addEventListener("click", () => {
      phrase = withBars(phrase, bars as Bars);
      page = Math.min(page, pages() - 1);
      phraseChanged();
    });
    $<HTMLElement>(".bars").append(button);
  }
  $<HTMLButtonElement>(".octave-down").addEventListener("click", () => {
    phrase = { ...phrase, octave: Math.max(1, phrase.octave - 1) };
    phraseChanged();
  });
  $<HTMLButtonElement>(".octave-up").addEventListener("click", () => {
    phrase = { ...phrase, octave: Math.min(7, phrase.octave + 1) };
    phraseChanged();
  });
  $<HTMLButtonElement>(".clear").addEventListener("click", () => {
    phrase = { ...phrase, notes: [] };
    phraseChanged();
  });
  const pages = () => stepsOf(phrase) / PAGE;
  $<HTMLButtonElement>(".page-back").addEventListener("click", () => {
    page = Math.max(0, page - 1);
    drawGrid();
  });
  $<HTMLButtonElement>(".page-on").addEventListener("click", () => {
    page = Math.min(pages() - 1, page + 1);
    drawGrid();
  });

  const cells = $<HTMLElement>(".cells");
  const strengths = $<HTMLElement>(".strengths");
  const head = document.createElement("div");
  head.className = "playhead";
  head.hidden = true;
  const drawGrid = () => {
    const scale = SCALES[phrase.scale];
    const root_ = (row: number) => row % scale.length === 0;
    $<HTMLElement>(".names").innerHTML = Array.from({ length: ROWS }, (_, i) => ROWS - 1 - i)
      .map((row) => `<span class="${root_(row) ? "root" : ""}">${noteName(midiOf(phrase, row))}</span>`)
      .join("");
    const from = page * PAGE;
    const to = from + PAGE;
    let html = "";
    for (let i = 0; i < ROWS; i++) html += `<div class="band${root_(ROWS - 1 - i) ? " root" : ""}" style="top:${(i / ROWS) * 100}%"></div>`;
    for (let c = 0; c < PAGE; c++) html += `<div class="col${(from + c) % 4 === 0 ? " beat" : ""}" style="left:${(c / PAGE) * 100}%"><span>${from + c + 1}</span></div>`;
    for (const note of phrase.notes) {
      if (note.step >= to || note.step + note.length <= from) continue;
      const start = Math.max(note.step, from);
      const end = Math.min(note.step + note.length, to);
      html += `<div class="note${note.step + note.length > to ? " cut" : ""}${note.step < from ? " cont" : ""}" style="left:${((start - from) / PAGE) * 100}%;width:${((end - start) / PAGE) * 100}%;top:${((ROWS - 1 - note.row) / ROWS) * 100}%;--s:${0.35 + 0.65 * note.strength}"></div>`;
    }
    cells.innerHTML = html;
    cells.append(head);
    // The strength lane: each step's strongest note starting there.
    let lane = "";
    for (let c = 0; c < PAGE; c++) {
      const starting = phrase.notes.filter((note) => note.step === from + c);
      const strength = starting.reduce((most, note) => Math.max(most, note.strength), 0);
      lane += `<div class="strength" style="left:${(c / PAGE) * 100}%">${starting.length > 0 ? `<i style="height:${strength * 100}%"></i>` : ""}</div>`;
    }
    strengths.innerHTML = lane;
    $<HTMLElement>(".page").textContent = `Bar ${Math.floor(from / 16) + 1} · steps ${from + 1}–${to}`;
    $<HTMLButtonElement>(".page-back").disabled = page === 0;
    $<HTMLButtonElement>(".page-on").disabled = page >= pages() - 1;
  };

  const cellOf = (event: PointerEvent) => {
    const box = cells.getBoundingClientRect();
    const column = Math.min(PAGE - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * PAGE)));
    const row = ROWS - 1 - Math.min(ROWS - 1, Math.max(0, Math.floor(((event.clientY - box.top) / box.height) * ROWS)));
    return { step: page * PAGE + column, row };
  };
  let drag: { note: Note; from: number; moved: boolean; made: boolean } | undefined;
  const sound = (row: number, strength: number) => {
    const { ctx, out } = live(phrase.voice);
    voice(ctx, out, phrase.voice, { at: ctx.currentTime + 0.01, frequency: hertz(midiOf(phrase, row)), hold: stepSeconds(hooks.period()) * 2 * GATE, strength });
  };
  cells.addEventListener("pointerdown", (event) => {
    if (event.button > 0) return;
    cells.setPointerCapture(event.pointerId);
    const { step, row } = cellOf(event);
    const hit = noteAt(phrase.notes, step, row);
    if (hit !== undefined) drag = { note: hit, from: step, moved: false, made: false };
    else {
      const notes = placeNote(phrase.notes, step, row);
      const note = notes.at(-1)!;
      phrase = { ...phrase, notes };
      drag = { note, from: step, moved: false, made: true };
      sound(row, note.strength);
      drawGrid();
    }
  });
  cells.addEventListener("pointermove", (event) => {
    if (drag === undefined) return;
    const { step } = cellOf(event);
    if (step !== drag.from) drag.moved = true;
    if (!drag.moved) return;
    const notes = stretchNote(phrase.notes, drag.note, Math.max(step, drag.note.step), stepsOf(phrase));
    drag.note = notes.find((note) => note.step === drag!.note.step && note.row === drag!.note.row)!;
    phrase = { ...phrase, notes };
    drawGrid();
  });
  const endDrag = () => {
    if (drag === undefined) return;
    if (!drag.made && !drag.moved) phrase = { ...phrase, notes: phrase.notes.filter((note) => note !== drag!.note) };
    drag = undefined;
    phraseChanged();
  };
  cells.addEventListener("pointerup", endDrag);
  cells.addEventListener("pointercancel", endDrag);

  let lane: number | undefined;
  const strengthAt = (event: PointerEvent) => {
    const box = strengths.getBoundingClientRect();
    const column = Math.min(PAGE - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * PAGE)));
    return { step: page * PAGE + column, strength: Math.round(Math.min(1, Math.max(0.05, 1 - (event.clientY - box.top) / box.height)) * 20) / 20 };
  };
  strengths.addEventListener("pointerdown", (event) => {
    strengths.setPointerCapture(event.pointerId);
    lane = event.pointerId;
    const { step, strength } = strengthAt(event);
    phrase = { ...phrase, notes: setStrength(phrase.notes, step, strength) };
    drawGrid();
  });
  strengths.addEventListener("pointermove", (event) => {
    if (lane !== event.pointerId) return;
    const { step, strength } = strengthAt(event);
    phrase = { ...phrase, notes: setStrength(phrase.notes, step, strength) };
    drawGrid();
  });
  const endLane = () => {
    if (lane === undefined) return;
    lane = undefined;
    phraseChanged();
  };
  strengths.addEventListener("pointerup", endLane);
  strengths.addEventListener("pointercancel", endLane);

  const drawPhraseWave = later(async () => {
    const period = hooks.period();
    const buffer = await bake(phrase.voice, phraseNotes(phrase, period), phraseLength(phrase, period), { period });
    $<SVGPathElement>(".phrase-wave").setAttribute("d", wavePath(buffer, 260));
    $<HTMLElement>(".phrase-len").textContent = `${phraseBars(phrase, period).toFixed(1)} s + ${(longestRelease(phrase.voice) + effectsTail(phrase.voice.fx, period)).toFixed(1)} s tail`;
  });
  /** `moving`: a slider is still being dragged. */
  const phraseChanged = (moving = false) => {
    for (const set of knobs) set();
    showFx();
    voiceSelect.value = phrase.voiceName;
    scaleSelect.value = phrase.scale;
    keySelect.value = String(phrase.key);
    $<HTMLElement>(".octave").textContent = `oct ${phrase.octave}`;
    root.querySelectorAll<HTMLElement>("[data-bars]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.bars! === phrase.bars)));
    $<HTMLElement>(".tempo").textContent = `♩ ${Math.round(60 / hooks.period())}`;
    title();
    drawGrid();
    drawPhraseWave();
    if (!moving) settle();
  };

  // ---- Playing: the shot once, the phrase round and round ------------------

  let playing: { timer: number; next: number; at: number; queue: { at: number; step: number }[]; frame: number } | undefined;
  const stop = () => {
    if (playing === undefined) return;
    window.clearInterval(playing.timer);
    cancelAnimationFrame(playing.frame);
    playing = undefined;
    head.hidden = true;
    showPlay();
  };
  const showPlay = () => {
    playButton.replaceChildren(icon(playing === undefined ? "play" : "stop"));
    playButton.setAttribute("aria-label", playing === undefined ? "Play" : "Stop");
    playButton.setAttribute("aria-pressed", String(playing !== undefined));
  };
  const tick = () => {
    if (playing === undefined) return;
    const { ctx, out } = live(phrase.voice);
    // The tempo is read each time, so a change in the top bar is heard at once.
    const step = stepSeconds(hooks.period());
    const steps = stepsOf(phrase);
    while (playing.at < ctx.currentTime + 0.12) {
      for (const note of phrase.notes) {
        if (note.step === playing.next) voice(ctx, out, phrase.voice, { at: playing.at, frequency: hertz(midiOf(phrase, note.row)), hold: note.length * step * GATE, strength: note.strength });
      }
      playing.queue.push({ at: playing.at, step: playing.next });
      playing.next = (playing.next + 1) % steps;
      playing.at += step;
    }
  };
  const follow = () => {
    if (playing === undefined) return;
    const now = hooks.audio().currentTime;
    while (playing.queue.length > 1 && playing.queue[1]!.at <= now) playing.queue.shift();
    const current = playing.queue[0];
    if (current !== undefined && current.at <= now) {
      const column = current.step - page * PAGE;
      head.hidden = column < 0 || column >= PAGE;
      head.style.left = `${(column / PAGE) * 100}%`;
    }
    playing.frame = requestAnimationFrame(follow);
  };
  playButton.addEventListener("click", () => {
    if (kind === "shot") return playShot();
    if (playing !== undefined) return stop();
    const { ctx } = live(phrase.voice);
    playing = { timer: 0, next: 0, at: ctx.currentTime + 0.05, queue: [], frame: 0 };
    tick();
    playing.timer = window.setInterval(tick, 25);
    playing.frame = requestAnimationFrame(follow);
    showPlay();
  });

  // ---- Kind, title, opening and closing ------------------------------------

  const title = () => {
    const name = editing?.name ?? (kind === "shot" ? presetName ?? "My shot" : "Phrase");
    $<HTMLElement>(".synth-title").innerHTML = `<b></b> <small></small>`;
    $<HTMLElement>(".synth-title b").textContent = name;
    $<HTMLElement>(".synth-title small").textContent = kind === "shot" ? "shot" : `phrase · ${phrase.voiceName === SHOT_VOICE ? "my shot" : phrase.voiceName}`;
  };
  const setKind = (next: SynthKind) => {
    stop();
    kind = next;
    root.dataset.kind = next;
    root.querySelectorAll<HTMLElement>("[data-kind]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.kind === next)));
    if (next === "shot") syncShot();
    else phraseChanged();
    showPlay();
  };
  root.querySelectorAll<HTMLElement>("[data-kind]").forEach((b) => b.addEventListener("click", () => setKind(b.dataset.kind as SynthKind)));

  // Keep: a small form over the foot, then bake and hand over.
  const form = $<HTMLFormElement>(".synth-keep");
  const nameInput = $<HTMLInputElement>(".name");
  const loopInput = $<HTMLInputElement>(".loop");
  $<HTMLButtonElement>(".keep").addEventListener("click", () => {
    stop();
    nameInput.value = editing?.name ?? (kind === "shot" ? (presetName ?? "shot").toLowerCase() : `${phrase.voiceName === SHOT_VOICE ? "shot" : phrase.voiceName.toLowerCase()} phrase`);
    $<HTMLElement>(".loop-check").hidden = kind !== "phrase";
    form.hidden = false;
    nameInput.focus();
    nameInput.select();
  });
  $<HTMLButtonElement>(".cancel").addEventListener("click", () => {
    form.hidden = true;
    $<HTMLButtonElement>(".keep").focus();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      const add = $<HTMLButtonElement>(".add");
      add.disabled = true;
      add.textContent = "Baking…";
      try {
        const period = hooks.period();
        const loop = kind === "phrase" && loopInput.checked;
        const buffer = kind === "shot" ? await bake(shot, shotNotes(shot), shotLength(shot) + 0.05, { period }) : await bake(phrase.voice, phraseNotes(phrase, period), phraseLength(phrase, period, loop), { period, loop });
        const made: Made = kind === "shot" ? { kind, voice: shot, ...(presetName === undefined ? {} : { preset: presetName }) } : { kind, phrase };
        const kept = await hooks.keep({ name: nameInput.value.trim() || "made", buffer, made, loop, ...(editing === undefined ? {} : { replace: editing.id }) });
        if (kept) {
          drafts.forget(draftOf());
          past = [];
          future = [];
          close();
        }
      } finally {
        add.disabled = false;
        add.textContent = "Add to Sounds";
      }
    })();
  });

  const close = () => {
    if (root.hidden) return;
    settle();
    saveDraft();
    stop();
    if (liveFx !== undefined) stopEffects(liveFx.input, liveFx.ctx.currentTime + LONGEST_TAIL);
    liveFx = undefined;
    form.hidden = true;
    root.hidden = true;
    delete document.body.dataset.synthOpen;
    hooks.closed();
    back.closed();
  };
  const back = backCloses(close);
  $<HTMLButtonElement>(".back").addEventListener("click", close);
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!form.hidden) form.hidden = true;
    else close();
  });

  return {
    open(next, from) {
      editing = from === undefined ? undefined : { id: from.id, name: from.name };
      // A recipe read back from storage is made safe first.
      if (from?.made.kind === "shot") {
        shot = clampRecipe(from.made.voice);
        layer = 0;
        presetName = from.made.preset;
      } else if (from?.made.kind === "phrase") {
        phrase = { ...from.made.phrase, voice: clampRecipe(from.made.phrase.voice) };
        if (phrase.voiceName === SHOT_VOICE) shot = phrase.voice;
      } else if (next === "phrase") phrase = newPhrase(phrase.voiceName === SHOT_VOICE ? "Pluck" : phrase.voiceName);
      page = 0;
      past = [];
      future = [];
      kind = next;
      settled = now();
      // Left before it was kept, it is as it was left; a made sound's own is a step back.
      const draft = drafts.of(draftOf());
      if (draft !== undefined) {
        if (editing !== undefined) past.push(settled);
        kind = draft.kind === "phrase" ? "phrase" : "shot";
        shot = clampRecipe(draft.shot);
        layer = 0;
        presetName = draft.presetName;
        phrase = { ...draft.phrase, voice: clampRecipe(draft.phrase.voice) };
        settled = now();
      }
      form.hidden = true;
      root.hidden = false;
      document.body.dataset.synthOpen = "";
      setKind(kind);
      $<HTMLButtonElement>(`[data-kind="${kind}"]`).focus();
      back.opened();
    },
    close,
    isOpen: () => !root.hidden,
  };
}
