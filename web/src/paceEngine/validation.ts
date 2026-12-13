// Port of Validation.swift: `_to_float`, `parse_duration` (numeric path), `_normalise_rpe`, `_normalise_sex`,
// `Athlete`, `_normalise_athlete`, `Session`, `_normalise_session` and `_dedupe_raw`.

import type { EngineConfig } from "./engineConfig";
import { formatSeconds } from "./formatting";
import type { AthleteProfile, SessionInput } from "./inputs";
import { formatFixed, pyG, pyMin } from "./pythonParity";
import { rpeMid, tierNamed, type Tier, type TierName } from "./tier";

// MARK: - Numbers

/** `_to_float`: a finite number, else null. */
export function toFloat(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return value;
}

/** `parse_duration` for a number: finite and positive, else null. */
export function parseDuration(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value) || !(value > 0)) return null;
  return value;
}

/** `_normalise_rpe`: onto Borg CR10 (0–10). Values strictly between 10 and 11 are neither scale and are rejected;
 *  11–20 are Borg 6–20 and convert as (v − 6) / 1.4. */
export function normaliseRPE(value: number | null | undefined): number | null {
  let number = toFloat(value);
  if (number === null) return null;
  if (10.0 < number && number < 11.0) return null;
  if (11.0 <= number && number <= 20.0) number = (number - 6.0) / 1.4;
  if (!(0.0 <= number && number <= 10.0)) return null;
  return number;
}

/** `_normalise_sex`: "male", "female", or null for anything else (a legitimate answer). */
export function normaliseSex(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const text = value.trim().toLowerCase();
  if (["m", "male", "man"].includes(text)) return "male";
  if (["f", "female", "woman"].includes(text)) return "female";
  return null;
}

// MARK: - Athlete

/** The parsed profile (`Athlete`). Every field optional. */
export interface Athlete {
  age: number | null;
  sex: string | null;
  weightKg: number | null;
  /** True when the sex/gender question was answered at all, including with a value outside male/female. */
  sexDeclared: boolean;
}

export function athleteIsEmpty(athlete: Athlete): boolean {
  return athlete.age === null && athlete.weightKg === null && athlete.sex === null && !athlete.sexDeclared;
}

/** `_normalise_athlete`. Never fails; implausible values are dropped with a warning. */
export function normaliseAthlete(raw: AthleteProfile | null | undefined, warnings: string[]): Athlete {
  if (raw === null || raw === undefined) return { age: null, sex: null, weightKg: null, sexDeclared: false };

  let age = toFloat(raw.age);
  if (age !== null && !(5.0 <= age && age <= 110.0)) {
    warnings.push(`athlete age ${pyG(age)} is outside 5-110; ignored`);
    age = null;
  }

  let weight = toFloat(raw.weightKg);
  if (weight !== null && !(25.0 <= weight && weight <= 250.0)) {
    warnings.push(`athlete weight ${pyG(weight)}kg is outside 25-250; ignored`);
    weight = null;
  }

  const sex = normaliseSex(raw.sex);
  const sexDeclared = raw.sex !== null && raw.sex !== undefined && raw.sex.trim() !== "";
  if (sex === null && sexDeclared) {
    warnings.push("athlete sex not recognised as male/female; using the sex-neutral prior");
  }

  return { age, sex, weightKg: weight, sexDeclared };
}

// MARK: - Session

/** A validated, canonical session (`Session`). */
export interface Session {
  readonly id: string;
  /** Calendar day number (see `CalendarDays`). */
  readonly day: number;
  /** The original date, for `isoformat()` output. */
  readonly date: Date;
  readonly distanceM: number;
  readonly timeS: number;
  readonly splitS: number;
  readonly tag: TierName;
  readonly strokeRate: number | null;
  readonly repDistanceM: number | null;
  readonly effectiveDistanceM: number;
  readonly intervalAmbiguous: boolean;
  readonly rateMismatch: boolean;
  readonly rpe: number | null;
  readonly rpeMismatch: boolean;
  readonly bodyweightKg: number | null;
  /** v1.6: a best the rower typed in, not a logged session (§5.16). */
  readonly declared: boolean;
  /** v1.7: training volume only, never pace (§5.20). */
  readonly volumeOnly: boolean;
}

export function durationMinutes(session: Session): number {
  return session.timeS / 60.0;
}

/** One unbroken piece: no rep distance shorter than the piece, and not suspected of being unlabelled intervals. */
export function isContinuous(session: Session): boolean {
  return !session.intervalAmbiguous && (session.repDistanceM === null || session.repDistanceM >= session.distanceM);
}

export function sessionTier(session: Session): Tier {
  return tierNamed(session.tag);
}

/** Signed RPE distance from the tier's expected midpoint; 0.0 when RPE is absent. */
export function rpeDeviation(session: Session): number {
  if (session.rpe === null) return 0.0;
  return session.rpe - rpeMid(sessionTier(session));
}

/** `_normalise_session`. Returns null if unusable, with a warning naming the row. */
export function normaliseSession(
  raw: SessionInput,
  index: number,
  day: number,
  config: EngineConfig,
  warnings: string[],
): Session | null {
  // `str(_pluck(raw, "id") or f"row-{index}")` — an empty id is falsy in Python.
  const sessionId = raw.id === "" ? `row-${index}` : raw.id;
  const tag = raw.tag;
  const tier = tierNamed(tag);

  const distance = toFloat(raw.distanceM);
  if (distance === null || !(distance > 0)) {
    warnings.push(`${sessionId}: distance must be a positive number, skipped`);
    return null;
  }

  let timeS = parseDuration(raw.timeS);
  let splitS = parseDuration(raw.splitS);

  // Derive whichever of time/split is absent.
  const derivedSplit = timeS === null ? null : (timeS / distance) * 500.0;
  if (splitS === null && derivedSplit === null) {
    warnings.push(`${sessionId}: needs at least one of time or average split, skipped`);
    return null;
  }
  if (splitS === null) {
    splitS = derivedSplit;
  } else if (derivedSplit !== null) {
    const divergence = Math.abs(derivedSplit - splitS) / derivedSplit;
    if (divergence > config.splitMismatchTolerance) {
      // Prefer the derived value: a typed average split can silently exclude rest.
      warnings.push(
        `${sessionId}: stated split ${formatSeconds(splitS) ?? ""} disagrees with ` +
          `time/distance (${formatSeconds(derivedSplit) ?? ""}) by ` +
          `${formatFixed(divergence * 100, 0)}%; using time/distance`,
      );
      splitS = derivedSplit;
    }
  }
  if (splitS === null) return null;
  const split = splitS;
  if (timeS === null) timeS = (split * distance) / 500.0;
  const time = timeS;

  if (!(0 < split && split < config.ceilingSplit * 2)) {
    warnings.push(`${sessionId}: implausible split ${formatFixed(split, 1)}s, skipped`);
    return null;
  }

  let strokeRate = toFloat(raw.strokeRate);
  if (strokeRate !== null && !(0 < strokeRate && strokeRate < 60)) strokeRate = null;
  const rateMismatch = strokeRate === null ? false : !(tier.rateLo <= strokeRate && strokeRate <= tier.rateHi);

  // A declared rep distance is trusted; without one, a maximal-tier session too long to be one continuous effort is
  // flagged rather than guessed at.
  let repDistance = toFloat(raw.repDistanceM);
  if (repDistance !== null && repDistance <= 0) repDistance = null;
  let intervalAmbiguous = false;
  let effectiveDistance: number;
  if (repDistance !== null) {
    effectiveDistance = pyMin(repDistance, distance);
  } else {
    effectiveDistance = distance;
    const suspicion = config.intervalSuspicionM[tag];
    if (suspicion !== undefined && distance > suspicion) intervalAmbiguous = true;
  }

  // A rating far from the tier's band is a contradiction, not a pace correction.
  const rpe = normaliseRPE(raw.rpe);
  const rpeMismatch = rpe !== null && Math.abs(rpe - rpeMid(tier)) > config.rpeContradictionPoints;

  let bodyweight = toFloat(raw.bodyweightKg);
  if (bodyweight !== null && !(25.0 <= bodyweight && bodyweight <= 250.0)) {
    warnings.push(`${sessionId}: bodyweight ${pyG(bodyweight)}kg is outside 25-250; ignored`);
    bodyweight = null;
  }

  return {
    id: sessionId,
    day,
    date: raw.date,
    distanceM: distance,
    timeS: time,
    splitS: split,
    tag,
    strokeRate,
    repDistanceM: repDistance,
    effectiveDistanceM: effectiveDistance,
    intervalAmbiguous,
    rateMismatch,
    rpe,
    rpeMismatch,
    bodyweightKg: bodyweight,
    declared: raw.declared,
    volumeOnly: raw.volumeOnly,
  };
}

// MARK: - De-duplication

/** `_dedupe_raw`: drop repeated ids, keeping the LAST occurrence. Runs before parsing, so a retried upload never
 *  doubles the training load; the later copy is the edited one. */
export function dedupe(raw: readonly SessionInput[], warnings: string[], flags: string[]): SessionInput[] {
  const lastIndex = new Map<string, number>();
  raw.forEach((session, index) => lastIndex.set(session.id, index));
  const kept: SessionInput[] = [];
  let dropped = 0;
  raw.forEach((session, index) => {
    if (lastIndex.get(session.id) !== index) {
      dropped += 1;
      return;
    }
    kept.push(session);
  });
  if (dropped > 0) {
    warnings.push(`${dropped} duplicate session(s) by id were ignored; kept the latest copy of each`);
    flags.push("duplicate_sessions_removed");
  }
  return kept;
}
