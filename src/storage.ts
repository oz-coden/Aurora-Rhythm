import { advanceProgress, type Progress, type Attempt } from "./results.ts";
import { collect, type Take, type Records } from "./performance.ts";
export type Settings = {
  volume: number;
  offset: number;
  calm: boolean;
  effects: boolean;
  quickFinish?: boolean;
  awardAlerts?: boolean;
  strike?: number;
  verdict?: number;
};
const prefKey = "aurora.settings.1";
export function loadSettings(defaults: Settings): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(prefKey) ?? "null");
    if (
      saved &&
      Number.isInteger(saved.volume) &&
      saved.volume >= 0 &&
      saved.volume <= 100 &&
      Number.isInteger(saved.offset) &&
      Math.abs(saved.offset) <= 200 &&
      (saved.quickFinish === undefined || typeof saved.quickFinish === "boolean") &&
      (saved.awardAlerts === undefined || typeof saved.awardAlerts === "boolean") &&
      typeof saved.effects === "boolean" &&
      typeof saved.calm === "boolean"
    ) {
      return saved;
    }
  } catch {}
  return defaults;
}
export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(prefKey, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export type Draft = {
  id: string;
  title: string;
  updated: number;
  chart: string;
  song: string;
  filename: string;
};
export type DraftInfo = Omit<Draft, "chart">;
let opening: Promise<IDBDatabase> | undefined;
function open() {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("aurora.rhythm", 5);
    r.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        r.result.createObjectStore("takes");
        r.result.createObjectStore("drafts");
      }
      if (e.oldVersion < 4) {
        r.result.createObjectStore("audio");
        const charts = r.result.createObjectStore("charts");
        charts.createIndex("song", "song");
        charts.createIndex("summary", ["updated", "title", "filename", "song"]);
      }
      r.result.createObjectStore("favorites");
      if (e.oldVersion < 2)
        r.transaction!.objectStore("drafts").createIndex("setlist", [
          "updated",
          "title",
          "filename",
          "song",
        ]);
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => {
        r.result.close();
        opening = undefined;
      };
      resolve(r.result);
    };
    r.onerror = r.onblocked = () => reject(Error("保存領域に接続できません。"));
  }));
}
// Resolve on commit, not request success (quota errors may arrive at commit).
async function transaction<T>(
  store: "takes" | "drafts" | "charts" | "audio" | "favorites",
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore, answer: (v: T) => void) => void,
) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    // Publishing or removing a chart and its audio reference is atomic.
    const stores =
      store === "charts" && mode === "readwrite"
        ? ["charts", "audio", "favorites"]
        : store;
    const tx = db.transaction(stores, mode);
    let reply: T;
    tx.oncomplete = () => resolve(reply);
    tx.onabort = () => reject(tx.error ?? Error("保存できません。"));
    work(tx.objectStore(store), (value) => {
      reply = value;
    });
  });
}
// Open just the index keys when listing drafts. Several long charts can
// otherwise bring tens of megabytes into memory on each song change.
export function drafts(library = false) {
  return transaction<DraftInfo[]>(
    library ? "charts" : "drafts",
    "readonly",
    (s, answer) => {
      const list: DraftInfo[] = [];
      const r = s
        .index(library ? "summary" : "setlist")
        .openKeyCursor(null, "prev");
      r.onsuccess = () => {
        const cursor = r.result;
        if (!cursor) {
          answer(list);
          return;
        }
        const id = cursor.primaryKey;
        const [updated, title, filename, song] = cursor.key as IDBValidKey[];
        if (
          typeof updated === "number" &&
          typeof id === "string" &&
          typeof song === "string" &&
          typeof filename === "string" &&
          typeof title === "string"
        )
          list.push({ updated, id, song, filename, title });
        cursor.continue();
      };
    },
  );
}
export async function readDraft(info: DraftInfo, library = false) {
  const d = await transaction<Draft | undefined>(
    library ? "charts" : "drafts",
    "readonly",
    (s, answer) => {
      const r = s.get(info.id);
      r.onsuccess = () => answer(r.result);
    },
  );
  if (
    !d ||
    d.song !== info.song ||
    d.updated !== info.updated ||
    typeof d.chart !== "string"
  )
    throw Error("下書きが変更されています。選曲を開き直してください。");
  return d;
}
export const storeDraft = (d: Draft) =>
  transaction<void>("drafts", "readwrite", (s) => {
    s.put(d, d.id);
  });
export const removeDraft = (id: string, library = false) =>
  transaction<void>(library ? "charts" : "drafts", "readwrite", (s) => {
    if (!library) {
      s.delete(id);
      return;
    }
    const get = s.get(id);
    get.onsuccess = () => {
      const song = get.result?.song;
      if (!song) return;
      s.delete(id);
      s.transaction.objectStore("favorites").delete(id);
      // Count after the delete, in this same write transaction. Drafts and
      // scores keep their identity but do not retain a user's audio file.
      const remaining = s.index("song").count(song);
      remaining.onsuccess = () => {
        if (!remaining.result) s.transaction.objectStore("audio").delete(song);
      };
    };
  });
// Replays and aggregate progress start together when scoring rules change.
// Drafts and settings are independent of this namespace.
const scorePrefix = "score-v2:";
const progressPrefix = scorePrefix + "progress:";
export function getRecords(id: string) {
  return transaction<{ records?: Records; progress?: Progress }>(
    "takes",
    "readonly",
    (s, answer) => {
      const r = s.get(scorePrefix + id),
        summary = s.get(progressPrefix + id);
      summary.onsuccess = () =>
        answer({ records: r.result, progress: summary.result });
    },
  );
}
export function progressRows() {
  return transaction<Progress[]>("takes", "readonly", (s, answer) => {
    const r = s.getAll(
      IDBKeyRange.bound(progressPrefix, progressPrefix + "\uffff"),
    );
    r.onsuccess = () =>
      answer(
        r.result.filter(
          (p) =>
            p &&
            typeof p.id === "string" &&
            typeof p.title === "string" &&
            Number.isFinite(p.plays),
        ),
      );
  });
}
export function saveTake(
  id: string,
  take: Take,
  check: (entry: Take) => boolean,
  attempt: Attempt,
  retained?: Records,
  retainedProgress?: Progress,
) {
  // Read and compare inside the write transaction so that a slower tab
  // cannot overwrite a better score with stale results.
  return transaction<{
    records: Records;
    progress: Progress;
    previousBest?: number;
  }>("takes", "readwrite", (s, answer) => {
    const r = s.get(scorePrefix + id);
    r.onsuccess = () => {
      const dbBest = check(r.result?.best) ? r.result : undefined;
      const prior = retained ? collect(dbBest, retained.best) : dbBest;
      const records = collect(prior, take);
      s.put(records, scorePrefix + id);
      const progressKey = progressPrefix + id;
      const latest = s.get(progressKey);
      latest.onsuccess = () => {
        const old = latest.result;
        const previous =
          retainedProgress && (!old || retainedProgress.plays > old.plays)
            ? retainedProgress
            : old;
        const progress = advanceProgress(id, previous, attempt);
        s.put(progress, progressKey);
        answer({ records, progress, previousBest: prior?.best.points });
      };
    };
  });
}

export async function storeSong({ file, ...entry }: Draft & { file: File }) {
  const key = entry.song;
  // File picker handles can go stale. Copy the bytes once, outside the write
  // transaction. A concurrent save or deletion may change the answer.
  const exists = await transaction<boolean>(
    "audio",
    "readonly",
    (s, answer) => {
      const get = s.getKey(key);
      get.onsuccess = () => answer(get.result !== undefined);
    },
  );
  const copy = exists
    ? undefined
    : new File([await file.arrayBuffer()], file.name, { type: file.type });
  return transaction<void>("charts", "readwrite", (s) => {
    const audio = s.transaction.objectStore("audio");
    const get = audio.getKey(key);
    get.onsuccess = () => {
      if (get.result === undefined) {
        if (!copy) {
          s.transaction.abort();
          return;
        }
        audio.add(copy, key);
      }
      s.put(entry, entry.id);
    };
  });
}
export function favoriteIds() {
  return transaction<Set<string>>("favorites", "readonly", (s, answer) => {
    const r = s.getAllKeys();
    r.onsuccess = () => answer(new Set(r.result.map(String)));
  });
}
export function setFavorite(id: string, active: boolean) {
  return transaction<void>("charts", "readwrite", (s) => {
    const favorites = s.transaction.objectStore("favorites");
    if (!active) {
      favorites.delete(id);
      return;
    }
    const chart = s.getKey(id);
    chart.onsuccess = () => {
      if (chart.result === undefined) s.transaction.abort();
      else favorites.put(true, id);
    };
  });
}
export function libraryAudio(key: string) {
  return transaction<File | undefined>("audio", "readonly", (s, answer) => {
    const req = s.get(key);
    req.onsuccess = () => answer(req.result);
  });
}
export type ArchiveRow = { progress: Progress; records: Records };
export function savedRows() {
  return transaction<ArchiveRow[]>("takes", "readonly", (s, answer) => {
    const rows: ArchiveRow[] = [];
    const r = s.openCursor(
      IDBKeyRange.bound(progressPrefix, progressPrefix + "\uffff"),
    );
    r.onsuccess = () => {
      const cursor = r.result;
      if (!cursor) {
        answer(rows);
        return;
      }
      const progress: Progress = cursor.value;
      const rec = s.get(scorePrefix + progress.id);
      rec.onsuccess = () => {
        if (!rec.result) {
          s.transaction.abort();
          return;
        }
        rows.push({ progress, records: rec.result });
        cursor.continue();
      };
    };
  });
}
// Keep the local pair on conflicts. Restoring a backup twice must never
// inflate lifetime totals or separate a best replay from its progress.
export function restoreRows(rows: ArchiveRow[], apply: () => void) {
  return transaction<number>("takes", "readwrite", (s, answer) => {
    let count = 0,
      index = 0;
    function next() {
      if (index === rows.length) {
        try {
          apply();
          answer(count);
        } catch {
          s.transaction.abort();
        }
        return;
      }
      const { progress, records } = rows[index++];
      const a = s.getKey(progressPrefix + progress.id),
        b = s.getKey(scorePrefix + progress.id);
      b.onsuccess = () => {
        if (a.result === undefined && b.result === undefined) {
          s.add(progress, progressPrefix + progress.id);
          s.add(records, scorePrefix + progress.id);
          count++;
        }
        next();
      };
    }
    next();
  });
}
