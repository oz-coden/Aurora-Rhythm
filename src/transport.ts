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

export class Transport {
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
    if (this.voice) this.voice.volume = value;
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
  async play(from: number, until: number, leadMs: number, rate = 1) {
    this.stop();
    const id = this.generation;
    const enabled = await this.game.audio.unlock();
    if (id !== this.generation) return false;
    if (!enabled) throw Error("audio");
    const audio =
      this.buffer ??
      (this.sample ??= this.game.assets.load({
        kind: "audio",
        url: "data:audio/mpeg;base64," + this.data,
      }));
    await audio.ready;
    if (id !== this.generation) return false;
    if (audio.status !== "ready" || !audio.value) throw Error("audio");
    // Clip positions use source seconds. Fades and the lead use real seconds.
    const offset = from / 1000;
    const duration = Math.min(
      (until - from) / 1000,
      audio.value.duration - offset,
    );
    if (duration <= 0) throw Error("empty playback interval");
    const playingSeconds = duration / rate;
    const voice = (this.voice = this.game.audio.play(audio, {
      playbackRate: rate,
      group: "music",
      owner: this.game.engine.scene,
      delay: leadMs / 1000,
      offset,
      duration,
      fadeIn: Math.min(playingSeconds / 3, 0.015),
      fadeOut: Math.min(playingSeconds / 3, 0.08),
      volume: this.level,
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
    return this.mapping!.at(sourceSeconds) * 1000;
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
