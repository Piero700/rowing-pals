// Port of Features/Calendar/AvailabilityRules.swift: Who's available by group (decision 123).
import type { ClubMember, Practice, PracticeAnswer, PracticeResponse } from "./calendarTypes";
import { ROWING_SIDE_LABELS } from "./calendarTypes";
import { ROWER_GROUPS, type RowerGroup, rowerGroupOf } from "./rowerGroup";

/** One square in the week grid. A practice the rower isn't invited to is left empty. */
export type Cell = "available" | "cant" | "noAnswer" | "notInvited";

export interface WeekRow {
  member: ClubMember;
  /** One per practice, in the practices' order. */
  cells: Cell[];
}

export interface WeekGroup {
  group: RowerGroup;
  rows: WeekRow[];
  /** How many of the group said Available, per practice. */
  canCome: number[];
}

export interface ListPerson {
  member: ClubMember;
  /** The side; null for a cox (the COX pill says it). */
  detail: string | null;
  /** What they wrote with Available: "First hour". */
  note: string | null;
}

export interface ListGroup {
  group: RowerGroup;
  /** Only those who said Available. */
  people: ListPerson[];
  /** The group's members invited to the practice ("4 of 5"). */
  size: number;
}

/** Every rower invited to at least one of `practices`, by group; empty groups left out. */
export function weekGroups(
  members: ClubMember[],
  practices: Practice[],
  audiences: Map<string, Set<string>>,
  responses: Map<string, PracticeResponse[]>,
): WeekGroup[] {
  const answers = practices.map((practice) => {
    const byUser = new Map<string, PracticeAnswer | null>();
    for (const r of responses.get(practice.id) ?? []) if (!byUser.has(r.userId)) byUser.set(r.userId, r.answer);
    return byUser;
  });
  const rows: WeekRow[] = [];
  for (const member of members) {
    const cells: Cell[] = practices.map((practice, index) => {
      if (audiences.get(practice.id)?.has(member.id) !== true) return "notInvited";
      const answer = answers[index].get(member.id) ?? null;
      return answer === "going" ? "available" : answer === "cant" ? "cant" : "noAnswer";
    });
    if (cells.some((c) => c !== "notInvited")) rows.push({ member, cells });
  }
  const result: WeekGroup[] = [];
  for (const group of ROWER_GROUPS) {
    const inGroup = rows.filter((r) => rowerGroupOf(r.member) === group);
    if (inGroup.length === 0) continue;
    const canCome = practices.map((_, index) => inGroup.filter((r) => r.cells[index] === "available").length);
    result.push({ group, rows: inGroup, canCome });
  }
  return result;
}

/** The practice's Available list by group; groups with nobody available left out. */
export function availableGroups(
  practice: Practice,
  members: ClubMember[],
  audience: Set<string>,
  responses: PracticeResponse[],
): ListGroup[] {
  const going = new Map(
    responses.filter((r) => r.practiceId === practice.id && r.answer === "going").map((r) => [r.userId, r.reason]),
  );
  const invited = members.filter((m) => audience.has(m.id));
  const result: ListGroup[] = [];
  for (const group of ROWER_GROUPS) {
    const inGroup = invited.filter((m) => rowerGroupOf(m) === group);
    const people = inGroup
      .filter((m) => going.has(m.id))
      .map((member) => ({
        member,
        detail: member.side === null || member.side === "cox" ? null : ROWING_SIDE_LABELS[member.side],
        note: going.get(member.id) ?? null,
      }));
    if (people.length === 0) continue;
    result.push({ group, people, size: inGroup.length });
  }
  return result;
}
