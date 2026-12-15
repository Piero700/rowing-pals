import type { ReactNode } from "react";

/** The frame round every signed-out screen, the same on /go and /coach: the app's icon and name, a heading, then the form.
 *  Its look is auth.css. */
export function AuthPage({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const base = import.meta.env.BASE_URL;
  return (
    <main className="auth-page">
      <div className="auth-column">
        <div className="auth-brand">
          <img className="auth-icon" src={`${base}icons/icon-192.png`} alt="" />
          <span>{base === "/coach/" ? "Rowing Pals Coach" : "Rowing Pals"}</span>
        </div>
        <h1>{title}</h1>
        {note && <p className="auth-note">{note}</p>}
        {children}
      </div>
    </main>
  );
}
