import { type ReactNode, useEffect } from "react";
import { GoLink } from "./GoLink";

/** A /go page under Your week: its title, and Back to your week. */
export function SubPage({ title, crumb, children }: { title: string; crumb?: string | null; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · Rowing Pals`;
  }, [title]);
  return (
    <main className="form-page">
      <header className="go-header">
        <h1>{title}</h1>
        {crumb && <span className="go-crumb">/ {crumb}</span>}
        <span className="go-header-grow" />
        <GoLink className="go-quiet" to="/">
          Back to your week
        </GoLink>
      </header>
      {children}
    </main>
  );
}

/** A section heading inside a page, as the week's day headings. */
export function Label({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 className="week-day-heading num" id={id}>
      {children}
    </h2>
  );
}
