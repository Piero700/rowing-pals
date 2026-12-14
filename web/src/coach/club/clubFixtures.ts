import type { ClubPerson } from "./clubService";

export const person = (id: string, displayName: string, patch: Partial<ClubPerson> = {}): ClubPerson => ({
  id, displayName, role: "member", category: "senior", isCoach: false, isRower: true, clubJoinedAt: "2025-09-12T10:00:00Z", ...patch,
});

/** Joe owns the club, Ines is a co-owner, Marcus an admin, Nina a plain member, Pat a coach who doesn't row. */
export const joe = person("u-joe", "Joe Fenwick", { role: "owner", isCoach: true });
export const ines = person("u-ines", "Ines Okafor", { role: "co_owner" });
export const marcus = person("u-marcus", "Marcus Reilly", { role: "admin" });
export const nina = person("u-nina", "Nina Bergstrom", { category: "novice" });
export const pat = person("u-pat", "Pat Doyle", { isCoach: true, isRower: false });
