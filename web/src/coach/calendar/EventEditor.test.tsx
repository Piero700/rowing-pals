import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { EventEditor } from "./EventEditor";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const guard = vi.hoisted(() => vi.fn());
vi.mock("../shared/useUnsavedGuard", async (importActual) => {
  const actual = await importActual<typeof import("../shared/useUnsavedGuard")>();
  return { ...actual, useUnsavedGuard: (dirty: boolean) => { guard(dirty); actual.useUnsavedGuard(dirty); } };
});

const svc = vi.hoisted(() => ({ loadSquads: vi.fn(), loadMembers: vi.fn(), loadEvent: vi.fn(), saveEvent: vi.fn(), deleteEvent: vi.fn() }));
vi.mock("./calendarService", async (importActual) => ({ ...(await importActual<typeof import("./calendarService")>()), ...svc, loadRowers: svc.loadMembers }));

const squads = [{ id: "s-1", name: "Senior men", memberIds: ["m1", "m2"] }, { id: "s-2", name: "Novice women", memberIds: ["m3"] }];
const members = ["m1", "m2", "m3", "m4"].map((id) => ({ id, displayName: id, side: null, gender: null, category: null }));
const stored = {
  id: "e-1", clubId: "c-1", kind: "race" as const, name: "Norwich Head", firstDay: "2026-12-19", lastDay: "2026-12-20",
  place: "River Wensum", note: "Boats leave at 07:30.", asksAvailability: true, squadIds: ["s-2"],
};

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
}
async function open(path: string) {
  const router = createMemoryRouter(
    [{ path: "/calendar/event/new", element: <><EventEditor clubId="c-1" /><Where /></> },
      { path: "/calendar/event/:id/edit", element: <><EventEditor clubId="c-1" /><Where /></> },
      { path: "/calendar/:day", element: <Where /> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  await screen.findByLabelText("Name");
  return router;
}
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const save = () => fireEvent.click(screen.getByRole("button", { name: /^(Add (race|event)|Save changes)$/ }));

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset();
  guard.mockReset();
  svc.loadSquads.mockResolvedValue(squads);
  svc.loadMembers.mockResolvedValue(members);
  svc.saveEvent.mockResolvedValue("e-new");
  svc.deleteEvent.mockResolvedValue(undefined);
});

describe("a new race or event", () => {
  it("opensAsARaceOnTheDay", async () => {
    await open("/calendar/event/new?day=2026-12-14&kind=race");
    expect(screen.getByRole("heading", { level: 1, name: "New race or event" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Race" })).toHaveAttribute("aria-checked", "true");
    expect(field("First day").value).toBe("2026-12-14");
    expect(screen.getByRole("checkbox", { name: "Ask who can race" })).toBeChecked();
    expect(screen.queryByRole("button", { name: /Delete/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Other event" }));
    expect(screen.getByRole("checkbox", { name: "Ask who can come" })).toBeChecked();
    expect(field("Name").placeholder).toBe("Club dinner");
  });

  it("anEmptyNameStopsSaveButShowsNoError", async () => {
    await open("/calendar/event/new?day=2026-12-14");
    expect(screen.getByRole("button", { name: /^Add (race|event)$/ })).toBeDisabled();
    expect(screen.queryByText("Give it a name.")).not.toBeInTheDocument();
  });

  it("multiDayShowsLastDay", async () => {
    await open("/calendar/event/new?day=2026-12-14");
    expect(screen.queryByLabelText("Last day")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "More than one day" }));
    expect(field("Last day").value).toBe("2026-12-14");
    expect(field("Last day").min).toBe("2026-12-14");
    fireEvent.change(field("Name"), { target: { value: "Regatta" } });
    fireEvent.change(field("Last day"), { target: { value: "2026-12-13" } });
    expect(screen.getByText("The last day can’t be before the first.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Add (race|event)$/ })).toBeDisabled();
    fireEvent.change(field("Last day"), { target: { value: "2026-12-16" } });
    save();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-14"));
    expect(svc.saveEvent.mock.calls[0][2]).toMatchObject({ firstDay: at(2026, 12, 14), lastDay: at(2026, 12, 16) });
  });

  it("squadsOrWholeClub", async () => {
    await open("/calendar/event/new?day=2026-12-14");
    expect(screen.getByRole("button", { name: "Whole club" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Notifies 4 rowers (whole club) · Mon 14 Dec")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Senior men" }));
    expect(screen.getByRole("button", { name: "Whole club" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Notifies 2 rowers (Senior men) · Mon 14 Dec")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Novice women" }));
    expect(screen.getByText("Notifies 3 rowers (Senior men, Novice women) · Mon 14 Dec")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Whole club" }));
    expect(screen.getByText("Notifies 4 rowers (whole club) · Mon 14 Dec")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Senior men" }));
    fireEvent.change(field("Name"), { target: { value: "Club dinner" } });
    save();
    await waitFor(() => expect(svc.saveEvent).toHaveBeenCalled());
    const [client, id, draft] = svc.saveEvent.mock.calls[0];
    expect([client, id]).toEqual([{ tag: "client" }, null]);
    expect(draft).toMatchObject({ kind: "race", name: "Club dinner", squadIds: ["s-1"], asksAvailability: true, lastDay: at(2026, 12, 14) });
  });

  it("aDatabaseErrorShowsAsItComesAndKeepsTheForm", async () => {
    svc.saveEvent.mockRejectedValue(new Error("Not a coach."));
    await open("/calendar/event/new?day=2026-12-14");
    fireEvent.change(field("Name"), { target: { value: "Dinner" } });
    save();
    expect(await screen.findByText("Couldn’t save it. Not a coach.")).toBeInTheDocument();
    expect(field("Name").value).toBe("Dinner");
  });

  it("guardWarnsOnlyWhileEditedAndNotAfterSaving", async () => {
    await open("/calendar/event/new?day=2026-12-14");
    expect(guard).toHaveBeenLastCalledWith(false);
    fireEvent.change(field("Name"), { target: { value: "Dinner" } });
    expect(guard).toHaveBeenLastCalledWith(true);
    save();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-14"));
    expect(guard).toHaveBeenLastCalledWith(false);
  });
});

describe("an existing race", () => {
  beforeEach(() => {
    svc.loadEvent.mockResolvedValue(stored);
  });

  it("opensFilledInAndMovesTheCalendarToItsDay", async () => {
    const router = await open("/calendar/event/e-1/edit");
    expect(screen.getByRole("heading", { level: 1, name: "Edit race" })).toBeInTheDocument();
    expect(field("Name").value).toBe("Norwich Head");
    expect(field("First day").value).toBe("2026-12-19");
    expect(screen.getByRole("checkbox", { name: "More than one day" })).toBeChecked();
    expect(field("Last day").value).toBe("2026-12-20");
    expect(screen.getByRole("button", { name: "Novice women" })).toHaveAttribute("aria-pressed", "true");
    expect((screen.getByLabelText("Note") as HTMLTextAreaElement).value).toBe("Boats leave at 07:30.");
    expect(screen.queryByText(/are told\.$/)).not.toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toBe("?day=2026-12-19"));
  });

  it("deleteAsksFirst", async () => {
    await open("/calendar/event/e-1/edit?day=2026-12-19");
    fireEvent.click(screen.getByRole("button", { name: "Delete race" }));
    expect(screen.getByRole("dialog", { name: "Delete Norwich Head?" })).toBeInTheDocument();
    expect(screen.getByText("It comes off everyone’s calendar, with every answer to it.")).toBeInTheDocument();
    expect(svc.deleteEvent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(svc.deleteEvent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete race" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-19"));
    expect(svc.deleteEvent).toHaveBeenCalledWith({ tag: "client" }, "e-1");
  });

  it("aFailedDeleteShowsTheDatabaseMessage", async () => {
    svc.deleteEvent.mockRejectedValue(new Error("Nope."));
    await open("/calendar/event/e-1/edit?day=2026-12-19");
    fireEvent.click(screen.getByRole("button", { name: "Delete race" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Couldn’t delete it. Nope.")).toBeInTheDocument();
  });

  it("aFailedLoadOfAnExistingEventOffersTryAgain", async () => {
    svc.loadEvent.mockRejectedValueOnce(new Error("offline"));
    const router = createMemoryRouter([{ path: "/calendar/event/:id/edit", element: <EventEditor clubId="c-1" /> }], { initialEntries: ["/calendar/event/e-1/edit?day=2026-12-19"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Couldn’t load this. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Name")).toBeInTheDocument();
    expect(screen.queryByText(/Couldn’t load this/)).not.toBeInTheDocument();
  });

  it("aFailedReadOfSquadsOnANewOneOffersTryAgainAndKeepsWhatWasTyped", async () => {
    svc.loadSquads.mockRejectedValueOnce(new Error("offline"));
    await open("/calendar/event/new?day=2026-12-14&kind=race");
    expect(await screen.findByText("Couldn’t load this. offline")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Head of the River" } });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByText(/Couldn’t load this/)).not.toBeInTheDocument());
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Head of the River");
  });

  it("aLoadErrorIsNotShownAsABlankForm", async () => {
    svc.loadEvent.mockRejectedValue(new Error("Row not found."));
    const router = createMemoryRouter([{ path: "/calendar/event/:id/edit", element: <EventEditor clubId="c-1" /> }], { initialEntries: ["/calendar/event/e-1/edit?day=2026-12-19"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Couldn’t load this. Row not found.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });
});
