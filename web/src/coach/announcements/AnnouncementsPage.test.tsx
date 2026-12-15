import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { VersionProvider } from "../version/VersionContext";
import { AnnouncementsPage } from "./AnnouncementsPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const wide = vi.hoisted(() => ({ value: true }));
vi.mock("../shell/useWide", () => ({ useWide: () => wide.value }));
const svc = vi.hoisted(() => ({ loadAnnouncements: vi.fn(), loadAnnouncement: vi.fn(), loadAuthorNames: vi.fn(), postAnnouncement: vi.fn(), updateAnnouncement: vi.fn(), deleteAnnouncement: vi.fn() }));
vi.mock("./announcementService", () => svc);

const NOW = at(2026, 12, 14, 12, 0);
const row = (id: string, heading: string, posted: Date, expires: Date) => ({ id, clubId: "c-1", heading, message: null, expiresAt: expires, createdBy: "u-1", createdAt: posted });
const live = row("a-live", "Kit order closes Friday", at(2026, 12, 11, 18, 20), at(2026, 12, 18, 18, 20));
const ended = row("a-old", "Erg room closed", at(2026, 12, 2, 9, 0), at(2026, 12, 5, 9, 0));

function open(path = "/announcements") {
  const router = createMemoryRouter([{ path: "/announcements/*", element: <AnnouncementsPage clubId="c-1" now={NOW} /> }], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  for (const f of Object.values(svc)) f.mockReset();
  wide.value = true;
  svc.loadAnnouncements.mockResolvedValue([live, ended]);
  svc.loadAnnouncement.mockResolvedValue(live);
  svc.loadAuthorNames.mockResolvedValue({ "u-1": "Sarah Lin" });
  svc.deleteAnnouncement.mockResolvedValue(undefined);
});

describe("Announcements", () => {
  it("listsLiveAndLastTwoWeeks", async () => {
    open();
    expect(await screen.findByText("Kit order closes Friday")).toBeInTheDocument();
    expect(screen.getByText("Sarah Lin · posted Fri 11 Dec · until Fri 18 Dec, 18:20")).toBeInTheDocument();
    expect(screen.getByText("Sarah Lin · ended Sat 5 Dec")).toBeInTheDocument();
    expect(screen.getByText("1 on rowers’ Feeds")).toBeInTheDocument();
    // Asked for since two weeks before now.
    const since = svc.loadAnnouncements.mock.calls[0][2] as Date;
    expect(Math.abs(since.getTime() - (Date.now() - 14 * 86_400_000))).toBeLessThan(60_000);
  });

  it("anEndedOneIsMarkedEnded", async () => {
    open();
    const card = (await screen.findByText("Erg room closed")).closest("a");
    expect(card).toHaveClass("an-ended");
    expect(screen.getByText("Kit order closes Friday").closest("a")).not.toHaveClass("an-ended");
  });

  it("aLoadErrorShowsTryAgain", async () => {
    svc.loadAnnouncements.mockRejectedValueOnce(new Error("Network down."));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load the announcements. Network down.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Kit order closes Friday")).toBeInTheDocument();
  });

  it("anEmptyClubSaysSo", async () => {
    svc.loadAnnouncements.mockResolvedValue([]);
    open();
    expect(await screen.findByText(/No announcements yet/)).toBeInTheDocument();
    expect(screen.getByText("0 on rowers’ Feeds")).toBeInTheDocument();
  });

  it("opensTheEditorBesideTheListOnAWideWindowFromTheAddressId", async () => {
    open("/announcements/a-live");
    expect(await screen.findByDisplayValue("Kit order closes Friday")).toBeInTheDocument();
    expect(svc.loadAnnouncement).toHaveBeenCalledWith(expect.anything(), "a-live");
    expect(screen.getByRole("heading", { level: 1, name: "Announcements" })).toBeInTheDocument();
  });

  it("newOpensAnEmptyEditor", async () => {
    open();
    fireEvent.click(await screen.findByRole("link", { name: "+ New announcement" }));
    expect(await screen.findByRole("heading", { level: 1, name: "New announcement" })).toBeInTheDocument();
    expect(svc.loadAnnouncement).not.toHaveBeenCalled();
  });

  it("aNarrowWindowTakesOverFromTheListWithBack", async () => {
    wide.value = false;
    const router = open("/announcements/a-live");
    expect(await screen.findByDisplayValue("Kit order closes Friday")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1, name: "Announcements" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(router.state.location.pathname).toBe("/announcements");
    expect(await screen.findByText("Erg room closed")).toBeInTheDocument();
  });

  it("deleteAsksThenReloadsTheList", async () => {
    open("/announcements/a-live");
    fireEvent.click(await screen.findByRole("button", { name: "Delete announcement" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("It comes off every rower’s Feed straight away.");
    svc.loadAnnouncements.mockResolvedValue([ended]);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByText("Kit order closes Friday")).not.toBeInTheDocument());
    expect(svc.deleteAnnouncement).toHaveBeenCalledWith(expect.anything(), "a-live");
    expect(screen.getByText("0 on rowers’ Feeds")).toBeInTheDocument();
  });
});

describe("Announcements in the new version", () => {
  function openIn(version: "old" | "new", path = "/announcements") {
    localStorage.setItem("rp.coach.version", version);
    const router = createMemoryRouter([{ path: "/announcements/*", element: <VersionProvider><AnnouncementsPage clubId="c-1" now={NOW} /></VersionProvider> }], { initialEntries: [path] });
    render(<RouterProvider router={router} />);
  }
  afterEach(() => localStorage.clear());

  it("pageHasOnePrimaryAction", async () => {
    openIn("new", "/announcements/a-live");
    await screen.findByRole("button", { name: "Save" });
    const primary = (document.querySelector(".an-page .pe-head") as HTMLElement).querySelectorAll(".d-primary");
    expect(primary).toHaveLength(1);
    expect(primary[0]).toHaveTextContent("New announcement");
    expect(primary[0]).toHaveAttribute("href", "/announcements/new");
    // The editor beside the list saves with a quiet button.
    expect(screen.getByRole("button", { name: "Save" })).not.toHaveClass("d-primary");
    expect(document.querySelectorAll(".d-primary")).toHaveLength(1);
  });

  it("theEditorIsADenseSubPage", async () => {
    openIn("new", "/announcements/a-live");
    await screen.findByRole("button", { name: "Save" });
    expect(document.querySelector(".coach-split-detail .pe-page")).toHaveClass("d-sub-page");
  });

  it("theOldVersionHasNoPrimaryActionAndNoDenseClasses", async () => {
    openIn("old", "/announcements/a-live");
    await screen.findByRole("button", { name: "Save" });
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
    expect(document.querySelector(".an-page")).toBeNull();
    expect(document.querySelector(".d-sub-page")).toBeNull();
  });
});
