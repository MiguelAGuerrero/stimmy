// The example sound: a wind-up made in code, so the Sounds panel can be tried
// without a file or a licence. Pure: the same samples every time.
//
//   0 to 1.2 s    a ratchet winding: clicks coming faster, over a rising hum
//   1.2 s         the spring: a bright twang falling in pitch
//   after         its ring dying away, to 2 s

export const EXAMPLE_RATE = 22050;
export const EXAMPLE_LENGTH = 2;

/** The wind-up's samples, from -1 to 1. */
export function windUpSamples(rate = EXAMPLE_RATE): Float32Array {
  const out = new Float32Array(Math.round(EXAMPLE_LENGTH * rate));
  // A fixed sequence of noise, for the clicks' grit.
  let seed = 1;
  const noise = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 1073741824 - 1);
  // The clicks: each 1/(6 + 14 t) s after the last, so they speed up.
  const clicks: number[] = [];
  for (let t = 0.02; t < 1.18; t += 1 / (6 + 14 * t)) clicks.push(t);
  let hum = 0;
  let twang = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    let v = 0;
    if (t < 1.2) {
      // The hum rises from 90 to 240 Hz and from quiet to fuller.
      hum += (2 * Math.PI * (90 + 125 * t)) / rate;
      v += 0.12 * (0.3 + t / 1.2) * Math.sin(hum);
      for (const c of clicks) {
        const d = t - c;
        if (d >= 0 && d < 0.012) v += (0.35 + 0.35 * (c / 1.2)) * noise() * Math.exp(-d * 400);
      }
    } else {
      // The twang falls from 900 to 300 Hz, its ring dying away.
      const d = t - 1.2;
      twang += (2 * Math.PI * (300 + 600 * Math.exp(-d * 8))) / rate;
      v += 0.9 * Math.exp(-d * 5) * Math.sin(twang) + (d < 0.01 ? 0.6 * noise() * (1 - d / 0.01) : 0);
    }
    out[i] = Math.max(-1, Math.min(1, v));
  }
  return out;
}

/** `samples` as a 16-bit WAV file: one channel, or several (one array each). */
export function wavFile(samples: Float32Array | readonly Float32Array[], rate: number): Uint8Array<ArrayBuffer> {
  // One channel, or several interleaved (a stereo bake from the synthesizer).
  const channels = Array.isArray(samples) ? (samples as readonly Float32Array[]) : [samples as Float32Array];
  const count = channels[0]!.length;
  const block = channels.length * 2;
  const bytes = new Uint8Array(44 + count * block);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + count * block, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels.length, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * block, true);
  view.setUint16(32, block, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, count * block, true);
  for (let i = 0; i < count; i++) {
    channels.forEach((data, c) => view.setInt16(44 + i * block + c * 2, Math.round(Math.max(-1, Math.min(1, data[i]!)) * 32767), true));
  }
  return bytes;
}
