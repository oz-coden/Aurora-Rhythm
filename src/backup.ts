import {
  currentJudging,
  digest,
  inputLimit,
  levels,
  type Take,
} from "./performance.ts";
import { awardPrefix } from "./award-catalog.ts";
import { createdPrefix, earnedAwards, gameAwards } from "./achievements.ts";
import { historyLimit } from "./results.ts";
import { keys } from "./rules.ts";
import { controls, validControls, type Controls } from "./controls.ts";
import {
  loadSettings,
  restoreRows,
  savedRows,
  type Settings,
  type ArchiveRow,
} from "./storage.ts";
import { button, field, set } from "./ui.ts";

const maxSize = 64 * 1024 * 1024;
type Data = {
  format: "aurora-score-v2";
  settings: Settings;
  controls: Controls;
  rows: ArchiveRow[];
  // Optional for existing v2 exports. Only stable IDs, never storage keys.
  awards?: { unlocked: string[]; created: string[] };
};
const count = (n: number, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(n) && n >= 0 && n <= max;
function valid(t: Take) {
  return (
    t &&
    t.judging === currentJudging &&
    count(t.at) &&
    count(t.points, 1000000) &&
    count(t.max) &&
    Array.isArray(t.events) &&
    t.events.length <= inputLimit &&
    t.events.every(
      (e) =>
        e &&
        typeof e.key === "string" &&
        Object.hasOwn(keys, e.key) &&
        typeof e.down === "boolean" &&
        Number.isFinite(e.at) &&
        e.at >= -200 &&
        e.at <= 600450,
    )
  );
}
function validate(data: Data) {
  const s = data?.settings;
  if (
    data?.format !== "aurora-score-v2" ||
    !s ||
    !count(s.volume, 100) ||
    !count(Math.abs(s.offset), 200) ||
    typeof s.offset !== "number" ||
    typeof s.calm !== "boolean" ||
    (s.quickFinish !== undefined && typeof s.quickFinish !== "boolean") ||
    typeof s.effects !== "boolean" ||
    (s.awardAlerts !== undefined && typeof s.awardAlerts !== "boolean") ||
    [s.strike, s.verdict].some((n) => n !== undefined && !count(n, 100)) ||
    !validControls(data.controls) ||
    !Array.isArray(data.rows)
  )
    throw Error("設定または形式が不正です。");
  if (data.awards !== undefined) {
    const known = new Set(
      gameAwards([]).flatMap(([, list]) => list.map((a) => a.id)),
    );
    const validIds = (ids: unknown, accept: (id: string) => boolean) =>
      Array.isArray(ids) &&
      ids.every((id) => typeof id === "string" && accept(id)) &&
      new Set(ids).size === ids.length;
    if (
      !validIds(data.awards?.unlocked, (id) => known.has(id)) ||
      !validIds(data.awards?.created, (id) => /^[0-9a-f]{64}$/.test(id))
    )
      throw Error("実績の形式が不正です。");
  }
  const ids = new Set<string>();
  for (const { progress: p, records: r } of data.rows) {
    if (
      !p ||
      !r ||
      typeof p.id !== "string" ||
      !/^[0-9a-f]{64}$/.test(p.id) ||
      ids.has(p.id) ||
      typeof p.title !== "string" ||
      p.title.length > 160 ||
      typeof p.level !== "string" ||
      !Object.hasOwn(levels, p.level) ||
      !count(p.rating, 20) ||
      (p.mirror !== undefined && typeof p.mirror !== "boolean") ||
      (p.scores !== undefined &&
        (!Array.isArray(p.scores) ||
          p.scores.length < 1 ||
          p.scores.length > historyLimit ||
          p.scores.length > p.plays ||
          !p.scores.every((v) => count(v, p.points)) ||
          p.scores.at(-1) !== r.latest?.points)) ||
      ![p.six, p.fc, p.fcPlus, p.perfect, p.lights].every(
        (v) => typeof v === "boolean",
      ) ||
      ![p.plays, p.combo, p.hits, p.at].every((x) => count(x)) ||
      p.plays < 1 ||
      !count(p.clears, p.plays) ||
      !count(p.fullCombos, p.plays) ||
      !valid(r.best) ||
      !valid(r.latest) ||
      r.best.points !== p.points ||
      r.latest.points > p.points ||
      !count(p.qualifyingPoints, p.points)
    )
      throw Error("演奏記録の形式が不正です。");
    ids.add(p.id);
  }
}
const checksum = (data: Data) =>
  digest(new TextEncoder().encode(JSON.stringify(data)).buffer);
export async function encodeBackup(data: Data) {
  validate(data);
  const blob = new Blob(
    [JSON.stringify({ data, checksum: await checksum(data) })],
    { type: "application/json" },
  );
  if (blob.size > maxSize) throw Error("記録が64 MBを超えています。");
  return blob;
}
export async function decodeBackup(file: Blob): Promise<Data> {
  if (!file.size || file.size > maxSize)
    throw Error("64 MB以内のバックアップを指定してください。");
  const contents = JSON.parse(await file.text());
  validate(contents.data);
  if (contents.checksum !== (await checksum(contents.data)))
    throw Error("バックアップの内容が破損しています。");
  return contents.data;
}
function collectAwards(rows: ArchiveRow[]) {
  const created: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(createdPrefix)) continue;
    const id = key.slice(createdPrefix.length);
    if (/^[0-9a-f]{64}$/.test(id) && localStorage.getItem(key) === "1")
      created.push(id);
  }
  return {
    unlocked: earnedAwards(rows.map((row) => row.progress)).map((a) => a.id),
    created,
  };
}

async function restore(data: Data) {
  // Keep awards from both profiles even if a chart already has a local take.
  const incoming =
    data.awards?.unlocked ??
    earnedAwards(data.rows.map((row) => row.progress)).map((a) => a.id);
  const changes = new Map([
    ["aurora.settings.1", JSON.stringify(data.settings)],
    ["aurora.controls.1", JSON.stringify(data.controls)],
  ]);
  for (const id of incoming) changes.set(awardPrefix + id, "1");
  for (const id of data.awards?.created ?? [])
    changes.set(createdPrefix + id, "1");
  const old = new Map<string, string | null>();
  try {
    return await restoreRows(data.rows, () => {
      for (const [key, value] of changes) {
        const prior = localStorage.getItem(key);
        if (prior === value) continue;
        localStorage.setItem(key, value);
        old.set(key, prior);
      }
    });
  } catch (e) {
    for (const [key, prior] of [...old].reverse()) {
      if (prior === null) localStorage.removeItem(key);
      else localStorage.setItem(key, prior);
    }
    throw e;
  }
}
export function setupBackup() {
  const save = button("backupOut"),
    load = button("backupIn"),
    file = field("backupFile");
  const status = (text: string) => set("backupStatus", text);
  async function run(fn: () => Promise<void>) {
    save.disabled = load.disabled = true;
    try {
      await fn();
    } catch (e) {
      status(
        "処理できません。" +
          (e instanceof SyntaxError
            ? "JSON形式を確認してください。"
            : (e as Error).message),
      );
    } finally {
      save.disabled = load.disabled = false;
    }
  }
  save.onclick = () =>
    run(async () => {
      const rows = await savedRows();
      const blob = await encodeBackup({
        format: "aurora-score-v2",
        settings: loadSettings({
          volume: 70,
          offset: 0,
          calm: false,
          effects: true,
        }),
        controls: controls(),
        awards: collectAwards(rows),
        rows,
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
        "Aurora-Rhythm-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 15000);
      status(rows.length + " 譜面分の記録と実績、設定を書き出しました。");
    });
  load.onclick = () => file.click();
  file.onchange = () =>
    run(async () => {
      const selected = file.files?.[0];
      file.value = "";
      if (!selected) return;
      const data = await decodeBackup(selected);
      if (
        !confirm(
          "設定を置き換え、" +
            data.rows.length +
            " 譜面分を読み込みます。同じ譜面の記録は端末側を優先し、実績は両方を残します。再読み込みで現在の曲を閉じるので、必要なら先に保存してください。復元しますか？",
        )
      )
        return;
      const added = await restore(data);
      status(added + " 件を追加しました。再読み込みします。");
      location.reload();
    });
}
