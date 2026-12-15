import { expect, it } from "vitest";
import { pageTitle } from "./pageTitle";

it("everyPageHasItsOwnTabTitle", () => {
  expect(pageTitle("/")).toBe("This week · Rowing Pals Coach");
  expect(pageTitle("/calendar/2026-12-14")).toBe("This week · Rowing Pals Coach");
  expect(pageTitle("/calendar/register/p1")).toBe("Register · Rowing Pals Coach");
  expect(pageTitle("/workouts")).toBe("Sessions & results · Rowing Pals Coach");
  expect(pageTitle("/club")).toBe("Club · Rowing Pals Coach");
  expect(pageTitle("/somewhere")).toBe("Rowing Pals Coach");
});
