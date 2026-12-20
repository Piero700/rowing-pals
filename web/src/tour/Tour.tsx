import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { placeCard, type Box } from "./tourPlacement";
import { progressText, type TourStep } from "./tourSteps";
import "./tour.css";

export type TourEnd = "done" | "skip";
export type TourLook = "coach" | "go";

interface Props {
  steps: TourStep[];
  /** The coach site's dense look, or /go's. */
  look: TourLook;
  /** Each card as it shows (the coach site opens the card's page behind it). */
  onStep?: (step: TourStep) => void;
  onClose: (how: TourEnd) => void;
  /** Where focus goes afterwards when what had it before has gone (the page behind changed). */
  focusAfter?: string;
}

/** How often the card looks again for the part it points at: pages fill in as their data arrives. */
const REMEASURE_MS = 200;

/** The first of `targets` that is on the page and drawn (a hidden element has no size). */
export function findTarget(targets: string[]): HTMLElement | null {
  for (const selector of targets) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      if (el.closest(".tour")) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

/** A length token of the tour's CSS (tour.css), in pixels. */
function tokenPx(el: Element | null, name: string): number {
  if (!el) return 0;
  const value = parseFloat(getComputedStyle(el).getPropertyValue(name));
  return Number.isFinite(value) ? value : 0;
}

const sameBox = (a: Box | null, b: Box | null) =>
  a === b || (a !== null && b !== null && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

const FOCUSABLE = "button:not(:disabled), a[href], [tabindex]:not([tabindex='-1'])";

/** The first-time tour (decision 137, part 7, after the iPhone's, decision 109): the page dims except round the part a card
 *  is about; the card says what it is for, with Skip, Back and Next (Done on the last). It is a modal dialog: focus moves
 *  into it on every card and back afterwards, Tab stays inside it, Escape skips, and the page behind can't be reached. */
export function Tour({ steps, look, onStep, onClose, focusAfter }: Props) {
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [cardSize, setCardSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState({ width: window.innerWidth, height: window.innerHeight });
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // What had focus before the tour, to give it back.
  const [returnTo] = useState<Element | null>(() => document.activeElement);
  const progressId = useId();
  const titleId = useId();
  const bodyId = useId();
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;

  const close = useCallback((how: TourEnd) => onClose(how), [onClose]);

  // The page behind can't be reached while the tour is up: everything beside the tour is made inert, and given back after.
  useEffect(() => {
    const made = new Set<Element>();
    const hide = () => {
      const parent = root.current?.parentElement;
      if (!parent) return;
      for (const el of Array.from(parent.children)) {
        if (el === root.current || el.hasAttribute("inert") || made.has(el)) continue;
        el.setAttribute("inert", "");
        made.add(el);
      }
    };
    hide();
    const t = setInterval(hide, REMEASURE_MS);
    return () => {
      clearInterval(t);
      for (const el of made) el.removeAttribute("inert");
      if (returnTo instanceof HTMLElement && returnTo.isConnected && returnTo !== document.body) returnTo.focus();
      else if (focusAfter) document.querySelector<HTMLElement>(focusAfter)?.focus();
    };
  }, [returnTo, focusAfter]);

  // The card's page, and focus into the card so a screen reader reads its title and words.
  useEffect(() => {
    if (step) onStep?.(step);
    card.current?.focus();
    // onStep is the host's and may change each render; the card changes only with the index.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Finds the part the card points at, brings it into view once, and keeps the hole and the card on it as the page moves.
  useLayoutEffect(() => {
    if (!step) return;
    let scrolled = false;
    const measure = () => {
      const el = findTarget(step.targets);
      if (el && !scrolled) {
        scrolled = true;
        const r = el.getBoundingClientRect();
        if ((r.top < 0 || r.bottom > window.innerHeight) && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "center" });
      }
      const r = el?.getBoundingClientRect();
      const next = r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
      setBox((prev) => (sameBox(prev, next) ? prev : next));
      setView((prev) => (prev.width === window.innerWidth && prev.height === window.innerHeight ? prev : { width: window.innerWidth, height: window.innerHeight }));
      const c = card.current;
      if (c) setCardSize((prev) => (prev.width === c.offsetWidth && prev.height === c.offsetHeight ? prev : { width: c.offsetWidth, height: c.offsetHeight }));
    };
    measure();
    const t = setInterval(measure, REMEASURE_MS);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      clearInterval(t);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step]);

  // Escape skips wherever focus is, before anything on the page behind (a menu) can take it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close("skip");
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [close]);

  if (!step) return null;

  // Tab and Shift-Tab go round the card's buttons.
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab" || !card.current) return;
    const items = Array.from(card.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0];
    const end = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === card.current)) {
      e.preventDefault();
      end.focus();
    } else if (!e.shiftKey && active === end) {
      e.preventDefault();
      first.focus();
    }
  };

  const gap = tokenPx(root.current, "--tour-gap");
  const margin = tokenPx(root.current, "--tour-margin");
  const place = placeCard(box, cardSize, view, gap, margin);
  const coach = look === "coach";
  const quiet = coach ? "tour-quiet" : "go-action go-action-plain";
  const main = coach ? "d-primary tour-main" : "go-action go-action-main";

  return (
    <div ref={root} className={`tour tour-${look}`}>
      {box ? (
        <div className="tour-hole" aria-hidden="true" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} />
      ) : (
        <div className="tour-scrim" aria-hidden="true" />
      )}
      {/* A click on the dimmed page does nothing but keep focus in the card. */}
      <div className="tour-catch" aria-hidden="true" onMouseDown={(e) => { e.preventDefault(); card.current?.focus(); }} />
      <div
        ref={card}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${progressId} ${titleId}`}
        aria-describedby={bodyId}
        tabIndex={-1}
        data-side={place.side}
        style={{ top: place.top, left: place.left }}
        onKeyDown={onKeyDown}
      >
        <p className="tour-progress num" id={progressId}>{progressText(index, steps.length)}</p>
        <h2 className="tour-title" id={titleId}>{step.title}</h2>
        <p className="tour-body" id={bodyId}>{step.body}</p>
        <div className="tour-buttons">
          {!last && <button type="button" className={quiet} onClick={() => close("skip")}>Skip</button>}
          <span className="tour-grow" />
          {index > 0 && <button type="button" className={quiet} onClick={() => setIndex((i) => Math.max(0, i - 1))}>Back</button>}
          <button type="button" className={main} onClick={() => (last ? close("done") : setIndex((i) => i + 1))}>{last ? "Done" : "Next"}</button>
        </div>
      </div>
    </div>
  );
}
