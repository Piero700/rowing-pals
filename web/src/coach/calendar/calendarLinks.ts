// Where each thing on the Calendar leads. The editors and pages behind them are built in later tasks (the practice
// editor 1.5, Who's available 1.6, the register 1.7, events 1.9, Share week 1.10, boats 2.x, land sessions 4.x).
import { dayText } from "../rules/calendarRules";
import type { PracticeKind } from "../rules/calendarTypes";

const boatQuery = (outingId: string, boatId: string | null, withIds: string[]): string =>
  `outing=${outingId}&boat=${boatId ?? "new"}${withIds.length > 0 ? `&with=${withIds.join(",")}` : ""}`;

export const links = {
  day: (day: Date) => `/calendar/${dayText(day)}`,
  newPractice: (day: Date, kind: PracticeKind = "practice") => `/calendar/practice/new?day=${dayText(day)}&kind=${kind}`,
  newOuting: (day: Date) => `/calendar/practice/new?day=${dayText(day)}&kind=outing`,
  /** The week with one session open. */
  dayWith: (day: Date, session: string) => `/calendar/${dayText(day)}?session=${session}`,
  /** A session's own page (decision 130), on one of its tabs or the one for now. */
  session: (id: string, tab?: "coming" | "boats" | "register" | "results" | "notes") => `/session/${id}${tab ? `?tab=${tab}` : ""}`,
  /** An erg session's page; one that asks rowers opens as the session it asks for. */
  ergSession: (workoutId: string) => `/session/erg/${workoutId}`,
  /** `day` is the practice's own day: the Calendar beside the editor shows that month. */
  editPractice: (id: string, day?: Date) => `/calendar/practice/${id}${day ? `?day=${dayText(day)}` : ""}`,
  /** Edit from the session's own page, and back to it once saved. */
  editSession: (id: string, day: Date) => `/calendar/practice/${id}?day=${dayText(day)}&back=session`,
  register: (id: string) => `/session/${id}?tab=register`,
  availability: "/calendar/available",
  /** Who's available on the week holding `day`. */
  availableWeek: (day: Date) => `/calendar/available?week=${dayText(day)}`,
  attendance: "/calendar/attendance",
  /** Attendance on its 4 weeks, as This week counts it. */
  attendanceWeeks: "/calendar/attendance?span=weeks",
  shareWeek: "/calendar/share",
  event: (id: string) => `/calendar/event/${id}`,
  /** `day` is the event's first day: the Calendar beside the editor shows that month. */
  editEvent: (id: string, day?: Date) => `/calendar/event/${id}/edit${day ? `?day=${dayText(day)}` : ""}`,
  newEvent: (day: Date, kind: "race" | "event") => `/calendar/event/new?day=${dayText(day)}&kind=${kind}`,
  /** Crew boats for a race, on the race's own page. */
  crewBoats: (eventId: string) => `/calendar/event/${eventId}#boats`,
  /** Plan boats for a session, on its Boats tab. */
  planBoats: (practiceId: string) => `/session/${practiceId}?tab=boats`,
  rowers: "/rowers",
  rower: (id: string) => `/rowers/${id}`,
  /** A rower's PB history at one test (the test's `distance_key`). */
  pbHistory: (id: string, test: string) => `/rowers/${id}/pb/${encodeURIComponent(test)}`,
  /** One of a rower's posts. */
  post: (id: string, sessionId: string) => `/rowers/${id}/post/${sessionId}`,
  /** Compare with this rower ticked (Compare). */
  compareWith: (id: string) => `/compare?with=${id}`,
  /** Compare with this rower ticked and the page scrolled to Pieces (Needs doing's See pieces). */
  comparePieces: (id: string) => `/compare?with=${id}&pieces=1`,
  /** A rower's test score form. */
  newTestScore: (id: string) => `/rowers/${id}/test/new`,
  /** A new water session with these rowers at the top of the crewing picker (Compare → Crew a boat with these). */
  crewWith: (ids: string[]) => `/boats/new?with=${ids.join(",")}`,
  boats: "/boats",
  /** An outing by its boats' own id: opens the session or race it belongs to. */
  waterSession: (id: string) => `/boats/session/${id}`,
  /** The club's saved crews. */
  savedCrews: "/boats?tab=saved",
  /** Crewing a boat on its session's or race's own page (decision 130); no boat (`null`) is a new one. */
  boatInSession: (practiceId: string, outingId: string, boatId: string | null, withIds: string[] = []) =>
    `/session/${practiceId}?tab=boats&${boatQuery(outingId, boatId, withIds)}`,
  boatInRace: (eventId: string, outingId: string, boatId: string | null, withIds: string[] = []) =>
    `/calendar/event/${eventId}?${boatQuery(outingId, boatId, withIds)}#boats`,
  /** A boat by its outing's own id, which opens on the page the outing belongs to; no boat (`null`) is a new one. `with` puts those rowers at the top of the picker (Compare). */
  sessionBoat: (sessionId: string, boatId: string | null, withIds: string[] = []) =>
    `/boats/session/${sessionId}/boat/${boatId ?? "new"}${withIds.length > 0 ? `?with=${withIds.join(",")}` : ""}`,
  /** A saved boat; no id is a new one. */
  savedBoat: (id: string | null) => `/boats/saved/${id ?? "new"}`,
  newWaterSession: (day: Date) => `/boats/new?day=${dayText(day)}`,
  workouts: "/workouts",
  /** An erg session's results. */
  workout: (id: string) => `/session/erg/${id}?tab=results`,
  editWorkout: (id: string) => `/workouts/${id}/edit`,
  /** The notebook of past notepads. */
  notebook: "/notepad/notebook",
  /** One rower's line across the notebook. */
  notebookRower: (id: string) => `/notepad/notebook/rower/${id}`,
  newWorkout: (day: Date) => `/workouts/new?day=${dayText(day)}`,
  notepad: (workoutId: string) => `/notepad?workout=${workoutId}`,
};
