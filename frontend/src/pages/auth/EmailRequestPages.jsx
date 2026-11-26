// =====================================================
// frontend/src/pages/auth/EmailRequestPages.jsx
// Two pages sharing one form: the user types his email and
// receives a link:
//   - RequestActivationPage : "Première connexion" (activation link)
//   - ForgotPasswordPage    : "Mot de passe oublié" (reset link)
// The success message is the same whether the email exists or not:
// the page never reveals which emails have an account.
// =====================================================

import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail } from "lucide-react";
import AuthLayout from "../../components/layout/AuthLayout.jsx";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import TextField from "../../components/ui/TextField.jsx";
import { api } from "../../api/client.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { isValidEmail } from "../../utils/validation.js";

// ---------- CONFIGURATION ----------
const REQUEST_ACTIVATION = {
  pageTitle: "Première connexion",
  subtitle: "Recevez un lien pour activer votre compte et choisir votre mot de passe.",
  endpoint: "/auth/request-activation",
  submitLabel: "Recevoir le lien d'activation",
  success:
    "Si cette adresse correspond à un compte en attente d'activation, un e-mail contenant un lien vient d'être envoyé (valable 48 heures). Pensez à vérifier vos courriers indésirables.",
};
const FORGOT_PASSWORD = {
  pageTitle: "Mot de passe oublié",
  subtitle: "Recevez un lien pour choisir un nouveau mot de passe.",
  endpoint: "/auth/forgot-password",
  submitLabel: "Recevoir le lien de réinitialisation",
  success:
    "Si cette adresse correspond à un compte actif, un e-mail contenant un lien vient d'être envoyé (valable 30 minutes). Pensez à vérifier vos courriers indésirables.",
};
// -----------------------------------

function EmailRequestForm({ config }) {
  usePageTitle(config.pageTitle);

  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    setFormError("");
    if (!isValidEmail(cleanEmail)) {
      setEmailError("Saisissez une adresse e-mail valide.");
      return;
    }
    setEmailError("");

    setSubmitting(true);
    try {
      await api.post(config.endpoint, { email: cleanEmail });
      setSent(true);
    } catch (error) {
      setFormError(toFrenchMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title={config.pageTitle} subtitle={config.subtitle}>
      {sent ? (
        <Alert tone="success">{config.success}</Alert>
      ) : (
        <>
          {formError && <Alert tone="error">{formError}</Alert>}
          <form className="form" onSubmit={handleSubmit} noValidate>
            <TextField
              label="Adresse e-mail institutionnelle"
              type="email"
              name="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={emailError}
            />
            <Button type="submit" size="lg" className="btn--block" icon={Mail} disabled={submitting}>
              {submitting ? "Envoi…" : config.submitLabel}
            </Button>
          </form>
        </>
      )}
      <div className="form__links">
        <Link to="/login">Retour à la connexion</Link>
      </div>
    </AuthLayout>
  );
}

export function RequestActivationPage() {
  return <EmailRequestForm config={REQUEST_ACTIVATION} />;
}

export function ForgotPasswordPage() {
  return <EmailRequestForm config={FORGOT_PASSWORD} />;
}