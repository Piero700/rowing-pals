import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { getSupabase } from "../lib/supabase";
import { BirthDateScreen } from "../setup/BirthDateScreen";
import { JoinClubScreen } from "../setup/JoinClubScreen";
import { isSessionExpired } from "../setup/sessionExpired";
import { loadSetupState } from "../setup/setupService";
import { UsernameScreen } from "../setup/UsernameScreen";
import { WaitingScreen } from "../setup/WaitingScreen";
import { coachGate } from "./gate/coachGate";
import { CreateClubScreen } from "./club/CreateClubScreen";
import { NotCoachScreen } from "./gate/NotCoachScreen";
import { CoachShell } from "./shell/CoachShell";

type Loaded = Awaited<ReturnType<typeof loadSetupState>>;

const SIGNED_OUT: Loaded = {
  signedIn: false, username: null, birthDate: null, clubStatus: "none", isCoach: false, clubRole: null, requestClub: null, requestDeclined: false, clubName: null, clubId: null,
};

/** The signed-in front door of /coach: reads the setup state and shows whichever screen the gate picks. */
export function CoachGate() {
  const [state, setState] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [creatingClub, setCreatingClub] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await loadSetupState(getSupabase()));
      setFailed(false);
    } catch (e) {
      if (isSessionExpired(e)) {
        try {
          await getSupabase().auth.signOut({ scope: "local" });
        } catch {
          /* ignored */
        }
        setState(SIGNED_OUT);
        setFailed(false);
        return;
      }
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (failed) {
    return (
      <main className="form-page">
        <p className="form-error" role="alert">Couldn’t load your account. Check your connection and try again.</p>
        <button className="form-link" type="button" onClick={load}>Try again</button>
      </main>
    );
  }
  if (!state) return <main className="form-page" aria-busy="true" />;

  switch (coachGate(state)) {
    case "signIn":
      return <Navigate to="/sign-in" replace />;
    case "username":
      return <UsernameScreen onDone={load} />;
    case "birthDate":
      return <BirthDateScreen onDone={load} onDeleted={() => setState((s) => (s ? { ...s, signedIn: false } : s))} />;
    case "club":
      return creatingClub ? (
        <CreateClubScreen
          onDone={() => {
            setCreatingClub(false);
            void load();
          }}
          onCancel={() => setCreatingClub(false)}
        />
      ) : (
        <JoinClubScreen onDone={load} onCreateClub={() => setCreatingClub(true)} />
      );
    case "waiting":
      return <WaitingScreen clubName={state.requestClub?.name ?? null} onDone={load} />;
    case "makeMeCoach":
      return <NotCoachScreen canMakeMeCoach onDone={load} />;
    case "askOwner":
      return <NotCoachScreen canMakeMeCoach={false} onDone={load} />;
    case "ready":
    case "week":
      return <CoachShell name={state.username ?? "Coach"} clubName={state.clubName} clubId={state.clubId} onClubChanged={load} onSignedOut={load} />;
  }
}
