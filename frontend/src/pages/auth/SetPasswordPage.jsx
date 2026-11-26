// =====================================================
// frontend/src/pages/auth/SetPasswordPage.jsx
// Opened from the emailed link:  /activate?token=...  or  /reset-password?token=...
// SECURITY: the secret token is read once, kept in memory, and
// immediately removed from the address bar (history, screenshots).
// =====================================================

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { KeyRound } from "lucide-react";
import AuthLayout from "../../components/layout/AuthLayout.jsx";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import PasswordField from "../../components/ui/PasswordField.jsx";
import { api } from "../../api/client.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { APP_CONFIG } from "../../config/app.js";

// ---------- CONFIGURATION ----------
const MODES = {
  activate: {
    pageTitle: "Activation du compte",
    subtitle: "Choisissez le mot de passe de votre compte.",
    endpoint: "/auth/activate",
    submitLabel: "Activer mon compte",
    success: "Votre compte est activé. Vous pouvez maintenant vous connecter.",
    newLinkPath: "/request-activation",
    newLinkLabel: "Demander un nouveau lien d'activation",
  },
  reset: {
    pageTitle: "Nouveau mot de passe",
    subtitle: "Choisissez un nouveau mot de passe pour votre compte.",
    endpoint: "/auth/reset-password",
    submitLabel: "Enregistrer le mot de passe",
    success: "Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.",
    newLinkPath: "/forgot-password",
    newLinkLabel: "Demander un nouveau lien",
  },
};
const MIN_LENGTH = APP_CONFIG.MIN_PASSWORD_LENGTH;
const MAX_LENGTH = APP_CONFIG.MAX_PASSWORD_LENGTH;
// -----------------------------------

function PasswordRules({ password, confirm }) {
  const rules = [
    { ok: password.length >= MIN_LENGTH, text: `Au moins ${MIN_LENGTH} caractères` },
    { ok: password.length > 0 && password === confirm, text: "Les deux mots de passe sont identiques" },
  ];
  return (
    <ul className="rules" aria-label="Règles du mot de passe">
      {rules.map(({ ok, text }) => (
        <li key={text} className={`rules__item${ok ? " is-ok" : ""}`}>
          <span aria-hidden="true">{ok ? "✓" : "○"}</span> {text}
          <span className="sr-only">{ok ? " (respecté)" : " (non respecté)"}</span>
        </li>
      ))}
    </ul>
  );
}

export default function SetPasswordPage({ mode }) {
  const config = MODES[mode];
  usePageTitle(config.pageTitle);

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  // Read the token once, keep it in memory
  const [token] = useState(() => searchParams.get("token") ?? "");

  // Remove the token from the address bar
  useEffect(() => {
    if (searchParams.has("token")) navigate(location.pathname, { replace: true });
  }, [searchParams, navigate, location.pathname]);

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    const errors = {};
    if (password.length < MIN_LENGTH) errors.password = `Le mot de passe doit contenir au moins ${MIN_LENGTH} caractères.`;
    else if (password.length > MAX_LENGTH) errors.password = "Le mot de passe est trop long.";
    if (confirm !== password) errors.confirm = "Les deux mots de passe ne sont pas identiques.";
    setFieldErrors(errors);
    setFormError("");
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await api.post(config.endpoint, { token, password });
      setDone(true);
    } catch (error) {
      setFormError(toFrenchMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  // No token in the link: nothing to do
  if (!token) {
    return (
      <AuthLayout title={config.pageTitle}>
        <Alert tone="error">Ce lien est invalide ou a expiré.</Alert>
        <div className="form__links">
          <Link to={config.newLinkPath}>{config.newLinkLabel}</Link>
          <Link to="/login">Retour à la connexion</Link>
        </div>
      </AuthLayout>
    );
  }

  if (done) {
    return (
      <AuthLayout title={config.pageTitle}>
        <Alert tone="success">{config.success}</Alert>
        <Button as={Link} to="/login" size="lg" className="btn--block">Aller à la connexion</Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={config.pageTitle} subtitle={config.subtitle}>
      {formError && <Alert tone="error">{formError}</Alert>}

      <form className="form" onSubmit={handleSubmit} noValidate>
        <PasswordField
          label="Nouveau mot de passe"
          name="new-password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
          hint="Évitez les mots de passe courants et n'y mettez pas la partie de votre e-mail située avant le @."
        />
        <PasswordField
          label="Confirmer le mot de passe"
          name="confirm-password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          error={fieldErrors.confirm}
        />
        <PasswordRules password={password} confirm={confirm} />
        <Button type="submit" size="lg" className="btn--block" icon={KeyRound} disabled={submitting}>
          {submitting ? "Enregistrement…" : config.submitLabel}
        </Button>
      </form>

      {formError && (
        <div className="form__links">
          <Link to={config.newLinkPath}>{config.newLinkLabel}</Link>
        </div>
      )}
    </AuthLayout>
  );
}