import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect } from "react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EventPage } from "./EventPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ loadEvent: vi.fn(), loadEventAnswers: vi.fn(), loadMembers: vi.fn(), loadSquads: vi.fn() }));
vi.mock("./calendarService", async (importActual) => ({ ...(await importActual<typeof import("./calendarService")>()), ...svc }));

// The boats have their own tests; here the section says what it was opened for.
vi.mock("../boats/WaterSessionPage", () => ({
  WaterSessionPage: ({ place, seed, onLoaded }: { place: string; seed: object; onLoaded: () => void }) => {
    useEffect(() => onLoaded(), []);
    return <div data-testid="boats">{JSON.stringify({ place, seed })}</div>;
  },
}));

vi.mock("../boats/CrewBoatPage", () => ({ CrewBoatPage: (p: { mode: object; back: string }) => <div data-testid="crewing">{JSON.stringify([p.mode, p.back])}</div> }));

const race = {
  id: "e-1", clubId: "c-1", kind: "race" as const, name: "Norwich Head", firstDay: "2026-12-19", lastDay: "2026-12-19",
  place: "River Wensum", note: "Boats leave at 07:30.", asksAvailability: true, squadIds: [],
};
const person = (id: string, side: "stroke" | "bow" | null = null) => ({ id, displayName: `Rower ${id}`, side, gender: null, category: null });

async function open(path = "/calendar/event/e-1?day=2026-12-19") {
  const router = createMemoryRouter([{ path: "/calendar/event/:id", element: <EventPage clubId="c-1" /> }], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  await screen.findByText("Norwich Head");
  return router;
}
const card = (title: string) => screen.getByRole("heading", { name: new RegExp(`^${title}`) }).closest("section")!;

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset();
  svc.loadEvent.mockResolvedValue(race);
  svc.loadSquads.mockResolvedValue([]);
  svc.loadMembers.mockResolvedValue([person("a", "stroke"), person("b"), person("c"), person("d")]);
  svc.loadEventAnswers.mockResolvedValue({
    audience: new Set(["a", "b", "c"]),
    responses: [
      { eventId: "e-1", userId: "a", canCome: true, reason: null },
      { eventId: "e-1", userId: "b", canCome: false, reason: "Exam" },
    ],
  });
});

describe("the event page", () => {
  it("eventPageLists", async () => {
    await open();
    expect(screen.getByText("Sat 19 Dec · River Wensum · Whole club")).toBeInTheDocument();
    expect(screen.getByText("Boats leave at 07:30.")).toBeInTheDocument();
    expect(screen.getByText("can race").previousSibling).toHaveTextContent("1");
    expect(screen.getByText("no answer").previousSibling).toHaveTextContent("1");
    expect(within(card("Can race")).getByText("Rower a")).toBeInTheDocument();
    expect(within(card("Can race")).getByText("Stroke side")).toBeInTheDocument();
    expect(within(card("Can’t race")).getByText("Rower b")).toBeInTheDocument();
    expect(within(card("Can’t race")).getByText("“Exam”")).toBeInTheDocument();
    expect(within(card("No answer yet")).getByText("Rower c")).toBeInTheDocument();
    expect(screen.queryByText("Rower d")).not.toBeInTheDocument();
    expect(within(card("Can race")).getByRole("link", { name: /Rower a/ })).toHaveAttribute("href", "/rowers/a");
  });

  it("aRaceHasItsBoatsOnItsPage", async () => {
    const into = vi.fn();
    Element.prototype.scrollIntoView = into;
    await open("/calendar/event/e-1#boats");
    expect(screen.getByTestId("boats")).toHaveTextContent('{"place":"race","seed":{"day":null,"practiceId":null,"eventId":"e-1"}}');
    expect(into).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Edit race" })).toHaveAttribute("href", "/calendar/event/e-1/edit?day=2026-12-19");
  });

  it("aBoatOpensOnTheRacesPage", async () => {
    const router = await open("/calendar/event/e-1?outing=ws-1&boat=b1");
    expect(screen.getByTestId("crewing")).toHaveTextContent('[{"kind":"session","sessionId":"ws-1","boatId":"b1"},"/calendar/event/e-1#boats"]');
    expect(screen.queryByTestId("boats")).not.toBeInTheDocument();
    expect(screen.queryByText("No answer yet")).not.toBeInTheDocument();
    // Moving the calendar to the race keeps the boat open.
    await waitFor(() => expect(router.state.location.search).toBe("?outing=ws-1&boat=b1&day=2026-12-19"));
  });

  it("anEventHasNoBoatsAndSaysWhenItAsksNobody", async () => {
    svc.loadEvent.mockResolvedValue({ ...race, kind: "event", asksAvailability: false });
    await open();
    expect(screen.queryByTestId("boats")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit event" })).toBeInTheDocument();
    expect(screen.getByText("Rowers aren’t asked who can come to this one. Turn on “Ask who can come” in Edit to ask them.")).toBeInTheDocument();
    expect(screen.queryByText("No answer yet")).not.toBeInTheDocument();
  });

  it("namesTheSquadsAndShowsNobodyForAnEmptyList", async () => {
    svc.loadEvent.mockResolvedValue({ ...race, squadIds: ["s-2", "s-1"], lastDay: "2026-12-20" });
    svc.loadSquads.mockResolvedValue([{ id: "s-1", name: "Senior men", memberIds: [] }, { id: "s-2", name: "Novice women", memberIds: [] }]);
    svc.loadEventAnswers.mockResolvedValue({ audience: new Set(), responses: [] });
    await open();
    expect(screen.getByText("Sat 19 Dec – Sun 20 Dec · River Wensum · Senior men, Novice women")).toBeInTheDocument();
    expect(within(card("Can race")).getByText("Nobody.")).toBeInTheDocument();
  });

  it("pastEightShowsAndNMore", async () => {
    const many = Array.from({ length: 10 }, (_, i) => person(`r${i}`));
    svc.loadMembers.mockResolvedValue(many);
    svc.loadEventAnswers.mockResolvedValue({ audience: new Set(many.map((m) => m.id)), responses: [] });
    await open();
    const list = card("No answer yet");
    expect(within(list).getAllByRole("link")).toHaveLength(8);
    fireEvent.click(within(list).getByRole("button", { name: "and 2 more" }));
    expect(within(list).getAllByRole("link")).toHaveLength(10);
  });

  it("openedWithoutADayMovesTheCalendarToIt", async () => {
    const router = await open("/calendar/event/e-1");
    await waitFor(() => expect(router.state.location.search).toBe("?day=2026-12-19"));
  });

  it("aLoadErrorShowsTheDatabaseMessageWithTryAgain", async () => {
    svc.loadEvent.mockRejectedValueOnce(new Error("Row not found."));
    const router = createMemoryRouter([{ path: "/calendar/event/:id", element: <EventPage clubId="c-1" /> }], { initialEntries: ["/calendar/event/e-1?day=2026-12-19"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Couldn’t load this. Row not found.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Norwich Head")).toBeInTheDocument();
  });
});
