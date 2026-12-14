import { useEffect, useRef, useState } from "react";
import { useDialog } from "../shared/useDialog";
import { photoKey, type PostPhoto } from "./postService";

/** The dots under a post's photos ("Photo 2 of 3"): only with more than one. */
export function PageDots({ count, current }: { count: number; current: number }) {
  if (count < 2) return null;
  return (
    <div className="pp-dots" role="img" aria-label={`Photo ${current + 1} of ${count}`}>
      {Array.from({ length: count }, (_, i) => <span key={i} className={i === current ? "pp-dot pp-dot-on" : "pp-dot"} />)}
    </div>
  );
}

const alt = (photo: PostPhoto) => (photo.bucket === "selfies" ? "Selfie from the post" : `Monitor photo${photo.caption ? `, ${photo.caption.toLowerCase()}` : ""}`);

/** Every photo of the post, one at a time: swipe (or scroll) sideways, or use the arrows, with dots under it (decision
 *  121). The selfie is not a page: it stays a small inset on the photo, and clicking it swaps it with the first photo
 *  (PostPhotoPager). Clicking the photo opens it larger. */
export function PostPhotoPager(
  { pages, selfie, urls, onOpen }: { pages: readonly PostPhoto[]; selfie: PostPhoto | null; urls: ReadonlyMap<string, string>; onOpen: (photo: PostPhoto) => void },
) {
  const [page, setPage] = useState(0);
  const [selfieFirst, setSelfieFirst] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const count = Math.max(pages.length, 1);
  const at = Math.min(page, count - 1);

  const go = (index: number) => {
    const next = Math.max(0, Math.min(count - 1, index));
    setPage(next);
    const el = strip.current;
    if (el && typeof el.scrollTo === "function") el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };

  const shown = (index: number): PostPhoto | null => (index === 0 && selfieFirst && selfie ? selfie : pages[index] ?? null);
  const inset = selfie ? (selfieFirst ? pages[0] ?? null : selfie) : null;

  if (pages.length === 0 && !selfie) return null;
  return (
    <div className="pp-pager">
      <div className="pp-strip" ref={strip} onScroll={(e) => {
        const el = e.currentTarget;
        if (el.clientWidth > 0) setPage(Math.round(el.scrollLeft / el.clientWidth));
      }}>
        {Array.from({ length: count }, (_, index) => {
          const photo = shown(index);
          const url = photo ? urls.get(photoKey(photo)) : undefined;
          return (
            <button key={index} type="button" className="pp-page" disabled={!photo}
              aria-label={photo?.caption ? `Open photo, ${photo.caption.toLowerCase()}` : "Open photo"}
              onClick={() => photo && onOpen(photo)}>
              {url ? <img src={url} alt={photo ? alt(photo) : ""} /> : <span className="pp-placeholder">{photo?.bucket === "selfies" ? "SELFIE" : "MONITOR PHOTO"}</span>}
            </button>
          );
        })}
      </div>
      {pages.length > 1 && (
        <>
          <button type="button" className="pp-arrow pp-arrow-prev" aria-label="Previous photo" title="Previous photo" disabled={at === 0} onClick={() => go(at - 1)}>{"‹"}</button>
          <button type="button" className="pp-arrow pp-arrow-next" aria-label="Next photo" title="Next photo" disabled={at === count - 1} onClick={() => go(at + 1)}>{"›"}</button>
        </>
      )}
      <PageDots count={pages.length} current={at} />
      {inset && (
        <button type="button" className="pp-inset" aria-label={inset.bucket === "selfies" ? "Show the selfie as the main photo" : "Show the monitor photo as the main photo"} title={inset.bucket === "selfies" ? "Show the selfie as the main photo" : "Show the monitor photo as the main photo"} onClick={() => setSelfieFirst(!selfieFirst)}>
          {urls.get(photoKey(inset)) ? <img src={urls.get(photoKey(inset))} alt={alt(inset)} /> : <span className="pp-placeholder">{inset.bucket === "selfies" ? "SELFIE" : "MONITOR"}</span>}
        </button>
      )}
    </div>
  );
}

/** Every photo larger, over the page: arrows or the arrow keys to move, a click on the picture to zoom in and out,
 *  Close or Escape to leave (focus and Escape are `useDialog`'s). */
export function PhotoViewer(
  { photos, start, urls, onClose }: { photos: readonly PostPhoto[]; start: number; urls: ReadonlyMap<string, string>; onClose: () => void },
) {
  const [index, setIndex] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const move = (by: number) => { setIndex((i) => Math.max(0, Math.min(photos.length - 1, i + by))); setZoomed(false); };

  const root = useRef<HTMLDivElement>(null);
  useDialog(root, onClose, { initial: closeButton });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") move(-1);
      else if (e.key === "ArrowRight") move(1);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
    // move only reads photos.length
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos.length]);

  const photo = photos[index];
  if (!photo) return null;
  const url = urls.get(photoKey(photo));
  return (
    <div ref={root} className="pp-viewer" role="dialog" aria-modal="true" aria-label="Photo">
      <button ref={closeButton} type="button" className="pp-viewer-close" onClick={onClose}>Close</button>
      <div className={zoomed ? "pp-viewer-stage pp-viewer-zoomed" : "pp-viewer-stage"}>
        {url
          ? <img src={url} alt={alt(photo)} onClick={() => setZoomed(!zoomed)} />
          : <span className="pp-placeholder">{photo.bucket === "selfies" ? "SELFIE" : "MONITOR PHOTO"}</span>}
      </div>
      {photo.caption && <p className="pp-viewer-caption num">{photo.caption}</p>}
      {photos.length > 1 && (
        <>
          <button type="button" className="pp-arrow pp-arrow-prev" aria-label="Previous photo" title="Previous photo" disabled={index === 0} onClick={() => move(-1)}>{"‹"}</button>
          <button type="button" className="pp-arrow pp-arrow-next" aria-label="Next photo" title="Next photo" disabled={index === photos.length - 1} onClick={() => move(1)}>{"›"}</button>
          <PageDots count={photos.length} current={index} />
        </>
      )}
    </div>
  );
}
