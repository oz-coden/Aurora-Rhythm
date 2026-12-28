import type {
  Game,
  AssetHandle,
  AudioPlayback,
  TimeMapping,
} from "@simpludify/web";
import { maxDuration } from "./chart.ts";
export type Track = AssetHandle<"audio">;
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
  async play(from: number, until: number, leadMs: number, rate = 1) {
    this.stop();
    const id = this.generation;
    const enabled = await this.game.audio.unlock();
    if (id !== this.generation) return false;
    if (!enabled) throw Error("audio");
    const audio = this.source();
    await audio.ready;
    if (id !== this.generation) return false;
    if (audio.status !== "ready" || !audio.value) throw Error("audio");
    // Clip positions use source seconds. Fades and the lead use real seconds.
    if (until <= from) throw Error("empty playback interval");
    const sourceStart = from + this.songOffset;
    const end = Math.min(until + this.songOffset, audio.value.duration * 1000);
    // A short practice or preview window may lie entirely in the padding.
    // Keep the same playback clock even when that interval is silent.
    this.silent = end <= Math.max(0, sourceStart);
    this.clockOffset = this.silent ? -from : this.songOffset;
    const offset = this.silent ? 0 : Math.max(0, sourceStart) / 1000;
    const delay = this.silent ? 0 : Math.max(0, -sourceStart) / rate;
    const duration = this.silent
      ? Math.min(0.05, audio.value.duration)
      : (end - Math.max(0, sourceStart)) / 1000;
    const playingSeconds = duration / rate;
    const voice = (this.voice = this.game.audio.play(audio, {
      playbackRate: rate,
      group: "music",
      owner: this.game.engine.scene,
      delay: (leadMs + delay) / 1000,
      offset,
      duration,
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
    this.mapping = this.voice = undefined;
  }
  dispose() {
    this.stop();
    this.buffer?.release();
    this.sample?.release();
  }
}
