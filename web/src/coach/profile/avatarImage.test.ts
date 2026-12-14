import { describe, expect, it } from "vitest";
import { avatarFileProblem, avatarMaxBytes, middleSquare, TOO_BIG, UNREADABLE } from "./avatarImage";

describe("avatarImage", () => {
  it("acceptsPhotosOfTheUsualTypes", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) expect(avatarFileProblem({ type, size: 1000 })).toBeNull();
  });
  it("refusesOtherTypesAndHugeFiles", () => {
    expect(avatarFileProblem({ type: "application/pdf", size: 10 })).toBe(UNREADABLE);
    expect(avatarFileProblem({ type: "", size: 10 })).toBe(UNREADABLE);
    expect(avatarFileProblem({ type: "image/jpeg", size: avatarMaxBytes + 1 })).toBe(TOO_BIG);
  });
  it("cutsTheMiddleSquare", () => {
    expect(middleSquare(1000, 600)).toEqual({ x: 200, y: 0, edge: 600 });
    expect(middleSquare(600, 1000)).toEqual({ x: 0, y: 200, edge: 600 });
  });
});
