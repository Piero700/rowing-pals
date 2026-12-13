import { key, maxLength, problem, takenMessage, tidied } from "./clubNameRules";

test("tidiesSpaces", () => {
  expect(tidied("  River   side ")).toBe("River side");
});

test("keyIgnoresCapitals", () => {
  expect(key(" Tyne  RC ")).toBe(key("tyne rc"));
});

test("tooLong", () => {
  expect(problem("a".repeat(maxLength + 1))).toBe("Club names can be up to 60 characters.");
  expect(problem("a".repeat(maxLength))).toBeNull();
});

test("emptyHasProblem", () => {
  expect(problem("   ")).toBe("Give your club a name.");
});

test("takenMessageNamesTidiedName", () => {
  expect(takenMessage(" Tyne  RC ")).toBe(
    "There’s already a club called Tyne RC. Club names have to be different (capitals don’t count), so choose another name.",
  );
});
