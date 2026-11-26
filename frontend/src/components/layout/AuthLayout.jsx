// =====================================================
// frontend/src/components/layout/AuthLayout.jsx
// Frame shared by all public authentication pages:
// brand, a centered card with a blue title area, and the footer.
// =====================================================

import Logo from "./Logo.jsx";
import Footer from "./Footer.jsx";
import { APP_CONFIG } from "../../config/app.js";

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="app-shell">
      <main className="auth-page" id="main-content">
        <div className="auth-brand">
          <Logo size={48} />
          <div className="auth-brand__text">
            <strong>{APP_CONFIG.APP_NAME}</strong>
            <small>{APP_CONFIG.INSTITUTION_NAME}</small>
          </div>
        </div>

        <section className="auth-card">
          <header className="auth-card__header">
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </header>
          <div className="auth-card__body">{children}</div>
        </section>
      </main>
      <Footer />
    </div>
  );
}