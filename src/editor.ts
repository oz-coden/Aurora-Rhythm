import { liveEntry } from "./live-entry.ts";
import { editorAudio } from "./editor-audio.ts";
import { segment } from "./section.ts";
import type { Direction } from "./document.ts";
import { estimateLevel, levelText } from "./rating.ts";
import { expandSlides } from "./slides.ts";
import {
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
    kind = select("kind"),
    width = input("width"),
    hold = input("hold"),
    release = input("release");
  const hint = (s: string) => (el("editHint").textContent = s);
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
    mark.style.left = "min(" + percent(time) + ", calc(100% - 2px))";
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
      kind.value = n.type;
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
    const slide = kind.value === "Slide";
    hold.disabled = kind.value === "Tap";
    release.disabled = kind.value !== "Long";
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
  lane.onchange = kind.onchange = limits;
  function overview() {
    const canvas = el<HTMLCanvasElement>("overview");
    const ctx = canvas.getContext("2d")!,
      wave = host.wave();
    const w = (canvas.width = canvas.clientWidth * 2),
      h = (canvas.height = canvas.clientHeight * 2);
    const song = host.get().chartEndTime;
    const n = Math.min(Math.floor(w / 5), wave.length);
    for (let i = 0; i < n; i++) {
      const height = Math.max(2, wave[Math.floor((wave.length * i) / n)] * h);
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
    const graphics = el("glyphs");
    graphics.replaceChildren();
    const divisions = +snap.value || 1;
    const beats = new Set(map.beats(left, right()).map(Math.round));
    for (const time of map.beats(left, right(), divisions)) {
      const b = document.createElement("i");
      b.className = beats.has(Math.round(time)) ? "beat" : "subdivision";
      b.style.left = percent(time);
      graphics.append(b);
    }
    for (const n of c.notes) {
      if (n.time > right()) break;
      if (n.time + n.duration < left) continue;
      const b = document.createElement("button");
      const aura = !n.lane;
      const name =
        host.names()[n.lane] +
        (n.type === "Slide" ? " → " + host.names()[n.endLane!] : "") +
        " · " +
        n.time +
        " ms" +
        (n.duration ? " / " + n.duration + " ms" : "");
      b.title = name;
      b.setAttribute("aria-label", name);
      b.setAttribute("aria-pressed", String(n === selected));
      const start = Math.max(n.time, left);
      b.style.left =
        "clamp(0px, calc(" + percent(start) + " - 4px), 100% - 10px)";
      b.style.width =
        "calc(" +
        (100 * Math.max(0, n.time + n.duration - start)) / span +
        "% + 9px)";
      b.style.top = "calc(" + (n.lane * 100) / 7 + "% + 5px)";
      b.style.height = "calc(" + ((aura ? 1 : n.width) * 100) / 7 + "% - 10px)";
      b.style.setProperty(
        "--c",
        aura ? c.auroraCues.find((x) => x.time === n.time)!.color : n.color,
      );
      if (n.type === "Slide") {
        b.textContent =
          (n.endLane! > n.lane ? "→ " : "← ") + host.names()[n.endLane!];
        b.style.background = "#cfafff";
      }
      b.onclick = (e) => {
        e.stopPropagation();
        fields(n);
        draw();
        hint(name + "　変更後は「更新」を押してください。");
      };
      graphics.append(b);
    }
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
  function place(old?: Note) {
    try {
      const type = kind.value as Note["type"],
        time = when.valueAsNumber;
      const n: Note = {
        ...old,
        time,
        lane: lane.selectedIndex,
        type,
        width: width.valueAsNumber,
        color:
          old?.type === type
            ? old.color
            : type === "Long"
              ? "#ffcf81"
              : "#8af7f3",
        duration: type !== "Tap" ? hold.valueAsNumber : 0,
        endLane: type === "Slide" ? +select("endLane").value : undefined,
        requireRelease: type === "Long" && release.checked,
      };
      const next = editNote(host.get(), old, n);
      if (time < left || time > right()) left = time - span / 3;
      change(next, n);
      hint(
        host.names()[n.lane] +
          "　" +
          n.time +
          " ms に" +
          (old ? "更新" : "配置") +
          "しました。",
      );
    } catch (e) {
      hint((e as Error).message);
    }
  }
  grid.onclick = (e) => {
    const box = grid.getBoundingClientRect();
    when.value = String(
      snappedTime(left + ((e.clientX - box.left) * span) / box.width),
    );
    lane.selectedIndex = Math.max(
      0,
      Math.min(6, Math.floor(((e.clientY - box.top) * 7) / box.height)),
    );
    limits();
    place();
  };
  btn("put").onclick = () => place(selected);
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
    cursor.style.left = "0";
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
        cursor.style.left = percent(Math.max(left, now));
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
      range.style.left = percent(Math.max(left, a));
      range.style.width =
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
      kind.value = "Tap";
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
      fields();
      draw();
      visibleRange();
      hint("");
    },
  };
}
