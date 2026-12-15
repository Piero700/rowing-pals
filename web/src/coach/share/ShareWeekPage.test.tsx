import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShareWeekPage } from "./ShareWeekPage";

vi.mock("../calendar/v2/CalendarPageV2", () => ({ CalendarPageV2: () => <p>The calendar</p> }));
vi.mock("./ShareWeekDialog", () => ({ ShareWeekDialog: () => <div role="dialog" aria-label="Share week" /> }));

const show = () => {
  render(<MemoryRouter><ShareWeekPage clubId="c-1" clubName="Club" /></MemoryRouter>);
};

beforeEach(() => localStorage.clear());

describe("ShareWeekPage", () => {
  it("showsTheCalendarUnderTheDialog", () => {
    show();
    expect(screen.getByText("The calendar")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Share week" })).toBeInTheDocument();
  });
});
