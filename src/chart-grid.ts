import { alignCues, editNote, freeAt } from "./chart.ts";
import { pasteRange, sharesLane } from "./arrangement.ts";
import type { Chart, Note } from "./rules.ts";
import { $, button, selected } from "./ui.ts";

type GridHost = {
  chart: () => Chart;
  names: () => string[];
  snap: (ms: number) => number;
  make: (lane: number, time: number) => Note;
  select: (note?: Note) => void;
  apply: (chart: Chart, note?: Note) => void;
  hint: (message: string) => void;
};

function overlaps(a: Note, b: Note) {
  if (freeAt(a) <= b.time || freeAt(b) <= a.time) return false;
  return sharesLane(a, b);
}

// The start of the interval is at the bottom, next to the keys.
function position(el: HTMLElement, n: Note, start: number, span: number) {
  const dest = n.type === "Slide" ? n.endLane! : n.lane;
  const columns =
    n.type === "Slide" ? Math.abs(dest - n.lane) + 1 : n.lane ? n.width : 1;
  el.style.left = "calc(" + (100 * Math.min(n.lane, dest)) / 7 + "% + 3px)";
  el.style.width = "calc(" + (100 * columns) / 7 + "% - 6px)";
  el.style.bottom =
    "calc(" + (100 * (n.time - start)) / span + "% - var(--cap) / 2)";
  el.style.height = "calc(" + (100 * n.duration) / span + "% + var(--cap))";
  if (n.type === "Slide") {
    el.style.setProperty("--end-width", 100 / columns + "%");
    el.classList.toggle("reverse", dest < n.lane);
  }
}

export function chartGrid(host: GridHost) {
  const grid = $("grid"),
    layer = $("glyphs");
  const notes = new WeakMap<Element, Note>();
  const add = button("paintNotes"),
    erase = button("eraseNotes");
  let start = 0,
    span = 1,
    deleting = false,
    free = false;

  function draw(
    from: number,
    length: number,
    divisions: number,
    beats: Set<number>,
    ticks: number[],
    current?: Note,
  ) {
    cancel();
    start = from;
    span = length;
    free = !divisions;
    layer.replaceChildren();
    const chart = host.chart(),
      names = host.names();
    const colors = new Map(chart.auroraCues.map((c) => [c.time, c.color]));
    for (const time of ticks) {
      const tick = document.createElement("i");
      tick.className = beats.has(Math.round(time)) ? "beat" : "subdivision";
      tick.style.bottom = (100 * (time - start)) / span + "%";
      layer.append(tick);
    }
    for (const n of chart.notes) {
      if (n.time > start + span) break;
      if (n.time + n.duration < start) continue;
      const b = document.createElement("button");
      notes.set(b, n);
      b.title =
        names[n.lane] +
        (n.type === "Slide" ? " → " + names[n.endLane!] : "") +
        " · " +
        n.time +
        " ms" +
        (n.duration ? " / " + n.duration + " ms" : "");
      b.setAttribute("aria-label", b.title);
      selected(b, n === current);
      b.className = "glyph " + n.type;
      b.style.setProperty(
        "--c",
        n.type === "Slide"
          ? "#ce9aff"
          : !n.lane
            ? (colors.get(n.time) ?? n.color)
            : n.color,
      );
      position(b, n, start, span);
      b.onclick = (e) => {
        if (e.detail !== 0) return; // Pointer gestures commit on release.
        if (deleting) host.apply(editNote(chart, n));
        else host.select(n);
      };
      layer.append(b);
    }
  }

  function mode(remove: boolean) {
    deleting = remove;
    selected(add, !remove);
    selected(erase, remove);
    grid.classList.toggle("erase", remove);
    $("noteTypes").inert = remove;
    button("put").disabled = remove;
    host.select();
  }
  // Chromium can suppress the click immediately after a grid drag. Accept
  // a primary touch released on the same button, never a drag or a cancel.
  function modeButton(el: HTMLButtonElement, remove: boolean) {
    let press: PointerEvent | undefined;
    el.onpointerdown = (e) => {
      if (e.pointerType === "touch" && e.isPrimary) press = e;
    };
    el.onpointercancel = (e) => {
      if (press?.pointerId === e.pointerId) press = undefined;
    };
    el.onpointerup = (e) => {
      if (!press || press.pointerId !== e.pointerId) return;
      const distance = Math.hypot(
        e.clientX - press.clientX,
        e.clientY - press.clientY,
      );
      press = undefined;
      if (
        distance < 10 &&
        el.contains(document.elementFromPoint(e.clientX, e.clientY))
      )
        mode(remove);
    };
    // Retain keyboard and mouse activation without handling the same tap twice.
    el.onclick = (e) => {
      if (e.pointerType !== "touch" || deleting !== remove) mode(remove);
    };
  }
  modeButton(add, false);
  modeButton(erase, true);
  grid.oncontextmenu = (e) => e.preventDefault();

  // A stroke only changes the preview until release. Cancelling a gesture
  // never creates a history entry or saves a partial edit.
  let gesture:
    | {
        id: number;
        move: (e: PointerEvent) => void;
        finish: (e: PointerEvent) => void;
      }
    | undefined;
  function cancel() {
    if (!gesture) return;
    const { id } = gesture;
    gesture = undefined;
    if (grid.hasPointerCapture(id)) grid.releasePointerCapture(id);
    layer.querySelectorAll(".pending").forEach((el) => el.remove());
    layer
      .querySelectorAll(".faded")
      .forEach((el) => el.classList.remove("faded"));
  }
  function ghost(n: Note) {
    const el = document.createElement("div");
    el.className = "glyph pending " + n.type;
    el.style.setProperty("--c", n.type === "Slide" ? "#ce9aff" : n.color);
    position(el, n, start, span);
    layer.append(el);
    return el;
  }
  grid.onpointerdown = (e) => {
    if (gesture || !e.isPrimary || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault();
    const box = grid.getBoundingClientRect();
    const laneAt = (x: number) =>
      Math.min(6, Math.max(0, Math.floor((7 * (x - box.left)) / box.width)));
    const ms = span / box.height;
    const chart = host.chart();
    const remove = deleting || e.button === 2;
    // A tap can be wider than a note, especially at the interval edges.
    // Only extend touch hits within the same snapped time and column.
    function hit(x: number, y: number) {
      const direct = document.elementFromPoint(x, y);
      if (e.pointerType !== "touch" || free || (direct && notes.has(direct)))
        return direct;
      const time = host.snap(start + (box.bottom - y) * ms);
      for (const offset of [-4, 4, -8, 8]) {
        const el = document.elementFromPoint(x, y + offset);
        if (el && notes.get(el)?.time === time) return el;
      }
      return null;
    }
    const target = hit(e.clientX, e.clientY) ?? grid;
    const source = remove ? undefined : notes.get(target);
    const removed = new Set<Note>(),
      added: Note[] = [];
    const seen = new Set<string>();
    let x = e.clientX,
      y = e.clientY;
    let dragged = false,
      moved: Note | undefined,
      preview: HTMLElement | undefined;
    const inside = (p: PointerEvent) =>
      p.clientX >= box.left &&
      p.clientX < box.right &&
      p.clientY >= box.top &&
      p.clientY < box.bottom;
    function visit(px: number, py: number) {
      if (remove) {
        const el = hit(px, py);
        const n = el && notes.get(el);
        if (el && n) {
          removed.add(n);
          el.classList.add("faded");
        }
        return;
      }
      const lane = laneAt(px);
      const time = host.snap(start + (box.bottom - py) * ms);
      // With snapping off, avoid creating a note for every pixel of drift.
      const key = free ? String(lane) : lane + "/" + time;
      if (seen.has(key)) return;
      seen.add(key);
      const n = host.make(lane, time);
      if (
        added.some((a) => overlaps(a, n)) ||
        chart.notes.some((a) => overlaps(a, n))
      )
        return;
      added.push(n);
      ghost(n);
    }
    function move(p: PointerEvent) {
      if (!inside(p)) return;
      const dy = e.clientY - p.clientY;
      if (!dragged && Math.hypot(p.clientX - e.clientX, dy) < 5) return;
      dragged = true;
      if (source) {
        const dx = laneAt(p.clientX) - laneAt(e.clientX);
        moved = {
          ...source,
          lane: source.lane + dx,
          time:
            Math.abs(dy) < 4 ? source.time : host.snap(source.time + dy * ms),
        };
        if (source.type === "Slide") moved.endLane = source.endLane! + dx;
        target.classList.add("faded");
        preview ??= ghost(moved);
        position(preview, moved, start, span);
        return;
      }
      // Sample the crossed cells too when the browser coalesces pointer events.
      const steps = Math.ceil(
        Math.max(
          Math.abs(p.clientX - x) / 4,
          Math.abs(p.clientY - y) / Math.min(4, 20 / ms),
        ),
      );
      for (let i = 1; i <= steps; i++)
        visit(
          x + ((p.clientX - x) * i) / steps,
          y + ((p.clientY - y) * i) / steps,
        );
      x = p.clientX;
      y = p.clientY;
    }
    function finish(p: PointerEvent) {
      if (!inside(p)) return;
      move(p);
      if (source) {
        if (
          !moved ||
          (moved.lane === source.lane && moved.time === source.time)
        )
          return host.select(source);
        host.apply(editNote(chart, source, moved), moved);
      } else if (removed.size) {
        const notes = chart.notes.filter((n) => !removed.has(n));
        host.apply({
          ...chart,
          notes,
          auroraCues: alignCues(notes, chart.auroraCues),
        });
      } else if (added.length === 1) {
        host.apply(editNote(chart, undefined, added[0]), added[0]);
      } else if (added.length) {
        host.apply(pasteRange(chart, { notes: added, auroraCues: [] }, 0));
      } else if (!remove) {
        host.hint("この位置にはすでにノーツがあります。");
      }
    }
    grid.setPointerCapture(e.pointerId);
    gesture = { id: e.pointerId, move, finish };
    if (!source) visit(x, y);
  };
  grid.onpointermove = (e) => {
    if (gesture?.id === e.pointerId) gesture.move(e);
  };
  grid.onpointerup = (e) => {
    if (gesture?.id !== e.pointerId) return;
    try {
      gesture.finish(e);
    } catch (err) {
      host.hint((err as Error).message);
    } finally {
      cancel();
    }
  };
  grid.onlostpointercapture = grid.onpointercancel = (e) => {
    if (gesture?.id === e.pointerId) cancel();
  };
  window.addEventListener("blur", cancel);
  window.addEventListener("resize", cancel);
  $("editor").addEventListener("close", cancel);
  return { draw, reset: () => mode(false) };
}
