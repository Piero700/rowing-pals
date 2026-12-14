import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ines, joe, nina, pat, person } from "./clubFixtures";
import { SquadsSection } from "./SquadsSection";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  loadSquads: vi.fn(), loadClubMembers: vi.fn(), createSquad: vi.fn(), renameSquad: vi.fn(), deleteSquad: vi.fn(), setSquadMembers: vi.fn(),
}));
vi.mock("./clubService", async (importActual) => ({ ...(await importActual<typeof import("./clubService")>()), ...svc }));

const ada = person("u-ada", "Ada Lovelace");
const squad = { id: "s-1", name: "Seniors", memberIds: ["u-joe", "u-ines"] };

async function open() {
  const router = createMemoryRouter([{ path: "/club", element: <SquadsSection clubId="c-1" /> }], { initialEntries: ["/club"] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("button", { name: "New squad" });
  await waitFor(() => expect(screen.getByRole("button", { name: "New squad" })).toBeEnabled());
}

beforeEach(() => {
  vi.clearAllMocks();
  svc.loadSquads.mockResolvedValue([squad]);
  // Pat doesn't row, so is never offered for a squad.
  svc.loadClubMembers.mockResolvedValue([joe, ines, nina, pat, ada]);
  svc.createSquad.mockResolvedValue("s-new");
  for (const f of [svc.renameSquad, svc.deleteSquad, svc.setSquadMembers]) f.mockResolvedValue(undefined);
});

describe("SquadsSection", () => {
  it("listsEachSquadWithHowManyAndWho", async () => {
    await open();
    expect(screen.getByText("2 rowers · Ines Okafor and Joe Fenwick")).toBeInTheDocument();
    expect(screen.getByText(/Rowers can be in more than one squad\./)).toBeInTheDocument();
  });

  it("noSquadsYetSaysSo", async () => {
    svc.loadSquads.mockResolvedValue([]);
    await open();
    expect(screen.getByText("No squads yet.")).toBeInTheDocument();
  });

  it("squadSelectAll", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "New squad" }));
    const dialog = screen.getByRole("dialog", { name: "New squad" });
    // Only rowers are offered: four of the five members.
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(4);
    expect(within(dialog).getByText("Members · 0 selected")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Select all" }));
    expect(within(dialog).getByText("Members · 4 selected")).toBeInTheDocument();
    expect(within(dialog).getAllByRole("checkbox").every((c) => (c as HTMLInputElement).checked)).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Select none" }));
    expect(within(dialog).getByText("Members · 0 selected")).toBeInTheDocument();
  });

  it("savingANewSquadCreatesItThenSetsItsMembersAndReads", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "New squad" }));
    const dialog = screen.getByRole("dialog", { name: "New squad" });
    expect(screen.getByLabelText("Name")).toHaveFocus();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "  Juniors " } });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Ada Lovelace" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.setSquadMembers).toHaveBeenCalledWith(expect.anything(), "s-new", ["u-ada"]));
    expect(svc.createSquad).toHaveBeenCalledWith(expect.anything(), "Juniors");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(svc.loadSquads).toHaveBeenCalledTimes(2);
  });

  it("editingSendsOnlyWhatChanged", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: /Seniors/ }));
    const dialog = screen.getByRole("dialog", { name: "Edit squad" });
    expect(screen.getByLabelText("Name")).toHaveValue("Seniors");
    expect(within(dialog).getByRole("checkbox", { name: "Joe Fenwick" })).toBeChecked();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "First eight" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(svc.renameSquad).toHaveBeenCalledWith(expect.anything(), "s-1", "First eight"));
    expect(svc.setSquadMembers).not.toHaveBeenCalled();
    expect(svc.createSquad).not.toHaveBeenCalled();
  });

  it("aRefusalShowsUnderTheMembersKeepsTheEditsAndASecondSaveDoesNotMakeTwoSquads", async () => {
    svc.setSquadMembers.mockRejectedValueOnce(new Error("Only coaches, the owner and co-owners can manage squads."));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "New squad" }));
    const dialog = screen.getByRole("dialog", { name: "New squad" });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Juniors" } });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Ada Lovelace" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Only coaches, the owner and co-owners can manage squads.")).toHaveAttribute("role", "alert");
    expect(screen.getByLabelText("Name")).toHaveValue("Juniors");
    expect(within(dialog).getByRole("checkbox", { name: "Ada Lovelace" })).toBeChecked();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(svc.createSquad).toHaveBeenCalledTimes(1);
    expect(svc.setSquadMembers).toHaveBeenCalledTimes(2);
  });

  it("aSecondSaveAfterAFailedMemberStepAlsoSendsAnEditedName", async () => {
    svc.setSquadMembers.mockRejectedValueOnce(new Error("offline"));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "New squad" }));
    const dialog = screen.getByRole("dialog", { name: "New squad" });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Juniors" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await within(dialog).findByText("offline");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Under 18" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(svc.renameSquad).toHaveBeenCalledWith(expect.anything(), "s-new", "Under 18");
    expect(svc.createSquad).toHaveBeenCalledTimes(1);
  });

  it("cancellingAfterAHalfMadeSquadReadsTheListAgain", async () => {
    svc.setSquadMembers.mockRejectedValueOnce(new Error("offline"));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "New squad" }));
    const dialog = screen.getByRole("dialog", { name: "New squad" });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Juniors" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await within(dialog).findByText("offline");
    expect(svc.loadSquads).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(svc.loadSquads).toHaveBeenCalledTimes(2));
  });

  it("deleteSquadKeepsRowers", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: /Seniors/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete squad" }));
    const ask = screen.getByRole("dialog", { name: "Delete Seniors?" });
    expect(within(ask).getByText("Its rowers stay in the club and in any other squads.")).toBeInTheDocument();
    expect(svc.deleteSquad).not.toHaveBeenCalled();
    fireEvent.click(within(ask).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteSquad).toHaveBeenCalledWith(expect.anything(), "s-1"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("aNewSquadHasNoDeleteSquad", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "New squad" }));
    expect(screen.queryByRole("button", { name: "Delete squad" })).toBeNull();
  });

  it("aFailedLoadSaysSoAndTryAgainReads", async () => {
    svc.loadSquads.mockRejectedValueOnce(new Error("offline"));
    const router = createMemoryRouter([{ path: "/club", element: <SquadsSection clubId="c-1" /> }], { initialEntries: ["/club"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Couldn’t load the squads. offline")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Seniors");
  });
});
