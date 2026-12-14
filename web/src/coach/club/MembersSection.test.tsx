import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClubRole } from "../rules/clubRole";
import { ines, joe, marcus, nina, pat, person } from "./clubFixtures";
import { MembersSection } from "./MembersSection";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  loadMyClubRole: vi.fn(), loadClubMembers: vi.fn(), loadJoinRequests: vi.fn(), loadInvitations: vi.fn(), clubInviteCode: vi.fn(),
  respondToJoinRequest: vi.fn(), inviteRower: vi.fn(), withdrawInvitation: vi.fn(), setClubRole: vi.fn(), setClubCoach: vi.fn(),
  removeClubMember: vi.fn(), transferClubOwnership: vi.fn(), deleteClub: vi.fn(), leaveClub: vi.fn(), searchRowers: vi.fn(),
}));
vi.mock("./clubService", async (importActual) => ({ ...(await importActual<typeof import("./clubService")>()), ...svc }));

const requester = person("u-req", "Rhea Patel", { category: "novice" });
const waiting = person("u-wait", "Sam Waiting");
const declined = person("u-no", "Dee Declined");

function setup(role: ClubRole, myId: string, patch: { requests?: unknown[]; invitations?: unknown[]; members?: unknown[]; code?: string | null } = {}) {
  svc.loadMyClubRole.mockResolvedValue({ id: myId, role });
  svc.loadClubMembers.mockResolvedValue(patch.members ?? [joe, ines, marcus, nina, pat]);
  svc.loadJoinRequests.mockResolvedValue(patch.requests ?? [requester]);
  svc.loadInvitations.mockResolvedValue(patch.invitations ?? [{ person: waiting, isDeclined: false }, { person: declined, isDeclined: true }]);
  svc.clubInviteCode.mockResolvedValue(patch.code === undefined ? "AB12CD34" : patch.code);
}

async function open(onClubGone = vi.fn()) {
  const router = createMemoryRouter([{ path: "/club", element: <MembersSection clubId="c-1" clubName="Riverside BC" onClubGone={onClubGone} /> }], { initialEntries: ["/club"] });
  render(<RouterProvider router={router} />);
  await screen.findByText(/^Members · /);
  return onClubGone;
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const f of [svc.respondToJoinRequest, svc.inviteRower, svc.withdrawInvitation, svc.setClubRole, svc.setClubCoach, svc.removeClubMember, svc.transferClubOwnership, svc.deleteClub, svc.leaveClub]) f.mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

describe("MembersSection", () => {
  it("actionsFollowRole", async () => {
    // An admin answers requests and removes members below them, but cannot make a coach.
    setup("admin", "u-marcus");
    await open();
    expect(screen.getByRole("button", { name: "Accept Rhea Patel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decline Rhea Patel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Manage Nina Bergstrom" })).toBeInTheDocument();
    // Their own row says You; those at or above them have no Manage.
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Manage Ines Okafor" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Manage Joe Fenwick" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Manage Nina Bergstrom" }));
    const dialog = screen.getByRole("dialog", { name: "Member" });
    expect(within(dialog).getByRole("button", { name: "Remove from club" })).toBeInTheDocument();
    expect(within(dialog).queryByText("Make coach")).toBeNull();
    expect(within(dialog).queryByRole("radiogroup", { name: "Club role" })).toBeNull();
  });

  it("actionsFollowRoleForACoOwner", async () => {
    // A co-owner also sees Accept/Decline and Remove, and Make coach as well.
    setup("co_owner", "u-ines");
    await open();
    expect(screen.getByRole("button", { name: "Accept Rhea Patel" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Manage Marcus Reilly" }));
    const dialog = screen.getByRole("dialog", { name: "Member" });
    expect(within(dialog).getByLabelText(/Make coach/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Remove from club" })).toBeInTheDocument();
  });

  it("aCoOwnerSeesMakeCoachAndManagesEveryone", async () => {
    setup("co_owner", "u-ines");
    await open();
    expect(screen.getByRole("button", { name: "Manage Ines Okafor" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Manage Nina Bergstrom" }));
    const dialog = screen.getByRole("dialog", { name: "Member" });
    expect(within(dialog).getByLabelText(/Make coach/)).toBeInTheDocument();
    // A co-owner may make an admin but not a co-owner.
    expect(within(dialog).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Member", "Admin"]);
  });

  it("aPlainMemberSeesTheMembersAndLeaveClubOnly", async () => {
    setup("member", "u-nina");
    await open();
    expect(screen.queryByText(/Join requests/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Invite a rower" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Manage/ })).toBeNull();
    expect(svc.loadJoinRequests).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Membership" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Leave club" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete club" })).toBeNull();
  });

  it("acceptingARequestCallsRespondJoinRequestAndReloads", async () => {
    setup("admin", "u-marcus");
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Accept Rhea Patel" }));
    await waitFor(() => expect(svc.respondToJoinRequest).toHaveBeenCalledWith(expect.anything(), "u-req", true));
    await waitFor(() => expect(svc.loadClubMembers).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: "Decline Rhea Patel" }));
    await waitFor(() => expect(svc.respondToJoinRequest).toHaveBeenCalledWith(expect.anything(), "u-req", false));
  });

  it("invitationsCanBeWithdrawnClearedAndSentAgain", async () => {
    setup("admin", "u-marcus");
    await open();
    expect(screen.getByText("Hasn’t answered yet")).toBeInTheDocument();
    expect(screen.getByText("Declined the invitation")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Withdraw invitation to Sam Waiting" }));
    await waitFor(() => expect(svc.withdrawInvitation).toHaveBeenCalledWith(expect.anything(), "u-wait"));
    fireEvent.click(screen.getByRole("button", { name: "Invite Dee Declined again" }));
    await waitFor(() => expect(svc.inviteRower).toHaveBeenCalledWith(expect.anything(), "u-no"));
    fireEvent.click(screen.getByRole("button", { name: "Clear invitation to Dee Declined" }));
    await waitFor(() => expect(svc.withdrawInvitation).toHaveBeenCalledWith(expect.anything(), "u-no"));
  });

  it("onlyMembersWhoRowLinkToTheirRowerPage", async () => {
    setup("admin", "u-marcus");
    await open();
    expect(screen.getByRole("link", { name: "Nina Bergstrom" })).toHaveAttribute("href", "/rowers/u-nina");
    expect(screen.getByRole("link", { name: "Joe Fenwick" })).toHaveAttribute("href", "/rowers/u-joe");
    // A coach who doesn't row, a requester and an invitee are plain names.
    for (const name of ["Pat Doyle", "Rhea Patel", "Sam Waiting", "Dee Declined"]) {
      expect(screen.getByText(name)).toBeInTheDocument();
      expect(screen.queryByRole("link", { name })).toBeNull();
    }
  });

  it("declinedInvitationsShowInTheErrorColour", async () => {
    setup("admin", "u-marcus");
    await open();
    expect(screen.getByText("Declined the invitation")).toHaveClass("cm-declined");
    expect(screen.getByText("Hasn’t answered yet")).not.toHaveClass("cm-declined");
  });

  it("focusFallsBackToTheSectionWhenThePressedButtonHasGone", async () => {
    setup("admin", "u-marcus");
    await open();
    const accept = screen.getByRole("button", { name: "Accept Rhea Patel" });
    accept.focus();
    svc.loadJoinRequests.mockResolvedValue([]);
    fireEvent.click(accept);
    await waitFor(() => expect(screen.getByText("No pending requests.")).toBeInTheDocument());
    await waitFor(() => expect(document.querySelector(".members")).toHaveFocus());
  });

  it("newCodeWarns", async () => {
    setup("admin", "u-marcus");
    await open();
    fireEvent.click(screen.getByRole("button", { name: "New" }));
    const ask = screen.getByRole("dialog", { name: "Make a new invite code?" });
    expect(within(ask).getByText("The old code will stop working.")).toBeInTheDocument();
    // Nothing happens until it is confirmed; Cancel leaves the code alone.
    expect(svc.clubInviteCode).toHaveBeenCalledTimes(1);
    fireEvent.click(within(ask).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "New" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "New code" }));
    await waitFor(() => expect(svc.clubInviteCode).toHaveBeenCalledWith(expect.anything(), true));
  });

  it("copyPutsTheInvitationWordsOnTheClipboardAndSaysWhenItCannot", async () => {
    setup("admin", "u-marcus");
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await screen.findByText("Copied.");
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("Join Riverside BC on Rowing Pals: go to Your crew › Find a club to join › Have an invite code?, and enter AB12CD34.");
    (navigator.clipboard.writeText as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("denied"));
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(await screen.findByText("Couldn’t copy. Select the code and copy it by hand.")).toBeInTheDocument();
  });

  it("makeCoachAndRoleSendOnlyWhatChangedOnDone", async () => {
    setup("owner", "u-joe");
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Manage Nina Bergstrom" }));
    const dialog = screen.getByRole("dialog", { name: "Member" });
    expect(within(dialog).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Member", "Admin", "Co-owner"]);
    fireEvent.click(within(dialog).getByRole("radio", { name: "Admin" }));
    fireEvent.click(within(dialog).getByLabelText(/Make coach/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(svc.setClubCoach).toHaveBeenCalledWith(expect.anything(), "u-nina", true));
    expect(svc.setClubRole).toHaveBeenCalledWith(expect.anything(), "u-nina", "admin");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("removeAsksFirstWithTheIPhoneWords", async () => {
    setup("admin", "u-marcus");
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Manage Nina Bergstrom" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove from club" }));
    const ask = screen.getByRole("dialog", { name: "Remove Nina Bergstrom?" });
    expect(within(ask).getByText("Their sessions, metres and PBs stay theirs. They can ask to join again.")).toBeInTheDocument();
    expect(svc.removeClubMember).not.toHaveBeenCalled();
    fireEvent.click(within(ask).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(svc.removeClubMember).toHaveBeenCalledWith(expect.anything(), "u-nina"));
  });

  it("aRefusalIsShownUnderTheMembersAndTheListIsReadAgain", async () => {
    setup("admin", "u-marcus");
    svc.removeClubMember.mockRejectedValue(new Error("You can't remove them."));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Manage Nina Bergstrom" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove from club" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Remove Nina Bergstrom?" })).getByRole("button", { name: "Remove" }));
    expect(await screen.findByText("You can't remove them.")).toHaveAttribute("role", "alert");
    await waitFor(() => expect(svc.loadClubMembers).toHaveBeenCalledTimes(2));
  });

  it("ownerHandsOver", async () => {
    setup("owner", "u-joe");
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Hand over ownership" }));
    const pick = screen.getByRole("dialog", { name: "Hand over ownership to…" });
    // Everyone but you.
    expect(within(pick).queryByRole("button", { name: "Joe Fenwick" })).toBeNull();
    fireEvent.click(within(pick).getByRole("button", { name: "Ines Okafor" }));
    const ask = screen.getByRole("dialog", { name: "Make Ines Okafor the owner?" });
    expect(within(ask).getByText("They’ll run the club. You’ll stay on as a co-owner and can leave afterwards.")).toBeInTheDocument();
    expect(svc.transferClubOwnership).not.toHaveBeenCalled();
    fireEvent.click(within(ask).getByRole("button", { name: "Hand over" }));
    await waitFor(() => expect(svc.transferClubOwnership).toHaveBeenCalledWith(expect.anything(), "u-ines"));
  });

  it("anOwnerAloneCannotHandOverAndIsToldToDelete", async () => {
    setup("owner", "u-joe", { members: [joe] });
    await open();
    expect(screen.getByRole("button", { name: "Hand over ownership" })).toBeDisabled();
    expect(screen.getByText("You’re the only member. Delete the club to leave it.")).toBeInTheDocument();
  });

  it("deleteClubAsksThenLeavesTheShellToFindTheyHaveNoClub", async () => {
    setup("owner", "u-joe");
    const gone = await open();
    fireEvent.click(screen.getByRole("button", { name: "Delete club" }));
    const ask = screen.getByRole("dialog", { name: "Delete Riverside BC?" });
    expect(within(ask).getByText("Everyone in it will be left without a club. Their sessions, metres and PBs stay theirs. This can’t be undone.")).toBeInTheDocument();
    expect(svc.deleteClub).not.toHaveBeenCalled();
    fireEvent.click(within(ask).getByRole("button", { name: "Delete club" }));
    await waitFor(() => expect(gone).toHaveBeenCalledTimes(1));
    expect(svc.deleteClub).toHaveBeenCalledTimes(1);
    // No reading of a club that is gone.
    expect(svc.loadClubMembers).toHaveBeenCalledTimes(1);
  });

  it("leaveClubAsksThenCallsLeaveClub", async () => {
    setup("member", "u-nina");
    const gone = await open();
    fireEvent.click(screen.getByRole("button", { name: "Leave club" }));
    const ask = screen.getByRole("dialog", { name: "Leave Riverside BC?" });
    expect(within(ask).getByText("Your sessions, metres and PBs stay yours. You can join a club again any time.")).toBeInTheDocument();
    fireEvent.click(within(ask).getByRole("button", { name: "Leave" }));
    await waitFor(() => expect(gone).toHaveBeenCalledTimes(1));
    expect(svc.leaveClub).toHaveBeenCalledTimes(1);
  });

  it("aRefusedLeaveShowsTheDatabaseWordsAndStaysInTheClub", async () => {
    setup("member", "u-nina");
    svc.leaveClub.mockRejectedValue(new Error("Hand over your club first."));
    const gone = await open();
    fireEvent.click(screen.getByRole("button", { name: "Leave club" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Leave" }));
    expect(await screen.findByText("Hand over your club first.")).toBeInTheDocument();
    expect(gone).not.toHaveBeenCalled();
  });

  it("escapeClosesAQuestionButNotTheDialogBehindIt", async () => {
    setup("admin", "u-marcus");
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Manage Nina Bergstrom" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove from club" }));
    expect(screen.getAllByRole("dialog")).toHaveLength(2);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("dialog", { name: "Member" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("aFailedLoadSaysSoAndTryAgainReads", async () => {
    setup("admin", "u-marcus");
    svc.loadMyClubRole.mockRejectedValueOnce(new Error("offline"));
    const router = createMemoryRouter([{ path: "/club", element: <MembersSection clubId="c-1" clubName="Riverside BC" /> }], { initialEntries: ["/club"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Couldn’t load the members. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText(/^Members · /);
  });
});
