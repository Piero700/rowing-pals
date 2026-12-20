import { expect, it } from "vitest";
import { pageTitle } from "./pageTitle";

it("everyPageHasItsOwnTabTitle", () => {
  expect(pageTitle("/")).toBe("This week · Rowing Pals Coach");
  expect(pageTitle("/calendar/2026-12-14")).toBe("This week · Rowing Pals Coach");
  expect(pageTitle("/session/p1")).toBe("Session · Rowing Pals Coach");
  expect(pageTitle("/workouts")).toBe("Sessions & results · Rowing Pals Coach");
  expect(pageTitle("/races")).toBe("Races · Rowing Pals Coach");
  expect(pageTitle("/races/e1")).toBe("Race · Rowing Pals Coach");
  expect(pageTitle("/payments/f1")).toBe("Payments · Rowing Pals Coach");
  expect(pageTitle("/club")).toBe("Club · Rowing Pals Coach");
  expect(pageTitle("/somewhere")).toBe("Rowing Pals Coach");
});
