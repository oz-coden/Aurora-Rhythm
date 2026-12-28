import { SnapshotHistory } from "@simpludify/history";
import { layoutOf, updateLayout, type Difficulty } from "./performance.ts";
import type { Chart, Layout } from "./rules.ts";

// Layout changes replace arrays and individual entries. Never mutate a
// recorded note or cue: unchanged objects are shared across revisions.
type Revision = { layout: Layout; kind: "notes" | "lights" | "initial" };
export type Direction = "undo" | "redo";
function history<T>(initial: T) {
  const log = new SnapshotHistory<T>(81, (value) => value);
  log.record(initial);
  return log;
}
function revisions(layout: Layout) {
  return history<Revision>({ layout, kind: "initial" });
}

export class ChartDocument {
  private value: Chart;
  private basic;
  private advanced;
  private background;
  private timing;

  constructor(chart: Chart) {
    this.value = chart;
    this.timing = history(chart.timingPoints);
    this.basic = revisions(layoutOf(chart, "full"));
    this.advanced = chart.veryHard && revisions(chart.veryHard);
    this.background = history({ points: chart.background });
  }

  get chart() {
    return this.value;
  }

  duplicate(validate: (chart: Chart) => void) {
    if (this.advanced) return;
    const veryHard = structuredClone(layoutOf(this.value, "full"));
    const next = { ...this.value, veryHard };
    validate(next);
    this.value = next;
    this.advanced = revisions(veryHard);
  }

  private log(level: Difficulty) {
    return level === "veryHard" ? this.advanced! : this.basic;
  }

  layoutStatus(level: Difficulty) {
    const log = this.log(level);
    return {
      canUndo: log.canUndo,
      canRedo: log.canRedo,
      lights: log.current?.kind === "lights",
    };
  }

  edit(
    level: Difficulty,
    { notes, auroraCues }: Layout,
    kind: "notes" | "lights",
  ) {
    const layout = { notes, auroraCues };
    this.log(level).record({ layout, kind });
    this.value = updateLayout(this.value, level, layout);
  }

  move(level: Difficulty, direction: Direction) {
    const entry = this.log(level)[direction]();
    if (entry) this.value = updateLayout(this.value, level, entry.layout);
    return !!entry;
  }

  get timingStatus() {
    return { canUndo: this.timing.canUndo, canRedo: this.timing.canRedo };
  }
  editTiming(edit: Chart["timingPoints"] | Direction) {
    const points = typeof edit === "string" ? this.timing[edit]() : edit;
    if (!points) return;
    if (typeof edit !== "string") this.timing.record(points);
    this.value = {
      ...this.value,
      timingPoints: points,
      metadata: { ...this.value.metadata, baseBpm: points[0].bpm },
    };
  }

  get backgroundStatus() {
    const { canUndo, canRedo } = this.background;
    return { canUndo, canRedo };
  }

  private setBackground(points: Chart["background"]) {
    const next = { ...this.value };
    if (points === undefined) delete next.background;
    else next.background = points;
    this.value = next;
  }

  editBackground(points: Chart["background"]) {
    this.background.record({ points });
    this.setBackground(points);
  }

  moveBackground(direction: Direction) {
    const entry = this.background[direction]();
    if (entry) this.setBackground(entry.points);
    return !!entry;
  }
}
