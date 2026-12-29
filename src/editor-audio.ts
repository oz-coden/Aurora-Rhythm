import { windowPeaks } from "./waveform.ts";
import { estimateTempo } from "./audio-analysis.ts";
import type { Transport } from "./transport.ts";
import { $, button, field, set } from "./ui.ts";

type View = { left: number; right: number; end: number };

export function editorAudio(
  transport: Transport,
  view: () => View,
  pick: (ms: number) => void,
) {
  const canvas = $<HTMLCanvasElement>("detailWave");
  const result = $("tempoResult");
  let buffer: AudioBuffer | undefined;
  let taps: number[] = [];
  let lastWindow = "";
  function clear() {
    result.replaceChildren();
    taps = [];
  }
  function draw() {
    const { left, right } = view();
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const key = [left, right, w, h, transport.songOffset].join("/");
    if (key === lastWindow) return;
    clear();
    if (!buffer || !w || !h) return;
    lastWindow = key;
    const ctx = canvas.getContext("2d")!;
    canvas.width = w * 2;
    canvas.height = h * 2;
    ctx.scale(2, 2);
    const peaks = windowPeaks(
      buffer,
      left + transport.songOffset,
      right + transport.songOffset,
      h,
    );
    const scale = (w / 2 - 2) / Math.max(0.03, ...peaks);
    for (let i = 0; i < h; i++) {
      const size = Math.max(0.5, peaks[i] * scale);
      ctx.fillStyle = peaks[i] > 0.75 ? "#afffe2" : "#5fbac9";
      ctx.fillRect(w / 2 - size, h - 1 - i, 2 * size, 1);
    }
  }
  canvas.onclick = (e) => {
    const box = canvas.getBoundingClientRect();
    const { left, right } = view();
    pick(left + ((box.bottom - e.clientY) * (right - left)) / box.height);
  };
  function candidates(bpm: number, description: string) {
    result.replaceChildren(description + "　");
    for (const value of [bpm, bpm / 2, bpm * 2]) {
      if (value < 20 || value > 600) continue;
      const b = document.createElement("button");
      b.textContent = value + " BPM";
      b.onclick = () => {
        field("tempoBpm").value = String(value);
        set(
          "tempoResult",
          value +
            " BPM を入力しました。「" +
            button("tempoPut").textContent +
            "」で確定します。",
        );
      };
      result.append(b);
    }
  }
  button("detectBpm").onclick = () => {
    clear();
    if (!buffer) return;
    const { left, right, end } = view();
    const from = Math.max(0, Math.min(end - 16000, (left + right) / 2 - 8000));
    const to = Math.min(end, from + 16000);
    const bpm = estimateTempo(
      buffer,
      from + transport.songOffset,
      to + transport.songOffset,
    );
    if (!bpm) {
      set(
        "tempoResult",
        "拍を推定できません。拍に合わせて4回以上タップしてください。",
      );
      return;
    }
    candidates(
      bpm,
      (from / 1000).toFixed(1) + "–" + (to / 1000).toFixed(1) + " 秒の候補",
    );
  };
  button("tapBpm").onclick = () => {
    const now = performance.now();
    if (now - (taps.at(-1) ?? 0) > 3100) taps = [];
    taps.push(now);
    if (taps.length > 12) taps.shift();
    if (taps.length < 4) {
      set("tempoResult", taps.length + " / 4 回　一定の拍で続けてタップ");
      return;
    }
    const bpm = Math.round((60000 * (taps.length - 1)) / (now - taps[0]));
    if (bpm < 20 || bpm > 600) {
      clear();
      set("tempoResult", "20～600 BPM の範囲でタップしてください。");
      return;
    }
    candidates(bpm, taps.length + " 回のタップ");
  };
  let revision = 0;
  function reset() {
    revision++;
    buffer = undefined;
    lastWindow = "";
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    button("detectBpm").disabled = true;
    clear();
  }
  async function open() {
    reset();
    const id = revision;
    try {
      const track = transport.source();
      await track.ready;
      if (id !== revision) return;
      if (!track.value) throw Error();
      buffer = track.value;
      button("detectBpm").disabled = false;
      draw();
    } catch {
      if (id === revision)
        set("tempoResult", "音源を読み込めません。タップでBPMを入力できます。");
    }
  }
  return { draw, open, reset, clear };
}
