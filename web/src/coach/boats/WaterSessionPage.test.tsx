import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, Link, RouterProvider, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at, practice, water } from "../rules/testFixtures";
import { boat, member, savedBoat } from "./boatFixtures";
import { WaterSessionPage } from "./WaterSessionPage";
import type { WaterSessionPageProps } from "./WaterSessionPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  saveWaterSession: vi.fn(), sessionById: vi.fn(), boatsOfSessions: vi.fn(), savedBoats: vi.fn(), availabilityOf: vi.fn(), addSavedBoat: vi.fn(),
  sendWaterSession: vi.fn(), deleteWaterSession: vi.fn(), deleteSessionBoat: vi.fn(), sessionForPractice: vi.fn(), sessionForEvent: vi.fn(),
}));
vi.mock("./boatService", async (importActual) => ({ ...(await importActual<typeof import("./boatService")>()), ...svc }));
const cal = vi.hoisted(() => ({ loadMembers: vi.fn(), loadPractice: vi.fn(), loadEvent: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));

const members = ["Ann", "Ben", "Cat", "Dan", "Eve", "Fay", "Gus", "Hal", "Ivy", "Jon"].map((n, i) => member(`m${i}`, n));
const stored = water(at(2026, 12, 14, 7), { id: "ws-1", title: "Morning row", meetAt: "Boathouse", plan: "3 x 2k" });

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
}
let lastRouter: ReturnType<typeof createMemoryRouter>;
function mount(props: Partial<WaterSessionPageProps> = {}) {
  const router = createMemoryRouter([
    { path: "*", element: <><WaterSessionPage clubId="c-1" sessionId={null} {...props} /><Where /><Link to="/elsewhere">Elsewhere</Link></> },
  ], { initialEntries: ["/boats/x"] });
  lastRouter = router;
  return render(<RouterProvider router={router} />);
}
async function ready() {
  await screen.findByLabelText("Title");
}
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal)]) f.mockReset();
  cal.loadMembers.mockResolvedValue(members);
  svc.savedBoats.mockResolvedValue([]);
  svc.boatsOfSessions.mockResolvedValue([]);
  svc.availabilityOf.mockResolvedValue(null);
  svc.sessionForPractice.mockResolvedValue(null);
  svc.sessionForEvent.mockResolvedValue(null);
  svc.sessionById.mockResolvedValue(stored);
  svc.saveWaterSession.mockImplementation(async (_c: unknown, id: string | null, d: { title: string; startsAt: Date; endsAt: Date }) =>
    water(d.startsAt, { id: id ?? "ws-new", title: d.title, endsAt: d.endsAt }));
  svc.addSavedBoat.mockResolvedValue("b-new");
  svc.sendWaterSession.mockResolvedValue(0);
  svc.deleteWaterSession.mockResolvedValue(undefined);
});

describe("a new water session", () => {
  it("startsAtSevenForTwoHours", async () => {
    mount({ seed: { day: at(2026, 12, 20), practiceId: null, eventId: null } });
    await ready();
    expect(field("Date").value).toBe("2026-12-20");
    expect(field("Starts").value).toBe("07:00");
    expect(field("Ends").value).toBe("09:00");
    expect(screen.getByRole("button", { name: "Save session" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Delete session/ })).not.toBeInTheDocument();
  });

  it("newFromPracticeCopiesTimes", async () => {
    const p = practice(at(2026, 12, 15, 6, 30), { title: "Tuesday water", place: "Boathouse, 06:15", minutes: 105 });
    cal.loadPractice.mockResolvedValue(p);
    svc.availabilityOf.mockResolvedValue({ available: new Set(["m0"]), cant: new Map([["m1", "Exam"]]) });
    mount({ seed: { day: null, practiceId: "pr-1", eventId: null } });
    await ready();
    expect(svc.sessionForPractice).toHaveBeenCalledWith({ tag: "client" }, "pr-1");
    expect(field("Title").value).toBe("Tuesday water");
    expect(field("Meet at").value).toBe("Boathouse, 06:15");
    expect(field("Date").value).toBe("2026-12-15");
    expect(field("Starts").value).toBe("06:30");
    expect(field("Ends").value).toBe("08:15");
    expect(svc.availabilityOf).toHaveBeenCalledWith({ tag: "client" }, { practiceId: "pr-1", eventId: null });
  });

  it("newFromRaceStartsAtEight", async () => {
    cal.loadEvent.mockResolvedValue({ id: "ev-1", name: "Norwich Head", place: "River Wensum", firstDay: "2026-12-19", lastDay: "2026-12-20" });
    mount({ seed: { day: null, practiceId: null, eventId: "ev-1" } });
    await ready();
    expect(field("Title").value).toBe("Norwich Head");
    expect(field("Meet at").value).toBe("River Wensum");
    expect(field("Date").value).toBe("2026-12-19");
    expect(field("Starts").value).toBe("08:00");
    expect(field("Ends").value).toBe("10:00");
  });

  it("opensTheSessionAlreadyPlannedFromAPractice", async () => {
    svc.sessionForPractice.mockResolvedValue(stored);
    const onExisting = vi.fn();
    mount({ seed: { day: null, practiceId: "pr-1", eventId: null }, onExisting });
    await waitFor(() => expect(onExisting).toHaveBeenCalledWith("ws-1"));
    expect(cal.loadPractice).not.toHaveBeenCalled();
  });

  it("opensTheSessionAlreadyPlannedForARace", async () => {
    svc.sessionForEvent.mockResolvedValue(stored);
    const onExisting = vi.fn();
    mount({ seed: { day: null, practiceId: null, eventId: "ev-1" }, onExisting });
    await waitFor(() => expect(onExisting).toHaveBeenCalledWith("ws-1"));
    expect(cal.loadEvent).not.toHaveBeenCalled();
  });

  it("pickingAStartMovesTheEnd", async () => {
    mount();
    await ready();
    fireEvent.change(field("Starts"), { target: { value: "09:30" } });
    expect(field("Ends").value).toBe("11:30");
  });

  it("noTitleMessage", async () => {
    mount();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Add boat" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Give the session a title first.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(svc.saveWaterSession).not.toHaveBeenCalled();
  });

  it("autosavesWhenAddingBoat", async () => {
    svc.savedBoats.mockResolvedValue([savedBoat("s1", ["m0", "m1"], { name: "Novice four" })]);
    mount();
    await ready();
    type("Title", "Long row");
    fireEvent.click(screen.getByRole("button", { name: "Add boat" }));
    expect(svc.saveWaterSession).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add Novice four" }));
    await waitFor(() => expect(svc.addSavedBoat).toHaveBeenCalledWith({ tag: "client" }, "s1", "ws-new"));
    expect(svc.saveWaterSession).toHaveBeenCalledTimes(1);
    expect(svc.saveWaterSession.mock.calls[0][1]).toBeNull();
    expect(svc.saveWaterSession.mock.calls[0][2]).toMatchObject({ title: "Long row", practiceId: null, eventId: null });
    expect(svc.saveWaterSession.mock.invocationCallOrder[0]).toBeLessThan(svc.addSavedBoat.mock.invocationCallOrder[0]);
  });

  it("newBoatSavesFirstThenOpensCrewing", async () => {
    mount({ withIds: ["m2", "m3"] });
    await ready();
    type("Title", "Long row");
    fireEvent.click(screen.getByRole("button", { name: "Add boat" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "New boat" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats/session/ws-new/boat/new?with=m2,m3"));
    expect(svc.saveWaterSession).toHaveBeenCalledTimes(1);
  });

  it("autosavesOnLeaveWithTitle", async () => {
    const view = mount();
    await ready();
    type("Title", "Long row");
    view.unmount();
    await waitFor(() => expect(svc.saveWaterSession).toHaveBeenCalledTimes(1));
    expect(svc.saveWaterSession.mock.calls[0][1]).toBeNull();
    expect(svc.saveWaterSession.mock.calls[0][2]).toMatchObject({ title: "Long row" });
  });

  it("leavingWithoutATitleSavesNothing", async () => {
    const view = mount();
    await ready();
    type("Meet at", "Boathouse");
    view.unmount();
    expect(svc.saveWaterSession).not.toHaveBeenCalled();
  });

  it("saveButtonSavesAndReadsSaved", async () => {
    const onCreated = vi.fn();
    mount({ onCreated });
    await ready();
    type("Title", "Long row");
    fireEvent.click(screen.getByRole("button", { name: "Save session" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Saved ✓" })).toBeDisabled());
    expect(onCreated).toHaveBeenCalledWith("ws-new");
  });

  it("showsTheDatabaseMessageWhenSavingFails", async () => {
    svc.saveWaterSession.mockRejectedValue(new Error("Not your club."));
    mount();
    await ready();
    type("Title", "Long row");
    fireEvent.click(screen.getByRole("button", { name: "Save session" }));
    expect(await screen.findByText("Couldn’t save the session. Not your club.")).toBeInTheDocument();
    expect(field("Title").value).toBe("Long row");
  });
});

describe("an existing water session", () => {
  const nine = [
    boat("b1", "ws-1", ["m0", "m1", "m2", "m3"], { name: "M1 four" }),
    boat("b2", "ws-1", ["m4", "m5", "m6", "m7", "m8"], { name: "W1 five", boatType: "4+" }),
  ];

  it("opensWithItsDetailsAndBoats", async () => {
    svc.boatsOfSessions.mockResolvedValue(nine);
    mount({ sessionId: "ws-1" });
    await ready();
    expect(field("Title").value).toBe("Morning row");
    expect(field("Meet at").value).toBe("Boathouse");
    expect((screen.getByLabelText("The plan") as HTMLTextAreaElement).value).toBe("3 x 2k");
    expect(screen.getByText("2 boats · 9 rowers")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saved ✓" })).toBeDisabled();
    expect(screen.getByText(/you’re at stroke in M1 four/)).toBeInTheDocument();
  });

  it("sendButtonText", async () => {
    svc.boatsOfSessions.mockResolvedValue(nine);
    const view = mount({ sessionId: "ws-1" });
    await ready();
    expect(screen.getByRole("button", { name: "Send to 9 rowers" })).toBeEnabled();
    view.unmount();
    svc.boatsOfSessions.mockResolvedValue(nine.map((b) => ({ ...b, sentAt: new Date() })));
    mount({ sessionId: "ws-1" });
    await ready();
    expect(await screen.findByRole("button", { name: "All boats sent" })).toBeDisabled();
  });

  it("sendWithNoBoatsIsPlainSendAndDisabled", async () => {
    mount({ sessionId: "ws-1" });
    await ready();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("oneRowerReadsSingular", async () => {
    svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0"], { boatType: "1x" })]);
    mount({ sessionId: "ws-1" });
    await ready();
    expect(screen.getByRole("button", { name: "Send to 1 rower" })).toBeInTheDocument();
    expect(screen.getByText("1 boat · 1 rower")).toBeInTheDocument();
  });

  it("sendingSavesFirstThenSends", async () => {
    svc.boatsOfSessions.mockResolvedValue(nine);
    mount({ sessionId: "ws-1" });
    await ready();
    type("Meet at", "Slipway");
    fireEvent.click(screen.getByRole("button", { name: "Send to 9 rowers" }));
    await waitFor(() => expect(svc.sendWaterSession).toHaveBeenCalledWith({ tag: "client" }, "ws-1"));
    expect(svc.saveWaterSession.mock.calls[0][1]).toBe("ws-1");
    expect(svc.saveWaterSession.mock.invocationCallOrder[0]).toBeLessThan(svc.sendWaterSession.mock.invocationCallOrder[0]);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats"));
  });

  it("addBoatHidesSavedAlreadyIn", async () => {
    svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0", "m1"], { name: "Novice four", savedBoatId: "s1" })]);
    svc.savedBoats.mockResolvedValue([savedBoat("s1", ["m0", "m1"], { name: "Novice four" }), savedBoat("s2", ["m2", "m3"], { name: "Second four" })]);
    mount({ sessionId: "ws-1" });
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Add boat" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Add Second four" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Add Novice four" })).not.toBeInTheDocument();
    expect(within(dialog).getByText("2 in the crew")).toBeInTheDocument();
  });

  it("addBoatChecksAgainstWhoIsAvailable", async () => {
    svc.sessionById.mockResolvedValue({ ...stored, practiceId: "pr-1" });
    svc.availabilityOf.mockResolvedValue({ available: new Set(["m2"]), cant: new Map([["m3", "Exam"]]) });
    svc.savedBoats.mockResolvedValue([savedBoat("s2", ["m2", "m3"], { name: "Second four" })]);
    mount({ sessionId: "ws-1" });
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Add boat" }));
    expect(within(screen.getByRole("dialog")).getByText("Dan can’t make it: swap them after adding")).toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).getByText(/checked against who’s available/)).toBeInTheDocument();
  });

  it("deleteBoatAsksFirst", async () => {
    svc.boatsOfSessions.mockResolvedValue(nine);
    svc.deleteSessionBoat.mockResolvedValue(undefined);
    mount({ sessionId: "ws-1" });
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Delete M1 four" }));
    expect(svc.deleteSessionBoat).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteSessionBoat).toHaveBeenCalledWith({ tag: "client" }, "b1"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Delete M1 four" })).not.toBeInTheDocument());
  });

  it("deleteSessionAsksFirstThenGoesBackToBoats", async () => {
    mount({ sessionId: "ws-1" });
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Delete session" }));
    expect(svc.deleteWaterSession).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteWaterSession).toHaveBeenCalledWith({ tag: "client" }, "ws-1"));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/boats"));
  });

  it("aChangedSessionSavesWhenLeaving", async () => {
    const view = mount({ sessionId: "ws-1" });
    await ready();
    type("Title", "Evening row");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    view.unmount();
    await waitFor(() => expect(svc.saveWaterSession).toHaveBeenCalledTimes(1));
    expect(svc.saveWaterSession.mock.calls[0][1]).toBe("ws-1");
  });

  it("anUnchangedSessionSavesNothingWhenLeaving", async () => {
    const view = mount({ sessionId: "ws-1" });
    await ready();
    view.unmount();
    await act(async () => {});
    expect(svc.saveWaterSession).not.toHaveBeenCalled();
  });

  describe("leaving to another page", () => {
    const leave = () => fireEvent.click(screen.getByRole("link", { name: "Elsewhere" }));

    it("aSuccessfulSaveLeavesWithoutAsking", async () => {
      const confirm = vi.spyOn(window, "confirm");
      mount({ sessionId: "ws-1" });
      await ready();
      type("Title", "Evening row");
      leave();
      await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/elsewhere"));
      expect(svc.saveWaterSession).toHaveBeenCalledTimes(1);
      expect(confirm).not.toHaveBeenCalled();
      confirm.mockRestore();
    });

    it("aFailedSaveAsksBeforeLeaving", async () => {
      const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
      svc.saveWaterSession.mockRejectedValue(new Error("offline"));
      mount({ sessionId: "ws-1" });
      await ready();
      type("Title", "Evening row");
      leave();
      await waitFor(() => expect(confirm).toHaveBeenCalledWith("Couldn’t save: offline. Leave anyway?"));
      expect(screen.getByTestId("where")).toHaveTextContent("/boats/x");
      expect(await screen.findByText("Couldn’t save the session. offline")).toBeInTheDocument();
      confirm.mockReturnValue(true);
      leave();
      await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/elsewhere"));
      confirm.mockRestore();
    });

    it("anUnchangedPageLeavesAtOnce", async () => {
      const confirm = vi.spyOn(window, "confirm");
      mount({ sessionId: "ws-1" });
      await ready();
      leave();
      await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/elsewhere"));
      expect(svc.saveWaterSession).not.toHaveBeenCalled();
      expect(confirm).not.toHaveBeenCalled();
      confirm.mockRestore();
    });
  });

  describe("leaving a new session", () => {
    const leave = () => fireEvent.click(screen.getByRole("link", { name: "Elsewhere" }));
    // The page's own address moves to the new session, as BoatsPage does.
    const mountNew = () => {
      mount({ onCreated: (id) => void lastRouter.navigate(`/boats/session/${id}`, { replace: true }) });
    };

    it("aSuccessfulSaveEndsOnTheClickedPage", async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const confirm = vi.spyOn(window, "confirm");
      mountNew();
      await ready();
      type("Title", "Long row");
      leave();
      await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/elsewhere"));
      expect(svc.saveWaterSession).toHaveBeenCalledTimes(1);
      expect(confirm).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
      error.mockRestore();
      confirm.mockRestore();
    });

    it("aFailedSaveThenLeaveAnywayEndsOnTheClickedPage", async () => {
      const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
      svc.saveWaterSession.mockRejectedValue(new Error("offline"));
      mountNew();
      await ready();
      type("Title", "Long row");
      leave();
      await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/elsewhere"));
      expect(confirm).toHaveBeenCalledWith("Couldn’t save: offline. Leave anyway?");
      confirm.mockRestore();
    });

    it("aFailedSaveThenCancelStays", async () => {
      const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
      svc.saveWaterSession.mockRejectedValue(new Error("offline"));
      mountNew();
      await ready();
      type("Title", "Long row");
      leave();
      await waitFor(() => expect(confirm).toHaveBeenCalled());
      expect(screen.getByTestId("where")).toHaveTextContent("/boats/x");
      confirm.mockRestore();
    });
  });

  describe("closing the tab", () => {
    const closing = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };

    it("aDirtyPageWarns", async () => {
      mount({ sessionId: "ws-1" });
      await ready();
      expect(closing()).toBe(false);
      type("Title", "Evening row");
      expect(closing()).toBe(true);
    });

    it("aSavedPageDoesNotWarn", async () => {
      mount({ sessionId: "ws-1" });
      await ready();
      type("Title", "Evening row");
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      await screen.findByRole("button", { name: "Saved ✓" });
      expect(closing()).toBe(false);
    });
  });

  it("aFailedLoadOffersTryAgain", async () => {
    svc.sessionById.mockRejectedValueOnce(new Error("offline"));
    mount({ sessionId: "ws-1" });
    expect(await screen.findByText("Couldn’t load the session. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await ready();
    expect(field("Title").value).toBe("Morning row");
  });
});
