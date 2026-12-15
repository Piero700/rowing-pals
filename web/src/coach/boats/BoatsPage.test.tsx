import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, Link, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { at, water } from "../rules/testFixtures";
import { BoatsPage } from "./BoatsPage";
import { boat, member, savedBoat } from "./boatFixtures";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  sessionsFrom: vi.fn(), savedBoats: vi.fn(), boatsOfSessions: vi.fn(), availabilityOf: vi.fn(), deleteSessionBoat: vi.fn(), deleteSavedBoat: vi.fn(),
  sessionById: vi.fn(), saveWaterSession: vi.fn(), addSavedBoat: vi.fn(),
}));
vi.mock("./boatService", async (importActual) => ({ ...(await importActual<typeof import("./boatService")>()), ...svc }));
const cal = vi.hoisted(() => ({ loadMembers: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));

// The crewing page has its own tests; here it only says what it was opened for.
vi.mock("./CrewBoatPage", () => ({
  CrewBoatPage: ({ mode, withIds }: { mode: object; withIds?: string[] }) => <div data-testid="crew">{JSON.stringify({ mode, withIds })}</div>,
}));

const NOW = at(2026, 12, 14, 9);
const names = ["Ann", "Ben", "Cat", "Dan", "Eve", "Fay", "Gus", "Hal", "Ivy", "Jon", "Kim"];
const members = names.map((n, i) => member(`m${i}`, n));
const today = water(at(2026, 12, 14, 7), { id: "ws-1", title: "Morning row", meetAt: "Boathouse, 06:45", plan: "3 x 2k" });
const later = water(at(2026, 12, 19, 8), { id: "ws-2", title: "Saturday long", practiceId: "pr-2" });
let boatsOf: Record<string, ReturnType<typeof boat>[]> = {};

function Where() {
  const l = useLocation();
  return <><div data-testid="where">{l.pathname + l.search}</div><Link to="/boats/new?day=2026-12-20">Another on the 20th</Link><Link to="/boats/new">Another outing</Link></>;
}
function open(path = "/boats") {
  const router = createMemoryRouter([{ path: "/boats/*", element: <><BoatsPage clubId="c-1" now={NOW} /><Where /></> }], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal)]) f.mockReset();
  boatsOf = {
    "ws-1": [boat("b1", "ws-1", ["m0", "m1", "m2", "m3"], { name: "M1 four", sentAt: new Date() }), boat("b2", "ws-1", ["m3", "m4", "m5", "m6", "m7"], { name: "W1 four" })],
    "ws-2": [],
  };
  svc.sessionsFrom.mockResolvedValue([today, later]);
  svc.sessionById.mockImplementation(async (_c: unknown, id: string) => [today, later].find((s) => s.id === id));
  svc.savedBoats.mockResolvedValue([savedBoat("s1", ["m0", "m1"], { name: "Novice four", uses: 3 }), savedBoat("s2", ["m2"], { name: "Single", boatType: "1x", uses: 1 })]);
  svc.boatsOfSessions.mockImplementation(async (_c: unknown, ids: string[]) => ids.flatMap((id) => boatsOf[id] ?? []));
  svc.availabilityOf.mockResolvedValue({ available: new Set(["m0", "m1", "m8", "m9"]), cant: new Map() });
  svc.deleteSessionBoat.mockResolvedValue(undefined);
  svc.deleteSavedBoat.mockResolvedValue(undefined);
  cal.loadMembers.mockResolvedValue(members);
});

describe("Boats", () => {
  it("sessionsAndSavedSwitch", async () => {
    open();
    expect(await screen.findByText("Morning row")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Boats" })).toBeInTheDocument();
    expect(screen.getByText("Upcoming")).toBeInTheDocument();
    expect(screen.queryByText("Novice four")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Saved boats" }));
    expect(screen.getByText("Novice four")).toBeInTheDocument();
    expect(screen.getByText("Used 3 times")).toBeInTheDocument();
    expect(screen.getByText("Used once")).toBeInTheDocument();
    expect(screen.getByText(/^Crews you put out again and again/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New saved boat" })).toHaveAttribute("href", "/boats/saved/new");
    expect(screen.queryByText("Morning row")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Sessions" }));
    expect(screen.getByText("Morning row")).toBeInTheDocument();
  });

  it("aRowerInTwoBoatsCountsOnce", async () => {
    open();
    await screen.findByText("Morning row");
    // Two boats; M3 is in both and counts once: 4 + 5 - 1.
    expect(screen.getByText("2 boats · 8 rowers")).toBeInTheDocument();
    expect(screen.getByText("Meet at Boathouse, 06:45")).toBeInTheDocument();
    expect(screen.getByText("Published")).toBeInTheDocument();
    expect(screen.getByText("Not published")).toBeInTheDocument();
    expect(screen.getByText("No boats yet. Open the session to add them.")).toBeInTheDocument();
  });

  it("todayHeaderCounts", async () => {
    boatsOf["ws-1"] = [boat("b1", "ws-1", ["m0", "m1", "m2", "m3"], { name: "M1 four" }), boat("b2", "ws-1", ["m4", "m5", "m6", "m7", "m8"])];
    open();
    await screen.findByText("Morning row");
    expect(screen.getByText("2 boats · 9 rowers")).toBeInTheDocument();
  });

  it("notInBoatYetUnderEachSession", async () => {
    open();
    await screen.findByText("Morning row");
    // Today's session: m0 and m1 are in M1 four, m8 and m9 said they can go and are not seated.
    const card = screen.getByText("Morning row").closest(".bt-card") as HTMLElement;
    expect(within(card).getByRole("heading", { name: "Available, not in a boat yet · 2" })).toBeInTheDocument();
    expect(within(card).getByText("Ivy")).toBeInTheDocument();
    expect(within(card).getByText("Jon")).toBeInTheDocument();
    expect(within(card).queryByText("Ann", { selector: ".bt-person" })).not.toBeInTheDocument();
    // The later session, with no boats yet, has its own list.
    expect(svc.availabilityOf).toHaveBeenCalledTimes(2);
    expect(screen.getAllByRole("heading", { name: /^Available, not in a boat yet/ })).toHaveLength(2);
  });

  it("noNotInBoatYetWithoutAvailability", async () => {
    svc.availabilityOf.mockResolvedValue(null);
    open();
    await screen.findByText("Morning row");
    expect(screen.queryByText(/not in a boat yet/)).not.toBeInTheDocument();
  });

  it("deleteTileAsksFirst", async () => {
    open();
    await screen.findByText("Morning row");
    fireEvent.click(screen.getByRole("button", { name: "Delete M1 four" }));
    expect(svc.deleteSessionBoat).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Delete M1 four?")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(svc.deleteSessionBoat).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete M1 four" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteSessionBoat).toHaveBeenCalledWith({ tag: "client" }, "b1"));
  });

  it("deleteSavedBoatAsksFirst", async () => {
    open();
    await screen.findByText("Morning row");
    fireEvent.click(screen.getByRole("radio", { name: "Saved boats" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete Novice four" }));
    expect(svc.deleteSavedBoat).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteSavedBoat).toHaveBeenCalledWith({ tag: "client" }, "s1"));
  });

  it("aBoatTileOpensItsCrewingPage", async () => {
    open();
    await screen.findByText("Morning row");
    expect(screen.getByRole("link", { name: "M1 four, 4−" })).toHaveAttribute("href", "/boats/session/ws-1/boat/b1");
  });

  it("showsTheDatabaseMessageWhenLoadingFails", async () => {
    svc.sessionsFrom.mockRejectedValue(new Error("permission denied"));
    open();
    expect(await screen.findByText("Couldn’t load boats. permission denied")).toBeInTheDocument();
  });

  it("aFailedLoadOffersTryAgain", async () => {
    svc.sessionsFrom.mockRejectedValueOnce(new Error("offline"));
    open();
    expect(await screen.findByText("Couldn’t load boats. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Morning row")).toBeInTheDocument();
    expect(screen.queryByText(/Couldn’t load boats/)).not.toBeInTheDocument();
  });

  it("emptyStateAndNewSessionButton", async () => {
    svc.sessionsFrom.mockResolvedValue([]);
    open();
    expect(await screen.findByText(/^No outings coming up\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New outing" })).toHaveAttribute("href", expect.stringMatching(/^\/calendar\/practice\/new\?day=.*&kind=outing$/));
  });
});

describe("making a new session from the Boats page", () => {
  let added = false;
  let release: (() => void) | null = null;
  beforeEach(() => {
    added = false;
    release = null;
    svc.sessionsFrom.mockResolvedValue([]);
    svc.availabilityOf.mockResolvedValue(null);
    svc.boatsOfSessions.mockImplementation(async (_c: unknown, ids: string[]) =>
      ids.includes("ws-new") && added ? [boat("b9", "ws-new", ["m0", "m1"], { name: "Novice four" })] : []);
    svc.saveWaterSession.mockImplementation(async (_c: unknown, id: string | null, d: { title: string; startsAt: Date; endsAt: Date }) => {
      if (release === null && id === null && gate) await new Promise<void>((r) => { release = r; });
      return water(d.startsAt, { id: id ?? "ws-new", title: d.title, endsAt: d.endsAt });
    });
    svc.addSavedBoat.mockImplementation(async () => {
      added = true;
      return "b9";
    });
    svc.sessionById.mockResolvedValue(water(at(2026, 12, 14, 7), { id: "ws-new", title: "Long row" }));
    gate = false;
  });
  let gate = false;

  async function startNew() {
    open("/boats/new");
    const title = (await screen.findByLabelText("Title")) as HTMLInputElement;
    fireEvent.change(title, { target: { value: "Long row" } });
  }

  it("addingASavedBoatKeepsThePageAndShowsTheBoat", async () => {
    await startNew();
    fireEvent.click(screen.getByRole("button", { name: "Add boat" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add Novice four" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-new"));
    // The boat shows (in the session's tiles and in the list), and the page was not read again over its edits.
    await waitFor(() => expect(screen.getAllByRole("link", { name: "Novice four, 4−" }).length).toBeGreaterThan(0));
    expect(svc.sessionById).not.toHaveBeenCalled();
    expect(svc.saveWaterSession).toHaveBeenCalledTimes(1);
  });

  it("anAddErrorAfterTheFirstSaveIsShown", async () => {
    svc.addSavedBoat.mockRejectedValue(new Error("Ann is already in M1 four."));
    await startNew();
    fireEvent.click(screen.getByRole("button", { name: "Add boat" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add Novice four" }));
    expect(await screen.findByText("Couldn’t add the boat. Ann is already in M1 four.")).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-new");
  });

  it("editsTypedDuringTheFirstSaveStayOnScreen", async () => {
    gate = true;
    await startNew();
    fireEvent.click(screen.getByRole("button", { name: "Save outing" }));
    await waitFor(() => expect(release).not.toBeNull());
    fireEvent.change(screen.getByLabelText("Meet at"), { target: { value: "Slipway" } });
    await act(async () => release!());
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-new"));
    expect((screen.getByLabelText("Meet at") as HTMLInputElement).value).toBe("Slipway");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    expect(svc.sessionById).not.toHaveBeenCalled();
  });
});

describe("a second new session after the first", () => {
  beforeEach(() => {
    svc.sessionsFrom.mockResolvedValue([]);
    svc.availabilityOf.mockResolvedValue(null);
    svc.boatsOfSessions.mockResolvedValue([]);
    let n = 0;
    svc.saveWaterSession.mockImplementation(async (_c: unknown, id: string | null, d: { title: string; startsAt: Date; endsAt: Date }) =>
      water(d.startsAt, { id: id ?? `ws-${++n}`, title: d.title, endsAt: d.endsAt }));
  });

  async function makeFirst(path: string) {
    open(path);
    fireEvent.change(await screen.findByLabelText("Title"), { target: { value: "First" } });
    fireEvent.click(screen.getByRole("button", { name: "Save outing" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-1"));
  }

  async function expectFreshForm(link: HTMLElement) {
    fireEvent.click(link);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/boats\/new/));
    await waitFor(() => expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe(""));
    expect(screen.getByRole("button", { name: "Save outing" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Delete outing" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Second" } });
    fireEvent.click(screen.getByRole("button", { name: "Save outing" }));
    await waitFor(() => expect(svc.saveWaterSession).toHaveBeenCalledTimes(2));
    expect(svc.saveWaterSession.mock.calls[1][1]).toBeNull();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-2"));
  }

  it("newWaterSessionAfterOneMadeIsAFreshForm", async () => {
    await makeFirst("/boats/new");
    await expectFreshForm(screen.getByRole("link", { name: "Another outing" }));
  });

  it("sameAddressWithADayIsAFreshFormToo", async () => {
    await makeFirst("/boats/new?day=2026-12-20");
    await expectFreshForm(screen.getByRole("link", { name: "Another on the 20th" }));
  });
});

describe("the boat beside the list", () => {
  const opened = () => JSON.parse(screen.getByTestId("crew").textContent ?? "{}");

  it("wideWithNothingOpenShowsTodaysFirstBoat", async () => {
    open("/boats");
    await screen.findByText("Morning row");
    await waitFor(() => expect(opened().mode).toEqual({ kind: "session", sessionId: "ws-1", boatId: "b1" }));
    expect(screen.getByRole("link", { name: "M1 four, 4−" }).closest(".bt-tile")).toHaveClass("bt-tile-selected");
  });

  it("noBoatsTodayFallsBackToTheFirstSavedBoat", async () => {
    boatsOf["ws-1"] = [];
    open("/boats");
    await screen.findByText("Morning row");
    await waitFor(() => expect(opened().mode).toEqual({ kind: "saved", id: "s1" }));
  });

  it("nothingToShowLeavesTheRightColumnEmpty", async () => {
    boatsOf["ws-1"] = [];
    svc.savedBoats.mockResolvedValue([]);
    open("/boats");
    await screen.findByText("Morning row");
    expect(screen.queryByTestId("crew")).not.toBeInTheDocument();
  });

  it("aChosenBoatBeatsTheDefault", async () => {
    open("/boats/session/ws-1/boat/b2");
    await waitFor(() => expect(opened().mode).toEqual({ kind: "session", sessionId: "ws-1", boatId: "b2" }));
  });

  it("aNewBoatOpensWithTheRowersFromCompareFirst", async () => {
    open("/boats/session/ws-1/boat/new?with=m4,m2");
    await waitFor(() => expect(opened()).toEqual({ mode: { kind: "session", sessionId: "ws-1", boatId: null }, withIds: ["m4", "m2"] }));
  });

  it("aNewSavedBoatOpensWithNoId", async () => {
    open("/boats/saved/new");
    await waitFor(() => expect(opened().mode).toEqual({ kind: "saved", id: null }));
  });
});

describe("the address", () => {
  it("deletingTheOpenSavedBoatGoesToBoats", async () => {
    open("/boats/saved/s1");
    await screen.findByText("Novice four");
    fireEvent.click(screen.getByRole("button", { name: "Delete Novice four" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteSavedBoat).toHaveBeenCalledWith({ tag: "client" }, "s1"));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/boats$/));
  });

  it("theTabFollowsTheAddress", async () => {
    open("/boats/saved/s1");
    expect(await screen.findByRole("radio", { name: "Saved boats" })).toHaveAttribute("aria-checked", "true");
  });

  it("deletingTheOpenBoatGoesBackToTheBoats", async () => {
    open("/boats/session/ws-1/boat/b1");
    await screen.findByText("Morning row");
    fireEvent.click(screen.getByRole("button", { name: "Delete M1 four" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.getByTestId("where")).not.toHaveTextContent("boat/b1"));
    expect(screen.getByTestId("where").textContent).toBe("/boats");
  });
});

describe("old addresses", () => {
  const go = (path: string) => {
    const router = createMemoryRouter([{ path: "/boats/*", element: <BoatsPage clubId="c-1" now={NOW} /> }, { path: "*", element: <div>Elsewhere</div> }], { initialEntries: [path] });
    render(<RouterProvider router={router} />);
    return () => router.state.location.pathname + router.state.location.search + router.state.location.hash;
  };

  it("planningBoatsForASessionOrARaceOpensItsPage", async () => {
    const session = go("/boats/new?practice=pr-2");
    await waitFor(() => expect(session()).toBe("/session/pr-2?tab=boats"));
    const race = go("/boats/new?event=e-1");
    await waitFor(() => expect(race()).toBe("/calendar/event/e-1#boats"));
  });

  it("aSessionsBoatsOpenOnItsPageWithTheRowersAsked", async () => {
    const where = go("/boats/session/ws-2?with=m1,m2");
    await waitFor(() => expect(where()).toBe("/session/pr-2?tab=boats&with=m1,m2"));
  });

  it("anOldOutingOfItsOwnKeepsItsPage", async () => {
    const where = go("/boats/session/ws-1");
    expect((await screen.findAllByText("Morning row")).length).toBeGreaterThan(0);
    await waitFor(() => expect(svc.sessionById).toHaveBeenCalledWith({ tag: "client" }, "ws-1"));
    expect(where()).toBe("/boats/session/ws-1");
  });
});

describe("the dense layout", () => {
  function openIn(path = "/boats") {
    const router = createMemoryRouter([{ path: "/boats/*", element: <><BoatsPage clubId="c-1" now={NOW} /><Where /></> }], { initialEntries: [path] });
    return render(<RouterProvider router={router} />);
  }
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("pageHasOnePrimaryAction", async () => {
    const { container } = openIn();
    expect(await screen.findByText("Morning row")).toBeInTheDocument();
    const primaries = container.querySelectorAll(".d-primary");
    expect(primaries).toHaveLength(1);
    expect(primaries[0]).toHaveAccessibleName("New outing");
    expect(primaries[0]).toHaveAttribute("href", expect.stringMatching(/^\/calendar\/practice\/new\?day=.*&kind=outing$/));
    expect(primaries[0].closest(".bt-head-row")).not.toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Saved boats" }));
    expect(screen.getByRole("link", { name: "New saved boat" })).not.toHaveClass("d-primary");
    expect(container.querySelectorAll(".d-primary")).toHaveLength(1);
  });

  it("theSessionsAndSavedTabsSitInTheToolbarRowUnderTheHeader", async () => {
    const { container } = openIn();
    expect(await screen.findByText("Morning row")).toBeInTheDocument();
    const tabs = screen.getByRole("radiogroup", { name: "Boats" });
    const toolbar = tabs.closest(".bt-toolbar");
    expect(toolbar).not.toBeNull();
    expect(tabs.closest(".bt-list")).toBeNull();
    expect(container.querySelector(".bt-head-row")?.nextElementSibling).toBe(toolbar);
    fireEvent.click(screen.getByRole("radio", { name: "Saved boats" }));
    expect(screen.getByText("Novice four")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Saved boats" })).toHaveAttribute("aria-checked", "true");
  });
});
