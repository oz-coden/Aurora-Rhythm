import type { Note } from "./rules.ts";
import { estimateLevel } from "./rating.ts";
import { $, button, field, set, clock } from "./ui.ts";

export type Drill = {
  from: number;
  to: number;
  rate: number;
  loop: boolean;
  pass: number;
  previous?: number;
};
export function segment(notes: Note[], duration: number, a: number, b: number) {
  if (
    !Number.isFinite(a) ||
    !Number.isFinite(b) ||
    a < 0 ||
    b > duration ||
    b - a < Math.min(250, duration)
  )
    return;
  // Boundary holds are included as a whole. Do not pick up new notes from
  // the extra lead or tail added solely to finish those holds.
  const chosen = notes.filter(
    (n) =>
      (n.time < b || (b === duration && n.time === b)) &&
      (n.time >= a || n.time + n.duration > a),
  );
  if (!chosen.length) return;
  let start = a,
    stop = b;
  for (const n of chosen) {
    start = Math.min(start, n.time);
    stop = Math.max(stop, n.time + n.duration);
  }
  return { start, stop, chosen };
}

// Copy only the requested practice slice. A lower PCM sample rate stretches
// playback. Preserve the exact source-to-chart ratio after integer rounding.
export function practicePcm(
  buffer: AudioBuffer,
  from: number,
  until: number,
  rate: number,
) {
  const hz = buffer.sampleRate;
  const first = Math.max(0, Math.round((from * hz) / 1000));
  const limit = Math.min(buffer.length, Math.ceil((until * hz) / 1000));
  if (first >= limit) throw Error("empty slice");
  const sampleRate = Math.round(hz * rate);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => {
    const data = buffer.getChannelData(i).slice(first, limit);
    for (let j = 0; j < data.length; j++)
      data[j] = Math.min(1, Math.max(-1, data[j]));
    return data;
  });
  return {
    source: { sampleRate, channels },
    rate: sampleRate / hz,
    offset: (first * 1000) / hz,
  };
}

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
  function open(preset: "all" | "peak" | "weak" = "all") {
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
    if (preset === "weak" && weak !== undefined) around(weak);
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
