/** Rowers in each boat type, not counting a cox (as the app's BoatType). */
const ROWERS: Record<string, number> = { "1x": 1, "2x": 2, "2-": 2, "4-": 4, "4+": 4, "4x": 4, "4x+": 4, "8+": 8 };

export interface DetailBoat {
  name: string;
  boatType: string;
  seats: { seat: number; userId: string }[];
}

/** "You’re coxing", "You’re at stroke in", "You’re in seat 3 in" … (as the app's BoatRules.seatPhrase). */
export function seatPhrase(seat: number, boatType: string): string {
  const rowers = ROWERS[boatType] ?? 0;
  if (seat === 0) return "You’re coxing";
  if (rowers === 1) return "You’re in";
  if (seat === rowers) return "You’re at stroke in";
  if (seat === 1) return "You’re at bow in";
  return `You’re in seat ${seat} in`;
}

/** "Also out: W1 eight, Novice four" for a cox (decision 131), "Out: …" when they're in none; null with no others.
 * Only published boats: a coach who coxes can read the rest too. */
export function otherBoats(boats: (DetailBoat & { sent: boolean })[], userId: string): string | null {
  const isMine = (b: DetailBoat) => b.seats.some((s) => s.userId === userId);
  const names = boats.filter((b) => b.sent && !isMine(b)).map((b) => b.name);
  return names.length === 0 ? null : `${boats.some(isMine) ? "Also out" : "Out"}: ${names.join(", ")}`;
}

/** "You’re at stroke in M1 four", "3 boats", "No boats yet" (as the app's water row). */
export function waterDetail(boats: DetailBoat[], userId: string): string {
  for (const boat of boats) {
    const mine = boat.seats.find((s) => s.userId === userId);
    if (mine) return `${seatPhrase(mine.seat, boat.boatType)} ${boat.name}`;
  }
  if (boats.length === 0) return "No boats yet";
  return boats.length === 1 ? "1 boat" : `${boats.length} boats`;
}
