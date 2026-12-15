import { useState } from "react";
import { FormError } from "../../auth/FormBits";
import { AuthPage } from "../../auth/AuthPage";
import { messageFor } from "../../auth/authService";
import { getSupabase } from "../../lib/supabase";
import { makeMeCoach } from "./gateService";

/** Shown to a signed-in club member who isn't a coach: owners may make themselves one, everyone else is told to ask. */
export function NotCoachScreen({ canMakeMeCoach, onDone }: { canMakeMeCoach: boolean; onDone: () => void }) {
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
      note={canMakeMeCoach ? undefined : "Ask your club’s owner to make you a coach."}
    >
      {canMakeMeCoach && (
        <>
          <button className="form-button" type="button" disabled={busy} onClick={make}>
            Make me a coach
          </button>
          <FormError message={error} />
        </>
      )}
      <a className="form-link" href="/go/">
        Go to the rower page
      </a>
    </AuthPage>
  );
}
