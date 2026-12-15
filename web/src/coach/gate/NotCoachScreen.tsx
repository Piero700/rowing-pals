import { useState } from "react";
import { FormError } from "../../auth/FormBits";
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
    <main className="form-page">
      <h1>The coach pages are for your club’s coaches.</h1>
      {canMakeMeCoach ? (
        <>
          <button className="form-link" type="button" disabled={busy} onClick={make}>
            Make me a coach
          </button>
          <FormError message={error} />
        </>
      ) : (
        <p className="form-notice">Ask your club’s owner to make you a coach.</p>
      )}
      <a className="form-link" href="/go/">
        Go to the rower page
      </a>
    </main>
  );
}
