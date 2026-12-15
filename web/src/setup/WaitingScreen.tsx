import { useState } from "react";
import { FormError } from "../auth/FormBits";
import { AuthPage } from "../auth/AuthPage";
import { messageFor } from "../auth/authService";
import { getSupabase } from "../lib/supabase";
import { cancelRequest } from "./setupService";

export function WaitingScreen({ clubName, onDone }: { clubName: string | null; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function cancel() {
    setError(null);
    setBusy(true);
    try {
      await cancelRequest(getSupabase());
      onDone();
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  }

  return (
    <AuthPage
      title="Waiting for approval"
      note={`${clubName ?? "Your club"} needs an admin to approve your request. You’ll be in as soon as they do.`}
    >
      <FormError message={error} />
      <button className="form-button" type="button" onClick={onDone}>
        Check again
      </button>
      <button className="form-link" type="button" disabled={busy} onClick={cancel}>
        Cancel request
      </button>
    </AuthPage>
  );
}
