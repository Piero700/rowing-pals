import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { VersionProvider } from "../version/VersionContext";
import { ChallengesPage } from "./ChallengesPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ canSetChallenges: vi.fn() }));
vi.mock("../club/challengeService", async (importActual) => ({ ...(await importActual<typeof import("../club/challengeService")>()), ...svc }));
const events = vi.hoisted(() => ({ loadErgEvent: vi.fn(), loadBoard: vi.fn(), loadViewerIsRower: vi.fn(), saveErgEvent: vi.fn(), deleteErgEvent: vi.fn() }));
vi.mock("../club/ergEventService", async (importActual) => ({ ...(await importActual<typeof import("../club/ergEventService")>()), ...events }));
const club = vi.hoisted(() => ({ loadMyClubRole: vi.fn() }));
vi.mock("../club/clubService", async (importActual) => ({ ...(await importActual<typeof import("../club/clubService")>()), ...club }));

// Saturday 7 November 2026, 10:30: inside the 09:00 to 12:00 window.
const NOW = at(2026, 11, 7, 10, 30);
const twoK = { id: "e-1", clubId: "c-1", title: "Club 2k day", distanceM: 2000, durationMs: null, startsAt: at(2026, 11, 7, 9), endsAt: at(2026, 11, 7, 12) };
const thirty = { ...twoK, id: "e-2", title: "Thirty minutes", distanceM: null, durationMs: 1_800_000 };

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}
function open(path: string, entries: string[] = [path]) {
  const router = createMemoryRouter([
    { path: "/challenges/*", element: <><ChallengesPage clubId="c-1" now={NOW} /><Where /></> },
    { path: "/club", element: <Where /> },
  ], { initialEntries: entries, initialIndex: entries.length - 1 });
  render(<RouterProvider router={router} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "");
  events.loadErgEvent.mockResolvedValue(twoK);
  events.loadBoard.mockResolvedValue([
    { userId: "u-ella", displayName: "Ella", gender: "F", category: "senior", distanceM: 2000, timeMs: 401_000 },
    { userId: "u-me", displayName: "Me", gender: "M", category: null, distanceM: 2000, timeMs: 430_300 },
  ]);
  events.loadViewerIsRower.mockResolvedValue(true);
  events.saveErgEvent.mockResolvedValue("e-9");
  events.deleteErgEvent.mockResolvedValue(undefined);
  svc.canSetChallenges.mockResolvedValue(true);
  club.loadMyClubRole.mockResolvedValue({ id: "u-me", role: "member" });
});

describe("Erg event", () => {
  it("showsThePieceWindowAndTheBoardWithGroupsAndSplits", async () => {
    open("/challenges/event/e-1");
    expect(await screen.findByRole("heading", { name: "Club 2k day" })).toBeInTheDocument();
    expect(screen.getByText("Erg event · 2k")).toBeInTheDocument();
    expect(screen.getByText("Sat 7 Nov, 09:00–12:00")).toBeInTheDocument();
    expect(screen.getByText("On until 12:00")).toBeInTheDocument();
    expect(screen.getByText("2 results · you’re 2nd")).toBeInTheDocument();
    const rows = screen.getAllByRole("link").filter((l) => l.getAttribute("href")?.startsWith("/rowers/"));
    expect(rows[0]).toHaveTextContent("Ella");
    expect(rows[0]).toHaveTextContent("Senior women");
    expect(rows[0]).toHaveTextContent("6:41.0");
    expect(rows[0]).toHaveTextContent("1:40.2");
    expect(rows[1]).toHaveTextContent("You");
    expect(rows[1]).toHaveTextContent("Rower");
    expect(rows[1]).toHaveAttribute("href", "/rowers/u-me");
    expect(events.loadErgEvent).toHaveBeenCalledWith(expect.anything(), "e-1");
  });

  it("aRowerIsToldHowToTakePartWhileItIsOpenAndACoachWhoDoesNotRowIsNot", async () => {
    open("/challenges/event/e-1");
    expect(await screen.findByText("Row your 2k and post it")).toBeInTheDocument();
    expect(screen.getByText("Post it from the Rowing Pals app as usual. With a 2k as the main piece, the post screen offers “Count for Club 2k day”, on already.")).toBeInTheDocument();
    cleanup();
    events.loadViewerIsRower.mockResolvedValue(false);
    open("/challenges/event/e-1");
    await screen.findByRole("heading", { name: "Club 2k day" });
    expect(screen.queryByText("Row your 2k and post it")).toBeNull();
  });

  it("aTimedEventRanksOnDistanceAndAnEmptyBoardSaysWhy", async () => {
    events.loadErgEvent.mockResolvedValue(thirty);
    events.loadBoard.mockResolvedValue([{ userId: "u-ella", displayName: "Ella", gender: "F", category: "novice", distanceM: 8123, timeMs: 1_800_000 }]);
    open("/challenges/event/e-2");
    expect(await screen.findByText("Erg event · 30min")).toBeInTheDocument();
    const row = screen.getAllByRole("link").find((l) => l.getAttribute("href") === "/rowers/u-ella");
    expect(row).toHaveTextContent("8,123m");
    expect(row).toHaveTextContent("Novice women");
    cleanup();
    events.loadBoard.mockResolvedValue([]);
    open("/challenges/event/e-2");
    expect(await screen.findByText("Furthest first")).toBeInTheDocument();
    expect(screen.getByText("No results yet.")).toBeInTheDocument();
  });

  it("aFinishedEventStillOpenForPostingSaysSo", async () => {
    events.loadErgEvent.mockResolvedValue({ ...twoK, startsAt: at(2026, 11, 7, 5), endsAt: at(2026, 11, 7, 8) });
    open("/challenges/event/e-1");
    expect(await screen.findByText("Finished · post a piece rowed in it until 14:00")).toBeInTheDocument();
  });

  it("editShowsOnlyWhenTheDatabaseSaysTheCoachCanSet", async () => {
    open("/challenges/event/e-1");
    expect(await screen.findByRole("link", { name: "Edit" })).toHaveAttribute("href", "/challenges/event/e-1/edit");
    cleanup();
    svc.canSetChallenges.mockResolvedValue(false);
    open("/challenges/event/e-1");
    await screen.findByRole("heading", { name: "Club 2k day" });
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
  });

  it("aFailedLoadShowsTheReasonAndTryAgainLoadsIt", async () => {
    events.loadErgEvent.mockRejectedValueOnce(new Error("offline"));
    open("/challenges/event/e-1");
    expect(await screen.findByText("Couldn’t load the event. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Club 2k day" })).toBeInTheDocument();
  });

  it("anEventIsNotAChallengeIdAndTheBareAddressGoesToTheClubPage", async () => {
    open("/challenges/event");
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/club"));
  });
});

describe("New erg event", () => {
  it("startsAtTheNextHourForThreeHoursAndSetNeedsANameAndADistance", async () => {
    open("/challenges/event/new");
    expect(await screen.findByLabelText("Starts")).toHaveValue("2026-11-07T11:00");
    expect(screen.getByLabelText("Ends")).toHaveValue("2026-11-07T14:00");
    const set = screen.getByRole("button", { name: "Set" });
    expect(set).toBeDisabled();
    expect(screen.getByText("A whole number of metres, e.g. 2000.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Club 2k day" } });
    expect(screen.getByText("Set the distance: 100 to 100,000 metres.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Distance"), { target: { value: "2000" } });
    expect(screen.getByText("A 2k. The board ranks by fastest time.")).toBeInTheDocument();
    expect(screen.getByText("A piece posted during it, or up to six hours after, can count: the rower turns on “Count for Club 2k day” when posting.")).toBeInTheDocument();
    expect(set).toBeEnabled();
  });

  it("settingSendsTheLocalTimesAsMomentsThenOpensTheEvent", async () => {
    open("/challenges/event/new");
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "  Club 2k day " } });
    fireEvent.change(screen.getByLabelText("Distance"), { target: { value: "2000" } });
    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    await waitFor(() => expect(events.saveErgEvent).toHaveBeenCalledWith(expect.anything(), null, {
      title: "  Club 2k day ", distanceM: 2000, durationMs: null, startsAt: at(2026, 11, 7, 11), endsAt: at(2026, 11, 7, 14),
    }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/challenges/event/e-9"));
  });

  it("aTimeIsTypedWithTheColonPutInAndSwitchingPieceClearsTheOther", async () => {
    open("/challenges/event/new");
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Thirty" } });
    fireEvent.change(screen.getByLabelText("Distance"), { target: { value: "2000" } });
    fireEvent.click(screen.getByRole("button", { name: "Time" }));
    expect(screen.queryByLabelText("Distance")).toBeNull();
    expect(screen.getByText("Minutes and seconds, e.g. 30:00.")).toBeInTheDocument();
    expect(screen.getByText("Set the time: 30 seconds to 2 hours.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "3000" } });
    expect(screen.getByLabelText("Time")).toHaveValue("30:00");
    expect(screen.getByText("A 30min. The board ranks by furthest distance.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    await waitFor(() => expect(events.saveErgEvent).toHaveBeenCalledWith(expect.anything(), null, expect.objectContaining({ distanceM: null, durationMs: 1_800_000 })));
  });

  it("aTimeThatCannotBeReadSaysSoAndBlocksSet", async () => {
    open("/challenges/event/new");
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Thirty" } });
    fireEvent.click(screen.getByRole("button", { name: "Time" }));
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "175" } });
    expect(screen.getByText("That isn’t a time: minutes and seconds go up to 59.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set" })).toBeDisabled();
  });

  it("movingTheStartPastTheEndMovesTheEndThreeHoursOn", async () => {
    open("/challenges/event/new");
    fireEvent.change(await screen.findByLabelText("Starts"), { target: { value: "2026-11-09T09:00" } });
    expect(screen.getByLabelText("Ends")).toHaveValue("2026-11-09T12:00");
  });

  it("twoWeeksIsTheLongestAnEventLasts", async () => {
    open("/challenges/event/new");
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Long" } });
    fireEvent.change(screen.getByLabelText("Distance"), { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText("Ends"), { target: { value: "2026-11-30T11:00" } });
    expect(screen.getByText("An erg event can last up to two weeks.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set" })).toBeDisabled();
  });

  it("theDatabaseMessageShowsAndTheEditsStay", async () => {
    events.saveErgEvent.mockRejectedValue(new Error("Only your club’s coaches, owner, co-owners and admins can set erg events."));
    open("/challenges/event/new");
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Club 2k day" } });
    fireEvent.change(screen.getByLabelText("Distance"), { target: { value: "2000" } });
    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    expect(await screen.findByText(/Couldn’t save the event\. Only your club’s coaches/)).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Club 2k day");
    expect(screen.getByRole("button", { name: "Set" })).toBeEnabled();
  });

  it("aNewEventHasNoDelete", async () => {
    open("/challenges/event/new");
    await screen.findByLabelText("Name");
    expect(screen.queryByRole("button", { name: "Delete event" })).toBeNull();
    expect(screen.getByText("Every rower in your club sees it in Rankings, and on their Feed on the day.")).toBeInTheDocument();
  });
});

describe("Change an erg event", () => {
  it("opensWithTheEventsOwnValuesAndSavingKeepsTheId", async () => {
    open("/challenges/event/e-1/edit");
    expect(await screen.findByLabelText("Name")).toHaveValue("Club 2k day");
    expect(screen.getByLabelText("Distance")).toHaveValue("2000");
    expect(screen.getByLabelText("Starts")).toHaveValue("2026-11-07T09:00");
    expect(events.loadErgEvent).toHaveBeenCalledWith(expect.anything(), "e-1");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Club 2k day, again" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(events.saveErgEvent).toHaveBeenCalledWith(expect.anything(), "e-1", expect.objectContaining({ title: "Club 2k day, again", distanceM: 2000, durationMs: null })));
  });

  it("aTimedEventOpensOnTime", async () => {
    events.loadErgEvent.mockResolvedValue(thirty);
    open("/challenges/event/e-2/edit");
    expect(await screen.findByLabelText("Time")).toHaveValue("30:00");
    expect(screen.getByRole("button", { name: "Time" })).toHaveAttribute("aria-pressed", "true");
  });

  it("deletingAsksFirstAndSaysTheBoardGoesButThePiecesStay", async () => {
    open("/challenges/event/e-1/edit");
    fireEvent.click(await screen.findByRole("button", { name: "Delete event" }));
    const ask = screen.getByRole("dialog", { name: "Delete this event?" });
    expect(within(ask).getByText("Its board goes. The pieces stay on everyone’s profile and Feed.")).toBeInTheDocument();
    fireEvent.click(within(ask).getByRole("button", { name: "Cancel" }));
    expect(events.deleteErgEvent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete event" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(events.deleteErgEvent).toHaveBeenCalledWith(expect.anything(), "e-1"));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/club$/));
  });

  it("aDeleteTheDatabaseRefusesShowsItsMessage", async () => {
    events.deleteErgEvent.mockRejectedValue(new Error("nope"));
    open("/challenges/event/e-1/edit");
    fireEvent.click(await screen.findByRole("button", { name: "Delete event" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Couldn’t delete the event. nope")).toBeInTheDocument();
  });

  it("deletingWithHistoryGoesBackAPageAndWithoutItToTheClubPage", async () => {
    window.history.replaceState({ idx: 1 }, "");
    open("/challenges/event/e-1/edit", ["/club", "/challenges/event/e-1/edit"]);
    fireEvent.click(await screen.findByRole("button", { name: "Delete event" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/club$/));
    cleanup();
    // Opened cold: nothing of ours behind it, so it goes to the Club page and replaces itself.
    window.history.replaceState({ idx: 0 }, "");
    open("/challenges/event/e-1/edit");
    fireEvent.click(await screen.findByRole("button", { name: "Delete event" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/club$/));
  });

  it("backOnTheEventsPageGoesBackAPageWhenThereIsOne", async () => {
    window.history.replaceState({ idx: 1 }, "");
    open("/challenges/event/e-1", ["/club", "/challenges/event/e-1"]);
    fireEvent.click(await screen.findByRole("button", { name: "Back" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/club$/));
  });

  it("savingReplacesTheEditorWithTheEventsPage", async () => {
    open("/challenges/event/e-1", ["/club", "/challenges/event/e-1"]);
    fireEvent.click(await screen.findByRole("link", { name: "Edit" }));
    expect(await screen.findByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/challenges/event/e-1/edit");
    events.saveErgEvent.mockResolvedValue("e-1");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/challenges\/event\/e-1$/));
  });
});

describe("erg event pages in the new version", () => {
  function openIn(version: "old" | "new", path: string) {
    localStorage.setItem("rp.coach.version", version);
    const router = createMemoryRouter([
      { path: "/challenges/*", element: <VersionProvider><ChallengesPage clubId="c-1" now={NOW} /></VersionProvider> },
      { path: "/club", element: <Where /> },
    ], { initialEntries: [path] });
    render(<RouterProvider router={router} />);
  }
  afterEach(() => localStorage.clear());

  it("pageHasOnePrimaryAction: the editor's Set", async () => {
    openIn("new", "/challenges/event/new");
    const set = await screen.findByRole("button", { name: "Set" });
    expect(document.querySelectorAll(".d-primary")).toHaveLength(1);
    expect(set).toHaveClass("d-primary");
    expect(document.querySelector(".pe-page")).toHaveClass("d-sub-page");
  });

  it("pageHasOnePrimaryAction: an event's own page has none", async () => {
    openIn("new", "/challenges/event/e-1");
    await screen.findByRole("heading", { name: "Club 2k day" });
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
    expect(document.querySelector(".pe-page")).toHaveClass("d-sub-page");
  });

  it("theOldVersionHasNoPrimaryActionAndNoSubPageClass", async () => {
    openIn("old", "/challenges/event/new");
    await screen.findByRole("button", { name: "Set" });
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
    expect(document.querySelector(".d-sub-page")).toBeNull();
  });
});
