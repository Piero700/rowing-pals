// Share workout (ShareWeekSheet in workout mode; decision 110): the dark card for one workout, no names, its pieces one
// row each and the sign-up footer; then Share (where the browser shares files), Copy picture and Download picture.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { link, workoutRows, workoutSubheading } from "../rules/shareCardRules";
import type { CoachWorkout } from "../rules/calendarTypes";
import { canCopyPicture, canShareFiles, sharePicture, svgToPng, type HowToShare } from "../share/sharePicture";
import { card } from "../share/shareCardTokens";
import { ShareWeekCard } from "../share/ShareWeekCard";

/** "rowing-pals-workout-2026-12-14.png". */
export const workoutFilename = (workout: Pick<CoachWorkout, "workoutDate">): string => `rowing-pals-workout-${workout.workoutDate}.png`;

export function ShareWorkoutDialog({
  workout, clubName, squads, onClose,
}: { workout: CoachWorkout; clubName: string; squads: Record<string, string>; onClose: () => void }) {
  const heading = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [png, setPng] = useState<Blob | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const picture = useMemo(
    () => ({ subheading: workoutSubheading(workout, clubName, squads), rows: workoutRows(workout) }),
    [workout, clubName, squads],
  );

  // The PNG is made as soon as the picture is drawn, so Share can be called straight from a tap.
  useEffect(() => {
    setPng(null);
    if (!svg.current) return;
    let current = true;
    svgToPng(svg.current, card.scale).then(
      (blob) => current && setPng(blob),
      (e) => current && setNotice({ text: e instanceof Error ? e.message : "The picture couldn’t be made.", error: true }),
    );
    return () => {
      current = false;
    };
  }, [picture]);

  const filename = workoutFilename(workout);
  const run = async (how: HowToShare) => {
    if (!png) return;
    setBusy(true);
    setNotice(null);
    try {
      await sharePicture(png, link, how, filename);
      if (how === "copy") setNotice({ text: "Picture copied.", error: false });
    } catch (e) {
      // Closing the share sheet is a way out, not a failure.
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setNotice({ text: `Couldn’t ${how === "copy" ? "copy" : how === "share" ? "share" : "download"} it. ${e instanceof Error ? e.message : ""}`.trim(), error: true });
      }
    } finally {
      setBusy(false);
    }
  };

  const canShare = canShareFiles(filename);
  const canCopy = canCopyPicture();
  return (
    <div className="pe-scrim">
      <div className="pe-dialog share-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="share-head">
          <h2 id={heading}>Share workout</h2>
          <button type="button" className="cal-text-button" onClick={onClose}>Close</button>
        </div>
        <div className="share-preview">
          <ShareWeekCard ref={svg} heading={workout.title} subheading={picture.subheading} rows={picture.rows} />
        </div>
        <div className="share-buttons">
          {canShare && <button type="button" className="share-primary" disabled={!png || busy} onClick={() => run("share")}>Share</button>}
          {canCopy && <button type="button" className="pe-dialog-button" disabled={!png || busy} onClick={() => run("copy")}>Copy picture</button>}
          <button type="button" className="pe-dialog-button" disabled={!png || busy} onClick={() => run("download")}>Download picture</button>
        </div>
        {notice && <p className={notice.error ? "cal-error" : "cal-note"} role={notice.error ? "alert" : "status"}>{notice.text}</p>}
      </div>
    </div>
  );
}
