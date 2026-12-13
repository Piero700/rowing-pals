import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at, water } from "../rules/testFixtures";
import { member } from "./boatFixtures";
import { useWaterSession } from "./useWaterSession";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ saveWaterSession: vi.fn(), savedBoats: vi.fn(), availabilityOf: vi.fn() }));
vi.mock("./boatService", async (importActual) => ({ ...(await importActual<typeof import("./boatService")>()), ...svc }));
const cal = vi.hoisted(() => ({ loadMembers: vi.fn() }));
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
