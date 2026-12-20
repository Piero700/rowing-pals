import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { CoachShell } from "./CoachShell";

vi.mock("./useWide", () => ({ useWide: () => true }));
vi.mock("../needs/NeedsYouContext", () => ({ NeedsYouProvider: ({ children }: { children: React.ReactNode }) => children, useNeedsDoing: () => ({ doing: null }) }));
vi.mock("../payments/usePaymentsAccess", () => ({ usePaymentsAccess: () => ({ ready: true, admin: true }) }));
vi.mock("../payments/PaymentsPage", () => ({ PaymentsPage: () => <h1>Payments</h1> }));
vi.mock("../club/v2/ClubPageV2", () => ({ ClubPageV2: () => <h1>Club</h1> }));

function open(limited: "admin" | "safety", at = "/") {
  render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Jo" clubName="Riverside BC" clubId="c-1" limited={limited} /> }], { initialEntries: [at] })} />);
}

const navNames = () => within(screen.getByRole("navigation", { name: "Coach" })).getAllByRole("link").map((l) => l.textContent?.trim());

it("anAdminWhoIsNotACoachSeesOnlyPaymentsAndClub", async () => {
  open("admin");
  expect(await screen.findByRole("heading", { name: "Payments" })).toBeInTheDocument();
  expect(navNames()).toEqual(["Payments", "Club", "Rower page", "JJo"]);
});

it("theSafetyOfficerSeesOnlyClub", async () => {
  open("safety", "/payments");
  expect(await screen.findByRole("heading", { name: "Club" })).toBeInTheDocument();
  expect(navNames()).toEqual(["Club", "Rower page", "JJo"]);
});
