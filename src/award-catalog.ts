import type { Progress } from "./results.ts";

// Pure rules. The standalone player and the Play directory use the same
// catalogue and chart identities. IDs, unlike the display names, are saved.
export type AwardIndex = {
  series: { origin: string[]; ignition: string[] };
  originals: Record<string, string>;
};
export type Award = {
  id: string;
  name: string;
  hint: string;
  earned: boolean;
  hidden: boolean;
  value: number;
  goal: number;
};
export type AwardGroup = [string, Award[]];

export function awardGroups(
  { originals, series }: AwardIndex,
  rows: Progress[],
  has: (id: string) => boolean = () => false,
): AwardGroup[] {
  const played = rows.filter((row) => row?.plays > 0);
  const hits = played.reduce((n, r) => n + (r.hits || 0), 0);
  const clears = played.reduce((n, r) => n + (r.clears || 0), 0);
  const max = (key: "rating" | "combo") =>
    played.reduce(
      (n, r) => Math.max(n, key === "rating" && !r.clears ? 0 : r[key] || 0),
      0,
    );
  const cleared = (r: Progress) => r.clears > 0;
  const catalog = (test: (r: Progress) => boolean) =>
    new Set(
      played
        .filter(test)
        .map((r) => originals[r.id])
        .filter(Boolean),
    );
  const clear = catalog(cleared),
    fc = catalog((r) => r.fc),
    aa = catalog((r) => r.perfect);
  const levels = ["solo", "normal", "full", "veryHard"];
  function collection(songs: string[]) {
    const songsWith = (set: Set<string>) =>
      songs.filter((s) => levels.some((l) => set.has(s + "/" + l))).length;
    const chartsWith = (set: Set<string>) =>
      songs.reduce(
        (n, s) => n + levels.filter((l) => set.has(s + "/" + l)).length,
        0,
      );
    return {
      cleared: songsWith(clear),
      hardFC: songs.filter((s) => fc.has(s + "/full")).length,
      perfect: songsWith(aa),
      allCleared: chartsWith(clear),
      allPerfect: chartsWith(aa),
    };
  }
  const origin = collection(series.origin),
    ignition = collection(series.ignition);
  function award(
    id: string,
    name: string,
    hint: string,
    progress: boolean | number = false,
    goal = 1,
    hidden = false,
  ): Award {
    const value = Number(progress);
    return {
      id,
      name,
      hint,
      earned: value >= goal || has(id),
      hidden,
      value,
      goal,
    };
  }
  return [
    [
      "演奏",
      [
        award(
          "first",
          "初めての演奏",
          "手動で1曲を最後まで演奏",
          played.length > 0,
        ),
        award(
          "fc",
          "FC",
          "全判定が GOOD 以上",
          played.some((r) => r.fc),
        ),
        award(
          "fc-plus",
          "FC+",
          "全判定が GREAT 以上",
          played.some((r) => r.fcPlus),
        ),
        award(
          "aa",
          "AA · ALL AURORA",
          "全判定が AURORA",
          played.some((r) => r.perfect),
        ),
        award("clear", "夜明け", "初めてクリア", clears > 0),
        award("ten-clears", "積み重ね", "通算10回クリア", clears, 10),
        award(
          "level-ten",
          "高みへ",
          "推定 Lv.10 以上の譜面をクリア",
          max("rating"),
          10,
        ),
        award(
          "lights",
          "光を集めて",
          "Aurora の始点と保持をすべて成功",
          played.some((r) => r.lights),
        ),
        award("combo-100", "一筋の光", "100コンボ達成", max("combo"), 100),
        award("combo-300", "光の奔流", "300コンボ達成", max("combo"), 300),
        award("hits-1000", "千の音", "累計1,000ノーツ成功", hits, 1000),
        award("hits-10000", "万華鏡", "累計10,000ノーツ成功", hits, 10000),
        award(
          "mirror",
          "鏡の世界",
          "ミラーでクリア",
          played.some((r) => r.mirror && cleared(r)),
        ),
        award(
          "six",
          "六重奏",
          "6鍵でクリア",
          played.some((r) => r.six && cleared(r)),
        ),
        award(
          "very-hard",
          "極光",
          "VERY HARD でクリア",
          played.some((r) => r.level === "veryHard" && cleared(r)),
        ),
      ],
    ],
    [
      "ORIGIN",
      [
        award(
          "origin-songs",
          "星空の旅人",
          "ORIGIN の5曲をすべてクリア",
          origin.cleared,
          5,
        ),
        award(
          "origin-fc",
          "五つの星",
          "ORIGIN 全5曲の HARD で FC",
          origin.hardFC,
          5,
        ),
        award(
          "overdrive-fc",
          "限界の向こう側",
          "Aurora Overdrive の VERY HARD で FC",
          fc.has("overdrive/veryHard"),
        ),
        award(
          "origin-aa",
          "完璧主義者",
          "ORIGIN の5曲でそれぞれ AA",
          origin.perfect,
          5,
        ),
        award(
          "origin-charts",
          "白夜",
          "ORIGIN の全20譜面をクリア",
          origin.allCleared,
          20,
        ),
        award(
          "origin-perfect",
          "永遠の輝き",
          "ORIGIN の全20譜面で AA",
          origin.allPerfect,
          20,
        ),
      ],
    ],
    [
      "IGNITION",
      [
        award(
          "ignition-songs",
          "点火完了",
          "IGNITION の5曲をすべてクリア",
          ignition.cleared,
          5,
        ),
        award(
          "ignition-fc",
          "五連星",
          "IGNITION 全5曲の HARD で FC",
          ignition.hardFC,
          5,
        ),
        award(
          "singularity-clear",
          "300の壁",
          "Aurora Singularity の VERY HARD をクリア",
          clear.has("singularity/veryHard"),
        ),
        award(
          "singularity-fc",
          "特異点突破",
          "Aurora Singularity の VERY HARD で FC",
          fc.has("singularity/veryHard"),
        ),
        award(
          "ignition-aa",
          "閃光",
          "IGNITION の5曲でそれぞれ AA",
          ignition.perfect,
          5,
        ),
        award(
          "ignition-charts",
          "完全燃焼",
          "IGNITION の全20譜面をクリア",
          ignition.allCleared,
          20,
        ),
        award(
          "ignition-perfect",
          "超新星",
          "IGNITION の全20譜面で AA",
          ignition.allPerfect,
          20,
        ),
      ],
    ],
    [
      "譜面制作",
      [
        award(
          "create",
          "作曲家の第一歩",
          "エディタでノーツを配置して譜面を作る",
        ),
        award("own-fail", "自業自得", "自作譜面を最後まで演奏してクリア失敗"),
        award("own-fc", "有言実行", "自作譜面で FC"),
      ],
    ],
    [
      "隠し実績",
      [
        award("near", "あと一歩", "MISS が1つだけ", false, 1, true),
        award("fast", "せっかち", "1曲で FAST が30回以上", false, 1, true),
        award("slow", "重役出勤", "1曲で SLOW が30回以上", false, 1, true),
        award(
          "watch",
          "観客",
          "お手本を飛ばさずに最後まで鑑賞",
          false,
          1,
          true,
        ),
      ],
    ],
  ];
}

export const awardPrefix = "aurora.award.";
export function readAward(id: string) {
  try {
    return localStorage.getItem(awardPrefix + id) === "1";
  } catch {
    return false;
  }
}
