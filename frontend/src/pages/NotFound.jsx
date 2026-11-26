// =====================================================
// frontend/src/pages/NotFound.jsx
// Shown when the address does not exist.
// =====================================================

import { Link } from "react-router-dom";
import Button from "../components/ui/Button.jsx";

export default function NotFound() {
  return (
    <div className="container not-found">
      <h1>Page introuvable</h1>
      <p className="text-muted" style={{ marginBottom: "1.5rem" }}>
        La page que vous cherchez n'existe pas ou a été déplacée.
      </p>
      <Button as={Link} to="/">Retour à l'accueil</Button>
    </div>
  );
}