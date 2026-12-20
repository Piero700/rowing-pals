// Needs doing's Payments lines (decision 137), as plain data for coach/needs to show: a fee past its day with people who
// haven't paid ("Remind the 6"), and people who say they've paid, to check against the bank ("Check payments").
// Only for admins: everyone else gets none.
import type { SupabaseClient } from "@supabase/supabase-js";
import { dayText } from "../rules/calendarRules";
import { feeSums, dayWithYear, isRemindable } from "./feeRules";
import { loadFees, loadPaymentsAccess } from "./feeService";
import type { Fee } from "./feeTypes";

export type FeeNeedKind = "feeOverdue" | "feeSaysPaid";

export interface FeeNeedLine {
  /** Unique, and the same across loads while it's about the same fee. */
  key: string;
  kind: FeeNeedKind;
  feeId: string;
  /** The fee's name, in bold on the line. */
  title: string;
  /** How many people it's about. */
  count: number;
  /** "6 people haven't paid · was due Fri 11 Dec", "2 say they've paid · check and confirm". */
  text: string;
  /** The line's one button: "Remind the 6" calls remindFee(client, feeId, userIds); "Check payments" opens `to`. */
  action: "remind" | "open";
  actionLabel: string;
  /** The fee's page, filtered to the people the line is about. */
  to: string;
  /** Who it's about (for Remind, and for a ✓ to hold only while they're the same people). */
  userIds: string[];
  /** A ✓ holds while this is unchanged. */
  stamp: string;
}

/** The address of a fee, filtered to some of its people. */
export const feeLink = (feeId: string, show?: string): string => `/payments/${encodeURIComponent(feeId)}${show ? `?show=${show}` : ""}`;

/** The lines for these fees on `today` ("YYYY-MM-DD"), overdue ones first. */
export function feeNeedLines(fees: readonly Fee[], today: string): FeeNeedLine[] {
  const overdue: FeeNeedLine[] = [];
  const says: FeeNeedLine[] = [];
  for (const fee of fees) {
    const sums = feeSums(fee.members);
    if (fee.dueOn !== null && fee.dueOn < today && sums.toRemind > 0) {
      const ids = fee.members.filter(isRemindable).map((m) => m.userId).sort();
      const n = ids.length;
      overdue.push({
        key: `fee-overdue:${fee.id}`, kind: "feeOverdue", feeId: fee.id, title: fee.title, count: n,
        text: `${n === 1 ? "1 person hasn’t" : `${n} people haven’t`} paid · was due ${dayWithYear(fee.dueOn, today)}`,
        action: "remind", actionLabel: `Remind the ${n}`, to: feeLink(fee.id, "owed"), userIds: ids, stamp: `${fee.dueOn}|${ids.join(",")}`,
      });
    }
    if (sums.saysPaid > 0) {
      const ids = fee.members.filter((m) => m.status === "says_paid").map((m) => m.userId).sort();
      const n = ids.length;
      says.push({
        key: `fee-says-paid:${fee.id}`, kind: "feeSaysPaid", feeId: fee.id, title: fee.title, count: n,
        text: `${n === 1 ? "1 says they’ve" : `${n} say they’ve`} paid · check and confirm`,
        action: "open", actionLabel: "Check payments", to: feeLink(fee.id, "says_paid"), userIds: ids, stamp: ids.join(","),
      });
    }
  }
  const byDue = (a: FeeNeedLine, b: FeeNeedLine) => {
    const due = (l: FeeNeedLine) => fees.find((f) => f.id === l.feeId)?.dueOn ?? "";
    return due(a).localeCompare(due(b)) || a.title.localeCompare(b.title, "en-GB");
  };
  return [...overdue.sort(byDue), ...says.sort(byDue)];
}

/** Reads the club's fees and gives their lines: none for someone who isn't an admin, or before the migration has run. */
export async function loadFeeNeedLines(client: SupabaseClient, clubId: string, now: Date = new Date()): Promise<FeeNeedLine[]> {
  if (!(await loadPaymentsAccess(client, clubId))) return [];
  const fees = await loadFees(client, clubId);
  return fees === null ? [] : feeNeedLines(fees, dayText(now));
}
