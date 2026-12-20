import { describe, expect, it } from "vitest";
import { coachTourSteps, goTourSteps, progressText } from "./tourSteps";

const words = (steps: { title: string; body: string }[]) => steps.map((s) => `${s.title} ${s.body}`).join(" ");

describe("tourSteps", () => {
  it("coachCardsInOrderPaymentsOnlyForAdmins", () => {
    expect(coachTourSteps({ admin: true }).map((s) => s.title)).toEqual(["This week and Needs doing", "Your rowers", "Boats", "Races", "Payments", "Your club"]);
    expect(coachTourSteps({ admin: false }).map((s) => s.id)).toEqual(["week", "rowers", "boats", "races", "club"]);
    expect(coachTourSteps({ admin: true }).map((s) => s.route)).toEqual(["/", "/rowers", "/boats", "/races", "/payments", "/club"]);
  });

  it("goCardsWithAndWithoutTheClubsExtras", () => {
    expect(goTourSteps({ club: true }).map((s) => s.title)).toEqual(["Your week", "Say if you can come", "To do", "Your club"]);
    const plain = goTourSteps({ club: false });
    expect(plain.map((s) => s.id)).toEqual(["week", "answer"]);
    expect(plain[1].body).toMatch(/see this tour again from Account/);
    expect(goTourSteps({ club: true })[3].body).toMatch(/see this tour again from Account/);
    // A part with nothing to show isn't on the page, so its card is left out and the last card keeps the Account line.
    const nothingOwed = goTourSteps({ club: true, todo: false });
    expect(nothingOwed.map((s) => s.id)).toEqual(["week", "answer", "club"]);
    const noClubCard = goTourSteps({ club: true, yourClub: false });
    expect(noClubCard.map((s) => s.id)).toEqual(["week", "answer", "todo"]);
    expect(noClubCard[2].body).toMatch(/see this tour again from Account/);
    expect(coachTourSteps({ admin: false }).at(-1)?.body).toMatch(/see this tour again from your Profile/);
  });

  it("theHouseWords", () => {
    const all = words([...coachTourSteps({ admin: true }), ...goTourSteps({ club: true })]);
    expect(all).not.toMatch(/practice|workout|land session|charge|pace|meters/i);
    expect(all).not.toMatch(/'/);
    expect(all).toMatch(/Available or Can’t/);
    expect(all).toMatch(/Needs doing/);
  });

  it("progress", () => {
    expect(progressText(1, 6)).toBe("2 of 6");
  });
});
