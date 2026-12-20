import { GroupedCard } from "../components/GroupedCard";
import type { EventAnswer, PracticeAnswer, WeekItem } from "./buildWeek";
import { EventRow } from "./EventRow";
import { PracticeRow } from "./PracticeRow";
import { WaterRow } from "./WaterRow";
import { WorkoutRow } from "./WorkoutRow";

/** The day after its last, as the database has it. */
function isOver(lastDay: string, now: Date): boolean {
  const [y, m, d] = lastDay.split("-").map(Number);
  return now >= new Date(y, m - 1, d + 1);
}

export function DayCard({
  heading,
  items,
  now,
  notes,
  raceLinks = false,
  errors,
  busyId,
  onPractice,
  onCheckIn,
  onEvent,
}: {
  heading: string;
  items: WeekItem[];
  now: Date;
  notes: boolean;
  /** Races open their own page (decision 137). */
  raceLinks?: boolean;
  errors: Record<string, string>;
  busyId: string | null;
  onPractice: (id: string, answer: PracticeAnswer | null, reason?: string) => Promise<boolean>;
  onCheckIn: (id: string) => void;
  onEvent: (id: string, answer: EventAnswer | null, reason?: string) => Promise<boolean>;
}) {
  return (
    <section className="week-day">
      <h2 className="week-day-heading">{heading}</h2>
      <GroupedCard>
        {items.map((item) => {
          if (item.kind === "workout") return <WorkoutRow key={`w-${item.workout.id}`} workout={item.workout} />;
          if (item.kind === "water") return <WaterRow key={`s-${item.water.id}`} water={item.water} />;
          const id = item.kind === "practice" ? item.practice.id : item.event.id;
          return item.kind === "practice" ? (
            <PracticeRow
              key={id}
              item={item}
              notes={notes}
              started={item.practice.startsAt <= now}
              error={errors[id] ?? null}
              busy={busyId === id}
              onAnswer={(a, r) => onPractice(id, a, r)}
              onCheckIn={() => onCheckIn(id)}
            />
          ) : (
            <EventRow key={id} item={item} notes={notes} raceLink={raceLinks} over={isOver(item.event.lastDay, now)} error={errors[id] ?? null} busy={busyId === id} onAnswer={(a, r) => onEvent(id, a, r)} />
          );
        })}
      </GroupedCard>
    </section>
  );
}
