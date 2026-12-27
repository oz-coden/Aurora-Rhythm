import { estimateLevel, levelText, windowMs } from "./rating.ts";
import { $, button, clock, set } from "./ui.ts";
import type { Note } from "./rules.ts";

function precise(ms: number) {
  return clock(ms) + "." + String(Math.floor(ms % 1000)).padStart(3, "0");
}

export function analysis(practice: (center: number) => void) {
  const dialog = $<HTMLDialogElement>("analysis"),
    open = button("openRating");
  let center = 0;
  open.onclick = () => dialog.showModal();
  button("closeRating").onclick = () => dialog.close();
  button("practicePeak").onclick = () => {
    dialog.close();
    practice(center);
  };
  return (notes: Note[], title: string, duration: number) => {
    const r = estimateLevel(notes);
    open.hidden = !r;
    if (!r) return;
    set("levelNumber", "推定 " + levelText(r));
    set("levelTitle", title);
    set("reportLevel", String(r.level));
    set("reportHold", String(r.holds));
    set("reportChord", String(r.chords));
    set("reportRepeat", String(r.repeats));
    set("reportOverlap", String(r.overlaps));
    set("reportMax", r.maxChord + " 鍵");
    set("reportGap", r.shortest === null ? "—" : r.shortest + " ms");
    const start = Math.min(r.peak.start, Math.max(0, duration - windowMs)),
      end = Math.min(duration, start + windowMs);
    center = (start + end) / 2;
    set("peakRange", precise(start) + " – " + precise(end));
    set("peakCount", r.peak.heads + " ノーツ");
    set("reportEnd", clock(duration));
    const graph = $("density");
    graph.replaceChildren();
    const bins = new Array(64).fill(0);
    for (const n of notes)
      bins[
        Math.min(bins.length - 1, Math.floor((n.time * bins.length) / duration))
      ]++;
    const most = Math.max(...bins);
    bins.forEach((count, i) => {
      const bar = document.createElement("i");
      bar.style.height = Math.max(3, (100 * count) / most) + "%";
      if (
        ((i + 1) * duration) / bins.length > start &&
        (i * duration) / bins.length < end
      )
        bar.className = "peak";
      graph.append(bar);
    });
    return r.level;
  };
}
