import { useLocation, useNavigate } from "react-router-dom";
import { WeekPage } from "../calendar/v2/WeekPage";
import { ShareWeekDialog } from "./ShareWeekDialog";

/** This week's "Share week" address: the page, with the dialog over it. */
export function ShareWeekPage({ clubId, clubName }: { clubId: string; clubName: string | null }) {
  const navigate = useNavigate();
  const { key } = useLocation();
  // Back to the page it was opened from; an address opened on its own has nothing behind it, so This week.
  const close = () => (key === "default" ? navigate("/") : navigate(-1));
  return (
    <>
      <WeekPage clubId={clubId} />
      <ShareWeekDialog clubId={clubId} clubName={clubName} onClose={close} />
    </>
  );
}
