import { expect, it } from "vitest";
import { damageFileProblem, fitWithin } from "./damagePhoto";

it("shrinksOnlyBigPhotosKeepingTheirShape", () => {
  expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
  expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
});

it("refusesFilesThatArentPhotos", () => {
  expect(damageFileProblem({ type: "application/pdf", size: 10 })).not.toBeNull();
  expect(damageFileProblem({ type: "image/jpeg", size: 10 })).toBeNull();
});
