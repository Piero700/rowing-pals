import { useCallback, useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { getSupabase } from "../lib/supabase";
import { BirthDateScreen } from "./BirthDateScreen";
import { JoinClubScreen } from "./JoinClubScreen";
import { AccountScreen } from "../account/AccountScreen";
import { isSessionExpired } from "./sessionExpired";
import { nextStep } from "./nextStep";
import { loadSetupState, SIGNED_OUT } from "./setupService";
import { UsernameScreen } from "./UsernameScreen";
import { WaitingScreen } from "./WaitingScreen";
import { WeekScreen } from "../week/WeekScreen";
import { WeekSkeleton } from "../week/WeekSkeleton";

type Loaded = Awaited<ReturnType<typeof loadSetupState>>;

/** The signed-in front door: reads the rower's setup state and shows whichever screen comes next. */
export function Home() {
  const [state, setState] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  // Account has its own address, so the browser's Back comes back to the week.
  const showAccount = useLocation().pathname === "/account";
  const navigate = useNavigate();
  useEffect(() => {
    document.title = showAccount ? "Account · Rowing Pals" : "Rowing Pals";
  }, [showAccount]);

  // The saved session is dead: sign out locally and go to sign in.
  const sessionExpired = useCallback(async () => {
    try {
      await getSupabase().auth.signOut({ scope: "local" });
    } catch {
      /* ignored */
    }
    setState(SIGNED_OUT);
    setFailed(false);
  }, []);

  const load = useCallback(async () => {
    try {
      setState(await loadSetupState(getSupabase()));
      setFailed(false);
    } catch (e) {
      if (isSessionExpired(e)) {
        await sessionExpired();
        return;
      }
      setFailed(true);
    }
  }, [sessionExpired]);
  const onWeekSessionExpired = useCallback(() => void sessionExpired(), [sessionExpired]);
  useEffect(() => {
    void load();
  }, [load]);

  if (failed) {
    return (
      <main className="form-page">
        <p className="form-error">Couldn’t load your account. Check your connection and try again.</p>
        <button className="form-link" type="button" onClick={load}>Try again</button>
      </main>
    );
  }
  if (!state) return (
    <main className="form-page" aria-busy="true">
      <div className="go-header" />
      <WeekSkeleton />
    </main>
  );

  switch (nextStep(state)) {
    case "signIn":
      return <Navigate to="/sign-in" replace />;
    case "username":
      return <UsernameScreen onDone={load} />;
    case "birthDate":
      return <BirthDateScreen onDone={load} onDeleted={() => setState((s) => (s ? { ...s, signedIn: false } : s))} />;
    case "club":
      return <JoinClubScreen onDone={load} />;
    case "waiting":
      return <WaitingScreen clubName={state.requestClub?.name ?? null} onDone={load} />;
    case "week":
      return showAccount ? (
        <AccountScreen
          username={state.username}
          onBack={() => navigate("/")}
          onLeftClub={() => {
            navigate("/", { replace: true });
            void load();
          }}
          onSignedOut={() => setState((s) => (s ? { ...s, signedIn: false } : s))}
        />
      ) : (
        <WeekScreen isCoach={state.isCoach} clubName={state.clubName} onAccount={() => navigate("/account")} onSessionExpired={onWeekSessionExpired} />
      );
  }
}
