// =====================================================
// frontend/src/pages/auth/LoginPage.jsx
// After a successful login we do NOT navigate here: the PublicOnly
// guard sees the user is authenticated and redirects him to his interface.
// =====================================================

import { useState } from "react";
import { Link } from "react-router-dom";
import { LogIn } from "lucide-react";
import AuthLayout from "../../components/layout/AuthLayout.jsx";
import Alert from "../../components/ui/Alert.jsx";
import Button from "../../components/ui/Button.jsx";
import TextField from "../../components/ui/TextField.jsx";
import PasswordField from "../../components/ui/PasswordField.jsx";
import { useAuth } from "../../hooks/useAuth.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { toFrenchMessage } from "../../api/errorMessages.js";
import { isValidEmail } from "../../utils/validation.js";

export default function LoginPage() {
  usePageTitle("Connexion");
  const { login, sessionExpired } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    const errors = {};
    if (!isValidEmail(cleanEmail)) errors.email = "Saisissez une adresse e-mail valide.";
    if (!password) errors.password = "Saisissez votre mot de passe.";
    setFieldErrors(errors);
    setFormError("");
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await login(cleanEmail, password);
    } catch (error) {
      setFormError(toFrenchMessage(error));
      setPassword(""); // never keep a rejected password on screen
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Connexion" subtitle="Accédez à votre espace personnel.">
      {sessionExpired && !formError && (
        <Alert tone="info">Votre session a expiré. Veuillez vous reconnecter.</Alert>
      )}
      {formError && <Alert tone="error">{formError}</Alert>}

      <form className="form" onSubmit={handleSubmit} noValidate>
        <TextField
          label="Adresse e-mail institutionnelle"
          type="email"
          name="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldErrors.email}
        />
        <PasswordField
          label="Mot de passe"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
        />
        <Button type="submit" size="lg" className="btn--block" icon={LogIn} disabled={submitting}>
          {submitting ? "Connexion…" : "Se connecter"}
        </Button>
      </form>

      <div className="form__links">
        <Link to="/forgot-password">Mot de passe oublié ?</Link>
        <Link to="/request-activation">Première connexion</Link>
      </div>
    </AuthLayout>
  );
}