import { type ReactNode, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { getSupabase } from "../lib/supabase";
import { isSessionExpired } from "../setup/sessionExpired";
import { nextStep, type Step } from "../setup/nextStep";
import { loadSetupState } from "../setup/setupService";
import { WeekSkeleton } from "../week/WeekSkeleton";

/** The pages under Your week are for a rower who is set up and in a club: anyone else goes where Home sends them. */
export function GoGate({ children }: { children: ReactNode }) {
  const [step, setStep] = useState<Step | "expired" | null>(null);
  useEffect(() => {
    let live = true;
    loadSetupState(getSupabase())
      .then((s) => live && setStep(nextStep(s)))
      .catch((e: unknown) => live && setStep(isSessionExpired(e) ? "expired" : "week"));
    return () => {
      live = false;
    };
  }, []);
  if (step === null) {
    return (
      <main className="form-page" aria-busy="true">
        <div className="go-header" />
        <WeekSkeleton />
      </main>
    );
  }
  if (step === "signIn" || step === "expired") return <Navigate to="/sign-in" replace />;
  if (step !== "week") return <Navigate to="/" replace />;
  return <>{children}</>;
}
