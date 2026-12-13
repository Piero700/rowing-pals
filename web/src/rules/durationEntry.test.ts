import {
  digitsFrom,
  digitsFromMilliseconds,
  entryFrom,
  entryFromMilliseconds,
  millisecondsFromDigits,
  millisecondsFromEntry,
  parseMs,
  textFromDigits,
  textFromEntry,
} from "./durationEntry";

test("aTrailingColonIsNotATimeAndDoesNotCrash", () => {
  expect(parseMs("5:")).toBeNull();
  expect(parseMs(":")).toBeNull();
  expect(parseMs("1:05:")).toBeNull();
  expect(parseMs("5:00")).toBe(300_000);
});

test("digitsFillFromTheRightWithTheColonInPlace", () => {
  expect(textFromDigits("")).toBe("");
  expect(textFromDigits("5")).toBe("0:05");
  expect(textFromDigits("50")).toBe("0:50");
  expect(textFromDigits("500")).toBe("5:00");
  expect(textFromDigits("2000")).toBe("20:00");
  expect(textFromDigits("6000")).toBe("60:00");
  expect(textFromDigits("13000")).toBe("1:30:00");
});

test("typingIntoTheShownTextKeepsJustTheDigits", () => {
  expect(digitsFrom("5:000")).toBe("5000");
  expect(digitsFrom("5:0")).toBe("50");
  expect(digitsFrom("1:42abc")).toBe("142");
  expect(digitsFrom("1234567")).toBe("123456");
});

test("digitsBecomeMilliseconds", () => {
  expect(millisecondsFromDigits("500")).toBe(300_000);
  expect(millisecondsFromDigits("6000")).toBe(3_600_000);
  expect(millisecondsFromDigits("13000")).toBe(5_400_000);
  expect(millisecondsFromDigits("175")).toBeNull();
  expect(millisecondsFromDigits("")).toBeNull();
  expect(digitsFromMilliseconds(300_000)).toBe("500");
  expect(digitsFromMilliseconds(5_400_000)).toBe("13000");
});

test("theDecimalKeyAddsATenth", () => {
  expect(entryFrom("702.4", true)).toBe("702.4");
  expect(textFromEntry("702.4")).toBe("7:02.4");
  expect(textFromEntry("702.")).toBe("7:02.");
  expect(textFromEntry("702")).toBe("7:02");
  expect(entryFrom("702,4", true)).toBe("702.4");
  expect(entryFrom("702.45", true)).toBe("702.4");
  expect(entryFrom("70.2.4", true)).toBe("70.2");
  expect(entryFrom("702.4", false)).toBe("702");
});

test("theShownTimeReadsBackAsItsEntry", () => {
  expect(entryFrom("7:02.4", true)).toBe("702.4");
  expect(entryFrom("1:05:00", true)).toBe("10500");
});

test("entriesBecomeMilliseconds", () => {
  expect(millisecondsFromEntry("702.4")).toBe(422_400);
  expect(millisecondsFromEntry("702.")).toBe(422_000);
  expect(millisecondsFromEntry("702")).toBe(422_000);
  expect(millisecondsFromEntry("10500.3")).toBe(3_900_300);
  expect(millisecondsFromEntry("75.2")).toBeNull();
  expect(millisecondsFromEntry(".4")).toBeNull();
  expect(millisecondsFromEntry("")).toBeNull();
  expect(entryFromMilliseconds(422_400)).toBe("702.4");
  expect(entryFromMilliseconds(422_000)).toBe("702");
  expect(entryFromMilliseconds(422_450)).toBe("702.4");
});
