import type { ReactNode } from "react";
import { Navigate, Route, Routes, useParams, useSearchParams } from "react-router-dom";
import { AnnouncementsPage } from "../announcements/AnnouncementsPage";
import { AttendancePage } from "../calendar/AttendancePage";
import { CalendarPage } from "../calendar/CalendarPage";
import { EventEditor } from "../calendar/EventEditor";
import { EventPage } from "../calendar/EventPage";
import { PracticeEditor } from "../calendar/PracticeEditor";
import { RegisterPage } from "../calendar/RegisterPage";
import { ShareWeekPage } from "../share/ShareWeekPage";
import { WhosAvailablePage } from "../calendar/WhosAvailablePage";
import { BoatsPage } from "../boats/BoatsPage";
import { ChallengesPage } from "../challenges/ChallengesPage";
import { ClubPage } from "../club/ClubPage";
import { ComparePage } from "../compare/ComparePage";
import { WorkoutsPage } from "../workouts/WorkoutsPage";
import { RowersPage } from "../rowers/RowersPage";
import { NeedsYouProvider } from "../needs/NeedsYouContext";
import { NeedsYouPage } from "../needs/NeedsYouPage";
import { NotebookPage } from "../notepad/NotebookPage";
import { NotebookRowerPage } from "../notepad/NotebookRowerPage";
import { NotepadPage } from "../notepad/NotepadPage";
import { ProfilePage } from "../profile/ProfilePage";
import { Placeholder } from "./Placeholder";
import { SideBar } from "./SideBar";
import { useWide } from "./useWide";

const SCREENS: { path: string; title: string }[] = [
  { path: "/", title: "Needs you" },
  { path: "/calendar", title: "Calendar" },
  { path: "/boats", title: "Boats" },
  { path: "/workouts", title: "Workouts" },
  { path: "/rowers", title: "Rowers" },
  { path: "/compare", title: "Compare" },
  { path: "/announcements", title: "Announcements" },
  { path: "/notepad", title: "Notepad" },
  { path: "/club", title: "Club" },
];

/** An editor on a Calendar address: in the Calendar's right column beside the month on a wide window, a page of its own
 * on a narrow one. The editor is keyed by what it edits, so one practice never shows over another. The race and event
 * editor and page take the same slot. */
function InCalendarSlot({ clubId, wide, children }: { clubId: string; wide: boolean; children: (key: string) => ReactNode }) {
  const key = useParams().id ?? "new";
  const editor = children(key);
  return wide ? <CalendarPage clubId={clubId} editor={editor} /> : <>{editor}</>;
}

/** `/notepad?workout=<id>` is that workout's notepad, keyed by it; `/notepad` alone opens the Notebook of past pages. */
function NotepadRoute({ clubId }: { clubId: string }) {
  const workoutId = useSearchParams()[0].get("workout");
  return workoutId ? <NotepadPage key={workoutId} workoutId={workoutId} clubId={clubId} /> : <Navigate to="/notepad/notebook" replace />;
}

function NotebookRowerRoute({ clubId }: { clubId: string }) {
  const id = useParams().id ?? "";
  return <NotebookRowerPage key={id} rowerId={id} clubId={clubId} />;
}

/** The signed-in coach's frame: side bar on the left, the chosen screen in the main area. */
export function CoachShell({ name, clubName = null, clubId = null, onClubChanged, onSignedOut }: { name: string; clubName?: string | null; clubId?: string | null; onClubChanged?: () => void; onSignedOut?: () => void }) {
  const wide = useWide();
  return (
    <NeedsYouProvider clubId={clubId}>
    <div className="coach-shell">
      <SideBar name={name} clubName={clubName} wide={wide} />
      <main className="coach-main">
        <Routes>
          {SCREENS.filter((s) => !(clubId && (s.path === "/" || s.path === "/calendar" || s.path === "/club" || s.path === "/boats" || s.path === "/rowers" || s.path === "/compare" || s.path === "/workouts" || s.path === "/notepad" || s.path === "/announcements"))).map((s) => (
            <Route key={s.path} path={s.path} element={<Placeholder title={s.title} />} />
          ))}
          <Route path="/profile" element={<ProfilePage clubName={clubName} onSignedOut={onSignedOut} />} />
          {clubId && (
            <>
              <Route path="/" element={<NeedsYouPage />} />
              <Route path="/calendar" element={<CalendarPage clubId={clubId} />} />
              <Route path="/calendar/practice/new" element={<InCalendarSlot clubId={clubId} wide={wide}>{(k) => <PracticeEditor key={k} clubId={clubId} />}</InCalendarSlot>} />
              <Route path="/calendar/practice/:id" element={<InCalendarSlot clubId={clubId} wide={wide}>{(k) => <PracticeEditor key={k} clubId={clubId} />}</InCalendarSlot>} />
              <Route path="/calendar/event/new" element={<InCalendarSlot clubId={clubId} wide={wide}>{(k) => <EventEditor key={k} clubId={clubId} />}</InCalendarSlot>} />
              <Route path="/calendar/event/:id/edit" element={<InCalendarSlot clubId={clubId} wide={wide}>{(k) => <EventEditor key={k} clubId={clubId} />}</InCalendarSlot>} />
              <Route path="/calendar/event/:id" element={<InCalendarSlot clubId={clubId} wide={wide}>{(k) => <EventPage key={k} clubId={clubId} />}</InCalendarSlot>} />
              <Route path="/calendar/available" element={<WhosAvailablePage clubId={clubId} />} />
              <Route path="/calendar/share" element={<ShareWeekPage clubId={clubId} clubName={clubName} />} />
              <Route path="/calendar/attendance" element={<AttendancePage clubId={clubId} />} />
              <Route path="/boats/*" element={<BoatsPage clubId={clubId} />} />
              <Route path="/workouts/*" element={<WorkoutsPage clubId={clubId} clubName={clubName} />} />
              <Route path="/rowers/*" element={<RowersPage clubId={clubId} clubName={clubName} />} />
              <Route path="/compare" element={<ComparePage clubId={clubId} />} />
              <Route path="/announcements/*" element={<AnnouncementsPage clubId={clubId} />} />
              <Route path="/notepad" element={<NotepadRoute clubId={clubId} />} />
              <Route path="/notepad/notebook" element={<NotebookPage clubId={clubId} />} />
              <Route path="/notepad/notebook/rower/:id" element={<NotebookRowerRoute clubId={clubId} />} />
              <Route path="/club" element={<ClubPage clubId={clubId} clubName={clubName} onClubGone={onClubChanged} onClubChanged={onClubChanged} />} />
              <Route path="/challenges/*" element={<ChallengesPage clubId={clubId} />} />
              <Route path="/calendar/register/:id" element={<RegisterPage />} />
              <Route path="/calendar/:day" element={<CalendarPage clubId={clubId} />} />
            </>
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
    </NeedsYouProvider>
  );
}
