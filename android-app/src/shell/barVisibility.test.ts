import { expect, test } from "vitest";
import { makeBarVisibility } from "./barVisibility";

test("the bar hides after 32 points down and comes back after 12 up", () => {
  const bar = makeBarVisibility();
  bar.scrolled(30);
  expect(bar.isExpanded()).toBe(true);
  bar.scrolled(40);
  expect(bar.isExpanded()).toBe(false);
  bar.scrolled(30);
  expect(bar.isExpanded()).toBe(false);
  bar.scrolled(20);
  expect(bar.isExpanded()).toBe(true);
});

test("the top of the page always shows it", () => {
  const bar = makeBarVisibility();
  bar.scrolled(200);
  bar.scrolled(0);
  expect(bar.isExpanded()).toBe(true);
});
