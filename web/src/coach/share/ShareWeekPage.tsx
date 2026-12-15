import { useNavigate } from "react-router-dom";
import { CalendarPageV2 } from "../calendar/v2/CalendarPageV2";
import { ShareWeekDialog } from "./ShareWeekDialog";

/** The Calendar's "Share week" address: the Calendar, with the dialog over it. */
export function ShareWeekPage({ clubId, clubName }: { clubId: string; clubName: string | null }) {
  const navigate = useNavigate();
  return (
    <>
      <CalendarPageV2 clubId={clubId} />
      <ShareWeekDialog clubId={clubId} clubName={clubName} onClose={() => navigate("/calendar")} />
    </>
  );
}
