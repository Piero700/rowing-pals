import { Navigate, Route, Routes } from "react-router-dom";
import { CalendarPage } from "../calendar/CalendarPage";
import { PracticeEditor } from "../calendar/PracticeEditor";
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
  { path: "/profile", title: "Profile" },
];

/** The signed-in coach's frame: side bar on the left, the chosen screen in the main area. */
export function CoachShell({ name, clubName = null, clubId = null }: { name: string; clubName?: string | null; clubId?: string | null }) {
  const wide = useWide();
  return (
    <div className="coach-shell">
      <SideBar name={name} clubName={clubName} wide={wide} />
      <main className="coach-main">
        <Routes>
          {SCREENS.filter((s) => !(clubId && s.path === "/calendar")).map((s) => (
            <Route key={s.path} path={s.path} element={<Placeholder title={s.title} />} />
          ))}
          {clubId && (
            <>
              <Route path="/calendar" element={<CalendarPage clubId={clubId} />} />
              <Route path="/calendar/practice/new" element={<PracticeEditor clubId={clubId} />} />
              <Route path="/calendar/practice/:id" element={<PracticeEditor clubId={clubId} />} />
              <Route path="/calendar/:day" element={<CalendarPage clubId={clubId} />} />
            </>
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
