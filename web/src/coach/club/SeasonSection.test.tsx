import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClubTerm } from "../rules/calendarTypes";
import { SeasonSection } from "./SeasonSection";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const guard = vi.hoisted(() => vi.fn());
vi.mock("../shared/useUnsavedGuard", async (importActual) => {
  const actual = await importActual<typeof import("../shared/useUnsavedGuard")>();
  return { ...actual, useUnsavedGuard: (dirty: boolean) => { guard(dirty); actual.useUnsavedGuard(dirty); } };
});
const svc = vi.hoisted(() => ({ loadTerms: vi.fn(), saveTerm: vi.fn(), deleteTerm: vi.fn(), setWeekStart: vi.fn(), loadWeekStart: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...svc }));

const autumn: ClubTerm = { id: "t-1", name: "Autumn", startsOn: "2026-09-29", endsOn: "2026-12-05" };

beforeEach(() => {
  vi.clearAllMocks();
  svc.loadTerms.mockResolvedValue([autumn]);
  svc.loadWeekStart.mockResolvedValue("monday");
  svc.saveTerm.mockResolvedValue("t-new");
  svc.deleteTerm.mockResolvedValue(undefined);
  svc.setWeekStart.mockResolvedValue(undefined);
});

async function open() {
  const router = createMemoryRouter([{ path: "/club", element: <SeasonSection clubId="c-1" clubName="Riverside BC" /> }], { initialEntries: ["/club"] });
  render(<RouterProvider router={router} />);
  await screen.findByDisplayValue("Autumn");
}

describe("SeasonSection", () => {
  it("addTermCallsSaveTerm", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Add a term" }));
    // A new term starts the day after the last one ends and runs ten weeks.
    const first = screen.getAllByLabelText("First day")[1];
    const last = screen.getAllByLabelText("Last day")[1];
    expect(first).toHaveValue("2026-12-06");
    expect(last).toHaveValue("2027-02-14");
    // Nothing to save until it has a name.
    expect(screen.getByRole("alert")).toHaveTextContent("Give every term a name.");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(screen.getAllByLabelText("Term")[1], { target: { value: "  Spring " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.saveTerm).toHaveBeenCalledTimes(1));
    // The unchanged Autumn isn't sent again.
    const [, id, name, startsOn, endsOn] = svc.saveTerm.mock.calls[0];
    expect([id, name, startsOn, endsOn]).toEqual([null, "  Spring ", new Date(2026, 11, 6), new Date(2027, 1, 14)]);
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
  });

  it("changingAndDeletingATermSavesOnlyThose", async () => {
    svc.loadTerms.mockResolvedValue([autumn, { id: "t-2", name: "Spring", startsOn: "2027-01-12", endsOn: "2027-03-20" }]);
    const router = createMemoryRouter([{ path: "/club", element: <SeasonSection clubId="c-1" /> }], { initialEntries: ["/club"] });
    render(<RouterProvider router={router} />);
    await screen.findByDisplayValue("Autumn");
    fireEvent.change(screen.getAllByLabelText("Last day")[0], { target: { value: "2026-12-12" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete term Spring" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.deleteTerm).toHaveBeenCalledWith(expect.anything(), "t-2"));
    expect(svc.saveTerm).toHaveBeenCalledTimes(1);
    expect(svc.saveTerm.mock.calls[0].slice(1)).toEqual(["t-1", "Autumn", new Date(2026, 8, 29), new Date(2026, 11, 12)]);
  });

  it("endBeforeStartStopsSave", async () => {
    await open();
    fireEvent.change(screen.getByLabelText("Last day"), { target: { value: "2026-09-01" } });
    expect(screen.getByRole("alert")).toHaveTextContent("A term has to end on or after its first day.");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("saveShowsDatabaseError", async () => {
    svc.saveTerm.mockRejectedValue(new Error("Terms can't overlap."));
    await open();
    fireEvent.change(screen.getByLabelText("Term"), { target: { value: "Autumn 2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save the terms. Terms can't overlap.");
    expect(screen.getByDisplayValue("Autumn 2")).toBeInTheDocument();
  });

  it("weekStartsOnCallsSetWeekStart", async () => {
    await open();
    expect(screen.getByText("For all of Riverside BC: calendars, availability and weekly totals.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("radio", { name: "Monday" })).toHaveAttribute("aria-checked", "true"));
    fireEvent.click(screen.getByRole("radio", { name: "Sunday" }));
    await waitFor(() => expect(svc.setWeekStart).toHaveBeenCalledWith(expect.anything(), "sunday"));
    expect(screen.getByRole("radio", { name: "Sunday" })).toHaveAttribute("aria-checked", "true");
  });

  it("weekStartFailureRevertsAndShowsMessage", async () => {
    svc.setWeekStart.mockRejectedValue(new Error("Only coaches can do that."));
    await open();
    await waitFor(() => expect(screen.getByRole("radio", { name: "Monday" })).toHaveAttribute("aria-checked", "true"));
    fireEvent.click(screen.getByRole("radio", { name: "Sunday" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t change the week start. Only coaches can do that.");
    expect(screen.getByRole("radio", { name: "Monday" })).toHaveAttribute("aria-checked", "true");
  });

  it("weekStartLoadFailureShowsMessageAndKeepsControlDisabled", async () => {
    svc.loadWeekStart.mockRejectedValueOnce(new Error("permission denied"));
    await open();
    expect(await screen.findByText("Couldn’t load the week start. permission denied")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Monday" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Sunday" })).toBeDisabled();
    svc.loadWeekStart.mockResolvedValue("sunday");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "Sunday" })).toHaveAttribute("aria-checked", "true"));
  });

  it("weekStartTapsAreIgnoredWhileSaving", async () => {
    let finish: () => void = () => {};
    svc.setWeekStart.mockReturnValue(new Promise<void>((r) => { finish = r; }));
    await open();
    await waitFor(() => expect(screen.getByRole("radio", { name: "Monday" })).toHaveAttribute("aria-checked", "true"));
    fireEvent.click(screen.getByRole("radio", { name: "Sunday" }));
    expect(screen.getByRole("radio", { name: "Monday" })).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: "Monday" }));
    expect(svc.setWeekStart).toHaveBeenCalledTimes(1);
    finish();
    await waitFor(() => expect(screen.getByRole("radio", { name: "Monday" })).not.toBeDisabled());
  });

  it("termsLoadFailureOffersTryAgain", async () => {
    svc.loadTerms.mockRejectedValueOnce(new Error("offline"));
    const router = createMemoryRouter([{ path: "/club", element: <SeasonSection clubId="c-1" /> }], { initialEntries: ["/club"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Couldn’t load the terms. offline")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Try again" })[0]);
    await screen.findByDisplayValue("Autumn");
  });

  it("partialFailureKeepsSavedTermsAndSecondSaveDoesNotRepeatThem", async () => {
    svc.loadTerms.mockResolvedValue([]);
    svc.saveTerm.mockResolvedValueOnce("t-a").mockRejectedValueOnce(new Error("Terms can't overlap.")).mockResolvedValueOnce("t-b");
    const router = createMemoryRouter([{ path: "/club", element: <SeasonSection clubId="c-1" /> }], { initialEntries: ["/club"] });
    render(<RouterProvider router={router} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Add a term" })).not.toBeDisabled());
    fireEvent.click(screen.getByRole("button", { name: "Add a term" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a term" }));
    fireEvent.change(screen.getAllByLabelText("Term")[0], { target: { value: "One" } });
    fireEvent.change(screen.getAllByLabelText("Term")[1], { target: { value: "Two" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save the terms. Terms can't overlap.");
    expect(svc.saveTerm).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    expect(svc.saveTerm).toHaveBeenCalledTimes(3);
    // The third call is Two again, not One; One is now an existing term.
    expect(svc.saveTerm.mock.calls[2][1]).toBeNull();
    expect(svc.saveTerm.mock.calls[2][2]).toBe("Two");
  });

  it("inputsAndSaveAreDisabledWhileSaving", async () => {
    let finish: (id: string) => void = () => {};
    svc.saveTerm.mockReturnValue(new Promise<string>((r) => { finish = r; }));
    await open();
    fireEvent.change(screen.getByLabelText("Term"), { target: { value: "Autumn 2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByLabelText("Term")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add a term" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    finish("t-1");
    await screen.findByText("Saved.");
    expect(screen.getByLabelText("Term")).not.toBeDisabled();
  });

  it("guardWarnsOnlyWhenDirty", async () => {
    await open();
    expect(guard).toHaveBeenLastCalledWith(false);
    fireEvent.change(screen.getByLabelText("Term"), { target: { value: "Autumn 2" } });
    expect(guard).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    expect(guard).toHaveBeenLastCalledWith(false);
  });
});
