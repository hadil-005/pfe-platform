// =====================================================
// frontend/src/main.jsx
// Entry point: loads the font, the styles and starts React.
// =====================================================

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/inter";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/layout.css";
import "./styles/components.css";
import "./styles/forms.css";
import "./styles/subjects.css";
import "./styles/admin.css";
import "./styles/catalogue.css";
import "./styles/applications.css";
import App from "./App.jsx";
import AuthProvider from "./context/AuthProvider.jsx";
import "./styles/defenses.css";
import "./styles/dashboard.css";
import "./styles/polish.css";
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);