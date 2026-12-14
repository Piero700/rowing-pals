import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ClubPage } from "./ClubPage";

vi.mock("./MembersSection", () => ({ MembersSection: ({ onClubGone }: { onClubGone?: () => void }) => <button type="button" onClick={onClubGone}>members stub</button> }));
vi.mock("./SquadsSection", () => ({ SquadsSection: () => <p>squads stub</p> }));
vi.mock("./SeasonSection", () => ({ SeasonSection: () => <p>season stub</p> }));

const scrollIntoView = vi.fn();
beforeEach(() => {
  scrollIntoView.mockReset();
  Element.prototype.scrollIntoView = scrollIntoView;
});

function open(path: string, onClubGone?: () => void) {
  const router = createMemoryRouter([{ path: "/club", element: <ClubPage clubId="c-1" clubName="Riverside BC" onClubGone={onClubGone} /> }], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

describe("ClubPage", () => {
  it("hasSquadsMembersAndSeasonSections", () => {
    open("/club");
    for (const name of ["Squads", "Members", "Season"]) expect(screen.getByRole("region", { name })).toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("theSquadsAddressScrollsToSquads", () => {
    open("/club#squads");
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(document.getElementById("club-squads-heading"));
  });

  it("leavingOrDeletingTheClubReachesTheShell", () => {
    const gone = vi.fn();
    open("/club", gone);
    screen.getByRole("button", { name: "members stub" }).click();
    expect(gone).toHaveBeenCalledTimes(1);
  });
});
