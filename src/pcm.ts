// Copy only the requested practice slice. A lower PCM sample rate stretches
// playback. Preserve the exact source-to-chart ratio after integer rounding.
export function practicePcm(
  buffer: AudioBuffer,
  from: number,
  until: number,
  rate: number,
) {
  const hz = buffer.sampleRate;
  const first = Math.max(0, Math.round((from * hz) / 1000));
  const limit = Math.min(buffer.length, Math.ceil((until * hz) / 1000));
  if (first >= limit) throw Error("empty slice");
  const sampleRate = Math.round(hz * rate);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => {
    const data = buffer.getChannelData(i).slice(first, limit);
    for (let j = 0; j < data.length; j++)
      data[j] = Math.min(1, Math.max(-1, data[j]));
    return data;
  });
  return {
    source: { sampleRate, channels },
    rate: sampleRate / hz,
    offset: (first * 1000) / hz,
  };
}
