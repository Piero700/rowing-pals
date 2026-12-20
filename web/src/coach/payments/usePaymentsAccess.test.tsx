import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { usePaymentsAccess } from "./usePaymentsAccess";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const access = vi.hoisted(() => ({ loadPaymentsAccess: vi.fn() }));
vi.mock("./feeService", () => access);

describe("usePaymentsAccess", () => {
  it("isAnAdminOnlyWhenTheDatabaseSaysSo", async () => {
    access.loadPaymentsAccess.mockResolvedValue(true);
    const { result } = renderHook(() => usePaymentsAccess("c-1"));
    expect(result.current).toEqual({ ready: false, admin: false });
    await waitFor(() => expect(result.current).toEqual({ ready: true, admin: true }));
  });

  it("readsAFailureAsNo", async () => {
    access.loadPaymentsAccess.mockRejectedValue(new Error("Network down."));
    const { result } = renderHook(() => usePaymentsAccess("c-1"));
    await waitFor(() => expect(result.current).toEqual({ ready: true, admin: false }));
  });

  it("isNoWithoutAClub", async () => {
    const { result } = renderHook(() => usePaymentsAccess(null));
    await waitFor(() => expect(result.current).toEqual({ ready: true, admin: false }));
  });
});
