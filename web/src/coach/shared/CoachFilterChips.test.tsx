import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoachFilterBar } from "./CoachFilterBar";
import { withFilterQuery, type CoachFilter } from "./coachFilter";

const coaches = [{ id: "u-me", name: "Piero" }, { id: "u-sam", name: "Sam" }];
const squads = [{ id: "s1", name: "Seniors" }, { id: "s2", name: "Novices" }];

function show(filter: CoachFilter = { coach: "all", squad: "all" }) {
  const onChange = vi.fn();
  const view = render(
    <MemoryRouter>
      <CoachFilterBar filter={filter} onChange={onChange} coaches={coaches} squads={squads} squadCoaches={new Map([["s1", ["u-me"]]])} myId="u-me" loaded />
    </MemoryRouter>,
  );
  return { onChange, ...view };
}

afterEach(() => localStorage.clear());

describe("the Coach and Squad filter", () => {
  it("theFilterIsChips", () => {
    const { onChange, rerender } = show();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByRole("button", { name: "Coach: All" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Squad: All" }));
    const menu = screen.getByRole("menu", { name: "Squad" });
    fireEvent.click(within(menu).getByRole("menuitemradio", { name: "Seniors" }));
    expect(onChange).toHaveBeenCalledWith({ coach: "all", squad: "s1" });
    expect(screen.queryByRole("menu")).toBeNull();

    rerender(
      <MemoryRouter>
        <CoachFilterBar filter={{ coach: "all", squad: "s1" }} onChange={onChange} coaches={coaches} squads={squads} squadCoaches={new Map([["s1", ["u-me"]]])} myId="u-me" loaded />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: "Squad: Seniors" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear squad" }));
    expect(onChange).toHaveBeenLastCalledWith({ coach: "all", squad: "all" });
  });

  it("theMenuClosesOnEscapeAndOutsideClick", () => {
    show();
    const chip = screen.getByRole("button", { name: "Coach: All" });
    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(screen.getByRole("menu", { name: "Coach" }), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(chip);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("clearingAChipFocusesTheChipAndTabClosesTheMenu", () => {
    const { onChange } = show({ coach: "all", squad: "s1" });
    fireEvent.click(screen.getByRole("button", { name: "Clear squad" }));
    expect(onChange).toHaveBeenLastCalledWith({ coach: "all", squad: "all" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Squad: Seniors" }));
    fireEvent.click(screen.getByRole("button", { name: "Coach: All" }));
    fireEvent.keyDown(screen.getByRole("menu", { name: "Coach" }), { key: "Tab" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("chipsKeepFilterInAddress", () => {
    const { onChange } = show({ coach: "all", squad: "s2" });
    fireEvent.click(screen.getByRole("button", { name: "Coach: All" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Me" }));
    expect(onChange).toHaveBeenCalledWith({ coach: "me", squad: "s2" });
    fireEvent.click(screen.getByRole("button", { name: "Coach: All" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Sam" }));
    const picked = onChange.mock.lastCall?.[0] as CoachFilter;
    expect(Object.keys(picked).sort()).toEqual(["coach", "squad"]);
    expect(picked).toEqual({ coach: "u-sam", squad: "s2" });
    const search = `?coach=${picked.coach}&squad=${picked.squad}`;
    expect(withFilterQuery("/rowers", search)).toBe("/rowers?coach=u-sam&squad=s2");
  });
});
