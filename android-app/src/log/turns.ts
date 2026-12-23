import { isTyped, postedReps, splitFor, type Piece } from "./draft";

/* A port of the iPhone's TurnRules: a workout rowed in turns on one erg, its pieces going round the rowers in order. */

/** One rep, or a whole continuous piece: what one rower rowed. `key` stays with it when the pieces around it change. */
export type Turn = { key: string; pieceId: string; isRep: boolean; distanceM: number; timeMs: number; rate: number | null; splitMs: number; photographed: boolean };

export const isWarmupOrCooldown = (piece: Piece) => piece.label === "warmup" || piece.label === "cooldown";

export function turnsIn(pieces: readonly Piece[]): Turn[] {
  return pieces.filter((piece) => !isWarmupOrCooldown(piece)).flatMap((piece) => {
    const base = { pieceId: piece.id, photographed: !isTyped(piece) };
    const reps = postedReps(piece);
    const turn = (key: string, isRep: boolean, distanceM: number, timeMs: number, rate: number): Turn =>
      ({ ...base, key, isRep, distanceM, timeMs, rate: rate > 0 ? rate : null, splitMs: splitFor(distanceM, timeMs) });
    if (reps.length > 0) return reps.map((rep, i) => turn(`${piece.id}/${i}`, true, rep.distanceM, rep.timeMs, rep.rate));
    return [turn(piece.id, false, piece.distanceM, piece.timeMs, Math.round(piece.rate))];
  });
}

/** Who rowed each turn: the rowers in order, round and round, except where one was moved to somebody else. */
export function ownersOf(turns: readonly Turn[], rowers: readonly string[], moved: Readonly<Record<string, string>>): string[] {
  if (rowers.length === 0) return [];
  return turns.map((turn, i) => (rowers.includes(moved[turn.key]) ? moved[turn.key] : rowers[i % rowers.length]));
}
