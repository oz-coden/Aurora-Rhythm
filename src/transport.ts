import { songTime } from "./audio-clock.ts";
import { maxDuration } from "./chart.ts";
export function waveform(buffer: AudioBuffer, lengthMs: number) {
  const channel = buffer.getChannelData(0);
  const len = Math.min(
    channel.length,
    Math.floor((lengthMs * buffer.sampleRate) / 1000),
  );
  const count = Math.max(1, Math.min(1800, Math.floor(lengthMs / 30)));
  const bars = Array.from({ length: count }, (_, i) => {
    let peak = 0;
    const end = Math.floor(((i + 1) * len) / count);
    for (let j = Math.floor((i * len) / count); j < end; j += 5)
      peak = Math.max(peak, Math.abs(channel[j]));
    return peak;
  });
  const max = Math.max(...bars, 0.001);
  return bars.map((v) => Math.sqrt(v / max));
}

export class Transport {
  private ctx?: AudioContext;
  private src?: AudioBufferSourceNode;
  private buffer?: AudioBuffer;
  private sample?: AudioBuffer;
  private output?: GainNode;
  private start = 0;
  private anchor = 0;
  private generation = 0;
  constructor(
    private data: string,
    private level: number,
  ) {}
  levelTo(value: number) {
    this.level = value;
    if (this.output) this.output.gain.value = value;
  }
  async decode(file: File) {
    if (file.size > 64 * 1024 * 1024 || !file.size)
      throw Error("音源は64 MB以内のファイルを選んでください。");
    const ctx = (this.ctx ??= new AudioContext({ latencyHint: "interactive" }));
    const data = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(data).catch(() => {
      throw Error("音源を開けません。再生可能な MP3 や WAV を選んでください。");
    });
    if (decoded.duration < 0.5 || decoded.duration * 1000 > maxDuration)
      throw Error("音源の長さは0.5秒～10分にしてください。");
    return decoded;
  }
  select(buffer?: AudioBuffer) {
    this.stop();
    this.buffer = buffer;
  }
  async play(from: number, until: number, leadMs: number) {
    this.stop();
    const id = this.generation;
    const c = (this.ctx ??= new AudioContext({ latencyHint: "interactive" }));
    await c.resume();
    if (id !== this.generation) return false;
    if (!this.buffer && !this.sample)
      this.sample = await c.decodeAudioData(
        Uint8Array.from(atob(this.data), (s) => s.charCodeAt(0)).buffer,
      );
    if (id !== this.generation) return false;
    if (c.state !== "running") throw Error("audio");
    const src = (this.src = c.createBufferSource());
    src.buffer = this.buffer ?? this.sample!;
    const g = (this.output = c.createGain());
    g.gain.value = this.level;
    const fade = c.createGain();
    src.connect(g);
    g.connect(fade);
    fade.connect(c.destination);
    this.anchor = c.currentTime + leadMs / 1000;
    this.start = from;
    const dur = Math.min(
      (until - from) / 1000,
      src.buffer.duration - from / 1000,
    );
    fade.gain.setValueAtTime(0, this.anchor);
    fade.gain.linearRampToValueAtTime(
      1,
      this.anchor + Math.min(dur / 3, 0.015),
    );
    fade.gain.setValueAtTime(1, this.anchor + dur - Math.min(dur / 3, 0.08));
    fade.gain.linearRampToValueAtTime(0, this.anchor + dur);
    src.onended = () => {
      src.disconnect();
      fade.disconnect();
      g.disconnect();
    };
    src.start(this.anchor, from / 1000, dur);
    return true;
  }
  time(ms = performance.now()) {
    const c = this.ctx!;
    return songTime(
      { offsetMs: this.start, startSeconds: this.anchor },
      ms,
      { contextTime: c.currentTime, performanceTime: performance.now() },
      c.getOutputTimestamp?.(),
    );
  }
  get active() {
    return this.ctx?.state === "running";
  }
  stop() {
    this.generation++;
    this.src?.stop();
    this.src?.disconnect();
    this.output?.disconnect();
    this.src = undefined;
    this.output = undefined;
  }
  dispose() {
    this.stop();
    void this.ctx?.close().catch(() => {});
  }
}
