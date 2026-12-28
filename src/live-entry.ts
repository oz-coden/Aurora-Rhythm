import { $, button, field, set, clock } from "./ui.ts";
import { Recording, reviewRecording } from "./recording.ts";
import { maxNotes } from "./chart.ts";
import type { Chart } from "./rules.ts";
import type { Transport } from "./transport.ts";

type EntryHost = {
  transport: Transport;
  get: () => Chart;
  names: () => string[];
  bindings: () => string[][];
  correction: () => number;
};
export function liveEntry(
  host: EntryHost,
  apply: (chart: Chart, first: number) => void,
) {
  const { transport } = host;
  const dialog = $<HTMLDialogElement>("entry");
  const canvas = $<HTMLCanvasElement>("entryRoll");
  const ctx = canvas.getContext("2d")!;
  const pads = $("entryKeys"),
    snap = field("entrySnap");
  const keys = new Map<string, number>();
  let from = 0,
    take: Recording,
    grid: ((ms: number) => number) | undefined,
    correction = 0;
  let phase: "off" | "preparing" | "playing" | "review" = "off";
  let frameId = 0,
    position = 0;
  let preview: ReturnType<typeof reviewRecording> | undefined;
  function paint() {
    const w = canvas.width,
      h = canvas.height,
      step = w / pads.children.length;
    const review = phase === "review";
    const bottom = review ? Math.max(position, take.from + 500) : position;
    const duration = review ? bottom - take.from : 3000;
    const y = (time: number) => h - 5 - ((bottom - time) * (h - 10)) / duration;
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < pads.children.length; i++) {
      const lane = Number((pads.children[i] as HTMLElement).dataset.lane);
      const down = take.down(lane);
      pads.children[i].classList.toggle("down", down);
      ctx.fillStyle = down ? "#21455b" : i % 2 ? "#0b192c" : "#0f2139";
      ctx.fillRect(i * step + 1, 0, step - 2, h);
    }
    const items = review ? (preview?.notes ?? []) : take.strokes;
    for (const n of items) {
      const end =
        "duration" in n ? n.time + n.duration : (n.release ?? position);
      if (end < bottom - duration) continue;
      const x = (n.lane - (pads.children.length === 6 ? 1 : 0)) * step;
      ctx.fillStyle = ("duration" in n ? n.duration > 0 : end - n.time >= 300)
        ? "#ffcf81"
        : n.lane
          ? "#8af7f3"
          : "#68ffbd";
      ctx.fillRect(
        x + step * 0.14,
        y(n.time) - 4,
        step * 0.72,
        Math.max(8, y(end) - y(n.time) + 8),
      );
    }
    set(
      "entryTime",
      phase === "preparing"
        ? "準備中…"
        : position < take.from
          ? "開始まで " + Math.ceil((take.from - position) / 1000)
          : clock(position) + " / " + clock(take.end),
    );
    set(
      "entryCount",
      (review ? (preview?.notes.length ?? 0) : take.strokes.length) + " NOTES",
    );
  }
  function review() {
    preview = undefined;
    try {
      preview = reviewRecording(
        host.get(),
        take,
        snap.checked && grid ? grid : Math.round,
      );
      const held = preview.notes.filter((n) => n.type === "Long").length;
      set(
        "entryStatus",
        !take.strokes.length
          ? "入力なし"
          : "長押し " +
              held +
              " 件" +
              (preview.skipped
                ? "　重複 " + preview.skipped + " 件を除外"
                : ""),
      );
    } catch (e) {
      set("entryStatus", (e as Error).message);
    }
    button("entryApply").disabled = !preview?.notes.length;
    paint();
  }
  function finish() {
    if (phase !== "playing" && phase !== "preparing") return;
    cancelAnimationFrame(frameId);
    if (phase === "playing" && transport.active)
      position = Math.min(take.end, transport.time());
    position = Math.max(position, take.from);
    take.finish(position - correction);
    transport.stop();
    phase = "review";
    set("entryTitle", "入力を確認");
    $("entryStop").hidden = true;
    $("entryReview").hidden = false;
    $("entryGrid").hidden = snap.disabled || !take.strokes.length;
    review();
  }
  function tick() {
    if (!transport.active) return finish();
    position = Math.min(take.end, transport.time());
    if (position >= take.end || take.strokes.length >= maxNotes)
      return finish();
    paint();
    frameId = requestAnimationFrame(tick);
  }
  function input(id: string, lane: number | null, stamp: number) {
    if (phase !== "playing" || !transport.active) return;
    const ms = transport.time(stamp / 1000) - correction;
    if (lane === null) take.release(id, ms);
    else take.press(id, lane, ms);
  }
  dialog.onkeydown = (e) => {
    // Repeated native dialog dismissals may fire a non-cancelable cancel event.
    if (e.code === "Escape" && (phase !== "review" || e.repeat)) {
      e.preventDefault();
      finish();
      return;
    }
    if (phase === "review" || e.ctrlKey || e.altKey || e.metaKey) return;
    const lane = keys.get(e.code);
    if (lane === undefined) return;
    e.preventDefault();
    if (!e.repeat) input(e.code, lane, e.timeStamp);
  };
  dialog.onkeyup = (e) => input(e.code, null, e.timeStamp);
  pads.onpointerdown = (e) => {
    const target = (e.target as HTMLElement).closest("button");
    if (!target || e.button !== 0 || phase !== "playing") return;
    e.preventDefault();
    target.setPointerCapture(e.pointerId);
    input(String(e.pointerId), Number(target.dataset.lane), e.timeStamp);
  };
  pads.onpointerup =
    pads.onpointercancel =
    pads.onlostpointercapture =
      (e) => input(String(e.pointerId), null, e.timeStamp);
  dialog.oncancel = (e) => {
    if (phase !== "review") {
      e.preventDefault();
      finish();
    }
  };
  dialog.onclose = () => {
    if (dialog.open) return;
    if (phase === "playing" || phase === "preparing") {
      cancelAnimationFrame(frameId);
      transport.stop();
    }
    phase = "off";
    preview = undefined;
    take.strokes.length = 0;
  };
  window.addEventListener("blur", finish);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) finish();
  });
  $("entryStop").onclick = finish;
  $("entryCancel").onclick = () => dialog.close();
  snap.onchange = review;
  $("entryApply").onclick = () => {
    if (!preview?.notes.length) return;
    try {
      apply(preview.result, preview.notes[0].time);
      dialog.close();
    } catch (e) {
      set("entryStatus", (e as Error).message);
    }
  };
  async function start() {
    const attempt = (take = new Recording(from, host.get().chartEndTime));
    phase = "preparing";
    preview = undefined;
    position = take.from;
    set("entryTitle", "リアルタイム入力");
    set("entryStatus", "300 ms 以上で長押し　·　Esc で停止");
    $("entryReview").hidden = $("entryGrid").hidden = true;
    $("entryStop").hidden = false;
    if (!dialog.open) dialog.showModal();
    // Do not let an unbound Space activate the stop button in six-key mode.
    dialog.focus({ preventScroll: true });
    paint();
    try {
      const started = await transport.play(take.from, take.end, 1500);
      if (take !== attempt || phase !== "preparing") return;
      if (!started) throw Error();
      phase = "playing";
      tick();
    } catch {
      if (take === attempt && phase === "preparing") {
        finish();
        set("entryStatus", "音源を再生できませんでした。");
      }
    }
  }
  $("entryRetry").onclick = start;
  return (
    startAt: number,
    division: string,
    snapTo?: (t: number) => number,
  ) => {
    const labels = host.names(),
      bindings = host.bindings();
    from = startAt;
    correction = host.correction();
    grid = snapTo;
    snap.checked = false;
    snap.disabled = !snapTo;
    set("entryDivision", division + "に揃える");
    pads.replaceChildren();
    keys.clear();
    bindings.forEach((codes, lane) => {
      if (!codes.length) return;
      for (const code of codes) keys.set(code, lane);
      const key = document.createElement("button");
      key.textContent = labels[lane];
      key.dataset.lane = String(lane);
      key.tabIndex = -1;
      pads.append(key);
    });
    void start();
  };
}
