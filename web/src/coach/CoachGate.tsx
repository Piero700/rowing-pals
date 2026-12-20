import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { getSupabase } from "../lib/supabase";
import { BirthDateScreen } from "../setup/BirthDateScreen";
import { JoinClubScreen } from "../setup/JoinClubScreen";
import { isSessionExpired } from "../setup/sessionExpired";
import { loadSetupState, SIGNED_OUT } from "../setup/setupService";
import { UsernameScreen } from "../setup/UsernameScreen";
import { WaitingScreen } from "../setup/WaitingScreen";
import { coachGate, staffAccess, type StaffAccess } from "./gate/coachGate";
import { loadIsSafetyOfficer } from "./gate/gateService";
import { CreateClubScreen } from "./club/CreateClubScreen";
import { NotCoachScreen } from "./gate/NotCoachScreen";
import { CoachShell } from "./shell/CoachShell";
import { ShellSkeleton } from "./shell/ShellSkeleton";

type Loaded = Awaited<ReturnType<typeof loadSetupState>>;

/** The signed-in front door of /coach: reads the setup state and shows whichever screen the gate picks. */
export function CoachGate() {
  const [state, setState] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [creatingClub, setCreatingClub] = useState(false);
  // Someone who isn't a coach but runs part of the club (decision 137): what they may open, and whether they chose to.
  const [staff, setStaff] = useState<StaffAccess | null>(null);
  const [staffOpen, setStaffOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const loaded = await loadSetupState(getSupabase());
      const step = coachGate(loaded);
      const officer = (step === "askOwner" && loaded.clubId) ? await loadIsSafetyOfficer(getSupabase(), loaded.clubId) : false;
      setStaff(step === "makeMeCoach" || step === "askOwner" ? staffAccess(loaded.clubRole, officer) : null);
      setStaffOpen(false);
      setState(loaded);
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
  if (!state) return <ShellSkeleton />;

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
    case "askOwner":
      if (staff && staffOpen && state.clubId) {
        return <CoachShell name={state.username ?? "Coach"} clubName={state.clubName} clubId={state.clubId} limited={staff} onClubChanged={load} onSignedOut={load} />;
      }
      return <NotCoachScreen canMakeMeCoach={coachGate(state) === "makeMeCoach"} onDone={load} staff={state.clubId ? staff : null} onOpenStaff={() => setStaffOpen(true)} />;
    case "ready":
      return <CoachShell name={state.username ?? "Coach"} clubName={state.clubName} clubId={state.clubId} onClubChanged={load} onSignedOut={load} />;
  }
}
