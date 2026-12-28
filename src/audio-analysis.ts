// All intervals below are in audio milliseconds, after applying songOffset.
type Samples = Pick<
  AudioBuffer,
  "length" | "sampleRate" | "numberOfChannels" | "getChannelData"
>;
function stereo(buffer: Samples) {
  return Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) =>
    buffer.getChannelData(i),
  );
}

// Keep the time scale fixed when the editor window includes silent padding.
export function windowPeaks(
  buffer: Samples,
  from: number,
  to: number,
  count: number,
) {
  const channels = stereo(buffer);
  const sample = (i: number) =>
    Math.max(
      0,
      Math.min(
        buffer.length,
        Math.round(
          ((from + ((to - from) * i) / count) * buffer.sampleRate) / 1000,
        ),
      ),
    );
  let start = sample(0);
  return Array.from({ length: count }, (_, i) => {
    const end = sample(i + 1);
    let peak = 0;
    for (const channel of channels)
      for (let j = start; j < end; j++)
        peak = Math.max(peak, Math.abs(channel[j]));
    start = end;
    return peak;
  });
}

// Measure attacks in 5 ms frames. A short-term energy rise captures kicks;
// first differences also pick up quieter, higher-frequency attacks.
export function estimateTempo(buffer: Samples, from: number, to: number) {
  const channels = stereo(buffer);
  const start = Math.max(0, from),
    end = Math.min(to, (buffer.length * 1000) / buffer.sampleRate);
  const size = Math.floor((end - start) / 5);
  if (size < 800) return;
  const attacks = new Float64Array(size);
  const levels = new Float64Array(size);
  let maximum = 0;
  for (let i = 0; i < size; i++) {
    const a = Math.round(((start + i * 5) * buffer.sampleRate) / 1000);
    const b = Math.round(((start + i * 5 + 5) * buffer.sampleRate) / 1000);
    let energy = 0;
    for (const channel of channels) {
      for (let j = a; j < b; j++) {
        const x = channel[j],
          d = x - (channel[j - 1] ?? x);
        energy += x * x + 4 * d * d;
      }
    }
    const level = Math.sqrt(energy / ((b - a) * channels.length));
    levels[i] = level;
    if (i >= 6)
      attacks[i] = Math.max(
        0,
        (level +
          levels[i - 1] +
          levels[i - 2] -
          levels[i - 4] -
          levels[i - 5] -
          levels[i - 6]) /
          3,
      );
    maximum = Math.max(maximum, attacks[i]);
  }
  if (maximum < 0.0001) return;
  // Smooth across adjacent frames to tolerate small deviations from the beat.
  const pulse = attacks.map((x) => Math.sqrt(Math.max(0, x - maximum * 0.04)));
  const signal = pulse.map(
    (x, i) => 2 * x + (pulse[i - 1] ?? 0) + (pulse[i + 1] ?? 0),
  );
  const mean = signal.reduce((sum, x) => sum + x, 0) / size;
  for (let i = 0; i < size; i++) signal[i] -= mean;
  const power = signal.reduce((sum, x) => sum + x * x, 0);
  const correlation = (lag: number) => {
    let sum = 0;
    for (let i = lag; i < size; i++) sum += signal[i] * signal[i - lag];
    return sum / power;
  };
  // Score repeating patterns across several beats as well as adjacent beats.
  const correlations = new Map<number, number>();
  function value(lag: number) {
    if (!correlations.has(lag)) correlations.set(lag, correlation(lag));
    return correlations.get(lag)!;
  }
  let best = 0,
    bpm = 0;
  for (let candidate = 60; candidate <= 200; candidate++) {
    const period = 12000 / candidate;
    let score = 0;
    for (let beat = 1; beat <= 6; beat++) {
      const delay = period * beat,
        lo = Math.floor(delay),
        frac = delay - lo;
      score +=
        ((1 - frac) * value(lo) + frac * value(lo + 1)) / Math.sqrt(beat);
    }
    if (score > best) {
      best = score;
      bpm = candidate;
    }
  }
  return best > 0.42 ? bpm : undefined;
}
