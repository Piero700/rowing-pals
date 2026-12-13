import { expect, test } from "vitest";
import { firstName, joinNames, remindAllLink, remindLink } from "./remind";

test("remindTextEncoded", () => {
  const link = remindLink("Ben");
  expect(link.startsWith("https://wa.me/?text=")).toBe(true);
  expect(link).toBe(`https://wa.me/?text=${encodeURIComponent("Hi Ben, can you say which practices you can make next week? rowingpals.com/go")}`);
  expect(link).not.toContain(" ");
  expect(decodeURIComponent(link.slice("https://wa.me/?text=".length))).toBe("Hi Ben, can you say which practices you can make next week? rowingpals.com/go");
});

test("aNameWithSpecialCharactersIsEncoded", () => {
  expect(remindLink("Siobhán & Co")).toContain(encodeURIComponent("Siobhán & Co"));
});

test("firstNameIsTheFirstWord", () => {
  expect(firstName("Ben Carter")).toBe("Ben");
  expect(firstName("  Nina  Bergström")).toBe("Nina");
  expect(firstName("Madonna")).toBe("Madonna");
});

test("remindAllNamesEveryone", () => {
  expect(joinNames(["Ben"])).toBe("Ben");
  expect(joinNames(["Ben", "Tom"])).toBe("Ben and Tom");
  expect(decodeURIComponent(remindAllLink(["Ben", "Tom", "Sam"]).split("?text=")[1])).toBe(
    "Hi Ben, Tom and Sam, can you say which practices you can make next week? rowingpals.com/go",
  );
});

test("anEmptyFirstNameSaysHiWithNoName", () => {
  expect(decodeURIComponent(remindLink("").split("?text=")[1])).toBe("Hi, can you say which practices you can make next week? rowingpals.com/go");
  expect(decodeURIComponent(remindAllLink([""]).split("?text=")[1])).toMatch(/^Hi, can you/);
});
