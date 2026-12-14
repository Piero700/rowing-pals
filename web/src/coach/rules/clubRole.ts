import type { ClubRole } from "../../setup/setupService";

export type { ClubRole };

/** The app's copy of the club permission rules (ClubRole.swift, decision 25). The database enforces the same rules in
 * docs/migrations/2026-09-30-clubs.sql; these keep the buttons the page shows honest. */

export const CLUB_ROLES: readonly ClubRole[] = ["member", "admin", "co_owner", "owner"];

const RANKS: Record<ClubRole, number> = { member: 0, admin: 1, co_owner: 2, owner: 3 };
const LABELS: Record<ClubRole, string> = { member: "Member", admin: "Admin", co_owner: "Co-owner", owner: "Owner" };

export const clubRoleRank = (role: ClubRole): number => RANKS[role];
export const clubRoleLabel = (role: ClubRole): string => LABELS[role];

/** Whether `a` ranks below `b` (ClubRole is Comparable on the iPhone). */
export const roleBelow = (a: ClubRole, b: ClubRole): boolean => RANKS[a] < RANKS[b];

/** The database's value as a role; anything else (a column that is missing) is a member. */
export function clubRoleFromDatabase(raw: string | null | undefined): ClubRole {
  return CLUB_ROLES.find((r) => r === raw) ?? "member";
}

/** Answer requests, invite, remove members below them. */
export const canManageMembers = (role: ClubRole): boolean => RANKS[role] >= RANKS.admin;
/** Change roles and edit the club. */
export const canEditClub = (role: ClubRole): boolean => RANKS[role] >= RANKS.co_owner;
/** Make someone a coach, or stop: mirrors set_club_coach (decision 39). */
export const canMakeCoach = (role: ClubRole): boolean => RANKS[role] >= RANKS.co_owner;

/** Mirrors remove_club_member. */
export const canRemove = (mine: ClubRole, other: ClubRole): boolean => canManageMembers(mine) && roleBelow(other, mine);

/** The roles `mine` may give `other`, mirroring set_club_role: co-owners and up change the roles of those below them;
 * only the owner makes or unmakes co-owners. */
export function assignableRoles(mine: ClubRole, other: ClubRole): ClubRole[] {
  if (!canEditClub(mine) || !roleBelow(other, mine)) return [];
  return mine === "owner" ? ["member", "admin", "co_owner"] : ["member", "admin"];
}

/** The tag on a club row (ClubJoinPolicy.tag). */
export function joinPolicyTag(raw: string): string | null {
  switch (raw) {
    case "open":
      return "Open membership";
    case "approval":
      return "Approval required";
    case "invite":
      return "Invitation only";
    default:
      return null;
  }
}

/** ClubFocus on the iPhone: the database's raw value when it is one of the three, else null. */
export function clubFocusFromDatabase(raw: string): string | null {
  return ["All rowing", "Indoor rowing", "University crew"].find((f) => f === raw) ?? null;
}
