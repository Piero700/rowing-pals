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
