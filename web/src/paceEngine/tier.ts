// Port of Tier.swift (`Tier` and `TIERS` in pace_engine.py). Constants unchanged.
//
// Every observed session is modelled as observed_split(d, T) = S2k + w_T × 5 × log2(d / ref_T) + g_T (SPEC.md §2),
// where w_T is `paulWeight`, ref_T is `refDistanceM` and g_T is `offset`.

/** The five zones, spelled as the engine, its flags and its output spell them. */
export type TierName = "AN" | "TR" | "AT" | "UT1" | "UT2";

/** Physiological constants for one training intensity zone. */
export interface Tier {
  readonly name: TierName;
  /** TRIMP-lite intensity multiplier, applied to session duration in minutes. */
  readonly load: number;
  /** Seconds per 500m this tier sits above maximal 2000m pace, measured at `refDistanceM`. */
  readonly offset: number;
  /** The distance at which `offset` is quoted — the tier's typical session or rep length. */
  readonly refDistanceM: number;
  /** How strongly this tier's pace decays with distance, as a fraction of Paul's Law. */
  readonly paulWeight: number;
  /** Plausible average stroke rate; outside it the tag is probably wrong. */
  readonly rateLo: number;
  readonly rateHi: number;
  /** Plausible session RPE on the Borg CR10 scale. */
  readonly rpeLo: number;
  readonly rpeHi: number;
  /** Anchor selection priority, lower is better. */
  readonly rank: number;
}

export const tierNames: readonly TierName[] = ["AN", "TR", "AT", "UT1", "UT2"];

export function rpeMid(tier: Tier): number {
  return (tier.rpeLo + tier.rpeHi) / 2.0;
}

/** The zone's usual rate: the middle of its plausible range (v1.7, §5.18). */
export function rateMid(tier: Tier): number {
  return (tier.rateLo + tier.rateHi) / 2.0;
}

/** AN and TR (`MAXIMAL_TIERS`). */
export function isMaximal(tier: Tier): boolean {
  return tier.name === "AN" || tier.name === "TR";
}

// Seed calibration, verified mutually consistent for a 1:45.0 2k athlete by the Python reference.
const an: Tier = { name: "AN", load: 3.0, offset: 0.0, refDistanceM: 2000.0, paulWeight: 1.0,
  rateLo: 28.0, rateHi: 44.0, rpeLo: 9.0, rpeHi: 10.0, rank: 1 };
const tr: Tier = { name: "TR", load: 2.0, offset: 8.0, refDistanceM: 4000.0, paulWeight: 0.85,
  rateLo: 26.0, rateHi: 36.0, rpeLo: 7.0, rpeHi: 8.5, rank: 2 };
const at: Tier = { name: "AT", load: 1.5, offset: 13.0, refDistanceM: 8000.0, paulWeight: 0.5,
  rateLo: 20.0, rateHi: 30.0, rpeLo: 5.5, rpeHi: 7.0, rank: 3 };
const ut1: Tier = { name: "UT1", load: 1.2, offset: 17.0, refDistanceM: 12000.0, paulWeight: 0.25,
  rateLo: 18.0, rateHi: 26.0, rpeLo: 4.0, rpeHi: 5.5, rank: 4 };
const ut2: Tier = { name: "UT2", load: 1.0, offset: 22.0, refDistanceM: 16000.0, paulWeight: 0.15,
  rateLo: 14.0, rateHi: 22.0, rpeLo: 2.0, rpeHi: 4.0, rank: 5 };

/** Every tier in rank order — also the iteration order of the Python `TIERS` dict. */
export const allTiers: readonly Tier[] = [an, tr, at, ut1, ut2];

const byName: Record<TierName, Tier> = { AN: an, TR: tr, AT: at, UT1: ut1, UT2: ut2 };

export function tierNamed(name: TierName): Tier {
  return byName[name];
}

export function isTierName(value: string): value is TierName {
  return (tierNames as readonly string[]).includes(value);
}
