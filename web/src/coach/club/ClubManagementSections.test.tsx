import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { joe, marcus, nina, person } from "./clubFixtures";
import { CommitteeSection } from "./CommitteeSection";
import { DocumentsSection } from "./DocumentsSection";
import { NewJoinersSection } from "./NewJoinersSection";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ loadMyClubRole: vi.fn(), loadClubMembers: vi.fn(), loadSquads: vi.fn(), setSquadMembers: vi.fn() }));
vi.mock("./clubService", async (importActual) => ({ ...(await importActual<typeof import("./clubService")>()), ...svc }));
const mgmt = vi.hoisted(() => ({
  loadCommittee: vi.fn(), loadDocuments: vi.fn(), saveCommitteeRole: vi.fn(), deleteCommitteeRole: vi.fn(), saveClubDocument: vi.fn(), deleteClubDocument: vi.fn(),
}));
vi.mock("./committeeService", async (importActual) => ({ ...(await importActual<typeof import("./committeeService")>()), ...mgmt }));

const kim = person("u-kim", "Kim Lee");
const roles = [
  { id: "r1", title: "Treasurer", userId: marcus.id, shownToRowers: false, duty: null, position: 0 },
  { id: "r2", title: "Welfare officer", userId: kim.id, shownToRowers: true, duty: "welfare", position: 1 },
];
const docs = [
  { id: "d1", title: "Safeguarding policy", kind: "link", url: "https://club.test/safeguarding", body: null, position: 0, updatedAt: at(2026, 9, 4) },
  { id: "d2", title: "How to pay the club", kind: "text", url: null, body: "Pay at the boathouse.", position: 1, updatedAt: at(2026, 9, 4) },
];

beforeEach(() => {
  vi.clearAllMocks();
  svc.loadMyClubRole.mockResolvedValue({ id: joe.id, role: "owner" });
  svc.loadClubMembers.mockResolvedValue([joe, marcus, nina, kim]);
  svc.loadSquads.mockResolvedValue([]);
  svc.setSquadMembers.mockResolvedValue(undefined);
  mgmt.loadCommittee.mockResolvedValue(roles);
  mgmt.loadDocuments.mockResolvedValue(docs);
  mgmt.saveCommitteeRole.mockResolvedValue("r3");
  mgmt.deleteCommitteeRole.mockResolvedValue(undefined);
  mgmt.saveClubDocument.mockResolvedValue("d3");
  mgmt.deleteClubDocument.mockResolvedValue(undefined);
});

describe("Committee", () => {
  it("listsRolesWithWhoAndShownToRowers", async () => {
    render(<CommitteeSection clubId="c-1" />);
    expect(await screen.findByText("Treasurer")).toBeInTheDocument();
    expect(screen.getByText("Marcus Reilly · admin")).toBeInTheDocument();
    const welfare = screen.getByRole("button", { name: "Edit Welfare officer" });
    expect(within(welfare).getByText("Kim Lee")).toBeInTheDocument();
    expect(within(welfare).getByText("Shown to rowers")).toBeInTheDocument();
  });

  it("anAdminAddsARoleWithADuty", async () => {
    render(<CommitteeSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Add a role" }));
    const dialog = screen.getByRole("dialog", { name: "Add a role" });
    fireEvent.change(within(dialog).getByLabelText("Role"), { target: { value: "Safety officer" } });
    fireEvent.change(within(dialog).getByLabelText("Person"), { target: { value: nina.id } });
    fireEvent.click(within(dialog).getByRole("radio", { name: "Safety officer" }));
    // Choosing a duty shows the role to rowers, and says what the safety officer can do.
    expect(within(dialog).getByRole("checkbox")).toBeChecked();
    expect(within(dialog).getByText(/can read rowers’ safety details and medical notes/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mgmt.saveCommitteeRole).toHaveBeenCalledWith({ tag: "client" }, null, { title: "Safety officer", userId: nina.id, shownToRowers: true, duty: "safety" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mgmt.loadCommittee).toHaveBeenCalledTimes(2);
  });

  it("anAdminRemovesARoleAfterAsking", async () => {
    render(<CommitteeSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Treasurer" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove role" }));
    const ask = screen.getByRole("dialog", { name: "Remove Treasurer?" });
    fireEvent.click(within(ask).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(mgmt.deleteCommitteeRole).toHaveBeenCalledWith({ tag: "client" }, "r1"));
  });

  it("aFailedSaveKeepsTheDialogWithTheDatabasesWords", async () => {
    mgmt.saveCommitteeRole.mockRejectedValue(new Error("They aren’t in your club."));
    render(<CommitteeSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Treasurer" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("They aren’t in your club.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("aCoachWhoIsntAnAdminOnlyReads", async () => {
    svc.loadMyClubRole.mockResolvedValue({ id: nina.id, role: "member" });
    render(<CommitteeSection clubId="c-1" />);
    expect(await screen.findByText("Treasurer")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a role" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Treasurer" })).not.toBeInTheDocument();
  });

  it("hiddenBeforeTheMigration", async () => {
    mgmt.loadCommittee.mockResolvedValue(null);
    const { container } = render(<CommitteeSection clubId="c-1" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

describe("Documents", () => {
  it("anAdminSeesEachWithItsKindAndAddsALink", async () => {
    render(<DocumentsSection clubId="c-1" />);
    expect(await screen.findByText("Safeguarding policy")).toBeInTheDocument();
    expect(screen.getAllByText("Link · Sep 2026")).toHaveLength(1);
    expect(screen.getByText("Text · Sep 2026")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add a document" }));
    const dialog = screen.getByRole("dialog", { name: "Add a document" });
    fireEvent.change(within(dialog).getByLabelText("Title"), { target: { value: "Constitution" } });
    fireEvent.change(within(dialog).getByLabelText("Link"), { target: { value: "club.test/constitution" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Enter a link starting https://");
    fireEvent.change(within(dialog).getByLabelText("Link"), { target: { value: "https://club.test/constitution" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mgmt.saveClubDocument).toHaveBeenCalledWith({ tag: "client" }, null, { title: "Constitution", kind: "link", url: "https://club.test/constitution", body: "" }));
  });

  it("anAdminEditsATextAndRemovesOne", async () => {
    render(<DocumentsSection clubId="c-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit How to pay the club" }));
    const dialog = screen.getByRole("dialog", { name: "Edit document" });
    expect(within(dialog).getByLabelText("Text")).toHaveValue("Pay at the boathouse.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove document" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Remove How to pay the club?" })).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(mgmt.deleteClubDocument).toHaveBeenCalledWith({ tag: "client" }, "d2"));
  });

  it("someoneElseOpensLinksAndReadsTexts", async () => {
    svc.loadMyClubRole.mockResolvedValue({ id: nina.id, role: "member" });
    render(<DocumentsSection clubId="c-1" />);
    expect(await screen.findByRole("link", { name: /Safeguarding policy/ })).toHaveAttribute("href", "https://club.test/safeguarding");
    expect(screen.queryByRole("button", { name: "Add a document" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /How to pay the club/ }));
    expect(within(screen.getByRole("dialog", { name: "How to pay the club" })).getByText("Pay at the boathouse.")).toBeInTheDocument();
  });
});

describe("New joiners", () => {
  const now = at(2026, 12, 17, 12);
  const nia = person("u-nia", "Nia Owen", { clubJoinedAt: at(2026, 12, 15, 9).toISOString() });
  const pip = person("u-pip", "Pip Quinn", { clubJoinedAt: at(2026, 12, 14, 9).toISOString() });

  it("listsWhoJoinedLatelyAndPutsThemInASquad", async () => {
    svc.loadClubMembers.mockResolvedValue([joe, nia, pip]);
    svc.loadSquads.mockResolvedValue([{ id: "sq-nw", name: "Novice women", memberIds: [pip.id] }, { id: "sq-nm", name: "Novice men", memberIds: [] }]);
    const changed = vi.fn();
    render(<NewJoinersSection clubId="c-1" now={now} onChanged={changed} />);
    expect(await screen.findByText("Nia Owen")).toBeInTheDocument();
    expect(screen.getByText("Last 14 days · 2")).toBeInTheDocument();
    expect(screen.getByText("joined Tue")).toBeInTheDocument();
    expect(screen.queryByText("Joe Fenwick")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pip Quinn’s squad: Novice women" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Nia Owen’s squad: Pick a squad" }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Novice women" }));
    await waitFor(() => expect(svc.setSquadMembers).toHaveBeenCalledWith({ tag: "client" }, "sq-nw", [pip.id, nia.id]));
    expect(await screen.findByRole("button", { name: "Nia Owen’s squad: Novice women" })).toBeInTheDocument();
    expect(changed).toHaveBeenCalled();
  });

  it("nobodyNew", async () => {
    render(<NewJoinersSection clubId="c-1" now={now} />);
    expect(await screen.findByText("Nobody has joined in the last 14 days.")).toBeInTheDocument();
  });
});
