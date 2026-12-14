import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { CoachShell } from "../shell/CoachShell";
import { useVersion } from "./VersionContext";

vi.mock("../shell/useWide", () => ({ useWide: () => true }));
vi.mock("../needs/NeedsYouContext", () => ({ NeedsYouProvider: ({ children }: { children: React.ReactNode }) => children, useNeedsYou: () => ({}) }));
// The shell picks the page by version itself, so each version's page is mocked on its own.
vi.mock("../needs/NeedsYouPage", () => ({ NeedsYouPage: () => <h1>Old page</h1> }));
vi.mock("../needs/v2/NeedsYouPageV2", () => ({ NeedsYouPageV2: () => <h1>New page</h1> }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

function open() {
  return render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" /> }], { initialEntries: ["/"] })} />);
}

it("theSwitchTurnsTheNewVersionOnAndOff", () => {
  const { container } = open();
  const shell = container.querySelector(".coach-shell");
  expect(shell).not.toHaveClass("coach-v2");
  const toggle = screen.getByRole("switch", { name: "New version" });
  expect(toggle).toHaveAttribute("aria-checked", "false");
  expect(screen.getByText("Old")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Old page" })).toBeInTheDocument();
  fireEvent.click(toggle);
  expect(shell).toHaveClass("coach-v2");
  expect(toggle).toHaveAttribute("aria-checked", "true");
  expect(screen.getByText("New")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "New page" })).toBeInTheDocument();
  fireEvent.click(toggle);
  expect(shell).not.toHaveClass("coach-v2");
});

it("useVersionReadsTheProvidedChoice", () => {
  function Probe() {
    return <span>{useVersion().version}</span>;
  }
  // Outside a provider the old version is the default.
  render(<Probe />);
  expect(screen.getByText("old")).toBeInTheDocument();
});
