// The transport, in the top bar: after Unity's Play, Pause and Step, and a
// DAW's transport, tempo and CPU meter (docs/editor-plan.md).
//
//   pause and play   pause stops the scene's time: nothing steps and the hand
//                    is not read, so a touch waits until play. Drawing goes on
//   step             while paused, one engine step (a 120th of a second)
//   clock            the scene's time
//   tempo            the metronome's tempo, in beats a minute, and what it
//                    drives; editing it sets the scene's beat. On a phone a
//                    button, its controls under it (tempo-control.ts)
//   meter            the time between frames and the time spent stepping
//
// It only shows and reports; the page owns the scene and its sources.

/** The length of one step taken by the Step button: one engine step (web/stepper.ts). */
import { el } from "./dom.ts";
import { icon } from "./icons.ts";
import { tempoControl } from "./tempo-control.ts";
export { STEP } from "../stepper.ts";

export interface TransportHooks {
  /** The metronome's period, in seconds, and whether it is on and where. */
  readonly tempo: () => { period: number; on: boolean };
  readonly setPeriod: (period: number) => void;
  /** Called when play or pause changes, and for each step asked for. */
  readonly changed: () => void;
}

export interface Transport {
  readonly paused: boolean;
  /** Steps asked for while paused and not yet taken; taking one lowers it. */
  takeStep(): boolean;
  setPaused(paused: boolean): void;
  /** Show the clock and meter. Cheap to call every frame: the page is written a few times a second at most. */
  update(time: number, frame: { between: number; step: number }, force?: boolean): void;
  /** Show the tempo again, after the metronome changed. */
  showTempo(): void;
}

const pad = (n: number, width: number) => String(n).padStart(width, "0");

/** The scene's time as minutes, seconds and tenths. */
export function clock(seconds: number): string {
  const tenths = Math.floor(seconds * 10);
  return `${Math.floor(tenths / 600)}:${pad(Math.floor(tenths / 10) % 60, 2)}.${tenths % 10}`;
}

export function attachTransport(bar: HTMLElement, meter: HTMLElement, hooks: TransportHooks): Transport {
  const play = bar.querySelector<HTMLButtonElement>("[data-transport=play]")!;
  const step = bar.querySelector<HTMLButtonElement>("[data-transport=step]")!;
  const time = bar.querySelector<HTMLElement>("[data-transport=clock]")!;
  const bpm = bar.querySelector<HTMLInputElement>("[data-transport=bpm]")!;
  const drives = bar.querySelector<HTMLElement>("[data-transport=drives]")!;
  let paused = false;
  let steps = 0;
  let shownAt = -Infinity;

  // One pattern: a toggle with a fixed name, pressed while paused. Only its glyph changes.
  play.setAttribute("aria-label", "Pause");
  play.title = "Pause the scene";
  const show = () => {
    play.replaceChildren(icon(paused ? "resume" : "pause"));
    play.setAttribute("aria-pressed", String(paused));
    step.disabled = !paused;
    // On a phone the bar has a step to make room for (index.html).
    bar.toggleAttribute("data-paused", paused);
  };
  const setPaused = (next: boolean) => {
    paused = next;
    steps = 0;
    show();
    hooks.changed();
  };
  play.addEventListener("click", () => setPaused(!paused));
  step.addEventListener("click", () => {
    if (!paused) return;
    steps++;
    hooks.changed();
  });
  bpm.addEventListener("change", () => {
    const beats = bpm.valueAsNumber;
    if (Number.isFinite(beats) && beats > 0) hooks.setPeriod(60 / beats);
    // Rejected or clamped, the field shows the tempo the metronome has, focused or not.
    showTempo(true);
  });
  const button = bar.querySelector<HTMLButtonElement>("[data-transport=tempo]")!;
  const control = tempoControl({ bpm: () => 60 / hooks.tempo().period, set: (beats) => {
    hooks.setPeriod(60 / beats);
    showTempo(true);
  } });
  const drop = el("div", "tempo-drop", control.element);
  drop.hidden = true;
  drop.setAttribute("role", "dialog");
  drop.setAttribute("aria-label", "Tempo");
  document.body.append(drop);
  const open = (on: boolean) => {
    drop.hidden = !on;
    button.setAttribute("aria-expanded", String(on));
  };
  button.addEventListener("click", () => open(drop.hidden !== false));
  // A press anywhere else puts it away, and does what it does.
  addEventListener("pointerdown", (event) => {
    if (!drop.hidden && !event.composedPath().some((it) => it === drop || it === button)) open(false);
  }, true);
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || drop.hidden) return;
    open(false);
    button.focus();
  });
  /** `force`: write the field even while it has the focus. */
  const showTempo = (force = false) => {
    const { period, on } = hooks.tempo();
    if (force || document.activeElement !== bpm) bpm.value = String(Math.round(60 / period));
    button.lastElementChild!.textContent = String(Math.round(60 / period));
    button.setAttribute("aria-label", `Tempo: ${Math.round(60 / period)} beats a minute`);
    control.show();
    drives.textContent = on ? "metronome on" : "metronome off";
  };
  show();
  showTempo();

  return {
    get paused() {
      return paused;
    },
    takeStep() {
      if (steps === 0) return false;
      steps--;
      return true;
    },
    setPaused,
    update(seconds, frame, force = false) {
      const now = performance.now();
      if (!force && now - shownAt < 250) return;
      shownAt = now;
      time.textContent = clock(seconds);
      meter.textContent = `${frame.between.toFixed(1)} ms · step ${frame.step.toFixed(2)} ms`;
    },
    showTempo: () => showTempo(),
  };
}
