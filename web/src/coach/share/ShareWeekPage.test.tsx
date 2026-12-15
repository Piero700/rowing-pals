import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VersionProvider } from "../version/VersionContext";
import { ShareWeekPage } from "./ShareWeekPage";

vi.mock("../calendar/CalendarPage", () => ({ CalendarPage: () => <p>Old calendar</p> }));
vi.mock("../calendar/v2/CalendarPageV2", () => ({ CalendarPageV2: () => <p>New calendar</p> }));
vi.mock("./ShareWeekDialog", () => ({ ShareWeekDialog: () => <div role="dialog" aria-label="Share week" /> }));

const show = (version: "old" | "new") => {
  localStorage.setItem("rp.coach.version", version);
  render(<VersionProvider><MemoryRouter><ShareWeekPage clubId="c-1" clubName="Club" /></MemoryRouter></VersionProvider>);
};

beforeEach(() => localStorage.clear());

describe("ShareWeekPage", () => {
  it("theNewVersionShowsTheNewCalendarUnderTheDialog", () => {
    show("new");
    expect(screen.getByText("New calendar")).toBeInTheDocument();
    expect(screen.queryByText("Old calendar")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Share week" })).toBeInTheDocument();
  });

  it("theOldVersionKeepsTheOldCalendarUnderTheDialog", () => {
    show("old");
    expect(screen.getByText("Old calendar")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Share week" })).toBeInTheDocument();
  });
});
