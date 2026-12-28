import { serializeChart } from "./chart.ts";
import type { Chart } from "./rules.ts";
import type { Draft } from "./storage.ts";

// One editing session owns a single draft. Opening a saved draft starts a
// new session so the original remains available even after the next edit.
export function draftSave(
  write: (draft: Draft) => Promise<void>,
  status: (message: string) => void,
) {
  let id = "",
    revision = 0,
    edited = false,
    saved = false;

  async function changed({
    key,
    name,
    chart,
  }: {
    key: string;
    name: string;
    chart: Chart;
  }) {
    const serial = ++revision;
    edited = true;
    saved = false;
    status("保存中…");
    try {
      id ||= crypto.randomUUID();
      await write({
        id,
        song: key,
        filename: name,
        updated: Date.now(),
        chart: serializeChart(chart),
        title: chart.metadata.title,
      });
    } catch {
      if (serial === revision) status("自動保存不可 · .arc で保存");
      return;
    }
    // A later edit, deletion or song change supersedes this completion.
    if (serial !== revision) return;
    saved = true;
    status("自動保存済み");
  }

  return {
    changed,
    get revision() {
      return revision;
    },
    get unsaved() {
      return edited && !saved;
    },
    exported() {
      edited = false;
    },
    removed(deleted: string) {
      if (id !== deleted) return;
      revision++;
      saved = false;
      id = "";
      status(edited ? "未保存" : "");
    },
    reset() {
      revision++;
      id = "";
      edited = saved = false;
      status("");
    },
  };
}
