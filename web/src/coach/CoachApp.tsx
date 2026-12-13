import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthRoutes } from "../auth/AuthRoutes";
import { getSupabase } from "../lib/supabase";

/** The signed-in front door of /coach. Signed out goes to sign in; the shell arrives in a later task. */
function CoachHome() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void getSupabase()
      .auth.getSession()
      .then(({ data }) => live && setSignedIn(data.session != null))
      .catch(() => live && setSignedIn(false));
    return () => {
      live = false;
    };
  }, []);
  if (signedIn === null) return <main className="form-page" aria-busy="true" />;
  if (!signedIn) return <Navigate to="/sign-in" replace />;
  return <main className="form-page" />;
}

/** The coach web app at rowingpals.com/coach. */
export function CoachApp() {
  return (
    <BrowserRouter basename="/coach">
      <Routes>
        {AuthRoutes()}
        <Route path="/" element={<CoachHome />} />
        <Route path="*" element={<Navigate to="/sign-in" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
