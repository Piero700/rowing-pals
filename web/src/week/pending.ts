import type { EventAnswer, PracticeAnswer, WeekData } from "./buildWeek";

/** An answer that couldn't be sent because there was no connection: kept, shown, and sent when there is one. */
export type Pending =
  /** `startsAt` is when it was when they answered: moved to another day, the answer isn't for it any more. */
  | { kind: "practice"; answer: PracticeAnswer | null; reason?: string; startsAt: Date }
  | { kind: "event"; answer: EventAnswer | null; reason?: string };

export const WAITING = "You’re offline. This answer is kept here and sent when you’re back online. Keep this page open.";

/** The week as the rower left it: the answers still waiting to be sent, over the ones the database has. */
export function withPending(data: WeekData, pending: Record<string, Pending>): WeekData {
  const myAnswers = { ...data.myAnswers };
  const myEventAnswers = { ...data.myEventAnswers };
  for (const [id, p] of Object.entries(pending)) {
    if (p.kind === "practice") myAnswers[id] = { checkedInAt: myAnswers[id]?.checkedInAt ?? null, answer: p.answer, reason: p.reason ?? null };
    else myEventAnswers[id] = { answer: p.answer, reason: p.reason ?? null };
  }
  return { ...data, myAnswers, myEventAnswers };
}
