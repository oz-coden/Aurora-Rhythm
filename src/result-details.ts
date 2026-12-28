import type { Result } from "./rules.ts";
import { patterns } from "./results.ts";
import { $, clock, set } from "./ui.ts";

const fmt = (n: number) => n.toLocaleString("en-US");
export function showComparison({
  previousBest,
  scores,
}: {
  previousBest?: number;
  scores: number[];
}) {
  const last = scores.at(-1)!;
  const delta = last - (previousBest ?? 0);
  set(
    "bestDelta",
    previousBest === undefined
      ? "初回記録"
      : delta === 0
        ? "自己ベストと同点"
        : delta > 0
          ? "自己ベスト更新　+" + fmt(delta) + " 点"
          : "自己ベストまであと " + fmt(-delta) + " 点",
  );
  $("bestDelta").hidden = false;
  if (scores.length < 2) return;
  $("scoreHistory").hidden = false;
  set("trendFirst", fmt(scores[0]) + " 点");
  set("trendLast", "今回　" + fmt(last) + " 点");
  const low = Math.min(...scores),
    high = Math.max(...scores);
  set(
    "trendCaption",
    "直近" +
      scores.length +
      "回（左から古い順）　最低 " +
      fmt(low) +
      " / 最高 " +
      fmt(high),
  );
  const plot = $("scorePlot");
  plot.setAttribute("aria-label", "得点の推移　" + scores.map(fmt).join("、"));
  const ns = "http://www.w3.org/2000/svg";
  const line = document.createElementNS(ns, "polyline");
  plot.replaceChildren(line);
  const points = scores.map((score, i) => {
    const x = 6 + (308 * i) / (scores.length - 1);
    const y =
      38 - (60 * (score - (low + high) / 2)) / Math.max(50000, high - low);
    const dot = document.createElementNS(ns, "circle");
    dot.setAttribute("cx", String(x));
    dot.setAttribute("cy", String(y));
    dot.setAttribute("r", i === scores.length - 1 ? "4.5" : "3");
    const title = document.createElementNS(ns, "title");
    title.textContent = fmt(score) + " 点";
    dot.append(title);
    plot.append(dot);
    return [x, y].join(",");
  });
  line.setAttribute("points", points.join(" "));
}

export function showPatterns(result: Result, practice: (time: number) => void) {
  const rows = $("patternRows");
  rows.replaceChildren();
  function cell(text: string) {
    const e = document.createElement("span");
    e.textContent = text;
    rows.append(e);
  }
  ["配置", "対象", "GOOD", "MISS", "練習"].forEach(cell);
  for (const { name, total, good, miss, practiceAt } of patterns(result)) {
    [name, String(total), String(good), String(miss)].forEach(cell);
    if (practiceAt === undefined) {
      cell("—");
      continue;
    }
    const button = document.createElement("button");
    button.textContent = clock(practiceAt) + " ›";
    button.setAttribute(
      "aria-label",
      name + " " + clock(practiceAt) + " 付近を練習",
    );
    button.onclick = () => practice(practiceAt);
    rows.append(button);
  }
}
