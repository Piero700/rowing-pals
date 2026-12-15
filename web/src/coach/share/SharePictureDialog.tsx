import { announce } from "../shared/announce";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useDialog } from "../shared/useDialog";
import type { ShareCardRow } from "../rules/shareCardRules";
import { link } from "../rules/shareCardRules";
import { canCopyPicture, canShareFiles, sharePicture, sharesByTouch, svgToPng, type HowToShare } from "./sharePicture";
import { card } from "./shareCardTokens";
import { ShareWeekCard } from "./ShareWeekCard";

export interface SharePicture {
  heading: string;
  subheading: string;
  rows: ShareCardRow[];
  /** false leaves out the line asking rowers to answer, and its link. */
  signUp?: boolean;
}

/** The box both Share week and Share workout use: a preview of the picture, then Share (where the browser shares files),
 * Copy picture and Download picture. Escape and focus are `useDialog`'s; this owns making the PNG (as soon as the picture changes, so Share can be
 * called straight from a tap), and the way each button fails. `picture` must be stable between renders (memoised): a new
 * one makes the PNG again. `before` is what shows above the preview: options, a loading line or an error. */
export function SharePictureDialog({
  title, picture, filename, before, onClose,
}: { title: string; picture: SharePicture | null; filename: string; before?: ReactNode; onClose: () => void }) {
  const heading = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [png, setPng] = useState<Blob | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  useDialog(root, onClose, { busy });

  useEffect(() => {
    setPng(null);
    if (!picture || !svg.current) return;
    let current = true;
    svgToPng(svg.current, card.scale).then(
      (blob) => current && setPng(blob),
      (e) => current && setNotice({ text: e instanceof Error ? e.message : "The picture couldn’t be made.", error: true }),
    );
    return () => {
      current = false;
    };
  }, [picture]);

  const run = async (how: HowToShare) => {
    if (!png) return;
    setBusy(true);
    setNotice(null);
    try {
      await sharePicture(png, picture?.signUp === false ? "" : link, how, filename);
      if (how === "copy") {
        setNotice({ text: "Picture copied.", error: false });
        announce("Picture copied.");
      }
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
  const shareLeads = canShare && (!canCopy || sharesByTouch());
  const share = canShare && (
    <button type="button" className={shareLeads ? "share-primary" : "pe-dialog-button"} disabled={!png || busy} onClick={() => run("share")}>Share</button>
  );
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog share-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="share-head">
          <h2 id={heading}>{title}</h2>
          <button type="button" className="cal-text-button" onClick={onClose}>Close</button>
        </div>
        {before}
        {picture && (
          <>
            <div className="share-preview">
              <ShareWeekCard ref={svg} heading={picture.heading} subheading={picture.subheading} rows={picture.rows} signUp={picture.signUp} />
            </div>
            <div className="share-buttons">
              {shareLeads && share}
              {canCopy && <button type="button" className={shareLeads ? "pe-dialog-button" : "share-primary"} disabled={!png || busy} onClick={() => run("copy")}>Copy picture</button>}
              {!shareLeads && share}
              <button type="button" className="pe-dialog-button" disabled={!png || busy} onClick={() => run("download")}>Download picture</button>
            </div>
            {!shareLeads && canCopy && <p className="cal-note">Paste it into your WhatsApp group.</p>}
            {picture.signUp !== false && <p className="cal-note">Rowers answer at <a href={link} target="_blank" rel="noopener noreferrer">{link.replace(/^https?:\/\//, "")}</a></p>}
          </>
        )}
        {notice && <p className={notice.error ? "cal-error" : "cal-note"} role={notice.error ? "alert" : undefined}>{notice.text}</p>}
      </div>
    </div>
  );
}
