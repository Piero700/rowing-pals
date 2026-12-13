// Port of SteadyChange.swift (`SteadyChange` and `_steady_change`, v1.7, SPEC.md §5.19).

import { anchorTier, weightedMedian, type Anchor } from "./anchorSelection";
import type { EngineConfig } from "./engineConfig";
import { pieceTwoK } from "./model";
import { pySum } from "./pythonParity";
import { allTiers, type TierName } from "./tier";
import { durationMinutes, sessionTier, type Session } from "./validation";

/** How the rower's other pieces have moved since their newest all-out piece. */
export interface SteadyChange {
  /** After minus before, 2k-equivalent seconds per 500m (negative = faster). */
  changeS: number;
  piecesBefore: number;
  piecesAfter: number;
  zones: TierName[];
}

/** `_steady_change`: every piece in a lower-ranked zone than the anchor, compared within its own zone — the
 *  duration-weighted median 2k equivalent after the measurement day minus the one on or before it — so the rower's
 *  personal gap between zones cancels. Zones combine by their minutes. Null without enough pieces on both sides. */
export function measureSteadyChange(
  sessions: readonly Session[],
  anchor: Anchor,
  config: EngineConfig,
  paul: number | null,
): SteadyChange | null {
  const measuredDay = anchor.measuredDay;
  if (!config.steadyTrend || measuredDay === null) return null;
  const anchorRank = anchorTier(anchor).rank;
  const supporting = sessions.filter(
    (session) => !session.declared && !session.volumeOnly && sessionTier(session).rank > anchorRank,
  );
  const changes: { change: number; minutes: number }[] = [];
  const zones: TierName[] = [];
  let beforeCount = 0;
  let afterCount = 0;
  // Python iterates `sorted({tags}, key=rank)`: allTiers is rank order.
  for (const tier of allTiers) {
    const zone = supporting.filter((session) => session.tag === tier.name);
    if (zone.length === 0) continue;
    const toPair = (session: Session) => ({ value: pieceTwoK(session, config, paul), weight: durationMinutes(session) });
    const before = zone.filter((session) => session.day <= measuredDay).map(toPair);
    const after = zone.filter((session) => session.day > measuredDay).map(toPair);
    if (before.length === 0 || after.length === 0) continue;
    changes.push({
      change: weightedMedian(after) - weightedMedian(before),
      minutes: pySum(zone.map(durationMinutes)),
    });
    zones.push(tier.name);
    beforeCount += before.length;
    afterCount += after.length;
  }
  if (changes.length === 0 || beforeCount < config.steadyTrendMinPieces || afterCount < config.steadyTrendMinPieces) {
    return null;
  }
  const minutes = pySum(changes.map((entry) => entry.minutes));
  const change = minutes > 0 ? pySum(changes.map((entry) => entry.change * entry.minutes)) / minutes : 0.0;
  return { changeS: change, piecesBefore: beforeCount, piecesAfter: afterCount, zones };
}
