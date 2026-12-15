// Share results (ShareWeekSheet in workout mode; decisions 110, 130): the dark card for one erg session, no names, its
// pieces one row each, with the squad's averages once there are results. The box itself is the one Share week uses.
import { useMemo } from "react";
import type { CoachWorkout } from "../rules/calendarTypes";
import { resultRows, workoutRows, workoutSubheading } from "../rules/shareCardRules";
import { SharePictureDialog } from "../share/SharePictureDialog";

/** "rowing-pals-workout-2026-12-14.png". */
export const workoutFilename = (workout: Pick<CoachWorkout, "workoutDate">): string => `rowing-pals-workout-${workout.workoutDate}.png`;

export function ShareWorkoutDialog({
  workout, clubName, squads, averages, onClose,
}: {
  workout: CoachWorkout; clubName: string; squads: Record<string, string>;
  /** The squad's average on each rep; null before there are enough to share. Must keep its identity between renders. */
  averages: readonly (number | null)[] | null; onClose: () => void;
}) {
  const picture = useMemo(
    () => ({ heading: workout.title, subheading: workoutSubheading(workout, clubName, squads), rows: averages ? resultRows(workout, averages) : workoutRows(workout), signUp: averages === null }),
    [workout, clubName, squads, averages],
  );
  return <SharePictureDialog title="Share results" picture={picture} filename={workoutFilename(workout)} onClose={onClose} />;
}
