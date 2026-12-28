import { segment } from "./section.ts";
import type { Direction } from "./document.ts";
import { estimateLevel, levelText } from "./rating.ts";
import { editNote, lanes } from "./chart.ts";
import { timelineMap } from "./timing.ts";
import type { Chart, Note } from "./rules.ts";
import type { Transport } from "./transport.ts";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const input = (id: string) => el<HTMLInputElement>(id);
const btn = (id: string) => el<HTMLButtonElement>(id);
const select = (id: string) => el<HTMLSelectElement>(id);
const label = (ms: number) => (ms / 1000).toFixed(3);
const help =
  "空いた場所をクリックで追加。ノーツを選ぶと、移動・変更・削除できます。";
type Host = {
  get: () => Chart;
  advanced: () => boolean;
  six: () => boolean;
  names: () => string[];
  duplicate: () => void;
  wave: () => number[];
  history: () => { canUndo: boolean; canRedo: boolean };
  moveHistory: (direction: Direction) => boolean;
  apply: (c: Chart) => void;
  play: (ms: number) => void;
  export: () => string;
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
      width.value = String(n.width);
      hold.value = String(n.duration || 500);
      release.checked = !!n.requireRelease;
    }
    btn("put").textContent = n ? "更新" : "追加";
    btn("remove").disabled = btn("newNote").disabled = !n;
    limits();
  }
  function limits() {
    hold.disabled = release.disabled = kind.value !== "Long";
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
    span = Math.min(4000, end);
    left = Math.min(Math.max(0, Math.round(left)), end - span);
    seek.max = String(Math.ceil(end));
    seek.value = String(left);
    when.max = String(Math.floor(end));
    el("editMode").textContent = host.advanced()
      ? "CHART EDITOR　/　VERY HARD"
      : "CHART EDITOR　/　HARD";
    const playable = host.six() ? c.notes.filter((n) => n.lane !== 0) : c.notes;
    const rating = estimateLevel(playable);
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
    for (const time of map.beats(left, right())) {
      const b = document.createElement("i");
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
      b.onclick = (e) => {
        e.stopPropagation();
        fields(n);
        draw();
        hint(name + "　変更後は「更新」を押してください。");
      };
      graphics.append(b);
    }
    overview();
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
    hint(help);
  }
  function place(old?: Note) {
    try {
      const type = kind.value === "Long" ? "Long" : "Tap",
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
        duration: type === "Long" ? hold.valueAsNumber : 0,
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
          "しました。" +
          (!n.lane ? "「光を編集」で色と光を変更できます。" : ""),
      );
    } catch (e) {
      hint((e as Error).message);
    }
  }
  grid.onclick = (e) => {
    const box = grid.getBoundingClientRect();
    const time = map.snap(
      left + ((e.clientX - box.left) * span) / box.width,
      +select("snap").value,
    );
    when.value = String(
      Math.max(0, Math.min(Math.floor(host.get().chartEndTime), time)),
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
    hint(help);
  };
  btn("noteUndo").onclick = () => history("undo");
  btn("noteRedo").onclick = () => history("redo");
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
    when.value = String(left);
    hint(help);
  }
  seek.oninput = () => move(+seek.value);
  btn("back").onclick = () => move(left - span);
  btn("ahead").onclick = () => move(left + span);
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
    hint("VERY HARD を編集中です。HARD の配置と成功時の光は変わりません。");
  };
  dialog.oncancel = () => stop();
  btn("try").onclick = () => {
    close();
    host.play(left);
  };
  window.addEventListener("blur", () => {
    if (dialog.open) stop();
  });
  window.addEventListener("resize", () => {
    if (dialog.open) overview();
  });
  return {
    reset() {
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
      map = timelineMap(host.get().timingPoints);
      dialog.showModal();
      fields();
      draw();
      hint(help);
    },
  };
}
