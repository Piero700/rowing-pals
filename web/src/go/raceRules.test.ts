import { expect, it } from "vitest";
import { crewText, type MyVehicle, vehicleLine, vehicleTitle } from "./raceRules";

const car: MyVehicle = { kind: "car", label: null, driverId: "ann", leavesAt: "06:15:00", leavesFrom: "Uni Village", loadAt: null, note: null };
const names = { ann: "Ann Lee", fay: "Fay Fox", me: "Me Too" };

it("namesTheVehicleAsTheDraftDoes", () => {
  expect(vehicleTitle(car, "me", names)).toBe("Ann’s car");
  expect(vehicleTitle(car, "ann", names)).toBe("Your car");
  expect(vehicleTitle({ ...car, kind: "minibus" }, "me", names)).toBe("Minibus");
  expect(vehicleTitle({ ...car, label: "Minibus 2" }, "me", names)).toBe("Minibus 2");
});

it("saysWhereItLeavesAndWhoWith", () => {
  expect(vehicleLine(car, "me", ["me", "fay"], names)).toBe("Leaves Uni Village 06:15 · with Fay Fox");
  expect(vehicleLine(car, "ann", ["me", "fay"], names)).toBe("You’re driving · Leaves Uni Village 06:15 · taking Me Too, Fay Fox");
  expect(vehicleLine({ ...car, kind: "minibus" }, "me", ["me"], names)).toBe("Leaves Uni Village 06:15 · driven by Ann Lee");
  const trailer = { ...car, kind: "trailer" as const, loadAt: new Date(2027, 0, 22, 18, 30) };
  expect(vehicleLine(trailer, "ann", [], names)).toBe("You’re driving · Load the trailer Fri 22 Jan 18:30 · Leaves Uni Village 06:15");
});

it("saysWhichCrewTheyAreIn", () => {
  expect(crewText([])).toBeNull();
  expect(crewText([{ boatName: "W8+", cox: false }])).toBe("You’re in the W8+");
  expect(crewText([{ boatName: "W8+", cox: true }])).toBe("You’re coxing the W8+");
});
