import { $, button, selected, set } from "./ui.ts";
import { showPatterns } from "./result-details.ts";
import { compareLevels } from "./rating-check.ts";
import { levelText, estimateLevel } from "./rating.ts";
import {
  accuracy,
  certification,
  chartLabel,
  distribution,
  lightProgress,
  marks,
  totals,
  milestones,
  rankFor,
  nextRank,
  clearScore,
  outcome,
  type Progress,
} from "./results.ts";
import {
  resolveDifficulty,
  playNotes,
  performanceKey,
  type Difficulty,
} from "./performance.ts";
import { type Chart, type Result } from "./rules.ts";
const fmt = (v: number) => v.toLocaleString("en-US");
function tag(name: string, text = "", style = "") {
  const e = document.createElement(name);
  e.textContent = text;
  e.className = style;
  return e;
}
function stat(name: string, value: string) {
  const el = tag("div");
  el.append(tag("small", name), tag("b", value));
  return el;
}
export function resultPanel(
  drill: (center?: number) => void,
  again: () => void,
) {
  const dialog = $<HTMLDialogElement>("results");
  button("showResults").onclick = () => {
    dialog.showModal();
    $("resultBody").scrollTop = 0;
  };
  button("resultTrack").onclick = () => {
    dialog.close();
    button("openTrack").click();
  };
  button("resultClose").onclick = () => dialog.close();
  button("resultDrill").onclick = () => {
    dialog.close();
    drill();
  };
  button("resultAgain").onclick = () => {
    dialog.close();
    again();
  };
  return (
    r: Result,
    title: string,
    kind: string,
    labels: string[],
    rate: number,
    repeatSection: boolean,
  ) => {
    $("bestDelta").hidden = $("scoreHistory").hidden = true;
    showPatterns(r, (time) => {
      dialog.close();
      drill(time);
    });
    set("resultAgain", repeatSection ? "同じ区間を再練習" : "もう一度演奏");
    for (const detail of dialog.querySelectorAll("details"))
      detail.open = false;
    const o = outcome(r),
      d = distribution(r, rate);
    const { heads, holds, struck, sustained } = lightProgress(r);
    $("lightInfo").hidden = heads === 0;
    set(
      "lightInfo",
      `Aurora 始点 ${struck} / ${heads}` +
        (holds ? `　保持 ${sustained} / ${holds}` : "") +
        (o.lights ? "" : "　光完成にはすべての始点・保持がGOOD以上必要です。"),
    );
    const metrics = accuracy(r);
    const percent = (v: number | null) =>
      v === null ? "—" : (100 * v).toFixed(2) + "%";
    $("performanceMetrics").replaceChildren(
      stat("タイミング精度", percent(metrics.timing)),
      stat("ノーツ取得率", percent(metrics.coverage)),
      stat("入力正確率", percent(metrics.input)),
    );
    set("resultKind", kind);
    set("resultTitle", title);
    set("resultRank", o.rank);
    set("resultPoints", fmt(r.points) + " pts");
    set("resultCombo", "MAX COMBO　" + r.max + " / " + r.total);
    const ms = marks({ ...o, points: r.points });
    if (!o.clear)
      ms.unshift("あと " + fmt(clearScore - r.points) + " 点で CLEAR");
    else {
      const target = nextRank(r.points);
      if (target)
        ms.push("あと " + fmt(target.remaining) + " 点で " + target.rank);
    }
    $("resultMarks").replaceChildren(...ms.map((m) => tag("span", m)));
    $("gradeCounts").replaceChildren(
      ...["AURORA", "GREAT", "GOOD", "MISS"].map((k, i) =>
        stat(k, fmt(r.counts[i])),
      ),
    );
    set("fastTotal", "FAST　" + d.fast);
    set("slowTotal", "SLOW　" + d.slow);
    set("centerTotal", "±5 ms　" + d.steady);
    const ymax = Math.max(1, ...d.bins);
    $("timingBins").replaceChildren(
      ...d.bins.map((n, i) => {
        const e = tag("div"),
          bar = tag("i");
        bar.style.height = Math.max(2, (n / ymax) * 55) + "px";
        e.title = [
          "80 ms 超の FAST",
          "40～80 ms の FAST",
          "5～40 ms の FAST",
          "±5 ms 以内",
          "5～40 ms の SLOW",
          "40～80 ms の SLOW",
          "80 ms 超の SLOW",
        ][i];
        e.append(
          tag("b", String(n)),
          bar,
          tag("small", ["< −80", "−80", "−40", "±5", "+40", "+80", "> +80"][i]),
        );
        return e;
      }),
    );
    set(
      "resultMean",
      (d.mean === null
        ? "打鍵データなし"
        : "平均 " + (d.mean > 0 ? "+" : "") + d.mean.toFixed(1) + " ms") +
        "　·　GOOD 以上の打鍵を集計。長押しの保持判定は除外。",
    );
    const rows = $("laneTable");
    rows.replaceChildren(
      ...["キー", "対象数", "FAST", "SLOW", "GOOD", "MISS"].map((h) =>
        tag("small", h),
      ),
    );
    for (const l of d.lanes) {
      for (const v of [labels[l.lane], l.total, l.fast, l.slow, l.good, l.miss])
        rows.append(tag("span", String(v), l === d.weak ? "weak" : ""));
    }
    const w = d.weak;
    set(
      "resultWeak",
      (w
        ? "練習のおすすめ　" +
          labels[w.lane] +
          "　" +
          w.total +
          " 回中 GOOD " +
          w.good +
          "・MISS " +
          w.miss
        : d.mean === null
          ? "成功した打鍵がないため、キー別の傾向は未判定です。"
          : "全レーンの打鍵が GREAT 以上です。") +
        (d.holdErrors
          ? "　長押しの保持・離鍵で GOOD 以下 " + d.holdErrors + " 回。"
          : ""),
    );
    set(
      "showResults",
      o.rank +
        "　·　" +
        (o.perfect
          ? "ALL AURORA"
          : o.fcPlus
            ? "FULL COMBO+"
            : o.fc
              ? "FULL COMBO"
              : o.clear
                ? "CLEAR"
                : "リザルト") +
        "　分析 ›",
    );
    button("showResults").hidden = false;
  };
}

export function progressPanel(host: {
  get: () => {
    chart: Chart;
    key: string;
    six: boolean;
    mirror: boolean;
    level: Difficulty;
  };
  summaries: () => Promise<Progress[]>;
  select: (level: Difficulty) => void;
}) {
  const dialog = $<HTMLDialogElement>("progressPanel");
  const tabs = ["tabSong", "tabMedals", "tabHistory"];
  function tab(i: number) {
    tabs.forEach((id, j) => selected($(id), j === i));
    ["songSection", "medalsSection", "historySection"].forEach(
      (id, j) => ($(id).hidden = i !== j),
    );
  }
  tabs.forEach((id, i) => (button(id).onclick = () => tab(i)));
  function describe(p: Progress) {
    return (
      rankFor(p.points) +
      "　" +
      fmt(p.points) +
      " pts　·　" +
      (marks(p).join(" / ") || "未クリア")
    );
  }
  button("progressClose").onclick = () => dialog.close();
  let sequence = 0;
  button("progressOpen").onclick = async () => {
    const seq = ++sequence,
      { chart, key, six, mirror, level: current } = host.get();
    const modeName = (six ? "6鍵" : "通常") + (mirror ? " · MIRROR" : "");
    set("progressSong", chart.metadata.title + "　/　" + modeName);
    tab(0);
    set("progressStatus", "記録を確認中…");
    for (const id of [
      "danTitle",
      "danList",
      "danNext",
      "danMode",
      "chartRows",
      "totalStats",
      "medalGrid",
      "historyRows",
      "medalHeading",
    ])
      $(id).replaceChildren();
    dialog.showModal();
    try {
      const rows = await host.summaries();
      if (seq !== sequence || !dialog.open) return;
      const modeRows = rows.filter(
        (p) => p.level === "solo" || !!p.mirror === mirror,
      );
      const fit = compareLevels(modeRows, six);
      set("ratingMode", modeName + " · 推定Lv.と実績");
      set(
        "ratingVerdict",
        fit.pairs === 0
          ? "比較できる記録を集めています。"
          : fit.reversals.length
            ? "高いLv.のほうがクリア率が高い組み合わせ　" +
              fit.reversals.join("、")
            : "比較した " + fit.pairs + " 組でクリア率の逆転はありません。",
      );
      $("ratingStats").replaceChildren(
        ...fit.groups.map((g) => {
          const row = tag("div", "", "ratingRow");
          const bar = document.createElement("progress");
          bar.max = g.plays;
          bar.value = g.clears;
          row.append(
            tag("b", "Lv. " + g.level),
            bar,
            tag(
              "span",
              Math.round((100 * g.clears) / g.plays) +
                "％ · " +
                g.clears +
                "/" +
                g.plays +
                "回 · " +
                g.charts +
                "譜面",
            ),
          );
          return row;
        }),
      );
      const dan = certification(modeRows, six);
      set("danMode", modeName + "　/　段位認定");
      set("danTitle", dan.title);
      const rule = (c: (typeof dan.steps)[number]) =>
        c.name +
        "　Lv. " +
        c.level +
        " 以上で " +
        rankFor(c.score) +
        " 以上　" +
        Math.min(c.cleared, c.count) +
        " / " +
        c.count +
        " 譜面";
      set(
        "danNext",
        dan.next ? "次は " + rule(dan.next) : "すべての段位を達成しました。",
      );
      $("danList").replaceChildren(
        ...dan.steps.map((c) => tag("p", (c.passed ? "✓ " : "") + rule(c))),
      );
      const s = totals(rows),
        goals = milestones(s);
      $("totalStats").replaceChildren(
        stat("通し演奏", fmt(s.plays)),
        stat("クリア", fmt(s.clears)),
        stat("成功打鍵", fmt(s.hits)),
        stat("最大コンボ", fmt(s.combo)),
      );
      set(
        "medalHeading",
        "共通実績　" +
          goals.filter(([, , v, t]) => v >= t).length +
          " / " +
          goals.length,
      );
      for (const [name, desc, v, t] of goals) {
        const c = tag("div", "", v >= t ? "won" : "");
        const bar = tag("progress") as HTMLProgressElement;
        bar.max = t;
        bar.value = v;
        c.append(
          tag("b", (v >= t ? "✓  " : "") + name),
          tag("small", desc + "　" + fmt(v) + " / " + fmt(t)),
          bar,
        );
        $("medalGrid").append(c);
      }
      const history = $("historyRows");
      if (!rows.length)
        history.append(tag("p", "通し演奏を終えるとここに記録されます。"));
      for (const p of rows) {
        const line = tag("div", "", "recordRow");
        const mode = p.six ? "6鍵" : "通常";
        line.append(
          tag("b", p.title),
          tag(
            "small",
            new Date(p.at).toLocaleDateString("ja-JP") +
              "　·　" +
              mode +
              "　" +
              chartLabel(p.level, false, p.mirror) +
              "　Lv. " +
              p.rating +
              "　·　" +
              fmt(p.clears) +
              " / " +
              fmt(p.plays) +
              " 回クリア",
          ),
          tag("span", describe(p)),
        );
        history.append(line);
      }
      const chartRows = $("chartRows");
      let cleared = 0;
      for (const level of ["solo", "normal", "full", "veryHard"] as const) {
        if (resolveDifficulty(chart, level, six) !== level) continue;
        const notes = playNotes(chart, level, six);
        if (!notes.length) continue;
        const id = await performanceKey(key, chart, level, six, mirror);
        if (seq !== sequence || !dialog.open) return;
        const p = rows.find((r) => r.id === id);
        if (p?.clears) cleared++;
        const row = tag("button", "", "recordRow") as HTMLButtonElement;
        const head = tag(
          "b",
          chartLabel(level, false) + "　" + levelText(estimateLevel(notes)),
        );
        head.append(tag("small", notes.length + " NOTES　›"));
        row.append(head, tag("span", p ? describe(p) : "未プレイ"));
        if (p)
          row.append(
            tag(
              "small",
              p.clears +
                " / " +
                p.plays +
                " 回クリア　·　最大 " +
                p.combo +
                " COMBO",
            ),
          );
        const bar = tag("progress") as HTMLProgressElement;
        bar.max = clearScore;
        bar.value = p?.clears ? clearScore : (p?.points ?? 0);
        row.append(bar);
        selected(row, current === level);
        row.onclick = () => {
          dialog.close();
          host.select(level);
        };
        chartRows.append(row);
      }
      set(
        "progressSong",
        chart.metadata.title +
          "　/　" +
          modeName +
          "　·　" +
          cleared +
          " / " +
          chartRows.children.length +
          " 譜面クリア",
      );
      if (!chartRows.children.length)
        chartRows.append(
          tag(
            "p",
            six
              ? "6鍵で演奏できるノーツがありません。"
              : "譜面にノーツがありません。",
          ),
        );
      set("progressStatus", "");
    } catch {
      set("progressStatus", "記録を開けませんでした。");
    }
  };
}
