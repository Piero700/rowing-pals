import type { ReactNode } from "react";

/** A card of rows with a hairline between each, in /go's look (go.css .go-card). */
export function GoCard({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section className="go-card" aria-label={label}>
      {children}
    </section>
  );
}
