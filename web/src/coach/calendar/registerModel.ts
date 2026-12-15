// The register's rows and what Save sends (RegisterViewModel.load and .save), as plain functions.
import { lastChange, registerLine, startingMark, time } from "../rules/calendarRules";
import type { ClubMember, Practice, RegisterMark } from "../rules/calendarTypes";
import { NEEDS } from "../tokens";
import type { RegisterData } from "./calendarTypes";

/** Whether a session's register should have been taken by `now`: two hours after its end (decision 129). */
export const registerDue = (p: Pick<Practice, "endsAt">, now: Date): boolean => now.getTime() >= p.endsAt.getTime() + NEEDS.registerAfterMs;

export const MARK_ORDER: RegisterMark[] = ["present", "late", "absent", "excused"];
export const MARK_LABEL: Record<RegisterMark, string> = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" };

export interface RegisterRowData {
  member: ClubMember;
  /** What they said and did: "Said available · checked in 17:22". */
  line: string;
  /** Started on a mark from a session posted that day, not yet saved. */
  isSuggested: boolean;
  /** "You changed Present → Late at 17:45". */
  changeLine: string | null;
}

export interface RegisterState {
  rows: RegisterRowData[];
  /** Where each row starts: its saved mark, or one from what the rower said and did. */
  starting: Record<string, RegisterMark>;
  saved: Record<string, RegisterMark>;
  squadText: string;
}

export function buildRegister(data: RegisterData): RegisterState {
  const { practice } = data;
  const byUser = new Map(data.responses.map((r) => [r.userId, r] as const));
  const saved: Record<string, RegisterMark> = {};
  for (const m of data.marks) saved[m.userId] ??= m.mark;
  const logByUser = new Map<string, typeof data.log>();
  for (const e of data.log) logByUser.set(e.userId, [...(logByUser.get(e.userId) ?? []), e]);
  const names: Record<string, string> = { ...data.setterNames, [data.viewerId]: "You" };

  const starting: Record<string, RegisterMark> = {};
  const rows = data.members.map((member): RegisterRowData => {
    const response = byUser.get(member.id);
    const didPost = data.posted.has(member.id);
    const start = startingMark(response?.answer ?? null, response?.checkedInAt != null, didPost);
    const mark = saved[member.id] ?? start.mark;
    if (mark) starting[member.id] = mark;
    const change = lastChange(logByUser.get(member.id) ?? []);
    const setter = change?.to.setBy ? names[change.to.setBy] : undefined;
    return {
      member,
      line: registerLine(response?.answer ?? null, response?.reason ?? null, response?.checkedInAt ?? null, didPost),
      isSuggested: saved[member.id] === undefined && start.isSuggested,
      changeLine: change ? `${setter ?? "A coach"} changed ${MARK_LABEL[change.from]} → ${MARK_LABEL[change.to.mark]} at ${time(change.to.setAt)}` : null,
    };
  });
  const squadText = practice.squadIds.length === 0
    ? "Whole club"
    : data.squads.filter((s) => practice.squadIds.includes(s.id)).map((s) => s.name).join(", ");
  return { rows, starting, saved, squadText };
}

export function count(rows: RegisterRowData[], marks: Record<string, RegisterMark>, mark: RegisterMark): number {
  return rows.filter((r) => marks[r.member.id] === mark).length;
}

export const sameMarks = (a: Record<string, RegisterMark>, b: Record<string, RegisterMark>): boolean => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => a[k] === b[k]);
};

/** What Save sends: every row whose mark differs from the saved one (null clears), and every suggested row left alone
 * ("Save means this register is right"). */
export function changesToSave(
  rows: RegisterRowData[], marks: Record<string, RegisterMark>, saved: Record<string, RegisterMark>,
): Record<string, RegisterMark | null> {
  const changes: Record<string, RegisterMark | null> = {};
  for (const row of rows) {
    const id = row.member.id;
    if (marks[id] !== saved[id]) changes[id] = marks[id] ?? null;
  }
  for (const row of rows) {
    const id = row.member.id;
    if (row.isSuggested && !(id in changes)) changes[id] = marks[id] ?? null;
  }
  return changes;
}
