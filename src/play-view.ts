import { $, set, selected, button, clock } from "./ui.ts";
import { assigned, keyLabel, type Controls } from "./controls.ts";
import type { PlaybackSession } from "./session.ts";
import { resolveDifficulty, type Difficulty } from "./performance.ts";
import type { Chart } from "./rules.ts";
import { syncStage } from "./fullscreen.ts";
import { playStatus } from "./play-status.ts";

export function syncPlayView({
  chart,
  level,
  options,
  ready,
  edit,
  session,
  original,
  count,
  canUndo,
  caps,
  hasCues,
}: {
  chart: Chart;
  level: Difficulty;
  options: Controls;
  ready: boolean;
  edit: boolean;
  session: PlaybackSession;
  original?: string;
  count: number;
  canUndo: boolean;
  caps: HTMLElement[];
  hasCues: boolean;
}) {
  const solo = level === "solo";
  const duration = chart.chartEndTime;
  const status = playStatus({
    session,
    ready,
    edit,
    level,
    six: options.six,
    count,
    original,
  });
  document.body.classList.toggle("editing", edit);
  syncStage();
  $("live").hidden = !edit;
  $("edit").hidden = edit;
  selected($("solo"), solo);
  selected($("normal"), level === "normal");
  selected($("full"), level === "full");
  selected($("veryHard"), level === "veryHard");
  button("veryHard").title = chart.veryHard
    ? ""
    : "「譜面を編集」で HARD を複製して作成できます。";
  set("lightLabel", chart.background ? "成功時の光の色" : "空と光の色");
  $("title").classList.toggle("longTitle", chart.metadata.title.length > 10);
  caps.forEach((b, i) => {
    (b as HTMLButtonElement).disabled = solo
      ? i !== 0 && i !== 7
      : options.six && (i === 0 || i === 7);
  });
  set("title", chart.metadata.title);
  $("title").title = chart.metadata.title;
  document.title = "Aurora Rhythm — " + chart.metadata.title;
  set("tempo", chart.metadata.baseBpm + " BPM");
  set("duration", clock(duration));
  set("trackEnd", clock(duration));
  set("length", count + " NOTES");
  const [aurora, ...central] = options.codes.map(keyLabel);
  const layout =
    central.slice(0, 3).join(" ") + " / " + central.slice(3).join(" ");
  set(
    "guide",
    solo
      ? "両端が白い線に重なる瞬間に " +
          aurora +
          " を1回。" +
          (assigned(options, 0).length === 3 ? "左右の Shift も使えます。" : "")
      : options.six
        ? layout + " の6鍵で演奏。両端の光は自動で流れます。"
        : layout +
          " と両端の " +
          aurora +
          "。" +
          (level === "veryHard"
            ? "長押し中も別の鍵のリズムに注目。"
            : "金色は長押し、幅広はどちらか1鍵。"),
  );
  $("showResults").hidden = !status.showResults;
  $("record").hidden = $("stones").hidden = options.six;
  set("fxLabel", options.six ? "両端の光を自動で流す" : "成功の光を重ねる");
  for (const id of [
    "openTrack",
    "normal",
    "skyEdit",
    "chartEdit",
    "edit",
    "live",
    "solo",
    "full",
    "veryHard",
    "openRating",
    "six",
    "learn",
    "practice",
    "progressOpen",
    "prev",
    "next",
    "save",
    "load",
    "settings",
    "strength",
    "undo",
  ]) {
    button(id).disabled =
      status.locked ||
      ((id === "veryHard" || id === "solo") &&
        resolveDifficulty(chart, id, options.six) !== id) ||
      (id === "practice" && !count) ||
      (id === "undo" && !canUndo) ||
      (!hasCues && ["edit", "prev", "next"].includes(id));
  }
  button("go").disabled = !status.canPlay;
  button("demo").disabled = !status.canDemo;
  set("go", status.playLabel);
  set("demo", status.demoLabel);
  set("modeText", status.modeText);
  $("mirrorBadge").hidden =
    !options.mirror || solo || edit || session.fromEditor;
  set(
    "trackText",
    edit
      ? "波形の印で場面を切り替え"
      : session.playing
        ? session.request?.kind === "demo"
          ? "波形で再生位置を移動"
          : "曲に合わせて空の色が変化"
        : hasCues
          ? "光の印を選んで演出を編集"
          : "Space を置くと光を編集できます",
  );
  return status.locked;
}
