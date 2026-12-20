import { describe, expect, it } from "vitest";
import { coachGate, staffAccess } from "./coachGate";
import type { ClubRole } from "./coachGate";

const base = { signedIn: true, username: "jo", birthDate: "2000-01-01", clubStatus: "member" as const, isCoach: false, clubRole: "member" as ClubRole | null };

describe("coachGate", () => {
  it("signedOutGoesToSignIn", () => expect(coachGate({ ...base, signedIn: false, clubRole: null })).toBe("signIn"));
  it("noUsernameGoesToUsername", () => expect(coachGate({ ...base, username: null })).toBe("username"));
  it("noBirthDateGoesToBirthDate", () => expect(coachGate({ ...base, birthDate: null })).toBe("birthDate"));
  it("noClubGoesToClub", () => expect(coachGate({ ...base, clubStatus: "none", clubRole: null })).toBe("club"));
  it("requestedGoesToWaiting", () => expect(coachGate({ ...base, clubStatus: "requested", clubRole: null })).toBe("waiting"));
  it("coachIsReady", () => {
    for (const clubRole of ["member", "admin", "co_owner", "owner"] as const) {
      expect(coachGate({ ...base, isCoach: true, clubRole })).toBe("ready");
    }
  });
  it("ownerNotCoachMayMakeThemselvesCoach", () => expect(coachGate({ ...base, clubRole: "owner" })).toBe("makeMeCoach"));
  it("coOwnerNotCoachMayMakeThemselvesCoach", () => expect(coachGate({ ...base, clubRole: "co_owner" })).toBe("makeMeCoach"));
  it("adminNotCoachAsksOwner", () => expect(coachGate({ ...base, clubRole: "admin" })).toBe("askOwner"));
  it("memberNotCoachAsksOwner", () => expect(coachGate({ ...base, clubRole: "member" })).toBe("askOwner"));
});

describe("staffAccess", () => {
  it("anAdminWhoIsNotACoachGetsPaymentsAndClub", () => {
    for (const role of ["admin", "co_owner", "owner"] as const) expect(staffAccess(role, false)).toBe("admin");
  });
  it("theSafetyOfficerGetsClub", () => expect(staffAccess("member", true)).toBe("safety"));
  it("anAdminWhoIsAlsoTheSafetyOfficerKeepsPayments", () => expect(staffAccess("admin", true)).toBe("admin"));
  it("aRowerGetsNothing", () => {
    expect(staffAccess("member", false)).toBeNull();
    expect(staffAccess(null, false)).toBeNull();
  });
});
