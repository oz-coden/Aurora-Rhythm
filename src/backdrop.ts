import { backgroundPoints } from "./chart.ts";
import { pointsFor, skyTrack } from "./light.ts";
import type { Chart, BackgroundPoint } from "./rules.ts";
import { scheduled, Sky } from "./sky.ts";
import type { Transport } from "./transport.ts";

type State = Chart["background"];
export function backdrop(host: {
  get: () => Chart;
  apply: (points: State) => void;
  save: () => string;
  transport: Transport;
  calm: () => boolean;
}) {
  const el = (id: string) => document.getElementById(id)!;
  const field = (id: string) => el(id) as HTMLInputElement;
  const button = (id: string) => el(id) as HTMLButtonElement;
  const dialog = el("backdrop") as HTMLDialogElement;
  const time = field("skyTime"),
    color = field("skyColor"),
    fade = field("skyFade"),
    seek = field("skySeek"),
    shape = el("skyShape") as HTMLSelectElement,
    strength = field("skyPower");
  const help = (text: string) => {
    el("skyStatus").textContent = text;
  };
  let canvas: Sky | undefined,
    points: BackgroundPoint[] = [],
    tint = skyTrack(host.get()),
    selected = -1;
  const past: State[] = [],
    future: State[] = [];
  let playing = false,
    frame = 0,
    generation = 0;
  function stop() {
    if (!playing) return;
    playing = false;
    generation++;
    host.transport.stop();
    cancelAnimationFrame(frame);
    button("skyListen").textContent = "ここから試聴";
  }
  const limit = () => Math.floor(host.get().chartEndTime);
  function paint(ms: number) {
    const pos = Math.max(0, Math.min(limit(), Math.round(ms)));
    seek.value = String(pos);
    el("skyClock").textContent = (pos / 1000).toFixed(3) + " s";
    if (selected < 0) time.value = String(pos);
    canvas?.paint(
      pos,
      tint(pos),
      scheduled(host.get().background, pos),
      host.calm(),
      !playing,
    );
  }
  function focus(i: number, pos?: number) {
    stop();
    selected = i;
    const p = points[i];
    if (p) {
      color.value = p.color;
      fade.value = String(p.fade);
      shape.value = p.shape ?? "";
      strength.value = String(p.strength ?? 72);
      time.value = String(p.time);
    }
    strength.disabled = !shape.value;
    button("skyDelete").disabled = !p;
    button("skyPut").textContent = p ? "更新" : "追加";
    button("skyPrev").disabled = button("skyNext").disabled = !points.length;
    for (const [j, b] of Array.from(el("skyPoints").children).entries())
      b.setAttribute("aria-pressed", String(i === j));
    paint(pos ?? p?.time ?? +seek.value);
    el("skySelect").textContent = p ? i + 1 + " / " + points.length : "新規";
  }
  function render(index: number, ms?: number) {
    const chart = host.get();
    points = pointsFor(chart);
    tint = skyTrack(chart);
    button("skyUndo").disabled = !past.length;
    button("skyRedo").disabled = !future.length;
    button("skyFollow").disabled = !chart.background;
    el("skyMode").textContent = chart.background
      ? "独立した背景"
      : "Space と連動中";
    const list = el("skyPoints");
    list.replaceChildren();
    points.forEach((p, i) => {
      const b = document.createElement("button");
      b.style.left = (p.time / limit()) * 100 + "%";
      b.style.setProperty("--c", p.color);
      b.title = (p.time / 1000).toFixed(3) + " 秒の背景";
      b.setAttribute("aria-label", b.title);
      b.onclick = () => focus(i);
      list.append(b);
    });
    const ramp = el("skyRamp") as HTMLCanvasElement;
    const ctx = ramp.getContext("2d")!;
    for (let i = 0; i < ramp.width; i++) {
      ctx.fillStyle = tint((i * limit()) / ramp.width);
      ctx.fillRect(i, 0, 1, ramp.height);
    }
    focus(index, ms);
  }
  function update(next: State, index: number) {
    stop();
    past.push(host.get().background);
    if (past.length > 80) past.shift();
    future.length = 0;
    host.apply(next);
    render(index);
    help(
      next
        ? "変更しました。スライダーで色の移り変わりを確認できます。"
        : "Space の色と時刻に連動します。",
    );
  }
  function undo(from: State[], to: State[]) {
    if (!from.length) return;
    stop();
    to.push(host.get().background);
    host.apply(from.pop());
    render(-1);
    help("背景を戻しました。");
  }
  button("skyPut").onclick = () => {
    try {
      const p = {
        time: time.valueAsNumber,
        color: color.value,
        fade: fade.valueAsNumber,
        ...(shape.value
          ? { shape: shape.value, strength: strength.valueAsNumber }
          : {}),
      };
      const next = backgroundPoints(
        [...points.filter((_, i) => i !== selected), p],
        limit(),
      );
      update(
        next,
        next.findIndex((n) => n.time === p.time),
      );
    } catch (e) {
      help((e as Error).message);
    }
  };
  shape.onchange = () => {
    strength.disabled = !shape.value;
  };
  button("skyDelete").onclick = () =>
    update(
      points.filter((_, i) => i !== selected),
      -1,
    );
  button("skyFollow").onclick = () => update(undefined, -1);
  button("skyUndo").onclick = () => undo(past, future);
  button("skyRedo").onclick = () => undo(future, past);
  button("skyNew").onclick = () => focus(-1);
  button("skyPrev").onclick = () =>
    focus(selected <= 0 ? points.length - 1 : selected - 1);
  button("skyNext").onclick = () => focus((selected + 1) % points.length);
  button("skyExport").onclick = () => help(host.save());
  seek.oninput = () => focus(-1, +seek.value);
  button("skyListen").onclick = async () => {
    if (playing) return stop();
    const start = +seek.value >= limit() - 50 ? 0 : +seek.value;
    playing = true;
    const id = ++generation;
    button("skyListen").textContent = "停止";
    try {
      if (!(await host.transport.play(start, limit(), 80)) || id !== generation)
        return;
      function next() {
        if (id !== generation) return;
        const at = Math.max(start, host.transport.time());
        paint(at);
        if (at >= limit() || !host.transport.active) return stop();
        frame = requestAnimationFrame(next);
      }
      next();
    } catch {
      if (id === generation) {
        stop();
        help("音源を再生できません。");
      }
    }
  };
  button("skyClose").onclick = () => {
    stop();
    dialog.close();
  };
  dialog.oncancel = stop;
  window.addEventListener("blur", stop);
  window.addEventListener("resize", () => {
    if (dialog.open) {
      canvas?.resize();
      paint(+seek.value);
    }
  });
  return {
    open() {
      time.max = seek.max = String(limit());
      dialog.showModal();
      if (!canvas)
        canvas = new Sky(el("skyPreview") as HTMLCanvasElement, true);
      else canvas.resize();
      color.value = "#63e9cf";
      fade.value = "720";
      shape.value = "";
      strength.value = "72";
      render(-1, 0);
      help(
        host.calm()
          ? "設定で背景の動きを抑えています。プレビューには色の変化だけが表示されます。"
          : "印を選ぶと編集、スライダーを動かすとその時刻に追加できます。",
      );
    },
    reset() {
      past.length = future.length = 0;
    },
  };
}
