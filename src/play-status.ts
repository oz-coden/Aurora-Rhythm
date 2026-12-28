import type { PlaybackSession } from "./session.ts";
import type { Difficulty } from "./performance.ts";
import { chartLabel } from "./results.ts";

type Status = Pick<
  PlaybackSession,
  "busy" | "playing" | "ends" | "replay" | "demo" | "training" | "drill"
>;
export function playStatus({
  session,
  ready,
  edit,
  level,
  six,
  count,
  original,
}: {
  session: Status;
  ready: boolean;
  edit: boolean;
  level: Difficulty;
  six: boolean;
  count: number;
  original?: string;
}) {
  const solo = level === "solo";
  const preparing = !ready || session.busy;
  const locked = preparing || session.playing;
  return {
    locked,
    canPlay: !preparing && count > 0,
    canDemo: !locked && count > 0,
    showResults: session.ends && !edit && !session.demo,
    playLabel: preparing
      ? "準備中…"
      : session.playing
        ? edit
          ? "試聴を終了"
          : "一時停止"
        : edit
          ? "区間を試す"
          : session.ends && session.training
            ? "通しで演奏"
            : session.ends
              ? "もう一度"
              : "演奏する",
    demoLabel: session.playing
      ? session.replay
        ? "再生中"
        : session.demo
          ? "お手本"
          : "演奏中"
      : edit
        ? "試聴"
        : "お手本",
    modeText: edit
      ? "LIGHT EDITOR"
      : session.playing || session.ends
        ? session.replay
          ? "REPLAY"
          : session.training
            ? session.drill
              ? "PRACTICE　" +
                session.drill.rate.toFixed(2) +
                "×" +
                (session.drill.loop ? "　↻ " + session.drill.pass : "")
              : "PRACTICE"
            : session.demo
              ? "AUTOPLAY"
              : solo
                ? "AURORA ONLY"
                : chartLabel(level, six) + " PLAY"
        : original
          ? "ORIGINAL TRACK  /  " + original
          : "LOCAL TRACK",
  };
}
export function playingHint(
  session: Pick<PlaybackSession, "drill" | "training" | "replay" | "demo">,
) {
  if (session.demo && session.training) return "光の試聴中。Esc で終了。";
  const plan = session.drill;
  return plan
    ? plan.rate.toFixed(2) +
        "×　" +
        (plan.loop ? "↻ " + plan.pass + " 周目　" : "") +
        (plan.previous !== undefined
          ? "前回 " + plan.previous.toLocaleString("ja-JP") + " 点。"
          : "") +
        "Esc で一時停止。"
    : (session.training ? "区間練習。" : "") +
        (session.replay
          ? "リプレイ再生中。"
          : session.demo
            ? "自動演奏中。"
            : "白い線でキーを押します。") +
        "Esc で一時停止。";
}
export function resultHint(
  session: Pick<PlaybackSession, "result" | "drill" | "training">,
) {
  const r = session.result;
  const bad = r.hits
    .filter((h) => h.g > 0)
    .sort((a, b) => b.g - a.g || Math.abs(b.dt ?? 0) - Math.abs(a.dt ?? 0))[0];
  const timed = r.hits.filter((e) => e.dt != null && e.g < 3);
  const mean =
    timed.reduce((v, h) => v + h.dt!, 0) /
    Math.max(1, timed.length) /
    (session.drill?.rate ?? 1);
  return {
    weak: bad ? r.ns[bad.id].n.time : undefined,
    message: timed.length
      ? "打鍵の平均は " +
        (Math.abs(mean) < 0.5
          ? "±0 ms"
          : Math.abs(Math.round(mean)) +
            " ms " +
            (mean > 0 ? "遅め" : "早め")) +
        "。" +
        (session.training ? "区間練習の結果です。" : "")
      : session.training
        ? "区間練習が終了しました。記録には残りません。"
        : "「お手本」でキーを押す位置を確認できます。",
  };
}
