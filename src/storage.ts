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
    const r = indexedDB.open("aurora.rhythm", 3);
    r.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        r.result.createObjectStore("takes");
        r.result.createObjectStore("drafts");
      }
      if (e.oldVersion < 3) {
        const songs = r.result.createObjectStore("library");
        songs.createIndex("song", "song");
        songs.createIndex("summary", ["updated", "title", "filename", "song"]);
      }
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
  store: "takes" | "drafts" | "library",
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
export function drafts(library = false) {
  return transaction<DraftInfo[]>(
    library ? "library" : "drafts",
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
  const d = await transaction<(Draft & { file?: File }) | undefined>(
    library ? "library" : "drafts",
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
  transaction<void>(library ? "library" : "drafts", "readwrite", (s) => {
    s.delete(id);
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
  return transaction<{ records: Records; progress: Progress }>(
    "takes",
    "readwrite",
    (s, answer) => {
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
          answer({ records, progress });
        };
      };
    },
  );
}

export async function storeSong(song: Draft & { file: File }) {
  const { file } = song;
  song = {
    ...song,
    file: new File([await file.arrayBuffer()], file.name, { type: file.type }),
  };
  return transaction<void>("library", "readwrite", (s) => s.put(song, song.id));
}
export function libraryAudio(key: string) {
  return transaction<File | undefined>("library", "readonly", (s, answer) => {
    const req = s.index("song").get(key);
    req.onsuccess = () => answer(req.result?.file);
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
