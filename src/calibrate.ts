import type { AudioPlayback, Game, TimeMapping } from "@simpludify/web";
import type { Track } from "./transport.ts";
import { estimate } from "./performance.ts";

const beat = 500,
  pulses = 12,
  lead = 400,
  rate = 48000;
function clicks() {
  const samples = new Float32Array(((pulses + 1) * rate) / 2);
  for (let i = 0; i < pulses; i++) {
    const start = ((lead + i * beat) * rate) / 1000;
    for (let k = 0; k < 1400; k++)
      samples[start + k] =
        0.68 * Math.sin((2 * Math.PI * 1250 * k) / rate) * Math.exp(-k / 310);
  }
  return { sampleRate: rate, channels: [samples] };
}
export function calibrate(
  game: Game,
  dialog: HTMLDialogElement,
  volume: () => number,
  apply: (v: number) => void,
) {
  const button = (id: string) =>
    document.getElementById(id) as HTMLButtonElement;
  const begin = button("calibrate"),
    tap = button("tap"),
    use = button("useOffset");
  const status = document.getElementById("calStatus")!;
  const count = document.getElementById("calCount") as HTMLProgressElement;
  const samples = new Map<number, number>();
  let track: Track | undefined,
    voice: AudioPlayback | undefined,
    mapping: TimeMapping | undefined;
  let generation = 0,
    frame = 0,
    running = false,
    proposal: number | undefined;
  function stop() {
    ++generation;
    cancelAnimationFrame(frame);
    voice?.stop();
    track?.release();
    voice = mapping = track = undefined;
    running = false;
    begin.textContent = "測定を始める";
    tap.disabled = true;
  }
  function cancel() {
    if (running) {
      stop();
      status.textContent = "測定を中断しました。";
    }
  }
  function finish() {
    stop();
    const result = estimate([...samples.values()]);
    if (!result) {
      status.textContent =
        "安定した入力が5回以上必要です。音に合わせてもう一度試してください。";
      return;
    }
    proposal = result.offset;
    const label = (proposal > 0 ? "+" : "") + proposal + " ms";
    status.textContent =
      "推奨 " +
      label +
      "　·　採用 " +
      result.count +
      " 回　·　ばらつき " +
      result.spread +
      " ms";
    use.hidden = false;
    use.textContent = label + " を適用";
  }
  function time(stamp: number) {
    if (voice?.timeline) mapping = voice.timeline;
    return mapping!.at(stamp / 1000) * 1000 - lead;
  }
  function tick() {
    if (!running || !dialog.open || game.audio.state !== "running")
      return cancel();
    const elapsed = time(performance.now());
    if (elapsed > (pulses - 1) * beat + 260 || voice?.state === "ended")
      return finish();
    if (voice?.state !== "playing") return cancel();
    count.value = Math.min(pulses, Math.max(0, Math.floor(elapsed / beat) + 1));
    const message =
      elapsed < beat * 1.5
        ? "最初の2拍は練習です。"
        : "音に合わせてタップ　" + samples.size + " / 10";
    if (status.textContent !== message) status.textContent = message;
    frame = requestAnimationFrame(tick);
  }
  function hit(stamp: number) {
    if (!mapping || !running) return;
    const at = time(stamp),
      nth = Math.round(at / beat),
      dt = at - nth * beat;
    if (nth >= 2 && nth < pulses && !samples.has(nth) && Math.abs(dt) <= 225)
      samples.set(nth, dt);
  }
  dialog.addEventListener("keydown", (e) => {
    if (running && e.code === "Space") {
      e.preventDefault();
      if (!e.repeat) hit(e.timeStamp);
    }
  });
  tap.onpointerdown = (e) => {
    e.preventDefault();
    hit(e.timeStamp);
  };
  tap.onclick = (e) => {
    if (e.detail === 0) hit(e.timeStamp);
  };
  use.onclick = () => {
    if (proposal !== undefined) apply(proposal);
    use.hidden = true;
    status.textContent = "測定結果を判定補正に適用しました。";
  };
  begin.onclick = async () => {
    if (running) return cancel();
    use.hidden = true;
    if (!volume()) {
      status.textContent = "音量を上げてから測定してください。";
      return;
    }
    running = true;
    const id = ++generation;
    begin.textContent = "測定を中断";
    samples.clear();
    count.value = 0;
    status.textContent = "準備中…";
    try {
      const ok = await game.audio.unlock();
      if (id !== generation) return;
      if (!ok) throw Error();
      track = game.assets.createPcm(clicks());
      await track.ready;
      if (id !== generation) return;
      voice = game.audio.play(track, {
        group: "music",
        volume: volume(),
        owner: game.engine.scene,
        delay: 0.12,
      });
      const start = await voice.scheduled;
      if (id !== generation) return;
      if (!start) throw Error();
      mapping = start;
      tap.disabled = false;
      tap.focus({ preventScroll: true });
      tick();
    } catch {
      if (id === generation) {
        stop();
        status.textContent =
          "音声を開始できません。再生を許可してやり直してください。";
      }
    }
  };
  dialog.addEventListener("close", cancel);
  window.addEventListener("blur", cancel);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancel();
  });
  window.addEventListener("pagehide", cancel);
  return cancel;
}
