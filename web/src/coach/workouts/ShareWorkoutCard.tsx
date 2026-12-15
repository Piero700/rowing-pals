// Share workout (ShareWeekSheet in workout mode; decision 110): the dark card for one workout, no names, its pieces one
// row each and the sign-up footer; the box itself is the one Share week uses.
import { useMemo } from "react";
import type { CoachWorkout } from "../rules/calendarTypes";
import { workoutRows, workoutSubheading } from "../rules/shareCardRules";
import { SharePictureDialog } from "../share/SharePictureDialog";

/** "rowing-pals-workout-2026-12-14.png". */
export const workoutFilename = (workout: Pick<CoachWorkout, "workoutDate">): string => `rowing-pals-workout-${workout.workoutDate}.png`;

export function ShareWorkoutDialog({
  workout, clubName, squads, onClose,
}: { workout: CoachWorkout; clubName: string; squads: Record<string, string>; onClose: () => void }) {
  const picture = useMemo(
    () => ({ heading: workout.title, subheading: workoutSubheading(workout, clubName, squads), rows: workoutRows(workout) }),
    [workout, clubName, squads],
  );
  return <SharePictureDialog title="Share erg session" picture={picture} filename={workoutFilename(workout)} onClose={onClose} />;
}
