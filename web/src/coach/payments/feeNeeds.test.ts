import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { feeNeedLines, loadFeeNeedLines } from "./feeNeeds";
import { fee, member } from "./payFixtures";

const TODAY = "2026-12-18";

describe("Needs doing's payment lines", () => {
  it("remindsThoseWhoOweAfterTheDay", () => {
    const f = fee({ members: [member("a"), member("b", { status: "part_paid", paidPence: 100 }), member("c", { status: "paid", paidPence: 12000 })] });
    const [line] = feeNeedLines([f], TODAY);
    expect(line).toMatchObject({
      kind: "feeOverdue", title: "Membership 2026/27", count: 2, text: "2 people haven’t paid · was due Fri 11 Dec",
      action: "remind", actionLabel: "Remind the 2", to: "/payments/f-1?show=owed", userIds: ["a", "b"],
    });
  });

  it("saysNothingBeforeTheDayOrWhenAllHavePaid", () => {
    expect(feeNeedLines([fee({ dueOn: "2026-12-20", members: [member("a")] })], TODAY)).toEqual([]);
    expect(feeNeedLines([fee({ dueOn: null, members: [member("a")] })], TODAY)).toEqual([]);
    expect(feeNeedLines([fee({ members: [member("a", { status: "waived" })] })], TODAY)).toEqual([]);
  });

  it("asksToCheckThoseWhoSayTheyvePaid", () => {
    const lines = feeNeedLines([fee({ id: "race", title: "Norwich Head entry", dueOn: null, members: [member("a", { status: "says_paid" }), member("b", { status: "says_paid" })] })], TODAY);
    expect(lines).toEqual([expect.objectContaining({
      kind: "feeSaysPaid", text: "2 say they’ve paid · check and confirm", actionLabel: "Check payments", to: "/payments/race?show=says_paid",
    })]);
    const one = feeNeedLines([fee({ dueOn: null, members: [member("a", { status: "says_paid" })] })], TODAY);
    expect(one[0].text).toBe("1 says they’ve paid · check and confirm");
  });

  it("changesItsStampWhenThePeopleChange", () => {
    const a = feeNeedLines([fee({ members: [member("a")] })], TODAY)[0];
    const b = feeNeedLines([fee({ members: [member("a"), member("b")] })], TODAY)[0];
    expect(a.key).toBe(b.key);
    expect(a.stamp).not.toBe(b.stamp);
  });

  it("givesNoneToSomeoneWhoIsntAnAdmin", async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: false, error: null }), from: vi.fn() } as unknown as SupabaseClient;
    expect(await loadFeeNeedLines(client, "c-1")).toEqual([]);
    const before = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "PGRST202", message: "no function" } }), from: vi.fn() } as unknown as SupabaseClient;
    expect(await loadFeeNeedLines(before, "c-1")).toEqual([]);
  });
});
