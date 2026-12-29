import type {
  Game,
  AssetHandle,
  AudioPlayback,
  TimeMapping,
} from "@simpludify/web";
import { maxDuration } from "./chart.ts";
export type Track = AssetHandle<"audio">;

// Waveform and transport use the same conversion: audio = chart + offset.
export function chartWave(
  peaks: number[],
  audioMs: number,
  chartMs: number,
  offset: number,
) {
  const count = Math.max(1, Math.ceil((peaks.length * chartMs) / audioMs));
  return Array.from(
    { length: count },
    (_, i) =>
      peaks[
        Math.floor(
          ((((i + 0.5) * chartMs) / count + offset) * peaks.length) / audioMs,
        )
      ] ?? 0,
  );
}

export class Transport {
  songOffset = 0;
  private clockOffset = 0;
  private silent = false;
  private buffer?: Track;
  private sample?: Track;
  private voice?: AudioPlayback;
  private mapping?: TimeMapping;
  private demo?: { startSeconds: number; endMs: number };
  private generation = 0;
  private readonly game: Game;
  private readonly data: string;
  private level: number;
  constructor(game: Game, data: string, level: number) {
    this.game = game;
    this.data = data;
    this.level = level;
  }
  levelTo(value: number) {
    this.level = value;
    if (this.voice && !this.silent) this.voice.volume = value;
  }
  async decode(file: File) {
    if (file.size > 64 * 1024 * 1024 || !file.size)
      throw Error("音源は64 MB以内のファイルを選んでください。");
    const url = URL.createObjectURL(file);
    let h: Track | undefined;
    try {
      h = this.game.assets.load({ kind: "audio", url });
      await h.ready;
      if (h.status !== "ready" || !h.value)
        throw Error(
          "音源を開けません。再生可能な MP3 や WAV を選んでください。",
        );
      if (h.value.duration < 0.5 || h.value.duration * 1000 > maxDuration)
        throw Error("音源の長さは0.5秒～10分にしてください。");
      return h;
    } catch (error) {
      h?.release();
      throw error;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  select(buffer?: Track) {
    this.stop();
    if (this.buffer !== buffer) this.buffer?.release();
    this.buffer = buffer;
  }
  source() {
    return (
      this.buffer ??
      (this.sample ??= this.game.assets.load({
        kind: "audio",
        url: "data:audio/mpeg;base64," + this.data,
      }))
    );
  }
  pause() {
    // Seeking preserves any outstanding delay. Discard a pending count-in
    // so a seek during the lead starts at the requested position immediately.
    if (
      !this.demo ||
      !this.voice ||
      this.voice.position <= this.demo.startSeconds ||
      this.voice.state !== "playing"
    )
      return this.stop();
    this.generation++;
    this.voice.pause();
  }
  async play(
    from: number,
    until: number,
    leadMs: number,
    rate = 1,
    mode: "clip" | "demo" = "clip",
  ) {
    if (until <= from) throw Error("empty playback interval");
    const sourceStart = from + this.songOffset;
    const reuse =
      mode === "demo" &&
      !leadMs &&
      rate === 1 &&
      this.demo &&
      this.voice?.state === "paused" &&
      this.clockOffset === this.songOffset &&
      sourceStart >= 0 &&
      sourceStart < this.demo.endMs &&
      until + this.songOffset >= this.demo.endMs
        ? this.voice
        : undefined;
    if (!reuse) this.stop();
    const id = ++this.generation;
    const enabled = await this.game.audio.unlock();
    if (id !== this.generation) return false;
    if (!enabled) throw Error("audio");
    if (reuse) {
      reuse.seek(sourceStart / 1000);
      reuse.resume();
      // scheduled describes the initial start, not this new segment.
      this.mapping = reuse.timeline;
      if (!this.mapping) {
        this.stop();
        throw Error("audio");
      }
      // The initial count-in has elapsed, even after a backward seek.
      if (this.demo) this.demo.startSeconds = -Infinity;
      return true;
    }
    const audio = this.source();
    await audio.ready;
    if (id !== this.generation) return false;
    if (audio.status !== "ready" || !audio.value) throw Error("audio");
    // Clip positions use source seconds. Fades and the lead use real seconds.
    const audioEnd = audio.value.duration * 1000;
    const end = Math.min(until + this.songOffset, audioEnd);
    // A short practice or preview window may lie entirely in the padding.
    // Keep the same playback clock even when that interval is silent.
    this.silent = end <= Math.max(0, sourceStart);
    this.clockOffset = this.silent ? -from : this.songOffset;
    const offset = this.silent ? 0 : Math.max(0, sourceStart) / 1000;
    const delay = this.silent ? 0 : Math.max(0, -sourceStart) / rate;
    const duration = this.silent
      ? Math.min(0.05, audio.value.duration)
      : (end - Math.max(0, sourceStart)) / 1000;
    // A duration is a cumulative budget across seeks. A full demo must
    // still reach the end of the buffer after any number of rewinds.
    if (mode === "demo" && rate === 1 && !this.silent && end === audioEnd)
      this.demo = { startSeconds: offset, endMs: end };
    const playingSeconds = duration / rate;
    const voice = (this.voice = this.game.audio.play(audio, {
      playbackRate: rate,
      group: "music",
      owner: this.game.engine.scene,
      delay: (leadMs + delay) / 1000,
      offset,
      duration: this.demo ? undefined : duration,
      fadeIn: Math.min(playingSeconds / 3, 0.015),
      fadeOut: Math.min(playingSeconds / 3, 0.08),
      volume: this.silent ? 0 : this.level,
    }));
    const start = await voice.scheduled;
    if (id !== this.generation) return false;
    if (!start) throw Error("audio");
    this.mapping = start;
    return true;
  }
  time(sourceSeconds = performance.now() / 1000) {
    // The last segment also covers the short judgement tail after natural end.
    const fresh = this.voice?.timeline;
    if (fresh) this.mapping = fresh;
    return this.mapping!.at(sourceSeconds) * 1000 - this.clockOffset;
  }
  get active() {
    return (
      !!this.mapping &&
      this.game.audio.state === "running" &&
      (this.voice?.state === "playing" || this.voice?.state === "ended")
    );
  }
  stop() {
    this.generation++;
    this.voice?.stop();
    this.demo = this.mapping = this.voice = undefined;
  }
  dispose() {
    this.stop();
    this.buffer?.release();
    this.sample?.release();
  }
}
