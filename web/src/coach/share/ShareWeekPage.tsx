import { useLocation, useNavigate } from "react-router-dom";
import { CalendarPageV2 } from "../calendar/v2/CalendarPageV2";
import { ShareWeekDialog } from "./ShareWeekDialog";

/** The Calendar's "Share week" address: the Calendar, with the dialog over it. */
export function ShareWeekPage({ clubId, clubName }: { clubId: string; clubName: string | null }) {
  const navigate = useNavigate();
  const { key } = useLocation();
  // Back to the page it was opened from; an address opened on its own has nothing behind it, so the Calendar.
  const close = () => (key === "default" ? navigate("/calendar") : navigate(-1));
  return (
    <>
      <CalendarPageV2 clubId={clubId} />
      <ShareWeekDialog clubId={clubId} clubName={clubName} onClose={close} />
    </>
  );
}
