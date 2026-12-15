// Builders for the Boats tests.
import type { SavedBoatRecord, SessionBoat } from "./boatService";

export const member = (id: string, displayName: string) => ({ id, displayName, side: null, gender: null, category: null });

export function boat(id: string, sessionId: string, userIds: string[], o: Partial<SessionBoat> = {}): SessionBoat {
  return {
    id, sessionId, position: 0, name: `Boat ${id}`, boatType: "4-", rigging: "stroke", sides: null, savedBoatId: null, sentAt: null, lastSentAt: null,
    colour: null, seats: userIds.map((userId, i) => ({ seat: i + 1, userId })), ...o,
  };
}

export function savedBoat(id: string, userIds: string[], o: Partial<SavedBoatRecord> = {}): SavedBoatRecord {
  return {
    id, name: `Saved ${id}`, boatType: "4-", rigging: "stroke", sides: null, colour: null, uses: 0,
    seats: userIds.map((userId, i) => ({ seat: i + 1, userId })), ...o,
  };
}
