import { otherBoats, seatPhrase, waterDetail } from "./waterDetail";

test("seat phrases match the app", () => {
  expect(seatPhrase(0, "8+")).toBe("You’re coxing");
  expect(seatPhrase(1, "1x")).toBe("You’re in");
  expect(seatPhrase(8, "8+")).toBe("You’re at stroke in");
  expect(seatPhrase(1, "4-")).toBe("You’re at bow in");
  expect(seatPhrase(3, "8+")).toBe("You’re in seat 3 in");
});

test("your boat and seat, else how many boats", () => {
  const boat = (name: string, seats: { seat: number; userId: string }[]) => ({ name, boatType: "4-", seats });
  expect(waterDetail([boat("M1 four", [{ seat: 4, userId: "me" }])], "me")).toBe("You’re at stroke in M1 four");
  expect(waterDetail([boat("A", []), boat("B", [{ seat: 2, userId: "other" }])], "me")).toBe("2 boats");
  expect(waterDetail([boat("A", [])], "me")).toBe("1 boat");
  expect(waterDetail([], "me")).toBe("No boats yet");
});

test("a cox reads the other published boats", () => {
  const boat = (name: string, userId: string, sent = true) => ({ name, boatType: "8+", seats: [{ seat: 0, userId }], sent });
  expect(otherBoats([boat("M1", "me"), boat("W1", "a"), boat("M2", "b", false)], "me")).toBe("Also out: W1");
  expect(otherBoats([boat("W1", "a"), boat("M2", "b")], "me")).toBe("Out: W1, M2");
  expect(otherBoats([boat("M1", "me")], "me")).toBeNull();
});
