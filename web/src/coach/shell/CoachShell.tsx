import { useRef, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useOutlet, useParams, useSearchParams } from "react-router-dom";
import { AnnouncementsPage } from "../announcements/AnnouncementsPage";
import { AttendancePage } from "../calendar/AttendancePage";
import { WeekPage } from "../calendar/v2/WeekPage";
import { EventEditor } from "../calendar/EventEditor";
import { links } from "../calendar/calendarLinks";
import { withFilterQuery } from "../shared/coachFilter";
import { PracticeEditor } from "../calendar/PracticeEditor";
import { ShareWeekPage } from "../share/ShareWeekPage";
import { WhosAvailablePage } from "../calendar/WhosAvailablePage";
import { BoatsPage } from "../boats/BoatsPage";
import { ChallengesPage } from "../challenges/ChallengesPage";
import { ClubPageV2 } from "../club/v2/ClubPageV2";
import { LandSessionEditor } from "../workouts/LandSessionEditor";
import { WorkoutsPage } from "../workouts/WorkoutsPage";
import { RowersPageV2 } from "../rowers/v2/RowersPageV2";
import { NeedsYouProvider } from "../needs/NeedsYouContext";
import { ProfilePage } from "../profile/ProfilePage";
import { PaymentsPage } from "../payments/PaymentsPage";
import { RacesPage } from "../races/RacesPage";
import { Announcer } from "../shared/announce";
import { usePageTitle } from "./pageTitle";
import { ErgSessionPage, SessionPage } from "../session/SessionPage";
import { SideBar } from "./SideBar";
import { CoachTour } from "../../tour/CoachTour";
import { useWide } from "./useWide";
import { PANEL_STACK_PX } from "../tokens";
import type { StaffAccess } from "../gate/coachGate";

/** A form or event page on a Calendar address, and a race's boat, which needs the whole page to crew it. */
const IN_PANEL = /^\/calendar\/(practice|event|erg)\//;

/** This week, with whatever its address opens beside it (decision 136): one page for every Calendar address, so the week
 * stays as it is while a form comes and goes. A narrow window shows the form as a page of its own. */
function CalendarLayout({ clubId }: { clubId: string }) {
  const { pathname } = useLocation();
  const crewing = useSearchParams()[0].has("boat");
  const child = useOutlet();
  const open = IN_PANEL.test(pathname) ? pathname : null;
  // Decided when it opens: turning an iPad with a form half filled must not swap the page under it and lose what's typed.
  const decided = useRef<{ open: string | null; beside: boolean }>({ open: null, beside: true });
  if (decided.current.open !== open) decided.current = { open, beside: window.innerWidth >= PANEL_STACK_PX };
  if (open !== null && (crewing || !decided.current.beside)) return <>{child}</>;
  return <WeekPage clubId={clubId} editor={open === null ? undefined : child} />;
}

/** One session's form never shows over another's, nor one day's new form over another day's. */
function Keyed({ children }: { children: (key: string) => ReactNode }) {
  const id = useParams().id;
  const query = useSearchParams()[0];
  return <>{children(id ?? `new ${query.get("day")} ${query.get("kind")}`)}</>;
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

/** A race's or event's old address (decision 137): its own page under Races, keeping a boat being crewed and #boats. */
function EventAddress() {
  const { search, hash } = useLocation();
  return <Navigate to={`/races/${encodeURIComponent(useParams().id ?? "")}${search}${hash}`} replace />;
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
export function CoachShell({ name, clubName = null, clubId = null, limited = null, onClubChanged, onSignedOut }: {
  name: string; clubName?: string | null; clubId?: string | null;
  /** Not a coach (decision 137): an admin gets only Payments and Club, the safety officer only Club. */
  limited?: StaffAccess | null;
  onClubChanged?: () => void; onSignedOut?: () => void;
}) {
  const wide = useWide();
  usePageTitle();
  if (limited) {
    return (
      <NeedsYouProvider clubId={null}>
      <div className="coach-shell coach-v2">
        <SideBar name={name} clubName={clubName} wide={wide} clubId={clubId} limited={limited} />
        <main className="coach-main">
          <Routes>
            <Route path="/profile" element={<ProfilePage clubName={clubName} onSignedOut={onSignedOut} />} />
            {clubId && limited === "admin" && <Route path="/payments/*" element={<PaymentsPage clubId={clubId} />} />}
            {clubId && <Route path="/club" element={<ClubPageV2 clubId={clubId} clubName={clubName} onClubGone={onClubChanged} onClubChanged={onClubChanged} />} />}
            <Route path="*" element={<Navigate to={limited === "admin" ? "/payments" : "/club"} replace />} />
          </Routes>
        </main>
        <Announcer />
      </div>
      </NeedsYouProvider>
    );
  }
  return (
    <NeedsYouProvider clubId={clubId}>
    <div className="coach-shell coach-v2">
      <SideBar name={name} clubName={clubName} wide={wide} clubId={clubId} />
      <main className="coach-main">
        <Routes>
          <Route path="/profile" element={<ProfilePage clubName={clubName} onSignedOut={onSignedOut} />} />
          {clubId && (
            <>
              <Route element={<CalendarLayout clubId={clubId} />}>
                <Route path="/" element={null} />
                <Route path="/calendar" element={null} />
                <Route path="/calendar/:day" element={null} />
                <Route path="/calendar/practice/new" element={<Keyed>{(k) => <PracticeEditor key={k} clubId={clubId} />}</Keyed>} />
                <Route path="/calendar/practice/:id" element={<Keyed>{(k) => <PracticeEditor key={k} clubId={clubId} />}</Keyed>} />
                <Route path="/calendar/erg/new" element={<Keyed>{(k) => <LandSessionEditor key={k} clubId={clubId} workoutId={null} inWeek />}</Keyed>} />
                <Route path="/calendar/erg/:id" element={<Keyed>{(k) => <LandSessionEditor key={k} clubId={clubId} workoutId={k} inWeek />}</Keyed>} />
                <Route path="/calendar/event/new" element={<Keyed>{(k) => <EventEditor key={k} clubId={clubId} />}</Keyed>} />
                <Route path="/calendar/event/:id/edit" element={<Keyed>{(k) => <EventEditor key={k} clubId={clubId} />}</Keyed>} />
              </Route>
              <Route path="/calendar/event/:id" element={<EventAddress />} />
              <Route path="/races/*" element={<RacesPage clubId={clubId} />} />
              <Route path="/payments/*" element={<PaymentsPage clubId={clubId} />} />
              <Route path="/club-overview" element={<Navigate to="/" replace />} />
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
            </>
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Announcer />
      {/* The first-time tour (decision 137): once per person, and again from Profile. */}
      {clubId && <CoachTour clubId={clubId} />}
    </div>
    </NeedsYouProvider>
  );
}
