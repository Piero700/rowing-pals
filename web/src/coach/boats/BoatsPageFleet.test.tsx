import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at, water } from "../rules/testFixtures";
import { fleetData, item, report, use } from "../fleet/fleetFixtures";
import { BoatsPage } from "./BoatsPage";
import { boat, member } from "./boatFixtures";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ sessionsFrom: vi.fn(), savedBoats: vi.fn(), boatsOfSessions: vi.fn(), availabilityOf: vi.fn() }));
vi.mock("./boatService", async (importActual) => ({ ...(await importActual<typeof import("./boatService")>()), ...svc }));
const cal = vi.hoisted(() => ({ loadMembers: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));
const fleet = vi.hoisted(() => ({ loadFleet: vi.fn(), resolveDamage: vi.fn(), saveFleetItem: vi.fn(), deleteFleetItem: vi.fn(), damagePhotoUrl: vi.fn() }));
vi.mock("../fleet/fleetService", async (importActual) => ({ ...(await importActual<typeof import("../fleet/fleetService")>()), ...fleet }));
const shell = vi.hoisted(() => ({ wide: true }));
vi.mock("../shell/useWide", () => ({ useWide: () => shell.wide }));
vi.mock("./CrewBoatPage", () => ({ CrewBoatPage: () => <div data-testid="crew" /> }));

const NOW = at(2026, 12, 17, 9);
const wensum = item("w", "Wensum", { condition: "attention" });
const chet = item("c", "Chet", { boatType: "4x", make: "Filippi", condition: "out", position: 2 });
const yare = item("y", "Yare", { position: 1 });
const oars = item("o", "Sculls · white", { kind: "oars", boatType: "4 pairs", make: "Croker", crewWeight: null, condition: "attention", conditionNote: "1 blade cracked" });
const outing = water(at(2026, 12, 19, 8), { id: "ws-1", title: "UT2 paddle", practiceId: "pr-1" });

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
}
function open(path: string) {
  const router = createMemoryRouter([{ path: "/boats/*", element: <><BoatsPage clubId="c-1" now={NOW} /><Where /></> }], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal), ...Object.values(fleet)]) f.mockReset();
  shell.wide = true;
  svc.sessionsFrom.mockResolvedValue([outing]);
  svc.savedBoats.mockResolvedValue([]);
  svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0", "m1"], { name: "M1 double", boatType: "2x", fleetItemId: "c" })]);
  svc.availabilityOf.mockResolvedValue(null);
  cal.loadMembers.mockResolvedValue([member("m0", "Ann Ash"), member("m1", "Ben Bell")]);
  fleet.loadFleet.mockResolvedValue(fleetData({
    items: [wensum, chet, yare, oars],
    openReports: [report("r1", "w", at(2026, 12, 17, 8, 12), { practiceId: "pr-0", photoPath: "u-ann/1.jpg" }), report("r2", "c", at(2026, 12, 1, 8), { resolution: "out" })],
    uses: [use("w", at(2026, 12, 19, 8)), use("y", at(2026, 12, 19, 8))],
    practiceTitles: new Map([["pr-0", "Water outing"]]),
  }));
  fleet.resolveDamage.mockResolvedValue(undefined);
  fleet.saveFleetItem.mockResolvedValue("new-id");
  fleet.damagePhotoUrl.mockResolvedValue("https://example.test/photo");
});

describe("Boats › Fleet", () => {
  it("crewingAndFleetSwitchAndACrewInABoatOutOfActionIsFlagged", async () => {
    const router = open("/boats");
    expect(await screen.findByText("Chet is out of action")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /M1 double.*Chet is out of action/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fleet" }));
    expect(router.state.location.pathname).toBe("/boats/fleet");
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fleet" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Crewing" }));
    expect(router.state.location.pathname).toBe("/boats");
  });

  it("theTableShowsConditionAndNextUsed", async () => {
    open("/boats/fleet");
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Boat", "Type", "Make", "Crew weight", "Condition", "Next used"]);
    const row = (name: string) => within(table).getByRole("button", { name }).closest("tr") as HTMLElement;
    expect(within(row("Wensum")).getByText("Damage reported")).toBeInTheDocument();
    expect(within(row("Wensum")).getByText("Sat 19 Dec")).toBeInTheDocument();
    expect(within(row("Chet")).getByText("Out of action")).toBeInTheDocument();
    expect(within(row("Chet")).getByText("–")).toBeInTheDocument();
    expect(within(row("Sculls · white")).getByText("1 blade cracked")).toBeInTheDocument();
    // Oars come last.
    expect(within(table).getAllByRole("rowheader").map((r) => r.textContent)).toEqual(["Wensum", "Yare", "Chet", "Sculls · white"]);
  });

  it("filtersByTypeAndNeedsAttention", async () => {
    open("/boats/fleet");
    const table = await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: /Needs attention/ }));
    expect(within(table).queryByRole("button", { name: "Yare" })).not.toBeInTheDocument();
    expect(within(table).getAllByRole("rowheader")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: /Needs attention/ }));
    fireEvent.click(screen.getByRole("button", { name: "Type: All" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Oars" }));
    expect(within(screen.getByRole("table")).getAllByRole("rowheader").map((r) => r.textContent)).toEqual(["Sculls · white"]);
  });

  it("theDamageReportOpensBesideTheTableWithOutOfActionAndFixed", async () => {
    open("/boats/fleet");
    // Wide, with nothing open: the first boat with damage reported.
    const panel = await screen.findByRole("complementary", { name: "Damage report: Wensum" });
    expect(within(panel).getByRole("heading", { name: "Wensum · Bow rigger loose" })).toBeInTheDocument();
    expect(within(panel).getByText("Reported by Ann Ash · Thu 17 Dec, 08:12, after Water outing")).toBeInTheDocument();
    expect(within(panel).getByText("Bow rigger loose. A bolt is missing on the backstay.")).toBeInTheDocument();
    expect(within(panel).getByText("Sat 19 Dec · UT2 paddle")).toBeInTheDocument();
    expect(await within(panel).findByRole("img", { name: "Ann’s photo of the damage" })).toHaveAttribute("src", "https://example.test/photo");
    expect(within(panel).getByText(/^Out of action tells Saturday’s coach straight away/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Out of action" }));
    await waitFor(() => expect(fleet.resolveDamage).toHaveBeenCalledWith({ tag: "client" }, "r1", "out"));
    await waitFor(() => expect(fleet.loadFleet).toHaveBeenCalledTimes(2));
    fireEvent.click(within(panel).getByRole("button", { name: "Fixed" }));
    await waitFor(() => expect(fleet.resolveDamage).toHaveBeenLastCalledWith({ tag: "client" }, "r1", "fixed"));
  });

  it("aBoatOutOfActionOffersOnlyFixed", async () => {
    open("/boats/fleet/c");
    const panel = await screen.findByRole("complementary", { name: "Damage report: Chet" });
    expect(within(panel).queryByRole("button", { name: "Out of action" })).not.toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Fixed" })).toBeInTheDocument();
    expect(within(panel).getByText(/^Out of action since/)).toBeInTheDocument();
  });

  it("aBoatWithNoReportShowsWhatItIsAndEditSaves", async () => {
    open("/boats/fleet/y");
    const panel = await screen.findByRole("complementary", { name: "Yare" });
    expect(within(panel).getByText("Hughes")).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Edit" }));
    const dialog = screen.getByRole("dialog", { name: "Edit Yare" });
    fireEvent.change(within(dialog).getByLabelText("Make"), { target: { value: "Empacher" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fleet.saveFleetItem).toHaveBeenCalledWith({ tag: "client" }, "y", expect.objectContaining({ name: "Yare", make: "Empacher", condition: "ok" })));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("addBoatOrOarsOpensTheNewOne", async () => {
    const router = open("/boats/fleet");
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: "Add boat or oars" }));
    const dialog = screen.getByRole("dialog", { name: "Add boat or oars" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "Oars" }));
    expect(within(dialog).queryByLabelText("Crew weight")).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Sweep oars · blue" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/boats/fleet/new-id"));
    expect(fleet.saveFleetItem).toHaveBeenCalledWith({ tag: "client" }, null, expect.objectContaining({ kind: "oars", name: "Sweep oars · blue" }));
  });

  it("noFleetBeforeTheMigration", async () => {
    fleet.loadFleet.mockResolvedValue(null);
    const router = open("/boats/fleet");
    await waitFor(() => expect(router.state.location.pathname).toBe("/boats"));
    await screen.findByText("UT2 paddle");
    expect(screen.queryByRole("button", { name: "Fleet" })).not.toBeInTheDocument();
  });

  it("narrowTheReportTakesOverWithBack", async () => {
    shell.wide = false;
    const router = open("/boats/fleet/w");
    await screen.findByRole("complementary", { name: "Damage report: Wensum" });
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(router.state.location.pathname).toBe("/boats/fleet");
  });
});
