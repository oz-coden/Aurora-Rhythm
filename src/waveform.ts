import { waveformPeaks } from "@simpludify/web";

export function waveform(buffer: AudioBuffer) {
  const count = Math.max(
    1,
    Math.min(1800, Math.floor((buffer.duration * 1000) / 30)),
  );
  const peaks = waveformPeaks(buffer, count);
  const max = Math.max(0.001, ...peaks);
  return Array.from(peaks, (peak) => Math.sqrt(peak / max));
}

// Several source bins may share a bar on narrow screens.
export function barPeak(peaks: number[], index: number, count: number) {
  const end = Math.floor(((index + 1) * peaks.length) / count);
  let peak = 0;
  for (let i = Math.floor((index * peaks.length) / count); i < end; i++)
    peak = Math.max(peak, peaks[i]);
  return peak;
}

// Keep the editor's milliseconds per pixel constant, including silent padding.
// Read the complete columns in one pass and clip only the two edge columns.
export function windowPeaks(
  buffer: AudioBuffer,
  from: number,
  to: number,
  count: number,
) {
  const peaks = Array<number>(count).fill(0);
  const end = (buffer.length * 1000) / buffer.sampleRate;
  if (!count || to <= from || to <= 0 || from >= end) return peaks;
  const step = (to - from) / count;
  const first = Math.max(0, Math.ceil(-from / step));
  const last = Math.min(count, Math.floor((end - from) / step));
  const read = (i: number, j: number) => {
    const a = Math.max(0, from + step * i);
    const b = Math.min(end, from + step * j);
    if (b <= a) return;
    const bins = waveformPeaks(buffer, j - i, {
      offset: a / 1000,
      duration: (b - a) / 1000,
    });
    bins.forEach((value, k) => (peaks[i + k] = value));
  };
  if (step * buffer.sampleRate < 1000) {
    // With fewer samples than pixels, the SDK omits empty bins.
    for (let i = 0; i < count; i++) read(i, i + 1);
  } else {
    if (first > 0) read(first - 1, first);
    if (last > first) read(first, last);
    if (last < count && last >= first) read(last, last + 1);
  }
  return peaks;
}
