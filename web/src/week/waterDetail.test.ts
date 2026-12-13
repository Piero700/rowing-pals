import { seatPhrase, waterDetail } from "./waterDetail";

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
