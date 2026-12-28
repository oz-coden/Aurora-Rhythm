import type { Game } from "@simpludify/web";
import type { Track } from "./transport.ts";
import type { Hit } from "./rules.ts";
import { field, set } from "./ui.ts";
import { timingSide } from "./results.ts";

// Short, non-musical transients. Cache one PCM handle per timbre and let
// Simpludify mix them on the music device without moving the song clock.
export function transient(kind: number) {
  const sampleRate = 48000;
  const samples = new Float32Array(kind === 0 ? 1056 : 3264);
  const frequency = [1850, 1260, 940, 640, 190][kind];
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate,
      phase = 2 * Math.PI * frequency * t;
    const env =
      Math.min(1, i / 16) *
      Math.exp(-t * (kind === 0 ? 330 : 89)) *
      (1 - i / samples.length);
    samples[i] = env * (0.58 * Math.sin(phase) + 0.22 * Math.sin(phase * 2.43));
  }
  return { sampleRate, channels: [samples] };
}
export function feedback(game: Game) {
  const sounds: Track[] = [];
  const heard = new Set<number>();
  function prepare() {
    if (!sounds.length)
      for (let i = 0; i < 5; i++)
        sounds.push(game.assets.createPcm(transient(i)));
    heard.clear();
  }
  function play(kind: number) {
    const volume =
      (+field("volume").value * +field(kind ? "verdict" : "strike").value) /
      10000;
    const clip = sounds[kind];
    if (volume && clip?.status === "ready" && game.audio.state === "running")
      game.audio.play(clip, { volume, owner: game.engine.scene, maxVoices: 2 });
  }
  return {
    prepare,
    async unlock() {
      if (await game.audio.unlock()) prepare();
    },
    tap: () => play(0),
    grade: (g: number) => play(g + 1),
    judgments(hits: Hit[], now: number) {
      // A late hardware event can rebuild the log. Use stable note/part IDs
      // and coalesce chords to one sound (the worst new judgment).
      let worst = -1;
      for (let i = hits.length - 1; i >= 0; i--) {
        const h = hits[i];
        if (now - h.at > 150) break;
        const id = 2 * h.id + Number(h.part === "hold");
        if (heard.has(id)) continue;
        heard.add(id);
        worst = Math.max(worst, h.g);
      }
      if (worst >= 0) play(worst + 1);
    },
    dispose() {
      for (const clip of sounds) clip.release();
    },
  };
}
export function timingText(dt: number) {
  const ms = Math.round(dt);
  return [timingSide(dt), (ms > 0 ? "+" : "") + ms + " ms"]
    .filter(Boolean)
    .join(" ");
}

export function mixSettings(
  id: "strike" | "verdict",
  initial: number | undefined,
  save: () => void,
) {
  const slider = field(id);
  if (
    initial !== undefined &&
    Number.isInteger(initial) &&
    initial >= 0 &&
    initial <= 100
  )
    slider.value = String(initial);
  const show = () => set(id + "Level", slider.value + "%");
  show();
  slider.oninput = () => {
    show();
    save();
  };
}
