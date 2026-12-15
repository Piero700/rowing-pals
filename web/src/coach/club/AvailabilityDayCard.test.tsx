import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AvailabilityDayCard } from "./AvailabilityDayCard";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const svc = vi.hoisted(() => ({ loadAvailabilityDay: vi.fn(), setAvailabilityDay: vi.fn() }));
vi.mock("../calendar/calendarService", () => svc);

beforeEach(() => {
  svc.loadAvailabilityDay.mockReset().mockResolvedValue(5);
  svc.setAvailabilityDay.mockReset().mockResolvedValue(undefined);
});

describe("AvailabilityDayCard", () => {
  it("savesTheDayPicked", async () => {
    render(<AvailabilityDayCard clubId="c-1" />);
    const select = await screen.findByRole("combobox", { name: "Every" });
    expect(select).toHaveDisplayValue("Friday");
    fireEvent.change(select, { target: { value: "0" } });
    await waitFor(() => expect(svc.setAvailabilityDay).toHaveBeenCalledWith({}, 0));
    expect(select).toHaveDisplayValue("Off");
  });

  it("goesBackWhenTheSaveFails", async () => {
    svc.setAvailabilityDay.mockRejectedValue(new Error("Only a coach can change this."));
    render(<AvailabilityDayCard clubId="c-1" />);
    const select = await screen.findByRole("combobox", { name: "Every" });
    fireEvent.change(select, { target: { value: "7" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t change the day. Only a coach can change this.");
    expect(select).toHaveDisplayValue("Friday");
  });

  it("isNotThereBeforeTheDatabaseHasIt", async () => {
    svc.loadAvailabilityDay.mockResolvedValue(undefined);
    const { container } = render(<AvailabilityDayCard clubId="c-1" />);
    await waitFor(() => expect(svc.loadAvailabilityDay).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
