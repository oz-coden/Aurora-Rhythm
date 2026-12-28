import { pathStep } from "./slides.ts";
import { keys, type Result } from "./rules.ts";
import { levels, type Difficulty } from "./performance.ts";

export const clearScore = 700000;
const ranks = [
  ["SSS", 990000],
  ["SS", 970000],
  ["S", 930000],
  ["A", 850000],
  ["B", clearScore],
  ["C", 500000],
  ["D", 0],
] as const;
export const rankFor = (points: number) =>
  ranks.find(([, min]) => points >= min)?.[0] ?? "D";

export function nextRank(points: number) {
  const target = ranks.findLast(([, min]) => points < min);
  return target && { rank: target[0], remaining: target[1] - points };
}

export function lightProgress(r: Result) {
  let heads = 0,
    holds = 0,
    struck = 0,
    sustained = 0;
  for (const { n } of r.ns) {
    if (n.lane) continue;
    heads++;
    if (n.type === "Long") holds++;
  }
  for (const h of r.hits) {
    if (r.ns[h.id].n.lane || h.g >= 3) continue;
    if (h.part === "head") struck++;
    else sustained++;
  }
  return { heads, holds, struck, sustained };
}

export function outcome(r: Result) {
  const complete = r.total > 0 && r.hits.length === r.total;
  const fc = complete && r.max === r.total;
  const perfect = complete && r.counts[0] === r.total;
  const { heads, holds, struck, sustained } = lightProgress(r);
  return {
    rank: rankFor(r.points),
    clear: complete && (r.points >= clearScore || fc),
    fcPlus: fc && r.counts[2] === 0,
    fc,
    perfect,
    lights: complete && heads > 0 && heads === struck && holds === sustained,
  };
}

// Input accuracy considers presses only. A held tail is a score unit,
// but cannot contribute a second successful press.
export function accuracy(r: Result) {
  const [a, g, b] = r.counts;
  const successes = a + g + b;
  let pressed = r.strays,
    matched = 0;
  for (const h of r.hits)
    if (h.part === "head" && h.key) {
      pressed++;
      if (h.g < 3) matched++;
    }
  return {
    timing: successes ? (a + 0.75 * g + 0.5 * b) / successes : null,
    coverage: r.total ? successes / r.total : null,
    input: pressed ? matched / pressed : null,
  };
}

export function timingSide(dt: number) {
  return dt < -5 ? "FAST" : dt > 5 ? "SLOW" : "";
}
// Unplayed notes and hold grades have no timing sample. Keep misses in the lane breakdown.
export function distribution(r: Result, rate = 1) {
  const bins = [0, 0, 0, 0, 0, 0, 0];
  const lanes = Array.from({ length: 7 }, (_, lane) => ({
    lane,
    total: 0,
    miss: 0,
    good: 0,
    fast: 0,
    slow: 0,
  }));
  const offsets: number[] = [];
  let fast = 0,
    slow = 0,
    holdErrors = 0;
  for (const h of r.hits) {
    if (h.part === "hold") {
      if (h.g >= 2) holdErrors++;
      continue;
    }
    const row = lanes[h.key === undefined ? r.ns[h.id].n.lane : keys[h.key]];
    row.total++;
    if (h.g === 3) {
      row.miss++;
      continue;
    }
    if (h.g === 2) row.good++;
    if (h.dt === undefined) continue;
    const dt = h.dt / rate;
    offsets.push(dt);
    const a = Math.abs(dt),
      dir = dt < 0 ? -1 : 1;
    bins[3 + dir * (a <= 5 ? 0 : a <= 40 ? 1 : a <= 80 ? 2 : 3)]++;
    const side = timingSide(dt);
    if (side === "FAST") {
      fast++;
      row.fast++;
    }
    if (side === "SLOW") {
      slow++;
      row.slow++;
    }
  }
  const mean = offsets.length
    ? offsets.reduce((a, b) => a + b, 0) / offsets.length
    : null;
  const used = lanes.filter((l) => l.total > 0);
  // A small denominator prior keeps one isolated mistake from dominating.
  const loss = (l: (typeof lanes)[number]) =>
    (2 * l.miss + l.good) / (l.total + 4);
  const weak = offsets.length
    ? used
        .filter((l) => l.miss + l.good > 0)
        .sort((a, b) => loss(b) - loss(a) || b.total - a.total)[0]
    : undefined;
  return {
    fast,
    slow,
    steady: bins[3],
    bins,
    mean,
    lanes: used,
    weak,
    holdErrors,
  };
}

// Count each score unit once. A held tail belongs to its long note.
export function patterns(r: Result) {
  type Pattern = {
    name: string;
    total: number;
    good: number;
    miss: number;
    practiceAt?: number;
  };
  const groups = new Map<string, Pattern>();
  const simultaneous = new Set<number>();
  let previous = -Infinity;
  for (const { n } of r.ns) {
    if (n.time === previous) simultaneous.add(n.time);
    previous = n.time;
  }
  for (const hit of r.hits) {
    const n = r.ns[hit.id].n;
    const name = n[pathStep]
      ? "スライド"
      : n.type === "Long"
        ? "長押し"
        : simultaneous.has(n.time)
          ? "同時押し"
          : n.width > 1
            ? "幅広"
            : !n.lane
              ? "Aurora"
              : "単押し";
    const group: Pattern = groups.get(name) ?? {
      name,
      total: 0,
      good: 0,
      miss: 0,
    };
    group.total++;
    if (hit.g === 2) group.good++;
    if (hit.g === 3) group.miss++;
    if (
      hit.g >= 2 &&
      (group.practiceAt === undefined || (hit.g === 3 && group.miss === 1))
    )
      group.practiceAt = hit.part === "hold" ? n.time + n.duration : n.time;
    groups.set(name, group);
  }
  const weight = (g: Pattern) => (2 * g.miss + g.good) / (g.total + 4);
  return [...groups.values()].sort((a, b) => weight(b) - weight(a));
}

export type Attempt = {
  qualifyingPoints: number;
  title: string;
  level: Difficulty;
  six: boolean;
  mirror: boolean;
  rating: number;
  at: number;
  points: number;
  combo: number;
  hits: number;
  fc: boolean;
  fcPlus: boolean;
  perfect: boolean;
  lights: boolean;
};
export type Progress = Attempt & {
  id: string;
  plays: number;
  clears: number;
  fullCombos: number;
  scores: number[];
};
export const historyLimit = 20;
export function attempt(
  r: Result,
  title: string,
  level: Difficulty,
  six: boolean,
  rating: number,
  at: number,
  mirror = false,
): Attempt {
  const { fc, fcPlus, perfect, lights } = outcome(r);
  return {
    qualifyingPoints:
      r.ns.length >= 30 && r.hits.length === r.total ? r.points : 0,
    title,
    level,
    six,
    mirror,
    rating,
    at,
    points: r.points,
    combo: r.max,
    hits: r.hits.filter((h) => h.part === "head" && h.g < 3).length,
    fc,
    fcPlus,
    perfect,
    lights,
  };
}
// A score record and a chart's lifetime marks can come from different runs.
export function advanceProgress(
  id: string,
  prior: Progress | undefined,
  a: Attempt,
): Progress {
  return {
    ...a,
    scores: [...(prior?.scores ?? []), a.points].slice(-historyLimit),
    qualifyingPoints: Math.max(
      prior?.qualifyingPoints ?? 0,
      a.qualifyingPoints,
    ),
    id,
    plays: (prior?.plays ?? 0) + 1,
    clears: (prior?.clears ?? 0) + Number(a.points >= clearScore || a.fc),
    fullCombos: (prior?.fullCombos ?? 0) + Number(a.fc),
    hits: (prior?.hits ?? 0) + a.hits,
    points: Math.max(prior?.points ?? 0, a.points),
    combo: Math.max(prior?.combo ?? 0, a.combo),
    fc: !!prior?.fc || a.fc,
    fcPlus: !!prior?.fcPlus || a.fcPlus,
    perfect: !!prior?.perfect || a.perfect,
    lights: !!prior?.lights || a.lights,
  };
}
export function totals(rows: Progress[]) {
  const s = {
    plays: 0,
    clears: 0,
    hits: 0,
    combo: 0,
    fullCombos: 0,
    perfect: 0,
    highest: 0,
    lights: 0,
  };
  for (const p of rows) {
    s.plays += p.plays;
    s.clears += p.clears;
    s.hits += p.hits;
    s.combo = Math.max(s.combo, p.combo);
    s.fullCombos += p.fullCombos;
    s.perfect += Number(p.perfect);
    s.lights += Number(p.lights);
    if (p.clears) s.highest = Math.max(s.highest, p.rating);
  }
  return s;
}
export function milestones(s: ReturnType<typeof totals>) {
  return [
    ["初クリア", "通し演奏でクリア", s.clears, 1],
    ["積み重ね", "通算クリア", s.clears, 10],
    ["千の音", "打鍵成功", s.hits, 1000],
    ["一筋の光", "最大コンボ", s.combo, 100],
    ["途切れない音", "FULL COMBO", s.fullCombos, 1],
    ["高みへ", "クリアした最高 Lv.", s.highest, 10],
    ["光を集めて", "Aurora 全成功", s.lights, 1],
    ["満天の空", "ALL AURORA", s.perfect, 1],
  ] as const;
}
export function chartLabel(level: Difficulty, six: boolean, mirror = false) {
  return (
    levels[level] +
    (six ? " · 6 KEY" : "") +
    (mirror && level !== "solo" ? " · MIRROR" : "")
  );
}
export function marks(
  p: Pick<Attempt, "points" | "fc" | "fcPlus" | "perfect" | "lights">,
) {
  return [
    p.points >= clearScore || p.fc ? "CLEAR" : "",
    p.perfect ? "AA · ALL AURORA" : p.fcPlus ? "FC+" : p.fc ? "FC" : "",
    p.lights ? "光完成" : "",
  ].filter(Boolean);
}

// Each chart contributes at most one qualifying performance per mode.
export const courses = [
  { name: "初段", level: 1, score: clearScore, count: 1 },
  { name: "二段", level: 4, score: 850000, count: 1 },
  { name: "三段", level: 6, score: 850000, count: 2 },
  { name: "四段", level: 8, score: 930000, count: 2 },
  { name: "五段", level: 10, score: 930000, count: 2 },
  { name: "皆伝", level: 13, score: 970000, count: 2 },
];
export function certification(rows: Progress[], six: boolean) {
  const eligible = rows.filter((p) => p.six === six);
  const steps = courses.map((c) => {
    const cleared = eligible.filter(
      (p) => p.rating >= c.level && p.qualifyingPoints >= c.score,
    ).length;
    return { ...c, cleared, passed: cleared >= c.count };
  });
  return {
    steps,
    title: steps.findLast((s) => s.passed)?.name ?? "未認定",
    next: steps.find((s) => !s.passed),
  };
}
