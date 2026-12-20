import { describe, expect, it } from "vitest";
import { emptyForm, formOf, formProblem, newItem, snapshot, toDraft } from "./feeFormState";
import { fee } from "./payFixtures";

describe("the New fee form", () => {
  it("asksForWhatItsForAndTheAmount", () => {
    const s = emptyForm();
    expect(formProblem(s)).toBe("Say what the fee is for.");
    expect(formProblem({ ...s, title: "Camp" })).toBe("Enter the amount each.");
    expect(formProblem({ ...s, title: "Camp", amount: "£185" })).toBeNull();
  });

  it("checksPlaces", () => {
    const s = { ...emptyForm(), title: "Winterball", kind: "signup" as const, amount: "45" };
    expect(formProblem({ ...s, places: "0" })).toBe("Places is a number from 1.");
    expect(formProblem({ ...s, places: "24" })).toBeNull();
    expect(formProblem({ ...s, places: "" })).toBeNull();
  });

  it("needsNamedPricedItemsForAKitOrder", () => {
    const s = { ...emptyForm(), title: "Kit order", kind: "pick" as const };
    expect(formProblem(s)).toBe("Add at least one item.");
    const item = { ...newItem(), name: "Hoodie" };
    expect(formProblem({ ...s, items: [item] })).toBe("Give every item a price.");
    expect(formProblem({ ...s, items: [{ ...item, price: "32" }, newItem()] })).toBeNull();
  });

  it("sendsOnlyWhatTheKindUses", () => {
    const signup = toDraft({ ...emptyForm(), title: " Camp ", kind: "signup", amount: "185", places: "24", signupBy: "2027-01-15", dueOn: "2027-01-29", squadIds: ["s1"] });
    expect(signup).toMatchObject({ title: "Camp", kind: "signup", amountPence: 18500, places: 24, signupBy: "2027-01-15", dueOn: "2027-01-29", squadIds: ["s1"], items: [] });
    const group = toDraft({ ...emptyForm(), title: "Subs", amount: "120", places: "24", signupBy: "2027-01-15" });
    expect(group).toMatchObject({ places: null, signupBy: null, dueOn: null });
    const kit = toDraft({ ...emptyForm(), title: "Kit", kind: "pick", amount: "9", items: [{ ...newItem(), name: "AIO", price: "48", sizes: "XS, S" }, newItem()] });
    expect(kit.amountPence).toBeNull();
    expect(kit.items).toEqual([{ id: null, name: "AIO", pricePence: 4800, sizes: ["XS", "S"] }]);
  });

  it("opensAFeeAsItIs", () => {
    const f = fee({ kind: "pick", amountPence: null, audience: "squads", squadIds: ["s1"], signupBy: "2026-12-11",
      items: [{ id: "i1", name: "AIO", pricePence: 4850, sizes: ["S", "M"], position: 0 }] });
    const s = formOf(f);
    expect(s).toMatchObject({ title: "Membership 2026/27", kind: "pick", amount: "", signupBy: "2026-12-11", squadIds: ["s1"] });
    expect(s.items[0]).toMatchObject({ id: "i1", name: "AIO", price: "48.50", sizes: "S, M" });
    // The rows' keys don't count as a change.
    expect(snapshot(formOf(f))).toBe(snapshot(s));
  });
});
