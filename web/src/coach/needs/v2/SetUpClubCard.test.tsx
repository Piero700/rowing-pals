import type { SupabaseClient } from "@supabase/supabase-js";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { SetUpClubCard } from "./SetUpClubCard";

const { loadTerms, loadWeekStart } = vi.hoisted(() => ({ loadTerms: vi.fn(), loadWeekStart: vi.fn() }));
vi.mock("../../calendar/calendarService", () => ({ loadTerms, loadWeekStart }));
const open = async (hasSquads: boolean) => {
  render(<MemoryRouter><SetUpClubCard clubId="c-1" hasSquads={hasSquads} client={{} as SupabaseClient} /></MemoryRouter>);
  await act(async () => {});
};
beforeEach(() => {
  loadTerms.mockReset().mockResolvedValue([]);
  loadWeekStart.mockReset().mockResolvedValue("monday");
});

it("aNewClubSeesWhatIsLeft", async () => {
  await open(false);
  expect(screen.getByRole("region", { name: "Set up your club" })).toHaveTextContent("Monday");
  expect(screen.getByRole("link", { name: "Add squads" })).toHaveAttribute("href", "/club#squads");
  expect(screen.getByRole("link", { name: "Add dates" })).toHaveAttribute("href", "/club#season");
});

it("itGoesOnceThereAreTermsAndSquads", async () => {
  loadTerms.mockResolvedValue([{ id: "t" }]);
  await open(true);
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
});

it("itStaysAwayWhenItCantRead", async () => {
  loadTerms.mockRejectedValue(new Error("no"));
  await open(false);
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
});
