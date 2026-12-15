import { useState, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useParams, useSearchParams } from "react-router-dom";
import { AnnouncementsPage } from "../announcements/AnnouncementsPage";
import { AttendancePage } from "../calendar/AttendancePage";
import { WeekPage } from "../calendar/v2/WeekPage";
import { EventEditor } from "../calendar/EventEditor";
import { EventPage } from "../calendar/EventPage";
import { links } from "../calendar/calendarLinks";
import { withFilterQuery } from "../shared/coachFilter";
import { PracticeEditor } from "../calendar/PracticeEditor";
import { ShareWeekPage } from "../share/ShareWeekPage";
import { WhosAvailablePage } from "../calendar/WhosAvailablePage";
import { BoatsPage } from "../boats/BoatsPage";
import { ChallengesPage } from "../challenges/ChallengesPage";
import { ClubPageV2 } from "../club/v2/ClubPageV2";
import { WorkoutsPage } from "../workouts/WorkoutsPage";
import { RowersPageV2 } from "../rowers/v2/RowersPageV2";
import { NeedsYouProvider } from "../needs/NeedsYouContext";
import { ProfilePage } from "../profile/ProfilePage";
import { Announcer } from "../shared/announce";
import { usePageTitle } from "./pageTitle";
import { ErgSessionPage, SessionPage } from "../session/SessionPage";
import { SideBar } from "./SideBar";
import { useWide } from "./useWide";
import { PANEL_STACK_PX } from "../tokens";

/** An editor on a Calendar address: beside This week's day list where there is room for both (1200 px), a page of its own
 * below that. The editor is keyed by what it edits, so one practice never shows over another. The race and event
 * editor and page take the same slot. */
function InCalendarSlot({ clubId, children }: { clubId: string; children: (key: string) => ReactNode }) {
  const key = useParams().id ?? "new";
  const editor = children(key);
  // Decided when it opens: turning an iPad with a form half filled must not swap the page under it and lose what's typed.
  const [beside] = useState(() => window.innerWidth >= PANEL_STACK_PX);
  if (!beside) return <>{editor}</>;
  return <WeekPage clubId={clubId} editor={editor} />;
}

/** A race or event beside the week; with one of its boats open, the whole page, to crew it. */
function EventRoute({ clubId }: { clubId: string }) {
  const id = useParams().id ?? "";
  const crewing = useSearchParams()[0].has("boat");
  if (crewing) return <EventPage key={id} clubId={clubId} />;
  return <InCalendarSlot clubId={clubId}>{(k) => <EventPage key={k} clubId={clubId} />}</InCalendarSlot>;
}

/** The Notepad's and the Notebook's old addresses (decision 130): a session's results, and Sessions & results. */
function NotepadAddress() {
  const workoutId = useSearchParams()[0].get("workout");
  return <Navigate to={workoutId ? links.workout(workoutId) : links.workouts} replace />;
}

function NotebookRowerAddress() {
  return <Navigate to={links.rowerResults(useParams().id ?? "")} replace />;
}

/** A session's page, keyed by it so one never shows over another. */
function SessionRoute({ clubId, clubName }: { clubId: string; clubName: string | null }) {
  const id = useParams().id ?? "";
  return <SessionPage key={id} practiceId={id} clubId={clubId} clubName={clubName} />;
}

function ErgSessionRoute({ clubId, clubName }: { clubId: string; clubName: string | null }) {
  const id = useParams().id ?? "";
  return <ErgSessionPage key={id} workoutId={id} clubId={clubId} clubName={clubName} />;
}

/** The register's old address. */
function RegisterAddress() {
  return <Navigate to={links.register(useParams().id ?? "")} replace />;
}

/** Compare is part of Rowers (decision 130): its old address keeps the rower ticked and the squad, and its pieces are in
 *  Sessions & results. */
function CompareAddress() {
  const params = new URLSearchParams(useLocation().search);
  const rower = params.get("with");
  if (rower && params.get("pieces") === "1") return <Navigate to={links.rowerResults(rower)} replace />;
  return <Navigate to={withFilterQuery(rower ? links.compareWith(rower) : links.rowers, params.toString())} replace />;
}

/** The signed-in coach's frame: side bar on the left, the chosen screen in the main area. */
export function CoachShell({ name, clubName = null, clubId = null, onClubChanged, onSignedOut }: { name: string; clubName?: string | null; clubId?: string | null; onClubChanged?: () => void; onSignedOut?: () => void }) {
  const wide = useWide();
  usePageTitle();
  return (
    <NeedsYouProvider clubId={clubId}>
    <div className="coach-shell coach-v2">
      <SideBar name={name} clubName={clubName} wide={wide} />
      <main className="coach-main">
        <Routes>
          <Route path="/profile" element={<ProfilePage clubName={clubName} onSignedOut={onSignedOut} />} />
          {clubId && (
            <>
              <Route path="/" element={<WeekPage clubId={clubId} />} />
              <Route path="/club-overview" element={<Navigate to="/" replace />} />
              <Route path="/calendar" element={<WeekPage clubId={clubId} />} />
              <Route path="/calendar/practice/new" element={<InCalendarSlot clubId={clubId}>{(k) => <PracticeEditor key={k} clubId={clubId} />}</InCalendarSlot>} />
              <Route path="/calendar/practice/:id" element={<InCalendarSlot clubId={clubId}>{(k) => <PracticeEditor key={k} clubId={clubId} />}</InCalendarSlot>} />
              <Route path="/calendar/event/new" element={<InCalendarSlot clubId={clubId}>{(k) => <EventEditor key={k} clubId={clubId} />}</InCalendarSlot>} />
              <Route path="/calendar/event/:id/edit" element={<InCalendarSlot clubId={clubId}>{(k) => <EventEditor key={k} clubId={clubId} />}</InCalendarSlot>} />
              <Route path="/calendar/event/:id" element={<EventRoute clubId={clubId} />} />
              <Route path="/calendar/available" element={<WhosAvailablePage clubId={clubId} />} />
              <Route path="/calendar/share" element={<ShareWeekPage clubId={clubId} clubName={clubName} />} />
              <Route path="/calendar/attendance" element={<AttendancePage clubId={clubId} />} />
              <Route path="/boats/*" element={<BoatsPage clubId={clubId} />} />
              <Route path="/workouts/*" element={<WorkoutsPage clubId={clubId} />} />
              <Route path="/rowers/*" element={<RowersPageV2 clubId={clubId} clubName={clubName} />} />
              <Route path="/compare" element={<CompareAddress />} />
              <Route path="/announcements/*" element={<AnnouncementsPage clubId={clubId} />} />
              <Route path="/notepad" element={<NotepadAddress />} />
              <Route path="/notepad/notebook" element={<NotepadAddress />} />
              <Route path="/notepad/notebook/rower/:id" element={<NotebookRowerAddress />} />
              <Route path="/club" element={<ClubPageV2 clubId={clubId} clubName={clubName} onClubGone={onClubChanged} onClubChanged={onClubChanged} />} />
              <Route path="/challenges/*" element={<ChallengesPage clubId={clubId} />} />
              <Route path="/calendar/register/:id" element={<RegisterAddress />} />
              <Route path="/session/erg/:id" element={<ErgSessionRoute clubId={clubId} clubName={clubName} />} />
              <Route path="/session/:id" element={<SessionRoute clubId={clubId} clubName={clubName} />} />
              <Route path="/calendar/:day" element={<WeekPage clubId={clubId} />} />
            </>
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Announcer />
    </div>
    </NeedsYouProvider>
  );
}
