import type { Step, SetupState } from "../../setup/nextStep";
import { nextStep } from "../../setup/nextStep";
import type { ClubRole } from "../../setup/setupService";

export type { ClubRole };
export type CoachStep = Step | "makeMeCoach" | "askOwner" | "ready";

/** Who gets into the coach pages: the setup steps first, then coaches in, owners offered the switch, the rest told to ask. */
export function coachGate(s: SetupState & { clubRole: ClubRole | null }): CoachStep {
  const step = nextStep(s);
  if (step !== "week") return step;
  if (s.isCoach) return "ready";
  return s.clubRole === "owner" || s.clubRole === "co_owner" ? "makeMeCoach" : "askOwner";
}

/** Which reduced coach pages someone who isn't a coach may still open (decision 137): an owner, co-owner or admin gets
 *  Payments and Club (the treasurer), the club's safety officer gets Club, whose Safety section is theirs. Null: none. */
export type StaffAccess = "admin" | "safety";

export function staffAccess(clubRole: ClubRole | null, isSafetyOfficer: boolean): StaffAccess | null {
  if (clubRole === "owner" || clubRole === "co_owner" || clubRole === "admin") return "admin";
  return isSafetyOfficer ? "safety" : null;
}
