// =====================================================
// frontend/src/hooks/useWithdrawApplication.js
// "Withdraw an application" with a confirmation window.
// Used by the subject page and the "Mes candidatures" page.
//   ask(application)  -> opens the window
//   onDone({ application, ok }) -> called after the attempt
// =====================================================

import { useState } from "react";
import { withdrawApplication } from "../api/applications.js";
import { toFrenchMessage } from "../api/errorMessages.js";

export function useWithdrawApplication({ onDone }) {
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function ask(application) {
    setError("");
    setPending(application);
  }

  function cancel() {
    if (!busy) setPending(null);
  }

  async function confirm() {
    const application = pending;
    setBusy(true);
    try {
      await withdrawApplication(application.id);
      onDone({ application, ok: true });
    } catch (caught) {
      setError(toFrenchMessage(caught));
      onDone({ application, ok: false }); // the page reloads: the state may have changed
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  return { pending, busy, error, ask, cancel, confirm };
}