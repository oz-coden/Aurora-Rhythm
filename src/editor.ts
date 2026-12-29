import { barPeak } from "./waveform.ts";
import { chartGrid } from "./chart-grid.ts";
import { liveEntry } from "./live-entry.ts";
import { editorAudio } from "./editor-audio.ts";
import { segment } from "./section.ts";
import type { Direction } from "./document.ts";
import { estimateLevel, levelText } from "./rating.ts";
import { expandSlides } from "./slides.ts";
import {
  convertNote,
  copyRange,
  pasteRange,
  mirrorRange,
  quantizeRange,
} from "./arrangement.ts";
import {
  normalize,
  editNote,
  lanes,
  infoKeys,
  type ChartInfo,
} from "./chart.ts";
import { timelineMap } from "./timing.ts";
import type { Chart, Note } from "./rules.ts";
import type { Transport } from "./transport.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const input = (id: string) => el<HTMLInputElement>(id);
const btn = (id: string) => el<HTMLButtonElement>(id);
const select = (id: string) => el<HTMLSelectElement>(id);
const label = (ms: number) => (ms / 1000).toFixed(3);
type Host = {
  get: () => Chart;
  metadata: (fields: ChartInfo) => void;
  advanced: () => boolean;
  six: () => boolean;
  names: () => string[];
  bindings: () => string[][];
  correction: () => number;
  duplicate: () => void;
  wave: () => number[];
  timingHistory: () => { canUndo: boolean; canRedo: boolean };
  timing: (edit: Chart["timingPoints"] | Direction) => void;
  history: () => { canUndo: boolean; canRedo: boolean };
  moveHistory: (direction: Direction) => boolean;
  apply: (c: Chart) => void;
  play: (from: number, to: number) => void;
  export: () => string;
  share: () => void;
  transport: Transport;
};
export function chartEditor(host: Host) {
  const dialog = el<HTMLDialogElement>("editor"),
    grid = el("grid"),
    seek = input("seek"),
    when = input("when"),
    lane = select("lane"),
    width = input("width"),
    hold = input("hold"),
    release = input("release");
  const hint = (s: string) => (el("editHint").textContent = s);
  let kind: Note["type"] = "Tap";
  let selected: Note | undefined,
    left = 0,
    span = 4000,
    map = timelineMap(host.get().timingPoints),
    animation = 0,
    preview = 0;
  const right = () => left + span;
  const percent = (ms: number) => (100 * (ms - left)) / span + "%";
  const zoom = select("zoom"),
    snap = select("snap");
  function markTime() {
    const mark = el("waveMark"),
      time = when.valueAsNumber;
    mark.hidden = !(time >= left && time <= right());
    mark.style.bottom = "min(" + percent(time) + ", calc(100% - 2px))";
  }
  when.oninput = markTime;
  const snappedTime = (ms: number) =>
    Math.min(
      Math.floor(host.get().chartEndTime),
      Math.max(0, map.snap(ms, +snap.value)),
    );
  const audioTools = editorAudio(
    host.transport,
    () => ({ left, right: right(), end: host.get().chartEndTime }),
    (ms) => {
      when.value = String(snappedTime(ms));
      markTime();
      hint(
        when.value +
          " ms を入力しました。「" +
          btn("put").textContent +
          "」で確定します。",
      );
    },
  );
  for (const name of lanes) {
    const e = document.createElement("span");
    e.textContent = name;
    el("laneLabels").append(e);
  }
  function fields(n?: Note) {
    selected = n;
    if (n) {
      when.value = String(n.time);
      lane.selectedIndex = n.lane;
      kind = n.type;
      if (n.type === "Slide") select("endLane").value = String(n.endLane);
      width.value = String(n.width);
      hold.value = String(n.duration || 500);
      release.checked = !!n.requireRelease;
    }
    btn("put").textContent = n ? "更新" : "追加";
    btn("remove").disabled = btn("newNote").disabled = !n;
    limits();
  }
  function limits() {
    const slide = kind === "Slide";
    el("typeLabel").textContent = selected ? "変換" : "種類";
    for (const type of types)
      btn("type" + type).setAttribute("aria-pressed", String(kind === type));
    hold.disabled = kind === "Tap";
    release.disabled = kind !== "Long";
    el("destination").hidden = !slide;
    width.disabled = slide;
    if (slide) {
      width.value = "1";
      if (!lane.selectedIndex) lane.selectedIndex = 1;
      const dest = select("endLane");
      if (+dest.value === lane.selectedIndex)
        dest.value =
          lane.selectedIndex === 6 ? "5" : String(lane.selectedIndex + 1);
    }

    width.max = String(lane.selectedIndex ? 7 - lane.selectedIndex : 4);
    if (+width.value > +width.max) width.value = width.max;
  }
  lane.onchange = limits;
  const types = ["Tap", "Long", "Slide"] as const;
  for (const type of types) {
    btn("type" + type).onclick = () => {
      if (kind === type) return;
      if (!selected) {
        kind = type;
        limits();
        return;
      }
      try {
        const chart = host.get();
        const next = convertNote(chart, selected, type);
        change(editNote(chart, selected, next), next);
        hint("");
      } catch (error) {
        hint((error as Error).message);
      }
    };
  }
  function overview() {
    const canvas = el<HTMLCanvasElement>("overview");
    const ctx = canvas.getContext("2d")!,
      wave = host.wave();
    const w = (canvas.width = canvas.clientWidth * 2),
      h = (canvas.height = canvas.clientHeight * 2);
    const song = host.get().chartEndTime;
    const n = Math.min(Math.floor(w / 5), wave.length);
    for (let i = 0; i < n; i++) {
      const height = Math.max(2, barPeak(wave, i, n) * h);
      ctx.fillStyle =
        (i * song) / n >= left && (i * song) / n < right()
          ? "#77ffda"
          : "#6588ae";
      ctx.fillRect(
        (w * i) / n,
        (h - height) / 2,
        Math.max(1, w / n - 2),
        height,
      );
    }
    ctx.fillStyle = "#a0fff428";
    ctx.fillRect((w * left) / song, 0, (w * span) / song, h);
  }
  function draw() {
    const c = host.get(),
      end = c.chartEndTime;
    span = Math.min(+zoom.value, end);
    left = Math.min(Math.max(0, Math.round(left)), end - span);
    seek.max = String(Math.ceil(end));
    seek.value = String(left);
    when.max = String(Math.floor(end));
    el("editMode").textContent = host.advanced()
      ? "CHART EDITOR　/　VERY HARD"
      : "CHART EDITOR　/　HARD";
    const playable = host.six() ? c.notes.filter((n) => n.lane !== 0) : c.notes;
    const rating = estimateLevel(expandSlides(playable));
    highlight();
    btn("editRating").disabled = !rating;
    btn("editRating").textContent =
      (host.six() ? "6鍵 · 推定 " : "推定 ") +
      levelText(rating) +
      (rating ? "　難所 " + label(rating.peak.start) + " s へ" : "");
    btn("editRating").onclick = () => {
      if (rating) move(rating.peak.start - 1000);
    };
    btn("newVeryHard").hidden = !!c.veryHard || !c.notes.length;
    el("editorHeading").textContent =
      c.metadata.title + "  ·  " + c.notes.length + " notes";
    el("rangeLabel").textContent = label(left) + " – " + label(right()) + " s";
    btn("back").disabled = left <= 0;
    btn("ahead").disabled = right() >= end;
    btn("noteUndo").disabled = !host.history().canUndo;
    btn("noteRedo").disabled = !host.history().canRedo;
    btn("try").disabled = !segment(
      playable,
      c.chartEndTime,
      left,
      right(),
      false,
    );
    roll.draw(
      left,
      span,
      +snap.value,
      new Set(map.beats(left, right()).map(Math.round)),
      map.beats(left, right(), +snap.value || 1),
      selected,
    );
    overview();
    audioTools.draw();
    markTime();
  }
  function change(c: Chart, n?: Note) {
    stop();
    host.apply(c);
    fields(n);
    draw();
  }
  function history(direction: Direction) {
    stop();
    if (!host.moveHistory(direction)) return;
    fields();
    draw();
    hint("");
  }
  function makeNote(key: number, time: number, old?: Note): Note {
    const slide = kind === "Slide";
    const dest = +select("endLane").value;
    return {
      ...old,
      time,
      lane: key,
      type: kind,
      width: slide ? 1 : width.valueAsNumber,
      color:
        old?.type === kind
          ? old.color
          : kind === "Long"
            ? "#ffcf81"
            : "#8af7f3",
      duration: kind !== "Tap" ? hold.valueAsNumber : 0,
      endLane: slide
        ? dest === key && !old
          ? key === 6
            ? 5
            : key + 1
          : dest
        : undefined,
      requireRelease: kind === "Long" && release.checked,
    };
  }
  const roll = chartGrid({
    chart: host.get,
    names: host.names,
    snap: snappedTime,
    make: makeNote,
    hint,
    select(n) {
      fields(n);
      draw();
      hint("");
    },
    apply(chart, note) {
      change(chart, note);
      hint("");
    },
  });
  btn("put").onclick = () => {
    try {
      const n = makeNote(lane.selectedIndex, when.valueAsNumber, selected);
      const next = editNote(host.get(), selected, n);
      if (n.time < left || n.time > right()) left = n.time - span / 3;
      change(next, n);
      hint("");
    } catch (e) {
      hint((e as Error).message);
    }
  };
  btn("remove").onclick = () => {
    if (selected) {
      change(editNote(host.get(), selected));
      hint("削除しました。");
    }
  };
  btn("newNote").onclick = () => {
    fields();
    draw();
    hint("");
  };
  btn("noteUndo").onclick = () => history("undo");
  btn("noteRedo").onclick = () => history("redo");
  btn("shareChart").onclick = () => {
    stop();
    host.share();
  };
  btn("exportChart").onclick = () => {
    hint(host.export());
  };
  const cursor = el("playhead");
  function stop() {
    preview++;
    cancelAnimationFrame(animation);
    host.transport.stop();
    cursor.hidden = true;
    btn("listen").textContent = "試聴";
  }
  const record = liveEntry(host, (chart, first) => {
    host.apply(chart);
    move(first - span / 4);
    visibleRange();
  });
  btn("liveEntry").onclick = () => {
    stop();
    record(
      left,
      snap.selectedOptions[0].text,
      +snap.value ? snappedTime : undefined,
    );
  };
  btn("listen").onclick = async () => {
    if (!cursor.hidden) {
      stop();
      return;
    }
    const id = ++preview;
    btn("listen").textContent = "停止";
    cursor.hidden = false;
    cursor.style.bottom = "0";
    try {
      const started = await host.transport.play(left, right(), 80);
      if (id !== preview) return;
      if (!started) return stop();
      function frame() {
        if (id !== preview) return;
        if (!host.transport.active) return stop();
        const now = host.transport.time();
        if (now >= right()) {
          stop();
          return;
        }
        cursor.style.bottom = percent(Math.max(left, now));
        animation = requestAnimationFrame(frame);
      }
      frame();
    } catch {
      if (id === preview) {
        stop();
        hint("音源を再生できませんでした。");
      }
    }
  };
  function move(pos: number) {
    stop();
    left = pos;
    fields();
    draw();
    when.value = String(Math.round(left));
    markTime();
    hint("");
  }
  snap.onchange = draw;
  zoom.onchange = () => {
    stop();
    if (selected && selected.time >= left && selected.time <= right())
      left = selected.time - +zoom.value / 2;
    draw();
  };
  seek.oninput = () => move(+seek.value);
  btn("back").onclick = () => move(left - span);
  btn("ahead").onclick = () => move(left + span);
  let clip: ReturnType<typeof copyRange> | undefined;
  const from = input("rangeFrom"),
    to = input("rangeTo"),
    at = input("pasteAt");
  function visibleRange() {
    from.value = String(left);
    to.value = String(
      Math.floor(right()) + Number(right() === host.get().chartEndTime),
    );
    at.value = String(Math.floor(right()));
    highlight();
  }
  function highlight() {
    const a = from.valueAsNumber,
      b = to.valueAsNumber;
    const range = el("selectionBand");
    range.hidden =
      !el<HTMLDetailsElement>("rangeTools").open ||
      !(a < b && a < right() && b > left);
    if (!range.hidden) {
      range.style.bottom = percent(Math.max(left, a));
      range.style.height =
        ((Math.min(right(), b) - Math.max(left, a)) * 100) / span + "%";
    }
    el("rangeCount").textContent =
      host.get().notes.filter((n) => n.time >= a && n.time < b).length + " 個";
  }
  const band = document.createElement("div");
  band.id = "selectionBand";
  band.hidden = true;
  grid.prepend(band);
  el("rangeTools").ontoggle = highlight;
  from.oninput = to.oninput = highlight;
  btn("visibleRange").onclick = visibleRange;
  function safe(action: () => void) {
    return () => {
      try {
        action();
      } catch (error) {
        hint((error as Error).message);
      }
    };
  }
  btn("copyRange").onclick = safe(() => {
    clip = copyRange(host.get(), from.valueAsNumber, to.valueAsNumber);
    btn("pasteRange").disabled = false;
    hint(clip.notes.length + " 個をコピーしました。");
  });
  btn("mirrorRange").onclick = safe(() => {
    change(mirrorRange(host.get(), from.valueAsNumber, to.valueAsNumber));
    hint("中央6鍵を左右反転しました。");
  });
  btn("quantize").onclick = safe(() => {
    const div = +snap.value;
    if (!div) throw Error("「自由」以外のグリッドを選んでください。");
    const result = quantizeRange(
      host.get(),
      from.valueAsNumber,
      to.valueAsNumber,
      (t) => map.snap(t, div),
    );
    if (result.count) change(result.chart);
    hint(
      result.count
        ? result.count + " 個の始点を揃えました。「元に戻す」で一括で戻せます。"
        : "揃える必要のあるノーツはありません。",
    );
  });
  btn("pasteRange").onclick = safe(() => {
    const dest = at.valueAsNumber;
    const next = pasteRange(host.get(), clip!, dest);
    change(next);
    move(dest);
    hint(clip!.notes.length + " 個を貼り付けました。");
  });
  const list = select("timingList"),
    point = input("tempoAt"),
    bpm = input("tempoBpm"),
    speed = input("tempoSpeed");
  function refreshTempo(i: number) {
    audioTools.clear();
    const points = host.get().timingPoints;
    el("tempoCount").textContent = points.length + " 点";
    list.replaceChildren(
      new Option("＋ 新規", "-1"),
      ...points.map(
        (p, j) =>
          new Option(
            label(p.time) + " s · " + p.bpm + " BPM · ×" + p.speedMultiplier,
            String(j),
          ),
      ),
    );
    list.value = String(i);
    const p = points[i] ?? points.filter((x) => x.time <= left).at(-1)!;
    point.value = String(i < 0 ? Math.floor(left) : p.time);
    point.disabled = i === 0;
    bpm.value = String(p.bpm);
    speed.value = String(p.speedMultiplier);
    btn("tempoPut").textContent = i < 0 ? "追加" : "更新";
    btn("tempoRemove").disabled = i <= 0;
    btn("tempoUndo").disabled = !host.timingHistory().canUndo;
    btn("tempoRedo").disabled = !host.timingHistory().canRedo;
  }
  list.onchange = () => {
    const i = +list.value;
    if (i >= 0) move(host.get().timingPoints[i].time);
    refreshTempo(i);
  };
  btn("tempoHere").onclick = () => refreshTempo(-1);
  function timing(action: "save" | "delete" | Direction) {
    stop();
    let focus = 0;
    if (action === "undo" || action === "redo") host.timing(action);
    else {
      const i = +list.value,
        c = host.get(),
        timingPoints = c.timingPoints.filter((_, j) => i !== j);
      if (action === "save") {
        focus = point.valueAsNumber;
        timingPoints.push({
          ...c.timingPoints[i],
          time: focus,
          bpm: bpm.valueAsNumber,
          speedMultiplier: speed.valueAsNumber,
        });
      }
      host.timing(
        normalize({ ...c, timingPoints }, Math.ceil(c.chartEndTime))
          .timingPoints,
      );
    }
    const points = host.get().timingPoints;
    map = timelineMap(points);
    refreshTempo(points.findIndex((p) => p.time === focus));
    if (action === "save") move(focus);
    else draw();
    hint("拍線とスクロールを更新しました。");
  }
  for (const [id, action] of [
    ["tempoPut", "save"],
    ["tempoRemove", "delete"],
    ["tempoUndo", "undo"],
    ["tempoRedo", "redo"],
  ] as const)
    btn(id).onclick = safe(() => timing(action));
  function close() {
    stop();
    dialog.close();
  }
  btn("editorClose").onclick = close;
  btn("newVeryHard").onclick = () => {
    stop();
    try {
      host.duplicate();
    } catch (e) {
      hint((e as Error).message);
      return;
    }
    fields();
    draw();
    hint("VERY HARD を作成しました。");
  };
  dialog.oncancel = () => stop();
  dialog.onclose = () => {
    if (!dialog.open) audioTools.reset();
  };
  const details = el<HTMLDialogElement>("chartInfo");
  btn("openChartInfo").onclick = () => {
    stop();
    const metadata = host.get().metadata;
    for (const key of infoKeys) {
      const value = metadata[key];
      input("info-" + key).value = value ?? "";
    }
    el("infoStatus").textContent = "";
    details.showModal();
  };
  btn("cancelInfo").onclick = () => details.close();
  el("infoForm").onsubmit = (e) => {
    e.preventDefault();
    const metadata = host.get().metadata;
    const fields: Partial<ChartInfo> = {};
    for (const key of infoKeys) {
      const value = input("info-" + key).value;
      if (value !== (metadata[key] ?? "")) fields[key] = value;
    }
    if (!Object.keys(fields).length) {
      details.close();
      return;
    }
    try {
      host.metadata({ title: metadata.title, ...fields });
    } catch (error) {
      el("infoStatus").textContent = (error as Error).message;
      return;
    }
    details.close();
    draw();
    hint("曲・譜面情報を更新しました。");
  };
  btn("try").onclick = () => {
    close();
    host.play(left, right());
  };
  window.addEventListener("blur", () => {
    if (dialog.open && !el<HTMLDialogElement>("entry").open) stop();
  });
  window.addEventListener("resize", () => {
    if (dialog.open) {
      overview();
      audioTools.draw();
    }
  });
  return {
    reset() {
      clip = undefined;
      btn("pasteRange").disabled = true;
      left = 0;
      fields();
      kind = "Tap";
      width.value = "1";
      release.checked = false;
      when.value = "0";
      hold.value = "500";
      lane.selectedIndex = 0;
      limits();
    },
    open() {
      const labels = host.names();
      labels.forEach((name, i) => {
        const display = !i && host.six() ? "光" : name;
        el("laneLabels").children[i].textContent = display;
        lane.options[i].textContent =
          !i && host.six()
            ? "Aurora（自動）"
            : name === "SPACE"
              ? "Space"
              : name;
      });
      const dest = select("endLane");
      dest.replaceChildren(
        ...labels.slice(1).map((name, i) => new Option(name, String(i + 1))),
      );
      dest.value = "2";
      map = timelineMap(host.get().timingPoints);
      refreshTempo(0);

      dialog.showModal();
      void audioTools.open();
      roll.reset();
      visibleRange();
    },
  };
}
