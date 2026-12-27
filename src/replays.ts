import {
  arrange,
  collect,
  judgmentTail,
  inputLimit,
  levels,
  performanceKey,
  validTake,
  type Difficulty,
  type Records,
  type Take,
} from "./performance.ts";
import { getRecords, saveTake } from "./storage.ts";
import type { Chart, Input, Result } from "./rules.ts";

export function replays(host: { play: (take: Take, cinema: boolean) => void }) {
  const el = (id: string) => document.getElementById(id)!;
  const dialog = el("takes") as HTMLDialogElement;
  const button = el("replays") as HTMLButtonElement;
  const cinema = el("cinema") as HTMLInputElement;
  const hint = (v: string) => {
    el("recordHint").textContent = v;
  };
  const memory = new Map<string, Records>();
  const fmt = (n: number) => n.toLocaleString("en-US");
  let version = 0,
    locked = true,
    records: Records | undefined;
  let key = Promise.resolve(""),
    title = "";
  let check: (t: Take) => boolean;
  function update() {
    button.disabled = locked || !records;
    el("best").textContent = records ? fmt(records.best.points) : "—";
  }
  function select(song: string, chart: Chart, level: Difficulty) {
    const id = ++version;
    title = chart.metadata.title + "　·　" + levels[level];
    records = undefined;
    hint("");
    el("bestCaption").textContent = "BEST";
    const ns = arrange(chart.notes, level);
    check = (t) => validTake(t, ns, chart.chartEndTime + judgmentTail);
    update();
    key = performanceKey(song, chart, level).catch(() => "");
    void key.then(async (k) => {
      if (version !== id || !chart.notes.length) return;
      if (!k) {
        hint("記録を保存できません。");
        return;
      }
      let data = memory.get(k),
        persistent = !data;
      if (!data) {
        try {
          data = await getRecords(k);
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
        at: Date.now(),
        events,
        points: r.points,
        max: r.max,
      };
      const id = ++version;
      const prev = records,
        verify = check;
      const k = await key;
      if (!k) {
        if (id === version) hint("記録を保存できません。");
        return;
      }
      let data: Records;
      try {
        data = await saveTake(k, take, verify, memory.get(k));
        memory.delete(k);
      } catch {
        data = collect(memory.get(k) ?? prev, take);
        memory.set(k, data);
      }
      if (id !== version) return;
      records = data;
      el("bestCaption").textContent = data.best === take ? "NEW BEST" : "BEST";
      hint(memory.has(k) ? "記録はこのタブ内のみです。" : "");
      update();
    },
  };
}
