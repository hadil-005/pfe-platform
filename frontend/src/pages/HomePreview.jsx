// =====================================================
// frontend/src/pages/HomePreview.jsx
// TEMPORARY home page: lets you open the three interfaces.
// On Day 7 it is replaced by the real login page.
// =====================================================

import { Link } from "react-router-dom";
import Logo from "../components/layout/Logo.jsx";
import Footer from "../components/layout/Footer.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import { APP_CONFIG } from "../config/app.js";
import { ROLE_HOME } from "../config/navigation.js";

// ---------- CONFIGURATION ----------
const INTERFACES = [
  { role: "admin", title: "Interface administrateur", text: "Validation des sujets, affectations, dossiers, soutenances." },
  { role: "teacher", title: "Interface enseignant", text: "Proposition des sujets, candidatures, affectation, autorisation de soutenance." },
  { role: "student", title: "Interface étudiant", text: "Catalogue des sujets, candidatures, dépôt des documents." },
];
// -----------------------------------

export default function HomePreview() {
  return (
    <div className="app-shell">
      <main className="container" style={{ flex: 1 }}>
        <div className="home-hero">
          <Logo size={56} />
          <div>
            <h1>{APP_CONFIG.APP_NAME}</h1>
            <p className="text-muted">{APP_CONFIG.INSTITUTION_NAME}</p>
          </div>
        </div>

        <p className="notice">
          Page temporaire de développement : elle vous permet d'ouvrir les trois interfaces.
          La vraie page de connexion sera créée au jour 7.
        </p>

        <div className="grid">
          {INTERFACES.map(({ role, title, text }) => (
            <Card key={role} title={title}>
              <p className="text-muted">{text}</p>
              <div>
                <Button as={Link} to={ROLE_HOME[role]}>Ouvrir</Button>
              </div>
            </Card>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}