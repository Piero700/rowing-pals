import { canAnswerSignup, canChangeOrder, dueText, firstLine, isOverdue, leftToPay, type MyFee, placesLeft, placesText } from "./feeRules";
import { dayName } from "./goData";
import { poundsText } from "./money";
import { hasContact, type MySafety, type SafetyRules } from "./safetyService";

/** One line on the rower's To do card. */
export type ToDo =
  | { kind: "owe"; fee: MyFee; amount: string; overdue: boolean; line: string | null }
  | { kind: "signup"; fee: MyFee; amount: string | null; line: string | null; full: boolean }
  | { kind: "order"; fee: MyFee; line: string | null }
  | { kind: "contact" }
  | { kind: "br" }
  | { kind: "swim"; category: "novice" | "senior" };

export interface ToDoInput {
  fees: MyFee[] | null;
  safety: MySafety | null;
  rules: SafetyRules | null;
  category: "novice" | "senior";
  /** Crewed for, or said yes to, a race still to come. */
  racing: boolean;
  today: string;
}

/** Money owed first (the oldest due first), then sign-ups and kit orders to answer, then missing safety details. */
export function buildToDo(input: ToDoInput): ToDo[] {
  const { today } = input;
  const fees = (input.fees ?? []).filter((f) => f.forMe);
  const owed: ToDo[] = fees
    .filter((f) => f.mine && (f.mine.status === "owed" || f.mine.status === "part_paid") && leftToPay(f.mine) > 0)
    .sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") || a.title.localeCompare(b.title))
    .map((fee) => {
      const mine = fee.mine as NonNullable<MyFee["mine"]>;
      const left = leftToPay(mine);
      return {
        kind: "owe" as const,
        fee,
        amount: mine.status === "part_paid" ? `${poundsText(left)} left` : poundsText(left),
        overdue: isOverdue(fee, today),
        line: [dueText(fee.dueOn, today), firstLine(fee.howToPay)].filter(Boolean).join(" · ") || null,
      };
    });
  const signups: ToDo[] = fees
    .filter((f) => f.kind === "signup" && f.mine === null && canAnswerSignup(f, today))
    .map((fee) => {
      const left = placesLeft(fee);
      return {
        kind: "signup" as const,
        fee,
        amount: fee.amountPence === null ? null : poundsText(fee.amountPence),
        line: [fee.signupBy ? `Sign up by ${dayName(fee.signupBy)}` : null, left === null ? null : placesText(left)].filter(Boolean).join(" · ") || null,
        full: left !== null && left <= 0,
      };
    });
  const orders: ToDo[] = fees
    .filter((f) => f.kind === "pick" && f.mine === null && canChangeOrder(f, today))
    .map((fee) => ({ kind: "order" as const, fee, line: fee.signupBy ? `Closes ${dayName(fee.signupBy)}` : null }));
  const safety: ToDo[] = [];
  const { rules, safety: s } = input;
  if (rules && s) {
    if (rules.needsContact && !hasContact(s)) safety.push({ kind: "contact" });
    if (rules.needsBrToRace && input.racing && !s.brNumber.trim()) safety.push({ kind: "br" });
    if (rules.needsSwimTest && !s.swimTestOn) safety.push({ kind: "swim", category: input.category });
  }
  return [...owed, ...signups, ...orders, ...safety];
}
