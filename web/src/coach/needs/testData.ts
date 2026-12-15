// Builders for Needs doing's tests. Today is Sunday 13 December 2026, so this week is Mon 7 – Sun 13 and next week is Mon 14 – Sun 20 December.
import type { AttendanceMark, ClubMember, Practice, PracticeResponse, RegisterMark } from "../rules/calendarTypes";
import { at, practice } from "../rules/testFixtures";
import type { NeedsWeekData } from "./needsYouRules";

export const TODAY = at(2026, 12, 13, 12);

export const member = (id: string, displayName: string, gender: "M" | "F" | null = "M", category: "novice" | "senior" | null = "senior"): ClubMember => ({
  id, displayName, side: null, gender, category,
});

export const answer = (p: Practice, userId: string, a: "going" | "cant" | null): PracticeResponse => ({
  practiceId: p.id, userId, answer: a, reason: null, checkedInAt: null,
});

export const mark = (p: Practice, userId: string, m: RegisterMark): AttendanceMark => ({
  practiceId: p.id, userId, mark: m, setBy: null, setAt: at(2026, 12, 1),
});

/** Four past practices, a week apart, inside the four weeks. */
export const pastFour = (): Practice[] => [at(2026, 11, 18, 6, 30), at(2026, 11, 25, 6, 30), at(2026, 12, 2, 6, 30), at(2026, 12, 9, 6, 30)].map((d) => practice(d));

export function weekData(o: Partial<NeedsWeekData> = {}): NeedsWeekData {
  return {
    weekStartsOn: "monday", from: at(2026, 12, 7), members: [], shownWeek: { practices: [], audiences: {}, responses: {} }, nextWeek: { practices: [], audiences: {}, responses: {} }, practices: [], marks: [], water: { sessions: [], boats: [] }, ...o,
  };
}

/** A club with one practice next week for `audience`, with `answers` already given. */
export function nextWeekFor(audience: string[], answers: [string, "going" | "cant" | null][] = [], title = "Water") {
  const p = practice(at(2026, 12, 15, 6, 30), { title });
  return {
    practice: p,
    nextWeek: { practices: [p], audiences: { [p.id]: new Set(audience) }, responses: { [p.id]: answers.map(([u, a]) => answer(p, u, a)) } },
  };
}
