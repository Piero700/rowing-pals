import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClubMember, RegisterMark } from "../rules/calendarTypes";
import { at, practice } from "../rules/testFixtures";
import type { RegisterData } from "./calendarTypes";
import { RegisterTab } from "./RegisterTab";

let wide = true;
vi.mock("../shell/useWide", () => ({ useWide: () => wide }));
vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const guard = vi.hoisted(() => vi.fn());
vi.mock("../shared/useUnsavedGuard", async (importActual) => {
  const actual = await importActual<typeof import("../shared/useUnsavedGuard")>();
  return { ...actual, useUnsavedGuard: (dirty: boolean) => { guard(dirty); actual.useUnsavedGuard(dirty); } };
});
const svc = vi.hoisted(() => ({ loadRegister: vi.fn(), setMarks: vi.fn() }));
vi.mock("./calendarService", async (importActual) => ({ ...(await importActual<typeof import("./calendarService")>()), ...svc }));

const member = (id: string, displayName: string): ClubMember => ({ id, displayName, side: null, gender: null, category: null });
const tom = member("u-tom", "Tom Ashworth");
const ben = member("u-ben", "Ben Carter");
const leo = member("u-leo", "Leo Park");
const nina = member("u-nina", "Nina Rao");
const me = "u-coach";

const p = practice(at(2026, 12, 9, 17, 30), { title: "Erg", place: "Erg room", squadIds: [] });
const response = (m: ClubMember, answer: "going" | "cant" | null, o: { reason?: string; checkedInAt?: Date } = {}) =>
  ({ practiceId: p.id, userId: m.id, answer, reason: o.reason ?? null, checkedInAt: o.checkedInAt ?? null });

function data(o: Partial<RegisterData> = {}): RegisterData {
  return {
    practice: p, viewerId: me, members: [tom, ben, leo, nina], squads: [], posted: new Set(), setterNames: {}, log: [], marks: [],
    responses: [
      response(tom, "going", { checkedInAt: at(2026, 12, 9, 17, 22) }), // checked in: Present
      response(ben, "cant", { reason: "Exam tomorrow" }), // Excused
      response(leo, "going"), // Absent
    ], // nina: no reply, no mark
    ...o,
  };
}

async function open(d: RegisterData = data()) {
  svc.loadRegister.mockResolvedValue(d);
  const router = createMemoryRouter(
    [{ path: "/session/:id", element: <RegisterTab practiceId={p.id} /> }],
    { initialEntries: [`/session/${p.id}`] },
  );
  render(<RouterProvider router={router} />);
  await screen.findByRole("button", { name: "Save register" });
  return router;
}
const group = (name: string) => screen.getByRole("radiogroup", { name: `${name}'s mark` });
const pick = (name: string, mark: string) => fireEvent.click(within(group(name)).getByRole("radio", { name: mark }));
const checked = (name: string) =>
  within(group(name)).queryAllByRole("radio").filter((r) => r.getAttribute("aria-checked") === "true").map((r) => r.textContent);
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save register" }));
const count = (mark: string) => screen.getByLabelText(new RegExp(`^\\d+ ${mark}$`)).textContent?.match(/^\d+/)?.[0];

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset();
  guard.mockReset();
  svc.setMarks.mockResolvedValue(undefined);
  wide = true;
});

describe("the register", () => {
  it("fourMarks", async () => {
    await open();
    for (const m of [tom, ben, leo, nina]) {
      expect(within(group(m.displayName)).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Present", "Late", "Absent", "Excused"]);
    }
    expect(screen.getByText("Whole club · 4")).toBeInTheDocument();
  });

  it("startingMarks", async () => {
    await open();
    expect(checked("Tom Ashworth")).toEqual(["Present"]);
    expect(checked("Ben Carter")).toEqual(["Excused"]);
    expect(checked("Leo Park")).toEqual(["Absent"]);
    expect(checked("Nina Rao")).toEqual([]);
    expect(screen.getByText("Said available · checked in 17:22")).toBeInTheDocument();
    expect(screen.getByText("Can’t make it · “Exam tomorrow”")).toBeInTheDocument();
    expect(screen.getByText("No reply")).toBeInTheDocument();
  });

  it("savedMarkBeatsTheStartingOne", async () => {
    await open(data({ marks: [{ practiceId: p.id, userId: leo.id, mark: "late", setBy: me, setAt: at(2026, 12, 9, 18) }] }));
    expect(checked("Leo Park")).toEqual(["Late"]);
  });

  it("suggestedChip", async () => {
    await open(data({ posted: new Set([nina.id, tom.id]) }));
    // Nina posted that day with no reply: Present, Suggested. Tom checked in, so no chip.
    expect(checked("Nina Rao")).toEqual(["Present"]);
    expect(screen.getAllByText("Suggested")).toHaveLength(1);
    expect(screen.getByText("No reply · posted on the erg today")).toBeInTheDocument();
    pick("Nina Rao", "Late");
    expect(screen.queryByText("Suggested")).not.toBeInTheDocument();
  });

  it("countsUpdate", async () => {
    await open();
    expect([count("present"), count("late"), count("absent"), count("excused")]).toEqual(["1", "0", "1", "1"]);
    pick("Leo Park", "Late");
    pick("Nina Rao", "Present");
    expect([count("present"), count("late"), count("absent"), count("excused")]).toEqual(["2", "1", "0", "1"]);
  });

  it("lastChangeLine", async () => {
    const entry = (mark: RegisterMark, by: string, h: number, min: number) =>
      ({ practiceId: p.id, userId: leo.id, mark, setBy: by, setAt: at(2026, 12, 9, h, min) });
    await open(data({
      log: [entry("absent", me, 6, 0), entry("present", "u-sam", 7, 12)],
      marks: [entry("present", "u-sam", 7, 12)],
      setterNames: { "u-sam": "Sam" },
    }));
    expect(screen.getByText("Sam changed Absent → Present at 07:12")).toBeInTheDocument();
  });

  it("lastChangeLineByTheViewerSaysYou", async () => {
    await open(data({ log: [
      { practiceId: p.id, userId: leo.id, mark: "present", setBy: "u-sam", setAt: at(2026, 12, 9, 7, 0) },
      { practiceId: p.id, userId: leo.id, mark: "late", setBy: me, setAt: at(2026, 12, 9, 17, 45) },
    ] }));
    expect(screen.getByText("You changed Present → Late at 17:45")).toBeInTheDocument();
  });
});

describe("saving", () => {
  it("saveSendsChanges", async () => {
    // Tom's saved mark is Present and he is left alone; every other row starts from its answer and differs from saved.
    await open(data({
      posted: new Set([nina.id]),
      marks: [{ practiceId: p.id, userId: tom.id, mark: "present", setBy: me, setAt: at(2026, 12, 9, 17, 25) }],
    }));
    pick("Leo Park", "Late");
    save();
    await waitFor(() => expect(svc.setMarks).toHaveBeenCalled());
    expect(svc.setMarks).toHaveBeenCalledWith({ tag: "client" }, p.id, { [ben.id]: "excused", [leo.id]: "late", [nina.id]: "present" });
    // It stays open, saved, and a change made here says so.
    expect(await screen.findByText("Register saved ✓")).toBeInTheDocument();
    expect(guard).toHaveBeenLastCalledWith(false);
    expect(screen.queryByText("Suggested")).not.toBeInTheDocument();
  });

  it("aSecondSaveSendsOnlyWhatChangedSince", async () => {
    await open();
    pick("Nina Rao", "Present");
    save();
    await screen.findByText("Register saved ✓");
    pick("Nina Rao", "Late");
    expect(screen.queryByText("Register saved ✓")).not.toBeInTheDocument();
    save();
    await waitFor(() => expect(svc.setMarks).toHaveBeenCalledTimes(2));
    expect(svc.setMarks).toHaveBeenLastCalledWith({ tag: "client" }, p.id, { [nina.id]: "late" });
    expect(await screen.findByText(/You changed Present → Late at/)).toBeInTheDocument();
  });

  it("suggestedRowLeftAloneIsStillSaved", async () => {
    await open(data({ responses: [], members: [nina], posted: new Set([nina.id]) }));
    save();
    await waitFor(() => expect(svc.setMarks).toHaveBeenCalledWith({ tag: "client" }, p.id, { [nina.id]: "present" }));
  });

  it("nothingToSendSendsNothing", async () => {
    await open(data({ responses: [], members: [nina] }));
    save();
    await screen.findByText("Register saved ✓");
    expect(svc.setMarks).not.toHaveBeenCalled();
  });

  it("saveShowsTheDatabaseMessageAndKeepsTheMarks", async () => {
    svc.setMarks.mockRejectedValue(new Error("Only coaches can mark the register."));
    await open();
    pick("Nina Rao", "Absent");
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save the register. Only coaches can mark the register.");
    expect(checked("Nina Rao")).toEqual(["Absent"]);
    expect(screen.queryByText("Register saved ✓")).not.toBeInTheDocument();
  });

  it("loadErrorShowsTheDatabaseMessage", async () => {
    svc.loadRegister.mockRejectedValue(new Error("permission denied"));
    const router = createMemoryRouter([{ path: "/", element: <RegisterTab practiceId="x" /> }], { initialEntries: ["/"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load the register. permission denied");
  });

  it("saveBarFixed", async () => {
    await open();
    const bar = screen.getByRole("button", { name: "Save register" }).closest(".reg-savebar");
    expect(bar).not.toBeNull();
    // The bar sits after the rows, outside the list, so scrolling the rows never moves it.
    expect(bar?.closest("ul")).toBeNull();
  });

  it("registerGuardsUnsaved", async () => {
    await open();
    expect(guard).toHaveBeenLastCalledWith(false);
    pick("Nina Rao", "Present");
    expect(guard).toHaveBeenLastCalledWith(true);
  });
});

describe("layout", () => {
  it("twoColumnsInLandscape", async () => {
    await open();
    expect(document.querySelector(".reg-rows")).toHaveClass("reg-rows-wide");
  });

  it("oneColumnWhenNarrow", async () => {
    wide = false;
    await open();
    expect(document.querySelector(".reg-rows")).not.toHaveClass("reg-rows-wide");
  });

  it("emptyRegister", async () => {
    await open(data({ members: [], responses: [] }));
    expect(screen.getByText("Nobody is in the squads this session is for.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save register" })).toBeDisabled();
  });

  it("squadsNamed", async () => {
    const sq = { id: "s-1", name: "Senior men", memberIds: [] };
    await open(data({ practice: { ...p, squadIds: ["s-1"] }, squads: [sq, { id: "s-2", name: "Novice", memberIds: [] }] }));
    expect(screen.getByText("Senior men · 4")).toBeInTheDocument();
  });
});
