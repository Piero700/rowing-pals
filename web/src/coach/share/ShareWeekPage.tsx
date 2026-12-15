import { useNavigate } from "react-router-dom";
import { CalendarPage } from "../calendar/CalendarPage";
import { CalendarPageV2 } from "../calendar/v2/CalendarPageV2";
import { ByVersion } from "../version/ByVersion";
import { ShareWeekDialog } from "./ShareWeekDialog";

/** The Calendar's "Share week" address: the Calendar (the version's own), with the dialog over it. */
export function ShareWeekPage({ clubId, clubName }: { clubId: string; clubName: string | null }) {
  const navigate = useNavigate();
  return (
    <>
      <ByVersion old={<CalendarPage clubId={clubId} />} new={<CalendarPageV2 clubId={clubId} />} />
      <ShareWeekDialog clubId={clubId} clubName={clubName} onClose={() => navigate("/calendar")} />
    </>
  );
}
