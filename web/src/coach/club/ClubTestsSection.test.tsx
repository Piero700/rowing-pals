import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClubTestsSection } from "./ClubTestsSection";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ loadMyClubRole: vi.fn(), createClubTest: vi.fn(), deleteClubTest: vi.fn() }));
vi.mock("./clubService", async (importActual) => ({ ...(await importActual<typeof import("./clubService")>()), ...svc }));
const rowers = vi.hoisted(() => ({ clubTests: vi.fn() }));
vi.mock("../rowers/rowersService", async (importActual) => ({ ...(await importActual<typeof import("../rowers/rowersService")>()), ...rowers }));

const threeK = { id: "t-1", label: "3k", distanceM: 3000, durationMs: null };
const twenty = { id: "t-2", label: "20min", distanceM: null, durationMs: 1_200_000 };

beforeEach(() => {
  vi.clearAllMocks();
  rowers.clubTests.mockResolvedValue([threeK, twenty]);
  svc.loadMyClubRole.mockResolvedValue({ id: "u-1", role: "admin" });
  svc.createClubTest.mockResolvedValue("t-3");
  svc.deleteClubTest.mockResolvedValue(undefined);
});

describe("ClubTestsSection", () => {
  it("listsTheClubsTestsUsingTheSharedRead", async () => {
    render(<ClubTestsSection clubId="c-1" />);
    expect(await screen.findByText("3k")).toBeInTheDocument();
    expect(screen.getByText("20min")).toBeInTheDocument();
    // The same `clubTests` read as Add a test score, asked to throw so a failure can offer Try again.
    expect(rowers.clubTests).toHaveBeenCalledWith(expect.anything(), "c-1", true);
  });

  it("clubTestsOnlyAdmins", async () => {
    svc.loadMyClubRole.mockResolvedValue({ id: "u-1", role: "member" });
    const { unmount } = render(<ClubTestsSection clubId="c-1" />);
    await screen.findByText("3k");
    expect(screen.queryByRole("button", { name: "Add a club test" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Delete the/ })).toBeNull();
    unmount();
    svc.loadMyClubRole.mockResolvedValue({ id: "u-1", role: "admin" });
    render(<ClubTestsSection clubId="c-1" />);
    expect(await screen.findByRole("button", { name: "Add a club test" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete the 3k test" })).toBeInTheDocument();
  });

  it("addingADistanceTestSendsMetresAndNoTime", async () => {
    render(<ClubTestsSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a club test" }));
    const dialog = screen.getByRole("dialog", { name: "Add a club test" });
    expect(within(dialog).getByRole("button", { name: "Add test" })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Distance in metres"), { target: { value: "750" } });
    expect(within(dialog).getByText("Shown as 750m. Results rank by fastest time.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Add 750m test" }));
    await waitFor(() => expect(svc.createClubTest).toHaveBeenCalledWith(expect.anything(), 750, null));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(rowers.clubTests).toHaveBeenCalledTimes(2);
  });

  it("addingATimedTestSendsSecondsAndNoDistance", async () => {
    render(<ClubTestsSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a club test" }));
    const dialog = screen.getByRole("dialog", { name: "Add a club test" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Time" }));
    // Digits only, the colon put in as you type: 3 0 reads 0:30.
    fireEvent.change(within(dialog).getByLabelText("Time"), { target: { value: "3" } });
    fireEvent.change(within(dialog).getByLabelText("Time"), { target: { value: "0:030" } });
    expect(within(dialog).getByLabelText("Time")).toHaveValue("0:30");
    expect(within(dialog).getByText("Shown as 30s. Results rank by furthest distance.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Add 30s test" }));
    await waitFor(() => expect(svc.createClubTest).toHaveBeenCalledWith(expect.anything(), null, 30));
  });

  it("aTimeTheBoxCannotReadSaysSoInTheIPhonesWords", async () => {
    render(<ClubTestsSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a club test" }));
    const dialog = screen.getByRole("dialog", { name: "Add a club test" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Time" }));
    const time = within(dialog).getByLabelText("Time");
    // 1 then 7 then 5 reads 1:75, which is no time.
    fireEvent.change(time, { target: { value: "1" } });
    fireEvent.change(time, { target: { value: "0:017" } });
    fireEvent.change(time, { target: { value: "0:175" } });
    expect(time).toHaveValue("1:75");
    expect(within(dialog).getByText("That isn't a time: minutes and seconds go up to 59.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /^Add .* test$|^Add test$/ })).toBeDisabled();
  });

  it("standardAndDuplicateAndOutOfRangeTestsAreRefusedBeforeAdd", async () => {
    render(<ClubTestsSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a club test" }));
    const dialog = screen.getByRole("dialog", { name: "Add a club test" });
    const metres = within(dialog).getByLabelText("Distance in metres");
    for (const [typed, message] of [
      ["2000", "That's already a standard test."],
      ["3000", "Your club already has a 3k test."],
      ["50", "A distance test must be between 100m and 100,000m."],
    ]) {
      fireEvent.change(metres, { target: { value: typed } });
      expect(within(dialog).getByText(message)).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: /^Add/ })).toBeDisabled();
    }
  });

  it("theDatabaseMessageShowsUnderTheButtonAndTheDialogStays", async () => {
    svc.createClubTest.mockRejectedValue(new Error("Only club admins and up can add a test."));
    render(<ClubTestsSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a club test" }));
    const dialog = screen.getByRole("dialog", { name: "Add a club test" });
    fireEvent.change(within(dialog).getByLabelText("Distance in metres"), { target: { value: "750" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add 750m test" }));
    expect(await within(dialog).findByText("Only club admins and up can add a test.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Distance in metres")).toHaveValue("750");
  });

  it("deletingAsksFirstAndSaysWhatGoes", async () => {
    render(<ClubTestsSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete the 3k test" }));
    const ask = screen.getByRole("dialog", { name: "Delete the 3k test?" });
    expect(within(ask).getByText("Its leaderboard and every result posted to it are deleted for the whole club. The sessions stay on the feed.")).toBeInTheDocument();
    fireEvent.click(within(ask).getByRole("button", { name: "Cancel" }));
    expect(svc.deleteClubTest).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete the 3k test" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteClubTest).toHaveBeenCalledWith(expect.anything(), "t-1"));
    await waitFor(() => expect(rowers.clubTests).toHaveBeenCalledTimes(2));
  });

  it("aFailedReadOffersTryAgain", async () => {
    rowers.clubTests.mockRejectedValueOnce(new Error("offline"));
    render(<ClubTestsSection clubId="c-1" />);
    expect(await screen.findByText("Couldn’t load the club tests. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("3k")).toBeInTheDocument();
  });

  it("noTestsYetSaysSo", async () => {
    rowers.clubTests.mockResolvedValue([]);
    render(<ClubTestsSection clubId="c-1" />);
    expect(await screen.findByText("Your club has no tests of its own yet.")).toBeInTheDocument();
  });
});
