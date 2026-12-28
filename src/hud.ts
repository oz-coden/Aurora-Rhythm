import { $, all, set } from "./ui.ts";
import { timingText } from "./feedback.ts";
import { outcome, clearScore, timingSide } from "./results.ts";
import { label, type Cue } from "./rules.ts";
import type { PlaybackSession } from "./session.ts";

const grades = all("#grades b");
const pressColor = ["#88ffda", "#ffe19d", "#cac0ff", "#ff9bb3"];

type Readout = Pick<
  PlaybackSession,
  | "result"
  | "ends"
  | "playing"
  | "demo"
  | "training"
  | "replay"
  | "start"
  | "drill"
  | "correction"
>;

// Resolve the cue-to-note correspondence once per selection. A late
// correction can change a head grade without increasing the judgment count.
export function scoreDisplay() {
  const gateIds = new Map<number, number>();
  let active: Readout | undefined;
  return (
    session: Readout,
    cues: Cue[],
    stones: HTMLElement[],
    edit: boolean,
  ) => {
    const r = session.result;
    if (session !== active) {
      active = session;
      gateIds.clear();
      for (const { n, id } of r.ns) if (n.lane === 0) gateIds.set(n.time, id);
    }
    $("meter").hidden = !session.playing || edit;
    if (session.playing && !edit) {
      const pct = r.points / 10000;
      $("meterFill").style.width = pct + "%";
      $("meter").classList.toggle("reached", r.points >= clearScore);
      set(
        "meterLabel",
        (r.points >= clearScore ? "CLEAR " : "") +
          (Math.floor(pct * 10) / 10).toFixed(1) +
          "%",
      );
    }
    set("score", String(r.points).padStart(7, "0"));
    set("combo", String(session.ends ? r.max : r.combo));
    set("comboLabel", session.ends ? "MAX COMBO" : "COMBO");
    set(
      "scoreHeading",
      session.ends
        ? session.replay
          ? "REPLAY RESULT"
          : session.demo
            ? "DEMO RESULT"
            : session.training
              ? "PRACTICE RESULT"
              : "RESULT"
        : "SCORE",
    );
    grades.forEach((g, i) => {
      const txt = String(r.counts[i]);
      if (g.textContent !== txt) g.textContent = txt;
    });
    let got = 0;
    stones.forEach((b, i) => {
      const id = gateIds.get(cues[i].time);
      const grade = id === undefined ? -1 : r.ns[id].headGrade;
      const status = grade < 0 ? "" : grade < 3 ? "hit" : "miss";
      if (b.className !== status) b.className = status;
      if (status === "hit") got++;
    });
    set("got", got + " / " + gateIds.size);
  };
}

export function judgmentDisplay(
  session: Readout,
  time: number,
  still: boolean,
) {
  const r = session.result;
  const last = r.hits.at(-1);
  let side = "";
  let msg = "",
    sub = "";
  if (session.ends) {
    const summary = outcome(r);
    msg = session.replay
      ? "REPLAY"
      : session.demo
        ? "AUTOPLAY"
        : session.training
          ? "PRACTICE"
          : summary.perfect
            ? "ALL AURORA"
            : summary.fcPlus
              ? "FULL COMBO+"
              : summary.fc
                ? "FULL COMBO"
                : summary.clear
                  ? "CLEAR"
                  : "NOT CLEARED";
    sub =
      (session.replay || session.demo || session.training
        ? ""
        : summary.rank + "　·　") +
      r.points.toLocaleString("en-US") +
      " PTS";
  } else if (!still && time < session.start) {
    msg = String(
      Math.ceil((session.start - time) / (1000 * (session.drill?.rate ?? 1))),
    );
    sub = session.training ? "PREVIEW" : "READY";
  } else if (
    !still &&
    r.excess &&
    time - session.correction - r.lastStray < 260 &&
    r.lastStray >= (last?.at ?? -Infinity)
  ) {
    msg = "EXTRA";
    sub = "過剰入力 × " + r.excess;
  } else if (!still && last && time - session.correction - last.at < 340) {
    msg = label[last.g];
    sub =
      last.dt == null
        ? last.part === "hold"
          ? "HOLD"
          : ""
        : last.g === 3
          ? ""
          : timingText(last.dt / (session.drill?.rate ?? 1));
    if (last.dt !== undefined && last.g < 3)
      side = timingSide(last.dt / (session.drill?.rate ?? 1));
  }
  set("judge", msg);
  set("dt", sub);
  $("dt").className = side;
  $("judge").style.color =
    msg === "EXTRA"
      ? pressColor[3]
      : last && !session.ends
        ? pressColor[last.g]
        : "#a2ffe4";
}
