import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ines, joe, marcus } from "../clubFixtures";
import { ClubDetailsSection } from "../ClubDetailsSection";
import { MembersSection } from "../MembersSection";
import { ClubPageV2 } from "./ClubPageV2";

vi.mock("../../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  loadMyClubRole: vi.fn(), loadClubMembers: vi.fn(), verificationStatus: vi.fn(), loadClubDetails: vi.fn(), loadJoinRequests: vi.fn(),
  loadInvitations: vi.fn(), loadSquads: vi.fn(), clubInviteCode: vi.fn(), transferClubOwnership: vi.fn(), deleteClub: vi.fn(), applyForVerification: vi.fn(),
}));
vi.mock("../clubService", async (importActual) => ({ ...(await importActual<typeof import("../clubService")>()), ...svc }));
const coachSvc = vi.hoisted(() => ({ loadSquadCoaches: vi.fn(), loadFollowUps: vi.fn(), setSquadCoaches: vi.fn() }));
vi.mock("../coachingTeamService", () => coachSvc);
const mgmt = vi.hoisted(() => ({ clubManagementReady: vi.fn(), loadCommittee: vi.fn(), loadDocuments: vi.fn() }));
vi.mock("../committeeService", async (importActual) => ({ ...(await importActual<typeof import("../committeeService")>()), ...mgmt }));
const safety = vi.hoisted(() => ({ shown: true as boolean | null }));
vi.mock("../../safety/ClubSafetySection", () => ({ useSafetySection: () => safety.shown, ClubSafetySection: () => <p>safety stub</p> }));
vi.mock("../SquadsSection", () => ({ SquadsSection: ({ onChanged }: { onChanged?: () => void }) => <><p>squads stub</p><button type="button" onClick={onChanged}>stub squad saved</button></> }));
vi.mock("../SeasonSection", () => ({ SeasonSection: () => <p>season stub</p> }));
vi.mock("../ChallengesSection", () => ({ ChallengesSection: () => <p>challenges stub</p> }));
vi.mock("../ClubTestsSection", () => ({ ClubTestsSection: () => <p>club tests stub</p> }));

const club = { id: "c-1", name: "Riverside BC", description: null, location: null, policy: "approval", focus: null, isVerified: false };

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  svc.loadMyClubRole.mockResolvedValue({ id: joe.id, role: "owner" });
  svc.loadClubMembers.mockResolvedValue([joe, ines, marcus]);
  svc.verificationStatus.mockResolvedValue("none");
  svc.loadClubDetails.mockResolvedValue(club);
  svc.loadJoinRequests.mockResolvedValue([]);
  svc.loadInvitations.mockResolvedValue([]);
  svc.clubInviteCode.mockResolvedValue("AB12CD34");
  svc.transferClubOwnership.mockResolvedValue(undefined);
  svc.loadSquads.mockResolvedValue([]);
  coachSvc.loadSquadCoaches.mockResolvedValue(new Map());
  coachSvc.loadFollowUps.mockResolvedValue(new Map());
  coachSvc.setSquadCoaches.mockResolvedValue(undefined);
  svc.deleteClub.mockResolvedValue(undefined);
  mgmt.clubManagementReady.mockResolvedValue(false);
  mgmt.loadCommittee.mockResolvedValue([]);
  mgmt.loadDocuments.mockResolvedValue([]);
  safety.shown = true;
});

function open(onClubGone?: () => void) {
  const router = createMemoryRouter([{ path: "/club", element: <ClubPageV2 clubId="c-1" clubName="Riverside BC" onClubGone={onClubGone} /> }], { initialEntries: ["/club"] });
  render(<RouterProvider router={router} />);
}

describe("ClubPageV2", () => {
  it("everyIndexLinkTargetsASectionThatExists", async () => {
    open();
    const nav = screen.getByRole("navigation", { name: "Club sections" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Details", "Squads", "Members and roles", "New joiners", "Season", "Tests and challenges"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["#details", "#squads", "#members", "#joiners", "#season", "#tests"]);
    for (const l of links) {
      const target = document.getElementById(l.getAttribute("href")!.slice(1));
      expect(target).not.toBeNull();
      expect(within(target as HTMLElement).getByRole("heading", { level: 2, name: l.textContent! })).toBeInTheDocument();
    }
    await screen.findByRole("heading", { name: "Owner only" });
  });

  it("committeeAndDocumentsJoinTheIndexOnceTheMigrationHasRun", async () => {
    mgmt.clubManagementReady.mockResolvedValue(true);
    mgmt.loadCommittee.mockResolvedValue([{ id: "r1", title: "Welfare officer", userId: marcus.id, shownToRowers: true, duty: "welfare", position: 0 }]);
    open();
    const nav = screen.getByRole("navigation", { name: "Club sections" });
    await within(nav).findByRole("link", { name: "Committee" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Details", "Squads", "Members and roles", "Committee", "Documents", "Safety", "New joiners", "Season", "Tests and challenges"]);
    expect(within(document.getElementById("safety") as HTMLElement).getByText("safety stub")).toBeInTheDocument();
    for (const l of links) {
      const target = document.getElementById(l.getAttribute("href")!.slice(1));
      expect(within(target as HTMLElement).getByRole("heading", { level: 2, name: l.textContent! })).toBeInTheDocument();
    }
    const committee = document.getElementById("committee") as HTMLElement;
    expect(await within(committee).findByText("Welfare officer")).toBeInTheDocument();
    expect(within(committee).getByText("Marcus Reilly · admin")).toBeInTheDocument();
    // The owner is an admin: they edit the committee.
    expect(within(committee).getByRole("button", { name: "Add a role" })).toBeInTheDocument();
  });

  it("safetyStaysOutWhenItsPartsAreMissing", async () => {
    mgmt.clubManagementReady.mockResolvedValue(true);
    safety.shown = false;
    open();
    const nav = screen.getByRole("navigation", { name: "Club sections" });
    await within(nav).findByRole("link", { name: "Committee" });
    expect(within(nav).queryByRole("link", { name: "Safety" })).toBeNull();
    expect(document.getElementById("safety")).toBeNull();
  });

  it("theOwnerSeesOwnerOnlyOnceWithVerificationHandOverAndDelete", async () => {
    open();
    const heading = await screen.findByRole("heading", { name: "Owner only" });
    expect(screen.getAllByRole("heading", { name: "Owner only" })).toHaveLength(1);
    const card = heading.parentElement as HTMLElement;
    expect(within(card).getByRole("region", { name: "Verification" })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Hand over ownership" })).toBeEnabled();
    expect(within(card).getByRole("button", { name: "Delete club" })).toBeInTheDocument();
    expect(within(card).getByText("The new owner runs the club; you stay as a co-owner.")).toBeInTheDocument();
    expect(within(card).getByText("Deletes the club, its squads, calendar and boats for everyone. This can’t be undone.")).toBeInTheDocument();
    expect(card.querySelector(".club-owner-card")).not.toBeNull();
  });

  it("membersShowsNoOwnershipBlockAndDetailsNoVerificationForTheOwner", async () => {
    open();
    await screen.findByRole("heading", { name: "Owner only" });
    const members = document.getElementById("members") as HTMLElement;
    await within(members).findByText(/^Members · /);
    expect(within(members).queryByRole("heading", { name: "Ownership" })).toBeNull();
    expect(within(members).queryByRole("button", { name: "Delete club" })).toBeNull();
    expect(within(document.getElementById("details") as HTMLElement).queryByRole("region", { name: "Verification" })).toBeNull();
    expect(screen.getAllByRole("region", { name: "Verification" })).toHaveLength(1);
  });

  it("aCoOwnerSeesNoOwnerOnlyAndStillHasLeaveClub", async () => {
    svc.loadMyClubRole.mockResolvedValue({ id: ines.id, role: "co_owner" });
    open();
    const members = document.getElementById("members") as HTMLElement;
    await within(members).findByRole("button", { name: "Leave club" });
    expect(screen.queryByRole("heading", { name: "Owner only" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Verification" })).toBeNull();
  });

  it("deleteClubAsksFirstThenReachesTheShell", async () => {
    const gone = vi.fn();
    open(gone);
    fireEvent.click(await screen.findByRole("button", { name: "Delete club" }));
    expect(svc.deleteClub).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete club" }));
    await waitFor(() => expect(gone).toHaveBeenCalledTimes(1));
    expect(svc.deleteClub).toHaveBeenCalledTimes(1);
  });

  it("handingOverAsksWhoThenConfirms", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Hand over ownership" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: ines.displayName }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Hand over" }));
    await waitFor(() => expect(svc.transferClubOwnership).toHaveBeenCalledWith(expect.anything(), ines.id));
  });
});

describe("ClubPageV2 after a hand-over and with one member", () => {
  it("handingOverRefreshesMembersAndOwnerOnlyAtOnce", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Hand over ownership" }));
    svc.transferClubOwnership.mockImplementationOnce(async () => {
      svc.loadMyClubRole.mockResolvedValue({ id: joe.id, role: "co_owner" });
      svc.loadClubMembers.mockResolvedValue([{ ...joe, role: "co_owner" }, { ...ines, role: "owner" }, marcus]);
    });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: ines.displayName }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Hand over" }));
    const members = document.getElementById("members") as HTMLElement;
    expect(await within(members).findByRole("button", { name: "Leave club" })).toBeInTheDocument();
    expect(within(members).getByText(/You are a co-owner of/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Owner only" })).toBeNull());
  });

  it("aHandOverKeepsAnOpenClubEdit", async () => {
    open();
    await screen.findByRole("heading", { name: "Owner only" });
    fireEvent.click(await screen.findByRole("button", { name: "Edit club" }));
    const name = screen.getByDisplayValue("Riverside BC");
    fireEvent.change(name, { target: { value: "Riverside Boat Club" } });
    svc.transferClubOwnership.mockImplementationOnce(async () => {
      svc.loadMyClubRole.mockResolvedValue({ id: joe.id, role: "co_owner" });
      svc.loadClubMembers.mockResolvedValue([{ ...joe, role: "co_owner" }, { ...ines, role: "owner" }, marcus]);
    });
    fireEvent.click(screen.getByRole("button", { name: "Hand over ownership" }));
    const dialogs = screen.getAllByRole("dialog");
    fireEvent.click(within(dialogs[dialogs.length - 1]).getByRole("button", { name: ines.displayName }));
    const confirm = screen.getAllByRole("dialog");
    fireEvent.click(within(confirm[confirm.length - 1]).getByRole("button", { name: "Hand over" }));
    expect(await within(document.getElementById("members") as HTMLElement).findByRole("button", { name: "Leave club" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("Riverside Boat Club")).toBeInTheDocument();
  });

  it("anOnlyMemberOwnerSeesTheOldNoteBesideTheDisabledHandOver", async () => {
    svc.loadClubMembers.mockResolvedValue([joe]);
    open();
    const card = (await screen.findByRole("heading", { name: "Owner only" })).parentElement as HTMLElement;
    expect(within(card).getByText("You’re the only member. Delete the club to leave it.")).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Hand over ownership" })).toBeDisabled();
  });
});

describe("ownerActions prop", () => {
  it("defaultsToTodaysInlineBlocks", async () => {
    render(<MemoryRouter><MembersSection clubId="c-1" clubName="Riverside BC" /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "Ownership" })).toBeInTheDocument();
    render(<ClubDetailsSection clubId="c-1" />);
    expect(await screen.findByRole("region", { name: "Verification" })).toBeInTheDocument();
  });
});

describe("Squad coaches in the Squads card", () => {
  const squads = [{ id: "s1", name: "Seniors", memberIds: [] }, { id: "s2", name: "Novices", memberIds: [] }];
  const sam = { ...joe, id: "u-sam", displayName: "Sam Lee", role: "member" as const };
  const squadsCard = () => document.getElementById("squads") as HTMLElement;

  it("anOwnerSeesEachSquadsCoachesAndCanEditThemThroughTheDialog", async () => {
    svc.loadSquads.mockResolvedValue(squads);
    svc.loadClubMembers.mockResolvedValue([joe, ines, sam]);
    coachSvc.loadSquadCoaches.mockResolvedValue(new Map([["s1", ["u-sam", "u-gone"]]]));
    open();
    const card = squadsCard();
    expect(await within(card).findByText("Sam Lee")).toBeInTheDocument();
    expect(within(card).getByText("No coaches yet")).toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "Coaches of Seniors" }));
    const dialog = screen.getByRole("dialog", { name: "Coaches of Seniors" });
    expect(within(dialog).getByRole("checkbox", { name: "Sam Lee" })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: joe.displayName })).not.toBeChecked();
    expect(within(dialog).queryByRole("checkbox", { name: ines.displayName })).toBeNull();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: joe.displayName }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    // The database refuses anyone who isn't a coach now, so the stored ex-coach (u-gone) is not sent.
    await waitFor(() => expect(coachSvc.setSquadCoaches).toHaveBeenCalledWith(expect.anything(), "s1", ["u-sam", joe.id]));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Coaches of Seniors" })).toBeNull());
  });

  it("aSquadCreatedInTheSquadsSectionAppearsInSquadCoachesAtOnce", async () => {
    svc.loadClubMembers.mockResolvedValue([joe]);
    open();
    await screen.findByRole("heading", { name: "Owner only" });
    expect(within(squadsCard()).queryByText("Cox squad")).toBeNull();
    svc.loadSquads.mockResolvedValue([{ id: "s9", name: "Cox squad", memberIds: [] }]);
    fireEvent.click(screen.getByRole("button", { name: "stub squad saved" }));
    expect(await within(squadsCard()).findByRole("button", { name: "Coaches of Cox squad" })).toBeInTheDocument();
  });

  it("aCoOwnerCanEditToo", async () => {
    svc.loadMyClubRole.mockResolvedValue({ id: ines.id, role: "co_owner" });
    svc.loadSquads.mockResolvedValue(squads);
    svc.loadClubMembers.mockResolvedValue([joe, ines]);
    open();
    expect(await within(squadsCard()).findByRole("button", { name: "Coaches of Novices" })).toBeInTheDocument();
  });

  it("anAdminOrCoachReadsTheNamesWithNoEditControl", async () => {
    svc.loadMyClubRole.mockResolvedValue({ id: marcus.id, role: "admin" });
    svc.loadSquads.mockResolvedValue(squads);
    svc.loadClubMembers.mockResolvedValue([joe, marcus]);
    coachSvc.loadSquadCoaches.mockResolvedValue(new Map([["s2", [joe.id]]]));
    open();
    expect(await within(squadsCard()).findByText(joe.displayName)).toBeInTheDocument();
    expect(within(squadsCard()).queryByRole("button", { name: /^Coaches of/ })).toBeNull();
  });

  it("aFailedSaveKeepsTheDialogOpenWithTheMessage", async () => {
    svc.loadSquads.mockResolvedValue(squads);
    svc.loadClubMembers.mockResolvedValue([joe]);
    coachSvc.setSquadCoaches.mockRejectedValue(new Error("This needs the latest database update. Ask the club owner to run it."));
    open();
    fireEvent.click(await within(squadsCard()).findByRole("button", { name: "Coaches of Seniors" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("latest database update");
  });

  it("escapeClosesTheDialogAndFocusReturnsToTheButton", async () => {
    svc.loadSquads.mockResolvedValue(squads);
    svc.loadClubMembers.mockResolvedValue([joe]);
    open();
    const button = await within(squadsCard()).findByRole("button", { name: "Coaches of Seniors" });
    button.focus();
    fireEvent.click(button);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(button).toHaveFocus();
  });
});

describe("ClubPageV2, dense", () => {
  function openAt(path: string) {
    const router = createMemoryRouter([{ path: "/club", element: <ClubPageV2 clubId="c-1" clubName="Riverside BC" /> }], { initialEntries: [path] });
    render(<RouterProvider router={router} />);
  }

  it("pageHasOnePrimaryAction: none", async () => {
    openAt("/club");
    await screen.findByText("squads stub");
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
  });

  it("theIndexMarksTheSectionInTheAddress", async () => {
    openAt("/club#season");
    const index = screen.getByRole("navigation", { name: "Club sections" });
    expect(within(index).getByRole("link", { name: "Season" })).toHaveAttribute("aria-current", "location");
    expect(within(index).getAllByRole("link").filter((l) => l.hasAttribute("aria-current"))).toHaveLength(1);
  });

  it("noSectionIsMarkedWithoutOneInTheAddress", async () => {
    openAt("/club");
    const index = screen.getByRole("navigation", { name: "Club sections" });
    expect(within(index).getAllByRole("link").filter((l) => l.hasAttribute("aria-current"))).toHaveLength(0);
  });
});
