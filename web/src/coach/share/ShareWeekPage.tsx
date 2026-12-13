import { useNavigate } from "react-router-dom";
import { CalendarPage } from "../calendar/CalendarPage";
import { ShareWeekDialog } from "./ShareWeekDialog";

/** The Calendar's "Share week" address: the Calendar, with the dialog over it. */
export function ShareWeekPage({ clubId, clubName }: { clubId: string; clubName: string | null }) {
  const navigate = useNavigate();
  return (
    <>
      <CalendarPage clubId={clubId} />
      <ShareWeekDialog clubId={clubId} clubName={clubName} onClose={() => navigate("/calendar")} />
    </>
  );
}
