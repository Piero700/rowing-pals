import { useState } from "react";
import { FormError } from "../../auth/FormBits";
import { AuthPage } from "../../auth/AuthPage";
import { messageFor } from "../../auth/authService";
import { getSupabase } from "../../lib/supabase";
import type { StaffAccess } from "./coachGate";
import { makeMeCoach } from "./gateService";

const STAFF_BUTTON: Record<StaffAccess, string> = { admin: "Open Payments and Club", safety: "Open Club and Safety" };
const STAFF_NOTE: Record<StaffAccess, string> = {
  admin: "As an admin you can still use Payments and Club.",
  safety: "As the safety officer you can still use Club and its Safety section.",
};

/** Shown to a signed-in club member who isn't a coach: owners may make themselves one, everyone else is told to ask. */
export function NotCoachScreen({ canMakeMeCoach, onDone, staff = null, onOpenStaff }: {
  canMakeMeCoach: boolean; onDone: () => void;
  /** What they may still open without being a coach, and how to open it (decision 137). */
  staff?: StaffAccess | null; onOpenStaff?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function make() {
    setError(null);
    setBusy(true);
    try {
      await makeMeCoach(getSupabase());
      onDone();
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  }

  return (
    <AuthPage
      title="The coach pages are for your club’s coaches."
      note={[canMakeMeCoach ? null : "Ask your club’s owner to make you a coach.", staff ? STAFF_NOTE[staff] : null].filter(Boolean).join(" ") || undefined}
    >
      {canMakeMeCoach && (
        <>
          <button className="form-button" type="button" disabled={busy} onClick={make}>
            Make me a coach
          </button>
          <FormError message={error} />
        </>
      )}
      {staff && onOpenStaff && (
        <button className={canMakeMeCoach ? "form-link" : "form-button"} type="button" onClick={onOpenStaff}>
          {STAFF_BUTTON[staff]}
        </button>
      )}
      <a className="form-link" href="/go/">
        Go to the rower page
      </a>
    </AuthPage>
  );
}
