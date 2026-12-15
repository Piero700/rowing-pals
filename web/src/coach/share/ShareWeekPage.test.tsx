import { fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShareWeekPage } from "./ShareWeekPage";

vi.mock("../calendar/v2/CalendarPageV2", () => ({ CalendarPageV2: () => <p>The calendar</p> }));
vi.mock("./ShareWeekDialog", () => ({ ShareWeekDialog: ({ onClose }: { onClose: () => void }) => <div role="dialog" aria-label="Share week"><button onClick={onClose}>Close</button></div> }));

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

  it("closingGoesBackToThePageItWasOpenedFrom", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<Link to="/calendar/share">Open</Link>} />
          <Route path="/calendar" element={<p>Calendar page</p>} />
          <Route path="/calendar/share" element={<ShareWeekPage clubId="c-1" clubName="Club" />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Open" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(await screen.findByRole("link", { name: "Open" })).toBeInTheDocument();
  });
});
