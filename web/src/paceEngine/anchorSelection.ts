// Port of AnchorSelection.swift: `Anchor`, `_weighted_median`, `_select_anchor` and `_tier_rpe`.

import type { EngineConfig } from "./engineConfig";
import { normaliseToReference, paulFor, rateCorrection, rpeOffsetCorrection } from "./model";
import { firstMax, firstMin, pyMax, pySum, stableSorted } from "./pythonParity";
import { allTiers, isMaximal, tierNamed, type Tier, type TierName } from "./tier";
import { durationMinutes, sessionTier, type Session } from "./validation";

/** The session (or tier aggregate) the prediction is recovered from. */
export interface Anchor {
  tag: TierName;
  splitS: number;
  effectiveDistanceM: number;
  day: number;
  /** The date of `day`, for `isoformat()` output. */
  date: Date;
  sessionIds: string[];
  method: string;
  intervalAmbiguous: boolean;
  rateMismatch: boolean;
  rpe: number | null;
  rpeMismatch: boolean;
  /** Share of the anchor's duration carrying a usable RPE. */
  rpeCoverage: number;
  /** The piece that weighs most is a best the rower typed in (v1.6). */
  declared: boolean;
  /** v1.7: the newest day of an all-out anchor's pieces — the last measurement (§5.19, §5.20). */
  measuredDay: number | null;
  /** v1.7 steady-zone blend (§5.17): the median piece's corrections, worked out already, and the range base
   *  weighted across the zones present. */
  rpeCorrection: number | null;
  rateCorrection: number;
  rangeBase: number | null;
}

type AnchorFields = Pick<
  Anchor,
  "tag" | "splitS" | "effectiveDistanceM" | "day" | "date" | "sessionIds" | "method" | "intervalAmbiguous" |
  "rateMismatch"
> & Partial<Anchor>;

/** Swift's memberwise `Anchor` init, with its defaults. */
function makeAnchor(fields: AnchorFields): Anchor {
  return {
    rpe: null,
    rpeMismatch: false,
    rpeCoverage: 1.0,
    declared: false,
    measuredDay: null,
    rpeCorrection: null,
    rateCorrection: 0.0,
    rangeBase: null,
    ...fields,
  };
}

export function anchorTier(anchor: Anchor): Tier {
  return tierNamed(anchor.tag);
}

interface Pair {
  value: number;
  weight: number;
}

/** `_weighted_median` of (value, weight) pairs: sort by value (stably, as Python does), walk the running weight, and
 *  return the first value where it reaches half the total. With a total weight of zero or less, the element at
 *  `count / 2`. */
export function weightedMedian(pairs: readonly Pair[]): number {
  if (pairs.length === 0) throw new Error("cannot take the median of an empty sequence");
  const ordered = stableSorted(pairs, (lhs, rhs) => lhs.value < rhs.value);
  const total = pySum(ordered.map((pair) => pair.weight));
  if (total <= 0) return ordered[Math.trunc(ordered.length / 2)].value;
  let running = 0.0;
  for (const pair of ordered) {
    running += pair.weight;
    if (running >= total / 2.0) return pair.value;
  }
  return ordered[ordered.length - 1].value;
}

/** `_tier_rpe`: (median RPE, coverage, majority mismatch) for a submaximal tier. Only ratings consistent with their
 *  tag enter the median; coverage is the rated share of the duration. */
export function tierRPE(candidates: readonly Session[]): { rpe: number | null; coverage: number; mismatch: boolean } {
  const total = pySum(candidates.map(durationMinutes));
  const rated: Pair[] = [];
  const usable: Pair[] = [];
  for (const session of candidates) {
    if (session.rpe === null) continue;
    rated.push({ value: session.rpe, weight: durationMinutes(session) });
    if (!session.rpeMismatch) usable.push({ value: session.rpe, weight: durationMinutes(session) });
  }
  const mismatches = candidates.filter((session) => session.rpeMismatch).length;
  const majorityMismatch = mismatches > candidates.length / 2.0;
  if (rated.length === 0 || total <= 0) return { rpe: null, coverage: 0.0, mismatch: majorityMismatch };
  if (usable.length === 0) {
    // Every rating contradicts the tag: report it, but with zero coverage it never moves the pace (§8.9, fix 9).
    return { rpe: weightedMedian(rated), coverage: 0.0, mismatch: majorityMismatch };
  }
  const coverage = pySum(usable.map((pair) => pair.weight)) / total;
  return { rpe: weightedMedian(usable), coverage, mismatch: majorityMismatch };
}

/** `_blend_weight` (v1.6): halving every `blendDistanceHalvingLog2` doublings from the target and every
 *  `blendRecencyHalfLifeDays` of age. */
export function blendWeight(session: Session, targetDistance: number, asOfDay: number, config: EngineConfig): number {
  const doublings = Math.abs(Math.log2(targetDistance / pyMax(session.effectiveDistanceM, 1e-9)));
  const ageDays = Math.max(0, asOfDay - session.day);
  return (
    Math.pow(0.5, doublings / config.blendDistanceHalvingLog2) * Math.pow(0.5, ageDays / config.blendRecencyHalfLifeDays)
  );
}

/** `_blended_anchor` (v1.6): every all-out piece in the tier, each turned into its own 2k equivalent and averaged by
 *  `blendWeight`, returned as one synthetic anchor at the weighted geometric-mean distance whose split normalises
 *  back to exactly that 2k. One piece on its own is the v1.5 closest-distance anchor. */
export function blendedAnchor(
  candidates: readonly Session[],
  tag: TierName,
  targetDistance: number,
  asOfDay: number,
  config: EngineConfig,
  paul: number | null = null,
): Anchor | null {
  const tier = tierNamed(tag);
  const pairs = candidates.map((session) => ({
    weight: blendWeight(session, targetDistance, asOfDay, config),
    session,
  }));
  // sorted(key=(weight, day), reverse=True): heaviest first, then newest; stable on ties.
  const weighted = stableSorted(pairs, (lhs, rhs) =>
    lhs.weight !== rhs.weight ? lhs.weight > rhs.weight : lhs.session.day > rhs.session.day,
  );
  if (weighted.length === 0) return null;
  const dominant = weighted[0].session;
  let splitS: number;
  let distance: number;
  let method: string;
  if (weighted.length === 1) {
    splitS = dominant.splitS;
    distance = dominant.effectiveDistanceM;
    method = "closest_distance";
  } else {
    const total = pySum(weighted.map((pair) => pair.weight));
    const twoKTerms = weighted.map(
      (pair) =>
        pair.weight *
        normaliseToReference(pair.session.splitS, pair.session.effectiveDistanceM, tier, config, paul).s2k,
    );
    const twoK = pySum(twoKTerms) / total;
    const logTerms = weighted.map((pair) => pair.weight * Math.log2(pair.session.effectiveDistanceM));
    distance = Math.pow(2.0, pySum(logTerms) / total);
    const projection = tier.paulWeight * paulFor(tier, config, paul) * Math.log2(distance / tier.refDistanceM);
    splitS = twoK + projection + tier.offset;
    method = "weighted_blend";
  }
  return makeAnchor({
    tag,
    splitS,
    effectiveDistanceM: distance,
    day: dominant.day,
    date: dominant.date,
    sessionIds: weighted.map((pair) => pair.session.id),
    method,
    intervalAmbiguous: dominant.intervalAmbiguous,
    rateMismatch: dominant.rateMismatch,
    rpe: dominant.rpe,
    rpeMismatch: dominant.rpeMismatch,
    declared: dominant.declared,
    measuredDay: weighted.reduce((most, pair) => Math.max(most, pair.session.day), -Infinity),
  });
}

interface Entry {
  value: number;
  weight: number;
  minutes: number;
  session: Session;
  rpe: number;
  rate: number;
}

/** `_steady_blend_anchor` (v1.7, §5.17): every steady piece together. Each gives its own 2k equivalent — inversion,
 *  RPE correction scaled by its zone's rated coverage, rate correction — and the weighted median is taken, weight =
 *  minutes × recency × zone trust (1 / base²). The anchor reported is the median piece itself. */
export function steadyBlendAnchor(candidates: readonly Session[], asOfDay: number, config: EngineConfig): Anchor | null {
  const coverage = new Map<TierName, number>();
  for (const tier of allTiers) {
    if (candidates.some((session) => session.tag === tier.name)) {
      coverage.set(tier.name, tierRPE(candidates.filter((session) => session.tag === tier.name)).coverage);
    }
  }
  const entries: Entry[] = candidates.map((session) => {
    const tier = sessionTier(session);
    const reference = normaliseToReference(session.splitS, session.effectiveDistanceM, tier, config).s2k;
    const rpe =
      rpeOffsetCorrection(session.rpe, tier, session.rpeMismatch, config) * (coverage.get(session.tag) ?? 0.0);
    const rate = rateCorrection(session.strokeRate, tier, config);
    const ageDays = Math.max(0, asOfDay - session.day);
    const recency = Math.pow(0.5, ageDays / config.submaximalBlendHalfLifeDays);
    const base = config.rangeBaseSplitS[session.tag] ?? 1.0;
    const minutes = durationMinutes(session) * recency;
    return { value: reference + rpe + rate, weight: minutes / (base * base), minutes, session, rpe, rate };
  });
  // sorted(key=(value, -day)): lowest 2k first, newest first on a tie; stable.
  const ordered = stableSorted(entries, (lhs, rhs) =>
    lhs.value !== rhs.value ? lhs.value < rhs.value : lhs.session.day > rhs.session.day,
  );
  if (ordered.length === 0) return null;
  const total = pySum(ordered.map((entry) => entry.weight));
  let median = ordered[Math.trunc(ordered.length / 2)];
  if (total > 0) {
    let running = 0.0;
    for (const entry of ordered) {
      running += entry.weight;
      if (running >= total / 2.0) {
        median = entry;
        break;
      }
    }
  }
  const piece = median.session;
  const minutes = pySum(entries.map((entry) => entry.minutes));
  const trust = pySum(
    entries.map((entry) => {
      const base = config.rangeBaseSplitS[entry.session.tag] ?? 1.0;
      return entry.minutes / (base * base);
    }),
  );
  const rangeBase = trust > 0 ? Math.sqrt(minutes / trust) : (config.rangeBaseSplitS[piece.tag] ?? null);
  const newestSession = firstMax(candidates, (lhs, rhs) => lhs.day < rhs.day);
  if (newestSession === null) return null;
  const newest = newestSession.day;
  const rateMismatches = candidates.filter((session) => session.rateMismatch).length;
  const rpeMismatches = candidates.filter((session) => session.rpeMismatch).length;
  return makeAnchor({
    tag: piece.tag,
    splitS: piece.splitS,
    effectiveDistanceM: piece.effectiveDistanceM,
    day: newest,
    date: newestSession.date,
    sessionIds: candidates.map((session) => session.id),
    method: "zone_blend",
    intervalAmbiguous: candidates.some((session) => session.intervalAmbiguous),
    rateMismatch: rateMismatches > candidates.length / 2.0,
    rpe: piece.rpe,
    rpeMismatch: rpeMismatches > candidates.length / 2.0,
    rpeCoverage: coverage.get(piece.tag) ?? 0.0,
    rpeCorrection: median.rpe,
    rateCorrection: median.rate,
    rangeBase,
  });
}

function newestDay(sessions: readonly Session[]): number {
  return sessions.length === 0 ? 0 : sessions.reduce((most, session) => Math.max(most, session.day), -Infinity);
}

/** `_select_anchor`: walk tiers in rank order. Maximal tiers blend every all-out piece (v1.6), or with
 *  "closest_distance" take the single closest (then most recent); submaximal tiers aggregate. */
export function selectAnchor(
  sessions: readonly Session[],
  targetDistance: number,
  config: EngineConfig,
  asOfDay: number | null = null,
  paul: number | null = null,
): Anchor | null {
  if (sessions.length === 0) return null;

  for (const tier of allTiers) {
    const candidates = sessions.filter((session) => session.tag === tier.name);
    if (candidates.length === 0) continue;

    if (isMaximal(tier) && config.maximalAnchorMethod === "blend") {
      const reference = asOfDay ?? newestDay(sessions);
      const anchor = blendedAnchor(candidates, tier.name, targetDistance, reference, config, paul);
      if (anchor !== null) return anchor;
      continue;
    }

    if (isMaximal(tier)) {
      // min by (|log2(target / effective)|, -day): closest distance, then most recent.
      const closeness = (session: Session): [number, number] => [
        Math.abs(Math.log2(targetDistance / pyMax(session.effectiveDistanceM, 1e-9))),
        -session.day,
      ];
      const best = firstMin(candidates, (lhs, rhs) => {
        const a = closeness(lhs);
        const b = closeness(rhs);
        return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
      });
      if (best === null) continue;
      return makeAnchor({
        tag: tier.name,
        splitS: best.splitS,
        effectiveDistanceM: best.effectiveDistanceM,
        day: best.day,
        date: best.date,
        sessionIds: [best.id],
        method: "closest_distance",
        intervalAmbiguous: best.intervalAmbiguous,
        rateMismatch: best.rateMismatch,
        rpe: best.rpe,
        rpeMismatch: best.rpeMismatch,
        declared: best.declared,
        measuredDay: best.day,
      });
    }

    if (config.submaximalAnchorMethod === "blend") {
      // Every steady zone together, not just this best-ranked one (v1.7, §5.17).
      const steady = sessions.filter((session) => !isMaximal(sessionTier(session)));
      const reference = asOfDay ?? newestDay(sessions);
      const anchor = steadyBlendAnchor(steady, reference, config);
      if (anchor !== null) return anchor;
      continue;
    }

    if (config.submaximalAnchorMethod === "single_session") {
      // max by (distance, day): longest, then most recent.
      const best = firstMax(
        candidates,
        (lhs, rhs) => lhs.distanceM < rhs.distanceM || (lhs.distanceM === rhs.distanceM && lhs.day < rhs.day),
      );
      if (best === null) continue;
      return makeAnchor({
        tag: tier.name,
        splitS: best.splitS,
        effectiveDistanceM: best.effectiveDistanceM,
        day: best.day,
        date: best.date,
        sessionIds: [best.id],
        method: "longest_single_session",
        intervalAmbiguous: best.intervalAmbiguous,
        rateMismatch: best.rateMismatch,
        rpe: best.rpe,
        rpeMismatch: best.rpeMismatch,
      });
    }

    const split = weightedMedian(candidates.map((session) => ({ value: session.splitS, weight: durationMinutes(session) })));
    const distance = weightedMedian(
      candidates.map((session) => ({ value: session.effectiveDistanceM, weight: durationMinutes(session) })),
    );
    const effort = tierRPE(candidates);
    const newest = firstMax(candidates, (lhs, rhs) => lhs.day < rhs.day);
    if (newest === null) continue;
    const rateMismatches = candidates.filter((session) => session.rateMismatch).length;
    return makeAnchor({
      tag: tier.name,
      splitS: split,
      effectiveDistanceM: distance,
      day: newest.day,
      date: newest.date,
      sessionIds: candidates.map((session) => session.id),
      method: "duration_weighted_median",
      intervalAmbiguous: candidates.some((session) => session.intervalAmbiguous),
      rateMismatch: rateMismatches > candidates.length / 2.0,
      rpe: effort.rpe,
      rpeMismatch: effort.mismatch,
      rpeCoverage: effort.coverage,
    });
  }

  return null;
}
