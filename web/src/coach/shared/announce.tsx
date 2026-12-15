import { useEffect, useState } from "react";

const EVENT = "rp-coach-announce";

/** Says a short result ("Saved.") to a screen reader, politely. */
export function announce(text: string): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: text }));
}

/** The one live region, in the shell for as long as the app is open: a region added together with its words is often not
 * read out, and a save that leaves its page would take its own region with it. */
export function Announcer() {
  // Counted, so the same words twice are read twice.
  const [said, setSaid] = useState({ text: "", n: 0 });
  useEffect(() => {
    const hear = (e: Event) => setSaid((s) => ({ text: String((e as CustomEvent).detail), n: s.n + 1 }));
    window.addEventListener(EVENT, hear);
    return () => window.removeEventListener(EVENT, hear);
  }, []);
  return (
    <div className="coach-visually-hidden" aria-live="polite" data-testid="announcer">
      <span key={said.n}>{said.text}</span>
    </div>
  );
}
