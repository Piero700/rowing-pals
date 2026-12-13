// Port of Inputs.swift: typed equivalents of the Python session and athlete dicts (SPEC.md §3). Zero, negative and
// non-finite values are still rejected exactly as the Python does.

import type { TierName } from "./tier";

/** One logged session. */
export interface SessionInput {
  /** Echoed back in the anchor so the UI can deep-link. Repeated ids are de-duplicated, keeping the last copy. */
  id: string;
  /** Read as a calendar day on the local calendar (the browser's zone). */
  date: Date;
  /** Total metres for the session. */
  distanceM: number;
  tag: TierName;
  /** Total time in seconds. At least one of `timeS` / `splitS` is needed. */
  timeS: number | null;
  /** Average seconds per 500m. */
  splitS: number | null;
  /** Used for tag validation only. */
  strokeRate: number | null;
  /** Rep distance for interval sessions — the single biggest accuracy win (SPEC.md §7.3). */
  repDistanceM: number | null;
  /** Session RPE, Borg CR10 (0–10); Borg 6–20 values 11–20 are converted. */
  rpe: number | null;
  /** Bodyweight on the day, in kg. */
  bodyweightKg: number | null;
  /** v1.6 (§5.16): a best the rower typed in rather than a logged session — an all-out piece, never load. */
  declared: boolean;
  /** v1.7 (§5.20): a warm-up, cool-down, extra piece or zone-less post — training volume, never pace. */
  volumeOnly: boolean;
}

/** Swift's memberwise `SessionInput.init`, with its defaults. */
export function makeSessionInput(
  fields: Pick<SessionInput, "id" | "date" | "distanceM" | "tag"> & Partial<SessionInput>,
): SessionInput {
  return {
    timeS: null,
    splitS: null,
    strokeRate: null,
    repDistanceM: null,
    rpe: null,
    bodyweightKg: null,
    declared: false,
    volumeOnly: false,
    ...fields,
  };
}

/** The optional athlete profile. Drives the interpretation layer and the cold-start prior; never alters an anchored
 *  prediction (SPEC.md §2.1). */
export interface AthleteProfile {
  /** 5–110; outside that it is dropped with a warning. */
  age: number | null;
  /** The user's own answer. "male"/"female" are recognised; any other non-blank answer routes to the sex-neutral
   *  prior and still counts as a provided profile. */
  sex: string | null;
  /** 25–250 kg; current bodyweight. */
  weightKg: number | null;
}
