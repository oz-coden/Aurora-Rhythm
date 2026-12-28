import {
  currentJudging,
  playNotes,
  collect,
  judgmentTail,
  inputLimit,
  performanceKey,
  validTake,
  type Difficulty,
  type Records,
  type Take,
} from "./performance.ts";
import {
  attempt,
  advanceProgress,
  chartLabel,
  rankFor,
  clearScore,
  type Progress,
} from "./results.ts";
import { getRecords, saveTake, progressRows } from "./storage.ts";
import { type Chart, type Input, type Result } from "./rules.ts";

export function replays(host: { play: (take: Take, cinema: boolean) => void }) {
  const el = (id: string) => document.getElementById(id)!;
  const dialog = el("takes") as HTMLDialogElement;
  const button = el("replays") as HTMLButtonElement;
  const cinema = el("cinema") as HTMLInputElement;
  const hint = (v: string) => {
    el("recordHint").textContent = v;
  };
  const memory = new Map<string, Records>();
  const local = new Map<string, Progress>();
  const recent = new Map<string, Progress>();
  async function summaries() {
    const entries = new Map<string, Progress>();
    try {
      for (const row of await progressRows()) entries.set(row.id, row);
    } catch {}
    for (const [id, p] of recent)
      if (!entries.has(id) || entries.get(id)!.plays < p.plays)
        entries.set(id, p);
    for (const [id, p] of local) entries.set(id, p);
    return [...entries.values()].sort((a, b) => b.at - a.at);
  }
  let meta: {
    title: string;
    level: Difficulty;
    six: boolean;
    mirror: boolean;
    rating: number;
  };
  const fmt = (n: number) => n.toLocaleString("en-US");
  let activeKey = "";
  let version = 0,
    locked = true,
    records: Records | undefined;
  let key = Promise.resolve(""),
    title = "";
  let check: (t: Take) => boolean;
  function update() {
    button.disabled = locked || !records;
    el("best").textContent = records ? fmt(records.best.points) : "—";
    el("bestRank").textContent = records
      ? rankFor(records.best.points) +
        (records.best.points >= clearScore ||
        recent.get(activeKey)?.fc ||
        local.get(activeKey)?.fc
          ? " · CLEAR"
          : "")
      : "";
  }
  function select(
    song: string,
    chart: Chart,
    level: Difficulty,
    six: boolean,
    rating: number,
    mirror: boolean,
  ) {
    meta = { title: chart.metadata.title, level, six, rating, mirror };
    const id = ++version;
    title = chart.metadata.title + "　·　" + chartLabel(level, six, mirror);
    records = undefined;
    hint("");
    el("bestCaption").textContent = "BEST";
    const ns = playNotes(chart, level, six, mirror);
    check = (t) => validTake(t, ns, chart.chartEndTime + judgmentTail);
    update();
    key = performanceKey(song, chart, level, six, mirror).catch(() => "");
    void key.then(async (k) => {
      if (version !== id || !ns.length) return;
      if (!k) {
        hint("記録を保存できません。");
        return;
      }
      activeKey = k;
      let data = memory.get(k),
        persistent = !data;
      if (!data) {
        try {
          const saved = await getRecords(k);
          data = saved.records;
          if (saved.progress) recent.set(k, saved.progress);
        } catch {
          persistent = false;
        }
      }
      if (version !== id) return;
      if (!persistent) hint("記録はこのタブ内のみです。");
      if (data) {
        if (!check(data.best) || !check(data.latest)) {
          hint("記録を検証できませんでした。");
          return;
        }
        records = data;
        update();
      }
    });
  }
  function describe(t: Take) {
    const when = new Date(t.at).toLocaleString("ja-JP", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    return fmt(t.points) + " pts　·　" + t.max + " combo　·　" + when;
  }
  button.onclick = () => {
    if (!records || locked) return;
    el("takeTitle").textContent = title;
    el("bestInfo").textContent = describe(records.best);
    el("lastInfo").textContent = describe(records.latest);
    dialog.showModal();
  };
  function play(t?: Take) {
    if (locked || !t) return;
    dialog.close();
    host.play(t, cinema.checked);
  }
  el("takeClose").onclick = () => dialog.close();
  el("bestPlay").onclick = () => play(records?.best);
  el("lastPlay").onclick = () => play(records?.latest);
  return {
    select,
    summaries,
    lock(value: boolean) {
      locked = value;
      update();
    },
    clearBadge() {
      el("bestCaption").textContent = "BEST";
    },
    async save(events: Input[], r: Result) {
      if (events.length > inputLimit) {
        hint("入力の上限を超えたため記録できません。");
        return;
      }
      const take: Take = {
        judging: currentJudging,
        at: Date.now(),
        events,
        points: r.points,
        max: r.max,
      };
      const chart = attempt(
        r,
        meta.title,
        meta.level,
        meta.six,
        meta.rating,
        take.at,
        meta.mirror,
      );
      const id = ++version;
      const prev = records,
        verify = check;
      const k = await key;
      if (!k) {
        if (id === version) hint("記録を保存できません。");
        return;
      }
      let data: Records, previousBest: number | undefined;
      let progress: Progress;
      try {
        const saved = await saveTake(
          k,
          take,
          verify,
          chart,
          memory.get(k),
          local.get(k) ?? recent.get(k),
        );
        data = saved.records;
        previousBest = saved.previousBest;
        progress = saved.progress;
        recent.set(k, progress);
        local.delete(k);
        memory.delete(k);
      } catch {
        const previous = memory.get(k) ?? prev;
        previousBest = previous?.best.points;
        data = collect(previous, take);
        memory.set(k, data);
        progress = advanceProgress(k, local.get(k) ?? recent.get(k), chart);
        local.set(k, progress);
      }
      if (id !== version) return;
      activeKey = k;
      records = data;
      el("bestCaption").textContent = data.best === take ? "NEW BEST" : "BEST";
      hint(memory.has(k) ? "記録はこのタブ内のみです。" : "");
      update();
      return { previousBest, scores: progress.scores };
    },
  };
}
