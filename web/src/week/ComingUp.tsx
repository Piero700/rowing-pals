import { GroupedCard } from "../components/GroupedCard";
import type { EventAnswer, WeekData } from "./buildWeek";
import { EventRow } from "./EventRow";

/** Races after next week that a coach is asking about, soonest first. */
export function ComingUp({ data, errors, busyId, onEvent, raceLinks = false }: {
  data: WeekData;
  raceLinks?: boolean;
  errors: Record<string, string>;
  busyId: string | null;
  onEvent: (id: string, answer: EventAnswer | null, reason?: string) => Promise<boolean>;
}) {
  const events = data.comingUp ?? [];
  if (events.length === 0) return null;
  return (
    <section className="week-day">
      <h2 className="week-day-heading">Coming up</h2>
      <GroupedCard>
        {events.map((event) => {
          const mine = data.myEventAnswers[event.id];
          return (
            <EventRow
              key={event.id}
              item={{ kind: "event", event, answer: mine?.answer ?? null, reason: mine?.reason ?? null }}
              over={false}
              showDate
              notes={data.keepsNotes ?? false}
              raceLink={raceLinks}
              error={errors[event.id] ?? null}
              busy={busyId === event.id}
              onAnswer={(a, r) => onEvent(event.id, a, r)}
            />
          );
        })}
      </GroupedCard>
    </section>
  );
}
