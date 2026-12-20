// Time markers: reference lines a person puts at times in a sound, in its
// seconds, to see where things fall and to snap to. A sound keeps them in
// order. Pure.

/** Within this many seconds, a marker is the one at a time: adding there again takes it away. */
export const NEAR = 0.02;

/** The markers with one at `at` added, or the one there taken away; kept within the sound, in order. */
export function toggleMarker(markers: readonly number[], at: number, length: number, near = NEAR): number[] {
  const t = Math.round(Math.min(length, Math.max(0, at)) * 1000) / 1000;
  const there = markers.findIndex((m) => Math.abs(m - t) <= near);
  if (there >= 0) return markers.filter((_, i) => i !== there);
  return [...markers, t].sort((a, b) => a - b);
}

/** `t` snapped to the nearest marker within `within` seconds, or as it is. */
export function snapTo(markers: readonly number[], t: number, within: number): number {
  let best = t;
  let gap = within;
  for (const m of markers) {
    const d = Math.abs(m - t);
    if (d <= gap) {
      gap = d;
      best = m;
    }
  }
  return best;
}
