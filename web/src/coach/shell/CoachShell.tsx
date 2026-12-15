import type { ReactNode } from "react";
import { Navigate, Route, Routes, useParams, useSearchParams } from "react-router-dom";
import { AnnouncementsPage } from "../announcements/AnnouncementsPage";
import { AttendancePage } from "../calendar/AttendancePage";
import { CalendarPage } from "../calendar/CalendarPage";
import { CalendarPageV2 } from "../calendar/v2/CalendarPageV2";
import { EventEditor } from "../calendar/EventEditor";
import { EventPage } from "../calendar/EventPage";
import { PracticeEditor } from "../calendar/PracticeEditor";
import { RegisterPage } from "../calendar/RegisterPage";
import { ShareWeekPage } from "../share/ShareWeekPage";
import { WhosAvailablePage } from "../calendar/WhosAvailablePage";
import { BoatsPage } from "../boats/BoatsPage";
import { ChallengesPage } from "../challenges/ChallengesPage";
import { ClubPage } from "../club/ClubPage";
import { ClubPageV2 } from "../club/v2/ClubPageV2";
import { ComparePage } from "../compare/ComparePage";
import { WorkoutsPage } from "../workouts/WorkoutsPage";
import { RowersPage } from "../rowers/RowersPage";
import { RowersPageV2 } from "../rowers/v2/RowersPageV2";
import { NeedsYouProvider } from "../needs/NeedsYouContext";
import { NeedsYouPage } from "../needs/NeedsYouPage";
import { NeedsYouPageV2 } from "../needs/v2/NeedsYouPageV2";
import { ClubOverviewPage } from "../overview/ClubOverviewPage";
import { NotebookPage } from "../notepad/NotebookPage";
import { NotebookRowerPage } from "../notepad/NotebookRowerPage";
import { NotepadPage } from "../notepad/NotepadPage";
import { ProfilePage } from "../profile/ProfilePage";
import { ByVersion } from "../version/ByVersion";
import { VersionProvider, useVersion } from "../version/VersionContext";
import { SideBar } from "./SideBar";
import { useWide } from "./useWide";

/** An editor on a Calendar address: in the Calendar's right column beside the month on a wide window, a page of its own
 * on a narrow one. The editor is keyed by what it edits, so one practice never shows over another. The race and event
 * editor and page take the same slot. */
function InCalendarSlot({ clubId, wide, children }: { clubId: string; wide: boolean; children: (key: string) => ReactNode }) {
  const key = useParams().id ?? "new";
  const editor = children(key);
  if (!wide) return <>{editor}</>;
  return <ByVersion old={<CalendarPage clubId={clubId} editor={editor} />} new={<CalendarPageV2 clubId={clubId} editor={editor} />} />;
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
export function CoachShell(props: { name: string; clubName?: string | null; clubId?: string | null; onClubChanged?: () => void; onSignedOut?: () => void }) {
  return (
    <VersionProvider>
      <CoachShellFrame {...props} />
    </VersionProvider>
  );
}

function CoachShellFrame({ name, clubName = null, clubId = null, onClubChanged, onSignedOut }: { name: string; clubName?: string | null; clubId?: string | null; onClubChanged?: () => void; onSignedOut?: () => void }) {
  const wide = useWide();
  const { version, colours } = useVersion();
  return (
    <NeedsYouProvider clubId={clubId}>
    <div className={"coach-shell" + (version === "new" ? " coach-v2" : "")} data-colours={version === "new" ? colours : undefined}>
      <SideBar name={name} clubName={clubName} wide={wide} />
      <main className="coach-main">
        <Routes>
          <Route path="/profile" element={<ProfilePage clubName={clubName} onSignedOut={onSignedOut} />} />
          {clubId && (
            <>
              <Route path="/" element={<ByVersion old={<NeedsYouPage />} new={<NeedsYouPageV2 clubId={clubId} />} />} />
              {version === "new" && <Route path="/club-overview" element={<ClubOverviewPage clubId={clubId} />} />}
              <Route path="/calendar" element={<ByVersion old={<CalendarPage clubId={clubId} />} new={<CalendarPageV2 clubId={clubId} />} />} />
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
              <Route path="/rowers/*" element={<ByVersion old={<RowersPage clubId={clubId} clubName={clubName} />} new={<RowersPageV2 clubId={clubId} clubName={clubName} />} />} />
              <Route path="/compare" element={<ComparePage clubId={clubId} />} />
              <Route path="/announcements/*" element={<AnnouncementsPage clubId={clubId} />} />
              <Route path="/notepad" element={<NotepadRoute clubId={clubId} />} />
              <Route path="/notepad/notebook" element={<NotebookPage clubId={clubId} />} />
              <Route path="/notepad/notebook/rower/:id" element={<NotebookRowerRoute clubId={clubId} />} />
              <Route path="/club" element={<ByVersion old={<ClubPage clubId={clubId} clubName={clubName} onClubGone={onClubChanged} onClubChanged={onClubChanged} />} new={<ClubPageV2 clubId={clubId} clubName={clubName} onClubGone={onClubChanged} onClubChanged={onClubChanged} />} />} />
              <Route path="/challenges/*" element={<ChallengesPage clubId={clubId} />} />
              <Route path="/calendar/register/:id" element={<RegisterPage />} />
              <Route path="/calendar/:day" element={<ByVersion old={<CalendarPage clubId={clubId} />} new={<CalendarPageV2 clubId={clubId} />} />} />
            </>
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
    </NeedsYouProvider>
  );
}
