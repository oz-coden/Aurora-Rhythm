export type AudioAnchor = { offsetMs: number; startSeconds: number };
export type ClockReading = { contextTime: number; performanceTime: number };
// Both stamps are in the same monotonic time domain as DOM Event.timeStamp.
// Timestamp 0 is emitted by some engines before the first output quantum.
export function songTime(
  anchor: AudioAnchor,
  eventMs: number,
  now: ClockReading,
  output?: Partial<ClockReading>,
) {
  const reading =
    typeof output?.contextTime === "number" &&
    typeof output.performanceTime === "number" &&
    output.contextTime > 0 &&
    output.performanceTime > 0 &&
    Math.abs(now.performanceTime - output.performanceTime) < 350
      ? {
          contextTime: output.contextTime,
          performanceTime: output.performanceTime,
        }
      : now;
  return (
    anchor.offsetMs +
    (reading.contextTime - anchor.startSeconds) * 1000 +
    eventMs -
    reading.performanceTime
  );
}
