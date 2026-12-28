import { advanceProgress, type Progress, type Attempt } from "./results.ts";
import { collect, type Take, type Records } from "./performance.ts";
export type Settings = {
  volume: number;
  offset: number;
  calm: boolean;
  effects: boolean;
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
    const r = indexedDB.open("aurora.rhythm", 2);
    r.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        r.result.createObjectStore("takes");
        r.result.createObjectStore("drafts");
      }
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
  store: "takes" | "drafts",
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore, answer: (v: T) => void) => void,
) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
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
export function drafts() {
  return transaction<DraftInfo[]>("drafts", "readonly", (s, answer) => {
    const list: DraftInfo[] = [];
    const r = s.index("setlist").openKeyCursor(null, "prev");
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
  });
}
export async function readDraft(info: DraftInfo) {
  const d = await transaction<Draft | undefined>(
    "drafts",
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
export const removeDraft = (id: string) =>
  transaction<void>("drafts", "readwrite", (s) => {
    s.delete(id);
  });
export function getRecords(id: string) {
  return transaction<{ records?: Records; progress?: Progress }>(
    "takes",
    "readonly",
    (s, answer) => {
      const r = s.get(id),
        summary = s.get(progressPrefix + id);
      summary.onsuccess = () =>
        answer({ records: r.result, progress: summary.result });
    },
  );
}
// Compact entries share the existing transaction with take data. The prefix
// has no overlap with hexadecimal replay keys and needs no DB version bump.
const progressPrefix = "progress:";
export function saveLegacyProgress(p: Progress) {
  return transaction<void>("takes", "readwrite", (s) => {
    const k = progressPrefix + p.id;
    const get = s.getKey(k);
    get.onsuccess = () => {
      if (get.result === undefined) s.add(p, k);
    };
  });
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
  check: (entry: Take) => Take | undefined,
  attempt: Attempt,
  retained?: Records,
  retainedProgress?: Progress,
) {
  // Read and compare inside the write transaction so that a slower tab
  // cannot overwrite a better score with stale results.
  return transaction<{ records: Records; progress: Progress }>(
    "takes",
    "readwrite",
    (s, answer) => {
      const r = s.get(id);
      r.onsuccess = () => {
        const best = check(r.result?.best),
          lastTake = check(r.result?.latest);
        let dbBest = best && collect(undefined, best);
        if (lastTake) dbBest = collect(dbBest, lastTake);
        const prior = retained ? collect(dbBest, retained.best) : dbBest;
        const records = collect(prior, take);
        s.put(records, id);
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
          answer({ records, progress });
        };
      };
    },
  );
}
