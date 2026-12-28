// Display coordinates only. The audio clock and input offsets stay independent.
export const laneHeight = 720;
export const defaultLine = { lineGap: 60, lineWeight: 6 };
export type LineSettings = typeof defaultLine;
export function validLine(v: Partial<LineSettings>) {
  const { lineGap: g, lineWeight: w } = v;
  return (
    (g === undefined ||
      (Number.isInteger(g) && g >= 6 && g <= 240 && g % 6 === 0)) &&
    (w === undefined || w === 3 || w === 6 || w === 10)
  );
}
export function lineY(gap: number) {
  return laneHeight - gap;
}
