import type { Note } from "./rules.ts";
import { estimateLevel } from "./rating.ts";
import { $, button, field, set, clock } from "./ui.ts";

import { segment, type Drill } from "./section.ts";

export function setupPractice(
  get: () => { notes: Note[]; duration: number; weak?: number },
  play: (plan: Drill) => void,
) {
  const dialog = $<HTMLDialogElement>("drill"),
    from = field("drillFrom"),
    to = field("drillTo"),
    left = field("fromSlider"),
    right = field("toSlider"),
    rate = field("practiceRate");
  let duration = 0,
    notes: Note[] = [],
    peak = 0,
    weak: number | undefined;
  const ms = (f: HTMLInputElement) => Math.round(f.valueAsNumber * 1000);
  function refresh() {
    const a = ms(from),
      b = ms(to),
      res = segment(notes, duration, a, b);
    left.value = String(Number.isFinite(a) ? a : 0);
    right.value = String(Number.isFinite(b) ? b : duration);
    const stripe = $("chosenRange");
    stripe.hidden = !res;
    if (res) {
      stripe.style.left = (res.start / duration) * 100 + "%";
      stripe.style.width = ((res.stop - res.start) / duration) * 100 + "%";
    }
    set("rateValue", (+rate.value / 100).toFixed(2) + "×");
    set(
      "drillInfo",
      res
        ? "実際の区間　" +
            (res.start / 1000).toFixed(3) +
            " – " +
            (res.stop / 1000).toFixed(3) +
            " 秒　·　" +
            res.chosen.length +
            " ノーツ"
        : "ノーツを含む区間を0.25秒以上で指定してください。",
    );
    button("drillStart").disabled = !res;
  }
  function choose(a: number, b: number) {
    from.value = (Math.max(0, Math.round(a)) / 1000).toFixed(3);
    to.value = (Math.min(duration, Math.round(b)) / 1000).toFixed(3);
    refresh();
  }
  const around = (center: number) => choose(center - 1800, center + 1800);
  function open(preset: "all" | "peak" | "weak" | number = "all") {
    const v = get();
    const r = estimateLevel(v.notes);
    if (!r) return;
    const same = notes === v.notes;
    duration = v.duration;
    notes = v.notes;
    weak = v.weak;
    peak = Math.min(duration - 1000, r.peak.start + 1000);
    from.max = to.max = String(duration / 1000);
    left.max = right.max = String(duration);
    set("drillDuration", clock(duration));
    button("drillWeak").hidden = weak === undefined;
    const bins = new Array<number>(72).fill(0);
    for (const n of notes)
      bins[Math.min(71, Math.floor((n.time / duration) * 72))]++;
    const biggest = Math.max(...bins);
    $("drillBars").replaceChildren(
      ...bins.map((n) => {
        const b = document.createElement("i");
        b.style.height = Math.max(4, (n / biggest) * 100) + "%";
        return b;
      }),
    );
    if (typeof preset === "number") around(preset);
    else if (preset === "weak" && weak !== undefined) around(weak);
    else if (preset === "peak") around(peak);
    else if (!same) choose(0, duration);
    else refresh();
    dialog.showModal();
  }
  from.oninput = to.oninput = rate.oninput = refresh;
  left.oninput = () =>
    choose(Math.min(+left.value, +right.value - 250), +right.value);
  right.oninput = () =>
    choose(+left.value, Math.max(+left.value + 250, +right.value));
  button("drillWhole").onclick = () => choose(0, duration);
  button("drillPeak").onclick = () => around(peak);
  button("drillWeak").onclick = () => {
    if (weak !== undefined) around(weak);
  };
  button("drillStart").onclick = () => {
    const a = ms(from),
      b = ms(to);
    if (!segment(notes, duration, a, b)) return;
    dialog.close();
    play({
      from: a,
      to: b,
      rate: +rate.value / 100,
      loop: field("loop").checked,
      pass: 1,
    });
  };
  button("drillClose").onclick = () => dialog.close();
  button("practice").onclick = () => open();
  button("setupPeak").onclick = () => {
    $<HTMLDialogElement>("analysis").close();
    open("peak");
  };
  return open;
}
