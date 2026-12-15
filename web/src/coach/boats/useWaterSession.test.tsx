import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at, water } from "../rules/testFixtures";
import { boat, member } from "./boatFixtures";
import { useWaterSession } from "./useWaterSession";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ saveWaterSession: vi.fn(), savedBoats: vi.fn(), availabilityOf: vi.fn(), sessionForEvent: vi.fn(), sessionById: vi.fn(), boatsOfSessions: vi.fn(), sendWaterSession: vi.fn() }));
vi.mock("./boatService", async (importActual) => ({ ...(await importActual<typeof import("./boatService")>()), ...svc }));
const cal = vi.hoisted(() => ({ loadMembers: vi.fn(), loadEvent: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal)]) f.mockReset();
  cal.loadMembers.mockResolvedValue([member("m0", "Ann")]);
  svc.savedBoats.mockResolvedValue([]);
  svc.availabilityOf.mockResolvedValue(null);
});

describe("saving", () => {
  it("twoSavesAtOnceMakeOneSession", async () => {
    let finish: (() => void) | null = null;
    svc.saveWaterSession.mockImplementation(async (_c: unknown, id: string | null, d: { title: string; startsAt: Date; endsAt: Date }) => {
      await new Promise<void>((r) => { finish = r; });
      return water(d.startsAt, { id: id ?? "ws-new", title: d.title, endsAt: d.endsAt });
    });
    const { result } = renderHook(() => useWaterSession({ clubId: "c-1", sessionId: null, seed: { day: at(2026, 12, 14), practiceId: null, eventId: null } }));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    act(() => result.current.setForm({ ...result.current.form, title: "Long row" }));
    let both: Promise<unknown>;
    act(() => {
      both = Promise.all([result.current.ensureSaved(), result.current.ensureSaved()]);
    });
    await waitFor(() => expect(finish).not.toBeNull());
    await act(async () => {
      finish!();
      await both;
    });
    expect(svc.saveWaterSession).toHaveBeenCalledTimes(1);
  });
});

describe("inside a race's page", () => {
  const seed = { day: null, practiceId: null, eventId: "e-1" };
  const theirs = water(at(2026, 12, 20, 8), { id: "ws-1", eventId: "e-1", title: "Head" });
  const mount = () => {
    const onExisting = vi.fn();
    const hook = renderHook(({ id }: { id: string | null }) => useWaterSession({ clubId: "c-1", sessionId: id, seed, quiet: true, onExisting }), { initialProps: { id: null as string | null } });
    return { ...hook, onExisting };
  };
  beforeEach(() => {
    cal.loadEvent.mockResolvedValue({ id: "e-1", clubId: "c-1", kind: "race", name: "Head", firstDay: "2026-12-20", lastDay: "2026-12-20" });
    svc.sessionById.mockResolvedValue(theirs);
    svc.boatsOfSessions.mockResolvedValue([boat("b1", "ws-1", ["m0"])]);
    svc.sendWaterSession.mockResolvedValue(1);
  });

  it("publishesTheBoatsItAlreadyHas", async () => {
    svc.sessionForEvent.mockResolvedValue(theirs);
    const { result, rerender, onExisting } = mount();
    await waitFor(() => expect(onExisting).toHaveBeenCalledWith("ws-1"));
    rerender({ id: "ws-1" });
    await waitFor(() => expect(result.current.boats).toHaveLength(1));
    expect(result.current.sessionId).toBe("ws-1");
    await act(async () => {
      await result.current.send();
    });
    expect(svc.saveWaterSession).not.toHaveBeenCalled();
    expect(svc.sendWaterSession).toHaveBeenCalledWith({ tag: "client" }, "ws-1");
  });

  it("neverMakesASecondWhenAnotherCoachJustMadeOne", async () => {
    svc.sessionForEvent.mockResolvedValueOnce(null).mockResolvedValue(theirs);
    const { result, onExisting } = mount();
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(async () => {
      expect(await result.current.ensureSaved()).toBeNull();
    });
    expect(svc.saveWaterSession).not.toHaveBeenCalled();
    expect(onExisting).toHaveBeenCalledWith("ws-1");
    expect(result.current.error).toContain("Another coach has just made this outing");
  });
});
