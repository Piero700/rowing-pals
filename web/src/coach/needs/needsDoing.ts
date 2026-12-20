// Needs doing (decision 130): the lines grouped the way a coach deals with them, "9 rowers haven't answered for next week"
// rather than nine lines, without the ones somebody has ticked. The page and the side bar's number both come from here.
import type { FollowUpAssignment } from "../club/coachingTeamService";
import { filterLines } from "../shared/coachFilter";
import { NEEDS } from "../tokens";
import type { FollowUpDone } from "./followUpDoneService";
import type { NeedKind, NeedLine } from "./needsYouRules";
import { dayText } from "../rules/calendarRules";

export interface NeedGroup {
  /** Unique in the list, and the same across loads while the group is about the same thing. */
  key: string;
  kind: NeedKind;
  /** At least one; with more the group opens to them. */
  lines: NeedLine[];
  /** What it says when it holds more than one line. */
  text: string;
  /** Who all of its lines are assigned to; null for nobody. Lines assigned to different coaches are different groups. */
  assignment: FollowUpAssignment | null;
}

export interface NeedsDoing {
  open: NeedGroup[];
  /** Ticked, and still true: what Undo brings back. */
  done: NeedGroup[];
}

export interface NeedsDoingInput {
  lines: readonly NeedLine[];
  /** The squads in view; null for all. */
  view: Set<string> | null;
  /** Whether the coach narrowed to a squad themself: then a line assigned to them in another squad stays out. */
  pickedSquad: boolean;
  squadsOf: (rowerId: string) => readonly string[];
  followUps: ReadonlyMap<string, FollowUpAssignment>;
  done: ReadonlyMap<string, FollowUpDone>;
  /** The signed-in coach; "" until known. */
  myId: string;
}

/** A ✓ holds while the line still says what it said when it was ticked. */
export const isTicked = (line: NeedLine, done: ReadonlyMap<string, FollowUpDone>): boolean => done.get(line.key)?.facts === line.stamp;

/** What a line is about: lines with the same answer are one group. */
function subject(line: NeedLine): string {
  if (line.kind === "notAnswered" && line.week) return `notAnswered:${dayText(line.week.from)}`;
  if (line.kind === "boatUnfinished") return `boats:${line.sessionId}`;
  return line.kind === "comingLess" || line.kind === "notFaster" || line.kind === "noErgPosts" ? line.kind : line.key;
}

function groupText(kind: NeedKind, lines: readonly NeedLine[]): string {
  const n = lines.length;
  const first = lines[0];
  switch (kind) {
    case "notAnswered":
      return `${n} rowers haven’t answered for ${first.week?.name ?? "next week"}`;
    case "comingLess":
      return `${n} rowers came to under ${Math.round(NEEDS.attendanceBelow * 100)}% of sessions in the last ${NEEDS.weeks} weeks`;
    case "notFaster":
      return `${n} rowers’ 2k isn’t getting faster over ${NEEDS.weeks} weeks`;
    case "noErgPosts":
      return `${n} rowers have no erg posts in ${NEEDS.noErgDays} days`;
    case "boatUnfinished":
      return `${first.sessionTitle ?? "Outing"}: ${n} boats to finish`;
    default:
      return first.text;
  }
}

/** What comes first: a register nobody took, then boats, then the club's own jobs in the order draft A lists them (decision
 * 137: fees, race entries, damage, safety on outings), then answers, then the rowers to keep an eye on. */
const ORDER: NeedKind[] = [
  "registerNotTaken", "notCrewed", "boatUnfinished", "feeOverdue", "feeSaysPaid", "raceEntriesClosing", "raceBrMissing", "damage",
  "safetyTests", "launchDriver", "notAnswered", "comingLess", "notFaster", "noErgPosts",
];

function grouped(lines: readonly NeedLine[], { followUps, myId }: NeedsDoingInput): NeedGroup[] {
  const groups = new Map<string, NeedLine[]>();
  for (const line of lines) {
    const key = `${subject(line)}|${followUps.get(line.key)?.coachId ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  const result = [...groups].map(([key, members]): NeedGroup => ({
    key, kind: members[0].kind, lines: members, text: groupText(members[0].kind, members), assignment: followUps.get(members[0].key) ?? null,
  }));
  const mine = (g: NeedGroup) => (myId !== "" && g.assignment?.coachId === myId ? 0 : 1);
  // Sorting is stable: within a kind, outings stay by day and "this week" before "next week". Boats and outings not
  // crewed are one run by day.
  const rank = (g: NeedGroup) => ORDER.indexOf(g.kind === "notCrewed" ? "boatUnfinished" : g.kind);
  return result.sort((a, b) => mine(a) - mine(b) || rank(a) - rank(b));
}

/** The groups left to do and the ones ticked, under the filter. A line assigned to you stays unless you picked a squad. */
export function needsDoing(input: NeedsDoingInput): NeedsDoing {
  const { lines, view, pickedSquad, squadsOf, followUps, done, myId } = input;
  const inView = new Set(filterLines([...lines], view, squadsOf));
  const kept = lines.filter((l) => inView.has(l) || (!pickedSquad && myId !== "" && followUps.get(l.key)?.coachId === myId));
  return { open: grouped(kept.filter((l) => !isTicked(l, done)), input), done: grouped(kept.filter((l) => isTicked(l, done)), input) };
}
