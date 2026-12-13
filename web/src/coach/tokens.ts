/** Numbers the coach web app's code needs (the stylesheet has its own copies in tokens.css). */
export const WIDE_MIN_PX = 1024;

/** Needs you's thresholds (spec §2.2; the V1 board's), changed here and nowhere else. */
export const NEEDS = {
  /** A rower under this share of practices attended is a "coming less" line. */
  attendanceBelow: 0.7,
  /** ...counted over at least this many practices (Excused left out). */
  minPractices: 4,
  /** Predicted 2k split change in s/500m at or under which a rower is "getting faster" (Phase 3). */
  fasterBy: -0.3,
  /** The look-back for attendance and progress, in weeks. */
  weeks: 4,
  /** How far ahead a water session still needs a crew, in days (Phase 2). */
  boatDays: 7,
  /** A practice next week turns amber when fewer than this share of its audience can come. */
  amberBelow: 0.5,
  /** The page asks for fresh data when it opens and the last load is older than this. */
  staleMs: 30_000,
} as const;
