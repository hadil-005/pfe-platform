// =====================================================
// frontend/src/hooks/useSubjectActions.js
// "Submit" and "Delete" with a confirmation dialog.
// Used by the list page and the detail page.
//   const actions = useSubjectActions({ onDone });
//   actions.ask("submit", subject)  -> opens the dialog
//   onDone({ type, subject, ok })   -> called after the action
// =====================================================

import { useState } from "react";
import { deleteSubject, submitSubject } from "../api/subjects.js";
import { toFrenchMessage } from "../api/errorMessages.js";

export function useSubjectActions({ onDone }) {
  const [pending, setPending] = useState(null); // { type, subject }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function ask(type, subject) {
    setError("");
    setPending({ type, subject });
  }

  function cancel() {
    if (!busy) setPending(null);
  }

  async function confirm() {
    const { type, subject } = pending;
    setBusy(true);
    try {
      if (type === "submit") await submitSubject(subject.id);
      else await deleteSubject(subject.id);
      onDone({ type, subject, ok: true });
    } catch (caught) {
      setError(toFrenchMessage(caught));
      onDone({ type, subject, ok: false }); // the page reloads: the state may have changed
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  return { pending, busy, error, ask, cancel, confirm };
}