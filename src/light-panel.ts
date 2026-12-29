import { barPeak } from "./waveform.ts";
import type { Cue } from "./rules.ts";
import { colors, forms } from "./light.ts";
import { $, field, set, selected, clock } from "./ui.ts";

export function lightPanel(
  choose: (i: number) => void,
  change: (patch: Partial<Cue>, commit?: boolean) => void,
  commit: () => void,
) {
  let markers: HTMLButtonElement[] = [],
    stones: HTMLElement[] = [];
  function reset(cues: Cue[], duration: number) {
    $("markers").replaceChildren();
    $("stones").replaceChildren();
    markers = cues.map((c, i) => {
      const b = document.createElement("button");
      b.style.left = (c.time / duration) * 100 + "%";
      b.title = clock(c.time) + " の光を編集 (" + (i + 1) + ")";
      b.setAttribute("aria-label", b.title);
      b.append(document.createElement("i"));
      b.onclick = () => choose(i);
      $("markers").append(b);
      return b;
    });
    stones = cues.map(() => {
      const b = document.createElement("i");
      $("stones").append(b);
      return b;
    });
  }
  const swatches = colors.map((col, i) => {
    const b = document.createElement("button");
    const name = [
      "ミント",
      "氷色",
      "空色",
      "すみれ",
      "藤色",
      "桜色",
      "夕焼け",
      "金色",
    ][i];
    b.title = name;
    b.setAttribute("aria-label", name);
    b.style.setProperty("--c", col);
    b.onclick = () => change({ color: col });
    $("swatches").append(b);
    return b;
  });
  const shapes = Object.entries(forms).map(([shape, name]) => {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => change({ shape: shape as Cue["shape"] });
    $("shapes").append(b);
    return b;
  });
  field("strength").oninput = () => {
    change({ strength: +field("strength").value }, false);
  };
  field("strength").onchange = commit;

  function sync(cues: Cue[], index: number, locked: boolean) {
    const cue = cues[index];
    if (cues.length) {
      set("cueTime", clock(cue.time) + " · " + (index + 1) + "/" + cues.length);
      set("amount", cue.strength + "%");
      field("strength").value = String(cue.strength);
    }
    swatches.forEach((b, i) => selected(b, colors[i] === cue?.color));
    shapes.forEach((b, i) => selected(b, Object.keys(forms)[i] === cue?.shape));
    for (const b of [...markers, ...swatches, ...shapes]) b.disabled = locked;
  }
  function timeline(
    wave: number[],
    duration: number,
    tintAt: (ms: number) => string,
    cues: Cue[],
    index: number,
  ) {
    const el = $<HTMLCanvasElement>("wave");
    const w = (el.width = Math.round(el.clientWidth * 2)),
      h = (el.height = Math.round(el.clientHeight * 2)),
      ctx = el.getContext("2d")!;
    const n = Math.min(wave.length, Math.floor(w / 6));
    for (let i = 0; i < n; i++) {
      const y = barPeak(wave, i, n) * h * 0.91;
      ctx.fillStyle = tintAt((i / n) * duration) + "99";
      ctx.fillRect(
        (i * w) / n,
        (h - y) / 2,
        Math.max(1, w / n - 2.6),
        Math.max(1, y),
      );
    }
    markers.forEach((b, i) => {
      b.style.setProperty("--c", cues[i].color);
      stones[i].style.setProperty("--c", cues[i].color);
      b.classList.toggle("current", index === i);
    });
  }
  return {
    reset,
    sync,
    timeline,
    get stones() {
      return stones;
    },
  };
}
