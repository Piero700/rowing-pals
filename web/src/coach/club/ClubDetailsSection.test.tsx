import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClubDetailsSection } from "./ClubDetailsSection";
import type { ClubDetails } from "./clubService";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  loadClubDetails: vi.fn(), loadMyClubRole: vi.fn(), verificationStatus: vi.fn(), applyForVerification: vi.fn(), updateClub: vi.fn(), clubNameIsFree: vi.fn(),
}));
vi.mock("./clubService", async (importActual) => ({ ...(await importActual<typeof import("./clubService")>()), ...svc }));

const club: ClubDetails = { id: "c-1", name: "Tyne RC", description: "A friendly crew", location: "Newcastle", policy: "approval", focus: "University crew", isVerified: false };

beforeEach(() => {
  vi.clearAllMocks();
  svc.loadClubDetails.mockResolvedValue(club);
  svc.loadMyClubRole.mockResolvedValue({ id: "u-1", role: "owner" });
  svc.verificationStatus.mockResolvedValue("none");
  svc.applyForVerification.mockResolvedValue(undefined);
  svc.updateClub.mockResolvedValue(undefined);
  svc.clubNameIsFree.mockResolvedValue(true);
});

describe("ClubDetailsSection", () => {
  it("showsTheClubTheWayManageClubDoes", async () => {
    render(<ClubDetailsSection clubId="c-1" />);
    expect(await screen.findByRole("heading", { name: "Tyne RC" })).toBeInTheDocument();
    expect(screen.getByText("A friendly crew")).toBeInTheDocument();
    for (const tag of ["Approval required", "University crew", "Newcastle"]) expect(screen.getByText(tag)).toBeInTheDocument();
  });

  it("theVerifiedTagShowsBesideAVerifiedClubsName", async () => {
    svc.loadClubDetails.mockResolvedValue({ ...club, isVerified: true });
    render(<ClubDetailsSection clubId="c-1" />);
    expect(await screen.findByRole("img", { name: "Verified club" })).toBeInTheDocument();
  });

  it("verificationOwnerOnly", async () => {
    for (const role of ["admin", "co_owner"]) {
      svc.loadMyClubRole.mockResolvedValue({ id: "u-1", role });
      const { unmount } = render(<ClubDetailsSection clubId="c-1" />);
      await screen.findByRole("heading", { name: "Tyne RC" });
      expect(screen.queryByRole("region", { name: "Verification" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Apply for verification" })).toBeNull();
      expect(svc.verificationStatus).not.toHaveBeenCalled();
      unmount();
    }
    svc.loadMyClubRole.mockResolvedValue({ id: "u-1", role: "owner" });
    render(<ClubDetailsSection clubId="c-1" />);
    expect(await screen.findByRole("button", { name: "Apply for verification" })).toBeInTheDocument();
  });

  it("onlyCoOwnersAndTheOwnerEditTheClub", async () => {
    svc.loadMyClubRole.mockResolvedValue({ id: "u-1", role: "admin" });
    const { unmount } = render(<ClubDetailsSection clubId="c-1" />);
    await screen.findByRole("heading", { name: "Tyne RC" });
    expect(screen.queryByRole("button", { name: "Edit club" })).toBeNull();
    unmount();
    svc.loadMyClubRole.mockResolvedValue({ id: "u-1", role: "co_owner" });
    render(<ClubDetailsSection clubId="c-1" />);
    expect(await screen.findByRole("button", { name: "Edit club" })).toBeInTheDocument();
  });

  it("applyingSendsTheNoteAndThenReadsWaiting", async () => {
    render(<ClubDetailsSection clubId="c-1" />);
    fireEvent.change(await screen.findByLabelText("A note for us"), { target: { value: "britishrowing.org/tyne" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply for verification" }));
    await waitFor(() => expect(svc.applyForVerification).toHaveBeenCalledWith(expect.anything(), "britishrowing.org/tyne"));
    expect(await screen.findByText("Waiting to be checked")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apply for verification" })).toBeNull();
  });

  it("aDeclinedClubCanApplyAgainAndTheDatabaseErrorShows", async () => {
    svc.verificationStatus.mockResolvedValue("declined");
    svc.applyForVerification.mockRejectedValue(new Error("Your application is already waiting to be looked at."));
    render(<ClubDetailsSection clubId="c-1" />);
    expect(await screen.findByText("Not approved")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Apply again" }));
    expect(await screen.findByText("Your application is already waiting to be looked at.")).toBeInTheDocument();
  });

  it("editClubSendsEveryFieldAndKeepsTheClubsOwnNameFree", async () => {
    const changed = vi.fn();
    render(<ClubDetailsSection clubId="c-1" onChanged={changed} />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit club" }));
    const dialog = screen.getByRole("dialog", { name: "Edit club" });
    expect(within(dialog).getByLabelText("Club name")).toHaveValue("Tyne RC");
    fireEvent.change(within(dialog).getByLabelText("Club name"), { target: { value: "  Tyne   Rowing Club " } });
    fireEvent.change(within(dialog).getByLabelText("Who can join"), { target: { value: "invite" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.updateClub).toHaveBeenCalledWith(expect.anything(), {
      name: "  Tyne   Rowing Club ", description: "A friendly crew", location: "Newcastle", policy: "invite", focus: "University crew",
    }));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("aTakenNameShowsTheMessageAndStopsSave", async () => {
    svc.clubNameIsFree.mockResolvedValue(false);
    render(<ClubDetailsSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit club" }));
    const dialog = screen.getByRole("dialog", { name: "Edit club" });
    fireEvent.change(within(dialog).getByLabelText("Club name"), { target: { value: "Tyne ARC" } });
    expect(await within(dialog).findByText(/There’s already a club called Tyne ARC\./)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
    expect(svc.clubNameIsFree).toHaveBeenCalledWith(expect.anything(), "Tyne ARC", "c-1");
  });

  it("theDatabaseRefusalShowsAndTheEditsStay", async () => {
    svc.updateClub.mockRejectedValue(new Error("Only the owner and co-owners can edit the club."));
    render(<ClubDetailsSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit club" }));
    const dialog = screen.getByRole("dialog", { name: "Edit club" });
    fireEvent.change(within(dialog).getByLabelText("Location"), { target: { value: "Gateshead" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Only the owner and co-owners can edit the club.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Location")).toHaveValue("Gateshead");
  });

  it("aFailedLoadOffersTryAgain", async () => {
    svc.loadClubDetails.mockRejectedValueOnce(new Error("offline"));
    render(<ClubDetailsSection clubId="c-1" />);
    expect(await screen.findByText("Couldn’t load the club. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Tyne RC" })).toBeInTheDocument();
  });
});
