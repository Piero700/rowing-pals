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
  loadInvitations: vi.fn(), clubInviteCode: vi.fn(), transferClubOwnership: vi.fn(), deleteClub: vi.fn(), applyForVerification: vi.fn(),
}));
vi.mock("../clubService", async (importActual) => ({ ...(await importActual<typeof import("../clubService")>()), ...svc }));
vi.mock("../SquadsSection", () => ({ SquadsSection: () => <p>squads stub</p> }));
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
  svc.deleteClub.mockResolvedValue(undefined);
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
    expect(links.map((l) => l.textContent)).toEqual(["Details", "Squads", "Members and roles", "Season", "Tests and challenges"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["#details", "#squads", "#members", "#season", "#tests"]);
    for (const l of links) {
      const target = document.getElementById(l.getAttribute("href")!.slice(1));
      expect(target).not.toBeNull();
      expect(within(target as HTMLElement).getByRole("heading", { level: 2, name: l.textContent! })).toBeInTheDocument();
    }
    await screen.findByRole("heading", { name: "Owner only" });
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
    expect(within(card).getByText("Deletes the club, its squads, calendar and boats for everyone. This can't be undone.")).toBeInTheDocument();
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
