import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { VersionProvider } from "../version/VersionContext";
import { ChallengesPage } from "./ChallengesPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ loadChallenge: vi.fn(), loadStandings: vi.fn(), canSetChallenges: vi.fn(), saveChallenge: vi.fn(), deleteChallenge: vi.fn() }));
vi.mock("../club/challengeService", async (importActual) => ({ ...(await importActual<typeof import("../club/challengeService")>()), ...svc }));
const club = vi.hoisted(() => ({ loadSquads: vi.fn(), loadMyClubRole: vi.fn() }));
vi.mock("../club/clubService", async (importActual) => ({ ...(await importActual<typeof import("../club/clubService")>()), ...club }));

const NOW = at(2026, 11, 28, 9);
const target = { id: "ch-1", clubId: "c-1", kind: "target", title: "100km in November", targetM: 100_000, squadIds: [], startsOn: "2026-11-01", endsOn: "2026-11-30" };
const squadsChallenge = { ...target, id: "ch-2", kind: "squads", title: "Squad battle", targetM: null, squadIds: ["s-1", "s-2"] };
const squads = [{ id: "s-1", name: "Seniors", memberIds: ["u-a", "u-b"] }, { id: "s-2", name: "Novices", memberIds: ["u-c"] }];

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}
function open(path: string) {
  const router = createMemoryRouter([
    { path: "/challenges/*", element: <><ChallengesPage clubId="c-1" now={NOW} /><Where /></> },
    { path: "/club", element: <Where /> },
  ], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

/** The list (the Club page) first, then the challenge's page, so Back has somewhere to go. */
function openFromTheList(path: string) {
  const router = createMemoryRouter([
    { path: "/challenges/*", element: <><ChallengesPage clubId="c-1" now={NOW} /><Where /></> },
    { path: "/club", element: <Where /> },
  ], { initialEntries: ["/club", path], initialIndex: 1 });
  render(<RouterProvider router={router} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "");
  svc.loadChallenge.mockResolvedValue(target);
  svc.loadStandings.mockResolvedValue([
    { userId: "u-me", displayName: "Me", metres: 40_000, squadIds: [] },
    { userId: "u-ella", displayName: "Ella", metres: 120_000, squadIds: [] },
    { userId: "u-joe", displayName: "Joe", metres: 0, squadIds: [] },
  ]);
  svc.canSetChallenges.mockResolvedValue(true);
  svc.saveChallenge.mockResolvedValue("ch-9");
  svc.deleteChallenge.mockResolvedValue(undefined);
  club.loadSquads.mockResolvedValue(squads);
  club.loadMyClubRole.mockResolvedValue({ id: "u-me", role: "member" });
});

describe("Challenge", () => {
  it("aPersonalTargetShowsYourProgressAndEveryRowerRankedWithTicks", async () => {
    open("/challenges/ch-1");
    expect(await screen.findByRole("heading", { name: "100km in November" })).toBeInTheDocument();
    expect(screen.getByText("Personal target")).toBeInTheDocument();
    expect(screen.getByText("1 – 30 Nov · 3 days left")).toBeInTheDocument();
    expect(screen.getByText("40,000m of 100,000m")).toBeInTheDocument();
    expect(screen.getByText("1 of 3 done")).toBeInTheDocument();
    const rowers = screen.getAllByRole("link").filter((l) => l.getAttribute("href")?.startsWith("/rowers/"));
    expect(rowers[0]).toHaveTextContent("Ella");
    expect(rowers[0]).toHaveTextContent("✓");
    expect(rowers[1]).toHaveTextContent("You");
    expect(rowers[0]).toHaveAttribute("href", "/rowers/u-ella");
  });

  it("aCoachWhoDoesNotRowHasNoYouCard", async () => {
    club.loadMyClubRole.mockResolvedValue({ id: "u-coach", role: "member" });
    open("/challenges/ch-1");
    await screen.findByRole("heading", { name: "100km in November" });
    expect(screen.queryByText("You")).toBeNull();
  });

  it("aClubTotalAddsEveryoneUpAndListsWhoRowed", async () => {
    svc.loadChallenge.mockResolvedValue({ ...target, kind: "club_total", targetM: 240_000 });
    open("/challenges/ch-1");
    expect(await screen.findByText("160,000m of 240,000m")).toBeInTheDocument();
    expect(screen.getByText("Your share: 40,000m")).toBeInTheDocument();
    expect(screen.getByText("2 rowers")).toBeInTheDocument();
    expect(screen.queryByText("Joe")).toBeNull();
  });

  it("squadsRaceOnMetresPerRowerAndOpenToTheirRowers", async () => {
    svc.loadChallenge.mockResolvedValue(squadsChallenge);
    svc.loadStandings.mockResolvedValue([
      { userId: "u-a", displayName: "A", metres: 30_000, squadIds: ["s-1"] },
      { userId: "u-b", displayName: "B", metres: 30_000, squadIds: ["s-1"] },
      { userId: "u-c", displayName: "C", metres: 50_000, squadIds: ["s-2"] },
    ]);
    open("/challenges/ch-2");
    const novices = await screen.findByRole("button", { name: /Novices/ });
    expect(novices).toHaveTextContent("50,000m a rower");
    // Novices (50,000m a rower) lead Seniors (30,000m a rower), though they are fewer.
    expect(screen.getAllByRole("button", { expanded: false }).map((b) => b.textContent)[0]).toContain("Novices");
    expect(screen.queryByText("C")).toBeNull();
    fireEvent.click(novices);
    expect(screen.getByText("C")).toBeInTheDocument();
  });

  it("editShowsOnlyWhenTheDatabaseSaysTheCoachCanSet", async () => {
    open("/challenges/ch-1");
    expect(await screen.findByRole("link", { name: "Edit" })).toHaveAttribute("href", "/challenges/ch-1/edit");
  });

  it("noEditWhenTheyCannotSet", async () => {
    svc.canSetChallenges.mockResolvedValue(false);
    open("/challenges/ch-1");
    await screen.findByRole("heading", { name: "100km in November" });
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
  });

  it("aFailedLoadOffersTryAgain", async () => {
    svc.loadChallenge.mockRejectedValueOnce(new Error("offline"));
    open("/challenges/ch-1");
    expect(await screen.findByText("Couldn’t load the challenge. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "100km in November" })).toBeInTheDocument();
  });

  it("theIdComesFromTheSplatAsAProp", async () => {
    open("/challenges/ch-1/edit");
    expect(await screen.findByLabelText("Name")).toHaveValue("100km in November");
    expect(svc.loadChallenge).toHaveBeenCalledWith(expect.anything(), "ch-1");
  });
});

describe("New challenge", () => {
  it("startsTodayAndEndsThirtyDaysLaterAndSetNeedsANameAndMetres", async () => {
    open("/challenges/new");
    expect(await screen.findByLabelText("Starts")).toHaveValue("2026-11-28");
    expect(screen.getByLabelText("Ends")).toHaveValue("2026-12-27");
    const set = screen.getByRole("button", { name: "Set" });
    expect(set).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Kilometre club" } });
    expect(screen.getByText("Set the metres to aim for: 1,000 or more.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Metres each"), { target: { value: "100000" } });
    expect(screen.getByText("That’s 100,000m (100.0km).")).toBeInTheDocument();
    expect(set).toBeEnabled();
  });

  it("settingSendsTheFieldsThenOpensTheChallenge", async () => {
    open("/challenges/new");
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Kilometre club" } });
    fireEvent.change(screen.getByLabelText("Metres each"), { target: { value: "100000" } });
    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    await waitFor(() => expect(svc.saveChallenge).toHaveBeenCalledWith(expect.anything(), null, {
      kind: "target", title: "Kilometre club", targetM: 100_000, squadIds: [], startsOn: "2026-11-28", endsOn: "2026-12-27",
    }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/challenges/ch-9"));
  });

  it("moveTheStartPastTheEndAndTheEndFollows", async () => {
    open("/challenges/new");
    fireEvent.change(await screen.findByLabelText("Starts"), { target: { value: "2027-02-01" } });
    expect(screen.getByLabelText("Ends")).toHaveValue("2027-02-01");
  });

  it("twoSquadsAreChosenFromTheClubsSquads", async () => {
    open("/challenges/new");
    fireEvent.change(await screen.findByLabelText("Kind"), { target: { value: "squads" } });
    expect(screen.queryByLabelText("Metres each")).toBeNull();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Squad battle" } });
    expect(screen.getByText("Choose at least two squads.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Seniors" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Novices" }));
    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    await waitFor(() => expect(svc.saveChallenge).toHaveBeenCalledWith(expect.anything(), null, expect.objectContaining({ kind: "squads", targetM: null, squadIds: ["s-1", "s-2"] })));
  });

  it("aClubWithOneSquadSaysItNeedsTwo", async () => {
    club.loadSquads.mockResolvedValue([squads[0]]);
    open("/challenges/new");
    fireEvent.change(await screen.findByLabelText("Kind"), { target: { value: "squads" } });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Squad battle" } });
    expect(screen.getByText("Squad against squad needs two squads: make them in Squads first.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set" })).toBeDisabled();
  });

  it("theDatabaseMessageShowsAndTheEditsStay", async () => {
    svc.saveChallenge.mockRejectedValue(new Error("Only your club’s coaches, owner, co-owners and admins can set challenges."));
    open("/challenges/new");
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Kilometre club" } });
    fireEvent.change(screen.getByLabelText("Metres each"), { target: { value: "100000" } });
    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    expect(await screen.findByText(/Couldn’t save the challenge\. Only your club’s coaches/)).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Kilometre club");
    expect(screen.getByRole("button", { name: "Set" })).toBeEnabled();
  });
});

describe("Change a challenge", () => {
  it("savingKeepsTheIdAndAYearIsTheLongestAChallengeLasts", async () => {
    open("/challenges/ch-1/edit");
    fireEvent.change(await screen.findByLabelText("Ends"), { target: { value: "2028-01-01" } });
    expect(screen.getByText("A challenge can last up to a year.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Ends"), { target: { value: "2026-12-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.saveChallenge).toHaveBeenCalledWith(expect.anything(), "ch-1", expect.objectContaining({ endsOn: "2026-12-31" })));
  });

  it("deletingAsksFirstAndSaysNobodysMetresChange", async () => {
    open("/challenges/ch-1/edit");
    fireEvent.click(await screen.findByRole("button", { name: "Delete challenge" }));
    const ask = screen.getByRole("dialog", { name: "Delete this challenge?" });
    expect(within(ask).getByText("It goes from Rankings and every Feed. Nobody’s metres change.")).toBeInTheDocument();
    fireEvent.click(within(ask).getByRole("button", { name: "Cancel" }));
    expect(svc.deleteChallenge).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete challenge" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteChallenge).toHaveBeenCalledWith(expect.anything(), "ch-1"));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/club"));
  });

  it("aNewChallengeHasNoDelete", async () => {
    open("/challenges/new");
    await screen.findByLabelText("Name");
    expect(screen.queryByRole("button", { name: "Delete challenge" })).toBeNull();
  });

  it("backAfterEditingAChallengeLandsOnTheList", async () => {
    window.history.replaceState({ idx: 1 }, "");
    openFromTheList("/challenges/ch-1");
    fireEvent.click(await screen.findByRole("link", { name: "Edit" }));
    expect(await screen.findByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/challenges/ch-1/edit");
    svc.saveChallenge.mockResolvedValue("ch-1");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/challenges\/ch-1$/));
    // The detail page and the Back button on it: one step back is the list, not the same page again.
    fireEvent.click(await screen.findByRole("button", { name: /Back/ }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/club$/));
  });

  it("afterDeletingAChallengeBackNeverReturnsToIt", async () => {
    window.history.replaceState({ idx: 1 }, "");
    openFromTheList("/challenges/ch-1");
    fireEvent.click(await screen.findByRole("link", { name: "Edit" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete challenge" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    // Deleting takes the coach to the list they came from; nothing left behind it is the deleted challenge.
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/club$/));
    expect(svc.deleteChallenge).toHaveBeenCalled();
  });

  it("deletingAChallengeOpenedFromAnAddressGoesToTheClubPage", async () => {
    window.history.replaceState({ idx: 0 }, "");
    open("/challenges/ch-1/edit");
    fireEvent.click(await screen.findByRole("button", { name: "Delete challenge" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/club$/));
  });
});

describe("challenge pages in the new version", () => {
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
    openIn("new", "/challenges/new");
    const set = await screen.findByRole("button", { name: "Set" });
    expect(document.querySelectorAll(".d-primary")).toHaveLength(1);
    expect(set).toHaveClass("d-primary");
    expect(document.querySelector(".pe-page")).toHaveClass("d-sub-page");
  });

  it("pageHasOnePrimaryAction: a challenge's own page has none", async () => {
    openIn("new", "/challenges/ch-1");
    await screen.findByRole("heading", { name: "100km in November" });
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
    expect(document.querySelector(".pe-page")).toHaveClass("d-sub-page");
  });

  it("theOldVersionHasNoPrimaryActionAndNoSubPageClass", async () => {
    openIn("old", "/challenges/new");
    await screen.findByRole("button", { name: "Set" });
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
    expect(document.querySelector(".d-sub-page")).toBeNull();
  });
});
