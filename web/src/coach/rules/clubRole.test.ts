import { assignableRoles, canManageMembers, canEditClub, canMakeCoach, canRemove, clubFocusFromDatabase, clubRoleFromDatabase, clubRoleRank, joinPolicyTag, roleBelow } from "./clubRole";

// The cases of Rowing PalsTests/ClubRoleTests.swift, with the same names.
describe("ClubRoleTests", () => {
  it("rolesRankInOrder", () => {
    expect(roleBelow("member", "admin") && roleBelow("admin", "co_owner") && roleBelow("co_owner", "owner")).toBe(true);
    expect(["member", "admin", "co_owner", "owner"].map((r) => clubRoleRank(r as never))).toEqual([0, 1, 2, 3]);
  });

  it("adminsManageMembersButNotRoles", () => {
    expect(canManageMembers("admin")).toBe(true);
    expect(canEditClub("admin")).toBe(false);
    expect(assignableRoles("admin", "member")).toEqual([]);
    expect(canManageMembers("member")).toBe(false);
  });

  it("coOwnersChangeRolesBelowThemButNeverMakeCoOwners", () => {
    expect(assignableRoles("co_owner", "member")).toEqual(["member", "admin"]);
    expect(assignableRoles("co_owner", "admin")).toEqual(["member", "admin"]);
    expect(assignableRoles("co_owner", "co_owner")).toEqual([]);
  });

  it("onlyTheOwnerMakesCoOwners", () => {
    expect(assignableRoles("owner", "member")).toEqual(["member", "admin", "co_owner"]);
    expect(assignableRoles("owner", "co_owner")).toEqual(["member", "admin", "co_owner"]);
  });

  it("removalOnlyBelowYou", () => {
    expect(canRemove("admin", "member")).toBe(true);
    expect(canRemove("admin", "admin")).toBe(false);
    expect(canRemove("co_owner", "admin")).toBe(true);
    expect(canRemove("co_owner", "co_owner")).toBe(false);
    expect(canRemove("owner", "co_owner")).toBe(true);
    expect(canRemove("member", "member")).toBe(false);
  });

  it("databaseValuesDecode", () => {
    expect(clubRoleFromDatabase("co_owner")).toBe("co_owner");
    expect(joinPolicyTag("approval")).toBe("Approval required");
    expect(clubFocusFromDatabase("University crew")).toBe("University crew");
  });
});

describe("ClubRole beyond the Swift cases", () => {
  it("makingACoachIsForCoOwnersAndUp", () => {
    expect(canMakeCoach("admin")).toBe(false);
    expect(canMakeCoach("co_owner")).toBe(true);
    expect(canMakeCoach("owner")).toBe(true);
  });

  it("anUnknownDatabaseRoleIsAMember", () => {
    expect(clubRoleFromDatabase(null)).toBe("member");
    expect(clubRoleFromDatabase("boss")).toBe("member");
    expect(joinPolicyTag("nonsense")).toBeNull();
    expect(clubFocusFromDatabase("Sprints")).toBeNull();
  });
});
